CREATE TABLE IF NOT EXISTS doctor_ai_feedback (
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
