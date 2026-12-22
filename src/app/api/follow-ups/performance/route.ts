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
  const userFilter = canViewTeam ? '' : 'AND u.id = $2';
  const params = canViewTeam ? [user.active_org_id] : [user.active_org_id, user.id];

  const res = await query(
    `SELECT
       u.id,
       u.full_name,
       COUNT(DISTINCT l.id)::int AS assigned_leads,
       COUNT(DISTINCT l.id) FILTER (WHERE l.status = 'converted')::int AS converted_leads,
       COUNT(DISTINCT f.id) FILTER (WHERE f.status = 'completed')::int AS completed_followups,
       COUNT(DISTINCT f.id) FILTER (WHERE f.status = 'pending' AND f.due_at < NOW())::int AS overdue_followups,
       COALESCE(SUM(f.missed_count), 0)::int AS missed_followups,
       ROUND(
         COALESCE(
           AVG(EXTRACT(EPOCH FROM (f.completed_at - f.created_at)) / 3600)
           FILTER (WHERE f.status = 'completed' AND f.completed_at IS NOT NULL),
           0
         )::numeric,
         1
       ) AS avg_completion_hours
     FROM users u
     JOIN organization_members m ON m.user_id = u.id AND m.organization_id = $1
     LEFT JOIN leads l ON l.assigned_agent_id = u.id AND l.organization_id = $1
     LEFT JOIN follow_ups f ON f.assigned_agent_id = u.id AND f.organization_id = $1
     WHERE u.is_active = true ${userFilter}
     GROUP BY u.id, u.full_name
     ORDER BY assigned_leads DESC`,
    params
  );

  return NextResponse.json({ performance: res.rows });
}
