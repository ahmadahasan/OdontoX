# Request / Response Examples

Real endpoint shapes from controllers and smoke tests.

## 1) Login
**POST** `/api/auth/login`

Request:
```json
{"email":"user@example.com","password":"secret"}
```

Response shape (`auth.controller.js:56-60`):
```json
{"success":true,"message":"Login successful","data":{"user":{},"token":"..."}}
```

## 2) X-ray Analyze in Chat
**POST** `/api/chats/:chatId/analyze-xray` (`multipart/form-data`, field `image`)

Response contains message payload trio (`chat.service.js:364-373`):
```json
{
  "success": true,
  "data": {
    "upload_message": {},
    "report_message": {"content":{"annotated_image_url":"/api/reports/:id/annotated-image","pdf_export_url":"/api/reports/:id/pdf"}},
    "export_message": {}
  }
}
```

## 3) Streaming Chat
**POST** `/api/ai/chat-stream`

Request body (`ai.controller.js:191-200`):
```json
{"question":"...","chat_history":[{"role":"user","content":"..."}]}
```

Response: `text/event-stream` (`ai.controller.js:201-206`).

## 4) Treatment Plan Suggestion
**POST** `/api/ai/treatment-plan`

Request:
```json
{"ai_run_id":123}
```
or
```json
{"detections":[{"condition_name":"Caries","confidence":0.92,"x":0.1,"y":0.1,"w":0.4,"h":0.35}],"patient_age":27}
```

The `ai_run_id` path resolves to enriched findings (incl. bbox) via
`getAiRunFindings` (`ai.service.js:361-396`). The inline `detections` array
accepts any subset of `{condition_name, confidence, x, y, w, h, points}` —
the planner uses bbox for area-weighted severity when present, otherwise
falls back to confidence-only.

Response (`ai.controller.js:180-184`, gateway `app.py:1727-1758`):
```json
{
  "success": true,
  "message": "Treatment plan generated successfully",
  "data": {
    "status": "success",
    "ai_report": {
      "detected_issue": "Caries",
      "procedures": [
        "Emergency evaluation + pain management",
        "Root canal treatment",
        "Root canal obturation + temporary restoration",
        "Permanent crown placement"
      ],
      "medications": ["prescribed medication as directed by your dentist"]
    },
    "daily_schedule": [
      {"date": "2026-05-16", "tasks": ["Session 1: Emergency evaluation + pain management"]},
      {"date": "2026-05-18", "tasks": ["Session 2: Root canal treatment"]}
    ],
    "clinical_report": {
      "patient_age": 27,
      "overall_risk": 3,
      "patient_status": "Low Risk",
      "findings": [
        {"condition": "caries", "count": 1, "priority": "High",
         "recommended_action": "Root canal / possible extraction",
         "risk_score": 3, "max_confidence": 0.92}
      ]
    },
    "estimated_sessions": 4,
    "treatment_phases": ["Stabilization"],
    "session_plan": [
      {"session_number": 1, "phase": "Stabilization",
       "target_condition": "Caries", "target_severity": "severe",
       "target_count": 1,
       "title": "Emergency evaluation + pain management",
       "steps": ["Clinical examination and pain assessment", "..."],
       "estimated_minutes": 30, "suggested_date": "2026-05-16",
       "reasoning": "Severe decay can involve the dental pulp ..."}
    ],
    "estimated_duration": "approximately 4 weeks",
    "priority_order": ["Caries (severe)"],
    "follow_up_requirements": [
      "6-month clinical and radiographic review",
      "Annual periapical radiograph"
    ],
    "clinical_reasoning": "Severe finding(s) (caries) require urgent stabilization ..."
  }
}
```

`ai_report`, `daily_schedule`, `clinical_report` are kept stable for the
existing `ChatAssistantPage.tsx` UI. The other fields are additive — see
`docs/flows/treatment_plan_flow.md` for the full planner architecture.

## 5) Internal AI Booking
**POST** `/api/internal/ai-bookings`
Headers: `X-Internal-Auth`

Request (`internal.controller.js:26-27`):
```json
{"booking_grant_token":"...","dentist_id":1,"slot_date":"2026-05-20","start_time":"10:00:00"}
```

Success response (`internal.controller.js:58-68`):
```json
{"success":true,"message":"Appointment booked successfully via AI agent","data":{"appointment_id":1,"slot_id":2,"patient_id":3,"dentist_id":4,"status":"confirmed"}}
```

## 6) Python RAG Chat
**POST** `http://<py>/ai/chat-rag`

Request model (`python_ai_gateway/app.py:492-497`):
```json
{"query":"What is caries?","chat_history":[],"xray_context":null,"conv_id":"optional"}
```

Response fields (`app.py:595-600`):
```json
{"response":"...","is_dental":true,"is_medication_blocked":false,"conv_id":"optional"}
```

See [[docs/flows/rag_chat_flow.md]].
