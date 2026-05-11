# Backup Required Files

> **Generated:** 2026-05-12
> **Purpose:** Complete inventory of files required for full project restoration
> **Total estimated size (excluding node_modules, .venv, weights):** ~50 MB
> **Total estimated size (including model weights):** ~500 MB

---

## 1. OdontoX Backend (Node.js/Express)

**Path:** `OdontoX/backend/`

| Path | Type | Purpose |
|------|------|---------|
| `package.json` | Config | Dependencies and scripts |
| `package-lock.json` | Config | Locked dependency versions (deterministic installs) |
| `.env.example` | Template | Environment variable reference |
| `.gitignore` | Config | Git exclusion rules |
| `src/` | Directory | **ALL source code** |
| `src/app.js` | Source | Express app setup |
| `src/server.js` | Source | Server entry point with crash handlers |
| `src/config/` | Source | Database, CORS, env, multer configs |
| `src/modules/` | Source | All feature modules (auth, ai, booking, internal, etc.) |
| `src/services/` | Source | Business logic services |
| `src/controllers/` | Source | Route controllers |
| `src/routes/` | Source | Route definitions |
| `src/middlewares/` | Source | Express middleware |
| `src/utils/` | Source | Utility functions (ApiError, asyncHandler, hmac-token) |
| `src/integration/` | Source | Python AI client |
| `src/docs/` | Source | API documentation config |
| `tests/smoke.js` | Test | Backend smoke test |
| `tests/integration/` | Test | Integration tests |
| `tests/unit/` | Test | Unit tests |

---

## 2. OdontoX Frontend (React/Vite)

**Path:** `OdontoX/frontend/`

| Path | Type | Purpose |
|------|------|---------|
| `package.json` | Config | Dependencies and scripts |
| `package-lock.json` | Config | Locked dependency versions |
| `.env.example` | Template | Environment variable reference |
| `tsconfig.json` | Config | TypeScript configuration |
| `vite.config.ts` | Config | Vite build configuration |
| `index.html` | Source | HTML entry point |
| `main.tsx` | Source | React root entry |
| `app/` | Directory | **ALL application source** |
| `app/components/` | Source | All React components (UI, pages, widgets) |
| `app/components/ui/` | Source | shadcn/ui library components |
| `imports/` | Source | Figma-generated components |
| `lib/` | Source | API client, utilities |
| `styles/` | Source | CSS/Tailwind/theme files |
| `admin/` | Source | Admin panel |
| `dentist/` | Source | Dentist dashboard |
| `user/` | Source | User dashboard |
| `public/` | Static | Public assets (if any) |

---

## 3. OdontoX Database Schema

**Path:** `OdontoX/`

| Path | Type | Purpose |
|------|------|---------|
| `database_scheme.sql` | Schema | **PRIMARY** — MySQL database schema definition |
| `odontoxtest1.sql` | Data | Test/seed data dump |
| `odontoxtest7.sql` | Data | Test/seed data dump (latest) |

---

## 4. Python AI Gateway (FastAPI)

**Path:** `python_ai_gateway/`

| Path | Type | Purpose |
|------|------|---------|
| `app.py` | Source | Main FastAPI application (all endpoints) |
| `requirements.txt` | Config | Python dependencies |
| `.env.example` | Template | Environment variable reference |
| `smoke_test.py` | Test | Gateway smoke tests |
| `DEPLOYMENT.md` | Docs | Deployment instructions |
| `README.md` | Docs | Service documentation |
| `__init__.py` | Source | Package init |
| `doctor_agent/` | Directory | **ALL agent source code** |
| `doctor_agent/__init__.py` | Source | Package init |
| `doctor_agent/agent.py` | Source | LangGraph ReAct agent |
| `doctor_agent/config.py` | Source | Configuration |
| `doctor_agent/db.py` | Source | PostgreSQL session factory |
| `doctor_agent/main.py` | Source | Agent FastAPI sub-app |
| `doctor_agent/models.py` | Source | SQLAlchemy ORM models |
| `doctor_agent/mysql_read.py` | Source | MySQL read-through layer |
| `doctor_agent/scheduler.py` | Source | Slot generation |
| `doctor_agent/schemas.py` | Source | Pydantic schemas |
| `doctor_agent/service.py` | Source | Booking business logic |
| `doctor_agent/seed_demo_data.py` | Source | Demo data seeder |
| `doctor_agent/.env.example` | Template | Agent environment template |
| `doctor_agent/static/` | Static | Standalone test UI |

---

## 5. RAG Model / Chatbot

**Path:** `Rag_Model/Rag_Model/`

| Path | Type | Purpose |
|------|------|---------|
| `chatbot_app.py` | Source | RAG chatbot application logic |
| `build_database.py` | Source | ChromaDB builder from Google Drive |
| `rag_console.py` | Source | Console-based RAG testing |
| `requirements.txt` | Config | Python dependencies |
| `.env.example` | Template | Environment variable reference |
| `README.md` | Docs | Chatbot documentation |
| `MY_WORK_NOTES.md` | Docs | Development notes |
| `chroma_db/` | Data | **ChromaDB vector database** (pre-built embeddings) |
| `models/best.pt` | Model | YOLO dental X-ray detection weights (~152 MB) |
| `dentistry_dataset_classified_cleaned_done.json` | Data | Training/reference dataset |
| `service_account.json` | Config | Google Cloud service account (for Drive access) |

---

## 6. Model Weights (Large Binary Files)

| Path | Size | Purpose |
|------|------|---------|
| `Rag_Model/Rag_Model/models/best.pt` | ~152 MB | Primary YOLO model weights |
| `weights/weights/best.pt` | ~152 MB | Backup copy of weights |
| `weights/weights/last.pt` | ~153 MB | Last training checkpoint |

**Note:** Only ONE copy of `best.pt` is strictly required. The Python gateway auto-discovers from multiple paths.

---

## 7. Recommendation System (YOLO Training)

**Path:** `recomendation-system/`

| Path | Type | Purpose |
|------|------|---------|
| `requirements.txt` | Config | Training dependencies |
| `train_seg_focal.ipynb` | Source | YOLO training notebook |
| `dental_data.yaml` | Config | YOLO dataset configuration |

---

## 8. Root Configuration Files

**Path:** `E:\Project_Chatbot\`

| Path | Type | Purpose |
|------|------|---------|
| `.gitignore` | Config | Repository-wide exclusion rules |
| `.claudeignore` | Config | Claude Code exclusion rules |
| `args.yaml` | Config | YOLO training arguments |
| `PROJECT_RULES.md` | Config | Project conventions |

---

## 9. Project Documentation (Root)

**Path:** `E:\Project_Chatbot\`

| File | Purpose |
|------|---------|
| `README.md` | Main project documentation |
| `FINAL_SYSTEM_STATUS.md` | Current system status |
| `FINAL_KNOWN_ISSUES.md` | Known issues tracker |
| `PRODUCTION_READINESS_REPORT.md` | Production readiness assessment |
| `DEPLOYMENT_CHECKLIST.md` | Deployment steps |
| `FINAL_IMPLEMENTATION_ROADMAP.md` | Implementation roadmap |
| `SAFE_PHASE_ORDER.md` | Phase execution order |
| `PHASE_COMPLETION_REPORT.md` | Latest phase report |
| `SAFE_INTEGRATION_PLAN.md` | Integration plan |
| `CRITICAL_RISKS.md` | Risk assessment |
| `ARCHITECTURE_IMPROVEMENTS.md` | Architecture notes |
| `ARCHITECTURE_VALIDATION.md` | Architecture validation |
| `IMPLEMENTATION_SAFETY_REPORT.md` | Safety analysis |
| `IMPLEMENTATION_READINESS.md` | Readiness assessment |
| `INTEGRATION_STATUS.md` | Integration status |
| `FINAL_CONSISTENCY_REPORT.md` | Consistency analysis |
| `FINAL_ENGINEERING_VERDICT.md` | Engineering verdict |
| `PHASE_REPORT.md` | Phase status overview |
| `PHASE_0_READINESS_FOR_PHASE_1.md` | Phase 0 readiness |
| `PHASE_0_VERIFICATION_REPORT.md` | Phase 0 verification |
| `PHASE_0_REMAINING_ISSUES.md` | Phase 0 issues |
| `BACKUP_REQUIRED_FILES.md` | This file |
| `BACKUP_EXCLUDED_FILES.md` | Exclusion list |
| `RECOVERY_GUIDE.md` | Recovery guide |
| `SAFE_RESTORE_PROCEDURE.md` | Restore procedure |

---

## 10. Integration Bridge

**Path:** `integration_bridge/`

| Path | Type | Purpose |
|------|------|---------|
| `INTEGRATION_START.md` | Docs | Integration planning notes |

---

## 11. Backup Priority Classification

### TIER 1 — Must backup (loss = total project loss)

- `OdontoX/backend/src/` — all backend source code
- `OdontoX/frontend/app/` + `imports/` + `lib/` + `styles/` — all frontend source
- `python_ai_gateway/*.py` + `doctor_agent/` — all AI gateway source
- `Rag_Model/Rag_Model/chatbot_app.py` + `build_database.py` — RAG source
- `OdontoX/database_scheme.sql` — database schema
- All `package.json` / `package-lock.json` / `requirements.txt` — dependency locks
- All `.env.example` files — environment templates

### TIER 2 — Should backup (loss = hours of rework)

- `Rag_Model/Rag_Model/chroma_db/` — pre-built vector database (rebuildable but slow)
- `Rag_Model/Rag_Model/models/best.pt` — trained YOLO weights (retrainable but expensive)
- All root `.md` documentation — audit trail and planning
- `OdontoX/odontoxtest7.sql` — test data
- `Rag_Model/Rag_Model/service_account.json` — Google Cloud credentials

### TIER 3 — Nice to have (loss = minor inconvenience)

- `recomendation-system/` — training notebook (can be recreated)
- `integration_bridge/` — planning notes only
- `weights/` — duplicate model weights
- Session/history markdown files
