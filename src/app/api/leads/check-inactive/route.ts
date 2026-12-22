import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { createAndEmitNotification } from '@/lib/realtime';

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role === 'agent') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const days = Math.max(1, Math.min(90, Number(body.inactive_days ?? 7)));

  const res = await query<{
    id: string;
    name: string;
    assigned_agent_id: string | null;
  }>(
    `SELECT id, name, assigned_agent_id
     FROM leads
     WHERE organization_id = $1
       AND status IN ('new', 'contacted', 'interested')
       AND updated_at < NOW() - ($2 || ' days')::interval
     LIMIT 50`,
    [user.active_org_id, days]
  );

  for (const lead of res.rows) {
    await createAndEmitNotification({
      organizationId: user.active_org_id,
      userId: lead.assigned_agent_id,
      category: 'lead',
      title: 'Inactive Lead Alert',
      message: `Lead "${lead.name}" has had no activity for ${days}+ days.`,
      linkUrl: `/leads/${lead.id}`,
    });
  }

  return NextResponse.json({
    inactiveCount: res.rows.length,
    leads: res.rows,
  });
}
