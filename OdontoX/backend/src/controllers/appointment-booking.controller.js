const asyncHandler = require("../utils/asyncHandler");
const { bookAppointment } = require("../services/appointment-booking.service");
const { requestBookingOtp } = require("../services/appointment-booking-otp.service");

const requestBookingOtpHandler = asyncHandler(async (req, res) => {
  const data = await requestBookingOtp({ actorId: req.user.id, slotId: req.body?.slot_id });
  res.status(200).json({ success: true, data });
});

const bookAppointmentHandler = asyncHandler(async (req, res) => {
  const data = await bookAppointment({ actorId: req.user.id, payload: req.body, requireOtp: true });
  res.status(201).json({ success: true, data });
});

module.exports = {
  requestBookingOtpHandler,
  bookAppointmentHandler,
};
