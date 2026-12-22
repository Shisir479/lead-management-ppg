import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getPool, query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';
import { createAndEmitNotification } from '@/lib/realtime';

async function authorizeTeamLeaderOrAdmin(
  teamId: string,
  userId: string,
  role: string,
  orgId: string
) {
  if (!isValidUuid(teamId)) return { ok: false, status: 400 };
  const res = await query<{ leader_id: string | null }>(
    `SELECT leader_id FROM sales_teams WHERE id = $1 AND organization_id = $2`,
    [teamId, orgId]
  );
  if (res.rows.length === 0) return { ok: false, status: 404 };
  if (role !== 'admin' && res.rows[0].leader_id !== userId) {
    return { ok: false, status: 403 };
  }
  return { ok: true, status: 200 };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const authz = await authorizeTeamLeaderOrAdmin(id, user.id, user.role, user.active_org_id);
  if (!authz.ok) return NextResponse.json({ error: 'Forbidden' }, { status: authz.status });

  const [leadsRes, membersRes] = await Promise.all([
    query(
      `SELECT l.id, l.name, l.phone, l.source, l.status, l.assigned_agent_id, u.full_name AS assigned_agent_name
       FROM leads l
       LEFT JOIN users u ON u.id = l.assigned_agent_id
       WHERE l.team_id = $1 AND l.organization_id = $2
       ORDER BY l.assigned_agent_id NULLS FIRST, l.created_at DESC
       LIMIT 500`,
      [id, user.active_org_id]
    ),
    query(
      `SELECT u.id, u.full_name,
         COUNT(l.id)::int AS current_workload
       FROM sales_team_members m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN leads l ON l.assigned_agent_id = u.id AND l.team_id = $1
       WHERE m.team_id = $1 AND u.is_active = true
       GROUP BY u.id, u.full_name
       ORDER BY u.full_name ASC`,
      [id]
    ),
  ]);

  return NextResponse.json({
    leads: leadsRes.rows,
    members: membersRes.rows,
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const authz = await authorizeTeamLeaderOrAdmin(id, user.id, user.role, user.active_org_id);
  if (!authz.ok) return NextResponse.json({ error: 'Forbidden' }, { status: authz.status });

  const body = await request.json();
  const agentId = body.agent_id;
  const leadIds: string[] = Array.isArray(body.lead_ids) ? body.lead_ids : [];

  if (!isValidUuid(agentId) || leadIds.length === 0) {
    return NextResponse.json(
      { error: 'Valid agent_id and lead_ids are required.' },
      { status: 400 }
    );
  }

  // Ensure agent belongs to this team
  const mem = await query(
    `SELECT id FROM sales_team_members WHERE team_id = $1 AND user_id = $2`,
    [id, agentId]
  );
  if (mem.rows.length === 0) {
    return NextResponse.json(
      { error: 'Agent does not belong to this team.' },
      { status: 400 }
    );
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    let assignedCount = 0;
    for (const lid of leadIds) {
      if (!isValidUuid(lid)) continue;
      const upd = await client.query<{ id: string }>(
        `UPDATE leads SET assigned_agent_id = $1, updated_at = NOW()
         WHERE id = $2 AND team_id = $3 AND organization_id = $4
         RETURNING id`,
        [agentId, lid, id, user.active_org_id]
      );
      if (upd.rows.length > 0) {
        assignedCount++;
        await client.query(
          `INSERT INTO lead_assignment_history (lead_id, from_agent_id, to_agent_id, assigned_by, reason)
           VALUES ($1, NULL, $2, $3, 'team_leader_distribution')`,
          [lid, agentId, user.id]
        );
      }
    }
    await client.query('COMMIT');

    if (assignedCount > 0) {
      await createAndEmitNotification({
        organizationId: user.active_org_id,
        userId: agentId,
        category: 'lead',
        title: 'New Team Leads Assigned',
        message: `${assignedCount} lead(s) distributed to you by your Team Leader.`,
        linkUrl: '/leads',
      });
    }

    return NextResponse.json({ ok: true, assigned: assignedCount });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Team distribute error:', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  } finally {
    client.release();
  }
}
