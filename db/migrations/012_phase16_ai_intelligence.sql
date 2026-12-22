-- ============================================================================
-- Phase 16 Migration: Predictive Conversion & AI Analysis History
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS lead_conversion_predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  probability INTEGER NOT NULL CHECK (probability >= 0 AND probability <= 100),
  confidence TEXT NOT NULL CHECK (confidence IN ('low', 'medium', 'high')),
  model_version TEXT NOT NULL DEFAULT 'heuristic-v1',
  factors JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lead_conv_pred_lead
  ON lead_conversion_predictions (lead_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_analysis_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  analysis_type TEXT NOT NULL,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  model_version TEXT NOT NULL DEFAULT 'heuristic-v1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_history_org_lead
  ON ai_analysis_history (organization_id, lead_id, created_at DESC);

COMMIT;
