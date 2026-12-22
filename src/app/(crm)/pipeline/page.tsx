import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { PipelineClient } from '@/components/PipelineClient';
import type { Lead } from '@/types/crm';

async function PipelineContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  const sql =
    user.role === 'agent'
      ? `SELECT l.*, u.full_name AS assigned_agent_name
         FROM leads l LEFT JOIN users u ON u.id = l.assigned_agent_id
         WHERE l.assigned_agent_id = $1
         ORDER BY l.updated_at DESC LIMIT 200`
      : `SELECT l.*, u.full_name AS assigned_agent_name
         FROM leads l LEFT JOIN users u ON u.id = l.assigned_agent_id
         ORDER BY l.updated_at DESC LIMIT 200`;

  const res = await query<
    Lead & { assigned_agent_name?: string | null; lead_score?: number; priority?: string }
  >(sql, user.role === 'agent' ? [user.id] : []);

  return (
    <>
      <PipelineClient initialLeads={res.rows} />
    </>
  );
}

export default function PipelinePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading Pipeline...
        </div>
      }
    >
      <PipelineContent />
    </Suspense>
  );
}
