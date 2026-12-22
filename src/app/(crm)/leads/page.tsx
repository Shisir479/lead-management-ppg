import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { LeadsClient } from '@/components/LeadsClient';
import type { Lead } from '@/types/crm';

async function LeadsContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  const leadsQuery =
    user.role === 'agent'
      ? `SELECT l.*, u.full_name AS assigned_agent_name
         FROM leads l LEFT JOIN users u ON u.id = l.assigned_agent_id
         WHERE l.assigned_agent_id = $1
         ORDER BY l.created_at DESC LIMIT 200`
      : `SELECT l.*, u.full_name AS assigned_agent_name
         FROM leads l LEFT JOIN users u ON u.id = l.assigned_agent_id
         ORDER BY l.created_at DESC LIMIT 200`;

  const leadsRes = await query<Lead & { assigned_agent_name?: string | null }>(
    leadsQuery,
    user.role === 'agent' ? [user.id] : []
  );

  const agentsRes =
    user.role === 'agent'
      ? { rows: [] }
      : await query<{ id: string; full_name: string; role: string }>(
          `SELECT id, full_name, role FROM users WHERE is_active = true ORDER BY full_name ASC`
        );

  return (
    <>
      <LeadsClient
        initialLeads={leadsRes.rows}
        agents={agentsRes.rows}
        currentUser={user}
      />
    </>
  );
}

export default function LeadsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading Leads...
        </div>
      }
    >
      <LeadsContent />
    </Suspense>
  );
}
