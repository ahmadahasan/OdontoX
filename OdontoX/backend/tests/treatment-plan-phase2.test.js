"use strict";

const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { generateMockTreatmentPlan } = require("../src/modules/ai/providers/treatment-plan.mock");

const flattenText = (value) => JSON.stringify(value).toLowerCase();

const collectStringValues = (value, acc = []) => {
  if (Array.isArray(value)) {
    value.forEach((item) => collectStringValues(item, acc));
  } else if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectStringValues(item, acc));
  } else if (typeof value === "string") {
    acc.push(value);
  }
  return acc;
};

describe("Treatment Plan Phase 2 mock contract", () => {
  it("uses conservative impacted-tooth planning with reduced session inflation", () => {
    const plan = generateMockTreatmentPlan({
      detections: [{ condition_name: "Impacted", confidence: 0.91 }],
      patientAge: null,
    });

    assert.ok(plan.estimated_sessions <= 2);
    assert.match(flattenText(plan), /evaluation|discussion|consultation|referral|if needed/);
    assert.doesNotMatch(flattenText(plan), /surgical extraction of impacted tooth/);
  });

  it("does not emit generic medication text or medication section data", () => {
    const plan = generateMockTreatmentPlan({
      detections: [{ condition_name: "Caries", confidence: 0.9 }],
      patientAge: null,
    });
    const text = flattenText(plan);

    assert.deepEqual(plan.ai_report.medications, []);
    assert.doesNotMatch(text, /prescribed medication as directed by your dentist/);
    assert.doesNotMatch(text, /amoxicillin|ibuprofen|\b\d+\s*mg\b/);
  });

  it("includes follow-up notes instead of medication guidance", () => {
    const plan = generateMockTreatmentPlan({
      detections: [{ condition_name: "Caries", confidence: 0.8 }],
      patientAge: null,
    });

    assert.ok(Array.isArray(plan.follow_up_notes));
    assert.ok(plan.follow_up_notes.length >= 2);
    assert.match(flattenText(plan.follow_up_notes), /monitor pain|additional imaging/);
  });

  it("includes Arabic translation preserving sections and session order", () => {
    const plan = generateMockTreatmentPlan({
      detections: [{ condition_name: "Impacted", confidence: 0.91 }],
      patientAge: null,
    });
    const ar = plan.translations.ar;

    assert.ok(ar);
    assert.equal(ar.session_plan.length, plan.session_plan.length);
    assert.equal(ar.session_plan[0].session_number, plan.session_plan[0].session_number);
    assert.equal(ar.ai_report.medications.length, 0);
    assert.match(flattenText(ar), /تقييم|طبيب الأسنان|إرشادية/);
  });

  it("keeps fallback Arabic treatment plans free of mixed English phrases", () => {
    const plans = [
      generateMockTreatmentPlan({
        detections: [{ condition_name: "Impacted", confidence: 0.91 }],
        patientAge: null,
      }),
      generateMockTreatmentPlan({
        detections: [{ condition_name: "Filling", confidence: 0.82 }],
        patientAge: null,
      }),
      generateMockTreatmentPlan({
        detections: [],
        patientAge: null,
      }),
    ];

    for (const plan of plans) {
      const values = collectStringValues(plan.translations.ar).join("\n");
      assert.doesNotMatch(values, /Endodontic|Filling maintenance|Session|approximately|week|Follow/i);
      assert.doesNotMatch(values, /[A-Za-z]{3,}/);
      assert.match(values, /طبيب الأسنان|تقييم|مراجعة|إرشادية/);
    }
  });

  it("does not create a duplicate translated plan payload", () => {
    const plan = generateMockTreatmentPlan({
      detections: [{ condition_name: "Caries", confidence: 0.8 }],
      patientAge: null,
    });

    assert.equal(Object.keys(plan.translations).length, 1);
    assert.ok(plan.translations.ar);
    assert.equal(plan.translations.ar.estimated_sessions, plan.estimated_sessions);
  });
});
