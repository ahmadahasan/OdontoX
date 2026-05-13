# AI Agent Context

## Purpose
Fast context for coding/debug agents working in this repo.

## Core Facts
- Backend API root is `/api`.
- Frontend API helper always prepends `VITE_API_BASE_URL`.
- Python AI gateway hosts RAG, xray analysis, treatment-plan, scheduling mount.
- Internal booking API is `/api/internal/ai-bookings` and requires strict headers/tokens.

## First Files to Read
1. `/OdontoX/backend/src/routes/index.js`
2. `/OdontoX/backend/src/modules/ai/ai.routes.js`
3. `/OdontoX/backend/src/integration/python-ai.client.js`
4. `/python_ai_gateway/app.py`
5. `/python_ai_gateway/doctor_agent/agent.py`

## High-Risk Areas
- URL composition (`/api` duplication).
- Booking correctness (`time_slots` update contract).
- Feature flags and fallback logic.

See [[docs/agents/safe_modification_rules.md]].
