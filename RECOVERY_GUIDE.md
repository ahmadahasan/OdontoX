# Recovery Guide

> **Generated:** 2026-05-12
> **Purpose:** Complete instructions to restore the OdontoX dental platform from backup
> **Audience:** Developer or sysadmin performing disaster recovery
> **Estimated recovery time:** 30–60 minutes (with all prerequisites available)

---

## 1. Prerequisites

### 1.1 Software Requirements

| Software | Version | Purpose |
|----------|---------|---------|
| Node.js | 18+ (recommended: 20 LTS or 25) | Backend + Frontend |
| npm | 9+ (comes with Node.js) | Package management |
| Python | 3.10–3.12 | AI Gateway + RAG |
| pip | Latest | Python package management |
| MySQL | 8.0+ | Primary database |
| PostgreSQL | 14+ | LangGraph checkpoint storage |
| Git | 2.30+ | Version control |

### 1.2 System Requirements

| Resource | Minimum | Recommended |
|----------|---------|-------------|
| RAM | 8 GB | 16 GB |
| Disk | 10 GB free | 20 GB free |
| CPU | 4 cores | 8 cores |
| GPU | Not required | NVIDIA GPU (faster YOLO inference) |
| OS | Windows 10+ / Ubuntu 20.04+ / macOS 12+ | Any |

### 1.3 External Accounts Required

| Service | Purpose | How to obtain |
|---------|---------|---------------|
| OpenAI API | LLM (GPT-4o-mini) for chatbot + agent | platform.openai.com |
| Google Cloud | Service account for Drive document loading | console.cloud.google.com |

---

## 2. Repository Structure After Restore

```
Project_Chatbot/
├── OdontoX/
│   ├── backend/          # Express.js API server
│   ├── frontend/         # React/Vite SPA
│   ├── database_scheme.sql
│   └── odontoxtest7.sql
├── python_ai_gateway/    # FastAPI AI services
│   └── doctor_agent/     # LangGraph scheduling agent
├── Rag_Model/
│   └── Rag_Model/
│       ├── chatbot_app.py
│       ├── chroma_db/    # Vector database
│       └── models/best.pt
├── recomendation-system/ # YOLO training
└── [documentation .md files]
```

---

## 3. Database Setup

### 3.1 MySQL (Source of Truth)

```bash
# 1. Create database
mysql -u root -p -e "CREATE DATABASE odontox CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# 2. Import schema
mysql -u root -p odontox < OdontoX/database_scheme.sql

# 3. (Optional) Import test data
mysql -u root -p odontox < OdontoX/odontoxtest7.sql
```

**Tables created:** users, dentists, patients, clinics, appointments, slots, dentist_availability_rules, chats, messages, xrays, reports, prescriptions, medicines, reviews, referrals, treatment_plans, roles, activity_logs, notifications, support_tickets, ai_feedback, message_reports, terms_of_service

### 3.2 PostgreSQL (LangGraph State Only)

```bash
# 1. Create database
psql -U postgres -c "CREATE DATABASE dental_agent_db;"

# 2. Tables are auto-created by SQLAlchemy on first run
# No manual schema import needed
```

**Auto-created tables:** LangGraph checkpoint tables (managed by langgraph library)

---

## 4. Environment Configuration

### 4.1 Backend (.env)

Copy `OdontoX/backend/.env.example` to `OdontoX/backend/.env` and fill in:

```env
PORT=5000
NODE_ENV=development

# Database (MySQL)
DB_HOST=localhost
DB_PORT=3306
DB_NAME=odontox
DB_USER=root
DB_PASSWORD=<your-mysql-password>

# Authentication
JWT_SECRET=<generate: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))">
JWT_EXPIRES_IN=7d
GOOGLE_CLIENT_ID=<your-google-oauth-client-id>

# Python AI Gateway
USE_PY_AI_SERVICE=true
USE_PY_AI_RAG_SERVICE=true
USE_PY_AI_SCHEDULING_SERVICE=true
USE_PY_AI_TREATMENT_PLAN_SERVICE=true
PY_AI_BASE_URL=http://127.0.0.1:8001
PY_AI_TIMEOUT_MS=15000
PY_AI_RETRIES=2

# Service-to-service auth (must match python_ai_gateway/.env)
INTERNAL_AUTH_TOKEN=<generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
INTERNAL_HMAC_SECRET=<generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">

# Feature flags
PY_AI_USE_MULTIPART=false
STREAM_RAG=false
```

### 4.2 Python AI Gateway (.env)

Copy `python_ai_gateway/.env.example` to `python_ai_gateway/.env` and fill in:

```env
OPENAI_API_KEY=<your-openai-api-key>
YOLO_MODEL_PATH=./Rag_Model/Rag_Model/models/best.pt
CHROMA_DIR=./Rag_Model/Rag_Model/chroma_db
EMBEDDING_MODEL_NAME=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
LLM_MODEL=gpt-4o-mini
LLM_TEMPERATURE=0.4
RETRIEVER_K=6
MAX_HISTORY_TURNS=8

DATABASE_URL=postgresql+psycopg://postgres:<pg-password>@localhost:5432/dental_agent_db
MYSQL_URL=mysql+pymysql://root:<mysql-password>@localhost:3306/odontox

PORT=8001
HOST=127.0.0.1

INTERNAL_AUTH_TOKEN=<same-value-as-backend>
INTERNAL_AUTH_REQUIRED=true
AGENT_USE_MYSQL_READTHROUGH=true
BOOKING_VIA_AGENT_ENABLED=true
ODONTOX_INTERNAL_URL=http://127.0.0.1:5000/api/internal
```

### 4.3 Frontend (.env)

Copy `OdontoX/frontend/.env.example` to `OdontoX/frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## 5. Dependency Installation

### 5.1 Backend

```bash
cd OdontoX/backend
npm ci
```

### 5.2 Frontend

```bash
cd OdontoX/frontend
npm ci
```

### 5.3 Python AI Gateway

```bash
cd python_ai_gateway
python -m venv .venv

# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate

pip install -r requirements.txt
```

### 5.4 Verify YOLO Model

```bash
# Check model file exists
ls Rag_Model/Rag_Model/models/best.pt
# Should be ~152 MB
```

### 5.5 Verify ChromaDB

```bash
# Check vector database exists
ls Rag_Model/Rag_Model/chroma_db/
# Should contain chroma.sqlite3 and embedding files
```

If ChromaDB is missing, rebuild:
```bash
cd Rag_Model/Rag_Model
python build_database.py
```

---

## 6. Startup Order

Services MUST start in this order (dependency chain):

```
1. MySQL          → Required by: Backend, Python Gateway (agent reads)
2. PostgreSQL     → Required by: Python Gateway (LangGraph state)
3. Python Gateway → Required by: Backend (AI service calls)
4. Backend        → Required by: Frontend (API calls)
5. Frontend       → User-facing (standalone static build or dev server)
```

### 6.1 Start Python AI Gateway

```bash
cd python_ai_gateway
# Activate venv first
uvicorn app:app --host 127.0.0.1 --port 8001 --reload
```

Verify: `curl http://127.0.0.1:8001/health`

### 6.2 Start Backend

```bash
cd OdontoX/backend
npm start
# or: node src/server.js
```

Verify: `curl http://127.0.0.1:5000/api/health`

### 6.3 Start Frontend (Development)

```bash
cd OdontoX/frontend
npm run dev
```

Verify: Open `http://localhost:5173` in browser

### 6.3b Build Frontend (Production)

```bash
cd OdontoX/frontend
npm run build
# Serve dist/ with nginx, caddy, or any static file server
```

---

## 7. Verification Steps

### 7.1 Quick Smoke Test

```bash
# Backend health
curl http://127.0.0.1:5000/api/health
# Expected: {"success":true,"message":"Server is running"}

# Python gateway health
curl http://127.0.0.1:8001/health
# Expected: {"status":"ok",...}

# Backend smoke suite
cd OdontoX/backend
npm run smoke
```

### 7.2 End-to-End Verification

| Test | How | Expected |
|------|-----|----------|
| Auth | POST /api/auth/register with test user | 201 Created |
| Patient login | POST /api/auth/patient/login | JWT token returned |
| Dentist login | POST /api/auth/dentist/login | JWT token returned |
| Admin login | POST /api/auth/admin/login | JWT token returned |
| Legacy login | POST /api/auth/login | Deprecated; rejects portal login |
| Chat | POST /api/chats (with JWT) | Chat created |
| RAG | POST /api/ai/chat (dental question) | AI response |
| X-ray | POST /api/xrays/analyze (with image) | Detection results |
| Agent | POST scheduling chat message | Doctor search results |
| Booking | Complete booking flow via agent | Appointment created |

### 7.3 Database Verification

```bash
# MySQL has tables
mysql -u root -p odontox -e "SHOW TABLES;"

# PostgreSQL accessible
psql -U postgres dental_agent_db -c "\dt"
```

---

## 8. Common Recovery Issues

### Issue: `ECONNREFUSED` on Python gateway calls

**Cause:** Python gateway not running or wrong port
**Fix:** Ensure `PY_AI_BASE_URL` in backend .env matches the gateway's actual port

### Issue: `MODULE_NOT_FOUND` errors in backend

**Cause:** node_modules not installed or corrupted
**Fix:** Delete `node_modules/` and run `npm ci`

### Issue: YOLO model not loading

**Cause:** `best.pt` missing or wrong path
**Fix:** Verify `YOLO_MODEL_PATH` in python_ai_gateway/.env points to existing file

### Issue: ChromaDB empty or missing

**Cause:** Vector database not restored or not built
**Fix:** Run `python build_database.py` in `Rag_Model/Rag_Model/` (requires Google service account)

### Issue: JWT verification fails on all requests

**Cause:** JWT_SECRET changed between backup and restore
**Fix:** All existing tokens become invalid — users must re-login. This is expected after secret rotation.

### Issue: Agent can't read from MySQL

**Cause:** `MYSQL_URL` in python_ai_gateway/.env incorrect
**Fix:** Verify MySQL connection string (user, password, host, port, database name)

### Issue: Booking via agent fails with 401

**Cause:** `INTERNAL_AUTH_TOKEN` mismatch between backend and gateway
**Fix:** Ensure both .env files have the exact same INTERNAL_AUTH_TOKEN value

---

## 9. Backup Frequency Recommendations

| Component | Frequency | Method |
|-----------|-----------|--------|
| Source code | Every commit | Git push to remote |
| MySQL database | Daily | `mysqldump odontox > backup.sql` |
| ChromaDB | Weekly (or after rebuild) | Copy `chroma_db/` directory |
| YOLO weights | After retraining only | Copy `best.pt` |
| .env files | After any secret rotation | Encrypted backup to secure vault |
| Documentation | Every commit | Included in git |
