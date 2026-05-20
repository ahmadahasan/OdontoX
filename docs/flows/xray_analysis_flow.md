# X-ray Analysis Flow

## What
Panoramic xray upload, AI run, report generation, annotated image and PDF access.

## Flow
This section describes the patient AI Assistant X-ray flow.

1. Frontend uploads image to `/api/chats/:chatId/analyze-xray` (`ChatAssistantPage.tsx:540-554`).
2. Backend chat service creates Xray record (`chat.service.js:307-312`) via `createXray` (`xray.service.js:37-58`).
3. AI pipeline runs (`ai.service.js:200-235`):
   - detection via provider (`yolo.provider.js:24-36`)
   - ai_run + detections persisted (`ai.service.js:144-198`)
   - annotated SVG generated in `uploads/analyses` (`ai.service.js:9,91-97,203-206`)
   - report persisted (`report.service.js:29-64`)
4. Chat messages include links:
   - `/api/reports/:id/annotated-image`
   - `/api/reports/:id/pdf`
   (`chat.service.js:343-357`)
5. Frontend renders and opens links with `toApiUrl` (`ChatAssistantPage.tsx:173-208`).

## Patient AI Chat Scope
The Patient AI Assistant text chat uses the Python gateway patient RAG
endpoints, with medication safety, semantic routing, conversation memory, and
RAG response policy before generation.

- Patient `/ai/chat-rag` and `/ai/chat-rag/stream` share the same routing
  decisions: `medication_guard`, `refuse_unrelated`, or `dental_rag`.
- Medication requests are guarded before RAG; the patient chatbot does not
  provide medication names, dosages, or prescription instructions.
- `PATIENT_SEMANTIC_ROUTER=false` by default. When enabled, an LLM JSON router
  uses compact conversation state to classify the latest message.
- Conversation state includes current mode, X-ray-context availability, active
  findings, latest question, follow-up intent, and concise-answer mode.
- Follow-up questions in the same X-ray thread inherit prior context. For
  example, `هل حالتي خطيرة؟` should receive a short severity-focused answer,
  while `شو أعمل؟` should receive practical next steps.
- The chatbot avoids repeating full X-ray findings, finding counts, and the
  same AI disclaimer on every follow-up unless the patient asks for full
  details, such as `اشرح كل النتائج`.
- Clearly unrelated non-dental questions remain blocked.
- Doctor AI and Customer Care behavior were not changed.

## Patient X-ray Recommendations
After a patient AI analysis report is shown in the Patient AI Assistant, the
patient can request Recommendations from the report card.

- The recommendations endpoint is
  `POST /api/chats/:chatId/xray-recommendations`.
- Recommendations are patient chat-scoped: the patient must own the chat, and
  the report/X-ray must belong to the same patient and session.
- Recommendations are persisted as an assistant chat message with
  `type='xray_recommendations'`, so they reload with the chat.
- Duplicate prevention is per chat/report. Re-clicking Recommendations returns
  the existing message instead of inserting duplicate cards.
- Recommendation generation is deterministic/rule-based. It does not use
  OpenAI, the Python gateway, an LLM, or extra token usage.
- Findings are grouped by condition type rather than listed one by one.
- AI labels are normalized into patient-friendly language:
  - `Caries` -> possible tooth decay.
  - `Filling` -> existing dental filling.
  - `Root Canal` -> previously treated tooth/root canal area.
  - `Impacted` -> possible impacted tooth.
  - periodontal, bone, and gum labels -> gum or bone support concern.
- Recommendations are condition-aware:
  - caries-specific advice;
  - filling-specific advice;
  - impacted-tooth advice;
  - gum/bone support advice;
  - preventive oral-care guidance when no findings exist.
- Safe priority labels are used: `Routine follow-up`,
  `Follow-up recommended`, `Dental visit recommended soon`, and
  `Urgent care if symptoms appear`.
- `What the AI noticed` is concise and capped to grouped summaries.
- The safety language is:
  `These recommendations support—but do not replace—a dentist’s examination.`
- Arabic output remains supported with natural Arabic section text and:
  `هذه التوصيات تساعدك على فهم النتيجة، لكنها لا تغني عن فحص طبيب الأسنان.`
- Recommendations remain separate from Treatment Plan. Treatment Plan, Doctor
  Review, PDF export, and View Output behavior are preserved.

## Doctor AI Assistant Decision
Doctor AI Assistant must be a separate workflow from Patient AI Assistant.

- Patient `/api/chats` endpoints must not be reused directly for doctor AI.
- Doctor standalone uploads must not be stored in patient `xrays`.
- Doctor-private X-ray analyses should use separate doctor-owned storage, such as `doctor_ai_analyses`.
- Doctor analyses, images, report payloads, PDFs, and feedback are visible only to the owning doctor and admins.
- Patients and unrelated dentists must not be able to access doctor-private analyses.
- Patient analyses remain private unless explicitly shared/requested through the patient doctor-review request workflow.

Implemented Phase A:
1. Dentist uploads an X-ray image through a doctor-specific upload/analyze endpoint.
2. Backend stores the original file under a doctor AI upload area, not `uploads/xrays` as a patient X-ray.
3. Backend reuses the existing AI model/provider pipeline safely for inference and production detection filtering.
4. Backend stores the private result in `doctor_ai_analyses`, including doctor id, optional `ai_run_id`, original filename, storage path, optional annotated image path, report payload/result, and created time.
5. Dentist frontend renders `View Output` from the persisted doctor analysis using the shared interactive `XrayViewerModal`.
6. Dentist exports a backend-generated PDF for that doctor analysis.
7. Dentist submits model feedback tied to the analysis/image/result, with feedback text and optional rating.
8. Admin frontend exposes an AI feedback review page/section showing submitted feedback, safe doctor info, image/preview, and analysis/report result.

Doctor chatbot is not part of Phase A.

## Admin Doctor AI Feedback Review
Admins can review submitted doctor model feedback without changing doctor
analysis ownership or patient privacy.

- The admin feedback page shows doctor name, email, phone when present,
  submitted time, feedback text, and a rating badge.
- Protected image previews are fetched with the admin JWT and now show explicit
  loading and `Preview unavailable` states.
- Analysis metadata includes analysis id, optional AI run id, original filename,
  and analysis created time.
- The AI result section shows the stored summary, finding count, up to 6
  findings, `+N more` for additional findings, and an analysis-unavailable
  state when the joined analysis record is missing.
- No backend, routing, security, or feedback submission behavior changed for
  this page polish.

## Doctor View Output Interaction
Doctor AI `View Output` reuses the same shared interactive X-ray viewer used by
the patient AI report output.

- The viewer uses the doctor-owned raw image endpoint as its background:
  `/api/dentists/me/ai/analyses/:id/image`.
- It does not use the annotated SVG as the interactive background because the
  modal renders overlays dynamically.
- Polygon overlays are rendered from
  `doctor_ai_analyses.report_payload.findings`.
- Dentists can zoom, pan, hover detections, click detections, and use the side
  findings panel.
- Export PDF and doctor feedback behavior are unchanged.
- No backend changes were required for this viewer reuse because the doctor
  report payload already includes finding polygons (`points`), confidence,
  `mask_source`, and related metadata.
- Privacy remains enforced by the authenticated doctor-owned image endpoint;
  patients and unrelated dentists cannot fetch doctor-private images or output.

## Doctor AI Clinical Chat Persistence
Doctor AI clinical chat is separate from patient AI chat routes and storage
semantics, but it safely reuses the existing chat storage tables.

1. Dentist frontend loads saved Doctor AI chats from
   `GET /api/dentists/me/ai/chats`.
2. New chats are auto-created with `POST /api/dentists/me/ai/chats` when the
   dentist analyzes an X-ray or sends the first chatbot message.
3. Previous messages load from
   `GET /api/dentists/me/ai/chats/:chatId/messages`.
4. Dentist sends a clinical question through
   `POST /api/dentists/me/ai/chats/:chatId/messages`.
5. Backend validates the dentist owns the Doctor AI chat and any provided
   `analysis_id`.
6. Analysis-created chats persist a real `doctor_ai_analysis` metadata message
   immediately.
7. Backend persists the user message, builds bounded history from persisted
   messages, calls the doctor-specific clinical chatbot provider/prompt, and
   persists the assistant reply.
8. Message payloads store `doctor_ai_analysis_id`, `ai_run_id`, and
   `original_filename` metadata when available.
9. If no `analysis_id` is provided, backend infers context from persisted chat
   metadata before falling back to the latest owned Doctor AI analysis.
10. Dentist can rename a chat with
   `PATCH /api/dentists/me/ai/chats/:chatId`.
11. Dentist can pin/unpin a chat with
   `PATCH /api/dentists/me/ai/chats/:chatId/pin`.
12. Dentist can archive/delete a chat with either
   `PATCH /api/dentists/me/ai/chats/:chatId/archive`.
   or `DELETE /api/dentists/me/ai/chats/:chatId`; both are soft delete/archive
   behavior.

Doctor AI chat sessions use:

- `chat_sessions.type='ai'`
- `chat_sessions.dentist_id=<owning dentist>`
- `chat_sessions.patient_id=NULL`
- `chat_sessions.clinic_id=NULL`
- `chat_sessions.is_pinned` for pin/unpin and pinned-first sorting

Patient `/api/chats` behavior was not changed. Doctor-private AI sessions are
protected from generic session/message access for non-owning users.

Migration for pin support:

- `OdontoX/backend/config/alter-chat-sessions-doctor-ai-pinning.sql`

The saved-chat list is scrollable and no longer limited to 8 chats.

## Doctor Review Request Consent Flow
Patient AI analysis does **not** automatically publish the X-ray or report to a dentist.

1. Patient reviews the AI analysis report in the AI Assistant.
2. Patient explicitly clicks `Request Doctor Review`.
3. Frontend loads eligible dentists from `GET /api/patients/me/clinic-chat-options`.
4. Eligible dentists are appointment-based: a dentist must have a non-cancelled appointment with the patient.
5. The patient confirms the target dentist through an in-app modal. The flow no longer uses browser-native `prompt()` or `confirm()`.
   - If one eligible dentist exists, the modal shows a confirmation view with dentist, clinic, and appointment details.
   - If multiple eligible dentists exist, the modal shows selectable dentist cards/list.
   - If no eligible dentist exists, the page shows a clear in-app message telling the patient to book an appointment first.
6. Frontend posts to `POST /api/patients/me/xrays/:xrayId/review-requests` with the selected `dentist_id`.
7. Backend verifies:
   - authenticated user is a patient;
   - the X-ray belongs to that patient;
   - selected dentist is eligible through an existing non-cancelled appointment;
   - no duplicate pending request already exists.
8. Backend creates or updates `dentist_reviews` as the explicit request record with `status='pending'`.
9. Patient UI optimistically marks the X-ray as `pending` after `requested` or `already_requested`.
10. When AI Assistant messages load or reload, the frontend fetches `GET /api/patients/me/xrays/:xrayId/review-request` for each AI analysis report card and persists the visible state from the backend.
11. Dentist Review Queue shows only explicit pending request records for that dentist.

`dentist_reviews` is reused for the request/queue state. No separate review-request table exists.

`GET /api/patients/me/clinic-chat-options` keeps its previous response fields
and adds safe display-only context for the selector:
`dentist_specialization`, `appointment_date`, `appointment_start_time`,
`appointment_end_time`, `appointment_status`, and `appointment_context`
(`upcoming` or `latest`). These fields are derived only from the authenticated
patient's non-cancelled appointments and do not weaken eligibility or expose
unrelated dentists.

## Dentist Review Queue Referral Flow
Dentist Review Queue referrals are an in-app workflow and do not use browser
`prompt()`.

1. Dentist opens `Refer to Specialist` for a selected Review Queue X-ray.
2. Frontend opens a modal and loads referral targets from
   `GET /api/dentists/me/specialists`.
3. Backend returns only active dentists in the authenticated dentist's clinic,
   excluding the current dentist.
4. Modal supports local search/filter by dentist name, specialization, or email.
5. Dentist selects a same-clinic dentist, enters a required referral reason,
   and may add optional notes.
6. Cancel closes the modal and does not submit a referral or update review
   state.
7. Submit calls the existing
   `POST /api/dentists/me/xrays/:xrayId/referrals` endpoint with the selected
   `to_dentist_id`, existing `to_specialist_email` compatibility field, and
   combined note text.
8. Backend verifies the selected referral target is same-clinic, active, and
   not the current dentist before mapping the target email into existing
   `referrals.to_specialist_email` storage.
9. Existing Review Queue behavior then marks the review as referred/reviewed
   through the current review update path and reloads the queue.

No referral schema change was made, and patient-facing review-request behavior
was not changed.

## Patient-visible Review Results
Patient AI Assistant report cards can show the current doctor-review state for
the X-ray behind that card:

- `not_requested`: no `dentist_reviews` row exists yet, so the card shows `Request Doctor Review`.
- `pending`: review was requested and is waiting for the dentist. The button is disabled as `Review Requested`, and the card shows `Doctor review is pending`.
- `reviewed`: dentist submitted a completed review. The card shows the reviewed state and can show dentist notes.
- `rejected`: dentist closed/rejected the review. The card shows a closed/rejected state and can show notes when supplied.

`GET /api/patients/me/xrays/:xrayId/review-request` verifies that the X-ray
belongs to the authenticated patient before returning anything. It returns only
minimal safe fields: `review_id`, `xray_id`, `status`, `notes`, and
`dentist_name`. Pending responses hide `notes` because the stored pending note
can be patient-generated request text; reviewed/rejected responses can show
dentist notes. Existing `/api/reviews` behavior is unchanged, and no schema
changes were made.

## Storage
- Patient original upload: `uploads/xrays/` (`config/multer.js:6-7`)
- Patient annotated output: `uploads/analyses/` (`ai.service.js:9`)
- Patient PDF: generated in memory (`report.service.js:146-215`)
- Doctor AI analysis storage is doctor-owned in `doctor_ai_analyses` and separate from patient `xrays`.

## Privacy and Access Control
- Patient X-rays and reports are private after AI analysis unless the patient explicitly requests doctor review.
- Patient-visible review status/result reads are scoped to the authenticated patient's own X-rays.
- Doctor standalone uploads and analyses are private to the owning doctor and admins only.
- Doctor analyses are not visible to patients or unrelated dentists.
- Admin can review submitted doctor model feedback, but this does not grant patients or unrelated dentists access to doctor-private analyses.
- Doctor AI chats are private to the owning dentist. They are not exposed through patient `/api/chats`, and doctor-private AI sessions are protected from unrelated dentists and generic session/message access for non-owning users.
- Dentist Review Queue does not expose every clinic-accessible or appointment-accessible X-ray. It only returns X-rays with a matching `dentist_reviews` row for the authenticated dentist.
- Dashboard pending-review count follows the same explicit-request rule.
- `GET /api/reports/:id/pdf` allows the patient owner or an explicitly requested dentist with a matching `dentist_reviews` row for that report's X-ray.
- Review Queue X-ray preview uses authenticated `GET /api/xrays/:id/file`, not raw `uploads/...` paths.
- `GET /api/xrays/:id/file` allows the patient owner or an explicitly requested dentist with a matching `dentist_reviews` row. Unrelated dentists are denied.
- `GET /api/dentists/me/specialists` exposes only same-clinic active dentists,
  excludes the current dentist, and is used only for dentist-side Review Queue
  referral target selection.
- Dentist referral creation validates the selected specialist target is in the
  current dentist's clinic before writing existing referral storage.

## Risks
- Python YOLO fallback to mock when disabled/failing.
- `dentist_reviews` has no request timestamp columns, so future audit/history work may need an additive schema migration.

See [[docs/flows/treatment_plan_flow.md]].
