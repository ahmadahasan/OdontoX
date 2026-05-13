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
| Dentist data orchestration | `OdontoX/frontend/dentist/app/services/mockApi.ts` |
| Admin API adapter | `OdontoX/frontend/admin/app/services/adminApi.ts` |

## Dependencies
- Env: `VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID`.
- React Router 7.

## Risks
- Double `/api` prefix bug from backend-returned API-prefixed URLs.
- SSE path uses manual fetch handling; errors fall back to non-streaming API call.

## Related
[[docs/frontend/module_map.md]], [[docs/flows/rag_chat_flow.md]], [[docs/api/authentication.md]]
