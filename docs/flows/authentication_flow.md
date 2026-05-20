# Authentication Flow

## What
JWT-based patient registration, role-scoped password login, and patient-only Google Identity Services login.

## Flow
1. Patient registration posts to `/api/auth/register`.
2. Portal login posts to a role-scoped endpoint:
   - Patient: `/api/auth/patient/login`
   - Dentist: `/api/auth/dentist/login`
   - Admin: `/api/auth/admin/login`
3. The legacy shared endpoint `/api/auth/login` is deprecated and rejects portal login attempts.
4. Backend validates payload via Joi (`auth.controller.js`).
5. Password path: bcrypt compare/hash (`auth.service.js`; `utils/hash.js`).
6. Backend validates the account role against the portal before token issuance.
7. Token issuance: `generateToken` (`utils/token.js`).
8. Frontend stores token/user in portal-specific localStorage helpers.
9. Protected requests include `Authorization: Bearer ...`.
10. Middleware verifies token (`middlewares/auth.middleware.js`) and injects `req.user`.
11. Some routes enforce phone completion (`require-phone.middleware.js`).

## Frontend Session Guarding
- Patient, dentist, and admin storage remain role-scoped; role separation is unchanged.
- Dentist and admin protected layouts validate stored sessions with `GET /api/profile` before rendering the protected shell.
- If dentist/admin session validation returns invalid, expired, wrong-role, or stale state, the frontend clears that portal session and redirects to the matching login page.
- Dentist and admin logout clear their role-scoped session and also clear matching legacy `odontox_token` / `odontox_user` entries when those legacy entries belong to the same session. They do not clear unrelated role-scoped sessions.
- Patient protected routes use a synchronous guard before rendering protected pages, so protected patient pages do not render while no patient session is present.
- Patient initial-load `401` / `403` responses clear patient auth and redirect to `/login-form`.
- These changes are frontend session cleanup/guarding changes only. Backend JWT issuance, token payload shape, middleware verification, and role-scoped login endpoints were not changed.
- Remaining manual QA: seed expired or wrong-role tokens in browser `localStorage` and verify patient, dentist, and admin redirects.

## Password Login Diagram
```text
[Patient portal]  -> POST /api/auth/patient/login  -> role must be patient  -> JWT
[Dentist portal]  -> POST /api/auth/dentist/login  -> role must be dentist  -> JWT
[Admin portal]    -> POST /api/auth/admin/login    -> role must be admin    -> JWT

POST /api/auth/login -> deprecated -> 410, no JWT
```

Wrong-role credentials are rejected by the backend before token issuance. Frontend role checks may still exist for UX, but they are not the security boundary.

## Google Variant
```text
[Patient login/signup page]
   loads https://accounts.google.com/gsi/client
   renders google.accounts.id.renderButton(...)
   receives Google ID token
   POST /api/auth/google { "id_token": "..." }
   backend verifies GOOGLE_CLIENT_ID audience
   backend creates/authenticates patient only
```

- This is Google Identity Services, not Passport.js and not an OAuth redirect flow.
- `/api/auth/google` is a JSON endpoint mounted through the main Express app at `/api`.
- Backend verifies ID tokens with `google-auth-library`.
- New Google accounts are created as patients.
- Existing dentist/admin accounts matched by Google subject or email are rejected to prevent patient-portal bypass.
- Google Cloud Console needs frontend Authorized JavaScript Origins only; no Authorized Redirect URI is required for the current implementation.

## Risks
- JWT expiry is configured by `JWT_EXPIRES_IN` with a default of `7d` in `utils/token.js`.
- Frontend role checks are not a security boundary. Backend login endpoints must remain role-scoped.
- If a new social provider is added, it must be role-scoped server-side before issuing JWTs.

See [[docs/api/authentication.md]].
