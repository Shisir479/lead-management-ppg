'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BellRing, Calendar, CheckCircle2, Clock } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface FollowUpRow {
  id: string;
  lead_id: string;
  lead_name: string;
  assigned_agent_name: string | null;
  title: string;
  priority: string;
  followup_type: string;
  status: string;
  due_at: string;
  missed_count: number;
}

interface FollowUpStats {
  today: number;
  upcoming: number;
  overdue: number;
  completed: number;
  completionRate: number;
}

export function FollowUpsClient() {
  const [items, setItems] = useState<FollowUpRow[]>([]);
  const [stats, setStats] = useState<FollowUpStats>({
    today: 0,
    upcoming: 0,
    overdue: 0,
    completed: 0,
    completionRate: 0,
  });
  const [filter, setFilter] = useState<'all' | 'today' | 'upcoming' | 'overdue' | 'completed'>('all');
  const [priority, setPriority] = useState('all');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [reminderMsg, setReminderMsg] = useState('');

  async function load(f = filter, p = priority) {
    const params = new URLSearchParams({ filter: f, priority: p });
    const res = await fetch(`/api/follow-ups?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setItems(data.followUps || []);
      setStats(data.stats);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const params = new URLSearchParams({ filter, priority });
      const res = await fetch(`/api/follow-ups?${params.toString()}`);
      if (res.ok && active) {
        const data = await res.json();
        setItems(data.followUps || []);
        setStats(data.stats);
      }
    })();
    return () => {
      active = false;
    };
  }, [filter, priority]);

  async function markComplete(id: string) {
    const res = await fetch('/api/follow-ups', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'completed' }),
    });
    if (res.ok) await load();
  }

  async function runOverdueCheck() {
    const res = await fetch('/api/follow-ups/check-overdue', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setReminderMsg(`Checked ${data.checked} overdue follow-ups; sent ${data.notified} new reminders.`);
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Follow-up & Sales Automation"
        description="Track today's, upcoming, and overdue follow-ups with automated reminders."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Follow-ups' }]}
        actions={
          <button
            onClick={runOverdueCheck}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800"
          >
            <BellRing className="w-3.5 h-3.5" />
            Check Overdue Reminders
          </button>
        }
      />

      {reminderMsg && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
          {reminderMsg}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Due Today" value={stats.today} icon={Calendar} accent="blue" />
        <StatCard label="Upcoming" value={stats.upcoming} icon={Clock} accent="purple" />
        <StatCard label="Overdue" value={stats.overdue} icon={AlertTriangle} accent="rose" />
        <StatCard
          label="Completion Rate"
          value={`${stats.completionRate}%`}
          subtitle={`${stats.completed} completed`}
          icon={CheckCircle2}
          accent="emerald"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1">
          {(['all', 'today', 'upcoming', 'overdue', 'completed'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition ${
                filter === t ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1">
            {(['list', 'calendar'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setViewMode(m)}
                className={`px-2.5 py-1 rounded text-xs font-medium capitalize ${
                  viewMode === m ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      {/* Follow-up List or Calendar */}
      {viewMode === 'calendar' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h2 className="font-semibold text-sm text-slate-900">Scheduled Follow-up Calendar</h2>
          {items.length === 0 ? (
            <p className="text-xs text-slate-500">No follow-ups scheduled.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map((f) => (
                <div key={f.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs space-y-1">
                  <div className="font-semibold text-slate-900">
                    {new Date(f.due_at).toLocaleDateString()} • {new Date(f.due_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className="text-slate-700">{f.title}</div>
                  <Link href={`/leads/${f.lead_id}`} className="text-blue-600 hover:underline block">
                    {f.lead_name}
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No follow-ups match the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-3 px-4">Follow-up</th>
                  <th className="py-3 px-4">Lead</th>
                  <th className="py-3 px-4">Type / Priority</th>
                  <th className="py-3 px-4">Due</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">{f.title}</td>
                    <td className="py-3 px-4">
                      <Link href={`/leads/${f.lead_id}`} className="text-blue-600 hover:underline">
                        {f.lead_name}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-xs capitalize text-slate-600">
                      {f.followup_type.replace(/_/g, ' ')} • {f.priority}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {new Date(f.due_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={f.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {f.status === 'pending' && (
                        <button
                          onClick={() => markComplete(f.id)}
                          className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium hover:bg-emerald-100"
                        >
                          Complete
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
      )}
    </div>
  );
}
