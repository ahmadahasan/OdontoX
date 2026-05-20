# 📝 My Work Notes — Chatbot & AI Agent (Backend Logic)

> **Note**: This document describes my work on the chatbot and AI agent **logic only**. The UI (Gradio) and database (SQLite) were built for temporary testing and are not part of my final work.

---

## 1. Dental Chatbot (RAG + YOLO)

### What I Built
A bilingual (Arabic/English) dental assistant chatbot that answers dental questions using Retrieval-Augmented Generation (RAG) and analyzes dental X-rays using a YOLO segmentation model.

### Technologies Used

| Component | Technology | Purpose |
|-----------|-----------|---------|
| LLM | OpenAI GPT-4o-mini | Generates natural language responses |
| RAG Framework | LangChain (`langchain-openai`, `langchain-community`) | Chains retrieval + generation |
| Embeddings | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` | Converts text to vectors (supports Arabic + English) |
| Vector Database | ChromaDB (local) | Stores and retrieves dental knowledge chunks |
| Retriever | MMR (Maximal Marginal Relevance) | Retrieves `k=6` relevant chunks with diversity |
| X-Ray Model | YOLO11m-seg (Ultralytics) | Detects 7 dental conditions from panoramic X-rays |
| Image Processing | OpenCV, Pillow, NumPy | Handles image loading, overlay drawing, mask processing |

### Core Logic & Features

#### A. RAG Pipeline
1. **Knowledge Source**: Dental documents loaded from Google Drive folder
2. **Text Splitting**: `RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)`
3. **Embedding**: Multilingual MiniLM model for Arabic/English support
4. **Retrieval**: MMR search to balance relevance and diversity
5. **Generation**: GPT-4o-mini with streaming; temperature=0.4 for consistent, factual responses

#### B. X-Ray Analysis (YOLO Integration)
- **Model auto-discovery**: Checks `YOLO_MODEL_PATH` env → `./models/best.pt` → `../../weights/weights/best.pt`
- **Inference**: `conf=0.25`, `iou=0.45`
- **7 Detectable Conditions**:

| ID | English | Arabic | Severity |
|----|---------|--------|----------|
| 0 | Impacted | سن مطمور | high |
| 1 | Caries | تسوس | medium |
| 2 | Filling | حشوة | info |
| 3 | Crown | تاج | info |
| 4 | Implant | زراعة | info |
| 5 | Bridge | جسر | info |
| 6 | Root_Canal | علاج عصب | medium |

- **Output per detection**: class name (EN+AR), confidence score, severity level, clinical description, affected area percentage
- **Sorting**: Results sorted by severity (high → medium → info) then by confidence (descending)

#### C. Safety & Content Filters
1. **Dental-only guard**: Blocks non-dental questions with polite refusal in user's language
2. **Medication blocker**: Detects prescription requests via regex patterns; refuses to answer
3. **Post-filter**: Strips any medication names/dosages from LLM output before displaying
4. **AI disclaimer**: Reminds users that X-ray analysis is AI-assisted and needs dentist confirmation

#### D. Language Handling
- **Detection**: Counts Arabic Unicode characters (`[\u0600-\u06FF]`) to determine language
- **Greeting handling**: Recognizes 5 Arabic greetings + 5 English greetings + casual Arabic words; separates greeting from actual query
- **Smalltalk**: Detects "how are you" patterns; replies with random variants then redirects to dental topic
- **Response language**: Always matches the user's input language

#### E. Conversation Memory
- Maintains last **8 turns** of conversation history
- Builds LangChain message list: `SystemMessage` + recent `HumanMessage`/`AIMessage` pairs
- X-ray diagnosis context is injected into the prompt when available

---

## 2. Doctor Scheduling AI Agent

> **CODE LOCATION:** The agent module lives at `python_ai_gateway/doctor_agent/`
> (the unified gateway imports it and exposes it at `/ai/scheduling-agent/...`).
> The former copy at `Rag_Model/Rag_Model/doctor_agent/` was removed in Phase 5.
> The notes below describe the agent's design and tools — still accurate for
> the active code at its new location.

### What I Built
An AI agent that handles dental clinic scheduling through natural language conversations. It can find doctors, check availability, view profiles, and book appointments.

### Technologies Used

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Agent Framework | LangGraph (`create_react_agent`) | ReAct pattern: reasoning + tool calling |
| LLM | OpenAI GPT-4o-mini | Powers agent reasoning and responses |
| API Framework | FastAPI | Exposes REST endpoints |
| Database | PostgreSQL + SQLAlchemy 2.0 | Stores clinics, doctors, schedules, patients, appointments |
| ORM | SQLAlchemy (declarative, mapped columns) | Database models and queries |

### Agent Tools (5 Tools)

| Tool | What It Does |
|------|-------------|
| `find_doctors` | Search doctors by name or specialty; returns all if no query |
| `doctor_profile` | Get doctor biography, specialty, and weekly schedule with clinic details |
| `doctor_availability` | Get available/booked 30-minute slots for a doctor on a specific date |
| `patient_appointments` | Retrieve all booked appointments for a patient by phone number |
| `create_appointment` | Book a new appointment after confirming doctor, date, time, patient name, and phone |

### Agent Behavior Rules
1. **Tool-only answers**: Uses only data returned from tools; never invents information
2. **Missing info handling**: Asks user for exact missing fields before proceeding
3. **Bilingual**: Supports Arabic and English; matches user's language
4. **Booking confirmation**: Confirms all details (doctor + date + time + patient info) before creating appointment
5. **Success feedback**: Clearly states when a booking is stored successfully

### Backend Logic (`service.py`)

#### Key Functions:
- **Slot generation**: Creates 30-minute intervals from start to end time
- **Conflict detection**: Checks existing bookings before allowing new ones
- **Patient management**: Auto-creates patient record by phone; updates name if changed
- **Schedule rules**: Supports weekly schedules per doctor with off-day configuration
- **Validation layers**: Date format, time format, slot validity, uniqueness constraints

#### Database Models:
- `Clinic` — name, address, location URL
- `Doctor` — full name (unique), specialty, biography, active status
- `DoctorAvailabilityRule` — doctor + weekday + time range + slot duration + working flag
- `Patient` — full name, phone (unique)
- `Appointment` — doctor + clinic + patient + date + time + status

### API Endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /api/doctors` | List/search doctors |
| `GET /api/clinics` | List clinics |
| `GET /api/clinics/{id}/doctors` | Doctors at a clinic |
| `GET /api/doctors/{id}` | Doctor profile |
| `GET /api/doctors/{id}/availability` | Available slots for date |
| `POST /api/bookings` | Create booking |
| `GET /api/patients/by-phone/{phone}/bookings` | Patient history |
| `POST /api/doctors/{id}/schedule` | Update schedule |
| `POST /api/agent/chat` | Talk to the AI agent |

---

## 3. Knowledge Base Builder

### What I Built
A script that builds the ChromaDB vector database from dental documents stored on Google Drive.

### Technologies Used
- `GoogleDriveLoader` (LangChain Google Community) — loads documents from Drive folder
- `RecursiveCharacterTextSplitter` — splits documents into 1000-character chunks with 200 overlap
- `HuggingFaceEmbeddings` — multilingual MiniLM for vectorization
- `ChromaDB` — local persistent vector store

### Process
1. Authenticate with Google service account
2. Load all documents from Drive folder (`1ene8sLwYOnfPNckptUSNLdFKXM6J-0_5`)
3. Split into chunks
4. Embed in batches of 2000 (to manage memory)
5. Save to `./chroma_db`

---

## 4. Summary of My Work vs. Testing-Only Components

| Component | My Work? | Notes |
|-----------|----------|-------|
| RAG chatbot logic | ✅ Yes | Core AI: retrieval, generation, safety filters, bilingual handling |
| YOLO X-ray integration | ✅ Yes | Model loading, inference, result formatting, severity sorting |
| Doctor scheduling agent | ✅ Yes | LangGraph agent, 5 tools, booking logic, availability system |
| Knowledge base builder | ✅ Yes | Google Drive → ChromaDB pipeline |
| Gradio UI | ❌ No | Temporary test UI; real UI will be built by another friend |
| SQLite database (`dental_app.db`) | ❌ No | Built for testing only; not part of final work |
| FastAPI static frontend | ❌ No | Temporary demo for agent testing |

---

## 5. Key Dependencies Used

```
# AI / LLM
langchain, langchain-openai, langchain-community, langgraph, openai

# Embeddings & Vector DB
sentence-transformers, chromadb

# YOLO / Image
ultralytics, torch, torchvision, opencv-python, pillow, numpy

# API / Database (for agent)
fastapi, uvicorn, sqlalchemy>=2.0, psycopg[binary]

# Utilities
python-dotenv, google-auth, tqdm
```

