import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';
import { checkRateLimit } from '@/lib/rate-limit';
import { explainLeadScore } from '@/lib/ai-engine';
import { generateLeadInsights } from '@/lib/ai-insights';
import type { Lead } from '@/types/crm';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = checkRateLimit(`ai-analyze:${user.id}`, 20, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'AI rate limit exceeded.' }, { status: 429 });
  }

  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid lead ID.' }, { status: 400 });
  }

  const leadRes = await query<Lead & { lead_score?: number }>(
    `SELECT * FROM leads WHERE id = $1 AND organization_id = $2`,
    [id, user.active_org_id]
  );
  const lead = leadRes.rows[0];
  if (!lead) {
    return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
  }
  if (user.role === 'agent' && lead.assigned_agent_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const scoreInfo = explainLeadScore(lead);
  const advisory = generateLeadInsights(lead);
  const modelVersion = process.env.AI_API_KEY ? 'configured-provider-v1' : 'heuristic-v1';

  await Promise.all([
    query(
      `INSERT INTO lead_conversion_predictions
         (organization_id, lead_id, probability, confidence, model_version, factors)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        user.active_org_id,
        lead.id,
        scoreInfo.conversionProbability,
        scoreInfo.confidence,
        modelVersion,
        JSON.stringify(scoreInfo.factors),
      ]
    ),
    query(
      `INSERT INTO ai_analysis_history
         (organization_id, lead_id, actor_id, analysis_type, summary, model_version)
       VALUES ($1, $2, $3, 'full_lead_intelligence', $4::jsonb, $5)`,
      [
        user.active_org_id,
        lead.id,
        user.id,
        JSON.stringify({ ...advisory, score: scoreInfo.score, category: scoreInfo.category }),
        modelVersion,
      ]
    ),
  ]);

  return NextResponse.json({
    prediction: {
      probability: scoreInfo.conversionProbability,
      confidence: scoreInfo.confidence,
      model_version: modelVersion,
      factors: scoreInfo.factors,
    },
    insights: advisory,
    generated_at: new Date().toISOString(),
  });
}
