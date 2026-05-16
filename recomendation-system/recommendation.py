from flask import Flask, request, jsonify
from ultralytics import YOLO
from collections import defaultdict
import os
import uuid
import torch

app = Flask(__name__)

# 1. تحميل الموديل مرة واحدة فقط عند بدء التشغيل (Global)
# استخدام نصف الدقة (half=True) إذا كنت تستخدم GPU لتسريع المعالجة
device = 'cuda' if torch.cuda.is_available() else 'cpu'
model = YOLO("best.pt").to(device)

# -----------------------------
# 📊 Severity Logic (Optimized)
# -----------------------------
def get_severity(area, conf):
    score = area * conf
    if score < 3000:
        return "mild", 1
    elif score < 12000:
        return "moderate", 2
    else:
        return "severe", 3

# -----------------------------
# 🦷 Detection (Speed Enhanced)
# -----------------------------
def detect_conditions(image_path):
    # استخدام stream=True لتقليل استهلاك الذاكرة 
    # و imgsz=640 لضمان سرعة المعالجة مع الحفاظ على الدقة
    results = model.predict(
        source=image_path, 
        conf=0.25,      # عتبة الثقة
        iou=0.45,       # لتقليل الصناديق المتداخلة (NMS)
        imgsz=640, 
        device=device,
        verbose=False
    )
    
    detections = []
    for r in results:
        for box in r.boxes:
            cls = int(box.cls[0])
            label = model.names[cls]
            conf = float(box.conf[0])
            
            # حساب المساحة
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            area = (x2 - x1) * (y2 - y1)
            
            severity, severity_score = get_severity(area, conf)
            
            detections.append({
                "condition": label.lower(),
                "confidence": round(conf, 2),
                "severity": severity,
                "severity_score": severity_score
            })
    return detections

# -----------------------------
# 🧠 Clinical Engine (Comprehensive)
# -----------------------------
def generate_clinical_report(detections, age):
    grouped = defaultdict(list)
    for d in detections:
        grouped[d["condition"]].append(d)

    findings = []
    overall_risk = 0

    for condition, items in grouped.items():
        count = len(items)
        max_sev_item = max(items, key=lambda x: x["severity_score"])
        severity_score = max_sev_item["severity_score"]
        
        # تحسين منطق التوصيات
        if "caries" in condition:
            if severity_score == 3:
                action, priority = "Root canal / possible extraction", "High"
            elif severity_score == 2:
                action, priority = "Dental filling required", "Medium"
            else:
                action, priority = "Fluoride + preventive care", "Low"
        elif any(c in condition for c in ["filling", "bridge", "implant", "crown"]):
            action, priority = "Routine maintenance", "Low"
        elif "impacted" in condition:
            action, priority = "Oral surgery consultation", "High"
            overall_risk += 5
        else:
            action, priority = "Clinical evaluation required", "Medium"

        risk = severity_score * count
        overall_risk += risk

        findings.append({
            "condition": condition,
            "count": count,
            "priority": priority,
            "recommended_action": action,
            "risk_score": round(risk, 2),
            "max_confidence": max_sev_item["confidence"]
        })

    status = "Low Risk" if overall_risk < 10 else "Moderate Risk" if overall_risk < 25 else "High Risk"

    return {
        "patient_age": age,
        "overall_risk": round(overall_risk, 2),
        "patient_status": status,
        "findings": findings
    }

# -----------------------------
# 🚀 API Endpoint
# -----------------------------
@app.route("/predict", methods=["POST"])
def predict():
    if 'image' not in request.files:
        return jsonify({"error": "No image uploaded"}), 400

    try:
        file = request.files["image"]
        age = int(request.form.get("age", 0))

        # حفظ الملف مؤقتاً
        os.makedirs("uploads", exist_ok=True)
        path = os.path.join("uploads", f"{uuid.uuid4().hex}.jpg")
        file.save(path)

        # تنفيذ المعالجة
        detections = detect_conditions(path)
        report = generate_clinical_report(detections, age)

        # تنظيف: مسح الصورة بعد المعالجة لتوفير المساحة
        if os.path.exists(path):
            os.remove(path)

        return jsonify({
            "status": "success",
            "total_detections": len(detections),
            "clinical_report": report
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    # استخدام threaded=True لتحسين التعامل مع طلبات متعددة
    app.run(host='0.0.0.0', port=5000, debug=False, threaded=True)