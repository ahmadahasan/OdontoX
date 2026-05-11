const asyncHandler = require("../utils/asyncHandler");
const {
  createSession,
  getSession,
  sendMessage,
  getSessionMessages,
  reactToMessage,
} = require("../services/chat-message.service");

const createSessionHandler = asyncHandler(async (req, res) => {
  const data = await createSession({ actorId: req.user.id, payload: req.body });
  res.status(201).json({ success: true, data });
});

const getSessionHandler = asyncHandler(async (req, res) => {
  const data = await getSession({ actorId: req.user.id, sessionId: req.params.id });
  res.status(200).json({ success: true, data });
});

const sendMessageHandler = asyncHandler(async (req, res) => {
  const data = await sendMessage({ actorId: req.user.id, payload: req.body });
  res.status(201).json({ success: true, data });
});

const getSessionMessagesHandler = asyncHandler(async (req, res) => {
  const data = await getSessionMessages({ actorId: req.user.id, sessionId: req.params.id });
  res.status(200).json({ success: true, data });
});

const reactToMessageHandler = asyncHandler(async (req, res) => {
  const data = await reactToMessage({
    actorId: req.user.id,
    messageId: req.params.id,
    payload: req.body,
  });
  res.status(200).json({ success: true, data });
});

module.exports = {
  createSessionHandler,
  getSessionHandler,
  sendMessageHandler,
  getSessionMessagesHandler,
  reactToMessageHandler,
};
