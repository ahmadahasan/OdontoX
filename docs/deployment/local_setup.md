# Local Setup

## What
Minimal local run sequence for frontend, backend, and python gateway.

## Steps
1. Backend env:
   - Copy `OdontoX/backend/.env.example` to `.env` and set DB/JWT/Google/internal tokens.
2. Frontend env:
   - Copy `OdontoX/frontend/.env.example`.
3. Python env:
   - Copy `python_ai_gateway/.env.example`.
4. Install deps:
   - backend: `npm install` in `OdontoX/backend`
   - frontend: `npm install` in `OdontoX/frontend`
   - python: `pip install -r python_ai_gateway/requirements.txt`
5. Start services:
   - backend: `node src/server.js` (`OdontoX/backend`)
   - frontend: `npm run dev` (`OdontoX/frontend`)
   - python: `uvicorn python_ai_gateway.app:app --host 127.0.0.1 --port 8001`

## Verification
- backend: `GET /api/health`
- python: `GET /health`
- optional smoke: `npm run smoke` in backend, `python smoke_test.py` in python gateway.

## Dependencies
- MySQL reachable by backend.
- Optional PostgreSQL for scheduling agent.

## Risks
- Without installing frontend deps, `vite` is unavailable.
- Backend smoke test fails if services are not already running.

See [[docs/deployment/troubleshooting.md]].
