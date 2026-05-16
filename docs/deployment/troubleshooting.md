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
| backend → gateway `401 Missing or invalid X-Internal-Auth` | `INTERNAL_AUTH_TOKEN` mismatch between backend and gateway `.env` | compare `OdontoX/backend/.env` and `python_ai_gateway/.env` |
| Booking internal auth errors | token mismatch on internal endpoint | `/backend/src/modules/internal/internal.controller.js:19-24` |
| Treatment-plan returns mock content unexpectedly | `USE_PY_AI_TREATMENT_PLAN_SERVICE=false` or `ALLOW_MOCK_AI_FALLBACK=true` while gateway is down | check `OdontoX/backend/.env`, restart gateway, see `treatment-plan.provider.js:13-40` |
| Treatment-plan severity always `mild`/`moderate` for the `ai_run_id` path | no matching report for the run → `getAiRunFindings` degrades to bbox-less detections | confirm `reports.report_text.findings[]` exists for the `xray_id` of that `ai_run_id` (`ai.service.js:361-396`) |
| IDE shows yellow "library not installed" on every Python import | wrong interpreter selected (deleted venv) | `Python: Select Interpreter` → `E:\Project_Chatbot\.venv-gateway\Scripts\python.exe`, then `Python: Restart Language Server` |
| `Activate.ps1 cannot be loaded because the execution of scripts is disabled` | PowerShell execution policy too strict | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (once) |
| Gateway boots but `/health` shows `rag_status: unavailable` | OpenAI key missing OR `langchain-chroma`/`langchain-huggingface` not in the active venv | confirm `.venv-gateway` is active and `OPENAI_API_KEY` is set in `python_ai_gateway/.env` |

## Diagnostic Commands
- Backend health: `curl http://127.0.0.1:5000/api/health`
- Python health: `curl http://127.0.0.1:8001/health` (expect `rag_status: ready`, `scheduling_status: ready`)
- Backend smoke: `cd OdontoX/backend && npm run smoke`
- Python smoke: `cd python_ai_gateway && python smoke_test.py`
- Verify active venv: `(Get-Command python).Path` (PowerShell) — should resolve under `.venv-gateway\Scripts\`
- Treatment-plan quick check: `curl.exe -X POST http://127.0.0.1:8001/ai/treatment-plan -H "Content-Type: application/json" -d '{\"detections\":[{\"condition_name\":\"Caries\",\"confidence\":0.9}]}'`

## Needs Verification
- Centralized logging/observability stack is not defined in this repository.
