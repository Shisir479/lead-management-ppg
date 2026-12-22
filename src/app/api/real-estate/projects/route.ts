import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const res = await query(
    `SELECT * FROM real_estate_projects WHERE organization_id = $1 ORDER BY created_at DESC`,
    [user.active_org_id]
  );
  return NextResponse.json({ projects: res.rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role === 'agent') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  const name = String(body.name || '').trim();
  const location = String(body.location || '').trim();
  if (!name || !location) {
    return NextResponse.json({ error: 'Project name and location are required.' }, { status: 400 });
  }

  const res = await query(
    `INSERT INTO real_estate_projects (organization_id, name, location, description)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [user.active_org_id, name, location, body.description || null]
  );

  return NextResponse.json({ project: res.rows[0] }, { status: 201 });
}
