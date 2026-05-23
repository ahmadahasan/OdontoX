const { schedulingChatViaPython } = require("../../../integration/python-ai.client");
const { generateMockSchedulingReply } = require("./scheduling.mock");
// Phase 2: read flags from central env module.
const { pyAi } = require("../../../config/env");
const ApiError = require("../../../utils/ApiError");
const { getDentistByUserId } = require("../../dentists/dentist.service");
const { getClinicById } = require("../../clinics/clinic.service");

const usePythonSchedulingService = () => pyAi.use.scheduling;

const DOCTOR_CARD_RE = /\[\[\s*DOCTOR_CARD\s+([^\]]+?)\s*\]\]/gi;
const ATTR_RE = /(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/g;

const parseMarkerAttrs = (inner) => {
  const attrs = {};
  let match;
  while ((match = ATTR_RE.exec(inner)) !== null) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return attrs;
};

const markerValue = (value) => `"${String(value ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

const serializeDoctorCardMarker = (attrs) => {
  const orderedKeys = [
    "doctor_id",
    "doctor_name",
    "specialty",
    "clinic_name",
    "working_days",
    "working_hours",
    "doctor_rating_average",
    "doctor_rating_count",
    "clinic_rating_average",
    "clinic_rating_count",
    "address_label",
    "distance_km",
  ];
  const keys = [...orderedKeys, ...Object.keys(attrs).filter((key) => !orderedKeys.includes(key))];
  const body = keys
    .filter((key) => typeof attrs[key] !== "undefined" && attrs[key] !== null && attrs[key] !== "")
    .map((key) => `${key}=${markerValue(attrs[key])}`)
    .join(" ");
  return `[[DOCTOR_CARD ${body}]]`;
};

const formatRatingAverage = (value) => {
  if (value === null || typeof value === "undefined") return "";
  const numeric = Number(value);
  return Number.isFinite(numeric) ? String(numeric) : "";
};

const enrichDoctorCardMarkers = async (reply) => {
  const matches = [...String(reply || "").matchAll(DOCTOR_CARD_RE)];
  if (matches.length === 0) {
    return reply;
  }

  let enrichedReply = String(reply || "");
  for (const match of matches) {
    const attrs = parseMarkerAttrs(match[1]);
    const doctorId = Number(attrs.doctor_id);
    if (!Number.isSafeInteger(doctorId) || doctorId <= 0) {
      continue;
    }

    try {
      const dentist = await getDentistByUserId(doctorId);
      const clinic = dentist.clinic_id ? await getClinicById(dentist.clinic_id).catch(() => null) : null;
      const enrichedAttrs = {
        ...attrs,
        doctor_rating_average: formatRatingAverage(dentist.rating_average),
        doctor_rating_count: String(Number(dentist.rating_count || 0)),
        clinic_rating_average: formatRatingAverage(clinic?.rating_average),
        clinic_rating_count: clinic ? String(Number(clinic.rating_count || 0)) : "",
        address_label: dentist.address_label || clinic?.address_label || "",
      };
      enrichedReply = enrichedReply.replace(match[0], serializeDoctorCardMarker(enrichedAttrs));
    } catch (error) {
      console.warn(`[Scheduling] Could not enrich doctor card ${doctorId}: ${error && error.message}`);
    }
  }

  return enrichedReply;
};

const getSchedulingReply = async ({
  message,
  patientPhone = null,
  patientName = null,
  bookingGrantToken = null,
  patientLocation = null,
  locationPermissionState = "unknown",
}) => {
  if (!usePythonSchedulingService()) {
    // Feature flag intentionally off: dev/local mode using mock by design.
    return generateMockSchedulingReply({ message, patientPhone, patientName });
  }

  try {
    const result = await schedulingChatViaPython({
      message,
      patientPhone,
      patientName,
      bookingGrantToken,
      patientLocation,
      locationPermissionState,
    });
    return enrichDoctorCardMarkers(result.reply || "No response from scheduling agent.");
  } catch (error) {
    console.error(
      `[Scheduling] Python service failed: ${error && error.message}`,
      error && error.stack ? error.stack : ""
    );
    if (pyAi.allowMockAiFallback) {
      console.warn(
        "[Scheduling] ALLOW_MOCK_AI_FALLBACK=true → returning mock scheduling reply"
      );
      return generateMockSchedulingReply({ message, patientPhone, patientName });
    }
    throw new ApiError(
      502,
      `Scheduling service unavailable: ${error && error.message ? error.message : "upstream error"}`
    );
  }
};

module.exports = {
  getSchedulingReply,
};
