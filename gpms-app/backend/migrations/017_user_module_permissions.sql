-- Per-user module permissions so Super Admin can assign any combination of modules to any employee.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS use_custom_permissions BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS user_permissions (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  screen_code TEXT   NOT NULL REFERENCES screens(code) ON DELETE CASCADE,
  PRIMARY KEY (user_id, screen_code)
);

CREATE INDEX IF NOT EXISTS idx_user_permissions_user ON user_permissions (user_id);
