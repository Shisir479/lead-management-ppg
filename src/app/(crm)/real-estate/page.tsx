import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';

async function RealEstateContent() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) redirect('/login');

  const [projectsRes, plotsRes] = await Promise.all([
    query<{ id: string; name: string; location: string }>(
      `SELECT id, name, location FROM real_estate_projects WHERE organization_id = $1 ORDER BY created_at DESC`,
      [user.active_org_id]
    ),
    query<{
      id: string;
      plot_number: string;
      size_katha: string;
      price: string;
      status: string;
      project_name: string;
    }>(
      `SELECT p.id, p.plot_number, p.size_katha, p.price, p.status, pr.name AS project_name
       FROM real_estate_plots p
       JOIN real_estate_projects pr ON pr.id = p.project_id
       WHERE p.organization_id = $1
       ORDER BY pr.name ASC, p.plot_number ASC`,
      [user.active_org_id]
    ),
  ]);

  return (
    <>
      <div className="space-y-6">
        <PageHeader
          title="Real Estate Inventory"
          description={`Projects (${projectsRes.rows.length}) and Plot availability (${plotsRes.rows.length}).`}
          breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Real Estate' }]}
        />

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {plotsRes.rows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No plots added yet. Use <code className="bg-slate-100 px-1 rounded">/api/real-estate/projects</code> and <code className="bg-slate-100 px-1 rounded">/api/real-estate/plots</code> to add inventory.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-3 px-4">Project</th>
                  <th className="py-3 px-4">Plot #</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {plotsRes.rows.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-medium">{p.project_name}</td>
                    <td className="py-3 px-4">{p.plot_number}</td>
                    <td className="py-3 px-4">{p.size_katha}</td>
                    <td className="py-3 px-4">{p.price}</td>
                    <td className="py-3 px-4"><StatusBadge status={p.status} /></td>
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

export default function RealEstatePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Real Estate...</div>}>
      <RealEstateContent />
    </Suspense>
  );
}
