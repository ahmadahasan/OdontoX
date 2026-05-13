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

## Why
Use this map for ownership and change impact analysis.

## Dependencies
- Central mount map: `/src/routes/index.js:37-66`.
- Access control: `/src/services/access-control.service.js`.

## Risks
- Routes mounted at both root and nested paths increase collision risk if naming is not careful.

See [[docs/api/endpoints.md]].
