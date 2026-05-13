# Booking Flow

## What
Booking can be initiated by users through backend scheduling APIs and by AI agent through internal callback.

## User Booking Path
1. Appointment booking endpoint `/api/appointments/book` and module appointments routes.
2. Core booking service updates `time_slots` atomically:
   - `UPDATE ... WHERE status='available'` (`appointment-booking.service.js:28-33`)
   - fails with 409 on conflict (`:43-45`)
3. Appointment row inserted (`:52-60`).

## AI Agent Booking Path
1. Frontend scheduling chat calls `/api/ai/scheduling-chat` (`ChatAssistantPage.tsx:729-736`).
2. Backend builds booking grant token (`ai.controller.js:239-246`).
3. Python scheduling agent may call internal endpoint `/api/internal/ai-bookings` (`doctor_agent/agent.py:165-170`).
4. Backend internal controller verifies `X-Internal-Auth` and booking grant (`internal.controller.js:19-35`).
5. Internal service books slot via same booking service (`internal.service.js:16-21`).

## Risks
- Cross-service token mismatch blocks booking.
- Agent booking tool availability depends on `BOOKING_VIA_AGENT_ENABLED`.

See [[docs/api/endpoints.md]] and [[docs/architecture/langgraph_architecture.md]].
