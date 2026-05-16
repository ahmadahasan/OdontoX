const { schedulingChatViaPython } = require("../../../integration/python-ai.client");
const { generateMockSchedulingReply } = require("./scheduling.mock");
// Phase 2: read flags from central env module.
const { pyAi } = require("../../../config/env");
const ApiError = require("../../../utils/ApiError");

const usePythonSchedulingService = () => pyAi.use.scheduling;

const getSchedulingReply = async ({ message, patientPhone = null, patientName = null, bookingGrantToken = null }) => {
  if (!usePythonSchedulingService()) {
    // Feature flag intentionally off: dev/local mode using mock by design.
    return generateMockSchedulingReply({ message, patientPhone, patientName });
  }

  try {
    const result = await schedulingChatViaPython({
      message,
      patientPhone,
      patientName,
      bookingGrantToken,
    });
    return result.reply || "No response from scheduling agent.";
  } catch (error) {
    console.error(
      `[Scheduling] Python service failed: ${error && error.message}`,
      error && error.stack ? error.stack : ""
    );
    if (pyAi.allowMockAiFallback) {
      console.warn(
        "[Scheduling] ALLOW_MOCK_AI_FALLBACK=true → returning mock scheduling reply"
      );
      return generateMockSchedulingReply({ message, patientPhone, patientName });
    }
    throw new ApiError(
      502,
      `Scheduling service unavailable: ${error && error.message ? error.message : "upstream error"}`
    );
  }
};

module.exports = {
  getSchedulingReply,
};
