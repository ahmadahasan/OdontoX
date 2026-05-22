# RAG Chat Flow

## What
Patient chat can run in streaming (SSE) or non-streaming mode. The current
patient chatbot path is:

React frontend -> Node/Express backend -> FastAPI Python AI gateway -> patient
semantic router / conversation state -> RAG retrieval -> ChatOpenAI -> safety
sanitization -> response.

The patient chatbot is separate from Doctor AI, Customer Care, Treatment Plan,
Recommendations, Scheduling, X-ray analysis, and PDF/export flows.

## Frontend to Backend Flow
1. The React Patient AI Assistant sends text questions from
   `ChatAssistantPage.tsx`.
2. The frontend first attempts `POST /api/ai/chat-stream` with:
   - `question`
   - `chat_id`
   - recent `chat_history`
3. If streaming is unavailable, the frontend falls back to
   `POST /api/chats/:chatId/assistant-message`.
4. The stream path now persists streamed user and assistant turns through the
   backend so refreshed chats and later turns can recover context from the DB.

## Backend Flow
Streaming path:
- `chatStreamHandler` loads latest X-ray context with `loadLatestAnalysisForChat`.
- It uses server history when present; otherwise it preserves the non-empty
  frontend `chat_history`.
- It logs only safe diagnostics: chat id, history lengths, and last two roles.
- It forwards the request to `streamDentalAssistantReply`.
- It accumulates the SSE body and persists the assistant text after stream
  completion.

Non-stream path:
- `createAgentMessage` persists the user turn first.
- It builds a DB-backed text history window and logs safe history diagnostics.
- It calls `generateDentalAssistantReply`.
- It persists the assistant reply.

## Python Gateway Routing
Both `/ai/chat-rag` and `/ai/chat-rag/stream` use the same patient routing
shape:

1. Deterministic medication guard runs first.
2. High-confidence greetings/smalltalk are handled before refusal.
3. The legacy scope classifier computes the old route.
4. Conversation state is built from recent chat history, X-ray context, and the
   latest query.
5. If `PATIENT_SEMANTIC_ROUTER=true`, an LLM JSON router computes a semantic
   route.
6. The final route is selected:
   - `medication_guard`
   - `refuse_unrelated`
   - `dental_rag`
7. If semantic routing is unavailable or low-confidence, routing falls back to
   the current classifier.
8. If the thread is already dental/X-ray and the latest message is ambiguous,
   the gateway prefers `dental_rag` unless the message is clearly unrelated or
   medication-related.

## Conversation State
The gateway builds compact state for each patient request:

| Field | Purpose |
|---|---|
| `mode` | `dental`, `xray_discussion`, or `unknown`; indicates current thread topic |
| `latest_xray_context_available` | true when detections/report context is available |
| `active_findings` | compact list of active X-ray condition names |
| `summary` | short safe summary of recent thread and X-ray context |
| `latest_question` | latest user query, capped for routing/prompting |
| `followup_intent` | lightweight follow-up intent such as severity concern, next steps, reassurance, urgency, clarification, full explanation request, or new question |
| `findings_previously_discussed` | true when recent history already discussed X-ray results |
| `full_findings_requested` | true when the user explicitly asks for all findings/details |
| `concise_answer_mode` | true for follow-ups in an X-ray discussion where findings were already discussed and full details were not requested |

## Semantic Router Phase 1
The Phase 1 router is feature-flagged:

```text
PATIENT_SEMANTIC_ROUTER=false
```

When enabled, the Python gateway calls a small LLM JSON classifier using the
conversation state. Output:

```json
{
  "route": "dental_rag | refuse_unrelated | medication_guard",
  "confidence": 0.0,
  "reason": "short explanation",
  "uses_context": true
}
```

Confidence handling:
- semantic route is used when confidence is high enough;
- unavailable/low-confidence router falls back to the old classifier;
- clearly unrelated legacy positives still refuse;
- medication requests never go to unrestricted RAG.

Safe routing logs include:
- `old_route`
- `semantic_route`
- `final_route`
- `confidence`
- `uses_context`
- `history_len`
- last two roles only
- `conversation_state.mode`
- X-ray context availability
- dental-history/follow-up/out-of-scope booleans

Logs do not include message contents, image payloads, secrets, or private
detection details.

## Conversational Follow-ups
Follow-up behavior is designed to avoid report regeneration.

For X-ray follow-ups where findings were already discussed:
- severity questions such as `هل حالتي خطيرة؟` get short cautious reassurance
  and dentist follow-up guidance;
- next-step questions such as `شو أعمل؟` get practical actions without
  repeating the full findings;
- clarification questions explain only the referenced point;
- full details are repeated only when explicitly requested, such as
  `اشرح كل النتائج`, `اعطني التفاصيل`, or `what were the findings`.

The response policy is injected into the RAG prompt together with conversation
state. The AI-assisted disclaimer is expected during initial/full X-ray
explanations and only occasionally on follow-ups when uncertainty or image
interpretation is central to the answer.

## Tone and Language
Patient tone polish is handled through prompt policy, not routing changes:

- keep answers concise, calm, practical, and patient-friendly;
- prefer natural conversational Arabic/English over formal medical templates;
- avoid repeated invitation closings such as `إذا كان لديك أي استفسارات أخرى`
  or `if you have any other questions`;
- avoid repeating dentist-referral phrasing multiple times in the same answer;
- Arabic input should produce Arabic output, English input should produce
  English output, and mixed-language input follows the dominant language while
  tolerating Arabic dialect.

## Streaming Safety
The Python `/ai/chat-rag/stream` route is SSE-framed but currently buffered:

1. The gateway accumulates full LLM output.
2. `remove_medication_from_response()` runs.
3. `_sanitize_patient_rag_response()` runs.
4. The sanitized response is emitted as one `data: ...` event.
5. `[DONE]` is emitted.

Raw model tokens are not sent to the client before sanitization.

## Safety Layers
- Deterministic medication/prescription/dosage guard before routing.
- RAG prompt forbids medication names, dosages, prescriptions, and final
  diagnosis claims.
- Post-generation sanitizer strips common medication/dosage language and
  softens final-diagnosis wording.
- Clearly unrelated requests receive a dental-only refusal.
- Arabic and English refusals/safety replies follow the latest message language.

## Validation Summary
Validated behavior:
- Patient greeting: `مرحبا`, `hi`, and `كيف حالك` return greeting/smalltalk
  responses.
- X-ray follow-ups: `اشرحلي النتيجة`, `هل حالتي خطيرة؟`, `شو أعمل؟`.
- Non-X-ray dental follow-ups: `طاحونتي بتوجعني`, `هل أراجع طبيب؟`,
  `شو الخطوة الجاية؟`.
- Patient unrelated request after dental context: `write code for me` still
  refuses.
- Patient medication request: `شو دواء وجع الاسنان` returns medication safety
  refusal.
- Arabic dialect and mixed-language cases route to dental RAG when dental
  context is present.
- Stream and non-stream routes use aligned routing and safety logic.

## Current Limitations
- The old heuristic classifier still exists as fallback.
- Follow-up intent uses lightweight patterns, not a full intent model.
- Streaming is buffered SSE, not token streaming.
- Language detection is heuristic.
- The semantic router requires `OPENAI_API_KEY` and is off by default.
- Future Phase 2 can reduce deterministic lists after observing semantic router
  logs in production-like traffic.

See [[docs/architecture/ai_gateway_architecture.md]] and
[[docs/deployment/environment_variables.md]].
