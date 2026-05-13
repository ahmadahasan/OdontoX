# Database Architecture

## What
Primary application data is in MySQL; scheduling agent keeps separate PostgreSQL tables for its local model and can read MySQL directly.

## Why
MySQL backs OdontoX domain features; PostgreSQL is used by doctor-agent runtime model and startup schema creation.

## How
- Backend MySQL connection: `OdontoX/backend/src/config/db.js:4-13`.
- Sequelize models mirror major MySQL tables: `OdontoX/backend/src/models/index.js`.
- Canonical schema snapshot: `OdontoX/database_scheme.sql:49-473`.
- Doctor-agent PostgreSQL setup: `python_ai_gateway/doctor_agent/db.py:10-23`, `python_ai_gateway/doctor_agent/models.py:22-96`.
- Optional MySQL read-through in agent: `python_ai_gateway/doctor_agent/mysql_read.py:1-254`.

## Dependencies
- MySQL tables for users/chats/xrays/reports/bookings.
- PostgreSQL connection via `DATABASE_URL` for doctor-agent ORM.

## Risks
- Dual schema mental model can cause incorrect assumptions during modifications.
- IDs across PG and MySQL are not inherently shared identity space.

## Related
[[docs/database/mysql_schema.md]], [[docs/database/postgres_usage.md]], [[docs/decisions/mysql_vs_postgres.md]]
