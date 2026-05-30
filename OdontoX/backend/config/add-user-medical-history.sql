SET @add_users_medical_conditions := (
  SELECT IF(
    (SELECT COUNT(*)
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE table_schema = DATABASE()
       AND table_name = 'users'
       AND column_name = 'medical_conditions') = 0,
    'ALTER TABLE users ADD COLUMN medical_conditions TEXT NULL AFTER date_of_birth',
    'SELECT 1'
  )
);
PREPARE add_users_medical_conditions_stmt FROM @add_users_medical_conditions;
EXECUTE add_users_medical_conditions_stmt;
DEALLOCATE PREPARE add_users_medical_conditions_stmt;

SET @add_users_current_medications := (
  SELECT IF(
    (SELECT COUNT(*)
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE table_schema = DATABASE()
       AND table_name = 'users'
       AND column_name = 'current_medications') = 0,
    'ALTER TABLE users ADD COLUMN current_medications TEXT NULL AFTER medical_conditions',
    'SELECT 1'
  )
);
PREPARE add_users_current_medications_stmt FROM @add_users_current_medications;
EXECUTE add_users_current_medications_stmt;
DEALLOCATE PREPARE add_users_current_medications_stmt;
