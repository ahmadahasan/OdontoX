# Security Summary

## Implemented Controls
- JWT bearer verification (`auth.middleware.js:14-24`).
- Role-based authorization (`role.middleware.js:3-14`).
- Internal endpoint shared-secret + timing-safe comparison (`internal.controller.js:7-24`).
- Booking grant HMAC token with TTL + timing-safe verify (`utils/hmac-token.js:3-68`).
- Parameterized SQL usage in raw queries across modules.
- Patient chatbot safety layers: deterministic medication guard before routing,
  semantic router/legacy fallback for dental scope, buffered SSE sanitization
  before emission, post-generation medication/dosage removal, and
  final-diagnosis softening.
- Doctor AI safety layers: Doctor-specific medication guard before RAG,
  post-generation medication name/dosage/prescription sanitizer, out-of-domain
  refusal, clinical-correlation wording, and urgent red-flag escalation with
  duplicate red-flag paragraph removal.
- Patient Treatment Planning occurrence edit/delete uses authenticated
  patient-owned schedules and stores per-date overrides instead of deleting the
  recurrence series. Backend validation checks schedule id, date-only occurrence
  values, ownership, and range membership.
- Dentist Patients search exposes only safe registered-patient fields needed
  for search/invite workflows and keeps unassigned-dentist behavior as an empty
  successful response with explanatory metadata.

## Key Risks
- If python gateway is exposed externally without required internal auth, AI endpoints become publicly callable.
- Mock fallbacks can hide real upstream failures.
- `.env.example` under doctor agent includes sensitive-looking sample values; treat as unsafe template.
- Medication sanitizers cover common terms and patterns, not every possible
  international drug name, spelling, or malformed dosage phrase. Keep deterministic
  guard tests and expand terms as real failures appear.
- Patient streaming is buffered SSE, not true token streaming, so clients should
  not assume token-level latency for safety-critical text.
- Existing databases missing `medication_schedule_occurrence_overrides` cannot
  persist Patient Treatment Planning selected-occurrence edit/delete until the
  migration is applied.

## Repository-reported status
See root reports:
- `/FINAL_KNOWN_ISSUES.md`
- `/CRITICAL_RISKS.md`

## Needs Verification
- Production secret rotation policy and WAF/rate-limit controls are not defined in this repo.
