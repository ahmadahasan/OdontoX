const ApiError = require("./ApiError");

const LOCATION_TEXT_FIELDS = ["address_label", "google_place_id"];

const normalizeLocationText = (field, value) => {
  if (value === null) {
    return null;
  }
  if (typeof value !== "string") {
    throw new ApiError(400, `${field} must be a string or null`);
  }
  const normalized = value.trim();
  if (normalized.length > 255) {
    throw new ApiError(400, `${field} must be 255 characters or fewer`);
  }
  return normalized || null;
};

const normalizeCoordinate = (field, value, min, max) => {
  if (value === null || value === "") {
    return null;
  }
  if (typeof value === "boolean" || Array.isArray(value)) {
    throw new ApiError(400, `${field} must be a number or null`);
  }
  const normalized = Number(value);
  if (!Number.isFinite(normalized) || normalized < min || normalized > max) {
    throw new ApiError(400, `${field} must be between ${min} and ${max}`);
  }
  return normalized;
};

const normalizeLocationFields = (payload = {}) => {
  const normalized = {};

  for (const field of LOCATION_TEXT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(payload, field) && typeof payload[field] !== "undefined") {
      normalized[field] = normalizeLocationText(field, payload[field]);
    }
  }

  if (Object.prototype.hasOwnProperty.call(payload, "latitude") && typeof payload.latitude !== "undefined") {
    normalized.latitude = normalizeCoordinate("latitude", payload.latitude, -90, 90);
  }
  if (Object.prototype.hasOwnProperty.call(payload, "longitude") && typeof payload.longitude !== "undefined") {
    normalized.longitude = normalizeCoordinate("longitude", payload.longitude, -180, 180);
  }

  return normalized;
};

module.exports = { normalizeLocationFields };
