# Deployment Checklist

> **Generated:** 2026-05-11
> **Use:** Step-by-step checklist for deploying the OdontoX platform
> **Legend:** [CRITICAL] = blocks deploy | [HIGH] = do before traffic | [MEDIUM] = do soon | [OPTIONAL] = nice to have

---

## Phase 1: Pre-Deployment (MUST complete before any deployment)

### Secrets & Credentials [CRITICAL]

- [ ] **Rotate OpenAI API key** — Go to platform.openai.com, revoke `sk-proj-ojBU...`, generate new key
- [ ] **Set strong JWT_SECRET** — Generate: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`
- [ ] **Set strong INTERNAL_AUTH_TOKEN** — Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- [ ] **Set strong BOOKING_GRANT_SECRET** — Verify it's not a default value
- [ ] **Verify .env is in .gitignore** — Run: `grep -q ".env" .gitignore && echo OK`
- [ ] **Verify no secrets in git history** — If .env was ever committed, consider git-filter-repo or treat all current secrets as compromised
- [ ] **Configure secrets via environment injection** (not .env files) in production

### Environment Variables

- [ ] Set all required vars for **OdontoX Backend**:
  ```
  NODE_ENV=production
  PORT=3000
  JWT_SECRET=<generated-64-byte-hex>
  INTERNAL_AUTH_TOKEN=<generated-32-byte-hex>
  BOOKING_GRANT_SECRET=<generated-32-byte-hex>
  DATABASE_URL=mysql://user:pass@host:3306/odontox
  PG_DATABASE_URL=postgresql://user:pass@host:5432/dental_agent_db
  PYTHON_AI_GATEWAY_URL=http://python-gateway:9000
  BOOKING_VIA_AGENT_ENABLED=true
  PY_AI_USE_MULTIPART=false
  STREAM_RAG=false
  ```

- [ ] Set all required vars for **Python AI Gateway**:
  ```
  OPENAI_API_KEY=<new-rotated-key>
  DATABASE_URL=postgresql+psycopg://user:pass@host:5432/dental_agent_db
  MYSQL_HOST=<mysql-host>
  MYSQL_PORT=3306
  MYSQL_USER=<user>
  MYSQL_PASSWORD=<password>
  MYSQL_DATABASE=odontox
  AGENT_USE_MYSQL_READTHROUGH=true
  INTERNAL_AUTH_TOKEN=<same-token-as-backend>
  INTERNAL_AUTH_REQUIRED=true
  YOLO_MODEL_PATH=/path/to/best.pt
  CHROMA_DB_PATH=/path/to/chroma_db
  ```

---

## Phase 2: Infrastructure Setup

### Database [HIGH]

- [ ] **MySQL** — Verify production database exists with correct schema
- [ ] **PostgreSQL** — Verify database exists (used for LangGraph checkpoints only)
- [ ] **Connection pool limits** — Configure appropriate pool sizes for expected load
- [ ] **Backups** — Verify automated backup schedule for MySQL (source of truth)

### Network [HIGH]

- [ ] **Python gateway is NOT publicly accessible** — Only reachable from backend (internal network)
- [ ] **Backend CORS** — Configure allowed origins for production frontend domain only
- [ ] **HTTPS/TLS** — Terminate TLS at load balancer or reverse proxy
- [ ] **Firewall** — Only expose ports 443 (frontend), 3000 (backend API) externally

### File System [MEDIUM]

- [ ] **YOLO model file** (`best.pt`) deployed to configured path
- [ ] **ChromaDB directory** deployed and accessible by Python gateway process
- [ ] **Temp directory** writable by Python process (for multipart X-ray uploads)

---

## Phase 3: Code Fixes Before Production Traffic

### Security Hardening [HIGH]

- [ ] **Fix timing-safe internal auth** — Replace `===` with `crypto.timingSafeEqual()` in `internalAuth.middleware.js`
- [ ] **Add unhandled rejection handler** in `server.js`:
  ```js
  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection', { reason });
    // graceful shutdown
  });
  ```
- [ ] **Add rate limiting** on `/auth/patient/login`, `/auth/dentist/login`, `/auth/admin/login`, and `/auth/register` endpoints

### Stability [HIGH]

- [ ] **Pin Python dependencies** — Run `pip freeze > requirements.txt` in tested environment
- [ ] **Add startup env validation** to Python gateway (fail fast if OPENAI_API_KEY missing)
- [ ] **Improve error middleware** — Log stack traces, request IDs, timestamps

### Input Validation [MEDIUM]

- [ ] **Add request schema validation** (Joi/Zod) on booking endpoints (dentistId, slotDate, startTime)
- [ ] **Validate Authorization header format** before split in auth middleware

---

## Phase 4: Deployment Steps

### 4.1 Deploy Python AI Gateway

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Verify startup
python -c "from app import app; print('OK')"

# 3. Run with process manager
uvicorn app:app --host 0.0.0.0 --port 9000 --workers 2

# 4. Verify health
curl http://localhost:9000/health
```

- [ ] Health endpoint returns 200
- [ ] YOLO model loads without error
- [ ] ChromaDB accessible

### 4.2 Deploy OdontoX Backend

```bash
# 1. Install dependencies
npm ci --production

# 2. Run database migrations (if applicable)
npm run migrate

# 3. Start server
NODE_ENV=production node src/server.js

# 4. Verify health
curl http://localhost:3000/health
```

- [ ] Server starts without errors
- [ ] Can reach Python gateway (internal network)
- [ ] Auth endpoints respond (login/register)

### 4.3 Deploy Frontend

```bash
# 1. Build
npm run build

# 2. Deploy dist/ to static hosting / CDN

# 3. Verify
# - Login page loads
# - API calls reach backend
```

- [ ] Production build succeeds
- [ ] API base URL points to production backend
- [ ] All pages load without console errors

---

## Phase 5: Post-Deployment Verification

### Smoke Tests [CRITICAL]

- [ ] **Auth flow:** Register → Login → Access protected route → Logout
- [ ] **Chat flow:** Send dental question → Receive RAG response
- [ ] **X-ray flow:** Upload image → Receive detection results
- [ ] **Booking flow:** Find doctor → Check availability → Book appointment
- [ ] **Agent flow:** Chat with scheduling agent → Get doctor info → Book via natural language
- [ ] **Streaming (if enabled):** Send chat → Receive SSE stream → See incremental response
- [ ] **Rejection tests:** Non-dental question blocked, medication request blocked, invalid auth rejected

### Integration Checks [HIGH]

- [ ] Backend can call Python gateway (check logs for successful /ai/* calls)
- [ ] Agent reads from MySQL (verify doctor data matches MySQL source)
- [ ] Booking creates record in MySQL (verify via direct DB query)
- [ ] Internal endpoints reject requests without X-Internal-Auth header

### Monitoring Setup [MEDIUM]

- [ ] **Logs** — Centralized log collection configured
- [ ] **Uptime** — Health endpoint monitored with alerting
- [ ] **Error tracking** — Unhandled errors captured (Sentry or equivalent)
- [ ] **API latency** — Track p50/p95/p99 response times

---

## Phase 6: Feature Flag Rollout (Post-Deploy)

Enable incrementally once base deployment is stable:

| Flag | When to Enable | Risk |
|------|----------------|------|
| `STREAM_RAG=true` | After confirming SSE works end-to-end | Low — has fallback |
| `PY_AI_USE_MULTIPART=true` | After confirming multipart upload works | Low — path-based still available |

---

## Phase 7: Optional Enhancements (Non-blocking)

- [ ] Implement P7 (LangGraph state persistence) when multi-turn memory is needed
- [ ] Add OpenAPI documentation
- [ ] Add integration test suite for CI/CD
- [ ] Add distributed tracing (request IDs)
- [ ] Configure auto-scaling rules based on load patterns

---

## Quick Reference: Service Ports

| Service | Port | Access |
|---------|------|--------|
| Frontend | 443 (via CDN/proxy) | Public |
| Backend API | 3000 | Public (via proxy) |
| Python AI Gateway | 9000 | Internal only |
| MySQL | 3306 | Internal only |
| PostgreSQL | 5432 | Internal only |

---

## Rollback Procedure

If issues arise after deployment:

1. **Feature flags first** — Disable STREAM_RAG, PY_AI_USE_MULTIPART
2. **Service rollback** — Redeploy previous known-good container/build
3. **Code rollback** — `git checkout <last-known-good-commit>`
4. **Database** — MySQL backups (no schema changes in P0-P6, so rollback is safe)
