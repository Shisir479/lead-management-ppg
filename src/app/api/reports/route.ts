import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { hasPermission } from '@/lib/permissions';
import { isValidUuid } from '@/lib/validation';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const canViewTeam =
    user.role === 'admin' || hasPermission(user.permissions, 'analytics.view_team');
  const canViewOwn = hasPermission(user.permissions, 'analytics.view_own');

  if (!canViewTeam && !canViewOwn) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const start = searchParams.get('start');
  const end = searchParams.get('end');
  const source = searchParams.get('source');
  const employeeId = searchParams.get('employee_id');

  const leadConds: string[] = ['l.organization_id = $1'];
  const leadParams: unknown[] = [user.active_org_id];

  if (!canViewTeam) {
    leadParams.push(user.id);
    leadConds.push(`l.assigned_agent_id = $${leadParams.length}`);
  } else if (employeeId && isValidUuid(employeeId)) {
    leadParams.push(employeeId);
    leadConds.push(`l.assigned_agent_id = $${leadParams.length}`);
  }

  if (source && source !== 'all') {
    leadParams.push(source);
    leadConds.push(`l.source = $${leadParams.length}`);
  }
  if (start && !Number.isNaN(Date.parse(start))) {
    leadParams.push(new Date(start).toISOString());
    leadConds.push(`l.created_at >= $${leadParams.length}`);
  }
  if (end && !Number.isNaN(Date.parse(end))) {
    leadParams.push(new Date(end).toISOString());
    leadConds.push(`l.created_at <= $${leadParams.length}`);
  }

  const leadWhere = `WHERE ${leadConds.join(' AND ')}`;

  const [
    leadSummaryRes,
    leadBySourceRes,
    employeePerfRes,
    followUpSummaryRes,
    realEstateRes,
    ecommerceRes,
    auditRes,
  ] = await Promise.all([
    query(
      `SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE l.status = 'new')::int AS new_count,
        COUNT(*) FILTER (WHERE l.status = 'contacted')::int AS contacted_count,
        COUNT(*) FILTER (WHERE l.status = 'interested')::int AS interested_count,
        COUNT(*) FILTER (WHERE l.status = 'converted')::int AS converted_count,
        COUNT(*) FILTER (WHERE l.status = 'lost')::int AS lost_count
       FROM leads l ${leadWhere}`,
      leadParams
    ),
    query(
      `SELECT l.source,
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE l.status = 'converted')::int AS converted
       FROM leads l ${leadWhere}
       GROUP BY l.source ORDER BY total DESC`,
      leadParams
    ),
    canViewTeam
      ? query(
          `SELECT u.id, u.full_name,
            COUNT(l.id)::int AS assigned_leads,
            COUNT(l.id) FILTER (WHERE l.status = 'converted')::int AS converted_leads
           FROM users u
           JOIN organization_members m ON m.user_id = u.id AND m.organization_id = $1
           LEFT JOIN leads l ON l.assigned_agent_id = u.id AND l.organization_id = $1
           GROUP BY u.id, u.full_name ORDER BY assigned_leads DESC`,
          [user.active_org_id]
        )
      : Promise.resolve({ rows: [] }),
    query(
      `SELECT
        COUNT(*) FILTER (WHERE f.is_completed = true)::int AS completed,
        COUNT(*) FILTER (WHERE f.is_completed = false AND f.due_at >= NOW())::int AS pending,
        COUNT(*) FILTER (WHERE f.is_completed = false AND f.due_at < NOW())::int AS overdue
       FROM follow_ups f
       WHERE f.organization_id = $1`,
      [user.active_org_id]
    ),
    query(
      `SELECT pr.name AS project_name,
        COUNT(p.id)::int AS total_plots,
        COUNT(p.id) FILTER (WHERE p.status = 'available')::int AS available_plots,
        COUNT(p.id) FILTER (WHERE p.status = 'reserved')::int AS reserved_plots,
        COUNT(p.id) FILTER (WHERE p.status = 'sold')::int AS sold_plots,
        COALESCE(SUM(p.price) FILTER (WHERE p.status = 'sold'), 0)::numeric AS sold_value
       FROM real_estate_projects pr
       LEFT JOIN real_estate_plots p ON p.project_id = pr.id
       WHERE pr.organization_id = $1
       GROUP BY pr.id, pr.name ORDER BY pr.name ASC`,
      [user.active_org_id]
    ),
    query(
      `SELECT
        COUNT(*)::int AS total_orders,
        COUNT(*) FILTER (WHERE payment_status = 'paid')::int AS paid_orders,
        COUNT(*) FILTER (WHERE shipping_status = 'cancelled')::int AS cancelled_orders,
        COALESCE(SUM(total_amount), 0)::numeric AS total_revenue,
        COALESCE(SUM(total_amount) FILTER (WHERE payment_status = 'paid'), 0)::numeric AS collected_revenue
       FROM ecommerce_orders WHERE organization_id = $1`,
      [user.active_org_id]
    ),
    canViewTeam
      ? query(
          `SELECT action, target_user_id, actor_user_id, created_at
           FROM permission_audit_logs
           WHERE organization_id = $1
           ORDER BY created_at DESC LIMIT 20`,
          [user.active_org_id]
        )
      : Promise.resolve({ rows: [] }),
  ]);

  return NextResponse.json({
    leadSummary: leadSummaryRes.rows[0],
    leadBySource: leadBySourceRes.rows,
    employeePerformance: employeePerfRes.rows,
    followUpSummary: followUpSummaryRes.rows[0],
    realEstate: realEstateRes.rows,
    ecommerce: ecommerceRes.rows[0],
    auditLogs: auditRes.rows,
  });
}
