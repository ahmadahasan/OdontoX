# Architecture Decisions

## 1) Modular Express route composition
- **What:** All modules mounted through `/api` central router.
- **Why:** clear module ownership.
- **Evidence:** `/backend/src/routes/index.js`, `/backend/src/app.js:24`.

## 2) Provider pattern with feature flags for AI
- **What:** backend providers choose Python integration or local mock.
- **Why:** enables progressive rollout and local development resilience.
- **Evidence:** `/backend/src/modules/ai/providers/*.provider.js`.

## 3) Annotated image path in report payload
- **What:** report payload stores `artifacts.annotated_image_path`.
- **Why:** allows file serving via reports endpoint without static public mount.
- **Evidence:** `ai.service.js:139-141`, `report.service.js:123-141`.

## 4) Internal booking callback security
- **What:** internal endpoint requires shared secret + HMAC booking grant.
- **Why:** prevent arbitrary agent-side booking writes.
- **Evidence:** `internal.controller.js:19-35`, `utils/hmac-token.js:3-68`.

## 5) Phone-completion gate on many role routes
- **What:** `requirePhoneMiddleware` blocks incomplete profiles.
- **Why:** enforce minimum identity/contact readiness.
- **Evidence:** `routes/index.js:48-64`, `require-phone.middleware.js:39-46`.

## 6) Template-based, multi-session treatment planner
- **What:** Treatment-plan generation is driven by `TREATMENT_TEMPLATES` (`python_ai_gateway/app.py:1012-1351`), a dict keyed by `(canonical_condition, severity_label)`. Each entry is a self-contained mini-plan (phase, priority, sessions[], follow_up[]). A pipeline of helpers assembles those into one ordered timeline at request time. Severity `None` is a wildcard match used for findings whose plan does not change by severity (existing fillings/crowns/bridges/implants).
- **Why:** The previous `condition → procedure` lookup could not express dental reality (root canals span multiple weeks, surgical extractions need a post-op review, existing restorations only need surveillance). A template-per-pathway design lets dentists tweak ONE place to evolve the planner.
- **Evidence:** `app.py:792-1758`, `docs/flows/treatment_plan_flow.md`.

## 7) Bbox enrichment via report findings (treatment-plan path)
- **What:** When the treatment-plan endpoint is called with `ai_run_id`, the backend resolves detections via `getAiRunFindings` (`ai.service.js:361-396`) — which parses `reports.report_text.findings` to recover bbox `x,y,w,h` and segmentation `points`. Falls back to bare `getAiRunDetections` if no matching report exists.
- **Why:** The MySQL `detections` table only stores `condition_name + confidence`. Without bbox info the planner can only do confidence-only severity. Pulling from the report keeps the schema unchanged while still giving area-weighted severity.
- **Evidence:** `ai.service.js:361-396`, `ai.controller.js:141-185`.

## 8) Standardized gateway venv at project root
- **What:** Single gateway venv `E:\Project_Chatbot\.venv-gateway`, kept in lockstep with `E:\MLNN_Project_2025\venv` (the previous external venv). `.vscode/settings.json` pins the interpreter so VS Code / Cursor / Windsurf all resolve imports correctly.
- **Why:** Prior to this, four different venvs existed at various paths (`.venv`, `Rag_Model/Rag_Model/.venv`, `…/venv`, `…/venv311`), only one of which had the full RAG stack. New contributors picked the wrong one and chased "library not installed" red herrings.
- **Evidence:** `.vscode/settings.json`, `python_ai_gateway/requirements.txt`.

## Needs Verification
- Long-term authoritative ownership between PG scheduling model vs MySQL read-through strategy.
