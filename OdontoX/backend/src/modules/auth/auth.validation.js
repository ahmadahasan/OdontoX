const Joi = require("joi");

const registerSchema = Joi.object({
  first_name: Joi.string().trim().min(2).max(60).required(),
  last_name: Joi.string().trim().min(2).max(60).required(),
  email: Joi.string().email().required(),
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
  email: Joi.string().email().required(),
  phone: Joi.string().trim().min(7).max(20).allow("", null).optional(),
  password: Joi.string().min(6).max(50).required(),
  license_number: Joi.string().trim().min(3).max(100).required(),
  specialization: Joi.string().trim().max(100).allow("", null).optional(),
  bio: Joi.string().trim().allow("", null).optional(),
  clinic_id: Joi.number().integer().positive().allow(null).optional(),
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

module.exports = {
  registerSchema,
  registerDoctorSchema,
  loginSchema,
};
