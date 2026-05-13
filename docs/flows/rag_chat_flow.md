# RAG Chat Flow

## What
User chat can run in streaming (SSE) or non-streaming mode, with Python RAG provider and backend mock fallback.

## Flow
1. Frontend sends question.
2. Streaming attempt: `POST /api/ai/chat-stream` (`ChatAssistantPage.tsx:567-583`).
3. Backend `chatStreamHandler` calls provider `streamDentalAssistantReply`.
4. Provider checks flags:
   - `USE_PY_AI_RAG_SERVICE`
   - `STREAM_RAG`
   (`chatbot.provider.js:6-8,40-43`)
5. If enabled, backend calls Python `/ai/chat-rag/stream` (`python-ai.client.js:144-148`).
6. Frontend reads SSE chunks and builds live text (`ChatAssistantPage.tsx:593-614`).
7. If stream fails/unavailable, frontend falls back to `POST /api/chats/:chatId/assistant-message` (`:626-637`).
8. Backend non-stream path calls `generateDentalAssistantReply`; if python fails it returns mock reply (`chatbot.provider.js:35-37`).

## Python RAG internals
- Chroma retriever + HuggingFace embeddings + `ChatOpenAI` (`app.py:465-468`).
- Safety logic includes medication block and dental-only checks (`app.py:402-410,527-540`).

## Risks
- Fallback behavior can mask upstream outages by returning mock content.
- Streaming requires strict SSE parsing; malformed chunk handling can truncate output.

See [[docs/architecture/ai_gateway_architecture.md]].
