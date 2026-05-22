# AI Module Map

## What
AI-related components across backend and python gateway.

| Layer | Component | File |
|---|---|---|
| Backend provider | YOLO dispatch + fallback | `/OdontoX/backend/src/modules/ai/providers/yolo.provider.js` |
| Backend provider | RAG chat sync + stream + fallback | `/OdontoX/backend/src/modules/ai/providers/chatbot.provider.js` |
| Backend provider | Doctor AI clinical chat + fallback | `/OdontoX/backend/src/modules/doctor-ai/doctor-chatbot.provider.js` |
| Backend service | Doctor AI analysis, feedback, and persisted clinical chat sessions | `/OdontoX/backend/src/modules/doctor-ai/doctor-ai.service.js` |
| Backend provider | Scheduling + fallback | `/OdontoX/backend/src/modules/ai/providers/scheduling.provider.js` |
| Backend provider | Treatment-plan + fallback | `/OdontoX/backend/src/modules/ai/providers/treatment-plan.provider.js` |
| Backend mock | Treatment-plan mock (matches gateway shape) | `/OdontoX/backend/src/modules/ai/providers/treatment-plan.mock.js` |
| Backend rule engine | Patient X-ray Recommendations deterministic condition grouping, label normalization, safety sanitizer | `/OdontoX/backend/src/modules/chats/chat.service.js` |
| Backend service helper | `getAiRunFindings` — enriches detections with bbox from report | `/OdontoX/backend/src/modules/ai/ai.service.js:361-396` |
| Backend integration | HTTP client to Python gateway | `/OdontoX/backend/src/integration/python-ai.client.js` |
| Frontend shared viewer | Interactive X-ray image + polygon viewer | `/OdontoX/frontend/app/components/XrayViewerModal.tsx` |
| Dentist frontend | Doctor AI upload/output/PDF/feedback page | `/OdontoX/frontend/dentist/app/components/Chat.tsx` |
| Admin frontend | Doctor AI feedback review page | `/OdontoX/frontend/admin/app/dev/DevDoctorAiFeedbackPage.tsx` |
| Python gateway | FastAPI AI endpoints | `/python_ai_gateway/app.py` |
| Python gateway | Patient RAG chat medication guard, semantic router Phase 1, conversation state, follow-up response policy, and sanitizer | `/python_ai_gateway/app.py` |
| Python gateway | Doctor-specific clinical RAG endpoint, prompt, medication guard/sanitizer, red-flag escalation/deduplication, and out-of-domain refusal | `/python_ai_gateway/app.py` |
| Gateway: treatment templates | `TREATMENT_TEMPLATES` blueprint dict + helpers | `/python_ai_gateway/app.py:1012-1758` |
| Gateway: clinical engine port | `_generate_clinical_report` (from `recommendation.py`) | `/python_ai_gateway/app.py:913-987` |
| Scheduling agent | LangGraph tools and planner | `/python_ai_gateway/doctor_agent/agent.py` |
| Source scripts (integrated, not run) | Severity + procedure design references | `/recomendation-system/recommendation.py`, `/recomendation-system/add.py` |

## Why
Documents where fallback decisions, provider boundaries, and treatment-plan blueprints are enforced.

## Patient RAG Chat Routing
Patient `/ai/chat-rag` and `/ai/chat-rag/stream` share a layered routing and
memory path.

- Deterministic medication/prescription/dosage guard runs before all routing.
- Standalone greetings and smalltalk are answered before out-of-scope refusal.
- The legacy classifier still computes an old route as a fallback.
- The conversation state builder tracks thread mode, X-ray availability, active
  findings, a bounded summary, latest question, follow-up intent, and
  concise-answer mode.
- `PATIENT_SEMANTIC_ROUTER=false` by default. When enabled, an LLM JSON router
  can choose `dental_rag`, `refuse_unrelated`, or `medication_guard` using the
  conversation state.
- If semantic routing is unavailable or low-confidence, the old classifier is
  used. Ambiguous follow-ups in an existing dental/X-ray thread are routed to
  RAG unless clearly unrelated or medication-related.
- X-ray follow-ups use response policy instructions to avoid repeating full
  findings, counts, and disclaimers unless full details are explicitly requested.
- Patient tone policy keeps responses concise, natural, calm, practical,
  patient-friendly, and less repetitive while preserving medication and
  diagnosis safety.
- Arabic input produces Arabic replies, English input produces English replies,
  and mixed-language input follows the dominant language while tolerating
  Arabic dialect.
- Streaming is buffered SSE: the gateway sanitizes full output before emitting a
  `data:` event.
- Doctor AI and Customer Care are separate flows and were not changed by this
  patient-chat refinement.

## Patient X-ray Recommendations
Patient X-ray Recommendations are a patient-facing rule engine attached to the
Patient AI Assistant report card.

- The system is deterministic/rule-based and does not call OpenAI, the Python
  gateway, an LLM, or any token-consuming service.
- The endpoint, persistence, and duplicate-prevention behavior stay in the
  patient chat namespace.
- Recommendations are separate from Treatment Plan generation. Treatment Plan
  behavior, Doctor Review, PDF export, and View Output are not changed by
  recommendation generation.
- Findings are grouped by condition type instead of listed individually.
- AI labels are normalized into patient-friendly language:
  - `Caries` -> possible tooth decay.
  - `Filling` -> existing dental filling.
  - `Root Canal` -> previously treated tooth/root canal area.
  - `Impacted` -> possible impacted tooth.
  - periodontal, bone, and gum labels -> gum or bone support concern.
- The rule engine produces condition-aware advice for caries, fillings,
  impacted teeth, gum/bone support concerns, and no-findings preventive care.
- Safe priority labels are used: `Routine follow-up`,
  `Follow-up recommended`, `Dental visit recommended soon`, and
  `Urgent care if symptoms appear`.
- `What the AI noticed` is capped to concise grouped summaries.
- Medication names, dosages, prescription language, and final-diagnosis claims
  are guarded against by deterministic wording plus a backend sanitizer.
- Disclaimer: `These recommendations support—but do not replace—a dentist’s examination.`
- Arabic output remains supported with natural Arabic copy and the equivalent
  disclaimer: `هذه التوصيات تساعدك على فهم النتيجة، لكنها لا تغني عن فحص طبيب الأسنان.`

## Doctor AI Assistant Direction
Doctor AI Assistant is a separate product workflow from Patient AI Assistant.

- Do not reuse patient `/api/chats` endpoints directly for doctor AI.
- Do not store doctor standalone uploads in patient `xrays`.
- Reuse the AI model/provider pipeline where safe: YOLO provider, Python gateway integration, production detection filtering, annotated output/report payload helpers, and PDF generation patterns.
- Keep ownership separate: doctor AI analyses should be stored in `doctor_ai_analyses` or equivalent doctor-owned storage.
- Doctor-private analyses should be visible only to the owning doctor and admins.
- Patient analyses remain private unless explicitly shared/requested through the patient doctor-review workflow.

Implemented Phase A:
- Doctor X-ray upload/analyze endpoint.
- Doctor-private analysis storage in `doctor_ai_analyses`.
- View Output with the shared interactive `XrayViewerModal`.
- Export PDF.
- Doctor model feedback tied to image/result/report references.
- Admin AI feedback review page/section.
- No doctor chatbot.

Current Doctor View Output behavior:
- The dentist page reuses `XrayViewerModal`, the same interactive viewer used by patient AI report output.
- The viewer loads the doctor-owned raw image endpoint (`/api/dentists/me/ai/analyses/:id/image`) as the background image and renders overlays dynamically from `reportPayload.findings`.
- Supported interaction matches the patient viewer: zoom, pan, hover detections, click detections, and side findings panel.
- Export PDF and feedback are unchanged.
- No backend changes were required for the viewer reuse because doctor analysis report payloads already contain polygon `points`, confidence, `mask_source`, and finding metadata.
- Privacy remains enforced by the authenticated doctor-owned image endpoint; sharing the viewer component does not share patient storage, patient chats, or patient X-ray ownership.

Current Admin Doctor AI Feedback review behavior:
- The admin page lists doctor-submitted model feedback with safe doctor info, feedback text/rating, protected image previews, analysis metadata, and AI result summaries.
- Protected preview images fetch through authenticated admin feedback endpoints and show explicit loading and `Preview unavailable` states.
- Feedback cards show doctor name, email, phone when present, submitted time, and rating badge.
- Analysis metadata includes analysis id, optional AI run id, original filename, and analysis created time.
- The AI result section shows summary, finding count, up to 6 findings, `+N more`, and an analysis-unavailable state when the joined analysis is missing.
- No backend, routing, security, or feedback submission behavior changed for this polish.

Current Phase B chatbot behavior:
- Doctor AI clinical chat is separate from the patient chatbot and uses dentist-scoped endpoints; it does not reuse patient `/api/chats`.
- Chat context comes from the doctor's selected/current analysis or latest private `doctor_ai_analyses` row owned by that dentist.
- The Python gateway uses a separate doctor clinical prompt instead of the patient `SYSTEM_PROMPT`.
- Doctor AI replies in the dominant language of the doctor's latest message: Arabic questions produce Arabic clinical responses, and English questions produce English clinical responses.
- The doctor prompt avoids overclaiming severity unless severity is explicitly present in the analysis context.
- The prompt uses cautious clinical wording such as `suggestive of`, `may indicate`, `requires clinical correlation`, and `based on the AI findings`.
- Doctor AI has a Doctor-specific medication guard before RAG/LLM. Requests for
  exact antibiotics, medication names, dosages, prescription instructions, or
  patient-specific regimens return a safety refusal with a clinical framework.
- Doctor AI has a post-generation medication sanitizer that removes common
  medication names, dosages, frequencies, and prescription instructions if they
  appear in generated output.
- Doctor AI red-flag handling treats facial swelling + fever + difficulty
  swallowing as urgent. The response starts with emergency/oral-maxillofacial
  evaluation, then gives one after-stabilization plan covering exam/imaging,
  source control/drainage, and medication selection only through in-person
  clinician judgment and local guidelines.
- Doctor AI red-flag output is de-duplicated so the urgent escalation and
  exam/imaging/source-control guidance are not repeated by later LLM text.
- Doctor AI refuses clearly out-of-domain requests such as coding while
  preserving clinical reasoning for normal dental treatment-planning questions.
- Patient chatbot behavior was not changed.
- Doctor AI chat history persists automatically when a dentist analyzes an X-ray or sends the first chatbot message.
- Doctor AI chat history uses existing `chat_sessions` and `messages` with `type='ai'`, `dentist_id` set to the owning dentist, `patient_id=NULL`, and `clinic_id=NULL`.
- Analysis-created chats persist a real `doctor_ai_analysis` metadata message with `doctor_ai_analysis_id`, `ai_run_id`, and `original_filename`.
- The backend infers analysis context from the provided owned `analysis_id`, persisted chat metadata, or the latest owned Doctor AI analysis, in that order.
- `chat_sessions.is_pinned` supports pin/unpin and pinned-first sorting; migration SQL is `OdontoX/backend/config/alter-chat-sessions-doctor-ai-pinning.sql`.
- The dentist frontend can reload previous Doctor AI chats after refresh, uses a scrollable saved-chat list without the old 8-chat limit, and supports rename, pin/unpin, and archive/delete.
- Archive/delete is soft delete through `chat_sessions.status='closed'`.
- Doctor-private AI sessions are protected from generic session/message access for non-owning users.
- Admin chat review/audit remains out of scope.

## How treatment-plan templates work
- `TREATMENT_TEMPLATES` is a dict keyed by `(canonical_condition, severity_label)`. Severity `None` is a wildcard match for every severity (used by existing-restoration findings).
- Each entry holds `phase`, `priority`, `sessions[]` (each with `title`, `steps`, `duration_minutes`, `wait_days_after`, `reasoning`), and `follow_up[]`.
- Adding a new condition or severity only requires extending this dict — no other code references condition strings directly.

## Risks
- Provider fallback to mock can hide upstream outages.
- Streaming path behavior depends on `USE_PY_AI_RAG_SERVICE` and `STREAM_RAG`.
- Treatment-plan: `treatment-plan.mock.js` and the gateway endpoint must stay in lockstep on response shape — divergence breaks the FE in dev mode.
- The `recomendation-system/` source scripts are kept for traceability; they are **not** wired into any runner. Running them as Flask apps would conflict with the Node backend port (5000).
- Patient semantic routing Phase 1 still has a heuristic fallback, lightweight
  follow-up intent, heuristic language detection, and buffered SSE. Future Phase
  2 should improve semantic authority, memory summaries, and retrieval/reranking.

See [[docs/flows/rag_chat_flow.md]] and [[docs/flows/treatment_plan_flow.md]].
