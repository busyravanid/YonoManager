-- Admin-managed login accounts and per-bank/per-app usage.
-- Better Auth admin plugin schema (v1.6).
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS banned boolean NOT NULL DEFAULT false;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "banReason" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "banExpires" timestamptz;
ALTER TABLE "session" ADD COLUMN IF NOT EXISTS "impersonatedBy" text;

-- A human-friendly login ID is distinct from Better Auth's internal user ID.
ALTER TABLE participants ADD COLUMN IF NOT EXISTS login_id text;
CREATE UNIQUE INDEX IF NOT EXISTS participants_login_id_unique
  ON participants (login_id) WHERE login_id IS NOT NULL;

-- Usage belongs to a particular bank account and app, not merely to a person.
CREATE TABLE IF NOT EXISTS bank_app_usage (
  id text PRIMARY KEY,
  bank_id text NOT NULL REFERENCES bank_accounts (id) ON DELETE CASCADE,
  app_id text NOT NULL REFERENCES yono_apps (id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('not_used', 'used', 'pending', 'not_eligible')),
  used_on date,
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bank_id, app_id)
);
CREATE INDEX IF NOT EXISTS bank_app_usage_app_idx ON bank_app_usage (app_id);
CREATE INDEX IF NOT EXISTS bank_app_usage_bank_idx ON bank_app_usage (bank_id);
