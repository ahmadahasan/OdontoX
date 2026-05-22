# Local Setup

## What
Minimal local run sequence for frontend, backend, and python gateway.

## Docker Compose Option
Docker Compose support is available for a reproducible full-stack local
environment. It is additive and does not replace the non-Docker workflow below.
Developers can still run frontend, backend, Python gateway, and MySQL manually.

Added root Docker files:
- `docker-compose.yml`
- `docker-compose.dev.yml`
- `.env.example`
- `.dockerignore`

Added service Dockerfiles:
- `OdontoX/backend/Dockerfile`
- `OdontoX/frontend/Dockerfile`
- `python_ai_gateway/Dockerfile`

Added frontend nginx/runtime env support:
- `OdontoX/frontend/nginx.conf`
- `OdontoX/frontend/public/env.js`
- `OdontoX/frontend/public/env.template.js`
- `OdontoX/frontend/docker-entrypoint.d/40-odontox-env.sh`

Added MySQL compatibility init:
- `OdontoX/docker/mysql/10-compat-migrations.sql`

First Docker run:
```bash
cp .env.example .env
docker compose --env-file .env up --build
```

Containerized dev override:
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env up --build
```

Compose persists MySQL, uploads, Chroma/RAG, scheduling fallback state, and the
local mail outbox through named volumes. See
`docs/deployment/docker_compose.md` for service URLs, env requirements, and
limitations.

## One-time setup

### 1. Env files
Copy each `.env.example` to `.env` and fill in real values:
- `OdontoX/backend/.env.example` → `OdontoX/backend/.env`
- `OdontoX/frontend/.env.example` → `OdontoX/frontend/.env`
- `python_ai_gateway/.env.example` → `python_ai_gateway/.env`

`INTERNAL_AUTH_TOKEN` MUST be identical in `OdontoX/backend/.env` and
`python_ai_gateway/.env`, otherwise the backend → gateway calls will fail
with `401 Missing or invalid X-Internal-Auth header`.

For Google patient login/signup, `VITE_GOOGLE_CLIENT_ID` in
`OdontoX/frontend/.env` and `GOOGLE_CLIENT_ID` in `OdontoX/backend/.env`
must be the same Google OAuth Web Client ID.

### 2. Dependencies

**Node**
```powershell
cd E:\Project_Chatbot\OdontoX\backend
npm install

cd E:\Project_Chatbot\OdontoX\frontend
npm install
```

**Python** — gateway venv (Python 3.13). The project standard is
`E:\Project_Chatbot\.venv-gateway`:
```powershell
cd E:\Project_Chatbot
python -m venv .venv-gateway
.\.venv-gateway\Scripts\Activate.ps1
pip install -r python_ai_gateway\requirements.txt
```
If you previously used `E:\MLNN_Project_2025\venv`, the `.venv-gateway` is
intentionally a 1:1 mirror of it (langchain 0.3.x + `langchain-chroma` +
`langchain-huggingface` + `ultralytics` + `torch` + `pymysql` + `psycopg`).

### 3. Databases
- **MySQL** must be reachable by the backend (`DB_HOST` / `DB_PORT` / `DB_NAME` / `DB_USER` / `DB_PASSWORD` in `OdontoX/backend/.env`). Load `OdontoX/database_scheme.sql` if you're starting fresh.
- **Treatment Plan booking OTP** requires the booking OTP table and email-delivery columns. Apply:
  - `OdontoX/backend/config/create-appointment-booking-otps.sql`
  - `OdontoX/backend/config/alter-appointment-booking-otps-email-delivery.sql`
- **Patient Treatment Planning occurrence edit/delete** requires per-occurrence override storage. Apply:
  - `OdontoX/backend/config/create-medication-schedule-occurrence-overrides.sql`
- **PostgreSQL** is required only if `BOOKING_VIA_AGENT_ENABLED=true` or `AGENT_USE_MYSQL_READTHROUGH=false` — that's where the scheduling agent's local tables live (`DATABASE_URL` in `python_ai_gateway/.env`).
- **Scheduling Assistant clinic data** should use OdontoX MySQL read-through for normal local/dev runtime:
  - `AGENT_USE_MYSQL_READTHROUGH=true`
  - `MYSQL_URL=mysql+pymysql://.../odontox`
  These values belong in `python_ai_gateway/.env`. The optional
  `python_ai_gateway/doctor_agent/.env` file is for isolated demo runs only and
  is not auto-loaded.

### 4. Booking OTP Email
Treatment Plan appointment booking now requires a real OTP. For local
development, set:

```text
BOOKING_OTP_DELIVERY_CHANNEL=email
BOOKING_OTP_HASH_SECRET=<long-random-secret>
BOOKING_OTP_TTL_SECONDS=300
BOOKING_OTP_RESEND_COOLDOWN_SECONDS=60
BOOKING_OTP_MAX_ATTEMPTS=5
```

To send real email, also configure:

```text
SMTP_HOST=
SMTP_PORT=
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
```

If SMTP is missing or unavailable in local development, OTP emails are written to:

```text
OdontoX/backend/logs/mail-outbox.log
```

Twilio SMS remains future-compatible through
`BOOKING_OTP_DELIVERY_CHANNEL=sms`, but email is the current default.

### 5. Editor (VS Code / Cursor / Windsurf)
`.vscode/settings.json` pins `python.defaultInterpreterPath` to
`.venv-gateway`. If yellow squiggles persist after a clone, run
`Python: Select Interpreter` and choose
`E:\Project_Chatbot\.venv-gateway\Scripts\python.exe`, then
`Python: Restart Language Server`.

## Running (three terminals, in this order)

### Terminal 1 — Python AI Gateway (port 8001)
```powershell
cd E:\Project_Chatbot
.\.venv-gateway\Scripts\Activate.ps1
python -m uvicorn python_ai_gateway.app:app --host 127.0.0.1 --port 8001 --reload
```
- `--reload` restarts the gateway on file changes; drop it for a stable run.
- Recommended RAG warmup values in `python_ai_gateway/.env`:
  ```text
  RAG_STARTUP_WARMUP=true
  RAG_STARTUP_WARMUP_MODE=background
  ```
- `background` lets the gateway accept requests while RAG initializes. Treatment Plan stays fast because it does not wait for RAG.
- `RAG_STARTUP_WARMUP=false` keeps lazy behavior; `RAG_STARTUP_WARMUP_MODE=blocking` waits for RAG before readiness completes.
- Restart the Python gateway after changing RAG warmup env vars.
- Verify: `curl http://127.0.0.1:8001/health` → `{"ok": true, ..., "rag_status": "ready"|"initializing", "rag_initialized": true|false, "rag_initializing": true|false, "rag_warmup_enabled": true|false, "rag_warmup_mode": "background"|"blocking", "scheduling_status": "ready"}`.

### Terminal 2 — Node/Express Backend (port 5000)
```powershell
cd E:\Project_Chatbot\OdontoX\backend
npm run dev
```
- `npm run dev` uses nodemon (auto-reload on file changes). Use `npm start` for a single process without reload.
- Verify: `curl http://127.0.0.1:5000/api/health`.

### Terminal 3 — React/Vite Frontend (port 5173)
```powershell
cd E:\Project_Chatbot\OdontoX\frontend
npm run dev
```
- Vite prints `Local: http://localhost:5173/` — open in a browser.
- `VITE_API_BASE_URL=http://localhost:5000/api` is the default; do not duplicate `/api`.
- If Google login/signup is enabled, Google Cloud Console must include
  `http://localhost:5173` as an Authorized JavaScript origin. No redirect URI
  is required because the frontend posts the Google ID token to
  `POST /api/auth/google`.

## Smoke tests
- Backend HTTP smoke (backend must be running): `cd OdontoX\backend && npm run smoke`
- Backend auth regression tests (no running server required): `cd OdontoX\backend && npm test`
- Frontend production build: `cd OdontoX\frontend && npm run build`. The frontend uses route-level lazy loading, so the old single large JS chunk warning should not appear; current main entry chunk is about `182.63 kB`.
- Gateway HTTP smoke (gateway must be running): `cd python_ai_gateway && python smoke_test.py`
- Treatment-plan endpoint quick check:
  ```powershell
  curl.exe -X POST http://127.0.0.1:8001/ai/treatment-plan `
    -H "Content-Type: application/json" `
    -d '{\"detections\":[{\"condition_name\":\"Caries\",\"confidence\":0.9}]}'
  ```

## Risks
- Activating `.venv-gateway` requires PowerShell execution policy `RemoteSigned` or higher. Set once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- Frontend build (`npm run build`) only works after `npm install` in `OdontoX/frontend`.
- Frontend CSS is still globally bundled, and route splitting may emit many small `lucide-react` icon chunks. These are known follow-up optimization items, not build blockers.
- Backend smoke fails with `ECONNREFUSED` if backend or gateway are not running.
- Forgetting `Activate.ps1` will run the system Python which is missing all gateway deps.

See [[docs/deployment/troubleshooting.md]] and [[docs/deployment/environment_variables.md]].
