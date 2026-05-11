const asyncHandler = require("../utils/asyncHandler");
const { uploadXray, startAiRun, completeAiRun } = require("../services/xray-workflow.service");

const uploadXrayHandler = asyncHandler(async (req, res) => {
  const data = await uploadXray({
    actorId: req.user.id,
    payload: req.body,
    file: req.file,
  });
  res.status(201).json({ success: true, data });
});

const analyzeXrayHandler = asyncHandler(async (req, res) => {
  const data = await startAiRun({
    actorId: req.user.id,
    xrayId: req.params.id,
    payload: req.body,
  });
  res.status(201).json({ success: true, data });
});

const saveAiResultHandler = asyncHandler(async (req, res) => {
  const data = await completeAiRun({
    actorId: req.user.id,
    runId: req.params.id,
    payload: req.body,
  });
  res.status(200).json({ success: true, data });
});

module.exports = {
  uploadXrayHandler,
  analyzeXrayHandler,
  saveAiResultHandler,
};
