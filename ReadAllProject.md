# Read All Project

## 1) Project Overview

This workspace currently contains **three major workstreams** that need to be unified:

1. `Rag_Model/Rag_Model`  
   Python backend logic for:
   - dental RAG chatbot (Arabic/English),
   - YOLO-based X-ray analysis,
   - doctor scheduling AI agent (FastAPI + LangGraph + PostgreSQL).

2. `OdontoX`  
   Full-stack app (Node.js/Express + MySQL + React/Vite) with:
   - user/admin/dentist portals,
   - chat sessions,
   - X-ray upload and AI report workflow,
   - many clinic management modules.

3. `recomendation-system`  
   Python YOLO training + inference/prototype treatment recommendation APIs:
   - model training notebook,
   - Flask inference APIs (`/predict`, `/treatment-plan`),
   - dental class config.

---

## 2) Global Folder Map

- `Rag_Model/Rag_Model` -> core Python AI logic (chatbot + scheduling agent + vector DB builder)
- `OdontoX/backend` -> production-style backend app in Express + Sequelize
- `OdontoX/frontend` -> production-style frontend app (public/admin/dentist apps)
- `recomendation-system` -> model training + recommendation prototypes

---

## 3) Detailed File Inventory and Purpose

## A) `Rag_Model/Rag_Model` (Your work)

### Root and Documentation

- `Rag_Model/Rag_Model/README.md`  
  High-level project description, setup steps, and doctor-agent run instructions.

- `Rag_Model/Rag_Model/MY_WORK_NOTES.md`  
  Detailed ownership notes describing what was implemented in chatbot, YOLO, scheduling agent, and KB builder.

- `Rag_Model/Rag_Model/requirements.txt`  
  Unified Python dependencies for chatbot + agent + DB build scripts.

- `Rag_Model/Rag_Model/build_database.py`  
  Builds Chroma DB from Google Drive docs (load -> split -> embed -> persist).

- `Rag_Model/Rag_Model/chatbot_app.py`  
  Main chatbot app:
  - multilingual dental RAG,
  - safety filters (domain guard + medication blocking),
  - YOLO X-ray analysis and overlay HTML,
  - Gradio UI and streaming output.

- `Rag_Model/Rag_Model/rag_console.py`  
  Console-based RAG bot test script.

### Doctor Agent Module (`doctor_agent/`)

- `Rag_Model/Rag_Model/doctor_agent/__init__.py`  
  Package initializer.

- `Rag_Model/Rag_Model/doctor_agent/main.py`  
  FastAPI app with scheduling endpoints and `/api/agent/chat`.

- `Rag_Model/Rag_Model/doctor_agent/agent.py`  
  LangGraph ReAct agent and 5 tools (`find_doctors`, `doctor_profile`, `doctor_availability`, `patient_appointments`, `create_appointment`).

- `Rag_Model/Rag_Model/doctor_agent/service.py`  
  Core business logic: doctors/clinics listing, availability, booking, patient bookings, schedule upsert.

- `Rag_Model/Rag_Model/doctor_agent/models.py`  
  SQLAlchemy ORM models (`Clinic`, `Doctor`, `DoctorAvailabilityRule`, `Patient`, `Appointment`).

- `Rag_Model/Rag_Model/doctor_agent/schemas.py`  
  Pydantic request/response schemas and validation.

- `Rag_Model/Rag_Model/doctor_agent/scheduler.py`  
  Date/weekday/time parsing and slot generation helpers.

- `Rag_Model/Rag_Model/doctor_agent/db.py`  
  SQLAlchemy engine/session factory and transaction context manager.

- `Rag_Model/Rag_Model/doctor_agent/config.py`  
  Environment config (`DATABASE_URL`, `OPENAI_MODEL`, default slot minutes).

- `Rag_Model/Rag_Model/doctor_agent/seed_demo_data.py`  
  Seeds demo clinics, doctors, and weekly schedules.

---

## B) `OdontoX` (Friend #1 work)

## B1) Backend (`OdontoX/backend`)

### Bootstrapping / Config

- `OdontoX/backend/package.json`  
  Node backend dependencies and scripts (`dev`, `start`).

- `OdontoX/backend/.env.example`  
  Backend env template (MySQL, JWT, Google OAuth client).

- `OdontoX/backend/src/server.js`  
  Starts Express app after DB authentication.

- `OdontoX/backend/src/app.js`  
  Express app setup (middleware, health/debug routes, router mount).

- `OdontoX/backend/src/config/db.js`  
  Sequelize MySQL connection.

### Central Routing

- `OdontoX/backend/src/routes/index.js`  
  Main API router composition for auth, chats, AI, clinics, admin, dentist, reports, etc.

- `OdontoX/backend/src/routes/appointment-booking.routes.js`  
  Appointment booking routes.

- `OdontoX/backend/src/routes/chat-message.routes.js`  
  Chat messaging routes.

- `OdontoX/backend/src/routes/notification.routes.js`  
  Notification routes.

- `OdontoX/backend/src/routes/oauth.routes.js`  
  OAuth routes.

- `OdontoX/backend/src/routes/prescription-workflow.routes.js`  
  Prescription workflow routes.

- `OdontoX/backend/src/routes/xray-workflow.routes.js`  
  X-ray workflow routes.

### AI/X-ray Pipeline

- `OdontoX/backend/src/modules/ai/ai.routes.js`  
  AI endpoints for analyze, assistant message, run status, detections, xray results.

- `OdontoX/backend/src/modules/ai/ai.controller.js`  
  AI endpoint handlers.

- `OdontoX/backend/src/modules/ai/ai.service.js`  
  Core AI pipeline:
  - run detector,
  - store ai_runs + detections,
  - build report payload,
  - generate annotated SVG path.

- `OdontoX/backend/src/modules/ai/agent.service.js`  
  Agent reply orchestrator wrapper.

- `OdontoX/backend/src/modules/ai/providers/yolo.provider.js`  
  Current YOLO integration point (currently mock output).

- `OdontoX/backend/src/modules/ai/providers/chatbot.provider.js`  
  Current assistant text generation provider (based on stored analysis/report context).

### Chat/X-ray/Report Core

- `OdontoX/backend/src/modules/chats/chat.routes.js`  
  Chat session/message/analyze/assistant-message endpoints.

- `OdontoX/backend/src/modules/chats/chat.controller.js`  
  Chat HTTP handlers.

- `OdontoX/backend/src/modules/chats/chat.service.js`  
  Chat orchestration:
  - create/archive chats,
  - store messages,
  - upload xray,
  - trigger AI analysis,
  - attach report/export messages.

- `OdontoX/backend/src/modules/xrays/xray.routes.js`  
  X-ray CRUD routes and result/file routes.

- `OdontoX/backend/src/modules/xrays/xray.service.js`  
  X-ray persistence (hashing, storage path, user access checks).

- `OdontoX/backend/src/modules/reports/report.service.js`  
  Report storage/retrieval, annotated image fetch, PDF generation.

### Data Model and Cross-cutting Services

- `OdontoX/backend/src/models/index.js`  
  Full Sequelize model definitions + associations (users, roles, clinics, dentists, patients, chats, xrays, reports-related tables, appointments, etc.).

- `OdontoX/backend/src/middlewares/auth.middleware.js`  
  Auth guard middleware.

- `OdontoX/backend/src/middlewares/require-phone.middleware.js`  
  Phone completeness gate middleware.

- `OdontoX/backend/src/services/access-control.service.js`  
  Access control helper logic.

- `OdontoX/backend/src/services/activity-log.service.js`  
  Activity logging service.

- `OdontoX/backend/src/services/appointment-booking.service.js`  
  Appointment booking service logic.

- `OdontoX/backend/src/services/chat-message.service.js`  
  Chat message service.

- `OdontoX/backend/src/services/email.service.js`  
  Email service.

- `OdontoX/backend/src/services/google-auth.service.js`  
  Google OAuth service.

- `OdontoX/backend/src/services/notification.service.js`  
  Notification service.

- `OdontoX/backend/src/services/prescription-workflow.service.js`  
  Prescription workflow service.

- `OdontoX/backend/src/services/xray-workflow.service.js`  
  X-ray workflow service.

- `OdontoX/backend/src/utils/token.js`  
  Token utility helpers.

### Feature Modules (Controller/Service/Routes pattern)

For these modules, each folder usually includes `*.routes.js`, `*.controller.js`, `*.service.js`:

- `modules/auth`
- `modules/users`
- `modules/chats`
- `modules/ai`
- `modules/clinics`
- `modules/admin`
- `modules/dentists`
- `modules/dentist-workspace`
- `modules/patients`
- `modules/appointments`
- `modules/xrays`
- `modules/prescriptions`
- `modules/medicines`
- `modules/reviews`
- `modules/referrals`
- `modules/reports`
- `modules/roles`
- `modules/support`
- `modules/tos`
- `modules/treatment-plans`
- `modules/activity-logs`
- `modules/ai-feedback`
- `modules/message-reports`
- `modules/messages` (message store utility)

This backend is extensive and already structured for production API expansion.

## B2) Frontend (`OdontoX/frontend`)

### Core App Shell

- `OdontoX/frontend/package.json`  
  Frontend dependencies and Vite scripts.

- `OdontoX/frontend/.env.example`  
  Frontend env template (`VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`).

- `OdontoX/frontend/main.tsx`  
  Top-level routing shell that mounts Public/Admin/Dentist apps.

- `OdontoX/frontend/index.html`  
  Vite HTML entry.

- `OdontoX/frontend/vite.config.ts`  
  Build/dev config.

- `OdontoX/frontend/tsconfig.json`  
  TypeScript config.

### Public App

- `OdontoX/frontend/app/App.tsx`  
  Public app root.

- `OdontoX/frontend/app/routes.ts`  
  Public routes map.

- `OdontoX/frontend/app/lib/api.ts`  
  API client wrapper and error class.

- `OdontoX/frontend/app/lib/auth.ts`  
  Auth token storage helpers.

- `OdontoX/frontend/app/lib/googleAuth.ts`  
  Google auth integration helper.

- `OdontoX/frontend/app/components/ChatAssistantPage.tsx`  
  Main patient AI assistant UI:
  - chat sessions,
  - image upload,
  - analysis report rendering,
  - PDF/annotated export links.

- `OdontoX/frontend/app/components/UserHomePage.tsx`  
  User homepage.

- `OdontoX/frontend/app/components/ProfilePage.tsx`  
  User profile page.

- `OdontoX/frontend/app/components/LoginPage.tsx`  
  Login/signup landing.

- `OdontoX/frontend/app/components/LoginFormPage.tsx`  
  Login form page.

- `OdontoX/frontend/app/components/CompleteProfilePage.tsx`  
  Complete profile flow.

- `OdontoX/frontend/app/components/ClinicMessagesPage.tsx`  
  Clinic messages page.

- `OdontoX/frontend/app/components/PatientTreatmentPlanPage.tsx`  
  Treatment plan related UI.

- `OdontoX/frontend/app/data/dentalTips.ts`  
  UI data source for dental tips.

### Admin App

- `OdontoX/frontend/admin/app/App.tsx`  
  Admin app root.

- `OdontoX/frontend/admin/app/services/adminApi.ts`  
  Admin API client.

- `OdontoX/frontend/admin/app/components/*`  
  Admin screens (dashboard, clinics, patients, doctor onboarding, timeslot management, etc.).

- `OdontoX/frontend/admin/app/components/ui/*`  
  Shared UI component primitives for admin.

### Dentist App

- `OdontoX/frontend/dentist/app/App.tsx`  
  Dentist app root.

- `OdontoX/frontend/dentist/app/routes.tsx`  
  Dentist routes.

- `OdontoX/frontend/dentist/app/services/mockApi.ts`  
  Dentist-side mock API adapter.

- `OdontoX/frontend/dentist/app/components/*`  
  Dentist screens (dashboard, patients, messages, profile, layout).

- `OdontoX/frontend/dentist/app/components/ui/*`  
  Shared UI component primitives for dentist app.

---

## C) `recomendation-system` (Friend #2 work)

- `recomendation-system/train_seg_focal.ipynb`  
  YOLO11m-seg training notebook:
  - GPU checks,
  - training config and execution,
  - final validation logs and class metrics,
  - produces `best.pt`.

- `recomendation-system/dental_data.yaml`  
  Dataset config for YOLO training:
  - class names (7 classes),
  - `nc: 7`,
  - train/val image paths.

- `recomendation-system/recommendation (1).py`  
  Flask API `/predict`:
  - runs YOLO detection,
  - computes severity by area/confidence,
  - groups findings into clinical report and risk.

- `recomendation-system/add (1).py`  
  Flask API `/treatment-plan`:
  - diagnoses with YOLO class,
  - maps class to treatment + medications,
  - creates day-by-day schedule output.

- `recomendation-system/requirements.txt`  
  Minimal dependencies file (currently incomplete for runtime of Flask/YOLO scripts).

---

## 4) Current Technical State (Important)

- Multiple AI implementations exist in parallel:
  - Python RAG + YOLO in `Rag_Model`.
  - Node workflow + mock providers in `OdontoX`.
  - Separate Flask recommendation APIs in `recomendation-system`.

- `OdontoX` is the most complete **product shell** (frontend + backend + auth + modules), but its AI providers are still placeholders.

- `Rag_Model` has stronger **real AI logic** for:
  - multilingual RAG,
  - safety filtering,
  - scheduling agent with tools.

- `recomendation-system` has model training artifacts and additional treatment recommendation prototype logic.

---

## 5) Goal: How to Connect All Work Together

## Target Integration Goal

Build **one unified OdontoX platform** where:
- OdontoX remains the main app (UI + auth + DB + workflows),
- RAG/agent intelligence from `Rag_Model` powers assistant responses,
- YOLO model and recommendation logic from `recomendation-system` enrich diagnosis and treatment guidance.

## Recommended Integration Architecture

1. **Keep OdontoX as primary frontend/backend shell**
   - Frontend already integrated with chat, uploads, report cards, role-based apps.
   - Backend already has routes, auth, persistence, and workflow patterns.

2. **Extract Python AI into a dedicated AI microservice**
   - New service endpoints:
     - `/ai/analyze-xray`
     - `/ai/chat-rag`
     - `/ai/scheduling-agent`
     - `/ai/treatment-plan`
   - Move/adapt logic from:
     - `Rag_Model/chatbot_app.py` (RAG + safety + language logic)
     - `Rag_Model/doctor_agent/*` (scheduling agent)
     - `recomendation-system/recommendation (1).py` and `add (1).py` (risk/treatment output)

3. **Replace OdontoX mock AI providers**
   - Update `OdontoX/backend/src/modules/ai/providers/yolo.provider.js` to call Python service instead of mock.
   - Update `OdontoX/backend/src/modules/ai/providers/chatbot.provider.js` to call RAG chat endpoint.
   - Keep existing OdontoX report/chat message persistence flow.

4. **Unify model assets and classes**
   - Standardize one model path for `best.pt`.
   - Use one shared class mapping:
     `Impacted, Caries, Filling, Crown, Implant, Bridge, Root_Canal`.

5. **Unify safety policy**
   - Apply medication-block and dental-only guardrails from `Rag_Model` to all assistant responses.
   - Preserve AI disclaimer in both API response and frontend display.

6. **Unify data layer strategy**
   - Keep OdontoX MySQL for app users/chats/reports/workflows.
   - Keep Chroma as vector DB for knowledge retrieval.
   - Decide where scheduling data lives:
     - Option A: migrate scheduling schema into MySQL (preferred for single DB ops),
     - Option B: keep PostgreSQL for scheduler and sync via API.

## Practical Step-by-Step Plan

1. Freeze API contracts (request/response schema for analyze/chat/treatment/schedule).
2. Build Python `ai_service` package from existing scripts.
3. Expose FastAPI endpoints for all AI functions.
4. Connect OdontoX providers to FastAPI endpoints.
5. Validate end-to-end from frontend `ChatAssistantPage`.
6. Add logging, timeouts, and retry strategy.
7. Finalize deployment:
   - OdontoX backend + frontend
   - AI service
   - MySQL (+ optionally PostgreSQL)
   - Chroma storage + model file volume.

---

## 6) Notes and Cleanup Recommendations

- Rename `recomendation-system` -> `recommendation-system` (spelling consistency).
- Rename files with spaces:
  - `recommendation (1).py` -> `recommendation_api.py`
  - `add (1).py` -> `treatment_plan_api.py`
- Ensure `requirements.txt` in recommendation service includes:
  - `flask`, `ultralytics`, `torch`, `werkzeug` (and any pinned compatible versions).
- Fix README reference mismatch in `Rag_Model`:
  - `requirement.txt` vs actual `requirements.txt`.
- Do not include `node_modules` and `.venv` in architecture documentation; treat them as environment artifacts.

---

## 7) Final Summary

You already have all core pieces needed for a strong unified dental AI product:
- product-grade app shell from OdontoX,
- robust chatbot + scheduling intelligence from Rag_Model,
- training and recommendation prototypes from recomendation-system.

The best path is **integration, not rewrite**: keep OdontoX as the platform, and plug in the Python AI services as real providers.
