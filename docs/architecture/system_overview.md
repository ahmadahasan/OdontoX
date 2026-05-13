# System Overview

## What
End-to-end topology:

```
[React/Vite Frontend]
   |  JWT Bearer + JSON/FormData + SSE fetch
   v
[Node/Express Backend /api]
   |  HTTP (X-Internal-Auth)
   v
[FastAPI Python AI Gateway]
   |-- YOLO analyze
   |-- RAG chat (sync + SSE)
   |-- Treatment plan
   \-- Mounted scheduling agent

[Doctor Agent]
   |-- PostgreSQL (local agent domain tables)
   \-- Optional MySQL read-through + callback to /api/internal/ai-bookings

[MySQL]
   <- source-of-truth for OdontoX domain
```

## Why
The split keeps user/session/domain operations in Node/MySQL while isolating AI workloads in Python.

## How
- Frontend API base comes from `VITE_API_BASE_URL` (`OdontoX/frontend/app/lib/api.ts:1-3`).
- Backend mounts every API under `/api` (`OdontoX/backend/src/app.js:24`).
- Backend delegates AI calls through `/src/integration/python-ai.client.js`.
- Python gateway exposes `/health`, `/ai/analyze-xray`, `/ai/chat-rag`, `/ai/chat-rag/stream`, `/ai/treatment-plan`.

## Dependencies
- Frontend: React + react-router + Vite.
- Backend: Express + Sequelize + mysql2 + JWT + Multer.
- Python: FastAPI + ultralytics + langchain + chroma + langgraph + sqlalchemy.

## Risks
- URL prefix mismatch between frontend/base URL and backend-returned API paths.
- Multi-service deployment requires strict env consistency and internal auth token parity.

## Related Files
- `OdontoX/frontend/main.tsx`
- `OdontoX/backend/src/app.js`
- `OdontoX/backend/src/routes/index.js`
- `OdontoX/backend/src/integration/python-ai.client.js`
- `python_ai_gateway/app.py`

See [[docs/architecture/service_interactions.md]].
