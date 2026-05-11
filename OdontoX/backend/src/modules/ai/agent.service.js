const { generateDentalAssistantReply } = require("./providers/chatbot.provider");

// Phase 2: forward chatHistory through so multi-turn context reaches the RAG endpoint.
// Defaults to [] for backward compatibility with any caller that doesn't pass it.
const buildMockAgentReply = async ({ question, detections, report, chatHistory = [] }) =>
  generateDentalAssistantReply({
    question,
    detections,
    report,
    chatHistory,
  });

module.exports = {
  buildMockAgentReply,
};
