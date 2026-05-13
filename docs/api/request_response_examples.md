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

Request body (`ai.controller.js:186-195`):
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
{"detections":[{"condition_name":"Caries","confidence":0.9}]}
```

Response (`ai.controller.js:174-178`):
```json
{"success":true,"message":"Treatment plan generated successfully","data":{"status":"success","ai_report":{},"daily_schedule":[]}}
```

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
