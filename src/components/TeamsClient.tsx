'use client';

import { useEffect, useState } from 'react';
import { Users, UserPlus, CheckSquare } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { UserRole } from '@/types/crm';

interface TeamRow {
  id: string;
  name: string;
  leader_name: string | null;
  member_count: number;
  total_leads: number;
  unassigned_leads: number;
  is_active: boolean;
}

interface TeamLead {
  id: string;
  name: string;
  phone: string | null;
  source: string;
  status: string;
  assigned_agent_name: string | null;
}

interface TeamMember {
  id: string;
  full_name: string;
  current_workload: number;
}

export function TeamsClient({ userRole }: { userRole: UserRole }) {
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [teamLeads, setTeamLeads] = useState<TeamLead[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(new Set());
  const [targetAgentId, setTargetAgentId] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [msg, setMsg] = useState('');

  async function loadTeams() {
    const res = await fetch('/api/teams');
    if (res.ok) {
      const d = await res.json();
      setTeams(d.teams || []);
    }
  }

  async function loadTeamDetails(teamId: string) {
    setSelectedTeamId(teamId);
    setSelectedLeadIds(new Set());
    const res = await fetch(`/api/teams/${teamId}/distribute`);
    if (res.ok) {
      const d = await res.json();
      setTeamLeads(d.leads || []);
      setMembers(d.members || []);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/teams');
      if (res.ok && active) {
        const d = await res.json();
        setTeams(d.teams || []);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    const res = await fetch('/api/teams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newTeamName.trim() }),
    });
    if (res.ok) {
      setNewTeamName('');
      setMsg('Sales team created.');
      await loadTeams();
    }
  }

  async function handleDistribute() {
    if (!selectedTeamId || !targetAgentId || selectedLeadIds.size === 0) return;
    const res = await fetch(`/api/teams/${selectedTeamId}/distribute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent_id: targetAgentId,
        lead_ids: Array.from(selectedLeadIds),
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setMsg(`Distributed ${d.assigned} lead(s) to agent.`);
      await loadTeamDetails(selectedTeamId);
      await loadTeams();
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Teams & Lead Distribution"
        description="Hierarchical Level 1 (Team) and Level 2 (Team Leader → Agent) lead distribution."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Teams' }]}
      />

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          {msg}
        </div>
      )}

      {userRole === 'admin' && (
        <form
          onSubmit={handleCreateTeam}
          className="bg-white rounded-xl border border-slate-200 p-4 flex gap-3 items-center"
        >
          <input
            value={newTeamName}
            onChange={(e) => setNewTeamName(e.target.value)}
            placeholder="New team name (e.g. Dhaka Sales Team)"
            className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Create Team
          </button>
        </form>
      )}

      {/* Teams Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {teams.map((t) => (
          <button
            key={t.id}
            onClick={() => loadTeamDetails(t.id)}
            className={`text-left p-4 rounded-xl border transition ${
              selectedTeamId === t.id
                ? 'bg-blue-50 border-blue-300'
                : 'bg-white border-slate-200 hover:bg-slate-50'
            }`}
          >
            <div className="font-semibold text-sm text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" />
              {t.name}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Leader: {t.leader_name || 'Unappointed'} • {t.member_count} agents
            </div>
            <div className="text-xs text-slate-700 mt-2 font-medium">
              {t.total_leads} leads ({t.unassigned_leads} unassigned)
            </div>
          </button>
        ))}
      </div>

      {/* Team Leader Distribution Console */}
      {selectedTeamId && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-sm text-slate-900 flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-blue-600" />
              Team Lead Distribution ({selectedLeadIds.size} selected)
            </h2>
            <div className="flex gap-2">
              <select
                value={targetAgentId}
                onChange={(e) => setTargetAgentId(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="">Select Team Agent...</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.current_workload} leads)
                  </option>
                ))}
              </select>
              <button
                disabled={!targetAgentId || selectedLeadIds.size === 0}
                onClick={handleDistribute}
                className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium disabled:opacity-50"
              >
                Distribute Selected
              </button>
            </div>
          </div>

          {teamLeads.length === 0 ? (
            <p className="text-xs text-slate-500">No leads allocated to this team yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 pr-3">Select</th>
                    <th className="py-2 pr-3">Lead</th>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Assigned Agent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teamLeads.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 pr-3">
                        <input
                          type="checkbox"
                          checked={selectedLeadIds.has(l.id)}
                          onChange={() => {
                            const next = new Set(selectedLeadIds);
                            if (next.has(l.id)) next.delete(l.id);
                            else next.add(l.id);
                            setSelectedLeadIds(next);
                          }}
                        />
                      </td>
                      <td className="py-2 pr-3 font-medium text-slate-900">{l.name}</td>
                      <td className="py-2 pr-3 capitalize">{l.source.replace(/_/g, ' ')}</td>
                      <td className="py-2 pr-3">
                        <StatusBadge status={l.status} />
                      </td>
                      <td className="py-2 text-slate-600">
                        {l.assigned_agent_name || 'Unassigned'}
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
