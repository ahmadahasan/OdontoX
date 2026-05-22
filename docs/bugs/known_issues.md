# Known Issues

This file tracks unresolved issues only. Resolved authentication, Google auth,
frontend build, Treatment Plan OTP, patient AI saved-chat management, dentist
patient-search no-clinic handling, Review Queue referral modal, dentist logo
navigation, Recent Activity view-toggle, Doctor Control explicit slot
generation, Patient X-ray Recommendations Phase 2, Patient Treatment Planning
weekly calendar occurrence controls, Doctor Patients merged search, and patient
chatbot semantic router/conversational-memory plus Doctor AI medication/red-flag safety polish are tracked in
[[docs/bugs/resolved_issues.md]].

## Main OdontoX Frontend
| Status | Issue | Notes / Evidence | Suggested task split |
|---|---|---|---|
| needs manual QA | Auth/session browser regression coverage | Auth/session edge-case fixes are documented as resolved: dentist/admin logout clears matching legacy storage, dentist/admin layouts validate `/profile` before protected shell render, stale/wrong-role sessions clear and redirect, patient routes use a synchronous protected guard, and patient initial-load `401` / `403` clears auth. Remaining work is browser QA, not a known code defect | Manually seed expired or wrong-role `localStorage` tokens across patient, dentist, and admin route entry points and confirm clearing/redirect behavior |
| pending | Forgot password recovery flow | Password recovery flow is not confirmed as implemented end-to-end | Verify backend support, email delivery, reset-token storage, and frontend pages |
| pending | Customer care AI chatbot integration | Customer care chatbot integration remains product/implementation work | Define provider, scope, routing, and escalation to human support |
| follow-up | Frontend CSS remains globally bundled | Route-level JS splitting is resolved, but public/admin/dentist CSS is still emitted as one global stylesheet | Consider CSS import boundaries or per-shell stylesheet loading if CSS payload becomes a measured bottleneck |
| follow-up | Many small `lucide-react` icon chunks after route splitting | Vite no longer warns about large JS chunks, but dynamic route splitting can produce many tiny icon chunks | Consider a later `manualChunks` grouping pass only if network request count becomes a production concern |

## Platform / Backend Watchlist
| Status | Issue | Evidence | Risk |
|---|---|---|---|
| pending | Profile immutability constraints on phone/DOB | Backend rejects changes once set and UI disables edits when present | Users cannot self-correct bad initial values without admin/support flow |
| partially resolved | Chat/provider mock fallbacks can hide degraded AI behavior | Providers can fall back to mock depending on environment/config | Production should keep mock fallback disabled and surface upstream failures clearly |
| needs investigation | Backend smoke requires manually started services | Smoke tests fail with `ECONNREFUSED` when backend/gateway are not running | False-negative readiness checks unless process startup is automated |
| pending | Review request timestamps/audit trail | `dentist_reviews` has no `created_at`/`updated_at`, so requested/reviewed ordering falls back to X-ray/report/review id behavior and there is no explicit request timestamp. No schema change was made for the minimal consent workflow. | Consider a future additive migration for request/review timestamps and audit status history |
| follow-up | Slot generation lacks schema-level duplicate guard | Doctor Control preview/generate skips existing duplicate intervals and blocks duplicate weekly schedules, but there is not yet a database unique constraint for `(dentist_id, slot_date, start_time, end_time)`. Concurrent generate requests could still race until a schema-level guard exists. | Add a future unique/index strategy after cleaning existing duplicates and deciding how to handle legacy `NULL`-type rows |
| follow-up | No holiday or exception-date model for scheduling | Off days are currently represented as no weekly schedule row for that weekday. There is no per-date holiday, vacation, or exception table yet. | Add an exception-date model if clinics need one-off closures or doctor vacations |
| follow-up | No slot generation batch/audit table | Explicit generation reports counts immediately but does not persist generation batch metadata or audit history. | Add a generation batch/audit table if admins need rollback/history/reporting |
| follow-up | Slot generation is per doctor/date range only | Doctor Control Phase 2 intentionally avoids clinic-wide or multi-doctor generation. | Consider clinic-wide generation only after per-doctor behavior is stable and auditable |
| follow-up | Recommendation rule matching depends on known model labels | Patient X-ray Recommendations Phase 2 groups findings by deterministic label aliases such as caries, filling, root canal, impacted, and periodontal/gum/bone terms. New model labels may fall into the generic review bucket until aliases are added. | Add aliases when model output labels change or new classes are introduced |
| follow-up | Recommendation priority does not include patient symptoms yet | Priority labels are derived from detected condition categories only. The rule engine does not yet combine findings with patient-reported pain, swelling, sensitivity, bleeding, or other symptoms. | Add optional symptom context only if collected safely from the patient UI |
| follow-up | Recommendation sanitizer is not a worldwide drug dictionary | The backend sanitizer blocks common medication, dosage, and prescription wording, but it is not exhaustive for every possible drug name or spelling worldwide. | Expand blocked terms over time and keep deterministic tests for medication/dosage leakage |
| follow-up | Patient semantic router Phase 1 still keeps legacy fallback | Patient `/ai/chat-rag` and `/ai/chat-rag/stream` now have conversation state, optional LLM semantic routing, contextual follow-up handling, buffered SSE sanitization, and persisted stream history. The old heuristic gate still remains as fallback, follow-up intent uses lightweight patterns, and language detection is heuristic. | Observe safe routing logs with `PATIENT_SEMANTIC_ROUTER=true` in canary/staging before reducing deterministic fallback logic in Phase 2 |
| follow-up | Doctor AI medication sanitizer is pattern-based | Doctor AI now blocks medication names/dosages/regimens before RAG and sanitizes common generated medication leaks afterward, but the sanitizer is not a complete global formulary or spelling dictionary. | Keep regression tests for medication-name/dosage leakage and expand blocked terms based on observed failures |
| follow-up | Patient Treatment Planning occurrence editing is scoped to the selected occurrence | Occurrence-level edit/delete is intentionally implemented through `medication_schedule_occurrence_overrides`. This phase does not add drag/drop calendar editing, bulk occurrence editing, or a richer explicit "edit entire schedule" workflow beyond the existing schedule/series behavior. | Keep occurrence and series actions visually separate if broader schedule editing is expanded later |
| follow-up | Patient Treatment Planning doctor-prescribed occurrences need careful ownership semantics | Patient-created medication schedules can use occurrence-level edit/delete. If future doctor-prescribed medication records share the same UI, keep patient edit/delete permissions constrained by source and ownership. | Verify source-specific permissions before enabling edits for any doctor-authored prescription data |
| follow-up | Date-only medication occurrence handling must remain strict | The current calendar avoids timezone off-by-one bugs by treating occurrence dates as `YYYY-MM-DD` date-only values. Future patches that convert through local `Date` or UTC serialization can reintroduce day shifts. | Add regression tests when changing date helpers or API date formats |
| follow-up | Doctor rating aggregate display in patient appointments UI | Doctor rating upsert is implemented and saves through the patient endpoint, but the doctor aggregate card may not update/display correctly after save or refresh in patient appointments. Clinic rating aggregate display works. | Trace the patient appointments doctor aggregate read/update path before expanding ratings UI further |
| optional | Patient-private saved rating reads are not implemented | Phase 2 rating writes are safe because doctor/clinic endpoints upsert by patient and target. The patient UI can show `Rate/Edit`, but it does not have a dedicated GET response to preload private prior comment/star values after refresh. | Add a Phase 2.5 saved-ratings GET endpoint only if product wants persistent edit prefill |
| planned | LangGraph proximity scheduling is not started | Ratings and locations are stored/read, but the scheduling assistant does not yet request patient location or rank nearest doctors/clinics by distance, rating, specialty, and availability. | Phase 3: add patient location permission/input, nearest doctor/clinic tools, and distance/rating/specialty ranking without invented distances |

## Repository-Reported Advisory Items
Additional historical reports exist in:
- `/FINAL_KNOWN_ISSUES.md`
- `/CRITICAL_RISKS.md`
- `/PRODUCTION_READINESS_REPORT.md`

These reports may reference older paths or already-resolved issues. Validate
against live code before remediation.
