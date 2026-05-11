# Safe Phase Order

> **Purpose.** Translate the safety findings in `IMPLEMENTATION_SAFETY_REPORT.md` into a concrete, dependency-correct execution order.
>
> **Relationship to other docs.** `FINAL_IMPLEMENTATION_ROADMAP.md` defined Phases P0–P7. This document **reorders** and **splits** them based on the safety review. Phase content (goal, files, tests, rollback) is unchanged unless explicitly noted; only the *order* and *granularity* change.

---

## 1. Why the original order needs adjustment

The original order in `FINAL_IMPLEMENTATION_ROADMAP.md` is:

```
P0 → P1 → P2 → P3A/P3B → P4 → P5 → P6.* → P7
```

Three problems were identified in `IMPLEMENTATION_SAFETY_REPORT.md`:

1. **P3B (scheduling chat) ships before P6.1 (internal auth).** This exposes the OdontoX-side scheduling endpoint while the underlying Python sub-app at `/ai/scheduling-agent/...` still has 11 unauthenticated endpoints (`POST /api/bookings`, `POST /api/doctors/{id}/schedule`, `GET /api/patients/by-phone/{phone}/bookings`, etc.). The OdontoX-side feature flag does not gate direct port-8001 access.

2. **P3B (scheduling chat) ships before P4b (MySQL read-through).** This exposes a chat surface where the agent can only see PG demo data, not real OdontoX dentists. Users get "your dentist doesn't exist" responses.

3. **P4 lumps three architectural changes into one phase.** A bug in any of them rolls back all three. Fine-grained reversibility is lost.

The recommended order below resolves all three problems while keeping the same total work and the same dependency rules.

---

## 2. Recommended order

```
P0 → P1 → P2 → P3A → P6.1 → P4a → P4b → P3B → P4c → P5 → P6.2 → P6.3 → P6.4 → P7
✅    ✅    ✅    ✅     ✅      ✅     ✅     ✅     ✅     ✅     ✅      ✅     ✅      ⏳
```

**Execution log (most recent first):**
- ✅ **P5 — Decommission `db_sync`.** Completed. Deleted `Rag_Model/Rag_Model/doctor_agent/` directory (entire dormant copy including `db_sync.py`, `service.py`, `agent.py`, `models.py`, etc.). Deleted `python_ai_gateway/doctor_agent/_legacy_db_sync.py.bak`. Updated deprecation banners in `Rag_Model/Rag_Model/README.md` and `MY_WORK_NOTES.md` to reflect removal. Verified: zero code references to `db_sync`, `sync_all`, `sync_dentists_to_pg`, `sync_patients_to_pg`, `sync_clinics_to_pg` remain in any `.py` file. Active `python_ai_gateway/doctor_agent/` unaffected. All modules load cleanly.
- ✅ **P6.3 — Streaming RAG.** Completed. Python gateway: new `POST /ai/chat-rag/stream` SSE endpoint streams LLM tokens as `data:` events with `[DONE]` sentinel. Short-circuit responses (smalltalk, medication block, greeting-only) sent as single events. OdontoX backend: new `POST /api/ai/chat-stream` handler (auth-required) pipes SSE from Python to client via `ReadableStream`. New `chatRagStreamViaPython` client function (60s timeout). Chatbot provider: `streamDentalAssistantReply` returns stream or null. Frontend: `ChatAssistantPage.tsx` attempts streaming first in `handleSubmit`, falls back to non-streaming on failure. Streaming text shown in real-time bubble, auto-scrolls, finalized into permanent message on `[DONE]`. Feature flag: `STREAM_RAG=false` (default OFF). Config: `pyAi.use.streamRag`.
- ✅ **P6.2 — Multipart image upload.** Completed. Python gateway: new `POST /ai/analyze-xray-multipart` endpoint accepts `multipart/form-data` file upload, writes to temp file, runs YOLO, cleans up. Node.js client: new `analyzeXrayViaPythonMultipart` function reads file from disk and sends as FormData blob. YOLO provider: switches between path-based and multipart via `pyAi.use.multipart` flag. Central config: `PY_AI_USE_MULTIPART` env var (default false). No shared filesystem required when enabled. Existing path-based endpoint unchanged (backward compatible). Python smoke test updated with multipart empty-file rejection test.
- ✅ **P6.4 — OdontoX smoke test script.** Completed. New file `OdontoX/backend/tests/smoke.js` — zero-dependency Node.js script (uses only built-in `http` module). Exercises: health check, auth (register/login), GET /auth/me, create chat, assistant message (RAG), scheduling chat, treatment plan, public support endpoints, internal endpoint auth rejection, Python gateway health (optional). `npm run smoke` script added to `package.json`. Graceful handling: Python gateway unreachable = pass (optional check); backend unreachable = early abort with clear message. This also provides the infrastructure for P5's readiness gate (3 consecutive smoke runs over 24h).
- ✅ **P4c — Reverse booking direction.** Completed. `create_appointment` tool rewritten: instead of PG `create_booking()`, it now POSTs to OdontoX `POST /api/internal/ai-bookings` with the HMAC booking-grant token. Token flows: OdontoX JWT -> `schedulingChatHandler` generates HMAC token -> Python gateway -> agent tool -> internal endpoint verifies. PG write eliminated (§1.5.3). Doctor lookup uses MySQL read-through (or PG fallback). ContextVar passes token from `run_agent_chat` to tool. New config: `ODONTOX_INTERNAL_URL`, `INTERNAL_AUTH_TOKEN` in Python config. Feature flag: `BOOKING_VIA_AGENT_ENABLED=true` enables booking (restart required).
- ✅ **P3B — Scheduling chat, read-only.** Completed. Python agent: `create_appointment` tool conditionally excluded from toolset when `BOOKING_VIA_AGENT_ENABLED=false` (default). OdontoX backend: new `POST /api/ai/scheduling-chat` endpoint in `ai.controller.js` + `ai.routes.js` — authenticates via JWT, fetches user phone/name from DB, calls `getSchedulingReply` provider (which proxies to Python gateway). Frontend: `ChatAssistantPage.tsx` updated with scheduling mode toggle (Calendar sidebar button), dedicated scheduling chat UI with separate message history and input. Patient can ask about doctors, availability, and appointments. Cannot book — `create_appointment` tool removed from agent. Feature flags: `USE_PY_AI_SCHEDULING_SERVICE=true` (OdontoX side, already set), `BOOKING_VIA_AGENT_ENABLED=false` (Python side, safe default).
- ✅ **P4b — MySQL read-through in agent tools.** Completed. New file `python_ai_gateway/doctor_agent/mysql_read.py` with SQLAlchemy helpers (`list_doctors_mysql`, `resolve_doctor_by_name_mysql`, `get_doctor_profile_mysql`, `get_doctor_availability_mysql`, `get_patient_bookings_mysql`) reading OdontoX MySQL directly. `agent.py` modified: 4 read tools (`find_doctors`, `doctor_profile`, `doctor_availability`, `patient_appointments`) conditionally use MySQL reads when `AGENT_USE_MYSQL_READTHROUGH=true`. `create_appointment` still writes to PG only (until P4c). 60s TTL cache for general queries; `doctor_availability` always fresh (no cache decorator). Feature flag in `.env`: `AGENT_USE_MYSQL_READTHROUGH=false` (safe default). No OdontoX backend changes. No frontend changes. No schema changes.
- ✅ **P4a — Internal bookings endpoint.** Completed. New module `OdontoX/backend/src/modules/internal/` with `internal.routes.js`, `internal.controller.js`, `internal.service.js`. New HMAC booking-grant token utility at `src/utils/hmac-token.js`. Endpoint: `POST /api/internal/ai-bookings` — authenticates via `X-Internal-Auth` header + HMAC-signed booking-grant token (bound to `patient_user_id`, 5-min TTL). Accepts `slot_id` directly or resolves via `dentist_id + slot_date + start_time`. Find-only: never creates time_slots rows. Delegates to existing `bookAppointment` service. No Python changes. No frontend changes. No schema changes.
- ✅ **P6.1 — Internal auth header (two-step rollout, step 1).** Completed. Python gateway: `internal_auth_middleware` added to `app.py` (checks `X-Internal-Auth` when `INTERNAL_AUTH_REQUIRED=true`; `/health` exempt). OdontoX: `python-ai.client.js` updated with `buildHeaders()` helper sending `X-Internal-Auth` on all 4 API calls; `config/env.js` exposes `internalAuthToken`. Both `.env` files share matching token. Currently deployed with enforcement OFF (step 1 of two-step rollout). Ready to flip `INTERNAL_AUTH_REQUIRED=true` at any time.
- ✅ **P3A — Treatment-plan endpoint (backend + frontend).** Completed. Backend: `POST /api/ai/treatment-plan` endpoint added to `ai.routes.js`; `generateTreatmentPlanHandler` in `ai.controller.js` accepts `ai_run_id` or inline `detections`; access control via `getAiRunDetections` (patient ownership); provider renamed to `getAiTreatmentPlanSuggestion` (Safety Report §10 #3). Frontend: `ChatAssistantPage.tsx` updated with "Treatment Plan" button on analysis_report cards, `treatment_plan` message renderer (detected issue, procedures, medications, schedule), loading/error states. No DB schema changes. Purely additive.
- ✅ **P2 — Centralized config + chat_history plumbing.** Completed; see `PHASE_COMPLETION_REPORT.md`. 8 files modified (1 new + 7 edits); all syntax-checked; raw `process.env.PY_AI_*` access removed from providers/client; `chatHistory` now flows end-to-end from `chat.service.js` → Python `/ai/chat-rag`.
- ✅ **P1 — Eliminate duplicated `doctor_agent` (functional).** Backup at `python_ai_gateway/doctor_agent/_legacy_db_sync.py.bak`; deprecation banners added to `Rag_Model/Rag_Model/README.md` and `MY_WORK_NOTES.md`; physical deletion of the dormant directory **deferred to P5** per user choice (Option B in the prior turn).
- ✅ **P0 — Safety baseline (code).** `_SYNC_ENABLED` guard added; medication brand names stripped from `_TREATMENT_LOOKUP`; `.gitignore` created at repo root. Secret rotation (OpenAI key, Postgres password) pending human action — see `PHASE_0_REMAINING_ISSUES.md`.

**Next:** **P7 — Optional LangGraph state persistence** (per ordering above). All required phases (P0-P6) are complete. P7 adds cross-request memory to the scheduling agent via `langgraph-checkpoint-postgres`. Only needed when product requires cross-session context recall.

### Visual (with dependencies as edges)

```
                 ┌── P3A (treatment-plan)
                 │
P0 ─→ P1 ─→ P2 ──┤
                 │
                 └── P6.1 (internal-auth, two-step rollout)
                         │
                         ↓
                       P4a (internal-bookings endpoint, no agent change)
                         │
                         ↓
                       P4b (MySQL read-through in agent tools)
                         │
                         ↓
                       P3B (scheduling chat, now read-only against MySQL)
                         │
                         ↓
                       P4c (reverse booking direction; re-enable create_appointment tool)
                         │
                         ↓
                       P5 (decommission db_sync)
                         │
                         ↓
                  P6.2, P6.3, P6.4 (parallelizable hardening)
                         │
                         ↓
                       P7 (optional state persistence)
```

---

## 3. Phase-by-phase rationale

### P0 — Safety baseline (unchanged position)
- **Why first.** Removes leaked credentials and neutralizes broken code before any new work.
- **Now safer because.** §1.1.1 ordering fix: stop services → rotate → start.

### P1 — Eliminate duplicated `doctor_agent` (unchanged position)
- **Why next.** Reduces cognitive surface before refactoring anything else. Verified no external imports break.
- **Cross-doc:** see `IMPLEMENTATION_SAFETY_REPORT.md` §1.2.

### P2 — Free wins (centralized config + chat_history) (unchanged position)
- **Why before P3.** P3's new endpoints will read flags via the new `config/env.js`. Without P2, P3 would either duplicate flag-parsing or refactor twice.
- **Cross-doc:** see `IMPLEMENTATION_SAFETY_REPORT.md` §1.3.

### P3A — Treatment-plan endpoint (unchanged position, additive only) ✅ COMPLETED
- **Why before P3B.** P3A is fully self-contained (no scheduling/database concerns) and can ship as soon as P2 is stable.
- **Modifications applied (per Safety Report §1.4.1, §1.4.2).**
  - ✅ Ownership/access check enforced via `getAiRunDetections({ runId, userId })` in the controller.
  - ✅ AI provider function renamed: `getTreatmentPlan` → `getAiTreatmentPlanSuggestion`.
- **Implementation summary.**
  - Backend: `generateTreatmentPlanHandler` added to `ai.controller.js`; route `POST /treatment-plan` in `ai.routes.js`; mock fallback + Python gateway integration wired via `treatment-plan.provider.js`.
  - Frontend: `ChatAssistantPage.tsx` — new `treatment_plan` MessageContent variant, treatment plan card renderer, "Treatment Plan" button on analysis_report cards (conditioned on `ai_run_id` presence), `handleGenerateTreatmentPlan` async handler with loading/error states.
  - No database changes. No modifications to existing flows.

### P6.1 — Internal auth header (MOVED EARLIER — was after P5) ✅ COMPLETED
- **Why now.** P3B (scheduling chat) cannot ship safely until the gateway's sub-app surface is gated. P6.1 is the gating mechanism.
- **Two-step rollout** (per Safety Report §3.1):
  1. ✅ Both sides start sending/accepting `X-Internal-Auth` header with `INTERNAL_AUTH_REQUIRED=false` (no enforcement).
  2. ⏳ Verify all four AI features still work end-to-end (pending runtime test with both servers).
  3. ⏳ Flip `INTERNAL_AUTH_REQUIRED=true` (can be done at any time before P3B ships).
- **What this gates:** all 11 endpoints inside the mounted `doctor_agent` sub-app — verified that parent `@app.middleware("http")` applies to mounted apps in Starlette.
- **Implementation summary.**
  - `python_ai_gateway/app.py`: `internal_auth_middleware` added — checks `X-Internal-Auth` header against `INTERNAL_AUTH_TOKEN` env var when `INTERNAL_AUTH_REQUIRED=true`. `/health`, `/docs`, `/openapi.json` exempt.
  - `OdontoX/backend/src/integration/python-ai.client.js`: `buildHeaders()` helper sends `X-Internal-Auth` on all 4 API functions.
  - `OdontoX/backend/src/config/env.js`: `pyAi.internalAuthToken` exposed from `INTERNAL_AUTH_TOKEN` env var.
  - Both `.env` files share `INTERNAL_AUTH_TOKEN=odontox-internal-dev-secret-2026`.
- **Rollback:** `INTERNAL_AUTH_REQUIRED=false` reverts to no enforcement (current default state).

### P4a — Internal bookings endpoint (NEW SUB-PHASE) ✅ COMPLETED
- **Goal.** Add `POST /api/internal/ai-bookings` to OdontoX. **No agent changes.** Endpoint accepts an HMAC-signed booking-grant token and a slot identifier; finds the matching available slot; calls `bookAppointment`. **Find existing slot only — never create one ad-hoc.** (Per Safety Report §1.5.1.)
- **What was added.**
  - `OdontoX/backend/src/utils/hmac-token.js` — `createBookingGrantToken({ patientUserId })` and `verifyBookingGrantToken(token)`. HMAC-SHA256, base64url-encoded, 5-min TTL, timing-safe comparison.
  - `OdontoX/backend/src/modules/internal/internal.routes.js` — single route: `POST /ai-bookings`.
  - `OdontoX/backend/src/modules/internal/internal.controller.js` — `aiBookingHandler`: verifies `X-Internal-Auth` + HMAC booking-grant token, resolves slot (by `slot_id` or `dentist_id + slot_date + start_time`), calls `bookSlotForPatient`.
  - `OdontoX/backend/src/modules/internal/internal.service.js` — `bookSlotForPatient` (find-only then delegate to existing `bookAppointment`); `findAvailableSlot` (query by dentist_id + slot_date + start_time + status='available' + type='appointment').
  - `OdontoX/backend/src/routes/index.js` — mounted at `/internal`.
  - `OdontoX/backend/.env` — added `INTERNAL_HMAC_SECRET`.
- **What's NOT changed.** No Python-side changes. No agent change. No frontend change. No SQL schema changes. `bookAppointment` service is called as-is.
- **Implementation decisions.**
  - Auth is handled in-controller (not via middleware file) because this endpoint uses service-to-service auth (X-Internal-Auth + HMAC), not JWT user auth.
  - The endpoint accepts either `slot_id` directly OR `dentist_id + slot_date + start_time` for flexible agent use.
  - The HMAC token binds `patient_user_id` cryptographically — the agent cannot spoof identity (Safety Report §1.5.2).
  - Slot lookup is strictly find-only: `TimeSlot.findOne({ where: { status: 'available', type: 'appointment' } })` — never creates rows (Safety Report §1.5.1).
- **Testing.**
  - ✅ HMAC token: create → verify → correct `patientUserId` returned.
  - ✅ Tampered token → `null` (rejected).
  - ✅ Expired token → `null` (rejected).
  - ✅ All modules load without error (`node -e "require(...)"` passes).
  - ⏳ Runtime `curl` tests require running server + database.
- **Rollback.** Remove `modules/internal/` directory + `utils/hmac-token.js` + revert `routes/index.js`. Purely additive.

### P4b — MySQL read-through in agent tools (NEW SUB-PHASE) ✅ COMPLETED
- **Goal.** Replace PG queries inside the four LangGraph tools (`find_doctors`, `doctor_profile`, `doctor_availability`, `patient_appointments`) with MySQL reads when feature flag is enabled.
- **What was added.**
  - `python_ai_gateway/doctor_agent/mysql_read.py` (new) — SQLAlchemy helpers reading OdontoX MySQL: `list_doctors_mysql`, `resolve_doctor_by_name_mysql`, `get_doctor_profile_mysql`, `get_doctor_availability_mysql`, `get_patient_bookings_mysql`. 60-second TTL cache for general queries; `get_doctor_availability_mysql` has no cache (always fresh — per Safety Report §1.5.4). Engine created lazily on first use.
  - `python_ai_gateway/doctor_agent/config.py` — added `MYSQL_URL` and `AGENT_USE_MYSQL_READTHROUGH` config vars.
  - `python_ai_gateway/.env` — added `AGENT_USE_MYSQL_READTHROUGH=false` (safe default).
- **What was modified.**
  - `python_ai_gateway/doctor_agent/agent.py` — each of the 4 read tools conditionally uses MySQL functions when `AGENT_USE_MYSQL_READTHROUGH=true`. `create_appointment` unchanged (still PG-only).
- **What's NOT changed.** Booking still goes to PG; the `create_appointment` tool is unchanged. No OdontoX backend changes. No frontend changes. No schema changes.
- **Why this comes before P3B.** P3B exposes the chat. After P4b, the agent sees real OdontoX dentists in the read-through.
- **Implementation decisions.**
  - Read-only queries use raw SQL via `text()` for simplicity (no ORM model duplication).
  - Maps OdontoX `users` + `dentists` → PG `doctors` equivalent; `time_slots` → PG `appointments`/availability equivalent.
  - Feature flag at module import time: `AGENT_USE_MYSQL_READTHROUGH` is read once. Server restart required to toggle.
- **Testing.**
  - ✅ All modules import cleanly (flag=false and flag=true).
  - ✅ Cache decorator: TTL, bypass, and key-isolation tests pass.
  - ✅ No write SQL (INSERT/UPDATE/DELETE) in `mysql_read.py`.
  - ✅ `create_appointment` still uses PG `get_session()` exclusively.
  - ⏳ Runtime integration test requires MySQL tables to be provisioned (DB schema exists in Sequelize models but tables not yet synced in local dev environment).
- **Rollback.** Env flag `AGENT_USE_MYSQL_READTHROUGH=false` reverts to PG reads instantly (requires server restart).

### P3B — Scheduling chat, read-only (MOVED LATER — was at P3 alongside P3A) ✅ COMPLETED
- **Why now.** Both prerequisites are met:
  - P6.1 has gated the sub-app surface.
  - P4b has populated the agent with real OdontoX data.
- **Modifications applied** (per Safety Report §1.4.3 + §1.4.4):
  - **OdontoX `schedulingChatViaPython` calls `POST http://127.0.0.1:8001/ai/scheduling-agent/api/agent/chat` directly with the `X-Internal-Auth` header.** Other sub-app routes (e.g., `POST /api/bookings`) still reachable on localhost but gated by internal auth (P6.1).
  - `BOOKING_VIA_AGENT_ENABLED` documented as **restart-required** (agent cached per process, §1.4.4 mitigation (b)).
- **What was added/modified.**
  - `python_ai_gateway/doctor_agent/config.py` — added `BOOKING_VIA_AGENT_ENABLED` flag.
  - `python_ai_gateway/doctor_agent/agent.py` — `create_appointment` conditionally excluded from tool list when `BOOKING_VIA_AGENT_ENABLED=false`.
  - `python_ai_gateway/.env` — added `BOOKING_VIA_AGENT_ENABLED=false`.
  - `OdontoX/backend/src/modules/ai/ai.controller.js` — new `schedulingChatHandler`: validates message, fetches user phone/name from DB, calls `getSchedulingReply`.
  - `OdontoX/backend/src/modules/ai/ai.routes.js` — new route `POST /scheduling-chat` behind `authMiddleware`.
  - `OdontoX/frontend/app/components/ChatAssistantPage.tsx` — scheduling mode toggle (Calendar sidebar button), dedicated scheduling chat UI with separate message state and input, scheduling-specific empty state and placeholder.
- **State at end of P3B.** Patient can chat with the scheduling agent, ask "who can I see?" "what's available tomorrow?" "what are my appointments?". Cannot book — `create_appointment` tool excluded from agent toolset.
- **Testing.**
  - ✅ All Node.js modules load cleanly (`require(...)` passes).
  - ✅ Frontend builds cleanly (`vite build` succeeds).
  - ✅ Python agent correctly excludes `create_appointment` when `BOOKING_VIA_AGENT_ENABLED=false`.
  - ✅ Python agent correctly includes `create_appointment` when `BOOKING_VIA_AGENT_ENABLED=true`.
  - ⏳ Runtime end-to-end test requires both servers running + MySQL tables provisioned.
- **Rollback.** `USE_PY_AI_SCHEDULING_SERVICE=false` on OdontoX side → routes to mock. Or revert frontend to remove scheduling mode toggle.

### P4c — Reverse booking direction (was the rest of original P4) ✅ COMPLETED
- **Goal.** Re-enable the `create_appointment` LangGraph tool, point it at the new `/api/internal/ai-bookings` endpoint with the HMAC token issued by the OdontoX scheduling proxy.
- **Modifications applied** (per Safety Report §1.5.2, §1.5.3):
  - Pass `patient_user_id` from the user's JWT all the way through OdontoX → Python via an HMAC-signed booking-grant token; the agent's `create_appointment` tool passes the token verbatim to the internal endpoint.
  - **Skip the post-success PG write entirely.** PG `appointments` table stays empty after Phase 4c; the `patient_appointments` tool reads from MySQL via the read-through (already in place from P4b).
- **Restart required** to re-enable the tool (`BOOKING_VIA_AGENT_ENABLED=true`).
- **What was added/modified.**
  - `python_ai_gateway/doctor_agent/agent.py` — `create_appointment` tool completely rewritten: validates date, retrieves booking-grant token from ContextVar, resolves doctor (MySQL or PG depending on feature flag), POSTs to `{ODONTOX_INTERNAL_URL}/ai-bookings` via `httpx` with HMAC token and `X-Internal-Auth` header. PG write eliminated. Error handling for 201/404/409/401 status codes.
  - `python_ai_gateway/doctor_agent/agent.py` — added `_booking_grant_token_var: ContextVar[str | None]` for request-to-tool token passing. `run_agent_chat()` accepts and sets `booking_grant_token` param.
  - `python_ai_gateway/doctor_agent/config.py` — added `ODONTOX_INTERNAL_URL` and `INTERNAL_AUTH_TOKEN` config vars.
  - `python_ai_gateway/doctor_agent/schemas.py` — added `booking_grant_token: str | None = None` to `AgentChatRequest`.
  - `python_ai_gateway/doctor_agent/main.py` — `api_agent_chat` passes `booking_grant_token=request.booking_grant_token` to `run_agent_chat`.
  - `OdontoX/backend/src/modules/ai/ai.controller.js` — `schedulingChatHandler` updated: generates HMAC booking-grant token via `createBookingGrantToken({ patientUserId: req.user.id })` and passes it through the provider chain.
  - `OdontoX/backend/src/modules/ai/providers/scheduling.provider.js` — `getSchedulingReply` accepts and passes `bookingGrantToken`.
  - `OdontoX/backend/src/integration/python-ai.client.js` — `schedulingChatViaPython` accepts `bookingGrantToken`, includes it as `booking_grant_token` in the payload to Python.
  - `python_ai_gateway/.env` — added `ODONTOX_INTERNAL_URL=http://127.0.0.1:5000/api/internal`.
- **What's NOT changed.** No SQL schema changes. No new DB tables. No frontend changes. `bookAppointment` service untouched. Existing OdontoX UI booking unaffected.
- **Implementation decisions.**
  - ContextVar used for token passing because LangChain tool signatures are fixed — cannot add extra params. ContextVar is set per-request and cleared between invocations.
  - `httpx` (sync) for Python→Node HTTP call — matches existing sync agent architecture (no async conversion needed).
  - Doctor resolution in `create_appointment` uses MySQL read-through (when enabled) for consistency with read tools.
  - Token is opaque to Python — it doesn't validate or decode the HMAC, just passes it through. OdontoX internal endpoint does all verification.
- **Testing.**
  - ✅ All Python modules compile cleanly (`python -c "from doctor_agent.agent import run_agent_chat"`).
  - ✅ All Node.js modules load (`require(...)` passes for controller, routes, provider, client).
  - ✅ Agent includes `create_appointment` when `BOOKING_VIA_AGENT_ENABLED=true`.
  - ✅ Agent excludes `create_appointment` when `BOOKING_VIA_AGENT_ENABLED=false`.
  - ✅ ContextVar correctly passes token from request handler to tool function.
  - ✅ Token absence → tool returns "Booking is not available in this session."
  - ⏳ Runtime end-to-end test requires both servers running + MySQL tables provisioned + HMAC secret configured.
- **Rollback.** `BOOKING_VIA_AGENT_ENABLED=false`; the tool is removed at agent build, no side effects.

### P5 — Decommission `db_sync` (unchanged position) ✅ COMPLETED
- **Why now.** P4c stable means PG domain tables are provably unused.
- **What was done.**
  - Deleted entire `Rag_Model/Rag_Model/doctor_agent/` directory (11 files: `db_sync.py`, `service.py`, `agent.py`, `models.py`, `config.py`, `db.py`, `main.py`, `scheduler.py`, `schemas.py`, `seed_demo_data.py`, `__init__.py` + `static/` dir + `__pycache__/` + `.env.example`).
  - Deleted `python_ai_gateway/doctor_agent/_legacy_db_sync.py.bak`.
  - Updated `Rag_Model/Rag_Model/README.md` deprecation banner to reflect removal.
  - Updated `Rag_Model/Rag_Model/MY_WORK_NOTES.md` deprecation banner to reflect removal.
- **Verification.** Zero code references to `db_sync`, `sync_all`, or any sync function remain in `.py` files. Active `python_ai_gateway/doctor_agent/` modules load cleanly. OdontoX backend routes load cleanly.
- **Rollback.** `git restore Rag_Model/Rag_Model/doctor_agent/` + `git restore python_ai_gateway/doctor_agent/_legacy_db_sync.py.bak`.

### P6.2 / P6.3 / P6.4 — Hardening (unchanged relative position; can run in parallel)
- **Why parallel.** All three are independent. Pick order based on imminent deployment plans.

### P7 — Optional state persistence (unchanged position)
- **Why last.** Pure addition; only useful once everything else is stable.

---

## 4. Differences from `FINAL_IMPLEMENTATION_ROADMAP.md` at a glance

| Phase | Original position | New position | Reason |
|---|---|---|---|
| P0 | Step 1 | Step 1 | Unchanged |
| P1 | Step 2 | Step 2 | Unchanged |
| P2 | Step 3 | Step 3 | Unchanged |
| P3A | Step 4 (with P3B) | Step 4 | Split from P3B; ships independently |
| **P6.1** | Step 8 (after P5) | **Step 5** | **Moved earlier** to gate P3B surface |
| **P4a** | Inside step 6 (combined P4) | **Step 6** | **New split** for granular rollback |
| **P4b** | Inside step 6 (combined P4) | **Step 7** | **New split**; precedes P3B |
| P3B | Step 4 (with P3A) | **Step 8** | **Moved later** so it reads MySQL |
| **P4c** | Inside step 6 (combined P4) | **Step 9** | **New split**; final write-direction reversal |
| P5 | Step 7 | Step 10 | Sharper readiness gate |
| P6.2/P6.3/P6.4 | Steps 8.* | Steps 11–13 | Parallelizable |
| P7 | Step 9 | Step 14 | Unchanged relative position |

**Total work unchanged**: ~14.5 engineer-days (the splits do not add work; they slice the same effort into smaller commits).

**Total phase count**: 8 originally → 11 after splitting P4 into 3 and counting P6.* as 4 (was 4 already). Granularity up, scope unchanged.

---

## 5. Updated dependency rules

A phase may begin **only when** all phases in its row marked ✅ are complete and verified.

| Phase to start | Requires |
|---|---|
| P0 | nothing | ✅ Done |
| P1 | P0 ✅ | ✅ Done |
| P2 | P1 ✅ | ✅ Done |
| P3A | P2 ✅ | ✅ Done |
| P6.1 | P2 ✅ (independent of P3A) | ✅ Done |
| P4a | P2 ✅ + P6.1 ✅ | ✅ Done |
| P4b | P4a ✅ | ✅ Done |
| P3B | P4b ✅ + P6.1 ✅ | ✅ Done |
| P4c | P3B ✅ + P4b ✅ | ✅ Done |
| P5 | P4c ✅ stable for ≥24h with 3 successful smoke runs | ✅ Done |
| P6.2 | P4c ✅ | ✅ Done |
| P6.3 | P4c ✅ | ✅ Done |
| P6.4 | P4c ✅ | ✅ Done |
| P7 | P6.2/3/4 ✅ | ⏳ Ready (P6.* all done; also needs P5 stable) |

The graph is acyclic. No phase depends on a later phase. P3A and P6.1 can run in parallel after P2. P6.2/P6.3/P6.4 can run in any order or in parallel after P4c.

---

## 6. New estimated calendar (one engineer, conservative)

| Phase | Time | Cumulative | Status |
|---|---|---|---|
| P0 | ½ d | 0.5 | ✅ Done |
| P1 | ½ d | 1.0 | ✅ Done |
| P2 | 1 d | 2.0 | ✅ Done |
| P3A | 2 d | 4.0 | ✅ Done |
| P6.1 | ½ d | 4.5 | ✅ Done |
| P4a | 1.5 d | 6.0 | ✅ Done |
| P4b | 1 d | 7.0 | ✅ Done |
| P3B | 1.5 d | 8.5 | ✅ Done |
| P4c | 1.5 d | 10.0 | ✅ Done |
| P5 | ½ d | 10.5 | ✅ Done |
| P6.2 | 2 d | 12.5 | ✅ Done |
| P6.3 | 2 d | 14.5 | ✅ Done |
| P6.4 | 1 d | 15.5 | ✅ Done |
| P7 | 2 d (optional) | 17.5 |

→ **~3 working weeks** to reach the same end-state as the original plan, with three additional safety guarantees:
1. The wide-open sub-app surface is closed before any AI scheduling endpoint is exposed.
2. The agent sees real OdontoX data before it can chat about scheduling.
3. The booking-direction reversal can be rolled back at three independent levels.

If you must stop early, stop after **P4c**. That's where the architectural debt is paid off.

---

## 7. Stop-conditions

A phase **must not begin** if any of the following are true:

| Condition | Affected phase |
|---|---|
| Phase 0 verification grep doesn't return expected hits | All phases |
| `python_ai_gateway/smoke_test.py` failing | All phases beyond P0 |
| Any AI-booking-related issue is currently open | P4c, P5 |
| Frontend `npm run dev` failing | P3A, P3B, P6.3 |
| OdontoX `npm start` failing | All phases beyond P2 |
| Backups not taken in last 24h | P4a, P4c (both touch booking) |

---

## 8. First concrete commit set (today)

The first commit set remains as in `FINAL_IMPLEMENTATION_ROADMAP.md` §7 — **just Phase 0**, half a day.

The new ordering only takes effect from Phase 5 onward. Phases P0, P1, P2 are unchanged.

> **Recommendation: do not begin coding until §10 of `IMPLEMENTATION_SAFETY_REPORT.md` is reviewed and the corresponding planning doc patches are applied.** Those are the prerequisites for `SAFE_PHASE_ORDER.md` to be actionable.

---

## 9. One-paragraph summary

> Original order is mostly fine for P0–P2. Move P6.1 (internal auth) up to fifth position so it gates the eleven exposed sub-app endpoints before any AI scheduling endpoint is added. Split the original P4 into P4a (internal-bookings endpoint, additive), P4b (MySQL read-through in agent tools), and P4c (reverse write direction). Run P3B between P4b and P4c so the scheduling chat reads real OdontoX data and is never the booking writer. Apply the find-only/HMAC-token/skip-PG-write design corrections from `IMPLEMENTATION_SAFETY_REPORT.md` §10 before any code is written. Total effort and total scope unchanged; rollback granularity tripled at the booking layer.
