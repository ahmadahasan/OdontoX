const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const controller = require("./dentist-workspace.controller");

const router = express.Router();

router.use(authMiddleware, roleMiddleware("dentist"));

router.get("/me/dashboard", controller.getDashboard);
router.get("/me/patients", controller.getPatients);
router.get("/me/patient-search", controller.searchPatients);
router.post("/me/patient-invites", controller.invitePatient);
router.get("/me/specialists", controller.getSpecialists);
router.get("/me/patients/:patientId", controller.getPatient);

router.get("/me/conversations", controller.getConversations);
router.get("/me/conversations/:sessionId/messages", controller.getConversationMessages);
router.post("/me/conversations/:sessionId/messages", controller.sendConversationMessage);

router.get("/me/appointments", controller.getAppointments);
router.patch("/me/appointments/:appointmentId/status", controller.updateAppointmentStatus);

router.get("/me/schedules", controller.getSchedules);
router.post("/me/schedules", controller.createSchedule);
router.put("/me/schedules/:scheduleId", controller.updateSchedule);
router.delete("/me/schedules/:scheduleId", controller.deleteSchedule);

router.get("/me/slots", controller.getSlots);
router.post("/me/slots", controller.createSlot);
router.put("/me/slots/:slotId", controller.updateSlot);

router.get("/me/review-queue", controller.getReviewQueue);
router.post("/me/xrays/:xrayId/reviews", controller.createReview);
router.patch("/me/reviews/:reviewId", controller.updateReview);

router.get("/me/patients/:patientId/xrays", controller.getPatientXrays);
router.get("/me/patients/:patientId/ai-results", controller.getPatientAiResults);
router.get("/me/patients/:patientId/prescriptions", controller.getPatientPrescriptions);
router.get("/me/patients/:patientId/treatment-plans", controller.getPatientTreatmentPlans);
router.post("/me/patients/:patientId/treatment-plans", controller.createTreatmentPlan);
router.post("/me/patients/:patientId/prescriptions", controller.createPrescription);

router.post("/me/xrays/:xrayId/referrals", controller.createReferral);

module.exports = router;
