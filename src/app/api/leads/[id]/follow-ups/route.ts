import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';

async function checkLeadAccess(leadId: string, userId: string, role: string) {
  if (!isValidUuid(leadId)) {
    return { error: NextResponse.json({ error: 'Invalid lead ID.' }, { status: 400 }) };
  }
  const leadRes = await query<{ assigned_agent_id: string | null }>(
    'SELECT assigned_agent_id FROM leads WHERE id = $1',
    [leadId]
  );
  if (leadRes.rows.length === 0) {
    return { error: NextResponse.json({ error: 'Lead not found' }, { status: 404 }) };
  }
  if (role === 'agent' && leadRes.rows[0].assigned_agent_id !== userId) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }
  return { error: null };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const access = await checkLeadAccess(id, user.id, user.role);
  if (access.error) return access.error;

  const body = await request.json();
  const title = String(body.title || '').trim();
  const dueAt = String(body.due_at || '').trim();
  const parsedDate = new Date(dueAt);

  if (!title || !dueAt || Number.isNaN(parsedDate.getTime())) {
    return NextResponse.json(
      { error: 'Valid follow-up title and due date are required.' },
      { status: 400 }
    );
  }

  const res = await query(
    `INSERT INTO follow_ups (lead_id, assigned_agent_id, title, due_at)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [id, user.id, title, parsedDate.toISOString()]
  );

  return NextResponse.json({ followUp: res.rows[0] }, { status: 201 });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const access = await checkLeadAccess(id, user.id, user.role);
  if (access.error) return access.error;

  const body = await request.json();
  const followUpId = body.follow_up_id;
  const isCompleted = Boolean(body.is_completed);

  if (!isValidUuid(followUpId)) {
    return NextResponse.json({ error: 'Valid follow_up_id is required.' }, { status: 400 });
  }

  const res = await query(
    `UPDATE follow_ups SET is_completed = $1 WHERE id = $2 AND lead_id = $3 RETURNING *`,
    [isCompleted, followUpId, id]
  );

  if (res.rows.length === 0) {
    return NextResponse.json({ error: 'Follow-up not found.' }, { status: 404 });
  }

  return NextResponse.json({ followUp: res.rows[0] });
}
