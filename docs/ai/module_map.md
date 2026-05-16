# AI Module Map

## What
AI-related components across backend and python gateway.

| Layer | Component | File |
|---|---|---|
| Backend provider | YOLO dispatch + fallback | `/OdontoX/backend/src/modules/ai/providers/yolo.provider.js` |
| Backend provider | RAG chat sync + stream + fallback | `/OdontoX/backend/src/modules/ai/providers/chatbot.provider.js` |
| Backend provider | Scheduling + fallback | `/OdontoX/backend/src/modules/ai/providers/scheduling.provider.js` |
| Backend provider | Treatment-plan + fallback | `/OdontoX/backend/src/modules/ai/providers/treatment-plan.provider.js` |
| Backend mock | Treatment-plan mock (matches gateway shape) | `/OdontoX/backend/src/modules/ai/providers/treatment-plan.mock.js` |
| Backend service helper | `getAiRunFindings` — enriches detections with bbox from report | `/OdontoX/backend/src/modules/ai/ai.service.js:361-396` |
| Backend integration | HTTP client to Python gateway | `/OdontoX/backend/src/integration/python-ai.client.js` |
| Python gateway | FastAPI AI endpoints | `/python_ai_gateway/app.py` |
| Gateway: treatment templates | `TREATMENT_TEMPLATES` blueprint dict + helpers | `/python_ai_gateway/app.py:1012-1758` |
| Gateway: clinical engine port | `_generate_clinical_report` (from `recommendation.py`) | `/python_ai_gateway/app.py:913-987` |
| Scheduling agent | LangGraph tools and planner | `/python_ai_gateway/doctor_agent/agent.py` |
| Source scripts (integrated, not run) | Severity + procedure design references | `/recomendation-system/recommendation.py`, `/recomendation-system/add.py` |

## Why
Documents where fallback decisions, provider boundaries, and treatment-plan blueprints are enforced.

## How treatment-plan templates work
- `TREATMENT_TEMPLATES` is a dict keyed by `(canonical_condition, severity_label)`. Severity `None` is a wildcard match for every severity (used by existing-restoration findings).
- Each entry holds `phase`, `priority`, `sessions[]` (each with `title`, `steps`, `duration_minutes`, `wait_days_after`, `reasoning`), and `follow_up[]`.
- Adding a new condition or severity only requires extending this dict — no other code references condition strings directly.

## Risks
- Provider fallback to mock can hide upstream outages.
- Streaming path behavior depends on `USE_PY_AI_RAG_SERVICE` and `STREAM_RAG`.
- Treatment-plan: `treatment-plan.mock.js` and the gateway endpoint must stay in lockstep on response shape — divergence breaks the FE in dev mode.
- The `recomendation-system/` source scripts are kept for traceability; they are **not** wired into any runner. Running them as Flask apps would conflict with the Node backend port (5000).

See [[docs/flows/rag_chat_flow.md]] and [[docs/flows/treatment_plan_flow.md]].
