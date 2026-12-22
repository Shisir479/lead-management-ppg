import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid lead ID.' }, { status: 400 });
  }

  const leadRes = await query<{ assigned_agent_id: string | null }>(
    `SELECT assigned_agent_id FROM leads WHERE id = $1 AND organization_id = $2`,
    [id, user.active_org_id]
  );
  if (leadRes.rows.length === 0) {
    return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
  }
  if (user.role === 'agent' && leadRes.rows[0].assigned_agent_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  const contactMethod = String(body.contact_method || '').trim();
  const outcome = String(body.outcome || '').trim();
  if (!contactMethod || !outcome) {
    return NextResponse.json(
      { error: 'contact_method and outcome are required.' },
      { status: 400 }
    );
  }

  const res = await query(
    `INSERT INTO lead_contact_activities
       (organization_id, lead_id, agent_id, contact_method, outcome, notes, next_follow_up_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      user.active_org_id,
      id,
      user.id,
      contactMethod,
      outcome,
      body.notes || null,
      body.next_follow_up_at ? new Date(body.next_follow_up_at).toISOString() : null,
    ]
  );

  return NextResponse.json({ activity: res.rows[0] }, { status: 201 });
}
