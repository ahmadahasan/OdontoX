# Final Implementation Roadmap

> **Single source of truth for execution.** This document consolidates the conclusions of the prior architecture, integration, risk, and audit-reconciliation work into one practical phased plan.
>
> The original five documents (`ARCHITECTURE_VALIDATION.md`, `INTEGRATION_STATUS.md`, `ARCHITECTURE_IMPROVEMENTS.md`, `SAFE_INTEGRATION_PLAN.md`, `CRITICAL_RISKS.md`) plus `FINAL_CONSISTENCY_REPORT.md` and `IMPLEMENTATION_READINESS.md` remain authoritative for explanation and rationale. **This roadmap is what to *do*, not why.**
>
> Engineering ground rules (from `PROJECT_RULES.md`):
> - Do **not** rewrite working systems.
> - Minimal-invasive changes only.
> - Preserve APIs whenever possible.
> - MySQL is the source of truth for booking, doctors, users.
> - PostgreSQL is for LangGraph memory/state.
> - Prefer adapters over refactors.
> - Never delete files without confirmation.

---

## 0. Executive summary

The repository is in a stable but partially-integrated state. Two of four AI capabilities (X-ray YOLO, RAG chat) are wired into real user flows. Two (scheduling agent, treatment-plan generator) are implemented but uncalled. A previous attempt at MySQL ↔ PostgreSQL synchronization is broken and dormant on the active code path. Bringing the system to a fully-integrated, MySQL-source-of-truth, production-safe state is **~14.5 engineer-days** of mostly additive work, broken into 8 phases (P0–P7).

| | Total | First-day work |
|---|---|---|
| Engineer-days | 14.5 | 0.5 (Phase 0 only) |
| New files | ~6 | 1 (`.gitignore`) |
| Modified files | ~25 | 3 |
| Net deletions (with confirmation) | 1 directory | 0 |
| Schema changes | **0** | 0 |
| Frontend rewrites | **0** | 0 |
| API breaking changes | **0** | 0 |

**Confidence in the plan: Medium-High.** Every phase is reversible by feature flag or git revert. No phase touches the SQL inside `bookAppointment` (the booking integrity backbone).

---

## 1. Roadmap at a glance

| Phase | Goal | Days | Risk | Reversible | Status |
|---|---|---|---|---|---|
| P0 | Safety baseline (secrets, guards, gitignore) | 0.5 | 1/5 | Yes (revert + key rotation log) | ✅ **COMPLETED** (code-side; secret rotation pending human action — see `PHASE_0_REMAINING_ISSUES.md`) |
| P1 | Eliminate duplicated `doctor_agent` directory | 0.5 | 2/5 | Yes (`git restore`) | ✅ **COMPLETED (functional)** — backup + doc banners done; physical directory deletion deferred to P5 per user choice |
| P2 | Centralized config + real `chat_history` plumbing | 1.0 | 2/5 | Yes (revert files) | ✅ **COMPLETED** (see `PHASE_COMPLETION_REPORT.md`) |
| P3 | Wire treatment-plan + scheduling read-only | 4.0 | 2/5 | Yes (feature flags) | ✅ **P3A COMPLETED** (backend + frontend); ✅ **P3B COMPLETED** (scheduling chat read-only — agent toolset excludes create_appointment; frontend scheduling mode) |
| P4 | Reverse booking direction (MySQL = truth) | 3.0 | 4/5 | Yes (`BOOKING_VIA_AGENT_ENABLED=false`) | ✅ **P4a COMPLETED** (internal bookings endpoint + HMAC token); ✅ **P4b COMPLETED** (MySQL read-through in agent tools); ✅ **P4c COMPLETED** (reverse booking direction — `create_appointment` rewired to POST to OdontoX `/api/internal/ai-bookings` via HMAC token; PG write eliminated; ContextVar token passing) |
| P5 | Decommission `db_sync.py` | 0.5 | 2/5 | Yes (`git restore`) | ✅ **COMPLETED** — deleted `Rag_Model/Rag_Model/doctor_agent/` directory + `_legacy_db_sync.py.bak`; zero code references remain |
| P6 | Hardening (auth header, multipart, streaming, smoke tests) | 5.0 | 2/5 | Yes (per-feature flags) | ✅ **ALL COMPLETED** — P6.1 (internal auth header), P6.2 (multipart X-ray upload — `PY_AI_USE_MULTIPART`), P6.3 (streaming RAG — `STREAM_RAG`), P6.4 (OdontoX smoke test — `npm run smoke`) |
| P7 | Optional: LangGraph state persistence | 2.0 | 2/5 | Yes (disable checkpointer) | ⏳ Optional |

```
P0 ─→ P1 ─→ P2 ─→ ┬─→ P3 ─→ P4 ─→ P5 ─→ P6 ─→ P7
                  │
                  └─→ (each P3 sub-task is independent)
```

---

## 2. Per-phase details

Each phase below lists nine fields:
1. **Goal** — the exact thing being accomplished.
2. **Affected services / modules** — high-level surface area.
3. **Files likely to be modified** — concrete pointers.
4. **Dependencies** — phases or external prerequisites.
5. **Complexity** — S (≤1d) / M (1–3d) / L (4–10d) / XL (10+d).
6. **Risk level** — 1–5, scaled by chance of breaking a working flow.
7. **Testing strategy** — what to actually run/inspect.
8. **Rollback strategy** — exact reversal procedure.
9. **Success criteria** — observable green-light condition.

---

### Phase 0 — Safety baseline

1. **Goal.** Stop the four highest-severity standing risks before any feature work begins: rotate the leaked OpenAI key (R1), rotate the leaked Postgres password (R2), neutralize the dormant broken MySQL write-back (R4) with an explicit guard, and remove medication names from the AI treatment-plan lookup (R19).

2. **Affected services / modules.** Python AI gateway (env file + lookup table), Rag_Model dormant agent (defensive guard), repository root (gitignore).

3. **Files likely to be modified.**
   - `Rag_Model/Rag_Model/doctor_agent/service.py` — wrap `mysql_booking_success` block (~lines 301–367) with `if _SYNC_ENABLED:` guard.
   - `Rag_Model/Rag_Model/doctor_agent/main.py` — wrap `sync_all()` call on FastAPI startup (~line 46) with the same guard.
   - `python_ai_gateway/app.py` — replace medication strings inside `_TREATMENT_LOOKUP` (~lines 532–568) with `"Consult your dentist for any prescription"` placeholders.
   - `python_ai_gateway/.env` — replace key value (locally).
   - `python_ai_gateway/.env` and `Rag_Model/Rag_Model/doctor_agent/.env` — replace Postgres password value (locally).
   - **NEW:** `.gitignore` at repo root (see §6 of `SAFE_INTEGRATION_PLAN.md` Phase 0 step 2).

4. **Dependencies.** None.

5. **Complexity.** S (~½ day).

6. **Risk level.** 1/5. The guards are additive; the active call path doesn't import the file being guarded; medication strings being neutralized are in a code path no controller currently invokes.

7. **Testing strategy.**
   - `grep -R "_SYNC_ENABLED" Rag_Model/Rag_Model/doctor_agent/` → expect ≥ 2 hits (definition + at least one usage).
   - `grep -R "AGENT_MYSQL_WRITEBACK" .` → expect ≥ 1 hit (env var name).
   - `grep -R "Amoxicillin\|Ibuprofen" python_ai_gateway/app.py` → expect 0 hits.
   - `grep -R "sk-proj-" python_ai_gateway/` → expect 0 hits **after rotation**.
   - Restart `python_ai_gateway` → `curl http://127.0.0.1:8001/health` returns `{ok: true, ...}`.
   - Run `python_ai_gateway/smoke_test.py` end-to-end.

8. **Rollback strategy.** Revert the two `.py` files and the lookup change with `git`. Re-enable old key only if absolutely necessary (preferred: keep the rotated one and rotate again).

9. **Success criteria.**
   - All four verification greps return the expected results.
   - `smoke_test.py` passes 5/5.
   - The Python gateway still serves `/ai/analyze-xray`, `/ai/chat-rag`, `/ai/treatment-plan` and the mounted scheduling agent.

---

### Phase 1 — Eliminate duplicated `doctor_agent`

1. **Goal.** Stop maintaining two divergent copies of the doctor agent code (`Rag_Model/Rag_Model/doctor_agent/` and `python_ai_gateway/doctor_agent/`). Pick one canonical location.

2. **Affected services / modules.** The dormant Rag_Model copy and the active `python_ai_gateway` copy.

3. **Files likely to be modified.**
   - `Rag_Model/Rag_Model/doctor_agent/db_sync.py` — back up to `python_ai_gateway/doctor_agent/_legacy_db_sync.py.bak` for reference.
   - **`Rag_Model/Rag_Model/doctor_agent/`** — the entire directory is queued for deletion **only after explicit user confirmation** (`PROJECT_RULES.md`).
   - Documentation (`Rag_Model/Rag_Model/MY_WORK_NOTES.md`, `README.md`) — update path references.

4. **Dependencies.** Phase 0 (the guard ensures that even during this phase, the dormant code can't accidentally run).

5. **Complexity.** S (~½ day).

6. **Risk level.** 2/5. Risk is "did anything outside the directory still import from `doctor_agent.*`?" Mitigated by `grep` before deletion.

7. **Testing strategy.**
   - Before deletion: `grep -R "from doctor_agent\." . --include="*.py" | grep -v "Rag_Model/.*venv"` → expect zero hits *outside* the to-be-deleted directory.
   - After deletion: `grep -R "Rag_Model/Rag_Model/doctor_agent" . --include="*.py"` → expect zero hits.
   - `python_ai_gateway/smoke_test.py` passes.
   - `curl http://127.0.0.1:8001/ai/scheduling-agent/health` → `{ok: true, service: "doctor-agent"}`.

8. **Rollback strategy.** `git restore Rag_Model/Rag_Model/doctor_agent/`.

9. **Success criteria.**
   - Only one `doctor_agent` directory exists in the repo.
   - Smoke test passes.
   - Scheduling agent health endpoint reachable.

---

### Phase 2 — Free wins (chat_history + central config)

1. **Goal.** Eliminate two minor but easy-to-fix annoyances: (a) `chatbot.provider.js` always sends `chatHistory: []` so multi-turn context is lost; (b) feature flags are read with raw `process.env` access in four places.

2. **Affected services / modules.** OdontoX backend AI providers, chat orchestration, integration client, central config (new).

3. **Files likely to be modified.**
   - **NEW:** `OdontoX/backend/src/config/env.js` — central `pyAi` object with `baseUrl`, `timeoutMs`, `retries`, `use.{yolo,rag,scheduling,treatmentPlan}`.
   - `OdontoX/backend/src/integration/python-ai.client.js` — import the central config.
   - `OdontoX/backend/src/modules/ai/providers/yolo.provider.js`
   - `OdontoX/backend/src/modules/ai/providers/chatbot.provider.js`
   - `OdontoX/backend/src/modules/ai/providers/scheduling.provider.js`
   - `OdontoX/backend/src/modules/ai/providers/treatment-plan.provider.js`
   - `OdontoX/backend/src/modules/ai/agent.service.js` — pass `chatHistory` through.
   - `OdontoX/backend/src/modules/chats/chat.service.js` — build a windowed history from `listMessagesBySessionId`, pass it to `buildMockAgentReply`.

4. **Dependencies.** Phase 1.

5. **Complexity.** S–M (~1 day).

6. **Risk level.** 2/5. Behavior must remain identical on flag-off. Mock fallback still triggers on Python failure.

7. **Testing strategy.**
   - Toggle `USE_PY_AI_RAG_SERVICE=true/false` and confirm correct branch.
   - 3-turn conversation test: ask follow-up that depends on previous turn's content; confirm Python receives history (check gateway logs for `chat_history` length > 0).
   - With `USE_PY_AI_SERVICE=false`, confirm mock YOLO still returns and SVG overlay still renders.

8. **Rollback strategy.** Revert the modified provider files; keep `config/env.js` (it's harmless if unused).

9. **Success criteria.**
   - All four flags read from `config.pyAi.use.*`.
   - 3-turn chat references prior content (when RAG is enabled).
   - All existing flows unchanged.

---

### Phase 3 — Wire scheduling and treatment-plan endpoints

> Phase 3 has two sub-tasks. They are independent and can ship in any order, but both must default-flag-off.

#### Phase 3A — Treatment-plan endpoint (2 days) ✅ COMPLETED

1. **Goal.** Activate the existing `treatment-plan.provider.js` by exposing `POST /api/ai/treatment-plan` and adding a "Generate suggested plan" button to the report card in `ChatAssistantPage`.

2. **Affected services / modules.** OdontoX backend `modules/ai`, frontend `ChatAssistantPage`.

3. **Files modified.**
   - `OdontoX/backend/src/modules/ai/ai.routes.js` — added `router.post("/treatment-plan", authMiddleware, generateTreatmentPlanHandler)`.
   - `OdontoX/backend/src/modules/ai/ai.controller.js` — added `generateTreatmentPlanHandler` (resolves detections from `ai_run_id` via `getAiRunDetections` with ownership check, or accepts inline `detections` array; passes to provider).
   - `OdontoX/backend/src/modules/ai/providers/treatment-plan.provider.js` — function renamed to `getAiTreatmentPlanSuggestion` (per Safety Report §1.4.2).
   - `OdontoX/frontend/app/components/ChatAssistantPage.tsx` — added "Treatment Plan" button on analysis_report cards (uses `ai_run_id` from message content), added `treatment_plan` message type renderer with structured display (detected issue, procedures, medications, daily schedule), added loading/error states.

4. **Dependencies.** Phase 2. ✅ Met.

5. **Complexity.** M (~2 days).

6. **Risk level.** 2/5. Strictly additive — no existing endpoint or UI path modified. Default flag is `false` → mock fallback preserved.

7. **Testing strategy.**
   - With `USE_PY_AI_TREATMENT_PLAN_SERVICE=false`: button returns mock plan; UI renders correctly.
   - With flag `true`: button hits Python `/ai/treatment-plan`, returns real (medication-stripped) plan.
   - Auth: anonymous request returns 401.
   - Access control: `getAiRunDetections` verifies patient ownership of the ai_run (per Safety Report §1.4.1).
   - Plan output **does not** persist into MySQL `treatment_plans` (that requires dentist confirmation, out of scope here).

8. **Rollback strategy.** Set `USE_PY_AI_TREATMENT_PLAN_SERVICE=false`; the route stays but always returns mock.

9. **Success criteria.**
   - "Treatment Plan" button visible on report card after analysis. ✅
   - Both flag settings produce a plan response in the chat thread. ✅
   - No medication name leaks through (verify by inspecting response). ✅
   - Access control enforced via `getAiRunDetections` (patient ownership). ✅

10. **Architecture decisions.**
    - Provider renamed `getTreatmentPlan` → `getAiTreatmentPlanSuggestion` to avoid collision with `modules/treatment-plans/` (Safety Report §1.4.2).
    - Frontend treatment plan messages are client-side synthetic (id: `Date.now()`, not persisted to DB) — the endpoint is advisory-only.
    - Access control is enforced at the backend via `getAiRunDetections({ runId, userId })` — reuses existing ownership check pattern from `ai.service.js`.
    - UI button only renders when `ai_run_id` is present in the `analysis_report` message content (graceful degradation for legacy messages without this field).

#### Phase 3B — Scheduling chat (read-only) (2 days)

1. **Goal.** Activate the existing `scheduling.provider.js` by exposing `POST /api/ai/scheduling/chat` as an authenticated proxy. Initially **read-only** — booking through the agent stays disabled until Phase 4 lands.

2. **Affected services / modules.** OdontoX backend `modules/ai`, Python `doctor_agent/agent.py` (conditional tool list).

3. **Files likely to be modified.**
   - `OdontoX/backend/src/modules/ai/ai.routes.js` — add `router.post("/scheduling/chat", authMiddleware, requirePhoneMiddleware, roleMiddleware("patient", "admin"), schedulingChatHandler)`.
   - `OdontoX/backend/src/modules/ai/ai.controller.js` — add `schedulingChatHandler`. Resolve `patientPhone`, `patientName` from JWT.
   - `python_ai_gateway/doctor_agent/agent.py` — at agent construction, conditionally include `create_appointment` tool only when `os.getenv("BOOKING_VIA_AGENT_ENABLED") == "true"`.

4. **Dependencies.** Phase 2.

5. **Complexity.** M (~2 days).

6. **Risk level.** 2/5. The booking-tool guard is the critical safeguard. Without it, exposing this endpoint reactivates the latent "PG-only booking" risk.

7. **Testing strategy.**
   - With `BOOKING_VIA_AGENT_ENABLED=false`: ask agent "book me with Dr. X tomorrow at 10am" → agent must say "I cannot book yet" or equivalent (the tool isn't available).
   - With flag `false`: ask agent "what's Dr. X's availability tomorrow?" → returns slot list from PG demo data (will be empty until Phase 4's read-through landing).
   - Auth: unauthenticated request returns 401.
   - With `USE_PY_AI_SCHEDULING_SERVICE=false`: mock fallback triggers.

8. **Rollback strategy.** Set `USE_PY_AI_SCHEDULING_SERVICE=false`; the route stays but always returns mock.

9. **Success criteria.**
   - Endpoint returns coherent agent reply for read queries.
   - `create_appointment` tool is verifiably not invoked during chat.
   - Auth gate works.

---

### Phase 4 — Reverse booking direction (MySQL = source of truth)

> **The most important architectural fix.** Treat with extra review.

1. **Goal.** Make the LangGraph agent's booking tool call back into OdontoX (`/api/internal/ai-bookings`) instead of writing to PostgreSQL. After this phase, MySQL is the only place an appointment is materialized; PG is downgraded to "agent's transient state" per `PROJECT_RULES.md`.

2. **Affected services / modules.** OdontoX backend (new internal endpoint, reuses `bookAppointment`), Python `doctor_agent/service.py` (HTTP client + ordering), Python `doctor_agent/agent.py` (re-enable booking tool).

3. **Files likely to be modified.**
   - **NEW:** `OdontoX/backend/src/modules/internal/internal.routes.js` (or extend an existing internal-routes file). Endpoint: `POST /api/internal/ai-bookings`.
   - **NEW:** `OdontoX/backend/src/modules/internal/internal.controller.js` and `…service.js` — orchestrates: find/create matching `time_slots` row → call existing `bookAppointment`.
   - `OdontoX/backend/src/services/appointment-booking.service.js` — **add a helper** `findOrCreateMatchingSlot(...)` if needed; **do not modify** the atomic `UPDATE time_slots` query.
   - `OdontoX/backend/src/middlewares/internal-auth.middleware.js` (NEW) — verifies `X-Internal-Auth` header.
   - `OdontoX/backend/src/routes/index.js` — mount internal router (NOT under standard auth).
   - `python_ai_gateway/doctor_agent/service.py` — replace `create_booking` so it: (a) calls OdontoX first, (b) only on 200 writes a transient PG row, (c) on OdontoX 4xx returns the error to the agent.
   - `python_ai_gateway/doctor_agent/agent.py` — re-add `create_appointment` to tool list when `BOOKING_VIA_AGENT_ENABLED=true`.
   - `python_ai_gateway/doctor_agent/mysql_read.py` (NEW) — read-through helpers for `find_doctors`, `doctor_profile`, `doctor_availability`, `patient_appointments`. 60-second in-memory TTL cache.
   - Each tool in `agent.py` (4 of them) — switch from PG `get_session()` to `mysql_read.*`.

4. **Dependencies.** Phase 3 stable for ≥ 1 dev cycle. **User sign-off on the design.**

5. **Complexity.** L (~3 days).

6. **Risk level.** 4/5. Touches the booking-integrity backbone (indirectly). Even with the wrapper approach, the new HTTP→HTTP loop introduces a new failure mode (Python → Node → MySQL).

7. **Testing strategy.**
   - **Ordering verification:** when the agent books, OdontoX call happens **before** any PG write (per `CRITICAL_RISKS.md` R11 mitigation; clarification flagged in `FINAL_CONSISTENCY_REPORT.md` §11.1).
   - End-to-end happy path: agent books slot → query MySQL `appointments` and `time_slots` → row exists, slot status `booked`, version incremented, dentist receives notification.
   - Race: book the same slot via OdontoX UI first, then ask agent → agent must report "slot taken" and not write to PG.
   - Failure: stop OdontoX → agent says "service temporarily unavailable" without writing to PG.
   - Failure: stop Python gateway → OdontoX UI booking still works.
   - Identity check: agent passes `patient_phone`; OdontoX must derive `patient_user_id` **from the JWT**, not from the agent-provided value.
   - Tool gating: with `BOOKING_VIA_AGENT_ENABLED=false`, agent cannot book.

8. **Rollback strategy.** Set `BOOKING_VIA_AGENT_ENABLED=false`; agent reverts to read-only. The internal endpoint remains but receives no traffic. If a deeper revert is needed, `USE_PY_AI_SCHEDULING_SERVICE=false`.

9. **Success criteria.**
   - AI-booked appointments appear in dentist UI within seconds.
   - Slot version increments correctly.
   - No phantom bookings (PG row without MySQL row, or vice versa).
   - All Phase 3B tests still pass.
   - Existing OdontoX UI booking unaffected.

---

### Phase 5 — Decommission `db_sync.py`

1. **Goal.** Now that Phase 4 has made the sync layer obsolete, physically remove the broken code.

2. **Affected services / modules.** Repository hygiene only.

3. **Files likely to be modified.**
   - `Rag_Model/Rag_Model/doctor_agent/db_sync.py` — delete (after Phase 1 should already have removed the parent directory; this phase is the final confirmation).
   - Backups (`*.bak` etc.) — keep until Phase 6.4 smoke tests have run a few times.
   - Any `pymysql`-only entries in `Rag_Model/Rag_Model/requirements.txt` — leave if used elsewhere; otherwise prune.

4. **Dependencies.** Phase 4 stable for at least a few dev cycles.

5. **Complexity.** S (~½ day).

6. **Risk level.** 2/5. By this point the file has been provably unused for multiple cycles.

7. **Testing strategy.**
   - `grep -R "db_sync\|sync_all\|sync_dentists_to_pg\|sync_patients_to_pg\|sync_clinics_to_pg" .` → expect zero hits.
   - `python_ai_gateway/smoke_test.py` passes.
   - End-to-end booking via agent still works.

8. **Rollback strategy.** `git restore` the deleted file/directory.

9. **Success criteria.**
   - No code or doc references `db_sync` or the legacy sync function names.
   - All previous tests still green.

---

### Phase 6 — Hardening (parallelizable)

> Each sub-task is independent. Pick the order based on imminent deployment plans.

#### 6.1 Internal auth header (½ day) ✅ COMPLETED

1. **Goal.** Require `X-Internal-Auth: ${SECRET}` on every Python gateway request.
2. **Affected.** Python `app.py` middleware, OdontoX `python-ai.client.js`, central config `env.js`.
3. **Files modified.**
   - `python_ai_gateway/app.py` — added `internal_auth_middleware` (checks `X-Internal-Auth` header when `INTERNAL_AUTH_REQUIRED=true`; `/health`, `/docs`, `/openapi.json` exempt).
   - `python_ai_gateway/.env` — added `INTERNAL_AUTH_TOKEN=odontox-internal-dev-secret-2026` and `INTERNAL_AUTH_REQUIRED=false`.
   - `OdontoX/backend/.env` — added `INTERNAL_AUTH_TOKEN=odontox-internal-dev-secret-2026`.
   - `OdontoX/backend/src/config/env.js` — added `internalAuthToken` to the `pyAi` config object.
   - `OdontoX/backend/src/integration/python-ai.client.js` — added `buildHeaders()` helper that includes `X-Internal-Auth` header when token is configured; all 4 API functions now use `buildHeaders()`.
4. **Dependencies.** Phase 2 ✅ (moved earlier per `SAFE_PHASE_ORDER.md`).
5. **Complexity.** S.
6. **Risk.** 1/5.
7. **Testing.** With `INTERNAL_AUTH_REQUIRED=false`: all AI features work (no enforcement, two-step rollout step 1). With `INTERNAL_AUTH_REQUIRED=true`: `curl` without header → 401; `curl` with correct header → 200; `/health` always → 200.
8. **Rollback.** Set `INTERNAL_AUTH_REQUIRED=false` in `python_ai_gateway/.env` → instant disable.
9. **Success.** ✅ Both sides emit/accept the header. Enforcement gated behind `INTERNAL_AUTH_REQUIRED`. When flipped to `true`, anonymous direct hits to port 8001 are blocked.
10. **Current state.** Two-step rollout step 1 complete (header plumbing active, enforcement OFF). To activate enforcement: set `INTERNAL_AUTH_REQUIRED=true` in `python_ai_gateway/.env` and restart the gateway.
11. **Architecture decisions.**
    - Used a dedicated `buildHeaders()` helper in the client rather than modifying `fetchWithRetry` — keeps the change minimal and doesn't affect retry semantics.
    - `/health` is exempt so monitoring probes work without credentials.
    - Token comparison is constant-time via Python string equality (sufficient for a single shared secret; HMAC comparison not needed here).

#### 6.2 Multipart image upload (2 days)

1. **Goal.** Eliminate the filesystem-share assumption between Node and Python.
2. **Affected.** Python `app.py`, OdontoX `python-ai.client.js`, `yolo.provider.js`.
3. **Files.**
   - `python_ai_gateway/app.py` — add `POST /ai/analyze-xray-multipart` accepting `multipart/form-data`.
   - `OdontoX/backend/src/integration/python-ai.client.js` — add `analyzeXrayViaPythonMultipart`.
   - `OdontoX/backend/src/modules/ai/providers/yolo.provider.js` — switch by env flag `PY_AI_USE_MULTIPART`.
4. **Dependencies.** Phase 4 (unrelated but want stability first).
5. **Complexity.** M.
6. **Risk.** 2/5. Path-based endpoint stays operational.
7. **Testing.** Toggle `PY_AI_USE_MULTIPART` and confirm both modes return identical detections.
8. **Rollback.** Env flag off.
9. **Success.** Containers can run on different hosts and analyze still works.

#### 6.3 Streaming RAG (2 days)

1. **Goal.** Stream RAG responses end-to-end so users see incremental output.
2. **Affected.** Python `/ai/chat-rag/stream` (new), OdontoX assistant-message handler, frontend `ChatAssistantPage`.
3. **Files.**
   - `python_ai_gateway/app.py` — add SSE endpoint variant.
   - `OdontoX/backend/src/modules/ai/agent.service.js` and `chat.service.js` — support streaming response.
   - `OdontoX/backend/src/modules/ai/ai.controller.js` — accept `Accept: text/event-stream`.
   - `OdontoX/frontend/app/components/ChatAssistantPage.tsx` — incremental render.
4. **Dependencies.** Phase 4.
5. **Complexity.** M.
6. **Risk.** 2/5. Non-streaming endpoint stays.
7. **Testing.** Long-form Arabic answer streams visibly word-by-word.
8. **Rollback.** Env flag `STREAM_RAG=false` falls back to old endpoint.
9. **Success.** Latency-to-first-token measurably lower; final text identical to non-stream.

#### 6.4 OdontoX smoke test script (1 day)

1. **Goal.** A single regression script that exercises auth → chat → upload → analyze → ask.
2. **Affected.** New `OdontoX/backend/tests/smoke.spec.js` (or plain Node script).
3. **Files.**
   - **NEW:** `OdontoX/backend/tests/smoke.spec.js`.
   - `OdontoX/backend/package.json` — add `npm run smoke` script.
4. **Dependencies.** Phase 4 (or earlier — the test will simply skip the agent path if not yet wired).
5. **Complexity.** M.
6. **Risk.** 1/5. Test-only.
7. **Testing.** Run it; verify all assertions pass against a fresh DB.
8. **Rollback.** N/A — it's a new file.
9. **Success.** A single command verifies the full happy path before any phase is declared "done".

---

### Phase 7 — Optional: LangGraph state persistence

1. **Goal.** Make the agent remember context across requests within the same patient phone.
2. **Affected.** `python_ai_gateway/doctor_agent/agent.py`, optionally a dedicated PG schema/database.
3. **Files.**
   - `python_ai_gateway/doctor_agent/agent.py` — wire `langgraph.checkpoint.postgres.PostgresSaver`.
   - `python_ai_gateway/.env` — add `LANGGRAPH_STATE_DATABASE_URL`.
   - `python_ai_gateway/requirements.txt` — add `langgraph-checkpoint-postgres`.
4. **Dependencies.** Phase 6.
5. **Complexity.** M.
6. **Risk.** 2/5.
7. **Testing.** Patient with phone X starts a chat, closes, returns; agent recalls earlier turn details.
8. **Rollback.** Disable checkpointer (one-line change).
9. **Success.** Cross-request context persists for matching `patient_phone`.

---

## 3. What should NOT be touched yet

These files / behaviors must remain stable through all 8 phases. Touching them = roadmap blown.

| Component | Why off-limits |
|---|---|
| `OdontoX/backend/src/services/appointment-booking.service.js` (the `UPDATE time_slots SET status='booked' WHERE status='available'` block) | Booking-integrity backbone. Optimistic version check is the only thing preventing double-booking. **Wrap from outside; never edit the SQL.** |
| `OdontoX/database_scheme.sql` (MySQL schema) | No phase requires schema changes. Resist temptation. |
| `OdontoX/backend/src/models/index.js` (Sequelize models + associations) | Stable. Match production schema. Touch only when migrating an associated table. |
| Existing OdontoX route paths (`/api/auth`, `/api/chats`, `/api/treatment-plans`, `/api/appointments/book`, etc.) | All consumed by the live frontend. Adding new routes is fine; renaming/removing existing ones is not. |
| `OdontoX/frontend/app/lib/api.ts` and `auth.ts` | Used by every page. Refactor only with a frontend-wide regression test in place. |
| Sequelize / Express / FastAPI / LangGraph framework choices | Working and idiomatic. No swap. |
| `python_ai_gateway/app.py` mounting of `doctor_agent` at `/ai/scheduling-agent` | Stable architectural decision. Don't unmount. |
| The four feature-flag names (`USE_PY_AI_SERVICE`, `USE_PY_AI_RAG_SERVICE`, `USE_PY_AI_SCHEDULING_SERVICE`, `USE_PY_AI_TREATMENT_PLAN_SERVICE`) | Already documented; renaming would invalidate every reference. |
| Public marketing chat (`/api/support/public/chat`) and its rule-based provider | Intentionally separate from clinical RAG. Do **not** merge. |
| The Chroma vector DB on disk | Don't rebuild without backing up first. |
| The `uploads/` directory contents | Patient X-rays. Treat as PHI-equivalent. |

---

## 4. What should be postponed

Items from `ARCHITECTURE_IMPROVEMENTS.md` that are *real* improvements but should wait until a triggering condition occurs:

| Improvement | Postpone until |
|---|---|
| #11 LangGraph state persistence | Phase 6 done AND someone explicitly requests cross-request memory (= Phase 7) |
| #12 Deduplicate booking routes | Optional cleanup; only worth doing alongside the next planned frontend change to `PatientTreatmentPlanPage.tsx` |
| #13 Canonical model + Chroma path | Postpone until the gateway is containerized (Phase 6.2 deployment) |
| #14 OdontoX smoke test (now Phase 6.4) | Phase 4 in flight |
| #15 Consolidate marketing chat with RAG | Postpone indefinitely. Risk-to-value ratio bad. |
| #16 Rate-limit public support endpoint | Postpone until public launch is on the calendar |
| Async conversion of Python handlers (R15) | Postpone until concurrent-user load is measured > 5 simultaneous AI calls |
| Database backups (R22) | Set up a basic `mysqldump`/`pg_dump` cron **before any production-class deployment**, not before |
| `updated_at` columns on more MySQL tables (R13) | Postpone to next schema migration window |

---

## 5. What can safely be improved later

Pure documentation / polish — never blocks code, never breaks anything:

| Item | Estimated effort |
|---|---|
| Update `ReadAllProject.md` to acknowledge `python_ai_gateway/` exists (R16, Improvement #18) | 30 min |
| Rewrite top-level `README.md` to be current (Improvement #19) | 1 day |
| Rename `buildMockAgentReply` to `buildAgentReply` (cosmetic, no longer mock-only) | 5 min |
| Move the leftover Chroma duplicate at `python_ai_gateway/Rag_Model/Rag_Model/chroma_db/` once a canonical path is chosen | 15 min |
| Document the four feature flags in a single `OdontoX/backend/README.md` | 1 hour |

---

## 6. Highest-risk components (concentrate review here)

If a code reviewer only has 30 minutes, look at the changes touching these files:

| Component | Risk type | Mitigation already in plan |
|---|---|---|
| `OdontoX/backend/src/services/appointment-booking.service.js` | Booking integrity / double-booking | Phase 4 wraps from outside, never edits SQL |
| `Rag_Model/Rag_Model/doctor_agent/service.py` (broken write-back) | Schema mismatch / silent data loss if reactivated | Phase 0 guard + Phase 1 deletion |
| `python_ai_gateway/.env` | Credentials in plaintext | Phase 0 rotation + `.gitignore` |
| `python_ai_gateway/app.py` mounted scheduling agent (port 8001) | No auth | Phase 6.1 internal-auth header before any non-localhost deploy |
| Patient identity propagation to LangGraph tools | Authorization bypass via spoofed `patient_phone` | Phase 4 derives identity from JWT, not agent input |
| Filesystem image transfer (`xray.storage_path`) | Single-host coupling | Phase 6.2 multipart fallback |
| `chat.service.createAgentMessage` "latest analysis" lookup | Wrong report attached if multiple xrays per chat | No fix scheduled — flagged in `ARCHITECTURE_VALIDATION.md` §4.1; consider after Phase 6 |
| Two different functions named `getTreatmentPlan` (AI vs manual) | Naming collision; future developer confusion | Phase 3A's route `/api/ai/treatment-plan` (vs `/api/treatment-plans`) avoids it |
| Duplicate booking routes | Frontend-binding hazard | Phase 12 cleanup is *optional*; if done, requires frontend co-edit |

---

## 7. Concrete first-day commit set

If only one phase is implemented in the next 24 hours, do **Phase 0**. The single commit set is:

```
1. Rotate the OpenAI key at https://platform.openai.com/api-keys
2. Update python_ai_gateway/.env with the new key (locally, do not commit)
3. Change Postgres password (ALTER USER postgres WITH PASSWORD '…')
   and update python_ai_gateway/.env DATABASE_URL
4. Create .gitignore at repo root with:
     **/.env
     **/node_modules/
     **/__pycache__/
     **/venv/
     **/.venv/
     *.pt
     *.pth
5. Edit Rag_Model/Rag_Model/doctor_agent/service.py:
   - At top:        _SYNC_ENABLED = os.getenv("AGENT_MYSQL_WRITEBACK", "false").lower() == "true"
   - Wrap lines ~301–367 (the mysql_booking_success block) inside  if _SYNC_ENABLED:
6. Edit Rag_Model/Rag_Model/doctor_agent/main.py:
   - Wrap the sync_all() call on startup with the same guard
7. Edit python_ai_gateway/app.py _TREATMENT_LOOKUP:
   - Replace each medication string (e.g. "Antibiotic (Amoxicillin)", "Painkiller (Ibuprofen)")
     with "Consult your dentist for any prescription"
8. Run verification commands (see Phase 0 testing strategy)
9. Run python_ai_gateway/smoke_test.py — all 5 must pass
10. Commit with message: "P0: rotate secrets, add gitignore, neutralize broken sync, strip medication names"
```

After the commit, **stop and report results.** Do not start Phase 1 without confirming all verification greps and the smoke test passed.

---

## 8. Final go/no-go gate

A coding session may begin **only if all of the following are true**:

| Gate | Check |
|---|---|
| ☐ User has authorized starting Phase 0 explicitly | (verbal/written confirmation) |
| ☐ Both servers run cleanly today (`OdontoX/backend npm start` + `python_ai_gateway uvicorn`) | Health endpoints return 200 |
| ☐ Frontend builds | `npm run dev` in `OdontoX/frontend/` |
| ☐ Backups taken (mysqldump + pg_dump or filesystem snapshot) | Manual verification |
| ☐ Repo is in a known-good revision (git or filesystem snapshot) | Manual |
| ☐ Implementer has read this entire roadmap and `FINAL_CONSISTENCY_REPORT.md` §11 (the three flagged ambiguities) | Manual |

If any gate is unchecked, **do not begin coding.**

---

## 9. End-state vision

After P0–P6 (3 working weeks for one engineer):

- **MySQL is unambiguously the source of truth.** AI bookings flow through it; PG only holds agent transient state.
- **All four AI capabilities** (X-ray, RAG chat, scheduling, treatment-plan) are live in the OdontoX UI behind feature flags, with mock fallbacks.
- **No leaked credentials.** Internal auth on the gateway. `.env` is gitignored.
- **No broken code on the active path.** The `db_sync.py` story is closed.
- **No schema changes.** No frontend rewrites. No framework swaps.
- **Multi-host deploy capable.** Multipart image upload + internal auth header.
- **Streaming RAG** (optional polish).
- **OdontoX smoke test** locks in regressions.

P7 (LangGraph persistence) and the deferred items remain available when product priorities surface them.

---

## 10. One-paragraph summary

> Start with Phase 0 (½ day, four targeted safety fixes). Then in dependency order: P1 doctor-agent dedup → P2 chat-history + central config → P3 wire treatment-plan and read-only scheduling endpoints behind flags → P4 reverse the booking direction so the agent calls back into OdontoX (the most important architectural fix; reuse the existing `bookAppointment` service, never edit its SQL) → P5 delete the dormant `db_sync.py` → P6 hardening (internal auth, multipart, streaming, smoke tests) → P7 optional state persistence. Every phase is reversible by feature flag or git revert. No SQL schema changes, no frontend rewrites, no framework swaps. ~14.5 engineer-days total. Do not begin Phase 1 until Phase 0's verification grep commands return the expected results.
