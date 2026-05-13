# X-ray Analysis Flow

## What
Panoramic xray upload, AI run, report generation, annotated image and PDF access.

## Flow
1. Frontend uploads image to `/api/chats/:chatId/analyze-xray` (`ChatAssistantPage.tsx:540-554`).
2. Backend chat service creates Xray record (`chat.service.js:307-312`) via `createXray` (`xray.service.js:37-58`).
3. AI pipeline runs (`ai.service.js:200-235`):
   - detection via provider (`yolo.provider.js:24-36`)
   - ai_run + detections persisted (`ai.service.js:144-198`)
   - annotated SVG generated in `uploads/analyses` (`ai.service.js:9,91-97,203-206`)
   - report persisted (`report.service.js:29-64`)
4. Chat messages include links:
   - `/api/reports/:id/annotated-image`
   - `/api/reports/:id/pdf`
   (`chat.service.js:343-357`)
5. Frontend renders and opens links with `toApiUrl` (`ChatAssistantPage.tsx:173-208`).

## Storage
- Original upload: `uploads/xrays/` (`config/multer.js:6-7`)
- Annotated output: `uploads/analyses/` (`ai.service.js:9`)
- PDF: generated in memory (`report.service.js:146-215`)

## Risks
- URL prefix duplication risk on generated report links.
- Python YOLO fallback to mock when disabled/failing.

See [[docs/flows/treatment_plan_flow.md]].
