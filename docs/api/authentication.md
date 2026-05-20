# Authentication

## What
JWT Bearer auth with role-scoped login endpoints, role checks, and phone-completion gate for selected routes.

## Why
Protects multi-role API surface, prevents cross-portal authentication, and enforces profile completion before critical actions.

## How
- Patient registration endpoint: `POST /api/auth/register`.
- Role-scoped login endpoints:
  - `POST /api/auth/patient/login` accepts patient accounts only.
  - `POST /api/auth/dentist/login` accepts dentist accounts only.
  - `POST /api/auth/admin/login` accepts admin accounts only.
- Legacy shared login endpoint: `POST /api/auth/login` is deprecated and must reject all portal logins.
- Token signed using `JWT_SECRET` (`/backend/src/utils/token.js:3-5`).
- Token verified in `authMiddleware` (`/backend/src/middlewares/auth.middleware.js:4-24`).
- Role checks via `roleMiddleware` (`/backend/src/middlewares/role.middleware.js:3-14`).
- Phone gate via `requirePhoneMiddleware` (`/backend/src/middlewares/require-phone.middleware.js:5-47`).
- Google Identity Services endpoint: `POST /api/auth/google` (`/backend/src/routes/oauth.routes.js:7`). This is a JSON ID-token verification endpoint, not an OAuth redirect callback.

## Role-Scoped Authentication Rules
- Shared portal login endpoints are forbidden. They allow a valid account from one portal to receive a token through another portal before frontend checks run.
- Portal separation must be enforced in the backend before JWT issuance.
- Login handlers must validate credentials and the expected role server-side.
- Frontend role checks are only UX guards; they are not a security boundary.
- JWTs are expected to include the existing role claim: `{ id, email, role }` for password login and `{ user_id, role }` for Google login. Do not change token shape without a migration plan.
- Existing middleware compatibility depends on `authMiddleware` normalizing `id` / `user_id` and `roleMiddleware` accepting the `role` claim or resolving it from MySQL.
- Google auth is patient-only. Existing dentist/admin accounts must not be authenticated through `/api/auth/google`.
- The public patient login/signup pages may use Google auth. Dentist and admin portals must use their password login endpoints unless a separate server-side scoped provider is designed.

## Frontend Session Cleanup Contract
- Backend JWT behavior, token payloads, auth middleware, and role-scoped login endpoints are unchanged.
- Frontend storage remains role-scoped for patient, dentist, and admin sessions.
- Dentist/admin protected layouts must validate the stored session with `GET /api/profile` before rendering protected UI. Invalid, expired, wrong-role, or stale sessions are cleared and redirected.
- Dentist/admin logout must clear the current role-scoped session and may clear legacy `odontox_token` / `odontox_user` only when those legacy values match the same dentist/admin session.
- Patient protected routes should guard synchronously before protected page render. If initial patient bootstrap receives `401` or `403`, patient auth is cleared and the browser is redirected to `/login-form`.
- Remaining manual QA is browser-level expired/wrong-role `localStorage` token testing; no backend auth migration is required.

## Google Identity Services Contract
- Frontend loads `https://accounts.google.com/gsi/client` and renders the official GIS button via `google.accounts.id.renderButton(...)` (`frontend/app/lib/googleAuth.ts`).
- Browser receives a Google ID token from GIS and posts `{"id_token":"..."}` to `POST /api/auth/google`.
- Backend verifies the ID-token audience with `GOOGLE_CLIENT_ID` using `google-auth-library`.
- New Google users are created as `patient` accounts only.
- Existing non-patient accounts matched by Google subject or email are rejected with a patient-only auth error.
- Google Cloud Console requires Authorized JavaScript Origins for the frontend origin. Redirect URIs are not used by this implementation.

## Request Contract
`Authorization: Bearer <jwt>` required on protected endpoints.

## Risks
- Malformed Authorization headers rely on exception path in middleware.
- Any new auth entry point must be role-scoped before issuing tokens.
- Google auth requires `VITE_GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_ID` to contain the same OAuth Web Client ID.
- Some patient-facing routes use `authMiddleware` and ownership checks rather than a blanket `roleMiddleware("patient")`; review carefully before changing because some shared domain endpoints may intentionally allow dentist/admin reads.

## Related
[[docs/api/endpoints.md]], [[docs/flows/authentication_flow.md]]
