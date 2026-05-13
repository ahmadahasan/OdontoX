# API Endpoints Inventory

All backend endpoints are mounted under `/api` (`/OdontoX/backend/src/app.js:24`).

## Public / Auth / Profile
| Method | Path |
|---|---|
| GET | `/api/health` |
| GET | `/api/debug` |
| POST | `/api/auth/register` |
| POST | `/api/auth/doctors` (admin) |
| POST | `/api/auth/login` |
| GET | `/api/auth/me` |
| POST | `/api/auth/google` |
| POST | `/api/users/complete-profile` |
| GET | `/api/profile` |
| PUT | `/api/profile` |
| GET | `/api/profile/picture` |
| GET | `/api/profile/picture/:userId` |
| PUT | `/api/profile/password` |
| GET/PUT | `/api/settings/privacy` |

## Chat / AI Assistant
| Method | Path |
|---|---|
| POST/GET | `/api/chats` |
| PATCH | `/api/chats/:chatId/archive` |
| POST/GET | `/api/chats/:chatId/messages` |
| POST | `/api/chats/:chatId/analyze-xray` |
| POST | `/api/chats/:chatId/assistant-message` |
| POST | `/api/chats/:chatId/agent-message` |
| POST | `/api/ai/analyze` |
| POST | `/api/ai/chats/:chatId/analyze-xray` |
| POST | `/api/ai/chats/:chatId/assistant-message` |
| GET | `/api/ai/runs/:runId` |
| GET | `/api/ai/runs/:runId/detections` |
| GET | `/api/ai/xrays/:id/results` |
| POST | `/api/ai/treatment-plan` |
| POST | `/api/ai/chat-stream` |
| POST | `/api/ai/scheduling-chat` |

## Xray / Reports / Review / Referral
| Method | Path |
|---|---|
| POST | `/api/xrays/upload` |
| GET | `/api/xrays` |
| GET | `/api/xrays/:id` |
| GET | `/api/xrays/:id/results` |
| GET | `/api/xrays/:id/file` |
| DELETE | `/api/xrays/:id` |
| GET | `/api/reports/:id` |
| GET | `/api/reports/:id/pdf` |
| GET | `/api/reports/:id/annotated-image` |
| GET/POST/PATCH | `/api/reviews`, `/api/reviews/:id` |
| GET/POST | `/api/referrals`, `/api/referrals/:id` |

## Clinic / Dentist / Patient / Admin / Scheduling
| Method | Path |
|---|---|
| CRUD + subroutes | `/api/clinics`, `/api/clinics/:id/dentists`, `/api/clinics/:id/patients`, `/api/clinics/:id/phones` |
| GET/PUT | `/api/dentists/me/profile` |
| GET | `/api/dentists/invitations/:token` |
| POST | `/api/dentists/invitations/:token/complete` |
| Dentist workspace set | `/api/dentists/me/*` (dashboard, patients, conversations, appointments, schedules, slots, review queue, patient detail datasets) |
| Patient routes | `/api/patients/*` (clinic invites, conversation, medication schedules, clinic assignment) |
| Admin routes | `/api/admin/*` (dashboard/users/dentists/patients/appointments/schedules/xrays/ai/message-reports/activity-logs) |
| Appointment module routes | `/api/schedules*`, `/api/slots*`, `/api/appointments*` |
| Booking workflow route | `/api/appointments/book` |

## Messaging / Support / Moderation
| Method | Path |
|---|---|
| chat-message workflow | `/api/sessions*`, `/api/messages`, `/api/messages/:id/react` |
| notifications | `/api/notifications`, `/api/notifications/:id/read` |
| support public | `/api/support/public/welcome`, `/api/support/public/chat` |
| support tickets | `/api/support/tickets*` |
| message reports | `/api/message-reports*` |
| ai feedback | `/api/ai-feedback*` |
| activity logs | `/api/activity-logs*` |
| roles | `/api/roles*` |
| tos | `/api/tos*` |

## Internal
| Method | Path |
|---|---|
| POST | `/api/internal/ai-bookings` |

## Evidence Source
Route extraction was generated from all `*.routes.js` files in `/OdontoX/backend/src` and mount composition in `/OdontoX/backend/src/routes/index.js`.

See [[docs/api/request_response_examples.md]] and [[docs/api/authentication.md]].
