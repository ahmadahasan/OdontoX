const { chatRagViaPython, chatRagStreamViaPython } = require("../../../integration/python-ai.client");
const { generateMockReply } = require("./chatbot.mock");
// Phase 2: read flags from central env module.
const { pyAi } = require("../../../config/env");

const usePythonRagService = () => pyAi.use.rag;
const useStreamingRag = () => pyAi.use.streamRag;

const generateDentalAssistantReply = async ({ question, report, detections, chatHistory = [] }) => {
  if (!usePythonRagService()) {
    return generateMockReply({ question, report, detections });
  }

  try {
    let xrayContext = null;
    if (detections && detections.length > 0) {
      xrayContext = {
        detections: detections.map((d) => ({
          class_name: d.condition_name,
          confidence: d.confidence,
          severity: d.severity || "unknown",
        })),
        total_findings: detections.length,
      };
    }

    const result = await chatRagViaPython({
      query: question,
      chatHistory: Array.isArray(chatHistory) ? chatHistory : [],
      xrayContext: xrayContext,
    });

    return result.response;
  } catch (error) {
    console.warn("[AI Chat] Python RAG service failed, using mock fallback:", error.message);
    return generateMockReply({ question, report, detections });
  }
};

const streamDentalAssistantReply = async ({ question, report, detections, chatHistory = [] }) => {
  if (!usePythonRagService() || !useStreamingRag()) {
    return null;
  }

  try {
    let xrayContext = null;
    if (detections && detections.length > 0) {
      xrayContext = {
        detections: detections.map((d) => ({
          class_name: d.condition_name,
          confidence: d.confidence,
          severity: d.severity || "unknown",
        })),
        total_findings: detections.length,
      };
    }

    const stream = await chatRagStreamViaPython({
      query: question,
      chatHistory: Array.isArray(chatHistory) ? chatHistory : [],
      xrayContext: xrayContext,
    });

    return stream;
  } catch (error) {
    console.warn("[AI Chat] Python RAG stream failed:", error.message);
    return null;
  }
};

module.exports = {
  generateDentalAssistantReply,
  streamDentalAssistantReply,
};
