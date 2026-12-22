'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { Lead, LeadStatus } from '@/types/crm';

type PipelineLead = Lead & {
  assigned_agent_name?: string | null;
  lead_score?: number;
  priority?: string;
};

const COLUMNS: { id: LeadStatus; title: string; color: string }[] = [
  { id: 'new', title: 'New', color: 'border-t-blue-500' },
  { id: 'contacted', title: 'Contacted', color: 'border-t-amber-500' },
  { id: 'interested', title: 'Interested', color: 'border-t-purple-500' },
  { id: 'converted', title: 'Converted', color: 'border-t-emerald-500' },
  { id: 'lost', title: 'Lost', color: 'border-t-rose-500' },
];

export function PipelineClient({ initialLeads }: { initialLeads: PipelineLead[] }) {
  const [leads, setLeads] = useState<PipelineLead[]>(initialLeads);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  async function moveLead(leadId: string, nextStatus: LeadStatus) {
    setUpdatingId(leadId);
    try {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? { ...l, status: nextStatus } : l))
        );
      }
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Lead Pipeline</h1>
        <p className="text-sm text-slate-500">
          Kanban view of your sales pipeline. Change status directly on any card.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {COLUMNS.map((col) => {
          const colLeads = leads.filter((l) => l.status === col.id);
          return (
            <div
              key={col.id}
              className={`bg-white rounded-xl border border-slate-200 border-t-4 ${col.color} p-3 flex flex-col min-h-[420px]`}
            >
              <div className="flex items-center justify-between mb-3 px-1">
                <h2 className="font-semibold text-sm text-slate-800">{col.title}</h2>
                <span className="text-xs font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                  {colLeads.length}
                </span>
              </div>

              <div className="space-y-2.5 flex-1">
                {colLeads.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">No leads</p>
                ) : (
                  colLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/leads/${lead.id}`}
                          className="font-medium text-sm text-blue-600 hover:underline leading-tight"
                        >
                          {lead.name}
                        </Link>
                        {typeof lead.lead_score === 'number' && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                            {lead.lead_score}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {lead.interested_product_or_project || lead.source.replace(/_/g, ' ')}
                      </div>
                      <select
                        disabled={updatingId === lead.id}
                        value={lead.status}
                        onChange={(e) => moveLead(lead.id, e.target.value as LeadStatus)}
                        className="w-full px-2 py-1 border border-slate-200 rounded text-xs bg-white text-slate-700"
                      >
                        {COLUMNS.map((c) => (
                          <option key={c.id} value={c.id}>
                            Move to: {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
