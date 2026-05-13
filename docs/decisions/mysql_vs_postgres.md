# MySQL vs PostgreSQL

## Decision Context
The backend domain is implemented against MySQL; scheduling agent introduces PostgreSQL models.

## Observed Implementation
- MySQL:
  - backend default DB connector (`backend/src/config/db.js`)
  - main domain schema in `OdontoX/database_scheme.sql`
- PostgreSQL:
  - doctor-agent SQLAlchemy connection (`python_ai_gateway/doctor_agent/db.py`)
  - local doctor/clinic/patient/appointment tables (`doctor_agent/models.py`)

## Why this split exists
- Node backend and existing modules are MySQL-centric.
- Agent service can run with local PG model but also supports MySQL read-through (`doctor_agent/mysql_read.py`).

## Tradeoffs
| Option | Pros | Cons |
|---|---|---|
| MySQL as source of truth | aligns with backend code + existing APIs | agent needs mapping/read-through integration |
| PostgreSQL local domain tables | isolated agent development | dual-domain drift risk |

## Current Practical Rule
Treat MySQL as application source-of-truth for user-facing OdontoX features; treat PG agent tables as agent-runtime scope unless architecture owner states otherwise.

See [[docs/database/postgres_usage.md]].
