# Integration Status Report

> Status legend
> - ✅ **Integrated** — wired into a real user-facing flow and verified by reading the call chain.
> - 🟡 **Partial** — code exists, contract is defined, but the last hop (controller / UI / data path) is missing or unsafe.
> - ❌ **Disconnected** — code exists but no caller; or planned but absent.
> - 🆕 **Bonus** — implemented but not in `ReadAllProject.md`.

Each row lists **owning component**, **current state**, and **what's missing for full integration**.

> **Post-audit clarification (terminology).** An external audit objected to the term *"dead code"* applied to `scheduling.provider.js` and `treatment-plan.provider.js`. The technical assessment is unchanged — repo-wide `grep` confirms zero controller imports — but the wording has been softened throughout this document to *"implemented but uncalled by any controller"*, since these providers follow the working `yolo`/`chatbot` pattern and only need a route handler to become live.

---

## 1. Frontend ⇄ OdontoX Backend

| Capability | Status | Path | Missing for full integration |
|---|---|---|---|
| Auth (signup / login / Google OAuth) | ✅ | `/api/auth/*`, `/api/oauth/*` | — |
| Profile & complete-profile | ✅ | `/api/profile`, `/api/users/*` | — |
| Chat session CRUD | ✅ | `/api/chats`, `/api/chats/:id/messages`, `/api/chats/:id/archive` | — |
| X-ray upload + analysis (chat-bound) | ✅ | `POST /api/chats/:id/analyze-xray` | — |
| Stand-alone X-ray analyze | 🟡 | `POST /api/ai/analyze` | UI never calls this; chat-bound flow is the only path |
| Assistant follow-up Q&A | ✅ | `POST /api/chats/:id/assistant-message` | — |
| AI run / detection inspection | 🟡 | `GET /api/ai/runs/:id`, `…/detections`, `/api/ai/xrays/:id/results` | UI does not surface these — they're available but unused |
| Annotated image and PDF | ✅ | `/api/reports/:id/annotated-image`, `/api/reports/:id/pdf` | Returned as message URLs and rendered |
| Public marketing chatbot | ✅ | `/api/support/public/welcome`, `/api/support/public/chat` | Pure JS rule-based; consciously not the RAG chat |
| Customer-care tickets | ✅ | `/api/support/tickets/*` | — |
| Manual treatment-plan CRUD (dentist) | ✅ | `/api/treatment-plans/*` | — |
| **AI-suggested treatment-plan** | ❌ | (no route) | Need adapter that wraps `treatment-plan.provider.js` |
| **AI scheduling chat (book by talking)** | ❌ | (no route) | Need adapter that wraps `scheduling.provider.js` |
| Appointments (slot-based) | ✅ | `/api/schedules`, `/api/slots`, `/api/appointments`, `/api/appointments/book` | Two routes call the same service — consolidate later |
| Notifications | ✅ | `/api/notifications/*` | — |
| Admin dashboard / clinic / dentist mgmt | ✅ | `/api/admin/*`, `/api/clinics/*`, `/api/dentists/*` | — |
| Dentist workspace | ✅ | `/api/dentists/*` (workspace router) | — |
| Activity logs, AI feedback, message reports | ✅ | each module's routes | — |

---

## 2. OdontoX Backend ⇄ Python AI Gateway

| AI Capability | Adapter | Provider | Wired into a controller? | Real-world status |
|---|---|---|---|---|
| YOLO X-ray detection | `analyzeXrayViaPython` (client) + `xray-result.mapper.js` | `yolo.provider.js` | ✅ via `ai.service.runAnalysisPipeline` | ✅ **Integrated**. Default flag `USE_PY_AI_SERVICE` is `false` in `.env.example` but `true` in actual `.env`. |
| RAG chat | `chatRagViaPython` | `chatbot.provider.js` (+ `chatbot.mock.js`) | ✅ via `agent.service.buildMockAgentReply` → `chat.service.createAgentMessage` | ✅ **Integrated** when `USE_PY_AI_RAG_SERVICE=true`. ⚠️ `chat_history` is hard-coded to `[]` — agent has no memory across turns. |
| Scheduling agent (LangGraph) | `schedulingChatViaPython` | `scheduling.provider.js` | ❌ no controller imports `getSchedulingReply` | 🟡 **Partial** — provider is implemented but uncalled by any controller. Verified by grep. |
| Treatment plan generator | `treatmentPlanViaPython` | `treatment-plan.provider.js` | ❌ no controller imports `getTreatmentPlan` (the AI provider) | 🟡 **Partial** — provider is implemented but uncalled. ⚠️ Note: there is an unrelated same-named function `getTreatmentPlan` in `modules/treatment-plans/` for *manual dentist plans* — that one is heavily used; do not confuse the two. |
| Scheduling agent direct REST | (none — sub-app mounted) | — | ❌ frontend never reaches it | 🟡 Reachable via direct port 8001 only. |

**Verification commands used:**
```bash
grep -R "getSchedulingReply\|getTreatmentPlan\|generateDentalAssistantReply" OdontoX/backend/src
```
- `generateDentalAssistantReply` → 4 hits (used).
- `getSchedulingReply` → exported only.
- `getTreatmentPlan` → only same-named exports in unrelated `treatment-plan.controller.js`/`treatment-plan.service.js` (manual plans, MySQL).

---

## 3. Python AI Gateway internal integration

| Inside `python_ai_gateway/app.py` | State | Notes |
|---|---|---|
| Health endpoint reports rag/scheduling status | ✅ | Returns `rag_status`, `scheduling_status` |
| Request-id middleware + structured logs | ✅ | Adds `X-Request-ID` |
| YOLO model auto-discovery | ✅ | Three candidate paths |
| RAG components (Chroma + LLM) lazy init at import | ✅ | Falls back to `_RAG_AVAILABLE=False` if libs missing |
| Treatment-plan endpoint | ✅ | Static lookup table with 7 conditions |
| LangGraph agent mount at `/ai/scheduling-agent` | ✅ | `app.mount("/ai/scheduling-agent", doctor_agent_app)` |
| Doctor agent uses **its own** PostgreSQL DB | ✅ | `dental_agent_db`; same engine inside the gateway |

---

## 4. Database integration

| Boundary | State | Notes |
|---|---|---|
| OdontoX MySQL: users, dentists, patients, clinics, appointments, time_slots, schedules, chats, xrays, ai_runs, detections, reports, treatment_plans, etc. | ✅ Source of truth for product data | Schema is clean and consistent |
| LangGraph PostgreSQL: clinics, doctors, doctor_availability_rules, patients, appointments | ✅ Source of truth for *agent's view* | Independent autoincrement IDs — **not aligned** with MySQL IDs |
| Chroma vector DB | ✅ | At `Rag_Model/Rag_Model/chroma_db`. Also referenced via `python_ai_gateway/Rag_Model/Rag_Model/chroma_db` (likely a copy) |
| MySQL → PostgreSQL sync (dentists, patients, clinics) | ❌ **Broken (dormant)** | `db_sync.py` exists in `Rag_Model/Rag_Model/doctor_agent/`, has SQL syntax bug (`text("""""`) and assumes MySQL primary key `dentists.id` which doesn't exist. Never executed against the *active* `python_ai_gateway` copy. **Verified absent in the active path:** `grep "from doctor_agent\.db_sync\|from \.db_sync" python_ai_gateway/` → 0 matches. |
| PostgreSQL → MySQL appointment write-back | ❌ **Broken (dormant)** | Logic injected into `Rag_Model` copy of `service.py` (lines 301–367) references columns that don't exist in MySQL `appointments` and uses the wrong session object. The **active** `python_ai_gateway/doctor_agent/service.py` does **not** contain this code (verified by grep for `mysql_booking_success` → 0 matches in the active path). |
| ⚠️ Audit-claimed `_SYNC_ENABLED` guard on broken code | ❌ **Does not exist** | Repo-wide `grep -R "_SYNC_ENABLED\|AGENT_MYSQL_WRITEBACK" .` returns **zero hits**. The audit either confused a *recommendation* in `SAFE_INTEGRATION_PLAN.md` Phase 0 with an implementation, or hallucinated. The broken code is dormant only because nothing imports it — not because of any guard. |
| OdontoX MySQL events that should trigger sync | ❌ | No hook anywhere in `dentist.service.js`, `patient.service.js`, `clinic.service.js`, `admin.service.js` |

---

## 5. Authentication & Authorization integration

| Concern | Status | Notes |
|---|---|---|
| OdontoX auth (`/api/auth/*`) protected with `authMiddleware` | ✅ | JWT-based |
| `requirePhoneMiddleware` enforces complete profile | ✅ | Mounted on most authenticated routers |
| Role middleware (`patient`, `dentist`, `admin`) | ✅ | Used on appointment-create, treatment-plan-create, etc. |
| Python AI gateway authentication | ❌ | Gateway is wide open on `127.0.0.1:8001`. No shared secret, no JWT pass-through. Acceptable only on localhost. **Risk if exposed.** |
| Patient identity propagation to LangGraph agent | ❌ | `schedulingChatViaPython` accepts `patientPhone`/`patientName` but nothing in OdontoX populates them (and there is no caller anyway). |
| CSRF / origin checks | ⚠️ | OdontoX uses `cors()` with default config (open). Tighten before production. |

---

## 6. Observability / Operations

| Aspect | State | Notes |
|---|---|---|
| Backend logging | 🟡 | `console.log` only in `app.js`. No structured logger. |
| Python gateway structured logs | ✅ | Includes request id |
| Backend health endpoint | ✅ | `/api/health` |
| Python gateway health endpoint | ✅ | `/health` returns rag/scheduling status |
| Smoke test script for Python gateway | ✅ | `python_ai_gateway/smoke_test.py` covers 5 endpoints |
| Smoke test script for OdontoX | ❌ | None present |
| End-to-end integration test | ❌ | Plan claims Phase 4 done; no test artifact found |
| Metrics / tracing | ❌ | None |
| Error monitoring (Sentry / similar) | ❌ | None |

---

## 7. Cross-cutting concerns

| Concern | State | Notes |
|---|---|---|
| Image transfer between Node and Python | 🟡 | By **filesystem path**, not bytes. Works only when both processes share a disk. Will break in any container/Kubernetes deployment unless a shared volume is mounted. |
| YOLO model file location | 🟡 | Three candidate paths searched. Convention is unclear — pick one canonical path. |
| Chroma DB location | 🟡 | Same — referenced from two relative paths (`Rag_Model/Rag_Model/chroma_db` and `python_ai_gateway/Rag_Model/Rag_Model/chroma_db`). |
| Multi-tenancy / clinic isolation in Python AI | ❌ | Agent treats DB as global; no clinic-scope filter. OdontoX *is* multi-clinic. |
| Localization (Arabic/English) | ✅ | Detected per message in RAG, system prompt enforces matching |
| AI disclaimer in responses | ✅ | Both Node-side report and Python RAG prompt include it |

---

## 8. The four "Plan section 5" goals — current scoring

| Goal in `ReadAllProject.md` §5 | Score | Notes |
|---|---|---|
| 1. Keep OdontoX as primary shell | 10 / 10 | Done correctly |
| 2. Extract Python AI service with 4 endpoints | 9 / 10 | All 4 endpoints exist, mounted correctly. -1 for stale Chroma path duplication |
| 3. Replace OdontoX mock providers | 6 / 10 | 2 of 4 wired to controllers; the other 2 are exported into the void |
| 4. Unify model / classes | 8 / 10 | Class names match; model path resolution is fuzzy |
| 5. Unify safety policy | 9 / 10 | Done in RAG; public marketing chat has different (acceptable) model |
| 6. Unify data layer strategy | 3 / 10 | Option B chosen but sync layer is broken; bookings invisible to MySQL |

---

## 9. Quick "what would break if I removed X today?"

| Component | If removed today, what breaks? |
|---|---|
| `OdontoX/backend` | Everything |
| `python_ai_gateway/` (or service down) | YOLO + RAG fall back to mocks (works but degraded). Direct scheduling-agent UI (none) — no impact. |
| `Rag_Model/Rag_Model/doctor_agent/` (the original) | Nothing live — the active copy is in `python_ai_gateway/doctor_agent/`. The `db_sync.py` and edited `service.py` here are unused. |
| `Rag_Model/Rag_Model/chatbot_app.py` | Nothing live — RAG logic was ported into `python_ai_gateway/app.py` |
| `recomendation-system/` | Training notebook only — runtime is unaffected |
| `integration_bridge/` | Nothing — docs only |
| Frontend `dentist/` or `admin/` apps | Their respective UIs only |
| `.env` files | Services won't connect to DBs / OpenAI |

This is your **safe-to-touch / dangerous-to-touch map**.
