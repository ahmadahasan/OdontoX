const crypto = require("crypto");
const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const { verifyBookingGrantToken } = require("../../utils/hmac-token");
const { bookSlotForPatient, findAvailableSlot } = require("./internal.service");

const timingSafeEqual = (a, b) => {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    const dummy = Buffer.alloc(bufA.length);
    crypto.timingSafeEqual(bufA, dummy);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

const aiBookingHandler = asyncHandler(async (req, res) => {
  const internalAuth = (req.headers["x-internal-auth"] || "").trim();
  const expectedToken = (process.env.INTERNAL_AUTH_TOKEN || "").trim();

  if (!expectedToken || !internalAuth || !timingSafeEqual(internalAuth, expectedToken)) {
    throw new ApiError(401, "Missing or invalid X-Internal-Auth header");
  }

  const { booking_grant_token, slot_id, dentist_id, slot_date, start_time } = req.body || {};

  if (!booking_grant_token) {
    throw new ApiError(401, "Missing booking_grant_token");
  }

  const grant = verifyBookingGrantToken(booking_grant_token);
  if (!grant) {
    throw new ApiError(401, "Invalid or expired booking grant token");
  }

  const { patientUserId } = grant;

  let resolvedSlotId = slot_id;

  if (!resolvedSlotId && dentist_id && slot_date && start_time) {
    const slot = await findAvailableSlot({ dentistId: dentist_id, slotDate: slot_date, startTime: start_time });
    if (!slot) {
      throw new ApiError(404, "No available slot matches the requested time. Please choose from the available slots.");
    }
    resolvedSlotId = slot.id;
  }

  if (!resolvedSlotId) {
    throw new ApiError(400, "Either slot_id or (dentist_id + slot_date + start_time) is required");
  }

  const appointment = await bookSlotForPatient({
    slotId: resolvedSlotId,
    patientUserId,
  });

  res.status(201).json({
    success: true,
    message: "Appointment booked successfully via AI agent",
    data: {
      appointment_id: appointment.id,
      slot_id: appointment.slot_id,
      patient_id: appointment.patient_id,
      dentist_id: appointment.dentist_id,
      status: appointment.status,
    },
  });
});

module.exports = {
  aiBookingHandler,
};
