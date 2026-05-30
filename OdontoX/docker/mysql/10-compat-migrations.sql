USE odontox;

SOURCE /docker-entrypoint-initdb.d/config/create-appointment-booking-otps.sql;
SOURCE /docker-entrypoint-initdb.d/config/create-customer-care-feedback.sql;
SOURCE /docker-entrypoint-initdb.d/config/create-doctor-ai-analyses.sql;
SOURCE /docker-entrypoint-initdb.d/config/create-doctor-ai-feedback.sql;
SOURCE /docker-entrypoint-initdb.d/config/create-password-reset-otps.sql;
SOURCE /docker-entrypoint-initdb.d/config/alter-medication-schedules-days-of-week.sql;
SOURCE /docker-entrypoint-initdb.d/config/create-medication-schedule-occurrence-overrides.sql;
SOURCE /docker-entrypoint-initdb.d/config/create-doctor-clinic-ratings.sql;
SOURCE /docker-entrypoint-initdb.d/config/add-dentist-clinic-location.sql;
SOURCE /docker-entrypoint-initdb.d/config/alter-messages-type-enum.sql;
SOURCE /docker-entrypoint-initdb.d/config/add-schedule-break-window.sql;
SOURCE /docker-entrypoint-initdb.d/config/add-user-medical-history.sql;
