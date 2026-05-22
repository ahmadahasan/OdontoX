# Frontend Architecture

## What
Single Vite project with three route shells:
- Public/patient app under `/*`
- Admin app under `/admin/*`
- Dentist app under `/dentist/*`

Entry: `OdontoX/frontend/main.tsx:16-18`.

## Why
One build artifact with segmented route spaces and shared auth/API utilities.

## How
- Shared HTTP utility: `apiRequest` + `toApiUrl` (`OdontoX/frontend/app/lib/api.ts:21-54`).
- Shared localStorage auth state: `OdontoX/frontend/app/lib/auth.ts:13-42`.
- Public patient UI routes: `OdontoX/frontend/app/App.tsx:15-27`.
- Admin UI routes: `OdontoX/frontend/admin/app/App.tsx:15-25`.
- Dentist UI routes: `OdontoX/frontend/dentist/app/App.tsx:17-29`.

## Key Feature Modules
| Feature | File |
|---|---|
| Chat + SSE + xray analysis panel | `OdontoX/frontend/app/components/ChatAssistantPage.tsx` |
| Profile update + picture upload | `OdontoX/frontend/app/components/ProfilePage.tsx` |
| Completed appointment ratings + doctor/clinic read badges | `OdontoX/frontend/app/components/UserAppointmentsPage.tsx` |
| Dentist data orchestration | `OdontoX/frontend/dentist/app/services/mockApi.ts` |
| Admin API adapter | `OdontoX/frontend/admin/app/services/adminApi.ts` |
| Admin Google Places location fields | `OdontoX/frontend/admin/app/components/LocationFields.tsx` |

## Dependencies
- Env: `VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_GOOGLE_MAPS_API_KEY`.
- React Router 7.

## Phase 2 Ratings And Location UI
- Completed patient appointment cards show separate doctor and clinic rating controls and use the Phase 1 rating upsert APIs. Non-completed appointments keep rating actions disabled with an explanatory state.
- The same cards render doctor and clinic aggregate rating lines from `/api/dentists` and `/api/clinics`, including no-rating and no-location fallbacks.
- Active admin clinic management is `DevClinicsPage` at `/admin/clinics`; its inline create/edit flow reuses location fields and shows saved location/rating context where available.
- Active admin dentist management is `DevUsersPage` at `/admin/users`; dentist create/edit includes clinic assignment, license, specialization, bio, status, and location rules.
- Admin clinic create, doctor create, clinic detail edit, and doctor detail edit reuse one location field group. Google Places selection fills address, coordinates, and place ID; manual field edits and coordinate validation remain available before save.
- Dentists assigned to a clinic show inherited clinic location in the active admin UI and do not edit custom dentist coordinates. Dentists with clinic `none` show editable custom doctor location fields.
- Google Places integration has a legacy Places Autocomplete fallback and manual fields stay visible when the Google Maps key or Places runtime is unavailable.

## Risks
- Double `/api` prefix bug from backend-returned API-prefixed URLs.
- SSE path uses manual fetch handling; errors fall back to non-streaming API call.

## Related
[[docs/frontend/module_map.md]], [[docs/flows/rag_chat_flow.md]], [[docs/api/authentication.md]]
