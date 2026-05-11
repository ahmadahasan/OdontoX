const Joi = require("joi");
const { Op } = require("sequelize");
const ApiError = require("../utils/ApiError");
const {
  ChatSession,
  Message,
  MessageReaction,
  User,
  sequelize,
} = require("../models");
const { assertCanAccessSession, getUserContext } = require("./access-control.service");
const { createNotification } = require("./notification.service");

const createSessionSchema = Joi.object({
  type: Joi.string().valid("patient_dentist", "ai", "support").default("patient_dentist"),
  clinic_id: Joi.number().integer().positive().allow(null).optional(),
  dentist_id: Joi.number().integer().positive().allow(null).optional(),
  title: Joi.string().trim().max(255).allow("", null).optional(),
});

const sendMessageSchema = Joi.object({
  session_id: Joi.number().integer().positive().required(),
  body: Joi.string().trim().min(1).required(),
  type: Joi.string().valid("text", "image", "ai_result").default("text"),
});

const reactSchema = Joi.object({
  reaction: Joi.string().valid("like", "dislike").required(),
});

const resolveReceiverId = (session, senderId) => {
  if (session.patient_id && Number(session.patient_id) !== Number(senderId)) {
    return session.patient_id;
  }
  if (session.dentist_id && Number(session.dentist_id) !== Number(senderId)) {
    return session.dentist_id;
  }
  return null;
};

const parseMessageBody = (message) => {
  try {
    return JSON.parse(message.body);
  } catch (error) {
    return { type: message.type, text: message.body };
  }
};

const createSession = async ({ actorId, payload }) => {
  const { error, value } = createSessionSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);

  if (actor.role === "patient" && value.type === "patient_dentist" && !value.clinic_id) {
    throw new ApiError(400, "clinic_id is required for patient-dentist sessions");
  }

  const session = await ChatSession.create({
    type: value.type,
    clinic_id: value.clinic_id || actor.clinic_id || null,
    patient_id: actor.role === "patient" ? actor.id : null,
    dentist_id: actor.role === "dentist" ? actor.id : value.dentist_id || null,
    title: value.title || null,
    status: "active",
  });

  return session;
};

const getSession = async ({ actorId, sessionId }) => {
  const actor = await getUserContext(actorId);
  return assertCanAccessSession(actor, sessionId);
};

const sendMessage = async ({ actorId, payload }) => {
  const { error, value } = sendMessageSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  const session = await assertCanAccessSession(actor, value.session_id);
  const receiverId = resolveReceiverId(session, actor.id);
  const bodyPayload = value.type === "text" ? { type: "text", text: value.body } : { raw: value.body };

  return sequelize.transaction(async (transaction) => {
    const message = await Message.create(
      {
        session_id: session.id,
        sender_id: actor.id,
        receiver_id: receiverId,
        channel: session.type === "patient_dentist" ? "patient_dentist" : "support",
        body: JSON.stringify(bodyPayload),
        type: value.type,
      },
      { transaction }
    );

    await session.update({ last_message_at: new Date() }, { transaction });

    if (receiverId) {
      await createNotification({
        user_id: receiverId,
        type: "new_message",
        title: "New message",
        body: `${actor.full_name} sent you a new message`,
        related_id: message.id,
        related_type: "message",
        action_url: `/chat/${session.id}`,
        priority: "medium",
        transaction,
      });
    }

    return message;
  });
};

const getSessionMessages = async ({ actorId, sessionId }) => {
  const actor = await getUserContext(actorId);
  await assertCanAccessSession(actor, sessionId);

  const messages = await Message.findAll({
    where: { session_id: sessionId },
    include: [
      { model: User, as: "sender", attributes: ["id", "full_name", "email"] },
      { model: User, as: "receiver", attributes: ["id", "full_name", "email"] },
      {
        model: MessageReaction,
        as: "reactions",
        required: false,
      },
    ],
    order: [
      ["created_at", "ASC"],
      ["id", "ASC"],
    ],
  });

  return Promise.all(
    messages.map(async (message) => {
      const reactions = await MessageReaction.findAll({
        where: { message_id: message.id },
        include: [{ model: User, as: "user", attributes: ["id", "full_name"] }],
      });
      return {
        id: message.id,
        session_id: message.session_id,
        sender_id: message.sender_id,
        receiver_id: message.receiver_id,
        type: message.type,
        body: parseMessageBody(message),
        created_at: message.created_at,
        reactions: reactions.map((reaction) => ({
          id: reaction.id,
          reaction: reaction.reaction,
          user: reaction.user,
        })),
      };
    })
  );
};

const reactToMessage = async ({ actorId, messageId, payload }) => {
  const { error, value } = reactSchema.validate(payload);
  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const actor = await getUserContext(actorId);
  const message = await Message.findByPk(messageId);
  if (!message) {
    throw new ApiError(404, "Message not found");
  }

  await assertCanAccessSession(actor, message.session_id);

  const existing = await MessageReaction.findOne({
    where: {
      message_id: message.id,
      user_id: actor.id,
    },
  });

  if (existing) {
    if (existing.reaction === value.reaction) {
      await existing.destroy();
      return { toggled_off: true };
    }

    await existing.update({ reaction: value.reaction });
    return existing;
  }

  return MessageReaction.create({
    message_id: message.id,
    user_id: actor.id,
    reaction: value.reaction,
  });
};

module.exports = {
  createSession,
  getSession,
  sendMessage,
  getSessionMessages,
  reactToMessage,
};
