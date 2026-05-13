# AI Gateway Architecture

## What
FastAPI app that hosts:
- YOLO X-ray analysis endpoints
- RAG chat endpoints (sync and streaming SSE)
- treatment-plan generator endpoint
- mounted scheduling sub-application

## Why
Separates Python AI/runtime dependencies from Node business API.

## How
- App init: `python_ai_gateway/app.py:53`.
- Internal auth middleware: `:66-77` (optional, env-controlled).
- YOLO endpoints: `:187-278`.
- RAG initialization: `:290-487` (Chroma + embeddings + ChatOpenAI).
- Chat endpoints: `:499-677`.
- Treatment plan endpoint: `:768-799`.
- Scheduling agent mount: `:807-810`.

## Dependencies
- `ultralytics` for YOLO.
- `langchain_openai`, `langchain_chroma`, `HuggingFaceEmbeddings`.
- OpenAI API key for RAG and agent model.

## Risks
- RAG initialization failure returns 503 at runtime.
- Unauthenticated exposure risk if internal auth is disabled and service is publicly reachable.
- Streaming responses rely on client SSE parsing discipline.

## Related
[[docs/ai/module_map.md]], [[docs/flows/xray_analysis_flow.md]], [[docs/flows/rag_chat_flow.md]]
