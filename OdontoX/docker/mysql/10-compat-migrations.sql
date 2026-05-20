USE odontox;

SOURCE /docker-entrypoint-initdb.d/config/create-appointment-booking-otps.sql;
SOURCE /docker-entrypoint-initdb.d/config/create-customer-care-feedback.sql;
SOURCE /docker-entrypoint-initdb.d/config/create-doctor-ai-analyses.sql;
SOURCE /docker-entrypoint-initdb.d/config/create-doctor-ai-feedback.sql;
SOURCE /docker-entrypoint-initdb.d/config/create-password-reset-otps.sql;
