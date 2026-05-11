const asyncHandler = require("../../utils/asyncHandler");
const {
  listAiFeedback,
  getAiFeedbackById,
  createAiFeedback,
} = require("./ai-feedback.service");

const getAiFeedbackEntries = asyncHandler(async (req, res) => {
  const data = await listAiFeedback({
    actorId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "AI feedback fetched successfully",
    data,
  });
});

const getAiFeedbackEntry = asyncHandler(async (req, res) => {
  const data = await getAiFeedbackById({
    actorId: req.user.id,
    feedbackId: req.params.id,
  });

  res.status(200).json({
    success: true,
    message: "AI feedback fetched successfully",
    data,
  });
});

const createAiFeedbackHandler = asyncHandler(async (req, res) => {
  const data = await createAiFeedback({
    actorId: req.user.id,
    payload: req.body,
  });

  res.status(201).json({
    success: true,
    message: "AI feedback created successfully",
    data,
  });
});

module.exports = {
  getAiFeedbackEntries,
  getAiFeedbackEntry,
  createAiFeedbackHandler,
};
