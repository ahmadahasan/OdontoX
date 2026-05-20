const { pyAi } = require("../../config/env");
const { doctorChatRagViaPython } = require("../../integration/python-ai.client");
const ApiError = require("../../utils/ApiError");

const buildMockDoctorReply = ({ question, analysisContext }) => {
  const findings = analysisContext?.findings || [];
  const topFinding = findings[0];
  const parts = [
    `Clinical AI review for: "${question}".`,
    analysisContext?.summary
      ? `Current analysis summary: ${analysisContext.summary}`
      : "No model summary was available for the current analysis.",
  ];

  if (topFinding) {
    parts.push(
      `Most prominent finding: ${topFinding.condition_name || "finding"} at ${Math.round(Number(topFinding.confidence || 0) * 100)}% confidence.`
    );
  } else {
    parts.push("No production-grade findings are present in this analysis payload.");
  }

  parts.push(
    "This AI output supports clinical decision-making and does not replace the treating dentist's examination, radiographic interpretation, and judgment."
  );

  return parts.join(" ");
};

const getDoctorClinicalReply = async ({ question, analysisContext, chatHistory = [] }) => {
  if (!pyAi.use.rag) {
    return buildMockDoctorReply({ question, analysisContext });
  }

  try {
    const result = await doctorChatRagViaPython({
      query: question,
      chatHistory: Array.isArray(chatHistory) ? chatHistory : [],
      analysisContext,
    });

    return result.reply || result.response || "";
  } catch (error) {
    console.error(
      `[Doctor AI Chat] Python doctor RAG service failed: ${error && error.message}`,
      error && error.stack ? error.stack : ""
    );
    if (pyAi.allowMockAiFallback) {
      return buildMockDoctorReply({ question, analysisContext });
    }
    throw new ApiError(
      502,
      `Doctor AI chat service unavailable: ${error && error.message ? error.message : "upstream error"}`
    );
  }
};

module.exports = {
  getDoctorClinicalReply,
  buildMockDoctorReply,
};
