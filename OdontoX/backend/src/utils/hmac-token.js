const crypto = require("crypto");

const HMAC_SECRET = (process.env.INTERNAL_HMAC_SECRET || "").trim();
const TOKEN_TTL_MS = 5 * 60 * 1000; // 5 minutes

const createBookingGrantToken = ({ patientUserId }) => {
  if (!HMAC_SECRET) {
    throw new Error("INTERNAL_HMAC_SECRET is not configured");
  }

  const payload = {
    patient_user_id: patientUserId,
    expires_at: Date.now() + TOKEN_TTL_MS,
    nonce: crypto.randomBytes(8).toString("hex"),
  };

  const data = JSON.stringify(payload);
  const signature = crypto
    .createHmac("sha256", HMAC_SECRET)
    .update(data)
    .digest("hex");

  return Buffer.from(JSON.stringify({ data, signature })).toString("base64url");
};

const verifyBookingGrantToken = (token) => {
  if (!HMAC_SECRET) {
    throw new Error("INTERNAL_HMAC_SECRET is not configured");
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  const { data, signature } = parsed;
  if (!data || !signature) {
    return null;
  }

  const expected = crypto
    .createHmac("sha256", HMAC_SECRET)
    .update(data)
    .digest("hex");

  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(data);
  } catch {
    return null;
  }

  if (!payload.patient_user_id || !payload.expires_at) {
    return null;
  }

  if (Date.now() > payload.expires_at) {
    return null;
  }

  return { patientUserId: payload.patient_user_id };
};

module.exports = {
  createBookingGrantToken,
  verifyBookingGrantToken,
};
