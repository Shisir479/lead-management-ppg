'use client';

import { useEffect, useState } from 'react';
import { Plus, Power, Trash2, Zap } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';

const ALLOWED_TRIGGERS = [
  'lead.created',
  'lead.assigned',
  'lead.status_changed',
  'lead.converted',
  'followup.created',
  'followup.overdue',
  'sale.plot_booked',
  'sale.order_created',
  'customer.created',
];

interface WorkflowRow {
  id: string;
  name: string;
  trigger_type: string;
  condition_logic: 'AND' | 'OR';
  is_active: boolean;
  created_at: string;
}

interface ExecutionRow {
  id: string;
  workflow_name: string;
  trigger_event: string;
  status: string;
  executed_at: string;
}

export function WorkflowsClient() {
  const [workflows, setWorkflows] = useState<WorkflowRow[]>([]);
  const [executions, setExecutions] = useState<ExecutionRow[]>([]);
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<string>('lead.created');
  const [logic, setLogic] = useState<'AND' | 'OR'>('AND');
  const [actionTitle, setActionTitle] = useState('New High-Priority Alert');
  const [saving, setSaving] = useState(false);

  async function load() {
    const res = await fetch('/api/workflows');
    if (res.ok) {
      const data = await res.json();
      setWorkflows(data.workflows || []);
      setExecutions(data.executions || []);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/workflows');
      if (res.ok && active) {
        const data = await res.json();
        setWorkflows(data.workflows || []);
        setExecutions(data.executions || []);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const res = await fetch('/api/workflows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        trigger_type: trigger,
        condition_logic: logic,
        conditions: [],
        actions: [{ type: 'notify_admin', params: { title: actionTitle } }],
      }),
    });
    if (res.ok) {
      setName('');
      await load();
    }
    setSaving(false);
  }

  async function toggleActive(wf: WorkflowRow) {
    await fetch('/api/workflows', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: wf.id, is_active: !wf.is_active }),
    });
    await load();
  }

  async function deleteWorkflow(id: string) {
    await fetch(`/api/workflows?id=${id}`, { method: 'DELETE' });
    await load();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workflow Automation"
        description="Build Trigger → Conditions → Actions rules with loop protection and execution logs."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Workflows' }]}
      />

      {/* Visual Builder */}
      <form
        onSubmit={handleCreate}
        className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
      >
        <h2 className="font-semibold text-slate-900 flex items-center gap-2 text-sm">
          <Zap className="w-4 h-4 text-blue-600" />
          Create Automation Rule
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Workflow name"
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm"
          />
          <select
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
          >
            {ALLOWED_TRIGGERS.map((t) => (
              <option key={t} value={t}>
                Trigger: {t}
              </option>
            ))}
          </select>
          <select
            value={logic}
            onChange={(e) => setLogic(e.target.value as 'AND' | 'OR')}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
          >
            <option value="AND">Conditions: Match ALL (AND)</option>
            <option value="OR">Conditions: Match ANY (OR)</option>
          </select>
          <input
            value={actionTitle}
            onChange={(e) => setActionTitle(e.target.value)}
            placeholder="Notification title"
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-60"
        >
          <Plus className="w-3.5 h-3.5" />
          {saving ? 'Creating...' : 'Create Workflow'}
        </button>
      </form>

      {/* Active Workflows */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="font-semibold text-slate-900 text-sm">Configured Workflows</h2>
          {workflows.length === 0 ? (
            <p className="text-xs text-slate-500">No workflows created yet.</p>
          ) : (
            <div className="space-y-2">
              {workflows.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{w.name}</div>
                    <div className="text-slate-500">
                      {w.trigger_type} • {w.condition_logic}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleActive(w)}
                      className={`p-1.5 rounded border ${
                        w.is_active
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-100 border-slate-200 text-slate-500'
                      }`}
                      title={w.is_active ? 'Active (click to pause)' : 'Paused (click to activate)'}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteWorkflow(w.id)}
                      className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50"
                      title="Delete workflow"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Execution History */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="font-semibold text-slate-900 text-sm">Execution History</h2>
          {executions.length === 0 ? (
            <p className="text-xs text-slate-500">No workflow executions recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {executions.map((e) => (
                <div
                  key={e.id}
                  className="flex justify-between p-2.5 rounded bg-slate-50 border border-slate-100"
                >
                  <span>
                    <strong>{e.workflow_name}</strong> ({e.trigger_event})
                  </span>
                  <span className="capitalize font-medium">{e.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
