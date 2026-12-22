import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getPool, query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';
import { createAndEmitNotification } from '@/lib/realtime';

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

  const body = await request.json();
  const reason = String(body.reason || '').trim();
  const details = String(body.details || '').trim();

  if (!reason) {
    return NextResponse.json({ error: 'Rejection reason is required.' }, { status: 400 });
  }
  if (reason.toLowerCase() === 'other' && !details) {
    return NextResponse.json(
      { error: 'Written explanation is required when reason is Other.' },
      { status: 400 }
    );
  }

  const leadRes = await query<{ name: string; assigned_agent_id: string | null }>(
    `SELECT name, assigned_agent_id FROM leads WHERE id = $1 AND organization_id = $2`,
    [id, user.active_org_id]
  );
  const lead = leadRes.rows[0];
  if (!lead) {
    return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
  }
  if (user.role === 'agent' && lead.assigned_agent_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    const rej = await client.query(
      `INSERT INTO lead_rejections
         (organization_id, lead_id, rejected_by, reason, details, previous_agent_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [user.active_org_id, id, user.id, reason, details || null, lead.assigned_agent_id]
    );

    await client.query(
      `UPDATE leads SET status = 'lost', updated_at = NOW() WHERE id = $1`,
      [id]
    );

    await client.query(
      `INSERT INTO lead_notes (lead_id, author_id, note) VALUES ($1, $2, $3)`,
      [id, user.id, `Lead rejected (${reason})${details ? `: ${details}` : ''}`]
    );

    await client.query('COMMIT');

    await createAndEmitNotification({
      organizationId: user.active_org_id,
      category: 'lead',
      title: 'Lead Rejected — Review Needed',
      message: `${user.full_name} rejected "${lead.name}" (${reason}).`,
      linkUrl: `/sales-team`,
    });

    return NextResponse.json({ rejection: rej.rows[0] }, { status: 201 });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Reject lead error:', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  } finally {
    client.release();
  }
}
