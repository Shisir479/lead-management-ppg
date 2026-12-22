import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [listRes, countRes] = await Promise.all([
    query(
      `SELECT id, category, title, message, link_url, is_read, created_at
       FROM notifications
       WHERE organization_id = $1 AND (user_id = $2 OR user_id IS NULL)
       ORDER BY created_at DESC
       LIMIT 30`,
      [user.active_org_id, user.id]
    ),
    query<{ unread: number }>(
      `SELECT COUNT(*)::int AS unread
       FROM notifications
       WHERE organization_id = $1 AND (user_id = $2 OR user_id IS NULL) AND is_read = false`,
      [user.active_org_id, user.id]
    ),
  ]);

  return NextResponse.json({
    notifications: listRes.rows,
    unreadCount: countRes.rows[0]?.unread || 0,
  });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  if (body.mark_all) {
    await query(
      `UPDATE notifications SET is_read = true
       WHERE organization_id = $1 AND (user_id = $2 OR user_id IS NULL) AND is_read = false`,
      [user.active_org_id, user.id]
    );
    return NextResponse.json({ ok: true });
  }

  if (!isValidUuid(body.id)) {
    return NextResponse.json({ error: 'Valid notification id is required.' }, { status: 400 });
  }

  await query(
    `UPDATE notifications SET is_read = true
     WHERE id = $1 AND organization_id = $2 AND (user_id = $3 OR user_id IS NULL)`,
    [body.id, user.active_org_id, user.id]
  );

  return NextResponse.json({ ok: true });
}
