const generateMockReply = ({ question, report, detections }) => {
  if ((!detections || detections.length === 0) && !report) {
    return "I do not have any stored AI findings for this chat yet. Please upload and analyze an X-ray first.";
  }

  const topDetection = detections?.[0];
  const reportSummary = report?.payload?.summary;
  const findingsCount = detections?.length || report?.payload?.findings?.length || 0;
  const parts = [
    `I reviewed the latest OdontoX analysis before answering your question: "${question}".`,
  ];

  if (reportSummary) {
    parts.push(`Analysis summary: ${reportSummary}`);
  }

  if (topDetection) {
    parts.push(
      `Top finding: ${topDetection.condition_name} with confidence ${topDetection.confidence}.`
    );
  } else if (findingsCount === 0) {
    parts.push("No specific findings were stored in the latest report.");
  }

  parts.push(
    "This explanation is AI-assisted and should be confirmed by a qualified dentist before any clinical decision is made."
  );

  return parts.join(" ");
};

module.exports = {
  generateMockReply,
};
