const ApiError = require("../../utils/ApiError");
const { ChatSession, Message } = require("../../models");
const {
  insertMessageRecord,
  listMessagesBySessionId,
} = require("../messages/message.store");

const SUPPORT_CHANNEL = "support";

const formatTicketNumber = (ticketId) =>
  `${String(ticketId).padStart(4, "0")}${String(4444676767670000 + Number(ticketId))}`;

const toTicketSummary = ({ ticketId, userId, createdAt, updatedAt }) => ({
  id: Number(ticketId),
  user_id: Number(userId),
  title: "Support ticket",
  ticket_number: formatTicketNumber(ticketId),
  created_at: createdAt,
  updated_at: updatedAt,
});

const getSupportSession = async ({ ticketId, userId }) => {
  const session = await ChatSession.findOne({
    where: {
      id: ticketId,
      type: "support",
      patient_id: userId,
    },
  });

  if (!session) {
    throw new ApiError(404, "Support ticket not found or access denied");
  }

  return session;
};

const buildTicketSummary = async (session) => {
  const latestMessage = await Message.findOne({
    where: { session_id: session.id },
    order: [
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  return toTicketSummary({
    ticketId: session.id,
    userId: session.patient_id,
    createdAt: session.created_at,
    updatedAt: latestMessage?.created_at || session.created_at,
  });
};

const getLatestSupportTicket = async ({ userId }) => {
  const session = await ChatSession.findOne({
    where: {
      type: "support",
      patient_id: userId,
      closed_at: null,
    },
    order: [
      ["last_message_at", "DESC"],
      ["created_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  if (!session) {
    return null;
  }

  return buildTicketSummary(session);
};

const getSupportTicketById = async ({ ticketId, userId }) =>
  buildTicketSummary(await getSupportSession({ ticketId, userId }));

const createSupportTicket = async ({ userId }) => {
  const session = await ChatSession.create({
    type: "support",
    clinic_id: null,
    patient_id: userId,
    dentist_id: null,
    title: "Support ticket",
    created_at: new Date(),
    last_message_at: new Date(),
    closed_at: null,
    status: "active",
  });

  await insertMessageRecord({
    channel: SUPPORT_CHANNEL,
    receiverId: userId,
    sessionId: session.id,
    payload: {
      type: "support_welcome",
      text: "Hello this is Nagham albarari how can i help you today :)",
      note:
        "Welcome to OdontoX Customer Care. Our representatives will get to you soon. Thank you for your patience.",
    },
  });

  await session.update({ last_message_at: new Date() });

  return getSupportTicketById({
    ticketId: session.id,
    userId,
  });
};

const openOrCreateSupportTicket = async ({ userId }) => {
  const existingTicket = await getLatestSupportTicket({ userId });
  if (existingTicket) {
    return existingTicket;
  }

  return createSupportTicket({ userId });
};

const listSupportMessages = async ({ ticketId, userId }) => {
  await getSupportSession({ ticketId, userId });
  return listMessagesBySessionId({ sessionId: ticketId });
};

const createUserSupportMessage = async ({ ticketId, userId, content }) => {
  const session = await getSupportSession({ ticketId, userId });

  const message = await insertMessageRecord({
    channel: SUPPORT_CHANNEL,
    senderId: userId,
    receiverId: userId,
    sessionId: ticketId,
    payload: {
      type: "text",
      text: content,
    },
  });

  await session.update({ last_message_at: new Date() });
  return message;
};

module.exports = {
  openOrCreateSupportTicket,
  getLatestSupportTicket,
  getSupportTicketById,
  listSupportMessages,
  createUserSupportMessage,
};
