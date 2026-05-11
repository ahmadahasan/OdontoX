const Joi = require("joi");

const createChatSchema = Joi.object({
  title: Joi.string().min(1).max(255).optional(),
}).unknown(false);

module.exports = {
  createChatSchema,
};
