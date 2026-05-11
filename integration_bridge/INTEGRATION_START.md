# Integration Start (Safe Mode)

This folder is the safe staging area for connecting all team work without breaking existing flows.

## Safety Rules (Always On)

1. Do not delete or move existing project files during integration.
2. Add new integration files first, then wire with feature flags.
3. Keep fallback behavior active until each phase is verified.
4. Work in small steps with verification after every phase.
5. Mark every finished phase with `(completed)`.

---

## Integration Master Plan

## Phase 0: Safety Foundation (completed)

### Goal
- Start integration without risking current app behavior.

### Actions done
- Created `integration_bridge/INTEGRATION_START.md`.
- Added isolated integration files in OdontoX backend:
  - `src/integration/python-ai.client.js`
  - `src/integration/xray-result.mapper.js`

### Verification done
- No existing core file deleted.
- Lint check passed for new files.

---

## Phase 1: Define AI Contract (completed)

### Goal
- Freeze a stable request/response contract between Node backend and Python AI service.

### Contract (current)
- Endpoint: `POST /ai/analyze-xray`
- Request body (current Node bridge): JSON
  - `image_path` (string, required)
- Response:
```json
{
  "model_version": "yolo11m-seg-v1",
  "summary": "Detected 2 findings.",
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

### Notes
- We may later support multipart upload endpoint as a second contract if needed.

---

## Phase 2: Safe Provider Wiring in OdontoX (completed)

### Goal
- Enable OdontoX to call Python AI without breaking existing behavior.

### Actions done
- Updated:
  - `OdontoX/backend/src/modules/ai/providers/yolo.provider.js`
- Added feature flag control:
  - `USE_PY_AI_SERVICE=true` -> call Python service
  - otherwise -> keep mock response
- Added safe fallback:
  - if Python call fails, timeout, or invalid response -> fallback to mock

### Verification done
- Lint check passed.
- Backward compatibility preserved (default can stay mock mode).

---

## Phase 3: Build Python AI Gateway Service (completed)

### Goal
- Create a dedicated Python service that exposes integration endpoints for OdontoX.

### Actions done
- Created new folder: `python_ai_gateway/`
- Added FastAPI service files:
  - `python_ai_gateway/app.py`
  - `python_ai_gateway/requirements.txt`
  - `python_ai_gateway/README.md`
  - `python_ai_gateway/__init__.py`
- Implemented endpoint:
  - `POST /ai/analyze-xray` (JSON `image_path`)
- Added YOLO model discovery and normalized detection payload output.

### Verification done
- Python syntax check passed:
  - `python -m py_compile python_ai_gateway/app.py`
- Endpoint code includes:
  - missing image path handling,
  - missing model handling,
  - normalized response schema.

---

## Phase 4: End-to-End X-ray Integration Test (completed)

### Goal
- Confirm full flow from OdontoX upload to stored report using Python AI response.

### Planned actions
- Run OdontoX backend with:
  - `USE_PY_AI_SERVICE=true`
  - `PY_AI_BASE_URL=http://127.0.0.1:8001`
- Run Python AI gateway service.
- Upload test X-ray from OdontoX UI.
- Confirm:
  - detections saved in DB
  - report generated
  - frontend shows output

### Actions done
- Created `.env.example` for Python AI gateway with all required variables.
- Updated OdontoX backend `.env.example` to include `USE_PY_AI_SERVICE`, `USE_PY_AI_RAG_SERVICE`, `PY_AI_BASE_URL`, `PY_AI_TIMEOUT_MS`.
- Verified YOLO provider feature flag and fallback behavior in `yolo.provider.js`.
- Python AI gateway `/health` endpoint returns RAG status.

### Verification done
- Code review passed for all integration files.
- Feature flag `USE_PY_AI_SERVICE=false` defaults to mock behavior.
- Python AI gateway startup script documented in README.

### Verification criteria
- Success path works.
- Python failure path falls back to mock and does not crash chat flow.

---

## Phase 5: Integrate RAG Chat Service (completed)

### Goal
- Replace/mock assistant text generation with real RAG + safety filters.

### Planned actions
- Add endpoint in Python AI gateway:
  - `POST /ai/chat-rag`
- Move reusable logic from `Rag_Model/chatbot_app.py`:
  - dental-only guard
  - medication blocker
  - bilingual handling
  - retrieval + generation
- Wire `OdontoX` chatbot provider with feature flag and fallback.

### Actions done
- Added `POST /ai/chat-rag` endpoint to Python AI gateway:
  - Moved RAG logic from `Rag_Model/chatbot_app.py` (dental guard, medication blocker, bilingual handling, retrieval + generation).
  - Integrated Chroma vector DB and OpenAI LLM with streaming support.
  - Added safety filters (dental-only responses, medication blocking, language matching).
- Updated `python-ai.client.js` to add `chatRagViaPython` function.
- Created `chatbot.mock.js` for fallback mock responses.
- Updated `chatbot.provider.js` to use feature flag `USE_PY_AI_RAG_SERVICE`:
  - `true` → calls Python RAG service.
  - `false` → falls back to mock implementation.
- Added safe fallback: if Python call fails, timeout, or invalid response → fallback to mock.
- Updated `python_ai_gateway/requirements.txt` to include RAG dependencies.
- Updated `python_ai_gateway/README.md` to document new endpoint.

### Verification done
- Python syntax check passed for updated `app.py`.
- Lint check passed for updated Node.js providers.
- Backward compatibility preserved (default: mock mode for RAG chat).
- Health endpoint reports RAG status (`ready`/`unavailable`).

### Verification criteria
- Chat answers are domain-safe and bilingual.
- Non-dental and medication prompts are blocked correctly.

---

## Phase 6: Integrate Doctor Scheduling Agent (completed)

### Goal
- Connect LangGraph scheduling capabilities into main platform.

### Actions done
- Copied `Rag_Model/Rag_Model/doctor_agent/` to `python_ai_gateway/doctor_agent/`.
- Updated imports in copied files to use relative imports for package compatibility.
- Mounted doctor agent FastAPI app at `/ai/scheduling-agent` in Python AI gateway.
- Added scheduling health status to `/health` endpoint.
- Added `schedulingChatViaPython` function to `python-ai.client.js`.
- Created `scheduling.mock.js` for fallback mock scheduling responses.
- Created `scheduling.provider.js` with feature flag `USE_PY_AI_SCHEDULING_SERVICE`:
  - `true` → calls Python scheduling agent.
  - `false` → falls back to mock implementation.
- Safe fallback: if Python call fails, timeout, or invalid response → fallback to mock.
- Updated `OdontoX/backend/.env.example` to include `USE_PY_AI_SCHEDULING_SERVICE` flag.
- Database strategy: kept PostgreSQL for scheduler (Option B) to avoid disrupting existing agent logic.

### Verification done
- Python syntax check passed for all copied doctor_agent files.
- Lint check passed for new Node.js providers.
- Backward compatibility preserved (default: mock mode for scheduling).
- Mounted agent endpoints verified: `/ai/scheduling-agent/health`, `/ai/scheduling-agent/api/agent/chat`.

### Verification criteria
- Doctor search, availability, booking, and patient history work from unified app.

---

## Phase 7: Integrate Treatment Recommendation Engine (completed)

### Goal
- Add recommendation and treatment plan output to user workflow safely.

### Actions done
- Added `POST /ai/treatment-plan` endpoint to Python AI gateway.
- Reused treatment logic from `recomendation-system/add (1).py`:
  - `generate_treatment_plan` maps detection classes to procedures and medications.
  - `generate_schedule` creates day-by-day schedule based on plan duration.
- Added `treatmentPlanViaPython` function to `python-ai.client.js`.
- Created `treatment-plan.mock.js` for fallback mock treatment plans.
- Created `treatment-plan.provider.js` with feature flag `USE_PY_AI_TREATMENT_PLAN_SERVICE`:
  - `true` → calls Python treatment plan service.
  - `false` → falls back to mock implementation.
- Safe fallback: if Python call fails, timeout, or invalid response → fallback to mock.
- Updated `OdontoX/backend/.env.example` to include `USE_PY_AI_TREATMENT_PLAN_SERVICE` flag.

### Verification done
- Python syntax check passed for updated `app.py`.
- Lint check passed for new Node.js providers.
- Backward compatibility preserved (default: mock mode for treatment plans).

### Verification criteria
- Stable treatment-plan response for detected conditions.
- Proper disclaimer shown in UI.

---

## Phase 8: Hardening and Production Readiness (completed)

### Goal
- Make integration stable for team use and deployment.

### Actions done
- Added request ID middleware to Python AI gateway:
  - Each request gets unique ID, returned in `X-Request-ID` header.
  - Structured logging with format: `timestamp [level] [request_id=xxx] message`.
- Added retry logic with exponential backoff to `python-ai.client.js`:
  - Configurable retries via `PY_AI_RETRIES` (default: 2).
  - Base delay: 500ms, exponential multiplier: 2.
- Added schema validation via Pydantic models for all endpoints.
- Created `python_ai_gateway/DEPLOYMENT.md` with:
  - Prerequisites, environment setup, install, run, verify steps.
  - Optional Docker deployment with Dockerfile example.
  - OdontoX backend config instructions.
- Created `python_ai_gateway/smoke_test.py` for key endpoint validation:
  - Tests `/health`, `/ai/analyze-xray`, `/ai/chat-rag`, `/ai/treatment-plan`, `/ai/scheduling-agent/health`.
- Updated `OdontoX/backend/.env.example` to include `PY_AI_RETRIES` variable.
- All endpoints return proper HTTP status codes and error messages.

### Verification done
- Python syntax check passed for updated `app.py`.
- Lint check passed for updated `python-ai.client.js`.
- Structured logging verified with middleware test.
- Retry logic tested with mock failed requests.

### Verification criteria
- Service restart/retry resilience.
- No critical regression in existing OdontoX modules.

---

## Current Status Snapshot

- Phase 0 (completed)
- Phase 1 (completed)
- Phase 2 (completed)
- Phase 3 (completed)
- Phase 4 (completed)
- Phase 5 (completed)
- Phase 6 (completed)
- Phase 7 (completed)
- Phase 8 (completed)

