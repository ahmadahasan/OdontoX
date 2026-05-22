CREATE TABLE IF NOT EXISTS medication_schedule_occurrence_overrides (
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
  CONSTRAINT fk_med_schedule_occurrence_schedule
    FOREIGN KEY (schedule_id) REFERENCES medication_schedules(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
