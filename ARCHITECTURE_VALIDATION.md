# Architecture Validation Report

> **Scope.** Compares the planned architecture in `ReadAllProject.md` (and `PROJECT_RULES.md`) against the actual code on disk as of this analysis.
>
> **Confidence legend.** `H` = read source confirmed, `M` = inferred from related code, `L` = partial/stale evidence.

---

## 0a. Post-audit verification notes

A second-pass audit produced `AUDIT_SUMMARY.md`, `INVALID_ASSUMPTIONS.md`, `UNSAFE_RECOMMENDATIONS.md`, `VERIFIED_INTEGRATION_PLAN.md`, and `FINAL_ENGINEERING_VERDICT.md`. Each disputed claim was independently re-verified against source. The summary:

| Audit claim | Verdict | Evidence |
|---|---|---|
| "The recommendation Flask scripts are missing — needs migration" attributed to this doc | **REJECTED (strawman)** | This doc already states their logic was migrated into `python_ai_gateway/app.py` (see §1.1) |
| "Scheduling and treatment-plan providers are dead code" is wrong | **PARTIALLY ACCEPTED (terminology only)** | The technical fact (no controller imports them) is verified by grep; phrasing softened to "wired but uncalled by any controller" — see INTEGRATION_STATUS.md |
| "LangGraph agent writes to MySQL — but the broken code is already guarded by `_SYNC_ENABLED`" | **REJECTED (audit hallucination)** | `grep -R "_SYNC_ENABLED\|AGENT_MYSQL_WRITEBACK" .` returns **zero hits**. The broken write-back in `Rag_Model/Rag_Model/doctor_agent/service.py` lines 19, 301–367 and `main.py` line 46 is **fully active**; it only fails to run in practice because the *active* path uses `python_ai_gateway/doctor_agent/` (a different file with no write-back). Confidence: **H**. |
| "Database boundary is severely violated today" | **PARTIALLY CORRECT** | Risk is **latent**, not active: no UI calls the disconnected scheduling path, so no real bookings are silently dropped *today*. Severity downgraded to ⚠️ with this clarification. |
| "Integration architecture is largely unimplemented" | **REJECTED (strawman)** | This doc explicitly says the architecture is *more* implemented than `ReadAllProject.md` describes. See §0 below. |
| "Two doctor_agent copies cause active functional problems" | **REJECTED (strawman)** | This doc labels the duplication a 🟡 *drift* risk, not an active failure (CRITICAL_RISKS.md R9). The audit agrees but presents the agreement as a correction. |
| Every item in `UNSAFE_RECOMMENDATIONS.md` (rewrite to TS, split into microservices, swap ORM, switch DBs, add Kafka, add Redis, etc.) | **REJECTED (strawman)** | All 10 items in the audit's "unsafe recommendations" list appear in this project's own *"What I am NOT suggesting"* section at the bottom of `ARCHITECTURE_IMPROVEMENTS.md`. The audit treated explicit non-recommendations as if they were proposals. |
| `FINAL_ENGINEERING_VERDICT.md` overall direction | **MOSTLY ALIGNED** | Where the verdict overlaps with this doc's conclusions, treat them as duplicate sources of truth. The originals remain authoritative. |

**Net effect on this document:** terminology in §3 and §4 has been softened (dead code → "wired but uncalled"); the booking boundary risk is now flagged as latent rather than current; no architectural conclusion has been reversed.

---

## 0. Executive Snapshot

The repository is **further along than `ReadAllProject.md` describes**. Most of the "future integration plan" in section 5 of `ReadAllProject.md` has actually been **implemented in `python_ai_gateway/`** and the OdontoX backend already has a wired adapter layer (`integration/python-ai.client.js` + 4 providers). The plan is now **out of date**, not wrong.

The previous Claude session attempted to add a MySQL ↔ PostgreSQL sync layer; that work is **partially landed and broken** (see CRITICAL_RISKS.md).

| Dimension | Match | Notes |
|---|---|---|
| Three-workstream structure | ✅ Match | `Rag_Model`, `OdontoX`, `recomendation-system` all present |
| `recomendation-system` content | ⚠️ Drift | The two Flask scripts (`recommendation (1).py`, `add (1).py`) are **gone**; only the notebook + yaml + requirements remain |
| Python AI service exists | ✅ Implemented (not in plan) | `python_ai_gateway/app.py` (FastAPI) is fully built |
| OdontoX provider replacement | ✅ Implemented | yolo / chatbot / scheduling / treatment-plan providers all wired |
| Database boundary rule (MySQL truth, PG for agent state) | ⚠️ Partial | OdontoX uses MySQL, agent uses PG — but **bookings made by the agent never reach MySQL** |
| Treatment plan integration | ⚠️ Disconnected | Provider exists but not called by any controller |
| Scheduling integration | ⚠️ Disconnected | Provider exists but not called by any controller |
| Doctor agent location | ⚠️ Duplicated | Lives in **two** directories with diverging code |

---

## 1. File / Folder Inventory: Plan vs Reality

### 1.1 Top-level workstreams

| ReadAllProject.md says | Actual state | Match | Conf |
|---|---|---|---|
| `Rag_Model/Rag_Model` — chatbot, YOLO, doctor agent, KB builder | Present, all listed files exist | ✅ | H |
| `OdontoX/backend` + `OdontoX/frontend` — production app | Present, structure matches | ✅ | H |
| `recomendation-system` — training notebook + 2 Flask APIs | Notebook + yaml + requirements present; **`recommendation (1).py` and `add (1).py` are missing** (their logic was migrated into `python_ai_gateway/app.py`) | ⚠️ | H |
| (Not in plan) | `python_ai_gateway/` — full FastAPI gateway (~647 lines) | ✅ Bonus | H |
| (Not in plan) | `integration_bridge/INTEGRATION_START.md` — phased plan, all phases marked completed | ✅ Bonus | H |
| (Not in plan) | `OdontoX/backend/src/integration/` — adapter layer | ✅ Bonus | H |

### 1.2 Doctor agent module

| File in plan | Present? | Conf | Notes |
|---|---|---|---|
| `Rag_Model/Rag_Model/doctor_agent/main.py` | ✅ | H | Original |
| `Rag_Model/Rag_Model/doctor_agent/agent.py` | ✅ | H | LangGraph ReAct agent + 5 tools |
| `Rag_Model/Rag_Model/doctor_agent/service.py` | ✅ but **modified** | H | Previous session injected MySQL write-back code (broken — see Risks) |
| `Rag_Model/Rag_Model/doctor_agent/models.py` | ✅ | H | ORM matches plan |
| `Rag_Model/Rag_Model/doctor_agent/db.py` | ✅ | H | |
| `Rag_Model/Rag_Model/doctor_agent/db_sync.py` | **(new, not in plan)** | H | Buggy sync layer added by previous agent |
| `python_ai_gateway/doctor_agent/*` | **(new, not in plan)** | H | **Copy** of the original module with relative-imports patched in |

> ⚠️ **Two divergent copies of the doctor agent now exist.** They share the same schema but the `service.py` files are no longer identical; the Rag_Model copy contains broken MySQL write-back, the python_ai_gateway copy does not.

### 1.3 OdontoX backend deltas vs plan

`ReadAllProject.md` section B1 lists modules but not the integration plumbing. Reality:

| Path | In plan? | Present | Notes |
|---|---|---|---|
| `src/integration/python-ai.client.js` | ❌ | ✅ | HTTP client w/ retry+timeout, 4 functions |
| `src/integration/xray-result.mapper.js` | ❌ | ✅ | Normalizes Python YOLO output |
| `src/modules/ai/providers/yolo.provider.js` | as "currently mock" | ✅ | Now real-or-mock w/ feature flag |
| `src/modules/ai/providers/chatbot.provider.js` | as "currently mock" | ✅ | Real-or-mock RAG |
| `src/modules/ai/providers/chatbot.mock.js` | ❌ | ✅ | New, used as fallback |
| `src/modules/ai/providers/scheduling.provider.js` + `scheduling.mock.js` | ❌ | ✅ | **Dead code — never imported** |
| `src/modules/ai/providers/treatment-plan.provider.js` + `.mock.js` | ❌ | ✅ | **Dead code — never imported** |
| `src/modules/support/providers/website-assistant.provider.js` | ❌ | ✅ | Pure JS, not connected to RAG |

---

## 2. Architectural Decisions: Plan vs Reality

### 2.1 Decision: "Keep OdontoX as primary shell"
- **Plan:** OdontoX = frontend + backend + auth + persistence; Python = AI brain only.
- **Reality:** ✅ Implemented exactly as planned. OdontoX is the only thing the React app talks to (`VITE_API_BASE_URL=http://localhost:5000/api`). Python is reached only through the OdontoX integration client.
- **Conf:** H — frontend `apiRequest` only ever hits the Node `/api` base.

### 2.2 Decision: "Extract Python AI into a microservice with /ai/analyze-xray, /ai/chat-rag, /ai/scheduling-agent, /ai/treatment-plan"
- **Plan:** All four endpoints.
- **Reality:** All four are implemented in `python_ai_gateway/app.py`:
  - `POST /ai/analyze-xray` — JSON `image_path`
  - `POST /ai/chat-rag` — RAG with safety filters ported from `chatbot_app.py`
  - `POST /ai/treatment-plan` — class → procedure/medication mapping (logic from old `add (1).py`)
  - `/ai/scheduling-agent/*` — full sub-app **mounted** at that prefix from `python_ai_gateway/doctor_agent/main.py`
- **Conf:** H

### 2.3 Decision: "Replace OdontoX mock providers"
- **Plan:** Update `yolo.provider.js` and `chatbot.provider.js` to call Python.
- **Reality:**
  - `yolo.provider.js` ✅ — feature-flag `USE_PY_AI_SERVICE`, mock fallback on failure.
  - `chatbot.provider.js` ✅ — feature-flag `USE_PY_AI_RAG_SERVICE`, called via `agent.service.js → chat.service.js`.
  - `scheduling.provider.js` ⚠️ — **provider is implemented but uncalled by any controller** (verified by `grep -R "getSchedulingReply" OdontoX/backend/src` — only the export and the integration-client passthrough match). The OdontoX backend has no `/api/...` endpoint that proxies to the LangGraph agent. The provider is ready to be wired up; it is not broken, just unreached.
  - `treatment-plan.provider.js` ⚠️ — same situation: implemented and ready, no controller import. Note: `getTreatmentPlan` *does* appear in `modules/treatment-plans/treatment-plan.controller.js` and `…/treatment-plan.service.js`, but those are an unrelated same-named function for *dentist-authored* MySQL treatment plans — not the AI provider.
- **Conf:** H (verified by repo-wide grep)

### 2.4 Decision: "Unify model assets (one `best.pt`)"
- **Plan:** One canonical `best.pt`, classes: `Impacted, Caries, Filling, Crown, Implant, Bridge, Root_Canal`.
- **Reality:** Three candidate paths exist (`best.pt` at repo root, `recomendation-system/best.pt`, `Rag_Model/Rag_Model/models/best.pt`). The gateway tries them in order. Class names match the plan and match `dental_data.yaml`.
- **Conf:** H

### 2.5 Decision: "Unify safety policy (medication block + dental-only guard)"
- **Plan:** Apply guards from `Rag_Model/chatbot_app.py` to all assistant responses.
- **Reality:** ✅ Ported into `python_ai_gateway/app.py` (system prompt + `is_medication_request` + `remove_medication_from_response` + `detect_language`). However, the **public support endpoint** `/api/support/public/chat` uses an unrelated rule-based JS provider with no safety filter — this is OK since it's pre-login marketing chat, but it must never be repurposed for clinical Q&A.
- **Conf:** H

### 2.6 Decision: "Decide where scheduling data lives — MySQL (Option A) or PostgreSQL with sync (Option B)"
- **Plan:** Either is acceptable; A preferred for single-DB ops.
- **Reality:** **Option B was implicitly chosen** by keeping the doctor agent on its own PG database (`dental_agent_db`). The previous session began trying to bolt on a sync layer (`db_sync.py` + a MySQL write-back inside `create_booking`) but it is broken (see §3).
- **Conf:** H
- **Risk note:** Option B + a broken sync layer is the worst of both worlds — bookings are silently invisible to OdontoX.

---

## 3. Database Boundary Validation

### 3.1 Two booking models — fundamentally different

| Aspect | OdontoX MySQL | LangGraph PostgreSQL |
|---|---|---|
| Dentist key | `dentists.user_id` (PK; **no `id` column**) | `doctors.id` (autoincrement) |
| Patient key | `patients.user_id` (PK; **no `id` column**) | `patients.id` (autoincrement) |
| Schedule | `schedules` (day_of_week ENUM mon..sun) | `doctor_availability_rules` (weekday int 0..6) |
| Slot generation | **Pre-materialized** rows in `time_slots` (status: available/booked/blocked, version field for OCC) | **On-demand** via `generate_slots()` from rules |
| Appointment record | `appointments(slot_id, patient_id, dentist_id, status, created_at)` — no date/time, all derived from `time_slots` | `appointments(doctor_id, clinic_id, patient_id, appointment_date, start_time, end_time, status, notes, created_at)` |
| Concurrency control | Atomic `UPDATE … status='available'` + version bump | DB unique constraint `uq_doctor_slot` |
| Side effects | Notification fanout to dentist | None |
| Status enum | `confirmed / completed / cancelled` | `booked / cancelled / completed` (free text in code, default `booked`) |

These two domain models cannot be reconciled by simple field mapping — they have different **semantics**. The previous agent's MySQL write-back code does not understand this and would silently fail.

### 3.2 Schema mismatch concrete example

`Rag_Model/Rag_Model/doctor_agent/service.py` (after previous agent's edits) tries:
```sql
INSERT INTO appointments
  (patient_id, dentist_id, appointment_date, start_time, end_time, status, notes, created_at)
VALUES …
```
The MySQL `appointments` table has none of the columns `appointment_date`, `start_time`, `end_time`, or `notes`. Insert will throw `Unknown column`. See `database_scheme.sql` lines 400–414.

Same file also runs:
```python
session.execute(text("SELECT user_id FROM dentists WHERE id = :dentist_id"), …)
```
- `session` here is the **PostgreSQL** session, but the table being queried is MySQL-shaped.
- Even on MySQL, `dentists` has no `id` column — its primary key is `user_id`.

**Conf:** H — verified against `OdontoX/database_scheme.sql` and the actual edited file.

### 3.3 OdontoX itself has only one booking funnel
Despite there being two route files (`routes/appointment-booking.routes.js` and `modules/appointments/appointment.routes.js`) both call the same `services/appointment-booking.service.js → bookAppointment()`. So duplicate routes, single logic. Not a correctness risk, only a tidiness risk.

---

## 4. AI Pipeline End-to-End Validation

### 4.1 Patient X-ray + chat flow (the one the user actually uses)

```
Frontend  ChatAssistantPage.tsx
  ├─ POST /api/chats                                 → ChatSession created (MySQL)
  ├─ POST /api/chats/:id/analyze-xray (multipart)    → ai.controller.analyzeXrayHandler
  │     └─ chat.service.analyzeXray
  │           ├─ xray.service.createXray              → xrays row + file persisted
  │           ├─ ai.service.runAnalysisPipeline
  │           │     ├─ providers.yolo.runDentalDetection
  │           │     │     └─ if USE_PY_AI_SERVICE → POST 8001/ai/analyze-xray
  │           │     │         ↳ python_ai_gateway runs YOLO on resolved path
  │           │     ├─ persistAiRun → ai_runs + detections rows
  │           │     ├─ createAnnotatedSvg → uploads/analyses/*.svg
  │           │     └─ report.service.createReport → reports row
  │           ├─ insertMessageRecord (xray_upload, analysis_report, analysis_export)
  │           └─ touchSession
  └─ POST /api/chats/:id/assistant-message           → chat.service.createAgentMessage
        ├─ pulls latest analysis_report from messages
        ├─ ai.agent.service.buildMockAgentReply
        │     └─ providers.chatbot.generateDentalAssistantReply
        │           └─ if USE_PY_AI_RAG_SERVICE → POST 8001/ai/chat-rag
        │               ↳ Chroma retrieve + gpt-4o-mini stream + safety filters
        └─ insertMessageRecord (text)
```

**Validation:**
- ✅ Image is passed by **filesystem path** (`xray.storage_path`), and Python resolves it relative to `PROJECT_ROOT` (auto-detected to repo root). This **only works when both services share a filesystem** — fine for single-host dev, not fine for containers/clusters.
- ✅ Detection output is normalized through `xray-result.mapper.js`.
- ⚠️ `chat_history` is **not** sent from `chatbot.provider.js` to Python (`chatHistory: []` always). The Python side accepts it but never receives real history → multi-turn context is currently lost across the bridge. See Improvements #4.
- ⚠️ `analysis_report` is rendered from MySQL (`messages.content`), but the `latest report` lookup uses `xray_id` only and assumes one chat = one xray scope. If a chat contains two xrays, the wrong report can be attached.

### 4.2 Booking flow (planned but disconnected — currently latent risk only)
- **What works:** the Python LangGraph agent at `8001/ai/scheduling-agent/api/agent/chat` is reachable directly on localhost. Its 5 tools (`find_doctors`, `doctor_profile`, `doctor_availability`, `patient_appointments`, `create_appointment`) read/write only the **PostgreSQL** `dental_agent_db`.
- **What's missing:**
  - No OdontoX route exposes this. `scheduling.provider.js` is implemented but uncalled.
  - No mechanism syncs MySQL dentists → PG `doctors`. Even if the agent were exposed, it would see only its seeded demo data, not OdontoX's real dentists.
  - No mechanism writes PG bookings back to MySQL `time_slots` + `appointments`. If any booking is ever made via the agent, dentists in OdontoX will not see it.
- **Frontend:** No UI calls a "book via AI" endpoint. The OdontoX `appointments` UI uses the slot-based MySQL flow.
- **Today's blast radius:** Because the path has no caller, **no real bookings are silently lost in production**. The risk is **latent** — it activates the moment Phase 3 of `SAFE_INTEGRATION_PLAN.md` lands without Phase 4 also landing. Audit feedback that called this "severe today" was overstated; audit feedback that called this "fine because no one uses it" was understated. The right framing is: *latent but high-impact when activated*.

### 4.3 Treatment plan flow (planned but disconnected)
- **What works:** `8001/ai/treatment-plan` returns deterministic per-detection plans + a simple day-by-day schedule.
- **What's missing:**
  - No OdontoX controller calls `treatment-plan.provider.js`.
  - The OdontoX `treatment-plans` module is for **dentist-authored** plans persisted in MySQL `treatment_plans` + `medications`. It has nothing to do with the AI plan output.
  - The frontend `PatientTreatmentPlanPage.tsx` calls `/api/treatment-plans` (the dentist-authored ones), not the AI one.

---

## 5. Frontend Validation

| Check | Result | Conf |
|---|---|---|
| Frontend talks **only** to OdontoX backend | ✅ Yes — single `apiRequest` helper using `VITE_API_BASE_URL` | H |
| Direct calls to Python gateway from React | ❌ None found (good — clean isolation) | H |
| Public, admin, and dentist apps all share auth/api | ✅ All import `app/lib/api.ts` and `app/lib/auth.ts` | H |
| `dentist/app/services/mockApi.ts` is real or mock | **Real** — despite the filename, it imports `apiRequest` and hits real OdontoX endpoints | H |
| ChatAssistantPage hits `/chats/:id/analyze-xray` and `/chats/:id/assistant-message` | ✅ Confirmed at lines 433, 453 | H |
| ChatAssistantPage links to scheduling agent | ❌ No reference | H |
| Treatment plan page wired to AI plan | ❌ Calls only `/api/treatment-plans` (dentist CRUD) | H |

---

## 6. PROJECT_RULES.md compliance check

| Rule | Status | Evidence |
|---|---|---|
| Do not rewrite working systems | ✅ So far | OdontoX core untouched; only adapters added |
| Minimal invasive changes only | ✅ | Provider+flag pattern is minimally invasive |
| Preserve APIs | ✅ | OdontoX public API unchanged |
| MySQL is source of truth for bookings/doctors/users | ⚠️ **Violated in spirit** | The agent stores its own bookings/doctors/clinics/patients in PG and there's no working sync back |
| PostgreSQL is for LangGraph memory/state | ⚠️ **Overreached** | PG holds full domain rows (doctors, clinics, patients, appointments), not just memory/state |
| Prefer adapters over refactors | ✅ | Provider pattern is exactly this |
| Analyze before coding | ⚠️ | Previous session coded MySQL write-back before validating the schema |
| Never delete files without confirmation | ✅ | Nothing deleted |
| Avoid unnecessary token usage | n/a | |
| Focus on architecture and integrations | ✅ | |

---

## 7. Confidence-Tagged Summary

- **Plan-to-reality structural match:** mostly aligned, with the *important* caveat that the plan is now stale (Phase 5 of `INTEGRATION_START.md` claims completion). `H`
- **AI X-ray + RAG path is end-to-end functional behind a feature flag.** `H`
- **Scheduling and treatment-plan paths are 70% done but the OdontoX side is unwired.** `H`
- **Database boundary is at high risk** because: (a) two booking domains diverge, (b) previous session's sync work targets the wrong schema. `H`
- **Doctor agent code lives in two places** with one version edited. Drift will increase silently. `H`
- **Real OpenAI key is committed in `python_ai_gateway/.env`** and that path is not in any `.gitignore`. `H` — see CRITICAL_RISKS.md.

---

## 8. What I Would Tell a New Engineer in One Paragraph

> The product spine is OdontoX (Express + MySQL + React); it is the single source of truth for users, dentists, and clinics. There's an HTTP adapter (`integration/python-ai.client.js`) that proxies four AI calls to a separate FastAPI service (`python_ai_gateway/`). Two of those four (`yolo`, `rag-chat`) are wired into real user flows; the other two (`scheduling-agent`, `treatment-plan`) are implemented and ready but no OdontoX controller imports them yet — they are *cold*, not broken. The LangGraph agent has its own PostgreSQL database for doctors/clinics/appointments; a previous session also bolted on a half-finished MySQL write-back attempt, but that lives only in the dormant `Rag_Model/Rag_Model/doctor_agent/` copy and is not on the active call path. Treat that sync layer as untrusted until rewritten per Phase 4. Never call the Python gateway from the browser; always route through the Node backend.
