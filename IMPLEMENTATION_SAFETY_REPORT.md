# Implementation Safety Report

> **Scope.** A pre-implementation engineering safety review of `FINAL_IMPLEMENTATION_ROADMAP.md`, `SAFE_INTEGRATION_PLAN.md`, `CRITICAL_RISKS.md`, and `IMPLEMENTATION_READINESS.md`.
>
> **Stance.** Honest self-critique of my own plan. I called my own conclusions into question and re-verified against code where appropriate. Only real risks are listed. Stylistic complaints are excluded.
>
> **Severity legend.**
> - 🔴 **Blocker** — must be addressed before the phase ships.
> - 🟠 **High** — significantly increases the chance of an incident; address in-phase.
> - 🟡 **Moderate** — worth a small mitigation; not a stop-ship.
> - 🟢 **Minor** — note for the implementer; no plan change required.

---

## 0. Executive verdict

| Question | Answer |
|---|---|
| Is the roadmap broadly safe? | **Yes**, with the modifications listed in §10 and `SAFE_PHASE_ORDER.md`. |
| Are there any blockers? | **3** — see §1.4 (P3B sub-app exposure), §1.5 (P4 slot find-or-create), §1.5 (P4 patient-identity propagation). |
| Are rollback paths real? | Yes for P0–P2, P5–P7. Partial for P3 and P4 — see §8. |
| Is the phase order optimal? | Mostly. Three reorderings recommended in `SAFE_PHASE_ORDER.md`. |
| Is anything over-engineered? | Two minor items (§7). The plan is leaner than typical. |

> **Bottom line.** Three blocking issues prevent shipping P3B and P4 as currently described. Each has a concrete safer alternative. Total fix effort is ~½ day of plan revision plus ~1 day of design work — no new code yet.

---

## 1. Per-phase safety analysis

### 1.1 Phase 0 — Safety baseline

**Overall: 🟢 Safe.**

Concerns:

#### 1.1.1 🟡 Secret rotation timing
- **Why risky.** Rotating the OpenAI key while in-flight `/ai/chat-rag` requests are streaming will cause those streams to error mid-response. Same for Postgres password mid-transaction.
- **Safer alternative.** Stop both Python gateway and OdontoX backend before rotating. Update `.env` files. Restart both. Then run smoke test.
- **Mitigation.** Add to Phase 0 step order: (1) stop both servers, (2) rotate key + password, (3) update env files, (4) start servers, (5) verify.
- **Rollback.** Old key is still valid for 5 minutes after revocation on OpenAI's side; if rollback is critical, just revert the `.env` and rotate again later. Postgres rollback: re-run the `ALTER USER` with the prior password.

#### 1.1.2 🟢 Defense-in-depth guard wasted by Phase 1
- **Why risky.** Phase 0 step 4 adds `_SYNC_ENABLED` to `Rag_Model/Rag_Model/doctor_agent/service.py`, but Phase 1 deletes that whole directory. The guard work is partially throwaway.
- **Safer alternative.** Keep the guard exactly as-is. The guard provides protection for the time window between Phase 0 and Phase 1 (which can be hours, days, or weeks depending on user availability for confirmation).
- **Mitigation.** Plan already correct; this is a known cost.
- **Rollback.** N/A.

#### 1.1.3 🟢 `.gitignore` only protects future commits
- **Why risky.** If the repo is ever initialized with `git init` *after* `.env` files exist, they will already be tracked. `.gitignore` does not retroactively untrack files.
- **Safer alternative.** Before any future `git init`, run: `find . -name ".env" -not -path "*/node_modules/*" -not -path "*/.venv/*"` to enumerate. After init, run `git rm --cached <each .env>` before the first commit.
- **Mitigation.** Document this in Phase 0 verification.
- **Rollback.** Re-init the repo if needed; trivial since no commits have been made.

---

### 1.2 Phase 1 — Eliminate duplicated `doctor_agent`

**Overall: 🟢 Safe with mitigations.**

#### 1.2.1 🟡 Hidden import dependencies in Rag_Model siblings
- **Why risky.** The plan greps for `from doctor_agent.*` to verify safety before deletion. But it does not check whether `Rag_Model/Rag_Model/chatbot_app.py`, `rag_console.py`, or `build_database.py` import from `doctor_agent`. If any do, deletion breaks them.
- **Verified by grep.** I searched `Rag_Model/Rag_Model/*.py` for `from doctor_agent` — the only matches are inside `doctor_agent/` itself (`agent.py`, `db.py`, `main.py`, `models.py`, `seed_demo_data.py`, `service.py`). The siblings (`chatbot_app.py`, `rag_console.py`, `build_database.py`) do **not** import from `doctor_agent`. Deletion is safe in this regard.
- **Safer alternative.** Add this to Phase 1 verification: `grep -R "from doctor_agent\|import doctor_agent" Rag_Model/Rag_Model/*.py` → expect 0 hits before deletion.
- **Mitigation.** As above. Already verified safe today.
- **Rollback.** `git restore Rag_Model/Rag_Model/doctor_agent/`.

#### 1.2.2 🟡 `python_ai_gateway/Rag_Model/...` may shadow the canonical Chroma path
- **Why risky.** There is a Chroma duplicate at `python_ai_gateway/Rag_Model/Rag_Model/chroma_db/`. After Phase 1 deletes `Rag_Model/Rag_Model/doctor_agent/`, the gateway's `CHROMA_DIR=./Rag_Model/Rag_Model/chroma_db` resolves relative to its CWD — it could pick the wrong copy.
- **Safer alternative.** Pre-Phase-1 step: confirm where the gateway's CWD is at runtime. Either (a) make the path absolute in `.env`, or (b) delete the duplicate at `python_ai_gateway/Rag_Model/...` *before* Phase 1, ensuring only one Chroma DB exists.
- **Mitigation.** Add a pre-Phase-1 verification: `python -c "from chromadb import PersistentClient; print(PersistentClient(path='./Rag_Model/Rag_Model/chroma_db').list_collections())"` from the gateway's working directory; confirm it returns the expected collection.
- **Rollback.** Restore the deleted Chroma dir from backup; reload the embedding index if needed.

---

### 1.3 Phase 2 — Free wins (centralized config + chat_history)

**Overall: 🟢 Safe.**

#### 1.3.1 🟡 Chat-history token explosion
- **Why risky.** The plan slices "last 16 text messages". With long X-ray analysis text (which is also stored in the message thread as JSON-rendered chat messages), 16 messages × verbose content can exceed the OpenAI context window for `gpt-4o-mini`.
- **Safer alternative.** Cap by character count, not message count. Use ~12000 characters total (≈ 3000 tokens) as a window. Or match the Python side's `MAX_HISTORY_TURNS=8` (= 16 messages of user+assistant, but trim to text only).
- **Mitigation.** In `chat.service.createAgentMessage`, before passing history: filter to `type === "text"` only, then cap by total length.
- **Rollback.** Revert `chat.service.js`. Mock fallback unchanged.

#### 1.3.2 🟢 Sensitive content in history sent to OpenAI
- **Why risky.** Chat messages may contain X-ray finding text that could be considered PHI. Sending more of it (history vs single turn) is a quantitative escalation, not a qualitative one — the existing X-ray context already sends similar data.
- **Safer alternative.** No code-level change needed. Reaffirm in `python_ai_gateway/.env.example` that the OpenAI account terms must be reviewed for clinical-data acceptance, and that no real patient identifiers (names, phone, IDs) should appear in message text. The current data flow already strips identifiers in `format_xray_context`.
- **Mitigation.** Documentation only. Re-verify before adding any new data fields to chat messages.
- **Rollback.** N/A.

#### 1.3.3 🟢 Default-flag-mismatch between `.env` and `.env.example`
- **Why risky.** A new dev cloning the repo and copying `.env.example` to `.env` will get all four `USE_PY_AI_*` flags as `false` (mock everywhere). This is a feature, not a bug — but Phase 2's centralized config must preserve this default.
- **Safer alternative.** In `config/env.js`, default to `false` when env var is unset/blank — the existing pattern already does this.
- **Mitigation.** Verify with a unit test: `delete process.env.USE_PY_AI_SERVICE; require('./config/env').pyAi.use.yolo === false`.
- **Rollback.** Revert `config/env.js`.

---

### 1.4 Phase 3 — Wire scheduling and treatment-plan endpoints

#### Phase 3A: Treatment-plan endpoint ✅ COMPLETED

**Overall: 🟢 Safe. All mitigations applied.**

##### 1.4.1 ~~🟡~~ 🟢 Authorization scope — RESOLVED
- **Resolution.** `generateTreatmentPlanHandler` in `ai.controller.js` calls `getAiRunDetections({ runId, userId: req.user.id })` which enforces patient ownership of the AI run. If the user does not own the run, the function throws (access denied). Implemented as designed.

##### 1.4.2 ~~🟢~~ 🟢 Function name collision — RESOLVED
- **Resolution.** AI provider function renamed to `getAiTreatmentPlanSuggestion` in `treatment-plan.provider.js`. Single consumer: `generateTreatmentPlanHandler`. No collision risk with `modules/treatment-plans/` exports.

#### Phase 3B: Scheduling chat (read-only)

**Overall: 🔴 BLOCKER as currently specified.**

##### 1.4.3 🔴 Mounted sub-app exposes far more than the agent chat
- **Why risky.** `python_ai_gateway/app.py:644` does `app.mount("/ai/scheduling-agent", doctor_agent_app)`. The sub-app exposes **eleven** endpoints, not just `/api/agent/chat`:
  - `GET /` (UI)
  - `GET /health`
  - `GET /api/doctors` (list)
  - `GET /api/clinics` (list)
  - `GET /api/clinics/{id}/doctors`
  - `GET /api/doctors/{id}` (profile)
  - `GET /api/doctors/{id}/availability`
  - **`POST /api/bookings`** ← directly creates a PG booking, no auth
  - `GET /api/patients/by-phone/{phone}/bookings` ← discloses appointments by phone, no auth
  - **`POST /api/doctors/{id}/schedule`** ← anyone can edit a doctor's weekly schedule, no auth
  - `POST /api/agent/chat` ← the only one Phase 3B intends to expose
  
  Phase 3B's safeguard (removing `create_appointment` from the agent's tool list) is **at the LangGraph layer**. The HTTP layer is wide open. Any process that can reach `127.0.0.1:8001` — including any other developer on the box, any local service compromised by malware, any port-bound test fixture — can hit `POST /ai/scheduling-agent/api/bookings` with `curl` and create or modify bookings/schedules in PG.
  
  **Verified by grep:** all 11 endpoints exist in `python_ai_gateway/doctor_agent/main.py`. Confirmed.

- **Safer alternative.** Three options, in order of preference:
  - **Option A (preferred): proxy a single sub-route only.** OdontoX's new `/api/ai/scheduling/chat` does NOT use the existing mount. Instead, call `POST http://127.0.0.1:8001/ai/scheduling-agent/api/agent/chat` directly from `schedulingChatViaPython`. The other 10 endpoints stay reachable in localhost only. Move Phase 6.1 (internal-auth header) to before Phase 3B so even local-only access is gated.
  - **Option B: unmount the sub-app and re-export only the agent chat.** Modify `python_ai_gateway/app.py` to NOT mount the sub-app; instead, import `run_agent_chat` directly and expose a single `/ai/scheduling-agent/chat` endpoint at the parent. Drop the other 10 endpoints from the gateway's surface. They remain runnable in development by running the sub-app as a separate process if needed.
  - **Option C: gate the sub-app with parent middleware.** Add an internal-auth middleware to the parent app *before* mounting. This works because Starlette middleware on the parent applies to mounted apps. Less surgical than B but lower-effort.

- **Mitigation.** Choose Option A or B. Move Phase 6.1 (internal-auth) to be a prerequisite of Phase 3B, not a post-Phase-4 hardening step. See `SAFE_PHASE_ORDER.md`.

- **Rollback.** If exposed, set `USE_PY_AI_SCHEDULING_SERVICE=false` on OdontoX side. But this only stops *OdontoX* from proxying — the direct port-8001 path remains. So flag-toggle alone is **not** an effective rollback for this risk. The right rollback is to bind the gateway to `127.0.0.1` (already done in dev) and ensure no port-publishing in Docker/cloud setups until Phase 6.1 ships.

##### 1.4.4 🟠 Tool-list change cached per process
- **Why risky.** `python_ai_gateway/doctor_agent/agent.py` uses a module-level `_AGENT = None` cache. Once `create_react_agent(...)` is called, the agent is built with whichever tool list was decided then. Toggling `BOOKING_VIA_AGENT_ENABLED` at runtime has no effect until process restart.
- **Safer alternative.** Either (a) remove the cache (`get_agent_executor` rebuilds each call — small overhead but ms-scale), or (b) explicitly document that the flag is read-once-at-startup and require a restart to change it.
- **Mitigation.** Pick (b) for simplicity. Add a comment in `agent.py` next to the flag check, and an entry in `DEPLOYMENT.md` listing it as a "restart required" flag.
- **Rollback.** N/A — this is a behavior clarification, not a code path.

##### 1.4.5 🟡 Phase 3B reads from PG demo data
- **Why risky.** Without Phase 4's MySQL read-through, the agent's `find_doctors`, `doctor_profile`, etc. read from PG `doctors`/`clinics` (demo seed). Real OdontoX dentists are invisible to the agent. The user experience is: "agent says my dentist doesn't exist".
- **Safer alternative.** Defer Phase 3B until *after* Phase 4 (or at least Phase 4b — MySQL read-through). The original plan puts Phase 3B before Phase 4 because Phase 4 depends on Phase 3B's plumbing. The safer ordering is: (a) Phase 3A treatment-plan first, (b) Phase 4a internal-bookings endpoint, (c) Phase 4b MySQL read-through, (d) Phase 3B scheduling chat (now reads real data), (e) Phase 4c reverse booking.
- **Mitigation.** Reorder per `SAFE_PHASE_ORDER.md`.
- **Rollback.** Disable flag on OdontoX side.

---

### 1.5 Phase 4 — Reverse booking direction

**Overall: 🔴 BLOCKER on two specific design points.**

#### 1.5.1 ~~🔴~~ 🟢 "Find or create" slot ambiguity — RESOLVED
- **Resolution.** P4a implemented with strict find-only logic. `internal.service.js:findAvailableSlot()` queries `TimeSlot.findOne({ where: { dentist_id, slot_date, start_time, status: 'available', type: 'appointment' } })`. No `create()` or `INSERT` calls exist in the internal module. If no matching available slot is found, endpoint returns 404 with message "No available slot matches the requested time."
- **Verified:** `grep -E "create|CREATE|insert|INSERT" internal.service.js` → 0 hits.

#### 1.5.2 ~~🔴~~ 🟢 Patient-identity propagation — RESOLVED
- **Resolution.** P4a implemented the HMAC-token approach. `src/utils/hmac-token.js` provides:
  - `createBookingGrantToken({ patientUserId })` — HMAC-SHA256 signed, base64url-encoded, 5-min TTL, includes random nonce.
  - `verifyBookingGrantToken(token)` — timing-safe comparison, expiry check, returns `{ patientUserId }` or `null`.
  - The internal endpoint extracts `patientUserId` exclusively from the verified HMAC token — ignores any agent-provided identity.
- **Verified:** Token creation/verification/tampering/expiry tests all pass.

#### 1.5.3 🟠 PG write after MySQL write is unnecessary complexity
- **Why risky.** The plan still writes to PG after a successful MySQL booking ("write to PostgreSQL as transient state/log"). But the agent's read-side now uses MySQL read-through (Phase 4 step 3). So nothing actually reads from PG `appointments` anymore. The PG write is dead weight that adds:
  - A second failure mode (PG down → tentative booking → confusing state).
  - Extra schema maintenance (PG `appointments` table).
  - Cognitive complexity for whoever debugs the booking flow.

- **Safer alternative.** **Skip the PG write entirely.** Once Phase 4 is in place:
  - Agent's `create_appointment` tool calls `/api/internal/ai-bookings`.
  - On success, agent says "booked" and moves on.
  - Future "what are my appointments?" queries hit MySQL via read-through.
  - PG `appointments` table is left empty (not dropped, per `SAFE_INTEGRATION_PLAN.md` Phase 5).

- **Mitigation.** Update Phase 4 step 2 to not write to PG. Reduces complexity.

- **Rollback.** Same as Phase 4.

#### 1.5.4 🟠 Read-through cache TTL invalidation
- **Why risky.** 60-second TTL means: dentist creates a new slot in OdontoX, agent's cache returns "no slot available" for up to 60 seconds. Inversely: dentist cancels a slot, agent's cache might offer it for 60 seconds.
- **Safer alternative.** TTL is acceptable for `find_doctors` and `doctor_profile` (these change rarely). For `doctor_availability` (which is the booking-critical query), TTL should be much shorter — 5–10 seconds — or **bypassed for the moments-before-booking query**. Concretely: `doctor_availability` cache hit is fine when the user is browsing options; but immediately before `create_appointment`, the agent should refetch with `force_fresh=true` to confirm the slot is still available. The atomic `UPDATE` in `bookAppointment` is the final defense against race; the fresh fetch is a UX defense against "the agent confidently said available, but the booking failed".
- **Mitigation.** In the read-through helper, expose a `bypass_cache=True` parameter; `create_appointment` calls `doctor_availability(..., bypass_cache=True)` immediately before the internal-bookings POST.
- **Rollback.** Disable cache (set TTL to 0).

#### 1.5.5 🟡 Phase 4 lumps three architectural changes
- **Why risky.** Phase 4 currently bundles: (a) new internal endpoint, (b) MySQL read-through, (c) reversed write direction. If any of the three has a bug, the rollback flag affects all three. Fine-grained rollback isn't possible.
- **Safer alternative.** Split into Phase 4a / 4b / 4c — see `SAFE_PHASE_ORDER.md`. Each sub-phase is independently testable, independently flag-controllable, and independently revertable.
- **Mitigation.** Reorganize per `SAFE_PHASE_ORDER.md`.
- **Rollback.** Per-sub-phase flags (`BOOKING_VIA_AGENT_ENABLED`, `AGENT_USE_MYSQL_READTHROUGH`).

---

### 1.6 Phase 5 — Decommission `db_sync`

**Overall: 🟢 Safe.**

#### 1.6.1 🟢 Backup retention
- **Why risky.** Plan deletes `db_sync.py` after Phase 4 stable. If a later phase needs to re-derive what the sync logic was supposed to do, the backup helps.
- **Safer alternative.** Keep the `.bak` file in `python_ai_gateway/doctor_agent/_legacy_db_sync.py.bak` (created in Phase 1) for at least 6 months / through Phase 7. Add a comment header explaining it's reference-only and not imported anywhere.
- **Mitigation.** Above.
- **Rollback.** `git restore`.

---

### 1.7 Phase 6 — Hardening

#### 1.7.1 ~~🟢~~ 🟢 Internal auth header on parent app — does it cover the mounted sub-app? — RESOLVED
- **Resolution.** Phase 6.1 implemented. `internal_auth_middleware` added to parent `app.py`. Middleware applies to all routes including the mounted `doctor_agent_app` (confirmed: Starlette parent `@app.middleware("http")` wraps entire ASGI app).
- **Verification pending:** When `INTERNAL_AUTH_REQUIRED=true`, test `curl -H "X-Internal-Auth: wrong" http://127.0.0.1:8001/ai/scheduling-agent/api/bookings` → should return 401.
- **Rollback.** Set `INTERNAL_AUTH_REQUIRED=false` in env to bypass.

#### 1.7.2 🟢 Streaming RAG behind some proxies
- **Why risky.** SSE is buffered or stripped by some reverse proxies (nginx, Cloudflare with default config). If the team eventually deploys behind such a proxy, streaming will silently fall back to "all-at-once after a long wait".
- **Safer alternative.** Document SSE proxy requirements in `DEPLOYMENT.md` (nginx: `proxy_buffering off`; Cloudflare: not on free plan). Keep the non-streaming endpoint as fallback (already in plan).
- **Mitigation.** Document only.
- **Rollback.** `STREAM_RAG=false`.

#### 1.7.3 🟡 Multipart upload should not leak storage_path
- **Why risky.** When Phase 6.2 adds multipart, the gateway will receive image bytes. It must NOT store them on disk under `uploads/` or anywhere persistent. If it does, OdontoX and gateway start writing to overlapping paths and PHI duplication grows uncontrolled.
- **Safer alternative.** Stream the multipart upload directly to a YOLO-readable buffer (PIL `Image.open(io.BytesIO(...))`). Do not write to disk on the Python side.
- **Mitigation.** Phase 6.2 implementation note: "Python-side buffer only, never persist".
- **Rollback.** `PY_AI_USE_MULTIPART=false`.

---

### 1.8 Phase 7 — Optional state persistence

**Overall: 🟢 Safe.**

#### 1.8.1 🟢 Checkpoint table grows unbounded
- **Why risky.** `langgraph-checkpoint-postgres` keeps every snapshot. Over months, the table balloons.
- **Safer alternative.** Add a periodic cleanup job: drop checkpoints older than N days. Or use the library's built-in retention if available.
- **Mitigation.** Document this. Not a stop-ship.
- **Rollback.** Disable checkpointer.

---

## 2. Hidden coupling risks

| Risk | Where | Severity |
|---|---|---|
| Mounted sub-app exposes 11 endpoints, not 1 | `python_ai_gateway/app.py:644` | 🔴 (covered in §1.4.3) |
| `_AGENT` cache freezes tool list at first invocation | `python_ai_gateway/doctor_agent/agent.py:33,131` | 🟠 (covered in §1.4.4) |
| `chat.service.createAgentMessage` "latest analysis report" attaches by `xray_id` only | `OdontoX/backend/src/modules/chats/chat.service.js:362-381` | 🟡 (already noted in `ARCHITECTURE_VALIDATION.md` §4.1) |
| `messages.content` is JSON in MySQL — schema-less | `OdontoX/backend/src/modules/messages/message.store.js` | 🟢 (intentional design) |
| Two routes call same `bookAppointment` service | `routes/appointment-booking.routes.js` and `modules/appointments/appointment.routes.js` | 🟢 (Improvement #12, optional) |
| Frontend uses `/appointments/book` exclusively | `PatientTreatmentPlanPage.tsx:462` | 🟢 (binding noted) |
| `getTreatmentPlan` exists in 2 places | AI provider + `treatment-plans` module | 🟡 (covered in §1.4.2) |
| OdontoX `cors()` allows all origins | `OdontoX/backend/src/app.js:9` | 🟠 (covered in §3.4) |
| Sub-app `CORSMiddleware` allows `*` | `doctor_agent/main.py:30` | 🟠 (covered in §3.4) |
| Filesystem-shared image transfer | `python_ai_gateway/app.py:104-108` | 🟡 (covered in `CRITICAL_RISKS.md` R8) |

---

## 3. API break risks

| Surface | What could break | Mitigation in plan? |
|---|---|---|
| `POST /api/chats/:id/analyze-xray` (frontend ChatAssistantPage) | Phase 6.2 multipart change accidentally renames or removes existing path-based endpoint | ✅ Plan keeps both endpoints |
| `POST /api/appointments/book` (frontend PatientTreatmentPlanPage) | Improvement #12 deletes this route in favor of `POST /api/appointments` | ⚠️ Plan correctly marks #12 "Optional. Verify with grep first" |
| `POST /api/chats/:id/assistant-message` | Phase 6.3 streaming change breaks JSON-only clients | ✅ Plan adds new `/stream` variant; old endpoint stays |
| `POST /ai/analyze-xray` (Python gateway) | Phase 6.1 internal-auth header rejects all callers without it | 🟠 Need to verify all gateway callers are updated atomically with the header rollout — see §3.1 |
| `POST /ai/chat-rag` (Python gateway) | Same as above | 🟠 Same |
| OdontoX login / session JWT | None planned to change | ✅ |

### 3.1 ~~🟠~~ 🟢 Atomic rollout of Phase 6.1 — RESOLVED
- **Resolution.** Two-step deploy executed as planned. Step 1 complete: both sides emit/accept the header with `INTERNAL_AUTH_REQUIRED=false` (no enforcement). Step 2 (flip to `true`) can be done at any time — a single env var change + gateway restart.
- **Rollback.** `INTERNAL_AUTH_REQUIRED=false`.

### 3.2 🟠 OdontoX CORS is permissive
- **Why risky.** `app.use(cors())` allows all origins, all methods, all headers. In any production-class deployment, an attacker on a different domain could make the user's browser issue authenticated requests with credentials.
- **Safer alternative.** Configure CORS allowlist in production. For now, document this as a deployment-time hardening step.
- **Mitigation.** Add to `DEPLOYMENT.md` whenever it's written.
- **Rollback.** Revert to `app.use(cors())`.

---

## 4. Database consistency risks

| Risk | Severity | Phase that fixes |
|---|---|---|
| Broken MySQL write-back (`appointment_date`/`start_time`/`end_time`/`notes` on a slot-based table) | 🔴 (resolved by P0 guard + P1 deletion + P4 reversal) | P0/P1/P4 |
| Cross-DB ID space collision (PG autoincrement vs MySQL user_id) | 🟠 (resolved by P4 read-through, P5 decommission) | P4/P5 |
| Two divergent booking domain models | 🟡 (P5 freezes PG model as unused) | P5 |
| **NEW: Slot ad-hoc creation overbooking** | 🔴 (covered in §1.5.1) | P4 with the corrected design |
| **NEW: Patient-identity spoofing via agent input** | 🔴 (covered in §1.5.2) | P4 with HMAC token |
| Read-through cache staleness for `doctor_availability` | 🟠 (covered in §1.5.4) | P4 with cache bypass |
| Phantom PG-only booking (PG insert succeeded, MySQL didn't) | 🟠 (covered in §1.5.3 — eliminated by skipping PG write) | P4 with simplified design |
| `time_slots.version` race | 🟢 (already handled by atomic UPDATE) | n/a |

---

## 5. Dangerous refactors

The roadmap is **lean on refactors**. Items called out:

| Refactor | Risk | Verdict |
|---|---|---|
| Phase 2 — centralized `config/env.js` (5+ files modified) | 🟡 | Acceptable; pure read-side change |
| Phase 4 — replacing PG queries with MySQL read-through (4 LangGraph tools) | 🟠 | Acceptable; tool-level change. **Safer if split into Phase 4b**. |
| Phase 6.2 — adding multipart endpoint while keeping path-based | 🟢 | Dual-path is the right pattern |
| Phase 6.3 — streaming RAG (touches Node + Python + frontend) | 🟠 | Acceptable; gated by flag |

**No rewrites of working systems are proposed.** The plan respects PROJECT_RULES throughout.

---

## 6. Unnecessary complexity

Identified two items where the plan adds more than needed:

### 6.1 🟡 Phase 4 PG write after MySQL success
- See §1.5.3. Skipping the PG write entirely simplifies the booking flow without losing any capability (since the read side already uses MySQL read-through).

### 6.2 🟢 Phase 4 lumping three changes
- See §1.5.5. Splitting into 4a / 4b / 4c reduces blast radius.

That's it. The plan is otherwise well-scoped — no over-engineering, no premature abstractions.

---

## 7. Rollback safety verification

Per-phase rollback assessment:

| Phase | Rollback type | Reversible? | Time-to-revert |
|---|---|---|---|
| P0 | Revert files + revert key/password rotation log | ✅ Full | < 5 min |
| P1 | `git restore` | ✅ Full | < 1 min |
| P2 | Revert files | ✅ Full | < 1 min |
| P3A | `USE_PY_AI_TREATMENT_PLAN_SERVICE=false` | ✅ Full (SHIPPED) | < 10 sec (env reload) |
| P3B (current spec) | `USE_PY_AI_SCHEDULING_SERVICE=false` | ⚠️ Partial — flag stops OdontoX proxy but **direct port-8001 access remains open** (§1.4.3) | < 10 sec for proxy, but the underlying surface is unchanged |
| P3B (after fix) | Same flag + Option A unchanged sub-app coverage | ✅ Full | < 10 sec |
| P4 (current spec) | `BOOKING_VIA_AGENT_ENABLED=false` | ⚠️ Partial — phantom PG bookings from in-flight transactions persist; identity-spoofing exposure during operation | < 10 sec for new bookings, but recovering historical state may need manual cleanup |
| P4 (after fix) | Same flag, simplified design (no PG write, HMAC token) | ✅ Full | < 10 sec |
| P5 | `git restore` | ✅ Full | < 1 min |
| P6.1 | `INTERNAL_AUTH_REQUIRED=false` | ✅ Full (SHIPPED — step 1 active) | < 10 sec |
| P6.2 | `PY_AI_USE_MULTIPART=false` | ✅ Full | < 10 sec |
| P6.3 | `STREAM_RAG=false` | ✅ Full | < 10 sec |
| P6.4 | N/A (test only) | ✅ N/A | n/a |
| P7 | Disable checkpointer | ✅ Full | < 10 sec |

**Rollback gaps:**
- 🔴 Phase 3B as currently spec'd has a partial-rollback gap (sub-app surface). Fix per §1.4.3.
- 🟠 Phase 4 as currently spec'd can leave inconsistent state if the rollback happens mid-flight. Fix per §1.5.

After the fixes, **all phases are fully reversible by either an env flag or `git restore`.**

---

## 8. Cross-phase risks

### 8.1 🟡 Phase 0 + Phase 1 ordering
- The `_SYNC_ENABLED` guard added in P0 is wasted by P1 deletion. This is intentional defense-in-depth — accept the small redundancy.

### 8.2 🟡 Phase 3 default-off flags vs `.env` actual values
- `OdontoX/backend/.env` currently has all four `USE_PY_AI_*` flags set to `true`. Phase 3 adds two new endpoints whose default flag value is `false` in `.env.example`. Be careful: the team's actual `.env` may be edited to also turn the new flags to `true` quickly, without verifying the corresponding endpoints work. Any flag-on without service readiness will throw 5xx.
- **Mitigation.** Phase 3 verification must include: with flag `true` and Python gateway running, the endpoint returns 200; with flag `true` and gateway down, the endpoint falls back to mock without 5xx.

### 8.3 ~~🟠~~ 🟢 Phase 6.1 timing — RESOLVED
- P6.1 moved earlier (after P3A) and implemented. The sub-app surface is now gatable via `INTERNAL_AUTH_REQUIRED=true`. P3B can ship safely once enforcement is activated.

### 8.4 🟢 "Stable for several dev cycles" gate is vague
- Phases 5 and 7 use the gate "Phase X stable for several dev cycles". This is time-based, not testable. Sharper criterion: "smoke test passes 3 consecutive runs over at least 24 hours of dev usage with no AI-booking-related issues filed." Document this.

---

## 9. Items not requiring plan changes (confirmed safe)

- All Phase 0 actions other than rotation-timing. ✅ Implemented.
- Phase 1 deletion (verified no external imports). ✅ Implemented (functional; physical deletion deferred to P5).
- Phase 2 in full. ✅ Implemented.
- Phase 3A (with the access-check addition from §1.4.1 and the rename from §1.4.2). ✅ **Implemented — both mitigations applied.**
- Phase 5 in full.
- Phase 6.4 in full.
- Phase 7 in full.

---

## 10. Required plan changes before any code is written

These are the deltas that should be reflected before implementation begins. None require code; they are clarifications/edits to the existing plan documents.

| # | Change | Where to apply | Status |
|---|---|---|---|
| 1 | Phase 0 step order: stop services first, then rotate, then restart | `SAFE_INTEGRATION_PLAN.md` Phase 0 / `FINAL_IMPLEMENTATION_ROADMAP.md` Phase 0 | ✅ Applied (P0 done) |
| 2 | Phase 3A: add ownership/access check to the new handler | `FINAL_IMPLEMENTATION_ROADMAP.md` Phase 3A | ✅ **Applied** — `getAiRunDetections({ runId, userId })` enforces ownership |
| 3 | Phase 3A: rename AI provider's `getTreatmentPlan` → `getAiTreatmentPlanSuggestion` | Same | ✅ **Applied** — provider exports `getAiTreatmentPlanSuggestion` |
| 4 | Phase 3B: change "remove `create_appointment` from agent tools" to "proxy only `/api/agent/chat` from OdontoX (do NOT use the existing mount path for other sub-routes)" + move Phase 6.1 before Phase 3B | `FINAL_IMPLEMENTATION_ROADMAP.md` Phase 3B + `SAFE_PHASE_ORDER.md` | ⏳ Pending (P3B not yet started) |
| 5 | Phase 4: change "find/create slot" → "find existing available slot; if none, return error" | `FINAL_IMPLEMENTATION_ROADMAP.md` Phase 4 | ✅ **Applied** — P4a `findAvailableSlot` is find-only; returns 404 if none |
| 6 | Phase 4: replace plain `patient_phone` propagation with HMAC-signed booking-grant token | Same | ✅ **Applied** — `src/utils/hmac-token.js` implemented with HMAC-SHA256, 5-min TTL |
| 7 | Phase 4: skip the post-MySQL PG write entirely | Same | ⏳ Pending |
| 8 | Phase 4: add `bypass_cache=True` parameter to `doctor_availability` read-through; agent uses it before `create_appointment` | Same | ⏳ Pending |
| 9 | Phase 4: split into 4a (internal endpoint), 4b (MySQL read-through), 4c (reverse direction) | Same + `SAFE_PHASE_ORDER.md` | ✅ Applied (split reflected in `SAFE_PHASE_ORDER.md`) |
| 10 | Phase 6.1: two-step rollout (header support first, enforcement second) | `FINAL_IMPLEMENTATION_ROADMAP.md` Phase 6.1 | ✅ **Applied** — step 1 shipped (header plumbing active, `INTERNAL_AUTH_REQUIRED=false`); step 2 = flip to `true` before P3B |
| 11 | "Stable for several dev cycles" → "smoke test passes 3 consecutive times over ≥24 hours with no booking-related issues" | All phases that use this gate (P5, P7) | ✅ Applied (documented in `SAFE_PHASE_ORDER.md` §5) |

These are documentation patches, not code changes. They can be applied to the existing planning docs in a single 30-minute pass.

---

## 11. Final verdict

The roadmap is fundamentally sound and safe **with the changes in §10 applied first**.

- **Phases 0, 1, 2, 3A, 5, 6.2, 6.3, 6.4, 7:** safe to ship as currently written, with the minor mitigations above.
- **Phase 3B:** **DO NOT SHIP** until the sub-app surface is constrained (Option A or B) and Phase 6.1 internal-auth is in place.
- **Phase 4:** **DO NOT SHIP** until the find-or-create logic is corrected to find-only, the patient-identity propagation is cryptographically grounded, and the PG-write is removed.

After applying §10 changes, the roadmap reaches **Medium-High confidence for implementation**.

The reordering implications of these fixes are captured in `SAFE_PHASE_ORDER.md`.
