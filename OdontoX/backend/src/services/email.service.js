const fs = require("fs/promises");
const path = require("path");
const nodemailer = require("nodemailer");

const outboxPath = path.join(__dirname, "..", "..", "logs", "mail-outbox.log");

const getFrontendBaseUrl = () =>
  (process.env.FRONTEND_BASE_URL || "http://127.0.0.1:5174").replace(/\/$/, "");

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

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html,
  });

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

module.exports = {
  getFrontendBaseUrl,
  sendDentistInvitationEmail,
};
