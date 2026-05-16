# Current Work Handoff

## Last delivered change
Treatment-plan endpoint redesigned from a static `condition → procedure`
lookup into a real severity-aware multi-session planner. The new endpoint
produces a clinical roadmap (sessions, phases, follow-ups, reasoning)
instead of a flat procedures list. Existing FE keeps working unchanged.

### What was added
- `python_ai_gateway/app.py` (section 4, lines 792-1758):
  - `TREATMENT_TEMPLATES` dict — per `(condition, severity)` multi-session blueprint with phase, priority, sessions[], follow-up.
  - `_ROUTINE_VISIT_ITEM` — fallback recall used when no findings flagged.
  - `_build_treatment_items`, `_build_session_timeline`, `_estimate_duration`, `_build_priority_order`, `_build_treatment_phases`, `_build_follow_up_list`, `_build_clinical_reasoning`.
  - Backward-compat shaping helpers `_build_legacy_ai_report`, `_build_legacy_daily_schedule`.
  - The endpoint `treatment_plan` (`app.py:1727-1758`) composes everything.
- `OdontoX/backend/src/modules/ai/ai.service.js:361-396` — new `getAiRunFindings` resolves bbox info from `reports.report_text.findings` so the `ai_run_id` path produces area-weighted severity.
- `OdontoX/backend/src/modules/ai/ai.controller.js:141-185` — `generateTreatmentPlanHandler` now calls `getAiRunFindings` instead of `getAiRunDetections`.
- `OdontoX/backend/src/modules/ai/providers/treatment-plan.mock.js` — mock provider updated to mirror the new response shape (so dev/local mode stays consistent).

### What was NOT changed
- Frontend code (`ChatAssistantPage.tsx`): unchanged. The new rich roadmap fields are additive — FE still reads `ai_report` / `daily_schedule`.
- DB schema, migrations: unchanged.
- Other AI providers, routes, env keys: unchanged.

### Response shape (new fields are additive)
Backward-compat: `ai_report` (with `procedures` now reading as an ordered list of session titles), `daily_schedule`, `clinical_report`.

New: `estimated_sessions`, `treatment_phases`, `session_plan[]` (per-session steps + reasoning + suggested_date + estimated_minutes), `estimated_duration`, `priority_order`, `follow_up_requirements`, `clinical_reasoning`.

See [[docs/flows/treatment_plan_flow.md]] for the architecture and worked example, [[docs/api/request_response_examples.md]] for the JSON envelope.

### Verification
9-case in-process FastAPI TestClient suite (run during the change):
- empty detections → 1-session routine recall
- severe Caries + Impacted → 6-session 5-week journey (Stabilization + Surgical)
- single moderate Caries → 1-session filling
- 3 moderate Caries (same condition) → 1 session, title annotated `(3 sites)`, scaled minutes
- mixed maintenance (Filling + Crown + Implant) → 3 sessions, all Maintenance
- mild Caries → 1-session preventive visit
- failing Root_Canal (severe) → 3-session re-treatment pathway
- ai_run_id legacy path (no bbox) → confidence-only severity, still produces full roadmap
- original smoke-test contract (`status: success`, `ai_report.detected_issue`) preserved

## Environment changes
- Gateway venv standardized at `E:\Project_Chatbot\.venv-gateway` (Python 3.13.2). It mirrors `E:\MLNN_Project_2025\venv` 1:1 (`pip freeze` diff empty).
- Removed: `Project_Chatbot/.venv`, `Project_Chatbot/Rag_Model/Rag_Model/.venv`, `…/venv`, `…/venv311`.
- `.vscode/settings.json` pins `python.defaultInterpreterPath` to `.venv-gateway` and sets `python.analysis.extraPaths` for `python_ai_gateway/` and `python_ai_gateway/doctor_agent/`.

## Run commands (three terminals)
```powershell
# Terminal 1 — Python AI Gateway (port 8001)
cd E:\Project_Chatbot
.\.venv-gateway\Scripts\Activate.ps1
python -m uvicorn python_ai_gateway.app:app --host 127.0.0.1 --port 8001 --reload

# Terminal 2 — Node/Express backend (port 5000)
cd E:\Project_Chatbot\OdontoX\backend
npm run dev

# Terminal 3 — React/Vite frontend (port 5173)
cd E:\Project_Chatbot\OdontoX\frontend
npm run dev
```

## Where to continue
If the new treatment-plan output needs richer UI:
- The FE can read `data.session_plan[]`, `data.clinical_reasoning`, `data.treatment_phases`, `data.follow_up_requirements`, etc. (all alongside the existing `ai_report` / `daily_schedule`).
- A dedicated treatment-plan viewer would render the session timeline with phase labels and reasoning tooltips.

If extending the planner to new conditions:
- Only edit `TREATMENT_TEMPLATES` in `python_ai_gateway/app.py`. Add a key `(condition, severity)` or `(condition, None)` for a severity wildcard. No other code references condition strings.
- Keep `treatment-plan.mock.js` consistent if you change the response shape.

If extending bbox enrichment:
- `getAiRunFindings` reads from `reports.report_text` JSON. If a new ingestion path writes runs without a matching report, plan severity will degrade to confidence-only — guard against this in the new ingest path or extend `getAiRunFindings` accordingly.

## Previous scheduling-chat handoff (still applicable)
The earlier scheduling-chat black-screen fix in `ChatAssistantPage.tsx` is still in effect:
- `extractSchedulingMarkers(...)` is the marker extractor.
- `SchedulePickerCard` receives the full `picker` prop.
- `useMemo` is imported.

## Latest known state
- Gateway, backend, frontend all boot in isolation; gateway `/health` reports `rag_status: ready` and `scheduling_status: ready` in `.venv-gateway`.
- The dev server must be restarted to pick up gateway/backend code changes (`--reload` does it for the gateway, `npm run dev` does it for the backend via nodemon).
