# MySQL Schema

## What
Primary OdontoX domain schema (users, chats, xrays, reports, scheduling, prescriptions).

## Source of Truth
`OdontoX/database_scheme.sql:49-473`

## Core Entity Groups
| Group | Tables |
|---|---|
| Identity/Roles | `roles`, `users`, `user_privacy`, `tos_acceptance` |
| Clinic Graph | `clinics`, `clinic_phones`, `dentists`, `patients`, `doctor_ratings`, `clinic_ratings` |
| Messaging | `chat_sessions`, `messages`, `message_reactions`, `message_reports` |
| Imaging/AI | `xrays`, `ai_runs`, `detections`, `reports`, `dentist_reviews`, `referrals` |
| Treatment/Medication | `treatment_plans`, `medications`, `prescriptions`, `prescription_items`, `medicines_master`, `medication_schedules`, `medication_schedule_occurrence_overrides` |
| Scheduling | `schedules`, `time_slots`, `appointments`, `notifications` |
| Audit | `activity_logs`, `ai_feedback` |

## Medication Schedule Occurrence Overrides
Patient Treatment Planning preserves medication recurrence series in
`medication_schedules`. Per-date exceptions are stored in
`medication_schedule_occurrence_overrides`:

| Column | Purpose |
|---|---|
| `id` | override primary key |
| `schedule_id` | parent `medication_schedules.id` |
| `occurrence_date` | date-only occurrence being changed |
| `action` | `deleted` hides the occurrence; `edited` applies override fields |
| `override_name` | nullable one-occurrence name override |
| `override_description` | nullable one-occurrence description override |
| `override_color` | nullable one-occurrence color override |
| `created_at`, `updated_at` | audit timestamps |

`UNIQUE(schedule_id, occurrence_date)` prevents duplicate exception rows for the
same dated occurrence. Existing databases must apply
`OdontoX/backend/config/create-medication-schedule-occurrence-overrides.sql`.

## Phase 1 Ratings And Locations
`doctor_ratings` stores one doctor rating per `(patient_id, dentist_id)` and
`clinic_ratings` stores one clinic rating per `(patient_id, clinic_id)`. Each row
has integer `rating`, nullable `comment`, and timestamps; backend validation
enforces the `1..5` rating range and completed-appointment eligibility.

| Table | Foreign keys | Aggregate target |
|---|---|---|
| `doctor_ratings` | `patient_id -> users.id`, `dentist_id -> users.id` | doctor public responses |
| `clinic_ratings` | `patient_id -> users.id`, `clinic_id -> clinics.id` | clinic public responses |

`clinics` and `dentists` have nullable `address_label`, `latitude`,
`longitude`, and `google_place_id` columns. Read responses expose the label and
coordinates; `google_place_id` remains write-side admin location metadata.
Assigned dentists inherit the clinic location as their effective public
location. Independent dentists with `clinic_id = NULL` use their own dentist
location columns. Admin assignment to a clinic clears stale dentist-specific
location values so clinic ownership stays the source of truth.
Existing databases must apply
`OdontoX/backend/config/create-doctor-clinic-ratings.sql` and
`OdontoX/backend/config/add-dentist-clinic-location.sql`.

## Current Required Additive Migrations
Existing databases that predate the current schema need these migrations for
the latest completed ratings/location and Patient Treatment Planning state:

| Migration | Purpose |
|---|---|
| `OdontoX/backend/config/add-dentist-clinic-location.sql` | nullable doctor/clinic location fields |
| `OdontoX/backend/config/create-doctor-clinic-ratings.sql` | doctor and clinic rating tables |
| `OdontoX/backend/config/create-medication-schedule-occurrence-overrides.sql` | one-occurrence Treatment Planning edit/delete overrides |
| `OdontoX/backend/config/alter-medication-schedules-days-of-week.sql` | weekday recurrence storage used by medication schedule expansion |

## Why
All backend persistence modules map to these tables via Sequelize and raw SQL queries.

## Risks
- Historical dump files (`odontoxtest1.sql`, `odontoxtest7.sql`) differ from current schema snapshot; avoid using them as canonical unless migration intent is explicit.

## Related
[[docs/database/entity_relationships.md]], [[docs/backend/module_map.md]]
