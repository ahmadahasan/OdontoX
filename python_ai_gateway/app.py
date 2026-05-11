from __future__ import annotations

import os
import re
import random
import io
import uuid
import hmac
import logging
from logging import LogRecord
from pathlib import Path

# ── Custom LogRecord factory to always include request_id ────────────────
_old_factory = logging.getLogRecordFactory()

def _default_record_factory(*args, **kwargs):
    record = _old_factory(*args, **kwargs)
    if not hasattr(record, "request_id"):
        record.request_id = "-"
    return record


logging.setLogRecordFactory(_default_record_factory)
from typing import Any, Optional

import numpy as np
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, Request, Response, UploadFile
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from ultralytics import YOLO

# ── Structured Logging ───────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [request_id=%(request_id)s] %(message)s",
)
logger = logging.getLogger("python-ai-gateway")

# ── RAG / LLM imports (optional, guarded) ────────────────────────
try:
    from langchain_openai import ChatOpenAI
    from langchain_community.embeddings import HuggingFaceEmbeddings
    from langchain_chroma import Chroma
    from langchain_core.messages import SystemMessage, HumanMessage, AIMessage

    _RAG_AVAILABLE = True
except ImportError:
    _RAG_AVAILABLE = False

load_dotenv()

app = FastAPI(title="Project Chatbot Python AI Gateway", version="0.3.0")


# ════════════════════════════════════════════════════════════════════
# 0. MIDDLEWARE
# ════════════════════════════════════════════════════════════════════

# Phase 6.1 — Internal service-to-service auth header.
_INTERNAL_AUTH_TOKEN = os.getenv("INTERNAL_AUTH_TOKEN", "").strip()
_INTERNAL_AUTH_REQUIRED = os.getenv("INTERNAL_AUTH_REQUIRED", "false").lower() == "true"
_AUTH_EXEMPT_PATHS = {"/health", "/docs", "/openapi.json"}


@app.middleware("http")
async def internal_auth_middleware(request: Request, call_next):
    if _INTERNAL_AUTH_REQUIRED and _INTERNAL_AUTH_TOKEN:
        path = request.url.path
        if path not in _AUTH_EXEMPT_PATHS:
            provided = request.headers.get("X-Internal-Auth", "")
            if not hmac.compare_digest(provided, _INTERNAL_AUTH_TOKEN):
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Missing or invalid X-Internal-Auth header"},
                )
    return await call_next(request)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    request_id = str(uuid.uuid4())[:8]
    request.state.request_id = request_id

    # Bind request_id to log records
    old_factory = logging.getLogRecordFactory()

    def record_factory(*args, **kwargs):
        record = old_factory(*args, **kwargs)
        record.request_id = request_id
        return record

    logging.setLogRecordFactory(record_factory)

    logger.info(f"Request started: {request.method} {request.url.path}")

    try:
        response: Response = await call_next(request)
        logger.info(f"Request completed: status={response.status_code}")
        response.headers["X-Request-ID"] = request_id
        return response
    except Exception as e:
        logger.error(f"Request failed: {e}")
        raise
    finally:
        logging.setLogRecordFactory(old_factory)


# ════════════════════════════════════════════════════════════════════
# 1. YOLO X-RAY SETUP (existing)
# ════════════════════════════════════════════════════════════════════
_MODEL: YOLO | None = None


class AnalyzeXrayRequest(BaseModel):
    image_path: str = Field(..., min_length=1)


def _project_root() -> Path:
    env_root = os.getenv("PROJECT_ROOT", "").strip()
    if env_root:
        return Path(env_root)
    return Path(__file__).resolve().parents[1]


def _resolve_image_path(raw_path: str) -> Path:
    candidate = Path(raw_path)
    if candidate.is_absolute():
        return candidate
    return (_project_root() / candidate).resolve()


def _model_candidates() -> list[Path]:
    env_model = os.getenv("YOLO_MODEL_PATH", "").strip()
    root = _project_root()
    candidates: list[Path] = []
    if env_model:
        candidates.append(Path(env_model))
    candidates.extend(
        [
            root / "recomendation-system" / "best.pt",
            root / "Rag_Model" / "Rag_Model" / "models" / "best.pt",
        ]
    )
    return candidates


def _get_model() -> YOLO:
    global _MODEL
    if _MODEL is not None:
        return _MODEL

    candidates = _model_candidates()
    model_path = next((p for p in candidates if p.exists()), None)
    if model_path is None:
        attempted = ", ".join(str(p) for p in candidates)
        raise HTTPException(
            status_code=503,
            detail=f"YOLO model not found. Checked: {attempted}",
        )

    _MODEL = YOLO(str(model_path))
    return _MODEL


def _normalize_detection(box: Any, image_width: int, image_height: int, label: str) -> dict[str, Any]:
    x1, y1, x2, y2 = box.xyxy[0].tolist()
    width = max(float(image_width), 1.0)
    height = max(float(image_height), 1.0)
    return {
        "condition_name": label,
        "confidence": round(float(box.conf[0]), 4),
        "x": round((x1 / width), 6),
        "y": round((y1 / height), 6),
        "w": round(((x2 - x1) / width), 6),
        "h": round(((y2 - y1) / height), 6),
    }


@app.get("/health")
def health() -> dict[str, Any]:
    rag_status = "ready" if _RAG_AVAILABLE and _rag_initialized() else "unavailable"
    scheduling_status = "ready" if _SCHEDULING_AVAILABLE else "unavailable"
    return {"ok": True, "service": "python-ai-gateway", "rag_status": rag_status, "scheduling_status": scheduling_status}


@app.post("/ai/analyze-xray")
def analyze_xray(payload: AnalyzeXrayRequest) -> dict[str, Any]:
    image_path = _resolve_image_path(payload.image_path)
    if not image_path.exists():
        raise HTTPException(status_code=404, detail=f"Image file not found: {image_path}")

    model = _get_model()
    results = model.predict(
        source=str(image_path),
        conf=0.25,
        iou=0.45,
        verbose=False,
    )

    if not results:
        return {"model_version": "yolo-unknown", "summary": "No result returned by model.", "detections": []}

    result = results[0]
    names = getattr(model, "names", {}) or {}
    image_height, image_width = result.orig_shape

    detections: list[dict[str, Any]] = []
    if result.boxes is not None:
        for box in result.boxes:
            cls_id = int(box.cls[0])
            label = str(names.get(cls_id, f"Class_{cls_id}"))
            detections.append(_normalize_detection(box, image_width, image_height, label))

    summary = (
        f"Detected {len(detections)} finding(s) from Python AI gateway."
        if detections
        else "No findings detected by Python AI gateway."
    )

    return {
        "model_version": "yolo11m-seg-bridge-v1",
        "summary": summary,
        "detections": detections,
    }


@app.post("/ai/analyze-xray-multipart")
async def analyze_xray_multipart(image: UploadFile = File(...)) -> dict[str, Any]:
    """Analyze an X-ray image uploaded as multipart/form-data (no shared filesystem needed)."""
    import tempfile

    contents = await image.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty file uploaded")

    suffix = Path(image.filename or "upload.jpg").suffix or ".jpg"
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix, prefix="xray_")
    try:
        tmp.write(contents)
        tmp.close()

        model = _get_model()
        results = model.predict(
            source=tmp.name,
            conf=0.25,
            iou=0.45,
            verbose=False,
        )

        if not results:
            return {"model_version": "yolo-unknown", "summary": "No result returned by model.", "detections": []}

        result = results[0]
        names = getattr(model, "names", {}) or {}
        image_height, image_width = result.orig_shape

        detections: list[dict[str, Any]] = []
        if result.boxes is not None:
            for box in result.boxes:
                cls_id = int(box.cls[0])
                label = str(names.get(cls_id, f"Class_{cls_id}"))
                detections.append(_normalize_detection(box, image_width, image_height, label))

        summary = (
            f"Detected {len(detections)} finding(s) from Python AI gateway."
            if detections
            else "No findings detected by Python AI gateway."
        )

        return {
            "model_version": "yolo11m-seg-bridge-v1",
            "summary": summary,
            "detections": detections,
        }
    finally:
        os.unlink(tmp.name)


# ════════════════════════════════════════════════════════════════════
# 2. RAG CHAT SETUP
# ════════════════════════════════════════════════════════════════════
_RAG_COMPONENTS: dict[str, Any] = {"initialized": False}


def _rag_initialized() -> bool:
    return _RAG_COMPONENTS.get("initialized", False)


if _RAG_AVAILABLE:
    CHROMA_DIR = os.getenv("CHROMA_DIR", str(_project_root() / "Rag_Model" / "Rag_Model" / "chroma_db"))
    EMBEDDING_MODEL_NAME = os.getenv(
        "EMBEDDING_MODEL_NAME",
        "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
    )
    LLM_MODEL = os.getenv("LLM_MODEL", "gpt-4o-mini")
    LLM_TEMPERATURE = float(os.getenv("LLM_TEMPERATURE", "0.4"))
    RETRIEVER_K = int(os.getenv("RETRIEVER_K", "6"))
    MAX_HISTORY_TURNS = int(os.getenv("MAX_HISTORY_TURNS", "8"))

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

    def detect_language(text: str) -> str:
        arabic_chars = len(re.findall(r"[؀-ۿ]", text))
        return "ar" if arabic_chars > 0 else "en"

    def normalize_input(user_input: str) -> str:
        return user_input.strip()

    def extract_greeting_and_question(user_input: str):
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
                text = (text[:idx] + text[idx + len(word) :]).strip()
                return greeting_reply, text
        return greeting_reply, text

    def is_smalltalk(text: str) -> Optional[str]:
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

    def smalltalk_reply(lang: str) -> str:
        if lang == "ar":
            replies = [
                "أنا بخير الحمد لله 😊 كيف أقدر أساعدك بخصوص أسنانك؟",
                "تمام الحمد لله 🙏 شو حابب تسأل عن أسنانك؟",
            ]
        else:
            replies = [
                "I'm doing great, thanks! 😊 How can I help you with your dental questions?",
                "All good here 🙌 What would you like to ask about your teeth?",
            ]
        return random.choice(replies)

    def is_medication_request(text: str) -> bool:
        request_patterns = [
            r"(اعطيني|وصفلي|انصحني|اكتبلي).{0,20}(دواء|علاج|مضاد|حبوب|مسكن)",
            r"شو افضل (دواء|علاج|مضاد|مسكن)",
            r"(recommend|prescribe|give me|suggest|what).{0,20}(medicine|drug|pill|antibiotic|painkiller|medication)",
            r"best (medicine|drug|antibiotic|painkiller)",
        ]
        text_lower = text.lower()
        return any(re.search(pattern, text_lower) for pattern in request_patterns)

    def remove_medication_from_response(text: str, lang: str) -> str:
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
            if lang == "ar":
                result += "\n\n⚠️ لتحديد العلاج الدوائي المناسب، يُرجى مراجعة طبيب الأسنان."
            else:
                result += "\n\n⚠️ For appropriate medication, please consult your dentist in person."
        return result

    def format_xray_context(diagnosis: Optional[dict]) -> str:
        if not diagnosis or not diagnosis.get("detections"):
            return ""
        lines = ["\n[X-RAY ANALYSIS RESULTS]"]
        lines.append(f"Total findings: {diagnosis.get('total_findings', len(diagnosis.get('detections', [])))}")
        lines.append(f"Overall severity: {diagnosis.get('overall_severity', 'unknown')}")
        lines.append("")
        for i, d in enumerate(diagnosis["detections"], 1):
            lines.append(f"Finding #{i}:")
            lines.append(f"  - Condition: {d.get('class_name', 'Unknown')} ({d.get('class_name_ar', '')})")
            lines.append(f"  - Confidence: {d.get('confidence', 0):.0%}")
            lines.append(f"  - Severity level: {d.get('severity', 'unknown')}")
            lines.append(f"  - Clinical description: {d.get('description', '')}")
            if d.get("area_percentage", 0) > 0:
                lines.append(f"  - Affected area size: {d['area_percentage']:.1f}% of the image")
            lines.append("")
        return "\n".join(lines)

    def build_message_history(chat_history: list[dict]) -> list:
        messages = [SystemMessage(content=SYSTEM_PROMPT)]
        recent = chat_history[-(MAX_HISTORY_TURNS):] if chat_history else []
        for turn in recent:
            if turn.get("role") == "user":
                messages.append(HumanMessage(content=turn["content"]))
            elif turn.get("role") == "assistant":
                messages.append(AIMessage(content=turn["content"]))
        return messages

    try:
        embedding_model = HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL_NAME)
        chroma_db = Chroma(persist_directory=CHROMA_DIR, embedding_function=embedding_model)
        retriever = chroma_db.as_retriever(search_type="mmr", search_kwargs={"k": RETRIEVER_K})
        llm = ChatOpenAI(model=LLM_MODEL, temperature=LLM_TEMPERATURE, streaming=True)
        _RAG_COMPONENTS["initialized"] = True
        _RAG_COMPONENTS["retriever"] = retriever
        _RAG_COMPONENTS["llm"] = llm
        _RAG_COMPONENTS["functions"] = {
            "detect_language": detect_language,
            "normalize_input": normalize_input,
            "extract_greeting_and_question": extract_greeting_and_question,
            "is_smalltalk": is_smalltalk,
            "smalltalk_reply": smalltalk_reply,
            "is_medication_request": is_medication_request,
            "remove_medication_from_response": remove_medication_from_response,
            "format_xray_context": format_xray_context,
            "build_message_history": build_message_history,
        }
        print(f"✅ RAG components initialized. Chroma dir: {CHROMA_DIR}")
    except BaseException as e:
        print(f"⚠️ RAG initialization failed: {e!r}")
        _RAG_COMPONENTS["initialized"] = False


# ════════════════════════════════════════════════════════════════════
# 3. RAG CHAT ENDPOINT
# ════════════════════════════════════════════════════════════════════
class ChatRagRequest(BaseModel):
    query: str = Field(..., min_length=1)
    chat_history: list[dict] = Field(default_factory=list)
    xray_context: Optional[dict] = None
    conv_id: Optional[str] = None


@app.post("/ai/chat-rag")
def chat_rag(payload: ChatRagRequest) -> dict[str, Any]:
    if not _RAG_AVAILABLE:
        raise HTTPException(status_code=503, detail="RAG dependencies not installed.")
    if not _rag_initialized():
        raise HTTPException(status_code=503, detail="RAG components not initialized. Check Chroma DB and OpenAI API key.")

    funcs = _RAG_COMPONENTS["functions"]
    detect_language = funcs["detect_language"]
    normalize_input = funcs["normalize_input"]
    extract_greeting_and_question = funcs["extract_greeting_and_question"]
    is_smalltalk = funcs["is_smalltalk"]
    smalltalk_reply = funcs["smalltalk_reply"]
    is_medication_request = funcs["is_medication_request"]
    remove_medication_from_response = funcs["remove_medication_from_response"]
    format_xray_context = funcs["format_xray_context"]
    build_message_history = funcs["build_message_history"]

    user_input = payload.query
    chat_history = payload.chat_history
    xray_diag = payload.xray_context

    # Smalltalk check
    lang = is_smalltalk(user_input)
    if lang:
        return {"response": smalltalk_reply(lang), "is_dental": True, "is_medication_blocked": False}

    # Medication block
    if is_medication_request(user_input):
        lang = detect_language(user_input)
        if lang == "ar":
            return {
                "response": "🚫 لا أستطيع وصف أو اقتراح أي دواء. الأفضل أن تستشير طبيب الأسنان مباشرة.",
                "is_dental": True,
                "is_medication_blocked": True,
            }
        else:
            return {
                "response": "🚫 I cannot prescribe or recommend any medication. It's best to consult your dentist directly.",
                "is_dental": True,
                "is_medication_blocked": True,
            }

    # Greeting check
    greeting_reply, cleaned_input = extract_greeting_and_question(user_input)
    if greeting_reply and not cleaned_input:
        lang = detect_language(user_input)
        if lang == "ar":
            return {
                "response": f"{greeting_reply}\nكيف أقدر أساعدك بخصوص أسنانك؟",
                "is_dental": True,
                "is_medication_blocked": False,
            }
        else:
            return {
                "response": f"{greeting_reply}\nHow can I help you with your dental questions?",
                "is_dental": True,
                "is_medication_blocked": False,
            }

    query_text = normalize_input(cleaned_input if cleaned_input else user_input)

    # RAG retrieval
    retriever = _RAG_COMPONENTS["retriever"]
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

    # Generate response
    llm = _RAG_COMPONENTS["llm"]
    output = ""
    for chunk in llm.stream(messages):
        if chunk.content:
            output += chunk.content

    # Apply medication filter
    lang = detect_language(output)
    final_output = remove_medication_from_response(output, lang)

    return {
        "response": final_output,
        "is_dental": True,
        "is_medication_blocked": False,
        "conv_id": payload.conv_id,
    }


@app.post("/ai/chat-rag/stream")
def chat_rag_stream(payload: ChatRagRequest) -> StreamingResponse:
    """SSE streaming variant of /ai/chat-rag. Streams tokens as they are generated."""
    if not _RAG_AVAILABLE:
        raise HTTPException(status_code=503, detail="RAG dependencies not installed.")
    if not _rag_initialized():
        raise HTTPException(status_code=503, detail="RAG components not initialized.")

    funcs = _RAG_COMPONENTS["functions"]
    detect_language = funcs["detect_language"]
    normalize_input = funcs["normalize_input"]
    extract_greeting_and_question = funcs["extract_greeting_and_question"]
    is_smalltalk = funcs["is_smalltalk"]
    smalltalk_reply = funcs["smalltalk_reply"]
    is_medication_request = funcs["is_medication_request"]
    format_xray_context = funcs["format_xray_context"]
    build_message_history = funcs["build_message_history"]

    user_input = payload.query
    chat_history = payload.chat_history
    xray_diag = payload.xray_context

    # Short-circuit responses (smalltalk, medication block, greeting-only) are sent as a single event
    lang = is_smalltalk(user_input)
    if lang:
        reply = smalltalk_reply(lang)
        return StreamingResponse(_single_event(reply), media_type="text/event-stream")

    if is_medication_request(user_input):
        lang = detect_language(user_input)
        if lang == "ar":
            reply = "لا أستطيع وصف أو اقتراح أي دواء. الأفضل أن تستشير طبيب الأسنان مباشرة."
        else:
            reply = "I cannot prescribe or recommend any medication. It's best to consult your dentist directly."
        return StreamingResponse(_single_event(reply), media_type="text/event-stream")

    greeting_reply, cleaned_input = extract_greeting_and_question(user_input)
    if greeting_reply and not cleaned_input:
        lang = detect_language(user_input)
        if lang == "ar":
            reply = f"{greeting_reply}\nكيف أقدر أساعدك بخصوص أسنانك؟"
        else:
            reply = f"{greeting_reply}\nHow can I help you with your dental questions?"
        return StreamingResponse(_single_event(reply), media_type="text/event-stream")

    query_text = normalize_input(cleaned_input if cleaned_input else user_input)

    retriever = _RAG_COMPONENTS["retriever"]
    docs = retriever.invoke(query_text)
    rag_context = "\n\n".join([d.page_content for d in docs]) if docs else ""

    xray_ctx = format_xray_context(xray_diag)

    context_block = ""
    if xray_ctx:
        context_block += xray_ctx + "\n"
    if rag_context:
        context_block += f"\n[RETRIEVED DENTAL KNOWLEDGE]\n{rag_context}\n"

    user_message_content = f"{context_block}\nPatient message: {query_text}"
    if greeting_reply:
        user_message_content = f"(Patient greeted, respond warmly first)\n{user_message_content}"

    messages = build_message_history(chat_history)
    messages.append(HumanMessage(content=user_message_content))

    def _generate():
        llm = _RAG_COMPONENTS["llm"]
        for chunk in llm.stream(messages):
            if chunk.content:
                escaped = chunk.content.replace("\n", "\\n")
                yield f"data: {escaped}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(_generate(), media_type="text/event-stream")


def _single_event(text: str):
    """Yield a complete response as a single SSE event followed by [DONE]."""
    escaped = text.replace("\n", "\\n")
    yield f"data: {escaped}\n\n"
    yield "data: [DONE]\n\n"


# ════════════════════════════════════════════════════════════════════
# 4. TREATMENT PLAN ENDPOINT
# ════════════════════════════════════════════════════════════════════
# Phase 0 safety: medication names removed (CRITICAL_RISKS.md R19).
# AI must not prescribe specific drugs. Procedures (educational) stay;
# anywhere a medication WAS listed, it is replaced with a generic
# "consult your dentist" note that reads naturally as a daily-schedule task
# (`f"Take {med}"` becomes "Take prescribed medication as directed by your dentist").
_RX_NOTE = "prescribed medication as directed by your dentist"

_TREATMENT_LOOKUP = {
    "Caries": {
        "treatment": ["Composite Filling"],
        "medications": [_RX_NOTE],
        "duration_days": 3,
    },
    "Root_Canal": {
        "treatment": ["Root Canal Therapy", "Permanent Filling"],
        "medications": [_RX_NOTE],
        "duration_days": 10,
    },
    "Impacted": {
        "treatment": ["Surgical Extraction"],
        "medications": [_RX_NOTE],
        "duration_days": 7,
    },
    "Crown": {
        "treatment": ["Crown Assessment", "Re-cementation if needed"],
        "medications": [],
        "duration_days": 2,
    },
    "Bridge": {
        "treatment": ["Bridge Integrity Check"],
        "medications": [],
        "duration_days": 2,
    },
    "Filling": {
        "treatment": ["Filling Maintenance"],
        "medications": [],
        "duration_days": 1,
    },
    "Implant": {
        "treatment": ["Implant Site Cleaning"],
        "medications": [_RX_NOTE],
        "duration_days": 5,
    },
}


def generate_treatment_plan(diagnosis: str) -> dict:
    return _TREATMENT_LOOKUP.get(
        diagnosis,
        {"treatment": ["General Consultation"], "medications": [], "duration_days": 1},
    )


def generate_schedule(plan: dict) -> list:
    from datetime import datetime, timedelta

    schedule = []
    start_date = datetime.today()

    for i in range(plan["duration_days"]):
        day = start_date + timedelta(days=i)
        tasks = [f"Take {med}" for med in plan["medications"]]

        if i == 0:
            tasks.append("Clinic Visit (Procedure)")

        if "Root Canal Therapy" in plan["treatment"] and i == 7:
            tasks.append("Follow-up Visit")

        schedule.append({"date": day.strftime("%Y-%m-%d"), "tasks": tasks})
    return schedule


class TreatmentPlanRequest(BaseModel):
    detections: list[dict] = Field(..., description="List of detection objects with condition_name")
    patient_age: Optional[int] = None


@app.post("/ai/treatment-plan")
def treatment_plan(payload: TreatmentPlanRequest) -> dict[str, Any]:
    if not payload.detections:
        return {
            "status": "success",
            "ai_report": {
                "detected_issue": "normal",
                "procedures": ["Routine Cleaning"],
                "medications": [],
            },
            "daily_schedule": generate_schedule(
                {"treatment": ["Routine Cleaning"], "medications": [], "duration_days": 1}
            ),
        }

    # Use the first detection for treatment plan (can be extended to handle multiple)
    top_detection = payload.detections[0]
    diagnosis = top_detection.get("condition_name", "Unknown")

    plan = generate_treatment_plan(diagnosis)
    schedule = generate_schedule(plan)

    return {
        "status": "success",
        "ai_report": {
            "detected_issue": diagnosis,
            "procedures": plan["treatment"],
            "medications": plan["medications"],
        },
        "daily_schedule": schedule,
    }


# ════════════════════════════════════════════════════════════════════
# 5. MOUNT DOCTOR SCHEDULING AGENT
# ════════════════════════════════════════════════════════════════════
_SCHEDULING_AVAILABLE = False

try:
    from python_ai_gateway.doctor_agent.main import app as doctor_agent_app

    app.mount("/ai/scheduling-agent", doctor_agent_app)
    _SCHEDULING_AVAILABLE = True
except ImportError as e:
    print(f"⚠️ Scheduling agent not available: {e}")
