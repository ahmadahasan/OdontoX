"use strict";

require("dotenv").config();

const nodemailer = require("nodemailer");
const {
  getSmtpConfigDiagnostics,
  sanitizeSmtpError,
} = require("../src/services/email.service");

async function main() {
  const diagnostics = getSmtpConfigDiagnostics();
  console.log("[SMTP] Config diagnostics", diagnostics);

  if (!diagnostics.host || !diagnostics.port || !diagnostics.user || !diagnostics.pass_configured) {
    console.error("[SMTP] Missing required SMTP configuration.");
    process.exitCode = 1;
    return;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: diagnostics.port,
    secure: diagnostics.secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  try {
    await transporter.verify();
    console.log("[SMTP] Verification succeeded.");
  } catch (error) {
    console.error("[SMTP] Verification failed", sanitizeSmtpError(error));
    process.exitCode = 1;
  }
}

main();
