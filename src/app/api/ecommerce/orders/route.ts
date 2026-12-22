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
    `SELECT o.*, c.name AS customer_name
     FROM ecommerce_orders o
     JOIN customers c ON c.id = o.customer_id
     WHERE o.organization_id = $1
     ORDER BY o.created_at DESC LIMIT 100`,
    [user.active_org_id]
  );
  return NextResponse.json({ orders: res.rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  if (!isValidUuid(body.customer_id) || !isValidUuid(body.product_id)) {
    return NextResponse.json(
      { error: 'Valid customer_id and product_id are required.' },
      { status: 400 }
    );
  }
  const quantity = Number(body.quantity || 1);
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return NextResponse.json({ error: 'Quantity must be a positive integer.' }, { status: 400 });
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    // Lock product row to safely check & decrement stock
    const prodRes = await client.query<{ price: string; stock_qty: number }>(
      `SELECT price, stock_qty FROM ecommerce_products
       WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [body.product_id, user.active_org_id]
    );

    if (prodRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
    }

    const product = prodRes.rows[0];
    if (product.stock_qty < quantity) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Insufficient stock.' }, { status: 409 });
    }

    const unitPrice = Number(product.price);
    const totalAmount = unitPrice * quantity;

    await client.query(
      `UPDATE ecommerce_products SET stock_qty = stock_qty - $1 WHERE id = $2`,
      [quantity, body.product_id]
    );

    const orderRes = await client.query<{ id: string }>(
      `INSERT INTO ecommerce_orders (organization_id, customer_id, total_amount)
       VALUES ($1, $2, $3) RETURNING *`,
      [user.active_org_id, body.customer_id, totalAmount]
    );

    const order = orderRes.rows[0];
    await client.query(
      `INSERT INTO ecommerce_order_items (order_id, product_id, quantity, unit_price)
       VALUES ($1, $2, $3, $4)`,
      [order.id, body.product_id, quantity, unitPrice]
    );

    await client.query('COMMIT');
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Order creation error:', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  } finally {
    client.release();
  }
}
