# Troubleshooting

## Docker Compose
| Symptom | Likely Cause | Check |
|---|---|---|
| `docker compose up` starts with old or missing tables | MySQL init scripts only run when the `odontox_mysql_data` volume is empty | For existing volumes, apply migrations manually or recreate the volume intentionally |
| Frontend loads but API calls fail | `VITE_API_BASE_URL` is not browser-reachable | In root `.env`, use a host URL such as `http://localhost:5000/api`, not `http://odontox-backend:5000/api` |
| Backend cannot reach Python gateway in Docker | `PY_AI_BASE_URL` was overridden to localhost | In containers, backend should use `http://odontox-python-gateway:8001` |
| Backend cannot reach MySQL in Docker | DB host was overridden to localhost | In containers, backend should use `DB_HOST=odontox-mysql` |
| Scheduling callback fails from Python to backend | `ODONTOX_INTERNAL_URL` or `INTERNAL_AUTH_TOKEN` mismatch | In containers, callback URL should be `http://odontox-backend:5000/api/internal`; token must match backend |
| First RAG startup is slow | embedding assets may download on first initialization | Keep `RAG_STARTUP_WARMUP_MODE=background` unless startup must block for RAG readiness |
| X-ray/RAG data disappears after reset | persistent Docker volume was deleted | Preserve `odontox_uploads` and `odontox_chroma_data` for existing DB rows and Chroma data |
| GPU acceleration is not used | Compose does not configure a GPU runtime | Add explicit GPU runtime support later if deployment requires it |
| HTTPS/TLS is missing | no reverse-proxy TLS layer is included yet | Add nginx/Caddy/Traefik or platform TLS in a later deployment phase |

Docker startup:
```bash
cp .env.example .env
docker compose --env-file .env up --build
```

Docker dev override:
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env up --build
```

## Common Failures
| Symptom | Likely Cause | Check |
|---|---|---|
| `401 Invalid or expired token` | JWT invalid/missing | `/backend/src/middlewares/auth.middleware.js:7-24` |
| `403 Phone number is required` | require-phone middleware gate | `/backend/src/middlewares/require-phone.middleware.js:39-46` |
| `503 Streaming not available` | `STREAM_RAG=false` or python stream unavailable | `/backend/src/modules/ai/ai.controller.js:197-199` |
| Frontend calls `/api/api/...` | base URL + backend-returned API path duplication | `/frontend/app/lib/api.ts:1-3,26` + `/backend/src/modules/chats/chat.service.js:343-357` |
| `vite: not found` | frontend dependencies missing | install in `/OdontoX/frontend` |
| Vite large JS chunk warning | should no longer occur after route-level lazy loading; old single chunk was about `600.13 kB`, current main entry is about `182.63 kB` | if it returns, inspect newly eager route/page imports in `frontend/main.tsx` and `frontend/*/app/App.tsx` before adding `manualChunks` |
| backend smoke `ECONNREFUSED` | backend not running | start `/OdontoX/backend/src/server.js` |
| backend → gateway `401 Missing or invalid X-Internal-Auth` | `INTERNAL_AUTH_TOKEN` mismatch between backend and gateway `.env` | compare `OdontoX/backend/.env` and `python_ai_gateway/.env` |
| Booking internal auth errors | token mismatch on internal endpoint | `/backend/src/modules/internal/internal.controller.js:19-24` |
| Treatment-plan returns mock content unexpectedly | `USE_PY_AI_TREATMENT_PLAN_SERVICE=false` or `ALLOW_MOCK_AI_FALLBACK=true` while gateway is down | check `OdontoX/backend/.env`, restart gateway, see `treatment-plan.provider.js:13-40` |
| Treatment-plan severity always `mild`/`moderate` for the `ai_run_id` path | no matching report for the run → `getAiRunFindings` degrades to bbox-less detections | confirm `reports.report_text.findings[]` exists for the `xray_id` of that `ai_run_id` (`ai.service.js:361-396`) |
| Patient Treatment Planning delete/edit of one medication box fails or does not persist after refresh | `medication_schedule_occurrence_overrides` table is missing from an existing database | apply `OdontoX/backend/config/create-medication-schedule-occurrence-overrides.sql`; Docker existing volumes do not re-run init scripts |
| Patient Treatment Planning occurrences appear on the wrong day | date-only strings are being converted through local/UTC datetime handling in a caller or future patch | keep occurrence expansion and API payloads as `YYYY-MM-DD` date-only values; avoid `Date` conversions that shift local dates |
| IDE shows yellow "library not installed" on every Python import | wrong interpreter selected (deleted venv) | `Python: Select Interpreter` → `E:\Project_Chatbot\.venv-gateway\Scripts\python.exe`, then `Python: Restart Language Server` |
| `Activate.ps1 cannot be loaded because the execution of scripts is disabled` | PowerShell execution policy too strict | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (once) |
| Gateway boots but `/health` shows `rag_status: unavailable` | OpenAI key missing OR `langchain-chroma`/`langchain-huggingface` not in the active venv | confirm `.venv-gateway` is active and `OPENAI_API_KEY` is set in `python_ai_gateway/.env` |
| First RAG chat message is slow | RAG warmup is disabled, still initializing, or failed and fell back to lazy initialization | set `RAG_STARTUP_WARMUP=true` and `RAG_STARTUP_WARMUP_MODE=background`, restart gateway, then check `/health` fields `rag_initialized`, `rag_initializing`, `rag_warmup_enabled`, `rag_warmup_mode`, `rag_last_error`, and `rag_status` |
| Treatment Plan is slow while RAG initializes | unexpected regression: Treatment Plan should not wait for RAG warmup | verify `/ai/treatment-plan` responds while `/health` shows `rag_initializing=true`; inspect gateway logs for accidental blocking warmup or unrelated startup work |
| Scheduling Assistant says it cannot find clinics even though MySQL has clinics | doctor-agent is not using MySQL read-through, or gateway has not restarted after env changes | `GET /ai/scheduling-agent/health` should show `config.data_source=mysql_readthrough`, `mysql_readthrough_enabled=true`, and `mysql_url_configured=true`; verify `AGENT_USE_MYSQL_READTHROUGH=true` and `MYSQL_URL` in `python_ai_gateway/.env` |
| Scheduling Assistant finds `Nova Dent` but rejects partial Arabic/English references like `نوفا`, `عيادة نوفا`, `Nova clinic`, or `at Nova clinic` | clinic-specific normalization/alias code is missing, stale, or the gateway was not restarted after the fix | clinic resolution should strip generic words like `عيادة`, `clinic`, `center`, and `at`; `نوفا` / `نوفه` should expand to `nova`; restart the gateway and verify those examples resolve to `Nova Dent` |
| Scheduling Assistant returns unrelated doctors for a specialty near-me query such as `بدي طبيب تقويم قريب مني` | specialty canonicalization/filtering is missing, stale, or the gateway was not restarted | explicit specialty requests should filter before ranking and never fall back to unrelated doctors. Canonical specialties include pediatric, orthodontics, general, cosmetic, endodontics/root canal, implants, and surgery/oral surgery |
| Scheduling Assistant says no matching doctors with coordinates for a specialty even though a matching assigned doctor exists | effective location inheritance or specialty normalization may be stale | assigned dentists should inherit clinic latitude/longitude before coordinate filtering; Arabic/English specialty variants such as `طبيب اطفال`, `تقويم`, `طب تجميلي`, and `علاج عصب` should normalize before matching |
| Scheduling Assistant address entry says geocoding is unavailable | Google Maps browser geocoder is not loaded or the address could not be resolved | address lookup depends on Google Maps geocoding. Manual latitude/longitude entry remains the fallback and should not be blocked |

## Diagnostic Commands
- Backend health: `curl http://127.0.0.1:5000/api/health`
- Python health: `curl http://127.0.0.1:8001/health` (expect `scheduling_status: ready`; RAG reports `rag_status`, `rag_initialized`, `rag_initializing`, `rag_warmup_enabled`, `rag_warmup_mode`, and sanitized `rag_last_error`)
- Scheduling agent health: `curl http://127.0.0.1:8001/ai/scheduling-agent/health` (expect `config.data_source` to be `mysql_readthrough` for normal OdontoX data)
- Scheduling clinic list: `curl http://127.0.0.1:8001/ai/scheduling-agent/api/clinics` (include `X-Internal-Auth` when `INTERNAL_AUTH_REQUIRED=true`)
- Scheduling clinic-name matching: test `نوفا`, `عيادة نوفا`, `Nova`, `nova dent`, `Nova clinic`, and `at Nova clinic`; all should resolve to canonical `Nova Dent` when the clinic exists.
- Scheduling proximity specialty matching: test nearest clinic, nearest doctor,
  pediatric nearby/high-rated, orthodontics near-me without unrelated fallback,
  high-rated doctor-only, manual latitude/longitude, and address lookup
  fallback. Doctor proximity cards should include `distance_km`, doctor rating,
  clinic rating/location when applicable, and address/location.
- Backend smoke: `cd OdontoX/backend && npm run smoke`
- Python smoke: `cd python_ai_gateway && python smoke_test.py`
- Verify active venv: `(Get-Command python).Path` (PowerShell) — should resolve under `.venv-gateway\Scripts\`
- Treatment-plan quick check: `curl.exe -X POST http://127.0.0.1:8001/ai/treatment-plan -H "Content-Type: application/json" -d '{\"detections\":[{\"condition_name\":\"Caries\",\"confidence\":0.9}]}'`

## RAG Warmup Notes
- `RAG_STARTUP_WARMUP=false` keeps lazy RAG initialization.
- `RAG_STARTUP_WARMUP=true` with `RAG_STARTUP_WARMUP_MODE=background` starts the gateway normally and warms RAG in the background. This is the recommended local/prod default.
- `RAG_STARTUP_WARMUP=true` with `RAG_STARTUP_WARMUP_MODE=blocking` waits for RAG before readiness completes.
- If warmup is disabled or fails, patient RAG chat and Doctor AI RAG chat still lazy-initialize when called.
- Warmup and the first chat request share one initialization lock, so they do not duplicate RAG setup.
- Restart the Python gateway after changing warmup env vars.

## Needs Verification
- Centralized logging/observability stack is not defined in this repository.
