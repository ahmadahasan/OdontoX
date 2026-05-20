# AI Gateway Architecture

## What
FastAPI app that hosts:
- YOLO X-ray analysis endpoints (path-based + multipart)
- RAG chat endpoints (sync + streaming SSE)
- Multi-session treatment-plan generator
- Mounted scheduling sub-application

## Why
Separates Python AI/runtime dependencies from the Node business API. The
gateway is also where the source scripts in `recomendation-system/` live
as **integrated logic** — not as separate Flask processes.

## How
- App init: `python_ai_gateway/app.py:70`.
- Internal auth middleware: `app.py:98-115` (optional, env-controlled).
- Request-id middleware: `app.py:118-144`.
- YOLO endpoints (sync `analyze-xray` + `analyze-xray-multipart`): `app.py:147-382`.
- RAG initialization (Chroma + HuggingFace embeddings + ChatOpenAI): shared lazy/warmup path in `python_ai_gateway/app.py`.
- Patient chat endpoints (sync + SSE stream): `app.py:594-789`.
- Patient chat semantic precheck: runs before RAG for scope blocking, medication-request guarding, and common oral-symptom safety replies.
- Doctor clinical chat endpoint: `POST /ai/doctor-chat-rag` in `python_ai_gateway/app.py`, using a separate `DOCTOR_SYSTEM_PROMPT`.
- **Treatment plan section** (severity scoring + clinical engine + multi-session planner): `app.py:792-1758`.
- Scheduling agent mount: `app.py:1760+`.

## Patient RAG Chat Scope Precheck
Patient `/ai/chat-rag` and `/ai/chat-rag/stream` run a patient-chat semantic
precheck before normal RAG processing.

- Short Arabic/English dental symptom questions are treated as in-scope. The
  fixed Arabic example is `اسناني بتوجعني شو اعمل`.
- Common oral symptom prompts can be answered before RAG with safe, general
  dental guidance: no final diagnosis, no medication names, no dosages, and
  dentist/urgent-care guidance when symptoms warrant it.
- Clearly unrelated non-dental questions remain blocked with a polite
  dental-only refusal.
- Medication requests are guarded before RAG so prescription-style requests do
  not reach the retrieval/model path.
- Normal patient dental/knowledge questions still use RAG after the precheck.
- Doctor AI and Customer Care prompts/flows were not changed.

## RAG Startup Warmup
Treatment Plan is intentionally independent from RAG initialization. The
deterministic `/ai/treatment-plan` route stays fast and does not wait for
Chroma, HuggingFace embeddings, or ChatOpenAI setup.

RAG/chatbot components can be warmed at Python gateway startup with:

```text
RAG_STARTUP_WARMUP=true|false
RAG_STARTUP_WARMUP_MODE=background|blocking
```

Modes:
- `false`: keeps lazy behavior. RAG initializes when the first patient or doctor RAG chat endpoint needs it.
- `background`: gateway starts normally, then initializes RAG in a background thread. Treatment Plan and other deterministic endpoints remain available while warmup runs.
- `blocking`: gateway startup waits for RAG initialization before readiness completes. Use only when deployment readiness should mean RAG is fully loaded.

The startup warmup path and the first chat request share one initialization
lock, so a chat request arriving during warmup waits on the same initialization
instead of starting a duplicate Chroma/HuggingFace/OpenAI load. If warmup is
disabled or fails, `/ai/chat-rag`, `/ai/chat-rag/stream`, and
`/ai/doctor-chat-rag` still attempt lazy initialization when called.

`/health` exposes RAG visibility:
- `rag_initialized`
- `rag_initializing`
- `rag_warmup_enabled`
- `rag_warmup_mode`
- `rag_last_error`
- `rag_status`

Recommended local/prod default:

```text
RAG_STARTUP_WARMUP=true
RAG_STARTUP_WARMUP_MODE=background
```

Restart the Python gateway after changing these values.

## Doctor AI Assistant Direction
Doctor AI Assistant Phase A should reuse the gateway's X-ray analysis capability through the Node backend provider layer, but it must remain a separate doctor-owned workflow:

- Do not call patient `/api/chats` directly for doctor AI.
- Do not store doctor standalone uploads in patient `xrays`.
- Store doctor-private analysis metadata/results in `doctor_ai_analyses` or equivalent.
- Limit doctor analysis visibility to the owning doctor and admins.
- Add admin review only for submitted doctor model feedback.
- Doctor chatbot Phase B minimal now uses a separate doctor clinical RAG endpoint/prompt. It does not reuse the patient chat prompt or patient `/api/chats`.
- Doctor chatbot responses follow the dominant language of the doctor's latest message: Arabic question -> Arabic clinical response; English question -> English clinical response.
- The doctor prompt avoids overclaiming severity unless severity exists in the analysis context, and uses cautious clinical wording such as `suggestive of`, `may indicate`, `requires clinical correlation`, and `based on the AI findings`.
- Medication discussion remains high-level and clinician-oriented, without exact dosages or final treatment decisions.
- Patient chatbot behavior was not changed by the doctor prompt/language refinement.

## Treatment Plan Internals
The treatment-plan section is the largest single subsystem in the gateway.
It composes three pieces of logic into one endpoint:

| Sub-stage | Helper(s) | Source of design |
|---|---|---|
| Per-detection severity | `_severity_for_detection` (`app.py:863-894`) | `recomendation-system/recommendation.py` (area×conf, rescaled to normalized bbox) |
| Clinical report (findings / risk / status) | `_generate_clinical_report` (`app.py:913-987`) | Verbatim port of `recommendation.py.generate_clinical_report` |
| Treatment templates (per condition × severity blueprint) | `TREATMENT_TEMPLATES` (`app.py:1012-1351`) | Designed in this project — extends the static `add.py` lookup into multi-session pathways with phase / priority / wait_days |
| Routine-recall fallback | `_ROUTINE_VISIT_ITEM` (`app.py:1353-1382`) | New, used when no findings flagged |
| Item building + timeline assembly | `_build_treatment_items`, `_build_session_timeline` (`app.py:1418-1533`) | New, orders chains by priority + buffers between conditions |
| Summary helpers | `_estimate_duration`, `_build_priority_order`, `_build_treatment_phases`, `_build_follow_up_list`, `_build_clinical_reasoning` (`app.py:1535-1659`) | New |
| Backward-compat shaping | `_build_legacy_ai_report`, `_build_legacy_daily_schedule` (`app.py:1662-1705`) | Preserves the existing `ChatAssistantPage.tsx` contract |
| Endpoint | `treatment_plan` (`app.py:1727-1758`) | Composes all of the above |

See [[docs/flows/treatment_plan_flow.md]] for the full request → response journey.

## Dependencies
- `ultralytics` for YOLO inference.
- `langchain_openai`, `langchain_chroma`, `langchain_huggingface` (+ `langchain-community` for back-compat).
- `chromadb` for vector store persistence.
- `sentence-transformers` for the multilingual MiniLM embedding model.
- `OPENAI_API_KEY` required for RAG + agent model usage.
- `psycopg` (PostgreSQL) for the scheduling agent's local tables.
- `pymysql` for optional MySQL read-through in the agent.

Standardized venv: `E:\Project_Chatbot\.venv-gateway` (Python 3.13, 211 packages, mirrors `E:\MLNN_Project_2025\venv` 1:1).

## Risks
- RAG initialization failure returns 503 at runtime for RAG chat endpoints, but Treatment Plan remains available because it does not depend on RAG.
- Unauthenticated exposure risk if internal auth is disabled and the service is publicly reachable.
- Streaming responses rely on the client honoring SSE framing (`data: ...\n\n` + `[DONE]`).
- Treatment-plan response shape is large — keep `treatment-plan.mock.js` in lockstep so dev/local mode does not diverge.

## Related
[[docs/ai/module_map.md]], [[docs/flows/xray_analysis_flow.md]], [[docs/flows/rag_chat_flow.md]], [[docs/flows/treatment_plan_flow.md]]
