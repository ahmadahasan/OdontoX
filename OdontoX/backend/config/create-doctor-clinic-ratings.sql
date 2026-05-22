CREATE TABLE IF NOT EXISTS doctor_ratings (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  patient_id BIGINT NOT NULL,
  dentist_id BIGINT NOT NULL,
  rating TINYINT NOT NULL,
  comment TEXT NULL,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_doctor_ratings_patient_dentist (patient_id, dentist_id),
  INDEX idx_doctor_ratings_dentist_id (dentist_id),
  INDEX idx_doctor_ratings_patient_id (patient_id),
  CONSTRAINT fk_doctor_ratings_patient FOREIGN KEY (patient_id) REFERENCES users(id),
  CONSTRAINT fk_doctor_ratings_dentist FOREIGN KEY (dentist_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS clinic_ratings (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  patient_id BIGINT NOT NULL,
  clinic_id BIGINT NOT NULL,
  rating TINYINT NOT NULL,
  comment TEXT NULL,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_clinic_ratings_patient_clinic (patient_id, clinic_id),
  INDEX idx_clinic_ratings_clinic_id (clinic_id),
  INDEX idx_clinic_ratings_patient_id (patient_id),
  CONSTRAINT fk_clinic_ratings_patient FOREIGN KEY (patient_id) REFERENCES users(id),
  CONSTRAINT fk_clinic_ratings_clinic FOREIGN KEY (clinic_id) REFERENCES clinics(id)
);
