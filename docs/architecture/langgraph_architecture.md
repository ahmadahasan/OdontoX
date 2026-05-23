# LangGraph Architecture

## What
Doctor scheduling assistant implemented with LangGraph ReAct pattern.

## Why
Provides conversational scheduling against clinic/doctor availability with optional appointment creation flow.

## How
- Agent model + tools setup: `python_ai_gateway/doctor_agent/agent.py:187-207`.
- Chat execution function: `run_agent_chat` (`:210-246`).
- API entry for agent chat: `/doctor_agent/main.py:137-149`.
- Tooling includes:
  - clinic discovery and clinic-to-doctor lookup
  - doctor discovery/profile/availability
  - patient appointment list
  - conditional `create_appointment` tool when `BOOKING_VIA_AGENT_ENABLED=true` (`agent.py:204-205`).
- Normal OdontoX runtime uses MySQL read-through (`AGENT_USE_MYSQL_READTHROUGH=true`)
  so clinic, doctor, schedule, time-slot, and appointment reads come from the
  same MySQL source of truth as the Express backend.
- The mounted debug/list endpoints under `/ai/scheduling-agent/api/*` use the
  same configured data source as the LangGraph tools.
- Clinic search/resolution uses deterministic clinic-specific normalization
  before the LangGraph tool result is interpreted. It supports partial Arabic
  and English clinic names and strips generic context words such as `عيادة`,
  `clinic`, `center`, and `at`.
- Arabic transliteration aliases are supported for clinic names, for example
  `نوفا` / `نوفه` -> `nova`, so `نوفا`, `عيادة نوفا`, `Nova`, `nova dent`,
  `Nova clinic`, and `at Nova clinic` resolve to the canonical `Nova Dent`
  clinic when that clinic exists.
- This alias/normalization behavior is clinic-scoped only. Doctor-name
  matching remains on the existing doctor candidate logic.
- Proximity scheduling requests are handled deterministically before the LLM
  tool loop. Queries for nearest/nearby clinics or doctors, including Arabic
  variants and high-rating wording, return a `LOCATION_REQUEST` marker when the
  current request has no valid temporary patient coordinates.
- The frontend location flow asks for browser geolocation before using it,
  supports manual latitude/longitude entry, and attempts address lookup only
  when the Google Maps browser geocoder is loaded. If geocoding is unavailable
  or cannot resolve an address, manual latitude/longitude remains available.
- Patient coordinates are request-scoped Scheduling Assistant context. They are
  sent as `patient_location` only with the `/api/ai/scheduling-chat` request and
  are not stored as permanent patient profile or preference data. Follow-up
  proximity questions reuse the already supplied scheduling location when the
  frontend includes it in the next request.
- When `patient_location` is supplied, MySQL read-through proximity tools rank
  real clinic/doctor rows by deterministic Haversine distance. Assigned dentists
  use clinic coordinates as their effective location; independent dentists use
  dentist coordinates. Rows without usable effective coordinates are excluded
  from strict nearest results.
- Nearest clinic results sort nearest first, then by aggregate clinic rating and
  rating count as tie-breakers. Nearest doctor results sort nearest first and
  include `distance_km` in the `DOCTOR_CARD` marker so the patient card can show
  the same distance context as clinic cards.
- High-rated doctor requests use real `rating_average` and `rating_count`.
  When rated doctors exist, unrated doctors are excluded from high-rated
  results. If no rated doctors match, the assistant can fall back with a clear
  message and must not present unrated rows as high-rated.
- Explicit specialty requests are filtered before ranking and do not fall back
  to unrelated specialties. The compact canonical specialty matcher supports
  pediatric, orthodontics, general dentistry, cosmetic dentistry,
  endodontics/root canal, implants, and surgery/oral surgery. It normalizes
  Arabic hamza variants, `ة`/`ه`, `أ`/`إ`/`آ`, tatweel, whitespace, English
  case, and common Arabic/English variants such as `طبيب اطفال`, `تقويم`,
  `طب عام`, `طب تجميلي`, `علاج عصب`, `زراعة`, and `جراحة فم`.
- If a requested specialty has no matching doctors, the assistant says so
  clearly. If matching doctors exist but none have listed effective coordinates
  for a near-me query, the assistant says doctors exist for that specialty but
  none have listed locations yet. It does not return pediatric/general/cosmetic
  doctors for an orthodontics request, or any other unrelated specialty.
- The proximity path does not persist patient coordinates and does not add raw
  coordinates to logs or agent context. Safe diagnostics may include specialty
  filter counts and top candidate IDs, normalized specialization, rating count,
  and rating average, but not patient coordinates.

## Dependencies
- OpenAI model (`OPENAI_MODEL`, `OPENAI_API_KEY`).
- PostgreSQL `DATABASE_URL` for local tables.
- Optional MySQL read-through via `MYSQL_URL` + `AGENT_USE_MYSQL_READTHROUGH`.
- Internal booking callback to OdontoX `/api/internal/ai-bookings` with `INTERNAL_AUTH_TOKEN`.
- Doctor-agent config is loaded from `python_ai_gateway/.env`; the optional
  `python_ai_gateway/doctor_agent/.env` demo file is ignored unless explicitly
  passed through `DOCTOR_AGENT_ENV_FILE`.

## Risks
- If `OPENAI_API_KEY` missing, agent chat endpoint returns runtime error (`agent.py:192-193`).
- Booking safety depends on booking-grant token and internal auth consistency.
- If `AGENT_USE_MYSQL_READTHROUGH=false`, the agent uses isolated PostgreSQL
  demo tables and may not see real OdontoX clinics.
- Proximity search requires MySQL read-through location data. Without it, the
  assistant returns a clear unavailable response instead of inventing distance
  or location results.
- Future Latin clinic brands with Arabic spellings may need explicit aliases
  if deterministic transliteration does not match the stored clinic name.

## Related
[[docs/flows/booking_flow.md]], [[docs/database/postgres_usage.md]], [[docs/deployment/environment_variables.md]]
