import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid customer ID.' }, { status: 400 });
  }

  const custRes = await query<{
    id: string;
    name: string;
    phone: string | null;
    normalized_phone: string | null;
    email: string | null;
    normalized_email: string | null;
    location: string | null;
    created_at: string;
  }>(
    `SELECT * FROM customers WHERE id = $1 AND organization_id = $2`,
    [id, user.active_org_id]
  );

  const customer = custRes.rows[0];
  if (!customer) {
    return NextResponse.json({ error: 'Customer not found.' }, { status: 404 });
  }

  const [leadsRes, plotsRes, ordersRes] = await Promise.all([
    query(
      `SELECT * FROM leads
       WHERE organization_id = $1
         AND (($2::text IS NOT NULL AND normalized_phone = $2)
           OR ($3::text IS NOT NULL AND normalized_email = $3))
       ORDER BY created_at DESC`,
      [user.active_org_id, customer.normalized_phone, customer.normalized_email]
    ),
    query(
      `SELECT p.*, pr.name AS project_name
       FROM real_estate_plots p
       JOIN real_estate_projects pr ON pr.id = p.project_id
       WHERE p.organization_id = $1 AND p.customer_id = $2`,
      [user.active_org_id, customer.id]
    ),
    query(
      `SELECT * FROM ecommerce_orders
       WHERE organization_id = $1 AND customer_id = $2
       ORDER BY created_at DESC`,
      [user.active_org_id, customer.id]
    ),
  ]);

  return NextResponse.json({
    customer,
    leads: leadsRes.rows,
    plots: plotsRes.rows,
    orders: ordersRes.rows,
  });
}
