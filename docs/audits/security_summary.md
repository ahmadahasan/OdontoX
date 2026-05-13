# Security Summary

## Implemented Controls
- JWT bearer verification (`auth.middleware.js:14-24`).
- Role-based authorization (`role.middleware.js:3-14`).
- Internal endpoint shared-secret + timing-safe comparison (`internal.controller.js:7-24`).
- Booking grant HMAC token with TTL + timing-safe verify (`utils/hmac-token.js:3-68`).
- Parameterized SQL usage in raw queries across modules.

## Key Risks
- If python gateway is exposed externally without required internal auth, AI endpoints become publicly callable.
- Mock fallbacks can hide real upstream failures.
- `.env.example` under doctor agent includes sensitive-looking sample values; treat as unsafe template.

## Repository-reported status
See root reports:
- `/FINAL_KNOWN_ISSUES.md`
- `/CRITICAL_RISKS.md`

## Needs Verification
- Production secret rotation policy and WAF/rate-limit controls are not defined in this repo.
