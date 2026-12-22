import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { createAndEmitNotification } from '@/lib/realtime';

export async function POST() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const overdueRes = await query<{
    id: string;
    title: string;
    assigned_agent_id: string | null;
    lead_id: string;
  }>(
    `SELECT id, title, assigned_agent_id, lead_id
     FROM follow_ups
     WHERE organization_id = $1 AND status = 'pending' AND due_at < NOW()
     LIMIT 100`,
    [user.active_org_id]
  );

  let notifiedCount = 0;

  for (const fu of overdueRes.rows) {
    const idempotencyKey = `overdue:${fu.id}:${today}`;
    const ins = await query(
      `INSERT INTO followup_reminders (organization_id, follow_up_id, idempotency_key)
       VALUES ($1, $2, $3)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING id`,
      [user.active_org_id, fu.id, idempotencyKey]
    );

    if (ins.rows.length > 0) {
      await query(
        `UPDATE follow_ups SET missed_count = missed_count + 1 WHERE id = $1`,
        [fu.id]
      );
      await createAndEmitNotification({
        organizationId: user.active_org_id,
        userId: fu.assigned_agent_id,
        category: 'followup',
        title: 'Overdue Follow-up',
        message: `Follow-up "${fu.title}" is overdue.`,
        linkUrl: `/leads/${fu.lead_id}`,
      });
      notifiedCount++;
    }
  }

  return NextResponse.json({
    checked: overdueRes.rows.length,
    notified: notifiedCount,
  });
}
