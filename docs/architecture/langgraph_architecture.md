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
  - doctor discovery/profile/availability
  - patient appointment list
  - conditional `create_appointment` tool when `BOOKING_VIA_AGENT_ENABLED=true` (`agent.py:204-205`).

## Dependencies
- OpenAI model (`OPENAI_MODEL`, `OPENAI_API_KEY`).
- PostgreSQL `DATABASE_URL` for local tables.
- Optional MySQL read-through via `MYSQL_URL` + `AGENT_USE_MYSQL_READTHROUGH`.
- Internal booking callback to OdontoX `/api/internal/ai-bookings` with `INTERNAL_AUTH_TOKEN`.

## Risks
- If `OPENAI_API_KEY` missing, agent chat endpoint returns runtime error (`agent.py:192-193`).
- Booking safety depends on booking-grant token and internal auth consistency.

## Related
[[docs/flows/booking_flow.md]], [[docs/database/postgres_usage.md]], [[docs/deployment/environment_variables.md]]
