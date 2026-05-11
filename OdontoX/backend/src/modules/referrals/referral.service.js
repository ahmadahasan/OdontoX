const sequelize = require("../../config/db");
const ApiError = require("../../utils/ApiError");

const listReferrals = async (user) => {
  let clause = "";
  let replacements = {};

  if (user.role === "dentist") {
    clause = "WHERE r.from_dentist_id = :userId";
    replacements = { userId: user.id };
  } else if (user.role === "patient") {
    clause = "WHERE x.patient_id = :userId";
    replacements = { userId: user.id };
  }

  const [rows] = await sequelize.query(
    `
    SELECT
      r.id,
      r.xray_id,
      r.from_dentist_id,
      r.to_specialist_email,
      r.note,
      r.created_at,
      x.patient_id,
      dentist.full_name AS dentist_name
    FROM referrals r
    JOIN xrays x ON x.id = r.xray_id
    LEFT JOIN users dentist ON dentist.id = r.from_dentist_id
    ${clause}
    ORDER BY r.created_at DESC, r.id DESC
    `,
    {
      replacements,
    }
  );

  return rows;
};

const getReferralById = async ({ referralId, user }) => {
  const rows = await listReferrals(user);
  const referral = rows.find((item) => Number(item.id) === Number(referralId));

  if (!referral) {
    throw new ApiError(404, "Referral not found");
  }

  return referral;
};

const createReferral = async ({ xray_id, from_dentist_id, to_specialist_email, note }) => {
  const [result] = await sequelize.query(
    `
    INSERT INTO referrals (
      xray_id,
      from_dentist_id,
      to_specialist_email,
      note,
      created_at
    )
    VALUES (
      :xrayId,
      :fromDentistId,
      :email,
      :note,
      NOW()
    )
    `,
    {
      replacements: {
        xrayId: xray_id,
        fromDentistId: from_dentist_id,
        email: to_specialist_email,
        note: note || null,
      },
    }
  );

  const referralId = typeof result === "number" ? result : result?.insertId;

  return getReferralById({
    referralId,
    user: { id: from_dentist_id, role: "dentist" },
  });
};

module.exports = {
  listReferrals,
  getReferralById,
  createReferral,
};
