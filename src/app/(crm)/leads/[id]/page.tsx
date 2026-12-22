import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { LeadDetailClient } from '@/components/LeadDetailClient';
import type { FollowUp, Lead, LeadMessage, LeadNote } from '@/types/crm';

async function LeadDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  const { id } = await params;
  const leadRes = await query<Lead & { assigned_agent_name?: string | null }>(
    `SELECT l.*, u.full_name AS assigned_agent_name
     FROM leads l
     LEFT JOIN users u ON u.id = l.assigned_agent_id
     WHERE l.id = $1`,
    [id]
  );

  const lead = leadRes.rows[0];
  if (!lead) notFound();
  if (user.role === 'agent' && lead.assigned_agent_id !== user.id) {
    redirect('/leads');
  }

  const [notesRes, messagesRes, followUpsRes, agentsRes] = await Promise.all([
    query<LeadNote & { author_name?: string | null }>(
      `SELECT n.*, u.full_name AS author_name
       FROM lead_notes n
       LEFT JOIN users u ON u.id = n.author_id
       WHERE n.lead_id = $1
       ORDER BY n.created_at DESC`,
      [id]
    ),
    query<LeadMessage>(
      `SELECT * FROM lead_messages WHERE lead_id = $1 ORDER BY created_at ASC`,
      [id]
    ),
    query<FollowUp>(
      `SELECT * FROM follow_ups WHERE lead_id = $1 ORDER BY is_completed ASC, due_at ASC`,
      [id]
    ),
    user.role === 'agent'
      ? Promise.resolve({ rows: [] })
      : query<{ id: string; full_name: string; role: string }>(
          `SELECT id, full_name, role FROM users WHERE is_active = true ORDER BY full_name ASC`
        ),
  ]);

  return (
    <>
      <LeadDetailClient
        initialLead={lead}
        initialNotes={notesRes.rows}
        initialMessages={messagesRes.rows}
        initialFollowUps={followUpsRes.rows}
        agents={agentsRes.rows}
        currentUser={user}
      />
    </>
  );
}

export default function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading Lead Details...
        </div>
      }
    >
      <LeadDetailContent params={params} />
    </Suspense>
  );
}
