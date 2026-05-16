# PROJECT_BRAIN

Central engineering brain for OdontoX.

## What
OdontoX is a multi-service dental platform with:
- React/Vite frontend shells (`/`, `/admin`, `/dentist`) (`OdontoX/frontend/main.tsx:14-20`)
- Node/Express API mounted under `/api` (`OdontoX/backend/src/app.js:24`)
- FastAPI AI gateway (`python_ai_gateway/app.py:70`)
- Multi-session treatment planner inside the gateway (`python_ai_gateway/app.py:792-1758`)
- LangGraph scheduling agent mounted at `/ai/scheduling-agent` (`python_ai_gateway/app.py:1760+`)

## Why
Use this file as the single entry for onboarding, debugging, production support, and AI-agent task routing.

## Fast Navigation
1. [[docs/READING_ORDER.md]]
2. [[docs/CURRENT_STATE.md]]
3. [[docs/architecture/system_overview.md]]
4. [[docs/api/endpoints.md]]
5. [[docs/deployment/environment_variables.md]]
6. [[docs/flows/xray_analysis_flow.md]]
7. [[docs/agents/safe_modification_rules.md]]

## Service Boundaries
| Service | Responsibility | Data Store |
|---|---|---|
| Frontend | UI and API calls via `apiRequest`/`toApiUrl` | Browser storage (`odontox_token`, `odontox_user`) |
| Backend API | Auth, domain workflows, route orchestration, persistence | MySQL via Sequelize + SQL |
| Python AI gateway | YOLO inference, RAG chat, treatment-plan generation, scheduling mount | Chroma + model files + optional PG agent state |
| Doctor agent | Scheduling tool orchestration + optional booking call-back | PostgreSQL tables + optional MySQL read-through |

## Critical Runtime Entry Points
- Frontend app shell: `OdontoX/frontend/main.tsx`
- Backend server bootstrap: `OdontoX/backend/src/server.js`
- Backend route index: `OdontoX/backend/src/routes/index.js`
- Python gateway app: `python_ai_gateway/app.py`
- LangGraph agent runtime: `python_ai_gateway/doctor_agent/agent.py`

## Dependencies
- JWT auth (`jsonwebtoken`) and bcrypt hashing in backend (`OdontoX/backend/src/utils/token.js:1-5`, `OdontoX/backend/src/utils/hash.js:1-9`)
- MySQL (`OdontoX/backend/src/config/db.js:4-13`)
- FastAPI + LangChain + Chroma (`python_ai_gateway/requirements.txt:1-20`)

## High-Risk Areas
- Route prefixing (`/api` + relative/absolute URL composition)
- Booking integrity (`time_slots` optimistic update and internal booking)
- AI fallback behavior (mock fallbacks when Python integration is disabled/fails)
- Internal auth/HMAC chain for agent-driven booking

See: [[docs/agents/safe_modification_rules.md]]
