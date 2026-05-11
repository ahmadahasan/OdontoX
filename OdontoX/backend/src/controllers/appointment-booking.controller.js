const asyncHandler = require("../utils/asyncHandler");
const { bookAppointment } = require("../services/appointment-booking.service");

const bookAppointmentHandler = asyncHandler(async (req, res) => {
  const data = await bookAppointment({ actorId: req.user.id, payload: req.body });
  res.status(201).json({ success: true, data });
});

module.exports = {
  bookAppointmentHandler,
};
