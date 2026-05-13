# Onboarding for New Agents

## Step 1: Understand boundaries
Read [[docs/architecture/system_overview.md]] and [[docs/architecture/service_interactions.md]].

## Step 2: Understand APIs
Read [[docs/api/endpoints.md]] and [[docs/api/authentication.md]].

## Step 3: Understand data
Read [[docs/database/mysql_schema.md]] and [[docs/database/postgres_usage.md]].

## Step 4: Understand failure modes
Read [[docs/bugs/known_issues.md]] and [[docs/deployment/troubleshooting.md]].

## Practical rules
- Verify route mount path before editing any controller.
- Verify whether behavior is feature-flagged before declaring a bug.
- Check provider fallback behavior before claiming service unavailability.
- Treat root audit markdown as advisory unless confirmed in live source files.
