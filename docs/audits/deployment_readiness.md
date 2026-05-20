# Deployment Readiness

## Current Assessment
- Code-level components required for core product flows are present.
- Local smoke scripts exist for backend and python gateway.
- Environment-driven feature controls are implemented.
- Docker Compose support is present and additive. It provides reproducible
  local orchestration for frontend, backend, Python gateway, MySQL, persistent
  uploads, persistent Chroma/RAG data, scheduling fallback state, and local mail
  outbox. It does not replace local non-Docker development.
- Docker service-to-service traffic uses internal service names:
  `http://odontox-python-gateway:8001`, `odontox-mysql:3306`, and
  `http://odontox-backend:5000/api/internal`.

## Validation Snapshot (this session)
- `OdontoX npm run test`: pass (`No automated tests configured`).
- `frontend npm run build`: failed (`vite: not found` in current environment).
- `backend npm run smoke`: failed due backend service not running (`ECONNREFUSED`).

## Readiness Conditions
1. Install dependencies for frontend/backend.
2. Start backend + python services before smoke tests.
3. Confirm env token alignment (`INTERNAL_AUTH_TOKEN`, `INTERNAL_HMAC_SECRET`).
4. Confirm DB schema and connectivity.
5. For Docker validation, copy root `.env.example` to `.env` and run
   `docker compose --env-file .env up --build`.
6. For containerized development, run
   `docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env up --build`.

## Needs Verification
- CI/CD automation and production infra manifests are absent in repository.
- Docker Compose runtime still needs validation on a host with Docker installed.
- Remaining Docker limitations: MySQL init scripts run only on a fresh DB
  volume, first RAG startup may download large embedding assets, no GPU runtime
  is configured, and no reverse-proxy TLS layer exists yet.
