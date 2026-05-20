ALTER TABLE appointment_booking_otps
  ADD COLUMN delivery_channel VARCHAR(20) NOT NULL DEFAULT 'email' AFTER purpose,
  ADD COLUMN delivery_address VARCHAR(190) NULL AFTER delivery_channel,
  MODIFY COLUMN phone VARCHAR(20) NULL;

UPDATE appointment_booking_otps
SET delivery_address = COALESCE(delivery_address, phone)
WHERE delivery_address IS NULL;

ALTER TABLE appointment_booking_otps
  MODIFY COLUMN delivery_address VARCHAR(190) NOT NULL;
