const { chatRagViaPython, chatRagStreamViaPython } = require("../../../integration/python-ai.client");
const { generateMockReply } = require("./chatbot.mock");
// Phase 2: read flags from central env module.
const { pyAi } = require("../../../config/env");
const ApiError = require("../../../utils/ApiError");

const usePythonRagService = () => pyAi.use.rag;
const useStreamingRag = () => pyAi.use.streamRag;

// Decide what to do when the Python RAG service is enabled but the upstream
// call fails. Default behavior is to surface the failure as a 502 so callers
// see a real error instead of silently fabricated content. Dev environments
// can opt in to mock fallback by setting ALLOW_MOCK_AI_FALLBACK=true.
const handleUpstreamFailure = (context, error, mockArgs) => {
  console.error(
    `[AI Chat] Python RAG service failed (${context}): ${error && error.message}`,
    error && error.stack ? error.stack : ""
  );
  if (pyAi.allowMockAiFallback) {
    console.warn(
      `[AI Chat] ALLOW_MOCK_AI_FALLBACK=true → returning mock reply for ${context}`
    );
    return generateMockReply(mockArgs);
  }
  throw new ApiError(
    502,
    `AI chat service unavailable: ${error && error.message ? error.message : "upstream error"}`
  );
};

const generateDentalAssistantReply = async ({ question, report, detections, chatHistory = [] }) => {
  if (!usePythonRagService()) {
    // Feature flag intentionally off: dev/local mode using mock by design.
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
    return handleUpstreamFailure("chat-rag", error, { question, report, detections });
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
    // Stream cannot return a 502 here because the caller may have already
    // started writing SSE headers. Return null and log; the controller will
    // translate null into a 503 BEFORE headers are flushed.
    console.error(
      `[AI Chat] Python RAG stream failed: ${error && error.message}`,
      error && error.stack ? error.stack : ""
    );
    return null;
  }
};

module.exports = {
  generateDentalAssistantReply,
  streamDentalAssistantReply,
};
