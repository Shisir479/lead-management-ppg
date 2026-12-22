-- ============================================================================
-- Phase 15 Gap Closure Migration: User Reminder Preferences
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  reminder_minutes_before INTEGER NOT NULL DEFAULT 30 CHECK (reminder_minutes_before >= 0),
  timezone TEXT NOT NULL DEFAULT 'Asia/Dhaka',
  email_enabled BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
