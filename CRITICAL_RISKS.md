# Critical Risks Report

> Severity scale
> - 🔴 **Critical** — active production / security risk; address now.
> - 🟠 **High** — will cause data corruption, silent failure, or breach scaling soon.
> - 🟡 **Medium** — bug or fragility; manageable but should be tracked.
> - 🟢 **Low** — code-smell or future tax.
>
> Each item: **what**, **why it matters**, **evidence** (file/line), **mitigation**, **time-to-fix**.

> **Post-audit verification.** A second-pass audit (`INVALID_ASSUMPTIONS.md`, `FINAL_ENGINEERING_VERDICT.md`) claimed that R4 below is "already mitigated by an `_SYNC_ENABLED` guard". Re-verification: `grep -R "_SYNC_ENABLED\|AGENT_MYSQL_WRITEBACK" .` returns **zero hits**. **The guard does not exist in code.** R4 remains 🔴 Critical. The audit appears to have read `SAFE_INTEGRATION_PLAN.md` Phase 0's *recommendation* and treated it as an *implementation*. See `ARCHITECTURE_VALIDATION.md` §0a for the full audit verification table.

---

## Index by category

| Category | Items |
|---|---|
| 🔐 Security & secrets | R1, R2, R3 |
| 🗄️ Database & schema | R4, R5, R6, R7 |
| 🔗 Integration coupling | R8, R9, R10 |
| 🚦 Concurrency & data integrity | R11, R12 |
| 📈 Scalability | R13, R14, R15 |
| 🛠️ Maintainability | R16, R17, R18 |
| 🩺 Clinical / liability | R19, R20 |

---

## 🔐 Security & secrets

### R1 🔴 Real OpenAI API key committed to disk in `python_ai_gateway/.env`
**What:** A live `sk-proj-…` OpenAI API key sits in plaintext at `python_ai_gateway/.env`.

**Why it matters:** Anyone with read access to this directory — including any future commit/push, any backup, or any developer machine — can spend the OpenAI quota and exfiltrate model traffic. If the directory is ever pushed to a public git repo, the key can be scraped within minutes by automated bots.

**Evidence:** `python_ai_gateway/.env` line 18 (`OPENAI_API_KEY="sk-proj-…"`).
- The repo currently does not have a root `.gitignore`.
- Only `Rag_Model/Rag_Model/.gitignore` ignores `.env`. There's nothing protecting `python_ai_gateway/.env` or `OdontoX/backend/.env`.

**Mitigation:**
1. **Rotate the key immediately** at https://platform.openai.com/api-keys.
2. Add a root `.gitignore` containing `**/.env`.
3. Verify no `.env` has been committed: `git log --all --full-history -- "**/.env"` (when the repo is initialized in git).
4. Never commit a real `.env`; commit only `.env.example` with placeholder values.

**Time-to-fix:** 10 minutes for rotation + gitignore.

---

### R2 🔴 Hard-coded PostgreSQL password in claude-last-session.md (and likely in `.env`)
**What:** `claude-last-session.md` contains the plain text PostgreSQL password `Faisal@gh00`. The same password is the default in `python_ai_gateway/.env` (`DATABASE_URL=postgresql+psycopg://postgres:Faisal%40gh00@…`).

**Why it matters:** The same exposure problem as R1, plus the password is used for the default `postgres` superuser — an attacker can drop databases, not just rack up bills.

**Evidence:**
- `claude-last-session.md` line 9.
- `python_ai_gateway/.env` line 21.

**Mitigation:**
1. Change the PostgreSQL password (`ALTER USER postgres WITH PASSWORD '…';`).
2. Move the password to a secret manager / OS user env var; reference it from the `.env` via a non-committed file.
3. Do **not** include `claude-last-session.md` (or any session log) in any future remote.
4. If you ever need to share the session log, redact the password first.

**Time-to-fix:** 30 minutes.

---

### R3 🟠 Python AI gateway has no authentication
**What:** `python_ai_gateway/app.py` has no authentication on any endpoint. The mounted scheduling sub-app also has none. The `cors` config is `allow_origins=["*"]`.

**Why it matters:** As long as the gateway binds to `127.0.0.1:8001` on a single host, this is **acceptable** — only local processes can reach it. The moment someone:
- binds it to `0.0.0.0`, **or**
- exposes it through Docker port-publishing, **or**
- puts it behind a reverse proxy and forgets to add auth there,

…the entire AI surface is open to the internet, including the booking agent that mutates the database.

**Evidence:**
- `python_ai_gateway/app.py` — no auth dependency anywhere.
- `python_ai_gateway/doctor_agent/main.py` lines 28–34 — `CORSMiddleware allow_origins=["*"]`.
- `DEPLOYMENT.md` recommends `--host 0.0.0.0`. ⚠️

**Mitigation:**
1. Add a shared-secret header check in a global FastAPI dependency: `X-Internal-Auth: ${INTERNAL_AUTH_TOKEN}`.
2. Have OdontoX `python-ai.client.js` send this header.
3. Tighten the CORS to only the OdontoX backend origin (or none, if only same-host).
4. Default-bind to `127.0.0.1`, not `0.0.0.0`.

**Time-to-fix:** 4 hours. **Make it `Now` if any deploy step exposes the port.**

---

## 🗄️ Database & schema

### R4 🔴 Previous session's MySQL write-back logic is broken at the schema level
**What:** `Rag_Model/Rag_Model/doctor_agent/service.py` (modified during the previous session) attempts to insert into MySQL `appointments` with columns `appointment_date`, `start_time`, `end_time`, `notes`. **None of those columns exist in the real schema.**

The real MySQL `appointments` table has only: `id, slot_id, patient_id, dentist_id, status, created_at`. Date/time information is in the linked `time_slots` row.

**Why it matters:**
- If anyone enables this code path, every AI booking will throw `Unknown column` on the MySQL insert.
- Worse: the PG insert succeeds first. Operator sees `mysql_sync.success=false` but the patient is told "تم تخزين الموعد بنجاح ✅". So a patient is told "booked" but the dentist sees nothing.
- Same code also tries `session.execute("SELECT user_id FROM dentists WHERE id = …")` — but the `session` is a **PostgreSQL** session, and PG has no `dentists` table. The `dentists` MySQL table has no `id` column either (PK is `user_id`).

**Why it isn't blowing up *today*:** The active mounted scheduling agent is `python_ai_gateway/doctor_agent/service.py`, which does **not** contain the broken write-back code (verified: `grep -R "mysql_booking_success" python_ai_gateway/` → 0 matches). The Rag_Model copy is dormant — but only because nothing currently imports it, **not** because of any guard. If someone runs `python -m doctor_agent.main` from `Rag_Model/Rag_Model/` (the original execution path), the broken code will run on startup via `main.py:46 sync_all()`.

**Evidence:**
- `Rag_Model/Rag_Model/doctor_agent/service.py` lines 313–340 (MySQL INSERT) — verified by read.
- `Rag_Model/Rag_Model/doctor_agent/service.py` lines 321–330 (wrong session object) — verified by read.
- `Rag_Model/Rag_Model/doctor_agent/service.py` line 19: `from doctor_agent.db_sync import sync_all` — top-level import, executes at module load.
- `Rag_Model/Rag_Model/doctor_agent/main.py` line 46: `sync_result = sync_all()` — runs on FastAPI startup.
- `OdontoX/database_scheme.sql` lines 99–115 (dentists schema), 400–414 (appointments schema).
- **No `_SYNC_ENABLED` or `AGENT_MYSQL_WRITEBACK` guard exists** — `grep -R "_SYNC_ENABLED\|AGENT_MYSQL_WRITEBACK" .` → 0 hits. Audit claim that the code is "already guarded" is incorrect.

**Mitigation:** Disable this entire code path now (Phase 0 step 4 of `SAFE_INTEGRATION_PLAN.md`) and replace the design with the call-back-to-OdontoX approach in Phase 4. **Do not fix the SQL — it's the wrong design.**

**Time-to-fix:** Disable in 10 minutes (the Phase 0 guard still needs to be written). Replace properly in Phase 4 (3 days).

---

### R5 🟠 `db_sync.py` has SQL syntax bug + wrong column assumptions
**What:** Multiple defects in `Rag_Model/Rag_Model/doctor_agent/db_sync.py`:

1. Line 82: `mysql_query = text("""""` — that's **four quotes**, which terminates the docstring early. The query body starting `SELECT d.user_id …` becomes Python code, not SQL. The script crashes at import or returns garbage.
2. Comment claims `dentists.id → doctors.id` mapping, but MySQL `dentists` has no `id`. Code uses `user_id` (correct), but the docstring is misleading.
3. PG `clinics.address` is `NOT NULL` but MySQL `clinics` has no `address` column. The sync defaults to `"Address not specified"` — silently overwriting any real address every cycle.

**Why it matters:** Even if R4 is fixed, this script can never produce a clean PG mirror.

**Evidence:** `Rag_Model/Rag_Model/doctor_agent/db_sync.py` lines 82, 95–103, 187–202.

**Mitigation:** Per `SAFE_INTEGRATION_PLAN.md` Phase 5, decommission this file rather than fix it. Replace with read-through MySQL access from agent tools (Phase 4).

**Time-to-fix:** Decommission: trivial. Replace: see Phase 4 (3 days, includes R4).

---

### R6 🟠 Identity space conflict: PG and MySQL use the same integer space for unrelated rows
**What:** PostgreSQL `doctors.id`, `patients.id`, `clinics.id` autoincrement starting from 1 and have **no relation** to MySQL `dentists.user_id`, `patients.user_id`, `clinics.id` (which also start from 1).

If any code or sync ever writes a PG `doctors.id` value into MySQL or vice versa (and the previous session's code does try this), the wrong row is referenced. There's no error — the IDs collide silently.

**Why it matters:** Silent foreign-key crossover is the worst kind of data bug. You won't notice until a patient is booked with the wrong doctor.

**Evidence:**
- `python_ai_gateway/doctor_agent/models.py` lines 36, 68, 25 — autoincrement integer PKs.
- `OdontoX/database_scheme.sql` — separate ID spaces.

**Mitigation:** Phase 4 plan removes the cross-DB ID mapping entirely. Until then, do not attempt to sync IDs.

**Time-to-fix:** Eliminated by Phase 4.

---

### R7 🟡 Two divergent booking domain models will keep drifting
**What:** OdontoX uses pre-materialized `time_slots` + concurrency-controlled `appointments`. PG uses on-demand slot generation from `doctor_availability_rules`. Different status enums (`confirmed/completed/cancelled` vs `booked/cancelled/completed`).

**Why it matters:** Even after Phase 4, dentists can edit availability through OdontoX `schedules` and the agent's view (built from MySQL via Phase 4 read-through) must understand the OdontoX model. If anyone edits PG's `doctor_availability_rules`, those changes are invisible to OdontoX. If they're left in place "just in case", they will drift.

**Evidence:**
- OdontoX schema: `schedules` (day_of_week ENUM), `time_slots` (slot_date+start_time+end_time+status+version), `appointments` (slot_id-based).
- PG schema: `doctor_availability_rules` (weekday int + start/end + slot_minutes), `appointments` (date+time-based).

**Mitigation:** After Phase 4, treat PG's domain tables as **frozen and unused**. Phase 5 documents this. Optionally drop them later.

**Time-to-fix:** Resolved by Phase 4.

---

## 🔗 Integration coupling

### R8 🟠 Image transfer between Node and Python is by filesystem path
**What:** `analyze-xray` Python endpoint reads files from a path Node passes it. Both processes must share the same filesystem.

**Why it matters:**
- Works on a single dev machine.
- **Breaks the moment** you containerize, run on different hosts, or use any cloud function.
- A path-traversal style bug becomes possible if `xray.storage_path` ever contains user-controlled segments. Currently the path is constructed by `xray.service.createXray` (server-controlled), so risk is limited — but the threat surface is wider than necessary.

**Evidence:**
- `python_ai_gateway/app.py:104-108, 165-203` — resolves path under `PROJECT_ROOT`.
- `OdontoX/backend/src/modules/ai/ai.service.js:201` — `runMockYolo(xray.storage_path)`.

**Mitigation:** Add multipart upload endpoint (Improvement #9, SAFE_INTEGRATION_PLAN Phase 6.2). Switch by env flag.

**Time-to-fix:** 2 days.

---

### R9 🟡 Doctor agent code lives in two places — silent code drift
**What:** `Rag_Model/Rag_Model/doctor_agent/` and `python_ai_gateway/doctor_agent/` are two copies. The first one was edited by the previous session (broken). The second is the live one.

**Why it matters:** A future developer fixing a bug in the original location will think they fixed it. They didn't. Drift will compound.

**Evidence:** Same file present at both paths with different `service.py` content.

**Mitigation:** SAFE_INTEGRATION_PLAN Phase 1 — pick one canonical location.

**Time-to-fix:** ½ day.

---

### R10 🟡 Two AI providers are implemented but uncalled by any controller (`scheduling.provider.js`, `treatment-plan.provider.js`)
**What:** Both files export the right shape and follow the same provider pattern as the working `yolo`/`chatbot` providers, but no controller imports them. They are *cold*, not broken — Phase 3 of the integration plan only needs to add a route handler.

**Why it matters:**
- Misleading for future developers. The `integration_bridge/INTEGRATION_START.md` claims Phases 6 and 7 are "completed" — so a reader assumes the integration works end-to-end. It does not yet, on the OdontoX side.
- The Python backend's `/ai/scheduling-agent/api/agent/chat` and `/ai/treatment-plan` endpoints are reachable directly on port 8001 without auth (R3 amplifier).

**Evidence:**
- `grep -R "getSchedulingReply" OdontoX/backend/src/modules` → only the provider's own export and the integration client passthrough.
- `grep -R "getTreatmentPlan" OdontoX/backend/src/modules` → the AI provider exports it; the matches in `modules/treatment-plans/` are an *unrelated same-named function* for manual dentist plans.

**Mitigation:** SAFE_INTEGRATION_PLAN Phase 3 — wire both into real OdontoX endpoints behind feature flags. Until then, mark them in code with a `// TODO Phase 3: not yet wired` comment so future readers know the status.

**Time-to-fix:** 4 days for full activation; otherwise just a `TODO` comment.

> **Audit note:** A second-pass audit objected to the original "dead code" terminology. The technical fact (no controller imports) is unchanged; the wording has been softened to "implemented but uncalled by any controller". Both descriptions are accurate; the latter is more diplomatic.

---

## 🚦 Concurrency & data integrity

### R11 🟠 No atomic guarantee between PG insert and OdontoX MySQL write (today)
**What:** Today, AI bookings only go to PG. **After** Phase 4, the agent will: (a) insert PG `appointments` row, then (b) HTTP-POST to OdontoX `/api/internal/ai-bookings`. If (b) fails after (a) succeeds, you have a phantom PG booking.

**Why it matters:** Phantom bookings cause double-booking later (the agent sees the PG row, says "you already have an appointment", but OdontoX has nothing). Phase 4 plan addresses this with rollback + retry, but the design must be implemented carefully.

**Evidence:** Will exist after Phase 4 unless mitigation below is followed.

**Mitigation:**
- In Phase 4 step 2, **do the OdontoX call first**, then write to PG only after MySQL confirms. That makes MySQL the actual source of truth. Or
- alternative: use PG only as the agent's transient intent, never commit until OdontoX confirms — which simplifies to "skip PG write entirely and just log to LangGraph state". This is cleaner.

**Time-to-fix:** Pre-empted by Phase 4 design choice.

---

### R12 🟡 OdontoX `time_slots` uses optimistic versioning; agent path may bypass it
**What:** OdontoX's `bookAppointment` does:
```
UPDATE time_slots SET status='booked', version=version+1
WHERE id=? AND status='available'
```
This is correct optimistic locking. But the agent's `create_booking` (PG) has no equivalent against MySQL.

**Why it matters:** Two AI bookings to the same slot could both succeed in PG and only one will succeed via the OdontoX call (good). But the agent will still tell **both** patients "تم تخزين الموعد بنجاح" before checking. Race window depends on Phase 4 implementation order.

**Evidence:** `OdontoX/backend/src/services/appointment-booking.service.js:28-44`.

**Mitigation:** Always do the OdontoX call before responding to the user (R11 mitigation).

**Time-to-fix:** Pre-empted by Phase 4.

---

## 📈 Scalability

### R13 🟡 Sequelize models have `timestamps: false` — no `updated_at` tracking
**What:** All Sequelize models are defined with `timestamps: false`. Each table that needs timestamps stores them manually (e.g., `created_at` in many tables). There's no `updated_at` column in most tables.

**Why it matters:**
- Cache invalidation is harder (can't cheaply detect "did this dentist change anything?").
- Audit / compliance reporting needs timestamps.
- Phase 2 read-through cache (Improvement #2) can't use `updated_at` for staleness checks; it falls back to TTL only.

**Evidence:** `OdontoX/backend/src/models/index.js` — all 21 model definitions.

**Mitigation:** Not urgent. When future schema migrations land, add `updated_at` to high-churn tables. Don't migrate now (PROJECT_RULES: don't change schema).

**Time-to-fix:** Future, schema-coordinated.

---

### R14 🟡 No request-level rate limiting anywhere
**What:** No `express-rate-limit` or equivalent on OdontoX. No rate limiting on Python gateway. The public-support chat (`/api/support/public/chat`) is unauth and unlimited.

**Why it matters:** Bots can hit the public chat endpoint forever. If `support` ever wires through to RAG (Improvement #15), this becomes an OpenAI bill bomb.

**Evidence:** No `rate-limit` import anywhere in `OdontoX/backend/src`.

**Mitigation:** Add `express-rate-limit` on `/api/support/public/*` first. Optionally add a global limiter.

**Time-to-fix:** 2 hours.

---

### R15 🟡 RAG / YOLO call paths are fully synchronous; no async job queue
**What:** YOLO inference (~seconds) and RAG (gpt-4o-mini, sometimes >10s) block the OdontoX request. With many concurrent users, the Node event loop is fine, but Python AI gateway uses sync FastAPI handlers — they tie up the thread.

**Why it matters:** Acceptable now (single user, demo). At 10+ concurrent uploads or chats, the gateway will queue and timeouts will hit (`PY_AI_TIMEOUT_MS=15000`).

**Evidence:** `python_ai_gateway/app.py` — endpoints are `def`, not `async def`. RAG calls `llm.stream(...)` synchronously.

**Mitigation:**
1. Convert handlers to `async def` and use `httpx`/`asyncio` properly.
2. Add `--workers 4` (already in DEPLOYMENT.md but not enforced).
3. Long-term: move YOLO inference to a worker (Celery/RQ) and have OdontoX poll a job ID. Out of scope until traffic justifies it.

**Time-to-fix:** Async conversion: 1 day. Job queue: optional, multi-day.

---

## 🛠️ Maintainability

### R16 🟢 Stale documentation — `ReadAllProject.md` describes a future state that's already half-done
**What:** `ReadAllProject.md` section 5 talks about migrating logic from `recomendation-system/recommendation (1).py` and `add (1).py`. Those files don't exist anymore — their logic is in `python_ai_gateway/app.py`. The doc also doesn't mention the entire `python_ai_gateway` directory.

**Why it matters:** The next engineer (or LLM session) reads the plan and starts re-implementing things that already exist. Like the previous session almost did before the `INTEGRATION_START.md` was found.

**Evidence:** `ReadAllProject.md` sections 3.C, 5; vs `python_ai_gateway/app.py`.

**Mitigation:** Add a "Current state" pointer at the top of `ReadAllProject.md` referencing `INTEGRATION_STATUS.md`.

**Time-to-fix:** 30 minutes.

---

### R17 🟢 No tests for the integration layer
**What:** `python_ai_gateway/smoke_test.py` exists. There are no Jest/Mocha tests for the OdontoX backend, no integration tests for the providers, no unit tests for the mappers.

**Why it matters:** Refactoring becomes risky. The Phase 4 changes especially need tests to lock in correctness.

**Evidence:** `OdontoX/backend/tests/` exists but I did not verify content; the directory listing in the file inventory does not surface real tests.

**Mitigation:** SAFE_INTEGRATION_PLAN Phase 6.4 — add OdontoX smoke test.

**Time-to-fix:** 2 days for a meaningful baseline.

---

### R18 🟢 Mixed import styles in doctor_agent (relative vs absolute) compound the duplicate-copy problem
**What:** The original `Rag_Model/Rag_Model/doctor_agent/` uses absolute imports (`from doctor_agent.config import …`). The copy in `python_ai_gateway/doctor_agent/` uses relative imports (`from .config import …`). They cannot be the same code at runtime even if files match byte-for-byte.

**Why it matters:** Reinforces R9. Whichever location wins must use one import style.

**Evidence:**
- `Rag_Model/Rag_Model/doctor_agent/service.py:9-19`: `from doctor_agent.config import …`
- `python_ai_gateway/doctor_agent/service.py:9-18`: `from .config import …`

**Mitigation:** Standardize during Phase 1 (use relative imports — they make the package portable).

**Time-to-fix:** Included in Phase 1.

---

## 🩺 Clinical / liability

### R19 🟠 AI treatment plan is a static lookup table presented as clinical guidance
**What:** `python_ai_gateway/app.py:_TREATMENT_LOOKUP` is a hardcoded dict mapping condition → procedures + medications + duration. It returns medication names like "Antibiotic (Amoxicillin)" and "Painkiller (Ibuprofen)".

**Why it matters:**
- The RAG system has a strict no-medications policy that has been carefully implemented.
- The treatment-plan endpoint **violates that policy** by returning medication names directly.
- Improvement #6 plans to surface this in the UI. If shown to a patient, this is unauthorized medical advice and a serious liability.

**Evidence:** `python_ai_gateway/app.py:540-541, 545-546`.

**Mitigation:**
1. Remove medication names from the lookup table; replace with `"Consult your dentist for any prescription"`.
2. Keep procedure names (Composite Filling, Root Canal Therapy) — those are educational, not prescriptive.
3. Keep the daily schedule shape — but show "Procedure visit", "Follow-up visit", and a generic "Take medication as prescribed by your dentist".
4. Always render the AI disclaimer in the UI.
5. If a dentist signs off, they can write a real prescription via the existing `prescriptions` module.

**Time-to-fix:** 1 hour.

---

### R20 🟠 Public marketing chat ("support") and clinical RAG share the same surface but very different safety profiles
**What:** `/api/support/public/chat` is a rule-based JS bot that answers OdontoX product questions with no safety filter, no medication block, no language detection. It's labeled "support". A patient might mistake it for the clinical chat.

**Why it matters:** If product copy or links lead a patient to ask "I have tooth pain, what should I take?" on the public chat, the rule-based logic will return some default OdontoX product blurb — that's actually fine. But if Improvement #15 ever consolidates them, the safety filter must be re-applied. Today the boundary is implicit, not enforced.

**Evidence:** `OdontoX/backend/src/modules/support/providers/website-assistant.provider.js`.

**Mitigation:**
1. Document this as a *deliberate* boundary; do not converge them (Improvement #15 is correctly marked "Optional" + "Skip unless asked").
2. UI clarity: make sure the public marketing widget is visually different from the patient AI assistant.
3. Add a low-friction redirect: if the public bot detects a clinical-sounding query, respond with "For medical questions, please sign in and use the AI Dental Assistant".

**Time-to-fix:** 2 hours.

---

## Cross-cutting risks

### R21 🟡 Single point of failure: `python_ai_gateway` ⇒ degrades AI features
**What:** The Python gateway is one process. If it dies, all four AI capabilities fall back to mocks (good!) but the user experience is unmistakably poor.

**Why it matters:** Acceptable in dev. In production, you need at least uptime monitoring for the gateway.

**Mitigation:** Add a watchdog or systemd unit. Monitor `/health` and alert. Long-term: run two replicas behind a small load balancer.

**Time-to-fix:** 1 hour for systemd; 1 day for replication.

---

### R22 🟡 No backup strategy for either DB
**What:** No documented backup for MySQL `odontox` or PG `dental_agent_db`. No `mysqldump` or `pg_dump` cron, no migration archive, no test restoration.

**Why it matters:** Even in dev, irreversible loss of patient data is unacceptable.

**Mitigation:** Add `backup.sh` running nightly `mysqldump --single-transaction odontox > /backup/$(date)…` and similar for PG. Test restoration once.

**Time-to-fix:** 2 hours for the script + manual test.

---

## Summary table

| ID | Severity | Category | Title | Time-to-fix |
|---|---|---|---|---|
| R1 | 🔴 | Security | Live OpenAI key in `.env` | 10 min |
| R2 | 🔴 | Security | Postgres password in plaintext | 30 min |
| R3 | 🟠 | Security | No auth on Python gateway | 4 hrs |
| R4 | 🔴 | Database | Broken MySQL write-back in `service.py` | 10 min disable |
| R5 | 🟠 | Database | `db_sync.py` syntax + schema bugs | Decommission |
| R6 | 🟠 | Database | Cross-DB ID space conflict | Phase 4 fixes |
| R7 | 🟡 | Database | Two divergent booking domains | Phase 4 fixes |
| R8 | 🟠 | Integration | Image transfer via shared filesystem | 2 days |
| R9 | 🟡 | Integration | Duplicate doctor_agent directories | ½ day |
| R10 | 🟡 | Integration | Dead-code AI providers | 4 days to wire up |
| R11 | 🟠 | Concurrency | Phantom-booking race in Phase 4 design | Pre-empted by P4 |
| R12 | 🟡 | Concurrency | Slot version-bump bypass in agent | Pre-empted by P4 |
| R13 | 🟡 | Scalability | No `updated_at` columns | Future |
| R14 | 🟡 | Scalability | No rate limiting | 2 hrs |
| R15 | 🟡 | Scalability | Sync handlers in Python gateway | 1 day |
| R16 | 🟢 | Maintainability | Stale `ReadAllProject.md` | 30 min |
| R17 | 🟢 | Maintainability | No tests for integration layer | 2 days |
| R18 | 🟢 | Maintainability | Mixed import styles | Included in P1 |
| R19 | 🟠 | Clinical | Medication names in treatment plan | 1 hr |
| R20 | 🟠 | Clinical | Two chat surfaces, different safety | 2 hrs |
| R21 | 🟡 | Operations | Gateway is a SPOF | 1 hr → 1 day |
| R22 | 🟡 | Operations | No DB backups | 2 hrs |

---

## Top 5 to fix this week

1. **R1** — rotate the OpenAI key (10 min).
2. **R4** — disable the broken MySQL write-back (10 min).
3. **R2** — change Postgres password (30 min).
4. **R19** — strip medication names from treatment-plan endpoint (1 hr).
5. **R3** — add internal-auth header on Python gateway (4 hrs).

Total: under one engineer-day, removes the highest-severity surface area.

---

## Appendix — Risks I considered but did NOT escalate

These are technically issues but didn't make the cut as "critical":

- **OdontoX uses Sequelize raw queries in `ai.service.js`.** Slightly inconsistent with model-style queries elsewhere. Cosmetic.
- **No migration tooling visible.** Schema is in a single SQL file. Sequelize-cli or Knex would be nicer. Not a current risk.
- **`messages.body` is `TEXT` and message content is also stored as JSON in `messages.content` (via `message.store.js`).** Possible duplication. Need to trace `message.store.js` to confirm — out of scope here.
- **`activity_logs` only stores `action` (varchar 80) — no payload or actor IP.** Sufficient for now.
- **`reports.report_text` is `LONGTEXT` JSON** — works but no schema validation. Acceptable.
- **`oauth_subject` and `password_hash` both nullable** — needed for dual-mode auth. Fine.

These are good code-review notes, not roadblocks.
