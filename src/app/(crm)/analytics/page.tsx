import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { AnalyticsClient } from '@/components/AnalyticsClient';

async function AnalyticsContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  const isAgent = user.role === 'agent';
  const whereAgent = isAgent ? 'WHERE l.assigned_agent_id = $1' : '';
  const params = isAgent ? [user.id] : [];

  const [sourceStatsRes, teamStatsRes, followUpStatsRes] = await Promise.all([
    query<{ source: string; total: number; converted: number; lost: number }>(
      `SELECT l.source,
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE l.status = 'converted')::int AS converted,
        COUNT(*) FILTER (WHERE l.status = 'lost')::int AS lost
       FROM leads l
       ${whereAgent}
       GROUP BY l.source
       ORDER BY total DESC`,
      params
    ),
    isAgent
      ? Promise.resolve({ rows: [] })
      : query<{ full_name: string; total: number; converted: number }>(
          `SELECT u.full_name,
            COUNT(l.id)::int AS total,
            COUNT(l.id) FILTER (WHERE l.status = 'converted')::int AS converted
           FROM users u
           LEFT JOIN leads l ON l.assigned_agent_id = u.id
           WHERE u.is_active = true
           GROUP BY u.id, u.full_name
           ORDER BY total DESC`
        ),
    query<{ overdue: number; upcoming: number; completed: number }>(
      `SELECT
        COUNT(*) FILTER (WHERE f.is_completed = false AND f.due_at < NOW())::int AS overdue,
        COUNT(*) FILTER (WHERE f.is_completed = false AND f.due_at >= NOW())::int AS upcoming,
        COUNT(*) FILTER (WHERE f.is_completed = true)::int AS completed
       FROM follow_ups f
       JOIN leads l ON l.id = f.lead_id
       ${whereAgent}`,
      params
    ),
  ]);

  return (
    <>
      <AnalyticsClient
        sourceStats={sourceStatsRes.rows}
        teamStats={teamStatsRes.rows}
        followUpStats={followUpStatsRes.rows[0] || { overdue: 0, upcoming: 0, completed: 0 }}
        isAgent={isAgent}
      />
    </>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading Analytics...
        </div>
      }
    >
      <AnalyticsContent />
    </Suspense>
  );
}
