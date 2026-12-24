'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Calendar, CheckCircle2, Clock, MessageSquare, Send } from 'lucide-react';
import { formatDhakaDateTime } from '@/lib/date-utils';
import type { SessionUser } from '@/lib/auth';
import type { FollowUp, Lead, LeadMessage, LeadNote, LeadStatus } from '@/types/crm';

type LeadWithAgent = Lead & {
  assigned_agent_name?: string | null;
  source_created_at?: string | null;
  assigned_at?: string | null;
  first_contact_at?: string | null;
  last_followup_at?: string | null;
};
type NoteWithAuthor = LeadNote & { author_name?: string | null };

export function LeadDetailClient({
  initialLead,
  initialNotes,
  initialMessages,
  initialFollowUps,
  agents,
  currentUser,
}: {
  initialLead: LeadWithAgent;
  initialNotes: NoteWithAuthor[];
  initialMessages: LeadMessage[];
  initialFollowUps: FollowUp[];
  agents: { id: string; full_name: string; role: string }[];
  currentUser: SessionUser;
}) {
  const [lead, setLead] = useState<LeadWithAgent>(initialLead);
  const [notes, setNotes] = useState<NoteWithAuthor[]>(initialNotes);
  const [followUps, setFollowUps] = useState<FollowUp[]>(initialFollowUps);

  const [noteText, setNoteText] = useState('');
  const [followTitle, setFollowTitle] = useState('');
  const [followDue, setFollowDue] = useState('');

  async function updateLeadField(patch: Record<string, unknown>) {
    const res = await fetch(`/api/leads/${lead.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const detailRes = await fetch(`/api/leads/${lead.id}`);
      if (detailRes.ok) {
        const d = await detailRes.json();
        setLead(d.lead);
        setNotes(d.notes);
      }
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim()) return;
    const res = await fetch(`/api/leads/${lead.id}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: noteText }),
    });
    if (res.ok) {
      const data = await res.json();
      setNotes([{ ...data.note, author_name: currentUser.full_name }, ...notes]);
      setNoteText('');
    }
  }

  async function handleAddFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!followTitle.trim() || !followDue) return;
    const res = await fetch(`/api/leads/${lead.id}/follow-ups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: followTitle, due_at: followDue }),
    });
    if (res.ok) {
      const data = await res.json();
      setFollowUps([...followUps, data.followUp]);
      setFollowTitle('');
      setFollowDue('');
    }
  }

  async function toggleFollowUp(fu: FollowUp) {
    const res = await fetch(`/api/leads/${lead.id}/follow-ups`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ follow_up_id: fu.id, is_completed: !fu.is_completed }),
    });
    if (res.ok) {
      const data = await res.json();
      setFollowUps(followUps.map((f) => (f.id === fu.id ? data.followUp : f)));
    }
  }

  const now = new Date();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/leads"
          className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Leads
        </Link>
      </div>

      {/* Top Lead Summary */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{lead.name}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {lead.phone || 'No phone'} • {lead.email || 'No email'} •{' '}
            <span className="capitalize">{lead.business_category.replace('_', ' ')}</span>
          </p>
          <div className="flex flex-wrap gap-2 mt-3">
            <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-medium">
              Original Source: {lead.source.replace(/_/g, ' ')}
            </span>
            {lead.external_id && (
              <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 text-xs">
                ID: {lead.external_id}
              </span>
            )}
            {Array.isArray(lead.additional_sources) && lead.additional_sources.length > 0 && (
              <span className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-700 text-xs font-medium">
                +{lead.additional_sources.length} merged source(s)
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Status</label>
            <select
              value={lead.status}
              onChange={(e) => updateLeadField({ status: e.target.value as LeadStatus })}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="interested">Interested</option>
              <option value="converted">Converted</option>
              <option value="lost">Lost</option>
            </select>
          </div>

          {currentUser.role !== 'agent' && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Assigned Agent
              </label>
              <select
                value={lead.assigned_agent_id || ''}
                onChange={(e) =>
                  updateLeadField({ assigned_agent_id: e.target.value || null })
                }
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="">Unassigned</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Details & Follow-ups */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-sm">
            <h2 className="font-semibold text-slate-900">Lead Information</h2>
            <div>
              <span className="text-slate-500">Interested In:</span>{' '}
              <span className="font-medium text-slate-900">
                {lead.interested_product_or_project || '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Budget:</span>{' '}
              <span className="font-medium text-slate-900">{lead.budget || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500">Location:</span>{' '}
              <span className="font-medium text-slate-900">{lead.location || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500">Initial Message:</span>
              <p className="mt-1 text-slate-700 bg-slate-50 p-3 rounded-lg text-xs">
                {lead.raw_message || 'No initial message.'}
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 space-y-1 text-xs">
              <div className="font-semibold text-slate-800">Lead Timeline (Asia/Dhaka)</div>
              <div>Source Created: {formatDhakaDateTime(lead.source_created_at)}</div>
              <div>CRM Received: {formatDhakaDateTime(lead.created_at)}</div>
              <div>Assigned At: {formatDhakaDateTime(lead.assigned_at)}</div>
              <div>First Contact: {formatDhakaDateTime(lead.first_contact_at)}</div>
              <div>Last Follow-up: {formatDhakaDateTime(lead.last_followup_at)}</div>
            </div>
          </div>

          {/* Follow-up Reminders */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              Follow-up Reminders
            </h2>

            <form onSubmit={handleAddFollowUp} className="space-y-2">
              <input
                type="text"
                required
                value={followTitle}
                onChange={(e) => setFollowTitle(e.target.value)}
                placeholder="e.g. Call for site visit"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
              <input
                type="datetime-local"
                required
                value={followDue}
                onChange={(e) => setFollowDue(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
              <button
                type="submit"
                className="w-full py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800"
              >
                Schedule Follow-up
              </button>
            </form>

            <div className="space-y-2">
              {followUps.length === 0 ? (
                <p className="text-xs text-slate-500">No follow-ups scheduled.</p>
              ) : (
                followUps.map((fu) => {
                  const overdue = !fu.is_completed && new Date(fu.due_at) < now;
                  return (
                    <div
                      key={fu.id}
                      onClick={() => toggleFollowUp(fu)}
                      className={`p-3 rounded-lg border cursor-pointer flex items-start gap-2.5 text-xs ${
                        fu.is_completed
                          ? 'bg-slate-50 border-slate-200 text-slate-400 line-through'
                          : overdue
                          ? 'bg-rose-50 border-rose-200 text-rose-800'
                          : 'bg-blue-50 border-blue-200 text-blue-900'
                      }`}
                    >
                      {fu.is_completed ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                      ) : (
                        <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-medium">{fu.title}</div>
                        <div className="text-[11px] opacity-80">
                          {new Date(fu.due_at).toLocaleString()} {overdue ? '(Overdue)' : ''}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Notes & Activity + Messages */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-semibold text-slate-900">Internal Notes & Activity History</h2>
            <form onSubmit={handleAddNote} className="flex gap-2">
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add a note about this lead..."
                className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
              >
                <Send className="w-3.5 h-3.5" />
                Add
              </button>
            </form>

            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {notes.length === 0 ? (
                <p className="text-xs text-slate-500">No notes or activity yet.</p>
              ) : (
                notes.map((n) => (
                  <div key={n.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-sm">
                    <p className="text-slate-800">{n.note}</p>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {n.author_name || 'System'} • {new Date(n.created_at).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-600" />
              Message History
            </h2>
            {initialMessages.length === 0 ? (
              <p className="text-xs text-slate-500">No conversation messages recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {initialMessages.map((m) => (
                  <div key={m.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-sm">
                    <div className="text-xs font-medium text-slate-500 mb-1">
                      {m.source.replace(/_/g, ' ')} • {m.direction}
                    </div>
                    <p className="text-slate-800">{m.message_text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
