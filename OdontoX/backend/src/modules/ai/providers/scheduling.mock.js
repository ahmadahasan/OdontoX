const generateMockSchedulingReply = ({ message, patientPhone, patientName }) => {
  const lower = message.toLowerCase();
  if (lower.includes("doctor") || lower.includes("دكتور")) {
    return "Available doctors: Dr. Ahmed (General Dentistry), Dr. Sara (Orthodontics). (Mock response)";
  }
  if (lower.includes("appointment") || lower.includes("موعد")) {
    return "Your appointment is booked for 2024-01-15 at 10:00 with Dr. Ahmed. (Mock response)";
  }
  return "I can help you with doctor search, availability check, and appointment booking. (Mock response)";
};

module.exports = {
  generateMockSchedulingReply,
};
