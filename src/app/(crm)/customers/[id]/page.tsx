import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';

async function Customer360Content({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) redirect('/login');
  const { id } = await params;

  const custRes = await query<{
    id: string;
    name: string;
    phone: string | null;
    normalized_phone: string | null;
    email: string | null;
    normalized_email: string | null;
    location: string | null;
  }>(`SELECT * FROM customers WHERE id = $1 AND organization_id = $2`, [
    id,
    user.active_org_id,
  ]);
  const customer = custRes.rows[0];
  if (!customer) notFound();

  const [leadsRes, plotsRes, ordersRes] = await Promise.all([
    query<{ id: string; source: string; status: string; created_at: string }>(
      `SELECT id, source, status, created_at FROM leads
       WHERE organization_id = $1
         AND (($2::text IS NOT NULL AND normalized_phone = $2)
           OR ($3::text IS NOT NULL AND normalized_email = $3))
       ORDER BY created_at DESC`,
      [user.active_org_id, customer.normalized_phone, customer.normalized_email]
    ),
    query<{ id: string; plot_number: string; project_name: string; status: string; price: string }>(
      `SELECT p.id, p.plot_number, pr.name AS project_name, p.status, p.price
       FROM real_estate_plots p
       JOIN real_estate_projects pr ON pr.id = p.project_id
       WHERE p.organization_id = $1 AND p.customer_id = $2`,
      [user.active_org_id, customer.id]
    ),
    query<{ id: string; total_amount: string; payment_status: string; shipping_status: string }>(
      `SELECT id, total_amount, payment_status, shipping_status
       FROM ecommerce_orders WHERE organization_id = $1 AND customer_id = $2`,
      [user.active_org_id, customer.id]
    ),
  ]);

  return (
    <>
      <div className="space-y-6">
        <Link href="/customers" className="text-sm text-slate-600 hover:text-slate-900">
          ← Back to Customers
        </Link>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <h1 className="text-2xl font-bold text-slate-900">{customer.name}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {customer.phone || 'No phone'} • {customer.email || 'No email'} •{' '}
            {customer.location || 'No location'}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
            <h2 className="font-semibold text-slate-900">Associated Leads ({leadsRes.rows.length})</h2>
            {leadsRes.rows.map((l) => (
              <Link
                key={l.id}
                href={`/leads/${l.id}`}
                className="block p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs hover:bg-slate-100"
              >
                <div className="font-medium capitalize">{l.source.replace(/_/g, ' ')}</div>
                <div className="text-slate-500">Status: {l.status}</div>
              </Link>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
            <h2 className="font-semibold text-slate-900">Real Estate Plots ({plotsRes.rows.length})</h2>
            {plotsRes.rows.map((p) => (
              <div key={p.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                <div className="font-medium">{p.project_name} — Plot {p.plot_number}</div>
                <div className="text-slate-500">{p.status} • {p.price}</div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
            <h2 className="font-semibold text-slate-900">E-commerce Orders ({ordersRes.rows.length})</h2>
            {ordersRes.rows.map((o) => (
              <div key={o.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                <div className="font-medium">Total: {o.total_amount}</div>
                <div className="text-slate-500">
                  Payment: {o.payment_status} • Shipping: {o.shipping_status}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

export default function Customer360Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Customer 360°...</div>}>
      <Customer360Content params={params} />
    </Suspense>
  );
}
