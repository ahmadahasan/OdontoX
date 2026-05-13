# Frontend Module Map

## What
Frontend feature modules for public, dentist, and admin views.

| Area | Entry | Service Layer |
|---|---|---|
| Public/patient | `/frontend/app/App.tsx` | `/frontend/app/lib/api.ts`, `/frontend/app/lib/auth.ts` |
| Dentist | `/frontend/dentist/app/App.tsx` | `/frontend/dentist/app/services/mockApi.ts` |
| Admin | `/frontend/admin/app/App.tsx` | `/frontend/admin/app/services/adminApi.ts` |

## Why
Helps onboarding and safe UI changes without crossing role boundaries.

## How
- Role shell routing in `main.tsx` (`/admin/*`, `/dentist/*`, `/*`).
- Shared auth token and user object in localStorage keys `odontox_token`, `odontox_user`.

## Risks
- Cross-role navigation assumptions can leak users into wrong shell if role checks are bypassed.

See [[docs/architecture/frontend_architecture.md]].
