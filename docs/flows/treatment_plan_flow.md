# Treatment Plan Flow

## What
Two treatment-plan concepts exist:
1. AI advisory suggestion (`/api/ai/treatment-plan`)
2. Persisted dentist-authored plans (`/api/treatment-plans*` and `/api/dentists/me/patients/:id/treatment-plans`)

## AI Advisory Flow
1. Frontend requests `/api/ai/treatment-plan` with `ai_run_id` or detections (`ChatAssistantPage.tsx:681-688`).
2. Backend validates and loads detections if needed (`ai.controller.js:145-162`).
3. Provider route:
   - Python provider when flag enabled (`treatment-plan.provider.js:13-23`)
   - otherwise mock (`:14-15,24-25`)
4. Response is advisory and not persisted (`ai.controller.js:137-139`).

## Persisted Plan Flow
- Dentist workspace and treatment-plan modules write/read `treatment_plans` + `medications` via SQL (`treatment-plan.service.js:165-232`, `:279-425`).

## Risks
- Name collision between advisory and persisted plan concepts can confuse maintenance.

See [[docs/decisions/architecture_decisions.md]].
