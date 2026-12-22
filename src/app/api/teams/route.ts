import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getPool, query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const isAdmin = user.role === 'admin';
  const whereClause = isAdmin
    ? 'WHERE t.organization_id = $1'
    : 'WHERE t.organization_id = $1 AND t.leader_id = $2';
  const params = isAdmin ? [user.active_org_id] : [user.active_org_id, user.id];

  const res = await query(
    `SELECT t.*,
       u.full_name AS leader_name,
       COUNT(DISTINCT m.user_id)::int AS member_count,
       COUNT(DISTINCT l.id)::int AS total_leads,
       COUNT(DISTINCT l.id) FILTER (WHERE l.assigned_agent_id IS NULL)::int AS unassigned_leads
     FROM sales_teams t
     LEFT JOIN users u ON u.id = t.leader_id
     LEFT JOIN sales_team_members m ON m.team_id = t.id
     LEFT JOIN leads l ON l.team_id = t.id
     ${whereClause}
     GROUP BY t.id, u.full_name
     ORDER BY t.created_at DESC`,
    params
  );

  return NextResponse.json({ teams: res.rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Only Admins can create teams.' }, { status: 403 });
  }

  const body = await request.json();
  const name = String(body.name || '').trim();
  const leaderId = body.leader_id || null;
  const memberIds: string[] = Array.isArray(body.member_ids) ? body.member_ids : [];

  if (!name) {
    return NextResponse.json({ error: 'Team name is required.' }, { status: 400 });
  }
  if (leaderId && !isValidUuid(leaderId)) {
    return NextResponse.json({ error: 'Invalid leader_id.' }, { status: 400 });
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const teamRes = await client.query<{ id: string }>(
      `INSERT INTO sales_teams (organization_id, name, description, leader_id)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [user.active_org_id, name, body.description || null, leaderId]
    );
    const team = teamRes.rows[0];

    for (const uid of memberIds) {
      if (isValidUuid(uid)) {
        await client.query(
          `INSERT INTO sales_team_members (team_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [team.id, uid]
        );
      }
    }

    await client.query('COMMIT');
    return NextResponse.json({ team }, { status: 201 });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create team error:', err);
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
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Only Admins can manage teams.' }, { status: 403 });
  }

  const body = await request.json();
  if (!isValidUuid(body.team_id)) {
    return NextResponse.json({ error: 'Valid team_id is required.' }, { status: 400 });
  }

  // Level 1 Team Allocation: Admin allocates leads to a team
  if (Array.isArray(body.lead_ids) && body.lead_ids.length > 0) {
    const validIds = body.lead_ids.filter((id: unknown) => isValidUuid(id));
    if (validIds.length > 0) {
      await query(
        `UPDATE leads SET team_id = $1, updated_at = NOW()
         WHERE organization_id = $2 AND id = ANY($3::uuid[])`,
        [body.team_id, user.active_org_id, validIds]
      );
    }
    return NextResponse.json({ ok: true, allocated: validIds.length });
  }

  const updated = await query(
    `UPDATE sales_teams SET
       leader_id = COALESCE($1, leader_id),
       is_active = COALESCE($2, is_active)
     WHERE id = $3 AND organization_id = $4 RETURNING *`,
    [
      body.leader_id && isValidUuid(body.leader_id) ? body.leader_id : null,
      typeof body.is_active === 'boolean' ? body.is_active : null,
      body.team_id,
      user.active_org_id,
    ]
  );

  return NextResponse.json({ team: updated.rows[0] });
}
