-- Drop redundant secondary indexes already covered by existing primary key / unique B-tree indexes:
-- 1. doctor_patients_pkey (doctor_id, patient_id) covers lookups by doctor_id via leftmost prefix.
-- 2. uq_reminder_logs_user_date (user_id, reminder_date) supports backward index scans for ORDER BY reminder_date DESC.
DROP INDEX IF EXISTS idx_doctor_patients_doctor;
DROP INDEX IF EXISTS idx_reminder_logs_user_date;
