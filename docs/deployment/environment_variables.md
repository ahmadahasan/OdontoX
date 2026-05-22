# Environment Variables

## Docker Compose Required Values
For Docker Compose, copy the root `.env.example` to `.env`:

```bash
cp .env.example .env
```

Required or deployment-sensitive root `.env` values:

| Variable | Use |
|---|---|
| `MYSQL_ROOT_PASSWORD` | MySQL root account password for the `odontox-mysql` container |
| `MYSQL_USER` | Application MySQL user used by backend and Python scheduling read-through |
| `MYSQL_PASSWORD` | Application MySQL password used by backend and Python scheduling read-through |
| `JWT_SECRET` | Backend JWT signing and verification secret |
| `INTERNAL_AUTH_TOKEN` | Shared backend ↔ Python gateway and internal callback auth token |
| `INTERNAL_HMAC_SECRET` | Backend HMAC secret for internal booking grant tokens |
| `VITE_API_BASE_URL` | Browser-facing backend API URL, for example `http://localhost:5000/api` |
| `GOOGLE_CLIENT_ID` | Backend Google ID token audience |
| `VITE_GOOGLE_CLIENT_ID` | Frontend Google Identity Services browser client ID |
| `OPENAI_API_KEY` | Required for real RAG, Doctor AI, Customer Care, and scheduling LLM behavior |

Docker service-to-service URLs are configured by Compose and should not be
changed to `localhost` inside containers:

| Link | URL |
|---|---|
| backend to Python gateway | `http://odontox-python-gateway:8001` |
| backend to MySQL | `odontox-mysql:3306` |
| Python scheduling callbacks to backend internal API | `http://odontox-backend:5000/api/internal` |

The frontend URL is browser-facing, so `VITE_API_BASE_URL` should point at the
host/port the browser can reach, not the Docker service name.

## Frontend (`VITE_*`)
| Variable | Use | Source |
|---|---|---|
| `VITE_API_BASE_URL` | Backend API base for `toApiUrl`; normalized centrally. Unset/empty falls back to `http://localhost:5000/api`; trailing slashes are removed; bases without `/api` get `/api` appended; old persisted `/api/...` paths are de-duplicated by `toApiUrl` | `/frontend/.env.example:1`, `/frontend/app/lib/api.ts` |
| `VITE_GOOGLE_CLIENT_ID` | Google Identity Services browser client ID. Must match backend `GOOGLE_CLIENT_ID` | `/frontend/.env.example:2`, `/frontend/app/lib/googleAuth.ts` |

## Backend
| Variable | Use | Source |
|---|---|---|
| `PORT` | server listen port | `/backend/src/server.js:6` |
| `DB_HOST`,`DB_PORT`,`DB_NAME`,`DB_USER`,`DB_PASSWORD` | MySQL connection | `/backend/src/config/db.js:4-13` |
| `JWT_SECRET` | sign/verify JWT | `/backend/src/utils/token.js:4`, `/backend/src/middlewares/auth.middleware.js:14` |
| `GOOGLE_CLIENT_ID` | Verify Google ID-token audience. Must match frontend `VITE_GOOGLE_CLIENT_ID` | `/backend/src/services/google-auth.service.js:29-37` |
| `SMTP_HOST`,`SMTP_PORT`,`SMTP_USER`,`SMTP_PASS`,`SMTP_SECURE`,`SMTP_FROM` | Email delivery for booking OTP and dentist invitations; dev fallback writes to `logs/mail-outbox.log` when SMTP is omitted or SMTP fails outside production | `/backend/src/services/email.service.js` |
| `BOOKING_OTP_DELIVERY_CHANNEL` | booking OTP delivery channel; default `email`, future SMS value `sms` | `/backend/src/services/appointment-booking-otp.service.js` |
| `TWILIO_ACCOUNT_SID`,`TWILIO_AUTH_TOKEN`,`TWILIO_FROM_NUMBER` | Twilio SMS delivery for future booking OTP use when `BOOKING_OTP_DELIVERY_CHANNEL=sms` | `/backend/src/services/sms.service.js` |
| `BOOKING_OTP_HASH_SECRET` | optional HMAC secret for hashed booking OTP storage; falls back to `JWT_SECRET` if omitted | `/backend/src/services/appointment-booking-otp.service.js` |
| `BOOKING_OTP_TTL_SECONDS` | booking OTP expiry window; default `300` | `/backend/src/services/appointment-booking-otp.service.js` |
| `BOOKING_OTP_RESEND_COOLDOWN_SECONDS` | booking OTP resend cooldown; default `60` | `/backend/src/services/appointment-booking-otp.service.js` |
| `BOOKING_OTP_MAX_ATTEMPTS` | max wrong-code attempts before the OTP is invalidated; default `5` | `/backend/src/services/appointment-booking-otp.service.js` |
| `USE_PY_AI_SERVICE` | enable Python YOLO | `/backend/src/config/env.js:18` |
| `USE_PY_AI_RAG_SERVICE` | enable Python RAG | `/backend/src/config/env.js:19` |
| `USE_PY_AI_SCHEDULING_SERVICE` | enable Python scheduling | `/backend/src/config/env.js:20` |
| `USE_PY_AI_TREATMENT_PLAN_SERVICE` | enable Python treatment plan | `/backend/src/config/env.js:21` |
| `PY_AI_USE_MULTIPART` | send xray multipart | `/backend/src/config/env.js:22` |
| `STREAM_RAG` | enable stream provider | `/backend/src/config/env.js:23` |
| `PY_AI_BASE_URL`,`PY_AI_TIMEOUT_MS`,`PY_AI_RETRIES` | python client transport | `/backend/src/config/env.js:13-15` |
| `INTERNAL_AUTH_TOKEN` | backend→python + internal booking auth | `/backend/src/config/env.js:16`, `/modules/internal/internal.controller.js:20-23` |
| `INTERNAL_HMAC_SECRET` | booking grant token HMAC | `/backend/src/utils/hmac-token.js:3` |
| `FRONTEND_BASE_URL` | invite email links | `/backend/src/services/email.service.js:7` |

## Python gateway
| Variable | Use | Source |
|---|---|---|
| `INTERNAL_AUTH_TOKEN`,`INTERNAL_AUTH_REQUIRED` | gateway auth middleware | `/python_ai_gateway/app.py:61-77` |
| `PROJECT_ROOT`,`YOLO_MODEL_PATH` | model/image path resolution | `/python_ai_gateway/app.py:120-145` |
| `CHROMA_DIR`,`EMBEDDING_MODEL_NAME`,`LLM_MODEL`,`LLM_TEMPERATURE`,`RETRIEVER_K`,`MAX_HISTORY_TURNS` | RAG setup | `/python_ai_gateway/app.py:291-299,465-472` |
| `PATIENT_SEMANTIC_ROUTER` | Enables Phase 1 patient LLM JSON semantic router when `true`; default/recommended local value is `false` for fallback-compatible development | `/python_ai_gateway/app.py` |
| `PATIENT_ROUTER_MODEL` | Optional model override for the patient semantic router; defaults to `LLM_MODEL` or `gpt-4o-mini` | `/python_ai_gateway/app.py` |
| `PATIENT_ROUTER_TIMEOUT` | Patient semantic router LLM timeout in seconds; default `3` to avoid slow routing failures | `/python_ai_gateway/app.py` |
| `PATIENT_ROUTER_MAX_RETRIES` | Patient semantic router LLM retry count; default `0` for predictable Phase 1 latency | `/python_ai_gateway/app.py` |
| `RAG_STARTUP_WARMUP` | `true` warms RAG/chatbot components when the gateway starts; `false` keeps lazy initialization | `/python_ai_gateway/app.py` |
| `RAG_STARTUP_WARMUP_MODE` | `background` starts normally and warms RAG in the background; `blocking` waits for RAG before readiness completes | `/python_ai_gateway/app.py` |
| `OPENAI_API_KEY` | required for RAG + agent model usage | `/python_ai_gateway/doctor_agent/agent.py:192-193` |

Recommended RAG warmup values for local and production:

```text
RAG_STARTUP_WARMUP=true
RAG_STARTUP_WARMUP_MODE=background
```

`RAG_STARTUP_WARMUP=false` keeps lazy behavior. If warmup is disabled or fails,
patient RAG chat and Doctor AI RAG chat still lazy-initialize on first request.
Treatment Plan remains fast because it does not wait for RAG initialization.
Restart the Python gateway after changing these variables.

Recommended patient semantic-router values:

```text
# Local/default fallback-compatible behavior
PATIENT_SEMANTIC_ROUTER=false
PATIENT_ROUTER_MODEL=gpt-4o-mini
PATIENT_ROUTER_TIMEOUT=3
PATIENT_ROUTER_MAX_RETRIES=0

# Production/canary after observing logs and confirming OPENAI_API_KEY
PATIENT_SEMANTIC_ROUTER=true
```

When enabled, the router needs `OPENAI_API_KEY`. If unavailable, invalid, or
low-confidence, the gateway falls back to the current classifier and context
rules. Medication requests remain deterministic and do not depend on this flag.

## Existing Database Migrations
Existing MySQL databases need additive migrations applied manually when they
predate the current schema. Fresh databases initialized from the current schema
or first-run Docker init already include the compatibility shape.

Required migration files for currently documented completed work:

```text
OdontoX/backend/config/create-appointment-booking-otps.sql
OdontoX/backend/config/alter-appointment-booking-otps-email-delivery.sql
OdontoX/backend/config/alter-chat-sessions-doctor-ai-pinning.sql
OdontoX/backend/config/add-dentist-clinic-location.sql
OdontoX/backend/config/create-doctor-clinic-ratings.sql
OdontoX/backend/config/create-medication-schedule-occurrence-overrides.sql
OdontoX/backend/config/alter-medication-schedules-days-of-week.sql
```

Patient Treatment Planning occurrence-level edit/delete does not require a new
environment variable, but it does require
`medication_schedule_occurrence_overrides`. Without that table, selected
occurrence edits/deletes cannot persist after refresh.

Docker note: MySQL init scripts run only for an empty `odontox_mysql_data`
volume. Existing Docker volumes still need the migration SQL applied manually.

## Doctor agent
Doctor-agent runtime config is loaded deterministically from
`python_ai_gateway/.env`. The legacy/optional
`python_ai_gateway/doctor_agent/.env` file is not auto-loaded, so it cannot
silently override OdontoX MySQL read-through settings. To intentionally use an
isolated demo env file, set `DOCTOR_AGENT_ENV_FILE` to an explicit path.

| Variable | Use | Source |
|---|---|---|
| `DATABASE_URL` | PostgreSQL SQLAlchemy engine for isolated local agent tables when MySQL read-through is disabled | `/python_ai_gateway/doctor_agent/config.py` |
| `MYSQL_URL` | OdontoX MySQL read-through connection. Required when `AGENT_USE_MYSQL_READTHROUGH=true` | `/python_ai_gateway/doctor_agent/config.py`, `/doctor_agent/mysql_read.py` |
| `OPENAI_MODEL` | ChatOpenAI model name | `/python_ai_gateway/doctor_agent/config.py` |
| `AGENT_USE_MYSQL_READTHROUGH` | switch scheduling tools and list/debug endpoints to OdontoX MySQL source-of-truth. Should be `true` for normal OdontoX clinic/doctor data | `/python_ai_gateway/doctor_agent/config.py` |
| `BOOKING_VIA_AGENT_ENABLED` | add booking tool | `/python_ai_gateway/doctor_agent/config.py`, `/doctor_agent/agent.py` |
| `ODONTOX_INTERNAL_URL`,`INTERNAL_AUTH_TOKEN` | callback booking API auth | `/python_ai_gateway/doctor_agent/config.py` |
| `DOCTOR_AGENT_ENV_FILE` | optional explicit isolated-demo env file. Not needed for normal OdontoX runtime | `/python_ai_gateway/doctor_agent/config.py` |

## Google Cloud Console
The current app uses Google Identity Services ID tokens, not OAuth redirect callbacks.

### Localhost
Authorized JavaScript origins:
```text
http://localhost:5173
```

Add this only if you open Vite through `127.0.0.1`:
```text
http://127.0.0.1:5173
```

Authorized redirect URIs:
```text
none required
```

Local env values must use the same OAuth Web Client ID:
```text
OdontoX/frontend/.env: VITE_GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com
OdontoX/backend/.env:  GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com
```

### Production
Authorized JavaScript origins:
```text
https://<frontend-domain>
```

Authorized redirect URIs:
```text
none required
```

Production backend receives the verified browser credential at:
```text
POST https://<backend-domain>/api/auth/google
```

Configure the frontend to call that backend through:
```text
VITE_API_BASE_URL=https://<backend-domain>/api
```

The frontend also tolerates `VITE_API_BASE_URL=https://<backend-domain>` and
will append `/api` during normalization. Do not hardcode upload hosts in
frontend components; protected images should use API routes such as
`/xrays/:id/file` through `toApiUrl` with `Authorization` when required.

## Risks
- `.env.example` under `doctor_agent` currently contains plaintext-like secret values and must not be treated as safe defaults.
- Google auth fails if the browser origin is not registered in Google Cloud Console or if frontend/backend Google client IDs differ.

See [[docs/deployment/production_deployment.md]].

## Appointment Booking OTP
Treatment Plan appointment booking requires a real server-side OTP before the
public patient booking route can reserve a slot. The current default delivery
channel is email through the existing nodemailer service:

```text
POST /api/appointments/book/otp
POST /api/appointments/book
```

Required production email variables:
```text
BOOKING_OTP_DELIVERY_CHANNEL=email
SMTP_HOST=
SMTP_PORT=
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
BOOKING_OTP_HASH_SECRET=
BOOKING_OTP_TTL_SECONDS=300
BOOKING_OTP_RESEND_COOLDOWN_SECONDS=60
BOOKING_OTP_MAX_ATTEMPTS=5
```

OTP behavior:
- The code is generated server-side and only a hash is stored.
- The code expires after `BOOKING_OTP_TTL_SECONDS`.
- Incorrect attempts are capped by `BOOKING_OTP_MAX_ATTEMPTS`.
- Resend is throttled by `BOOKING_OTP_RESEND_COOLDOWN_SECONDS`.
- Successful verification consumes the OTP so it cannot be reused.

Development fallback:
If SMTP is omitted, or if SMTP fails while `NODE_ENV` is not `production`, the
existing email service writes the OTP email to:

```text
OdontoX/backend/logs/mail-outbox.log
```

Production behavior:
If SMTP delivery fails in production, the API returns a safe email delivery error
and does not expose SMTP internals.

Future SMS compatibility:
Twilio SMS remains isolated in `sms.service.js` for future use with:

```text
BOOKING_OTP_DELIVERY_CHANNEL=sms
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
```

Database migrations required for OTP:
```text
OdontoX/backend/config/create-appointment-booking-otps.sql
OdontoX/backend/config/alter-appointment-booking-otps-email-delivery.sql
```
