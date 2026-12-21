ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'PATIENT';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_users_role'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT chk_users_role CHECK (role IN ('PATIENT', 'DOCTOR'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS doctor_patients (
    doctor_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    patient_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (doctor_id, patient_id),
    CHECK (doctor_id <> patient_id)
);

CREATE INDEX IF NOT EXISTS idx_doctor_patients_doctor ON doctor_patients (doctor_id);
CREATE INDEX IF NOT EXISTS idx_doctor_patients_patient ON doctor_patients (patient_id);

CREATE TABLE IF NOT EXISTS reminder_logs (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reminder_date DATE NOT NULL,
    reading_count SMALLINT NOT NULL CHECK (reading_count BETWEEN 0 AND 3),
    message       TEXT NOT NULL,
    job_id        VARCHAR(128),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_reminder_logs_user_date UNIQUE (user_id, reminder_date)
);

CREATE INDEX IF NOT EXISTS idx_reminder_logs_user_date
  ON reminder_logs (user_id, reminder_date DESC);
