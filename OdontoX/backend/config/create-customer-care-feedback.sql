CREATE TABLE IF NOT EXISTS customer_care_feedback (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_message TEXT NOT NULL,
  bot_reply TEXT NOT NULL,
  source ENUM('customer_care') NOT NULL DEFAULT 'customer_care',
  page_context VARCHAR(500) NULL,
  language VARCHAR(10) NULL,
  feedback_reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL,
  KEY idx_customer_care_feedback_created_at (created_at),
  KEY idx_customer_care_feedback_source (source)
);
