# CURRENT_STATE

## Completed Systems
- Express API with `/api` mount and module routers (`OdontoX/backend/src/app.js:24`, `OdontoX/backend/src/routes/index.js:37-66`).
- React frontend shells for public/admin/dentist (`OdontoX/frontend/main.tsx:16-18`).
- FastAPI AI gateway: health, xray analysis (sync + multipart), RAG chat (sync + SSE), treatment plan, scheduling mount (`python_ai_gateway/app.py:242-1758`).
- LangGraph scheduling agent endpoints and tools (`python_ai_gateway/doctor_agent/main.py:56-149`, `agent.py:58-246`).
- MySQL schema snapshot matches backend domain shape (`OdontoX/database_scheme.sql:49-473`).

## Recent Work (latest first)

### Scheduling Assistant proximity search
- Phase 3 location-aware Scheduling Assistant proximity search is implemented through the existing booking chat path, Node scheduling provider, and Python LangGraph/MySQL read-through.
- Proximity intents such as nearest clinic/doctor, nearby, close to me, Arabic `أقرب` / `قريب من موقعي`, and nearby high-rated requests trigger a temporary location request when patient coordinates are not already available in the current scheduling interaction. Follow-up proximity questions reuse the already shared scheduling location in the chat request instead of asking again.
- The patient UI asks before using browser geolocation and also supports manual latitude/longitude entry. Address lookup is attempted only when the Google Maps browser geocoder is available; if geocoding is unavailable or no address match is found, the UI keeps manual coordinates as the fallback and explains that address lookup requires Google Maps geocoding.
- Patient coordinates are sent only in the current `/api/ai/scheduling-chat` request as `patient_location` and are not stored as profile/location preference data. Safe agent context records only whether a location exists plus the permission state, not raw coordinates; proximity diagnostics do not log patient coordinates.
- MySQL read-through proximity tools rank real clinics/doctors with usable coordinates using deterministic Haversine distance. Assigned dentists inherit clinic coordinates as their effective location; independent dentists use dentist-specific coordinates. Missing-coordinate rows are excluded from strict nearest ranking.
- Clinic proximity ranks nearest first, then uses clinic aggregate rating as a tie-breaker. Doctor proximity ranks nearest first, includes `distance_km` in `DOCTOR_CARD` payloads, and uses doctor rating fields as secondary ranking/tie-break information without inventing ratings.
- High-rated doctor requests use backend aggregate `rating_average` and `rating_count`. When rated doctors exist, unrated doctors are excluded from high-rated results; if no rated matches exist, the assistant gives a clear fallback message instead of presenting unrated doctors as rated.
- Explicit specialty requests are canonicalized before ranking and do not fall back to unrelated specialties. Supported canonical specialties include pediatric, orthodontics, general, cosmetic, endodontics/root canal, implants, and surgery/oral surgery. Arabic/English normalization handles hamza variants, `ة`/`ه`, `أ`/`إ`/`آ`, tatweel, whitespace, English case, and common Arabic/English specialty variants such as `طبيب اطفال`, `تقويم`, `طب عام`, `طب تجميلي`, `علاج عصب`, `زراعة`, and `جراحة فم`.
- If an explicit specialty has no matching doctors, the assistant says no doctors are available for that specialty. If matching doctors exist but none have listed effective coordinates for a near-me request, it says doctors exist for that specialty but none have listed locations yet. It does not silently return pediatric/general/cosmetic doctors for an orthodontics request, or any other unrelated specialty.
- Scheduling Assistant doctor cards show doctor rating, clinic rating, address/location, distance, and existing working schedule context where available. Clinic cards show clinic rating, address/location, distance, and doctor count where available, with explicit fallbacks for missing rating, location, or distance.
- Validation covered nearest clinic, nearest doctor, pediatric nearby/high-rated returning Ahmad Daghameen, orthodontics near-me no unrelated fallback, high-rated doctor-only filtering, manual latitude/longitude, and address lookup fallback.
- Remaining limitation: proximity ranking uses stored coordinates, aggregate ratings, canonical specialty matching, and schedule context. It does not yet perform map rendering, permanent patient location storage, distance-based global search outside Scheduling Assistant, or date-specific availability scoring beyond the existing scheduling data. Geocoding depends on Google Maps availability in the browser.

### Ratings, locations, and active admin dentist/clinic management
- Phase 1 and Phase 2 doctor/clinic ratings and location foundations are in place. `doctor_ratings` and `clinic_ratings` keep one patient rating per target through unique `(patient_id, dentist_id)` and `(patient_id, clinic_id)` keys.
- Patient rating writes are backend-enforced upserts. Doctor rating eligibility requires at least one completed appointment with that dentist; clinic rating eligibility requires a completed appointment whose slot belongs to that clinic.
- Rating writes accept integer `1..5` plus optional comment. Public doctor and clinic reads expose backend-computed `rating_average` and `rating_count` with no-rating fallbacks.
- Clinics and dentists have nullable admin-managed `address_label`, `latitude`, `longitude`, and `google_place_id`. Admin location fields use Google Places when available and keep manual address/coordinate entry usable when the key or Places library is unavailable.
- Dentist effective location is ownership-aware: dentists assigned to a clinic inherit the clinic location, and admin assignment clears dentist-specific location values. Dentists with no clinic use their custom dentist location.
- Active admin clinic management is `/admin/clinics` through `DevClinicsPage`; inline create/edit supports clinic location fields and shows available location/rating context.
- Active admin user management is `/admin/users` through `DevUsersPage`; dentist create/edit supports clinic assignment, license, specialization, bio, active state, and inherited-versus-custom location behavior.
- Patient appointment cards expose rating actions on completed appointments and use the Phase 1 upsert endpoints. Doctor and clinic aggregate displays refresh through the public aggregate payloads after rating updates.
- Required existing migrations for this current ratings/location plus medication occurrence state are listed under Deployment Status below.

### Patient Treatment Planning calendar occurrence controls
- Patient Treatment Planning medication schedules now render as real dated occurrences in a weekly calendar instead of showing every recurrence in one visible week.
- The patient tab has visible week navigation, disables the previous arrow at Week 1, and limits forward navigation to the max week covered by medication occurrences or reserved appointments.
- Occurrence expansion is based on `start_date`, any positive integer `duration_days`, and selected weekday codes. The end date is `start_date + duration_days - 1`, so schedules no longer need to be multiples of seven days.
- Date-only helpers are used in the frontend to avoid local/UTC off-by-one shifts when expanding and rendering medication dates.
- Medication boxes show the schedule/occurrence name, actual occurrence date, optional description, hover affordance, and selected state.
- Deleting a medication box now deletes only that occurrence date. Editing a medication box edits only that occurrence date. Other dates in the recurrence series remain unchanged after refresh.
- Recurrence series remain in `medication_schedules`. Per-date exceptions are stored in `medication_schedule_occurrence_overrides` with `(schedule_id, occurrence_date)` uniqueness and `action='deleted'|'edited'` plus optional override fields.
- The patient summary card is dynamic: empty state says no medication schedules exist; populated state shows active schedule count, coverage range from generated occurrences, and next upcoming dose.
- Reserved appointments remain in the Treatment Planning tab and are sorted/formatted by actual date/time.
- Validation now covers empty schedule name, missing weekdays, non-positive/invalid `duration_days`, invalid `start_date`, invalid weekday values, occurrence date outside the schedule range, invalid schedule id, and patient ownership.
- Existing databases must apply `OdontoX/backend/config/create-medication-schedule-occurrence-overrides.sql`. Docker first-run compatibility includes the table through `OdontoX/docker/mysql/10-compat-migrations.sql`, but existing Docker volumes still need manual migration.
- Doctor AI, Patient AI chatbot, Customer Care AI, Recommendations, Scheduling Assistant, X-ray pipeline, PDF/export, and unrelated dashboards/pages were not part of this Treatment Planning change.

### Doctor Patients merged search
- Dentist Patients search now merges local page data with backend registered-patient lookup results and de-duplicates results before display.
- Assigned dentists can search registered patients in their own clinic and registered patients that are not assigned to any clinic, supporting invite/assignment workflows without hiding eligible unassigned patients.
- Unassigned dentists still receive the safe no-clinic response (`meta.search_unavailable_reason = clinic_unassigned`) and the frontend shows a friendly notice instead of a hard error.
- Searchable/displayed fields include safe patient identity/contact fields exposed by the backend/local rows, such as name, email, phone, date of birth when available, and clinic/assignment context where present.
- No database schema change was required for the merged search behavior.

### Doctor AI medication safety and red-flag polish
- Doctor AI clinical chat remains a doctor-only clinical decision-support flow through the dentist-scoped backend namespace and Python `POST /ai/doctor-chat-rag`; it does not use patient `/ai/chat-rag`, `/ai/chat-rag/stream`, patient prompts, or patient chat storage.
- The Doctor AI path now has Doctor-specific deterministic medication safety before RAG/LLM. Requests for exact antibiotics, medication names, dosages, prescription instructions, or patient-specific regimens return a safety refusal with a clinical decision framework instead of medication details.
- Doctor AI also applies a Doctor-specific post-generation medication sanitizer. If generated text contains common medication names, dosages, frequencies, or prescription instructions, those lines are removed and replaced with a safe in-person clinician/local-guideline note.
- Doctor AI red-flag handling now prioritizes facial swelling + fever + difficulty swallowing as an urgent escalation pattern. The response starts with emergency/oral-maxillofacial evaluation, gives a brief rationale, then covers stabilization-focused exam/imaging, source control/drainage consideration, and medication selection only through in-person clinician judgment and local guidelines.
- Red-flag responses are de-duplicated so the canonical urgent escalation and after-stabilization plan are not repeated by later LLM paragraphs. Genuinely new non-duplicative details can remain.
- Doctor AI keeps out-of-domain refusal for non-dental clinical requests such as coding and remains multilingual: Arabic doctor questions receive Arabic clinical responses, English questions receive English responses, and mixed-language questions follow the dominant language.
- Clinical reasoning for normal Doctor AI questions is preserved: treatment planning, differential considerations, radiographic limitations, and next clinical steps still go through RAG/LLM when they are dental/clinical and not medication-prescribing requests.

### Patient chatbot semantic router and conversational memory
- Patient `/ai/chat-rag` and `/ai/chat-rag/stream` now share Phase 1 patient routing: deterministic medication guard, greeting/smalltalk allowance, legacy classifier fallback, conversation state, optional semantic router, RAG prompt policy, and post-generation sanitizer.
- `PATIENT_SEMANTIC_ROUTER=false` by default. When enabled, the Python gateway uses a small LLM JSON router to choose `dental_rag`, `refuse_unrelated`, or `medication_guard` with confidence and `uses_context`.
- Conversation state tracks `mode`, X-ray-context availability, active findings, bounded summary, latest question, follow-up intent, whether findings were already discussed, whether full findings were requested, and `concise_answer_mode`.
- Contextual follow-ups in dental/X-ray threads inherit context. Examples validated include `هل حالتي خطيرة؟`, `شو أعمل؟`, `هل أراجع طبيب؟`, and `شو الخطوة الجاية؟`.
- X-ray follow-ups use concise-answer mode to avoid repeating full findings, counts, and repeated AI disclaimers unless the user explicitly asks for full details such as `اشرح كل النتائج` or `what were the findings`.
- Patient tone polish is prompt-level and response-policy-only: answers are expected to be concise, natural, calm, practical, patient-friendly, less repetitive, and conversational in Arabic/English while preserving safety.
- Mixed-language handling remains heuristic but now favors the dominant language while tolerating Arabic dialect. Arabic input should get Arabic output; English input should get English output.
- Clearly unrelated requests such as `write code for me` remain blocked even after dental context.
- Medication requests such as `شو دواء وجع الاسنان` are guarded before RAG and return a medication safety refusal.
- Python streaming remains buffered SSE: full model output is accumulated, medication/final-diagnosis sanitizers run, and only sanitized output is emitted.
- Backend streaming now preserves non-empty frontend `chat_history` when DB history is empty, persists streamed user and assistant turns, and logs safe history counts/last roles only.
- Remaining limitations: the legacy heuristic gate remains as fallback, follow-up intent uses lightweight patterns, language detection is heuristic, and semantic routing requires `OPENAI_API_KEY`.

### Configurable RAG startup warmup
- Treatment Plan remains fast because `/ai/treatment-plan` is deterministic and does not wait for RAG initialization.
- The Python gateway can now warm up RAG/chatbot components at startup through:
  - `RAG_STARTUP_WARMUP=true|false`
  - `RAG_STARTUP_WARMUP_MODE=background|blocking`
- `RAG_STARTUP_WARMUP=false` keeps the lazy behavior: RAG initializes when the first RAG chat endpoint needs it.
- `background` starts the gateway normally and initializes RAG in a background thread, keeping Treatment Plan available while warmup runs.
- `blocking` waits for RAG initialization before gateway readiness completes.
- Chat endpoints still lazy-initialize if startup warmup is disabled or fails.
- Warmup and the first chat request share one initialization lock to prevent duplicate Chroma/HuggingFace/OpenAI setup.
- `/health` now reports `rag_initialized`, `rag_initializing`, `rag_warmup_enabled`, `rag_warmup_mode`, `rag_last_error`, and `rag_status`.
- Recommended local/prod default is `RAG_STARTUP_WARMUP=true` with `RAG_STARTUP_WARMUP_MODE=background`.
- Restart the Python gateway after changing these env vars.

### Patient X-ray Recommendations Phase 2
- Patient AI Assistant X-ray recommendations remain deterministic and rule-based.
- The recommendation system does not use OpenAI, the Python gateway, an LLM, or extra token usage.
- Recommendations are still separate from Treatment Plan, Doctor Review, PDF export, and View Output behavior.
- The existing patient chat-scoped recommendation endpoint, persistence as a chat message, and duplicate prevention were preserved.
- Findings are grouped by condition type instead of listed one by one, so repeated labels are summarized into concise grouped bullets.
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
  - preventive advice when no findings exist.
- Safe priority labels are included: `Routine follow-up`, `Follow-up recommended`, `Dental visit recommended soon`, and `Urgent care if symptoms appear`.
- `What the AI noticed` is capped to grouped summaries instead of listing every finding.
- The disclaimer was simplified to: `These recommendations support—but do not replace—a dentist’s examination.`
- Arabic recommendations remain supported with natural Arabic section text and the Arabic disclaimer: `هذه التوصيات تساعدك على فهم النتيجة، لكنها لا تغني عن فحص طبيب الأسنان.`
- Remaining limitations: rule matching depends on known model labels/aliases, priority does not include patient symptoms yet, and the sanitizer covers common medication/dosage wording but not every possible drug worldwide.

### Doctor Control Phase 2 explicit slot generation
- Admin Doctor Control now supports explicit slot generation from a dentist's weekly recurring schedules.
- New admin-only endpoints:
  - `POST /api/admin/doctors/:dentistId/slots/preview`
  - `POST /api/admin/doctors/:dentistId/slots/generate`
- Preview mode computes candidate dated `time_slots` only and does not insert rows.
- Generate mode inserts only missing `time_slots`; existing intervals are never overwritten.
- Generated slots are written with `status='available'`, `type='appointment'`, `version=1`, and `patient_id=NULL`.
- Existing booked or blocked slot intervals are skipped and reported as conflicts.
- Existing duplicate intervals are skipped, including legacy rows where `type` is `NULL`.
- Duplicate weekly schedule rows block generation until the admin resolves them.
- Dentists must have a clinic assignment before slots can be generated.
- Past date ranges are rejected.
- Weekly `schedules` remain separate from dated `time_slots`; schedule edits do not auto-generate bookable slots.
- Generated slots are compatible with the Scheduling Assistant MySQL read-through because generated/admin-created slots explicitly use `type='appointment'`.
- Remaining limitations: no database unique constraint for slot intervals yet, no holiday/exception-date model yet, no generation batch/audit table yet, and generation is per doctor/date range only.

### Scheduling Assistant clinic-name matching
- Scheduling Assistant clinic search/resolution now supports Arabic/English partial clinic names.
- `نوفا` and `عيادة نوفا` resolve to the canonical clinic `Nova Dent`.
- `Nova`, `nova dent`, `Nova clinic`, and `at Nova clinic` also resolve to `Nova Dent`.
- Matching uses deterministic clinic-specific normalization and candidate expansion before tool lookup.
- Generic clinic/context words such as `عيادة`, `clinic`, `center`, and `at` are stripped for clinic matching.
- Arabic transliteration aliases such as `نوفا` / `نوفه` -> `nova` are supported.
- The matching change applies only to clinic search/resolution; doctor-name matching was not changed.
- Existing scheduling architecture, MySQL read-through, internal auth, and privacy/scoping rules were not changed.
- Remaining limitation: future Latin clinic brands with Arabic spellings may need explicit clinic aliases if the deterministic transliteration does not naturally match the stored clinic name.

### Dentist Review Queue referral UX
- X-Ray Review Queue `Refer to Specialist` no longer uses browser-native `prompt()`.
- The dentist frontend now opens an in-app modal with same-clinic dentist loading, local search/filter, dentist selection, required reason, optional notes, and clean cancel with no side effect.
- Backend added `GET /api/dentists/me/specialists` in the dentist workspace namespace.
- The specialist list is dentist-scoped: it returns only active dentists in the current dentist's clinic, excludes the current dentist, and exposes only safe display fields (`dentist_id`, `full_name`, `specialization`, `email`).
- Existing referral creation remains on `POST /api/dentists/me/xrays/:xrayId/referrals`; no schema change was made.
- Referral creation validates the selected/referral target is in the current dentist's clinic, then maps the selected dentist to existing `to_specialist_email` storage.
- Review Queue review submission behavior and patient-facing flows were not changed.

### Dentist patient search no-clinic UX
- Dentist patient search no longer surfaces a hard `Dentist is not assigned to a clinic` error when the dentist profile has no `clinic_id`.
- `GET /api/dentists/me/patient-search` returns an empty result with `meta.search_unavailable_reason = clinic_unassigned` for unassigned dentists.
- Dentist Patients frontend shows a friendly notice instead of treating the no-clinic state as a crash/error.
- Assigned dentists still search only within their clinic.
- Patient invite creation still requires clinic assignment through the stricter invite path.
- No database schema changes were made.

### Patient AI saved chat management
- Patient AI saved chats now support pin/unpin and delete/archive from the AI Assistant saved-chat list.
- Patient chat summaries include `is_pinned`, using existing `chat_sessions.is_pinned`.
- Patient `/api/chats` list sorting is pinned first, then `last_message_at DESC`, then `id DESC`.
- `PATCH /api/chats/:chatId/pin` toggles pin state for the authenticated patient's own active patient AI chat.
- `DELETE /api/chats/:chatId` is an archive alias; it soft-archives by setting `chat_sessions.status='closed'`.
- `PATCH /api/chats/:chatId/archive` remains supported.
- Delete/archive does not hard-delete messages, and Doctor AI chat behavior was not changed.

### Dentist frontend navigation and dashboard activity UX
- Dentist login page logo now links to the public home route `/`.
- Dentist internal sidebar logo now links to the dentist dashboard route `/dentist`.
- Dentist Dashboard Recent Activity shows the latest 5 items by default.
- `View All` / `Show Less` expands and collapses older activity client-side only.
- Backend dashboard query and response shape were unchanged.

### Patient Request Doctor Review selector UX
- Patient AI Assistant `Request Doctor Review` no longer uses browser-native `prompt()` or `confirm()` for dentist selection.
- The flow now opens an in-app modal. If one eligible dentist exists, the modal shows a confirmation view with dentist, clinic, and appointment details. If multiple eligible dentists exist, the modal shows selectable dentist cards/list before the patient confirms.
- If no eligible dentist exists, the page shows a clear in-app message telling the patient to book an appointment before requesting doctor review.
- Successful requests keep the existing pending behavior: the report card moves to `Review Requested`, the request button is disabled, and reload still rehydrates status from `GET /api/patients/me/xrays/:xrayId/review-request`.
- Eligibility remains appointment-based. `POST /api/patients/me/xrays/:xrayId/review-requests` was not changed, and backend privacy/access checks remain authoritative.
- `GET /api/patients/me/clinic-chat-options` was extended backward-compatibly with safe display fields: `dentist_specialization`, `appointment_date`, `appointment_start_time`, `appointment_end_time`, `appointment_status`, and `appointment_context`.
- Privacy/access rules remain unchanged; unrelated dentists are not exposed.

### Customer Care chat loading-state UX
- `PublicSupportWidget` now shows an immediate temporary assistant loading bubble after a public support user sends a message.
- English-dominant messages show `Thinking...`; Arabic-dominant messages show `جارٍ الرد...`.
- The temporary loader is replaced by the real Customer Care bot reply when the request succeeds.
- If the request fails or times out, the loader is replaced by a short retry/failure message in the detected language.
- This was a frontend-only UX improvement in `OdontoX/frontend/app/components/PublicSupportWidget.tsx`; no backend or Python customer-care logic was changed.

### Shared API URL normalization and Dentist PatientDetail protected images
- Frontend API URL construction is now normalized centrally in `OdontoX/frontend/app/lib/api.ts`.
- `VITE_API_BASE_URL` is trimmed, trailing slashes are removed, and unset/empty values still fall back to `http://localhost:5000/api`.
- Configured bases that do not already end with `/api`, such as `http://localhost:5000`, now get `/api` appended automatically.
- Caller paths are normalized to a single leading slash, and duplicate leading `/api` is stripped when the normalized base already ends with `/api`.
- Old persisted paths such as `/api/reports/1/pdf` and `/api/profile/picture/1` no longer produce `/api/api/...`.
- Backend routes were not changed.
- Dentist PatientDetail no longer builds hardcoded `http://localhost:5000/...` image URLs.
- Dentist PatientDetail X-ray cards use `/xrays/:id/file`; AI result raw images use `/xrays/:xray_id/file` when an X-ray id exists.
- PatientDetail protected images are fetched with the dentist JWT and rendered through blob URLs, with loading and `Image unavailable` fallback states.
- Backend authorization remains the source of truth for protected images; uploads are not exposed publicly.

### Auth/session edge-case hardening
- Dentist and admin logout now clear the matching legacy `odontox_token` / `odontox_user` entries when those legacy values belong to the same authenticated dentist/admin session.
- Dentist and admin protected layouts now validate stored sessions with `/profile` before rendering the protected shell.
- Invalid, expired, wrong-role, or stale dentist/admin sessions are cleared and redirected instead of briefly rendering protected UI.
- Patient protected routes now use a synchronous protected-route guard before rendering protected pages.
- Patient initial-load `401` / `403` responses clear patient auth and redirect to `/login-form`.
- Backend JWT/auth issuance and middleware behavior were not changed.
- Role-scoped storage and role separation remain unchanged; the update only tightens frontend session cleanup and initial-route guarding.
- Remaining manual QA: expired/wrong-role `localStorage` token testing in a real browser for patient, dentist, and admin route entry points.

### Frontend route-level code splitting
- Frontend production builds previously emitted a single large JavaScript chunk around `600.13 kB`, which triggered Vite's large chunk warning.
- Route-level lazy loading was added in:
  - `OdontoX/frontend/main.tsx`
  - `OdontoX/frontend/app/App.tsx`
  - `OdontoX/frontend/dentist/app/App.tsx`
  - `OdontoX/frontend/admin/app/App.tsx`
- Public, dentist, and admin app shells are lazy-loaded, and public/patient, dentist, admin/dev, and admin legacy pages are split by route.
- The main entry JavaScript chunk is now about `182.63 kB`, with heavy pages such as landing, patient AI chat, Doctor AI chat, patient treatment plan, and admin feedback loaded as separate chunks.
- The Vite large JavaScript chunk warning is gone.
- Routes, redirects, auth behavior, token handling, and backend behavior were not changed.
- Follow-up performance work remains optional: CSS is still globally bundled, and many small `lucide-react` icon chunks may be grouped later if request count becomes a concern.

### Public/patient landing navigation, CTAs, and branding polish
- Landing navigation anchors now scroll to the intended visible sections: `#model` targets `AI-Assisted Dental X-ray Analysis`, and `#features` targets `Designed for Dental Professionals`.
- Login/signup navigation to `/#model` and `/#features` now works after route navigation because the landing page handles the hash after React renders.
- Landing section scrolling uses explicit frontend scroll handling for the React Router/public landing context, with stable section targets for the absolute-positioned landing layout.
- FAQ page actions now reuse `PublicSupportWidget`: `Contact Support` opens the public support chat, and `Schedule Demo` opens the same chat with the prefill message `I'd like to schedule an OdontoX demo.`
- Public/patient branding now reuses the existing doctor "O" logo asset through `OdontoX/frontend/app/components/OdontoXBrand.tsx`.
- Landing, patient login/signup, FAQ, forgot-password, and patient internal pages now use consistent OdontoX branding.
- Doctor UI branding was intentionally left unchanged.

### Doctor AI chatbot persistence improvements
- Doctor AI clinical chats now persist automatically, so a dentist can refresh/leave and return to previous Doctor AI conversations.
- A Doctor AI chat is auto-created when the dentist analyzes an X-ray or sends the first chatbot message.
- Persistence reuses existing `chat_sessions` and `messages` safely with `chat_sessions.type='ai'`, `dentist_id` set to the owning dentist, `patient_id=NULL`, `clinic_id=NULL`, and active/closed status.
- Doctor AI chat routes are dentist-scoped under the existing Doctor AI namespace:
  - `GET /api/dentists/me/ai/chats`
  - `POST /api/dentists/me/ai/chats`
  - `PATCH /api/dentists/me/ai/chats/:chatId`
  - `PATCH /api/dentists/me/ai/chats/:chatId/pin`
  - `DELETE /api/dentists/me/ai/chats/:chatId`
  - `GET /api/dentists/me/ai/chats/:chatId/messages`
  - `POST /api/dentists/me/ai/chats/:chatId/messages`
  - `PATCH /api/dentists/me/ai/chats/:chatId/archive`
- Analysis-created chats now persist a real `doctor_ai_analysis` metadata message immediately, including `doctor_ai_analysis_id`, `ai_run_id`, and `original_filename`.
- Chats reload correctly after refresh with the same analysis context because backend inference prefers persisted chat metadata before falling back to the latest owned Doctor AI analysis.
- Chat summaries include pin state and analysis metadata. `chat_sessions.is_pinned` was added through `OdontoX/backend/config/alter-chat-sessions-doctor-ai-pinning.sql`, and lists sort pinned chats first, then by latest activity.
- The dentist frontend now loads saved Doctor AI chats on mount, opens previous chats, creates chats as needed, shows a scrollable saved-chat list with no 8-chat limit, and supports rename, pin/unpin, and archive/delete.
- Archive/delete is a soft delete using `chat_sessions.status='closed'`; message rows are not hard-deleted.
- Patient `/api/chats` behavior and patient chat persistence were not changed.
- Doctor-private AI sessions remain protected from unrelated dentists and generic session/message access for non-owning users.

### Doctor AI chatbot language and prompt refinement
- Doctor AI clinical chat now replies in the dominant language of the doctor's latest message.
- Arabic questions produce Arabic clinical responses; English questions produce English clinical responses.
- The doctor-specific prompt avoids overclaiming severity unless severity is explicitly present in the doctor analysis context.
- The prompt now emphasizes cautious clinical wording such as `suggestive of`, `may indicate`, `requires clinical correlation`, and `based on the AI findings`.
- Medication discussion remains high-level and clinician-oriented, without exact dosages or final treatment decisions.
- The clinical disclaimer remains: AI output supports clinical decision-making and does not replace dentist judgment.
- Patient chatbot behavior was not changed.

### Admin Doctor AI Feedback page polish
- Admin Doctor AI Feedback review now has clearer protected-image preview states.
- Protected image previews show a loading state while fetching with the admin JWT.
- Image fetch failures show `Preview unavailable` instead of silently leaving a gray placeholder.
- Feedback cards now show doctor name, email, phone when present, submitted time, and a rating badge.
- Analysis metadata now shows analysis id, AI run id when present, original filename, and analysis created time.
- The AI result section shows the stored summary, finding count, up to 6 findings, `+N more` for additional findings, and an explicit analysis-unavailable state when the joined analysis is missing.
- No backend, routing, security, or feedback submission behavior changed.

### Doctor AI Phase A — interactive View Output
- Doctor AI `View Output` now reuses the shared patient interactive `XrayViewerModal` instead of a doctor-only static output viewer.
- Dentists can interact with doctor-private detections the same way patient AI reports can: zoom, pan, hover detections, click detections, and use the side findings panel.
- The doctor viewer uses the doctor-owned raw image endpoint (`/api/dentists/me/ai/analyses/:id/image`) as the background image, not the annotated SVG.
- Detection overlays are rendered dynamically in the frontend from `doctor_ai_analyses.report_payload.findings`.
- Export PDF and doctor model feedback behavior remain unchanged.
- No backend changes were required for this viewer improvement; the existing doctor analysis payload already carries polygon `points`, confidence, mask source, and finding metadata.
- Privacy remains enforced by the authenticated doctor-owned image endpoint. Patients and unrelated dentists still cannot access doctor-private analysis images or output.

### Doctor AI Assistant architecture decision
- Doctor AI Assistant must be separate from the Patient AI Assistant.
- Patient `/api/chats` endpoints must not be reused directly for doctor AI because patient chat sessions, patient X-ray ownership, patient-facing prompts, and report visibility rules have different privacy semantics.
- Doctor standalone X-ray uploads must not be stored in patient `xrays`; that table remains patient-owned and patient-access controlled.
- Doctor AI analyses should be private to the owning doctor and admins only. Patients and unrelated dentists must not see doctor-private uploads, outputs, PDFs, or feedback.
- Patient analyses remain private unless explicitly shared through the existing patient doctor-review request workflow.
- Admins may review submitted doctor model feedback, including safe doctor info, feedback text/rating, image/report references, and analysis output.

Implemented Phase A:
- Doctor-owned analysis storage uses `doctor_ai_analyses`.
- Dentist-only X-ray upload/analyze endpoints live under the doctor-specific `/api/dentists/me/ai/*` route namespace.
- Existing AI model/provider pipeline is reused safely for inference, production detection filtering, annotated output, and report payload generation.
- Doctor analysis results are stored privately outside patient X-ray/report ownership.
- Doctor analyses support interactive `View Output` and backend PDF export.
- Doctor model feedback is tied to the analyzed image, AI result/report reference, doctor id, feedback text, and optional rating.
- Admin AI feedback review page/section exists.
- Doctor chatbot is not part of Phase A.

Current Phase B:
- Doctor-specific clinical chatbot is separate from the patient chatbot and does not reuse patient `/api/chats`.
- It uses a clinical/professional doctor prompt/persona and can read the selected/current or latest owned Doctor AI analysis as context.
- Doctor chat history is persisted in owner-scoped Doctor AI chat sessions, supports rename/pin/archive, and remains private to the owning dentist through the Doctor AI namespace.

### Patient-consent Doctor Review Request workflow
- Patient-uploaded X-rays and AI reports remain private to the patient by default after AI analysis.
- X-rays no longer automatically appear in the dentist Review Queue just because a dentist can otherwise access the patient.
- The patient must explicitly click `Request Doctor Review` from the patient AI Assistant report card.
- Eligible dentists are appointment-based: the patient selects from dentists returned by `GET /api/patients/me/clinic-chat-options`, which is based on non-cancelled appointments.
- Patient review requests use `POST /api/patients/me/xrays/:xrayId/review-requests`.
- Patient AI Assistant report cards now load persisted review status/results from `GET /api/patients/me/xrays/:xrayId/review-request` after messages load, so reloading the AI Assistant preserves the current doctor-review state from the backend.
- Patient-visible review states are `not_requested`, `pending`, `reviewed`, and `rejected`.
- Pending review requests hide `dentist_reviews.notes` from the patient because the pending note can be patient-generated request text. Reviewed/rejected results can show dentist notes.
- The patient review-status endpoint verifies the X-ray belongs to the authenticated patient and returns only minimal safe fields: `review_id`, `xray_id`, `status`, `notes`, and `dentist_name`.
- `dentist_reviews` is reused as the explicit request/queue record: `status='pending'` means requested and waiting for dentist review; duplicate pending requests are prevented server-side.
- Dentist Review Queue now only shows explicit pending `dentist_reviews` rows for the authenticated dentist. It no longer treats missing review rows as implicitly pending.
- Dentist dashboard pending-review count now counts explicit pending review requests only.
- Review Queue includes the latest `report_id` for each requested X-ray when available and supports authenticated AI Report PDF download.
- `GET /api/reports/:id/pdf` remains the existing route but now authorizes either the patient owner or an explicitly requested dentist with a matching `dentist_reviews` row for the report X-ray.
- Review Queue X-ray preview uses authenticated `GET /api/xrays/:id/file` access instead of raw `uploads/...` paths.
- X-ray file authorization allows only the patient owner or an explicitly requested dentist; uploads are not exposed publicly.
- Existing `/api/reviews` behavior remains unchanged. No schema changes were made for patient-visible review status/results.

### Treatment Plan booking OTP — email delivery
- Patient Treatment Plan booking now requires a real backend OTP before `POST /api/appointments/book` can reserve a slot through the public patient booking route.
- OTPs are generated server-side, hashed before storage in `appointment_booking_otps`, expire, enforce resend cooldown, enforce max attempts, and are consumed after successful verification.
- Current delivery is email by default (`BOOKING_OTP_DELIVERY_CHANNEL=email`) through the existing nodemailer email service.
- In local development, if SMTP is missing or SMTP delivery fails, OTP emails are written to `OdontoX/backend/logs/mail-outbox.log`.
- In production, SMTP delivery failure returns a safe email-delivery error instead of exposing SMTP internals.
- SMS/Twilio remains isolated for future use with `BOOKING_OTP_DELIVERY_CHANNEL=sms`.
- Required database SQL:
  - `OdontoX/backend/config/create-appointment-booking-otps.sql`
  - `OdontoX/backend/config/alter-appointment-booking-otps-email-delivery.sql`
- Google Identity Services console warnings are unrelated to Treatment Plan OTP because OTP uses authenticated booking endpoints, not Google auth.

### Authentication separation — role-scoped portal login
- Shared portal login through `/api/auth/login` is deprecated and rejects all portal logins.
- Password login is now role-scoped server-side:
  - `/api/auth/patient/login`
  - `/api/auth/dentist/login`
  - `/api/auth/admin/login`
- JWT payload compatibility preserved; existing `{id|user_id, role}` middleware behavior remains valid.
- Google Identity Services remains patient-only. Browser receives a Google ID token and posts `{id_token}` to `/api/auth/google`; backend rejects existing dentist/admin accounts.
- Regression coverage added in `OdontoX/backend/tests/auth-scoped-login.test.js`.

### Treatment-plan redesign — dynamic multi-session planner
- Static `condition → procedure` lookup replaced by a template-based, severity-aware multi-session planner (`python_ai_gateway/app.py:792-1758`).
- New response fields: `estimated_sessions`, `treatment_phases`, `session_plan[]`, `estimated_duration`, `priority_order`, `follow_up_requirements`, `clinical_reasoning`.
- Backward-compat preserved: `ai_report`, `daily_schedule`, `clinical_report` still emitted.
- Backend: new `getAiRunFindings` (`ai.service.js:361-396`) recovers bbox info from `reports.report_text.findings` so the `ai_run_id` path produces area-weighted severity. The controller (`ai.controller.js:141-185`) wires it in. Mock provider (`treatment-plan.mock.js`) mirrors the new shape.
- Severity scoring + clinical-report shape ported verbatim from `recomendation-system/recommendation.py`. Treatment-lookup base ported from `recomendation-system/add.py`. The two source scripts are NOT run as separate Flask services — only their logic is integrated.
- Verified with a 9-case TestClient suite (severe Caries + Impacted → 6-session 5-week journey, single moderate Caries → 1-session filling, mild Caries → preventive visit, mixed maintenance, failing RCT, multi-site, empty detections, legacy ai_run_id without bbox, original smoke-test contract).

### Environment cleanup
- Gateway venv standardized at `E:\Project_Chatbot\.venv-gateway` (Python 3.13.2, mirrors `E:\MLNN_Project_2025\venv` 1:1, 211 packages, all RAG + langchain 0.3.x + ultralytics + torch + pymysql + psycopg).
- Removed unused environments: `Project_Chatbot/.venv`, `Project_Chatbot/Rag_Model/Rag_Model/.venv`, `…/venv`, `…/venv311`.
- `.vscode/settings.json` pins `python.defaultInterpreterPath` to `.venv-gateway` and sets `python.analysis.extraPaths` so Pylance resolves `from doctor_agent.main import app` and `from detection_constants import ...`.

## Active Bugs / Open Risks
- Backend smoke test (`npm run smoke`) requires the backend + gateway to be running first (otherwise `ECONNREFUSED`).
- Chat and scheduling providers intentionally fall back to mock on integration errors (`OdontoX/backend/src/modules/ai/providers/chatbot.provider.js:35-37`, `scheduling.provider.js:21-24`). Treatment-plan provider does the same when `ALLOW_MOCK_AI_FALLBACK=true`.
- Doctor rating upserts are implemented, but the doctor aggregate card in patient appointments still needs follow-up verification/fix after save/refresh; clinic rating aggregate display is working.

## Deployment Status
- Docker Compose support is present for reproducible local full-stack startup and is additive; it does not replace local non-Docker development.
- Root Docker files: `docker-compose.yml`, `docker-compose.dev.yml`, `.env.example`, and `.dockerignore`.
- Service Dockerfiles: `OdontoX/backend/Dockerfile`, `OdontoX/frontend/Dockerfile`, and `python_ai_gateway/Dockerfile`.
- Frontend container uses nginx static serving with runtime env injection through `OdontoX/frontend/nginx.conf`, `OdontoX/frontend/public/env.js`, `OdontoX/frontend/public/env.template.js`, and `OdontoX/frontend/docker-entrypoint.d/40-odontox-env.sh`.
- MySQL first-run compatibility init is captured in `OdontoX/docker/mysql/10-compat-migrations.sql`.
- Existing databases need these additive migration files for the latest documented work before relying on those features:
  - `OdontoX/backend/config/add-dentist-clinic-location.sql`
  - `OdontoX/backend/config/create-doctor-clinic-ratings.sql`
  - `OdontoX/backend/config/create-medication-schedule-occurrence-overrides.sql`
  - `OdontoX/backend/config/alter-medication-schedules-days-of-week.sql`
- Compose persists MySQL, backend uploads, Chroma/RAG data, scheduling fallback state, and local mail outbox through named volumes.
- Internal service URLs use Docker service names: backend to Python gateway uses `http://odontox-python-gateway:8001`, backend to MySQL uses `odontox-mysql:3306`, and Python scheduling callbacks use `http://odontox-backend:5000/api/internal`.
- Docker startup: `cp .env.example .env`, then `docker compose --env-file .env up --build`.
- Docker dev override: `docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env up --build`.
- No CI/CD pipeline manifests in this repository path. **Needs Verification** for production pipeline ownership.
- Environment-based toggles enable safe rollout of Python AI features (`OdontoX/backend/src/config/env.js:12-30`).

## Known Blockers
- Backend + gateway must both be running to validate the end-to-end flows (smoke + chat-stream + treatment-plan).
- Some readiness/audit markdown files in the repo root reference older path names; treat those reports as advisory, not source of truth.

## Unfinished Optional Work
- Streaming RAG is feature-flagged (`STREAM_RAG`); on by default in `.env` but disable-able for rollback.
- Agent persistence enhancements not evidenced in live service code. **Needs Verification** if external infra adds this.
- FE does not yet render the new treatment-plan roadmap fields (`session_plan`, `clinical_reasoning`, etc.) — the existing `ai_report` + `daily_schedule` rendering still works thanks to backward compatibility.
- Ratings/location next steps remain intentionally outside the completed phases: optional patient-private saved-rating GET support (Phase 2.5), saved patient location preferences, map rendering, and richer date-specific proximity/availability scoring.

## Production Readiness Summary
- Core implementation exists for auth, booking, chat, xray analysis, reports, treatment-plan suggestion, and scheduling.
- Production hardening gaps remain around structured logging, dependency pinning/version governance, and explicit startup config validation.

See [[docs/audits/deployment_readiness.md]] and [[docs/bugs/known_issues.md]].
