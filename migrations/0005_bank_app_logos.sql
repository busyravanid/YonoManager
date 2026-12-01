-- Logos shown on each bank account are independent from app usage status.
CREATE TABLE IF NOT EXISTS bank_app_logos (
  bank_id text NOT NULL REFERENCES bank_accounts (id) ON DELETE CASCADE,
  app_id text NOT NULL REFERENCES yono_apps (id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bank_id, app_id)
);
CREATE INDEX IF NOT EXISTS bank_app_logos_app_idx ON bank_app_logos (app_id);
