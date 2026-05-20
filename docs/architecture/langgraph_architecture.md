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
- Future Latin clinic brands with Arabic spellings may need explicit aliases
  if deterministic transliteration does not match the stored clinic name.

## Related
[[docs/flows/booking_flow.md]], [[docs/database/postgres_usage.md]], [[docs/deployment/environment_variables.md]]
