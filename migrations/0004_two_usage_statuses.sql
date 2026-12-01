-- Usage tracking is intentionally limited to two states.
-- Convert any legacy states before tightening both legacy and per-bank constraints.
ALTER TABLE app_usage DROP CONSTRAINT IF EXISTS app_usage_status_check;
ALTER TABLE bank_app_usage DROP CONSTRAINT IF EXISTS bank_app_usage_status_check;

UPDATE app_usage SET status = 'not_used' WHERE status IN ('pending', 'not_eligible');
UPDATE bank_app_usage SET status = 'not_used' WHERE status IN ('pending', 'not_eligible');

ALTER TABLE app_usage
  ADD CONSTRAINT app_usage_status_check CHECK (status IN ('not_used', 'used'));
ALTER TABLE bank_app_usage
  ADD CONSTRAINT bank_app_usage_status_check CHECK (status IN ('not_used', 'used'));
