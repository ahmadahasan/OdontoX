const asyncHandler = require("../../utils/asyncHandler");
const ApiError = require("../../utils/ApiError");
const { createChatSchema } = require("./chat.validation");
const {
  createChatSession,
  getUserChats,
  archiveChatSession,
  createMessage,
  getChatMessages,
  analyzeXray,
  createAgentMessage,
} = require("./chat.service");
const createChat = asyncHandler(async (req, res) => {
  const { error, value } = createChatSchema.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const data = await createChatSession({
    userId: req.user.id,
    title: value.title,
  });

  res.status(201).json({
    success: true,
    message: "Chat session created successfully",
    data,
  });
});

const getChats = asyncHandler(async (req, res) => {
  const data = await getUserChats(req.user.id);

  res.status(200).json({
    success: true,
    message: "Chats fetched successfully",
    data,
  });
});

const archiveChat = asyncHandler(async (req, res) => {
  const { chatId } = req.params;
  const data = await archiveChatSession({
    chatId,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "Chat archived successfully",
    data,
  });
});

const createMessageHandler = asyncHandler(async (req, res) => {
  const { chatId } = req.params;
  const { content } = req.body;

  if (!content) {
    throw new ApiError(400, "Message content is required");
  }

  const data = await createMessage({
    chatId,
    userId: req.user.id,
    content,
  });

  res.status(201).json({
    success: true,
    message: "Message created successfully",
    data,
  });
});

const getMessages = asyncHandler(async (req, res) => {
  const { chatId } = req.params;

  const data = await getChatMessages({
    chatId,
    userId: req.user.id,
  });

  res.status(200).json({
    success: true,
    message: "Messages fetched successfully",
    data,
  });
});

const analyzeXrayHandler = asyncHandler(async (req, res) => {
  const { chatId } = req.params;

  if (!req.file) {
    throw new ApiError(400, "No image uploaded");
  }

  const data = await analyzeXray({
    chatId,
    userId: req.user.id,
    file: req.file,
  });

  res.status(201).json({
    success: true,
    message: "X-ray analyzed successfully",
    data,
  });
});
const createAgentMessageHandler = asyncHandler(async (req, res) => {
  const { chatId } = req.params;
  const { question } = req.body;

  if (!question) {
    throw new ApiError(400, "Question is required");
  }

  const data = await createAgentMessage({
    chatId,
    userId: req.user.id,
    question,
  });

  res.status(201).json({
    success: true,
    message: "Assistant replied successfully",
    data,
  });
});

module.exports = {
  createChat,
  getChats,
  archiveChat,
  createMessageHandler,
  getMessages,
  analyzeXrayHandler,
  createAgentMessageHandler,
};
