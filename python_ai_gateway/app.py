from __future__ import annotations

import os
import re
import random
import io
import uuid
import hmac
import logging

# Single source of truth for the confidence threshold + allowed mask source.
# Loaded from OdontoX/shared/detection-constants.json by detection_constants.py.
# Import works whether the gateway is launched from inside python_ai_gateway/
# (as `uvicorn app:app`) OR from the repo root (as `uvicorn python_ai_gateway.app:app`).
try:
    from detection_constants import (  # type: ignore[import-not-found]
        MIN_DETECTION_CONFIDENCE,
        MIN_POLYGON_VERTICES,
        REAL_SEGMENTATION,
    )
except ModuleNotFoundError:
    from python_ai_gateway.detection_constants import (
        MIN_DETECTION_CONFIDENCE,
        MIN_POLYGON_VERTICES,
        REAL_SEGMENTATION,
    )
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
_AUTH_EXEMPT_PATHS = {"/health", "/docs", "/openapi.json", "/redoc"}

# Startup validation: refuse to run with an inconsistent auth configuration.
# When auth is required, the token must be set so middleware can verify it.
if _INTERNAL_AUTH_REQUIRED and not _INTERNAL_AUTH_TOKEN:
    raise RuntimeError(
        "INTERNAL_AUTH_REQUIRED=true but INTERNAL_AUTH_TOKEN is empty. "
        "Set INTERNAL_AUTH_TOKEN to a non-empty shared secret matching the "
        "OdontoX backend, or set INTERNAL_AUTH_REQUIRED=false for local dev."
    )

logger.info(
    "Internal auth: required=%s, token_configured=%s",
    _INTERNAL_AUTH_REQUIRED,
    bool(_INTERNAL_AUTH_TOKEN),
)


@app.middleware("http")
async def internal_auth_middleware(request: Request, call_next):
    if _INTERNAL_AUTH_REQUIRED:
        path = request.url.path
        if path not in _AUTH_EXEMPT_PATHS:
            # Misconfiguration guard: don't silently let traffic through.
            if not _INTERNAL_AUTH_TOKEN:
                return JSONResponse(
                    status_code=503,
                    content={"detail": "Internal auth misconfigured: token not set"},
                )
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


def _normalize_detection(
    box: Any,
    mask_xy: Any | None,
    image_width: int,
    image_height: int,
    label: str,
) -> dict[str, Any] | None:
    """Build a normalised detection dict, or None when the YOLO result lacks a
    real segmentation polygon. In production the downstream stages only
    render detections whose `mask_source` is the canonical
    REAL_SEGMENTATION constant from the shared constants JSON, so there is
    no point emitting bbox-only entries here."""
    x1, y1, x2, y2 = box.xyxy[0].tolist()
    width = max(float(image_width), 1.0)
    height = max(float(image_height), 1.0)

    # Hard gate: only emit when the model produced a real mask with enough
    # vertices to form a polygon. Everything else is dropped at this layer.
    if mask_xy is None or len(mask_xy) < MIN_POLYGON_VERTICES:
        return None
    pixel_points: list[list[float]] = [[float(p[0]), float(p[1])] for p in mask_xy]

    points = [
        [round(px / width, 6), round(py / height, 6)] for px, py in pixel_points
    ]

    return {
        "condition_name": label,
        "confidence": round(float(box.conf[0]), 4),
        "x": round((x1 / width), 6),
        "y": round((y1 / height), 6),
        "w": round(((x2 - x1) / width), 6),
        "h": round(((y2 - y1) / height), 6),
        "points": points,
        "mask_source": REAL_SEGMENTATION,
    }


@app.get("/health")
def health() -> dict[str, Any]:
    rag_status = "ready" if _RAG_AVAILABLE and _rag_initialized() else "unavailable"
    scheduling_status = "ready" if _SCHEDULING_AVAILABLE else "unavailable"
    return {"ok": True, "service": "python-ai-gateway", "rag_status": rag_status, "scheduling_status": scheduling_status}


@app.post("/ai/analyze-xray")
def analyze_xray(payload: AnalyzeXrayRequest) -> dict[str, Any]:
    image_path = _resolve_image_path(payload.image_path)
    logger.info(
        "analyze-xray: input=%r resolved=%r exists=%s project_root=%r",
        payload.image_path,
        str(image_path),
        image_path.exists(),
        str(_project_root()),
    )
    if not image_path.exists():
        # Include the raw input AND the resolved path so callers can spot
        # working-directory / shared-volume mismatches in one log line.
        raise HTTPException(
            status_code=404,
            detail=(
                f"Image file not found: {image_path} "
                f"(input={payload.image_path!r}, project_root={_project_root()})"
            ),
        )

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

    # Real segmentation polygons when the model is a -seg variant; bbox-derived
    # ellipses otherwise. We pair masks and boxes by index (ultralytics returns
    # them in matching order).
    masks_xy: list[Any] = []
    if getattr(result, "masks", None) is not None:
        masks_xy = list(getattr(result.masks, "xy", []) or [])

    # Gate #1 (Python side, earliest possible cut):
    #   - real-segmentation only (drop bbox-only items)
    #   - confidence >= MIN_DETECTION_CONFIDENCE (shared constant)
    # Everything below is dropped BEFORE returning, so the wire response
    # never carries a weak or rectangle-only detection.
    detections: list[dict[str, Any]] = []
    dropped = 0
    if result.boxes is not None:
        for i, box in enumerate(result.boxes):
            cls_id = int(box.cls[0])
            label = str(names.get(cls_id, f"Class_{cls_id}"))
            mask_xy = masks_xy[i] if i < len(masks_xy) else None
            item = _normalize_detection(box, mask_xy, image_width, image_height, label)
            if item is None:
                dropped += 1
                continue
            if item["confidence"] < MIN_DETECTION_CONFIDENCE:
                dropped += 1
                continue
            detections.append(item)
    if dropped:
        logger.info(
            "analyze-xray: dropped %d detection(s) before response "
            "(confidence < %.2f or no real mask)",
            dropped,
            MIN_DETECTION_CONFIDENCE,
        )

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
# Severity scoring (per detection) is sourced from
# `recomendation-system/recommendation.py`. The clinical-report shape
# (findings/priority/risk/status) is a verbatim port of the same script.
#
# On top of that base, this section implements a real severity-aware
# multi-session treatment planner. It does NOT use a flat
# `condition → procedure` table any more — that approach was too static
# to express dental reality (root canals, surgical extractions, and crowns
# require multiple visits across weeks; existing dental work only needs
# surveillance). Instead we keep a small, explicit `TREATMENT_TEMPLATES`
# blueprint per (condition, severity) pair, then assemble those blueprints
# into one ordered timeline driven by the actual findings.
#
# Output shape:
#   - `ai_report`            (legacy, kept stable for the existing FE)
#   - `daily_schedule`       (legacy, kept stable for the existing FE)
#   - `clinical_report`      (recommendation.py port — patient-facing risk)
#   - `estimated_sessions`   (int)            ← roadmap fields below
#   - `treatment_phases`     (list[str])
#   - `session_plan`         (list[dict])     full session-by-session journey
#   - `estimated_duration`   (str, human)
#   - `priority_order`       (list[str])
#   - `follow_up_requirements` (list[str])
#   - `clinical_reasoning`   (str, paragraph)
#
# Phase 0 safety (CRITICAL_RISKS.md R19): no specific drug names are ever
# returned. Anywhere medication is implied we use `_RX_NOTE`. Procedures
# stay verbatim (educational, not a prescription).
#
# Severity calibration (unchanged from previous integration):
#   - When a detection has normalized bbox `w` and `h` (the analyze-xray
#     endpoint emits them), severity uses `area_norm * confidence` with
#     thresholds rescaled from recommendation.py's 3000/12000 pixel
#     thresholds at the model's 640x640 inference size.
#   - When bbox is absent (legacy path that read only condition_name +
#     confidence from MySQL `detections`), we fall back to confidence-only
#     buckets calibrated above the MIN_DETECTION_CONFIDENCE = 0.6 floor.
from collections import defaultdict
from datetime import datetime, timedelta

_RX_NOTE = "prescribed medication as directed by your dentist"

# Normalized-space severity thresholds derived from
#   recommendation.py: score = (pixel_w * pixel_h) * conf, mild<3000, moderate<12000
# at inference size 640x640. Convert to normalized (w*h) area:
#   3000 / (640*640)   ≈ 0.007324    (mild upper bound)
#   12000 / (640*640)  ≈ 0.029297    (moderate upper bound)
_SEVERITY_THRESHOLD_MILD_NORM = 3000.0 / (640.0 * 640.0)
_SEVERITY_THRESHOLD_MODERATE_NORM = 12000.0 / (640.0 * 640.0)

# Confidence-only fallback (no bbox available). Buckets sit above the
# MIN_DETECTION_CONFIDENCE = 0.6 floor enforced by the analyze-xray gate.
_SEVERITY_THRESHOLD_MILD_CONF = 0.7
_SEVERITY_THRESHOLD_MODERATE_CONF = 0.85

# Canonical condition labels emitted by the YOLO model. Used for
# case-insensitive normalization of incoming `condition_name` strings.
_CANONICAL_CONDITIONS = (
    "Caries",
    "Root_Canal",
    "Impacted",
    "Crown",
    "Bridge",
    "Filling",
    "Implant",
)


def _severity_for_detection(d: dict) -> tuple[str, int, float]:
    """Return (severity_label, severity_score, raw_score) for a detection.

    Mirrors recommendation.py.get_severity but adapted to normalized bbox
    coordinates produced by /ai/analyze-xray. Falls back to a confidence-only
    bucketing when bbox `w`/`h` are not present.
    """
    try:
        conf = float(d.get("confidence", 0.0))
    except (TypeError, ValueError):
        conf = 0.0

    w = d.get("w")
    h = d.get("h")
    if w is not None and h is not None:
        try:
            area_norm = float(w) * float(h)
        except (TypeError, ValueError):
            area_norm = 0.0
        score = area_norm * conf
        if score < _SEVERITY_THRESHOLD_MILD_NORM:
            return "mild", 1, score
        if score < _SEVERITY_THRESHOLD_MODERATE_NORM:
            return "moderate", 2, score
        return "severe", 3, score

    # Confidence-only fallback
    if conf < _SEVERITY_THRESHOLD_MILD_CONF:
        return "mild", 1, conf
    if conf < _SEVERITY_THRESHOLD_MODERATE_CONF:
        return "moderate", 2, conf
    return "severe", 3, conf


def _normalize_condition_for_lookup(name: str) -> str:
    """Map a free-form condition_name onto a canonical class label.

    Detections may arrive with original casing ("Caries", "Root_Canal")
    from the analyze-xray endpoint, or lowercased from
    clinical_report.findings. Returns "" when no canonical match is found.
    """
    if not name:
        return ""
    key_lower = str(name).strip().lower()
    for k in _CANONICAL_CONDITIONS:
        if k.lower() == key_lower:
            return k
    return ""


def _generate_clinical_report(detections: list[dict], patient_age: Optional[int]) -> dict:
    """Verbatim port of recommendation.py.generate_clinical_report.

    Groups detections by condition_name (lowercased to match the source
    script's output), assigns priority + recommended_action, and aggregates
    overall_risk + patient_status (Low/Moderate/High Risk).
    """
    grouped: dict[str, list[dict]] = defaultdict(list)
    for d in detections:
        condition = str(d.get("condition_name", "")).strip().lower()
        if not condition:
            continue
        sev_label, sev_score, _ = _severity_for_detection(d)
        try:
            conf = float(d.get("confidence", 0.0))
        except (TypeError, ValueError):
            conf = 0.0
        grouped[condition].append(
            {
                "severity": sev_label,
                "severity_score": sev_score,
                "confidence": round(conf, 2),
            }
        )

    findings: list[dict] = []
    overall_risk = 0

    for condition, items in grouped.items():
        count = len(items)
        max_sev_item = max(items, key=lambda x: x["severity_score"])
        severity_score = max_sev_item["severity_score"]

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

        findings.append(
            {
                "condition": condition,
                "count": count,
                "priority": priority,
                "recommended_action": action,
                "risk_score": round(risk, 2),
                "max_confidence": max_sev_item["confidence"],
            }
        )

    if overall_risk < 10:
        status = "Low Risk"
    elif overall_risk < 25:
        status = "Moderate Risk"
    else:
        status = "High Risk"

    return {
        "patient_age": patient_age,
        "overall_risk": round(overall_risk, 2),
        "patient_status": status,
        "findings": findings,
    }


# ── Multi-session treatment templates ──────────────────────────────────
#
# Indexed by `(canonical_condition, severity_label)`. A template whose
# severity is `None` is a wildcard match for every severity (used by
# existing-restoration findings whose plan is the same regardless of how
# big the area looks on the panoramic).
#
# Each template is a self-contained mini-plan:
#   phase            high-level treatment phase (used in summary + UI grouping)
#   priority         1 (most urgent) … 5 (least urgent). Drives ordering.
#   sessions         ordered list of in-clinic visits. Each session is:
#       title            one-line label rendered to the patient
#       steps            bullet steps performed in that session
#       duration_minutes typical chair time for one tooth
#       wait_days_after  days to wait BEFORE the next session in this chain
#                        (the last session's value is used as the gap
#                        before the NEXT condition's first session)
#       reasoning        why this session is required at this point
#   follow_up        long-horizon reviews (post-completion checkups)
#
# Adding a new (condition, severity) here is the only place the planner
# needs to be touched — no other code references condition strings.
TREATMENT_TEMPLATES: dict[tuple[str, Optional[str]], dict] = {
    # ── Caries ─────────────────────────────────────────────────────────
    ("Caries", "severe"): {
        "phase": "Stabilization",
        "priority": 1,
        "sessions": [
            {
                "title": "Emergency evaluation + pain management",
                "steps": [
                    "Clinical examination and pain assessment",
                    "Diagnostic radiograph",
                    "Temporary pain control measures",
                    "Oral hygiene briefing",
                ],
                "duration_minutes": 30,
                "wait_days_after": 2,
                "reasoning": (
                    "Severe decay can involve the dental pulp and cause acute pain; "
                    "stabilizing symptoms first prevents an emergency presentation later."
                ),
            },
            {
                "title": "Root canal treatment",
                "steps": [
                    "Local anesthesia",
                    "Access cavity preparation",
                    "Pulp extirpation",
                    "Canal cleaning, shaping and disinfection",
                ],
                "duration_minutes": 90,
                "wait_days_after": 7,
                "reasoning": (
                    "Once the pulp is removed and the canals are cleaned, the tooth can "
                    "be sealed in a controlled, sterile state."
                ),
            },
            {
                "title": "Root canal obturation + temporary restoration",
                "steps": [
                    "Final canal filling (gutta-percha + sealer)",
                    "Core build-up",
                    "Temporary crown placement",
                    "Bite check",
                ],
                "duration_minutes": 60,
                "wait_days_after": 14,
                "reasoning": (
                    "Permanently seals the canal system and protects the tooth while the "
                    "definitive crown is being fabricated."
                ),
            },
            {
                "title": "Permanent crown placement",
                "steps": [
                    "Try-in and shade verification",
                    "Definitive cementation",
                    "Occlusal adjustment",
                ],
                "duration_minutes": 45,
                "wait_days_after": 0,
                "reasoning": (
                    "An endodontically-treated tooth needs full coronal coverage to prevent "
                    "fracture and restore long-term function."
                ),
            },
        ],
        "follow_up": [
            "6-month clinical and radiographic review",
            "Annual periapical radiograph",
        ],
    },
    ("Caries", "moderate"): {
        "phase": "Restoration",
        "priority": 3,
        "sessions": [
            {
                "title": "Composite filling",
                "steps": [
                    "Local anesthesia (if indicated)",
                    "Caries removal and cavity preparation",
                    "Adhesive composite layering",
                    "Polishing and bite adjustment",
                ],
                "duration_minutes": 45,
                "wait_days_after": 0,
                "reasoning": (
                    "Removes the active decay and restores tooth structure with bonded "
                    "composite before the lesion progresses to the pulp."
                ),
            },
        ],
        "follow_up": ["6-month routine checkup"],
    },
    ("Caries", "mild"): {
        "phase": "Preventive",
        "priority": 4,
        "sessions": [
            {
                "title": "Preventive care visit",
                "steps": [
                    "Professional cleaning",
                    "Topical fluoride application",
                    "Oral hygiene instruction",
                    "Diet and brushing-technique counselling",
                ],
                "duration_minutes": 30,
                "wait_days_after": 0,
                "reasoning": (
                    "Early-stage caries can often be remineralized with topical fluoride "
                    "and improved hygiene before invasive treatment is needed."
                ),
            },
        ],
        "follow_up": ["3-month preventive review"],
    },
    # ── Root_Canal (existing root-canal-treated tooth) ─────────────────
    ("Root_Canal", "severe"): {
        "phase": "Stabilization",
        "priority": 2,
        "sessions": [
            {
                "title": "Endodontic re-evaluation",
                "steps": [
                    "Clinical and percussion examination",
                    "Periapical radiograph",
                    "Vitality testing of adjacent teeth",
                    "Discussion of re-treatment vs. extraction",
                ],
                "duration_minutes": 30,
                "wait_days_after": 7,
                "reasoning": (
                    "A failing root canal needs imaging and clinical correlation before "
                    "deciding between re-treatment and extraction with later replacement."
                ),
            },
            {
                "title": "Root canal re-treatment OR extraction",
                "steps": [
                    "Local anesthesia",
                    "Removal of existing root-filling material",
                    "Re-instrumentation and disinfection (or surgical extraction)",
                    "Interim sealing or socket management",
                ],
                "duration_minutes": 90,
                "wait_days_after": 14,
                "reasoning": (
                    "Removes contaminated root-filling material and re-establishes a "
                    "sterile canal — or removes the tooth if it cannot be saved."
                ),
            },
            {
                "title": "Final restoration",
                "steps": [
                    "Core build-up",
                    "Crown preparation",
                    "Crown try-in and cementation",
                ],
                "duration_minutes": 60,
                "wait_days_after": 0,
                "reasoning": (
                    "An endodontically-retreated tooth requires full cuspal coverage to "
                    "withstand normal occlusal loading."
                ),
            },
        ],
        "follow_up": [
            "6-month radiographic review",
            "Annual periapical follow-up",
        ],
    },
    ("Root_Canal", "moderate"): {
        "phase": "Maintenance",
        "priority": 4,
        "sessions": [
            {
                "title": "Endodontic surveillance review",
                "steps": [
                    "Periapical radiograph",
                    "Percussion and palpation tests",
                    "Coronal-restoration integrity check",
                ],
                "duration_minutes": 20,
                "wait_days_after": 0,
                "reasoning": (
                    "Routine surveillance of an existing root-canal-treated tooth confirms "
                    "the apical area is healing as expected."
                ),
            },
        ],
        "follow_up": ["12-month review"],
    },
    ("Root_Canal", "mild"): {
        "phase": "Maintenance",
        "priority": 5,
        "sessions": [
            {
                "title": "Routine endodontic check",
                "steps": [
                    "Visual inspection",
                    "Bite check",
                ],
                "duration_minutes": 15,
                "wait_days_after": 0,
                "reasoning": (
                    "Asymptomatic root-canal-treated tooth — quick visual surveillance is "
                    "sufficient at this stage."
                ),
            },
        ],
        "follow_up": ["12-month review"],
    },
    # ── Impacted tooth (severity does not change the management) ──────
    ("Impacted", None): {
        "phase": "Surgical",
        "priority": 1,
        "sessions": [
            {
                "title": "Surgical extraction of impacted tooth",
                "steps": [
                    "Pre-operative imaging review (CBCT if available)",
                    "Local anesthesia",
                    "Surgical access and extraction",
                    "Suturing",
                    "Post-operative instructions",
                ],
                "duration_minutes": 60,
                "wait_days_after": 7,
                "reasoning": (
                    "Impacted teeth can damage adjacent roots, harbor infection and cause "
                    "cyst formation; surgical removal is the standard of care."
                ),
            },
            {
                "title": "Post-operative review",
                "steps": [
                    "Suture removal",
                    "Healing assessment",
                    "Pain and swelling check",
                    "Reinforcement of post-op hygiene",
                ],
                "duration_minutes": 20,
                "wait_days_after": 21,
                "reasoning": (
                    "Confirms uneventful healing and rules out dry socket or infection "
                    "before the patient resumes normal function."
                ),
            },
        ],
        "follow_up": ["1-month post-operative review"],
    },
    # ── Existing restorations: maintenance only ───────────────────────
    ("Crown", None): {
        "phase": "Maintenance",
        "priority": 4,
        "sessions": [
            {
                "title": "Crown integrity check",
                "steps": [
                    "Margin and seating assessment",
                    "Adjacent-caries screening",
                    "Bite check",
                    "Re-cementation if loose",
                ],
                "duration_minutes": 30,
                "wait_days_after": 0,
                "reasoning": (
                    "Existing crown — routine surveillance to catch marginal breakdown "
                    "or recurrent caries early."
                ),
            },
        ],
        "follow_up": ["12-month review"],
    },
    ("Bridge", None): {
        "phase": "Maintenance",
        "priority": 4,
        "sessions": [
            {
                "title": "Bridge integrity check",
                "steps": [
                    "Abutment health and mobility check",
                    "Margin and pontic-fit assessment",
                    "Pontic-area hygiene review",
                ],
                "duration_minutes": 30,
                "wait_days_after": 0,
                "reasoning": (
                    "Existing bridge — verify that the abutments are healthy and the "
                    "pontic is hygienically maintainable."
                ),
            },
        ],
        "follow_up": ["12-month review"],
    },
    ("Filling", None): {
        "phase": "Maintenance",
        "priority": 5,
        "sessions": [
            {
                "title": "Filling maintenance",
                "steps": [
                    "Restoration integrity check",
                    "Margin polishing",
                    "Recurrent-caries screen",
                ],
                "duration_minutes": 20,
                "wait_days_after": 0,
                "reasoning": (
                    "Existing filling — routine surveillance for marginal breakdown or "
                    "recurrent caries before invasive re-treatment is needed."
                ),
            },
        ],
        "follow_up": ["6-month review"],
    },
    ("Implant", None): {
        "phase": "Maintenance",
        "priority": 4,
        "sessions": [
            {
                "title": "Peri-implant maintenance",
                "steps": [
                    "Plaque and bleeding-on-probing assessment",
                    "Probing depth measurement",
                    "Professional cleaning around the implant",
                    "Hygiene reinforcement",
                ],
                "duration_minutes": 30,
                "wait_days_after": 0,
                "reasoning": (
                    "Implants need specialised hygiene to prevent peri-implant mucositis "
                    "from progressing to peri-implantitis and bone loss."
                ),
            },
        ],
        "follow_up": ["3-month peri-implant maintenance"],
    },
}


# Used when no detections are flagged: a single routine recall visit.
_ROUTINE_VISIT_ITEM: dict = {
    "condition": "Routine",
    "severity_label": "n/a",
    "severity_score": 0,
    "count": 0,
    "max_confidence": 0.0,
    "phase": "Maintenance",
    "priority": 5,
    "sessions": [
        {
            "title": "Routine cleaning + checkup",
            "steps": [
                "Comprehensive clinical examination",
                "Scaling and polishing",
                "Oral hygiene review",
                "Caries-risk assessment",
            ],
            "duration_minutes": 45,
            "wait_days_after": 0,
            "reasoning": (
                "No active findings were flagged on the panoramic — this visit keeps "
                "the patient on a preventive recall path."
            ),
        }
    ],
    "follow_up": ["6-month recall"],
}


# Default template for unknown conditions (defensive — should not fire in
# practice because the detector only emits canonical labels).
_DEFAULT_TEMPLATE: dict = {
    "phase": "Maintenance",
    "priority": 4,
    "sessions": [
        {
            "title": "General clinical evaluation",
            "steps": [
                "Clinical examination",
                "Radiographic correlation",
                "Treatment-need triage",
            ],
            "duration_minutes": 30,
            "wait_days_after": 0,
            "reasoning": (
                "Finding could not be matched to a specific template — a clinician needs "
                "to inspect the area and decide on management."
            ),
        }
    ],
    "follow_up": ["Routine 6-month review"],
}


def _get_template(condition_canonical: str, severity_label: str) -> dict:
    """Look up a treatment template, preferring exact (cond, sev) match."""
    exact = TREATMENT_TEMPLATES.get((condition_canonical, severity_label))
    if exact is not None:
        return exact
    wildcard = TREATMENT_TEMPLATES.get((condition_canonical, None))
    if wildcard is not None:
        return wildcard
    return _DEFAULT_TEMPLATE


def _build_treatment_items(detections: list[dict]) -> list[dict]:
    """Group raw detections into one planning item per (canonical) condition.

    The worst severity across occurrences drives template selection (so a
    patient with one severe + two moderate cavities is planned for the
    severe pathway). `count` carries the total occurrences so the timeline
    can convey "multiple sites" in titles and reasoning.
    """
    grouped: dict[str, list[dict]] = defaultdict(list)
    for d in detections:
        canonical = _normalize_condition_for_lookup(d.get("condition_name", ""))
        if not canonical:
            continue
        sev_label, sev_score, _ = _severity_for_detection(d)
        try:
            conf = float(d.get("confidence", 0.0))
        except (TypeError, ValueError):
            conf = 0.0
        grouped[canonical].append(
            {
                "sev_label": sev_label,
                "sev_score": sev_score,
                "confidence": conf,
            }
        )

    items: list[dict] = []
    for canonical, occurrences in grouped.items():
        worst = max(occurrences, key=lambda x: (x["sev_score"], x["confidence"]))
        template = _get_template(canonical, worst["sev_label"])
        items.append(
            {
                "condition": canonical,
                "severity_label": worst["sev_label"],
                "severity_score": worst["sev_score"],
                "count": len(occurrences),
                "max_confidence": round(worst["confidence"], 2),
                "phase": template["phase"],
                "priority": template["priority"],
                "sessions": [dict(s) for s in template["sessions"]],
                "follow_up": list(template.get("follow_up", [])),
            }
        )

    # Order:
    #   priority asc       (1 = most urgent first)
    #   severity_score desc (within same priority, severe before moderate)
    #   condition name      (deterministic tiebreak)
    items.sort(key=lambda x: (x["priority"], -x["severity_score"], x["condition"]))
    return items


def _annotate_session_for_count(session: dict, item: dict) -> dict:
    """Annotate a session title/reasoning when the condition has multiple sites.

    Caries and existing-restoration items can have N occurrences; we don't
    multiply the number of sessions (that would be over-precise without
    quadrant info), but we make the count visible so the dentist and
    patient know what to expect chair-time-wise.
    """
    annotated = dict(session)
    annotated["steps"] = list(session.get("steps", []))
    if item["count"] > 1:
        annotated["title"] = f"{session['title']} ({item['count']} sites)"
        extra = (
            f" Multiple sites of {item['condition'].lower().replace('_', ' ')} "
            f"were detected — total chair-time may extend across visits depending "
            f"on quadrant distribution."
        )
        annotated["reasoning"] = (session.get("reasoning") or "") + extra
        # Roughly scale duration with count, but cap so we don't promise an
        # unrealistic 4-hour appointment. Real splits happen in the chair.
        base_minutes = int(session.get("duration_minutes", 30))
        annotated["estimated_minutes"] = min(120, base_minutes + (item["count"] - 1) * 15)
    else:
        annotated["estimated_minutes"] = int(session.get("duration_minutes", 30))
    return annotated


def _build_session_timeline(items: list[dict], today: Optional[datetime] = None) -> list[dict]:
    """Concatenate per-condition session chains into one ordered timeline.

    Sessions for higher-priority items are scheduled first. Within a chain
    we honour each session's `wait_days_after`. Between chains we add a
    2-day buffer so two demanding procedures aren't booked back-to-back.
    The first session is always scheduled for `today` (offset 0).
    """
    start = today or datetime.today()
    timeline: list[dict] = []
    cumulative_days = 0

    for item in items:
        for sess in item["sessions"]:
            session_date = start + timedelta(days=cumulative_days)
            annotated = _annotate_session_for_count(sess, item)
            timeline.append(
                {
                    "session_number": len(timeline) + 1,
                    "phase": item["phase"],
                    "target_condition": item["condition"],
                    "target_severity": item["severity_label"],
                    "target_count": item["count"],
                    "title": annotated["title"],
                    "steps": annotated["steps"],
                    "estimated_minutes": annotated["estimated_minutes"],
                    "suggested_date": session_date.strftime("%Y-%m-%d"),
                    "reasoning": annotated.get("reasoning", ""),
                }
            )
            cumulative_days += int(sess.get("wait_days_after", 0))
        # Cross-condition buffer so two heavy chains aren't stacked back-to-back
        cumulative_days += 2

    return timeline


def _estimate_duration(timeline: list[dict]) -> str:
    """Human-readable estimate of total treatment duration."""
    if not timeline:
        return "no active treatment required"
    if len(timeline) == 1:
        return "1 day (single visit)"

    dates = [datetime.strptime(s["suggested_date"], "%Y-%m-%d") for s in timeline]
    span_days = (max(dates) - min(dates)).days
    if span_days <= 7:
        return "approximately 1 week"
    if span_days <= 14:
        return "approximately 2 weeks"
    if span_days <= 35:
        weeks = max(2, round(span_days / 7))
        return f"approximately {weeks} weeks"
    if span_days <= 90:
        months = round(span_days / 30)
        return f"approximately {months} month{'s' if months > 1 else ''}"
    months = round(span_days / 30)
    return f"approximately {months} months"


def _build_priority_order(items: list[dict]) -> list[str]:
    """Return condition labels in the order they should be addressed.

    The Routine pseudo-item is intentionally excluded — when no findings
    are present there is nothing to "prioritize", and an empty list lets
    the FE branch on it cleanly.
    """
    return [
        f"{item['condition']} ({item['severity_label']})"
        for item in items
        if item["condition"] != "Routine"
    ]


def _build_treatment_phases(items: list[dict]) -> list[str]:
    """Distinct phases preserving the order in which they appear."""
    seen: set[str] = set()
    phases: list[str] = []
    for item in items:
        if item["phase"] not in seen:
            seen.add(item["phase"])
            phases.append(item["phase"])
    return phases


def _build_follow_up_list(items: list[dict]) -> list[str]:
    """Distinct follow-up requirements preserving order."""
    seen: set[str] = set()
    follow_ups: list[str] = []
    for item in items:
        for fu in item["follow_up"]:
            if fu not in seen:
                seen.add(fu)
                follow_ups.append(fu)
    return follow_ups


def _build_clinical_reasoning(items: list[dict], timeline: list[dict]) -> str:
    """Compose a paragraph explaining why the plan is ordered this way.

    Reads more like a clinician hand-off note than a static template — the
    sentences fire only when the corresponding finding category is present.
    """
    if not items or items[0]["condition"] == "Routine":
        return (
            "No active findings were flagged on the panoramic. A routine cleaning "
            "and 6-month recall is recommended to keep the patient on a "
            "preventive trajectory. All recommendations are AI-generated and must "
            "be confirmed by a qualified dentist."
        )

    parts: list[str] = []
    severe = [i for i in items if i["severity_score"] == 3]
    if severe:
        names = ", ".join(i["condition"].lower().replace("_", " ") for i in severe)
        parts.append(
            f"Severe finding(s) ({names}) require urgent stabilization and pain "
            "control before any elective work is started."
        )

    impacted = [i for i in items if i["condition"] == "Impacted"]
    if impacted:
        parts.append(
            "Impacted teeth are flagged for surgical management — leaving them "
            "in place increases the risk of damage to adjacent roots, infection "
            "and cyst formation."
        )

    moderate_restorative = [
        i for i in items if i["severity_score"] == 2 and i["condition"] == "Caries"
    ]
    if moderate_restorative:
        parts.append(
            "Moderate caries lesions are scheduled after stabilization — "
            "restorative work needs a stable, asymptomatic environment to bond "
            "predictably."
        )

    mild_caries = [
        i for i in items if i["severity_score"] == 1 and i["condition"] == "Caries"
    ]
    if mild_caries:
        parts.append(
            "Early-stage (mild) caries can often be remineralized with topical "
            "fluoride and improved hygiene rather than restorative drilling."
        )

    rct_severe = [i for i in items if i["condition"] == "Root_Canal" and i["severity_score"] == 3]
    if rct_severe:
        parts.append(
            "Existing root-canal-treated teeth showing failure signs need "
            "imaging and a re-treatment-vs-extraction decision before any "
            "definitive crown work."
        )

    maintenance = [i for i in items if i["priority"] >= 4 and i["condition"] != "Caries"]
    if maintenance:
        parts.append(
            "Existing dental work (fillings, crowns, bridges, implants) is "
            "scheduled for surveillance and routine maintenance — no active "
            "treatment is required there at this time."
        )

    parts.append(
        f"Total estimated journey: {len(timeline)} session(s) over "
        f"{_estimate_duration(timeline)}. All recommendations are AI-generated "
        "and must be confirmed by a qualified dentist before any procedure."
    )
    return " ".join(parts)


def _build_legacy_ai_report(items: list[dict], timeline: list[dict]) -> dict:
    """Backward-compat shape consumed by the existing chat-assistant UI.

    `procedures` is now the ordered list of session titles (so the existing
    "Procedures" panel reads as a roadmap) instead of a flat per-condition
    procedure list. `medications` flips to the generic prescribed-by-dentist
    note only when the plan crosses Stabilization or Surgical phases.
    """
    if not items or items[0]["condition"] == "Routine":
        return {
            "detected_issue": "normal",
            "procedures": ["Routine cleaning + checkup"],
            "medications": [],
        }
    top = items[0]
    procedures = [s["title"] for s in timeline]
    needs_meds = any(
        item["phase"] in ("Stabilization", "Surgical") for item in items
    )
    medications = [_RX_NOTE] if needs_meds else []
    return {
        "detected_issue": top["condition"],
        "procedures": procedures,
        "medications": medications,
    }


def _build_legacy_daily_schedule(timeline: list[dict]) -> list[dict]:
    """Backward-compat daily schedule. One entry per session date."""
    if not timeline:
        return [
            {
                "date": datetime.today().strftime("%Y-%m-%d"),
                "tasks": ["Routine cleaning + checkup"],
            }
        ]
    schedule_by_date: dict[str, list[str]] = defaultdict(list)
    for sess in timeline:
        schedule_by_date[sess["suggested_date"]].append(
            f"Session {sess['session_number']}: {sess['title']}"
        )
    return [
        {"date": date, "tasks": tasks}
        for date, tasks in sorted(schedule_by_date.items())
    ]


class TreatmentPlanRequest(BaseModel):
    detections: list[dict] = Field(
        ...,
        description=(
            "Detection objects. Required: condition_name, confidence. "
            "Optional bbox: x, y, w, h (normalized [0,1]). When bbox is "
            "present, severity uses area*conf; otherwise confidence-only."
        ),
    )
    patient_age: Optional[int] = None


@app.post("/ai/treatment-plan")
def treatment_plan(payload: TreatmentPlanRequest) -> dict[str, Any]:
    detections = payload.detections or []

    # Build planning items. When no detections are present we fall back to
    # the routine-recall pseudo-item so the response is still a fully
    # populated treatment plan — never an empty/null mess for the FE.
    items = _build_treatment_items(detections)
    if not items:
        items = [_ROUTINE_VISIT_ITEM]

    timeline = _build_session_timeline(items)
    clinical_report = _generate_clinical_report(detections, payload.patient_age)

    return {
        "status": "success",
        # ── Backward-compat fields (existing FE in ChatAssistantPage.tsx) ──
        "ai_report": _build_legacy_ai_report(items, timeline),
        "daily_schedule": _build_legacy_daily_schedule(timeline),
        "clinical_report": clinical_report,
        # ── Rich treatment-planning fields (new) ───────────────────────────
        "estimated_sessions": len(timeline),
        "treatment_phases": _build_treatment_phases(items),
        "session_plan": timeline,
        "estimated_duration": _estimate_duration(timeline),
        "priority_order": _build_priority_order(items),
        "follow_up_requirements": _build_follow_up_list(items),
        "clinical_reasoning": _build_clinical_reasoning(items, timeline),
    }


# ════════════════════════════════════════════════════════════════════
# 5. MOUNT DOCTOR SCHEDULING AGENT
# ════════════════════════════════════════════════════════════════════
_SCHEDULING_AVAILABLE = False

# Mount the LangGraph scheduling agent at /ai/scheduling-agent (per
# docs/architecture/langgraph_architecture.md + docs/PROJECT_BRAIN.md).
# The import works whether the gateway is launched from inside
# python_ai_gateway/ or from the repo root.
try:
    try:
        from doctor_agent.main import app as doctor_agent_app  # type: ignore[import-not-found]
    except ModuleNotFoundError:
        from python_ai_gateway.doctor_agent.main import app as doctor_agent_app

    app.mount("/ai/scheduling-agent", doctor_agent_app)
    _SCHEDULING_AVAILABLE = True
    logger.info("Scheduling agent mounted at /ai/scheduling-agent")
except Exception as e:
    print(f"⚠️ Scheduling agent not available: {e}")
    logger.warning("Scheduling agent NOT mounted: %s", e)
