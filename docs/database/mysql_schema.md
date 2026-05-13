# MySQL Schema

## What
Primary OdontoX domain schema (users, chats, xrays, reports, scheduling, prescriptions).

## Source of Truth
`OdontoX/database_scheme.sql:49-473`

## Core Entity Groups
| Group | Tables |
|---|---|
| Identity/Roles | `roles`, `users`, `user_privacy`, `tos_acceptance` |
| Clinic Graph | `clinics`, `clinic_phones`, `dentists`, `patients` |
| Messaging | `chat_sessions`, `messages`, `message_reactions`, `message_reports` |
| Imaging/AI | `xrays`, `ai_runs`, `detections`, `reports`, `dentist_reviews`, `referrals` |
| Treatment/Medication | `treatment_plans`, `medications`, `prescriptions`, `prescription_items`, `medicines_master`, `medication_schedules` |
| Scheduling | `schedules`, `time_slots`, `appointments`, `notifications` |
| Audit | `activity_logs`, `ai_feedback` |

## Why
All backend persistence modules map to these tables via Sequelize and raw SQL queries.

## Risks
- Historical dump files (`odontoxtest1.sql`, `odontoxtest7.sql`) differ from current schema snapshot; avoid using them as canonical unless migration intent is explicit.

## Related
[[docs/database/entity_relationships.md]], [[docs/backend/module_map.md]]
