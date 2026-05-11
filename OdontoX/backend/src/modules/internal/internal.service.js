const ApiError = require("../../utils/ApiError");
const { TimeSlot } = require("../../models");
const { bookAppointment } = require("../../services/appointment-booking.service");

const bookSlotForPatient = async ({ slotId, patientUserId }) => {
  const slot = await TimeSlot.findByPk(slotId);

  if (!slot) {
    throw new ApiError(404, "Time slot not found");
  }

  if (slot.status !== "available") {
    throw new ApiError(409, "Time slot is no longer available");
  }

  const appointment = await bookAppointment({
    actorId: patientUserId,
    payload: { slot_id: slotId },
  });

  return appointment;
};

const findAvailableSlot = async ({ dentistId, slotDate, startTime }) => {
  const slot = await TimeSlot.findOne({
    where: {
      dentist_id: dentistId,
      slot_date: slotDate,
      start_time: startTime,
      status: "available",
      type: "appointment",
    },
  });

  return slot;
};

module.exports = {
  bookSlotForPatient,
  findAvailableSlot,
};
