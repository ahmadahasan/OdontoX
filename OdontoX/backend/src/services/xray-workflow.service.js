const crypto = require("crypto");
const fs = require("fs");
const Joi = require("joi");
const path = require("path");
const ApiError = require("../utils/ApiError");
const { AiRun, Detection, Message, Xray, sequelize } = require("../models");
const { assertCanAccessPatient, assertCanAccessSession, assertCanAccessXray, getUserContext } = require("./access-control.service");
const { createNotification } = require("./notification.service");

const uploadSchema = Joi.object({
  session_id: Joi.number().integer().positive().allow(null).optional(),
  patient_id: Joi.number().integer().positive().allow(null).optional(),
});

const analyzeSchema = Joi.object({
  model_version: Joi.string().trim().max(50).default("default-model"),
});

const saveResultSchema = Joi.object({
  status: Joi.string().valid("completed", "failed").required(),
  processed_image_path: Joi.string().trim().max(500).allow(null, "").optional(),
  processing_time_ms: Joi.number().integer().min(0).allow(null).optional(),
  raw_output: Joi.object().unknown(true).allow(null).optional(),
  detections: Joi.array()
    .items(
      Joi.object({
        condition_name: Joi.string().trim().max(60).required(),
        confidence: Joi.number().min(0).max(1).required(),
      })
    )
    .default([]),
});

const createSessionIfNeeded = async ({ actor, sessionId }) => {
  if (sessionId) {
    return assertCanAccessSession(actor, sessionId);
  }

  const { ChatSession } = require("../models");
  return ChatSession.create({
    type: "ai",
    clinic_id: actor.clinic_id || null,
    patient_id: actor.role === "patient" ? actor.id : null,
    dentist_id: actor.role === "dentist" ? actor.id : null,
    title: null,
    status: "active",
  });
};

const uploadXray = async ({ actorId, payload, file }) => {
  if (!file) {
    throw new ApiError(400, "image file is required");
  }

  const { error, value } = uploadSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  const patientId = actor.role === "patient" ? actor.id : value.patient_id;

  if (!patientId) {
    throw new ApiError(400, "patient_id is required");
  }

  await assertCanAccessPatient(actor, patientId);

  const session = await createSessionIfNeeded({
    actor,
    sessionId: value.session_id || null,
  });

  const buffer = fs.readFileSync(file.path);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  const xray = await Xray.create({
    patient_id: patientId,
    uploaded_by: actor.id,
    original_filename: file.originalname,
    storage_path: file.path,
    sha256,
    session_id: session.id,
    file_size: file.size || null,
    mime_type: file.mimetype || null,
  });

  return xray;
};

const startAiRun = async ({ actorId, xrayId, payload }) => {
  const { error, value } = analyzeSchema.validate(payload || {});
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  const xray = await assertCanAccessXray(actor, xrayId);

  return AiRun.create({
    xray_id: xray.id,
    model_version: value.model_version,
    status: "processing",
  });
};

const completeAiRun = async ({ actorId, runId, payload }) => {
  const { error, value } = saveResultSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  const run = await AiRun.findByPk(runId);
  if (!run) {
    throw new ApiError(404, "AI run not found");
  }

  const xray = await assertCanAccessXray(actor, run.xray_id);

  return sequelize.transaction(async (transaction) => {
    await run.update(
      {
        status: value.status,
        processed_image_path: value.processed_image_path || null,
        processing_time_ms: value.processing_time_ms || null,
        raw_output: value.raw_output || null,
      },
      { transaction }
    );

    if (value.status === "completed") {
      if (value.detections.length > 0) {
        await Detection.bulkCreate(
          value.detections.map((detection) => ({
            run_id: run.id,
            condition_name: detection.condition_name,
            confidence: detection.confidence,
          })),
          { transaction }
        );
      }

      if (xray.session_id) {
        const message = await Message.create(
          {
            session_id: xray.session_id,
            sender_id: actor.id,
            receiver_id: xray.patient_id,
            channel: "support",
            type: "ai_result",
            body: JSON.stringify({
              type: "ai_result",
              run_id: run.id,
              xray_id: xray.id,
              detections: value.detections,
            }),
          },
          { transaction }
        );

        await createNotification({
          user_id: xray.patient_id,
          type: "ai_result_ready",
          title: "AI result ready",
          body: "Your X-ray analysis result is ready",
          related_id: message.id,
          related_type: "message",
          action_url: `/chat/${xray.session_id}`,
          priority: "high",
          transaction,
        });
      }
    }

    return run;
  });
};

module.exports = {
  uploadXray,
  startAiRun,
  completeAiRun,
};
