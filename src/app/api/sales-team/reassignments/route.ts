import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getPool, query } from '@/lib/db';
import { hasPermission } from '@/lib/permissions';
import { isValidUuid } from '@/lib/validation';
import { createAndEmitNotification } from '@/lib/realtime';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role === 'agent' && !hasPermission(user.permissions, 'leads.assign')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const [rejectionsRes, historyRes] = await Promise.all([
    query(
      `SELECT r.*, l.name AS lead_name, u.full_name AS rejected_by_name
       FROM lead_rejections r
       JOIN leads l ON l.id = r.lead_id
       LEFT JOIN users u ON u.id = r.rejected_by
       WHERE r.organization_id = $1
       ORDER BY r.created_at DESC LIMIT 50`,
      [user.active_org_id]
    ),
    query(
      `SELECT h.*, l.name AS lead_name, u.full_name AS to_agent_name
       FROM lead_assignment_history h
       JOIN leads l ON l.id = h.lead_id
       LEFT JOIN users u ON u.id = h.to_agent_id
       WHERE l.organization_id = $1
       ORDER BY h.created_at DESC LIMIT 50`,
      [user.active_org_id]
    ),
  ]);

  return NextResponse.json({
    rejections: rejectionsRes.rows,
    history: historyRes.rows,
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role === 'agent' && !hasPermission(user.permissions, 'leads.assign')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  const leadIds: string[] = Array.isArray(body.lead_ids) ? body.lead_ids : [];
  const toAgentId = body.to_agent_id;
  const reason = String(body.reason || '').trim();

  if (leadIds.length === 0 || !isValidUuid(toAgentId) || !reason) {
    return NextResponse.json(
      { error: 'lead_ids, valid to_agent_id, and reason are required.' },
      { status: 400 }
    );
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    for (const lid of leadIds) {
      if (!isValidUuid(lid)) continue;
      const cur = await client.query<{ assigned_agent_id: string | null }>(
        `SELECT assigned_agent_id FROM leads WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
        [lid, user.active_org_id]
      );
      if (cur.rows.length === 0) continue;

      await client.query(
        `UPDATE leads SET assigned_agent_id = $1, status = 'new', updated_at = NOW() WHERE id = $2`,
        [toAgentId, lid]
      );
      await client.query(
        `UPDATE lead_rejections SET review_status = 'reassigned', reviewed_by = $1
         WHERE lead_id = $2 AND review_status = 'pending_review'`,
        [user.id, lid]
      );
      await client.query(
        `INSERT INTO lead_assignment_history (lead_id, from_agent_id, to_agent_id, assigned_by, reason)
         VALUES ($1, $2, $3, $4, $5)`,
        [lid, cur.rows[0].assigned_agent_id, toAgentId, user.id, reason]
      );
    }

    await client.query('COMMIT');

    await createAndEmitNotification({
      organizationId: user.active_org_id,
      userId: toAgentId,
      category: 'lead',
      title: 'Leads Reassigned to You',
      message: `${leadIds.length} lead(s) reassigned to you (${reason}).`,
      linkUrl: '/leads',
    });

    return NextResponse.json({ ok: true, count: leadIds.length });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Reassignment error:', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  } finally {
    client.release();
  }
}
