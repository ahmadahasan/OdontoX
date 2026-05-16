const jwt = require("jsonwebtoken");

const DEFAULT_EXPIRES_IN = "7d";
const WEAK_SECRETS = new Set(["", "change-me", "secret", "changeme"]);

const getSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || WEAK_SECRETS.has(secret.trim().toLowerCase())) {
    throw new Error(
      "JWT_SECRET is missing or set to a weak default. Set a long random value in your environment."
    );
  }
  return secret;
};

const getExpiresIn = () => {
  const value = (process.env.JWT_EXPIRES_IN || "").trim();
  return value || DEFAULT_EXPIRES_IN;
};

const generateToken = (payload) => {
  return jwt.sign(payload, getSecret(), { expiresIn: getExpiresIn() });
};

module.exports = {
  generateToken,
};
