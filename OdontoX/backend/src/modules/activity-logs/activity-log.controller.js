const asyncHandler = require("../../utils/asyncHandler");
const { listActivityLogs, getActivityLogById } = require("./activity-log.service");

const getActivityLogs = asyncHandler(async (req, res) => {
  const data = await listActivityLogs({
    actor: req.user,
    query: req.query,
  });

  res.status(200).json({
    success: true,
    message: "Activity logs fetched successfully",
    data,
  });
});

const getActivityLog = asyncHandler(async (req, res) => {
  const data = await getActivityLogById({
    actor: req.user,
    logId: req.params.id,
  });

  res.status(200).json({
    success: true,
    message: "Activity log fetched successfully",
    data,
  });
});

module.exports = {
  getActivityLogs,
  getActivityLog,
};
