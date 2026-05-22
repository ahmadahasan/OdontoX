SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'clinics' AND column_name = 'address_label') = 0,
  'ALTER TABLE clinics ADD COLUMN address_label VARCHAR(255) NULL AFTER instagram_url',
  'SELECT 1'
);
PREPARE ddl_statement FROM @ddl;
EXECUTE ddl_statement;
DEALLOCATE PREPARE ddl_statement;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'clinics' AND column_name = 'latitude') = 0,
  'ALTER TABLE clinics ADD COLUMN latitude DECIMAL(10, 7) NULL AFTER address_label',
  'SELECT 1'
);
PREPARE ddl_statement FROM @ddl;
EXECUTE ddl_statement;
DEALLOCATE PREPARE ddl_statement;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'clinics' AND column_name = 'longitude') = 0,
  'ALTER TABLE clinics ADD COLUMN longitude DECIMAL(10, 7) NULL AFTER latitude',
  'SELECT 1'
);
PREPARE ddl_statement FROM @ddl;
EXECUTE ddl_statement;
DEALLOCATE PREPARE ddl_statement;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'clinics' AND column_name = 'google_place_id') = 0,
  'ALTER TABLE clinics ADD COLUMN google_place_id VARCHAR(255) NULL AFTER longitude',
  'SELECT 1'
);
PREPARE ddl_statement FROM @ddl;
EXECUTE ddl_statement;
DEALLOCATE PREPARE ddl_statement;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'dentists' AND column_name = 'address_label') = 0,
  'ALTER TABLE dentists ADD COLUMN address_label VARCHAR(255) NULL AFTER instagram_url',
  'SELECT 1'
);
PREPARE ddl_statement FROM @ddl;
EXECUTE ddl_statement;
DEALLOCATE PREPARE ddl_statement;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'dentists' AND column_name = 'latitude') = 0,
  'ALTER TABLE dentists ADD COLUMN latitude DECIMAL(10, 7) NULL AFTER address_label',
  'SELECT 1'
);
PREPARE ddl_statement FROM @ddl;
EXECUTE ddl_statement;
DEALLOCATE PREPARE ddl_statement;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'dentists' AND column_name = 'longitude') = 0,
  'ALTER TABLE dentists ADD COLUMN longitude DECIMAL(10, 7) NULL AFTER latitude',
  'SELECT 1'
);
PREPARE ddl_statement FROM @ddl;
EXECUTE ddl_statement;
DEALLOCATE PREPARE ddl_statement;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'dentists' AND column_name = 'google_place_id') = 0,
  'ALTER TABLE dentists ADD COLUMN google_place_id VARCHAR(255) NULL AFTER longitude',
  'SELECT 1'
);
PREPARE ddl_statement FROM @ddl;
EXECUTE ddl_statement;
DEALLOCATE PREPARE ddl_statement;
