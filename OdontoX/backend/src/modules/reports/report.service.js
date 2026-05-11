const fs = require("fs");
const path = require("path");
const sequelize = require("../../config/db");
const ApiError = require("../../utils/ApiError");

const parseStoredReport = (report) => {
  let payload = null;

  try {
    payload = JSON.parse(report.report_text);
  } catch (error) {
    payload = {
      title: "OdontoX Analysis Report",
      summary: report.report_text,
      findings: [],
      disclaimer:
        "AI-generated findings are supportive insights and must be reviewed by a qualified dental professional.",
    };
  }

  return {
    ...report,
    created_at:
      report.created_at || payload?.generated_at || report.xray_created_at || null,
    payload,
  };
};

const createReport = async ({ xrayId, generatedBy, payload }) => {
  const reportText = JSON.stringify(payload);

  const [result] = await sequelize.query(
    `
    INSERT INTO reports (
      xray_id,
      generated_by,
      report_text
    )
    VALUES (
      :xrayId,
      :generatedBy,
      :reportText
    )
    `,
    {
      replacements: {
        xrayId,
        generatedBy,
        reportText,
      },
    }
  );

  const reportId = typeof result === "number" ? result : result?.insertId;

  if (!reportId) {
    throw new ApiError(500, "Report created but id was not returned");
  }

  return getReportById({
    reportId,
    userId: generatedBy,
  });
};

const getReportById = async ({ reportId, userId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT
      r.id,
      r.xray_id,
      r.generated_by,
      r.report_text,
      x.patient_id,
      x.original_filename,
      x.created_at AS xray_created_at
    FROM reports r
    JOIN xrays x ON x.id = r.xray_id
    WHERE r.id = :reportId AND x.patient_id = :userId
    LIMIT 1
    `,
    {
      replacements: { reportId, userId },
    }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Report not found or access denied");
  }

  return parseStoredReport(rows[0]);
};

const getLatestReportForXray = async ({ xrayId, userId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT
      r.id,
      r.xray_id,
      r.generated_by,
      r.report_text,
      x.patient_id,
      x.original_filename,
      x.created_at AS xray_created_at
    FROM reports r
    JOIN xrays x ON x.id = r.xray_id
    WHERE r.xray_id = :xrayId AND x.patient_id = :userId
    ORDER BY r.id DESC
    LIMIT 1
    `,
    {
      replacements: { xrayId, userId },
    }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Report not found for this X-ray");
  }

  return parseStoredReport(rows[0]);
};

const getAnnotatedImagePath = async ({ reportId, userId }) => {
  const report = await getReportById({ reportId, userId });
  const annotatedPath = report.payload?.artifacts?.annotated_image_path;

  if (!annotatedPath) {
    throw new ApiError(404, "Annotated image not available for this report");
  }

  const absolutePath = path.resolve(process.cwd(), annotatedPath);

  if (!fs.existsSync(absolutePath)) {
    throw new ApiError(404, "Annotated image file not found");
  }

  return {
    report,
    absolutePath,
  };
};

const escapePdfText = (value) =>
  String(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

const buildPdfBuffer = (report) => {
  const lines = [
    report.payload?.title || "OdontoX Analysis Report",
    "",
    `Report ID: ${report.id}`,
    `X-ray ID: ${report.xray_id}`,
    `Generated At: ${report.created_at}`,
    "",
    "Summary:",
    report.payload?.summary || "No summary available.",
    "",
    "Findings:",
  ];

  const findings = report.payload?.findings || [];
  if (findings.length === 0) {
    lines.push("No findings recorded.");
  } else {
    findings.forEach((finding, index) => {
      lines.push(
        `${index + 1}. ${finding.condition_name} - confidence ${finding.confidence}`
      );
    });
  }

  lines.push("");
  lines.push("Disclaimer:");
  lines.push(
    report.payload?.disclaimer ||
      "AI-generated findings are supportive insights and must be reviewed by a qualified dental professional."
  );

  const contentLines = [];
  let y = 780;
  for (const line of lines) {
    contentLines.push(`BT /F1 12 Tf 40 ${y} Td (${escapePdfText(line)}) Tj ET`);
    y -= 18;
  }

  const contentStream = contentLines.join("\n");
  const objects = [];

  objects.push("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj");
  objects.push("2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj");
  objects.push(
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj"
  );
  objects.push("4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj");
  objects.push(
    `5 0 obj << /Length ${Buffer.byteLength(contentStream, "utf8")} >> stream\n${contentStream}\nendstream endobj`
  );

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${object}\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let index = 1; index <= objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, "utf8");
};

module.exports = {
  createReport,
  getReportById,
  getLatestReportForXray,
  getAnnotatedImagePath,
  buildPdfBuffer,
};
