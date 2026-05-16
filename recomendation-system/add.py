from flask import Flask, request, jsonify
from ultralytics import YOLO
from datetime import datetime, timedelta
import os
from werkzeug.utils import secure_filename

app = Flask(__name__)

# --- Configuration ---
MODEL_PATH = "best.pt"
UPLOAD_FOLDER = "uploads"
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg'}

os.makedirs(UPLOAD_FOLDER, exist_ok=True)

try:
    model = YOLO(MODEL_PATH)
except Exception as e:
    print(f"❌ Error loading model: {e}")

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# -----------------------------
# 🧠 AI Diagnosis (Updated for your Classes)
# -----------------------------
def diagnose(image_path):
    results = model(image_path, conf=0.25) # عتبة الثقة 25%
    boxes = results[0].boxes

    if boxes is None or len(boxes) == 0:
        return "normal"

    # نأخذ الحالة الأكثر وضوحاً (أعلى ثقة)
    top_box = boxes[0] 
    class_id = int(top_box.cls[0])
    # الأسماء كما في الموديل الخاص بك
    class_name = model.names[class_id] 
    
    return class_name # سنعيد الاسم نفسه (مثلاً Caries أو Root_Canal)

# -----------------------------
# 💊 Treatment Plan (Mapped to your 7 Classes)
# -----------------------------
def generate_treatment_plan(diagnosis):
    # خريطة العلاج بناءً على الكلاسات الخاصة بك
    treatment_lookup = {
        "Caries": {
            "treatment": ["Composite Filling"],
            "medications": ["Fluoride Mouthwash"],
            "duration_days": 3
        },
        "Root_Canal": {
            "treatment": ["Root Canal Therapy", "Permanent Filling"],
            "medications": ["Antibiotic (Amoxicillin)", "Painkiller (Ibuprofen)"],
            "duration_days": 10
        },
        "Impacted": {
            "treatment": ["Surgical Extraction"],
            "medications": ["Painkiller", "Anti-inflammatory"],
            "duration_days": 7
        },
        "Crown": {
            "treatment": ["Crown Assessment", "Re-cementation if needed"],
            "medications": [],
            "duration_days": 2
        },
        "Bridge": {
            "treatment": ["Bridge Integrity Check"],
            "medications": [],
            "duration_days": 2
        },
        "Filling": {
            "treatment": ["Filling Maintenance"],
            "medications": [],
            "duration_days": 1
        },
        "Implant": {
            "treatment": ["Implant Site Cleaning"],
            "medications": ["Antiseptic Gel"],
            "duration_days": 5
        },
        "normal": {
            "treatment": ["Routine Cleaning"],
            "medications": [],
            "duration_days": 1
        }
    }

    return treatment_lookup.get(diagnosis, {
        "treatment": ["General Consultation"],
        "medications": [],
        "duration_days": 1
    })

# -----------------------------
# 🗓️ Schedule Generator
# -----------------------------
def generate_schedule(plan):
    schedule = []
    start_date = datetime.today()

    for i in range(plan["duration_days"]):
        day = start_date + timedelta(days=i)
        tasks = [f"Take {med}" for med in plan["medications"]]

        # منطق الزيارات
        if i == 0:
            tasks.append("Clinic Visit (Procedure)")
        
        # إذا كان سحب عصب، مراجعة بعد أسبوع
        if "Root Canal Therapy" in plan["treatment"] and i == 7:
            tasks.append("Follow-up Visit")

        schedule.append({
            "date": day.strftime("%Y-%m-%d"),
            "tasks": tasks
        })
    return schedule

# -----------------------------
# 🚀 API Endpoint
# -----------------------------
@app.route("/treatment-plan", methods=["POST"])
def treatment_plan_api():
    if "image" not in request.files:
        return jsonify({"error": "Key 'image' not found"}), 400

    file = request.files["image"]
    if file.filename == '' or not allowed_file(file.filename):
        return jsonify({"error": "Invalid file type"}), 400

    filename = secure_filename(file.filename)
    image_path = os.path.join(UPLOAD_FOLDER, filename)
    file.save(image_path)

    try:
        diagnosis = diagnose(image_path)
        plan = generate_treatment_plan(diagnosis)
        schedule = generate_schedule(plan)

        return jsonify({
            "status": "success",
            "ai_report": {
                "detected_issue": diagnosis,
                "procedures": plan["treatment"],
                "medications": plan["medications"]
            },
            "daily_schedule": schedule
        }), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)