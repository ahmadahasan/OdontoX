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
      x.storage_path,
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

// Confidence threshold + palette + production predicate come from the
// shared constants module (which reads the JSON single source of truth).
const {
  MIN_DETECTION_CONFIDENCE,
  detectionColor,
  isProductionDetection,
} = require("../ai/detection-constants");

const ISO_TEXT_FALLBACK = "n/a";

const formatIso = (value) => {
  if (!value) return ISO_TEXT_FALLBACK;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().replace("T", " ").replace(/\.\d{3}Z$/, "Z");
};

const clamp01 = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
};

const normalizedPolygonToPdfPoints = ({ points, imageX, imageY, imageW, imageH }) => {
  if (!Array.isArray(points) || points.length < 3) return [];
  const out = [];
  for (const p of points) {
    if (!Array.isArray(p) || p.length < 2) continue;
    const nx = clamp01(p[0]);
    const ny = clamp01(p[1]);
    if (nx === null || ny === null) continue;
    out.push([imageX + nx * imageW, imageY + ny * imageH]);
  }
  return out.length >= 3 ? out : [];
};

const drawFindingsTableHeader = (doc, columns) => {
  const headerH = 18;
  doc.save();
  doc.rect(columns.tableX, doc.y, columns.tableW, headerH).fill("#eef2f7");
  doc
    .rect(columns.tableX, doc.y, columns.tableW, headerH)
    .lineWidth(0.8)
    .strokeColor("#cbd5e1")
    .stroke();
  doc
    .moveTo(columns.col1Right, doc.y)
    .lineTo(columns.col1Right, doc.y + headerH)
    .moveTo(columns.col2Right, doc.y)
    .lineTo(columns.col2Right, doc.y + headerH)
    .moveTo(columns.col3Right, doc.y)
    .lineTo(columns.col3Right, doc.y + headerH)
    .lineWidth(0.8)
    .strokeColor("#cbd5e1")
    .stroke();
  doc
    .fontSize(8.5)
    .fillColor("#0f172a")
    .font("Helvetica-Bold")
    .text("#", columns.col1X, doc.y + 5, { width: columns.col1W, align: "left", lineBreak: false })
    .text("Finding", columns.col2X, doc.y + 5, { width: columns.col2W, align: "left", lineBreak: false })
    .text("Conf.", columns.col3X, doc.y + 5, { width: columns.col3W, align: "left", lineBreak: false })
    .text("Detected At", columns.col4X, doc.y + 5, { width: columns.col4W, align: "left", lineBreak: false });
  doc.restore();
  doc.y += headerH;
};

const maybeAddPageForSpace = (doc, requiredHeight) => {
  const bottomY = doc.page.height - doc.page.margins.bottom;
  if (doc.y + requiredHeight <= bottomY) return false;
  doc.addPage();
  return true;
};

// Build a viewer-aligned, readable PDF using pdfkit.
//  - stable, non-overlapping layout
//  - original x-ray image centered and scaled
//  - segmentation polygons rendered from normalized points
//  - structured findings table
const buildPdfBuffer = (report) =>
  new Promise((resolve, reject) => {
    let PDFDocument;
    try {
      PDFDocument = require("pdfkit");
    } catch (err) {
      return reject(
        new ApiError(
          500,
          "PDF generator unavailable: pdfkit is not installed on the backend"
        )
      );
    }

    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Gate #3 (PDF generation): full production predicate — confidence,
    // mask_source, and polygon validity. Defensive against reports stored
    // by older code paths that may still carry sub-threshold or
    // bbox-only findings.
    const rawFindings = report.payload?.findings || [];
    const findings = rawFindings.filter(isProductionDetection);
    const generatedAt =
      report.payload?.generated_at || report.created_at || new Date().toISOString();
    const title = report.payload?.title || "OdontoX Analysis Report";
    const margin = doc.page.margins.left;
    const contentW = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const pageBottom = () => doc.page.height - doc.page.margins.bottom;

    // Header
    doc.font("Helvetica-Bold").fontSize(28).fillColor("#111827").text(title, {
      align: "left",
      lineGap: 2,
    });
    doc
      .moveDown(0.3)
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#374151")
      .text(`Report ID: ${report.id}`)
      .text(`X-ray ID: ${report.xray_id}`)
      .text(`Generated: ${formatIso(generatedAt)}`);
    if (report.original_filename) {
      doc.text(`Source: ${report.original_filename}`);
    }
    doc.moveDown(0.6);
    doc
      .moveTo(margin, doc.y)
      .lineTo(margin + contentW, doc.y)
      .lineWidth(1)
      .strokeColor("#e5e7eb")
      .stroke();
    doc.moveDown(0.8);

    // Annotated X-ray (original image + polygons)
    const xrayStoragePath = report.storage_path;
    let imageDrawn = false;
    if (xrayStoragePath) {
      const absolute = path.resolve(process.cwd(), xrayStoragePath);
      if (fs.existsSync(absolute)) {
        try {
          const opened = doc.openImage(absolute);
          const naturalW = Number(opened.width) || 1;
          const naturalH = Number(opened.height) || 1;
          const imageMaxW = contentW;
          const imageMaxH = Math.max(220, doc.page.height * 0.42);
          const scale = Math.min(imageMaxW / naturalW, imageMaxH / naturalH);
          const imageW = naturalW * scale;
          const imageH = naturalH * scale;
          const imgX = margin + (contentW - imageW) / 2;
          const imgY = doc.y;

          doc.image(absolute, imgX, imgY, { width: imageW, height: imageH });

          findings.forEach((d) => {
            const polyPoints = normalizedPolygonToPdfPoints({
              points: d.points,
              imageX: imgX,
              imageY: imgY,
              imageW,
              imageH,
            });
            if (!Array.isArray(polyPoints) || polyPoints.length < 3) return;
            const color = detectionColor(d.condition_name);

            doc.save();
            doc
              .lineWidth(1.2)
              .lineJoin("round")
              .strokeColor(color)
              .fillColor(color)
              .fillOpacity(0.18)
              .polygon(...polyPoints)
              .fillAndStroke();
            doc.restore();
          });
          imageDrawn = true;
          // We used absolute image coordinates; cursor must be advanced manually.
          doc.y = imgY + imageH + 14;
        } catch (err) {
          // PDFKit can throw on unsupported image formats. Fall through to
          // text-only — never silently mask the missing image.
          doc
            .fontSize(10)
            .fillColor("#b91c1c")
            .text(`Annotated image could not be embedded: ${err.message}`);
          doc.moveDown(0.4);
        }
      }
    }
    if (!imageDrawn) {
      doc
        .fontSize(10)
        .fillColor("#b91c1c")
        .text("Annotated X-ray image not available for embedding.");
      doc.moveDown(0.5);
    }

    // Summary
    maybeAddPageForSpace(doc, 90);
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#111827").text("Summary");
    doc.moveDown(0.3);
    const summaryY = doc.y;
    const summaryText = report.payload?.summary || "No summary available.";
    const summaryHeight = Math.max(48, doc.heightOfString(summaryText, { width: contentW - 24 }) + 16);
    doc.save();
    doc.roundedRect(margin, summaryY, contentW, summaryHeight, 8).fill("#f8fafc");
    doc.restore();
    doc
      .font("Helvetica")
      .fontSize(11)
      .fillColor("#1f2937")
      .text(summaryText, margin + 12, summaryY + 9, {
        width: contentW - 24,
        lineGap: 2,
      });
    doc.y = summaryY + summaryHeight + 14;

    // Findings list — only includes detections that passed the 0.6 cut.
    maybeAddPageForSpace(doc, 130);
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#111827").text("Findings");
    doc.moveDown(0.25);
    if (findings.length === 0) {
      doc
        .fontSize(11)
        .fillColor("#222")
        .text("No findings at or above the configured confidence threshold.");
    } else {
      const columns = {
        tableX: margin,
        tableW: contentW,
        col1X: margin + 6,
        col1W: 18,
        col1Right: margin + 28,
        col2X: margin + 32,
        col2W: 168,
        col2Right: margin + 204,
        col3X: margin + 208,
        col3W: 80,
        col3Right: margin + 292,
        col4X: margin + 296,
        col4W: contentW - 302,
      };

      drawFindingsTableHeader(doc, columns);
      findings.forEach((f, index) => {
        const rowTextY = doc.y + 5;
        const rowHeight = 20;
        if (doc.y + rowHeight + 8 > pageBottom()) {
          doc.addPage();
          drawFindingsTableHeader(doc, columns);
        }
        const color = detectionColor(f.condition_name);
        const confidence =
          f.confidence != null
            ? `${Math.round(Number(f.confidence) * 100)}%`
            : "n/a";
        const detectedAt = formatIso(f.detected_at);

        doc.save();
        if (index % 2 === 0) {
          doc.rect(columns.tableX, doc.y, columns.tableW, rowHeight).fill("#f9fafb");
        }
        doc
          .rect(columns.tableX, doc.y, columns.tableW, rowHeight)
          .lineWidth(0.7)
          .strokeColor("#e5e7eb")
          .stroke();
        doc
          .moveTo(columns.col1Right, doc.y)
          .lineTo(columns.col1Right, doc.y + rowHeight)
          .moveTo(columns.col2Right, doc.y)
          .lineTo(columns.col2Right, doc.y + rowHeight)
          .moveTo(columns.col3Right, doc.y)
          .lineTo(columns.col3Right, doc.y + rowHeight)
          .lineWidth(0.7)
          .strokeColor("#e5e7eb")
          .stroke();
        doc.restore();

        doc
          .font("Helvetica")
          .fontSize(10)
          .fillColor("#111827")
          .text(String(index + 1), columns.col1X, rowTextY, {
            width: columns.col1W,
            lineBreak: false,
          });

        doc
          .font("Helvetica-Bold")
          .fontSize(10)
          .fillColor(color)
          .text(f.condition_name || "Unknown", columns.col2X, rowTextY, {
            width: columns.col2W,
            lineBreak: false,
            ellipsis: true,
          });

        doc
          .font("Helvetica")
          .fontSize(10)
          .fillColor("#111827")
          .text(confidence, columns.col3X, rowTextY, {
            width: columns.col3W,
            lineBreak: false,
          })
          .text(detectedAt, columns.col4X, rowTextY, {
            width: columns.col4W,
            lineBreak: false,
            ellipsis: true,
          });

        doc.y += rowHeight;
      });
    }
    doc.moveDown(0.8);

    // Disclaimer
    maybeAddPageForSpace(doc, 60);
    doc
      .moveTo(margin, doc.y)
      .lineTo(margin + contentW, doc.y)
      .lineWidth(1)
      .strokeColor("#e5e7eb")
      .stroke();
    doc.moveDown(0.45);
    doc.font("Helvetica").fontSize(9).fillColor("#6b7280").text(
      report.payload?.disclaimer ||
        "AI-generated findings are supportive insights and must be reviewed by a qualified dental professional."
    );

    doc.end();
  });

module.exports = {
  createReport,
  getReportById,
  getLatestReportForXray,
  getAnnotatedImagePath,
  buildPdfBuffer,
};
