# Treatment Plan Flow

## What
Two treatment-plan concepts exist:
1. AI advisory suggestion (`/api/ai/treatment-plan`) — multi-session **roadmap** produced by the gateway's template-based planner.
2. Persisted dentist-authored plans (`/api/treatment-plans*` and `/api/dentists/me/patients/:id/treatment-plans`).

This file documents (1). The persisted-plan flow is unchanged and is summarized at the bottom.

## AI Advisory Flow
1. Frontend requests `/api/ai/treatment-plan` with `ai_run_id` (or inline `detections`) — `ChatAssistantPage.tsx:1400-1409`.
2. Backend validates input and resolves detections (`ai.controller.js:141-185`):
   - When `ai_run_id` is given, the controller calls `getAiRunFindings` (`ai.service.js:361-396`) — this prefers the report findings (which include bbox `x,y,w,h` + segmentation `points`) over the bare MySQL `detections` rows so the gateway can compute area-weighted severity. Falls back to `getAiRunDetections` (no bbox) if no matching report exists.
   - When inline `detections` is given, it is passed through as-is.
3. Provider route (`treatment-plan.provider.js:13-23`):
   - Python provider when `USE_PY_AI_TREATMENT_PLAN_SERVICE=true`.
   - Mock provider when the flag is off, or when the gateway fails and `ALLOW_MOCK_AI_FALLBACK=true`.
4. Gateway endpoint `POST /ai/treatment-plan` (`python_ai_gateway/app.py:1727-1758`) runs the template-based multi-session planner described below.
5. Response is **advisory only** — it is not persisted into MySQL `treatment_plans` (that table is for dentist-confirmed plans).

## Gateway Planner Architecture
The planner is a one-file pipeline in `python_ai_gateway/app.py` (section 4, lines 792-1758).

Stage by stage:

| Stage | Helper | File / Line | What it produces |
|---|---|---|---|
| Severity per detection | `_severity_for_detection` | `app.py:863-894` | `("mild"\|"moderate"\|"severe", 1\|2\|3, raw_score)`. Uses `area*conf` when bbox is present, else confidence-only. |
| Clinical report (recommendation.py port) | `_generate_clinical_report` | `app.py:913-987` | `{patient_age, overall_risk, patient_status, findings[]}` — patient-facing risk view. |
| Treatment templates | `TREATMENT_TEMPLATES` | `app.py:1012-1351` | Dict keyed by `(condition, severity)`. Each value is a self-contained mini-plan (phase, priority, sessions[], follow_up). Severity `None` is a wildcard. |
| Routine fallback | `_ROUTINE_VISIT_ITEM` | `app.py:1353-1382` | Single 45-min recall visit used when there are no detections. |
| Group detections → items | `_build_treatment_items` | `app.py:1418-1465` | One planning item per (canonical) condition. Worst severity across occurrences drives template selection. Sorted by `(priority asc, severity_score desc, condition name)`. |
| Chain sessions → timeline | `_build_session_timeline` | `app.py:1497-1533` | Concatenates per-condition session chains in priority order. Honours each session's `wait_days_after`; adds a 2-day cross-condition buffer. Assigns `session_number` and `suggested_date`. |
| Duration estimate | `_estimate_duration` | `app.py:1535-1554` | Human string (`"approximately 5 weeks"`, etc.) from the date span. |
| Priority order | `_build_priority_order` | `app.py:1557-1568` | List of `"Condition (severity)"` strings (Routine pseudo-item excluded). |
| Phases | `_build_treatment_phases` | `app.py:1571-1578` | Distinct phases in the order they first appear. |
| Follow-ups | `_build_follow_up_list` | `app.py:1581-1591` | Distinct follow-up strings, deduplicated. |
| Clinical reasoning | `_build_clinical_reasoning` | `app.py:1594-1659` | Paragraph that fires sentences per finding category (severe, impacted, moderate caries, mild caries, failing RCT, maintenance). |
| Legacy `ai_report` | `_build_legacy_ai_report` | `app.py:1662-1685` | `procedures` is now the ordered list of session titles; `medications` flips to `_RX_NOTE` only when the plan crosses Stabilization or Surgical phases. |
| Legacy `daily_schedule` | `_build_legacy_daily_schedule` | `app.py:1688-1705` | One entry per session date, tasks shaped as `"Session N: <title>"`. |

## Response Shape
```json
{
  "status": "success",
  "ai_report":            { "detected_issue", "procedures", "medications" },
  "daily_schedule":       [{ "date", "tasks" }],
  "clinical_report":      { "patient_age", "overall_risk", "patient_status", "findings": [...] },
  "estimated_sessions":   6,
  "treatment_phases":     ["Stabilization", "Surgical"],
  "session_plan":         [
    { "session_number", "phase", "target_condition", "target_severity",
      "target_count", "title", "steps", "estimated_minutes",
      "suggested_date", "reasoning" }
  ],
  "estimated_duration":   "approximately 5 weeks",
  "priority_order":       ["Caries (severe)", "Impacted (severe)"],
  "follow_up_requirements": ["6-month clinical and radiographic review", ...],
  "clinical_reasoning":   "Severe finding(s) (caries, impacted) require urgent stabilization ..."
}
```

- `ai_report` + `daily_schedule` + `clinical_report` are **backward-compatible** with the existing `ChatAssistantPage.tsx` UI.
- The other fields are **additive** — the FE can render them whenever a dedicated treatment-plan view is built.

## Worked Example
Detections: severe Caries (`w=0.4, h=0.35, conf=0.92`) + Impacted (`w=0.2, h=0.25, conf=0.88`).

```
estimated_sessions:        6
treatment_phases:          ['Stabilization', 'Surgical']
estimated_duration:        approximately 5 weeks
priority_order:            ['Caries (severe)', 'Impacted (severe)']

session_plan:
  #1 [Stabilization] day+0   30 min  Emergency evaluation + pain management
  #2 [Stabilization] day+2   90 min  Root canal treatment
  #3 [Stabilization] day+9   60 min  Root canal obturation + temporary restoration
  #4 [Stabilization] day+23  45 min  Permanent crown placement
  #5 [Surgical]      day+25  60 min  Surgical extraction of impacted tooth
  #6 [Surgical]      day+32  20 min  Post-operative review
```

The `clinical_reasoning` paragraph then explains the ordering (urgent stabilization first, surgical second, why the buffer between).

## Multi-Site Handling
When the same condition has `count > 1` (e.g., three cavities), `_annotate_session_for_count` keeps the session count constant but:
- appends `"(N sites)"` to the title,
- scales `estimated_minutes` (base + 15 min per additional site, capped at 120),
- appends a sentence to `reasoning` warning the patient that chair-time may extend across visits depending on quadrant distribution.

This is intentional — we don't multiply sessions blindly, because real-world quadrant splits depend on info the planner does not have.

## Bbox-Awareness Constraint (ai_run_id path)
The MySQL `detections` table stores only `condition_name` + `confidence`. To compute area-weighted severity for the `ai_run_id` path, the backend `getAiRunFindings` helper joins through `ai_runs.xray_id → reports.report_text.findings` (which carries the full bbox + polygon). If no matching report exists for the run (older imports, manual fixture rows), the helper degrades to `getAiRunDetections` and the planner falls back to confidence-only severity for that path. Tested in `python_ai_gateway/app.py` via the in-process TestClient suite.

## Risks
- Name collision between **advisory** treatment-plan output and **persisted** dentist-authored plans (`treatment_plans` table). The endpoints are different (`/api/ai/treatment-plan` vs `/api/treatment-plans*`) — do not conflate.
- `clinical_reasoning` text is generated string-by-string from the finding categories present; changing the wording requires editing `_build_clinical_reasoning`.
- The mock provider (`treatment-plan.mock.js`) must stay in lockstep with this gateway shape — both are used by the FE.

## Persisted Plan Flow (unchanged)
- Dentist workspace and treatment-plan modules write/read `treatment_plans` + `medications` via SQL (`treatment-plan.service.js:165-232`, `:279-425`).

See [[docs/decisions/architecture_decisions.md]].
