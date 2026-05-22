"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { afterEach, beforeEach, describe, it } = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const PATIENT_SERVICE_PATH = path.join(ROOT, "src/modules/patients/patient.service.js");
const MESSAGE_STORE_PATH = path.join(ROOT, "src/modules/messages/message.store.js");
const NOTIFICATION_SERVICE_PATH = path.join(ROOT, "src/services/notification.service.js");

let createdRows;

function installMocks() {
  createdRows = {
    medicines: [],
    prescriptions: [],
    items: [],
    schedules: [],
    overrides: [],
  };

  const sequelize = {
    query: async (sql, options = {}) => {
      if (String(sql).includes("FROM medication_schedules ms")) {
        const schedule = createdRows.schedules.find((row, index) => index + 1 === Number(options.replacements?.scheduleId));
        if (!schedule) {
          return [[]];
        }
        return [[{
          id: Number(options.replacements.scheduleId),
          start_date: schedule.start_date,
          duration_days: schedule.duration_days,
          days_of_week: schedule.days_of_week,
          source: "patient",
        }]];
      }
      return [[]];
    },
    transaction: async (callback) => callback({ id: "tx" }),
  };

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      ChatSession: {},
      Clinic: {},
      MedicationSchedule: {
        create: async (payload) => {
          createdRows.schedules.push(payload);
          return {
            id: createdRows.schedules.length,
            ...payload,
          };
        },
      },
      MedicationScheduleOccurrenceOverride: {
        upsert: async (payload) => {
          const existingIndex = createdRows.overrides.findIndex(
            (row) => row.schedule_id === payload.schedule_id && row.occurrence_date === payload.occurrence_date,
          );
          if (existingIndex >= 0) {
            createdRows.overrides[existingIndex] = payload;
          } else {
            createdRows.overrides.push(payload);
          }
          return [payload, existingIndex < 0];
        },
      },
      MedicineMaster: {
        create: async (payload) => {
          const row = {
            id: createdRows.medicines.length + 1,
            ...payload,
          };
          createdRows.medicines.push(row);
          return row;
        },
      },
      Message: {},
      Notification: {},
      Patient: {},
      Prescription: {
        create: async (payload) => {
          const row = {
            id: createdRows.prescriptions.length + 1,
            ...payload,
          };
          createdRows.prescriptions.push(row);
          return row;
        },
      },
      PrescriptionItem: {
        create: async (payload) => {
          const row = {
            id: createdRows.items.length + 1,
            ...payload,
          };
          createdRows.items.push(row);
          return row;
        },
      },
      User: {},
      sequelize,
    },
  };

  require.cache[MESSAGE_STORE_PATH] = {
    id: MESSAGE_STORE_PATH,
    filename: MESSAGE_STORE_PATH,
    loaded: true,
    exports: {
      insertMessageRecord: async () => ({}),
      listMessagesBySessionId: async () => [],
    },
  };

  require.cache[NOTIFICATION_SERVICE_PATH] = {
    id: NOTIFICATION_SERVICE_PATH,
    filename: NOTIFICATION_SERVICE_PATH,
    loaded: true,
    exports: { createNotification: async () => ({}) },
  };

  delete require.cache[PATIENT_SERVICE_PATH];
}

beforeEach(installMocks);

afterEach(() => {
  [MODELS_PATH, PATIENT_SERVICE_PATH, MESSAGE_STORE_PATH, NOTIFICATION_SERVICE_PATH].forEach((modulePath) => {
    delete require.cache[modulePath];
  });
});

async function createSchedule(days) {
  return createScheduleWithPayload({ days });
}

async function createScheduleWithPayload(overrides = {}) {
  const { createMyMedicationSchedule } = require(PATIENT_SERVICE_PATH);
  return createMyMedicationSchedule({
    userId: 101,
    payload: {
      name: "Custom schedule",
      description: "Test",
      days: [2],
      start_date: "2026-05-20",
      duration_days: 30,
      color: "#ff6f75",
      ...overrides,
    },
  });
}

describe("patient medication schedule day serialization", () => {
  it("stores one selected day as a canonical day code and returns the UI index", async () => {
    const result = await createSchedule([2]);

    assert.equal(createdRows.schedules[0].days_of_week, "tue");
    assert.deepEqual(result.days, [2]);
  });

  it("stores multiple selected days as canonical day codes", async () => {
    const result = await createSchedule([2, 4]);

    assert.equal(createdRows.schedules[0].days_of_week, "tue,thu");
    assert.deepEqual(result.days, [2, 4]);
  });

  it("stores all seven selected days without truncation-prone numeric values", async () => {
    const result = await createSchedule([0, 1, 2, 3, 4, 5, 6]);

    assert.equal(createdRows.schedules[0].days_of_week, "sun,mon,tue,wed,thu,fri,sat");
    assert.deepEqual(result.days, [0, 1, 2, 3, 4, 5, 6]);
  });

  it("rejects invalid day values", async () => {
    await assert.rejects(
      () => createSchedule([2, 8]),
      /days must contain values from 0-6 or sun-sat/,
    );
  });

  it("rejects a duration range that does not include any selected weekday", async () => {
    await assert.rejects(
      () =>
        createScheduleWithPayload({
          days: [2],
          start_date: "2026-05-20",
          duration_days: 1,
        }),
      /Selected weekdays do not occur within the selected duration/,
    );
  });

  it("stores a deleted override for one selected occurrence without deleting the series", async () => {
    const { deleteMyMedicationScheduleOccurrence } = require(PATIENT_SERVICE_PATH);
    await createSchedule([3, 5]);

    const result = await deleteMyMedicationScheduleOccurrence({
      userId: 101,
      scheduleId: 1,
      occurrenceDate: "2026-05-22",
    });

    assert.equal(createdRows.schedules.length, 1);
    assert.equal(createdRows.overrides.length, 1);
    assert.equal(createdRows.overrides[0].action, "deleted");
    assert.equal(createdRows.overrides[0].occurrence_date, "2026-05-22");
    assert.deepEqual(result, {
      schedule_id: 1,
      occurrence_date: "2026-05-22",
      action: "deleted",
    });
  });

  it("stores an edited override for one selected occurrence", async () => {
    const { editMyMedicationScheduleOccurrence } = require(PATIENT_SERVICE_PATH);
    await createSchedule([3, 5]);

    const result = await editMyMedicationScheduleOccurrence({
      userId: 101,
      scheduleId: 1,
      occurrenceDate: "2026-05-22",
      payload: {
        name: "Edited dose",
        description: "Take after food",
        color: "#99c36a",
      },
    });

    assert.equal(createdRows.overrides.length, 1);
    assert.equal(createdRows.overrides[0].action, "edited");
    assert.equal(createdRows.overrides[0].override_name, "Edited dose");
    assert.equal(result.override_color, "#99c36a");
  });
});
