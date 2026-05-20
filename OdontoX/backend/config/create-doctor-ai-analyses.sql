CREATE TABLE IF NOT EXISTS doctor_ai_analyses (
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

