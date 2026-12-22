import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getPool, query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const res = await query(
    `SELECT p.*, pr.name AS project_name, c.name AS customer_name
     FROM real_estate_plots p
     JOIN real_estate_projects pr ON pr.id = p.project_id
     LEFT JOIN customers c ON c.id = p.customer_id
     WHERE p.organization_id = $1
     ORDER BY pr.name ASC, p.plot_number ASC`,
    [user.active_org_id]
  );
  return NextResponse.json({ plots: res.rows });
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
  if (!isValidUuid(body.project_id)) {
    return NextResponse.json({ error: 'Valid project_id is required.' }, { status: 400 });
  }

  const plotNumber = String(body.plot_number || '').trim();
  const sizeKatha = String(body.size_katha || '').trim();
  const price = Number(body.price || 0);

  if (!plotNumber || !sizeKatha || Number.isNaN(price) || price < 0) {
    return NextResponse.json({ error: 'Invalid plot details.' }, { status: 400 });
  }

  const res = await query(
    `INSERT INTO real_estate_plots (organization_id, project_id, plot_number, size_katha, price)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [user.active_org_id, body.project_id, plotNumber, sizeKatha, price]
  );
  return NextResponse.json({ plot: res.rows[0] }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const plotId = body.plot_id;
  const nextStatus = body.status;
  const customerId = body.customer_id || null;

  if (!isValidUuid(plotId)) {
    return NextResponse.json({ error: 'Valid plot_id is required.' }, { status: 400 });
  }
  if (!['available', 'reserved', 'sold'].includes(nextStatus)) {
    return NextResponse.json({ error: 'Invalid plot status.' }, { status: 400 });
  }
  if (customerId && !isValidUuid(customerId)) {
    return NextResponse.json({ error: 'Invalid customer_id.' }, { status: 400 });
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    // Row-level lock prevents two customers from reserving the same plot simultaneously
    const existing = await client.query<{ status: string }>(
      `SELECT status FROM real_estate_plots
       WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [plotId, user.active_org_id]
    );

    if (existing.rows.length === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Plot not found.' }, { status: 404 });
    }

    if (existing.rows[0].status !== 'available' && nextStatus === 'reserved') {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: 'Plot is already reserved or sold.' },
        { status: 409 }
      );
    }

    const updated = await client.query(
      `UPDATE real_estate_plots
       SET status = $1,
           customer_id = $2,
           reserved_at = CASE WHEN $1 = 'reserved' THEN NOW() ELSE reserved_at END
       WHERE id = $3 AND organization_id = $4
       RETURNING *`,
      [nextStatus, nextStatus === 'available' ? null : customerId, plotId, user.active_org_id]
    );

    await client.query('COMMIT');
    return NextResponse.json({ plot: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Plot update error:', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  } finally {
    client.release();
  }
}
