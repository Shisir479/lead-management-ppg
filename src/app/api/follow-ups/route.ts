import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getPool, query } from '@/lib/db';
import { hasPermission } from '@/lib/permissions';
import { isValidUuid } from '@/lib/validation';
import { runWorkflowsForEvent } from '@/lib/workflow-engine';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const canViewAll =
    user.role === 'admin' || hasPermission(user.permissions, 'followups.view_all');
  const canViewAssigned = hasPermission(user.permissions, 'followups.view_assigned');
  if (!canViewAll && !canViewAssigned) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const filter = searchParams.get('filter') || 'all';
  const priority = searchParams.get('priority') || 'all';

  const conds: string[] = ['f.organization_id = $1'];
  const params: unknown[] = [user.active_org_id];

  if (!canViewAll) {
    params.push(user.id);
    conds.push(`f.assigned_agent_id = $${params.length}`);
  }

  if (priority !== 'all') {
    params.push(priority);
    conds.push(`f.priority = $${params.length}`);
  }

  if (filter === 'today') {
    conds.push(`f.status = 'pending' AND f.due_at::date = CURRENT_DATE`);
  } else if (filter === 'upcoming') {
    conds.push(`f.status = 'pending' AND f.due_at >= NOW()`);
  } else if (filter === 'overdue') {
    conds.push(`f.status = 'pending' AND f.due_at < NOW()`);
  } else if (filter === 'completed') {
    conds.push(`f.status = 'completed'`);
  }

  const baseWhere = canViewAll
    ? 'WHERE f.organization_id = $1'
    : 'WHERE f.organization_id = $1 AND f.assigned_agent_id = $2';
  const baseParams = canViewAll ? [user.active_org_id] : [user.active_org_id, user.id];

  const [listRes, statsRes] = await Promise.all([
    query(
      `SELECT f.*, l.name AS lead_name, u.full_name AS assigned_agent_name
       FROM follow_ups f
       JOIN leads l ON l.id = f.lead_id
       LEFT JOIN users u ON u.id = f.assigned_agent_id
       WHERE ${conds.join(' AND ')}
       ORDER BY f.due_at ASC
       LIMIT 100`,
      params
    ),
    query<{
      today: number;
      upcoming: number;
      overdue: number;
      completed: number;
      total: number;
    }>(
      `SELECT
        COUNT(*) FILTER (WHERE f.status = 'pending' AND f.due_at::date = CURRENT_DATE)::int AS today,
        COUNT(*) FILTER (WHERE f.status = 'pending' AND f.due_at >= NOW())::int AS upcoming,
        COUNT(*) FILTER (WHERE f.status = 'pending' AND f.due_at < NOW())::int AS overdue,
        COUNT(*) FILTER (WHERE f.status = 'completed')::int AS completed,
        COUNT(*)::int AS total
       FROM follow_ups f ${baseWhere}`,
      baseParams
    ),
  ]);

  const stats = statsRes.rows[0] || { today: 0, upcoming: 0, overdue: 0, completed: 0, total: 0 };
  const completionRate = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

  return NextResponse.json({
    followUps: listRes.rows,
    stats: { ...stats, completionRate },
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin' && !hasPermission(user.permissions, 'followups.create')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  if (!isValidUuid(body.lead_id)) {
    return NextResponse.json({ error: 'Valid lead_id is required.' }, { status: 400 });
  }
  const title = String(body.title || '').trim();
  const dueAt = new Date(String(body.due_at || ''));
  if (!title || Number.isNaN(dueAt.getTime())) {
    return NextResponse.json({ error: 'Valid title and due_at are required.' }, { status: 400 });
  }

  const priority = ['low', 'medium', 'high', 'urgent'].includes(body.priority)
    ? body.priority
    : 'medium';
  const followupType = String(body.followup_type || 'phone_call');
  const assignedTo =
    user.role !== 'agent' && isValidUuid(body.assigned_agent_id)
      ? body.assigned_agent_id
      : user.id;

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const ins = await client.query<{ id: string }>(
      `INSERT INTO follow_ups (
        organization_id, lead_id, assigned_agent_id, title, description,
        due_at, priority, followup_type, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
      RETURNING *`,
      [
        user.active_org_id,
        body.lead_id,
        assignedTo,
        title,
        body.description || null,
        dueAt.toISOString(),
        priority,
        followupType,
      ]
    );
    const fu = ins.rows[0];

    await client.query(
      `INSERT INTO followup_history (organization_id, follow_up_id, actor_id, action, details)
       VALUES ($1, $2, $3, 'created', $4)`,
      [user.active_org_id, fu.id, user.id, `Scheduled (${priority}, ${followupType})`]
    );
    await client.query('COMMIT');

    await runWorkflowsForEvent({
      organizationId: user.active_org_id,
      trigger: 'followup.created',
      entityId: fu.id,
      payload: { priority, followup_type: followupType, title },
    });

    return NextResponse.json({ followUp: fu }, { status: 201 });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create follow-up error:', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin' && !hasPermission(user.permissions, 'followups.edit')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  if (!isValidUuid(body.id)) {
    return NextResponse.json({ error: 'Valid follow-up id is required.' }, { status: 400 });
  }

  const existingRes = await query<{ id: string; assigned_agent_id: string | null }>(
    `SELECT id, assigned_agent_id FROM follow_ups WHERE id = $1 AND organization_id = $2`,
    [body.id, user.active_org_id]
  );
  const existing = existingRes.rows[0];
  if (!existing) {
    return NextResponse.json({ error: 'Follow-up not found.' }, { status: 404 });
  }
  if (user.role === 'agent' && existing.assigned_agent_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const nextStatus = body.status;
  if (nextStatus && !['pending', 'completed', 'cancelled', 'rescheduled'].includes(nextStatus)) {
    return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
  }

  const updated = await query(
    `UPDATE follow_ups SET
       status = COALESCE($1, status),
       is_completed = CASE WHEN $1 = 'completed' THEN true ELSE is_completed END,
       completed_at = CASE WHEN $1 = 'completed' THEN NOW() ELSE completed_at END,
       due_at = COALESCE($2, due_at),
       cancel_reason = COALESCE($3, cancel_reason),
       updated_at = NOW()
     WHERE id = $4 AND organization_id = $5
     RETURNING *`,
    [
      nextStatus || null,
      body.due_at ? new Date(body.due_at).toISOString() : null,
      body.cancel_reason || null,
      body.id,
      user.active_org_id,
    ]
  );

  await query(
    `INSERT INTO followup_history (organization_id, follow_up_id, actor_id, action, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      user.active_org_id,
      body.id,
      user.id,
      nextStatus || 'updated',
      body.cancel_reason || (body.due_at ? `Rescheduled to ${body.due_at}` : 'Updated'),
    ]
  );

  return NextResponse.json({ followUp: updated.rows[0] });
}
