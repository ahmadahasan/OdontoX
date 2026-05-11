const asyncHandler = require("../../utils/asyncHandler");
const {
  listMessageReports,
  getMessageReportById,
  createMessageReport,
  updateMessageReport,
} = require("./message-report.service");

const getMessageReports = asyncHandler(async (req, res) => {
  const data = await listMessageReports({
    actorId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "Message reports fetched successfully",
    data,
  });
});

const getMessageReport = asyncHandler(async (req, res) => {
  const data = await getMessageReportById({
    actorId: req.user.id,
    reportId: req.params.id,
  });

  res.status(200).json({
    success: true,
    message: "Message report fetched successfully",
    data,
  });
});

const createMessageReportHandler = asyncHandler(async (req, res) => {
  const data = await createMessageReport({
    actorId: req.user.id,
    payload: req.body,
  });

  res.status(201).json({
    success: true,
    message: "Message report created successfully",
    data,
  });
});

const updateMessageReportHandler = asyncHandler(async (req, res) => {
  const data = await updateMessageReport({
    actorId: req.user.id,
    reportId: req.params.id,
    payload: req.body,
  });

  res.status(200).json({
    success: true,
    message: "Message report updated successfully",
    data,
  });
});

module.exports = {
  getMessageReports,
  getMessageReport,
  createMessageReportHandler,
  updateMessageReportHandler,
};
