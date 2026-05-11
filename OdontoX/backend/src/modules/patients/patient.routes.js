const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const {
  getPatients,
  getPatient,
  acceptClinicInviteHandler,
  assignPatientClinicHandler,
  getMyClinicConversationHandler,
  getMyClinicMessagesHandler,
  sendMyClinicMessageHandler,
  getMyMedicationSchedulesHandler,
  createMyMedicationScheduleHandler,
  deleteMyMedicationScheduleHandler,
} = require("./patient.controller");

const router = express.Router();

router.get("/", authMiddleware, getPatients);
router.post("/clinic-invites/:notificationId/accept", authMiddleware, roleMiddleware("patient"), acceptClinicInviteHandler);
router.get("/me/clinic-conversation", authMiddleware, roleMiddleware("patient"), getMyClinicConversationHandler);
router.get("/me/clinic-conversation/messages", authMiddleware, roleMiddleware("patient"), getMyClinicMessagesHandler);
router.post("/me/clinic-conversation/messages", authMiddleware, roleMiddleware("patient"), sendMyClinicMessageHandler);
router.get("/me/medication-schedules", authMiddleware, roleMiddleware("patient"), getMyMedicationSchedulesHandler);
router.post("/me/medication-schedules", authMiddleware, roleMiddleware("patient"), createMyMedicationScheduleHandler);
router.delete("/me/medication-schedules/:scheduleId", authMiddleware, roleMiddleware("patient"), deleteMyMedicationScheduleHandler);
router.get("/:userId", authMiddleware, getPatient);
router.put("/:userId/clinic", authMiddleware, roleMiddleware("admin", "dentist"), assignPatientClinicHandler);

module.exports = router;
