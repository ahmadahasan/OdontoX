# Docker Compose Local Stack

This Docker setup is additive. Existing local workflows (`npm run dev`, local
MySQL, and local `uvicorn`) remain unchanged.

## Services

- `odontox-frontend`: Vite build served by nginx.
- `odontox-backend`: Node/Express API on port `5000`.
- `odontox-python-gateway`: FastAPI AI gateway on port `8001`.
- `odontox-mysql`: MySQL 8.4 with utf8mb4 and a persistent data volume.

## Added Files

Root files:
- `docker-compose.yml`
- `docker-compose.dev.yml`
- `.env.example`
- `.dockerignore`

Dockerfiles:
- `OdontoX/backend/Dockerfile`
- `OdontoX/frontend/Dockerfile`
- `python_ai_gateway/Dockerfile`

Frontend nginx/runtime env support:
- `OdontoX/frontend/nginx.conf`
- `OdontoX/frontend/public/env.js`
- `OdontoX/frontend/public/env.template.js`
- `OdontoX/frontend/docker-entrypoint.d/40-odontox-env.sh`

MySQL compatibility init:
- `OdontoX/docker/mysql/10-compat-migrations.sql`

## Persistent Data

- `odontox_mysql_data`: MySQL database files.
- `odontox_uploads`: backend uploads at `/app/uploads`.
- `odontox_chroma_data`: Chroma/RAG persistence at `/app/chroma`.
- `odontox_doctor_agent_data`: scheduling agent sqlite fallback state.
- `odontox_mail_outbox`: local email outbox logs when SMTP is not configured.

## Required Local Files

- `Rag_Model/Rag_Model/models/best.pt` is mounted into the Python container as
  `/app/models/best.pt`. This file must exist before `docker compose up` for
  real X-ray model behavior.
- `OdontoX/database_scheme.sql` initializes the fixed `odontox` MySQL schema.
- `OdontoX/backend/config/*.sql` compatibility tables are sourced during first
  database initialization.
- Current compatibility SQL includes additive tables/columns for booking OTP,
  Doctor AI chat pinning, and Patient Treatment Planning occurrence overrides.

## First Run

```bash
cp .env.example .env
docker compose --env-file .env up --build
```

Frontend: `http://localhost:5174`
Backend health: `http://localhost:5000/api/health`
Python health: `http://localhost:8001/health`
MySQL: `localhost:3306`

## Development Override

The normal non-Docker dev flow is unchanged. For a containerized dev loop:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env up --build
```

This mounts backend/frontend source into their containers and runs their dev
servers. MySQL, uploads, and Chroma remain persistent named volumes.

## Environment Notes

Service-to-service URLs use Docker service names:

- Backend to Python gateway: `http://odontox-python-gateway:8001`
- Backend to MySQL: `odontox-mysql:3306`
- Python scheduling callbacks to backend internal API: `http://odontox-backend:5000/api/internal`

The browser-facing frontend API URL is intentionally external:

- `VITE_API_BASE_URL=http://localhost:5000/api`

For a deployed host, change `VITE_API_BASE_URL` in `.env`. The nginx frontend
container writes `/env.js` at startup, so the static image can be reused without
rebuilding for each backend URL.

Required or deployment-sensitive `.env` values:

- `MYSQL_ROOT_PASSWORD`
- `MYSQL_USER`
- `MYSQL_PASSWORD`
- `JWT_SECRET`
- `INTERNAL_AUTH_TOKEN`
- `INTERNAL_HMAC_SECRET`
- `VITE_API_BASE_URL`
- `GOOGLE_CLIENT_ID`
- `VITE_GOOGLE_CLIENT_ID`
- `VITE_GOOGLE_MAPS_API_KEY`
- `OPENAI_API_KEY` for real RAG/LLM behavior

## Deployment-Sensitive Risks

- `OPENAI_API_KEY` must be supplied for RAG, Doctor AI, Customer Care, and
  scheduling LLM behavior. Without it, health still responds but AI features
  that require OpenAI will be unavailable.
- First RAG startup can download embedding model files, which may be slow and
  requires network access.
- Chroma is persisted in `odontox_chroma_data`; deleting that volume removes the
  vector store.
- Uploads are persisted in `odontox_uploads`; deleting it breaks authenticated
  image access for stored DB rows.
- The Compose profile assumes CPU inference. No GPU runtime is configured.
- MySQL initialization scripts run only when `odontox_mysql_data` is empty. To
  apply schema changes to an existing volume, run migrations explicitly or reset
  the volume if losing local data is acceptable. The Patient Treatment Planning
  weekly calendar occurrence edit/delete behavior requires
  `OdontoX/backend/config/create-medication-schedule-occurrence-overrides.sql`.
- No reverse-proxy TLS layer is included yet. Add nginx, Caddy, Traefik, or
  platform TLS later for public deployment.
