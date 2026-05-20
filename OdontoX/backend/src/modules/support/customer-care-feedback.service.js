const { CustomerCareFeedback } = require("../../models");

const mapCustomerCareFeedback = (row) => ({
  id: Number(row.id),
  user_message: row.user_message,
  bot_reply: row.bot_reply,
  source: row.source || "customer_care",
  page_context: row.page_context || null,
  language: row.language || null,
  feedback_reason: row.feedback_reason || null,
  created_at: row.created_at,
});

const createCustomerCareFeedback = async ({
  userMessage,
  botReply,
  pageContext = null,
  language = null,
  feedbackReason = null,
}) => {
  const row = await CustomerCareFeedback.create({
    user_message: String(userMessage || "").trim(),
    bot_reply: String(botReply || "").trim(),
    source: "customer_care",
    page_context: pageContext ? String(pageContext).slice(0, 500) : null,
    language: language ? String(language).slice(0, 10) : null,
    feedback_reason: feedbackReason ? String(feedbackReason).slice(0, 255) : null,
    created_at: new Date(),
  });

  return mapCustomerCareFeedback(row);
};

const listCustomerCareFeedbackForAdmin = async ({ limit = 100, offset = 0 } = {}) => {
  const rows = await CustomerCareFeedback.findAll({
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
    limit: Math.min(Math.max(Number(limit) || 100, 1), 500),
    offset: Math.max(Number(offset) || 0, 0),
  });

  return rows.map(mapCustomerCareFeedback);
};

module.exports = {
  createCustomerCareFeedback,
  listCustomerCareFeedbackForAdmin,
  mapCustomerCareFeedback,
};
