const crypto = require("crypto");
const { Transaction } = require("sequelize");
const ApiError = require("../utils/ApiError");
const { AppointmentBookingOtp, TimeSlot } = require("../models");
const { assertPhoneCompleted } = require("./access-control.service");
const { sendBookingOtpEmail } = require("./email.service");
const { sendSms } = require("./sms.service");

const PURPOSE = "appointment_booking";
const DEFAULT_TTL_SECONDS = 300;
const DEFAULT_RESEND_COOLDOWN_SECONDS = 60;
const DEFAULT_MAX_ATTEMPTS = 5;

const configNumber = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const ttlSeconds = () => configNumber("BOOKING_OTP_TTL_SECONDS", DEFAULT_TTL_SECONDS);
const resendCooldownSeconds = () =>
  configNumber("BOOKING_OTP_RESEND_COOLDOWN_SECONDS", DEFAULT_RESEND_COOLDOWN_SECONDS);
const maxAttempts = () => configNumber("BOOKING_OTP_MAX_ATTEMPTS", DEFAULT_MAX_ATTEMPTS);
const deliveryChannel = () => String(process.env.BOOKING_OTP_DELIVERY_CHANNEL || "email").toLowerCase();

const normalizePhone = (phone) => String(phone || "").replace(/[\s().-]/g, "");

const assertSmsPhone = (phone) => {
  const normalized = normalizePhone(phone);
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new ApiError(400, "Phone number must be in E.164 format before SMS verification");
  }
  return normalized;
};

const maskPhone = (phone) => {
  const normalized = normalizePhone(phone);
  if (normalized.length <= 5) {
    return "***";
  }
  return `${normalized.slice(0, 3)}***${normalized.slice(-2)}`;
};

const assertEmail = (email) => {
  const normalized = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new ApiError(400, "Email address is required before email verification");
  }
  return normalized;
};

const maskEmail = (email) => {
  const normalized = assertEmail(email);
  const [local, domain] = normalized.split("@");
  const visibleLocal = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visibleLocal}***@${domain}`;
};

const hashOtp = (code, userId, slotId) => {
  const secret = process.env.BOOKING_OTP_HASH_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new ApiError(503, "OTP hashing is not configured");
  }

  return crypto
    .createHmac("sha256", secret)
    .update(`${PURPOSE}:${userId}:${slotId}:${code}`)
    .digest("hex");
};

const generateOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, "0");

const timingSafeEqualHex = (left, right) => {
  const leftBuffer = Buffer.from(String(left), "hex");
  const rightBuffer = Buffer.from(String(right), "hex");
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
};

const findActiveOtp = ({ userId, slotId, transaction }) =>
  AppointmentBookingOtp.findOne({
    where: {
      user_id: userId,
      slot_id: slotId,
      purpose: PURPOSE,
      consumed_at: null,
    },
    order: [["created_at", "DESC"], ["id", "DESC"]],
    transaction,
    lock: transaction ? Transaction.LOCK.UPDATE : undefined,
  });

const requestBookingOtp = async ({ actorId, slotId }) => {
  const actor = await assertPhoneCompleted(actorId);
  if (actor.role !== "patient") {
    throw new ApiError(403, "Booking verification codes are only available for patient accounts");
  }

  const numericSlotId = Number(slotId);
  if (!Number.isInteger(numericSlotId) || numericSlotId <= 0) {
    throw new ApiError(400, "slot_id is required");
  }

  const slot = await TimeSlot.findByPk(numericSlotId);
  if (!slot) {
    throw new ApiError(404, "Time slot not found");
  }
  if (slot.status !== "available") {
    throw new ApiError(409, "Time slot is no longer available");
  }

  const channel = deliveryChannel();
  if (!["email", "sms"].includes(channel)) {
    throw new ApiError(503, "Booking OTP delivery channel is not configured");
  }

  const destination = channel === "sms" ? assertSmsPhone(actor.phone) : assertEmail(actor.email);
  const now = new Date();
  const existing = await findActiveOtp({ userId: actor.id, slotId: numericSlotId });

  if (existing?.last_sent_at) {
    const elapsedSeconds = Math.floor((now.getTime() - new Date(existing.last_sent_at).getTime()) / 1000);
    const remainingSeconds = resendCooldownSeconds() - elapsedSeconds;
    if (remainingSeconds > 0) {
      throw new ApiError(429, `Please wait ${remainingSeconds} seconds before requesting another code`);
    }
  }

  await AppointmentBookingOtp.update(
    { consumed_at: now, updated_at: now },
    {
      where: {
        user_id: actor.id,
        slot_id: numericSlotId,
        purpose: PURPOSE,
        consumed_at: null,
      },
    }
  );

  const code = generateOtp();
  const expiresAt = new Date(now.getTime() + ttlSeconds() * 1000);

  const otp = await AppointmentBookingOtp.create({
    user_id: actor.id,
    slot_id: numericSlotId,
    purpose: PURPOSE,
    delivery_channel: channel,
    delivery_address: destination,
    phone: channel === "sms" ? destination : null,
    code_hash: hashOtp(code, actor.id, numericSlotId),
    expires_at: expiresAt,
    attempts: 0,
    max_attempts: maxAttempts(),
    consumed_at: null,
    last_sent_at: now,
    created_at: now,
    updated_at: now,
  });

  try {
    if (channel === "sms") {
      await sendSms({
        to: destination,
        body: `Your OdontoX appointment verification code is ${code}. It expires in ${Math.floor(ttlSeconds() / 60)} minutes.`,
      });
    } else {
      await sendBookingOtpEmail({
        to: destination,
        code,
        expiresInMinutes: Math.floor(ttlSeconds() / 60),
      });
    }
  } catch (error) {
    otp.consumed_at = new Date();
    otp.updated_at = otp.consumed_at;
    await otp.save();
    throw error;
  }

  return {
    delivery_channel: channel,
    masked_phone: channel === "sms" ? maskPhone(destination) : maskEmail(destination),
    masked_email: channel === "email" ? maskEmail(destination) : null,
    expires_in_seconds: ttlSeconds(),
    resend_cooldown_seconds: resendCooldownSeconds(),
  };
};

const verifyBookingOtp = async ({ userId, slotId, code, transaction }) => {
  const otpCode = String(code || "").trim();
  if (!/^\d{6}$/.test(otpCode)) {
    throw new ApiError(400, "Enter the 6-digit verification code");
  }

  const otp = await findActiveOtp({ userId, slotId, transaction });
  if (!otp) {
    throw new ApiError(400, "Verification code is invalid or expired");
  }

  const now = new Date();
  if (new Date(otp.expires_at).getTime() <= now.getTime()) {
    otp.consumed_at = now;
    otp.updated_at = now;
    await otp.save({ transaction });
    throw new ApiError(400, "Verification code has expired. Request a new code.");
  }

  if (Number(otp.attempts) >= Number(otp.max_attempts)) {
    throw new ApiError(429, "Too many incorrect codes. Request a new code.");
  }

  const expectedHash = hashOtp(otpCode, userId, slotId);
  if (!timingSafeEqualHex(expectedHash, otp.code_hash)) {
    otp.attempts = Number(otp.attempts || 0) + 1;
    if (otp.attempts >= Number(otp.max_attempts)) {
      otp.consumed_at = now;
    }
    otp.updated_at = now;
    await otp.save({ transaction });
    throw new ApiError(
      otp.attempts >= Number(otp.max_attempts) ? 429 : 400,
      otp.attempts >= Number(otp.max_attempts)
        ? "Too many incorrect codes. Request a new code."
        : "Verification code is incorrect"
    );
  }

  otp.consumed_at = now;
  otp.updated_at = now;
  await otp.save({ transaction });
  return true;
};

module.exports = {
  PURPOSE,
  maskPhone,
  requestBookingOtp,
  verifyBookingOtp,
};
