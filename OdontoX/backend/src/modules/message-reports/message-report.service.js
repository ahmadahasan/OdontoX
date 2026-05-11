const Joi = require("joi");
const ApiError = require("../../utils/ApiError");
const { Message, MessageReport, User } = require("../../models");
const {
  assertCanAccessSession,
  getUserContext,
} = require("../../services/access-control.service");
const { createActivityLog } = require("../../services/activity-log.service");

const createSchema = Joi.object({
  message_id: Joi.number().integer().positive().required(),
  reason: Joi.string().trim().min(3).required(),
});

const updateSchema = Joi.object({
  reason: Joi.string().trim().min(3).required(),
});

const mapReport = (report) => ({
  id: Number(report.id),
  message_id: Number(report.message_id),
  reported_by: Number(report.reported_by),
  reason: report.reason,
  created_at: report.created_at,
  message: report.message
    ? {
        id: Number(report.message.id),
        session_id: Number(report.message.session_id),
        sender_id: report.message.sender_id ? Number(report.message.sender_id) : null,
      }
    : null,
  reporter: report.reporter
    ? {
        id: Number(report.reporter.id),
        full_name: report.reporter.full_name,
        email: report.reporter.email,
      }
    : null,
});

const getAccessibleMessage = async ({ actor, messageId }) => {
  const message = await Message.findByPk(messageId);
  if (!message) {
    throw new ApiError(404, "Message not found");
  }
  await assertCanAccessSession(actor, message.session_id);
  return message;
};

const listMessageReports = async ({ actorId }) => {
  const actor = await getUserContext(actorId);
  const where = actor.role === "admin" ? {} : { reported_by: actor.id };

  const reports = await MessageReport.findAll({
    where,
    include: [
      { model: Message, as: "message", required: false, attributes: ["id", "session_id", "sender_id"] },
      { model: User, as: "reporter", required: false, attributes: ["id", "full_name", "email"] },
    ],
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  return reports.map(mapReport);
};

const getMessageReportById = async ({ actorId, reportId }) => {
  const actor = await getUserContext(actorId);
  const report = await MessageReport.findByPk(reportId, {
    include: [
      { model: Message, as: "message", required: false, attributes: ["id", "session_id", "sender_id"] },
      { model: User, as: "reporter", required: false, attributes: ["id", "full_name", "email"] },
    ],
  });

  if (!report) {
    throw new ApiError(404, "Message report not found");
  }

  if (actor.role !== "admin" && Number(report.reported_by) !== Number(actor.id)) {
    throw new ApiError(404, "Message report not found");
  }

  return mapReport(report);
};

const createMessageReport = async ({ actorId, payload }) => {
  const { error, value } = createSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  await getAccessibleMessage({ actor, messageId: value.message_id });

  const existing = await MessageReport.findOne({
    where: {
      message_id: value.message_id,
      reported_by: actor.id,
    },
  });

  if (existing) {
    throw new ApiError(409, "You have already reported this message");
  }

  const report = await MessageReport.create({
    message_id: value.message_id,
    reported_by: actor.id,
    reason: value.reason,
    created_at: new Date(),
  });

  await createActivityLog({
    user_id: actor.id,
    action: `Reported message ${value.message_id}`,
  });

  return getMessageReportById({
    actorId,
    reportId: report.id,
  });
};

const updateMessageReport = async ({ actorId, reportId, payload }) => {
  const { error, value } = updateSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  const report = await MessageReport.findByPk(reportId);

  if (!report) {
    throw new ApiError(404, "Message report not found");
  }

  if (actor.role !== "admin" && Number(report.reported_by) !== Number(actor.id)) {
    throw new ApiError(404, "Message report not found");
  }

  await report.update({ reason: value.reason });

  await createActivityLog({
    user_id: actor.id,
    action: `Updated message report ${reportId}`,
  });

  return getMessageReportById({
    actorId,
    reportId,
  });
};

module.exports = {
  listMessageReports,
  getMessageReportById,
  createMessageReport,
  updateMessageReport,
};
