# Resolved Issues

## Repository-reported (historical)
| Issue | Reported Resolution | Source |
|---|---|---|
| OpenAI key exposure | key rotated / env handling tightened | `/FINAL_KNOWN_ISSUES.md:10-13` |
| weak `JWT_SECRET` | replaced with strong random secret | `/FINAL_KNOWN_ISSUES.md:14-17` |
| missing unhandled rejection handlers | handlers added to backend server | `/FINAL_KNOWN_ISSUES.md:18-21`, `/OdontoX/backend/src/server.js:8-16` |
| weak internal auth token / HMAC secret | stronger secrets reported | `/FINAL_KNOWN_ISSUES.md:26-29` |
| timing-safe internal auth compare | reported fixed in node/python | `/FINAL_KNOWN_ISSUES.md:30-33` |

## Resolved in this branch
| Issue | Resolution | Source |
|---|---|---|
| Treatment-plan returned a flat static lookup ("Composite Filling" only), not a real roadmap | Replaced with template-based, severity-aware multi-session planner producing `session_plan[]`, `estimated_sessions`, `treatment_phases`, `priority_order`, `follow_up_requirements`, `clinical_reasoning`. Backward-compat fields (`ai_report`, `daily_schedule`, `clinical_report`) preserved | `python_ai_gateway/app.py:792-1758`, `docs/flows/treatment_plan_flow.md` |
| Treatment-plan severity always confidence-only on the `ai_run_id` path (MySQL `detections` lacks bbox) | New `getAiRunFindings` parses `reports.report_text.findings` to recover bbox `x,y,w,h` + `points`, enabling area-weighted severity | `ai.service.js:361-396`, `ai.controller.js:141-185` |
| `recomendation-system/recommendation.py` + `add.py` were standalone Flask scripts on port 5000 (conflicted with Node backend) | Their logic is integrated into the FastAPI gateway. Severity scoring + clinical-report port from `recommendation.py`; per-condition base lookup from `add.py`. The Flask scripts are kept as references but not run | `python_ai_gateway/app.py:863-987, 1012-1351` |
| Four overlapping Python venvs (only one had the full RAG stack); IDE often pointed at the wrong one and reported "library not installed" everywhere | Standardized on `E:\Project_Chatbot\.venv-gateway` (1:1 mirror of `E:\MLNN_Project_2025\venv`). Deleted `.venv`, `Rag_Model/Rag_Model/{.venv,venv,venv311}`. Pinned interpreter via `.vscode/settings.json` | `.vscode/settings.json`, `python_ai_gateway/requirements.txt` |
| Scheduling-chat black-screen crash in `ChatAssistantPage.tsx` (stale marker extractor, missing `useMemo`, broken picker prop) | `extractSchedulingMarkers(...)` is the marker extractor; `SchedulePickerCard` receives full `picker` prop; `useMemo` imported | `OdontoX/frontend/app/components/ChatAssistantPage.tsx`, see also `docs/agents/current_work_handoff.md` |

## Notes
- The "Repository-reported" rows are summaries from older root-level reports; verify against the live env before relying on them.
- The "Resolved in this branch" rows are changes whose evidence is in the live code on `main` and is also linked from `docs/CURRENT_STATE.md`.
