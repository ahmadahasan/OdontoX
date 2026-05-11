const ApiError = require("../../utils/ApiError");
const { Message, MessageReaction, User } = require("../../models");

const parseBody = (body) => {
  try {
    return JSON.parse(body);
  } catch (error) {
    return {
      type: "text",
      text: body,
    };
  }
};

const hydrateMessage = (message) => ({
  id: Number(message.id),
  channel: message.channel,
  sender_id: message.sender_id ? Number(message.sender_id) : null,
  receiver_id: message.receiver_id ? Number(message.receiver_id) : null,
  created_at: message.created_at,
  session_id: Number(message.session_id),
  type: message.type,
  content: parseBody(message.body),
  sender_type: message.sender_id ? "user" : "assistant",
  reactions: (message.reactions || []).map((reaction) => ({
    id: Number(reaction.id),
    reaction: reaction.reaction,
    user: reaction.user
      ? {
          id: Number(reaction.user.id),
          full_name: reaction.user.full_name,
        }
      : null,
  })),
});

const insertMessageRecord = async ({
  channel,
  senderId = null,
  receiverId = null,
  sessionId,
  payload,
  type = null,
}) => {
  const serializedPayload =
    typeof payload === "string" ? payload : JSON.stringify(payload);

  const message = await Message.create({
    channel,
    sender_id: senderId,
    receiver_id: receiverId,
    body: serializedPayload,
    created_at: new Date(),
    session_id: sessionId,
    type: type || payload?.type || "text",
  });

  const hydrated = await Message.findByPk(message.id, {
    include: [
      {
        model: MessageReaction,
        as: "reactions",
        required: false,
        include: [{ model: User, as: "user", attributes: ["id", "full_name"] }],
      },
    ],
  });

  if (!hydrated) {
    throw new ApiError(500, "Message created but could not be reloaded");
  }

  return hydrateMessage(hydrated);
};

const listMessagesBySessionId = async ({ sessionId }) => {
  const messages = await Message.findAll({
    where: { session_id: sessionId },
    include: [
      {
        model: MessageReaction,
        as: "reactions",
        required: false,
        include: [{ model: User, as: "user", attributes: ["id", "full_name"] }],
      },
    ],
    order: [
      ["created_at", "ASC"],
      ["id", "ASC"],
    ],
  });

  return messages.map(hydrateMessage);
};

module.exports = {
  parseBody,
  hydrateMessage,
  insertMessageRecord,
  listMessagesBySessionId,
};
