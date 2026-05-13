# Known Issues

## Active / Watchlist
| Issue | Evidence | Risk |
|---|---|---|
| Possible double `/api` prefix in built URLs | Frontend base defaults to `/api` (`frontend/app/lib/api.ts:1-3`), backend embeds `/api/reports/...` in message payload (`backend/src/modules/chats/chat.service.js:343-357`) | broken annotated-image/PDF links in some env setups |
| Profile immutability constraints on phone/DOB | backend rejects changes once set (`users/user.service.js:70-81`) and UI disables edits when present (`frontend/app/components/ProfilePage.tsx:200-212`) | user cannot correct bad initial values |
| Chat/provider silent mock fallbacks | `chatbot.provider.js:35-37`, `scheduling.provider.js:21-24`, `yolo.provider.js:34-36` | degraded quality hidden as success |
| Frontend build currently not runnable in this environment | `npm run build` in `OdontoX/frontend` returned `vite: not found` | local validation gap |
| Backend smoke requires manually started services | smoke failed with `ECONNREFUSED` when backend not running | false-negative readiness checks |

## Repository-Reported (Advisory)
Additional issues are documented in:
- `/FINAL_KNOWN_ISSUES.md`
- `/CRITICAL_RISKS.md`
- `/PRODUCTION_READINESS_REPORT.md`

These reports include claims that may reference older path names. Validate against live code before remediation.

## Needs Verification
- Any Bedrock-specific streaming path was not found in active backend/python service code.
