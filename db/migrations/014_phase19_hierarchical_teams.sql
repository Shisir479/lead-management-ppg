-- ============================================================================
-- Phase 19 Migration: Hierarchical Sales Teams (Level 1 & Level 2 Ownership)
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS sales_teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  leader_id UUID REFERENCES users(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sales_teams_org ON sales_teams (organization_id, is_active);

CREATE TABLE IF NOT EXISTS sales_team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES sales_teams(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_sales_team_members_team ON sales_team_members (team_id);

ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES sales_teams(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_leads_team_id ON leads (team_id);

COMMIT;
