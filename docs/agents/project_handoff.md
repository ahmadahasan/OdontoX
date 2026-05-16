# OdontoX Agent Handoff

## Project
OdontoX is a multi-service dental platform in `E:\Project_Chatbot`.

## Core stack
- Frontend: React + Vite + TypeScript
- Backend: Node.js + Express
- AI gateway: FastAPI
- Scheduling agent: LangGraph
- Auth: JWT
- Databases: MySQL for main app data, PostgreSQL for agent runtime tables

## Main architecture
- Frontend talks to backend under `/api`
- Backend owns domain logic and persistence
- Python AI gateway handles xray AI, RAG chat, treatment plans, and scheduling
- Scheduling agent can call back into backend for bookings

## Important flows
- Auth: `/api/auth/*`
- Chat: `/api/ai/chat-stream`, `/api/chats/:id/assistant-message`
- Booking: `/api/ai/scheduling-chat` then `/api/appointments/book`
- X-ray: `/api/chats/:chatId/analyze-xray`
- Treatment plan: `/api/ai/treatment-plan`

## High-risk areas
- URL prefixing (`/api` duplication)
- Booking integrity
- AI provider fallback behavior
- Internal auth token / HMAC booking grant flow

## Key files
- `OdontoX/frontend/app/components/ChatAssistantPage.tsx`
- `OdontoX/backend/src/routes/index.js`
- `OdontoX/backend/src/modules/ai/*`
- `python_ai_gateway/app.py`
- `python_ai_gateway/doctor_agent/agent.py`

## Working rules
- Keep edits minimal and targeted
- Do not change unrelated systems
- Verify runtime behavior, not just build output
- Treat docs/bugs files as guidance, not always current truth

