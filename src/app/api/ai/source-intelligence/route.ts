import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { hasPermission } from '@/lib/permissions';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const canViewTeam =
    user.role === 'admin' || hasPermission(user.permissions, 'analytics.view_team');
  const whereAgent = canViewTeam ? '' : 'AND l.assigned_agent_id = $2';
  const params = canViewTeam ? [user.active_org_id] : [user.active_org_id, user.id];

  const res = await query(
    `SELECT
       l.source,
       COUNT(*)::int AS total_leads,
       COUNT(*) FILTER (WHERE l.status = 'converted')::int AS converted_leads,
       ROUND(AVG(l.lead_score)::numeric, 1) AS avg_lead_score
     FROM leads l
     WHERE l.organization_id = $1 ${whereAgent}
     GROUP BY l.source
     ORDER BY total_leads DESC`,
    params
  );

  return NextResponse.json({ sources: res.rows });
}
