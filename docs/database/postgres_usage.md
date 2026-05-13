# PostgreSQL Usage

## What
PostgreSQL is used by the doctor-agent service models (`clinics`, `doctors`, `doctor_availability_rules`, `patients`, `appointments`) in `/python_ai_gateway/doctor_agent/models.py:22-96`.

## Why
Supports scheduling-agent local ORM behavior and startup schema initialization (`service.py:21-23`).

## How
- Connection setup: `python_ai_gateway/doctor_agent/db.py:10-23`
- Config source: `python_ai_gateway/doctor_agent/config.py:8-18`
- API operations for these tables: `python_ai_gateway/doctor_agent/main.py:56-149`

## Dependencies
- `DATABASE_URL` (psycopg).
- SQLAlchemy ORM models.

## Risks
- Potential divergence from MySQL source-of-truth if MySQL read-through is disabled and both systems are actively edited.
- **Needs Verification:** production deployments may bypass these tables and rely only on MySQL + callback flow.

## Related
[[docs/decisions/mysql_vs_postgres.md]], [[docs/architecture/langgraph_architecture.md]]
