"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { afterEach, beforeEach, describe, it } = require("node:test");
const express = require("express");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const PATIENT_SERVICE_PATH = path.join(ROOT, "src/modules/patients/patient.service.js");
const PATIENT_ROUTES_PATH = path.join(ROOT, "src/modules/patients/patient.routes.js");

let eligible;
let doctorRecord;
let clinicRecord;
let capturedSql;

const makeRatingModel = (getRecord, setRecord) => ({
  findOrCreate: async ({ where, defaults }) => {
    if (getRecord()) {
      return [getRecord(), false];
    }
    const record = {
      id: 99,
      ...defaults,
      update: async (values) => Object.assign(record, values),
    };
    setRecord(record);
    return [record, true];
  },
});

function installMocks() {
  eligible = false;
  doctorRecord = null;
  clinicRecord = null;
  capturedSql = "";

  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      ChatSession: {},
      Clinic: {},
      ClinicRating: makeRatingModel(() => clinicRecord, (record) => {
        clinicRecord = record;
      }),
      DoctorRating: makeRatingModel(() => doctorRecord, (record) => {
        doctorRecord = record;
      }),
      MedicationSchedule: {},
      MedicationScheduleOccurrenceOverride: {},
      MedicineMaster: {},
      Message: {},
      Notification: {},
      Patient: {},
      Prescription: {},
      PrescriptionItem: {},
      User: {},
      sequelize: {
        query: async (sql) => {
          capturedSql = sql;
          return [eligible ? [{ id: 1 }] : []];
        },
      },
    },
  };

  delete require.cache[PATIENT_SERVICE_PATH];
  delete require.cache[PATIENT_ROUTES_PATH];
}

const request = (server, method, url, body) =>
  new Promise((resolve, reject) => {
    const data = JSON.stringify(body || {});
    const req = http.request({
      method,
      port: server.address().port,
      path: url,
      headers: { "content-type": "application/json", "content-length": Buffer.byteLength(data) },
    }, (res) => {
      let raw = "";
      res.on("data", (chunk) => {
        raw += chunk;
      });
      res.on("end", () => resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : null }));
    });
    req.on("error", reject);
    req.end(data);
  });

beforeEach(installMocks);

afterEach(() => {
  delete require.cache[MODELS_PATH];
  delete require.cache[PATIENT_SERVICE_PATH];
  delete require.cache[PATIENT_ROUTES_PATH];
});

describe("patient doctor and clinic ratings", () => {
  it("requires a completed doctor appointment", async () => {
    const { putMyDoctorRating } = require(PATIENT_SERVICE_PATH);

    await assert.rejects(
      () => putMyDoctorRating({ userId: 10, dentistId: 20, rating: 5 }),
      /completed appointment with this doctor/i
    );
    assert.match(capturedSql, /a\.status = 'completed'/i);
    assert.match(capturedSql, /a\.dentist_id = :dentistId/i);
  });

  it("updates the previous doctor rating instead of creating another row", async () => {
    const { putMyDoctorRating } = require(PATIENT_SERVICE_PATH);
    eligible = true;

    const created = await putMyDoctorRating({ userId: 10, dentistId: 20, rating: 4, comment: "Good" });
    const updated = await putMyDoctorRating({ userId: 10, dentistId: 20, rating: 5, comment: "Better" });

    assert.equal(created.state, "created");
    assert.equal(updated.state, "updated");
    assert.equal(doctorRecord.rating, 5);
    assert.equal(doctorRecord.comment, "Better");
  });

  it("rejects invalid doctor rating values", async () => {
    const { putMyDoctorRating } = require(PATIENT_SERVICE_PATH);

    await assert.rejects(
      () => putMyDoctorRating({ userId: 10, dentistId: 20, rating: 5.5 }),
      /rating must be an integer from 1 to 5/i
    );
  });

  it("requires a completed clinic appointment through the appointment slot", async () => {
    const { putMyClinicRating } = require(PATIENT_SERVICE_PATH);

    await assert.rejects(
      () => putMyClinicRating({ userId: 10, clinicId: 30, rating: 5 }),
      /completed appointment at this clinic/i
    );
    assert.match(capturedSql, /JOIN time_slots ts ON ts\.id = a\.slot_id/i);
    assert.match(capturedSql, /ts\.clinic_id = :clinicId/i);
  });

  it("updates the previous clinic rating", async () => {
    const { putMyClinicRating } = require(PATIENT_SERVICE_PATH);
    eligible = true;

    await putMyClinicRating({ userId: 10, clinicId: 30, rating: 2 });
    const updated = await putMyClinicRating({ userId: 10, clinicId: 30, rating: 3 });

    assert.equal(updated.state, "updated");
    assert.equal(clinicRecord.rating, 3);
  });

  it("rejects unauthenticated rating writes", async () => {
    const app = express();
    app.use(express.json());
    app.use("/patients", require(PATIENT_ROUTES_PATH));
    app.use((err, _req, res, _next) => res.status(err.statusCode || 500).json({ message: err.message }));

    const server = await new Promise((resolve) => {
      const next = app.listen(0, () => resolve(next));
    });
    try {
      const response = await request(server, "PUT", "/patients/me/doctor-ratings/20", { rating: 5 });
      assert.equal(response.status, 401);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
