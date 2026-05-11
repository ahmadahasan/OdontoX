const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  openOrCreateSupportTicket,
  getLatestSupportTicket,
  getSupportTicketById,
  listSupportMessages,
  createUserSupportMessage,
} = require("./support.service");

const openSupportTicket = asyncHandler(async (req, res) => {
  const data = await openOrCreateSupportTicket({
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "Support ticket ready",
    data,
  });
});

const getCurrentSupportTicket = asyncHandler(async (req, res) => {
  const data = await getLatestSupportTicket({
    userId: req.user.id,
  });

  if (!data) {
    throw new ApiError(404, "No support ticket found");
  }

  res.status(200).json({
    success: true,
    message: "Support ticket fetched successfully",
    data,
  });
});

const getSupportTicket = asyncHandler(async (req, res) => {
  const data = await getSupportTicketById({
    ticketId: req.params.ticketId,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "Support ticket fetched successfully",
    data,
  });
});

const getSupportMessages = asyncHandler(async (req, res) => {
  const data = await listSupportMessages({
    ticketId: req.params.ticketId,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "Support messages fetched successfully",
    data,
  });
});

const createSupportMessage = asyncHandler(async (req, res) => {
  const { content } = req.body;

  if (!content) {
    throw new ApiError(400, "Message content is required");
  }

  const data = await createUserSupportMessage({
    ticketId: req.params.ticketId,
    userId: req.user.id,
    content,
  });

  res.status(201).json({
    success: true,
    message: "Support message sent successfully",
    data,
  });
});

module.exports = {
  openSupportTicket,
  getCurrentSupportTicket,
  getSupportTicket,
  getSupportMessages,
  createSupportMessage,
};
