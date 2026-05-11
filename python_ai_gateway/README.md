# Python AI Gateway

This service bridges OdontoX backend to Python AI capabilities (YOLO X-ray analysis, RAG chat).

## Endpoints

- `GET /health` → `{ ok: true, service: "python-ai-gateway", rag_status: "ready"|"unavailable" }`
- `POST /ai/analyze-xray` → Analyze X-ray image (YOLO)
- `POST /ai/chat-rag` → RAG-based dental chat with safety filters

## Request for `/ai/analyze-xray`

```json
{
  "image_path": "relative/or/absolute/path/to/image.jpg"
}
```

Response:
```json
{
  "model_version": "yolo11m-seg-bridge-v1",
  "summary": "Detected 2 finding(s) from Python AI gateway.",
  "detections": [
    {
      "condition_name": "Caries",
      "confidence": 0.91,
      "x": 0.42,
      "y": 0.38,
      "w": 0.08,
      "h": 0.06
    }
  ]
}
```

## Request for `/ai/chat-rag`

```json
{
  "query": "What is a cavity?",
  "chat_history": [
    { "role": "user", "content": "Hi" },
    { "role": "assistant", "content": "Hi! How can I help with your dental questions?" }
  ],
  "xray_context": null,
  "conv_id": "optional-conversation-id"
}
```

Response:
```json
{
  "response": "A cavity, also called tooth decay...",
  "is_dental": true,
  "is_medication_blocked": false,
  "conv_id": "optional-conversation-id"
}
```

## Environment Variables

- `PROJECT_ROOT` (optional): Workspace root. Auto-detected if not set.
- `YOLO_MODEL_PATH` (optional): Path to YOLO model file.
  - Fallback order: `YOLO_MODEL_PATH` → `recomendation-system/best.pt` → `Rag_Model/Rag_Model/models/best.pt`
- `CHROMA_DIR` (optional): Path to Chroma vector DB. Defaults to `Rag_Model/Rag_Model/chroma_db`
- `OPENAI_API_KEY` (required for RAG chat): Your OpenAI API key.
- `LLM_MODEL` (optional): OpenAI model to use (default: `gpt-4o-mini`)
- `LLM_TEMPERATURE` (optional): Temperature for LLM (default: `0.4`)

## Run

```bash
pip install -r python_ai_gateway/requirements.txt
uvicorn python_ai_gateway.app:app --host 127.0.0.1 --port 8001 --reload
```
