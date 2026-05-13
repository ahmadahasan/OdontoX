# Deployment Readiness

## Current Assessment
- Code-level components required for core product flows are present.
- Local smoke scripts exist for backend and python gateway.
- Environment-driven feature controls are implemented.

## Validation Snapshot (this session)
- `OdontoX npm run test`: pass (`No automated tests configured`).
- `frontend npm run build`: failed (`vite: not found` in current environment).
- `backend npm run smoke`: failed due backend service not running (`ECONNREFUSED`).

## Readiness Conditions
1. Install dependencies for frontend/backend.
2. Start backend + python services before smoke tests.
3. Confirm env token alignment (`INTERNAL_AUTH_TOKEN`, `INTERNAL_HMAC_SECRET`).
4. Confirm DB schema and connectivity.

## Needs Verification
- CI/CD automation and production infra manifests are absent in repository.
