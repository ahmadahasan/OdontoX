const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  buildWelcomePayload,
  generateWebsiteAssistantReply,
} = require("./providers/website-assistant.provider");

const getPublicSupportWelcome = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    message: "Public support welcome fetched successfully",
    data: buildWelcomePayload(),
  });
});

const chatWithPublicSupport = asyncHandler(async (req, res) => {
  const { message, history = [] } = req.body;

  if (!message) {
    throw new ApiError(400, "Message is required");
  }

  const data = await generateWebsiteAssistantReply({
    message,
    history: Array.isArray(history) ? history : [],
  });

  res.status(200).json({
    success: true,
    message: "Public support reply generated successfully",
    data,
  });
});

module.exports = {
  getPublicSupportWelcome,
  chatWithPublicSupport,
};
