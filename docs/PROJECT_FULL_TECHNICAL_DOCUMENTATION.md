# OdontoX Full Technical Documentation

## 1. Executive Summary

OdontoX is a full-stack dental care platform for patients, dentists, and administrators. It combines clinic management, appointment booking, chat workflows, dental X-ray AI analysis, patient-facing dental education, doctor-facing clinical decision support, treatment-plan suggestions, and public customer-care support.

The main goals are:

- Help patients upload dental X-rays and understand AI-assisted findings safely.
- Help dentists review patient cases, manage appointments, view patient records, and use a doctor-specific AI assistant.
- Help admins manage clinics, doctors, patients, schedules, users, activity, AI feedback, and system data.
- Keep clinical and account data in the Node/MySQL application while isolating Python AI workloads in a separate FastAPI gateway.

Target users are:

- Patients: registration, login, profile completion, AI X-ray assistant, appointments, messages, treatment-plan calendar, doctor review requests, ratings.
- Dentists: dashboard, patients, schedules, appointments, review queue, patient messaging, private Doctor AI X-ray analysis and clinical chat.
- Admins: clinic and doctor management, user/admin dashboards, scheduling control, feedback review, customer-care feedback review.
- Public visitors: landing page, FAQ/about pages, public support widget.

Problems solved:

- Fragmented dental appointment and clinic workflows.
- Lack of accessible X-ray explanation for patients.
- Need for dentist-reviewed AI outputs rather than direct diagnosis claims.
- Need for role-separated patient/dentist/admin portals.
- Need for bilingual Arabic/English support in AI chat and scheduling flows.

## 2. System Overview

The active application is centered under `OdontoX/` plus the Python AI service in `python_ai_gateway/`.

High-level components:

- Frontend: React 18 + TypeScript + Vite app in `OdontoX/frontend`, with public/patient, dentist, and admin shells.
- Backend: Node.js + Express 5 API in `OdontoX/backend`.
- Database: MySQL schema in `OdontoX/database_scheme.sql`.
- Python AI Gateway: FastAPI service in `python_ai_gateway/app.py`.
- AI assets and RAG ingestion: Chroma database built by `Rag_Model/Rag_Model/build_database.py`, YOLO weights expected at `Rag_Model/Rag_Model/models/best.pt` or `YOLO_MODEL_PATH`.
- Shared constants: `OdontoX/shared/detection-constants.json` loaded by frontend, backend, and Python.

Request flow:

```text
Browser
  -> React frontend
  -> /api on Node/Express backend
  -> MySQL for users/chats/xrays/reports/schedules
  -> Python AI Gateway for YOLO, RAG, Doctor AI, Customer Care, Scheduling Agent, Treatment Plan
  -> OpenAI / ChromaDB / YOLO model as needed
```

Backend-to-Python calls use `X-Internal-Auth` from `INTERNAL_AUTH_TOKEN`, implemented in `OdontoX/backend/src/integration/python-ai.client.js` and checked in `python_ai_gateway/app.py`.

## 3. Technology Stack

### Frontend

- React `18.3.1`
- TypeScript
- Vite `6.3.5`
- React Router `7.13.0`
- Tailwind CSS `4.1.12`
- `lucide-react`
- Runtime API config through `frontend/public/env.template.js` and `frontend/app/lib/api.ts`

Important files:

- `OdontoX/frontend/main.tsx`
- `OdontoX/frontend/app/App.tsx`
- `OdontoX/frontend/dentist/app/App.tsx`
- `OdontoX/frontend/admin/app/App.tsx`
- `OdontoX/frontend/app/lib/api.ts`

### Backend

- Node.js 20 in Docker
- Express `5.2.1`
- Sequelize `6.37.5`
- MySQL driver `mysql2`
- JWT authentication with `jsonwebtoken`
- Password hashing with `bcryptjs`
- Validation with `joi`
- File upload with `multer`
- Email with `nodemailer`
- PDF export with `pdfkit`
- Google Identity token verification with `google-auth-library`

Important files:

- `OdontoX/backend/src/app.js`
- `OdontoX/backend/src/routes/index.js`
- `OdontoX/backend/src/models/index.js`
- `OdontoX/backend/src/config/db.js`
- `OdontoX/backend/src/config/env.js`

### AI Layer

- Python 3.11 in Docker
- FastAPI + Uvicorn
- Ultralytics YOLO
- LangChain packages:
  - `langchain`
  - `langchain-openai`
  - `langchain-community`
  - `langchain-chroma`
  - `langchain-core`
- LangGraph for the scheduling agent
- ChromaDB
- OpenAI / `ChatOpenAI`
- HuggingFace sentence-transformer embeddings
- OpenCV, Pillow, NumPy
- SQLAlchemy, PyMySQL, Psycopg

Important files:

- `python_ai_gateway/app.py`
- `python_ai_gateway/doctor_agent/agent.py`
- `python_ai_gateway/doctor_agent/mysql_read.py`
- `Rag_Model/Rag_Model/build_database.py`

### Database

- MySQL 8.4 in Docker Compose.
- Canonical schema: `OdontoX/database_scheme.sql`.
- Sequelize models mirror major tables in `OdontoX/backend/src/models/index.js`.

## 4. Architecture Diagram

```text
                       +-----------------------------+
                       | React / Vite Frontend       |
                       | public + patient + dentist  |
                       | admin shells                |
                       +--------------+--------------+
                                      |
                                      | JSON, FormData, SSE
                                      | Bearer JWT
                                      v
                       +-----------------------------+
                       | Node / Express Backend      |
                       | /api routes, auth, RBAC     |
                       | workflows, persistence      |
                       +------+----------------------+
                              |
             +----------------+----------------+
             |                                 |
             v                                 v
  +----------------------+          +----------------------------+
  | MySQL                |          | Python FastAPI AI Gateway  |
  | users/chats/xrays    |          | YOLO, RAG, treatment plan  |
  | schedules/reports    |          | Doctor AI, customer care   |
  +----------------------+          +-------------+--------------+
                                                   |
                         +-------------------------+-------------------------+
                         |                         |                         |
                         v                         v                         v
                 +--------------+          +---------------+         +----------------+
                 | YOLO weights |          | ChromaDB      |         | OpenAI models  |
                 | best.pt      |          | vector store  |         | gpt-4o-mini    |
                 +--------------+          +---------------+         +----------------+
```

X-ray analysis flow:

```text
Patient uploads image
  -> backend multer stores uploads/xrays/*
  -> backend creates xrays row
  -> backend calls Python /ai/analyze-xray-multipart or /ai/analyze-xray
  -> Python loads YOLO model and returns real-segmentation detections only
  -> backend filters again with shared constants
  -> backend stores ai_runs, detections, reports
  -> backend stores analysis_report and analysis_export messages
  -> frontend displays interactive report and PDF links
```

RAG chat flow:

```text
User message
  -> frontend sends chat message
  -> backend loads recent chat history and latest X-ray report context
  -> backend calls Python /ai/chat-rag or /ai/chat-rag/stream
  -> Python routes/guards message
  -> Chroma MMR retrieval
  -> ChatOpenAI response with prompt + history + retrieved context + X-ray context
  -> medication/final-diagnosis sanitizer
  -> backend persists assistant message
```

## 5. Frontend Documentation

### Folder Structure

Active frontend root:

- `OdontoX/frontend/main.tsx`: top-level shell. Lazy-loads public/patient, admin, and dentist apps.
- `OdontoX/frontend/app`: public and patient portal.
- `OdontoX/frontend/dentist/app`: dentist portal.
- `OdontoX/frontend/admin/app`: admin portal.
- `OdontoX/frontend/app/components/ui`, `dentist/app/components/ui`, `admin/app/components/ui`: local UI components.
- `OdontoX/frontend/app/lib`: API/auth helpers and shared frontend utilities.
- `OdontoX/frontend/styles`, `admin/styles`, `dentist/styles`: CSS/Tailwind/theme files.

There is also `frontend_nagham/`, which appears to be a duplicated or alternate frontend snapshot. The Docker and main application use `OdontoX/frontend`.

### Routing

`OdontoX/frontend/main.tsx` routes:

- `/admin/*` -> admin app.
- `/dentist/*` -> dentist app.
- `/*` -> public/patient app.

Patient/public app in `OdontoX/frontend/app/App.tsx`:

- `/`: landing UI from `imports/Desktop2`.
- `/about`, `/faq`
- `/signup`, `/login`, `/login-form`
- `/forgot-password`
- Protected patient routes: `/home`, `/chat`, `/messages`, `/appointments`, `/treatment-plan`, `/profile`, `/complete-profile`.

Dentist app in `OdontoX/frontend/dentist/app/App.tsx`:

- `/dentist/login`, `/dentist/forgot-password`
- `/dentist`
- `/dentist/patients`
- `/dentist/patients/:patientId`
- `/dentist/appointments`
- `/dentist/schedules`
- `/dentist/review-queue`
- `/dentist/chat`
- `/dentist/messages`
- `/dentist/profile`

Admin app in `OdontoX/frontend/admin/app/App.tsx`:

- `/admin/login`, `/admin/forgot-password`, `/admin/onboarding/doctor`
- Dev/current admin routes: `/admin`, `/admin/users`, `/admin/clinics`, `/admin/schedules`, `/admin/doctor-control`, `/admin/doctor-ai-feedback`, `/admin/customer-care-feedback`
- Legacy UI under `/admin/legacy/*`.

### State Management

The code uses local React component state and browser `localStorage` for auth state. There is no Redux/Zustand/global state library in `package.json`.

Auth keys:

- Patient: `OdontoX/frontend/app/lib/auth.ts`
- Dentist: `OdontoX/frontend/dentist/app/lib/auth.ts`
- Admin: `OdontoX/frontend/admin/app/lib/auth.ts`

Shared keys include `odontox_token` and `odontox_user`. Role-specific apps migrate legacy shared auth when appropriate.

### API Communication

`OdontoX/frontend/app/lib/api.ts` centralizes:

- `API_BASE_URL`, defaulting to `http://localhost:5000/api`
- runtime config from `window.__ODONTOX_CONFIG__`
- `toApiUrl()` normalization, including duplicate `/api` prevention
- `apiRequest()` with optional Bearer token

Dentist service layer: `OdontoX/frontend/dentist/app/services/mockApi.ts`. Despite the name, it calls real backend APIs through `apiRequest`.

Admin service layer: `OdontoX/frontend/admin/app/services/adminApi.ts`.

## 6. Backend Documentation

### Entry and Route Composition

- `OdontoX/backend/src/server.js`: starts the server.
- `OdontoX/backend/src/app.js`: creates Express app, JSON/body middleware, `/api/health`, `/api/debug`, and mounts routes under `/api`.
- `OdontoX/backend/src/routes/index.js`: central route composition.

Major mounted route groups:

- `/auth`
- `/chats`
- `/ai`
- `/clinics`
- `/admin`
- `/dentists/me/ai`
- `/dentists`
- `/patients`
- `/activity-logs`
- `/ai-feedback`
- `/medicines`
- `/message-reports`
- `/prescriptions`
- `/reviews`
- `/referrals`
- `/reports`
- `/roles`
- `/support`
- `/treatment-plans`
- `/xrays`
- `/internal`
- schedule/slot/appointment routes mounted at root paths.

### Modules

Core backend modules:

- `modules/auth`: registration, role-scoped login, password reset, `/me`.
- `modules/users`: patient profile, password, privacy, profile image.
- `modules/chats`: patient AI chat sessions, messages, X-ray analysis from chat, patient X-ray recommendations.
- `modules/ai`: X-ray run pipeline, AI run/result endpoints, treatment plan endpoint, RAG stream endpoint, scheduling chat endpoint.
- `modules/xrays`: upload/list/file/result/delete for patient X-rays.
- `modules/reports`: report retrieval, annotated image, PDF export.
- `modules/doctor-ai`: dentist-owned X-ray analysis, Doctor AI clinical chat, doctor AI feedback, admin feedback view.
- `modules/dentist-workspace`: dentist dashboard, patients, appointments, schedules, review queue.
- `modules/admin`: admin dashboard/users/clinics/schedules/xrays/AI/feedback/control.
- `modules/patients`: patient clinic assignment, invitations, ratings, medication schedules, review requests.
- `modules/support`: public support assistant and support tickets.
- `modules/internal`: internal callback endpoint used by Python scheduling booking fallback.

### Middleware and Security

- JWT verification: `OdontoX/backend/src/middlewares/auth.middleware.js`.
- Role authorization: `OdontoX/backend/src/middlewares/role.middleware.js`.
- Phone completion gate: `OdontoX/backend/src/middlewares/require-phone.middleware.js`.
- Upload middleware: `OdontoX/backend/src/middlewares/upload.middleware.js`.
- Central error handler: `OdontoX/backend/src/middlewares/error.middleware.js`.

Authentication uses JWTs signed by `JWT_SECRET`, with expiry from `JWT_EXPIRES_IN` or default `7d`. Passwords are hashed with `bcryptjs` through `OdontoX/backend/src/utils/hash.js`.

### Python Integration

`OdontoX/backend/src/integration/python-ai.client.js` provides:

- `analyzeXrayViaPython`
- `analyzeXrayViaPythonMultipart`
- `chatRagViaPython`
- `chatRagStreamViaPython`
- `doctorChatRagViaPython`
- `customerCareChatViaPython`
- `schedulingChatViaPython`
- `treatmentPlanViaPython`

Feature flags live in `OdontoX/backend/src/config/env.js`:

- `USE_PY_AI_SERVICE`
- `USE_PY_AI_RAG_SERVICE`
- `USE_PY_AI_SCHEDULING_SERVICE`
- `USE_PY_AI_TREATMENT_PLAN_SERVICE`
- `PY_AI_USE_MULTIPART`
- `STREAM_RAG`
- `ALLOW_MOCK_AI_FALLBACK`

Production defaults should avoid mock fallback.

## 7. Database Documentation

Canonical schema file: `OdontoX/database_scheme.sql`.

Important table groups:

### Identity

- `roles`: role names. Seeded with `admin`, `dentist`, `patient`.
- `users`: shared user account table. Includes role, name, email, phone, DOB, medical history fields, password hash, OAuth fields, profile image, active flag.
- `user_privacy`: patient privacy preferences.
- `tos_acceptance`: terms acceptance records.

Relationships:

- `users.role_id -> roles.id`
- `dentists.user_id -> users.id`
- `patients.user_id -> users.id`

### Clinics and People

- `clinics`: clinic profile, social links, address/location metadata, creator.
- `clinic_phones`: multiple phones per clinic.
- `dentists`: dentist profile, clinic assignment, license, specialization, bio, location, invitation/onboarding fields.
- `patients`: patient clinic assignment.
- `doctor_ratings`: unique rating per `(patient_id, dentist_id)`.
- `clinic_ratings`: unique rating per `(patient_id, clinic_id)`.

### Chats and Messages

- `chat_sessions`: stores `patient_dentist`, `ai`, and `support` sessions. Patient AI and Doctor AI both use `type='ai'`; ownership differs by `patient_id` vs `dentist_id`.
- `messages`: JSON payloads stored in `body`; supports text, image, AI result, X-ray upload, reports, recommendations, doctor AI analysis metadata, support welcome.
- `message_reactions`
- `message_reports`

### Imaging and AI

- `xrays`: patient X-ray files with owner, uploader, storage path, hash, session.
- `ai_runs`: model execution rows, model version, status, processed path, raw output.
- `detections`: per-run condition name and confidence.
- `reports`: report payload JSON in `report_text`.
- `dentist_reviews`: explicit patient-to-dentist review requests for X-rays.
- `referrals`: specialist referrals.
- `doctor_ai_analyses`: dentist-private X-ray analyses.
- `doctor_ai_feedback`: dentist-submitted AI feedback.
- `ai_feedback`: generic AI run feedback.

### Treatment and Medication

- `treatment_plans`: dentist/patient treatment plan records.
- `medications`: medications associated with treatment plans.
- `prescriptions`
- `prescription_items`
- `medicines_master`
- `medication_schedules`
- `medication_schedule_occurrence_overrides`: single-date edits/deletes for recurrence schedules.

### Scheduling

- `schedules`: weekly clinic/dentist rules by day of week with start/end, slot duration, break duration, optional break window.
- `time_slots`: dated slots with status `available`, `booked`, `blocked`; type `appointment`, `break`, `unavailable`.
- `appointments`: confirmed/completed/cancelled bookings linked to slot, patient, dentist.
- `appointment_booking_otps`: OTP verification for patient booking.

### ER-Style Summary

```text
roles 1--* users
users 1--0..1 dentists
users 1--0..1 patients
clinics 1--* dentists
clinics 1--* patients
clinics 1--* clinic_phones

users(patient) 1--* xrays
xrays 1--* ai_runs
ai_runs 1--* detections
xrays 1--* reports
xrays 1--* dentist_reviews

chat_sessions 1--* messages
users(patient) 1--* chat_sessions(type=ai)
users(dentist) 1--* chat_sessions(type=ai)

schedules define recurring availability
time_slots are generated dated availability
time_slots 1--0..1 appointments
appointments *--1 users(patient)
appointments *--1 users(dentist)

treatment_plans 1--* medications
prescriptions 1--* prescription_items
prescription_items 1--* medication_schedules
medication_schedules 1--* occurrence_overrides
```

## 8. AI & NLP Documentation

### NLP Usage

NLP is used in four major flows:

1. Patient AI dental chatbot.
2. Doctor AI clinical chatbot.
3. Customer care chatbot.
4. Scheduling assistant.

#### Patient Chatbot

Files:

- Backend: `OdontoX/backend/src/modules/chats/chat.service.js`
- Backend provider: `OdontoX/backend/src/modules/ai/providers/chatbot.provider.js`
- Python: `python_ai_gateway/app.py`

Backend flow:

- Patient message is stored in `messages`.
- Backend builds a bounded history window: last 16 text messages, max 12,000 chars.
- Backend loads latest X-ray analysis context from chat messages or report fallback.
- Backend sends `query`, `chat_history`, and `xray_context` to Python.

Python flow:

- `_is_patient_medication_request` blocks medication/prescription/dosage requests before RAG.
- `_patient_greeting_or_smalltalk_reply` handles greetings and smalltalk.
- `_classify_patient_chat_scope` computes deterministic semantic-ish scores using character n-gram similarity against dental, symptom, and out-of-scope prototypes plus regex lexical signals.
- `_build_patient_conversation_state` tracks mode, latest question, X-ray context availability, findings, follow-up intent, history summary, concise-answer mode, and response language.
- Optional `_semantic_patient_route` uses `ChatOpenAI` as a JSON router when `PATIENT_SEMANTIC_ROUTER=true`.
- `_resolve_patient_scope_route` chooses `dental_rag`, `refuse_unrelated`, or `medication_guard`, falling back to deterministic classifier if semantic routing is unavailable or low confidence.
- RAG retrieval uses Chroma retriever. Follow-up questions can modify retrieval query with dental X-ray safety terms.
- Prompt input includes response policy, conversation state, X-ray context, retrieved dental knowledge, and patient message.
- Output is sanitized by `remove_medication_from_response` and `_sanitize_patient_rag_response`.

Conversation memory:

- The backend persists messages in MySQL.
- Python receives bounded `chat_history`; it does not persist long-term memory independently.
- The Python conversation state is reconstructed per request from `chat_history` and `xray_context`.

#### Doctor Chatbot

Files:

- Backend service: `OdontoX/backend/src/modules/doctor-ai/doctor-ai.service.js`
- Backend provider: `OdontoX/backend/src/modules/doctor-ai/doctor-chatbot.provider.js`
- Python endpoint: `python_ai_gateway/app.py` `/ai/doctor-chat-rag`

Doctor AI is separate from patient chat. It is dentist-scoped and uses dentist-owned `doctor_ai_analyses`.

Flow:

- Dentist uploads/analyzes X-ray or opens a clinical chat.
- Backend creates dentist-owned chat session in `chat_sessions` with `type='ai'`, `dentist_id`, `patient_id=NULL`, `clinic_id=NULL`.
- Backend infers analysis context from requested `analysis_id`, persisted chat metadata, or latest owned analysis.
- Python receives `query`, `chat_history`, and `analysis_context`.
- Python formats private analysis context with findings, confidence, bbox, mask source, and summary.
- Doctor-specific prompt requires clinical wording, cautious interpretation, same-language response, and no medication names/dosages.
- RAG retrieval adds dental knowledge context.
- Medication guard and out-of-domain guard run before RAG.
- Red-flag handling escalates facial swelling + fever + difficulty swallowing.

#### Customer Care Chatbot

Files:

- Backend: `OdontoX/backend/src/modules/support/providers/website-assistant.provider.js`
- Python: `python_ai_gateway/app.py` `/ai/customer-care-chat`

Purpose:

- Website/app support only: signup, login, Google sign-in, password reset, AI X-ray analysis, reports/PDFs, appointments/OTP, doctor review, portals, navigation.
- Refuses medical advice and unrelated questions.
- Detects feedback/bugs/complaints/suggestions and returns feedback acknowledgement.
- Uses OpenAI if available; deterministic fallback exists in backend and Python.

#### Scheduling Assistant

Files:

- Backend provider: `OdontoX/backend/src/modules/ai/providers/scheduling.provider.js`
- Python mounted agent: `python_ai_gateway/doctor_agent/agent.py`
- MySQL read-through: `python_ai_gateway/doctor_agent/mysql_read.py`

NLP behavior:

- LangGraph ReAct agent uses `ChatOpenAI` and scheduling tools.
- System prompt forces grounding in tool outputs and prohibits invented doctors, clinics, schedules, and dates.
- Uses structured markers such as `[[DOCTOR_CARD ...]]`, `[[SCHEDULE_PICKER ...]]`, `[[LOCATION_REQUEST ...]]`, and proximity result cards for frontend rendering.
- Arabic-aware specialty and name matching is implemented deterministically in `mysql_read.py`.
- Proximity queries use deterministic regex intent detection, Haversine distance, ratings, and specialty normalization before the LLM agent path.

### LangChain Usage

LangChain is used in:

- `python_ai_gateway/app.py`
  - `ChatOpenAI`
  - `HuggingFaceEmbeddings`
  - `Chroma`
  - `SystemMessage`, `HumanMessage`, `AIMessage`
- `Rag_Model/Rag_Model/build_database.py`
  - `GoogleDriveLoader`
  - `HuggingFaceEmbeddings`
  - `Chroma`
  - `Document`
- `python_ai_gateway/doctor_agent/agent.py`
  - `ChatOpenAI`
  - LangChain `@tool`
  - LangGraph `create_react_agent`
  - `MemorySaver`

No complex LangChain chain object is used in the patient/doctor RAG path. The implementation manually:

1. Initializes embeddings, Chroma retriever, and ChatOpenAI.
2. Builds message history.
3. Calls `retriever.invoke(...)`.
4. Concatenates retrieved page content.
5. Streams LLM output with `llm.stream(messages)`.

The scheduling assistant uses LangGraph's ReAct agent with tool calling and in-memory checkpointer.

### ChromaDB Usage

Chroma ingestion:

- `Rag_Model/Rag_Model/build_database.py`
- Loads Google Drive documents from folder id `1ene8sLwYOnfPNckptUSNLdFKXM6J-0_5`.
- Splits text into chunks of 1000 chars with 200 char overlap.
- Embeds chunks with `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`.
- Persists to `./chroma_db`.

Runtime retrieval:

- `python_ai_gateway/app.py`
- `CHROMA_DIR` defaults to `Rag_Model/Rag_Model/chroma_db`.
- Embedding model defaults to `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`.
- `Chroma(persist_directory=CHROMA_DIR, embedding_function=embedding_model)`
- Retriever is `chroma_db.as_retriever(search_type="mmr", search_kwargs={"k": RETRIEVER_K})`.
- `RETRIEVER_K` defaults to `6`.

### OpenAI Usage

Models:

- Default `LLM_MODEL`: `gpt-4o-mini`.
- Default `OPENAI_MODEL` for scheduling agent: from `python_ai_gateway/doctor_agent/config.py`, used by `ChatOpenAI`.
- Customer care can use `CUSTOMER_CARE_MODEL`, falling back to `LLM_MODEL`.
- Patient semantic router can use `PATIENT_ROUTER_MODEL`, falling back to `LLM_MODEL`.

OpenAI is used for:

- Patient RAG response generation.
- Optional patient semantic JSON router.
- Doctor AI clinical RAG response generation.
- Customer care JSON response generation.
- Scheduling assistant ReAct agent.

OpenAI is not used for:

- YOLO X-ray inference.
- Patient X-ray recommendation rule engine.
- Treatment-plan generation endpoint, which is deterministic template logic.

## 9. Dental X-Ray AI Pipeline

Files:

- Python YOLO endpoint: `python_ai_gateway/app.py`
- Backend provider: `OdontoX/backend/src/modules/ai/providers/yolo.provider.js`
- Backend AI service: `OdontoX/backend/src/modules/ai/ai.service.js`
- Patient chat workflow: `OdontoX/backend/src/modules/chats/chat.service.js`
- Doctor AI workflow: `OdontoX/backend/src/modules/doctor-ai/doctor-ai.service.js`
- Shared constants: `OdontoX/shared/detection-constants.json`

Step-by-step patient upload:

1. Frontend uploads image to a chat endpoint such as `/api/chats/:chatId/analyze-xray`.
2. Backend upload middleware stores the file under `uploads/xrays`.
3. `chat.service.js` creates an `xrays` row through `createXray`.
4. `runAnalysisPipeline` calls `runDentalDetection`.
5. `yolo.provider.js` resolves/validates the file path and calls Python. If `PY_AI_USE_MULTIPART=true`, it sends multipart to `/ai/analyze-xray-multipart`; otherwise it sends a path to `/ai/analyze-xray`.
6. Python loads YOLO lazily from `YOLO_MODEL_PATH`, `recomendation-system/best.pt`, or `Rag_Model/Rag_Model/models/best.pt`.
7. Python runs `model.predict(conf=0.25, iou=0.45)`.
8. Python normalizes each detection into:
   - `condition_name`
   - `confidence`
   - normalized bbox `x`, `y`, `w`, `h`
   - normalized polygon `points`
   - `mask_source='real_segmentation'`
9. Python drops detections without real masks, with fewer than `MIN_POLYGON_VERTICES`, or below `MIN_DETECTION_CONFIDENCE`.
10. Backend maps/normalizes result and applies another production gate with the same shared constants.
11. Backend inserts `ai_runs` and `detections`.
12. Backend creates an annotated SVG in `uploads/analyses`.
13. Backend creates a JSON report in `reports.report_text`.
14. Backend stores chat messages:
   - `xray_upload`
   - `analysis_report`
   - `analysis_export`
15. Frontend loads report, annotated output, PDF, and interactive X-ray viewer.

The active production gate requires:

- `MIN_DETECTION_CONFIDENCE`: `0.6`
- `ALLOWED_MASK_SOURCES`: `["real_segmentation"]`
- `MIN_POLYGON_VERTICES`: `3`

Doctor AI X-ray analysis uses similar YOLO/provider logic but stores results in `doctor_ai_analyses` instead of patient `xrays`.

## 10. Chatbot System

### Patient Chatbot

Architecture:

```text
ChatAssistantPage
  -> /api/chats
  -> chat.service.js
  -> chatbot.provider.js
  -> python_ai_gateway /ai/chat-rag or /ai/chat-rag/stream
  -> Chroma retriever + ChatOpenAI
```

Memory:

- Persisted in MySQL `chat_sessions` and `messages`.
- Backend sends bounded text history to Python.
- Python reconstructs short-term state per request.

Context:

- Latest X-ray report findings are injected as `xray_context`.
- Retrieved dental knowledge is injected as `[RETRIEVED DENTAL KNOWLEDGE]`.
- Conversation state is injected as JSON.

Safety:

- Dental-only routing.
- Medication guard before LLM.
- Medication/dosage sanitizer after LLM.
- Final-diagnosis wording sanitizer.
- AI-assisted disclaimer when discussing X-ray results.
- Out-of-scope refusal.

### Doctor Chatbot

Architecture:

```text
Dentist Chat page
  -> /api/dentists/me/ai/chats*
  -> doctor-ai.service.js
  -> doctor-chatbot.provider.js
  -> python_ai_gateway /ai/doctor-chat-rag
  -> Chroma retriever + ChatOpenAI with doctor prompt
```

Workflow:

- Dentist analyzes an X-ray or creates a clinical chat.
- Backend attaches `doctor_ai_analysis_id` and `ai_run_id` metadata to messages.
- Backend infers owned analysis context.
- Python uses doctor-specific clinical prompt and RAG.

Safety:

- Refuses out-of-domain requests.
- Blocks exact medication names, antibiotics, dosages, prescriptions, and patient-specific regimens.
- Sanitizes medication output.
- Red-flag escalation logic for swelling + fever + swallowing difficulty.

### Customer Care Chatbot

Architecture:

```text
PublicSupportWidget / support routes
  -> support provider
  -> python /ai/customer-care-chat
  -> ChatOpenAI JSON response or deterministic fallback
```

Purpose:

- Platform support only.
- Feedback detection.
- No medical diagnosis/treatment advice.

## 11. Scheduling System

Scheduling uses both MySQL scheduling tables and the Python LangGraph scheduling assistant.

Backend scheduling:

- `OdontoX/backend/src/modules/appointments/appointment.service.js`
- `OdontoX/backend/src/services/appointment-booking.service.js`
- `OdontoX/backend/src/services/appointment-booking-otp.service.js`
- Admin slot generation logic is documented and exposed through `/api/admin/doctors/:dentistId/slots/preview` and `/generate`.

Key tables:

- `schedules`: weekly rules.
- `time_slots`: dated availability.
- `appointments`: actual bookings.
- `appointment_booking_otps`: booking verification.

Booking flow:

1. Admin/dentist defines weekly schedule.
2. Admin generates dated `time_slots` from `schedules`.
3. Patient selects an available appointment slot.
4. Patient requests OTP through `/api/appointments/book/otp`.
5. Patient confirms booking through `/api/appointments/book`.
6. Backend validates OTP, patient access, slot type/date/dentist, and atomically updates `time_slots` from `available` to `booked`.
7. Backend creates `appointments` row and sends notification to dentist.

Scheduling assistant:

- Backend calls Python route `/ai/scheduling-agent/api/agent/chat`.
- Python mounted app comes from `python_ai_gateway/doctor_agent/main.py`.
- `AGENT_USE_MYSQL_READTHROUGH=true` makes the agent read real OdontoX MySQL doctors, clinics, schedules, slots, ratings, and locations.
- Proximity search uses stored coordinates and Haversine distance.
- Specialty matching supports Arabic and English aliases.

## 12. Treatment Planning System

There are two treatment-plan concepts:

1. AI treatment-plan suggestion generated by Python from detections.
2. Persisted treatment plan records in MySQL `treatment_plans` and related medication/prescription features.

AI suggestion flow:

- Frontend requests treatment plan from AI result.
- Backend `OdontoX/backend/src/modules/ai/ai.controller.js` calls `getAiRunFindings` when `ai_run_id` is provided.
- `getAiRunFindings` reads rich findings from `reports.report_text`; if unavailable it falls back to `detections`.
- Backend provider `treatment-plan.provider.js` calls Python `/ai/treatment-plan`.
- Python `treatment_plan()` builds deterministic planning items.

Python treatment logic:

- `_severity_for_detection` uses `area_norm * confidence` when bbox exists.
- Falls back to confidence-only severity when bbox is missing.
- `_normalize_condition_for_lookup` maps condition names to canonical classes.
- `TREATMENT_TEMPLATES` maps `(condition, severity)` to phases, priorities, sessions, reasoning, and follow-up.
- Output includes:
  - `ai_report`
  - `daily_schedule`
  - `clinical_report`
  - `estimated_sessions`
  - `treatment_phases`
  - `session_plan`
  - `estimated_duration`
  - `priority_order`
  - `follow_up_requirements`
  - `follow_up_notes`
  - `clinical_reasoning`
  - Arabic translation under `translations.ar`
  - disclaimer

OpenAI is not used for treatment-plan generation in the current implementation.

Patient treatment-plan page also includes medication schedule recurrence and occurrence editing through patient medication schedule endpoints.

## 13. Recommendation System

The implemented patient X-ray recommendation system is deterministic and rule-based.

Files:

- `OdontoX/backend/src/modules/chats/chat.service.js`

Endpoint:

- `POST /api/chats/:chatId/xray-recommendations`

Behavior:

- Requires authenticated patient and ownership of chat/report/X-ray.
- Prevents duplicates by report id in the same chat.
- Reads report payload findings.
- Filters findings through `isProductionDetection`.
- Groups findings by condition category.
- Produces patient-friendly recommendations in English or Arabic.
- Uses safe priority labels.
- Sanitizes against medication names, dosage, and final-diagnosis language.
- Persists result as a message with `type='xray_recommendations'`.

Data sources:

- Existing X-ray report payload in MySQL.
- Backend rule tables in code.

It does not call OpenAI, Python, LangChain, or ChromaDB.

There is also a `recomendation-system/` folder with experimental/source scripts. Current docs indicate those scripts are traceability/reference material and are not wired as the active backend recommendation runtime.

## 14. Authentication & Security

Authentication:

- Patient registration: `POST /api/auth/register`.
- Role-specific login:
  - `POST /api/auth/patient/login`
  - `POST /api/auth/dentist/login`
  - `POST /api/auth/admin/login`
- Legacy `/api/auth/login` returns 410.
- Google sign-in: `POST /api/auth/google`.
- Password reset OTP routes exist per role.

JWT:

- Signed with `JWT_SECRET`.
- Default expiry: `7d`.
- Middleware requires `Authorization: Bearer <token>`.

Authorization:

- Role checks through `role.middleware.js`.
- Many service methods also verify ownership directly:
  - Patient chat ownership.
  - X-ray ownership.
  - Dentist-owned Doctor AI analysis ownership.
  - Review request access.
  - Appointment ownership.

Internal service security:

- Backend-to-Python uses `X-Internal-Auth`.
- Python can require this with `INTERNAL_AUTH_REQUIRED=true`.
- Internal booking callbacks use `INTERNAL_AUTH_TOKEN` and HMAC grant tokens.

Data privacy:

- Patient X-rays are private unless explicit doctor review is requested.
- Doctor AI analyses are private to the owning dentist and admins where feedback review requires it.
- Protected image routes require authenticated fetch rather than public static upload URLs.

## 15. API Documentation

Major endpoints by category, all under `/api` unless noted.

### Auth and Profile

- `GET /health`
- `GET /debug`
- `POST /auth/register`
- `POST /auth/doctors`
- `POST /auth/patient/login`
- `POST /auth/dentist/login`
- `POST /auth/admin/login`
- `GET /auth/me`
- `POST /auth/google`
- `POST /users/complete-profile`
- `GET /profile`
- `PUT /profile`
- `GET /profile/picture`
- `GET /profile/picture/:userId`
- `PUT /profile/password`
- `GET /settings/privacy`
- `PUT /settings/privacy`

### Patient Chat and AI

- `POST /chats`
- `GET /chats`
- `PATCH /chats/:chatId/pin`
- `DELETE /chats/:chatId`
- `PATCH /chats/:chatId/archive`
- `POST /chats/:chatId/messages`
- `GET /chats/:chatId/messages`
- `POST /chats/:chatId/analyze-xray`
- `POST /chats/:chatId/xray-recommendations`
- `POST /chats/:chatId/assistant-message`
- `POST /chats/:chatId/agent-message`
- `POST /ai/chat-stream`
- `POST /ai/treatment-plan`
- `POST /ai/scheduling-chat`

### X-rays, Reports, Reviews

- `POST /xrays/upload`
- `GET /xrays`
- `GET /xrays/:id`
- `GET /xrays/:id/results`
- `GET /xrays/:id/file`
- `DELETE /xrays/:id`
- `GET /reports/:id`
- `GET /reports/:id/pdf`
- `GET /reports/:id/annotated-image`
- `GET /patients/me/xrays/:xrayId/review-request`
- `POST /patients/me/xrays/:xrayId/review-requests`
- `GET /reviews`
- `POST /reviews`
- `PATCH /reviews/:id`
- `GET /referrals`
- `POST /referrals`

### Doctor AI

- `POST /dentists/me/ai/analyses`
- `GET /dentists/me/ai/analyses`
- `GET /dentists/me/ai/analyses/:id`
- `GET /dentists/me/ai/analyses/:id/image`
- `GET /dentists/me/ai/analyses/:id/annotated-image`
- `GET /dentists/me/ai/analyses/:id/pdf`
- `POST /dentists/me/ai/analyses/:id/feedback`
- `POST /dentists/me/ai/chat`
- `GET /dentists/me/ai/chats`
- `POST /dentists/me/ai/chats`
- `PATCH /dentists/me/ai/chats/:chatId`
- `PATCH /dentists/me/ai/chats/:chatId/pin`
- `DELETE /dentists/me/ai/chats/:chatId`
- `GET /dentists/me/ai/chats/:chatId/messages`
- `POST /dentists/me/ai/chats/:chatId/messages`
- `PATCH /dentists/me/ai/chats/:chatId/archive`

### Scheduling and Appointments

- `/schedules*`
- `/slots*`
- `/appointments*`
- `POST /appointments/book/otp`
- `POST /appointments/book`
- `POST /admin/doctors/:dentistId/slots/preview`
- `POST /admin/doctors/:dentistId/slots/generate`

### Admin, Clinics, Dentist Workspace

- `/admin/*`
- `/clinics`
- `/clinics/:id/dentists`
- `/clinics/:id/patients`
- `/clinics/:id/phones`
- `/dentists/me/*`
- `/patients/*`
- `/roles`
- `/activity-logs`
- `/ai-feedback`
- `/message-reports`

### Support

- `GET /support/public/welcome`
- `POST /support/public/chat`
- `/support/tickets*`

### Python Gateway Endpoints

Mounted on the Python service, not the Node `/api` prefix:

- `GET /health`
- `POST /ai/analyze-xray`
- `POST /ai/analyze-xray-multipart`
- `POST /ai/chat-rag`
- `POST /ai/chat-rag/stream`
- `POST /ai/doctor-chat-rag`
- `POST /ai/customer-care-chat`
- `POST /ai/treatment-plan`
- `/ai/scheduling-agent/*`

## 16. Deployment Architecture

Docker Compose file: `docker-compose.yml`.

Services:

- `odontox-mysql`: MySQL 8.4, initializes from `OdontoX/database_scheme.sql` and migration SQL.
- `odontox-python-gateway`: builds `python_ai_gateway/Dockerfile`, exposes port `8001`, mounts Chroma volume, doctor-agent state volume, and YOLO model.
- `odontox-backend`: builds `OdontoX/backend/Dockerfile`, exposes port `5000`, uses MySQL and Python gateway service names.
- `odontox-frontend`: builds `OdontoX/frontend/Dockerfile`, serves Nginx on port `80` mapped to configured frontend port.

Development override: `docker-compose.dev.yml`.

Important environment variables:

- MySQL: `MYSQL_ROOT_PASSWORD`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_PORT`
- Backend: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `GOOGLE_CLIENT_ID`, `FRONTEND_BASE_URL`
- Python integration: `USE_PY_AI_SERVICE`, `USE_PY_AI_RAG_SERVICE`, `USE_PY_AI_SCHEDULING_SERVICE`, `USE_PY_AI_TREATMENT_PLAN_SERVICE`, `PY_AI_BASE_URL`, `PY_AI_TIMEOUT_MS`, `PY_AI_RETRIES`, `PY_AI_USE_MULTIPART`, `STREAM_RAG`
- Internal auth: `INTERNAL_AUTH_TOKEN`, `INTERNAL_HMAC_SECRET`
- AI: `OPENAI_API_KEY`, `LLM_MODEL`, `OPENAI_MODEL`, `EMBEDDING_MODEL_NAME`, `CHROMA_DIR`, `YOLO_MODEL_PATH`
- Patient router: `PATIENT_SEMANTIC_ROUTER`, `PATIENT_ROUTER_MODEL`, `PATIENT_ROUTER_TIMEOUT`, `PATIENT_ROUTER_MAX_RETRIES`
- RAG startup: `RAG_STARTUP_WARMUP`, `RAG_STARTUP_WARMUP_MODE`
- Scheduling agent: `MYSQL_URL`, `AGENT_USE_MYSQL_READTHROUGH`, `BOOKING_VIA_AGENT_ENABLED`, `ODONTOX_INTERNAL_URL`
- Booking OTP/email: `BOOKING_OTP_DELIVERY_CHANNEL`, `BOOKING_OTP_HASH_SECRET`, `SMTP_*`, `TWILIO_*`
- Frontend: `VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_GOOGLE_MAPS_API_KEY`

Deployment flow:

1. Prepare root `.env`.
2. Ensure YOLO model exists at mounted path.
3. Ensure Chroma database exists or can be built/mounted.
4. Start MySQL and initialize schema.
5. Start Python gateway; warm RAG in background or blocking mode.
6. Start backend; it validates env in production.
7. Start frontend; runtime env script injects browser-facing config.

## 17. Project Workflow

End-to-end patient workflow:

1. Patient registers or logs in.
2. Patient completes phone/profile if required.
3. Patient opens AI Assistant and creates or reuses an AI chat.
4. Patient uploads a dental X-ray.
5. Backend stores the upload, calls YOLO, stores `xrays`, `ai_runs`, `detections`, `reports`, and report chat messages.
6. Patient views AI-assisted findings in the report card and interactive viewer.
7. Patient can ask follow-up dental questions; RAG uses chat history, X-ray context, and Chroma knowledge.
8. Patient can generate safe X-ray recommendations from the report.
9. Patient can request doctor review only from eligible dentists connected through appointment context.
10. Dentist sees explicit review requests in review queue, reviews X-ray/report/PDF, and can add notes or referral.
11. Patient can request AI treatment-plan suggestion from findings.
12. Patient uses treatment plan / scheduling assistant to choose appointment slots.
13. Booking requires OTP verification before the backend atomically reserves the slot.
14. Follow-up appointments, medication schedules, messages, and ratings continue through the patient/dentist portals.

Doctor private AI workflow:

1. Dentist logs in to `/dentist`.
2. Dentist opens Doctor AI Chat.
3. Dentist uploads an X-ray.
4. Backend stores doctor-owned analysis in `doctor_ai_analyses`.
5. Dentist views output, PDF, and feedback controls.
6. Dentist asks clinical follow-up questions; Python uses doctor prompt, RAG, and analysis context.
7. Dentist can rename, pin, archive, and reload Doctor AI chats.

## 18. Future Improvements

Realistic future enhancements:

- Add automated migration runner instead of manual SQL migration application.
- Add OpenAPI-generated endpoint documentation from current routes.
- Add stronger frontend route guards for admin/dentist shells, not only backend enforcement.
- Add test coverage for patient RAG routing, semantic router fallback, and multilingual edge cases.
- Add observability for Python gateway latency, Chroma retrieval time, YOLO inference time, and OpenAI token usage.
- Add RAG ingestion admin tooling to rebuild Chroma safely from approved documents.
- Add document metadata and citations in patient/doctor RAG responses.
- Add model/version registry for YOLO weights and report reproducibility.
- Add background job queue for long X-ray analysis instead of synchronous request processing.
- Add stronger audit trails for report access and doctor review events.
- Add DICOM support if clinical imaging sources require it.
- Add SMS booking OTP when Twilio configuration is production-ready.
- Add end-to-end Playwright tests for patient upload, report view, booking OTP, dentist review, and Doctor AI chat.
- Add deployment health dashboards and alerting for MySQL, backend, Python gateway, RAG readiness, and OpenAI failures.

## Implementation Evidence Index

Key files inspected:

- `README.md`
- `docker-compose.yml`
- `docker-compose.dev.yml`
- `OdontoX/package.json`
- `OdontoX/backend/package.json`
- `OdontoX/frontend/package.json`
- `OdontoX/database_scheme.sql`
- `OdontoX/shared/detection-constants.json`
- `OdontoX/backend/src/app.js`
- `OdontoX/backend/src/routes/index.js`
- `OdontoX/backend/src/models/index.js`
- `OdontoX/backend/src/config/db.js`
- `OdontoX/backend/src/config/env.js`
- `OdontoX/backend/src/middlewares/auth.middleware.js`
- `OdontoX/backend/src/middlewares/role.middleware.js`
- `OdontoX/backend/src/integration/python-ai.client.js`
- `OdontoX/backend/src/modules/auth/auth.service.js`
- `OdontoX/backend/src/modules/chats/chat.service.js`
- `OdontoX/backend/src/modules/ai/ai.service.js`
- `OdontoX/backend/src/modules/doctor-ai/doctor-ai.service.js`
- `OdontoX/backend/src/modules/appointments/appointment.service.js`
- `OdontoX/backend/src/services/appointment-booking.service.js`
- `OdontoX/backend/src/modules/ai/providers/*.js`
- `OdontoX/backend/src/modules/doctor-ai/doctor-chatbot.provider.js`
- `OdontoX/backend/src/modules/support/providers/website-assistant.provider.js`
- `OdontoX/frontend/main.tsx`
- `OdontoX/frontend/app/App.tsx`
- `OdontoX/frontend/app/lib/api.ts`
- `OdontoX/frontend/dentist/app/App.tsx`
- `OdontoX/frontend/dentist/app/services/mockApi.ts`
- `OdontoX/frontend/admin/app/App.tsx`
- `OdontoX/frontend/admin/app/services/adminApi.ts`
- `python_ai_gateway/app.py`
- `python_ai_gateway/requirements.txt`
- `python_ai_gateway/Dockerfile`
- `python_ai_gateway/detection_constants.py`
- `python_ai_gateway/doctor_agent/agent.py`
- `python_ai_gateway/doctor_agent/main.py`
- `python_ai_gateway/doctor_agent/mysql_read.py`
- `python_ai_gateway/doctor_agent/service.py`
- `Rag_Model/Rag_Model/build_database.py`
- Existing docs under `docs/architecture`, `docs/api`, `docs/backend`, `docs/frontend`, `docs/ai`, `docs/database`, `docs/deployment`, and `docs/flows`.

Assumptions marked from code context:

- `frontend_nagham/` appears to be a duplicate or alternate snapshot, not the active Docker-served frontend.
- The active RAG Chroma database must already exist at `CHROMA_DIR`; the gateway initializes it but does not ingest documents at startup.
- The YOLO class list comes from the trained model names and project prompts; the runtime code does not hardcode all class labels except shared explanations and treatment-plan canonical labels.
