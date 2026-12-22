-- ============================================================================
-- Phase 5.1 Migration: Multi-Tenant Organizations & Strict Tenant Isolation
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  business_type TEXT NOT NULL DEFAULT 'real_estate'
    CHECK (business_type IN ('real_estate', 'ecommerce', 'general_sales')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role user_role NOT NULL DEFAULT 'agent',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members (user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org ON organization_members (organization_id);

-- 1. Ensure Default Organization exists
INSERT INTO organizations (name, slug, business_type)
VALUES ('Default Organization', 'default-org', 'real_estate')
ON CONFLICT (slug) DO NOTHING;

-- 2. Add organization_id to leads and follow_ups
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE follow_ups
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;

-- 3. Backfill existing records to Default Organization
DO $$
DECLARE
  default_org_id UUID;
BEGIN
  SELECT id INTO default_org_id FROM organizations WHERE slug = 'default-org' LIMIT 1;

  UPDATE leads SET organization_id = default_org_id WHERE organization_id IS NULL;
  UPDATE follow_ups SET organization_id = default_org_id WHERE organization_id IS NULL;

  INSERT INTO organization_members (organization_id, user_id, role)
  SELECT default_org_id, id, role FROM users
  ON CONFLICT (organization_id, user_id) DO NOTHING;
END $$;

-- 4. Enforce NOT NULL now that all existing records are backfilled
ALTER TABLE leads ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE follow_ups ALTER COLUMN organization_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_leads_org_id ON leads (organization_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_org_id ON follow_ups (organization_id);

COMMIT;
