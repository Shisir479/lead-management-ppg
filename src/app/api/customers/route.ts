import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { normalizeEmail, normalizePhone } from '@/lib/lead-utils';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const search = searchParams.get('search')?.trim();

  const params: unknown[] = [user.active_org_id];
  let searchSql = '';
  if (search) {
    params.push(`%${search}%`);
    searchSql = `AND (name ILIKE $2 OR phone ILIKE $2 OR email ILIKE $2 OR location ILIKE $2)`;
  }

  const res = await query(
    `SELECT * FROM customers WHERE organization_id = $1 ${searchSql} ORDER BY created_at DESC LIMIT 100`,
    params
  );

  return NextResponse.json({ customers: res.rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const name = String(body.name || '').trim();
  if (!name) {
    return NextResponse.json({ error: 'Customer name is required.' }, { status: 400 });
  }

  const phone = body.phone ? String(body.phone).trim() : null;
  const email = body.email ? String(body.email).trim() : null;
  const normPhone = normalizePhone(phone);
  const normEmail = normalizeEmail(email);

  if (normPhone || normEmail) {
    const dup = await query(
      `SELECT id, name FROM customers
       WHERE organization_id = $1
         AND (($2::text IS NOT NULL AND normalized_phone = $2)
           OR ($3::text IS NOT NULL AND normalized_email = $3))
       LIMIT 1`,
      [user.active_org_id, normPhone, normEmail]
    );
    if (dup.rows.length > 0) {
      return NextResponse.json(
        { error: 'Customer already exists in this organization.', duplicate: dup.rows[0] },
        { status: 409 }
      );
    }
  }

  const res = await query(
    `INSERT INTO customers (organization_id, name, phone, normalized_phone, email, normalized_email, location)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [user.active_org_id, name, phone, normPhone, email, normEmail, body.location || null]
  );

  return NextResponse.json({ customer: res.rows[0] }, { status: 201 });
}
