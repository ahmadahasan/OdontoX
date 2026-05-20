const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const { uploadXraySchema } = require("./xray.validation");
const {
  createXray,
  getXrayById,
  listUserXrays,
  getXrayFilePath,
  deleteXrayById,
} = require("./xray.service");

const uploadXray = asyncHandler(async (req, res) => {
  const { error, value } = uploadXraySchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  if (!req.file) {
    throw new ApiError(400, "No image uploaded");
  }

  const data = await createXray({
    userId: req.user.id,
    file: req.file,
  });

  res.status(201).json({
    success: true,
    message: "X-ray uploaded successfully",
    data,
  });
});

const getXrays = asyncHandler(async (req, res) => {
  const data = await listUserXrays({
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "X-rays fetched successfully",
    data,
  });
});

const getXray = asyncHandler(async (req, res) => {
  const data = await getXrayById({
    xrayId: req.params.id,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "X-ray fetched successfully",
    data,
  });
});

const getXrayFile = asyncHandler(async (req, res) => {
  const { xray, absolutePath } = await getXrayFilePath({
    xrayId: req.params.id,
    userId: req.user.id,
    user: req.user,
  });

  res.sendFile(absolutePath, {
    headers: {
      "Content-Disposition": `inline; filename="${xray.original_filename}"`,
    },
  });
});

const deleteXray = asyncHandler(async (req, res) => {
  const data = await deleteXrayById({
    xrayId: req.params.id,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "X-ray deleted successfully",
    data,
  });
});

module.exports = {
  uploadXray,
  getXrays,
  getXray,
  getXrayFile,
  deleteXray,
};
