-- Environment profiles (dev / staging / prod targets per user)
CREATE TABLE IF NOT EXISTS env_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  base_url text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_env_profiles_user_id ON env_profiles (user_id);

-- False-positive suppressions (scoped per user, keyed by finding fingerprint)
CREATE TABLE IF NOT EXISTS finding_suppressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  fingerprint text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, fingerprint)
);
CREATE INDEX IF NOT EXISTS idx_finding_suppressions_user_id ON finding_suppressions (user_id);

-- Shareable read-only report links
ALTER TABLE reports ADD COLUMN IF NOT EXISTS share_token uuid;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS share_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS share_expires_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_share_token ON reports (share_token) WHERE share_token IS NOT NULL;

-- Webhook / notification settings per user
CREATE TABLE IF NOT EXISTS user_notification_settings (
  user_id uuid PRIMARY KEY,
  webhook_url text,
  slack_webhook_url text,
  notify_email text,
  notify_on_scan_complete boolean NOT NULL DEFAULT true,
  notify_on_gate_failure boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Track environment on scans (optional metadata)
ALTER TABLE report_index ADD COLUMN IF NOT EXISTS env_profile_id uuid REFERENCES env_profiles (id) ON DELETE SET NULL;
ALTER TABLE report_index ADD COLUMN IF NOT EXISTS env_profile_name text;
