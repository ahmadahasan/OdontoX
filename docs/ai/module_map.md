# AI Module Map

## What
AI-related components across backend and python gateway.

| Layer | Component | File |
|---|---|---|
| Backend provider | YOLO dispatch + fallback | `/OdontoX/backend/src/modules/ai/providers/yolo.provider.js` |
| Backend provider | RAG chat sync + stream + fallback | `/OdontoX/backend/src/modules/ai/providers/chatbot.provider.js` |
| Backend provider | Scheduling + fallback | `/OdontoX/backend/src/modules/ai/providers/scheduling.provider.js` |
| Backend provider | Treatment-plan + fallback | `/OdontoX/backend/src/modules/ai/providers/treatment-plan.provider.js` |
| Backend integration | HTTP client to Python gateway | `/OdontoX/backend/src/integration/python-ai.client.js` |
| Python gateway | FastAPI AI endpoints | `/python_ai_gateway/app.py` |
| Scheduling agent | LangGraph tools and planner | `/python_ai_gateway/doctor_agent/agent.py` |

## Why
Documents where fallback decisions and provider boundaries are enforced.

## Risks
- Provider fallback to mock can hide upstream outages.
- Streaming path behavior depends on `USE_PY_AI_RAG_SERVICE` and `STREAM_RAG`.

See [[docs/flows/rag_chat_flow.md]] and [[docs/flows/treatment_plan_flow.md]].
