# Backend Architecture

## What
Express backend with modular route/controller/service design and mixed Sequelize + raw SQL persistence.

## Why
Allows feature modules to evolve independently while keeping central API mount and shared middleware.

## How
- Server bootstrap and DB auth: `OdontoX/backend/src/server.js:18-32`.
- API root mount `/api`: `OdontoX/backend/src/app.js:24`.
- Global router composition: `OdontoX/backend/src/routes/index.js:37-66`.
- Error middleware: `OdontoX/backend/src/middlewares/error.middleware.js:1-9`.

## Core Module Groups
- Auth/users/profile: `/src/modules/auth`, `/src/modules/users`, `/src/routes/oauth.routes.js`
- Chat and AI: `/src/modules/chats`, `/src/modules/ai`
- Xray/reports/reviews/referrals: `/src/modules/xrays`, `/src/modules/reports`, `/src/modules/reviews`, `/src/modules/referrals`
- Appointment/scheduling/clinic workflows: `/src/modules/appointments`, `/src/modules/dentist-workspace`, `/src/routes/appointment-booking.routes.js`
- Support/public assistant: `/src/modules/support`

## Dependencies
- `jsonwebtoken`, `bcryptjs`, `multer`, `sequelize`, `mysql2`, `nodemailer`.

## Risks
- Mixed raw SQL and model access requires careful schema compatibility checks.
- Some modules rely on role + phone middleware sequencing.

## Related
[[docs/backend/module_map.md]], [[docs/api/endpoints.md]], [[docs/database/mysql_schema.md]]
