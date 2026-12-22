import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const res = await query(
    `SELECT reminder_minutes_before, timezone, email_enabled
     FROM notification_preferences WHERE user_id = $1`,
    [user.id]
  );

  return NextResponse.json({
    preferences: res.rows[0] || {
      reminder_minutes_before: 30,
      timezone: 'Asia/Dhaka',
      email_enabled: false,
    },
  });
}

export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const minutes = Math.max(0, Math.min(1440, Number(body.reminder_minutes_before ?? 30)));
  const timezone = String(body.timezone || 'Asia/Dhaka').trim();
  const emailEnabled = Boolean(body.email_enabled);

  const res = await query(
    `INSERT INTO notification_preferences (user_id, organization_id, reminder_minutes_before, timezone, email_enabled, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (user_id)
     DO UPDATE SET
       reminder_minutes_before = EXCLUDED.reminder_minutes_before,
       timezone = EXCLUDED.timezone,
       email_enabled = EXCLUDED.email_enabled,
       updated_at = NOW()
     RETURNING reminder_minutes_before, timezone, email_enabled`,
    [user.id, user.active_org_id, minutes, timezone, emailEnabled]
  );

  return NextResponse.json({ preferences: res.rows[0] });
}
