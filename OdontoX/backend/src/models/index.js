const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const Role = sequelize.define(
  "Role",
  {
    id: { type: DataTypes.TINYINT, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(20), allowNull: false },
  },
  { tableName: "roles", timestamps: false }
);

const User = sequelize.define(
  "User",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    role_id: { type: DataTypes.TINYINT, allowNull: false },
    full_name: { type: DataTypes.STRING(120), allowNull: false },
    email: { type: DataTypes.STRING(190), allowNull: false },
    phone: { type: DataTypes.STRING(20), allowNull: true },
    date_of_birth: { type: DataTypes.DATEONLY, allowNull: true },
    medical_conditions: { type: DataTypes.TEXT, allowNull: true },
    current_medications: { type: DataTypes.TEXT, allowNull: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: true },
    oauth_provider: { type: DataTypes.STRING(30), allowNull: true },
    oauth_subject: { type: DataTypes.STRING(190), allowNull: true },
    is_2fa_enabled: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: false },
    created_at: { type: DataTypes.DATE, allowNull: true },
    updated_at: { type: DataTypes.DATE, allowNull: true },
    profile_image_url: { type: DataTypes.STRING(500), allowNull: true },
    is_active: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: true },
  },
  { tableName: "users", timestamps: false }
);

const Clinic = sequelize.define(
  "Clinic",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(150), allowNull: false },
    linkedin_url: { type: DataTypes.STRING(500), allowNull: true },
    facebook_url: { type: DataTypes.STRING(500), allowNull: true },
    instagram_url: { type: DataTypes.STRING(500), allowNull: true },
    address_label: { type: DataTypes.STRING(255), allowNull: true },
    latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    google_place_id: { type: DataTypes.STRING(255), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
    created_by: { type: DataTypes.BIGINT, allowNull: true },
  },
  { tableName: "clinics", timestamps: false }
);

const ClinicPhone = sequelize.define(
  "ClinicPhone",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    clinic_id: { type: DataTypes.BIGINT, allowNull: false },
    phone: { type: DataTypes.STRING(20), allowNull: false },
  },
  { tableName: "clinic_phones", timestamps: false }
);

const Dentist = sequelize.define(
  "Dentist",
  {
    user_id: { type: DataTypes.BIGINT, primaryKey: true },
    clinic_id: { type: DataTypes.BIGINT, allowNull: true },
    license_number: { type: DataTypes.STRING(100), allowNull: false },
    specialization: { type: DataTypes.STRING(100), allowNull: true },
    bio: { type: DataTypes.TEXT, allowNull: true },
    linkedin_url: { type: DataTypes.STRING(500), allowNull: true },
    facebook_url: { type: DataTypes.STRING(500), allowNull: true },
    instagram_url: { type: DataTypes.STRING(500), allowNull: true },
    address_label: { type: DataTypes.STRING(255), allowNull: true },
    latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    google_place_id: { type: DataTypes.STRING(255), allowNull: true },
    invitation_token_hash: { type: DataTypes.STRING(64), allowNull: true },
    invitation_sent_at: { type: DataTypes.DATE, allowNull: true },
    onboarding_completed_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "dentists", timestamps: false }
);

const Patient = sequelize.define(
  "Patient",
  {
    user_id: { type: DataTypes.BIGINT, primaryKey: true },
    clinic_id: { type: DataTypes.BIGINT, allowNull: true },
    assigned_at: { type: DataTypes.DATE, allowNull: true },
    assigned_by: { type: DataTypes.BIGINT, allowNull: true },
  },
  { tableName: "patients", timestamps: false }
);

const ChatSession = sequelize.define(
  "ChatSession",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    type: { type: DataTypes.ENUM("patient_dentist", "ai", "support"), allowNull: false },
    clinic_id: { type: DataTypes.BIGINT, allowNull: true },
    patient_id: { type: DataTypes.BIGINT, allowNull: true },
    dentist_id: { type: DataTypes.BIGINT, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
    closed_at: { type: DataTypes.DATE, allowNull: true },
    title: { type: DataTypes.STRING(255), allowNull: true },
    last_message_at: { type: DataTypes.DATE, allowNull: true },
    status: { type: DataTypes.ENUM("active", "closed"), allowNull: true, defaultValue: "active" },
    is_pinned: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  { tableName: "chat_sessions", timestamps: false }
);

const Message = sequelize.define(
  "Message",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    channel: { type: DataTypes.ENUM("patient_dentist", "support"), allowNull: true },
    sender_id: { type: DataTypes.BIGINT, allowNull: true },
    receiver_id: { type: DataTypes.BIGINT, allowNull: true },
    body: { type: DataTypes.TEXT, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
    session_id: { type: DataTypes.BIGINT, allowNull: false },
    type: {
      type: DataTypes.ENUM(
        "text",
        "image",
        "ai_result",
        "xray_upload",
        "analysis_report",
        "analysis_export",
        "xray_recommendations",
        "doctor_ai_analysis",
        "support_welcome"
      ),
      allowNull: true,
      defaultValue: "text",
    },
  },
  { tableName: "messages", timestamps: false }
);

const MessageReaction = sequelize.define(
  "MessageReaction",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    message_id: { type: DataTypes.BIGINT, allowNull: false },
    user_id: { type: DataTypes.BIGINT, allowNull: false },
    reaction: { type: DataTypes.ENUM("like", "dislike"), allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "message_reactions", timestamps: false }
);

const MessageReport = sequelize.define(
  "MessageReport",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    message_id: { type: DataTypes.BIGINT, allowNull: false },
    reported_by: { type: DataTypes.BIGINT, allowNull: false },
    reason: { type: DataTypes.TEXT, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "message_reports", timestamps: false }
);

const Xray = sequelize.define(
  "Xray",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    patient_id: { type: DataTypes.BIGINT, allowNull: false },
    uploaded_by: { type: DataTypes.BIGINT, allowNull: false },
    original_filename: { type: DataTypes.STRING(255), allowNull: true },
    storage_path: { type: DataTypes.STRING(500), allowNull: true },
    sha256: { type: DataTypes.STRING(64), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
    session_id: { type: DataTypes.BIGINT, allowNull: true },
    file_size: { type: DataTypes.INTEGER, allowNull: true },
    mime_type: { type: DataTypes.STRING(50), allowNull: true },
  },
  { tableName: "xrays", timestamps: false }
);

const AiRun = sequelize.define(
  "AiRun",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    xray_id: { type: DataTypes.BIGINT, allowNull: true },
    model_version: { type: DataTypes.STRING(50), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
    processed_image_path: { type: DataTypes.STRING(500), allowNull: true },
    status: { type: DataTypes.ENUM("pending", "processing", "completed", "failed"), allowNull: true },
    processing_time_ms: { type: DataTypes.INTEGER, allowNull: true },
    raw_output: { type: DataTypes.JSON, allowNull: true },
  },
  { tableName: "ai_runs", timestamps: false }
);

const Detection = sequelize.define(
  "Detection",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    run_id: { type: DataTypes.BIGINT, allowNull: true },
    condition_name: { type: DataTypes.STRING(60), allowNull: true },
    confidence: { type: DataTypes.DECIMAL(5, 4), allowNull: true },
  },
  { tableName: "detections", timestamps: false }
);

const Prescription = sequelize.define(
  "Prescription",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    patient_id: { type: DataTypes.BIGINT, allowNull: false },
    created_by: { type: DataTypes.BIGINT, allowNull: false },
    source: { type: DataTypes.ENUM("doctor", "patient", "ai"), allowNull: false },
    title: { type: DataTypes.STRING(255), allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.ENUM("pending", "approved", "rejected"), allowNull: true },
    reviewed_by: { type: DataTypes.BIGINT, allowNull: true },
    reviewed_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
    expires_at: { type: DataTypes.DATEONLY, allowNull: true },
    version: { type: DataTypes.INTEGER, allowNull: true },
  },
  { tableName: "prescriptions", timestamps: false }
);

const PrescriptionItem = sequelize.define(
  "PrescriptionItem",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    prescription_id: { type: DataTypes.BIGINT, allowNull: false },
    medicine_id: { type: DataTypes.BIGINT, allowNull: false },
    dosage: { type: DataTypes.STRING(100), allowNull: true },
    instructions: { type: DataTypes.TEXT, allowNull: true },
  },
  { tableName: "prescription_items", timestamps: false }
);

const MedicationSchedule = sequelize.define(
  "MedicationSchedule",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    prescription_item_id: { type: DataTypes.BIGINT, allowNull: false },
    start_date: { type: DataTypes.DATEONLY, allowNull: false },
    duration_days: { type: DataTypes.INTEGER, allowNull: false },
    days_of_week: { type: DataTypes.STRING, allowNull: true },
    color: { type: DataTypes.STRING(20), allowNull: true },
  },
  { tableName: "medication_schedules", timestamps: false }
);

const MedicationScheduleOccurrenceOverride = sequelize.define(
  "MedicationScheduleOccurrenceOverride",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    schedule_id: { type: DataTypes.BIGINT, allowNull: false },
    occurrence_date: { type: DataTypes.DATEONLY, allowNull: false },
    action: { type: DataTypes.ENUM("deleted", "edited"), allowNull: false },
    override_name: { type: DataTypes.STRING(150), allowNull: true },
    override_description: { type: DataTypes.TEXT, allowNull: true },
    override_color: { type: DataTypes.STRING(20), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
    updated_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "medication_schedule_occurrence_overrides", timestamps: false }
);

const MedicineMaster = sequelize.define(
  "MedicineMaster",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(150), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    default_dosage: { type: DataTypes.STRING(100), allowNull: true },
    created_by_admin: { type: DataTypes.BOOLEAN, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "medicines_master", timestamps: false }
);

const Schedule = sequelize.define(
  "Schedule",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    clinic_id: { type: DataTypes.BIGINT, allowNull: true },
    dentist_id: { type: DataTypes.BIGINT, allowNull: true },
    day_of_week: { type: DataTypes.ENUM("mon", "tue", "wed", "thu", "fri", "sat", "sun"), allowNull: true },
    start_time: { type: DataTypes.TIME, allowNull: true },
    end_time: { type: DataTypes.TIME, allowNull: true },
    slot_duration: { type: DataTypes.INTEGER, allowNull: true },
    break_duration: { type: DataTypes.INTEGER, allowNull: true },
    // Explicit break window inside the working hours. break_duration is kept
    // for backward compatibility with existing readers and is derived from
    // these two columns when both are provided.
    break_start_time: { type: DataTypes.TIME, allowNull: true },
    break_end_time: { type: DataTypes.TIME, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "schedules", timestamps: false }
);

const TimeSlot = sequelize.define(
  "TimeSlot",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    clinic_id: { type: DataTypes.BIGINT, allowNull: true },
    dentist_id: { type: DataTypes.BIGINT, allowNull: true },
    slot_date: { type: DataTypes.DATEONLY, allowNull: true },
    start_time: { type: DataTypes.TIME, allowNull: true },
    end_time: { type: DataTypes.TIME, allowNull: true },
    status: { type: DataTypes.ENUM("available", "booked", "blocked"), allowNull: true },
    patient_id: { type: DataTypes.BIGINT, allowNull: true },
    note: { type: DataTypes.STRING(255), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
    version: { type: DataTypes.INTEGER, allowNull: true },
    type: { type: DataTypes.ENUM("appointment", "break", "unavailable"), allowNull: true },
  },
  { tableName: "time_slots", timestamps: false }
);

const Appointment = sequelize.define(
  "Appointment",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    slot_id: { type: DataTypes.BIGINT, allowNull: true },
    patient_id: { type: DataTypes.BIGINT, allowNull: true },
    dentist_id: { type: DataTypes.BIGINT, allowNull: true },
    status: { type: DataTypes.ENUM("confirmed", "completed", "cancelled"), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "appointments", timestamps: false }
);

const DoctorRating = sequelize.define(
  "DoctorRating",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    patient_id: { type: DataTypes.BIGINT, allowNull: false },
    dentist_id: { type: DataTypes.BIGINT, allowNull: false },
    rating: { type: DataTypes.TINYINT, allowNull: false },
    comment: { type: DataTypes.TEXT, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
    updated_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    tableName: "doctor_ratings",
    timestamps: false,
    indexes: [{ unique: true, fields: ["patient_id", "dentist_id"] }],
  }
);

const ClinicRating = sequelize.define(
  "ClinicRating",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    patient_id: { type: DataTypes.BIGINT, allowNull: false },
    clinic_id: { type: DataTypes.BIGINT, allowNull: false },
    rating: { type: DataTypes.TINYINT, allowNull: false },
    comment: { type: DataTypes.TEXT, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
    updated_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    tableName: "clinic_ratings",
    timestamps: false,
    indexes: [{ unique: true, fields: ["patient_id", "clinic_id"] }],
  }
);

const AppointmentBookingOtp = sequelize.define(
  "AppointmentBookingOtp",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.BIGINT, allowNull: false },
    slot_id: { type: DataTypes.BIGINT, allowNull: false },
    purpose: { type: DataTypes.STRING(50), allowNull: false },
    delivery_channel: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "email" },
    delivery_address: { type: DataTypes.STRING(190), allowNull: false },
    phone: { type: DataTypes.STRING(20), allowNull: true },
    code_hash: { type: DataTypes.STRING(64), allowNull: false },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    max_attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 },
    consumed_at: { type: DataTypes.DATE, allowNull: true },
    last_sent_at: { type: DataTypes.DATE, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: true },
    updated_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "appointment_booking_otps", timestamps: false }
);

const PasswordResetOtp = sequelize.define(
  "PasswordResetOtp",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.BIGINT, allowNull: false },
    role: { type: DataTypes.STRING(20), allowNull: false },
    delivery_channel: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "email" },
    delivery_address: { type: DataTypes.STRING(190), allowNull: false },
    code_hash: { type: DataTypes.STRING(64), allowNull: false },
    reset_token_hash: { type: DataTypes.STRING(64), allowNull: true },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    verified_at: { type: DataTypes.DATE, allowNull: true },
    consumed_at: { type: DataTypes.DATE, allowNull: true },
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    max_attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 },
    last_sent_at: { type: DataTypes.DATE, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: true },
    updated_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "password_reset_otps", timestamps: false }
);

const Notification = sequelize.define(
  "Notification",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.BIGINT, allowNull: false },
    type: { type: DataTypes.STRING(50), allowNull: false },
    title: { type: DataTypes.STRING(255), allowNull: true },
    body: { type: DataTypes.TEXT, allowNull: true },
    related_id: { type: DataTypes.BIGINT, allowNull: true },
    related_type: { type: DataTypes.STRING(50), allowNull: true },
    is_read: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: false },
    created_at: { type: DataTypes.DATE, allowNull: true },
    action_url: { type: DataTypes.STRING(500), allowNull: true },
    priority: { type: DataTypes.ENUM("low", "medium", "high"), allowNull: true, defaultValue: "medium" },
  },
  { tableName: "notifications", timestamps: false }
);

const ActivityLog = sequelize.define(
  "ActivityLog",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.BIGINT, allowNull: true },
    action: { type: DataTypes.STRING(80), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "activity_logs", timestamps: false }
);

const AiFeedback = sequelize.define(
  "AiFeedback",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    run_id: { type: DataTypes.BIGINT, allowNull: true },
    user_id: { type: DataTypes.BIGINT, allowNull: true },
    rating: { type: DataTypes.TINYINT, allowNull: true },
  },
  { tableName: "ai_feedback", timestamps: false }
);

const CustomerCareFeedback = sequelize.define(
  "CustomerCareFeedback",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    user_message: { type: DataTypes.TEXT, allowNull: false },
    bot_reply: { type: DataTypes.TEXT, allowNull: false },
    source: {
      type: DataTypes.ENUM("customer_care"),
      allowNull: false,
      defaultValue: "customer_care",
    },
    page_context: { type: DataTypes.STRING(500), allowNull: true },
    language: { type: DataTypes.STRING(10), allowNull: true },
    feedback_reason: { type: DataTypes.STRING(255), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false },
  },
  { tableName: "customer_care_feedback", timestamps: false }
);

const DoctorAiAnalysis = sequelize.define(
  "DoctorAiAnalysis",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    doctor_id: { type: DataTypes.BIGINT, allowNull: false },
    ai_run_id: { type: DataTypes.BIGINT, allowNull: true },
    original_filename: { type: DataTypes.STRING(255), allowNull: true },
    storage_path: { type: DataTypes.STRING(500), allowNull: false },
    annotated_image_path: { type: DataTypes.STRING(500), allowNull: true },
    report_payload: { type: DataTypes.JSON, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "doctor_ai_analyses", timestamps: false }
);

const DoctorAiFeedback = sequelize.define(
  "DoctorAiFeedback",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    doctor_id: { type: DataTypes.BIGINT, allowNull: false },
    doctor_ai_analysis_id: { type: DataTypes.BIGINT, allowNull: false },
    ai_run_id: { type: DataTypes.BIGINT, allowNull: true },
    feedback_text: { type: DataTypes.TEXT, allowNull: false },
    rating: { type: DataTypes.TINYINT, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "doctor_ai_feedback", timestamps: false }
);

const UserPrivacy = sequelize.define(
  "UserPrivacy",
  {
    user_id: { type: DataTypes.BIGINT, primaryKey: true },
    share_data_with_dentists: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    share_data_for_research: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    updated_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "user_privacy", timestamps: false }
);

const TosAcceptance = sequelize.define(
  "TosAcceptance",
  {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.BIGINT, allowNull: true },
    accepted: { type: DataTypes.BOOLEAN, allowNull: true },
    accepted_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "tos_acceptance", timestamps: false }
);

User.belongsTo(Role, { foreignKey: "role_id", as: "role" });
User.hasOne(Dentist, { foreignKey: "user_id", as: "dentist_profile" });
User.hasOne(Patient, { foreignKey: "user_id", as: "patient_profile" });
User.hasOne(UserPrivacy, { foreignKey: "user_id", as: "privacy" });
User.hasMany(ActivityLog, { foreignKey: "user_id", as: "activity_logs" });
User.hasMany(AiFeedback, { foreignKey: "user_id", as: "ai_feedback_entries" });
User.hasMany(DoctorAiAnalysis, { foreignKey: "doctor_id", as: "doctor_ai_analyses" });
User.hasMany(DoctorAiFeedback, { foreignKey: "doctor_id", as: "doctor_ai_feedback_entries" });
User.hasMany(DoctorRating, { foreignKey: "patient_id", as: "doctor_ratings_given" });
User.hasMany(DoctorRating, { foreignKey: "dentist_id", as: "doctor_ratings_received" });
User.hasMany(ClinicRating, { foreignKey: "patient_id", as: "clinic_ratings_given" });
User.hasMany(MessageReport, { foreignKey: "reported_by", as: "message_reports" });
User.hasMany(TosAcceptance, { foreignKey: "user_id", as: "tos_acceptances" });
Dentist.belongsTo(User, { foreignKey: "user_id", as: "user" });
Patient.belongsTo(User, { foreignKey: "user_id", as: "user" });
Dentist.belongsTo(Clinic, { foreignKey: "clinic_id", as: "clinic" });
Patient.belongsTo(Clinic, { foreignKey: "clinic_id", as: "clinic" });
Clinic.hasMany(ClinicPhone, { foreignKey: "clinic_id", as: "phones" });
Clinic.hasMany(ClinicRating, { foreignKey: "clinic_id", as: "ratings" });
ClinicPhone.belongsTo(Clinic, { foreignKey: "clinic_id", as: "clinic" });
UserPrivacy.belongsTo(User, { foreignKey: "user_id", as: "user" });
TosAcceptance.belongsTo(User, { foreignKey: "user_id", as: "user" });
ActivityLog.belongsTo(User, { foreignKey: "user_id", as: "user" });
ChatSession.belongsTo(Clinic, { foreignKey: "clinic_id", as: "clinic" });
ChatSession.belongsTo(User, { foreignKey: "patient_id", as: "patient" });
ChatSession.belongsTo(User, { foreignKey: "dentist_id", as: "dentist" });
Message.belongsTo(ChatSession, { foreignKey: "session_id", as: "session" });
Message.belongsTo(User, { foreignKey: "sender_id", as: "sender" });
Message.belongsTo(User, { foreignKey: "receiver_id", as: "receiver" });
Message.hasMany(MessageReaction, { foreignKey: "message_id", as: "reactions" });
Message.hasMany(MessageReport, { foreignKey: "message_id", as: "reports" });
MessageReaction.belongsTo(Message, { foreignKey: "message_id", as: "message" });
MessageReaction.belongsTo(User, { foreignKey: "user_id", as: "user" });
MessageReport.belongsTo(Message, { foreignKey: "message_id", as: "message" });
MessageReport.belongsTo(User, { foreignKey: "reported_by", as: "reporter" });
Xray.belongsTo(ChatSession, { foreignKey: "session_id", as: "session" });
Xray.belongsTo(User, { foreignKey: "patient_id", as: "patient" });
AiRun.belongsTo(Xray, { foreignKey: "xray_id", as: "xray" });
AiRun.hasMany(AiFeedback, { foreignKey: "run_id", as: "feedback_entries" });
AiRun.hasMany(DoctorAiAnalysis, { foreignKey: "ai_run_id", as: "doctor_ai_analyses" });
AiRun.hasMany(DoctorAiFeedback, { foreignKey: "ai_run_id", as: "doctor_ai_feedback_entries" });
Detection.belongsTo(AiRun, { foreignKey: "run_id", as: "run" });
AiFeedback.belongsTo(AiRun, { foreignKey: "run_id", as: "run" });
AiFeedback.belongsTo(User, { foreignKey: "user_id", as: "user" });
DoctorAiAnalysis.belongsTo(User, { foreignKey: "doctor_id", as: "doctor" });
DoctorAiAnalysis.belongsTo(AiRun, { foreignKey: "ai_run_id", as: "run" });
DoctorAiFeedback.belongsTo(User, { foreignKey: "doctor_id", as: "doctor" });
DoctorAiFeedback.belongsTo(DoctorAiAnalysis, {
  foreignKey: "doctor_ai_analysis_id",
  as: "analysis",
});
DoctorAiFeedback.belongsTo(AiRun, { foreignKey: "ai_run_id", as: "run" });
Prescription.belongsTo(User, { foreignKey: "patient_id", as: "patient" });
Prescription.belongsTo(User, { foreignKey: "created_by", as: "creator" });
Prescription.belongsTo(User, { foreignKey: "reviewed_by", as: "reviewer" });
Prescription.hasMany(PrescriptionItem, { foreignKey: "prescription_id", as: "items" });
PrescriptionItem.belongsTo(Prescription, { foreignKey: "prescription_id", as: "prescription" });
PrescriptionItem.belongsTo(MedicineMaster, { foreignKey: "medicine_id", as: "medicine" });
PrescriptionItem.hasMany(MedicationSchedule, {
  foreignKey: "prescription_item_id",
  as: "schedules",
});
MedicationSchedule.belongsTo(PrescriptionItem, {
  foreignKey: "prescription_item_id",
  as: "prescription_item",
});
MedicationSchedule.hasMany(MedicationScheduleOccurrenceOverride, {
  foreignKey: "schedule_id",
  as: "occurrence_overrides",
});
MedicationScheduleOccurrenceOverride.belongsTo(MedicationSchedule, {
  foreignKey: "schedule_id",
  as: "schedule",
});
Schedule.belongsTo(Clinic, { foreignKey: "clinic_id", as: "clinic" });
Schedule.belongsTo(User, { foreignKey: "dentist_id", as: "dentist" });
TimeSlot.belongsTo(Clinic, { foreignKey: "clinic_id", as: "clinic" });
TimeSlot.belongsTo(User, { foreignKey: "dentist_id", as: "dentist" });
TimeSlot.belongsTo(User, { foreignKey: "patient_id", as: "patient" });
Appointment.belongsTo(TimeSlot, { foreignKey: "slot_id", as: "slot" });
Appointment.belongsTo(User, { foreignKey: "patient_id", as: "patient" });
Appointment.belongsTo(User, { foreignKey: "dentist_id", as: "dentist" });
DoctorRating.belongsTo(User, { foreignKey: "patient_id", as: "patient" });
DoctorRating.belongsTo(User, { foreignKey: "dentist_id", as: "dentist" });
ClinicRating.belongsTo(User, { foreignKey: "patient_id", as: "patient" });
ClinicRating.belongsTo(Clinic, { foreignKey: "clinic_id", as: "clinic" });
AppointmentBookingOtp.belongsTo(User, { foreignKey: "user_id", as: "user" });
AppointmentBookingOtp.belongsTo(TimeSlot, { foreignKey: "slot_id", as: "slot" });
PasswordResetOtp.belongsTo(User, { foreignKey: "user_id", as: "user" });
Notification.belongsTo(User, { foreignKey: "user_id", as: "user" });

module.exports = {
  sequelize,
  Role,
  User,
  Clinic,
  ClinicPhone,
  Dentist,
  Patient,
  ChatSession,
  Message,
  MessageReaction,
  MessageReport,
  Xray,
  AiRun,
  Detection,
  Prescription,
  PrescriptionItem,
  MedicationSchedule,
  MedicationScheduleOccurrenceOverride,
  MedicineMaster,
  Schedule,
  TimeSlot,
  Appointment,
  DoctorRating,
  ClinicRating,
  AppointmentBookingOtp,
  PasswordResetOtp,
  Notification,
  ActivityLog,
  AiFeedback,
  CustomerCareFeedback,
  DoctorAiAnalysis,
  DoctorAiFeedback,
  UserPrivacy,
  TosAcceptance,
};
