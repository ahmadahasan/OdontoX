const express = require("express");
const authMiddleware = require("../../middlewares/auth.middleware");
const requirePhoneMiddleware = require("../../middlewares/require-phone.middleware");
const roleMiddleware = require("../../middlewares/role.middleware");
const {
  getSchedules,
  createScheduleHandler,
  updateScheduleHandler,
  deleteScheduleHandler,
  getTimeSlots,
  createTimeSlotHandler,
  updateTimeSlotHandler,
  getAppointments,
  getAppointment,
  createAppointmentHandler,
  updateAppointmentStatusHandler,
} = require("./appointment.controller");

const router = express.Router();
const completedProfile = [authMiddleware, requirePhoneMiddleware];

router.get("/schedules", completedProfile, getSchedules);
router.post("/schedules", completedProfile, roleMiddleware("dentist", "admin"), createScheduleHandler);
router.put("/schedules/:id", completedProfile, roleMiddleware("dentist", "admin"), updateScheduleHandler);
router.delete("/schedules/:id", completedProfile, roleMiddleware("dentist", "admin"), deleteScheduleHandler);

router.get("/slots", completedProfile, getTimeSlots);
router.post("/slots", completedProfile, roleMiddleware("dentist", "admin"), createTimeSlotHandler);
router.put("/slots/:id", completedProfile, roleMiddleware("dentist", "admin"), updateTimeSlotHandler);

router.get("/appointments", completedProfile, getAppointments);
router.get("/appointments/:id", completedProfile, getAppointment);
router.post("/appointments", completedProfile, roleMiddleware("patient", "admin"), createAppointmentHandler);
router.patch("/appointments/:id/status", completedProfile, updateAppointmentStatusHandler);

module.exports = router;
