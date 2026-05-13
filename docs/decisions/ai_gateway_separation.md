# AI Gateway Separation

## Decision
Keep AI runtime in Python service, not inside Node backend.

## Why
- YOLO and LangChain ecosystem dependencies are Python-native.
- Allows backend to remain focused on auth, domain rules, and DB consistency.

## How implemented
- Backend delegates through `/src/integration/python-ai.client.js`.
- Python gateway centralizes AI endpoints in `/python_ai_gateway/app.py`.
- Internal auth shared by `INTERNAL_AUTH_TOKEN` across services.

## Dependencies
- HTTP reliability between backend and python service.
- Shared env configuration.

## Risks
- Network/service availability introduces latency and fallback complexity.
- Contract drift if backend payload shape changes without python alignment.

See [[docs/architecture/service_interactions.md]].
