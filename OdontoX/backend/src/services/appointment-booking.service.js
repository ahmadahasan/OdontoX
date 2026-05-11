const Joi = require("joi");
const ApiError = require("../utils/ApiError");
const { Appointment, TimeSlot, sequelize } = require("../models");
const { assertCanAccessPatient, assertPhoneCompleted, getUserContext } = require("./access-control.service");
const { createNotification } = require("./notification.service");

const bookSchema = Joi.object({
  slot_id: Joi.number().integer().positive().required(),
  patient_id: Joi.number().integer().positive().optional(),
});

const bookAppointment = async ({ actorId, payload }) => {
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
