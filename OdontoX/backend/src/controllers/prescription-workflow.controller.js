const asyncHandler = require("../utils/asyncHandler");
const {
  createPrescription,
  addPrescriptionItem,
  addMedicationSchedule,
  reviewAiPrescription,
} = require("../services/prescription-workflow.service");

const createPrescriptionHandler = asyncHandler(async (req, res) => {
  const data = await createPrescription({ actorId: req.user.id, payload: req.body });
  res.status(201).json({ success: true, data });
});

const addPrescriptionItemHandler = asyncHandler(async (req, res) => {
  const data = await addPrescriptionItem({
    actorId: req.user.id,
    prescriptionId: req.params.id,
    payload: req.body,
  });
  res.status(201).json({ success: true, data });
});

const addMedicationScheduleHandler = asyncHandler(async (req, res) => {
  const data = await addMedicationSchedule({
    actorId: req.user.id,
    itemId: req.params.id,
    payload: req.body,
  });
  res.status(201).json({ success: true, data });
});

const reviewAiPrescriptionHandler = asyncHandler(async (req, res) => {
  const data = await reviewAiPrescription({
    actorId: req.user.id,
    prescriptionId: req.params.id,
    payload: req.body,
  });
  res.status(200).json({ success: true, data });
});

module.exports = {
  createPrescriptionHandler,
  addPrescriptionItemHandler,
  addMedicationScheduleHandler,
  reviewAiPrescriptionHandler,
};
