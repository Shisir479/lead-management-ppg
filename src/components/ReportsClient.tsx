'use client';

import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';

interface ReportData {
  leadSummary: {
    total: number;
    new_count: number;
    contacted_count: number;
    interested_count: number;
    converted_count: number;
    lost_count: number;
  };
  leadBySource: { source: string; total: number; converted: number }[];
  employeePerformance: {
    id: string;
    full_name: string;
    assigned_leads: number;
    converted_leads: number;
  }[];
  followUpSummary: { completed: number; pending: number; overdue: number };
  realEstate: {
    project_name: string;
    total_plots: number;
    available_plots: number;
    reserved_plots: number;
    sold_plots: number;
    sold_value: string;
  }[];
  ecommerce: {
    total_orders: number;
    paid_orders: number;
    cancelled_orders: number;
    total_revenue: string;
    collected_revenue: string;
  };
  auditLogs: { action: string; target_user_id: string; created_at: string }[];
}

export function ReportsClient() {
  const [data, setData] = useState<ReportData | null>(null);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [source, setSource] = useState('all');
  const [tab, setTab] = useState<'overview' | 'real_estate' | 'ecommerce' | 'audit'>('overview');

  async function fetchReports(s = start, e = end, src = source) {
    const params = new URLSearchParams();
    if (s) params.set('start', s);
    if (e) params.set('end', e);
    if (src !== 'all') params.set('source', src);
    const res = await fetch(`/api/reports?${params.toString()}`);
    if (res.ok) {
      setData(await res.json());
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/reports');
      if (res.ok && active) {
        setData(await res.json());
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading enterprise reports...</div>;
  }

  const exportUrl = `/api/analytics/export?${new URLSearchParams({
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
  }).toString()}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Enterprise Reports & Analytics</h1>
          <p className="text-sm text-slate-500">
            Real-time server-side aggregations across leads, sales, inventory, and audit logs.
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href={exportUrl}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel (CSV)
          </a>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 bg-white text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Start Date</label>
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">End Date</label>
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Lead Source</label>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm bg-white"
          >
            <option value="all">All Sources</option>
            <option value="facebook_lead_ads">Facebook Lead Ads</option>
            <option value="facebook_messenger">Facebook Messenger</option>
            <option value="instagram_dm">Instagram DM</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="tiktok_lead_gen">TikTok Lead Gen</option>
            <option value="website_form">Website Form</option>
            <option value="manual">Manual</option>
          </select>
        </div>
        <button
          onClick={() => fetchReports()}
          className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          Apply Filters
        </button>
      </div>

      {/* Report Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {(
          [
            { id: 'overview', label: 'Leads, Team & Follow-ups' },
            { id: 'real_estate', label: 'Real Estate Reports' },
            { id: 'ecommerce', label: 'E-commerce & Revenue' },
            { id: 'audit', label: 'Audit & Activity' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Total Leads', val: data.leadSummary.total },
              { label: 'New', val: data.leadSummary.new_count },
              { label: 'Contacted', val: data.leadSummary.contacted_count },
              { label: 'Interested', val: data.leadSummary.interested_count },
              { label: 'Converted', val: data.leadSummary.converted_count },
              { label: 'Lost', val: data.leadSummary.lost_count },
            ].map((k) => (
              <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="text-xs text-slate-500">{k.label}</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{k.val}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h2 className="font-semibold text-slate-900 mb-3">Campaign / Source Performance</h2>
              <div className="space-y-2 text-sm">
                {data.leadBySource.map((s) => (
                  <div key={s.source} className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="capitalize">{s.source.replace(/_/g, ' ')}</span>
                    <span className="font-medium">
                      {s.total} leads ({s.converted} converted)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h2 className="font-semibold text-slate-900 mb-3">Employee Performance</h2>
              <div className="space-y-2 text-sm">
                {data.employeePerformance.length === 0 ? (
                  <p className="text-xs text-slate-500">Team metrics restricted to Managers/Admins.</p>
                ) : (
                  data.employeePerformance.map((e) => (
                    <div key={e.id} className="flex justify-between py-1.5 border-b border-slate-100">
                      <span>{e.full_name}</span>
                      <span className="font-medium">
                        {e.assigned_leads} assigned • {e.converted_leads} converted
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'real_estate' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Project-wise Plot Inventory</h2>
          {data.realEstate.length === 0 ? (
            <p className="text-sm text-slate-500">No Real Estate projects found.</p>
          ) : (
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-2">Project</th>
                  <th className="py-2">Total</th>
                  <th className="py-2">Available</th>
                  <th className="py-2">Reserved</th>
                  <th className="py-2">Sold</th>
                  <th className="py-2">Sold Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.realEstate.map((r) => (
                  <tr key={r.project_name}>
                    <td className="py-2.5 font-medium">{r.project_name}</td>
                    <td className="py-2.5">{r.total_plots}</td>
                    <td className="py-2.5 text-emerald-700">{r.available_plots}</td>
                    <td className="py-2.5 text-amber-700">{r.reserved_plots}</td>
                    <td className="py-2.5 text-blue-700">{r.sold_plots}</td>
                    <td className="py-2.5 font-medium">{r.sold_value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'ecommerce' && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Total Orders</div>
            <div className="text-2xl font-bold mt-1">{data.ecommerce.total_orders}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Paid Orders</div>
            <div className="text-2xl font-bold text-emerald-600 mt-1">{data.ecommerce.paid_orders}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Total Revenue</div>
            <div className="text-2xl font-bold mt-1">{data.ecommerce.total_revenue}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Collected Revenue</div>
            <div className="text-2xl font-bold text-blue-600 mt-1">{data.ecommerce.collected_revenue}</div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-3">Permission Audit Logs</h2>
          {data.auditLogs.length === 0 ? (
            <p className="text-sm text-slate-500">No permission audit events recorded.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.auditLogs.map((a, i) => (
                <div key={i} className="p-2.5 rounded bg-slate-50 border border-slate-100">
                  Action: <strong>{a.action}</strong> • Target: {a.target_user_id} •{' '}
                  {new Date(a.created_at).toLocaleString()}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
