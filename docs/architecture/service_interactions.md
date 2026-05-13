# Service Interactions

## What
Concrete request paths between components.

## Core Interaction Matrix
| Source | Target | Endpoint / Call | Purpose |
|---|---|---|---|
| Frontend | Backend | `/api/auth/*` | login/register/profile bootstrap |
| Frontend | Backend | `/api/chats/:id/analyze-xray` | upload + trigger analysis |
| Frontend | Backend | `/api/ai/chat-stream` | streaming assistant response |
| Backend | Python gateway | `POST /ai/chat-rag` | RAG non-stream response |
| Backend | Python gateway | `POST /ai/chat-rag/stream` | RAG SSE stream |
| Backend | Python gateway | `POST /ai/analyze-xray` or multipart | YOLO analysis |
| Backend | Python gateway | `POST /ai/treatment-plan` | AI treatment plan suggestion |
| Backend | Python gateway | `POST /ai/scheduling-agent/api/agent/chat` | scheduling assistant |
| Agent | Backend | `POST /api/internal/ai-bookings` | commit booking to OdontoX |

## Request-flow Notes
- Backend AI stream endpoint throws 503 when stream unavailable (`OdontoX/backend/src/modules/ai/ai.controller.js:197-199`).
- Frontend stream handler catches errors and falls back to non-stream assistant endpoint (`OdontoX/frontend/app/components/ChatAssistantPage.tsx:622-637`).
- Internal booking endpoint requires `X-Internal-Auth` + valid booking grant (`OdontoX/backend/src/modules/internal/internal.controller.js:19-35`).

## Risks
- Prefix composition errors (`/api` duplication).
- Feature-flag mismatch across services.
- Internal auth token mismatch breaks all cross-service calls.

See [[docs/architecture/system_overview.md]] and [[docs/flows/rag_chat_flow.md]].
