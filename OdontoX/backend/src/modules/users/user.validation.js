const Joi = require("joi");

const updateProfileSchema = Joi.object({
  first_name: Joi.string().trim().min(2).max(60).required(),
  last_name: Joi.string().trim().min(2).max(60).required(),
  // TLD whitelist disabled (matches auth.validation.js); see comment there.
  email: Joi.string().email({ tlds: { allow: false } }).required(),
  phone: Joi.string().trim().min(7).max(20).allow("", null).optional(),
  date_of_birth: Joi.date().iso().max("now").allow("", null).optional(),
  medical_conditions: Joi.string().trim().max(2000).allow("", null).optional(),
  current_medications: Joi.string().trim().max(2000).allow("", null).optional(),
});

const updatePasswordSchema = Joi.object({
  current_password: Joi.string().required(),
  new_password: Joi.string().min(6).max(50).required(),
  confirm_password: Joi.string().required().valid(Joi.ref("new_password")).messages({
    "any.only": "Passwords do not match",
  }),
});

const updatePrivacySchema = Joi.object({
  share_data_with_dentists: Joi.boolean().required(),
  share_data_for_research: Joi.boolean().required(),
});

module.exports = {
  updateProfileSchema,
  updatePasswordSchema,
  updatePrivacySchema,
};
