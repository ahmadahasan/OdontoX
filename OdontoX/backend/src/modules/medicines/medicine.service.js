const ApiError = require("../../utils/ApiError");
const { MedicineMaster } = require("../../models");

const mapMedicine = (medicine) => ({
  id: Number(medicine.id),
  name: medicine.name,
  description: medicine.description,
  default_dosage: medicine.default_dosage,
  created_by_admin: Boolean(medicine.created_by_admin),
  created_at: medicine.created_at,
});

const getMedicineRecord = async (medicineId) => {
  const medicine = await MedicineMaster.findByPk(medicineId);
  if (!medicine) {
    throw new ApiError(404, "Medicine not found");
  }
  return medicine;
};

const listMedicines = async () => {
  const medicines = await MedicineMaster.findAll({
    order: [
      ["name", "ASC"],
      ["id", "ASC"],
    ],
  });

  return medicines.map(mapMedicine);
};

const getMedicineById = async (medicineId) => mapMedicine(await getMedicineRecord(medicineId));

const createMedicine = async ({ name, description = null, default_dosage = null }) => {
  const medicine = await MedicineMaster.create({
    name,
    description,
    default_dosage,
    created_by_admin: true,
    created_at: new Date(),
  });

  return getMedicineById(medicine.id);
};

const updateMedicine = async ({ medicineId, name, description = null, default_dosage = null }) => {
  const medicine = await getMedicineRecord(medicineId);
  await medicine.update({
    name,
    description,
    default_dosage,
  });

  return getMedicineById(medicineId);
};

const deleteMedicine = async (medicineId) => {
  const medicine = await getMedicineRecord(medicineId);
  await medicine.destroy();
  return {
    id: Number(medicineId),
    deleted: true,
  };
};

module.exports = {
  listMedicines,
  getMedicineById,
  createMedicine,
  updateMedicine,
  deleteMedicine,
};
