# Troubleshooting

## Common Failures
| Symptom | Likely Cause | Check |
|---|---|---|
| `401 Invalid or expired token` | JWT invalid/missing | `/backend/src/middlewares/auth.middleware.js:7-24` |
| `403 Phone number is required` | require-phone middleware gate | `/backend/src/middlewares/require-phone.middleware.js:39-46` |
| `503 Streaming not available` | `STREAM_RAG=false` or python stream unavailable | `/backend/src/modules/ai/ai.controller.js:197-199` |
| Frontend calls `/api/api/...` | base URL + backend-returned API path duplication | `/frontend/app/lib/api.ts:1-3,26` + `/backend/src/modules/chats/chat.service.js:343-357` |
| `vite: not found` | frontend dependencies missing | install in `/OdontoX/frontend` |
| backend smoke `ECONNREFUSED` | backend not running | start `/OdontoX/backend/src/server.js` |
| booking internal auth errors | token mismatch | `/backend/src/modules/internal/internal.controller.js:19-24` |

## Diagnostic Commands
- Backend health: `curl http://127.0.0.1:5000/api/health`
- Python health: `curl http://127.0.0.1:8001/health`
- Backend smoke: `cd OdontoX/backend && npm run smoke`
- Python smoke: `cd python_ai_gateway && python smoke_test.py`

## Needs Verification
- Centralized logging/observability stack is not defined in this repository.
