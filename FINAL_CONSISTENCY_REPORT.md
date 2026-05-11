# Final Consistency Report

> **Purpose.** Verify that the five primary documents (`ARCHITECTURE_VALIDATION.md`, `INTEGRATION_STATUS.md`, `ARCHITECTURE_IMPROVEMENTS.md`, `SAFE_INTEGRATION_PLAN.md`, `CRITICAL_RISKS.md`) are internally consistent with each other **and** with the actual code on disk after audit reconciliation.
>
> **Method.** For each focus area: (a) re-grep the code, (b) read the relevant doc passages, (c) flag any contradiction. Evidence is cited with file:line. Confidence: `H` = read source confirmed, `M` = derived, `L` = stale or partial.

---

## 1. Methodology

This report is a **consistency check, not a re-audit**. It does not introduce new architectural opinions. It only flags contradictions between docs, contradictions between docs and code, and any stale claims left over from prior revisions.

Sources used:
- The five primary documents (post-audit corrections applied).
- The audit deliverables (`AUDIT_SUMMARY.md`, `INVALID_ASSUMPTIONS.md`, `UNSAFE_RECOMMENDATIONS.md`, `VERIFIED_INTEGRATION_PLAN.md`, `FINAL_ENGINEERING_VERDICT.md`) — read but not authoritative; treated as a second opinion already reconciled in the primary docs.
- Source code in `OdontoX/`, `python_ai_gateway/`, `Rag_Model/Rag_Model/`.
- Schema file `OdontoX/database_scheme.sql`.

Verification commands rerun for this report:
- `grep -R "_SYNC_ENABLED\|AGENT_MYSQL_WRITEBACK" .` → 0 hits (confirms guard absence).
- `grep -R "getSchedulingReply\|getTreatmentPlan" OdontoX/backend/src` → confirms the two providers are uncalled.
- `grep -R "from doctor_agent\.db_sync\|from \.db_sync" python_ai_gateway/` → 0 hits.
- `grep -R "mysql_booking_success" python_ai_gateway/` → 0 hits.
- `grep -R "/appointments/book\|/appointments\"" OdontoX/frontend` → confirms `PatientTreatmentPlanPage.tsx:462` is the only frontend caller of `/appointments/book`.
- `grep -R "chatHistory" OdontoX/backend/src/modules/ai` → confirms `agent.service.js` does not pass `chatHistory` to the provider.

---

## 2. Cross-document terminology and reference consistency

| Symbol / term | Defined where | Used consistently in | Status |
|---|---|---|---|
| `H` / `M` / `L` confidence | `ARCHITECTURE_VALIDATION.md` header | All five docs | ✅ |
| ✅ / 🟡 / ❌ status | `INTEGRATION_STATUS.md` header | `INTEGRATION_STATUS.md` (others use prose) | ✅ |
| 🔴 / 🟠 / 🟡 / 🟢 severity | `CRITICAL_RISKS.md` header | `CRITICAL_RISKS.md` only | ✅ |
| Tier 1 / 2 / 3 / 4 | `ARCHITECTURE_IMPROVEMENTS.md` | Same doc only | ✅ |
| Phase 0 / 1 / 2 / 3 / 4 / 5 / 6 / 7 | `SAFE_INTEGRATION_PLAN.md` | Cross-referenced from `CRITICAL_RISKS.md`, `ARCHITECTURE_VALIDATION.md` | ✅ |
| Improvement #1..#19 | `ARCHITECTURE_IMPROVEMENTS.md` | Cross-referenced from `SAFE_INTEGRATION_PLAN.md`, `CRITICAL_RISKS.md` | ✅ |
| R1..R22 | `CRITICAL_RISKS.md` | Cross-referenced from `SAFE_INTEGRATION_PLAN.md`, `ARCHITECTURE_VALIDATION.md` | ✅ |

**Cross-reference integrity** (sampled):
| Reference | Source | Target exists? |
|---|---|---|
| "see Improvement #2" | `CRITICAL_RISKS.md:R13` | ✅ Tier 1 #2 in IMPROVEMENTS |
| "Phase 4" | `CRITICAL_RISKS.md:R4,R6,R7,R11,R12` | ✅ defined in PLAN |
| "see CRITICAL_RISKS.md R4" | `INTEGRATION_STATUS.md` (post-audit row) | ✅ |
| "Improvement #9, SAFE_INTEGRATION_PLAN Phase 6.2" | `CRITICAL_RISKS.md:R8` | ✅ both exist |
| "ARCHITECTURE_VALIDATION.md §0a" | `INTEGRATION_STATUS.md`, `CRITICAL_RISKS.md`, `IMPROVEMENTS.md` post-audit headers | ✅ §0a was added during audit reconciliation |
| "see Improvement #1 + #2" | `IMPROVEMENTS.md` non-rec list (rewriting agent) | ✅ |

**Verdict:** No dangling cross-references. Numbering schemes are stable. ✅ **H**

---

## 3. Architecture conclusions vs actual code (re-verification)

For each major architectural claim made by the docs, the code was re-read.

### 3.1 "OdontoX is the only thing the React app talks to"
- **Evidence:** `OdontoX/frontend/app/lib/api.ts:1-3` defines `API_BASE_URL` from `VITE_API_BASE_URL` (default `http://localhost:5000/api`).
- All 30+ frontend `apiRequest()` calls use relative paths (`/profile`, `/chats`, `/treatment-plans`, `/appointments/book`, `/dentists/me/...`).
- No frontend call references `:8001` or any Python AI gateway path.
- **Verdict:** Confirmed. ✅ **H**

### 3.2 "Two-of-four AI providers are wired into real flows; two are uncalled"
- `yolo.provider.runDentalDetection` is called in `ai.service.js:201` (`runMockYolo` wraps it). ✅
- `chatbot.provider.generateDentalAssistantReply` is called in `agent.service.js:4` → `chat.service.js:383`. ✅
- `scheduling.provider.getSchedulingReply` — re-greppped: `grep -R "getSchedulingReply" OdontoX/backend/src` returns hits only inside `scheduling.provider.js` itself. **No controller import.** ⚠️ Uncalled.
- `treatment-plan.provider.getTreatmentPlan` — re-greppped: hits inside the AI provider, plus *unrelated same-named function* in `modules/treatment-plans/`. **No controller import** of the AI provider. ⚠️ Uncalled.
- **Verdict:** Confirmed. ✅ **H**

### 3.3 "Broken MySQL write-back is dormant, not guarded"
- `Rag_Model/Rag_Model/doctor_agent/service.py:19` top-level `from doctor_agent.db_sync import sync_all` (no guard).
- Same file lines 301–367 contain `mysql_booking_success` write-back logic (no guard).
- `Rag_Model/Rag_Model/doctor_agent/main.py:46` calls `sync_all()` on FastAPI startup (no guard).
- `python_ai_gateway/doctor_agent/service.py` does **not** contain this code (verified by grep `mysql_booking_success` → 0 matches in that directory).
- The dormancy is a side-effect of which copy is mounted, not of any conditional.
- **Verdict:** Confirmed. ✅ **H**

### 3.4 "Frontend uses `/appointments/book` (the duplicate route)"
- `OdontoX/frontend/app/components/PatientTreatmentPlanPage.tsx:462` — `apiRequest("/appointments/book", { method: "POST", body: JSON.stringify({ slot_id }) })`.
- This hits `routes/appointment-booking.routes.js → POST /appointments/book → bookAppointmentHandler` (per `routes/index.js`).
- The other route `POST /api/appointments` (in `modules/appointments/appointment.routes.js`) is **not** called from the frontend (only via dentist app's `mockApi.ts` for slot creation, not appointment creation).
- **Implication for Improvement #12:** the cleanup must keep `/appointments/book` working OR update the frontend in the same change. The doc's existing note ("must `grep` first") covers this; this report just makes the binding explicit.
- **Verdict:** Confirmed. ✅ **H**. Minor refinement merits a small clarification in `IMPROVEMENTS.md` #12 (see §11 below).

### 3.5 "`chat_history` is hard-coded to `[]` between Node and Python"
- `chatbot.provider.js:7` accepts `chatHistory = []` default.
- `agent.service.js:3-8` calls `generateDentalAssistantReply({ question, detections, report })` — does **not** pass `chatHistory`.
- Result: every RAG call sends `chatHistory: []`.
- **Verdict:** Confirmed. ✅ **H**

### 3.6 "OdontoX `appointments` table is slot-based, not date-based"
- `OdontoX/database_scheme.sql:400-414`: columns are `id, slot_id, patient_id, dentist_id, status, created_at`. No `appointment_date`, `start_time`, `end_time`, `notes`.
- `dentists` PK is `user_id` (line 100, 111), no `id` column.
- `patients` PK is `user_id` (line 117, 122), no `id` column.
- **Verdict:** Confirmed. The previous-session write-back code is fundamentally schema-incompatible. ✅ **H**

### 3.7 "`USE_PY_AI_*` flags differ between `.env` (true) and `.env.example` (false)"
- `OdontoX/backend/.env.example`: all four flags are `false` (lines 15-18).
- `OdontoX/backend/.env`: all four flags are `true` (lines 16-19).
- **Implication:** A new developer cloning the repo and running with `.env.example` defaults will see all-mock behavior. The team's actual dev box has all-real.
- **Verdict:** Confirmed. ✅ **H**

---

## 4. Database boundary story — consistency across docs

| Doc | What it says | Aligns? |
|---|---|---|
| `ARCHITECTURE_VALIDATION.md` §2.6 | "Option B was implicitly chosen … sync layer is broken" | ✅ |
| `INTEGRATION_STATUS.md` §4 | MySQL = product truth; PG = "agent's view"; sync rows: ❌ Broken (dormant) | ✅ |
| `ARCHITECTURE_IMPROVEMENTS.md` #1, #2 | Reverse direction so MySQL is single truth, replace sync with read-through | ✅ |
| `SAFE_INTEGRATION_PLAN.md` Phase 4 | Concrete steps to make agent call back into OdontoX | ✅ |
| `CRITICAL_RISKS.md` R4-R7 | Schema mismatch, ID space conflict, two divergent booking models | ✅ All resolved by Phase 4 |

**Single canonical statement (the docs converge on this):**
> MySQL is and remains the source of truth for users, dentists, patients, clinics, time-slots, appointments, treatment plans, prescriptions. PostgreSQL is and should be only the LangGraph agent's transient state (per `PROJECT_RULES.md`). Today the LangGraph agent's PG database holds full domain rows (doctors, clinics, patients, appointments) — that is a transitional anomaly, not a permanent design. Phase 4 collapses it.

**Verdict:** Database boundary story is consistent across all five docs. ✅ **H**

---

## 5. Booking workflow story — consistency across docs

### 5.1 OdontoX-native booking (production path)
- Frontend: `PatientTreatmentPlanPage.tsx:462` → `POST /api/appointments/book` → `appointment-booking.controller` → `services/appointment-booking.service.bookAppointment` → atomic `UPDATE time_slots SET status='booked', version=version+1 WHERE status='available'` → `INSERT appointments` → notification fanout.
- Concurrency safety: optimistic version check.
- Cancellation re-opens slot.
- **Status:** ✅ Working today. All docs agree.

### 5.2 LangGraph-agent booking (parallel path, currently disconnected)
- `python_ai_gateway/doctor_agent/service.py:create_booking` → PG only. No MySQL touchpoint in the active copy.
- The dormant `Rag_Model/Rag_Model/doctor_agent/service.py` *does* attempt MySQL write-back, but is broken and not on the active call path.
- **Status:** Latent risk. Docs agree on the resolution (Phase 4 / Improvement #1).

### 5.3 The Phase-4 reconciliation story
- `IMPROVEMENTS.md #1` and `SAFE_INTEGRATION_PLAN.md Phase 4` both prescribe: agent calls into OdontoX `/api/internal/ai-bookings`, OdontoX still owns the slot/version/notification logic.
- `CRITICAL_RISKS.md R11` flags a sub-risk (atomic guarantee between PG + OdontoX call) — but the same doc notes the mitigation: do the OdontoX call first.
- The plan in `SAFE_INTEGRATION_PLAN.md Phase 4 step 2` says *"After the local PG insert, POST to OdontoX"* — which contradicts R11's preferred mitigation ("do OdontoX first").
- **Inconsistency flagged:** see §11 below.

### 5.4 Booking endpoint duplication (Improvement #12)
- `POST /api/appointments` (modules/appointments) and `POST /api/appointments/book` (routes/appointment-booking.routes.js) both call `bookAppointment`. The frontend uses only the latter. Improvement #12 marks this "Later. Optional" with a `grep`-first warning.
- **Status:** Internally consistent. ✅

**Verdict:** Booking workflow narrative is consistent **except** for the §5.3 ordering ambiguity. Marked for clarification in §11.

---

## 6. Chatbot orchestration — consistency across docs

End-to-end path (verified):

```
React ChatAssistantPage
  └── POST /api/chats/:id/assistant-message
        └── ai.controller.createAssistantMessageHandler
              └── chat.service.createAgentMessage
                    └── agent.service.buildMockAgentReply        ← NB: misleading name
                          └── chatbot.provider.generateDentalAssistantReply
                                ├── if USE_PY_AI_RAG_SERVICE === true:
                                │     └── chatRagViaPython (HTTP POST /ai/chat-rag)
                                │           └── python_ai_gateway/app.py: chat_rag()
                                │                 ├── safety filters (medication block, dental-only guard)
                                │                 ├── Chroma retrieval
                                │                 └── ChatOpenAI(streaming=True) but consumed sync into a string
                                └── else: chatbot.mock.generateMockReply
```

| Claim | In doc | Confirmed? |
|---|---|---|
| `chat_history` lost across the bridge | `INTEGRATION_STATUS.md §2`, `ARCHITECTURE_VALIDATION.md §4.1`, `IMPROVEMENTS.md #4`, `PLAN Phase 2` | ✅ Confirmed: `agent.service.js` does not forward it |
| Safety filters live in Python (medication block, dental-only) | `ARCHITECTURE_VALIDATION.md §2.5` | ✅ `python_ai_gateway/app.py:328-360` |
| Mock fallback is automatic on Python failure | `INTEGRATION_STATUS.md §2`, `IMPROVEMENTS.md` | ✅ `chatbot.provider.js:33-37` `try/catch → mock` |
| `buildMockAgentReply` is a misleading name | Implicit in §4.1 of validation | ✅ Documented now |

**Public marketing chat (`/api/support/public/chat`)** uses a separate JS rule-based bot. All docs agree this is intentional and should not be merged. ✅

**Verdict:** Chatbot orchestration story is consistent and fully verified. ✅ **H**

---

## 7. Frontend ⇄ Backend contract consistency

| Frontend feature | Endpoint called | Owning controller | Doc claim consistent? |
|---|---|---|---|
| Chat session list/create | `/chats` | `modules/chats` | ✅ |
| Chat messages | `/chats/:id/messages` | `modules/chats` | ✅ |
| X-ray upload + analyze | `/chats/:id/analyze-xray` | `modules/ai` | ✅ |
| Assistant follow-up | `/chats/:id/assistant-message` | `modules/ai` | ✅ |
| Treatment plans (manual, dentist-authored) | `/treatment-plans` | `modules/treatment-plans` | ✅ |
| Appointment booking (slot-based) | `/appointments/book` | `routes/appointment-booking.routes.js` | ✅ |
| Time slots (read) | `/slots` | `modules/appointments` | ✅ |
| Dentist workspace (dashboards, patients, schedules) | `/dentists/me/...` | `modules/dentist-workspace` | ✅ |
| **AI scheduling chat** | (none) | (none) | ✅ Doc correctly says missing |
| **AI treatment plan generator** | (none) | (none) | ✅ Doc correctly says missing |

**No contract drift detected.** ✅ **H**

---

## 8. AI model integration — consistency

| Surface | Where defined | Doc claim | Code reality | Match? |
|---|---|---|---|---|
| `POST /ai/analyze-xray` (path-based image) | `python_ai_gateway/app.py:165` | YOLO behind feature flag | YOLO model auto-discovered from 3 paths | ✅ |
| `POST /ai/chat-rag` | `app.py:425` | RAG with Chroma + safety | Confirmed | ✅ |
| `POST /ai/treatment-plan` | `app.py:603` | Static lookup; medication names included | Confirmed; **R19 flagged this as a clinical risk** | ✅ |
| `POST /ai/scheduling-agent/api/agent/chat` (mounted sub-app) | `app.py:642-647` | Reachable on port 8001 directly | Confirmed | ✅ |
| Health endpoint | `/health` | Reports `rag_status` and `scheduling_status` | Confirmed | ✅ |
| Image transfer model | `app.py` accepts `image_path` | "By filesystem path — single-host only" | Confirmed | ✅ |

**Cross-doc consistency:**
- `INTEGRATION_STATUS.md §3` lists all four endpoints with "implemented".
- `ARCHITECTURE_VALIDATION.md §2.2` lists same four endpoints, same status.
- `CRITICAL_RISKS.md R8` flags the path-based image transfer.
- `IMPROVEMENTS.md #9` proposes the multipart fix.
- `PLAN Phase 6.2` schedules it.

**Verdict:** AI integration story is consistent across all docs. ✅ **H**

---

## 9. Treatment plan integration — consistency

This is the most-confused area in the codebase, so spot-checking is worthwhile:

| Concept | Source | Used by | Status |
|---|---|---|---|
| **Manual** treatment plan (dentist writes) | MySQL `treatment_plans` table + `medications` table | `modules/treatment-plans` (CRUD) + frontend `PatientTreatmentPlanPage` | ✅ Live |
| **AI** treatment plan (lookup table) | `python_ai_gateway/app.py:_TREATMENT_LOOKUP` | `treatment-plan.provider.js` (uncalled) | ❌ Cold |
| `getTreatmentPlan` (function name collision) | Two unrelated functions | `treatment-plan.controller.js` (manual) calls one; the AI provider exports the other | ⚠️ Naming hazard |

**Doc consistency check:**
- `INTEGRATION_STATUS.md §2` correctly distinguishes the two by adding "(the AI provider)" qualifier.
- `ARCHITECTURE_VALIDATION.md §2.3` notes the unrelated same-named function.
- `CRITICAL_RISKS.md R10` calls out the name collision explicitly.
- `IMPROVEMENTS.md #6` proposes a route `POST /api/ai/treatment-plan` (not `/api/treatment-plans/...`) which avoids the collision.
- `PLAN Phase 3` uses the same `/api/ai/treatment-plan` path.
- **R19** (medication names in lookup) is referenced in PLAN Phase 3 step 4 ("do not persist into MySQL").

**Verdict:** Treatment plan story is consistent. The naming collision is documented in three places, not contradicted anywhere. ✅ **H**

---

## 10. Phase dependency safety

The plan's phase graph (rebuilt from `SAFE_INTEGRATION_PLAN.md`):

```
P0 ─→ P1 ─→ P2 ─→ ┬─→ P3.tp (treatment-plan endpoint)
                  │       │
                  └─→ P3.sched-readonly (scheduling chat, no booking)
                                        │
                                        └─→ P4 (reverse booking)
                                              └─→ P5 (decommission db_sync)
                                                    └─→ P6 (hardening, parallelizable steps)
                                                          └─→ P7 (optional state persistence)
```

### 10.1 Are dependencies acyclic?
✅ Yes. No phase depends on a later phase.

### 10.2 Are dependencies sufficient?
| Phase | Stated prerequisites | Are they really sufficient? |
|---|---|---|
| P0 | None | ✅ |
| P1 | P0 | ✅ (need .gitignore + key rotation before deleting any file) |
| P2 | P1 | ✅ (need single canonical doctor_agent before refactoring providers) |
| P3 | P2 | ✅ (need centralized config before adding new flag-gated endpoints) |
| P4 | P3 | ⚠️ Tight: P3.sched is **read-only** until P4 lands. The plan handles this by removing the `create_appointment` tool from the agent's tool list during P3 and re-adding it in P4. **Verified text** in PLAN Phase 3: *"temporarily remove `create_appointment` from the tool list when `BOOKING_VIA_AGENT_ENABLED != true`"*. This is the correct guard. |
| P5 | P4 stable for "a few days" | ✅ Conservative |
| P6.1 (auth header) | P4 | ✅ |
| P6.2 (multipart) | P4 | ✅ Independent |
| P6.3 (streaming) | P4 | ✅ Independent |
| P6.4 (smoke test) | P4 | ✅ Best after the booking path is real |
| P7 | P6 | ✅ |

### 10.3 Missing prerequisites?
- **Phase 0** does not currently require backing up the OpenAI key audit before rotation. If it has been used in any saved transcripts that need to be retained, that's a manual step. Minor.
- **Phase 4** does not explicitly require disabling the dormant `Rag_Model` copy — but Phase 1 does (delete or freeze that copy). So the dependency is correctly transitive.

### 10.4 Reversibility per phase
| Phase | Rollback path stated? | Sufficient? |
|---|---|---|
| P0 | "Revert the guard" | ✅ |
| P1 | "Restore from git" | ✅ |
| P2 | "Revert provider files" | ✅ |
| P3 | "Disable flags in `.env`" | ✅ |
| P4 | "Set `BOOKING_VIA_AGENT_ENABLED=false`" | ✅ |
| P5 | "Restore from git" | ✅ |
| P6 | "Toggle the corresponding flag" | ✅ |
| P7 | "Disable the checkpointer" | ✅ |

**Verdict:** Phase plan is dependency-safe and reversible. ✅ **H**

---

## 11. Remaining contradictions / open items

### 11.1 ⚠️ Phase-4 booking ordering ambiguity (Sev: low)
- `SAFE_INTEGRATION_PLAN.md Phase 4 step 2` says: *"After the local PG insert, POST to OdontoX"*.
- `CRITICAL_RISKS.md R11` argues: *"do the OdontoX call first, then write to PG"*.
- These are not strictly contradictory (R11 is presented as a *better alternative* in the mitigation), but a casual reader might be confused.
- **Recommendation:** When implementing P4, follow R11's ordering (OdontoX → then PG, not PG → then OdontoX). This is a small wording polish, not a doc rewrite. Implementer should re-read R11 before writing P4 step 2.

### 11.2 ⚠️ Improvement #12 frontend binding (Sev: low)
- `IMPROVEMENTS.md #12` says "pick one (`POST /api/appointments`), delete or 301 the other" with a generic `grep first` warning.
- New finding: `PatientTreatmentPlanPage.tsx:462` uses `/appointments/book` specifically. Bodies of the two routes are also different (the modules version expects `patient_id` and `dentist_id` in addition to `slot_id`).
- **Recommendation when #12 is ever done:** keep `/appointments/book` (the path the frontend uses) and remove `POST /api/appointments` from the modules side, OR update both sides.
- This is *Optional/Later* in the plan, so no urgency.

### 11.3 ⚠️ `agent.service.js` function name (Sev: very low / cosmetic)
- The function `buildMockAgentReply` is no longer purely a mock; when `USE_PY_AI_RAG_SERVICE=true` it returns a real Python answer. The name predates the integration.
- This is not a contradiction; it's a stale name. Renaming has zero behavioral impact and is not blocking.

### 11.4 ⚠️ Two Chroma directories (Sev: low)
- `Rag_Model/Rag_Model/chroma_db/` and `python_ai_gateway/Rag_Model/Rag_Model/chroma_db/` both exist on disk (verified by `ls`).
- The active gateway reads `CHROMA_DIR=./Rag_Model/Rag_Model/chroma_db` (relative to its CWD). Whether that resolves to the inner copy or the outer one depends on where uvicorn is launched.
- `IMPROVEMENTS.md #13` covers this; flagged as Later.
- No active inconsistency, just operational fragility.

### 11.5 ✅ No doc says anything that contradicts the rest
After cross-checking all five docs for the focus areas in §4–§9, no factual contradictions remain. All statements about wired/uncalled providers, schema differences, agent paths, and feature flags are consistent.

---

## 12. PROJECT_RULES.md re-compliance

After audit reconciliation, do the docs still respect `PROJECT_RULES.md`?

| Rule | Status |
|---|---|
| Do not rewrite working systems | ✅ No tier-1/2/3 improvement involves a rewrite |
| Minimal invasive changes only | ✅ All changes are adapter/endpoint additions |
| Preserve APIs whenever possible | ✅ No existing OdontoX API is altered or removed |
| MySQL is source of truth | ✅ Phase 4 enforces this |
| PostgreSQL is for LangGraph memory/state | ⚠️ Currently overreached (PG holds domain rows). Phase 5 collapses this back. |
| Prefer adapters over refactors | ✅ The provider/integration pattern is exactly this |
| Analyze before coding | ✅ This entire document tree |
| Never delete files without confirmation | ✅ No deletion proposed without an explicit "ask first" step |
| Avoid unnecessary token usage | n/a (doc) |
| Focus on architecture and integrations | ✅ |

**Verdict:** All docs remain rule-compliant. ✅ **H**

---

## 13. Final consistency verdict

| Dimension | Status | Confidence |
|---|---|---|
| Internal cross-doc consistency | ✅ Consistent (3 minor wording polish items in §11) | H |
| Architecture vs code | ✅ Confirmed by re-grep / re-read | H |
| Database boundary clarity | ✅ Single coherent story | H |
| Booking workflow clarity | ✅ Consistent (one ordering polish in §11.1) | H |
| Chatbot orchestration | ✅ End-to-end traced | H |
| Frontend/backend contracts | ✅ No drift | H |
| AI model integration | ✅ All endpoints confirmed | H |
| Treatment plan integration | ✅ Naming collision documented in 3 places | H |
| Phase dependency safety | ✅ Acyclic, reversible, sufficient prereqs | H |
| Audit reconciliation done | ✅ All disputed claims resolved in originals | H |

> **Documentation system is now internally consistent and matches reality.** The next step (`IMPLEMENTATION_READINESS.md`) translates this into a go/no-go assessment for coding.
