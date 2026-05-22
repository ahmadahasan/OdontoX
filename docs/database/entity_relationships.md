# Entity Relationships

## What
High-level relationship map of active MySQL entities.

```
roles 1---* users
users 1---1 dentists
users 1---1 patients
clinics 1---* clinic_phones
clinics 1---* dentists
clinics 1---* patients
users 1---* doctor_ratings (patient_id/dentist_id)
clinics 1---* clinic_ratings
users 1---* clinic_ratings (patient_id)

chat_sessions 1---* messages
messages 1---* message_reactions
messages 1---* message_reports

users 1---* xrays (patient_id/uploaded_by)
xrays 1---* ai_runs
ai_runs 1---* detections
xrays 1---* reports
xrays 1---* dentist_reviews
xrays 1---* referrals

users 1---* treatment_plans (patient/dentist)
treatment_plans 1---* medications

prescriptions 1---* prescription_items
prescription_items 1---* medication_schedules
medicines_master 1---* prescription_items
medication_schedules 1---* medication_schedule_occurrence_overrides

schedules -> time_slots -> appointments
```

## Why
Supports debugging of data-access code and safe schema changes.

## Evidence
- SQL FKs: `OdontoX/database_scheme.sql:74-473`
- Sequelize associations: `OdontoX/backend/src/models/index.js:361-420`

## Risks
- Some runtime queries use raw SQL and may not enforce all ORM-level assumptions.

See [[docs/database/mysql_schema.md]].
