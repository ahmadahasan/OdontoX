const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const ApiError = require("../../utils/ApiError");
const { Xray } = require("../../models");

const normalizeStoredPath = (storedPath) => path.resolve(process.cwd(), storedPath);

const mapXray = (xray) => ({
  id: Number(xray.id),
  patient_id: Number(xray.patient_id),
  uploaded_by: Number(xray.uploaded_by),
  original_filename: xray.original_filename,
  storage_path: xray.storage_path,
  sha256: xray.sha256,
  created_at: xray.created_at,
  session_id: xray.session_id ? Number(xray.session_id) : null,
  file_size: xray.file_size,
  mime_type: xray.mime_type,
});

const getXrayRecord = async ({ xrayId, userId }) => {
  const xray = await Xray.findOne({
    where: {
      id: xrayId,
      patient_id: userId,
    },
  });

  if (!xray) {
    throw new ApiError(404, "X-ray not found or access denied");
  }

  return xray;
};

const createXray = async ({ userId, file, sessionId = null }) => {
  if (!file) {
    throw new ApiError(400, "No image uploaded");
  }

  const fileBuffer = fs.readFileSync(file.path);
  const sha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");

  const xray = await Xray.create({
    patient_id: userId,
    uploaded_by: userId,
    original_filename: file.originalname,
    storage_path: file.path,
    sha256,
    created_at: new Date(),
    session_id: sessionId,
    file_size: file.size || null,
    mime_type: file.mimetype || null,
  });

  return mapXray(xray);
};

const getXrayById = async ({ xrayId, userId }) => mapXray(await getXrayRecord({ xrayId, userId }));

const listUserXrays = async ({ userId }) => {
  const xrays = await Xray.findAll({
    where: { patient_id: userId },
    order: [["created_at", "DESC"]],
  });

  return xrays.map(mapXray);
};

const getXrayFilePath = async ({ xrayId, userId }) => {
  const xray = await getXrayById({ xrayId, userId });
  const absolutePath = normalizeStoredPath(xray.storage_path);

  if (!fs.existsSync(absolutePath)) {
    throw new ApiError(404, "Stored X-ray file was not found");
  }

  return {
    xray,
    absolutePath,
  };
};

const deleteXrayById = async ({ xrayId, userId }) => {
  const xray = await getXrayRecord({ xrayId, userId });
  const absolutePath = normalizeStoredPath(xray.storage_path);

  await xray.destroy();

  if (fs.existsSync(absolutePath)) {
    fs.unlinkSync(absolutePath);
  }

  return {
    id: Number(xray.id),
    deleted: true,
  };
};

module.exports = {
  createXray,
  getXrayById,
  listUserXrays,
  getXrayFilePath,
  deleteXrayById,
};
