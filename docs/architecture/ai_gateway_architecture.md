# AI Gateway Architecture

## What
FastAPI app that hosts:
- YOLO X-ray analysis endpoints (path-based + multipart)
- RAG chat endpoints (sync + streaming SSE)
- Multi-session treatment-plan generator
- Mounted scheduling sub-application

## Why
Separates Python AI/runtime dependencies from the Node business API. The
gateway is also where the source scripts in `recomendation-system/` live
as **integrated logic** — not as separate Flask processes.

## How
- App init: `python_ai_gateway/app.py:70`.
- Internal auth middleware: `app.py:98-115` (optional, env-controlled).
- Request-id middleware: `app.py:118-144`.
- YOLO endpoints (sync `analyze-xray` + `analyze-xray-multipart`): `app.py:147-382`.
- RAG initialization (Chroma + HuggingFace embeddings + ChatOpenAI): shared lazy/warmup path in `python_ai_gateway/app.py`.
- Patient chat endpoints (sync + SSE stream): `/ai/chat-rag` and `/ai/chat-rag/stream`.
- Patient chat routing: deterministic medication guard, greeting/smalltalk handling, conversation state builder, optional semantic router, legacy classifier fallback, RAG prompt policy, and post-generation sanitizer.
- Doctor clinical chat endpoint: `POST /ai/doctor-chat-rag` in `python_ai_gateway/app.py`, using a separate `DOCTOR_SYSTEM_PROMPT`, Doctor-specific medication guard/sanitizer, red-flag escalation, and out-of-domain refusal.
- **Treatment plan section** (severity scoring + clinical engine + multi-session planner): `app.py:792-1758`.
- Scheduling agent mount: `app.py:1760+`.

## Patient Chatbot Architecture
Patient chat uses a layered pipeline:

```text
React Patient AI Assistant
  -> Node/Express backend
  -> FastAPI Python gateway
  -> deterministic safety guards
  -> conversation state builder
  -> optional semantic router
  -> legacy classifier fallback
  -> RAG retrieval + ChatOpenAI
  -> post-generation sanitizer
  -> JSON or buffered SSE response
```

The patient chatbot is isolated from Doctor AI, Customer Care, Treatment Plan,
Recommendations, Scheduling, X-ray analysis, and PDF/export behavior.

### Patient Semantic Router Phase 1
The semantic router is controlled by:

```text
PATIENT_SEMANTIC_ROUTER=false
PATIENT_ROUTER_MODEL=gpt-4o-mini
PATIENT_ROUTER_TIMEOUT=3
PATIENT_ROUTER_MAX_RETRIES=0
```

Default is `false`, so deployments preserve fallback behavior unless the router
is deliberately enabled.

Final route values:

| Route | Behavior |
|---|---|
| `medication_guard` | deterministic medication/prescription/dosage refusal |
| `refuse_unrelated` | dental-only refusal for clearly unrelated requests |
| `dental_rag` | proceed to patient RAG/LLM |

Routing order:
1. Medication guard runs first and does not allow unrestricted RAG.
2. High-confidence greetings/smalltalk are handled before out-of-scope refusal.
3. The legacy classifier computes `old_route`.
4. The conversation state builder summarizes the current thread.
5. If enabled and available, the semantic router returns JSON route,
   confidence, reason, and `uses_context`.
6. High-confidence semantic routes are used.
7. Low-confidence/unavailable semantic routing falls back to the old classifier.
8. Ambiguous messages in an existing dental/X-ray thread prefer `dental_rag`
   unless the old classifier marks the message clearly unrelated.

Safe router logs include `old_route`, `semantic_route`, `final_route`,
`confidence`, `uses_context`, history length, last two roles only, mode,
X-ray-context availability, dental-history flag, follow-up flag, and
out-of-scope flag. Logs do not include message contents, image payloads,
secrets, or private detection details.

### Conversation State
The patient gateway builds this compact state per request:

| Field | Purpose |
|---|---|
| `mode` | `dental`, `xray_discussion`, or `unknown` |
| `latest_xray_context_available` | whether X-ray findings/report context is present |
| `active_findings` | compact finding labels from the current X-ray context |
| `summary` | bounded thread summary for routing/prompting |
| `latest_question` | latest user text, bounded |
| `followup_intent` | severity concern, next steps, reassurance, urgency, clarification, full explanation request, general follow-up, or new question |
| `findings_previously_discussed` | whether recent history already discussed X-ray results |
| `full_findings_requested` | whether the user explicitly asks for all details/findings |
| `concise_answer_mode` | follow-up mode that discourages repeated report dumps |

### Follow-up Response Policy
For X-ray discussion follow-ups, the gateway injects a response policy before
the RAG user message:

- answer the latest question directly;
- do not repeat all findings unless explicitly requested;
- for `هل حالتي خطيرة؟`, give short cautious reassurance and dentist follow-up;
- for `شو أعمل؟`, give practical next steps without medication suggestions;
- for `اشرح كل النتائج` or `what were the findings`, allow full details;
- avoid repeating the AI-assisted disclaimer on every follow-up.
- use a concise, natural, calm, practical tone and avoid repeated template
  closings or repeated dentist-referral wording.

### Streaming and Persistence
The stream path and non-stream path now share the same Python routing logic.
Backend stream handling:

- sends `chat_id` and recent `chat_history`;
- uses DB/server history when non-empty, otherwise preserves frontend history;
- persists streamed user and assistant turns;
- accumulates the Python SSE body for persistence;
- logs only safe history counts and last two roles.

Python `/ai/chat-rag/stream` is buffered SSE rather than raw token streaming:
it accumulates the full model output, runs medication removal and patient safety
sanitization, then emits one sanitized SSE `data:` event plus `[DONE]`.

## RAG Startup Warmup
Treatment Plan is intentionally independent from RAG initialization. The
deterministic `/ai/treatment-plan` route stays fast and does not wait for
Chroma, HuggingFace embeddings, or ChatOpenAI setup.

RAG/chatbot components can be warmed at Python gateway startup with:

```text
RAG_STARTUP_WARMUP=true|false
RAG_STARTUP_WARMUP_MODE=background|blocking
```

Modes:
- `false`: keeps lazy behavior. RAG initializes when the first patient or doctor RAG chat endpoint needs it.
- `background`: gateway starts normally, then initializes RAG in a background thread. Treatment Plan and other deterministic endpoints remain available while warmup runs.
- `blocking`: gateway startup waits for RAG initialization before readiness completes. Use only when deployment readiness should mean RAG is fully loaded.

The startup warmup path and the first chat request share one initialization
lock, so a chat request arriving during warmup waits on the same initialization
instead of starting a duplicate Chroma/HuggingFace/OpenAI load. If warmup is
disabled or fails, `/ai/chat-rag`, `/ai/chat-rag/stream`, and
`/ai/doctor-chat-rag` still attempt lazy initialization when called.

`/health` exposes RAG visibility:
- `rag_initialized`
- `rag_initializing`
- `rag_warmup_enabled`
- `rag_warmup_mode`
- `rag_last_error`
- `rag_status`

Recommended local/prod default:

```text
RAG_STARTUP_WARMUP=true
RAG_STARTUP_WARMUP_MODE=background
```

Restart the Python gateway after changing these values.

## Doctor AI Assistant Direction
Doctor AI Assistant Phase A should reuse the gateway's X-ray analysis capability through the Node backend provider layer, but it must remain a separate doctor-owned workflow:

- Do not call patient `/api/chats` directly for doctor AI.
- Do not store doctor standalone uploads in patient `xrays`.
- Store doctor-private analysis metadata/results in `doctor_ai_analyses` or equivalent.
- Limit doctor analysis visibility to the owning doctor and admins.
- Add admin review only for submitted doctor model feedback.
- Doctor chatbot Phase B minimal now uses a separate doctor clinical RAG endpoint/prompt. It does not reuse the patient chat prompt or patient `/api/chats`.
- Doctor chatbot responses follow the dominant language of the doctor's latest message: Arabic question -> Arabic clinical response; English question -> English clinical response.
- The doctor prompt avoids overclaiming severity unless severity exists in the analysis context, and uses cautious clinical wording such as `suggestive of`, `may indicate`, `requires clinical correlation`, and `based on the AI findings`.
- Medication safety is stricter than general clinical discussion: Doctor AI does
  not provide medication names, dosages, prescription instructions, drug
  classes, or patient-specific regimens. Medication requests are blocked before
  RAG/LLM and post-generation output is sanitized.
- Red flags for facial swelling + fever + difficulty swallowing trigger a
  Doctor-specific urgent escalation response. The canonical structure is:
  urgent priority paragraph, after-stabilization exam/imaging plan,
  source-control/drainage consideration, and medication selection only by the
  in-person clinician using local guidelines. Duplicate red-flag paragraphs are
  stripped after generation.
- Out-of-domain requests such as coding, politics, finance, weather, or recipes
  receive a Doctor AI dental clinical-support refusal.
- Patient chatbot behavior is separate and is not changed by Doctor AI safety
  refinements.

## Safety Architecture
AI safety is layered rather than prompt-only:

| Layer | Patient Chatbot | Doctor AI |
|---|---|---|
| Deterministic pre-guard | medication/prescription/dosage guard before routing | medication/name/dosage/regimen guard before RAG |
| Routing/scope | semantic router Phase 1 + legacy fallback + context preference | doctor clinical domain guard + out-of-domain refusal |
| RAG/LLM | dental RAG with conversation state and response policy | clinical RAG with doctor-private analysis context |
| Post-generation | medication/dosage removal and final-diagnosis softening | medication/dosage/name/prescription sanitizer |
| Emergency logic | prompts mention urgent dental red flags for patient guidance | facial swelling + fever + swallowing difficulty escalation with deduplication |

Both systems preserve no-medication-prescribing behavior. Patient output also
softens final-diagnosis claims; Doctor AI avoids claiming the AI is a final
diagnosis authority and keeps clinical-correlation language.

## Validation Summary
Current summarized validation scenarios:

- Patient greeting: `مرحبا` routes to greeting.
- Patient dental pain follow-up: `طاحونتي بتوجعني` then `هل أراجع طبيب؟`
  routes to `dental_rag`.
- Patient X-ray follow-up: `هل حالتي خطيرة؟` and `شو أعمل؟` use contextual
  concise-answer mode.
- Patient unrelated request: `write code for me` routes to refusal.
- Patient medication request: `شو دواء وجع الأسنان؟` routes to medication
  guard.
- Doctor clinical reasoning: dental treatment-planning questions still proceed
  to Doctor RAG/LLM.
- Doctor red-flag emergency: facial swelling + fever + difficulty swallowing
  returns one urgent escalation and one after-stabilization plan.
- Doctor medication request: exact antibiotic/dosage requests return a refusal
  with no medication names, dosages, or regimens.
- Doctor out-of-domain request: coding requests return a Doctor AI scope
  refusal.

## Treatment Plan Internals
The treatment-plan section is the largest single subsystem in the gateway.
It composes three pieces of logic into one endpoint:

| Sub-stage | Helper(s) | Source of design |
|---|---|---|
| Per-detection severity | `_severity_for_detection` (`app.py:863-894`) | `recomendation-system/recommendation.py` (area×conf, rescaled to normalized bbox) |
| Clinical report (findings / risk / status) | `_generate_clinical_report` (`app.py:913-987`) | Verbatim port of `recommendation.py.generate_clinical_report` |
| Treatment templates (per condition × severity blueprint) | `TREATMENT_TEMPLATES` (`app.py:1012-1351`) | Designed in this project — extends the static `add.py` lookup into multi-session pathways with phase / priority / wait_days |
| Routine-recall fallback | `_ROUTINE_VISIT_ITEM` (`app.py:1353-1382`) | New, used when no findings flagged |
| Item building + timeline assembly | `_build_treatment_items`, `_build_session_timeline` (`app.py:1418-1533`) | New, orders chains by priority + buffers between conditions |
| Summary helpers | `_estimate_duration`, `_build_priority_order`, `_build_treatment_phases`, `_build_follow_up_list`, `_build_clinical_reasoning` (`app.py:1535-1659`) | New |
| Backward-compat shaping | `_build_legacy_ai_report`, `_build_legacy_daily_schedule` (`app.py:1662-1705`) | Preserves the existing `ChatAssistantPage.tsx` contract |
| Endpoint | `treatment_plan` (`app.py:1727-1758`) | Composes all of the above |

See [[docs/flows/treatment_plan_flow.md]] for the full request → response journey.

## Dependencies
- `ultralytics` for YOLO inference.
- `langchain_openai`, `langchain_chroma`, `langchain_huggingface` (+ `langchain-community` for back-compat).
- `chromadb` for vector store persistence.
- `sentence-transformers` for the multilingual MiniLM embedding model.
- `OPENAI_API_KEY` required for RAG + agent model usage.
- `psycopg` (PostgreSQL) for the scheduling agent's local tables.
- `pymysql` for optional MySQL read-through in the agent.

Standardized venv: `E:\Project_Chatbot\.venv-gateway` (Python 3.13, 211 packages, mirrors `E:\MLNN_Project_2025\venv` 1:1).

## Risks
- RAG initialization failure returns 503 at runtime for RAG chat endpoints, but Treatment Plan remains available because it does not depend on RAG.
- Unauthenticated exposure risk if internal auth is disabled and the service is publicly reachable.
- Streaming responses rely on the client honoring SSE framing (`data: ...\n\n` + `[DONE]`).
- Treatment-plan response shape is large — keep `treatment-plan.mock.js` in lockstep so dev/local mode does not diverge.
- Patient Phase 1 still keeps the old heuristic gate as fallback, follow-up
  intent remains lightweight, streaming is buffered SSE rather than token
  streaming, and language detection is heuristic. Phase 2 should strengthen
  semantic authority, memory summaries, and retrieval/reranking.

## Related
[[docs/ai/module_map.md]], [[docs/flows/xray_analysis_flow.md]], [[docs/flows/rag_chat_flow.md]], [[docs/flows/treatment_plan_flow.md]]
