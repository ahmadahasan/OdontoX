# Architecture Decisions

## 1) Modular Express route composition
- **What:** All modules mounted through `/api` central router.
- **Why:** clear module ownership.
- **Evidence:** `/backend/src/routes/index.js`, `/backend/src/app.js:24`.

## 2) Provider pattern with feature flags for AI
- **What:** backend providers choose Python integration or local mock.
- **Why:** enables progressive rollout and local development resilience.
- **Evidence:** `/backend/src/modules/ai/providers/*.provider.js`.

## 3) Annotated image path in report payload
- **What:** report payload stores `artifacts.annotated_image_path`.
- **Why:** allows file serving via reports endpoint without static public mount.
- **Evidence:** `ai.service.js:139-141`, `report.service.js:123-141`.

## 4) Internal booking callback security
- **What:** internal endpoint requires shared secret + HMAC booking grant.
- **Why:** prevent arbitrary agent-side booking writes.
- **Evidence:** `internal.controller.js:19-35`, `utils/hmac-token.js:3-68`.

## 5) Phone-completion gate on many role routes
- **What:** `requirePhoneMiddleware` blocks incomplete profiles.
- **Why:** enforce minimum identity/contact readiness.
- **Evidence:** `routes/index.js:48-64`, `require-phone.middleware.js:39-46`.

## Needs Verification
- Long-term authoritative ownership between PG scheduling model vs MySQL read-through strategy.
