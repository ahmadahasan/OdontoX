"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { afterEach, beforeEach, describe, it } = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const PATIENT_SERVICE_PATH = path.join(ROOT, "src/modules/patients/patient.service.js");

let queryRows = [];

function installMocks() {
  queryRows = [];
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
        query: async (_sql, { replacements }) => {
          if (Number(replacements.userId) !== 10 || Number(replacements.xrayId) !== 99) {
            return [[]];
          }
          return [queryRows];
        },
      },
    },
  };

  delete require.cache[PATIENT_SERVICE_PATH];
}

afterEach(() => {
  delete require.cache[MODELS_PATH];
  delete require.cache[PATIENT_SERVICE_PATH];
});

describe("patient xray review request status", () => {
  beforeEach(installMocks);

  it("returns not_requested for an owned xray without a review row", async () => {
    queryRows = [{ xray_id: 99, review_id: null, status: null, notes: null, dentist_name: null }];
    const { getMyXrayReviewRequest } = require(PATIENT_SERVICE_PATH);

    const result = await getMyXrayReviewRequest({ userId: 10, xrayId: 99 });

    assert.deepEqual(result, {
      review_id: null,
      xray_id: 99,
      status: "not_requested",
      notes: null,
      dentist_name: null,
    });
  });

  it("hides pending request notes from the patient response", async () => {
    queryRows = [{
      xray_id: 99,
      review_id: 123,
      status: "pending",
      notes: "Patient requested doctor review.",
      dentist_name: "Dr. Ada",
    }];
    const { getMyXrayReviewRequest } = require(PATIENT_SERVICE_PATH);

    const result = await getMyXrayReviewRequest({ userId: 10, xrayId: 99 });

    assert.equal(result.status, "pending");
    assert.equal(result.notes, null);
    assert.equal(result.dentist_name, "Dr. Ada");
  });

  it("returns completed review notes for the owning patient", async () => {
    queryRows = [{
      xray_id: 99,
      review_id: 123,
      status: "reviewed",
      notes: "Clinical review complete.",
      dentist_name: "Dr. Ada",
    }];
    const { getMyXrayReviewRequest } = require(PATIENT_SERVICE_PATH);

    const result = await getMyXrayReviewRequest({ userId: 10, xrayId: 99 });

    assert.equal(result.status, "reviewed");
    assert.equal(result.notes, "Clinical review complete.");
  });

  it("does not return another patient's xray review", async () => {
    const { getMyXrayReviewRequest } = require(PATIENT_SERVICE_PATH);

    await assert.rejects(
      () => getMyXrayReviewRequest({ userId: 11, xrayId: 99 }),
      /X-ray not found or access denied/,
    );
  });
});
