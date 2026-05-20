"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { afterEach, beforeEach, describe, it } = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const PATIENT_SERVICE_PATH = path.join(ROOT, "src/modules/patients/patient.service.js");

let queryRows;
let capturedSql;
let capturedReplacements;

function installMocks() {
  queryRows = [];
  capturedSql = "";
  capturedReplacements = null;

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      ChatSession: {},
      Clinic: {},
      MedicationSchedule: {},
      MedicineMaster: {},
      Message: {},
      Notification: {},
      Patient: {},
      Prescription: {},
      PrescriptionItem: {},
      User: {},
      sequelize: {
        query: async (sql, { replacements }) => {
          capturedSql = sql;
          capturedReplacements = replacements;
          return [queryRows];
        },
      },
    },
  };

  delete require.cache[PATIENT_SERVICE_PATH];
}

beforeEach(installMocks);

afterEach(() => {
  delete require.cache[MODELS_PATH];
  delete require.cache[PATIENT_SERVICE_PATH];
});

describe("patient clinic chat options", () => {
  it("returns appointment-scoped dentist display context", async () => {
    queryRows = [
      {
        clinic_id: 3,
        clinic_name: "Downtown Dental",
        dentist_id: 7,
        dentist_name: "Dr. Ada",
        dentist_email: "ada@example.test",
        dentist_phone: "+15550007",
        dentist_specialization: "Orthodontics",
        latest_slot_date: "2026-05-22",
        appointment_date: "2026-05-22",
        appointment_start_time: "09:00:00",
        appointment_end_time: "09:30:00",
        appointment_status: "confirmed",
        appointment_context: "upcoming",
      },
    ];

    const { listMyClinicChatOptions } = require(PATIENT_SERVICE_PATH);
    const result = await listMyClinicChatOptions({ userId: 10 });

    assert.equal(capturedReplacements.userId, 10);
    assert.match(capturedSql, /FROM appointments a/i);
    assert.match(capturedSql, /a\.patient_id = :userId/i);
    assert.match(capturedSql, /a\.status <> 'cancelled'/i);
    assert.match(capturedSql, /LEFT JOIN dentists dp/i);
    assert.deepEqual(result, [
      {
        clinic_id: 3,
        clinic_name: "Downtown Dental",
        dentist_id: 7,
        dentist_name: "Dr. Ada",
        dentist_email: "ada@example.test",
        dentist_phone: "+15550007",
        dentist_specialization: "Orthodontics",
        latest_slot_date: "2026-05-22",
        appointment_date: "2026-05-22",
        appointment_start_time: "09:00:00",
        appointment_end_time: "09:30:00",
        appointment_status: "confirmed",
        appointment_context: "upcoming",
      },
    ]);
  });
});
