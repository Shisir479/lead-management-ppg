import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getPool, query } from '@/lib/db';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const res = await query<{
    id: string;
    name: string;
    slug: string;
    business_type: string;
    role: string;
  }>(
    `SELECT o.id, o.name, o.slug, o.business_type, m.role
     FROM organizations o
     JOIN organization_members m ON m.organization_id = o.id
     WHERE m.user_id = $1
     ORDER BY o.created_at ASC`,
    [user.id]
  );

  return NextResponse.json({
    organizations: res.rows,
    active_org_id: user.active_org_id,
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    const businessType = String(body.business_type || 'real_estate');

    if (!name || name.length < 2) {
      return NextResponse.json({ error: 'Organization name is required.' }, { status: 400 });
    }
    if (!['real_estate', 'ecommerce', 'general_sales'].includes(businessType)) {
      return NextResponse.json({ error: 'Invalid business_type.' }, { status: 400 });
    }

    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    const client = await getPool().connect();

    try {
      await client.query('BEGIN');
      const orgRes = await client.query<{ id: string; name: string; slug: string; business_type: string }>(
        `INSERT INTO organizations (name, slug, business_type) VALUES ($1, $2, $3) RETURNING *`,
        [name, slug, businessType]
      );
      const org = orgRes.rows[0];
      await client.query(
        `INSERT INTO organization_members (organization_id, user_id, role) VALUES ($1, $2, 'admin')`,
        [org.id, user.id]
      );
      await client.query('COMMIT');
      return NextResponse.json({ organization: org }, { status: 201 });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Create org error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
