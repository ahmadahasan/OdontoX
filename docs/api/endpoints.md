# API Endpoints Inventory

All backend endpoints are mounted under `/api` (`/OdontoX/backend/src/app.js:24`).

## Public / Auth / Profile
| Method | Path |
|---|---|
| GET | `/api/health` |
| GET | `/api/debug` |
| POST | `/api/auth/register` |
| POST | `/api/auth/doctors` (admin) |
| POST | `/api/auth/patient/login` |
| POST | `/api/auth/dentist/login` |
| POST | `/api/auth/admin/login` |
| POST | `/api/auth/login` (deprecated; rejects portal logins) |
| GET | `/api/auth/me` |
| POST | `/api/auth/google` |
| POST | `/api/users/complete-profile` |
| GET | `/api/profile` |
| PUT | `/api/profile` |
| GET | `/api/profile/picture` |
| GET | `/api/profile/picture/:userId` |
| PUT | `/api/profile/password` |
| GET/PUT | `/api/settings/privacy` |

## Chat / AI Assistant
| Method | Path |
|---|---|
| POST/GET | `/api/chats` |
| PATCH | `/api/chats/:chatId/pin` |
| DELETE | `/api/chats/:chatId` |
| PATCH | `/api/chats/:chatId/archive` |
| POST/GET | `/api/chats/:chatId/messages` |
| POST | `/api/chats/:chatId/analyze-xray` |
| POST | `/api/chats/:chatId/xray-recommendations` |
| POST | `/api/chats/:chatId/assistant-message` |
| POST | `/api/chats/:chatId/agent-message` |
| POST | `/api/ai/analyze` |
| POST | `/api/ai/chats/:chatId/analyze-xray` |
| POST | `/api/ai/chats/:chatId/assistant-message` |
| GET | `/api/ai/runs/:runId` |
| GET | `/api/ai/runs/:runId/detections` |
| GET | `/api/ai/xrays/:id/results` |
| POST | `/api/ai/treatment-plan` |
| POST | `/api/ai/chat-stream` |
| POST | `/api/ai/scheduling-chat` |

### Patient AI Chat Persistence Notes
- Patient AI saved chats use existing `chat_sessions` / `messages` with `type='ai'`, `patient_id` set to the authenticated patient, and `dentist_id=NULL`.
- Patient chat list responses include `is_pinned`.
- Patient AI chat lists sort pinned first, then `last_message_at DESC`, then `id DESC`.
- `PATCH /api/chats/:chatId/pin` toggles `chat_sessions.is_pinned` for the authenticated patient's own active patient AI chat.
- `DELETE /api/chats/:chatId` is a delete/archive alias. It soft-archives by setting `chat_sessions.status='closed'`; message rows are not hard-deleted.
- `PATCH /api/chats/:chatId/archive` remains supported and uses the same soft archive behavior.
- Doctor AI chats are not managed through patient `/api/chats`; they remain under `/api/dentists/me/ai/chats*`.

### Patient X-ray Recommendations Notes
- `POST /api/chats/:chatId/xray-recommendations` generates patient-friendly
  recommendations for a report in the authenticated patient's AI chat.
- Request body:

```json
{
  "report_id": 123,
  "language": "en"
}
```

- `language` supports `en` and `ar`.
- The patient must own the chat, and the report/X-ray must belong to that
  patient and chat session.
- Recommendations are persisted as an assistant chat message with
  `type='xray_recommendations'`.
- Duplicate prevention is chat/report scoped: if a recommendation message
  already exists for the same `chatId` and `report_id`, the existing message is
  returned instead of inserting another one.
- Generation is deterministic/rule-based and does not use OpenAI, Python, an
  LLM, or token usage.
- Findings are grouped by condition type and normalized into patient-friendly
  language such as possible tooth decay, existing dental filling, previously
  treated tooth/root canal area, possible impacted tooth, and gum or bone
  support concern.
- Advice is condition-aware for caries, fillings, impacted teeth, gum/bone
  support concerns, and no-findings preventive care.
- Safe priority labels may be included: `Routine follow-up`,
  `Follow-up recommended`, `Dental visit recommended soon`, and
  `Urgent care if symptoms appear`.
- The response keeps the standard sections, including concise grouped
  `What the AI noticed` bullets.
- Disclaimer: `These recommendations support—but do not replace—a dentist’s examination.`
- Endpoint behavior does not change Treatment Plan, Doctor Review, PDF export,
  or View Output.

## Doctor AI Assistant
| Method | Path |
|---|---|
| POST | `/api/dentists/me/ai/analyses` |
| GET | `/api/dentists/me/ai/analyses` |
| GET | `/api/dentists/me/ai/analyses/:id` |
| GET | `/api/dentists/me/ai/analyses/:id/image` |
| GET | `/api/dentists/me/ai/analyses/:id/annotated-image` |
| GET | `/api/dentists/me/ai/analyses/:id/pdf` |
| POST | `/api/dentists/me/ai/analyses/:id/feedback` |
| POST | `/api/dentists/me/ai/chat` |
| GET | `/api/dentists/me/ai/chats` |
| POST | `/api/dentists/me/ai/chats` |
| PATCH | `/api/dentists/me/ai/chats/:chatId` |
| PATCH | `/api/dentists/me/ai/chats/:chatId/pin` |
| DELETE | `/api/dentists/me/ai/chats/:chatId` |
| GET | `/api/dentists/me/ai/chats/:chatId/messages` |
| POST | `/api/dentists/me/ai/chats/:chatId/messages` |
| PATCH | `/api/dentists/me/ai/chats/:chatId/archive` |

### Doctor AI Chat Persistence Notes
- Doctor AI chats are dentist-scoped and do not use patient `/api/chats`.
- Doctor AI chats auto-create when the dentist analyzes an X-ray or sends the first chatbot message.
- Persisted Doctor AI chat sessions reuse `chat_sessions` with `type='ai'`, `dentist_id` set to the owning dentist, `patient_id=NULL`, and `clinic_id=NULL`.
- Analysis-created chats persist a real `doctor_ai_analysis` metadata message immediately.
- Messages reuse `messages` and store `doctor_ai_analysis_id`, `ai_run_id`, and `original_filename` metadata in the JSON payload when available.
- Sending a message validates any provided `analysis_id` belongs to the authenticated dentist. If missing, the backend infers context from persisted chat metadata before latest-owned-analysis fallback.
- Dentists can refresh and return to previous Doctor AI chats with the same analysis context.
- `PATCH /api/dentists/me/ai/chats/:chatId` renames a chat by updating `title`.
- `PATCH /api/dentists/me/ai/chats/:chatId/pin` toggles `is_pinned`; lists sort pinned first, then latest activity.
- `DELETE /api/dentists/me/ai/chats/:chatId` and `PATCH /api/dentists/me/ai/chats/:chatId/archive` archive/soft-delete by closing the session.
- Doctor-private AI sessions are protected from generic session/message access for non-owning users.
- Patient `/api/chats` behavior was not changed.
- Pin support requires `OdontoX/backend/config/alter-chat-sessions-doctor-ai-pinning.sql`.

## Xray / Reports / Review / Referral
| Method | Path |
|---|---|
| POST | `/api/xrays/upload` |
| GET | `/api/xrays` |
| GET | `/api/xrays/:id` |
| GET | `/api/xrays/:id/results` |
| GET | `/api/xrays/:id/file` |
| DELETE | `/api/xrays/:id` |
| GET | `/api/reports/:id` |
| GET | `/api/reports/:id/pdf` |
| GET | `/api/reports/:id/annotated-image` |
| GET | `/api/patients/me/xrays/:xrayId/review-request` |
| POST | `/api/patients/me/xrays/:xrayId/review-requests` |
| GET | `/api/dentists/me/specialists` |
| POST | `/api/dentists/me/xrays/:xrayId/referrals` |
| GET/POST/PATCH | `/api/reviews`, `/api/reviews/:id` |
| GET/POST | `/api/referrals`, `/api/referrals/:id` |

### Review Request Privacy Notes
- Patient AI uploads/reports remain private by default after `/api/chats/:chatId/analyze-xray`.
- `POST /api/patients/me/xrays/:xrayId/review-requests` is the explicit consent step that creates or reuses a `dentist_reviews` row for the selected dentist with `status='pending'`.
- `GET /api/patients/me/xrays/:xrayId/review-request` lets the patient AI Assistant load the persisted review state/result for that report card. It verifies the X-ray belongs to the authenticated patient and returns only minimal safe fields: `review_id`, `xray_id`, `status`, `notes`, and `dentist_name`.
- Patient-visible review states are `not_requested`, `pending`, `reviewed`, and `rejected`. Pending responses hide notes; reviewed/rejected responses can include dentist notes. Reloading the AI Assistant rehydrates the report-card state from this endpoint.
- The selected dentist must be eligible through a non-cancelled appointment with the patient. The patient UI discovers eligible dentists through `GET /api/patients/me/clinic-chat-options`.
- `GET /api/patients/me/clinic-chat-options` keeps existing fields and was extended backward-compatibly with safe selector display fields: `dentist_specialization`, `appointment_date`, `appointment_start_time`, `appointment_end_time`, `appointment_status`, and `appointment_context` (`upcoming` or `latest`). The fields are derived only from the authenticated patient's non-cancelled appointments.
- Patient AI Assistant `Request Doctor Review` uses an in-app modal, not browser `prompt()` / `confirm()`. One eligible dentist shows a confirmation modal with dentist/clinic/appointment details; multiple eligible dentists show selectable cards/list; no eligible dentist shows a clear in-page message.
- `POST /api/patients/me/xrays/:xrayId/review-requests` was not changed. Successful requests still set the report card to pending and disable the button as `Review Requested`.
- Dentist Review Queue (`GET /api/dentists/me/review-queue`) only returns explicit requested rows from `dentist_reviews`; missing rows are not treated as pending.
- `GET /api/reports/:id/pdf` keeps the same path and PDF generator. Authorization allows the patient owner or a dentist with a matching explicit `dentist_reviews` row for the report X-ray. Unrelated dentists are denied.
- `GET /api/xrays/:id/file` is authenticated. Authorization allows the patient owner or a dentist with a matching explicit `dentist_reviews` row. Raw `uploads/...` X-ray paths are not public API.
- Existing `/api/reviews` behavior remains unchanged. No schema change was required.

### Dentist Review Queue Referral Notes
- `GET /api/dentists/me/specialists` returns referral targets for the authenticated dentist.
- The endpoint returns only active dentists in the current dentist's clinic and excludes the current dentist.
- Safe response fields are `dentist_id`, `full_name`, `specialization`, and `email`.
- The dentist frontend uses this endpoint for the Review Queue `Refer to Specialist` modal. Search/filter is client-side in the modal after the same-clinic list loads.
- `POST /api/dentists/me/xrays/:xrayId/referrals` remains the referral creation endpoint.
- When a selected dentist id is supplied, the backend validates that dentist is active, same-clinic, and not the current dentist, then maps that dentist's email into existing `to_specialist_email` referral storage.
- Legacy email-based referral payloads through the dentist workspace endpoint are also validated against same-clinic dentists before storage.
- No referral schema change was made, and Review Queue review submission behavior was not changed.

### Frontend URL / Protected Image Notes
- Frontend callers should pass API-root-relative paths such as
  `/reports/:id/pdf`, `/xrays/:id/file`, and `/profile/picture/:id` to
  `toApiUrl`.
- `toApiUrl` also tolerates old persisted `/api/...` paths by stripping the
  duplicate leading `/api` when the normalized base already ends with `/api`.
- Backend route paths were not changed; the normalization is frontend-only.
- Dentist PatientDetail uses authenticated fetch/blob URL rendering for
  protected patient X-ray images. It does not expose `uploads/...` paths and no
  public static upload route is required.

## Clinic / Dentist / Patient / Admin / Scheduling
| Method | Path |
|---|---|
| CRUD + subroutes | `/api/clinics`, `/api/clinics/:id/dentists`, `/api/clinics/:id/patients`, `/api/clinics/:id/phones` |
| GET/PUT | `/api/dentists/me/profile` |
| GET | `/api/dentists/me/patient-search` |
| POST | `/api/dentists/me/patient-invites` |
| GET | `/api/dentists/invitations/:token` |
| POST | `/api/dentists/invitations/:token/complete` |
| Dentist workspace set | `/api/dentists/me/*` (dashboard, patients, conversations, appointments, schedules, slots, review queue, patient detail datasets) |
| Patient routes | `/api/patients/*` (clinic invites, conversation, medication schedules, clinic assignment, explicit X-ray review requests, patient-owned review status/results) |
| Admin routes | `/api/admin/*` (dashboard/users/dentists/patients/appointments/schedules/xrays/ai/message-reports/activity-logs) |
| Appointment module routes | `/api/schedules*`, `/api/slots*`, `/api/appointments*` |
| Doctor slot generation preview | `POST /api/admin/doctors/:dentistId/slots/preview` |
| Doctor slot generation generate | `POST /api/admin/doctors/:dentistId/slots/generate` |
| Booking OTP request | `POST /api/appointments/book/otp` |
| Booking workflow route | `POST /api/appointments/book` |

### Admin Doctor Control Slot Generation Notes
- `POST /api/admin/doctors/:dentistId/slots/preview` accepts:

```json
{
  "date_from": "2026-05-20",
  "date_to": "2026-06-20"
}
```

- Preview computes candidate slots from the dentist's weekly `schedules` only
  and does not insert `time_slots`.
- `POST /api/admin/doctors/:dentistId/slots/generate` accepts the same body and
  inserts only missing dated `time_slots`.
- Generated rows use `status='available'`, `type='appointment'`, `version=1`,
  and `patient_id=NULL`.
- Existing intervals are never overwritten. Booked and blocked rows are skipped
  and reported as conflicts.
- Duplicate existing intervals are skipped, including legacy `time_slots` rows
  where `type` is `NULL`.
- Duplicate weekly schedule rows block generation. A dentist must have a clinic
  assignment, and past date ranges are rejected.
- Weekly `schedules` remain separate from dated `time_slots`; schedule edits do
  not auto-generate slots.
- The explicit `type='appointment'` value keeps generated slots compatible with
  the Scheduling Assistant MySQL read-through, which filters appointment slots.

### Dentist Patient Search Notes
- `GET /api/dentists/me/patient-search?q=...` is used by the dentist Patients page for invite search.
- Assigned dentists search only within their own clinic.
- If the authenticated dentist has no clinic assignment, the endpoint returns HTTP 200 with an empty `data` array and `meta.search_unavailable_reason = clinic_unassigned` instead of surfacing a hard `Dentist is not assigned to a clinic` error.
- The frontend uses that meta value to show a friendly notice.
- `POST /api/dentists/me/patient-invites` still requires clinic assignment and keeps the stricter invite behavior.

## Messaging / Support / Moderation
| Method | Path |
|---|---|
| chat-message workflow | `/api/sessions*`, `/api/messages`, `/api/messages/:id/react` |
| notifications | `/api/notifications`, `/api/notifications/:id/read` |
| support public | `/api/support/public/welcome`, `/api/support/public/chat` |
| support tickets | `/api/support/tickets*` |
| message reports | `/api/message-reports*` |
| ai feedback | `/api/ai-feedback*` |
| activity logs | `/api/activity-logs*` |
| roles | `/api/roles*` |
| tos | `/api/tos*` |

Note: current frontend Clear Messages behavior does not use or add a backend
delete-message/clear-conversation API. Persisted patient/doctor conversation
messages remain server-side; patient AI chats use the existing
`PATCH /api/chats/:chatId/archive` endpoint when clearing a persisted AI chat.

## Internal
| Method | Path |
|---|---|
| POST | `/api/internal/ai-bookings` |

## Evidence Source
Route extraction was generated from all `*.routes.js` files in `/OdontoX/backend/src` and mount composition in `/OdontoX/backend/src/routes/index.js`.

See [[docs/api/request_response_examples.md]] and [[docs/api/authentication.md]].
