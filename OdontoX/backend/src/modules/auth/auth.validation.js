const Joi = require("joi");

// Joi's default TLD whitelist rejects valid-but-non-public TLDs like `.local`,
// `.test`, and many country-specific suffixes. We validate RFC structure but
// leave TLD acceptance to the application layer (and downstream MX checks if
// required). This keeps the format strict without rejecting legitimate
// internal / regional addresses.
const emailSchema = Joi.string().email({ tlds: { allow: false } });

const registerSchema = Joi.object({
  first_name: Joi.string().trim().min(2).max(60).required(),
  last_name: Joi.string().trim().min(2).max(60).required(),
  email: emailSchema.required(),
  phone: Joi.string().trim().min(7).max(20).allow("", null).optional(),
  password: Joi.string().min(6).max(50).required(),
  confirm_password: Joi.string().required().valid(Joi.ref("password")).messages({
    "any.only": "Passwords do not match",
  }),
  agree_to_terms: Joi.boolean().valid(true).required().messages({
    "any.only": "You must agree to the Terms & Privacy Policy",
  }),
});

const registerDoctorSchema = Joi.object({
  full_name: Joi.string().min(3).max(120).required(),
  email: emailSchema.required(),
  phone: Joi.string().trim().min(7).max(20).allow("", null).optional(),
  password: Joi.string().min(6).max(50).required(),
  license_number: Joi.string().trim().min(3).max(100).required(),
  specialization: Joi.string().trim().max(100).allow("", null).optional(),
  bio: Joi.string().trim().allow("", null).optional(),
  clinic_id: Joi.number().integer().positive().allow(null).optional(),
});

const loginSchema = Joi.object({
  email: emailSchema.required(),
  password: Joi.string().required(),
});

const passwordResetRequestSchema = Joi.object({
  email: emailSchema.required(),
});

const passwordResetVerifySchema = Joi.object({
  email: emailSchema.required(),
  code: Joi.string().trim().pattern(/^\d{6}$/).required().messages({
    "string.pattern.base": "Enter the 6-digit verification code",
  }),
});

const passwordResetCompleteSchema = Joi.object({
  email: emailSchema.required(),
  reset_token: Joi.string().trim().length(64).hex().required(),
  new_password: Joi.string().min(6).max(50).required(),
  confirm_password: Joi.string().required().valid(Joi.ref("new_password")).messages({
    "any.only": "Passwords do not match",
  }),
});

module.exports = {
  registerSchema,
  registerDoctorSchema,
  loginSchema,
  passwordResetRequestSchema,
  passwordResetVerifySchema,
  passwordResetCompleteSchema,
};
