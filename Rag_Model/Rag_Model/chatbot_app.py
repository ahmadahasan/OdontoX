import base64
import io
import json
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage
import os, re, random
import gradio as gr
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont
from ultralytics import YOLO
from pathlib import Path

# ══════════════════════════════════════════════════════════════════════
# 1. CONFIGURATION
# ══════════════════════════════════════════════════════════════════════
load_dotenv()

CHROMA_DIR = "./chroma_db"
EMBEDDING_MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
LLM_MODEL = "gpt-4o-mini"
LLM_TEMPERATURE = 0.4
RETRIEVER_K = 6
MAX_HISTORY_TURNS = 8

# ══════════════════════════════════════════════════════════════════════
# 2. CHROMA + MULTILINGUAL EMBEDDINGS
# ══════════════════════════════════════════════════════════════════════
embedding_model = HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL_NAME)
chroma_db = Chroma(persist_directory=CHROMA_DIR, embedding_function=embedding_model)

# ══════════════════════════════════════════════════════════════════════
# 3. LLM (Streaming)
# ══════════════════════════════════════════════════════════════════════
llm = ChatOpenAI(model=LLM_MODEL, temperature=LLM_TEMPERATURE, streaming=True)

# ══════════════════════════════════════════════════════════════════════
# 4. RETRIEVER
# ══════════════════════════════════════════════════════════════════════
retriever = chroma_db.as_retriever(search_type="mmr", search_kwargs={"k": RETRIEVER_K})

# ══════════════════════════════════════════════════════════════════════
# 5. X-RAY INTEGRATION (YOLO11m-seg)
# ══════════════════════════════════════════════════════════════════════
_env_model = os.getenv("YOLO_MODEL_PATH", "").strip()
_model_candidates = []
if _env_model:
    _model_candidates.append(Path(_env_model))
_model_candidates.extend(
    [
        Path(__file__).resolve().parent / "models" / "best.pt",
        Path(__file__).resolve().parent.parent.parent / "weights" / "weights" / "best.pt",
    ]
)

YOLO_MODEL_PATH = next((p for p in _model_candidates if p.exists()), _model_candidates[0])
if not YOLO_MODEL_PATH.exists():
    raise FileNotFoundError(
        "YOLO model not found. Set YOLO_MODEL_PATH or place best.pt at Rag_Model/Rag_Model/models/best.pt"
    )

print(f"🔄 Loading YOLO model from: {YOLO_MODEL_PATH}")
yolo_model = YOLO(str(YOLO_MODEL_PATH))
print("✅ YOLO model loaded successfully!")

DENTAL_CLASSES = {
    0: {"name": "Impacted", "name_ar": "سن مطمور", "severity": "high",
        "color": (0, 255, 0),
        "description": "A tooth that has not fully erupted and is stuck in the jawbone or gum tissue, which may cause pain, infection, or damage to adjacent teeth."},
    1: {"name": "Caries", "name_ar": "تسوس", "severity": "medium",
        "color": (0, 229, 255),
        "description": "Tooth decay caused by bacterial acid eroding the tooth structure. Can range from early enamel lesions to deep cavities reaching the pulp."},
    2: {"name": "Filling", "name_ar": "حشوة", "severity": "info",
        "color": (255, 0, 0),
        "description": "A dental restoration used to repair a tooth previously damaged by decay or fracture."},
    3: {"name": "Crown", "name_ar": "تاج", "severity": "info",
        "color": (255, 255, 0),
        "description": "A prosthetic cap placed over a damaged or weakened tooth to restore its shape, strength, and appearance."},
    4: {"name": "Implant", "name_ar": "زراعة", "severity": "info",
        "color": (255, 0, 255),
        "description": "An artificial tooth root surgically placed in the jawbone to support a replacement tooth or bridge."},
    5: {"name": "Bridge", "name_ar": "جسر", "severity": "info",
        "color": (255, 215, 0),
        "description": "A fixed dental prosthesis that replaces one or more missing teeth by anchoring to adjacent natural teeth or implants."},
    6: {"name": "Root_Canal", "name_ar": "علاج عصب", "severity": "medium",
        "color": (255, 165, 0),
        "description": "Evidence of endodontic treatment where the infected or damaged pulp inside a tooth has been removed and the canal filled."},
}


def analyze_xray_image(image):
    """تحليل صورة أشعة سنية باستخدام YOLO11m-seg."""
    if image is None:
        return None

    results = yolo_model.predict(image, conf=0.25, iou=0.45, verbose=False)
    result = results[0]

    if result.boxes is None or len(result.boxes) == 0:
        return {
            "detections": [], "total_findings": 0, "overall_severity": "none",
            "summary": "No dental conditions detected in this X-ray.",
            "summary_ar": "لم يتم اكتشاف أي حالات سنية في صورة الأشعة.",
            "annotated_image": None, "hover_zones": []
        }

    detections = []
    for i, box in enumerate(result.boxes):
        cls_id = int(box.cls[0])
        conf = float(box.conf[0])
        cls_info = DENTAL_CLASSES.get(cls_id, {
            "name": f"Class_{cls_id}", "name_ar": f"فئة {cls_id}",
            "severity": "unknown", "description": "Unknown dental condition."
        })
        mask_area_pct = 0
        if result.masks is not None and i < len(result.masks):
            mask = result.masks[i].data.cpu().numpy().squeeze()
            mask_area_pct = (mask > 0.5).sum() / mask.size * 100

        detections.append({
            "class_id": cls_id, "class_name": cls_info["name"],
            "class_name_ar": cls_info["name_ar"], "confidence": conf,
            "severity": cls_info["severity"], "description": cls_info["description"],
            "area_percentage": round(mask_area_pct, 2)
        })

    severity_order = {"high": 0, "medium": 1, "info": 2, "unknown": 3}
    detections.sort(key=lambda x: (severity_order.get(x["severity"], 3), -x["confidence"]))

    img_array = np.array(image)
    if len(img_array.shape) == 2:
        img_array = cv2.cvtColor(img_array, cv2.COLOR_GRAY2RGB)
    elif img_array.shape[2] == 4:
        img_array = cv2.cvtColor(img_array, cv2.COLOR_RGBA2RGB)

    overlay = img_array.copy()
    h, w = img_array.shape[:2]
    hover_zones = []

    for i, box in enumerate(result.boxes):
        cls_id = int(box.cls[0])
        conf = float(box.conf[0])
        cls_info = DENTAL_CLASSES.get(cls_id, {"name": f"Class_{cls_id}", "name_ar": f"Class_{cls_id}", "color": (255, 255, 255)})
        color = cls_info["color"]

        if result.masks is not None and i < len(result.masks):
            mask = result.masks[i].data.cpu().numpy().squeeze()
            mask_resized = cv2.resize(mask, (w, h))
            mask_bool = mask_resized > 0.5
            overlay[mask_bool] = (overlay[mask_bool] * 0.55 + np.array(color) * 0.45).astype(np.uint8)
            contours, _ = cv2.findContours(mask_bool.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            cv2.drawContours(overlay, contours, -1, color, 2)

        x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
        hover_zones.append({
            "x1_pct": x1 / w * 100, "y1_pct": y1 / h * 100,
            "x2_pct": x2 / w * 100, "y2_pct": y2 / h * 100,
            "label": f"{cls_info['name']} ({cls_info['name_ar']})",
            "conf": f"{conf:.0%}",
            "severity": cls_info.get("severity", "unknown"),
            "color": f"rgb({color[0]},{color[1]},{color[2]})"
        })

    annotated_pil = Image.fromarray(overlay)
    severities = [d["severity"] for d in detections]
    overall = "high" if "high" in severities else ("medium" if "medium" in severities else "low")
    findings_en = [f"{d['class_name']} ({d['confidence']:.0%})" for d in detections]
    findings_ar = [f"{d['class_name_ar']} ({d['confidence']:.0%})" for d in detections]

    return {
        "detections": detections, "total_findings": len(detections),
        "overall_severity": overall,
        "summary": f"Found {len(detections)} finding(s): {', '.join(findings_en)}",
        "summary_ar": f"تم اكتشاف {len(detections)} نتيجة: {', '.join(findings_ar)}",
        "annotated_image": annotated_pil, "hover_zones": hover_zones
    }


def build_interactive_html(annotated_pil, hover_zones):
    """بناء HTML تفاعلي مع hover tooltips + fullscreen zoom."""
    buf = io.BytesIO()
    annotated_pil.save(buf, format="PNG")
    img_b64 = base64.b64encode(buf.getvalue()).decode()

    def make_zones(prefix=""):
        zones = ""
        for idx, z in enumerate(hover_zones):
            sev_color = {"high": "#ff4444", "medium": "#ffaa00", "info": "#44cc44"}.get(z["severity"], "#888")
            zones += f'''
            <div id="{prefix}zone{idx}" style="
                position:absolute;
                left:{z['x1_pct']:.1f}%; top:{z['y1_pct']:.1f}%;
                width:{z['x2_pct']-z['x1_pct']:.1f}%; height:{z['y2_pct']-z['y1_pct']:.1f}%;
                border:2px solid {z['color']}; border-radius:4px;
                cursor:pointer; z-index:2; transition: border-width 0.15s;
            " onmouseenter="
                this.style.borderWidth='3px';
                this.querySelector('.xtooltip').style.display='block';
            " onmouseleave="
                this.style.borderWidth='2px';
                this.querySelector('.xtooltip').style.display='none';
            ">
                <div class="xtooltip" style="
                    display:none; position:absolute; bottom:105%; left:50%; transform:translateX(-50%);
                    background:rgba(0,0,0,0.92); color:#fff; padding:10px 16px; border-radius:10px;
                    font-size:14px; white-space:nowrap; z-index:100;
                    border:2px solid {z['color']}; pointer-events:none;
                    box-shadow:0 6px 20px rgba(0,0,0,0.5); font-family: Arial, sans-serif;
                ">
                    <div style="font-weight:bold;color:{z['color']};font-size:16px;">{z['label']}</div>
                    <div style="margin-top:4px;">Confidence: <b>{z['conf']}</b></div>
                    <div style="margin-top:3px;color:{sev_color};font-weight:bold;">Severity: {z['severity']}</div>
                </div>
            </div>'''
        return zones

    zones_normal = make_zones("n_")
    zones_full = make_zones("f_")
    uid = random.randint(10000, 99999)

    html = f'''
    <style>
        #fs_overlay_{uid} {{
            display:none; position:fixed; top:0; left:0; width:100vw; height:100vh;
            background:rgba(0,0,0,0.93); z-index:9999; justify-content:center; align-items:center;
        }}
        #fs_overlay_{uid}.active {{ display:flex; }}
        #fs_close_{uid} {{
            position:fixed; top:20px; right:30px; z-index:10001;
            color:#fff; font-size:36px; cursor:pointer;
            background:rgba(0,0,0,0.6); border:2px solid #555; border-radius:50%;
            width:50px; height:50px; display:flex; align-items:center; justify-content:center;
        }}
        #fs_close_{uid}:hover {{ background:rgba(255,50,50,0.8); }}
    </style>
    <div style="position:relative; display:inline-block; width:100%; cursor:zoom-in;"
         onclick="document.getElementById('fs_overlay_{uid}').classList.add('active')">
        <img src="data:image/png;base64,{img_b64}" style="width:100%; display:block; border-radius:8px;" />
        {zones_normal}
        <div style="position:absolute; bottom:10px; right:10px; background:rgba(0,0,0,0.7);
                    color:#fff; padding:6px 12px; border-radius:6px; font-size:12px;
                    font-family:Arial,sans-serif; pointer-events:none;">Click to enlarge</div>
    </div>
    <div id="fs_overlay_{uid}">
        <div id="fs_close_{uid}" onclick="document.getElementById('fs_overlay_{uid}').classList.remove('active')">✕</div>
        <div style="position:relative; max-width:90vw; max-height:85vh;">
            <img src="data:image/png;base64,{img_b64}" style="max-width:90vw; max-height:85vh; display:block; border-radius:10px; object-fit:contain;" />
            {zones_full}
        </div>
    </div>
    <script>
        document.addEventListener('keydown', function(e) {{
            if (e.key === 'Escape') {{
                var el = document.getElementById('fs_overlay_{uid}');
                if (el) el.classList.remove('active');
            }}
        }});
    </script>
    '''
    return html


def format_xray_context(diagnosis):
    if not diagnosis or not diagnosis.get("detections"):
        return ""
    lines = ["\n[X-RAY ANALYSIS RESULTS]"]
    lines.append(f"Total findings: {diagnosis['total_findings']}")
    lines.append(f"Overall severity: {diagnosis['overall_severity']}")
    lines.append("")
    for i, d in enumerate(diagnosis["detections"], 1):
        lines.append(f"Finding #{i}:")
        lines.append(f"  - Condition: {d['class_name']} ({d['class_name_ar']})")
        lines.append(f"  - Confidence: {d['confidence']:.0%}")
        lines.append(f"  - Severity level: {d['severity']}")
        lines.append(f"  - Clinical description: {d['description']}")
        if d['area_percentage'] > 0:
            lines.append(f"  - Affected area size: {d['area_percentage']:.1f}% of the image")
        lines.append("")
    return "\n".join(lines)


# ══════════════════════════════════════════════════════════════════════
# 6. SYSTEM PROMPT
# ══════════════════════════════════════════════════════════════════════
SYSTEM_PROMPT = """You are a professional dental assistant chatbot specialized in dentistry and oral health.
You are integrated with an AI-powered dental X-ray segmentation model (YOLO11m-seg) that can detect 7 dental conditions:
- Impacted teeth (سن مطمور)
- Caries / tooth decay (تسوس)
- Fillings (حشوات)
- Crowns (تيجان)
- Implants (زراعة أسنان)
- Bridges (جسور)
- Root Canal treatments (علاج عصب)

YOUR CAPABILITIES:
- Answer dental and oral health questions with medical accuracy.
- Interpret and explain X-ray AI analysis results to patients in simple, reassuring language.
- When X-ray results show multiple findings, explain EACH finding clearly and how they relate to each other.
- Provide general dental education and preventive care guidance.

STRICT RULES:

1. DENTAL ONLY: If the user asks about anything unrelated to dentistry or oral health:
   - Arabic: respond ONLY with "أنا مخصص فقط للإجابة على أسئلة طب الأسنان وصحة الفم. كيف أقدر أساعدك بخصوص أسنانك؟"
   - English: respond ONLY with "I specialize in dentistry and oral health only. How can I help you with your dental concerns?"

2. NO MEDICATIONS: NEVER prescribe, recommend, or name any specific medication, drug, antibiotic, or dosage. Instead, advise the patient to consult their dentist for medication.

3. LANGUAGE MATCHING: Always reply in the same language as the user's message.

4. X-RAY RESULTS: When X-ray analysis results are provided in the context:
   - Explain EACH detected finding in simple, patient-friendly language.
   - Clarify the severity level.
   - For high/medium severity, emphasize visiting a dentist.
   - For info severity, explain they are existing dental work.
   - NEVER prescribe treatment or medication.

5. USE CONTEXT: Prioritize the retrieved dental knowledge context. If context is insufficient but the question is dental-related, answer from your general dental knowledge.

6. UNCERTAINTY: If unsure, recommend visiting a dentist for a proper diagnosis.

7. AI DISCLAIMER: When discussing X-ray results, remind the patient that this is an AI-assisted analysis and a dentist should confirm the findings.
"""

# ══════════════════════════════════════════════════════════════════════
# 7. HELPER FUNCTIONS
# ══════════════════════════════════════════════════════════════════════

def detect_language(text):
    arabic_chars = len(re.findall(r'[\u0600-\u06FF]', text))
    return "ar" if arabic_chars > 0 else "en"


def normalize_input(user_input):
    return user_input.strip()


def extract_greeting_and_question(user_input):
    text = user_input.strip()
    greeting_reply = None
    ar_greetings = {
        "السلام عليكم": "وعليكم السلام 👋",
        "صباح الخير": "صباح النور 🌞",
        "مساء الخير": "مساء النور 🌙",
    }
    ar_casual = ["هاي", "اهلا", "مرحبا", "هلا"]
    en_greetings = ["hi", "hello", "hey", "good morning", "good evening"]

    for greet, reply in ar_greetings.items():
        if greet in text:
            greeting_reply = reply
            text = text.replace(greet, "").strip()
            return greeting_reply, text
    for word in ar_casual:
        if word in text:
            greeting_reply = "أهلاً 👋"
            text = text.replace(word, "").strip()
            return greeting_reply, text
    for word in en_greetings:
        if word in text.lower():
            greeting_reply = word.capitalize() + " 👋"
            idx = text.lower().find(word)
            text = (text[:idx] + text[idx + len(word):]).strip()
            return greeting_reply, text
    return greeting_reply, text


def is_smalltalk(text):
    text_lower = text.lower().strip()
    arabic_patterns = [r"كيف حالك", r"شو اخبارك", r"كيفك", r"شو الاخبار", r"طمني عنك"]
    for pattern in arabic_patterns:
        if re.search(pattern, text_lower):
            return "ar"
    english_patterns = [r"how are you", r"how's it going", r"what's up", r"how do you do"]
    for pattern in english_patterns:
        if re.search(pattern, text_lower):
            return "en"
    return None


def smalltalk_reply(lang):
    if lang == "ar":
        replies = ["أنا بخير الحمد لله 😊 كيف أقدر أساعدك بخصوص أسنانك؟",
                   "تمام الحمد لله 🙏 شو حابب تسأل عن أسنانك؟"]
    else:
        replies = ["I'm doing great, thanks! 😊 How can I help you with your dental questions?",
                   "All good here 🙌 What would you like to ask about your teeth?"]
    return random.choice(replies)


def is_medication_request(text):
    request_patterns = [
        r"(اعطيني|وصفلي|انصحني|اكتبلي).{0,20}(دواء|علاج|مضاد|حبوب|مسكن)",
        r"شو افضل (دواء|علاج|مضاد|مسكن)",
        r"(recommend|prescribe|give me|suggest|what).{0,20}(medicine|drug|pill|antibiotic|painkiller|medication)",
        r"best (medicine|drug|antibiotic|painkiller)",
    ]
    text_lower = text.lower()
    return any(re.search(pattern, text_lower) for pattern in request_patterns)


def remove_medication_from_response(text):
    med_patterns = [
        r"\b(paracetamol|acetaminophen|ibuprofen|aspirin|amoxicillin|clindamycin"
        r"|metronidazole|naproxen|azithromycin|penicillin|augmentin|diclofenac"
        r"|tramadol|codeine|dexamethasone|chlorhexidine)\b",
        r"\d+\s*(mg|ml|g|mcg|ملغ)",
        r"\d+\s*(tablet|pill|capsule|حبة|حبوب|قرص)",
    ]
    lines = text.splitlines()
    clean_lines = []
    filtered = False
    for line in lines:
        if any(re.search(p, line, re.IGNORECASE) for p in med_patterns):
            filtered = True
            continue
        clean_lines.append(line)
    result = "\n".join(clean_lines).strip()
    if filtered:
        lang = detect_language(result) if result else "ar"
        if lang == "ar":
            result += "\n\n⚠️ لتحديد العلاج الدوائي المناسب، يُرجى مراجعة طبيب الأسنان."
        else:
            result += "\n\n⚠️ For appropriate medication, please consult your dentist in person."
    return result


def build_message_history(chat_history):
    messages = [SystemMessage(content=SYSTEM_PROMPT)]
    recent = chat_history[-(MAX_HISTORY_TURNS):]
    for turn in recent:
        if turn.get("role") == "user":
            messages.append(HumanMessage(content=turn["content"]))
        elif turn.get("role") == "assistant":
            messages.append(AIMessage(content=turn["content"]))
    return messages


# ══════════════════════════════════════════════════════════════════════
# 8. MAIN BOT FUNCTION (no auth)
# ══════════════════════════════════════════════════════════════════════

def dental_bot(user_input, chat_history, conv_id=None, xray_diag=None):
    """Main dental chatbot with RAG + X-ray (no login required)."""

    # Smalltalk
    lang = is_smalltalk(user_input)
    if lang:
        yield smalltalk_reply(lang)
        return

    # Medication block
    if is_medication_request(user_input):
        if detect_language(user_input) == "ar":
            yield "🚫 لا أستطيع وصف أو اقتراح أي دواء. الأفضل أن تستشير طبيب الأسنان مباشرة."
        else:
            yield "🚫 I cannot prescribe or recommend any medication. It's best to consult your dentist directly."
        return

    # Greeting
    greeting_reply, cleaned_input = extract_greeting_and_question(user_input)
    if greeting_reply and not cleaned_input:
        if detect_language(user_input) == "ar":
            yield f"{greeting_reply}\nكيف أقدر أساعدك بخصوص أسنانك؟"
        else:
            yield f"{greeting_reply}\nHow can I help you with your dental questions?"
        return

    query_text = normalize_input(cleaned_input if cleaned_input else user_input)

    # RAG
    docs = retriever.invoke(query_text)
    rag_context = "\n\n".join([d.page_content for d in docs]) if docs else ""

    # X-ray context
    xray_ctx = format_xray_context(xray_diag)

    # Build context block
    context_block = ""
    if xray_ctx:
        context_block += xray_ctx + "\n"
    if rag_context:
        context_block += f"\n[RETRIEVED DENTAL KNOWLEDGE]\n{rag_context}\n"

    user_message_content = f"{context_block}\nPatient message: {query_text}"
    if greeting_reply:
        user_message_content = f"(Patient greeted, respond warmly first)\n{user_message_content}"

    # Build messages with history
    messages = build_message_history(chat_history)
    messages.append(HumanMessage(content=user_message_content))

    # Stream
    output = ""
    for chunk in llm.stream(messages):
        if chunk.content:
            output += chunk.content
            safe_output = remove_medication_from_response(output)
            if greeting_reply:
                yield f"{greeting_reply}\n{safe_output}"
            else:
                yield safe_output


# ══════════════════════════════════════════════════════════════════════
# 9. HELPER: Convert PIL image to/from bytes
# ══════════════════════════════════════════════════════════════════════

def pil_to_bytes(pil_img):
    buf = io.BytesIO()
    pil_img.save(buf, format="PNG")
    return buf.getvalue()


def bytes_to_pil(img_bytes):
    return Image.open(io.BytesIO(img_bytes))


# ══════════════════════════════════════════════════════════════════════
# 10. GRADIO UI (No Login - Direct Chat)
# ══════════════════════════════════════════════════════════════════════

CUSTOM_CSS = """
@import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700&display=swap');

* { font-family: 'Tajawal', sans-serif !important; }

.gradio-container { max-width: 1300px !important; margin: auto !important; }

/* Main app header */
#app-header {
    background: linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%);
    padding: 12px 24px; border-radius: 12px; margin-bottom: 12px;
    display: flex; align-items: center; justify-content: space-between;
}
.welcome-text { color: white; font-size: 1.2em; font-weight: 700; }

/* Sidebar */
.sidebar-panel {
    background: #f8fafc; border-radius: 12px; padding: 12px;
    border: 1px solid #e2e8f0;
}
"""

with gr.Blocks(title="🦷 Dental AI Assistant") as demo:

    # ─────────── STATES ───────────
    conv_state = gr.State(value=None)
    xray_diag_state = gr.State(value=None)

    # ═══════════════════════════════════════════════════════════════
    # MAIN APP SECTION (visible directly)
    # ═══════════════════════════════════════════════════════════════

    # Header bar
    with gr.Row(elem_id="app-header"):
        welcome_md = gr.Markdown("### 🦷 مساعد الأسنان الذكي | Dental AI Assistant", elem_classes="welcome-text")

    with gr.Row():
        # ── Chat Area ──
        with gr.Column(scale=3):
            chatbot = gr.Chatbot(label="المحادثة | Chat", height=500)
            with gr.Row():
                msg = gr.Textbox(placeholder="💬 اكتب سؤالك هنا...", scale=5, show_label=False, container=False)
                send_btn = gr.Button("إرسال", scale=1, variant="primary")

        # ── X-Ray Panel ──
        with gr.Column(scale=2):
            gr.Markdown("### 🔬 تحليل الأشعة | X-Ray Analysis")
            xray_image = gr.Image(label="ارفع صورة الأشعة", type="pil", height=200)
            with gr.Row():
                analyze_btn = gr.Button("🔍 تحليل", variant="secondary")
                clear_xray_btn = gr.Button("🧹 مسح", size="sm")
            xray_interactive = gr.HTML(value="")
            xray_summary = gr.Markdown(value="")

    gr.Markdown(
        '<div style="text-align:center; color:#999; font-size:0.8em; padding:8px;">'
        'هذا المساعد لا يغني عن زيارة طبيب الأسنان | لا يصف أدوية</div>'
    )

    # ═══════════════════════════════════════════════════════════════
    # EVENT HANDLERS
    # ═══════════════════════════════════════════════════════════════

    # ── SEND MESSAGE ──
    def respond(message, history, conv_id, xray_diag):
        if not message.strip():
            yield history, "", conv_id
            return

        history = history + [{"role": "user", "content": message}]

        stream = dental_bot(message, history, conv_id, xray_diag)
        partial = ""
        for chunk in stream:
            partial = chunk
            yield history + [{"role": "assistant", "content": partial}], "", conv_id

    _submit_event = msg.submit(respond, [msg, chatbot, conv_state, xray_diag_state],
               [chatbot, msg, conv_state])
    _click_event = send_btn.click(respond, [msg, chatbot, conv_state, xray_diag_state],
                   [chatbot, msg, conv_state])

    # ── ANALYZE X-RAY ──
    def handle_xray_upload(image):
        if image is None:
            return "", "", None
        diagnosis = analyze_xray_image(image)
        if diagnosis is None:
            return "", "❌ لم نتمكن من تحليل الصورة", None
        if diagnosis["total_findings"] == 0:
            return "", "✅ لم يتم اكتشاف أي مشاكل. اسألني أي سؤال!", None
        # Build HTML
        interactive_html = build_interactive_html(diagnosis["annotated_image"], diagnosis["hover_zones"])
        summary = f"**{diagnosis['total_findings']}** نتيجة تم اكتشافها. مرر الماوس فوق المناطق الملونة.\n\n"
        for i, d in enumerate(diagnosis["detections"], 1):
            summary += f"{i}. **{d['class_name_ar']}** ({d['class_name']}) - {d['confidence']:.0%}\n"
        summary += "\nاسألني عن أي نتيجة!"
        return interactive_html, summary, diagnosis

    analyze_btn.click(
        handle_xray_upload, [xray_image],
        [xray_interactive, xray_summary, xray_diag_state]
    )

    # ── CLEAR X-RAY ──
    def clear_xray():
        return None, "", "", None

    clear_xray_btn.click(clear_xray, None, [xray_image, xray_interactive, xray_summary, xray_diag_state])


if __name__ == "__main__":
    demo.launch(share=True, css=CUSTOM_CSS, theme=gr.themes.Soft())
