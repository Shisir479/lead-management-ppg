import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';
import { checkRateLimit } from '@/lib/rate-limit';
import { generateLeadInsights } from '@/lib/ai-insights';
import type { Lead } from '@/types/crm';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = checkRateLimit(`ai:${user.id}`, 20, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'AI rate limit exceeded.' }, { status: 429 });
  }

  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid lead ID.' }, { status: 400 });
  }

  const res = await query<Lead & { lead_score?: number; organization_id?: string }>(
    `SELECT * FROM leads WHERE id = $1 AND organization_id = $2`,
    [id, user.active_org_id]
  );

  const lead = res.rows[0];
  if (!lead) {
    return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
  }
  if (user.role === 'agent' && lead.assigned_agent_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const insights = generateLeadInsights(lead);
  return NextResponse.json({ insights });
}
