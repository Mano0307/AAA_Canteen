-- Team 2 authentication hardening
-- Applied only after existing register-number, employee-ID and email conflicts were inspected.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password_changed_at timestamptz;

CREATE TABLE IF NOT EXISTS auth_sessions (
  jti text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_sessions_user_active_idx
  ON auth_sessions(user_id, revoked_at, expires_at);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_normalized_uq
  ON users(lower(btrim(email)));

CREATE UNIQUE INDEX IF NOT EXISTS users_register_number_college_uq
  ON users(college_id, lower(btrim(register_number)))
  WHERE register_number IS NOT NULL AND btrim(register_number) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS users_employee_id_college_uq
  ON users(college_id, lower(btrim(employee_id)))
  WHERE employee_id IS NOT NULL AND btrim(employee_id) <> '';
