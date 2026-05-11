# Safe Restore Procedure

> **Generated:** 2026-05-12
> **Purpose:** Step-by-step disaster recovery process for the OdontoX dental platform
> **Time estimate:** 30–60 minutes
> **Skill level:** Intermediate developer or sysadmin

---

## Pre-Restore Checklist

Before starting, confirm you have:

- [ ] Backup archive (source code + model weights + chroma_db)
- [ ] Access to MySQL server (running, credentials known)
- [ ] Access to PostgreSQL server (running, credentials known)
- [ ] OpenAI API key (valid, with billing)
- [ ] Node.js 18+ installed
- [ ] Python 3.10+ installed
- [ ] At least 10 GB free disk space

---

## Step 1: Restore Source Code

```bash
# Option A: From git remote
git clone <repository-url> Project_Chatbot
cd Project_Chatbot

# Option B: From archive
tar -xzf project_chatbot_backup.tar.gz
cd Project_Chatbot

# Option C: From zip
unzip project_chatbot_backup.zip
cd Project_Chatbot
```

**Verify:**
```bash
ls OdontoX/backend/src/server.js    # Must exist
ls python_ai_gateway/app.py          # Must exist
ls Rag_Model/Rag_Model/chatbot_app.py  # Must exist
```

- [ ] All three files exist

---

## Step 2: Restore Model Weights and Data

```bash
# Verify YOLO model
ls -la Rag_Model/Rag_Model/models/best.pt
# Expected: ~152 MB file

# Verify ChromaDB
ls Rag_Model/Rag_Model/chroma_db/
# Expected: chroma.sqlite3 + other files

# If model weights are in a separate backup:
cp /backup/best.pt Rag_Model/Rag_Model/models/best.pt

# If ChromaDB is in a separate backup:
cp -r /backup/chroma_db Rag_Model/Rag_Model/chroma_db
```

- [ ] `best.pt` exists (~152 MB)
- [ ] `chroma_db/` directory exists with contents

---

## Step 3: Restore Databases

### 3.1 MySQL

```bash
# Create database (if not exists)
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS odontox CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# Import schema
mysql -u root -p odontox < OdontoX/database_scheme.sql

# Import data (choose one):
mysql -u root -p odontox < OdontoX/odontoxtest7.sql   # Test data
# OR
mysql -u root -p odontox < /backup/odontox_prod.sql    # Production data backup
```

**Verify:**
```bash
mysql -u root -p odontox -e "SELECT COUNT(*) FROM users;"
# Should return a number (0 for fresh schema, >0 for restored data)
```

- [ ] MySQL database `odontox` exists with tables

### 3.2 PostgreSQL

```bash
# Create database (if not exists)
psql -U postgres -c "CREATE DATABASE dental_agent_db;"

# No schema import needed — SQLAlchemy auto-creates tables on first run
```

**Verify:**
```bash
psql -U postgres dental_agent_db -c "SELECT 1;"
# Should return: 1
```

- [ ] PostgreSQL database `dental_agent_db` exists

---

## Step 4: Restore Environment Configuration

### 4.1 Backend .env

```bash
cp OdontoX/backend/.env.example OdontoX/backend/.env
```

Edit `OdontoX/backend/.env` and set:

```bash
# Generate fresh secrets:
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
node -e "console.log('INTERNAL_AUTH_TOKEN=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('INTERNAL_HMAC_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

Fill in the generated values plus your database credentials.

- [ ] `OdontoX/backend/.env` created with all values filled

### 4.2 Python AI Gateway .env

```bash
cp python_ai_gateway/.env.example python_ai_gateway/.env
```

Edit `python_ai_gateway/.env` and set:
- `OPENAI_API_KEY` — your valid OpenAI key
- `DATABASE_URL` — PostgreSQL connection string
- `MYSQL_URL` — MySQL connection string
- `INTERNAL_AUTH_TOKEN` — **MUST match the backend value exactly**

- [ ] `python_ai_gateway/.env` created with all values filled
- [ ] `INTERNAL_AUTH_TOKEN` matches between both .env files

### 4.3 Frontend .env

```bash
cp OdontoX/frontend/.env.example OdontoX/frontend/.env
```

Set `VITE_API_BASE_URL` to your backend URL (default: `http://localhost:5000/api`).

- [ ] `OdontoX/frontend/.env` created

---

## Step 5: Install Dependencies

### 5.1 Backend (Node.js)

```bash
cd OdontoX/backend
npm ci
```

**Verify:**
```bash
node -e "require('./src/app'); console.log('OK')"
# Expected: "OK" (plus some startup logs)
```

- [ ] Backend dependencies installed, app loads without error

### 5.2 Frontend (Node.js)

```bash
cd OdontoX/frontend
npm ci
```

**Verify:**
```bash
npx vite build 2>&1 | tail -1
# Expected: "built in X.XXs"
```

- [ ] Frontend dependencies installed, build succeeds

### 5.3 Python AI Gateway

```bash
cd python_ai_gateway
python -m venv .venv

# Activate:
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate

pip install -r requirements.txt
```

**Verify:**
```bash
python -c "import ast; ast.parse(open('app.py', encoding='utf-8').read()); print('OK')"
# Expected: "OK"
```

- [ ] Python dependencies installed, gateway code parses cleanly

---

## Step 6: Start Services (In Order)

### 6.1 Ensure Databases Are Running

```bash
# MySQL
mysql -u root -p -e "SELECT 1;"    # Should succeed

# PostgreSQL
psql -U postgres -c "SELECT 1;"    # Should succeed
```

- [ ] MySQL responding
- [ ] PostgreSQL responding

### 6.2 Start Python AI Gateway

```bash
cd python_ai_gateway
# Activate venv first
uvicorn app:app --host 127.0.0.1 --port 8001
```

**Verify (in another terminal):**
```bash
curl http://127.0.0.1:8001/health
# Expected: {"status":"ok",...}
```

- [ ] Python gateway responding on port 8001

### 6.3 Start Backend

```bash
cd OdontoX/backend
node src/server.js
```

**Verify (in another terminal):**
```bash
curl http://127.0.0.1:5000/api/health
# Expected: {"success":true,"message":"Server is running"}
```

- [ ] Backend responding on port 5000

### 6.4 Start Frontend

**Development mode:**
```bash
cd OdontoX/frontend
npm run dev
```

**Production mode:**
```bash
cd OdontoX/frontend
npm run build
# Serve dist/ with your preferred static server
npx serve dist -l 5173
```

- [ ] Frontend accessible in browser

---

## Step 7: Validate Integrations

### 7.1 Backend Smoke Test

```bash
cd OdontoX/backend
npm run smoke
```

- [ ] Smoke tests pass (or fail only on expected missing data)

### 7.2 Python Gateway Smoke Test

```bash
cd python_ai_gateway
python smoke_test.py
```

- [ ] Gateway smoke tests pass

### 7.3 Manual Integration Checks

| Check | Command | Expected |
|-------|---------|----------|
| Backend → Gateway connectivity | `curl http://127.0.0.1:5000/api/health` | 200 OK |
| Internal auth works | Backend logs show successful AI calls (no 401s) | No auth errors |
| MySQL data accessible | Login with test user | JWT token returned |
| Agent reads MySQL | Send scheduling chat message | Doctor data returned |

### 7.4 Full Flow Test (if test data restored)

1. Open frontend in browser
2. Register a new user (or login with existing)
3. Open dental chatbot — ask "What is a root canal?"
4. Verify AI response is returned
5. Open scheduling — ask "Show me available doctors"
6. Verify doctor list is returned from MySQL

- [ ] Chat flow works end-to-end
- [ ] Scheduling flow works end-to-end

---

## Step 8: Post-Restore Security Hardening

After confirming functionality:

- [ ] Verify `.env` files are NOT committed to git: `git status` shows no .env files
- [ ] Verify all secrets are cryptographically strong (not defaults)
- [ ] If restoring to a new environment, inform all users their JWTs are invalid (must re-login)
- [ ] Rotate the OpenAI key if the old key may have been compromised
- [ ] Review `INTERNAL_AUTH_REQUIRED=true` in Python gateway .env

---

## Troubleshooting Quick Reference

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Backend crashes immediately | Missing .env or bad DB_HOST | Check .env, verify MySQL running |
| "Cannot find module" | node_modules missing/corrupt | `rm -rf node_modules && npm ci` |
| Python ImportError | venv not activated or deps missing | Activate venv, `pip install -r requirements.txt` |
| 401 on all AI calls | INTERNAL_AUTH_TOKEN mismatch | Make both .env files use same token |
| "ECONNREFUSED :8001" | Python gateway not running | Start gateway first (Step 6.2) |
| Empty agent responses | MYSQL_URL wrong or no data | Check connection string, import test data |
| YOLO "model not found" | best.pt missing or wrong path | Check YOLO_MODEL_PATH in .env |
| ChromaDB errors | chroma_db/ missing | Run `python build_database.py` to rebuild |
| Frontend blank page | VITE_API_BASE_URL wrong | Check frontend .env points to running backend |
| "jwt malformed" on login | JWT_SECRET rotated after tokens issued | Users must re-login (expected) |

---

## Recovery Validation Summary

When all checks below pass, the system is fully restored:

```
□ Source code restored and complete
□ Model weights in place (best.pt ~152 MB)
□ ChromaDB vector database present
□ MySQL schema imported, data loaded
□ PostgreSQL database exists
□ All .env files configured with matching tokens
□ Node.js dependencies installed (backend + frontend)
□ Python dependencies installed
□ Python gateway starts and responds to /health
□ Backend starts and responds to /api/health
□ Frontend builds and loads in browser
□ Smoke tests pass
□ End-to-end chat flow works
□ Secrets are strong and .env excluded from git
```

**When all boxes are checked: RECOVERY COMPLETE.**
