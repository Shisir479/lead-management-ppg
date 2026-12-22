import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { explainLeadScore, recommendBestAgent } from '@/lib/ai-engine';
import { hasPermission } from '@/lib/permissions';
import type { Lead } from '@/types/crm';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const canViewTeam =
    user.role === 'admin' || hasPermission(user.permissions, 'analytics.view_team');

  const [leadsRes, assignmentRec, forecastRes] = await Promise.all([
    query<Lead>(
      canViewTeam
        ? `SELECT * FROM leads WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 20`
        : `SELECT * FROM leads WHERE organization_id = $1 AND assigned_agent_id = $2 ORDER BY created_at DESC LIMIT 20`,
      canViewTeam ? [user.active_org_id] : [user.active_org_id, user.id]
    ),
    canViewTeam
      ? recommendBestAgent(user.active_org_id)
      : Promise.resolve({ recommendedAgent: null, workload: [] }),
    query<{ total: number; converted: number }>(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'converted')::int AS converted
       FROM leads WHERE organization_id = $1`,
      [user.active_org_id]
    ),
  ]);

  const scoredLeads = leadsRes.rows.map((l) => ({
    id: l.id,
    name: l.name,
    status: l.status,
    source: l.source,
    ...explainLeadScore(l),
  }));

  const total = forecastRes.rows[0]?.total || 0;
  const converted = forecastRes.rows[0]?.converted || 0;
  const rate = total > 0 ? Math.round((converted / total) * 100) : 0;

  return NextResponse.json({
    scoredLeads,
    assignment: assignmentRec,
    forecast: {
      historicalConversionRate: rate,
      projectedNextMonthConversions: Math.round(total * (rate / 100)),
      note: 'Estimate based on historical organization conversion rate; not guaranteed.',
    },
  });
}
