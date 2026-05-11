# Safe Integration Plan

> **Goal.** Move the project from "two-of-four AI capabilities live; bookings broken" to "all AI capabilities live; one source of truth (MySQL); zero rewrites" — by the safest possible path.
>
> **Guiding principles.**
> 1. Never touch a working code path without a feature flag and a fallback.
> 2. Land each phase fully (deploy + verify) before starting the next.
> 3. Adapter-first: add the new layer, run it side-by-side, switch traffic, then clean up the old one.
> 4. Database changes are last. Code changes that *avoid* schema changes are first.
> 5. Each phase has a **definition of done** and a **rollback** path.

---

## Phase ordering and why

Phases are ordered by **(blast radius if it goes wrong) × (likelihood it goes wrong)** — smallest first.

```
P0 ── Safety baseline (secrets, gitignore, freeze dead code)
P1 ── Cleanup that can't break anything (consolidate doctor_agent)
P2 ── Pure read-side wins (chat_history; central config)
P3 ── New endpoints behind flags, OFF by default (treatment-plan; scheduling proxy)
P4 ── Switch booking direction (PG → call back into MySQL via OdontoX endpoint)
P5 ── Decommission db_sync.py and the broken write-back
P6 ── Hardening (streaming, multipart, auth header, smoke tests)
P7 ── Optional: state persistence (LangGraph checkpoints)
```

Each box below: scope • prerequisites • steps • verification • rollback.

---

## Phase 0 — Safety baseline (½ day, must-do)

**Scope:** Stop active risk before any work begins.

**Prerequisites:** None.

> ⚠️ **Audit-verification note.** A second-pass audit asserted that step 4 below is *already complete* (i.e., that `_SYNC_ENABLED` already exists in code). That is **incorrect** as of this writing — `grep -R "_SYNC_ENABLED\|AGENT_MYSQL_WRITEBACK" .` returns **zero hits**. The guard is a *recommendation*, not an existing implementation. Treat step 4 as still pending.

**Steps:**
1. Rotate the OpenAI API key currently sitting in `python_ai_gateway/.env`.
2. Create `.gitignore` at repo root with at minimum:
   ```
   **/.env
   **/node_modules/
   **/__pycache__/
   **/venv/
   **/.venv/
   *.pt
   *.pth
   ```
3. Verify the repo is not yet pushed to a public remote — if it is, force-rotate and force-push history scrub. If it isn't, you're fine.
4. **Freeze the broken sync code** by adding a single guard to `Rag_Model/Rag_Model/doctor_agent/service.py` to short-circuit the MySQL write-back code path:
   ```python
   _SYNC_ENABLED = os.getenv("AGENT_MYSQL_WRITEBACK", "false").lower() == "true"
   ```
   so it never executes unless someone explicitly turns it on. Apply the same guard around `sync_all()` in `main.py`.

**Verification (run these commands, expect the listed outcomes):**
- `grep -R "sk-proj-" python_ai_gateway/` → no matches *after* rotation.
- `grep -R "_SYNC_ENABLED" Rag_Model/Rag_Model/doctor_agent/` → at least 2 matches *after* step 4 (definition + use).
- `grep -R "_SYNC_ENABLED\|AGENT_MYSQL_WRITEBACK" .` → at least 2 matches *after* step 4.
- `python -c "from doctor_agent import service"` (run from `Rag_Model/Rag_Model/`) still imports without crashing.

**Rollback:** Revert the guard (re-enables broken code, only useful if you need to test the failure mode).

**Done when:** Key rotated, `.gitignore` committed, broken write-back disabled. **Confirm with the verification commands above — do NOT trust documentation that claims this is already done.**

---

## Phase 1 — Eliminate the duplicated doctor_agent (½ day)

**Scope:** Pick one canonical location for the doctor agent and remove the other to stop drift.

**Prerequisites:** Phase 0.

**Steps:**
1. Confirm with the user (per PROJECT_RULES "never delete files without confirmation") which is canonical:
   - **Recommended:** keep `python_ai_gateway/doctor_agent/` (it's the live one). Delete `Rag_Model/Rag_Model/doctor_agent/` after backing up `db_sync.py` to `python_ai_gateway/doctor_agent/_legacy_db_sync.py.bak` (for reference only, not imported).
2. Remove `from doctor_agent.db_sync import sync_all` and the `sync_all()` startup call from any active `main.py` if it's still there.
3. Update any docs/READMEs that mention the old location.

**Verification:**
- `python_ai_gateway/smoke_test.py` still passes.
- `curl http://127.0.0.1:8001/ai/scheduling-agent/health` returns `{"ok": true, "service": "doctor-agent"}`.

**Rollback:** Restore from `git`.

**Done when:** Only one doctor_agent directory exists. Smoke test passes.

---

## Phase 2 — Free wins that touch nothing risky (1 day)

**Scope:** Improvements #4 and #5 from `ARCHITECTURE_IMPROVEMENTS.md`.

**Prerequisites:** Phase 1.

**Steps:**
1. Create `OdontoX/backend/src/config/env.js`:
   ```js
   require("dotenv").config();
   module.exports = {
     pyAi: {
       baseUrl: (process.env.PY_AI_BASE_URL || "http://127.0.0.1:8001").replace(/\/$/, ""),
       timeoutMs: Number(process.env.PY_AI_TIMEOUT_MS || 15000),
       retries: Number(process.env.PY_AI_RETRIES || 2),
       use: {
         yolo: String(process.env.USE_PY_AI_SERVICE).toLowerCase() === "true",
         rag: String(process.env.USE_PY_AI_RAG_SERVICE).toLowerCase() === "true",
         scheduling: String(process.env.USE_PY_AI_SCHEDULING_SERVICE).toLowerCase() === "true",
         treatmentPlan: String(process.env.USE_PY_AI_TREATMENT_PLAN_SERVICE).toLowerCase() === "true",
       },
     },
   };
   ```
2. Refactor providers to import this config (`yolo.provider.js`, `chatbot.provider.js`, `scheduling.provider.js`, `treatment-plan.provider.js`, and `integration/python-ai.client.js`) — keep behavior identical.
3. In `chat.service.js → createAgentMessage`, build a windowed history before calling `buildMockAgentReply`:
   ```js
   const history = sessionMessages
     .filter(m => m.content?.type === "text" && m.content?.text)
     .slice(-16) // ≈ 8 turns
     .map(m => ({
       role: m.sender_id === userId ? "user" : "assistant",
       content: m.content.text,
     }));
   ```
   Pass `history` through `agent.service.js → chatbot.provider.js → chatRagViaPython({ chatHistory: history })`.

**Verification:**
- All four feature flags still respect their env values.
- A 3-turn chat now references the previous turn's content (test by asking a follow-up that requires context).
- Mocks still work when the gateway is down.

**Rollback:** revert the provider files.

**Done when:** Providers all read from `config.pyAi`; RAG receives history.

---

## Phase 3 — Wire scheduling and treatment-plan adapters into real OdontoX endpoints (4 days)

**Scope:** Move improvements #6 and #7 — but **only as additive**, **off by default**.

**Prerequisites:** Phase 2.

**Steps for treatment plan (2 days):**
1. Add to `modules/ai/ai.routes.js`:
   ```js
   router.post("/treatment-plan", authMiddleware, treatmentPlanHandler);
   ```
2. New `treatmentPlanHandler` in `ai.controller.js` — accepts `{ ai_run_id }` *or* `{ detections }`. Resolves detections from MySQL if `ai_run_id` is provided, then calls `getTreatmentPlan({ detections, patientAge })` from `treatment-plan.provider.js`.
3. Frontend: on the report card in `ChatAssistantPage`, add a "Generate suggested plan" button that:
   - calls `/api/ai/treatment-plan?ai_run_id=…`
   - renders the result into a new chat message of `type: "ai_treatment_plan"`.
4. Do **not** persist into `treatment_plans` MySQL table from this flow yet. The dentist confirmation step is a separate later task.
5. Default `USE_PY_AI_TREATMENT_PLAN_SERVICE=false` — when off, mock fallback is used.

**Steps for scheduling agent proxy (2 days):**
1. Add to `modules/ai/ai.routes.js`:
   ```js
   router.post("/scheduling/chat", authMiddleware, requirePhoneMiddleware,
                roleMiddleware("patient", "admin"), schedulingChatHandler);
   ```
2. `schedulingChatHandler` builds `{ message, patientPhone: req.user.phone, patientName: req.user.full_name }` and calls `getSchedulingReply` from `scheduling.provider.js`.
3. **Do NOT yet enable booking through the agent.** The agent's `create_appointment` tool will continue to write to PG only. We'll fix booking in Phase 4. For now, expose only **read-only** scheduling Q&A: which doctors exist, what's available, what bookings does this patient have. Set the LangGraph system prompt to NOT offer to book until Phase 4 lands. Practical way: temporarily remove `create_appointment` from the tool list when `BOOKING_VIA_AGENT_ENABLED != "true"`.

**Verification:**
- Both endpoints return 200 with mock fallback when flag = false.
- With flag = true and gateway up, both endpoints return real Python responses.
- An unauthenticated request to either is 401.

**Rollback:** Disable flags in `.env`. The endpoints remain but route to mocks.

**Done when:** Both endpoints are live, surfaced in UI, default-mock-fallback, no schema changes.

---

## Phase 4 — Reverse booking direction so MySQL is the source of truth (3 days)

**Scope:** The architectural correction from `ARCHITECTURE_IMPROVEMENTS.md` #1. This is the highest-leverage change but also the one most likely to surprise you, so it gets its own phase.

**Prerequisites:** Phases 1–3 done. **Phase 0 disabled the broken write-back so we have a clean slate.**

**Steps:**
1. **OdontoX side (1 day).** Add a new internal-only endpoint:
   ```
   POST /api/internal/ai-bookings
   ```
   Body: `{ patient_user_id, dentist_user_id, slot_date, start_time, end_time }`
   Behavior:
   - Authenticated via a single shared header `X-Internal-Auth` (improvement #10).
   - Wraps a call into the existing `bookAppointment` service — but first finds-or-creates a matching `time_slots` row (status='available') and then immediately books it.
   - On success returns `{ appointment_id, slot_id, dentist_user_id, status: "confirmed" }`.
   - Notifications fire automatically because `bookAppointment` already does that.
2. **Python side (1 day).** Update `python_ai_gateway/doctor_agent/service.py:create_booking`:
   - After the local PG insert, POST to OdontoX `/api/internal/ai-bookings` using `httpx`.
   - On 200, return success.
   - On 4xx, **roll back the PG insert** and surface the OdontoX error message to the agent (so the chatbot can apologize / retry).
   - On 5xx or timeout: keep the PG row as a tentative reservation, but tag the response with a `pending_sync` flag and *do not* tell the user "booked successfully". Have a tiny periodic retry (every 30s, 5 attempts max) — see Improvement #2 caveats.
3. **Read side (1 day).** Replace the in-PG queries inside the agent tools (`find_doctors`, `doctor_profile`, `doctor_availability`, `patient_appointments`) with calls to MySQL via SQLAlchemy. Use a 60-second in-memory TTL cache keyed on the SQL query.
4. Once the new path is proven, set `BOOKING_VIA_AGENT_ENABLED=true` in env. The system prompt re-enables the `create_appointment` tool.

**Verification:**
- Test 1: Book a slot via the agent, query MySQL `appointments` and `time_slots` — appointment row exists, slot status flipped to `booked`, dentist receives notification.
- Test 2: Manually book the same slot in OdontoX UI first, then ask the agent to book it. Agent must report "slot taken" and not write to PG.
- Test 3: Stop OdontoX. Agent must reply "service temporarily unavailable" without writing to PG.
- Test 4: Stop Python gateway. OdontoX UI booking still works (regression check).

**Rollback:** Set `BOOKING_VIA_AGENT_ENABLED=false`; the agent reverts to read-only.

**Done when:** Bookings made by the agent are visible in OdontoX dentist UI within seconds.

---

## Phase 5 — Decommission the broken sync layer (½ day)

**Scope:** Now that Phase 4 made the sync layer pointless, remove it cleanly.

**Prerequisites:** Phase 4 stable for at least a few days of dev usage.

**Steps:**
1. After confirmation, delete `Rag_Model/Rag_Model/doctor_agent/db_sync.py`.
2. Remove the corresponding edits in `service.py` (or simply delete the whole `Rag_Model/Rag_Model/doctor_agent/` if not done in Phase 1).
3. Drop unused PG tables `clinics`, `doctors`, `patients` (or leave them — they're harmless and kept for parity). **Recommend leaving them.** Empty tables don't hurt; dropping them requires a migration step you don't really need.
4. Remove `pymysql` from any sync-only dependencies in `Rag_Model/Rag_Model/requirements.txt` if present (keep it if used elsewhere).

**Verification:**
- Smoke tests still pass.
- No code references `db_sync` anywhere.

**Rollback:** restore from git.

**Done when:** No file in the repo references `sync_all`, `sync_dentists_to_pg`, etc.

---

## Phase 6 — Hardening (5 days, can be split)

**Scope:** Improvements #8, #9, #10, #14.

**Prerequisites:** Phase 4.

**Order within this phase (smallest first):**
1. **Internal auth header** (½ d) — improvement #10 from ARCHITECTURE_IMPROVEMENTS.md. Enforce on Python side via FastAPI dependency. Send from Node side. Even though everything is on localhost today, this protects you the moment you put the gateway behind a load balancer.
2. **Multipart image upload endpoint** (2 d) — improvement #9. Add `/ai/analyze-xray-multipart` and a flag `PY_AI_USE_MULTIPART`. Keep the path-based one. Once stable, switch the default.
3. **Streaming RAG** (2 d) — improvement #8. Add `/ai/chat-rag/stream` returning SSE; on the Node side, change the assistant-message handler to support streaming responses; on the frontend, render incrementally. Default flag off.
4. **OdontoX smoke test script** (1 d) — improvement #14. Standalone script that exercises the auth → chat → upload → analyze → ask path.

**Verification:** Each step has its own test; existing flows unchanged.

**Rollback:** Toggle the corresponding flag.

**Done when:** All four hardening pieces in place behind flags.

---

## Phase 7 — Optional: LangGraph state persistence (2 days)

**Scope:** Improvement #11.

**Prerequisites:** Phase 6.

**Steps:**
1. Install `langgraph-checkpoint-postgres`.
2. Add a `PostgresSaver` to the agent in `agent.py`. Use a NEW database (e.g. `dental_agent_state`) or a dedicated schema to keep "state" separate from any leftover `dental_agent_db` tables.
3. Convert `thread_id` from `patient_phone or uuid4()` to `patient_phone` only — uuid4 fallback defeats persistence. If patient is anonymous, use a session-scoped id.

**Verification:** Closing and reopening a conversation with the same `patient_phone` retains short-term context.

**Rollback:** Disable the checkpointer; agent reverts to stateless.

**Done when:** Agent remembers cross-request context within the same patient phone.

---

## Dependency graph

```
P0 ── must come first
 │
 ├─→ P1 (cleanup)
 │    └─→ P2 (free wins)
 │         ├─→ P3.tp (treatment plan)
 │         └─→ P3.sched-readonly  ←── enables P4
 │                          │
 │                          └─→ P4 (reverse booking)
 │                                └─→ P5 (decommission db_sync)
 │                                     └─→ P6 (hardening, parallelizable)
 │                                          └─→ P7 (optional persistence)
 │
 └─→ Improvement #18, #19 (docs) — can run anytime in parallel
```

Anything in the same column can run in parallel; nothing in a later column should start until the previous column is done.

---

## Estimated calendar (one engineer, conservative)

| Phase | Time | Cumulative |
|---|---|---|
| P0 | ½ d | 0.5 |
| P1 | ½ d | 1.0 |
| P2 | 1 d | 2.0 |
| P3 | 4 d | 6.0 |
| P4 | 3 d | 9.0 |
| P5 | ½ d | 9.5 |
| P6 | 5 d | 14.5 |
| P7 (optional) | 2 d | 16.5 |

→ **Roughly 3 working weeks** to get from "broken sync, dead providers" to "all four AI capabilities live, source-of-truth respected, hardened for non-localhost deploy".

If you must stop after one week, stop after **Phase 4** — that's where the architectural debt is paid off.

---

## What you should NOT do (risk-mitigation list)

1. **Don't fix `db_sync.py`'s bugs.** It's the wrong solution to the wrong problem. Disable it and replace the model (Phase 4).
2. **Don't run a one-shot data migration** from PG → MySQL. The PG `dental_agent_db` is currently demo data; it shouldn't be promoted.
3. **Don't expose port 8001 to the public network** until Phase 6.1 (internal auth header) is done.
4. **Don't auto-write AI-generated treatment plans into `treatment_plans` MySQL table.** Always require dentist confirmation. Liability boundary.
5. **Don't merge feature-flag-on as the default** until at least one full E2E smoke test (Phase 6.4) is green.
6. **Don't change MySQL schema** for any of these phases. Everything fits in existing tables.
7. **Don't call `127.0.0.1:8001` from the React app.** Always go through OdontoX. The CORS headers and direct exposure would be a security disaster.

---

## "Day-1 starter kit" (concrete first commit)

If you want to start immediately, this is a single small change set that's safe and useful:

1. `git init && git add .gitignore` (with the contents from Phase 0).
2. Rotate the OpenAI key, update `python_ai_gateway/.env` locally only.
3. Add `OdontoX/backend/src/config/env.js` (Phase 2 step 1).
4. Add a feature flag `AGENT_MYSQL_WRITEBACK=false` and gate the broken code path on it (Phase 0 step 4).

That alone removes the two most active risks (leaked key, broken write-back) and unlocks Phase 2/3 to start cleanly.
