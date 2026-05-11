const sequelize = require("../../config/db");
const ApiError = require("../../utils/ApiError");

const parseMedicationInstructions = (instructions) => {
  if (!instructions) {
    return { note: null, schedule: {} };
  }

  try {
    const parsed = JSON.parse(instructions);
    if (parsed && typeof parsed === "object" && parsed.__odontox_schedule === true) {
      return {
        note: parsed.note || null,
        schedule: parsed.schedule || {},
      };
    }
  } catch (_error) {
    // Older rows stored plain instructions text.
  }

  return { note: instructions, schedule: {} };
};

const serializeMedicationInstructions = (medication) =>
  JSON.stringify({
    __odontox_schedule: true,
    note: medication.instructions || null,
    schedule: {
      days_per_week: medication.days_per_week ? Number(medication.days_per_week) : null,
      times_per_day: medication.times_per_day ? Number(medication.times_per_day) : null,
      duration_days: medication.duration_days ? Number(medication.duration_days) : null,
      start_date: medication.start_date || null,
      color: medication.color || null,
    },
  });

const mapMedication = (medication) => {
  const { note, schedule } = parseMedicationInstructions(medication.instructions);

  return {
    ...medication,
    instructions: note,
    days_per_week: schedule.days_per_week || null,
    times_per_day: schedule.times_per_day || null,
    duration_days: schedule.duration_days || null,
    start_date: schedule.start_date || null,
    color: schedule.color || null,
  };
};

const attachMedications = async (plans) => {
  if (plans.length === 0) {
    return plans;
  }

  const ids = plans.map((plan) => plan.id);
  const [medications] = await sequelize.query(
    `
    SELECT id, treatment_plan_id, med_name, dosage, instructions
    FROM medications
    WHERE treatment_plan_id IN (:ids)
    ORDER BY id ASC
    `,
    {
      replacements: { ids },
    }
  );

  const medicationMap = new Map();
  for (const medication of medications) {
    const current = medicationMap.get(medication.treatment_plan_id) || [];
    current.push(mapMedication(medication));
    medicationMap.set(medication.treatment_plan_id, current);
  }

  return plans.map((plan) => ({
    ...plan,
    medications: medicationMap.get(plan.id) || [],
  }));
};

const buildTreatmentPlanWhere = (user) => {
  if (user.role === "patient") {
    return {
      clause: "WHERE tp.patient_id = :userId",
      replacements: { userId: user.id },
    };
  }

  if (user.role === "dentist") {
    return {
      clause: "WHERE tp.dentist_id = :userId",
      replacements: { userId: user.id },
    };
  }

  return {
    clause: "",
    replacements: {},
  };
};

const listTreatmentPlans = async (user) => {
  const { clause, replacements } = buildTreatmentPlanWhere(user);
  const [rows] = await sequelize.query(
    `
    SELECT
      tp.id,
      tp.patient_id,
      tp.dentist_id,
      tp.diagnosis_summary,
      tp.plan_text,
      tp.created_at,
      patient.full_name AS patient_name,
      dentist.full_name AS dentist_name
    FROM treatment_plans tp
    JOIN users patient ON patient.id = tp.patient_id
    JOIN users dentist ON dentist.id = tp.dentist_id
    ${clause}
    ORDER BY tp.created_at DESC, tp.id DESC
    `,
    {
      replacements,
    }
  );

  return attachMedications(rows);
};

const getTreatmentPlanById = async ({ planId, user }) => {
  const { clause, replacements } = buildTreatmentPlanWhere(user);
  const [rows] = await sequelize.query(
    `
    SELECT
      tp.id,
      tp.patient_id,
      tp.dentist_id,
      tp.diagnosis_summary,
      tp.plan_text,
      tp.created_at,
      patient.full_name AS patient_name,
      dentist.full_name AS dentist_name
    FROM treatment_plans tp
    JOIN users patient ON patient.id = tp.patient_id
    JOIN users dentist ON dentist.id = tp.dentist_id
    ${clause ? `${clause} AND tp.id = :planId` : "WHERE tp.id = :planId"}
    LIMIT 1
    `,
    {
      replacements: {
        ...replacements,
        planId,
      },
    }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Treatment plan not found");
  }

  const [plan] = await attachMedications(rows);
  return plan;
};

const createTreatmentPlan = async ({
  patient_id,
  dentist_id,
  diagnosis_summary,
  plan_text,
  medications = [],
}) => {
  const [result] = await sequelize.query(
    `
    INSERT INTO treatment_plans (
      patient_id,
      dentist_id,
      diagnosis_summary,
      plan_text,
      created_at
    )
    VALUES (
      :patientId,
      :dentistId,
      :diagnosisSummary,
      :planText,
      NOW()
    )
    `,
    {
      replacements: {
        patientId: patient_id,
        dentistId: dentist_id,
        diagnosisSummary: diagnosis_summary,
        planText: plan_text,
      },
    }
  );

  const planId = typeof result === "number" ? result : result?.insertId;

  for (const medication of medications) {
    await sequelize.query(
      `
      INSERT INTO medications (
        treatment_plan_id,
        med_name,
        dosage,
        instructions
      )
      VALUES (
        :planId,
        :medName,
        :dosage,
        :instructions
      )
      `,
      {
        replacements: {
          planId,
          medName: medication.med_name,
          dosage: medication.dosage || null,
          instructions: serializeMedicationInstructions(medication),
        },
      }
    );
  }

  return getTreatmentPlanById({
    planId,
    user: { id: dentist_id, role: "dentist" },
  });
};

const updateTreatmentPlan = async ({
  planId,
  user,
  diagnosis_summary,
  plan_text,
}) => {
  await getTreatmentPlanById({ planId, user });

  await sequelize.query(
    `
    UPDATE treatment_plans
    SET diagnosis_summary = :diagnosisSummary, plan_text = :planText
    WHERE id = :planId
    `,
    {
      replacements: {
        planId,
        diagnosisSummary: diagnosis_summary,
        planText: plan_text,
      },
    }
  );

  return getTreatmentPlanById({ planId, user });
};

const deleteTreatmentPlan = async ({ planId, user }) => {
  await getTreatmentPlanById({ planId, user });

  await sequelize.query(
    `
    DELETE FROM treatment_plans
    WHERE id = :planId
    `,
    {
      replacements: { planId },
    }
  );

  return {
    id: Number(planId),
    deleted: true,
  };
};

const addMedication = async ({
  planId,
  user,
  med_name,
  dosage,
  instructions,
  days_per_week,
  times_per_day,
  duration_days,
  start_date,
  color,
}) => {
  await getTreatmentPlanById({ planId, user });

  const [result] = await sequelize.query(
    `
    INSERT INTO medications (
      treatment_plan_id,
      med_name,
      dosage,
      instructions
    )
    VALUES (
      :planId,
      :medName,
      :dosage,
      :instructions
    )
    `,
    {
      replacements: {
        planId,
        medName: med_name,
        dosage: dosage || null,
        instructions: serializeMedicationInstructions({
          instructions,
          days_per_week,
          times_per_day,
          duration_days,
          start_date,
          color,
        }),
      },
    }
  );

  return {
    id: typeof result === "number" ? result : result?.insertId,
    treatment_plan_id: Number(planId),
    med_name,
    dosage: dosage || null,
    instructions: instructions || null,
    days_per_week: days_per_week || null,
    times_per_day: times_per_day || null,
    duration_days: duration_days || null,
    start_date: start_date || null,
    color: color || null,
  };
};

const updateMedication = async ({
  planId,
  medicationId,
  user,
  med_name,
  dosage,
  instructions,
  days_per_week,
  times_per_day,
  duration_days,
  start_date,
  color,
}) => {
  await getTreatmentPlanById({ planId, user });

  await sequelize.query(
    `
    UPDATE medications
    SET med_name = :medName, dosage = :dosage, instructions = :instructions
    WHERE id = :medicationId AND treatment_plan_id = :planId
    `,
    {
      replacements: {
        planId,
        medicationId,
        medName: med_name,
        dosage: dosage || null,
        instructions: serializeMedicationInstructions({
          instructions,
          days_per_week,
          times_per_day,
          duration_days,
          start_date,
          color,
        }),
      },
    }
  );

  const [rows] = await sequelize.query(
    `
    SELECT id, treatment_plan_id, med_name, dosage, instructions
    FROM medications
    WHERE id = :medicationId AND treatment_plan_id = :planId
    LIMIT 1
    `,
    {
      replacements: { planId, medicationId },
    }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Medication not found");
  }

  return mapMedication(rows[0]);
};

const deleteMedication = async ({ planId, medicationId, user }) => {
  await getTreatmentPlanById({ planId, user });

  await sequelize.query(
    `
    DELETE FROM medications
    WHERE id = :medicationId AND treatment_plan_id = :planId
    `,
    {
      replacements: { planId, medicationId },
    }
  );

  return {
    id: Number(medicationId),
    deleted: true,
  };
};

module.exports = {
  listTreatmentPlans,
  getTreatmentPlanById,
  createTreatmentPlan,
  updateTreatmentPlan,
  deleteTreatmentPlan,
  addMedication,
  updateMedication,
  deleteMedication,
};
