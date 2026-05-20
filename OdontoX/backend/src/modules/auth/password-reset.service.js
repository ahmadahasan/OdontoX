const crypto = require("crypto");
const { Transaction } = require("sequelize");
const ApiError = require("../../utils/ApiError");
const { hashPassword } = require("../../utils/hash");
const { PasswordResetOtp, Role, User } = require("../../models");
const { sendPasswordResetOtpEmail } = require("../../services/email.service");

const DELIVERY_CHANNEL = "email";
const DEFAULT_TTL_SECONDS = 600;
const DEFAULT_RESEND_COOLDOWN_SECONDS = 60;
const DEFAULT_MAX_ATTEMPTS = 5;
const GENERIC_REQUEST_MESSAGE =
  "If an account matches that email, a password reset code has been sent.";
const INVALID_CODE_MESSAGE = "Verification code is invalid or expired";
const INVALID_TOKEN_MESSAGE = "Password reset token is invalid or expired";

const configNumber = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const ttlSeconds = () => configNumber("PASSWORD_RESET_OTP_TTL_SECONDS", DEFAULT_TTL_SECONDS);
const resendCooldownSeconds = () =>
  configNumber("PASSWORD_RESET_OTP_RESEND_COOLDOWN_SECONDS", DEFAULT_RESEND_COOLDOWN_SECONDS);
const maxAttempts = () =>
  configNumber("PASSWORD_RESET_OTP_MAX_ATTEMPTS", DEFAULT_MAX_ATTEMPTS);

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();
const normalizeRole = (role) => String(role || "").trim().toLowerCase();

const hashSecret = () => {
  const secret =
    process.env.PASSWORD_RESET_HASH_SECRET ||
    process.env.BOOKING_OTP_HASH_SECRET ||
    process.env.JWT_SECRET;
  if (!secret) {
    throw new ApiError(503, "Password reset hashing is not configured");
  }
  return secret;
};

const generateOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, "0");
const generateResetToken = () => crypto.randomBytes(32).toString("hex");

const hashValue = ({ kind, userId, role, value }) =>
  crypto
    .createHmac("sha256", hashSecret())
    .update(`password_reset:${kind}:${userId}:${normalizeRole(role)}:${value}`)
    .digest("hex");

const timingSafeEqualHex = (left, right) => {
  const leftBuffer = Buffer.from(String(left), "hex");
  const rightBuffer = Buffer.from(String(right), "hex");
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
};

const genericRequestResponse = () => ({
  message: GENERIC_REQUEST_MESSAGE,
  delivery_channel: DELIVERY_CHANNEL,
  expires_in_seconds: ttlSeconds(),
  resend_cooldown_seconds: resendCooldownSeconds(),
});

const findUserForRole = async ({ email, role }) => {
  const user = await User.findOne({
    where: { email: normalizeEmail(email), is_active: true },
    include: [{ model: Role, as: "role" }],
  });

  if (!user || normalizeRole(user.role?.name) !== normalizeRole(role)) {
    return null;
  }

  return user;
};

const findActiveOtp = ({ userId, role, transaction }) =>
  PasswordResetOtp.findOne({
    where: {
      user_id: userId,
      role: normalizeRole(role),
      consumed_at: null,
    },
    order: [["created_at", "DESC"], ["id", "DESC"]],
    transaction,
    lock: transaction ? Transaction.LOCK.UPDATE : undefined,
  });

const consumeActiveOtps = ({ userId, role }) =>
  PasswordResetOtp.update(
    { consumed_at: new Date(), updated_at: new Date() },
    {
      where: {
        user_id: userId,
        role: normalizeRole(role),
        consumed_at: null,
      },
    }
  );

const requestPasswordReset = async ({ email, role }) => {
  const response = genericRequestResponse();
  const user = await findUserForRole({ email, role });
  if (!user) {
    return response;
  }

  const existing = await findActiveOtp({ userId: user.id, role });
  if (existing?.last_sent_at) {
    const elapsedSeconds = Math.floor(
      (Date.now() - new Date(existing.last_sent_at).getTime()) / 1000
    );
    if (resendCooldownSeconds() - elapsedSeconds > 0) {
      return response;
    }
  }

  await consumeActiveOtps({ userId: user.id, role });

  const now = new Date();
  const code = generateOtp();
  const expiresAt = new Date(now.getTime() + ttlSeconds() * 1000);
  const otp = await PasswordResetOtp.create({
    user_id: user.id,
    role: normalizeRole(role),
    delivery_channel: DELIVERY_CHANNEL,
    delivery_address: normalizeEmail(user.email),
    code_hash: hashValue({ kind: "otp", userId: user.id, role, value: code }),
    reset_token_hash: null,
    expires_at: expiresAt,
    verified_at: null,
    consumed_at: null,
    attempts: 0,
    max_attempts: maxAttempts(),
    last_sent_at: now,
    created_at: now,
    updated_at: now,
  });

  try {
    await sendPasswordResetOtpEmail({
      to: user.email,
      code,
      expiresInMinutes: Math.max(1, Math.floor(ttlSeconds() / 60)),
    });
  } catch (error) {
    otp.consumed_at = new Date();
    otp.updated_at = otp.consumed_at;
    await otp.save();
    console.warn(`[PasswordReset] Email delivery failed: ${error.message}`);
  }

  return response;
};

const verifyPasswordResetOtp = async ({ email, role, code }) => {
  const otpCode = String(code || "").trim();
  if (!/^\d{6}$/.test(otpCode)) {
    throw new ApiError(400, "Enter the 6-digit verification code");
  }

  const user = await findUserForRole({ email, role });
  if (!user) {
    throw new ApiError(400, INVALID_CODE_MESSAGE);
  }

  const otp = await findActiveOtp({ userId: user.id, role });
  if (!otp) {
    throw new ApiError(400, INVALID_CODE_MESSAGE);
  }

  const now = new Date();
  if (new Date(otp.expires_at).getTime() <= now.getTime()) {
    otp.consumed_at = now;
    otp.updated_at = now;
    await otp.save();
    throw new ApiError(400, "Verification code has expired. Request a new code.");
  }

  if (Number(otp.attempts) >= Number(otp.max_attempts)) {
    otp.consumed_at = now;
    otp.updated_at = now;
    await otp.save();
    throw new ApiError(429, "Too many incorrect codes. Request a new code.");
  }

  const expectedHash = hashValue({ kind: "otp", userId: user.id, role, value: otpCode });
  if (!timingSafeEqualHex(expectedHash, otp.code_hash)) {
    otp.attempts = Number(otp.attempts || 0) + 1;
    if (otp.attempts >= Number(otp.max_attempts)) {
      otp.consumed_at = now;
    }
    otp.updated_at = now;
    await otp.save();
    throw new ApiError(
      otp.attempts >= Number(otp.max_attempts) ? 429 : 400,
      otp.attempts >= Number(otp.max_attempts)
        ? "Too many incorrect codes. Request a new code."
        : "Verification code is incorrect"
    );
  }

  const resetToken = generateResetToken();
  otp.verified_at = now;
  otp.reset_token_hash = hashValue({
    kind: "token",
    userId: user.id,
    role,
    value: resetToken,
  });
  otp.updated_at = now;
  await otp.save();

  return {
    reset_token: resetToken,
    expires_in_seconds: Math.max(
      0,
      Math.floor((new Date(otp.expires_at).getTime() - now.getTime()) / 1000)
    ),
  };
};

const completePasswordReset = async ({ email, role, reset_token, new_password }) => {
  const token = String(reset_token || "").trim();
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    throw new ApiError(400, INVALID_TOKEN_MESSAGE);
  }

  const user = await findUserForRole({ email, role });
  if (!user) {
    throw new ApiError(400, INVALID_TOKEN_MESSAGE);
  }

  const otp = await findActiveOtp({ userId: user.id, role });
  if (!otp || !otp.verified_at || !otp.reset_token_hash) {
    throw new ApiError(400, INVALID_TOKEN_MESSAGE);
  }

  const now = new Date();
  if (new Date(otp.expires_at).getTime() <= now.getTime()) {
    otp.consumed_at = now;
    otp.updated_at = now;
    await otp.save();
    throw new ApiError(400, INVALID_TOKEN_MESSAGE);
  }

  const expectedHash = hashValue({ kind: "token", userId: user.id, role, value: token });
  if (!timingSafeEqualHex(expectedHash, otp.reset_token_hash)) {
    throw new ApiError(400, INVALID_TOKEN_MESSAGE);
  }

  user.password_hash = await hashPassword(new_password);
  user.updated_at = now;
  await user.save?.();
  if (!user.save) {
    await user.update({ password_hash: user.password_hash, updated_at: now });
  }

  otp.consumed_at = now;
  otp.updated_at = now;
  await otp.save();

  return { updated: true };
};

module.exports = {
  GENERIC_REQUEST_MESSAGE,
  requestPasswordReset,
  verifyPasswordResetOtp,
  completePasswordReset,
};
