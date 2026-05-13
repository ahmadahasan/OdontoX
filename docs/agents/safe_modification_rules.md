# Safe Modification Rules

## High-Risk Areas (Do not change casually)
1. **Route Prefixing Contract**
   - Backend root `/api` mount in `/backend/src/app.js:24`.
   - Any hardcoded `/api/...` payload links can interact badly with frontend base URL.
2. **Booking Integrity Path**
   - `appointment-booking.service.js` atomic `time_slots` update and appointment insert.
   - Internal booking controller auth + grant verification.
3. **Auth Core**
   - `auth.middleware.js`, `token.js`, `hmac-token.js`.
4. **AI Provider Fallbacks**
   - `chatbot.provider.js`, `yolo.provider.js`, `scheduling.provider.js`, `treatment-plan.provider.js`.

## DB Boundary Rules
- MySQL is backend source-of-truth for OdontoX user-facing domain.
- PostgreSQL doctor-agent tables are agent-runtime scope; avoid assuming one-to-one identity parity with MySQL IDs.
- Do not introduce cross-DB writes without explicit reconciliation design.

## API Compatibility Expectations
- Keep JSON envelope shape: `{ success, message, data }` where established by controllers.
- Preserve existing endpoints and HTTP methods unless versioning/migration plan exists.
- Maintain `Authorization: Bearer` and `X-Internal-Auth` semantics.

## AI Gateway Safety Constraints
- Do not expose python gateway publicly without authentication controls.
- Preserve medication-block logic in RAG behavior.
- Preserve SSE framing (`data: ...\n\n` and `[DONE]`) for streaming compatibility.

## Needs Verification
- Production governance (rate limits, audit logging, SIEM) is not encoded in repository.
