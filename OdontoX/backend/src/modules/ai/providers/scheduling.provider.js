const { schedulingChatViaPython } = require("../../../integration/python-ai.client");
const { generateMockSchedulingReply } = require("./scheduling.mock");
// Phase 2: read flags from central env module.
const { pyAi } = require("../../../config/env");

const usePythonSchedulingService = () => pyAi.use.scheduling;

const getSchedulingReply = async ({ message, patientPhone = null, patientName = null, bookingGrantToken = null }) => {
  if (!usePythonSchedulingService()) {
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
    console.warn("[Scheduling] Python service failed, using mock fallback:", error.message);
    return generateMockSchedulingReply({ message, patientPhone, patientName });
  }
};

module.exports = {
  getSchedulingReply,
};
