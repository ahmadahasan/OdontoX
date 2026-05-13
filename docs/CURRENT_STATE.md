# CURRENT_STATE

## Completed Systems
- Express API with `/api` mount and module routers is implemented (`OdontoX/backend/src/app.js:24`, `OdontoX/backend/src/routes/index.js:37-66`).
- React frontend shells for public/admin/dentist are implemented (`OdontoX/frontend/main.tsx:16-18`).
- FastAPI AI gateway exposes health, xray analysis, RAG chat (sync+stream), treatment plan, and scheduling mount (`python_ai_gateway/app.py:180-810`).
- LangGraph scheduling agent endpoints and tools are implemented (`python_ai_gateway/doctor_agent/main.py:56-149`, `python_ai_gateway/doctor_agent/agent.py:58-246`).
- MySQL schema snapshot exists and matches backend domain shape (`OdontoX/database_scheme.sql:49-473`).

## Active Bugs / Open Risks
- Frontend build not currently runnable in this workspace because `vite` is missing in PATH/deps (`npm run build` returned `vite: not found`).
- Backend smoke test requires running backend service; current run failed on `ECONNREFUSED` at `127.0.0.1:5000`.
- Route-link prefix composition can produce `/api/api/...` if backend returns `/api/...` paths and frontend base already includes `/api`.
- Chat and scheduling providers intentionally fall back to mock on integration errors (`OdontoX/backend/src/modules/ai/providers/chatbot.provider.js:35-37`, `OdontoX/backend/src/modules/ai/providers/scheduling.provider.js:21-24`).

## Deployment Status
- No CI/CD pipeline manifests were found in this repository path. **Needs Verification** for production pipeline ownership.
- Environment-based toggles exist for safe rollout of Python AI features (`OdontoX/backend/src/config/env.js:12-24`).

## Known Blockers
- Missing local dependency install prevents frontend build verification in this environment.
- Backend smoke flow cannot pass unless backend/python services are up.
- Some readiness/audit markdown files in repo root reference paths that differ from current code layout; treat those reports as advisory, not source of truth.

## Unfinished Optional Work
- Streaming RAG is feature-flagged (`STREAM_RAG`) and may be disabled by default.
- Agent persistence enhancements are not evidenced in live service code. **Needs Verification** if external infra adds this.

## Production Readiness Summary
- Core implementation exists for auth, booking, chat, xray analysis, reports, treatment-plan suggestion, and scheduling.
- Production hardening gaps remain around structured logging, dependency pinning/version governance, and explicit startup config validation.

See [[docs/audits/deployment_readiness.md]] and [[docs/bugs/known_issues.md]].
