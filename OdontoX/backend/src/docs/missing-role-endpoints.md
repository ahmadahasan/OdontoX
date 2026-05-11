# OdontoX Missing Dentist and Admin Endpoints

Base path: `/api`

Response envelope should match existing controllers:

```json
{
  "success": true,
  "message": "Readable action message",
  "data": {}
}
```

All protected endpoints require `Authorization: Bearer <jwt>`. Endpoints below also require completed phone profile because most existing module routes are mounted behind `requirePhoneMiddleware`.

## Inventory Assumptions

- Roles are fixed to `patient`, `dentist`, and `admin`.
- Current resources already exist for clinics, dentists, patients, schedules, slots, appointments, X-rays, AI runs, reviews, referrals, treatment plans, prescriptions, medicines, message reports, roles, and activity logs.
- Existing access rules imply patients see their own records, dentists see records they own or supervise, and admins can see platform-wide records.
- Dentist clinical work is centered on assigned clinic patients, appointments, X-rays, AI review validation, treatment plans, prescriptions, referrals, and patient chat.
- Admin work is centered on user/account governance, clinic and dentist setup, catalog management, moderation, audit logs, and platform-level reporting.
- The current X-ray module is patient-scoped, so dentist/admin X-ray inventory endpoints need broader access control.
- `dentist_reviews` exists in the database, so explicit dentist review queue endpoints should be first-class instead of only generic `/reviews`.

## Dentist Endpoints

### Dentist Dashboard

`GET /dentists/me/dashboard`

Role: `dentist`

Purpose: Summary cards for the dentist workspace.

Query:

- `date_from`, `date_to` optional ISO dates.

Returns:

```json
{
  "appointments_today": 8,
  "pending_reviews": 4,
  "active_patients": 27,
  "unread_messages": 3,
  "recent_activity": []
}
```

Assumption: frontend will need one low-latency endpoint instead of stitching appointments, reviews, patients, and chats.

### My Patients

`GET /dentists/me/patients`

Role: `dentist`

Query:

- `clinic_id`, `q`, `has_pending_review`, `limit`, `offset`

Returns assigned patients only. A patient is visible when `patients.clinic_id` equals the dentist clinic, or when the patient has an appointment, X-ray review, treatment plan, prescription, or chat with the dentist.

Assumption: existing `GET /dentists/:userId/patients` exposes the shape but should be replaced by a self-scoped endpoint to avoid dentists enumerating other dentists by ID.

`GET /dentists/me/patients/:patientId`

Role: `dentist`

Returns patient demographics, clinic assignment, latest appointments, X-rays, reviews, treatment plans, prescriptions, and privacy flags.

### Dentist Appointments

`GET /dentists/me/appointments`

Role: `dentist`

Query:

- `status` one of `confirmed`, `completed`, `cancelled`
- `date_from`, `date_to`
- `patient_id`

Returns the same appointment shape as existing `/appointments`, filtered to `dentist_id = req.user.id`.

`PATCH /dentists/me/appointments/:appointmentId/status`

Role: `dentist`

Body:

```json
{ "status": "completed" }
```

Allowed statuses: `confirmed`, `completed`, `cancelled`.

Assumption: existing `/appointments/:id/status` already implements the core behavior, but this role endpoint makes ownership explicit.

### Dentist Availability

`GET /dentists/me/schedules`

`POST /dentists/me/schedules`

`PUT /dentists/me/schedules/:scheduleId`

`DELETE /dentists/me/schedules/:scheduleId`

Role: `dentist`

Body for create/update:

```json
{
  "clinic_id": 1,
  "day_of_week": "mon",
  "start_time": "09:00:00",
  "end_time": "17:00:00",
  "slot_duration": 30,
  "break_duration": 5
}
```

Server must set `dentist_id = req.user.id`.

Assumption: current schedule endpoints accept `dentist_id` in body; dentist-owned routes should not trust that field from clients.

`GET /dentists/me/slots`

`POST /dentists/me/slots`

`PUT /dentists/me/slots/:slotId`

Role: `dentist`

Server must enforce `slot.dentist_id = req.user.id`.

### Dentist X-Ray Review Queue

`GET /dentists/me/review-queue`

Role: `dentist`

Query:

- `status` one of `pending`, `reviewed`, `rejected`
- `patient_id`, `date_from`, `date_to`

Returns X-rays available to this dentist with latest AI run, detections, existing review, patient summary, and uploaded file metadata.

Visibility: assigned clinic patients, direct appointments, or existing chat/session relationship.

`POST /dentists/me/xrays/:xrayId/reviews`

Role: `dentist`

Body:

```json
{
  "notes": "Caries suspected on upper molar.",
  "status": "reviewed"
}
```

Creates a `dentist_reviews` row with `dentist_id = req.user.id`.

`PATCH /dentists/me/reviews/:reviewId`

Role: `dentist`

Body:

```json
{
  "notes": "Updated clinical note.",
  "status": "rejected"
}
```

Assumption: AI findings are supportive only and need dentist validation before being presented as clinical output.

### Dentist Patient Clinical Records

`GET /dentists/me/patients/:patientId/xrays`

`GET /dentists/me/patients/:patientId/prescriptions`

`GET /dentists/me/patients/:patientId/treatment-plans`

Role: `dentist`

These are filtered views over existing resources for a single patient the dentist may access.

`POST /dentists/me/patients/:patientId/treatment-plans`

Role: `dentist`

Body:

```json
{
  "diagnosis_summary": "Mild periodontal disease.",
  "plan_text": "Scaling, review in 6 weeks.",
  "medications": [
    { "med_name": "Ibuprofen", "dosage": "400mg", "instructions": "As needed after meals" }
  ]
}
```

Server sets `dentist_id = req.user.id`.

`POST /dentists/me/patients/:patientId/prescriptions`

Role: `dentist`

Body:

```json
{
  "title": "Post-procedure medication",
  "description": "Pain control after extraction",
  "expires_at": "2026-06-03",
  "items": [
    { "medicine_id": 1, "dosage": "500mg", "instructions": "Twice daily" }
  ]
}
```

Creates prescription with `source = "doctor"`, `created_by = req.user.id`, `status = "approved"`.

### Dentist Referrals

`POST /dentists/me/xrays/:xrayId/referrals`

Role: `dentist`

Body:

```json
{
  "to_specialist_email": "specialist@example.com",
  "note": "Please review suspected impacted wisdom tooth."
}
```

Server sets `from_dentist_id = req.user.id`.

Assumption: referrals are tied to X-rays in the existing schema.

## Admin Endpoints

### Admin Dashboard

`GET /admin/dashboard`

Role: `admin`

Returns platform counts and operational health:

```json
{
  "users": { "patients": 120, "dentists": 14, "admins": 2 },
  "clinics": 6,
  "appointments_today": 42,
  "pending_reviews": 18,
  "ai_runs": { "pending": 2, "failed": 1, "completed_today": 31 },
  "open_message_reports": 5
}
```

Assumption: admins need cross-module totals without issuing many list calls.

### User Governance

`GET /admin/users`

Role: `admin`

Query:

- `role`, `clinic_id`, `is_active`, `q`, `limit`, `offset`

Returns users with role, dentist/patient profile, clinic, and timestamps.

`POST /admin/users`

Role: `admin`

Body:

```json
{
  "role": "dentist",
  "full_name": "Dr. Lina Haddad",
  "email": "lina@example.com",
  "phone": "+962790000000",
  "password": "temporary-password",
  "clinic_id": 1,
  "license_number": "DENT-123",
  "specialization": "Orthodontics"
}
```

Creates user plus `dentists` or `patients` profile based on role.

Assumption: existing `POST /auth/doctors` creates dentists only; admin needs one canonical user creation endpoint.

`GET /admin/users/:userId`

`PATCH /admin/users/:userId`

`PATCH /admin/users/:userId/status`

Role: `admin`

Status body:

```json
{ "is_active": false }
```

Use soft deactivate via `users.is_active`; do not delete clinical history.

### Dentist Management

`GET /admin/dentists`

`GET /admin/dentists/:dentistId`

`PATCH /admin/dentists/:dentistId`

Role: `admin`

Patch body:

```json
{
  "clinic_id": 1,
  "license_number": "DENT-123",
  "specialization": "Endodontics",
  "bio": "Clinical bio"
}
```

Assumption: current public dentist list exists, but admin needs operational fields and profile editing.

`PUT /admin/dentists/:dentistId/clinic`

Role: `admin`

Body:

```json
{ "clinic_id": 2 }
```

### Patient Management

`GET /admin/patients`

`GET /admin/patients/:patientId`

`PUT /admin/patients/:patientId/clinic`

Role: `admin`

Body:

```json
{ "clinic_id": 1 }
```

Assumption: existing patient assignment route allows admin/dentist; admin namespace should own platform-level assignment.

### Admin Appointments and Availability

`GET /admin/appointments`

Role: `admin`

Query:

- `clinic_id`, `dentist_id`, `patient_id`, `status`, `date_from`, `date_to`

Returns all appointments.

`PATCH /admin/appointments/:appointmentId/status`

Role: `admin`

Body:

```json
{ "status": "cancelled" }
```

`GET /admin/schedules`

`POST /admin/schedules`

`PUT /admin/schedules/:scheduleId`

`DELETE /admin/schedules/:scheduleId`

Role: `admin`

Use existing schedule body, with explicit `dentist_id`.

### Admin X-Rays, AI Runs, and Reports

`GET /admin/xrays`

Role: `admin`

Query:

- `patient_id`, `uploaded_by`, `clinic_id`, `date_from`, `date_to`, `has_ai_result`

Returns all X-rays with patient, uploader, latest AI run, and review status.

`GET /admin/ai/runs`

Role: `admin`

Query:

- `status`, `xray_id`, `model_version`, `date_from`, `date_to`

`GET /admin/ai/runs/:runId`

Role: `admin`

Returns run details, raw output, detections, feedback, and linked X-ray.

`GET /admin/reports`

Role: `admin`

Query:

- `patient_id`, `generated_by`, `xray_id`, `date_from`, `date_to`

Assumption: existing report routes are ID-only; admin needs discoverability.

### Admin Moderation

`GET /admin/message-reports`

Role: `admin`

Query:

- `status`, `reported_by`, `limit`, `offset`

`PATCH /admin/message-reports/:reportId`

Role: `admin`

Body:

```json
{
  "status": "resolved",
  "admin_note": "Reviewed and closed."
}
```

Implementation note: current `message_reports` table only stores `message_id`, `reported_by`, `reason`, and `created_at`; add `status`, `resolved_by`, `resolved_at`, and `admin_note` before building this endpoint.

### Admin Audit Logs

`GET /admin/activity-logs`

Role: `admin`

Query:

- `user_id`, `action`, `date_from`, `date_to`, `limit`, `offset`

`GET /admin/activity-logs/:id`

Role: `admin`

Assumption: existing activity log routes are authenticated but not admin-restricted; admin namespace should enforce `roleMiddleware("admin")`.

## Implementation Notes

- Prefer adding `admin.routes.js` and `dentist-workspace.routes.js` rather than overloading public resource routes.
- Reuse existing services where ownership rules are already correct; add new service methods only for broader dentist/admin reads.
- For dentist routes, never trust `dentist_id` from request bodies; derive it from `req.user.id`.
- For admin routes, do not hard-delete users. Use `users.is_active` and preserve clinical foreign keys.
- Return `404` instead of `403` when a dentist requests inaccessible patient clinical records, matching existing privacy behavior.
- Add indexes if the new list endpoints are slow: `appointments(dentist_id, status)`, `xrays(patient_id, created_at)`, `dentist_reviews(dentist_id, status)`, `users(role_id, is_active)`.
