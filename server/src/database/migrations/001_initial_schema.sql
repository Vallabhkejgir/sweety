CREATE TABLE IF NOT EXISTS users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name          VARCHAR(100) NOT NULL CHECK (char_length(trim(name)) >= 1),
    email         VARCHAR(255) NOT NULL UNIQUE CHECK (email = lower(trim(email))),
    password_hash VARCHAR(255) NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS readings (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reading_date  DATE NOT NULL,
    time_slot     VARCHAR(20) NOT NULL CHECK (
                      time_slot IN (
                          'MORNING_FASTING',
                          'AFTER_BREAKFAST',
                          'AFTER_LUNCH',
                          'AFTER_DINNER'
                      )
                  ),
    glucose_value SMALLINT NOT NULL CHECK (glucose_value BETWEEN 40 AND 600),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_readings_user_date_slot UNIQUE (user_id, reading_date, time_slot)
);

CREATE TABLE IF NOT EXISTS session (
    sid    VARCHAR NOT NULL PRIMARY KEY,
    sess   JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_session_expire ON session (expire);
