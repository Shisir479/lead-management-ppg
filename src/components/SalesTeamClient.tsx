'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, UserCheck, AlertOctagon } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface RejectionRow {
  id: string;
  lead_id: string;
  lead_name: string;
  rejected_by_name: string | null;
  reason: string;
  details: string | null;
  review_status: string;
  created_at: string;
}

interface AgentOption {
  id: string;
  full_name: string;
  role: string;
}

export function SalesTeamClient() {
  const [rejections, setRejections] = useState<RejectionRow[]>([]);
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [targetAgent, setTargetAgent] = useState('');
  const [reason, setReason] = useState('Reassigned after manager review');
  const [msg, setMsg] = useState('');

  async function load() {
    const [rejRes, agRes] = await Promise.all([
      fetch('/api/sales-team/reassignments'),
      fetch('/api/users/agents'),
    ]);
    if (rejRes.ok) {
      const d = await rejRes.json();
      setRejections(d.rejections || []);
    }
    if (agRes.ok) {
      const d = await agRes.json();
      setAgents(d.agents || []);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const [rejRes, agRes] = await Promise.all([
        fetch('/api/sales-team/reassignments'),
        fetch('/api/users/agents'),
      ]);
      if (active) {
        if (rejRes.ok) setRejections((await rejRes.json()).rejections || []);
        if (agRes.ok) setAgents((await agRes.json()).agents || []);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function reassignLead(leadId: string) {
    if (!targetAgent) return;
    const res = await fetch('/api/sales-team/reassignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lead_ids: [leadId],
        to_agent_id: targetAgent,
        reason,
      }),
    });
    if (res.ok) {
      setMsg('Lead reassigned and agent notified.');
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Team & Rejection Review"
        description="Review rejected leads, monitor team assignments, and reassign leads."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Sales Team' }]}
      />

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          {msg}
        </div>
      )}

      {/* Reassignment Controls */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-3 items-center">
        <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
          <UserCheck className="w-4 h-4 text-blue-600" />
          Reassign Target:
        </span>
        <select
          value={targetAgent}
          onChange={(e) => setTargetAgent(e.target.value)}
          className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
        >
          <option value="">Select Agent...</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.full_name} ({a.role})
            </option>
          ))}
        </select>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reassignment reason"
          className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
        />
      </div>

      {/* Rejections Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-rose-600" />
          <h2 className="font-semibold text-sm text-slate-900">Rejected Leads Queue</h2>
        </div>

        {rejections.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No rejected leads pending review.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-3 px-4">Lead</th>
                  <th className="py-3 px-4">Rejected By</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rejections.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-medium">
                      <Link href={`/leads/${r.lead_id}`} className="text-blue-600 hover:underline">
                        {r.lead_name}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {r.rejected_by_name || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {r.reason} {r.details ? `— ${r.details}` : ''}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={r.review_status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {r.review_status === 'pending_review' && (
                        <button
                          disabled={!targetAgent}
                          onClick={() => reassignLead(r.lead_id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium hover:bg-blue-100 disabled:opacity-50"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Reassign
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
