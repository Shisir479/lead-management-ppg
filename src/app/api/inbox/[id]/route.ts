import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid conversation ID.' }, { status: 400 });
  }

  const convRes = await query<{
    id: string;
    assigned_agent_id: string | null;
  }>(
    `SELECT * FROM conversations WHERE id = $1 AND organization_id = $2`,
    [id, user.active_org_id]
  );
  const conversation = convRes.rows[0];
  if (!conversation) {
    return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
  }
  if (user.role === 'agent' && conversation.assigned_agent_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  await query(`UPDATE conversations SET unread_count = 0 WHERE id = $1`, [id]);

  const msgRes = await query(
    `SELECT * FROM conversation_messages WHERE conversation_id = $1 ORDER BY created_at ASC`,
    [id]
  );

  return NextResponse.json({ conversation, messages: msgRes.rows });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid conversation ID.' }, { status: 400 });
  }

  const body = await request.json();
  const status = body.status;
  if (status && !['open', 'pending', 'resolved', 'archived'].includes(status)) {
    return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
  }

  const res = await query(
    `UPDATE conversations SET
       status = COALESCE($1, status),
       priority = COALESCE($2, priority)
     WHERE id = $3 AND organization_id = $4 RETURNING *`,
    [status || null, body.priority || null, id, user.active_org_id]
  );

  if (res.rows.length === 0) {
    return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
  }

  return NextResponse.json({ conversation: res.rows[0] });
}
