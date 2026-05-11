const asyncHandler = require("../../utils/asyncHandler");
const { listTosAcceptances, acceptTos } = require("./tos.service");

const getMyTosAcceptances = asyncHandler(async (req, res) => {
  const data = await listTosAcceptances({
    actor: req.user,
  });

  res.status(200).json({
    success: true,
    message: "TOS acceptances fetched successfully",
    data,
  });
});

const getUserTosAcceptances = asyncHandler(async (req, res) => {
  const data = await listTosAcceptances({
    actor: req.user,
    userId: req.params.userId,
  });

  res.status(200).json({
    success: true,
    message: "TOS acceptances fetched successfully",
    data,
  });
});

const acceptTosHandler = asyncHandler(async (req, res) => {
  const data = await acceptTos({
    actor: req.user,
    payload: req.body,
  });

  res.status(201).json({
    success: true,
    message: "TOS accepted successfully",
    data,
  });
});

module.exports = {
  getMyTosAcceptances,
  getUserTosAcceptances,
  acceptTosHandler,
};
