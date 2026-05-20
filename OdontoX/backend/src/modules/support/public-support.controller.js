const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  buildWelcomePayload,
  detectFeedback,
  generateWebsiteAssistantReply,
} = require("./providers/website-assistant.provider");
const {
  createCustomerCareFeedback,
} = require("./customer-care-feedback.service");

const getPublicSupportWelcome = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    message: "Public support welcome fetched successfully",
    data: buildWelcomePayload(),
  });
});

const chatWithPublicSupport = asyncHandler(async (req, res) => {
  const { message, history = [], page_context: pageContext = null } = req.body;

  if (!message) {
    throw new ApiError(400, "Message is required");
  }

  const data = await generateWebsiteAssistantReply({
    message,
    history: Array.isArray(history) ? history : [],
    pageContext,
  });

  const fallbackFeedback = detectFeedback(message);
  const shouldStoreFeedback = Boolean(data.feedback_detected || fallbackFeedback.detected);
  if (shouldStoreFeedback) {
    await createCustomerCareFeedback({
      userMessage: message,
      botReply: data.text,
      pageContext,
      language: data.language,
      feedbackReason: data.feedback_reason || fallbackFeedback.reason || "feedback_detected",
    });
  }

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
