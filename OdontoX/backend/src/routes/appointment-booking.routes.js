const express = require("express");
const authMiddleware = require("../middlewares/auth.middleware");
const requirePhoneMiddleware = require("../middlewares/require-phone.middleware");
const { bookAppointmentHandler } = require("../controllers/appointment-booking.controller");

const router = express.Router();

router.post("/appointments/book", authMiddleware, requirePhoneMiddleware, bookAppointmentHandler);

module.exports = router;
