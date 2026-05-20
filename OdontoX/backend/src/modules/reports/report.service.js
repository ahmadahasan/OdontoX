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

const getReportById = async ({ reportId, userId, user = null }) => {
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
    WHERE r.id = :reportId
    LIMIT 1
    `,
    {
      replacements: { reportId },
    }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Report not found or access denied");
  }

  const report = rows[0];
  const actorId = user?.id || userId;
  const actorRole = String(user?.role || "").toLowerCase();

  if (Number(report.patient_id) === Number(actorId)) {
    return parseStoredReport(report);
  }

  if (actorRole === "dentist") {
    const [reviewRows] = await sequelize.query(
      `
      SELECT id
      FROM dentist_reviews
      WHERE xray_id = :xrayId AND dentist_id = :dentistId
      LIMIT 1
      `,
      {
        replacements: {
          xrayId: report.xray_id,
          dentistId: actorId,
        },
      }
    );

    if (reviewRows.length > 0) {
      return parseStoredReport(report);
    }
  }

  throw new ApiError(404, "Report not found or access denied");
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

const getAnnotatedImagePath = async ({ reportId, userId, user = null }) => {
  const report = await getReportById({ reportId, userId, user });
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

const drawSectionTitle = (doc, title, options = {}) => {
  const { topGap = 0 } = options;
  if (topGap > 0) doc.moveDown(topGap);
  doc.font("Helvetica-Bold").fontSize(13).fillColor("#111827").text(title);
  doc
    .moveTo(doc.page.margins.left, doc.y + 4)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y + 4)
    .lineWidth(0.8)
    .strokeColor("#e5e7eb")
    .stroke();
  doc.moveDown(0.7);
};

const drawWrappedText = (doc, text, x, y, options) => {
  const {
    width,
    height,
    font = "Helvetica",
    fontSize = 9,
    color = "#111827",
    lineGap = 1,
  } = options;
  const value = String(text || ISO_TEXT_FALLBACK);

  doc.font(font).fontSize(fontSize).fillColor(color);
  const ellipsis = "...";
  const lineHeight = doc.currentLineHeight(true) + lineGap;
  const maxLines = Math.max(1, Math.floor(height / lineHeight));
  const words = value.split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";

  for (const word of words.length ? words : [value]) {
    const candidate = current ? `${current} ${word}` : word;
    if (doc.widthOfString(candidate) <= width || !current) {
      current = candidate;
      continue;
    }
    lines.push(current);
    current = word;
    if (lines.length >= maxLines) break;
  }
  if (lines.length < maxLines && current) {
    lines.push(current);
  }

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }
  if (lines.length === maxLines && words.join(" ") !== lines.join(" ")) {
    let last = lines[maxLines - 1] || "";
    while (last && doc.widthOfString(`${last}${ellipsis}`) > width) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = `${last}${ellipsis}`;
  }

  lines.forEach((line, index) => {
    doc.text(line, x, y + index * lineHeight, {
      width,
      height: lineHeight,
      lineBreak: false,
    });
  });
};

const drawFindingsTableHeader = (doc, columns) => {
  const headerY = doc.y;
  const headerH = 22;
  doc.save();
  doc.rect(columns.tableX, headerY, columns.tableW, headerH).fill("#eef2f7");
  doc
    .rect(columns.tableX, headerY, columns.tableW, headerH)
    .lineWidth(0.8)
    .strokeColor("#cbd5e1")
    .stroke();
  doc
    .moveTo(columns.col1Right, headerY)
    .lineTo(columns.col1Right, headerY + headerH)
    .moveTo(columns.col2Right, headerY)
    .lineTo(columns.col2Right, headerY + headerH)
    .moveTo(columns.col3Right, headerY)
    .lineTo(columns.col3Right, headerY + headerH)
    .lineWidth(0.8)
    .strokeColor("#cbd5e1")
    .stroke();
  doc
    .fontSize(8.5)
    .fillColor("#0f172a")
    .font("Helvetica-Bold")
    .text("#", columns.col1X, headerY + 7, { width: columns.col1W, align: "left", lineBreak: false })
    .text("Finding", columns.col2X, headerY + 7, { width: columns.col2W, align: "left", lineBreak: false })
    .text("Confidence", columns.col3X, headerY + 7, { width: columns.col3W, align: "left", lineBreak: false })
    .text("Detected At", columns.col4X, headerY + 7, { width: columns.col4W, align: "left", lineBreak: false });
  doc.restore();
  doc.y = headerY + headerH;
};

const maybeAddPageForSpace = (doc, requiredHeight) => {
  const bottomY = doc.page.height - doc.page.margins.bottom;
  if (doc.y + requiredHeight <= bottomY) return false;
  doc.addPage();
  return true;
};

const drawInfoBox = (doc, { x, y, width, height, fill = "#f8fafc", stroke = "#e5e7eb" }) => {
  doc.save();
  doc.roundedRect(x, y, width, height, 8).fill(fill);
  doc.roundedRect(x, y, width, height, 8).lineWidth(0.7).strokeColor(stroke).stroke();
  doc.restore();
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

    const doc = new PDFDocument({ size: "A4", margin: 46, autoFirstPage: true });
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
    const metadataRows = [
      ["Report ID", report.id],
      ["X-ray ID", report.xray_id],
      ["Generated", formatIso(generatedAt)],
      ["Source", report.original_filename || report.payload?.original_filename || ISO_TEXT_FALLBACK],
      ["Model", report.payload?.model_version || ISO_TEXT_FALLBACK],
    ];

    // Header
    doc.font("Helvetica-Bold").fontSize(24).fillColor("#111827").text(title, {
      align: "left",
      lineGap: 2,
    });
    doc
      .moveDown(0.25)
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#374151")
      .text("AI-generated dental imaging summary for clinical review support.");
    doc.moveDown(0.7);
    doc
      .moveTo(margin, doc.y)
      .lineTo(margin + contentW, doc.y)
      .lineWidth(1)
      .strokeColor("#e5e7eb")
      .stroke();
    doc.moveDown(0.9);

    // Report metadata
    drawSectionTitle(doc, "Report Details");
    const metadataX = margin;
    const metadataY = doc.y;
    const metadataH = 92;
    drawInfoBox(doc, { x: metadataX, y: metadataY, width: contentW, height: metadataH });
    const labelW = 78;
    const valueW = contentW - labelW - 34;
    metadataRows.forEach(([label, value], index) => {
      const rowY = metadataY + 12 + index * 15;
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#4b5563")
        .text(`${label}:`, metadataX + 12, rowY, { width: labelW, lineBreak: false });
      drawWrappedText(doc, value, metadataX + 12 + labelW, rowY, {
        width: valueW,
        height: 13,
        fontSize: 9,
        color: "#111827",
      });
    });
    doc.y = metadataY + metadataH + 18;

    // Annotated X-ray (original image + polygons)
    maybeAddPageForSpace(doc, 310);
    drawSectionTitle(doc, "Annotated X-ray");
    const xrayStoragePath = report.storage_path;
    let imageDrawn = false;
    const frameX = margin;
    const frameY = doc.y;
    const frameW = contentW;
    const frameH = 286;
    drawInfoBox(doc, {
      x: frameX,
      y: frameY,
      width: frameW,
      height: frameH,
      fill: "#f9fafb",
      stroke: "#d1d5db",
    });
    if (xrayStoragePath) {
      const absolute = path.resolve(process.cwd(), xrayStoragePath);
      if (fs.existsSync(absolute)) {
        try {
          const opened = doc.openImage(absolute);
          const naturalW = Number(opened.width) || 1;
          const naturalH = Number(opened.height) || 1;
          const imageMaxW = frameW - 24;
          const imageMaxH = frameH - 24;
          const scale = Math.min(imageMaxW / naturalW, imageMaxH / naturalH);
          const imageW = naturalW * scale;
          const imageH = naturalH * scale;
          const imgX = frameX + (frameW - imageW) / 2;
          const imgY = frameY + (frameH - imageH) / 2;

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
        } catch (err) {
          drawWrappedText(
            doc,
            `Annotated image could not be embedded: ${err.message}`,
            frameX + 18,
            frameY + 128,
            {
              width: frameW - 36,
              height: 36,
              font: "Helvetica-Bold",
              fontSize: 10,
              color: "#b91c1c",
            }
          );
        }
      }
    }
    if (!imageDrawn) {
      drawWrappedText(doc, "Annotated X-ray image not available for embedding.", frameX + 18, frameY + 128, {
        width: frameW - 36,
        height: 32,
        font: "Helvetica-Bold",
        fontSize: 10,
        color: "#b91c1c",
      });
    }
    doc.y = frameY + frameH + 18;

    // Summary
    maybeAddPageForSpace(doc, 122);
    drawSectionTitle(doc, "Summary");
    const summaryY = doc.y;
    const summaryText = report.payload?.summary || "No summary available.";
    const summaryHeight = Math.max(
      58,
      Math.min(132, doc.heightOfString(summaryText, { width: contentW - 24 }) + 18)
    );
    drawInfoBox(doc, { x: margin, y: summaryY, width: contentW, height: summaryHeight });
    drawWrappedText(doc, summaryText, margin + 12, summaryY + 10, {
      width: contentW - 24,
      height: summaryHeight - 18,
      fontSize: 10.5,
      color: "#1f2937",
      lineGap: 2,
    });
    doc.y = summaryY + summaryHeight + 14;

    // Findings list — only includes detections that passed the 0.6 cut.
    maybeAddPageForSpace(doc, 130);
    drawSectionTitle(doc, "Findings");
    if (findings.length === 0) {
      const emptyY = doc.y;
      drawInfoBox(doc, { x: margin, y: emptyY, width: contentW, height: 46, fill: "#f9fafb" });
      drawWrappedText(
        doc,
        "No findings at or above the configured confidence threshold.",
        margin + 12,
        emptyY + 15,
        {
          width: contentW - 24,
          height: 18,
          font: "Helvetica-Bold",
          fontSize: 10,
          color: "#374151",
        }
      );
      doc.y = emptyY + 58;
    } else {
      const columns = {
        tableX: margin,
        tableW: contentW,
        col1X: margin + 6,
        col1W: 18,
        col1Right: margin + 28,
        col2X: margin + 34,
        col2W: 184,
        col2Right: margin + 224,
        col3X: margin + 230,
        col3W: 76,
        col3Right: margin + 312,
        col4X: margin + 318,
        col4W: contentW - 324,
      };

      drawFindingsTableHeader(doc, columns);
      findings.forEach((f, index) => {
        const rowHeight = 34;
        if (doc.y + rowHeight + 8 > pageBottom()) {
          doc.addPage();
          drawFindingsTableHeader(doc, columns);
        }
        const rowY = doc.y;
        const rowTextY = rowY + 7;
        const color = detectionColor(f.condition_name);
        const confidence =
          f.confidence != null
            ? `${Math.round(Number(f.confidence) * 100)}%`
            : "n/a";
        const detectedAt = formatIso(f.detected_at);

        doc.save();
        if (index % 2 === 0) {
          doc.rect(columns.tableX, rowY, columns.tableW, rowHeight).fill("#f9fafb");
        }
        doc
          .rect(columns.tableX, rowY, columns.tableW, rowHeight)
          .lineWidth(0.7)
          .strokeColor("#e5e7eb")
          .stroke();
        doc
          .moveTo(columns.col1Right, rowY)
          .lineTo(columns.col1Right, rowY + rowHeight)
          .moveTo(columns.col2Right, rowY)
          .lineTo(columns.col2Right, rowY + rowHeight)
          .moveTo(columns.col3Right, rowY)
          .lineTo(columns.col3Right, rowY + rowHeight)
          .lineWidth(0.7)
          .strokeColor("#e5e7eb")
          .stroke();
        doc.restore();

        drawWrappedText(doc, String(index + 1), columns.col1X, rowTextY, {
          width: columns.col1W,
          height: rowHeight - 10,
          fontSize: 9.5,
        });
        drawWrappedText(doc, f.condition_name || "Unknown", columns.col2X, rowTextY, {
          width: columns.col2W,
          height: rowHeight - 10,
          font: "Helvetica-Bold",
          fontSize: 9.5,
          color,
        });
        drawWrappedText(doc, confidence, columns.col3X, rowTextY, {
          width: columns.col3W,
          height: rowHeight - 10,
          fontSize: 9.5,
        });
        drawWrappedText(doc, detectedAt, columns.col4X, rowTextY, {
          width: columns.col4W,
          height: rowHeight - 10,
          fontSize: 9,
        });

        doc.y = rowY + rowHeight;
      });
      doc.y += 10;
    }

    // Disclaimer
    maybeAddPageForSpace(doc, 74);
    const disclaimerText =
      report.payload?.disclaimer ||
      "AI-generated findings are supportive insights and must be reviewed by a qualified dental professional.";
    const disclaimerY = doc.y;
    doc
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .fillColor("#6b7280")
      .text("Clinical Note", margin, disclaimerY, { width: contentW });
    doc.moveDown(0.25);
    drawWrappedText(doc, disclaimerText, margin, doc.y, {
      width: contentW,
      height: 38,
      fontSize: 8.5,
      color: "#6b7280",
      lineGap: 1,
    });

    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor("#9ca3af")
      .text(`OdontoX Report ${report.id}`, margin, pageBottom() + 16, {
        width: contentW,
        align: "center",
        lineBreak: false,
      });

    doc.end();
  });

module.exports = {
  createReport,
  getReportById,
  getLatestReportForXray,
  getAnnotatedImagePath,
  buildPdfBuffer,
};
