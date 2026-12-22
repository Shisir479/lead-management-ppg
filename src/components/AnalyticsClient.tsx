'use client';

export function AnalyticsClient({
  sourceStats,
  teamStats,
  followUpStats,
  isAgent,
}: {
  sourceStats: { source: string; total: number; converted: number; lost: number }[];
  teamStats: { full_name: string; total: number; converted: number }[];
  followUpStats: { overdue: number; upcoming: number; completed: number };
  isAgent: boolean;
}) {
  const totalLeads = sourceStats.reduce((s, r) => s + r.total, 0);
  const totalConverted = sourceStats.reduce((s, r) => s + r.converted, 0);
  const overallRate = totalLeads > 0 ? Math.round((totalConverted / totalLeads) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sales & Source Analytics</h1>
          <p className="text-sm text-slate-500">
            Live conversion metrics and follow-up tracking from PostgreSQL.
          </p>
        </div>
        <a
          href="/api/analytics/export"
          className="inline-flex items-center px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800 w-fit"
        >
          Export CSV
        </a>
      </div>

      {/* Top Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Conversion Rate</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{overallRate}%</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Overdue Follow-ups</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{followUpStats.overdue}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Upcoming Follow-ups</div>
          <div className="text-2xl font-bold text-blue-600 mt-1">{followUpStats.upcoming}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Completed Follow-ups</div>
          <div className="text-2xl font-bold text-slate-700 mt-1">{followUpStats.completed}</div>
        </div>
      </div>

      {/* Source Conversion Comparison */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="font-semibold text-slate-900 mb-4">Channel-wise Conversion</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                <th className="py-2 pr-4">Source</th>
                <th className="py-2 pr-4">Total</th>
                <th className="py-2 pr-4">Converted</th>
                <th className="py-2 pr-4">Lost</th>
                <th className="py-2">Conversion Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sourceStats.map((row) => {
                const rate = row.total > 0 ? Math.round((row.converted / row.total) * 100) : 0;
                return (
                  <tr key={row.source}>
                    <td className="py-2.5 pr-4 font-medium capitalize text-slate-800">
                      {row.source.replace(/_/g, ' ')}
                    </td>
                    <td className="py-2.5 pr-4">{row.total}</td>
                    <td className="py-2.5 pr-4 text-emerald-700">{row.converted}</td>
                    <td className="py-2.5 pr-4 text-rose-600">{row.lost}</td>
                    <td className="py-2.5 font-medium">{rate}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sales Team Performance (Admin/Manager only) */}
      {!isAgent && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Sales Team Performance</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-2 pr-4">Agent</th>
                  <th className="py-2 pr-4">Assigned Leads</th>
                  <th className="py-2 pr-4">Converted</th>
                  <th className="py-2">Conversion Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teamStats.map((row) => {
                  const rate = row.total > 0 ? Math.round((row.converted / row.total) * 100) : 0;
                  return (
                    <tr key={row.full_name}>
                      <td className="py-2.5 pr-4 font-medium text-slate-800">{row.full_name}</td>
                      <td className="py-2.5 pr-4">{row.total}</td>
                      <td className="py-2.5 pr-4 text-emerald-700">{row.converted}</td>
                      <td className="py-2.5 font-medium">{rate}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
