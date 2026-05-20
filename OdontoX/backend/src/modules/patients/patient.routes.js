const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const {
  getPatients,
  getPatient,
  acceptClinicInviteHandler,
  assignPatientClinicHandler,
  getMyClinicChatOptionsHandler,
  getMyClinicConversationsHandler,
  createMyClinicConversationHandler,
  getMyClinicConversationHandler,
  getMyClinicConversationBySessionHandler,
  getMyClinicConversationMessagesHandler,
  getMyClinicMessagesHandler,
  sendMyClinicConversationMessageHandler,
  sendMyClinicMessageHandler,
  requestXrayReviewHandler,
  getMyXrayReviewRequestHandler,
  getMyMedicationSchedulesHandler,
  createMyMedicationScheduleHandler,
  deleteMyMedicationScheduleHandler,
} = require("./patient.controller");

const router = express.Router();

router.get("/", authMiddleware, getPatients);
router.post("/clinic-invites/:notificationId/accept", authMiddleware, acceptClinicInviteHandler);
router.get("/me/clinic-chat-options", authMiddleware, getMyClinicChatOptionsHandler);
router.get("/me/clinic-conversations", authMiddleware, getMyClinicConversationsHandler);
router.post("/me/clinic-conversations", authMiddleware, createMyClinicConversationHandler);
router.get("/me/clinic-conversations/:sessionId", authMiddleware, getMyClinicConversationBySessionHandler);
router.get("/me/clinic-conversations/:sessionId/messages", authMiddleware, getMyClinicConversationMessagesHandler);
router.post("/me/clinic-conversations/:sessionId/messages", authMiddleware, sendMyClinicConversationMessageHandler);
router.get("/me/clinic-conversation", authMiddleware, getMyClinicConversationHandler);
router.get("/me/clinic-conversation/messages", authMiddleware, getMyClinicMessagesHandler);
router.post("/me/clinic-conversation/messages", authMiddleware, sendMyClinicMessageHandler);
router.get("/me/xrays/:xrayId/review-request", authMiddleware, roleMiddleware("patient"), getMyXrayReviewRequestHandler);
router.post("/me/xrays/:xrayId/review-requests", authMiddleware, roleMiddleware("patient"), requestXrayReviewHandler);
router.get("/me/medication-schedules", authMiddleware, getMyMedicationSchedulesHandler);
router.post("/me/medication-schedules", authMiddleware, createMyMedicationScheduleHandler);
router.delete("/me/medication-schedules/:scheduleId", authMiddleware, deleteMyMedicationScheduleHandler);
router.get("/:userId", authMiddleware, getPatient);
router.put("/:userId/clinic", authMiddleware, roleMiddleware("admin", "dentist"), assignPatientClinicHandler);

module.exports = router;
