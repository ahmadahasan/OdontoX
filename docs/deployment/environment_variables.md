# Environment Variables

## Frontend (`VITE_*`)
| Variable | Use | Source |
|---|---|---|
| `VITE_API_BASE_URL` | API root for `toApiUrl` | `/frontend/.env.example:1`, `/frontend/app/lib/api.ts:1-3` |
| `VITE_GOOGLE_CLIENT_ID` | Google Identity init | `/frontend/.env.example:2`, `/frontend/app/lib/googleAuth.ts:35-39` |

## Backend
| Variable | Use | Source |
|---|---|---|
| `PORT` | server listen port | `/backend/src/server.js:6` |
| `DB_HOST`,`DB_PORT`,`DB_NAME`,`DB_USER`,`DB_PASSWORD` | MySQL connection | `/backend/src/config/db.js:4-13` |
| `JWT_SECRET` | sign/verify JWT | `/backend/src/utils/token.js:4`, `/backend/src/middlewares/auth.middleware.js:14` |
| `GOOGLE_CLIENT_ID` | verify Google ID token | `/backend/src/services/google-auth.service.js:29-37` |
| `USE_PY_AI_SERVICE` | enable Python YOLO | `/backend/src/config/env.js:18` |
| `USE_PY_AI_RAG_SERVICE` | enable Python RAG | `/backend/src/config/env.js:19` |
| `USE_PY_AI_SCHEDULING_SERVICE` | enable Python scheduling | `/backend/src/config/env.js:20` |
| `USE_PY_AI_TREATMENT_PLAN_SERVICE` | enable Python treatment plan | `/backend/src/config/env.js:21` |
| `PY_AI_USE_MULTIPART` | send xray multipart | `/backend/src/config/env.js:22` |
| `STREAM_RAG` | enable stream provider | `/backend/src/config/env.js:23` |
| `PY_AI_BASE_URL`,`PY_AI_TIMEOUT_MS`,`PY_AI_RETRIES` | python client transport | `/backend/src/config/env.js:13-15` |
| `INTERNAL_AUTH_TOKEN` | backend→python + internal booking auth | `/backend/src/config/env.js:16`, `/modules/internal/internal.controller.js:20-23` |
| `INTERNAL_HMAC_SECRET` | booking grant token HMAC | `/backend/src/utils/hmac-token.js:3` |
| `FRONTEND_BASE_URL`,`SMTP_*` | invite email links + SMTP transport | `/backend/src/services/email.service.js:7-50` |

## Python gateway
| Variable | Use | Source |
|---|---|---|
| `INTERNAL_AUTH_TOKEN`,`INTERNAL_AUTH_REQUIRED` | gateway auth middleware | `/python_ai_gateway/app.py:61-77` |
| `PROJECT_ROOT`,`YOLO_MODEL_PATH` | model/image path resolution | `/python_ai_gateway/app.py:120-145` |
| `CHROMA_DIR`,`EMBEDDING_MODEL_NAME`,`LLM_MODEL`,`LLM_TEMPERATURE`,`RETRIEVER_K`,`MAX_HISTORY_TURNS` | RAG setup | `/python_ai_gateway/app.py:291-299,465-472` |
| `OPENAI_API_KEY` | required for RAG + agent model usage | `/python_ai_gateway/doctor_agent/agent.py:192-193` |

## Doctor agent
| Variable | Use | Source |
|---|---|---|
| `DATABASE_URL` | PostgreSQL SQLAlchemy engine | `/python_ai_gateway/doctor_agent/config.py:8-11` |
| `MYSQL_URL` | optional MySQL read-through | `/python_ai_gateway/doctor_agent/config.py:12`, `/doctor_agent/mysql_read.py:21` |
| `OPENAI_MODEL` | ChatOpenAI model name | `/python_ai_gateway/doctor_agent/config.py:13` |
| `AGENT_USE_MYSQL_READTHROUGH` | switch read layer | `/python_ai_gateway/doctor_agent/config.py:15` |
| `BOOKING_VIA_AGENT_ENABLED` | add booking tool | `/python_ai_gateway/doctor_agent/config.py:16`, `/doctor_agent/agent.py:204-205` |
| `ODONTOX_INTERNAL_URL`,`INTERNAL_AUTH_TOKEN` | callback booking API auth | `/python_ai_gateway/doctor_agent/config.py:17-18` |

## Risks
- `.env.example` under `doctor_agent` currently contains plaintext-like secret values and must not be treated as safe defaults.

See [[docs/deployment/production_deployment.md]].
