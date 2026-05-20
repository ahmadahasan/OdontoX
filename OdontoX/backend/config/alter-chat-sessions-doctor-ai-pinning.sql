ALTER TABLE chat_sessions
  ADD COLUMN is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD KEY idx_chat_sessions_doctor_ai_pinned (
    type,
    dentist_id,
    patient_id,
    clinic_id,
    status,
    is_pinned,
    last_message_at
  );
