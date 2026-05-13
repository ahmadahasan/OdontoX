# Recurring Failure Patterns

## Pattern 1: Prefix Composition Errors
- Trigger: combining `VITE_API_BASE_URL` that already ends with `/api` and backend-generated URLs that also start with `/api`.
- Impact: `404` on resources like report image/pdf.
- Guards: normalize URL composition in one layer only.

## Pattern 2: Feature-Flag Drift
- Trigger: backend and python flags out of sync (`USE_PY_AI_*`, `STREAM_RAG`, `PY_AI_USE_MULTIPART`).
- Impact: unexpected fallback to mock, missing stream, or unavailable endpoint behavior.

## Pattern 3: Service Unavailable Masked by Fallback
- Trigger: python gateway failures in chat/scheduling/yolo providers.
- Impact: system may appear healthy while returning mock outputs.

## Pattern 4: Auth Header Contract Mismatch
- Trigger: wrong/missing `Authorization` or `X-Internal-Auth` header formats.
- Impact: 401/403 failures across internal and user-facing flows.

## Pattern 5: Local Validation Misreads
- Trigger: running smoke/build without dependencies/services started.
- Impact: environment errors mistaken for code regressions.

See [[docs/deployment/troubleshooting.md]].
