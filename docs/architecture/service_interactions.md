# Service Interactions

## What
Concrete request paths between components.

## Core Interaction Matrix
| Source | Target | Endpoint / Call | Purpose |
|---|---|---|---|
| Frontend | Backend | `/api/auth/*` | login/register/profile bootstrap |
| Frontend | Backend | `/api/chats/:id/analyze-xray` | upload + trigger analysis |
| Frontend | Backend | `/api/ai/chat-stream` | streaming assistant response |
| Frontend | Backend | `/api/dentists/me/ai/*` namespace | Doctor AI upload/analyze/output/PDF/feedback and persisted clinical chats without reusing patient `/api/chats` |
| Backend | Python gateway | `POST /ai/chat-rag` | RAG non-stream response |
| Backend | Python gateway | `POST /ai/chat-rag/stream` | RAG SSE stream |
| Backend | Python gateway | `POST /ai/doctor-chat-rag` | Doctor-specific clinical chat response |
| Backend | Python gateway | `POST /ai/analyze-xray` or multipart | YOLO analysis |
| Backend | Python gateway | `POST /ai/treatment-plan` | AI treatment plan suggestion |
| Backend | Python gateway | `POST /ai/scheduling-agent/api/agent/chat` | scheduling assistant |
| Agent | Backend | `POST /api/internal/ai-bookings` | commit booking to OdontoX |
| Public frontend | Public frontend | `#model`, `#features`, `/#model`, `/#features` | landing section navigation handled client-side after React Router route/hash rendering |
| FAQ page | `PublicSupportWidget` | controlled open state + optional prefill | contact support and demo-intent public support chat without a new backend route |
| `PublicSupportWidget` | Backend | `POST /api/support/public/chat` | public Customer Care chat; frontend shows a temporary assistant loading bubble while waiting for the reply |
| Dentist login logo | Public frontend | `/` | dentist login branding navigates back to public home |
| Dentist sidebar logo | Dentist frontend | `/dentist` | internal dentist branding navigates to dentist dashboard |
| Dentist dashboard | Frontend state | `recentActivity.slice(0, 5)` + toggle | shows latest 5 Recent Activity items by default, with client-side `View All` / `Show Less` |
| Patient AI chat sidebar | Backend | `/api/chats`, `/api/chats/:chatId/pin`, `/api/chats/:chatId/archive`, `DELETE /api/chats/:chatId` | patient saved AI chat list, pin/unpin, and soft archive/delete |
| Patient Treatment Planning tab | Backend | `GET/POST /api/patients/me/medication-schedules`, `PUT/DELETE /api/patients/me/medication-schedules/:scheduleId/occurrences/:occurrenceDate` | recurrence-series medication schedules plus occurrence-level edit/delete overrides |
| Dentist Patients page | Backend | `GET /api/dentists/me/patient-search` | merged local/backend registered-patient search; assigned dentists can find clinic patients and registered unassigned patients; unassigned dentists receive empty data with `meta.search_unavailable_reason=clinic_unassigned` |
| Dentist Review Queue modal | Backend | `GET /api/dentists/me/specialists` | loads active same-clinic referral targets, excluding current dentist |
| Dentist Review Queue modal | Backend | `POST /api/dentists/me/xrays/:xrayId/referrals` | creates referral using existing storage after same-clinic target validation |
| Admin Doctor Control | Backend | `POST /api/admin/doctors/:dentistId/slots/preview` | previews dated appointment slots from weekly schedules without inserting rows |
| Admin Doctor Control | Backend | `POST /api/admin/doctors/:dentistId/slots/generate` | explicitly inserts only missing dated appointment slots for a dentist/date range |

## Request-flow Notes
- Frontend API/image/PDF URLs should be built through `toApiUrl` in
  `OdontoX/frontend/app/lib/api.ts`. The helper normalizes
  `VITE_API_BASE_URL`, defaults unset values to `http://localhost:5000/api`,
  appends `/api` when the configured base omits it, and strips duplicate
  leading `/api` from caller paths. This keeps both current API-root-relative
  backend paths (`/reports/:id/pdf`) and old persisted `/api/...` paths from
  producing missing `/api` or `/api/api/...` URLs.
- Backend AI stream endpoint throws 503 when stream unavailable (`OdontoX/backend/src/modules/ai/ai.controller.js:197-199`).
- Frontend stream handler catches errors and falls back to non-stream assistant endpoint (`OdontoX/frontend/app/components/ChatAssistantPage.tsx:622-637`).
- Internal booking endpoint requires `X-Internal-Auth` + valid booking grant (`OdontoX/backend/src/modules/internal/internal.controller.js:19-35`).
- Public landing navigation is frontend-only. `Our AI Model` maps to `#model` / `AI-Assisted Dental X-ray Analysis`; `Features` maps to `#features` / `Designed for Dental Professionals`. Login/signup links use `/#model` and `/#features`, and the landing page scrolls after route navigation/render.
- FAQ support CTAs are frontend-only and reuse `PublicSupportWidget`: contact opens support chat, while schedule demo opens support chat with a demo-intent prefill. There is no new support-ticket, calendar, or backend API dependency in this patch.
- Public Customer Care chat loading is handled entirely in `PublicSupportWidget`.
  After the user sends a message, the widget immediately renders a temporary
  assistant bubble. English-dominant messages show `Thinking...`; Arabic-dominant
  messages show `جارٍ الرد...`. The loader is replaced by the real bot reply on
  success, or by a short retry/failure message in the detected language on
  request failure. Backend and Python customer-care behavior were not changed.
- Public/patient OdontoX branding is centralized through `OdontoXBrand`, which reuses the existing doctor "O" logo asset. Doctor UI branding remains unchanged.
- Dentist login branding now links to `/`, while internal dentist sidebar branding links to `/dentist`; styling and layout are unchanged.
- Dentist Dashboard Recent Activity is still sourced from `/api/dentists/me/dashboard`.
  The frontend shows the first 5 items by default and expands/collapses older
  returned items client-side, so the backend query and response contract are
  unchanged.
- Patient AI saved chats use the generic patient `/api/chats` namespace, not
  Doctor AI routes. Summaries include `is_pinned`, lists sort pinned first, and
  pin/unpin writes `chat_sessions.is_pinned`.
- Patient AI delete/archive is soft archive only: `DELETE /api/chats/:chatId`
  and `PATCH /api/chats/:chatId/archive` set `status='closed'`; messages remain
  stored.
- Dentist patient invite search remains clinic-scoped. If a dentist is not
  assigned to a clinic, the backend returns an empty successful response with
  `meta.search_unavailable_reason = clinic_unassigned`, and the frontend shows a
  friendly notice. Invite creation still requires clinic assignment.
- Dentist Patients search merges local page rows with backend registered-patient
  lookup results, de-duplicates them, and searches safe exposed fields such as
  name, email, phone, date of birth when available, and clinic/assignment
  context. Assigned dentists can search within their clinic and registered
  patients not assigned to a clinic.
- Patient Treatment Planning medication schedules are recurrence series. The
  frontend expands occurrences by date from `start_date`, `duration_days`, and
  selected weekdays, then filters the visible week. Per-date edits/deletes are
  persisted as rows in `medication_schedule_occurrence_overrides`; deleting one
  calendar box must not call the series-level delete route.
- Dentist PatientDetail protected images are not loaded through raw upload paths.
  X-ray cards use `/xrays/:id/file`; AI-result raw images use
  `/xrays/:xray_id/file` when available. The dentist frontend fetches those
  images with the dentist JWT and renders blob URLs. If backend authorization
  denies access or the file is unavailable, the UI shows an image-unavailable
  fallback. Backend authorization remains the source of truth, and uploads are
  not exposed publicly.
- Doctor AI Phase A must call the existing AI provider/model pipeline through doctor-owned backend endpoints, not through patient chat routes. Doctor standalone uploads must not be written to patient `xrays`; results are private to the owning doctor and admins.
- Doctor AI clinical chats are persisted through `/api/dentists/me/ai/chats*`, not patient `/api/chats`. They auto-create when analyzing an X-ray or sending the first chatbot message.
- Doctor AI chats reuse `chat_sessions`/`messages` with `type='ai'`, owning `dentist_id`, `patient_id=NULL`, and `clinic_id=NULL`.
- Analysis-created chats write a `doctor_ai_analysis` metadata message containing `doctor_ai_analysis_id`, `ai_run_id`, and `original_filename`; the backend resolves chat context from provided owned analysis id, persisted chat metadata, or the latest owned Doctor AI analysis.
- `chat_sessions.is_pinned` supports pin/unpin and pinned-first sorting. Rename updates `title`; archive/delete sets `status='closed'`.
- Doctor-private AI sessions are blocked from generic session/message access for non-owning users. The only schema change for these improvements is `chat_sessions.is_pinned`, documented in `OdontoX/backend/config/alter-chat-sessions-doctor-ai-pinning.sql`.
- Review Queue `Refer to Specialist` uses an in-app modal instead of
  `prompt()`. The modal loads `GET /api/dentists/me/specialists`, filters
  locally, requires a selected same-clinic dentist and reason, accepts optional
  notes, and cancels without side effects.
- Referral creation still uses the existing dentist workspace referral endpoint
  and existing `to_specialist_email` storage. The backend validates that the
  selected target is active, same-clinic, and not the current dentist before
  storing the referral. No schema change was made.
- Doctor Control slot generation keeps recurring availability and dated booking
  inventory separate. Weekly `schedules` define working days, off days, shifts,
  slot duration, and breaks; dated `time_slots` remain the concrete bookable
  rows used by booking flows and the Scheduling Assistant.
- Admin schedule edits do not create slots automatically. An admin must
  explicitly preview and then generate slots for a selected dentist/date range
  through Doctor Control.
- Slot preview computes candidates only. It reports working-date count,
  off-day skips, duplicate existing intervals, booked/blocked conflicts, and
  duplicate weekly schedule warnings without inserting rows.
- Slot generation re-runs server-side validation and inserts only missing rows
  with `status='available'`, `type='appointment'`, `version=1`, and
  `patient_id=NULL`. Existing rows are never overwritten.
- Existing booked/blocked intervals are skipped, and duplicate intervals are
  skipped even when the existing legacy row has `type=NULL`.
- Duplicate weekly schedule rows block generation. Dentists without clinic
  assignment cannot generate slots, and past date ranges are rejected.
- Generated slots are visible to the Scheduling Assistant MySQL read-through
  because it filters for appointment slots and generated rows explicitly set
  `type='appointment'`.

## Risks
- Feature-flag mismatch across services.
- Internal auth token mismatch breaks all cross-service calls.
- Slot generation currently has no database unique constraint for
  `(dentist_id, slot_date, start_time, end_time)`, so concurrent generate
  requests still need a future schema-level guard.

See [[docs/architecture/system_overview.md]] and [[docs/flows/rag_chat_flow.md]].
