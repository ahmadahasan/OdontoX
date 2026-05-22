# Request / Response Examples

Real endpoint shapes from controllers and smoke tests.

## 1) Patient Login
**POST** `/api/auth/patient/login`

Request:
```json
{"email":"user@example.com","password":"secret"}
```

Response shape (`auth.controller.js:56-60`):
```json
{"success":true,"message":"Login successful","data":{"user":{},"token":"..."}}
```

Dentist and admin login use the same response envelope at
`/api/auth/dentist/login` and `/api/auth/admin/login`. The legacy
`/api/auth/login` endpoint is deprecated and rejects portal logins.

Wrong-role example:
```json
{"success":false,"message":"This login is only for patient accounts"}
```

Deprecated shared login response:
```json
{
  "success": false,
  "message": "This login endpoint is no longer available. Use the patient, dentist, or admin login endpoint."
}
```

## 2) Patient Google Login / Signup
**POST** `/api/auth/google`

Request from the frontend after Google Identity Services returns a browser credential:
```json
{"id_token":"<google-id-token>"}
```

Success response shape:
```json
{
  "token": "...",
  "user": {
    "id": 1,
    "full_name": "Patient Name",
    "email": "patient@example.com",
    "role": "patient",
    "phone": null,
    "requires_phone_setup": true
  }
}
```

Non-patient existing accounts are rejected:
```json
{"success":false,"message":"Google sign-in is only available for patient accounts"}
```

## 3) Treatment Plan Appointment Booking OTP
**POST** `/api/appointments/book/otp`

This endpoint requires an authenticated patient with a completed phone profile
because it is mounted behind `authMiddleware` and `requirePhoneMiddleware`. The
OTP itself is currently delivered to the authenticated patient's email address.

Request:
```json
{"slot_id":123}
```

Success response:
```json
{
  "success": true,
  "data": {
    "delivery_channel": "email",
    "masked_phone": "pa***@example.com",
    "masked_email": "pa***@example.com",
    "expires_in_seconds": 300,
    "resend_cooldown_seconds": 60
  }
}
```

**POST** `/api/appointments/book`

Request:
```json
{"slot_id":123,"dentist_id":45,"otp_code":"123456"}
```

Wrong or expired code responses:
```json
{"success":false,"message":"Verification code is incorrect"}
```

```json
{"success":false,"message":"Verification code has expired. Request a new code."}
```

The OTP is generated server-side, sent by email to the authenticated patient's
email address, hashed before storage, expires, enforces max attempts, enforces a
resend cooldown, and is consumed on successful booking verification. SMS
delivery remains isolated for future use behind `BOOKING_OTP_DELIVERY_CHANNEL=sms`.
Shared/internal appointment creation flows continue to call the booking service
without this public-route OTP precondition.

Development email fallback:
If SMTP is missing or unreachable outside production, the email service writes
the OTP email to `OdontoX/backend/logs/mail-outbox.log`. Production SMTP failure
returns a safe delivery error without SMTP internals.

Google Identity Services warnings are unrelated to this flow; Treatment Plan OTP
uses the authenticated appointment booking endpoints, not Google auth.

## 4) Patient Doctor And Clinic Ratings
The appointment UI sends these requests only after an appointment is completed.
The backend enforces eligibility and updates the existing row for the same
patient and target.

**PUT** `/api/patients/me/doctor-ratings/45`

Request:
```json
{"rating":5,"comment":"Careful and clear"}
```

Update response shape:
```json
{
  "success": true,
  "message": "Doctor rating saved successfully",
  "data": {
    "id": 9,
    "patient_id": 1,
    "dentist_id": 45,
    "rating": 5,
    "comment": "Careful and clear",
    "state": "updated"
  }
}
```

**PUT** `/api/patients/me/clinic-ratings/12`

Request:
```json
{"rating":4,"comment":null}
```

Clinic creation and edit payloads can include admin-selected location metadata:
```json
{
  "name": "OdontoX Clinic",
  "address_label": "Queen Rania St, Amman",
  "latitude": 31.98765,
  "longitude": 35.91234,
  "google_place_id": "ChIJ..."
}
```

## 5) Patient Medication Schedule Occurrence Override
**PUT** `/api/patients/me/medication-schedules/:scheduleId/occurrences/:occurrenceDate`

Edits one generated occurrence only. The parent recurrence series remains in
`medication_schedules`; the selected date override is stored in
`medication_schedule_occurrence_overrides`.

Request:
```json
{
  "name": "مسكن ألم",
  "description": "After meal",
  "color": "#2D9CDB"
}
```

Success response shape:
```json
{
  "success": true,
  "message": "Medication occurrence updated successfully",
  "data": {
    "schedule_id": 12,
    "occurrence_date": "2026-05-26",
    "action": "edited",
    "override_name": "مسكن ألم",
    "override_description": "After meal",
    "override_color": "#2D9CDB"
  }
}
```

**DELETE** `/api/patients/me/medication-schedules/:scheduleId/occurrences/:occurrenceDate`

Deletes one generated occurrence only by upserting an override:
```json
{
  "success": true,
  "message": "Medication occurrence deleted successfully",
  "data": {
    "schedule_id": 12,
    "occurrence_date": "2026-05-26",
    "action": "deleted"
  }
}
```

Validation failures include invalid schedule id, non-owned schedule, invalid
date-only occurrence value, occurrence outside the schedule range, empty edit
name, invalid color, invalid weekday values on the parent schedule, and missing
`medication_schedule_occurrence_overrides` migration in existing databases.

## 5) X-ray Analyze in Chat
**POST** `/api/chats/:chatId/analyze-xray` (`multipart/form-data`, field `image`)

Response contains message payload trio (`chat.service.js:364-373`):
```json
{
  "success": true,
  "data": {
    "upload_message": {},
    "report_message": {"content":{"annotated_image_url":"/api/reports/:id/annotated-image","pdf_export_url":"/api/reports/:id/pdf"}},
    "export_message": {}
  }
}
```

Patient X-rays and generated reports stay private after analysis. They are not
added to a dentist Review Queue until the patient explicitly requests review.

## 6) Patient Request Doctor Review
**POST** `/api/patients/me/xrays/:xrayId/review-requests`

Request:
```json
{"dentist_id":45}
```

Success response shape:
```json
{
  "success": true,
  "state": "requested",
  "message": "Doctor review requested"
}
```

Already requested response shape:
```json
{
  "success": true,
  "state": "already_requested",
  "message": "Doctor review already requested"
}
```

Invalid dentist / no appointment eligibility:
```json
{
  "success": false,
  "state": "invalid_dentist",
  "message": "Selected dentist is not eligible to review this X-ray"
}
```

Eligibility is appointment-based. The patient UI loads options from
`GET /api/patients/me/clinic-chat-options`, and the backend accepts only a
dentist with a non-cancelled appointment with that patient. The request reuses
`dentist_reviews` as an explicit pending review record and prevents duplicate
pending requests server-side.

Authorized dentists can then use the existing Review Queue, authenticated
`GET /api/reports/:id/pdf`, and authenticated `GET /api/xrays/:id/file`.
Unrelated dentists are denied.

**GET** `/api/patients/me/xrays/:xrayId/review-request`

This endpoint is used by patient AI Assistant report cards to reload persisted
doctor-review state/results from the backend. It requires an authenticated
patient, verifies that the X-ray belongs to that patient, and returns only
minimal safe fields. Existing `/api/reviews` behavior is unchanged.

No review requested:
```json
{
  "success": true,
  "message": "Doctor review request fetched successfully",
  "data": {
    "review_id": null,
    "xray_id": 123,
    "status": "not_requested",
    "notes": null,
    "dentist_name": null
  }
}
```

Pending review request:
```json
{
  "success": true,
  "message": "Doctor review request fetched successfully",
  "data": {
    "review_id": 456,
    "xray_id": 123,
    "status": "pending",
    "notes": null,
    "dentist_name": "Dr. Example"
  }
}
```

Pending hides notes because the stored pending note can be patient-generated
request text.

Reviewed or rejected result:
```json
{
  "success": true,
  "message": "Doctor review request fetched successfully",
  "data": {
    "review_id": 456,
    "xray_id": 123,
    "status": "reviewed",
    "notes": "Clinical review complete. Please schedule a follow-up visit.",
    "dentist_name": "Dr. Example"
  }
}
```

For rejected reviews, `status` is `"rejected"` and `notes` may contain the
dentist's explanation when supplied.

Unrelated patient / non-owned X-ray:
```json
{"success":false,"message":"X-ray not found or access denied"}
```

No schema changes were required; this reuses `dentist_reviews`.

## 7) Streaming Chat
**POST** `/api/ai/chat-stream`

Request body (`ai.controller.js:191-200`):
```json
{"question":"...","chat_history":[{"role":"user","content":"..."}]}
```

Response: `text/event-stream` (`ai.controller.js:201-206`).

## 8) Treatment Plan Suggestion
**POST** `/api/ai/treatment-plan`

Request:
```json
{"ai_run_id":123}
```
or
```json
{"detections":[{"condition_name":"Caries","confidence":0.92,"x":0.1,"y":0.1,"w":0.4,"h":0.35}],"patient_age":27}
```

The `ai_run_id` path resolves to enriched findings (incl. bbox) via
`getAiRunFindings` (`ai.service.js:361-396`). The inline `detections` array
accepts any subset of `{condition_name, confidence, x, y, w, h, points}` —
the planner uses bbox for area-weighted severity when present, otherwise
falls back to confidence-only.

Response (`ai.controller.js:180-184`, gateway `app.py:1727-1758`):
```json
{
  "success": true,
  "message": "Treatment plan generated successfully",
  "data": {
    "status": "success",
    "ai_report": {
      "detected_issue": "Caries",
      "procedures": [
        "Emergency evaluation + pain management",
        "Root canal treatment",
        "Root canal obturation + temporary restoration",
        "Permanent crown placement"
      ],
      "medications": ["prescribed medication as directed by your dentist"]
    },
    "daily_schedule": [
      {"date": "2026-05-16", "tasks": ["Session 1: Emergency evaluation + pain management"]},
      {"date": "2026-05-18", "tasks": ["Session 2: Root canal treatment"]}
    ],
    "clinical_report": {
      "patient_age": 27,
      "overall_risk": 3,
      "patient_status": "Low Risk",
      "findings": [
        {"condition": "caries", "count": 1, "priority": "High",
         "recommended_action": "Root canal / possible extraction",
         "risk_score": 3, "max_confidence": 0.92}
      ]
    },
    "estimated_sessions": 4,
    "treatment_phases": ["Stabilization"],
    "session_plan": [
      {"session_number": 1, "phase": "Stabilization",
       "target_condition": "Caries", "target_severity": "severe",
       "target_count": 1,
       "title": "Emergency evaluation + pain management",
       "steps": ["Clinical examination and pain assessment", "..."],
       "estimated_minutes": 30, "suggested_date": "2026-05-16",
       "reasoning": "Severe decay can involve the dental pulp ..."}
    ],
    "estimated_duration": "approximately 4 weeks",
    "priority_order": ["Caries (severe)"],
    "follow_up_requirements": [
      "6-month clinical and radiographic review",
      "Annual periapical radiograph"
    ],
    "clinical_reasoning": "Severe finding(s) (caries) require urgent stabilization ..."
  }
}
```

`ai_report`, `daily_schedule`, `clinical_report` are kept stable for the
existing `ChatAssistantPage.tsx` UI. The other fields are additive — see
`docs/flows/treatment_plan_flow.md` for the full planner architecture.

## 9) Internal AI Booking
**POST** `/api/internal/ai-bookings`
Headers: `X-Internal-Auth`

Request (`internal.controller.js:26-27`):
```json
{"booking_grant_token":"...","dentist_id":1,"slot_date":"2026-05-20","start_time":"10:00:00"}
```

Success response (`internal.controller.js:58-68`):
```json
{"success":true,"message":"Appointment booked successfully via AI agent","data":{"appointment_id":1,"slot_id":2,"patient_id":3,"dentist_id":4,"status":"confirmed"}}
```

## 10) Python RAG Chat
**POST** `http://<py>/ai/chat-rag`

Request model (`python_ai_gateway/app.py:492-497`):
```json
{"query":"What is caries?","chat_history":[],"xray_context":null,"conv_id":"optional"}
```

Response fields (`app.py:595-600`):
```json
{"response":"...","is_dental":true,"is_medication_blocked":false,"conv_id":"optional"}
```

See [[docs/flows/rag_chat_flow.md]].
