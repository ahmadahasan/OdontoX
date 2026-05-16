# CURRENT_STATE

## Completed Systems
- Express API with `/api` mount and module routers (`OdontoX/backend/src/app.js:24`, `OdontoX/backend/src/routes/index.js:37-66`).
- React frontend shells for public/admin/dentist (`OdontoX/frontend/main.tsx:16-18`).
- FastAPI AI gateway: health, xray analysis (sync + multipart), RAG chat (sync + SSE), treatment plan, scheduling mount (`python_ai_gateway/app.py:242-1758`).
- LangGraph scheduling agent endpoints and tools (`python_ai_gateway/doctor_agent/main.py:56-149`, `agent.py:58-246`).
- MySQL schema snapshot matches backend domain shape (`OdontoX/database_scheme.sql:49-473`).

## Recent Work (latest first)

### Treatment-plan redesign — dynamic multi-session planner
- Static `condition → procedure` lookup replaced by a template-based, severity-aware multi-session planner (`python_ai_gateway/app.py:792-1758`).
- New response fields: `estimated_sessions`, `treatment_phases`, `session_plan[]`, `estimated_duration`, `priority_order`, `follow_up_requirements`, `clinical_reasoning`.
- Backward-compat preserved: `ai_report`, `daily_schedule`, `clinical_report` still emitted.
- Backend: new `getAiRunFindings` (`ai.service.js:361-396`) recovers bbox info from `reports.report_text.findings` so the `ai_run_id` path produces area-weighted severity. The controller (`ai.controller.js:141-185`) wires it in. Mock provider (`treatment-plan.mock.js`) mirrors the new shape.
- Severity scoring + clinical-report shape ported verbatim from `recomendation-system/recommendation.py`. Treatment-lookup base ported from `recomendation-system/add.py`. The two source scripts are NOT run as separate Flask services — only their logic is integrated.
- Verified with a 9-case TestClient suite (severe Caries + Impacted → 6-session 5-week journey, single moderate Caries → 1-session filling, mild Caries → preventive visit, mixed maintenance, failing RCT, multi-site, empty detections, legacy ai_run_id without bbox, original smoke-test contract).

### Environment cleanup
- Gateway venv standardized at `E:\Project_Chatbot\.venv-gateway` (Python 3.13.2, mirrors `E:\MLNN_Project_2025\venv` 1:1, 211 packages, all RAG + langchain 0.3.x + ultralytics + torch + pymysql + psycopg).
- Removed unused environments: `Project_Chatbot/.venv`, `Project_Chatbot/Rag_Model/Rag_Model/.venv`, `…/venv`, `…/venv311`.
- `.vscode/settings.json` pins `python.defaultInterpreterPath` to `.venv-gateway` and sets `python.analysis.extraPaths` so Pylance resolves `from doctor_agent.main import app` and `from detection_constants import ...`.

## Active Bugs / Open Risks
- Frontend build requires `npm install` in `OdontoX/frontend` before `npm run dev` works (Vite must be present in deps).
- Backend smoke test (`npm run smoke`) requires the backend + gateway to be running first (otherwise `ECONNREFUSED`).
- Route-link prefix composition can produce `/api/api/...` if backend returns `/api/...` paths and frontend base already includes `/api`.
- Chat and scheduling providers intentionally fall back to mock on integration errors (`OdontoX/backend/src/modules/ai/providers/chatbot.provider.js:35-37`, `scheduling.provider.js:21-24`). Treatment-plan provider does the same when `ALLOW_MOCK_AI_FALLBACK=true`.

## Deployment Status
- No CI/CD pipeline manifests in this repository path. **Needs Verification** for production pipeline ownership.
- Environment-based toggles enable safe rollout of Python AI features (`OdontoX/backend/src/config/env.js:12-30`).

## Known Blockers
- Missing local dependency install prevents frontend build verification.
- Backend + gateway must both be running to validate the end-to-end flows (smoke + chat-stream + treatment-plan).
- Some readiness/audit markdown files in the repo root reference older path names; treat those reports as advisory, not source of truth.

## Unfinished Optional Work
- Streaming RAG is feature-flagged (`STREAM_RAG`); on by default in `.env` but disable-able for rollback.
- Agent persistence enhancements not evidenced in live service code. **Needs Verification** if external infra adds this.
- FE does not yet render the new treatment-plan roadmap fields (`session_plan`, `clinical_reasoning`, etc.) — the existing `ai_report` + `daily_schedule` rendering still works thanks to backward compatibility.

## Production Readiness Summary
- Core implementation exists for auth, booking, chat, xray analysis, reports, treatment-plan suggestion, and scheduling.
- Production hardening gaps remain around structured logging, dependency pinning/version governance, and explicit startup config validation.

See [[docs/audits/deployment_readiness.md]] and [[docs/bugs/known_issues.md]].
