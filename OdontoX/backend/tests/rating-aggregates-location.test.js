"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { afterEach, beforeEach, describe, it } = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const MODELS_PATH = path.join(ROOT, "src/models/index.js");
const AGGREGATES_PATH = path.join(ROOT, "src/services/rating-aggregates.service.js");
const DENTIST_SERVICE_PATH = path.join(ROOT, "src/modules/dentists/dentist.service.js");
const LOCATION_PATH = path.join(ROOT, "src/utils/location.js");

let aggregateRows;
let dentistRows;

function installMocks() {
  aggregateRows = [];
  dentistRows = [{
    user_id: 20,
    clinic_id: null,
    license_number: "D-20",
    specialization: "Pediatric",
    address_label: "Amman",
    latitude: "31.9539000",
    longitude: "35.9106000",
    user: { full_name: "Dr. Test", email: "test@example.test" },
  }];
  require.cache[MODELS_PATH] = {
    id: MODELS_PATH,
    filename: MODELS_PATH,
    loaded: true,
    exports: {
      Clinic: {},
      Dentist: {
        findAll: async () => dentistRows,
      },
      Patient: {},
      User: {},
      sequelize: { query: async () => [aggregateRows] },
    },
  };
  delete require.cache[AGGREGATES_PATH];
  delete require.cache[DENTIST_SERVICE_PATH];
}

beforeEach(installMocks);

afterEach(() => {
  delete require.cache[MODELS_PATH];
  delete require.cache[AGGREGATES_PATH];
  delete require.cache[DENTIST_SERVICE_PATH];
});

describe("rating aggregates and location validation", () => {
  it("rounds doctor rating aggregates in the backend", async () => {
    aggregateRows = [{ dentist_id: 20, rating_average: "4.6666", rating_count: "3" }];
    const { getDoctorRatingAggregates } = require(AGGREGATES_PATH);

    assert.deepEqual(getDoctorAggregate(await getDoctorRatingAggregates([20])), {
      rating_average: 4.67,
      rating_count: 3,
    });
  });

  it("returns zero-rating doctor public fields gracefully", async () => {
    const { listDentists } = require(DENTIST_SERVICE_PATH);

    const dentists = await listDentists();

    assert.equal(dentists[0].rating_average, null);
    assert.equal(dentists[0].rating_count, 0);
    assert.equal(dentists[0].latitude, 31.9539);
  });

  it("uses clinic location for public assigned dentist responses", async () => {
    dentistRows = [{
      ...dentistRows[0],
      clinic_id: 8,
      address_label: "Stale doctor address",
      latitude: "1.0000000",
      longitude: "2.0000000",
      clinic: {
        name: "Clinic Eight",
        address_label: "Inherited clinic address",
        latitude: "31.9550000",
        longitude: "35.9200000",
        google_place_id: "clinic-place",
      },
    }];
    const { listDentists } = require(DENTIST_SERVICE_PATH);

    const dentists = await listDentists();

    assert.equal(dentists[0].address_label, "Inherited clinic address");
    assert.equal(dentists[0].latitude, 31.955);
    assert.equal(dentists[0].google_place_id, "clinic-place");
  });

  it("rejects invalid location coordinates", () => {
    const { normalizeLocationFields } = require(LOCATION_PATH);

    assert.throws(() => normalizeLocationFields({ latitude: 91 }), /latitude must be between -90 and 90/i);
    assert.throws(() => normalizeLocationFields({ longitude: "west" }), /longitude must be between -180 and 180/i);
    assert.deepEqual(normalizeLocationFields({ latitude: undefined, address_label: undefined }), {});
  });
});

function getDoctorAggregate(aggregates) {
  return aggregates.get(20);
}
