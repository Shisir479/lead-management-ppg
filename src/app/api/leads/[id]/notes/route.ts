import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid lead ID.' }, { status: 400 });
  }
  const leadRes = await query<{ assigned_agent_id: string | null }>(
    'SELECT assigned_agent_id FROM leads WHERE id = $1',
    [id]
  );
  if (leadRes.rows.length === 0) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }
  if (user.role === 'agent' && leadRes.rows[0].assigned_agent_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  const note = String(body.note || '').trim();
  if (!note) {
    return NextResponse.json({ error: 'Note cannot be empty.' }, { status: 400 });
  }

  const res = await query(
    `INSERT INTO lead_notes (lead_id, author_id, note) VALUES ($1, $2, $3) RETURNING *`,
    [id, user.id, note]
  );

  return NextResponse.json({ note: res.rows[0] }, { status: 201 });
}
