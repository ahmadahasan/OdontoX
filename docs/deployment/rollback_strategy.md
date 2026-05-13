# Rollback Strategy

## What
Operational rollback options visible from current implementation.

## Runtime Rollback (No code change)
- Disable stream chat path: `STREAM_RAG=false`
- Disable multipart xray: `PY_AI_USE_MULTIPART=false`
- Disable scheduling tool booking capability: `BOOKING_VIA_AGENT_ENABLED=false`
- Disable python routing progressively:
  - `USE_PY_AI_RAG_SERVICE=false`
  - `USE_PY_AI_SERVICE=false`
  - `USE_PY_AI_TREATMENT_PLAN_SERVICE=false`
  - `USE_PY_AI_SCHEDULING_SERVICE=false`

## Code Rollback
- Backend and python services are independently deployable; roll back one service if fault is isolated.
- Use git commit rollback per deployment system (repository does not include CI release automation manifests). **Needs Verification**.

## Data Rollback
- Booking integrity relies on MySQL `time_slots` + `appointments`; rollback must include DB migration discipline if schema changed.
- No migration framework files were identified in this repo path. **Needs Verification**.

See [[docs/agents/safe_modification_rules.md]].
