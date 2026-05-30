-- OdontoX database scheme snapshot
-- Target database: MySQL 8.x / MariaDB-compatible InnoDB
-- Notes:
-- - This is schema-only; seed/demo rows are intentionally excluded.
-- - Treatment-plan medicine schedule parameters are stored as JSON text in
--   medications.instructions with the marker "__odontox_schedule": true.

CREATE DATABASE IF NOT EXISTS odontox
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE odontox;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS tos_acceptance;
DROP TABLE IF EXISTS user_privacy;
DROP TABLE IF EXISTS doctor_ai_feedback;
DROP TABLE IF EXISTS doctor_ai_analyses;
DROP TABLE IF EXISTS ai_feedback;
DROP TABLE IF EXISTS activity_logs;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS appointments;
DROP TABLE IF EXISTS time_slots;
DROP TABLE IF EXISTS schedules;
DROP TABLE IF EXISTS medication_schedule_occurrence_overrides;
DROP TABLE IF EXISTS medication_schedules;
DROP TABLE IF EXISTS prescription_items;
DROP TABLE IF EXISTS medicines_master;
DROP TABLE IF EXISTS prescriptions;
DROP TABLE IF EXISTS medications;
DROP TABLE IF EXISTS treatment_plans;
DROP TABLE IF EXISTS referrals;
DROP TABLE IF EXISTS dentist_reviews;
DROP TABLE IF EXISTS reports;
DROP TABLE IF EXISTS detections;
DROP TABLE IF EXISTS ai_runs;
DROP TABLE IF EXISTS xrays;
DROP TABLE IF EXISTS message_reports;
DROP TABLE IF EXISTS message_reactions;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS chat_sessions;
DROP TABLE IF EXISTS patients;
DROP TABLE IF EXISTS dentists;
DROP TABLE IF EXISTS clinic_phones;
DROP TABLE IF EXISTS clinics;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS roles;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE roles (
  id TINYINT NOT NULL AUTO_INCREMENT,
  name VARCHAR(20) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE users (
  id BIGINT NOT NULL AUTO_INCREMENT,
  role_id TINYINT NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  phone VARCHAR(20) NULL,
  date_of_birth DATE NULL,
  medical_conditions TEXT NULL,
  current_medications TEXT NULL,
  password_hash VARCHAR(255) NULL,
  oauth_provider VARCHAR(30) NULL,
  oauth_subject VARCHAR(190) NULL,
  is_2fa_enabled TINYINT(1) DEFAULT 0,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  profile_image_url VARCHAR(500) NULL,
  is_active TINYINT(1) DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role_id (role_id),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE clinics (
  id BIGINT NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  linkedin_url VARCHAR(500) NULL,
  facebook_url VARCHAR(500) NULL,
  instagram_url VARCHAR(500) NULL,
  address_label VARCHAR(255) NULL,
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  google_place_id VARCHAR(255) NULL,
  created_at DATETIME NULL,
  created_by BIGINT NULL,
  PRIMARY KEY (id),
  KEY idx_clinics_created_by (created_by),
  CONSTRAINT fk_clinics_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE clinic_phones (
  id BIGINT NOT NULL AUTO_INCREMENT,
  clinic_id BIGINT NOT NULL,
  phone VARCHAR(20) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_clinic_phones_clinic_id (clinic_id),
  CONSTRAINT fk_clinic_phones_clinic FOREIGN KEY (clinic_id) REFERENCES clinics(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE dentists (
  user_id BIGINT NOT NULL,
  clinic_id BIGINT NULL,
  license_number VARCHAR(100) NOT NULL,
  specialization VARCHAR(100) NULL,
  bio TEXT NULL,
  linkedin_url VARCHAR(500) NULL,
  facebook_url VARCHAR(500) NULL,
  instagram_url VARCHAR(500) NULL,
  address_label VARCHAR(255) NULL,
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  google_place_id VARCHAR(255) NULL,
  invitation_token_hash VARCHAR(64) NULL,
  invitation_sent_at DATETIME NULL,
  onboarding_completed_at DATETIME NULL,
  PRIMARY KEY (user_id),
  KEY idx_dentists_clinic_id (clinic_id),
  CONSTRAINT fk_dentists_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_dentists_clinic FOREIGN KEY (clinic_id) REFERENCES clinics(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE patients (
  user_id BIGINT NOT NULL,
  clinic_id BIGINT NULL,
  assigned_at DATETIME NULL,
  assigned_by BIGINT NULL,
  PRIMARY KEY (user_id),
  KEY idx_patients_clinic_id (clinic_id),
  KEY idx_patients_assigned_by (assigned_by),
  CONSTRAINT fk_patients_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_patients_clinic FOREIGN KEY (clinic_id) REFERENCES clinics(id) ON DELETE SET NULL,
  CONSTRAINT fk_patients_assigned_by FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE doctor_ratings (
  id BIGINT NOT NULL AUTO_INCREMENT,
  patient_id BIGINT NOT NULL,
  dentist_id BIGINT NOT NULL,
  rating TINYINT NOT NULL,
  comment TEXT NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_doctor_ratings_patient_dentist (patient_id, dentist_id),
  KEY idx_doctor_ratings_dentist_id (dentist_id),
  KEY idx_doctor_ratings_patient_id (patient_id),
  CONSTRAINT fk_doctor_ratings_patient FOREIGN KEY (patient_id) REFERENCES users(id),
  CONSTRAINT fk_doctor_ratings_dentist FOREIGN KEY (dentist_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE clinic_ratings (
  id BIGINT NOT NULL AUTO_INCREMENT,
  patient_id BIGINT NOT NULL,
  clinic_id BIGINT NOT NULL,
  rating TINYINT NOT NULL,
  comment TEXT NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_clinic_ratings_patient_clinic (patient_id, clinic_id),
  KEY idx_clinic_ratings_clinic_id (clinic_id),
  KEY idx_clinic_ratings_patient_id (patient_id),
  CONSTRAINT fk_clinic_ratings_patient FOREIGN KEY (patient_id) REFERENCES users(id),
  CONSTRAINT fk_clinic_ratings_clinic FOREIGN KEY (clinic_id) REFERENCES clinics(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE chat_sessions (
  id BIGINT NOT NULL AUTO_INCREMENT,
  type ENUM('patient_dentist','ai','support') NOT NULL,
  clinic_id BIGINT NULL,
  patient_id BIGINT NULL,
  dentist_id BIGINT NULL,
  created_at DATETIME NULL,
  closed_at DATETIME NULL,
  title VARCHAR(255) NULL,
  last_message_at DATETIME NULL,
  status ENUM('active','closed') DEFAULT 'active',
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id),
  KEY idx_chat_sessions_clinic_id (clinic_id),
  KEY idx_chat_sessions_patient_id (patient_id),
  KEY idx_chat_sessions_dentist_id (dentist_id),
  KEY idx_chat_sessions_type_status (type, status),
  KEY idx_chat_sessions_doctor_ai_pinned (type, dentist_id, patient_id, clinic_id, status, is_pinned, last_message_at),
  CONSTRAINT fk_chat_sessions_clinic FOREIGN KEY (clinic_id) REFERENCES clinics(id) ON DELETE SET NULL,
  CONSTRAINT fk_chat_sessions_patient FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_chat_sessions_dentist FOREIGN KEY (dentist_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE messages (
  id BIGINT NOT NULL AUTO_INCREMENT,
  channel ENUM('patient_dentist','support') NULL,
  sender_id BIGINT NULL,
  receiver_id BIGINT NULL,
  body TEXT NULL,
  created_at DATETIME NULL,
  session_id BIGINT NOT NULL,
  type ENUM('text','image','ai_result','xray_upload','analysis_report','analysis_export','xray_recommendations','doctor_ai_analysis','support_welcome') DEFAULT 'text',
  PRIMARY KEY (id),
  KEY idx_messages_session_id (session_id),
  KEY idx_messages_sender_id (sender_id),
  KEY idx_messages_receiver_id (receiver_id),
  CONSTRAINT fk_messages_session FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_messages_receiver FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE message_reactions (
  id BIGINT NOT NULL AUTO_INCREMENT,
  message_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  reaction ENUM('like','dislike') NOT NULL,
  created_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_message_reactions_message_id (message_id),
  KEY idx_message_reactions_user_id (user_id),
  CONSTRAINT fk_message_reactions_message FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_message_reactions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE message_reports (
  id BIGINT NOT NULL AUTO_INCREMENT,
  message_id BIGINT NOT NULL,
  reported_by BIGINT NOT NULL,
  reason TEXT NULL,
  created_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_message_reports_message_id (message_id),
  KEY idx_message_reports_reported_by (reported_by),
  CONSTRAINT fk_message_reports_message FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_message_reports_reported_by FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE xrays (
  id BIGINT NOT NULL AUTO_INCREMENT,
  patient_id BIGINT NOT NULL,
  uploaded_by BIGINT NOT NULL,
  original_filename VARCHAR(255) NULL,
  storage_path VARCHAR(500) NULL,
  sha256 VARCHAR(64) NULL,
  created_at DATETIME NULL,
  session_id BIGINT NULL,
  file_size INT NULL,
  mime_type VARCHAR(50) NULL,
  PRIMARY KEY (id),
  KEY idx_xrays_patient_id (patient_id),
  KEY idx_xrays_uploaded_by (uploaded_by),
  KEY idx_xrays_session_id (session_id),
  CONSTRAINT fk_xrays_patient FOREIGN KEY (patient_id) REFERENCES users(id),
  CONSTRAINT fk_xrays_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users(id),
  CONSTRAINT fk_xrays_session FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ai_runs (
  id BIGINT NOT NULL AUTO_INCREMENT,
  xray_id BIGINT NULL,
  model_version VARCHAR(50) NULL,
  created_at DATETIME NULL,
  processed_image_path VARCHAR(500) NULL,
  status ENUM('pending','processing','completed','failed') NULL,
  processing_time_ms INT NULL,
  raw_output JSON NULL,
  PRIMARY KEY (id),
  KEY idx_ai_runs_xray_id (xray_id),
  CONSTRAINT fk_ai_runs_xray FOREIGN KEY (xray_id) REFERENCES xrays(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE detections (
  id BIGINT NOT NULL AUTO_INCREMENT,
  run_id BIGINT NULL,
  condition_name VARCHAR(60) NULL,
  confidence DECIMAL(5,4) NULL,
  PRIMARY KEY (id),
  KEY idx_detections_run_id (run_id),
  CONSTRAINT fk_detections_run FOREIGN KEY (run_id) REFERENCES ai_runs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE reports (
  id BIGINT NOT NULL AUTO_INCREMENT,
  xray_id BIGINT NULL,
  generated_by BIGINT NULL,
  report_text LONGTEXT NULL,
  PRIMARY KEY (id),
  KEY idx_reports_xray_id (xray_id),
  KEY idx_reports_generated_by (generated_by),
  CONSTRAINT fk_reports_xray FOREIGN KEY (xray_id) REFERENCES xrays(id) ON DELETE SET NULL,
  CONSTRAINT fk_reports_generated_by FOREIGN KEY (generated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE dentist_reviews (
  id BIGINT NOT NULL AUTO_INCREMENT,
  xray_id BIGINT NULL,
  dentist_id BIGINT NULL,
  notes TEXT NULL,
  status ENUM('pending','reviewed','rejected') DEFAULT 'pending',
  PRIMARY KEY (id),
  KEY idx_dentist_reviews_xray_id (xray_id),
  KEY idx_dentist_reviews_dentist_id (dentist_id),
  CONSTRAINT fk_dentist_reviews_xray FOREIGN KEY (xray_id) REFERENCES xrays(id) ON DELETE CASCADE,
  CONSTRAINT fk_dentist_reviews_dentist FOREIGN KEY (dentist_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE referrals (
  id BIGINT NOT NULL AUTO_INCREMENT,
  xray_id BIGINT NULL,
  from_dentist_id BIGINT NULL,
  to_specialist_email VARCHAR(190) NULL,
  note TEXT NULL,
  created_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_referrals_xray_id (xray_id),
  KEY idx_referrals_from_dentist_id (from_dentist_id),
  CONSTRAINT fk_referrals_xray FOREIGN KEY (xray_id) REFERENCES xrays(id) ON DELETE SET NULL,
  CONSTRAINT fk_referrals_from_dentist FOREIGN KEY (from_dentist_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE treatment_plans (
  id BIGINT NOT NULL AUTO_INCREMENT,
  patient_id BIGINT NULL,
  dentist_id BIGINT NULL,
  diagnosis_summary TEXT NULL,
  plan_text LONGTEXT NULL,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_treatment_plans_patient_id (patient_id),
  KEY idx_treatment_plans_dentist_id (dentist_id),
  CONSTRAINT fk_treatment_plans_patient FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_treatment_plans_dentist FOREIGN KEY (dentist_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE medications (
  id BIGINT NOT NULL AUTO_INCREMENT,
  treatment_plan_id BIGINT NULL,
  med_name VARCHAR(120) NULL,
  dosage VARCHAR(120) NULL,
  instructions TEXT NULL,
  PRIMARY KEY (id),
  KEY idx_medications_treatment_plan_id (treatment_plan_id),
  CONSTRAINT fk_medications_treatment_plan FOREIGN KEY (treatment_plan_id) REFERENCES treatment_plans(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE prescriptions (
  id BIGINT NOT NULL AUTO_INCREMENT,
  patient_id BIGINT NOT NULL,
  created_by BIGINT NOT NULL,
  source ENUM('doctor','patient','ai') NOT NULL,
  title VARCHAR(255) NULL,
  description TEXT NULL,
  status ENUM('pending','approved','rejected') NULL,
  reviewed_by BIGINT NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NULL,
  expires_at DATE NULL,
  version INT NULL,
  PRIMARY KEY (id),
  KEY idx_prescriptions_patient_id (patient_id),
  KEY idx_prescriptions_created_by (created_by),
  KEY idx_prescriptions_reviewed_by (reviewed_by),
  CONSTRAINT fk_prescriptions_patient FOREIGN KEY (patient_id) REFERENCES users(id),
  CONSTRAINT fk_prescriptions_created_by FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT fk_prescriptions_reviewed_by FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE medicines_master (
  id BIGINT NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  default_dosage VARCHAR(100) NULL,
  created_by_admin TINYINT(1) DEFAULT 1,
  created_at DATETIME NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE prescription_items (
  id BIGINT NOT NULL AUTO_INCREMENT,
  prescription_id BIGINT NOT NULL,
  medicine_id BIGINT NOT NULL,
  dosage VARCHAR(100) NULL,
  instructions TEXT NULL,
  PRIMARY KEY (id),
  KEY idx_prescription_items_prescription_id (prescription_id),
  KEY idx_prescription_items_medicine_id (medicine_id),
  CONSTRAINT fk_prescription_items_prescription FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE,
  CONSTRAINT fk_prescription_items_medicine FOREIGN KEY (medicine_id) REFERENCES medicines_master(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE medication_schedules (
  id BIGINT NOT NULL AUTO_INCREMENT,
  prescription_item_id BIGINT NOT NULL,
  start_date DATE NOT NULL,
  duration_days INT NOT NULL,
  days_of_week VARCHAR(255) NULL,
  color VARCHAR(20) NULL,
  PRIMARY KEY (id),
  KEY idx_medication_schedules_prescription_item_id (prescription_item_id),
  CONSTRAINT fk_medication_schedules_item FOREIGN KEY (prescription_item_id) REFERENCES prescription_items(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE medication_schedule_occurrence_overrides (
  id BIGINT NOT NULL AUTO_INCREMENT,
  schedule_id BIGINT NOT NULL,
  occurrence_date DATE NOT NULL,
  action ENUM('deleted','edited') NOT NULL,
  override_name VARCHAR(150) NULL,
  override_description TEXT NULL,
  override_color VARCHAR(20) NULL,
  created_at DATETIME NULL,
  updated_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_med_schedule_occurrence (schedule_id, occurrence_date),
  KEY idx_med_schedule_occurrence_date (occurrence_date),
  CONSTRAINT fk_med_schedule_occurrence_schedule FOREIGN KEY (schedule_id) REFERENCES medication_schedules(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE schedules (
  id BIGINT NOT NULL AUTO_INCREMENT,
  clinic_id BIGINT NULL,
  dentist_id BIGINT NULL,
  day_of_week ENUM('mon','tue','wed','thu','fri','sat','sun') NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  slot_duration INT NULL,
  break_duration INT NULL,
  break_start_time TIME NULL,
  break_end_time TIME NULL,
  created_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_schedules_clinic_id (clinic_id),
  KEY idx_schedules_dentist_id (dentist_id),
  CONSTRAINT fk_schedules_clinic FOREIGN KEY (clinic_id) REFERENCES clinics(id) ON DELETE SET NULL,
  CONSTRAINT fk_schedules_dentist FOREIGN KEY (dentist_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE time_slots (
  id BIGINT NOT NULL AUTO_INCREMENT,
  clinic_id BIGINT NULL,
  dentist_id BIGINT NULL,
  slot_date DATE NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  status ENUM('available','booked','blocked') NULL,
  patient_id BIGINT NULL,
  note VARCHAR(255) NULL,
  created_at DATETIME NULL,
  version INT NULL,
  type ENUM('appointment','break','unavailable') NULL,
  PRIMARY KEY (id),
  KEY idx_time_slots_clinic_id (clinic_id),
  KEY idx_time_slots_dentist_id (dentist_id),
  KEY idx_time_slots_patient_id (patient_id),
  KEY idx_time_slots_date_status (slot_date, status),
  CONSTRAINT fk_time_slots_clinic FOREIGN KEY (clinic_id) REFERENCES clinics(id) ON DELETE SET NULL,
  CONSTRAINT fk_time_slots_dentist FOREIGN KEY (dentist_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_time_slots_patient FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE appointments (
  id BIGINT NOT NULL AUTO_INCREMENT,
  slot_id BIGINT NULL,
  patient_id BIGINT NULL,
  dentist_id BIGINT NULL,
  status ENUM('confirmed','completed','cancelled') NULL,
  created_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_appointments_slot_id (slot_id),
  KEY idx_appointments_patient_id (patient_id),
  KEY idx_appointments_dentist_id (dentist_id),
  CONSTRAINT fk_appointments_slot FOREIGN KEY (slot_id) REFERENCES time_slots(id) ON DELETE SET NULL,
  CONSTRAINT fk_appointments_patient FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_appointments_dentist FOREIGN KEY (dentist_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notifications (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(255) NULL,
  body TEXT NULL,
  related_id BIGINT NULL,
  related_type VARCHAR(50) NULL,
  is_read TINYINT(1) DEFAULT 0,
  created_at DATETIME NULL,
  action_url VARCHAR(500) NULL,
  priority ENUM('low','medium','high') DEFAULT 'medium',
  PRIMARY KEY (id),
  KEY idx_notifications_user_id (user_id),
  KEY idx_notifications_type (type),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE activity_logs (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NULL,
  action VARCHAR(80) NULL,
  created_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_activity_logs_user_id (user_id),
  CONSTRAINT fk_activity_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ai_feedback (
  id BIGINT NOT NULL AUTO_INCREMENT,
  run_id BIGINT NULL,
  user_id BIGINT NULL,
  rating TINYINT NULL,
  PRIMARY KEY (id),
  KEY idx_ai_feedback_run_id (run_id),
  KEY idx_ai_feedback_user_id (user_id),
  CONSTRAINT fk_ai_feedback_run FOREIGN KEY (run_id) REFERENCES ai_runs(id) ON DELETE CASCADE,
  CONSTRAINT fk_ai_feedback_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE doctor_ai_analyses (
  id BIGINT NOT NULL AUTO_INCREMENT,
  doctor_id BIGINT NOT NULL,
  ai_run_id BIGINT NULL,
  original_filename VARCHAR(255) NULL,
  storage_path VARCHAR(500) NOT NULL,
  annotated_image_path VARCHAR(500) NULL,
  report_payload JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_doctor_ai_analyses_doctor_id (doctor_id),
  KEY idx_doctor_ai_analyses_ai_run_id (ai_run_id),
  CONSTRAINT fk_doctor_ai_analyses_doctor FOREIGN KEY (doctor_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_doctor_ai_analyses_ai_run FOREIGN KEY (ai_run_id) REFERENCES ai_runs(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE doctor_ai_feedback (
  id BIGINT NOT NULL AUTO_INCREMENT,
  doctor_id BIGINT NOT NULL,
  doctor_ai_analysis_id BIGINT NOT NULL,
  ai_run_id BIGINT NULL,
  feedback_text TEXT NOT NULL,
  rating TINYINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_doctor_ai_feedback_doctor_id (doctor_id),
  KEY idx_doctor_ai_feedback_analysis_id (doctor_ai_analysis_id),
  KEY idx_doctor_ai_feedback_ai_run_id (ai_run_id),
  CONSTRAINT fk_doctor_ai_feedback_doctor FOREIGN KEY (doctor_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_doctor_ai_feedback_analysis FOREIGN KEY (doctor_ai_analysis_id) REFERENCES doctor_ai_analyses(id) ON DELETE CASCADE,
  CONSTRAINT fk_doctor_ai_feedback_ai_run FOREIGN KEY (ai_run_id) REFERENCES ai_runs(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_privacy (
  user_id BIGINT NOT NULL,
  share_data_with_dentists TINYINT(1) NOT NULL DEFAULT 1,
  share_data_for_research TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_user_privacy_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tos_acceptance (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NULL,
  accepted TINYINT(1) NULL,
  accepted_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_tos_acceptance_user_id (user_id),
  CONSTRAINT fk_tos_acceptance_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO roles (id, name) VALUES
  (1, 'admin'),
  (2, 'dentist'),
  (3, 'patient')
ON DUPLICATE KEY UPDATE name = VALUES(name);
