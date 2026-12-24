-- ============================================================================
-- Phase 21 Migration: Lead Timeline & Received Time
-- ============================================================================

BEGIN;

ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS source_created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_contact_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_followup_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_leads_received_at
  ON leads (COALESCE(source_created_at, created_at) DESC);

COMMIT;
