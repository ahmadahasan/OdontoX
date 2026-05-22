const { sequelize } = require("../models");

const toAggregate = (row) => ({
  rating_average: Number(row?.rating_count || 0) > 0 ? Number(Number(row.rating_average).toFixed(2)) : null,
  rating_count: Number(row?.rating_count || 0),
});

const emptyAggregate = () => ({ rating_average: null, rating_count: 0 });

const mapAggregateRows = (rows, key) => {
  const aggregates = new Map();
  for (const row of rows || []) {
    aggregates.set(Number(row[key]), toAggregate(row));
  }
  return aggregates;
};

const getDoctorRatingAggregates = async (dentistIds) => {
  const ids = [...new Set((dentistIds || []).map(Number).filter(Number.isSafeInteger))];
  if (ids.length === 0) {
    return new Map();
  }

  const [rows] = await sequelize.query(
    `SELECT dentist_id, ROUND(AVG(rating), 2) AS rating_average, COUNT(*) AS rating_count
       FROM doctor_ratings
      WHERE dentist_id IN (:dentistIds)
      GROUP BY dentist_id`,
    { replacements: { dentistIds: ids } }
  );
  return mapAggregateRows(rows, "dentist_id");
};

const getClinicRatingAggregates = async (clinicIds) => {
  const ids = [...new Set((clinicIds || []).map(Number).filter(Number.isSafeInteger))];
  if (ids.length === 0) {
    return new Map();
  }

  const [rows] = await sequelize.query(
    `SELECT clinic_id, ROUND(AVG(rating), 2) AS rating_average, COUNT(*) AS rating_count
       FROM clinic_ratings
      WHERE clinic_id IN (:clinicIds)
      GROUP BY clinic_id`,
    { replacements: { clinicIds: ids } }
  );
  return mapAggregateRows(rows, "clinic_id");
};

module.exports = {
  emptyAggregate,
  getDoctorRatingAggregates,
  getClinicRatingAggregates,
};
