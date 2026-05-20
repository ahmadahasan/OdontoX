const Joi = require("joi");
const ApiError = require("../utils/ApiError");
const { Appointment, TimeSlot, sequelize } = require("../models");
const { assertCanAccessPatient, assertPhoneCompleted, getUserContext } = require("./access-control.service");
const { createNotification } = require("./notification.service");
const { verifyBookingOtp } = require("./appointment-booking-otp.service");

const bookSchema = Joi.object({
  slot_id: Joi.number().integer().positive().required(),
  patient_id: Joi.number().integer().positive().optional(),
  // Defence-in-depth: the AI scheduling UI sends the dentist_id the user
  // confirmed, so we can reject a stale or tampered slot_id whose dentist
  // doesn't match what the patient actually picked.
  dentist_id: Joi.number().integer().positive().optional(),
  otp_code: Joi.string().pattern(/^\d{6}$/).optional(),
});

const bookAppointment = async ({ actorId, payload, requireOtp = false }) => {
  const { error, value } = bookSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await assertPhoneCompleted(actorId);
  const patientId = actor.role === "patient" ? actor.id : value.patient_id;

  if (!patientId) {
    throw new ApiError(400, "patient_id is required");
  }

  await assertCanAccessPatient(actor, patientId);

  return sequelize.transaction(async (transaction) => {
    // Read-then-validate-then-claim. The conditional UPDATE below is what
    // makes the claim race-safe; the pre-flight read just lets us reject
    // obvious mismatches with a clear 4xx instead of a generic 409.
    const preflightSlot = await TimeSlot.findByPk(value.slot_id, { transaction });
    if (!preflightSlot) {
      throw new ApiError(404, "Time slot not found");
    }

    // 1) dentist must match the one the patient actually confirmed in the UI.
    if (
      value.dentist_id &&
      preflightSlot.dentist_id != null &&
      Number(preflightSlot.dentist_id) !== Number(value.dentist_id)
    ) {
      throw new ApiError(400, "Slot does not belong to the selected doctor");
    }

    // 2) past slots cannot be booked. Compare DATEs only — same-day
    //    bookings are allowed because the slot's start_time may still be
    //    in the future today.
    const slotDateStr = preflightSlot.slot_date
      ? String(preflightSlot.slot_date).slice(0, 10)
      : null;
    if (slotDateStr) {
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      if (slotDateStr < todayStr) {
        throw new ApiError(400, "Slot is in the past");
      }
    }

    // 3) only "appointment" slots are bookable. `type` is allowed to be
    //    NULL on legacy rows; only reject explicit break/unavailable.
    if (
      preflightSlot.type &&
      String(preflightSlot.type).toLowerCase() !== "appointment"
    ) {
      throw new ApiError(409, "Slot is not bookable (break or unavailable)");
    }

    if (requireOtp && actor.role === "patient" && Number(actor.id) === Number(patientId)) {
      await verifyBookingOtp({
        userId: actor.id,
        slotId: value.slot_id,
        code: value.otp_code,
        transaction,
      });
    }

    // 4) atomic claim — only succeeds if the slot is still 'available'.
    //    This is what protects against concurrent patients racing for the
    //    same slot; the conditional `WHERE status='available'` makes the
    //    UPDATE a single MySQL row lock.
    const [result] = await sequelize.query(
      `
      UPDATE time_slots
      SET status = 'booked', patient_id = :patientId, version = version + 1
      WHERE id = :slotId AND status = 'available'
      `,
      {
        replacements: {
          patientId,
          slotId: value.slot_id,
        },
        transaction,
      }
    );

    if (!result.affectedRows) {
      throw new ApiError(409, "Booking failed: time slot is no longer available");
    }

    const slot = await TimeSlot.findByPk(value.slot_id, { transaction });
    if (!slot) {
      throw new ApiError(404, "Time slot not found");
    }

    const appointment = await Appointment.create(
      {
        slot_id: slot.id,
        patient_id: patientId,
        dentist_id: slot.dentist_id,
        status: "confirmed",
      },
      { transaction }
    );

    if (slot.dentist_id) {
      await createNotification({
        user_id: slot.dentist_id,
        type: "appointment_booked",
        title: "Appointment booked",
        body: "A patient booked one of your available slots",
        related_id: appointment.id,
        related_type: "appointment",
        action_url: `/appointments/${appointment.id}`,
        priority: "high",
        transaction,
      });
    }

    return appointment;
  });
};

module.exports = {
  bookAppointment,
};
