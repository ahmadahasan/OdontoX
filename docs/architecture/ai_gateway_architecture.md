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
- RAG initialization (Chroma + HuggingFace embeddings + ChatOpenAI): `app.py:385-591`.
- Chat endpoints (sync + SSE stream): `app.py:594-789`.
- **Treatment plan section** (severity scoring + clinical engine + multi-session planner): `app.py:792-1758`.
- Scheduling agent mount: `app.py:1760+`.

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
- RAG initialization failure returns 503 at runtime (`app.py:606-609`, `:712-714`).
- Unauthenticated exposure risk if internal auth is disabled and the service is publicly reachable.
- Streaming responses rely on the client honoring SSE framing (`data: ...\n\n` + `[DONE]`).
- Treatment-plan response shape is large — keep `treatment-plan.mock.js` in lockstep so dev/local mode does not diverge.

## Related
[[docs/ai/module_map.md]], [[docs/flows/xray_analysis_flow.md]], [[docs/flows/rag_chat_flow.md]], [[docs/flows/treatment_plan_flow.md]]
