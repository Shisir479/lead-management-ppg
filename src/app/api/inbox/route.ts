import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const channel = searchParams.get('channel');
  const status = searchParams.get('status');
  const search = searchParams.get('search')?.trim();

  const conds: string[] = ['c.organization_id = $1'];
  const params: unknown[] = [user.active_org_id];

  if (user.role === 'agent') {
    params.push(user.id);
    conds.push(`c.assigned_agent_id = $${params.length}`);
  }
  if (channel && channel !== 'all') {
    params.push(channel);
    conds.push(`c.channel = $${params.length}`);
  }
  if (status && status !== 'all') {
    params.push(status);
    conds.push(`c.status = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conds.push(`(c.contact_name ILIKE $${params.length} OR c.contact_identifier ILIKE $${params.length})`);
  }

  const res = await query(
    `SELECT c.*, u.full_name AS assigned_agent_name
     FROM conversations c
     LEFT JOIN users u ON u.id = c.assigned_agent_id
     WHERE ${conds.join(' AND ')}
     ORDER BY c.last_message_at DESC
     LIMIT 100`,
    params
  );

  return NextResponse.json({ conversations: res.rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const conversationId = body.conversation_id;
  const text = String(body.body || '').trim();

  if (!isValidUuid(conversationId) || !text) {
    return NextResponse.json(
      { error: 'Valid conversation_id and message body are required.' },
      { status: 400 }
    );
  }

  const convRes = await query<{
    id: string;
    channel: string;
    assigned_agent_id: string | null;
  }>(
    `SELECT id, channel, assigned_agent_id FROM conversations
     WHERE id = $1 AND organization_id = $2`,
    [conversationId, user.active_org_id]
  );

  const conv = convRes.rows[0];
  if (!conv) {
    return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
  }
  if (user.role === 'agent' && conv.assigned_agent_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Check if official provider credentials are configured; never fake a live send
  const providerConfigured =
    (conv.channel === 'whatsapp' && Boolean(process.env.WHATSAPP_ACCESS_TOKEN)) ||
    ((conv.channel === 'facebook_messenger' || conv.channel === 'instagram_dm') &&
      Boolean(process.env.META_PAGE_ACCESS_TOKEN)) ||
    (conv.channel === 'email' && Boolean(process.env.SMTP_HOST));

  const deliveryStatus = providerConfigured ? 'queued' : 'failed';

  const msgRes = await query(
    `INSERT INTO conversation_messages (conversation_id, direction, body, delivery_status)
     VALUES ($1, 'outbound', $2, $3) RETURNING *`,
    [conversationId, text, deliveryStatus]
  );

  await query(`UPDATE conversations SET last_message_at = NOW() WHERE id = $1`, [conversationId]);

  return NextResponse.json(
    {
      message: msgRes.rows[0],
      warning: providerConfigured
        ? null
        : 'Provider credentials not configured; message saved with status "failed".',
    },
    { status: 201 }
  );
}
