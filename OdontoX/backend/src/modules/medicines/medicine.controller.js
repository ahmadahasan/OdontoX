const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const {
  listMedicines,
  getMedicineById,
  createMedicine,
  updateMedicine,
  deleteMedicine,
} = require("./medicine.service");

const getMedicines = asyncHandler(async (req, res) => {
  const data = await listMedicines();
  res.status(200).json({ success: true, message: "Medicines fetched successfully", data });
});

const getMedicine = asyncHandler(async (req, res) => {
  const data = await getMedicineById(req.params.id);
  res.status(200).json({ success: true, message: "Medicine fetched successfully", data });
});

const createMedicineHandler = asyncHandler(async (req, res) => {
  const { name, description, default_dosage } = req.body;
  if (!name) {
    throw new ApiError(400, "name is required");
  }
  const data = await createMedicine({ name, description, default_dosage });
  res.status(201).json({ success: true, message: "Medicine created successfully", data });
});

const updateMedicineHandler = asyncHandler(async (req, res) => {
  const { name, description, default_dosage } = req.body;
  if (!name) {
    throw new ApiError(400, "name is required");
  }
  const data = await updateMedicine({
    medicineId: req.params.id,
    name,
    description,
    default_dosage,
  });
  res.status(200).json({ success: true, message: "Medicine updated successfully", data });
});

const deleteMedicineHandler = asyncHandler(async (req, res) => {
  const data = await deleteMedicine(req.params.id);
  res.status(200).json({ success: true, message: "Medicine deleted successfully", data });
});

module.exports = {
  getMedicines,
  getMedicine,
  createMedicineHandler,
  updateMedicineHandler,
  deleteMedicineHandler,
};
