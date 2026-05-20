const fs = require("fs/promises");
const path = require("path");
const nodemailer = require("nodemailer");
const ApiError = require("../utils/ApiError");

const outboxPath = path.join(__dirname, "..", "..", "logs", "mail-outbox.log");

const getFrontendBaseUrl = () =>
  (process.env.FRONTEND_BASE_URL || "http://127.0.0.1:5174").replace(/\/$/, "");

const hasWrappingQuotes = (value) =>
  (value.startsWith('"') && value.endsWith('"')) ||
  (value.startsWith("'") && value.endsWith("'"));

const getSmtpConfigDiagnostics = () => {
  const pass = process.env.SMTP_PASS || "";
  const port = Number(process.env.SMTP_PORT);

  return {
    host: process.env.SMTP_HOST || null,
    port: Number.isFinite(port) ? port : null,
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER || null,
    from: process.env.SMTP_FROM || process.env.SMTP_USER || null,
    pass_configured: Boolean(pass),
    pass_length: pass.length,
    pass_has_leading_or_trailing_whitespace: pass !== pass.trim(),
    pass_has_wrapping_quotes: pass ? hasWrappingQuotes(pass) : false,
    pass_contains_spaces: /\s/.test(pass),
  };
};

const sanitizeSmtpError = (error) => ({
  name: error?.name || "Error",
  code: error?.code || null,
  command: error?.command || null,
  responseCode: error?.responseCode || null,
  response: error?.response || null,
  message: error?.message || "SMTP delivery failed",
});

const logSmtpFailure = (error) => {
  const safeError = sanitizeSmtpError(error);
  const diagnostics = getSmtpConfigDiagnostics();
  console.warn("[SMTP] Delivery failed", { error: safeError, config: diagnostics });
};

const writeDevOutbox = async ({ to, subject, text }) => {
  await fs.mkdir(path.dirname(outboxPath), { recursive: true });
  await fs.appendFile(
    outboxPath,
    [
      `--- ${new Date().toISOString()} ---`,
      `To: ${to}`,
      `Subject: ${subject}`,
      text,
      "",
    ].join("\n"),
    "utf8"
  );
};

const sendEmail = async ({ to, subject, text, html }) => {
  const hasSmtp =
    process.env.SMTP_HOST &&
    process.env.SMTP_PORT &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS;

  if (!hasSmtp) {
    await writeDevOutbox({ to, subject, text });
    console.log(`Email written to dev outbox for ${to}: ${subject}`);
    return { delivered: false, outbox_path: outboxPath };
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      html,
    });
  } catch (error) {
    logSmtpFailure(error);

    if (process.env.NODE_ENV !== "production") {
      await writeDevOutbox({ to, subject, text });
      console.warn(`SMTP delivery failed; email written to dev outbox for ${to}: ${subject}`);
      return { delivered: false, outbox_path: outboxPath };
    }

    throw new ApiError(502, "Email delivery failed. Please try again later.");
  }

  return { delivered: true };
};

const sendDentistInvitationEmail = async ({ to, fullName, clinicName, inviteUrl }) => {
  const subject = "Complete your OdontoX dentist profile";
  const text = [
    `Hello ${fullName},`,
    "",
    `${clinicName} invited you to join OdontoX as a dentist.`,
    "Open this link to finish your profile and create your password:",
    inviteUrl,
    "",
    "If you did not expect this invitation, you can ignore this email.",
  ].join("\n");

  const html = `
    <p>Hello ${fullName},</p>
    <p>${clinicName} invited you to join OdontoX as a dentist.</p>
    <p><a href="${inviteUrl}">Finish your profile</a></p>
    <p>If you did not expect this invitation, you can ignore this email.</p>
  `;

  return sendEmail({ to, subject, text, html });
};

const sendBookingOtpEmail = async ({ to, code, expiresInMinutes }) => {
  const subject = "Your OdontoX appointment verification code";
  const text = [
    "Your OdontoX appointment verification code is:",
    "",
    code,
    "",
    `This code expires in ${expiresInMinutes} minutes.`,
    "If you did not request this appointment, you can ignore this email.",
  ].join("\n");

  const html = `
    <p>Your OdontoX appointment verification code is:</p>
    <p style="font-size:24px;font-weight:700;letter-spacing:4px">${code}</p>
    <p>This code expires in ${expiresInMinutes} minutes.</p>
    <p>If you did not request this appointment, you can ignore this email.</p>
  `;

  return sendEmail({ to, subject, text, html });
};

const sendPasswordResetOtpEmail = async ({ to, code, expiresInMinutes }) => {
  const subject = "Your OdontoX password reset verification code";
  const text = [
    "Your OdontoX password reset verification code is:",
    "",
    code,
    "",
    `This code expires in ${expiresInMinutes} minutes.`,
    "If you did not request a password reset, you can ignore this email.",
  ].join("\n");

  const html = `
    <p>Your OdontoX password reset verification code is:</p>
    <p style="font-size:24px;font-weight:700;letter-spacing:4px">${code}</p>
    <p>This code expires in ${expiresInMinutes} minutes.</p>
    <p>If you did not request a password reset, you can ignore this email.</p>
  `;

  return sendEmail({ to, subject, text, html });
};

module.exports = {
  getFrontendBaseUrl,
  getSmtpConfigDiagnostics,
  sanitizeSmtpError,
  sendEmail,
  sendBookingOtpEmail,
  sendPasswordResetOtpEmail,
  sendDentistInvitationEmail,
};
