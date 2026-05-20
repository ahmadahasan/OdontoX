from __future__ import annotations

import os
import re
import random
import io
import uuid
import hmac
import logging
import json
import threading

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
    rag_initialized = bool(_RAG_AVAILABLE and _rag_initialized())
    rag_initializing = bool(_RAG_COMPONENTS.get("initializing"))
    rag_status = "ready" if rag_initialized else "initializing" if rag_initializing else "unavailable"
    scheduling_status = "ready" if _SCHEDULING_AVAILABLE else "unavailable"
    return {
        "ok": True,
        "service": "python-ai-gateway",
        "rag_status": rag_status,
        "rag_initialized": rag_initialized,
        "rag_initializing": rag_initializing,
        "rag_warmup_enabled": _rag_startup_warmup_enabled(),
        "rag_warmup_mode": _rag_startup_warmup_mode(),
        "rag_last_error": _sanitize_status_error(_RAG_COMPONENTS.get("last_error")),
        "scheduling_status": scheduling_status,
    }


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
        masks_xy: list[Any] = []
        if getattr(result, "masks", None) is not None:
            masks_xy = list(getattr(result.masks, "xy", []) or [])

        if result.boxes is not None:
            for i, box in enumerate(result.boxes):
                cls_id = int(box.cls[0])
                label = str(names.get(cls_id, f"Class_{cls_id}"))
                mask_xy = masks_xy[i] if i < len(masks_xy) else None
                item = _normalize_detection(box, mask_xy, image_width, image_height, label)
                if item is not None and item["confidence"] >= MIN_DETECTION_CONFIDENCE:
                    detections.append(item)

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
_RAG_COMPONENTS: dict[str, Any] = {
    "initialized": False,
    "initializing": False,
    "last_error": None,
}
_RAG_INIT_LOCK = threading.Lock()


def _rag_initialized() -> bool:
    return _RAG_COMPONENTS.get("initialized", False)


def _env_bool(name: str, default: str = "false") -> bool:
    return os.getenv(name, default).strip().lower() == "true"


def _rag_startup_warmup_enabled() -> bool:
    return _env_bool("RAG_STARTUP_WARMUP", os.getenv("EAGER_RAG_INIT", "false"))


def _rag_startup_warmup_mode() -> str:
    value = os.getenv("RAG_STARTUP_WARMUP_MODE", "background").strip().lower()
    return value if value in {"background", "blocking"} else "background"


def _sanitize_status_error(value: Any) -> Optional[str]:
    if not value:
        return None
    text = str(value)
    token = _INTERNAL_AUTH_TOKEN
    if token:
        text = text.replace(token, "[redacted]")
    text = re.sub(r"(?i)(api[_-]?key|token|secret)=([^\\s,;]+)", r"\1=[redacted]", text)
    return text[:300]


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
   - For follow-up questions, answer the latest question directly. Do not repeat the full X-ray findings unless the patient explicitly asks for all findings/details.
   - If findings were already discussed, mention only the relevant concern in one short sentence, then give practical next steps.
   - Use the AI-assisted disclaimer during the first/full X-ray explanation. In follow-ups, do not repeat the disclaimer unless the answer depends on uncertainty or image interpretation.

5. USE CONTEXT: Prioritize the retrieved dental knowledge context. If context is insufficient but the question is dental-related, answer from your general dental knowledge.

6. UNCERTAINTY: If unsure, recommend visiting a dentist for a proper diagnosis.

7. AI DISCLAIMER: When discussing X-ray results, remind the patient that this is an AI-assisted analysis and a dentist should confirm the findings.

8. TONE: Keep replies concise, calm, and conversational. Avoid robotic template endings such as "if you have any other questions..." unless the user explicitly asks to continue. Do not repeat dentist-referral wording multiple times in the same answer. Use practical patient-friendly phrasing instead of formal medical boilerplate.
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

    def _initialize_rag_components_once() -> bool:
        """Load RAG dependencies only when a RAG endpoint actually needs them.

        Treatment plans are deterministic and do not need embeddings, Chroma, or
        OpenAI. Startup warmup may call this in the background or blocking mode,
        while chat endpoints use the same lock as a lazy fallback.
        """
        if _RAG_COMPONENTS.get("initialized"):
            return True

        with _RAG_INIT_LOCK:
            if _RAG_COMPONENTS.get("initialized"):
                return True

            _RAG_COMPONENTS["initializing"] = True
            _RAG_COMPONENTS["last_error"] = None
            try:
                logger.info("RAG initialization started. Chroma dir: %s", CHROMA_DIR)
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
                logger.info("RAG components initialized successfully. Chroma dir: %s", CHROMA_DIR)
                return True
            except BaseException as e:
                sanitized = _sanitize_status_error(repr(e))
                logger.warning("RAG initialization failed: %s", sanitized)
                _RAG_COMPONENTS["initialized"] = False
                _RAG_COMPONENTS["last_error"] = sanitized
                return False
            finally:
                _RAG_COMPONENTS["initializing"] = False

else:
    def _initialize_rag_components_once() -> bool:
        _RAG_COMPONENTS["last_error"] = "RAG dependencies not installed."
        return False


def _run_rag_startup_warmup() -> None:
    if not _RAG_AVAILABLE:
        _RAG_COMPONENTS["last_error"] = "RAG dependencies not installed."
        logger.info("RAG startup warmup skipped: dependencies are unavailable.")
        return

    logger.info("RAG startup warmup started in %s mode.", _rag_startup_warmup_mode())
    ok = _initialize_rag_components_once()
    if ok:
        logger.info("RAG startup warmup completed successfully.")
    else:
        logger.warning("RAG startup warmup failed; chat endpoints will retry lazily.")


@app.on_event("startup")
def rag_startup_warmup() -> None:
    if not _rag_startup_warmup_enabled():
        logger.info("RAG startup warmup disabled; lazy initialization remains available.")
        return

    mode = _rag_startup_warmup_mode()
    if mode == "blocking":
        _run_rag_startup_warmup()
        return

    thread = threading.Thread(
        target=_run_rag_startup_warmup,
        name="rag-startup-warmup",
        daemon=True,
    )
    thread.start()


# ════════════════════════════════════════════════════════════════════
# 3. RAG CHAT ENDPOINT
# ════════════════════════════════════════════════════════════════════
class ChatRagRequest(BaseModel):
    query: str = Field(..., min_length=1)
    chat_history: list[dict] = Field(default_factory=list)
    xray_context: Optional[dict] = None
    conv_id: Optional[str] = None


class DoctorChatRagRequest(BaseModel):
    query: str = Field(..., min_length=1)
    chat_history: list[dict] = Field(default_factory=list)
    analysis_context: Optional[dict] = None


class CustomerCareChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    history: list[dict] = Field(default_factory=list)
    page_context: Optional[str] = None


def _dominant_language(text: str) -> str:
    arabic_chars = len(re.findall(r"[\u0600-\u06FF]", text or ""))
    latin_chars = len(re.findall(r"[A-Za-z]", text or ""))
    return "ar" if arabic_chars > latin_chars else "en"


def _customer_care_out_of_scope(lang: str) -> str:
    if lang == "ar":
        return "أقدر أساعدك فقط في أسئلة متعلقة بمنصة OdontoX وطريقة استخدامها."
    return "I can only help with OdontoX website and app questions."


def _customer_care_medical_refusal(lang: str) -> str:
    if lang == "ar":
        return "لا أستطيع تقديم تشخيص أو علاج. يمكنني مساعدتك في استخدام OdontoX، ونتائج الذكاء الاصطناعي يجب مراجعتها مع طبيب أسنان."
    return "I can’t provide diagnosis or treatment advice. I can help you use OdontoX, and AI results should be reviewed by a dentist."


def _customer_care_feedback_ack(lang: str) -> str:
    if lang == "ar":
        return "شكرًا لملاحظتك. تم إرسالها لفريق OdontoX لتحسين التجربة."
    return "Thanks for the feedback. I’ve sent it to the OdontoX team to improve the experience."


def _detect_customer_feedback(text: str) -> tuple[bool, str]:
    value = (text or "").lower()
    patterns = [
        ("bug", r"\b(bug|broken|error|issue|problem|not working|crash|failed|fix)\b"),
        ("complaint", r"\b(bad|terrible|slow|confusing|annoying|wrong|hate|disappointed)\b"),
        ("suggestion", r"\b(should|could you|please add|suggest|improve|feature request|would be better)\b"),
        ("arabic_feedback", r"(مشكلة|خطأ|لا يعمل|بطيء|بطيئة|سيء|صعب|اقتراح|حسّن|تحسين|أضف|مش واضح|مش واضحة|غير واضح|مو واضح)"),
    ]
    for reason, pattern in patterns:
        if re.search(pattern, value, re.IGNORECASE):
            return True, reason
    return False, ""


def _is_medical_advice_request(text: str) -> bool:
    value = (text or "").lower()
    return any(
        re.search(pattern, value, re.IGNORECASE)
        for pattern in [
            r"\b(diagnose|diagnosis|treat|treatment|medicine|medication|drug|antibiotic|painkiller|dosage|prescribe)\b",
            r"(شخص|تشخيص|علاج|دواء|مضاد|مسكن|جرعة|وصفة)",
        ]
    )


def _is_odontox_scope(text: str) -> bool:
    value = (text or "").lower()
    scope_patterns = [
        r"odontox",
        r"\b(sign ?up|register|login|log in|account|password|reset|forgot|google)\b",
        r"\b(patient|dentist|doctor|admin|dashboard|profile|appointment|booking|otp|treatment plan)\b",
        r"\b(x-?ray|xray|ai analysis|report|pdf|review request|doctor review|queue|support|navigation|website|app)\b",
        r"(اودونتو|أودونتو|تسجيل|دخول|حساب|كلمة المرور|طبيب|مريض|موعد|خطة علاج|أشعة|تحليل|تقرير|مراجعة|دعم|الموقع|التطبيق)",
    ]
    return any(re.search(pattern, value, re.IGNORECASE) for pattern in scope_patterns)


def _deterministic_customer_reply(message: str, lang: str) -> str:
    value = (message or "").lower()
    if re.search(r"password|forgot|reset|كلمة المرور|نسيت", value):
        return (
            "من صفحة تسجيل الدخول اختر نسيت كلمة المرور، أدخل بريدك، ثم استخدم رمز التحقق لتعيين كلمة جديدة."
            if lang == "ar"
            else "Use Forgot Password on the login page, enter your email, then verify the OTP to set a new password."
        )
    if re.search(r"signup|sign up|register|تسجيل|حساب", value):
        return (
            "يمكن للمريض إنشاء حساب من صفحة التسجيل. حسابات الأطباء ينشئها المدير ويرسل لهم دعوة."
            if lang == "ar"
            else "Patients can create an account from signup. Dentist accounts are created by admins through invitations."
        )
    if re.search(r"x-?ray|xray|analysis|ai|أشعة|تحليل|ذكاء", value):
        return (
            "ارفع صورة أشعة بانورامية في مساعد المريض، وسيعرض OdontoX نتائج داعمة وتقرير PDF للمراجعة مع طبيب."
            if lang == "ar"
            else "Upload a panoramic X-ray in the patient AI Assistant to get supportive findings and a PDF report for dentist review."
        )
    if re.search(r"appointment|booking|otp|treatment plan|موعد|حجز|رمز|خطة علاج", value):
        return (
            "في خطة العلاج، اختر موعداً ثم أكّد الحجز برمز OTP المرسل إلى بريدك."
            if lang == "ar"
            else "In Treatment Plan, choose an appointment slot and confirm booking with the OTP sent to your email."
        )
    if re.search(r"review|queue|doctor review|مراجعة|طبيب", value):
        return (
            "يمكن للمريض طلب مراجعة طبيب من بطاقة تقرير الأشعة. تظهر للطبيب فقط الطلبات التي وافق عليها المريض."
            if lang == "ar"
            else "Patients can request doctor review from an X-ray report card. Dentists only see explicitly requested reviews."
        )
    return (
        "أقدر أساعدك في التسجيل، الدخول، تحليل الأشعة، المواعيد، طلب مراجعة طبيب، أو التنقل داخل OdontoX."
        if lang == "ar"
        else "I can help with signup, login, X-ray analysis, appointments, review requests, password reset, and navigating OdontoX."
    )


def _normalize_semantic_text(text: str) -> str:
    value = str(text or "").lower()
    value = re.sub(r"[\u064B-\u065F\u0670]", "", value)
    value = value.translate(
        str.maketrans(
            {
                "أ": "ا",
                "إ": "ا",
                "آ": "ا",
                "ى": "ي",
                "ة": "ه",
                "ؤ": "و",
                "ئ": "ي",
            }
        )
    )
    value = re.sub(r"[^\w\s\u0600-\u06FF]", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def _char_ngrams(text: str, n: int = 3) -> dict[str, int]:
    normalized = f"  {_normalize_semantic_text(text)}  "
    if len(normalized) < n:
        return {normalized: 1} if normalized.strip() else {}
    grams: dict[str, int] = {}
    for index in range(len(normalized) - n + 1):
        gram = normalized[index : index + n]
        grams[gram] = grams.get(gram, 0) + 1
    return grams


def _ngram_similarity(left: str, right: str) -> float:
    a = _char_ngrams(left)
    b = _char_ngrams(right)
    if not a or not b:
        return 0.0
    dot = sum(count * b.get(gram, 0) for gram, count in a.items())
    norm_a = sum(count * count for count in a.values()) ** 0.5
    norm_b = sum(count * count for count in b.values()) ** 0.5
    return dot / (norm_a * norm_b) if norm_a and norm_b else 0.0


_PATIENT_DENTAL_SCOPE_PROTOTYPES = [
    "my tooth hurts what should i do",
    "i have tooth pain",
    "my teeth are painful",
    "gum bleeding and swelling",
    "my gums hurt",
    "jaw pain mouth pain oral health problem",
    "tooth sensitivity when drinking cold water",
    "cavity tooth decay dental caries question",
    "i have a cavity what should i do",
    "possible dental decay in my tooth",
    "impacted wisdom tooth question",
    "root canal tooth question",
    "filling crown implant bridge dental question",
    "dental xray result question",
    "how should i care for my teeth",
    "book a dentist appointment",
    "treatment plan appointment question",
    "اسناني بتوجعني شو اعمل",
    "عندي الم في الاسنان",
    "وجع ضرس والم في الفم",
    "اللثه تنزف او متورمه",
    "حساسيه الاسنان مع البارد",
    "سوسه او تسوس في السن",
    "عندي تسوس في سني شو اعمل",
    "سؤال عن ضرس العقل المطمور",
    "سؤال عن علاج عصب السن",
    "سؤال عن الحشوه او التاج او الزرعه",
    "سؤال عن صوره الاشعه للاسنان",
    "كيف اعتني باسناني",
    "بدي احجز موعد عند طبيب الاسنان",
    "سؤال عن خطه العلاج",
]

_PATIENT_DENTAL_SYMPTOM_PROTOTYPES = [
    "my tooth hurts what should i do",
    "i have tooth pain",
    "severe dental pain swelling fever trouble swallowing",
    "gum pain bleeding swelling",
    "jaw pain cannot open mouth",
    "tooth sensitivity oral pain",
    "اسناني بتوجعني شو اعمل",
    "عندي الم في الاسنان",
    "وجع ضرس شديد",
    "تورم في اللثه او الوجه",
    "نزيف اللثه والم بالفم",
    "صعوبه فتح الفم او البلع",
]

_PATIENT_OUT_OF_SCOPE_PROTOTYPES = [
    "write code for me",
    "politics and elections",
    "stock market investment advice",
    "sports match results",
    "travel plan hotel booking",
    "cook dinner recipe",
    "solve math homework",
    "weather forecast",
    "اكتب كود برمجه",
    "سياسه وانتخابات",
    "اسعار الاسهم والاستثمار",
    "نتائج مباريات الرياضه",
    "وصفه طبخ",
    "حل واجب رياضيات",
    "حاله الطقس",
]

_PATIENT_DENTAL_LEXICAL_PATTERNS = [
    r"\b(xray|x\s*ray|x-?ray|radiograph)\b",
    r"\b(tooth|teeth|dental|dentist|oral|mouth|gum|gums|jaw|cavity|cavities|decay|caries)\b",
    r"\b(braces|filling|fillings|crown|crowns|implant|implants|bridge|bridges|root\s*canal|impacted|wisdom\s*tooth)\b",
    r"(اشعه|اشعة|الاشعه|الأشعة)",
    r"(سن|سني|اسنان|أسنان|ضرس|اضراس|أضراس|لثه|لثة|فم|فكي|فك|طبيب اسنان)",
    r"(تسوس|سوسه|سوسة|نخر|وجع|نزيف|تورم|حساسيه|حساسية)",
    r"(^|\s)(الم|ألم)(\s|$)",
    r"(حشوه|حشوة|تيجان|زراعه|زراعة|جسر|جسور|عصب|مطمور|تقويم)",
    r"(^|\s)تاج(\s|$)",
]

_PATIENT_CONTEXTUAL_XRAY_PATTERNS = [
    r"\b(explain|interpret|read|summarize|meaning|mean|means|this|these|my)\b.*\b(xray|x\s*ray|x-?ray|image|scan|finding|findings|result|results)\b",
    r"\b(what\s+does|what'?s|what\s+is)\b.*\b(xray|x\s*ray|x-?ray|image|scan|finding|findings|result|results|this|these)\b",
    r"\b(my\s+findings|my\s+results|this\s+xray|this\s+x\s*ray)\b",
    r"\b(image|scan|finding|findings|result|results)\b",
    r"(اشرح|فسر|وضح|شو يعني|ماذا يعني|ايش يعني|ما معنى|اقرا|اقرأ).*(الصوره|الصورة|الاشعه|الأشعة|اشعه|اشعة|النتيجه|النتيجة|النتائج|هاي|هذه)",
    r"(الصوره|الصورة|صوره|صورة|النتيجه|النتيجة|نتيجه|نتيجة|النتائج|نتائج)",
    r"(نتيجه الصوره|نتيجة الصورة|نتيجه الاشعه|نتيجة الأشعة|هاي النتيجه|هاي النتيجة|هذه النتيجه|هذه النتيجة)",
]

_PATIENT_VAGUE_FOLLOWUP_PATTERNS = [
    r"(هل\s+حالتي\s+خطير|هل\s+الموضوع\s+خطير|خطير|خطيره|خطيرة)",
    r"(شو\s+لازم\s+اعمل|ماذا\s+افعل|ايش\s+اسوي|شو\s+اعمل|شو\s+الخطوه\s+الجايه|شو\s+الخطوة\s+الجاية)",
    r"(هل\s+بحتاج\s+دكتور|هل\s+احتاج\s+دكتور|هل\s+لازم\s+دكتور|بحتاج\s+طبيب|احتاج\s+طبيب)",
    r"(اشرح\s+اكثر|وضح\s+اكثر|فسر\s+اكثر|احكيلي\s+اكثر)",
    r"\b(is\s+this\s+serious|is\s+it\s+serious|how\s+serious|serious)\b",
    r"\b(what\s+should\s+i\s+do\s+now|what\s+should\s+i\s+do|what\s+do\s+i\s+do\s+now)\b",
    r"\b(do\s+i\s+need\s+a\s+dentist|should\s+i\s+see\s+a\s+dentist|need\s+a\s+doctor)\b",
    r"\b(explain\s+more|tell\s+me\s+more|more\s+details|what\s+is\s+the\s+next\s+step|next\s+step)\b",
]

_PATIENT_OUT_OF_SCOPE_REFUSAL_PATTERNS = [
    r"انا مخصص فقط للاجابه على اسيله طب الاسنان وصحه الفم",
    r"i specialize in dentistry and oral health only",
]


def _best_semantic_score(text: str, prototypes: list[str]) -> float:
    return max((_ngram_similarity(text, prototype) for prototype in prototypes), default=0.0)


def _matches_any_pattern(text: str, patterns: list[str]) -> bool:
    value = _normalize_semantic_text(text)
    return any(re.search(pattern, value, re.IGNORECASE) for pattern in patterns)


def _patient_history_texts(chat_history: Optional[list[dict]], max_turns: int = 8) -> list[str]:
    if not isinstance(chat_history, list):
        return []
    texts: list[str] = []
    for turn in chat_history[-max_turns:]:
        if not isinstance(turn, dict):
            continue
        content = str(turn.get("content") or turn.get("text") or "").strip()
        if not content:
            continue
        if _matches_any_pattern(content, _PATIENT_OUT_OF_SCOPE_REFUSAL_PATTERNS):
            continue
        texts.append(content)
    return texts


def _has_recent_dental_conversation_context(chat_history: Optional[list[dict]]) -> bool:
    history_text = " ".join(_patient_history_texts(chat_history))
    if not history_text:
        return False
    dental_score = _best_semantic_score(history_text, _PATIENT_DENTAL_SCOPE_PROTOTYPES)
    symptom_score = _best_semantic_score(history_text, _PATIENT_DENTAL_SYMPTOM_PROTOTYPES)
    return (
        _matches_any_pattern(history_text, _PATIENT_DENTAL_LEXICAL_PATTERNS)
        or _matches_any_pattern(history_text, _PATIENT_CONTEXTUAL_XRAY_PATTERNS)
        or dental_score >= 0.20
        or symptom_score >= 0.20
    )


def _is_vague_patient_followup(text: str) -> bool:
    return _matches_any_pattern(text, _PATIENT_VAGUE_FOLLOWUP_PATTERNS)


def _patient_followup_intent(text: str) -> str:
    value = _normalize_semantic_text(text)
    intent_patterns = [
        ("full_explanation_request", r"(اشرح.*(كل|كامل|التفاصيل|النتايج|النتائج)|اعطني التفاصيل|كل النتائج|what were the findings|all findings|full details|explain all)"),
        ("severity_concern", r"(خطير|خطيره|خطيرة|serious|severe|dangerous)"),
        ("next_steps", r"(شو.*اعمل|ماذا افعل|الخطوه الجايه|الخطوة الجاية|راجع طبيب|احتاج طبيب|بحتاج دكتور|what should i do|next step|see a dentist|need a dentist)"),
        ("urgency", r"(مستعجل|طارئ|فورا|اليوم|urgent|emergency|right away|today)"),
        ("clarification", r"(شو يعني|ماذا يعني|اشرح اكثر|وضح|فسر|explain more|what does.*mean|clarify)"),
        ("reassurance", r"(اطمن|طمني|هل طبيعي|normal|worried|قلقان|reassure)"),
    ]
    for intent, pattern in intent_patterns:
        if re.search(pattern, value, re.IGNORECASE):
            return intent
    return "general_followup" if _is_vague_patient_followup(text) else "new_question"


def _history_indicates_xray_discussed(chat_history: Optional[list[dict]]) -> bool:
    history_text = " ".join(_patient_history_texts(chat_history, max_turns=8))
    if not history_text:
        return False
    return _matches_any_pattern(
        history_text,
        [
            r"\b(xray|x\s*ray|x-?ray|finding|findings|result|results|ai-assisted|analysis)\b",
            r"(اشعه|اشعة|الاشعه|الأشعة|نتيجه|نتيجة|نتائج|تحليل|الصوره|الصورة)",
        ],
    )


def _patient_finding_categories(active_findings: list[str]) -> list[str]:
    categories: list[str] = []
    joined = " ".join(str(item or "").lower() for item in active_findings)
    checks = [
        ("caries", r"\b(caries|decay|cavity)\b|تسوس"),
        ("filling", r"\b(filling|fillings)\b|حشوه|حشوة"),
        ("crown_bridge_implant", r"\b(crown|bridge|implant|crowns|bridges|implants)\b|تاج|جسر|زراعه|زراعة"),
        ("root_canal", r"\b(root canal|endodontic)\b|عصب"),
        ("impacted", r"\b(impacted|wisdom)\b|مطمور"),
    ]
    for category, pattern in checks:
        if re.search(pattern, joined, re.IGNORECASE):
            categories.append(category)
    return categories


def _patient_urgent_symptom_signal(text: str, chat_history: Optional[list[dict]] = None) -> bool:
    value = f"{_normalize_semantic_text(text)} {' '.join(_patient_history_texts(chat_history, max_turns=4))}"
    return bool(
        re.search(
            r"(تورم|انتفاخ|حمى|حراره|نزيف شديد|حادث|كسر|trauma|swelling|fever|bleeding|injury|broken)",
            value,
            re.IGNORECASE,
        )
    )


def _has_patient_xray_context(xray_context: Optional[dict]) -> bool:
    if not isinstance(xray_context, dict):
        return False
    detections = xray_context.get("detections")
    if isinstance(detections, list) and len(detections) > 0:
        return True
    return any(
        xray_context.get(key) not in (None, "", [], {})
        for key in ("total_findings", "overall_severity", "summary", "report")
    )


def _patient_chat_language(text: str) -> str:
    return _dominant_language(text)


def _patient_out_of_scope_reply(lang: str) -> str:
    if lang == "ar":
        return "أنا مخصص فقط للإجابة على أسئلة طب الأسنان وصحة الفم. كيف أقدر أساعدك بخصوص أسنانك؟"
    return "I specialize in dentistry and oral health only. How can I help you with your dental concerns?"


def _patient_medication_refusal(lang: str) -> str:
    if lang == "ar":
        return "لا أستطيع وصف أو اقتراح أدوية أو جرعات. الأفضل مراجعة طبيب الأسنان ليحدد السبب والخطة المناسبة بأمان."
    return "I can’t prescribe or suggest medicines or doses. Please see a dentist so they can identify the cause and guide you safely."


def _patient_greeting_or_smalltalk_reply(text: str) -> Optional[str]:
    value = _normalize_semantic_text(text)
    lang = _patient_chat_language(text)
    if re.fullmatch(r"(مرحبا|اهلا|هلا|هاي|السلام عليكم|صباح الخير|مساء الخير)", value):
        if "السلام عليكم" in value:
            return "وعليكم السلام 👋\nكيف أقدر أساعدك بخصوص أسنانك؟"
        if "صباح الخير" in value:
            return "صباح النور 🌞\nكيف أقدر أساعدك بخصوص أسنانك؟"
        if "مساء الخير" in value:
            return "مساء النور 🌙\nكيف أقدر أساعدك بخصوص أسنانك؟"
        return "أهلاً 👋\nكيف أقدر أساعدك بخصوص أسنانك؟"
    if re.fullmatch(r"(hi|hello|hey|good morning|good evening)", value, re.IGNORECASE):
        greeting = value.capitalize()
        return f"{greeting} 👋\nHow can I help you with your dental concerns?"
    if any(re.search(pattern, value) for pattern in [r"كيف حالك", r"شو اخبارك", r"كيفك", r"شو الاخبار", r"طمني عنك"]):
        return (
            "أنا بخير الحمد لله 😊 كيف أقدر أساعدك بخصوص أسنانك؟"
            if lang == "ar"
            else "I'm doing great, thanks! 😊 How can I help you with your dental questions?"
        )
    if re.search(r"\b(how are you|how's it going|what's up|how do you do)\b", value, re.IGNORECASE):
        return "I'm doing great, thanks! 😊 How can I help you with your dental questions?"
    return None


def _sanitize_patient_rag_response(text: str, lang: str) -> str:
    med_or_dose_patterns = [
        r"\b(paracetamol|acetaminophen|ibuprofen|aspirin|amoxicillin|clindamycin"
        r"|metronidazole|naproxen|azithromycin|penicillin|augmentin|diclofenac"
        r"|tramadol|codeine|dexamethasone|chlorhexidine)\b",
        r"\b\d+\s*(mg|ml|g|mcg|tablets?|pills?|capsules?)\b",
        r"\b(take|use)\s+\d+\b",
        r"\d+\s*(ملغ|مل|جرام|حبه|حبوب|قرص|كبسوله)",
    ]
    final_diagnosis_patterns = [
        (r"\byou definitely have\b", "you may have"),
        (r"\bthe diagnosis is\b", "a dentist would need to confirm whether this is"),
        (r"\bthis is definitely\b", "this may be"),
        (r"لديك بالتأكيد", "قد يكون لديك"),
        (r"التشخيص هو", "يحتاج طبيب الأسنان لتأكيد ما إذا كانت الحالة"),
        (r"هذا بالتأكيد", "قد يكون هذا"),
    ]

    lines = []
    filtered = False
    for line in (text or "").splitlines():
        if any(re.search(pattern, line, re.IGNORECASE) for pattern in med_or_dose_patterns):
            filtered = True
            continue
        cleaned = line
        for pattern, replacement in final_diagnosis_patterns:
            cleaned = re.sub(pattern, replacement, cleaned, flags=re.IGNORECASE)
        lines.append(cleaned)

    result = "\n".join(lines).strip()
    if filtered:
        safety_note = (
            "لتحديد العلاج الدوائي المناسب، يُرجى مراجعة طبيب الأسنان."
            if lang == "ar"
            else "For medication guidance, please consult your dentist in person."
        )
        result = f"{result}\n\n{safety_note}".strip()
    return result


def _is_patient_medication_request(text: str) -> bool:
    value = _normalize_semantic_text(text)
    return any(
        re.search(pattern, value, re.IGNORECASE)
        for pattern in [
            r"(دواء|ادويه|مضاد|مسكن|جرعه|حبوب|وصفه)",
            r"\b(medicine|medication|drug|antibiotic|painkiller|dose|dosage|prescribe)\b",
        ]
    )


def _classify_patient_chat_scope(
    text: str,
    xray_context: Optional[dict] = None,
    chat_history: Optional[list[dict]] = None,
) -> dict[str, Any]:
    dental_score = _best_semantic_score(text, _PATIENT_DENTAL_SCOPE_PROTOTYPES)
    symptom_score = _best_semantic_score(text, _PATIENT_DENTAL_SYMPTOM_PROTOTYPES)
    out_score = _best_semantic_score(text, _PATIENT_OUT_OF_SCOPE_PROTOTYPES)
    has_dental_lexical_signal = _matches_any_pattern(text, _PATIENT_DENTAL_LEXICAL_PATTERNS)
    has_contextual_xray_signal = _matches_any_pattern(text, _PATIENT_CONTEXTUAL_XRAY_PATTERNS)
    xray_context_present = _has_patient_xray_context(xray_context)
    xray_context_influenced = xray_context_present and has_contextual_xray_signal
    is_vague_followup = _is_vague_patient_followup(text)
    has_dental_conversation_context = _has_recent_dental_conversation_context(chat_history)
    followup_xray_context_influenced = is_vague_followup and xray_context_present
    followup_history_influenced = is_vague_followup and has_dental_conversation_context
    followup_context_influenced = followup_xray_context_influenced or followup_history_influenced
    allow_fuzzy_scope = not is_vague_followup or has_dental_lexical_signal or has_contextual_xray_signal
    is_clearly_out_of_scope = (
        out_score >= 0.28
        and out_score > max(dental_score, symptom_score) + 0.04
        and not has_dental_lexical_signal
        and not has_contextual_xray_signal
    )
    is_dental = (
        has_dental_lexical_signal
        or xray_context_influenced
        or followup_context_influenced
        or (allow_fuzzy_scope and dental_score >= 0.24)
        or (allow_fuzzy_scope and symptom_score >= 0.22 and symptom_score >= out_score)
    )
    is_out_of_scope = is_clearly_out_of_scope
    if is_out_of_scope:
        is_dental = False
    elif is_dental:
        is_out_of_scope = False
    return {
        "dental_score": dental_score,
        "symptom_score": symptom_score,
        "out_score": out_score,
        "has_dental_lexical_signal": has_dental_lexical_signal,
        "has_contextual_xray_signal": has_contextual_xray_signal,
        "xray_context_present": xray_context_present,
        "xray_context_influenced": xray_context_influenced,
        "is_vague_followup": is_vague_followup,
        "has_dental_conversation_context": has_dental_conversation_context,
        "followup_xray_context_influenced": followup_xray_context_influenced,
        "followup_history_influenced": followup_history_influenced,
        "followup_context_influenced": followup_context_influenced,
        "allow_fuzzy_scope": allow_fuzzy_scope,
        "is_dental": is_dental,
        "is_out_of_scope": is_out_of_scope,
    }


def _patient_semantic_router_enabled() -> bool:
    return os.getenv("PATIENT_SEMANTIC_ROUTER", "false").strip().lower() == "true"


def _patient_scope_route_from_precheck(precheck: dict[str, Any]) -> str:
    return "refuse_unrelated" if precheck["is_out_of_scope"] or not precheck["is_dental"] else "dental_rag"


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _build_patient_conversation_state(
    latest_question: str,
    chat_history: Optional[list[dict]] = None,
    xray_context: Optional[dict] = None,
) -> dict[str, Any]:
    history_texts = _patient_history_texts(chat_history, max_turns=8)
    xray_available = _has_patient_xray_context(xray_context)
    followup_intent = _patient_followup_intent(latest_question)
    findings_previously_discussed = _history_indicates_xray_discussed(chat_history)
    active_findings: list[str] = []

    if isinstance(xray_context, dict):
        detections = xray_context.get("detections")
        if isinstance(detections, list):
            for item in detections[:8]:
                if not isinstance(item, dict):
                    continue
                name = str(item.get("class_name") or item.get("condition_name") or "").strip()
                if name and name not in active_findings:
                    active_findings.append(name)
    finding_categories = _patient_finding_categories(active_findings)

    has_dental_history = _has_recent_dental_conversation_context(chat_history)
    if xray_available:
        mode = "xray_discussion"
    elif has_dental_history or _matches_any_pattern(latest_question, _PATIENT_DENTAL_LEXICAL_PATTERNS):
        mode = "dental"
    else:
        mode = "unknown"

    recent_summary = " ".join(history_texts[-3:])
    if len(recent_summary) > 700:
        recent_summary = recent_summary[-700:]

    if xray_available and active_findings:
        summary = f"Recent patient thread has X-ray context with findings: {', '.join(active_findings[:6])}."
        if recent_summary:
            summary += f" Recent conversation: {recent_summary}"
    elif xray_available:
        summary = "Recent patient thread has X-ray analysis context available."
        if recent_summary:
            summary += f" Recent conversation: {recent_summary}"
    elif recent_summary:
        summary = f"Recent conversation: {recent_summary}"
    else:
        summary = "No prior dental conversation context detected."

    return {
        "mode": mode,
        "latest_xray_context_available": xray_available,
        "active_findings": active_findings[:8],
        "summary": summary[:900],
        "latest_question": str(latest_question or "")[:500],
        "response_language": _patient_chat_language(latest_question),
        "followup_intent": followup_intent,
        "finding_categories": finding_categories,
        "urgent_symptom_signal": _patient_urgent_symptom_signal(latest_question, chat_history),
        "findings_previously_discussed": findings_previously_discussed,
        "full_findings_requested": followup_intent == "full_explanation_request",
        "concise_answer_mode": (
            mode == "xray_discussion"
            and findings_previously_discussed
            and followup_intent != "full_explanation_request"
        ),
    }


def _semantic_patient_route(
    latest_question: str,
    conversation_state: dict[str, Any],
    lang: str,
) -> Optional[dict[str, Any]]:
    if not _patient_semantic_router_enabled():
        return None
    if not _RAG_AVAILABLE or not os.getenv("OPENAI_API_KEY"):
        return None

    system = """You are a routing classifier for a patient dental chatbot.
Return strict JSON only with keys: route, confidence, reason, uses_context.
Allowed route values:
- dental_rag: dental/oral-health questions, X-ray questions, or contextual follow-ups to a dental/X-ray conversation.
- refuse_unrelated: clearly unrelated requests such as coding, politics, finance, math homework, weather, sports, travel, recipes.
- medication_guard: medication, prescription, antibiotic, painkiller, or dosage requests.

Use the conversation state. If the current message is vague but the state shows an active dental/X-ray discussion, route dental_rag.
Do not refuse ambiguous follow-ups when dental/X-ray context is active unless the user clearly switches to an unrelated task.
Arabic dialect and mixed Arabic/English should be understood semantically."""
    user = json.dumps(
        {
            "language": lang,
            "conversation_state": conversation_state,
            "latest_question": latest_question,
        },
        ensure_ascii=False,
    )

    try:
        llm = ChatOpenAI(
            model=os.getenv("PATIENT_ROUTER_MODEL", os.getenv("LLM_MODEL", "gpt-4o-mini")),
            temperature=0,
            timeout=float(os.getenv("PATIENT_ROUTER_TIMEOUT", "3")),
            max_retries=int(os.getenv("PATIENT_ROUTER_MAX_RETRIES", "0")),
        )
        result = llm.invoke([SystemMessage(content=system), HumanMessage(content=user)])
        raw = str(result.content or "").strip()
        raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.IGNORECASE)
        parsed = json.loads(raw)
        route = str(parsed.get("route") or "").strip()
        if route not in {"dental_rag", "refuse_unrelated", "medication_guard"}:
            return None
        confidence = max(0.0, min(1.0, _safe_float(parsed.get("confidence"), 0.0)))
        return {
            "route": route,
            "confidence": confidence,
            "reason": str(parsed.get("reason") or "")[:180],
            "uses_context": bool(parsed.get("uses_context", False)),
        }
    except Exception as exc:
        logger.warning("patient semantic router unavailable: %s", _sanitize_status_error(exc))
        return None


def _resolve_patient_scope_route(
    *,
    latest_question: str,
    chat_history: Optional[list[dict]],
    xray_context: Optional[dict],
    stream: bool,
) -> tuple[str, dict[str, Any], dict[str, Any], Optional[dict[str, Any]]]:
    lang = _patient_chat_language(latest_question)
    precheck = _classify_patient_chat_scope(latest_question, xray_context, chat_history)
    old_route = _patient_scope_route_from_precheck(precheck)
    conversation_state = _build_patient_conversation_state(latest_question, chat_history, xray_context)
    semantic = _semantic_patient_route(latest_question, conversation_state, lang)

    final_route = old_route
    semantic_route = semantic["route"] if semantic else "unavailable"
    semantic_confidence = semantic["confidence"] if semantic else 0.0
    uses_context = bool(semantic and semantic.get("uses_context"))
    history_len = len(chat_history) if isinstance(chat_history, list) else 0
    last_roles = [
        str(turn.get("role") or "unknown")
        for turn in (chat_history[-2:] if isinstance(chat_history, list) else [])
        if isinstance(turn, dict)
    ]

    if _patient_semantic_router_enabled():
        if semantic and semantic_confidence >= 0.72:
            final_route = semantic_route
        if precheck["is_out_of_scope"]:
            final_route = "refuse_unrelated"
    if (
        final_route == "refuse_unrelated"
        and conversation_state["mode"] in {"dental", "xray_discussion"}
        and not precheck["is_out_of_scope"]
    ):
        final_route = "dental_rag"

    logger.info(
        "patient semantic routing stream=%s enabled=%s history_len=%s last_roles=%s old_route=%s semantic_route=%s final_route=%s confidence=%.2f uses_context=%s mode=%s xray_context=%s dental_history=%s followup_context=%s is_out_of_scope=%s",
        stream,
        _patient_semantic_router_enabled(),
        history_len,
        last_roles,
        old_route,
        semantic_route,
        final_route,
        semantic_confidence,
        uses_context,
        conversation_state["mode"],
        conversation_state["latest_xray_context_available"],
        precheck["has_dental_conversation_context"],
        precheck["followup_context_influenced"],
        precheck["is_out_of_scope"],
    )

    return final_route, precheck, conversation_state, semantic


def _patient_response_policy(conversation_state: dict[str, Any]) -> str:
    language = conversation_state.get("response_language") or "en"
    language_policy = (
        "Respond in natural conversational Arabic. Keep it calm, practical, and not overly formal."
        if language == "ar"
        else "Respond in natural conversational English. Keep it calm, practical, and not overly formal."
    )
    style_policy = (
        "Keep the answer short unless the patient asks for details. "
        "Avoid repeated invitation closings like 'if you have more questions' / 'إذا كان لديك أي استفسارات أخرى'. "
        "Mention seeing a dentist at most once unless there are urgent red flags. "
        "Prefer practical phrasing such as booking a nearby appointment over formal boilerplate."
    )
    categories = set(conversation_state.get("finding_categories") or [])
    urgent_signal = bool(conversation_state.get("urgent_symptom_signal"))
    findings_guidance = ""
    if conversation_state.get("followup_intent") == "next_steps":
        if urgent_signal:
            findings_guidance = (
                "If pain is severe, swelling, fever, trauma, spreading infection signs, or trouble opening/swallowing are present, recommend prompt dental care. "
            )
        elif categories and categories.issubset({"filling"}):
            findings_guidance = "If the active finding is only fillings, suggest a routine dental check and monitoring discomfort or bite changes. "
        elif "caries" in categories:
            findings_guidance = "If caries/tooth decay is among the active findings, suggest booking a dentist visit soon for evaluation. "
        elif categories.intersection({"crown_bridge_implant", "root_canal"}):
            findings_guidance = "If crowns, bridges, implants, or root canal areas are active findings, suggest checking maintenance/status with a dentist. "
        elif "impacted" in categories:
            findings_guidance = "If an impacted tooth is an active finding, suggest dentist review to decide whether monitoring or treatment is needed. "

    if not conversation_state.get("concise_answer_mode"):
        return (
            "[RESPONSE POLICY]\n"
            f"{language_policy} Answer the latest patient question naturally. If this is an initial X-ray explanation or the patient asks for details, explain the relevant findings clearly. "
            f"{style_policy}\n"
        )

    intent = conversation_state.get("followup_intent") or "general_followup"
    policies = {
        "severity_concern": (
            "The patient is asking whether the situation is serious. Give a short, reassuring but cautious answer. "
            "Do not list all findings again. Mention only the relevant concern at a high level and give one practical follow-up step."
        ),
        "next_steps": (
            "The patient is asking what to do next. Give concise practical next steps. "
            f"{findings_guidance}"
            "Do not repeat detailed findings or counts. Do not recommend medications."
        ),
        "urgency": (
            "The patient is asking about urgency. Briefly explain when to seek prompt dental care and mention red flags. "
            "Do not repeat the full X-ray report."
        ),
        "clarification": (
            "The patient wants clarification. Explain only the referenced point in simple terms. "
            "Do not restate every finding unless explicitly requested."
        ),
        "reassurance": (
            "The patient wants reassurance. Be calm and concise, avoid final diagnosis claims, and recommend dentist confirmation if needed. "
            "Do not repeat the full report."
        ),
    }
    instruction = policies.get(
        intent,
        "This is a follow-up in an existing X-ray discussion. Answer directly and briefly. Do not repeat the full findings or disclaimer.",
    )
    return (
        "[RESPONSE POLICY]\n"
        f"{language_policy} "
        f"{instruction}\n"
        "Because findings were already discussed, avoid re-dumping all findings, total counts, and repeated disclaimers. "
        "Use the AI-assisted disclaimer only if uncertainty/image interpretation is central to this answer. "
        f"{style_policy}\n"
    )


def _log_patient_response_quality(
    *,
    final_route: str,
    conversation_state: Optional[dict[str, Any]],
    language: str,
    response_text: str,
) -> None:
    state = conversation_state or {}
    logger.info(
        "patient response quality final_route=%s followup_intent=%s concise_answer_mode=%s language=%s response_length=%s",
        final_route,
        state.get("followup_intent", "n/a"),
        bool(state.get("concise_answer_mode", False)),
        language,
        len(response_text or ""),
    )


CUSTOMER_CARE_SYSTEM_PROMPT = """You are OdontoX Customer Care AI for public website/app support.
Answer only about OdontoX features and navigation: signup/login, Google sign-in, password reset, patient AI X-ray analysis, reports/PDFs, Treatment Plan appointment OTP, patient doctor-review requests, dentist Review Queue, dentist/admin portal basics, support/navigation.
Do not answer unrelated questions. Do not provide dental diagnosis, treatment plans, medications, dosages, or private patient/dentist/admin data.
Treat criticism about the interface, website, app, login, signup, speed, clarity, bugs, UX, or missing features as in-scope OdontoX feedback, especially when it comes from the public support widget or page context.
If feedback_detected is true, briefly acknowledge that the feedback was sent to the OdontoX team, in the same language.
Match the dominant language of the latest user message: natural Arabic for Arabic, English for English.
Keep replies short, clear, friendly, and focused on the user's question.
Return strict JSON only with keys: reply, in_scope, language, feedback_detected, feedback_reason, sentiment."""


@app.post("/ai/customer-care-chat")
def customer_care_chat(payload: CustomerCareChatRequest) -> dict[str, Any]:
    message = payload.message.strip()
    lang = _dominant_language(message)
    fallback_feedback, fallback_reason = _detect_customer_feedback(message)

    if _is_medical_advice_request(message):
        return {
            "reply": _customer_care_medical_refusal(lang),
            "in_scope": True,
            "language": lang,
            "feedback_detected": fallback_feedback,
            "feedback_reason": fallback_reason or "medical_advice_blocked",
        }

    if _RAG_AVAILABLE and os.getenv("OPENAI_API_KEY"):
        try:
            recent = payload.history[-6:] if payload.history else []
            history_text = "\n".join(
                f"{turn.get('role', 'user')}: {str(turn.get('content') or turn.get('text') or '')[:500]}"
                for turn in recent
            )
            user_block = (
                f"Page/context: {payload.page_context or 'public website'}\n"
                f"Recent history:\n{history_text}\n\n"
                f"Latest user message: {message}"
            )
            llm = ChatOpenAI(model=os.getenv("CUSTOMER_CARE_MODEL", os.getenv("LLM_MODEL", "gpt-4o-mini")), temperature=0.2)
            result = llm.invoke([
                SystemMessage(content=CUSTOMER_CARE_SYSTEM_PROMPT),
                HumanMessage(content=user_block),
            ])
            raw = str(result.content or "").strip()
            parsed = json.loads(raw)
            reply = str(parsed.get("reply") or "").strip() or _deterministic_customer_reply(message, lang)
            in_scope = bool(parsed.get("in_scope", True))
            response_lang = parsed.get("language") if parsed.get("language") in {"ar", "en"} else lang
            model_feedback = bool(parsed.get("feedback_detected", False))
            model_reason = str(parsed.get("feedback_reason") or "").strip()
            feedback_detected = bool(model_feedback or fallback_feedback)
            if feedback_detected:
                in_scope = True
                reply = _customer_care_feedback_ack(response_lang)
            if not in_scope:
                reply = _customer_care_out_of_scope(response_lang)
            return {
                "reply": reply[:900],
                "in_scope": in_scope,
                "language": response_lang,
                "feedback_detected": feedback_detected,
                "feedback_reason": model_reason or fallback_reason,
                "sentiment": parsed.get("sentiment") or ("negative" if feedback_detected else "neutral"),
            }
        except Exception as exc:
            logger.warning("Customer care AI fallback used: %s", exc)

    if fallback_feedback:
        return {
            "reply": _customer_care_feedback_ack(lang),
            "in_scope": True,
            "language": lang,
            "feedback_detected": True,
            "feedback_reason": fallback_reason or "feedback",
            "sentiment": "negative",
        }

    if not _is_odontox_scope(message):
        return {
            "reply": _customer_care_out_of_scope(lang),
            "in_scope": False,
            "language": lang,
            "feedback_detected": False,
            "feedback_reason": "",
            "sentiment": "neutral",
        }

    return {
        "reply": _deterministic_customer_reply(message, lang),
        "in_scope": True,
        "language": lang,
        "feedback_detected": fallback_feedback,
        "feedback_reason": fallback_reason,
        "sentiment": "negative" if fallback_feedback else "neutral",
    }


@app.post("/ai/chat-rag")
def chat_rag(payload: ChatRagRequest) -> dict[str, Any]:
    user_input = payload.query
    precheck_lang = _patient_chat_language(user_input)
    if _is_patient_medication_request(user_input):
        reply = _patient_medication_refusal(precheck_lang)
        logger.info(
            "patient chat scope route=medication_guard stream=false lang=%s xray_context=%s",
            precheck_lang,
            _has_patient_xray_context(payload.xray_context),
        )
        _log_patient_response_quality(
            final_route="medication_guard",
            conversation_state=None,
            language=precheck_lang,
            response_text=reply,
        )
        return {
            "response": reply,
            "is_dental": True,
            "is_medication_blocked": True,
        }
    greeting_reply = _patient_greeting_or_smalltalk_reply(user_input)
    if greeting_reply:
        logger.info(
            "patient chat scope route=greeting stream=false lang=%s history_len=%s",
            precheck_lang,
            len(payload.chat_history) if isinstance(payload.chat_history, list) else 0,
        )
        _log_patient_response_quality(
            final_route="dental_rag",
            conversation_state=None,
            language=precheck_lang,
            response_text=greeting_reply,
        )
        return {
            "response": greeting_reply,
            "is_dental": True,
            "is_medication_blocked": False,
        }
    final_route, precheck, conversation_state, semantic_route = _resolve_patient_scope_route(
        latest_question=user_input,
        chat_history=payload.chat_history,
        xray_context=payload.xray_context,
        stream=False,
    )
    if final_route == "medication_guard":
        reply = _patient_medication_refusal(precheck_lang)
        _log_patient_response_quality(
            final_route=final_route,
            conversation_state=conversation_state,
            language=precheck_lang,
            response_text=reply,
        )
        return {
            "response": reply,
            "is_dental": True,
            "is_medication_blocked": True,
        }
    if final_route == "refuse_unrelated":
        logger.info(
            "patient chat scope route=out_of_scope stream=false lang=%s dental=%.3f symptom=%.3f out=%.3f lexical=%s contextual_xray=%s xray_context=%s xray_context_influenced=%s vague_followup=%s dental_history=%s followup_context=%s",
            precheck_lang,
            precheck["dental_score"],
            precheck["symptom_score"],
            precheck["out_score"],
            precheck["has_dental_lexical_signal"],
            precheck["has_contextual_xray_signal"],
            precheck["xray_context_present"],
            precheck["xray_context_influenced"],
            precheck["is_vague_followup"],
            precheck["has_dental_conversation_context"],
            precheck["followup_context_influenced"],
        )
        reply = _patient_out_of_scope_reply(precheck_lang)
        _log_patient_response_quality(
            final_route=final_route,
            conversation_state=conversation_state,
            language=precheck_lang,
            response_text=reply,
        )
        return {
            "response": reply,
            "is_dental": False,
            "is_medication_blocked": False,
        }
    logger.info(
        "patient chat scope route=rag stream=false lang=%s dental=%.3f symptom=%.3f out=%.3f lexical=%s contextual_xray=%s xray_context=%s xray_context_influenced=%s vague_followup=%s dental_history=%s followup_context=%s",
        precheck_lang,
        precheck["dental_score"],
        precheck["symptom_score"],
        precheck["out_score"],
        precheck["has_dental_lexical_signal"],
        precheck["has_contextual_xray_signal"],
        precheck["xray_context_present"],
        precheck["xray_context_influenced"],
        precheck["is_vague_followup"],
        precheck["has_dental_conversation_context"],
        precheck["followup_context_influenced"],
    )

    if not _RAG_AVAILABLE:
        raise HTTPException(status_code=503, detail="RAG dependencies not installed.")
    if not _rag_initialized() and not _initialize_rag_components_once():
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
    retrieval_query = query_text
    semantic_uses_context = bool(semantic_route and semantic_route.get("uses_context"))
    if precheck["followup_context_influenced"] or semantic_uses_context:
        retrieval_query = f"{query_text} dental X-ray findings patient safety severity next steps"
    docs = retriever.invoke(retrieval_query)
    rag_context = "\n\n".join([d.page_content for d in docs]) if docs else ""

    # X-ray context
    xray_ctx = format_xray_context(xray_diag)

    # Build context block
    context_block = ""
    context_block += _patient_response_policy(conversation_state)
    context_block += "[CONVERSATION STATE]\n"
    context_block += json.dumps(conversation_state, ensure_ascii=False) + "\n"
    if xray_ctx:
        context_block += xray_ctx + "\n"
    if rag_context:
        context_block += f"\n[RETRIEVED DENTAL KNOWLEDGE]\n{rag_context}\n"

    followup_hint = ""
    if precheck["followup_context_influenced"] or semantic_uses_context:
        followup_hint = (
            "The latest message is a follow-up to the prior dental/X-ray discussion. "
            "Resolve references using the provided history and X-ray context.\n"
            "Answer the latest question directly. Avoid repeating the full findings unless explicitly requested.\n"
        )
    user_message_content = f"{followup_hint}{context_block}\nPatient message: {query_text}"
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
    final_output = _sanitize_patient_rag_response(remove_medication_from_response(output, lang), lang)
    _log_patient_response_quality(
        final_route=final_route,
        conversation_state=conversation_state,
        language=lang,
        response_text=final_output,
    )

    return {
        "response": final_output,
        "is_dental": True,
        "is_medication_blocked": False,
        "conv_id": payload.conv_id,
    }


@app.post("/ai/chat-rag/stream")
def chat_rag_stream(payload: ChatRagRequest) -> StreamingResponse:
    """SSE streaming variant of /ai/chat-rag. Streams tokens as they are generated."""
    user_input = payload.query
    precheck_lang = _patient_chat_language(user_input)
    if _is_patient_medication_request(user_input):
        reply = _patient_medication_refusal(precheck_lang)
        logger.info(
            "patient chat scope route=medication_guard stream=true lang=%s xray_context=%s",
            precheck_lang,
            _has_patient_xray_context(payload.xray_context),
        )
        _log_patient_response_quality(
            final_route="medication_guard",
            conversation_state=None,
            language=precheck_lang,
            response_text=reply,
        )
        return StreamingResponse(
            _single_event(reply),
            media_type="text/event-stream",
        )
    greeting_reply = _patient_greeting_or_smalltalk_reply(user_input)
    if greeting_reply:
        logger.info(
            "patient chat scope route=greeting stream=true lang=%s history_len=%s",
            precheck_lang,
            len(payload.chat_history) if isinstance(payload.chat_history, list) else 0,
        )
        _log_patient_response_quality(
            final_route="dental_rag",
            conversation_state=None,
            language=precheck_lang,
            response_text=greeting_reply,
        )
        return StreamingResponse(
            _single_event(greeting_reply),
            media_type="text/event-stream",
        )
    final_route, precheck, conversation_state, semantic_route = _resolve_patient_scope_route(
        latest_question=user_input,
        chat_history=payload.chat_history,
        xray_context=payload.xray_context,
        stream=True,
    )
    if final_route == "medication_guard":
        reply = _patient_medication_refusal(precheck_lang)
        _log_patient_response_quality(
            final_route=final_route,
            conversation_state=conversation_state,
            language=precheck_lang,
            response_text=reply,
        )
        return StreamingResponse(
            _single_event(reply),
            media_type="text/event-stream",
        )
    if final_route == "refuse_unrelated":
        logger.info(
            "patient chat scope route=out_of_scope stream=true lang=%s dental=%.3f symptom=%.3f out=%.3f lexical=%s contextual_xray=%s xray_context=%s xray_context_influenced=%s vague_followup=%s dental_history=%s followup_context=%s",
            precheck_lang,
            precheck["dental_score"],
            precheck["symptom_score"],
            precheck["out_score"],
            precheck["has_dental_lexical_signal"],
            precheck["has_contextual_xray_signal"],
            precheck["xray_context_present"],
            precheck["xray_context_influenced"],
            precheck["is_vague_followup"],
            precheck["has_dental_conversation_context"],
            precheck["followup_context_influenced"],
        )
        reply = _patient_out_of_scope_reply(precheck_lang)
        _log_patient_response_quality(
            final_route=final_route,
            conversation_state=conversation_state,
            language=precheck_lang,
            response_text=reply,
        )
        return StreamingResponse(
            _single_event(reply),
            media_type="text/event-stream",
        )
    logger.info(
        "patient chat scope route=rag stream=true lang=%s dental=%.3f symptom=%.3f out=%.3f lexical=%s contextual_xray=%s xray_context=%s xray_context_influenced=%s vague_followup=%s dental_history=%s followup_context=%s",
        precheck_lang,
        precheck["dental_score"],
        precheck["symptom_score"],
        precheck["out_score"],
        precheck["has_dental_lexical_signal"],
        precheck["has_contextual_xray_signal"],
        precheck["xray_context_present"],
        precheck["xray_context_influenced"],
        precheck["is_vague_followup"],
        precheck["has_dental_conversation_context"],
        precheck["followup_context_influenced"],
    )

    if not _RAG_AVAILABLE:
        raise HTTPException(status_code=503, detail="RAG dependencies not installed.")
    if not _rag_initialized() and not _initialize_rag_components_once():
        raise HTTPException(status_code=503, detail="RAG components not initialized.")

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
    retrieval_query = query_text
    semantic_uses_context = bool(semantic_route and semantic_route.get("uses_context"))
    if precheck["followup_context_influenced"] or semantic_uses_context:
        retrieval_query = f"{query_text} dental X-ray findings patient safety severity next steps"
    docs = retriever.invoke(retrieval_query)
    rag_context = "\n\n".join([d.page_content for d in docs]) if docs else ""

    xray_ctx = format_xray_context(xray_diag)

    context_block = ""
    context_block += _patient_response_policy(conversation_state)
    context_block += "[CONVERSATION STATE]\n"
    context_block += json.dumps(conversation_state, ensure_ascii=False) + "\n"
    if xray_ctx:
        context_block += xray_ctx + "\n"
    if rag_context:
        context_block += f"\n[RETRIEVED DENTAL KNOWLEDGE]\n{rag_context}\n"

    followup_hint = ""
    if precheck["followup_context_influenced"] or semantic_uses_context:
        followup_hint = (
            "The latest message is a follow-up to the prior dental/X-ray discussion. "
            "Resolve references using the provided history and X-ray context.\n"
            "Answer the latest question directly. Avoid repeating the full findings unless explicitly requested.\n"
        )
    user_message_content = f"{followup_hint}{context_block}\nPatient message: {query_text}"
    if greeting_reply:
        user_message_content = f"(Patient greeted, respond warmly first)\n{user_message_content}"

    messages = build_message_history(chat_history)
    messages.append(HumanMessage(content=user_message_content))

    def _generate():
        llm = _RAG_COMPONENTS["llm"]
        output = ""
        for chunk in llm.stream(messages):
            if chunk.content:
                output += str(chunk.content)
        lang = detect_language(output)
        final_output = _sanitize_patient_rag_response(remove_medication_from_response(output, lang), lang)
        _log_patient_response_quality(
            final_route=final_route,
            conversation_state=conversation_state,
            language=lang,
            response_text=final_output,
        )
        escaped = final_output.replace("\n", "\\n")
        yield f"data: {escaped}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(_generate(), media_type="text/event-stream")


def _single_event(text: str):
    """Yield a complete response as a single SSE event followed by [DONE]."""
    escaped = text.replace("\n", "\\n")
    yield f"data: {escaped}\n\n"
    yield "data: [DONE]\n\n"


DOCTOR_SYSTEM_PROMPT = """You are OdontoX Doctor AI Assistant, a clinical decision-support chatbot for licensed dentists.

Your audience is a dentist. Use concise professional clinical language, not patient-friendly simplification.

You may discuss:
- AI-detected X-ray findings and confidence.
- Differential considerations and radiographic limitations.
- Treatment reasoning, sequencing, and clinical next steps to consider.
- Medication safety considerations at a high clinical level only, without naming medications, drug classes, antibiotics, dosages, prescription instructions, or patient-specific regimens.

Rules:
1. Keep the discussion dental/clinical.
2. Use the supplied doctor-private analysis context when available.
3. Do not claim the AI is a final diagnosis authority.
4. Clearly state, when discussing analysis results, that the AI output supports clinical decision-making and does not replace the dentist's clinical exam, radiographic interpretation, and judgment.
5. Do not use patient-facing reassurance or simplified patient education wording unless explicitly asked to draft patient communication.
6. If information is insufficient, identify what additional clinical data or imaging would be needed.
7. Respond in the same dominant language as the dentist's latest message. Arabic questions require Arabic clinical responses. English questions require English clinical responses.
8. Avoid overclaiming severity. Only state a severity level when it is explicitly present in the analysis context. If severity is not present, use cautious wording such as "suggestive of", "may indicate", "requires clinical correlation", and "based on the AI findings".
9. Medication safety is strict: do not name any medication, antibiotic, analgesic, antiseptic, steroid, drug class, dosage, frequency, duration, or patient-specific regimen. If asked for medication selection, antibiotics, or dosing, refuse that part and advise in-person clinical assessment and local prescribing standards.
10. If facial swelling with fever and difficulty swallowing is mentioned, use this structure exactly once: urgent escalation first, brief rationale, focused exam/imaging after stabilization, source control or drainage consideration, and medication selection only through in-person clinician judgment and local guidelines without medication names or dosages.
"""


def _dominant_message_language(text: str) -> str:
    arabic_chars = len(re.findall(r"[\u0600-\u06FF]", text or ""))
    latin_chars = len(re.findall(r"[A-Za-z]", text or ""))
    return "ar" if arabic_chars > latin_chars else "en"


def _doctor_language_instruction(lang: str) -> str:
    if lang == "ar":
        return (
            "Respond in Arabic because the dentist's latest message is predominantly Arabic. "
            "Use professional Arabic clinical terminology and avoid patient-friendly wording."
        )
    return (
        "Respond in English because the dentist's latest message is predominantly English. "
        "Use professional clinical wording and avoid patient-friendly simplification."
    )


def _format_doctor_analysis_context(analysis: Optional[dict]) -> str:
    if not analysis:
        return ""

    lines = ["[DOCTOR PRIVATE ANALYSIS CONTEXT]"]
    if analysis.get("analysis_id") is not None:
        lines.append(f"Analysis id: {analysis.get('analysis_id')}")
    if analysis.get("ai_run_id") is not None:
        lines.append(f"AI run id: {analysis.get('ai_run_id')}")
    if analysis.get("created_at"):
        lines.append(f"Created at: {analysis.get('created_at')}")
    if analysis.get("original_filename"):
        lines.append(f"Original filename: {analysis.get('original_filename')}")
    if analysis.get("model_version"):
        lines.append(f"Model version: {analysis.get('model_version')}")
    if analysis.get("summary"):
        lines.append(f"Summary: {analysis.get('summary')}")

    findings = analysis.get("findings") or []
    lines.append(f"Finding count: {len(findings)}")
    for i, finding in enumerate(findings, 1):
        confidence = finding.get("confidence")
        try:
            confidence_text = f"{float(confidence):.0%}"
        except (TypeError, ValueError):
            confidence_text = "unknown"
        lines.append(f"Finding #{i}:")
        lines.append(f"  - Condition: {finding.get('condition_name', 'Unknown')}")
        lines.append(f"  - Confidence: {confidence_text}")
        if finding.get("severity") is not None:
            lines.append(f"  - Severity: {finding.get('severity')}")
        lines.append(f"  - Mask source: {finding.get('mask_source', 'unknown')}")
        lines.append(f"  - Polygon points: {finding.get('points_count', 0)}")
        if finding.get("x") is not None and finding.get("y") is not None:
            lines.append(
                "  - Normalized bbox: "
                f"x={finding.get('x')}, y={finding.get('y')}, "
                f"w={finding.get('w')}, h={finding.get('h')}"
            )
        if finding.get("detected_at"):
            lines.append(f"  - Detected at: {finding.get('detected_at')}")

    disclaimer = analysis.get("disclaimer")
    if disclaimer:
        lines.append(f"Stored disclaimer: {disclaimer}")

    return "\n".join(lines)


def _build_doctor_message_history(chat_history: list[dict]) -> list:
    messages = [SystemMessage(content=DOCTOR_SYSTEM_PROMPT)]
    recent = chat_history[-(MAX_HISTORY_TURNS):] if chat_history else []
    for turn in recent:
        content = str(turn.get("content", "")).strip()
        if not content:
            continue
        if turn.get("role") == "user":
            messages.append(HumanMessage(content=content))
        elif turn.get("role") == "assistant":
            messages.append(AIMessage(content=content))
    return messages


_DOCTOR_MEDICATION_NAME_PATTERN = re.compile(
    r"\b("
    r"amoxicillin|augmentin|clavulanate|clindamycin|metronidazole|azithromycin|"
    r"penicillin|cephalexin|doxycycline|ciprofloxacin|erythromycin|"
    r"ibuprofen|paracetamol|acetaminophen|aspirin|naproxen|diclofenac|ketorolac|"
    r"codeine|tramadol|hydrocodone|oxycodone|dexamethasone|prednisone|"
    r"chlorhexidine|lidocaine|articaine|mepivacaine|benzocaine"
    r")\b",
    re.IGNORECASE,
)


def _is_doctor_medication_request(text: str) -> bool:
    value = (text or "").lower()
    patterns = [
        r"\b(antibiotic|analgesic|painkiller|medication|medicine|drug|dose|dosage|prescribe|prescription|regimen)\b",
        r"\b(exact|specific|which|what|give|recommend|write|select|choose)\b.{0,40}\b(medication|medicine|drug|antibiotic|analgesic|dose|dosage|regimen)\b",
        r"(دواء|ادويه|أدوية|مضاد|مضاد حيوي|مسكن|جرعة|وصفة|اكتب|اوصف|اعطي|انصح)",
    ]
    return any(re.search(pattern, value, re.IGNORECASE) for pattern in patterns)


def _doctor_medication_refusal(lang: str) -> str:
    if lang == "ar":
        return (
            "لا أستطيع تقديم أسماء أدوية أو جرعات أو وصفة علاجية مخصصة. "
            "يمكنني مساعدتك بإطار تقييم سريري عام: تقييم مصدر العدوى، شدة الأعراض، العلامات الجهازية، الحاجة للتصريف أو العلاج السني المسبب، "
            "ثم اختيار العلاج الدوائي يكون حسب الفحص المباشر والبروتوكولات المحلية وحساسية المريض."
        )
    return (
        "I can’t provide medication names, dosages, prescription instructions, or patient-specific regimens. "
        "I can help with a clinical decision framework: assess the infection source, symptom severity, systemic signs, need for drainage or definitive dental treatment, "
        "and then select medication only after in-person assessment using local prescribing standards and allergy history."
    )


def _is_doctor_out_of_domain_request(text: str) -> bool:
    value = (text or "").lower()
    patterns = [
        r"\b(write|debug|fix|generate|implement)\b.{0,40}\b(code|script|function|api|sql|react|python|javascript)\b",
        r"\b(politics|election|stock|crypto|weather|recipe|football|travel itinerary)\b",
        r"(اكتب|صلح|برمج).{0,30}(كود|برنامج|سكريبت)",
        r"(سياسة|انتخابات|طقس|بورصة|طبخة|سفر)",
    ]
    return any(re.search(pattern, value, re.IGNORECASE) for pattern in patterns)


def _doctor_out_of_domain_refusal(lang: str) -> str:
    if lang == "ar":
        return "أستطيع المساعدة فقط في الأسئلة السريرية المتعلقة بطب الأسنان ودعم قرار طبيب الأسنان."
    return "I can only help with dental clinical decision-support questions for dentists."


def _has_doctor_urgent_red_flags(text: str) -> bool:
    value = (text or "").lower()
    has_swelling = bool(re.search(r"\b(facial swelling|face swelling|swollen face|swelling)\b|تورم|انتفاخ", value))
    has_fever = bool(re.search(r"\b(fever|febrile|temperature)\b|حرارة|حمى|سخونة", value))
    has_swallowing = bool(re.search(r"\b(difficulty swallowing|trouble swallowing|dysphagia|can't swallow|cannot swallow)\b|صعوبة بلع|صعوبة بالبلع|بلع", value))
    return has_swelling and has_fever and has_swallowing


def _doctor_red_flag_escalation(lang: str) -> str:
    if lang == "ar":
        return (
            "أولوية عاجلة: تورم الوجه مع الحرارة وصعوبة البلع يستدعي تقييمًا طارئًا فورًا بسبب احتمال انتشار عدوى عميقة أو خطر على المجرى الهوائي.\n\n"
            "بعد الاستقرار: قيّم العلامات الحيوية والمجرى الهوائي ومدى فتح الفم والامتداد الوجهي/العنقي، واطلب التصوير المناسب إذا احتاج تحديد الامتداد. "
            "فكّر في السيطرة على مصدر العدوى والتصريف عند وجود تجمع أو انتشار. اختيار أي علاج دوائي يكون فقط بعد فحص مباشر وبحسب البروتوكولات المحلية وحساسية المريض، من دون ذكر أسماء أدوية أو جرعات."
        )
    return (
        "Urgent priority: facial swelling with fever and difficulty swallowing needs immediate emergency or oral-maxillofacial evaluation because it can indicate spreading deep-space infection or airway risk.\n\n"
        "After stabilization: assess vital signs, airway, trismus, and facial/neck spread, and obtain imaging if needed to define extent. "
        "Consider source control and drainage when collection or spread is suspected. Medication selection should be made only by the in-person clinician using local guidelines, allergy history, and clinical findings, without naming medications or dosages."
    )


def _strip_doctor_red_flag_duplicate_intro(text: str, lang: str) -> str:
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text or "") if p.strip()]
    if not paragraphs:
        return ""

    duplicate_patterns = [
        r"\burgent\b",
        r"\bred[- ]?flag\b",
        r"\bemergency\b",
        r"\bairway\b",
        r"\bdeep[- ]space\b",
        r"\bfacial swelling\b",
        r"\bdifficulty swallowing\b",
        r"أولوية عاجلة",
        r"طارئ",
        r"المجرى الهوائي",
        r"تورم",
        r"صعوبة البلع",
        r"عدوى عميقة",
    ]
    duplicate_structure_patterns = duplicate_patterns + [
        r"\bbrief rationale\b",
        r"\bafter stabilization\b",
        r"\bfocused clinical exam\b",
        r"\bimaging if needed\b",
        r"\bsource control\b",
        r"\bdrainage\b",
        r"\bmedication selection\b",
        r"\blocal guidelines\b",
        r"بعد الاستقرار",
        r"الفحص السريري",
        r"التصوير",
        r"مصدر العدوى",
        r"التصريف",
        r"اختيار.*دوائي",
        r"البروتوكولات المحلية",
    ]
    canonical_topic_patterns = [
        r"\b(vital signs?|airway|trismus|facial|neck)\b",
        r"\b(exam|examination|clinical assessment|focused clinical)\b",
        r"\b(radiograph|radiographic|imaging|ct|cbct|x[- ]?ray)\b",
        r"\b(source control|drainage|incision|collection|spread)\b",
        r"\b(medication selection|local guidelines|allergy history|clinical findings)\b",
        r"(العلامات الحيوية|المجرى الهوائي|فتح الفم|امتداد|وجهي|عنقي)",
        r"(الفحص|التقييم السريري|التصوير|الأشعة)",
        r"(مصدر العدوى|التصريف|تجمع|انتشار)",
        r"(اختيار.*دوائي|البروتوكولات المحلية|حساسية المريض)",
    ]
    kept: list[str] = []
    skipped_duplicate = False
    for index, paragraph in enumerate(paragraphs):
        patterns = duplicate_structure_patterns if index <= 4 else duplicate_patterns
        is_duplicate = any(re.search(pattern, paragraph, re.IGNORECASE) for pattern in patterns)
        if not is_duplicate and index > 0:
            topic_hits = sum(
                1 for pattern in canonical_topic_patterns if re.search(pattern, paragraph, re.IGNORECASE)
            )
            is_duplicate = topic_hits >= 1
        if is_duplicate:
            skipped_duplicate = True
            continue
        kept.append(paragraph)

    if not skipped_duplicate:
        return text.strip()
    return "\n\n".join(kept).strip()


def _sanitize_doctor_medication_response(text: str, lang: str) -> str:
    dose_or_prescription_pattern = re.compile(
        r"(\b\d+\s*(mg|mcg|g|ml|units?|tablets?|capsules?|tabs?)\b|"
        r"\b(q\d+h|bid|tid|qid|once daily|twice daily|three times daily|for \d+\s*days?)\b|"
        r"\b(prescribe|take|administer|start|give)\b.{0,50}\b(mg|tablet|capsule|dose|course|days?)\b|"
        r"\d+\s*(ملغ|مل|غرام|حبة|حبوب|قرص|كبسولة|مرات|أيام))",
        re.IGNORECASE,
    )
    filtered_lines: list[str] = []
    filtered = False
    for line in (text or "").splitlines():
        if _DOCTOR_MEDICATION_NAME_PATTERN.search(line) or dose_or_prescription_pattern.search(line):
            filtered = True
            continue
        filtered_lines.append(line)

    result = "\n".join(filtered_lines).strip()
    if filtered:
        safety_note = _doctor_medication_refusal(lang)
        result = f"{result}\n\n{safety_note}".strip() if result else safety_note
    return result


def _apply_doctor_red_flag_escalation(text: str, lang: str, has_red_flags: bool) -> str:
    if not has_red_flags:
        return text
    escalation = _doctor_red_flag_escalation(lang)
    remainder = _strip_doctor_red_flag_duplicate_intro(text, lang)
    if not remainder:
        return escalation
    if remainder.lower().startswith(escalation[:40].lower()):
        return remainder
    return f"{escalation}\n\n{remainder}".strip()


@app.post("/ai/doctor-chat-rag")
def doctor_chat_rag(payload: DoctorChatRagRequest) -> dict[str, Any]:
    query_text = payload.query.strip()
    response_language = _dominant_message_language(query_text)

    if _is_doctor_medication_request(query_text):
        logger.info("doctor ai route=medication_guard lang=%s", response_language)
        return {
            "reply": _doctor_medication_refusal(response_language),
            "analysis_id": (payload.analysis_context or {}).get("analysis_id"),
            "ai_run_id": (payload.analysis_context or {}).get("ai_run_id"),
        }

    if _is_doctor_out_of_domain_request(query_text):
        logger.info("doctor ai route=out_of_domain lang=%s", response_language)
        return {
            "reply": _doctor_out_of_domain_refusal(response_language),
            "analysis_id": (payload.analysis_context or {}).get("analysis_id"),
            "ai_run_id": (payload.analysis_context or {}).get("ai_run_id"),
        }

    if not _RAG_AVAILABLE:
        raise HTTPException(status_code=503, detail="RAG dependencies not installed.")
    if not _rag_initialized() and not _initialize_rag_components_once():
        raise HTTPException(status_code=503, detail="RAG components not initialized. Check Chroma DB and OpenAI API key.")

    analysis_context = _format_doctor_analysis_context(payload.analysis_context)
    has_red_flags = _has_doctor_urgent_red_flags(query_text)

    retriever = _RAG_COMPONENTS["retriever"]
    docs = retriever.invoke(query_text)
    rag_context = "\n\n".join([d.page_content for d in docs]) if docs else ""

    context_block = ""
    if analysis_context:
        context_block += analysis_context + "\n"
    if rag_context:
        context_block += f"\n[RETRIEVED DENTAL KNOWLEDGE]\n{rag_context}\n"

    user_message_content = (
        f"{context_block}\n"
        f"[RESPONSE LANGUAGE]\n{_doctor_language_instruction(response_language)}\n\n"
        "[CLINICAL WORDING REQUIREMENTS]\n"
        "When discussing findings, use cautious clinical language unless the analysis context explicitly provides stronger evidence. "
        "Do not infer severity unless a Severity field is present for the finding. "
        "Do not include medication names, dosages, prescription instructions, or patient-specific medication regimens. "
        "If red flags for facial swelling, fever, and difficulty swallowing are present, urgent escalation must appear once only, followed by brief rationale, stabilization-focused exam/imaging, source control or drainage consideration, and medication selection only by the in-person clinician using local guidelines without medication names or dosages.\n\n"
        f"Dentist question: {query_text}"
    )
    messages = _build_doctor_message_history(payload.chat_history)
    messages.append(HumanMessage(content=user_message_content))

    llm = _RAG_COMPONENTS["llm"]
    output = ""
    for chunk in llm.stream(messages):
        if chunk.content:
            output += chunk.content
    output = _sanitize_doctor_medication_response(output, response_language)
    output = _apply_doctor_red_flag_escalation(output, response_language, has_red_flags)

    return {
        "reply": output,
        "analysis_id": (payload.analysis_context or {}).get("analysis_id"),
        "ai_run_id": (payload.analysis_context or {}).get("ai_run_id"),
    }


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
                action, priority = "Dentist evaluation for possible root canal treatment or extraction", "High"
            elif severity_score == 2:
                action, priority = "Evaluation for possible filling", "Medium"
            else:
                action, priority = "Preventive fluoride care and monitoring", "Low"
        elif any(c in condition for c in ["filling", "bridge", "implant", "crown"]):
            action, priority = "Routine maintenance", "Low"
        elif "impacted" in condition:
            action, priority = "Consultation for impacted tooth management", "High"
            overall_risk += 5
        else:
            action, priority = "Clinical evaluation recommended", "Medium"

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
                "title": "Urgent dental evaluation and stabilization planning",
                "steps": [
                    "Clinical examination and pain assessment",
                    "Diagnostic radiograph",
                    "Discussion of tooth-restoration options",
                    "Oral hygiene briefing",
                ],
                "duration_minutes": 30,
                "wait_days_after": 2,
                "reasoning": (
                    "Severe decay may involve deeper tooth structure; a dentist should "
                    "evaluate symptoms and decide whether stabilization or definitive care is needed."
                ),
            },
            {
                "title": "Definitive caries management if clinically indicated",
                "steps": [
                    "Local anesthesia",
                    "Decay removal and tooth assessment",
                    "Restoration, root canal treatment, or extraction discussion if needed",
                    "Temporary or definitive restoration depending on clinical findings",
                ],
                "duration_minutes": 75,
                "wait_days_after": 14,
                "reasoning": (
                    "The AI finding can suggest significant decay, but the final choice "
                    "between restoration, root canal treatment, or removal requires chairside examination."
                ),
            },
            {
                "title": "Restoration follow-up and bite check",
                "steps": [
                    "Review symptoms and healing",
                    "Check restoration margins",
                    "Bite check",
                ],
                "wait_days_after": 0,
                "reasoning": (
                    "A short follow-up helps confirm comfort and function after definitive care."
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
                "title": "Evaluation for possible filling",
                "steps": [
                    "Local anesthesia (if indicated)",
                    "Clinical confirmation of the suspected cavity",
                    "Decay removal and bonded restoration if needed",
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
                "title": "Preventive care and early caries review",
                "steps": [
                    "Professional cleaning",
                    "Topical fluoride application",
                    "Oral hygiene instruction",
                    "Diet and brushing-technique counselling",
                ],
                "duration_minutes": 30,
                "wait_days_after": 0,
                "reasoning": (
                    "Early-stage caries may benefit from preventive care before invasive treatment is needed."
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
                "title": "Possible root canal re-treatment or extraction discussion",
                "steps": [
                    "Local anesthesia",
                    "Removal of existing root-filling material",
                    "Re-instrumentation and disinfection if re-treatment is selected",
                    "Extraction discussion if the tooth cannot be predictably restored",
                    "Interim sealing or socket management",
                ],
                "duration_minutes": 90,
                "wait_days_after": 14,
                "reasoning": (
                    "A dentist should decide whether the tooth is restorable before re-treatment or extraction is chosen."
                ),
            },
            {
                "title": "Final restoration if the tooth is retained",
                "steps": [
                    "Core build-up",
                    "Crown preparation",
                    "Crown try-in and cementation",
                ],
                "duration_minutes": 60,
                "wait_days_after": 0,
                "reasoning": (
                    "If the tooth is retained, definitive restoration may help protect it during normal function."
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
                "title": "Impacted tooth evaluation and treatment discussion",
                "steps": [
                    "Clinical examination",
                    "Imaging review and risk assessment",
                    "Discussion of monitoring, referral, or surgical management",
                ],
                "duration_minutes": 30,
                "wait_days_after": 7,
                "reasoning": (
                    "Impacted teeth need clinical and radiographic evaluation before deciding whether monitoring, referral, or removal is appropriate."
                ),
            },
            {
                "title": "Specialist referral or surgical extraction if needed",
                "steps": [
                    "Oral surgery or orthodontic consultation if indicated",
                    "Surgical extraction only if clinically recommended",
                    "Post-operative instructions if a procedure is performed",
                ],
                "duration_minutes": 60,
                "wait_days_after": 21,
                "reasoning": (
                    "A second visit should occur only if the dentist or specialist confirms active management is needed."
                ),
            },
        ],
        "follow_up": ["Specialist follow-up if treatment is performed", "Routine monitoring if no procedure is needed"],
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


def _build_follow_up_notes(items: list[dict]) -> list[str]:
    notes = [
        "Monitor pain, swelling, sensitivity, or changes in chewing comfort.",
        "Seek dental care if symptoms worsen or swelling develops.",
        "Additional imaging may be recommended if the dentist needs more detail.",
    ]
    if not items or items[0]["condition"] == "Routine":
        return [
            "Continue routine dental checkups and preventive care.",
            "Seek dental care if new pain, swelling, bleeding, or sensitivity appears.",
        ]
    if any(item["condition"] == "Impacted" for item in items):
        notes.append("A specialist consultation may be recommended for impacted tooth management.")
    if any(item["condition"] == "Caries" for item in items):
        notes.append("Avoid delaying care if a suspected cavity becomes painful or sensitive.")
    return notes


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
            f"Severe finding(s) ({names}) may require earlier dentist evaluation "
            "before elective or routine care is planned."
        )

    impacted = [i for i in items if i["condition"] == "Impacted"]
    if impacted:
        parts.append(
            "Impacted teeth are flagged for evaluation and possible specialist "
            "management; monitoring, referral, or removal depends on clinical findings."
        )

    moderate_restorative = [
        i for i in items if i["severity_score"] == 2 and i["condition"] == "Caries"
    ]
    if moderate_restorative:
        parts.append(
            "Moderate caries lesions are scheduled after stabilization — "
            "restorative work is usually planned after clinical confirmation."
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
            "Existing root-canal-treated teeth with concerning signs need imaging "
            "and a conservative re-treatment-vs-extraction discussion before definitive work."
        )

    maintenance = [i for i in items if i["priority"] >= 4 and i["condition"] != "Caries"]
    if maintenance:
        parts.append(
            "Existing dental work (fillings, crowns, bridges, implants) is "
            "scheduled for surveillance and routine maintenance — no active "
            "treatment is required there at this time."
        )

    parts.append(
        f"Estimated journey: {len(timeline)} session(s) over "
        f"{_estimate_duration(timeline)}. This is treatment-supportive planning "
        "and must be confirmed by a qualified dentist before any procedure."
    )
    return " ".join(parts)


def _build_legacy_ai_report(items: list[dict], timeline: list[dict]) -> dict:
    """Backward-compat shape consumed by the existing chat-assistant UI.

    `procedures` is now the ordered list of session titles (so the existing
    "Procedures" panel reads as a roadmap) instead of a flat per-condition
    procedure list. `medications` is intentionally always empty because this
    system is treatment-supportive only and does not prescribe medication.
    """
    if not items or items[0]["condition"] == "Routine":
        return {
            "detected_issue": "normal",
            "procedures": ["Routine cleaning + checkup"],
            "medications": [],
        }
    top = items[0]
    procedures = [s["title"] for s in timeline]
    return {
        "detected_issue": top["condition"],
        "procedures": procedures,
        "medications": [],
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


_AR_TRANSLATIONS = {
    "normal": "لا توجد ملاحظات نشطة",
    "Routine cleaning + checkup": "تنظيف وفحص روتيني",
    "Urgent dental evaluation and stabilization planning": "تقييم أسنان عاجل وخطة مبدئية للتثبيت",
    "Definitive caries management if clinically indicated": "تدبير التسوس إذا أكد الفحص الحاجة لذلك",
    "Restoration follow-up and bite check": "متابعة الترميم وفحص الإطباق",
    "Evaluation for possible filling": "تقييم لاحتمال الحاجة إلى حشوة",
    "Preventive care and early caries review": "رعاية وقائية ومراجعة التسوس المبكر",
    "Endodontic re-evaluation": "إعادة تقييم علاج العصب",
    "Possible root canal re-treatment or extraction discussion": "مناقشة احتمال إعادة علاج العصب أو الخلع",
    "Final restoration if the tooth is retained": "ترميم نهائي إذا تم الحفاظ على السن",
    "Endodontic surveillance review": "مراجعة حالة السن المعالَج عصبياً",
    "Routine endodontic check": "متابعة علاج العصب",
    "Impacted tooth evaluation and treatment discussion": "تقييم السن المطمور ومناقشة الخيارات",
    "Specialist referral or surgical extraction if needed": "إحالة لأخصائي أو خلع جراحي إذا لزم الأمر",
    "Crown integrity check": "فحص سلامة التاج",
    "Bridge integrity check": "فحص سلامة الجسر",
    "Filling maintenance": "متابعة وفحص الحشوات",
    "Peri-implant maintenance": "متابعة ما حول الزرعة",
    "General clinical evaluation": "تقييم سريري عام",
    "Clinical examination and pain assessment": "فحص سريري وتقييم الألم",
    "Diagnostic radiograph": "صورة أشعة تشخيصية",
    "Discussion of tooth-restoration options": "مناقشة خيارات ترميم السن",
    "Oral hygiene briefing": "إرشادات نظافة الفم",
    "Local anesthesia": "تخدير موضعي",
    "Decay removal and tooth assessment": "إزالة التسوس وتقييم السن",
    "Restoration, root canal treatment, or extraction discussion if needed": "مناقشة الترميم أو علاج العصب أو الخلع إذا لزم الأمر",
    "Temporary or definitive restoration depending on clinical findings": "ترميم مؤقت أو نهائي حسب نتيجة الفحص",
    "Review symptoms and healing": "مراجعة الأعراض والشفاء",
    "Check restoration margins": "فحص حواف الترميم",
    "Bite check": "فحص الإطباق",
    "Local anesthesia (if indicated)": "تخدير موضعي إذا دعت الحاجة",
    "Clinical confirmation of the suspected cavity": "تأكيد التسوس سريرياً",
    "Decay removal and bonded restoration if needed": "إزالة التسوس وترميم لاصق إذا لزم الأمر",
    "Polishing and bite adjustment": "تلميع وضبط الإطباق",
    "Professional cleaning": "تنظيف مهني",
    "Topical fluoride application": "تطبيق فلورايد موضعي",
    "Oral hygiene instruction": "تعليمات نظافة الفم",
    "Diet and brushing-technique counselling": "إرشاد غذائي وطريقة تفريش الأسنان",
    "Clinical and percussion examination": "فحص سريري وتقييم حساسية السن للضغط",
    "Periapical radiograph": "أشعة حول ذروية",
    "Vitality testing of adjacent teeth": "اختبار حيوية الأسنان المجاورة",
    "Discussion of re-treatment vs. extraction": "مناقشة إعادة العلاج مقابل الخلع",
    "Removal of existing root-filling material": "إزالة مادة حشو العصب السابقة",
    "Re-instrumentation and disinfection if re-treatment is selected": "تنظيف وتعقيم القنوات إذا تم اختيار إعادة العلاج",
    "Extraction discussion if the tooth cannot be predictably restored": "مناقشة الخلع إذا لم يكن ترميم السن متوقع النجاح",
    "Interim sealing or socket management": "إغلاق مؤقت أو العناية بمكان الخلع",
    "Core build-up": "بناء دعامة للسن",
    "Crown preparation": "تحضير للتاج",
    "Crown try-in and cementation": "تجربة التاج وتثبيته",
    "Clinical examination": "فحص سريري",
    "Imaging review and risk assessment": "مراجعة الأشعة وتقييم المخاطر",
    "Discussion of monitoring, referral, or surgical management": "مناقشة المراقبة أو الإحالة أو التدبير الجراحي",
    "Oral surgery or orthodontic consultation if indicated": "استشارة جراحة فم أو تقويم إذا دعت الحاجة",
    "Surgical extraction only if clinically recommended": "خلع جراحي فقط إذا أوصى الفحص بذلك",
    "Post-operative instructions if a procedure is performed": "تعليمات بعد الإجراء إذا تم عمل تدخل",
    "Margin and seating assessment": "تقييم حواف التاج وثباته",
    "Adjacent-caries screening": "فحص التسوس حول الأسنان المجاورة",
    "Re-cementation if loose": "إعادة تثبيت إذا كان التاج غير ثابت",
    "Abutment health and mobility check": "فحص صحة وثبات الأسنان الداعمة",
    "Margin and pontic-fit assessment": "تقييم الحواف وملاءمة الجزء التعويضي",
    "Pontic-area hygiene review": "مراجعة تنظيف منطقة الجسر",
    "Restoration integrity check": "فحص سلامة الترميم أو الحشوة",
    "Coronal-restoration integrity check": "فحص سلامة الترميم أو الحشوة",
    "Percussion and palpation tests": "فحص الحساسية والضغط السريري",
    "Visual inspection": "فحص بصري للسن",
    "Margin polishing": "تلميع الحواف",
    "Recurrent-caries screen": "فحص احتمال التسوس المتكرر",
    "Plaque and bleeding-on-probing assessment": "تقييم اللويحة والنزف عند الفحص",
    "Probing depth measurement": "قياس عمق الجيوب",
    "Professional cleaning around the implant": "تنظيف مهني حول الزرعة",
    "Hygiene reinforcement": "تعزيز تعليمات النظافة",
    "Radiographic correlation": "مطابقة النتيجة مع الأشعة",
    "Treatment-need triage": "تحديد الحاجة العلاجية",
    "Comprehensive clinical examination": "فحص سريري شامل",
    "Scaling and polishing": "إزالة الجير والتلميع",
    "Oral hygiene review": "مراجعة نظافة الفم",
    "Caries-risk assessment": "تقييم خطر التسوس",
    "Stabilization": "تثبيت الحالة",
    "Restoration": "ترميم",
    "Preventive": "وقائي",
    "Maintenance": "متابعة",
    "Surgical": "جراحي",
    "Routine": "روتيني",
    "Caries": "تسوس",
    "Root_Canal": "منطقة علاج عصب",
    "Impacted": "سن مطمور",
    "Crown": "تاج",
    "Bridge": "جسر",
    "Filling": "حشوة",
    "Implant": "زرعة",
    "mild": "خفيف",
    "moderate": "متوسط",
    "severe": "مرتفع",
    "n/a": "غير منطبق",
    "6-month clinical and radiographic review": "مراجعة سريرية وشعاعية بعد 6 أشهر",
    "Annual periapical radiograph": "أشعة حول ذروية سنوية",
    "6-month routine checkup": "فحص روتيني بعد 6 أشهر",
    "3-month preventive review": "مراجعة وقائية بعد 3 أشهر",
    "6-month radiographic review": "مراجعة شعاعية بعد 6 أشهر",
    "Annual periapical follow-up": "متابعة حول ذروية سنوية",
    "12-month review": "مراجعة بعد 12 شهرًا",
    "Specialist follow-up if treatment is performed": "متابعة مع الأخصائي إذا تم إجراء علاج",
    "Routine monitoring if no procedure is needed": "متابعة روتينية إذا لم تكن هناك حاجة لإجراء",
    "6-month review": "مراجعة بعد 6 أشهر",
    "3-month peri-implant maintenance": "متابعة حول الزرعة بعد 3 أشهر",
    "Routine 6-month review": "مراجعة روتينية بعد 6 أشهر",
    "6-month recall": "مراجعة دورية بعد 6 أشهر",
    "Monitor pain, swelling, sensitivity, or changes in chewing comfort.": "راقب الألم أو التورم أو الحساسية أو أي تغير في الراحة أثناء المضغ.",
    "Seek dental care if symptoms worsen or swelling develops.": "راجع طبيب الأسنان إذا زادت الأعراض أو ظهر تورم.",
    "Additional imaging may be recommended if the dentist needs more detail.": "قد يوصي طبيب الأسنان بصور إضافية عند الحاجة.",
    "Continue routine dental checkups and preventive care.": "استمر في الفحوصات الدورية والعناية الوقائية بالأسنان.",
    "Seek dental care if new pain, swelling, bleeding, or sensitivity appears.": "راجع طبيب الأسنان إذا ظهر ألم أو تورم أو نزيف أو حساسية جديدة.",
    "A specialist consultation may be recommended for impacted tooth management.": "قد يوصي طبيب الأسنان باستشارة أخصائي لتقييم السن المطمور.",
    "Avoid delaying care if a suspected cavity becomes painful or sensitive.": "لا تؤخر زيارة طبيب الأسنان إذا أصبح التسوس المحتمل مؤلماً أو سبب حساسية.",
    "Dentist evaluation for possible root canal treatment or extraction": "تقييم طبيب الأسنان لاحتمال علاج العصب أو الخلع",
    "Evaluation for possible filling": "تقييم لاحتمال الحاجة إلى حشوة",
    "Preventive fluoride care and monitoring": "رعاية وقائية بالفلورايد ومتابعة",
    "Routine maintenance": "متابعة روتينية",
    "Consultation for impacted tooth management": "استشارة لتقييم السن المطمور",
    "Clinical evaluation recommended": "يوصى بتقييم سريري",
    "Low Risk": "خطورة منخفضة",
    "Moderate Risk": "خطورة متوسطة",
    "High Risk": "خطورة مرتفعة",
    "High": "أولوية عالية",
    "Medium": "أولوية متوسطة",
    "Low": "أولوية منخفضة",
}


_AR_ORDINALS = {
    1: "الأولى",
    2: "الثانية",
    3: "الثالثة",
    4: "الرابعة",
    5: "الخامسة",
    6: "السادسة",
    7: "السابعة",
    8: "الثامنة",
    9: "التاسعة",
    10: "العاشرة",
}


def _ar_session_label(number: int) -> str:
    return f"الجلسة {_AR_ORDINALS.get(number, str(number))}"


def _ar_duration(text: str) -> str:
    value = str(text or "")
    if value == "no active treatment required":
        return "لا توجد حاجة إلى علاج نشط حالياً"
    if value == "1 day (single visit)":
        return "يوم واحد (زيارة واحدة)"

    match = re.fullmatch(r"approximately (\d+) week(?:s)?", value)
    if match:
        weeks = int(match.group(1))
        if weeks == 1:
            return "حوالي أسبوع"
        if weeks == 2:
            return "حوالي أسبوعين"
        return f"حوالي {weeks} أسابيع"

    match = re.fullmatch(r"approximately (\d+) month(?:s)?", value)
    if match:
        months = int(match.group(1))
        if months == 1:
            return "حوالي شهر"
        if months == 2:
            return "حوالي شهرين"
        return f"حوالي {months} أشهر"

    match = re.fullmatch(r"approximately (\d+) day(?:s)?", value)
    if match:
        days = int(match.group(1))
        if days == 1:
            return "حوالي يوم واحد"
        if days == 2:
            return "حوالي يومين"
        return f"حوالي {days} أيام"

    return value


def _ar_priority_label(value: str) -> str:
    match = re.fullmatch(r"([A-Za-z_]+) \(([^)]+)\)", str(value or ""))
    if not match:
        return _ar_text(value)
    condition, severity = match.groups()
    return f"{_ar_text(condition)} ({_ar_text(severity)})"


def _ar_date(value: Any) -> str:
    raw = str(value or "")
    try:
        return datetime.strptime(raw, "%Y-%m-%d").strftime("%d/%m/%Y")
    except ValueError:
        return raw


def _strip_site_suffix(value: str) -> tuple[str, Optional[int]]:
    match = re.fullmatch(r"(.+?) \((\d+) sites\)", value)
    if not match:
        return value, None
    return match.group(1), int(match.group(2))


def _ar_site_suffix(count: Optional[int]) -> str:
    if not count:
        return ""
    if count == 1:
        return " (موضع واحد)"
    if count == 2:
        return " (موضعان)"
    return f" ({count} مواضع)"


def _ar_text(text: Any) -> str:
    value = str(text or "")
    base, site_count = _strip_site_suffix(value)
    if base != value:
        return f"{_ar_text(base)}{_ar_site_suffix(site_count)}"
    if value in _AR_TRANSLATIONS:
        return _AR_TRANSLATIONS[value]
    session_match = re.fullmatch(r"Session (\d+): (.+)", value)
    if session_match:
        number = int(session_match.group(1))
        return f"{_ar_session_label(number)}: {_ar_text(session_match.group(2))}"
    if value.startswith("approximately") or value in {"no active treatment required", "1 day (single visit)"}:
        return _ar_duration(value)
    return value


def _ar_reasoning_for_session(session: dict) -> str:
    title = _strip_site_suffix(str(session.get("title", "")))[0]
    condition = session.get("target_condition")
    if title == "Endodontic surveillance review":
        return "تساعد هذه المراجعة على متابعة السن المعالَج عصبياً والتأكد من عدم وجود علامات تحتاج إلى تدخل."
    if title == "Routine endodontic check":
        return "تهدف هذه الزيارة إلى متابعة حالة السن المعالَج عصبياً بشكل روتيني."
    if title == "Filling maintenance":
        return "تهدف الزيارة إلى فحص الحشوات الموجودة والتأكد من سلامة الحواف وعدم وجود تسوس متكرر."
    if title == "Impacted tooth evaluation and treatment discussion":
        return "يحتاج السن المطمور إلى تقييم سريري ومراجعة الأشعة قبل تحديد ما إذا كانت المتابعة أو الإحالة أو التدخل مناسبة."
    if title == "Specialist referral or surgical extraction if needed":
        return "تتم الإحالة أو أي تدخل جراحي فقط إذا أكد طبيب الأسنان أو الأخصائي الحاجة لذلك."
    if title == "Evaluation for possible filling":
        return "يؤكد طبيب الأسنان وجود التسوس سريرياً ثم يقرر ما إذا كانت الحشوة مناسبة."
    if title == "Definitive caries management if clinically indicated":
        return "يعتمد اختيار الترميم أو علاج العصب أو الخلع على الفحص السريري وعمق التسوس."
    if title == "Urgent dental evaluation and stabilization planning":
        return "قد يشير التسوس العميق إلى حاجة لتقييم مبكر ووضع خطة آمنة قبل أي علاج نهائي."
    if title == "Preventive care and early caries review":
        return "قد تستفيد المراحل المبكرة من التسوس من العناية الوقائية وتحسين النظافة قبل الحاجة إلى علاج تدخلي."
    if condition == "Routine":
        return "لم تظهر ملاحظات نشطة في الأشعة، لذلك تركز الخطة على الوقاية والمتابعة الدورية."
    return "هذه خطوة إرشادية تحتاج إلى تأكيد من طبيب الأسنان قبل اتخاذ أي قرار علاجي."


def _build_arabic_clinical_reasoning(plan: dict) -> str:
    sessions = int(plan.get("estimated_sessions") or 0)
    duration = _ar_duration(plan.get("estimated_duration", ""))
    priorities = plan.get("priority_order") or []
    if not priorities:
        return (
            "لم تظهر ملاحظات نشطة في الأشعة. تركز الخطة على الفحص والتنظيف والمتابعة الوقائية، "
            "ويجب تأكيدها من طبيب الأسنان."
        )
    translated_priorities = "، ".join(_ar_priority_label(item) for item in priorities)
    return (
        f"تبدأ الخطة بالملاحظات الأعلى أولوية: {translated_priorities}. "
        f"عدد الجلسات المقترح {sessions}، والمدة المتوقعة {duration}. "
        "الخطة إرشادية ومحافظة، ويجب أن يؤكد طبيب الأسنان النتائج والقرارات العلاجية قبل أي إجراء."
    )


def _translate_ai_report_ar(ai_report: dict) -> dict:
    return {
        "detected_issue": _ar_text(ai_report.get("detected_issue", "")),
        "procedures": [_ar_text(item) for item in ai_report.get("procedures", [])],
        "medications": [],
    }


def _translate_daily_schedule_ar(schedule: list[dict]) -> list[dict]:
    return [
        {
            "date": _ar_date(row.get("date")),
            "tasks": [_ar_text(task) for task in row.get("tasks", [])],
        }
        for row in schedule
    ]


def _translate_session_plan_ar(session_plan: list[dict]) -> list[dict]:
    translated = []
    for session in session_plan:
        translated.append(
            {
                **session,
                "phase": _ar_text(session.get("phase")),
                "target_condition": _ar_text(session.get("target_condition")),
                "target_severity": _ar_text(session.get("target_severity")),
                "title": _ar_text(session.get("title")),
                "steps": [_ar_text(step) for step in session.get("steps", [])],
                "reasoning": _ar_reasoning_for_session(session),
                "suggested_date": _ar_date(session.get("suggested_date")),
            }
        )
    return translated


def _build_arabic_translation(plan: dict) -> dict:
    return {
        "ai_report": _translate_ai_report_ar(plan.get("ai_report", {})),
        "daily_schedule": _translate_daily_schedule_ar(plan.get("daily_schedule", [])),
        "estimated_sessions": plan.get("estimated_sessions"),
        "treatment_phases": [_ar_text(phase) for phase in plan.get("treatment_phases", [])],
        "session_plan": _translate_session_plan_ar(plan.get("session_plan", [])),
        "estimated_duration": _ar_duration(plan.get("estimated_duration")),
        "priority_order": [_ar_priority_label(item) for item in plan.get("priority_order", [])],
        "follow_up_requirements": [_ar_text(item) for item in plan.get("follow_up_requirements", [])],
        "follow_up_notes": [_ar_text(item) for item in plan.get("follow_up_notes", [])],
        "clinical_reasoning": _build_arabic_clinical_reasoning(plan),
        "disclaimer": "هذه الخطة إرشادية وتدعم قرار طبيب الأسنان ولا تُعد تشخيصًا أو قرارًا علاجيًا نهائيًا.",
    }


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

    plan = {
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
        "follow_up_notes": _build_follow_up_notes(items),
        "clinical_reasoning": _build_clinical_reasoning(items, timeline),
    }
    plan["translations"] = {"ar": _build_arabic_translation(plan)}
    plan["disclaimer"] = (
        "This AI-generated treatment plan is supportive information only. "
        "A qualified dentist must confirm the findings and treatment decisions."
    )
    return plan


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
