# Authentication

## What
JWT Bearer auth with role checks and phone-completion gate for selected routes.

## Why
Protects multi-role API surface and enforces profile completion before critical actions.

## How
- Login/register endpoints: `/api/auth/*` (`/backend/src/modules/auth/auth.routes.js:13-21`).
- Token signed using `JWT_SECRET` (`/backend/src/utils/token.js:3-5`).
- Token verified in `authMiddleware` (`/backend/src/middlewares/auth.middleware.js:4-24`).
- Role checks via `roleMiddleware` (`/backend/src/middlewares/role.middleware.js:3-14`).
- Phone gate via `requirePhoneMiddleware` (`/backend/src/middlewares/require-phone.middleware.js:5-47`).
- Google OAuth endpoint: `/api/auth/google` (`/backend/src/routes/oauth.routes.js:7`).

## Request Contract
`Authorization: Bearer <jwt>` required on protected endpoints.

## Risks
- Malformed Authorization headers rely on exception path in middleware.
- JWT expiry is not explicitly embedded unless signing payload includes it; `JWT_EXPIRES_IN` is present in `.env.example` but not used in current token signer.

## Related
[[docs/api/endpoints.md]], [[docs/flows/authentication_flow.md]]
