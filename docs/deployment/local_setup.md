# Local Setup

## What
Minimal local run sequence for frontend, backend, and python gateway.

## One-time setup

### 1. Env files
Copy each `.env.example` to `.env` and fill in real values:
- `OdontoX/backend/.env.example` → `OdontoX/backend/.env`
- `OdontoX/frontend/.env.example` → `OdontoX/frontend/.env`
- `python_ai_gateway/.env.example` → `python_ai_gateway/.env`

`INTERNAL_AUTH_TOKEN` MUST be identical in `OdontoX/backend/.env` and
`python_ai_gateway/.env`, otherwise the backend → gateway calls will fail
with `401 Missing or invalid X-Internal-Auth header`.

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
- **PostgreSQL** is required only if `BOOKING_VIA_AGENT_ENABLED=true` or `AGENT_USE_MYSQL_READTHROUGH=false` — that's where the scheduling agent's local tables live (`DATABASE_URL` in `python_ai_gateway/.env`).

### 4. Editor (VS Code / Cursor / Windsurf)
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
- Verify: `curl http://127.0.0.1:8001/health` → `{"ok": true, ..., "rag_status": "ready", "scheduling_status": "ready"}`.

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

## Smoke tests
- Backend HTTP smoke (backend must be running): `cd OdontoX\backend && npm run smoke`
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
- Backend smoke fails with `ECONNREFUSED` if backend or gateway are not running.
- Forgetting `Activate.ps1` will run the system Python which is missing all gateway deps.

See [[docs/deployment/troubleshooting.md]] and [[docs/deployment/environment_variables.md]].
