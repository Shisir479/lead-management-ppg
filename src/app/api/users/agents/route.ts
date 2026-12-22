import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (user.role === 'agent') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const res = await query<{ id: string; full_name: string; email: string; role: string }>(
    `SELECT u.id, u.full_name, u.email, m.role
     FROM users u
     JOIN organization_members m ON m.user_id = u.id
     WHERE m.organization_id = $1 AND u.is_active = true
     ORDER BY u.full_name ASC`,
    [user.active_org_id]
  );

  return NextResponse.json({ agents: res.rows });
}
