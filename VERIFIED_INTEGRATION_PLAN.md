# Verified Integration Plan

Based on audit of the current codebase and validation of existing implementation, this plan outlines the safest, most realistic path to complete integration while preserving working systems and minimizing risk.

## Current State Validation
The audit confirms that significant progress has already been made toward the integration goals outlined in `ReadAllProject.md`:
- Python AI gateway (`python_ai_gateway/`) is fully implemented with all four endpoints
- Adapter layer exists in `OdontoX/backend/src/integration/`
- Feature flags for AI services are implemented and functional
- YOLO and RAG AI capabilities are already integrated into real user flows
- The core architecture follows PROJECT_RULES principles (adapters over rewrites, minimal invasive changes)

## Corrected Integration Order

### Phase 0: Safety Baseline (Completed - Verify)
**Status:** Should already be complete based on audit
- [ ] Rotate OpenAI API key (if not already done)
- [ ] Verify root `.gitignore` includes `**/.env`
- [ ] Confirm broken MySQL write-back is disabled via `_SYNC_ENABLED = false`
- [ ] Verify PostgreSQL password is not exposed in committed files

### Phase 1: Eliminate Duplicated Doctor Agent
**Status:** Requires action
- Keep `python_ai_gateway/doctor_agent/` as canonical (it's the live version)
- Delete `Rag_Model/Rag_Model/doctor_agent/` after backing up `db_sync.py` for reference
- Update any documentation referencing the old location
- **Verification:** Smoke test passes and scheduling agent remains accessible

### Phase 2: Free Wins - History and Config
**Status:** Requires action
- Create `OdontoX/backend/src/config/env.js` with centralized PyAI configuration
- Refactor all providers and integration client to use this config
- Implement windowed chat history passage to RAG endpoint (last 8 turns)
- **Verification:** Feature flags work correctly; RAG references previous conversation turns

### Phase 3: Wire Remaining Providers (Additive, Off by Default)
**Status:** Requires action
**Treatment Plan Endpoint (2 days):**
- Add `POST /api/ai/treatment-plan` in `ai.routes.js` with auth middleware
- Create handler that resolves detections and calls `getTreatmentPlan`
- Add "Generate suggested plan" button to report card in `ChatAssistantPage`
- Render result as new chat message (do not persist to MySQL yet)
- Default `USE_PY_AI_TREATMENT_PLAN_SERVICE=false`

**Scheduling Agent Proxy (2 days):**
- Add `POST /api/ai/scheduling/chat` in `ai.routes.js` with auth, phone, and role middleware
- Handler builds request from JWT user data and calls `getSchedulingReply`
- Initially expose as read-only Q&A (disable booking tool in agent)
- Default `USE_PY_AI_SCHEDULING_SERVICE=false`
- **Verification:** Both endpoints return 200 with mocks when off; real responses when on

### Phase 4: Reverse Booking Direction (MySQL Source of Truth)
**Status:** Requires action - This is the critical architectural correction
**OdontoX Side:**
- Add internal-only endpoint `POST /api/internal/ai-bookings`
- Protected by shared header `X-Internal-Auth`
- Wraps existing `bookAppointment` service (finds/creates slot, books it)
- Returns appointment details on success

**Python Side:**
- Update `create_booking` in `doctor_agent/service.py`:
  1. Call OdontoX `/api/internal/ai-bookings` FIRST
  2. Only if successful, write to PostgreSQL (as transient state/log)
  3. On OdontoX failure, return error to agent (no PG write)
  4. Implement retry logic with exponential backoff for transient failures

**Read Side:**
- Replace PG queries in agent tools (`find_doctors`, `doctor_profile`, etc.) with direct MySQL reads via SQLAlchemy
- Implement 60-second in-memory TTL cache for query results
- **Verification:** AI bookings appear in OdontoX UI; slot versioning works correctly; phantom bookings prevented

### Phase 5: Decommission Broken Sync Layer
**Status:** Requires action (after Phase 4 stability)
- Delete `Rag_Model/Rag_Model/doctor_agent/db_sync.py`
- Remove corresponding imports and calls (if not already done in Phase 1)
- Optionally drop unused PG domain tables or leave as harmless artifacts
- **Verification:** No references to `db_sync` or sync functions remain

### Phase 6: Hardening (Parallelizable)
**Status:** Requires action
1. **Internal Auth Header** (½ day):
   - Add `X-Internal-Auth` verification in Python gateway middleware
   - Send header from `python-ai.client.js`
   - Default bind to `127.0.0.1` only

2. **Multipart Image Upload** (2 days):
   - Add `/ai/analyze-xray-multipart` endpoint accepting `multipart/form-data`
   - Keep path-based endpoint for backward compatibility
   - Switch via `PY_AI_USE_MULTIPART` env flag

3. **Streaming RAG** (2 days):
   - Add `/ai/chat-rag/stream` endpoint returning Server-Sent Events
   - Update Node and frontend to handle incremental rendering
   - Default flag off, fall back to non-streaming

4. **OdontoX Smoke Test** (1 day):
   - Create script testing auth → chat → upload → analyze → ask flow
   - Verify end-to-end functionality with real AI services

### Phase 7: Optional - LangGraph State Persistence
**Status:** Optional enhancement
- Add `PostgresSaver` to agent using dedicated database/schema
- Use `patient_phone` as `thread_id` (remove uuid4 fallback)
- **Verification:** Cross-request context persists for same patient

## Low-Risk Integration Strategy
1. **Preserve Working Systems:** Never disable existing functionality without verified replacement
2. **Feature Flags First:** All new capabilities behind flags, defaulting to off/mock
3. **Additive Changes:** New endpoints, services, and flows added without removing old ones
4. **Database Safety:** MySQL remains source of truth; PG used only for transient state
5. **Incremental Verification:** Each phase complete and verified before proceeding
6. **Rollback Paths:** Every change has immediate rollback mechanism (flags, guards)

## Minimal Rewrite Approach
- **Zero Rewrites:** No existing working code paths are rewritten
- **Adapter Pattern:** All AI integration continues through provider abstraction layer
- **Extension Only:** New capabilities added via new endpoints and controllers
- **Configuration Centralization:** Env vars moved to single source of truth
- **Leverage Existing:** Use current `bookAppointment` service rather than reimplementing

## Production-Safe Roadmap Summary
**Immediate (Days 1-2):**
- Safety baseline verification
- Eliminate duplicated doctor agent
- Implement history passage and centralized config

**Short-Term (Days 3-8):**
- Wire treatment plan and scheduling providers behind feature flags
- Verify both work with mock and real AI backend

**Medium-Term (Days 9-14):**
- Implement reverse booking direction (agent → OdontoX endpoint)
- Verify MySQL source of truth preserved
- Decommission broken sync layer

**Long-Term (Days 15-25):**
- Implement hardening measures (auth, multipart, streaming, smoke test)
- Optional LangGraph persistence

**Key Milestones:**
- **End of Week 1:** Safety baseline + duplicated agent cleanup + history/config
- **End of Week 2:** Treatment plan and scheduling endpoints wired (flag-controlled)
- **End of Week 3:** Booking direction reversed, MySQL source of truth restored
- **End of Week 4:** Hardening measures complete, system production-ready

This plan maintains strict adherence to PROJECT_RULES while delivering a verified path to complete integration based on the actual implemented state rather than outdated documentation.