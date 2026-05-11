# Python AI Gateway Deployment Guide

## Prerequisites
- Python 3.9+
- PostgreSQL (for scheduling agent)
- OpenAI API key (for RAG chat)
- YOLO model file (`best.pt`)

## Environment Setup
1. Copy `.env.example` to `.env`:
   ```bash
   cp python_ai_gateway/.env.example python_ai_gateway/.env
   ```
2. Edit `.env` with your values:
   - `OPENAI_API_KEY`: Your OpenAI API key
   - `DATABASE_URL`: PostgreSQL connection string (for scheduling agent)
   - `CHROMA_DIR`: Path to Chroma vector database
   - `YOLO_MODEL_PATH`: Path to YOLO model file

## Install Dependencies
```bash
pip install -r python_ai_gateway/requirements.txt
```

## Run Service
```bash
cd python_ai_gateway
uvicorn python_ai_gateway.app:app --host 0.0.0.0 --port 8001 --workers 4
```

## Verify
```bash
curl http://127.0.0.1:8001/health
```

Expected response:
```json
{
  "ok": true,
  "service": "python-ai-gateway",
  "rag_status": "ready",
  "scheduling_status": "ready"
}
```

## Docker (Optional)
Create `python_ai_gateway/Dockerfile`:
```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY python_ai_gateway/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY python_ai_gateway/ .
EXPOSE 8001
CMD ["uvicorn", "python_ai_gateway.app:app", "--host", "0.0.0.0", "--port", "8001"]
```

Build and run:
```bash
docker build -t python-ai-gateway -f python_ai_gateway/Dockerfile .
docker run -p 8001:8001 --env-file python_ai_gateway/.env python-ai-gateway
```

## OdontoX Backend Config
Update `OdontoX/backend/.env`:
```
USE_PY_AI_SERVICE=true
USE_PY_AI_RAG_SERVICE=true
USE_PY_AI_SCHEDULING_SERVICE=true
USE_PY_AI_TREATMENT_PLAN_SERVICE=true
PY_AI_BASE_URL=http://127.0.0.1:8001
PY_AI_TIMEOUT_MS=15000
PY_AI_RETRIES=2
```
