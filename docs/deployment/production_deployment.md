# Production Deployment

## What
Repository-evidenced production deployment constraints.

## Confirmed from Repo
- Backend and Python services are separately runnable (`/OdontoX/backend/src/server.js`, `/python_ai_gateway/app.py`).
- Python deployment guide exists (`/python_ai_gateway/DEPLOYMENT.md:1-74`).
- Internal service auth contract exists (`X-Internal-Auth`) across backend and python code.

## Recommended Order
1. Provision MySQL (required) and PostgreSQL (required if using doctor-agent local tables).
2. Deploy backend with hardened env secrets.
3. Deploy python gateway with matching `INTERNAL_AUTH_TOKEN`.
4. Deploy frontend with `VITE_API_BASE_URL` pointing to backend `/api` root.
5. Validate health + smoke routes.

## Needs Verification
- Container orchestration manifests (K8s/Compose/Terraform) were not found in this repository.
- Reverse proxy/TLS/domain routing details are not present.

## Risks
- Exposing python gateway publicly without internal auth enforcement.
- Feature-flag inconsistencies causing unexpected fallback behavior.

See [[docs/deployment/environment_variables.md]] and [[docs/deployment/rollback_strategy.md]].
