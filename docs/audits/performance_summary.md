# Performance Summary

## Observed Performance-sensitive Paths
- YOLO inference in python gateway (`app.py:193-199`, `243-249`).
- RAG retrieval + LLM generation (`app.py:561-589`).
- SSE stream handling in backend and frontend (`ai.controller.js:207-221`, `ChatAssistantPage.tsx:593-614`).
- Booking atomic slot update (`appointment-booking.service.js:28-45`).

## Strengths
- Booking uses conflict-safe update-before-insert pattern.
- Streaming path supports graceful fallback.

## Risks
- No explicit DB pool tuning in backend config.
- No explicit instrumentation/metrics pipeline found.
- RAG/LLM latency varies by model and network.

## Needs Verification
- Throughput/latency SLOs and benchmark baselines are not present in repository.
