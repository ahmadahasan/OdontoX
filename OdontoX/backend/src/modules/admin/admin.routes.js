const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const controller = require("./admin.controller");

const router = express.Router();

router.use(authMiddleware, roleMiddleware("admin"));

router.get("/dashboard", controller.getDashboard);

router.get("/users", controller.getUsers);
router.post("/users", controller.createUser);
router.get("/users/:userId", controller.getUser);
router.patch("/users/:userId", controller.updateUser);
router.patch("/users/:userId/status", controller.updateUserStatus);

router.get("/dentists", controller.getDentists);
router.get("/dentists/:dentistId", controller.getDentist);
router.patch("/dentists/:dentistId", controller.updateDentist);
router.put("/dentists/:dentistId/clinic", controller.assignDentistClinic);

router.get("/patients", controller.getPatients);
router.get("/patients/:patientId", controller.getPatient);
router.put("/patients/:patientId/clinic", controller.assignPatientClinic);

router.get("/appointments", controller.getAppointments);
router.patch("/appointments/:appointmentId/status", controller.updateAppointmentStatus);

router.get("/schedules", controller.getSchedules);
router.post("/schedules", controller.createSchedule);
router.put("/schedules/:scheduleId", controller.updateSchedule);
router.delete("/schedules/:scheduleId", controller.deleteSchedule);
router.post("/doctors/:dentistId/slots/preview", controller.previewDoctorSlots);
router.post("/doctors/:dentistId/slots/generate", controller.generateDoctorSlots);

router.get("/xrays", controller.getXrays);
router.get("/ai/runs", controller.getAiRuns);
router.get("/ai/runs/:runId", controller.getAiRun);
router.get("/reports", controller.getReports);

router.get("/message-reports", controller.getMessageReports);
router.patch("/message-reports/:reportId", controller.updateMessageReport);

router.get("/doctor-ai-feedback", controller.getDoctorAiFeedback);
router.get("/doctor-ai-feedback/:feedbackId/image", controller.getDoctorAiFeedbackImage);
router.get("/doctor-ai-feedback/:feedbackId/annotated-image", controller.getDoctorAiFeedbackAnnotatedImage);
router.get("/customer-care-feedback", controller.getCustomerCareFeedback);

router.get("/activity-logs", controller.getActivityLogs);
router.get("/activity-logs/:id", controller.getActivityLog);

module.exports = router;
