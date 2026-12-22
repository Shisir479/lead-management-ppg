import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';

/**
 * Prevents CSV Formula Injection (DDE/Excel) by prefixing dangerous leading
 * characters (=, +, -, @, tab, CR) with a single quote.
 */
export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const start = searchParams.get('start');
  const end = searchParams.get('end');

  const conditions: string[] = ['organization_id = $1'];
  const params: unknown[] = [user.active_org_id];

  if (user.role === 'agent') {
    params.push(user.id);
    conditions.push(`assigned_agent_id = $${params.length}`);
  }
  if (start && !Number.isNaN(Date.parse(start))) {
    params.push(new Date(start).toISOString());
    conditions.push(`created_at >= $${params.length}`);
  }
  if (end && !Number.isNaN(Date.parse(end))) {
    params.push(new Date(end).toISOString());
    conditions.push(`created_at <= $${params.length}`);
  }

  const res = await query<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    source: string;
    business_category: string;
    status: string;
    budget: string | null;
    location: string | null;
    created_at: string;
  }>(
    `SELECT id, name, phone, email, source, business_category, status, budget, location, created_at
     FROM leads WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT 5000`,
    params
  );

  const header = [
    'ID',
    'Name',
    'Phone',
    'Email',
    'Source',
    'Category',
    'Status',
    'Budget',
    'Location',
    'Created At',
  ].join(',');

  const rows = res.rows.map((r) =>
    [
      r.id,
      r.name,
      r.phone,
      r.email,
      r.source,
      r.business_category,
      r.status,
      r.budget,
      r.location,
      r.created_at,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csv = [header, ...rows].join('\r\n');
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="leads-export.csv"',
    },
  });
}
