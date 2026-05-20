"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { afterEach, beforeEach, describe, it } = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const DB_PATH = path.join(ROOT, "src/config/db.js");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const DENTIST_WORKSPACE_SERVICE_PATH = path.join(
  ROOT,
  "src/modules/dentist-workspace/dentist-workspace.service.js"
);
const APPOINTMENT_SERVICE_PATH = path.join(ROOT, "src/modules/appointments/appointment.service.js");
const NOTIFICATION_SERVICE_PATH = path.join(ROOT, "src/services/notification.service.js");
const MESSAGE_STORE_PATH = path.join(ROOT, "src/modules/messages/message.store.js");
const PRESCRIPTION_SERVICE_PATH = path.join(ROOT, "src/modules/prescriptions/prescription.service.js");
const REVIEW_SERVICE_PATH = path.join(ROOT, "src/modules/reviews/review.service.js");
const TREATMENT_PLAN_SERVICE_PATH = path.join(ROOT, "src/modules/treatment-plans/treatment-plan.service.js");
const REFERRAL_SERVICE_PATH = path.join(ROOT, "src/modules/referrals/referral.service.js");

let queryCalls;
let queuedRows;

function installMocks() {
  queryCalls = [];
  queuedRows = [];

  const sequelize = {
    query: async (sql, options = {}) => {
      queryCalls.push({ sql, replacements: options.replacements || {} });
      return [queuedRows.shift() || []];
    },
  };

  require.cache[DB_PATH] = {
    id: DB_PATH,
    filename: DB_PATH,
    loaded: true,
    exports: sequelize,
  };

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      Appointment: {},
      AiRun: {},
      ChatSession: {},
      Detection: {},
      Message: {},
      Notification: {},
      Patient: {},
      Prescription: {},
      Role: {},
      TimeSlot: {},
      User: {},
      Xray: {},
    },
  };

  require.cache[NOTIFICATION_SERVICE_PATH] = {
    id: NOTIFICATION_SERVICE_PATH,
    filename: NOTIFICATION_SERVICE_PATH,
    loaded: true,
    exports: { createNotification: async () => ({}) },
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

  require.cache[APPOINTMENT_SERVICE_PATH] = {
    id: APPOINTMENT_SERVICE_PATH,
    filename: APPOINTMENT_SERVICE_PATH,
    loaded: true,
    exports: {
      listSchedules: async () => [],
      createSchedule: async () => ({}),
      updateSchedule: async () => ({}),
      deleteSchedule: async () => ({}),
      listTimeSlots: async () => [],
      createTimeSlot: async () => ({}),
      updateTimeSlot: async () => ({}),
      updateAppointmentStatus: async () => ({}),
    },
  };

  require.cache[PRESCRIPTION_SERVICE_PATH] = {
    id: PRESCRIPTION_SERVICE_PATH,
    filename: PRESCRIPTION_SERVICE_PATH,
    loaded: true,
    exports: { createPrescription: async () => ({}) },
  };

  require.cache[REVIEW_SERVICE_PATH] = {
    id: REVIEW_SERVICE_PATH,
    filename: REVIEW_SERVICE_PATH,
    loaded: true,
    exports: {
      createReview: async () => ({}),
      updateReview: async () => ({}),
    },
  };

  require.cache[TREATMENT_PLAN_SERVICE_PATH] = {
    id: TREATMENT_PLAN_SERVICE_PATH,
    filename: TREATMENT_PLAN_SERVICE_PATH,
    loaded: true,
    exports: { createTreatmentPlan: async () => ({}) },
  };

  require.cache[REFERRAL_SERVICE_PATH] = {
    id: REFERRAL_SERVICE_PATH,
    filename: REFERRAL_SERVICE_PATH,
    loaded: true,
    exports: { createReferral: async () => ({}) },
  };

  delete require.cache[DENTIST_WORKSPACE_SERVICE_PATH];
}

beforeEach(installMocks);

afterEach(() => {
  [
    DB_PATH,
    MODELS_PATH,
    DENTIST_WORKSPACE_SERVICE_PATH,
    APPOINTMENT_SERVICE_PATH,
    NOTIFICATION_SERVICE_PATH,
    MESSAGE_STORE_PATH,
    PRESCRIPTION_SERVICE_PATH,
    REVIEW_SERVICE_PATH,
    TREATMENT_PLAN_SERVICE_PATH,
    REFERRAL_SERVICE_PATH,
  ].forEach((modulePath) => {
    delete require.cache[modulePath];
  });
});

describe("dentist patient search", () => {
  it("searches registered patients in the assigned clinic or not assigned to a clinic", async () => {
    queuedRows = [
      [{ clinic_id: 7, clinic_name: "Main Clinic", dentist_name: "Dr. Search" }],
      [
        {
          user_id: 12,
          full_name: "Faisal Patient",
          email: "faisal@example.test",
          phone: "+1555012",
          clinic_id: 7,
          clinic_name: "Main Clinic",
          has_pending_invite: 0,
        },
        {
          user_id: 13,
          full_name: "Faisal Unassigned",
          email: "faisal.unassigned@example.test",
          phone: "+1555013",
          clinic_id: null,
          clinic_name: null,
          has_pending_invite: 1,
        },
      ],
    ];

    const { searchPatientsForInvite } = require(DENTIST_WORKSPACE_SERVICE_PATH);
    const result = await searchPatientsForInvite({
      dentistId: 44,
      query: { q: "faisal" },
    });

    assert.equal(queryCalls.length, 2);
    assert.match(queryCalls[1].sql, /\(p\.clinic_id = :clinicId OR p\.clinic_id IS NULL\)/i);
    assert.match(queryCalls[1].sql, /CAST\(u\.id AS CHAR\) LIKE :q/i);
    assert.equal(queryCalls[1].replacements.clinicId, 7);
    assert.equal(queryCalls[1].replacements.q, "%faisal%");
    assert.deepEqual(result.meta, {});
    assert.deepEqual(result.rows, [
      {
        user_id: 12,
        full_name: "Faisal Patient",
        email: "faisal@example.test",
        phone: "+1555012",
        clinic_id: 7,
        clinic_name: "Main Clinic",
        is_in_my_clinic: true,
        has_pending_invite: false,
      },
      {
        user_id: 13,
        full_name: "Faisal Unassigned",
        email: "faisal.unassigned@example.test",
        phone: "+1555013",
        clinic_id: null,
        clinic_name: null,
        is_in_my_clinic: false,
        has_pending_invite: true,
      },
    ]);
  });

  it("returns an empty unavailable result instead of throwing for unassigned dentists", async () => {
    queuedRows = [
      [{ clinic_id: null, clinic_name: null, dentist_name: "Dr. Unassigned" }],
    ];

    const { searchPatientsForInvite } = require(DENTIST_WORKSPACE_SERVICE_PATH);
    const result = await searchPatientsForInvite({
      dentistId: 45,
      query: { q: "faisal" },
    });

    assert.equal(queryCalls.length, 1);
    assert.deepEqual(result, {
      rows: [],
      meta: {
        search_unavailable_reason: "clinic_unassigned",
      },
    });
  });
});

describe("dentist same-clinic specialists", () => {
  it("lists only active same-clinic dentists and excludes the current dentist", async () => {
    queuedRows = [
      [{ clinic_id: 9, clinic_name: "Referral Clinic", dentist_name: "Dr. Referrer" }],
      [
        {
          dentist_id: 22,
          full_name: "Dr. Specialist",
          email: "specialist@example.test",
          specialization: "Endodontics",
        },
      ],
    ];

    const { listSameClinicSpecialists } = require(DENTIST_WORKSPACE_SERVICE_PATH);
    const result = await listSameClinicSpecialists({
      dentistId: 11,
      query: { q: "endo" },
    });

    assert.equal(queryCalls.length, 2);
    assert.match(queryCalls[1].sql, /d\.clinic_id = :clinicId/i);
    assert.match(queryCalls[1].sql, /d\.user_id <> :dentistId/i);
    assert.match(queryCalls[1].sql, /u\.is_active = 1/i);
    assert.equal(queryCalls[1].replacements.clinicId, 9);
    assert.equal(queryCalls[1].replacements.dentistId, 11);
    assert.equal(queryCalls[1].replacements.q, "%endo%");
    assert.deepEqual(result, {
      rows: [
        {
          dentist_id: 22,
          full_name: "Dr. Specialist",
          specialization: "Endodontics",
          email: "specialist@example.test",
        },
      ],
      meta: {},
    });
  });

  it("returns an empty unavailable result for unassigned dentists", async () => {
    queuedRows = [
      [{ clinic_id: null, clinic_name: null, dentist_name: "Dr. Unassigned" }],
    ];

    const { listSameClinicSpecialists } = require(DENTIST_WORKSPACE_SERVICE_PATH);
    const result = await listSameClinicSpecialists({
      dentistId: 12,
      query: {},
    });

    assert.equal(queryCalls.length, 1);
    assert.deepEqual(result, {
      rows: [],
      meta: {
        search_unavailable_reason: "clinic_unassigned",
      },
    });
  });
});
