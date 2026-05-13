# Authentication Flow

## What
JWT-based login/register flow plus optional Google OAuth.

## Flow
1. User posts to `/api/auth/login` or `/api/auth/register`.
2. Backend validates payload via Joi (`auth.controller.js:16-20,48-52`).
3. Password path: bcrypt compare/hash (`auth.service.js:69,202-205`; `utils/hash.js`).
4. Token issuance: `generateToken` (`utils/token.js:3-5`).
5. Frontend stores token/user in localStorage (`frontend/app/lib/auth.ts:17-37`).
6. Protected requests include `Authorization: Bearer ...`.
7. Middleware verifies token (`middlewares/auth.middleware.js:14-24`) and injects `req.user`.
8. Some routes enforce phone completion (`require-phone.middleware.js:39-46`).

## Google Variant
- Frontend obtains Google credential and calls `/api/auth/google` (`googleAuth.ts:100-121`).
- Backend verifies ID token with `google-auth-library` (`google-auth.service.js:33-42`) and returns JWT.

## Risks
- JWT expiry handling is not explicitly configured in `generateToken` (no `expiresIn` option in signer).

See [[docs/api/authentication.md]].
