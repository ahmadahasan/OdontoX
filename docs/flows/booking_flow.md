# Booking Flow

## What
Booking can be initiated by users through backend scheduling APIs and by AI agent through internal callback.

## Admin Doctor Control Slot Generation
Doctor Control centralizes weekly schedule management and explicit dated slot
generation, but it keeps the existing scheduling model unchanged:

- Weekly `schedules` define recurring working days, off days, shifts,
  `slot_duration`, and breaks.
- Dated `time_slots` are the concrete bookable appointment inventory.
- Editing a weekly schedule does not automatically create dated slots.
- Admin must explicitly select a dentist/date range, preview, and then generate.

Endpoints:

- `POST /api/admin/doctors/:dentistId/slots/preview`
- `POST /api/admin/doctors/:dentistId/slots/generate`

Preview computes candidate slots only and does not insert rows. Generate inserts
only missing `time_slots` with `status='available'`, `type='appointment'`,
`version=1`, and `patient_id=NULL`.

Safety rules:

- Existing intervals are never overwritten.
- Booked and blocked intervals are skipped and reported as conflicts.
- Existing duplicate intervals are skipped, including legacy rows with
  `type=NULL`.
- Duplicate weekly schedule rows block generation.
- Dentists must have clinic assignment before generation.
- Past date ranges are rejected.

Generated slots remain compatible with the Scheduling Assistant because they are
explicitly stored as `type='appointment'`.

## User Booking Path
1. Patient Treatment Plan booking first calls `POST /api/appointments/book/otp`.
2. Backend generates a secure 6-digit OTP server-side, stores only its hash in `appointment_booking_otps`, sends it by email, and returns masked destination/cooldown metadata.
3. Patient submits `otp_code` to `POST /api/appointments/book`.
4. Backend verifies the OTP server-side, enforces expiry, max attempts, resend cooldown, and one-time consumption, then runs the existing booking logic.
5. Core booking service updates `time_slots` atomically:
   - `UPDATE ... WHERE status='available'`
   - fails with 409 on conflict
6. Appointment row inserted after the slot claim succeeds.

## Appointment-Based Doctor Review Eligibility
The explicit X-ray review-request workflow uses existing appointment history to
determine which dentists a patient may send an AI report to.

- Patient AI analysis remains private after upload.
- `GET /api/patients/me/clinic-chat-options` returns dentists/clinics from the
  patient's non-cancelled appointments.
- `POST /api/patients/me/xrays/:xrayId/review-requests` accepts only a selected
  dentist who has a non-cancelled appointment with that patient.
- This appointment-based rule avoids assigning patient X-rays to arbitrary clinic
  dentists and keeps Review Queue visibility consent-based.

The public `/api/appointments/book` route requires OTP for patient self-booking.
Shared/internal appointment service callers remain compatible and do not use the
public Treatment Plan OTP precondition.

Current delivery is email through the existing nodemailer service because SMS is
blocked by Twilio A2P registration in the current environment. Twilio SMS remains
available as a future delivery channel behind `BOOKING_OTP_DELIVERY_CHANNEL=sms`.

Development email behavior:
If SMTP variables are missing, or if SMTP delivery fails while `NODE_ENV` is not
`production`, the existing email service writes the OTP email to
`OdontoX/backend/logs/mail-outbox.log`. This keeps local development unblocked
without weakening OTP verification.

Production email behavior:
If SMTP delivery fails in production, the API returns a safe delivery error and
does not expose SMTP host/auth/socket internals.

Google Identity Services warning:
Browser warnings such as `google.accounts.id.initialize() is called multiple
times` are unrelated to Treatment Plan OTP. OTP uses authenticated REST calls to
`/api/appointments/book/otp` and `/api/appointments/book`, not Google auth.

## Database Requirements
Apply these SQL files to databases that do not already have the OTP table and
email-delivery columns:

```text
OdontoX/backend/config/create-appointment-booking-otps.sql
OdontoX/backend/config/alter-appointment-booking-otps-email-delivery.sql
```

## AI Agent Booking Path
1. Frontend scheduling chat calls `/api/ai/scheduling-chat` (`ChatAssistantPage.tsx:729-736`).
2. Backend builds booking grant token (`ai.controller.js:239-246`).
3. Python scheduling agent may call internal endpoint `/api/internal/ai-bookings` (`doctor_agent/agent.py:165-170`).
4. Backend internal controller verifies `X-Internal-Auth` and booking grant (`internal.controller.js:19-35`).
5. Internal service books slot via same booking service (`internal.service.js:16-21`).

## Location-Aware Scheduling Assistant
Location-aware proximity search is part of the Scheduling Assistant chat flow,
not a separate booking API.

1. A patient asks for a nearby/nearest clinic or doctor, for example
   `شو أقرب عيادة من موقعي؟`, `شو أقرب طبيب من موقعي؟`, or a nearby
   specialty request such as `بدي طبيب تقويم قريب مني`.
2. If no valid request-scoped coordinates are available, the Python scheduling
   path returns a `LOCATION_REQUEST` marker and the frontend asks the patient
   before using browser geolocation.
3. The patient can share browser geolocation, enter latitude/longitude
   manually, or try address lookup. Address lookup calls the Google Maps browser
   geocoder only when it is loaded; if it is unavailable or cannot resolve the
   address, the manual latitude/longitude fallback remains available.
4. The frontend sends coordinates only in the current
   `/api/ai/scheduling-chat` request as `patient_location`, plus
   `location_permission_state`. Coordinates are not stored as patient profile
   data or a permanent location preference.
5. Follow-up proximity requests in the same Scheduling Assistant interaction
   can reuse the already supplied scheduling location by including it again in
   the next request. The agent context records only that a location exists and
   the permission state, not raw coordinates.
6. The MySQL read-through proximity tools rank real clinics/doctors using
   deterministic Haversine distance. Assigned dentists inherit clinic
   coordinates; independent dentists use custom dentist coordinates. Missing
   effective coordinates are excluded from strict nearest results.
7. High-rated doctor requests use real aggregate `rating_average` and
   `rating_count`. If rated doctors exist, unrated doctors are excluded from the
   high-rated response. If no rated doctors match, the assistant says so or
   gives an explicit fallback without inventing ratings.
8. Explicit specialty requests are canonicalized before ranking. Supported
   canonical specialties include pediatric, orthodontics, general, cosmetic,
   endodontics/root canal, implants, and surgery/oral surgery. Arabic/English
   normalization handles common variants such as `طبيب اطفال`, `تقويم`,
   `طب عام`, `طب تجميلي`, `علاج عصب`, `زراعة`, and `جراحة فم`.
9. If no doctor matches an explicit specialty, the assistant returns a clear
   no-match message. If doctors match the specialty but none have listed
   effective coordinates, it returns a clear no-location message. It does not
   silently return unrelated specialties.

Scheduling Assistant cards expose proximity context:

- Doctor cards show doctor rating, clinic rating when applicable,
  address/location, distance, and working schedule context where available.
- Clinic cards show clinic rating, address/location, distance, and doctor count
  where available.

Validated scenarios include nearest clinic, nearest doctor, pediatric
nearby/high-rated, orthodontics near-me without unrelated fallback, high-rated
doctor-only requests, manual latitude/longitude entry, and address lookup
fallback when geocoding is unavailable.

## Risks
- Cross-service token mismatch blocks booking.
- Agent booking tool availability depends on `BOOKING_VIA_AGENT_ENABLED`.
- Proximity search depends on stored clinic/dentist coordinates and MySQL
  read-through. It does not render maps, store permanent patient locations, or
  perform date-specific availability scoring beyond the existing schedule/slot
  data.

See [[docs/api/endpoints.md]] and [[docs/architecture/langgraph_architecture.md]].
