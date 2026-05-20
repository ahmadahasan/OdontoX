"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { beforeEach, describe, it } = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const ADMIN_SERVICE_PATH = path.join(ROOT, "src/modules/admin/admin.service.js");
const APPOINTMENT_SERVICE_PATH = path.join(ROOT, "src/modules/appointments/appointment.service.js");

const DAY_CODES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

let schedules;
let existingSlots;
let insertedSlots;
let dentistClinicId;

const dateAdd = (dateOnly, days) => {
  const date = new Date(`${dateOnly}T00:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const nextDateForDay = (dayCode) => {
  let cursor = dateAdd(new Date().toISOString().slice(0, 10), 1);
  for (let i = 0; i < 14; i += 1) {
    const code = DAY_CODES[new Date(`${cursor}T00:00:00`).getDay()];
    if (code === dayCode) return cursor;
    cursor = dateAdd(cursor, 1);
  }
  throw new Error(`Could not resolve next ${dayCode}`);
};

const makeSchedule = (overrides = {}) => ({
  id: overrides.id || schedules.length + 1,
  clinic_id: overrides.clinic_id || 10,
  dentist_id: overrides.dentist_id || 20,
  day_of_week: overrides.day_of_week || "mon",
  start_time: overrides.start_time || "09:00:00",
  end_time: overrides.end_time || "10:00:00",
  slot_duration: overrides.slot_duration || 30,
  break_duration: overrides.break_duration || 0,
  break_start_time: overrides.break_start_time || null,
  break_end_time: overrides.break_end_time || null,
  created_at: overrides.created_at || new Date(),
});

const makeSlot = (overrides = {}) => ({
  id: overrides.id || existingSlots.length + 1,
  clinic_id: overrides.clinic_id || 10,
  dentist_id: overrides.dentist_id || 20,
  slot_date: overrides.slot_date,
  start_time: overrides.start_time || "09:00:00",
  end_time: overrides.end_time || "09:30:00",
  status: overrides.status || "available",
  patient_id: overrides.patient_id || null,
  type: overrides.type === undefined ? "appointment" : overrides.type,
});

function installMocks() {
  schedules = [];
  existingSlots = [];
  insertedSlots = [];
  dentistClinicId = 10;

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      Appointment: {},
      Clinic: {},
      Dentist: {
        findByPk: async (id) =>
          Number(id) === 20
            ? {
                user_id: 20,
                clinic_id: dentistClinicId,
                user: { full_name: "Dr. Test" },
              }
            : null,
      },
      Patient: {},
      Role: {},
      Schedule: {
        findAll: async ({ where }) =>
          schedules.filter((schedule) => Number(schedule.dentist_id) === Number(where.dentist_id)),
      },
      TimeSlot: {
        findAll: async ({ where }) =>
          existingSlots.filter(
            (slot) =>
              Number(slot.dentist_id) === Number(where.dentist_id) &&
              slot.slot_date >= where.slot_date[Object.getOwnPropertySymbols(where.slot_date)[0]][0] &&
              slot.slot_date <= where.slot_date[Object.getOwnPropertySymbols(where.slot_date)[0]][1],
          ),
        bulkCreate: async (rows) => {
          insertedSlots.push(...rows);
          return rows;
        },
      },
      User: {},
      UserPrivacy: {},
      sequelize: {
        transaction: async (fn) => fn({}),
        query: async () => [[]],
      },
    },
  };

  [
    "src/modules/activity-logs/activity-log.service.js",
    "src/modules/message-reports/message-report.service.js",
    "src/modules/doctor-ai/doctor-ai.service.js",
    "src/modules/support/customer-care-feedback.service.js",
    "src/services/email.service.js",
    "src/config/db.js",
    "src/modules/appointments/appointment.service.js",
    "src/modules/admin/admin.service.js",
  ].forEach((relativePath) => {
    delete require.cache[path.join(ROOT, relativePath)];
  });

  require.cache[path.join(ROOT, "src/modules/activity-logs/activity-log.service.js")] = {
    id: path.join(ROOT, "src/modules/activity-logs/activity-log.service.js"),
    filename: path.join(ROOT, "src/modules/activity-logs/activity-log.service.js"),
    loaded: true,
    exports: { listActivityLogs: async () => [], getActivityLogById: async () => null },
  };
  require.cache[path.join(ROOT, "src/modules/message-reports/message-report.service.js")] = {
    id: path.join(ROOT, "src/modules/message-reports/message-report.service.js"),
    filename: path.join(ROOT, "src/modules/message-reports/message-report.service.js"),
    loaded: true,
    exports: { listMessageReports: async () => [], getMessageReportById: async () => null, updateMessageReport: async () => null },
  };
  require.cache[path.join(ROOT, "src/modules/doctor-ai/doctor-ai.service.js")] = {
    id: path.join(ROOT, "src/modules/doctor-ai/doctor-ai.service.js"),
    filename: path.join(ROOT, "src/modules/doctor-ai/doctor-ai.service.js"),
    loaded: true,
    exports: { listFeedbackForAdmin: async () => [], getAdminFeedbackFile: async () => null },
  };
  require.cache[path.join(ROOT, "src/modules/support/customer-care-feedback.service.js")] = {
    id: path.join(ROOT, "src/modules/support/customer-care-feedback.service.js"),
    filename: path.join(ROOT, "src/modules/support/customer-care-feedback.service.js"),
    loaded: true,
    exports: { listCustomerCareFeedbackForAdmin: async () => [] },
  };
  require.cache[path.join(ROOT, "src/services/email.service.js")] = {
    id: path.join(ROOT, "src/services/email.service.js"),
    filename: path.join(ROOT, "src/services/email.service.js"),
    loaded: true,
    exports: {
      getFrontendBaseUrl: () => "http://localhost:5173",
      sendDentistInvitationEmail: async () => ({ delivered: true }),
    },
  };

  delete require.cache[APPOINTMENT_SERVICE_PATH];
  delete require.cache[ADMIN_SERVICE_PATH];
}

beforeEach(installMocks);

describe("admin doctor slot generation", () => {
  it("previews candidate slots without inserting rows", async () => {
    const target = nextDateForDay("mon");
    schedules.push(makeSchedule({ day_of_week: "mon" }));
    const service = require("../src/modules/admin/admin.service");

    const preview = await service.previewDoctorSlotGeneration({
      dentistId: 20,
      dateFrom: target,
      dateTo: target,
    });

    assert.equal(preview.generated_slot_count, 2);
    assert.equal(preview.working_dates_count, 1);
    assert.equal(preview.skipped_off_day_count, 0);
    assert.equal(insertedSlots.length, 0);
  });

  it("generates only missing appointment slots with explicit appointment type", async () => {
    const target = nextDateForDay("mon");
    schedules.push(makeSchedule({ day_of_week: "mon" }));
    const service = require("../src/modules/admin/admin.service");

    const result = await service.generateDoctorSlots({
      dentistId: 20,
      dateFrom: target,
      dateTo: target,
    });

    assert.equal(result.inserted_slot_count, 2);
    assert.equal(insertedSlots.length, 2);
    assert.equal(insertedSlots[0].status, "available");
    assert.equal(insertedSlots[0].type, "appointment");
    assert.equal(insertedSlots[0].version, 1);
    assert.equal(insertedSlots[0].patient_id, null);
  });

  it("skips existing duplicate slots including legacy null-type rows", async () => {
    const target = nextDateForDay("mon");
    schedules.push(makeSchedule({ day_of_week: "mon" }));
    existingSlots.push(makeSlot({ slot_date: target, start_time: "09:00:00", end_time: "09:30:00", type: null }));
    const service = require("../src/modules/admin/admin.service");

    const result = await service.generateDoctorSlots({
      dentistId: 20,
      dateFrom: target,
      dateTo: target,
    });

    assert.equal(result.skipped_duplicate_count, 1);
    assert.equal(result.inserted_slot_count, 1);
    assert.deepEqual(insertedSlots.map((slot) => slot.start_time), ["09:30:00"]);
  });

  it("preserves booked and blocked slots without overwriting them", async () => {
    const target = nextDateForDay("mon");
    schedules.push(makeSchedule({ day_of_week: "mon" }));
    existingSlots.push(makeSlot({ slot_date: target, start_time: "09:00:00", end_time: "09:30:00", status: "booked" }));
    const service = require("../src/modules/admin/admin.service");

    const result = await service.generateDoctorSlots({
      dentistId: 20,
      dateFrom: target,
      dateTo: target,
    });

    assert.equal(result.skipped_booked_blocked_conflicts, 1);
    assert.equal(result.inserted_slot_count, 1);
    assert.equal(existingSlots[0].status, "booked");
  });

  it("counts off days and does not generate slots for them", async () => {
    const monday = nextDateForDay("mon");
    schedules.push(makeSchedule({ day_of_week: "mon" }));
    const service = require("../src/modules/admin/admin.service");

    const result = await service.previewDoctorSlotGeneration({
      dentistId: 20,
      dateFrom: monday,
      dateTo: dateAdd(monday, 1),
    });

    assert.equal(result.working_dates_count, 1);
    assert.equal(result.skipped_off_day_count, 1);
    assert.equal(result.generated_slot_count, 2);
  });

  it("respects explicit break windows when generating slots", async () => {
    const target = nextDateForDay("mon");
    schedules.push(makeSchedule({
      day_of_week: "mon",
      start_time: "09:00:00",
      end_time: "11:00:00",
      slot_duration: 30,
      break_start_time: "10:00:00",
      break_end_time: "10:30:00",
    }));
    const service = require("../src/modules/admin/admin.service");

    const result = await service.generateDoctorSlots({
      dentistId: 20,
      dateFrom: target,
      dateTo: target,
    });

    assert.equal(result.inserted_slot_count, 3);
    assert.deepEqual(insertedSlots.map((slot) => slot.start_time), ["09:00:00", "09:30:00", "10:30:00"]);
  });

  it("blocks generation when duplicate weekly schedule rows exist", async () => {
    const target = nextDateForDay("mon");
    schedules.push(makeSchedule({ id: 1, day_of_week: "mon" }));
    schedules.push(makeSchedule({ id: 2, day_of_week: "mon" }));
    const service = require("../src/modules/admin/admin.service");

    const preview = await service.previewDoctorSlotGeneration({
      dentistId: 20,
      dateFrom: target,
      dateTo: target,
    });
    assert.equal(preview.duplicate_schedule_warnings.length, 1);

    await assert.rejects(
      () => service.generateDoctorSlots({ dentistId: 20, dateFrom: target, dateTo: target }),
      /Duplicate weekly schedule rows/,
    );
  });
});
