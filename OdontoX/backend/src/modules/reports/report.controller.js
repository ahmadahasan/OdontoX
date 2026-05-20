const asyncHandler = require("../../utils/asyncHandler");
const { getReportById, getAnnotatedImagePath, buildPdfBuffer } = require("./report.service");

const getReport = asyncHandler(async (req, res) => {
  const data = await getReportById({
    reportId: req.params.id,
    userId: req.user.id,
    user: req.user,
  });

  res.status(200).json({
    success: true,
    message: "Report fetched successfully",
    data,
  });
});

const exportReportPdf = asyncHandler(async (req, res) => {
  const report = await getReportById({
    reportId: req.params.id,
    userId: req.user.id,
    user: req.user,
  });

  const pdfBuffer = await buildPdfBuffer(report);

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="odontox-report-${report.id}.pdf"`
  );
  res.status(200).send(pdfBuffer);
});

const getAnnotatedImage = asyncHandler(async (req, res) => {
  const { report, absolutePath } = await getAnnotatedImagePath({
    reportId: req.params.id,
    userId: req.user.id,
    user: req.user,
  });

  res.sendFile(absolutePath, {
    headers: {
      "Content-Disposition": `inline; filename="odontox-report-${report.id}-annotated.svg"`,
    },
  });
});

module.exports = {
  getReport,
  exportReportPdf,
  getAnnotatedImage,
};
