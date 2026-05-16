# Backend Module Map

## What
Backend modules and responsibilities.

| Module | Responsibility | Key Files |
|---|---|---|
| auth | register/login/me + admin doctor registration | `/src/modules/auth/*` |
| users | profile, password, privacy, profile picture | `/src/modules/users/*` |
| chats | AI chat sessions/messages/xray analyze dispatch | `/src/modules/chats/*` |
| ai | AI run/result/treatment-plan/stream/scheduling endpoints | `/src/modules/ai/*` |
| xrays | xray upload/list/file/result/delete | `/src/modules/xrays/*` |
| reports | report retrieval + annotated image + PDF export | `/src/modules/reports/*` |
| dentist-workspace | dentist dashboard/patient/appointments/review queue APIs | `/src/modules/dentist-workspace/*` |
| support | public assistant + support ticketing | `/src/modules/support/*` |
| internal | internal AI booking callback endpoint | `/src/modules/internal/*` |

## AI Module Details (`/src/modules/ai/`)
| Helper | File / Line | Used by |
|---|---|---|
| `getAiRunById` | `ai.service.js:302-325` | Ownership check across run-scoped helpers |
| `getAiRunDetections` | `ai.service.js:327-347` | Returns `{condition_name, confidence}` rows from MySQL `detections` |
| `getAiRunFindings` *(new)* | `ai.service.js:361-396` | Treatment-plan path: returns the richer report findings (incl. bbox `x,y,w,h` + segmentation `points`) by parsing `reports.report_text` and matching `payload.ai_run_id`. Falls back to `getAiRunDetections` if no matching report exists |
| `runAnalysisPipeline` | `ai.service.js:237-300` | Image upload → YOLO → persist run/detections → write report → annotated SVG |
| `getLatestResultForXray` | `ai.service.js:406-444` | Latest run + detections + report for a given xray |
| `generateTreatmentPlanHandler` | `ai.controller.js:141-185` | POST `/api/ai/treatment-plan` — calls `getAiRunFindings` when `ai_run_id` is given, else uses inline `detections`. Hands off to the Python gateway via `treatment-plan.provider.js`. |

## Why
Use this map for ownership and change impact analysis.

## Dependencies
- Central mount map: `/src/routes/index.js:37-66`.
- Access control: `/src/services/access-control.service.js`.

## Risks
- Routes mounted at both root and nested paths increase collision risk if naming is not careful.
- `getAiRunFindings` depends on the `reports.report_text` JSON containing `ai_run_id` + `findings[]` (always true for runs created by `runAnalysisPipeline`, but legacy/manual imports may not match — degrades to `getAiRunDetections`).

See [[docs/api/endpoints.md]], [[docs/flows/treatment_plan_flow.md]].
