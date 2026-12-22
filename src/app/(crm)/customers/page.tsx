import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { PageHeader } from '@/components/ui/PageHeader';

async function CustomersContent() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) redirect('/login');

  const res = await query<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    location: string | null;
    created_at: string;
  }>(
    `SELECT id, name, phone, email, location, created_at
     FROM customers WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 100`,
    [user.active_org_id]
  );

  return (
    <>
      <div className="space-y-6">
        <PageHeader
          title="Customers 360°"
          description="Centralized customer directory scoped to your active organization."
          breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Customers 360°' }]}
        />

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {res.rows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No customers yet. Create customers via API or convert leads.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {res.rows.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium">
                      <Link href={`/customers/${c.id}`} className="text-blue-600 hover:underline">
                        {c.name}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{c.phone || '—'}</td>
                    <td className="py-3 px-4 text-slate-600">{c.email || '—'}</td>
                    <td className="py-3 px-4 text-slate-600">{c.location || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}

export default function CustomersPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Customers...</div>}>
      <CustomersContent />
    </Suspense>
  );
}
