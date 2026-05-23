SET @add_schedule_break_start_time := (
  SELECT IF(
    (SELECT COUNT(*)
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE table_schema = DATABASE()
       AND table_name = 'schedules'
       AND column_name = 'break_start_time') = 0,
    'ALTER TABLE schedules ADD COLUMN break_start_time TIME NULL AFTER break_duration',
    'SELECT 1'
  )
);
PREPARE add_schedule_break_start_time_stmt FROM @add_schedule_break_start_time;
EXECUTE add_schedule_break_start_time_stmt;
DEALLOCATE PREPARE add_schedule_break_start_time_stmt;

SET @add_schedule_break_end_time := (
  SELECT IF(
    (SELECT COUNT(*)
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE table_schema = DATABASE()
       AND table_name = 'schedules'
       AND column_name = 'break_end_time') = 0,
    'ALTER TABLE schedules ADD COLUMN break_end_time TIME NULL AFTER break_start_time',
    'SELECT 1'
  )
);
PREPARE add_schedule_break_end_time_stmt FROM @add_schedule_break_end_time;
EXECUTE add_schedule_break_end_time_stmt;
DEALLOCATE PREPARE add_schedule_break_end_time_stmt;
