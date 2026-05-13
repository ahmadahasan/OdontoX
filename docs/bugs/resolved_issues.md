# Resolved Issues (Repository-Reported)

This file summarizes issues marked resolved in repository status documents.

| Issue | Reported Resolution | Source |
|---|---|---|
| OpenAI key exposure | key rotated / env handling tightened | `/FINAL_KNOWN_ISSUES.md:10-13` |
| weak `JWT_SECRET` | replaced with strong random secret | `/FINAL_KNOWN_ISSUES.md:14-17` |
| missing unhandled rejection handlers | handlers added to backend server | `/FINAL_KNOWN_ISSUES.md:18-21`, `/OdontoX/backend/src/server.js:8-16` |
| weak internal auth token / HMAC secret | stronger secrets reported | `/FINAL_KNOWN_ISSUES.md:26-29` |
| timing-safe internal auth compare | reported fixed in node/python | `/FINAL_KNOWN_ISSUES.md:30-33` |

## Notes
- This status is taken from repo markdown reports. If deploying to a new environment, verify actual runtime env values and secret rotation process.
- Some risk reports include historical paths not active in current runtime; treat as architectural lessons.
