import { query } from '@/lib/db';
import type { SessionUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { computeLeadScore } from '@/lib/scoring';
import type { Lead } from '@/types/crm';

export interface ExplainableScore {
  score: number;
  category: 'Hot' | 'Warm' | 'Cold';
  factors: string[];
  conversionProbability: number;
  confidence: 'high' | 'medium' | 'low';
}

export function explainLeadScore(
  lead: Pick<
    Lead,
    | 'phone'
    | 'email'
    | 'budget'
    | 'location'
    | 'interested_product_or_project'
    | 'status'
    | 'source'
  >
): ExplainableScore {
  const { score } = computeLeadScore(lead);
  const factors: string[] = [];

  if (lead.phone) factors.push('+20 Phone number provided');
  if (lead.email) factors.push('+15 Email address provided');
  if (lead.budget) factors.push('+20 Budget specified');
  if (lead.location) factors.push('+10 Location specified');
  if (lead.interested_product_or_project) factors.push('+10 Specific product/project interest');
  if (lead.status === 'interested') factors.push('+20 Interested pipeline stage');
  if (lead.status === 'contacted') factors.push('+10 Contacted pipeline stage');
  if (lead.status === 'converted') factors.push('+25 Converted');
  if (lead.status === 'lost') factors.push('-20 Marked as lost');

  const category: 'Hot' | 'Warm' | 'Cold' =
    score >= 60 ? 'Hot' : score >= 30 ? 'Warm' : 'Cold';

  const conversionProbability =
    lead.status === 'converted'
      ? 100
      : lead.status === 'lost'
      ? 0
      : Math.min(90, Math.max(5, Math.round(score * 0.85)));

  const confidence: 'high' | 'medium' | 'low' =
    factors.length >= 4 ? 'high' : factors.length >= 2 ? 'medium' : 'low';

  return { score, category, factors, conversionProbability, confidence };
}

export async function recommendBestAgent(organizationId: string) {
  const res = await query<{
    id: string;
    full_name: string;
    open_leads: number;
  }>(
    `SELECT u.id, u.full_name,
       COUNT(l.id) FILTER (WHERE l.status IN ('new','contacted','interested'))::int AS open_leads
     FROM users u
     JOIN organization_members m ON m.user_id = u.id
     LEFT JOIN leads l ON l.assigned_agent_id = u.id AND l.organization_id = $1
     WHERE m.organization_id = $1 AND m.role = 'agent' AND u.is_active = true
     GROUP BY u.id, u.full_name
     ORDER BY open_leads ASC, u.full_name ASC`,
    [organizationId]
  );

  return {
    recommendedAgent: res.rows[0] || null,
    workload: res.rows,
  };
}

/**
 * Controlled, parameterized CRM AI Chat Assistant.
 * Never generates raw SQL from user input; enforces organization_id and RBAC.
 */
export async function answerCrmQuestion(question: string, user: SessionUser): Promise<string> {
  if (!user.active_org_id) return 'No active organization selected.';

  const q = question.toLowerCase();
  const canViewTeam =
    user.role === 'admin' || hasPermission(user.permissions, 'analytics.view_team');

  if (q.includes('month') || q.includes('how many leads')) {
    const params: unknown[] = [user.active_org_id];
    const agentFilter = canViewTeam ? '' : `AND assigned_agent_id = $2`;
    if (!canViewTeam) params.push(user.id);

    const res = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM leads
       WHERE organization_id = $1 ${agentFilter}
         AND created_at >= date_trunc('month', NOW())`,
      params
    );
    return `There are ${res.rows[0]?.count ?? 0} leads created this month in your accessible scope.`;
  }

  if (q.includes('employee') || q.includes('converted the most')) {
    if (!canViewTeam) {
      return 'Team-wide employee performance is restricted to Managers and Admins.';
    }
    const res = await query<{ full_name: string; converted: number }>(
      `SELECT u.full_name, COUNT(l.id)::int AS converted
       FROM users u
       JOIN leads l ON l.assigned_agent_id = u.id
       WHERE l.organization_id = $1 AND l.status = 'converted'
       GROUP BY u.id, u.full_name
       ORDER BY converted DESC LIMIT 1`,
      [user.active_org_id]
    );
    if (res.rows.length === 0) return 'No converted leads recorded yet.';
    return `Top converting employee: ${res.rows[0].full_name} (${res.rows[0].converted} converted leads).`;
  }

  if (q.includes('project') || q.includes('real estate')) {
    const res = await query<{ name: string; sold: number }>(
      `SELECT pr.name, COUNT(p.id) FILTER (WHERE p.status = 'sold')::int AS sold
       FROM real_estate_projects pr
       LEFT JOIN real_estate_plots p ON p.project_id = pr.id
       WHERE pr.organization_id = $1
       GROUP BY pr.id, pr.name ORDER BY sold DESC LIMIT 1`,
      [user.active_org_id]
    );
    if (res.rows.length === 0) return 'No Real Estate projects found yet.';
    return `Strongest project: ${res.rows[0].name} (${res.rows[0].sold} sold plots).`;
  }

  if (q.includes('follow-up') || q.includes('followup') || q.includes('overdue')) {
    const params: unknown[] = [user.active_org_id];
    const agentFilter = canViewTeam ? '' : `AND assigned_agent_id = $2`;
    if (!canViewTeam) params.push(user.id);

    const res = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM follow_ups
       WHERE organization_id = $1 ${agentFilter} AND is_completed = false AND due_at < NOW()`,
      params
    );
    return `There are currently ${res.rows[0]?.count ?? 0} overdue follow-ups.`;
  }

  if (q.includes('outstanding') || q.includes('collection') || q.includes('revenue')) {
    const res = await query<{ total: string; collected: string }>(
      `SELECT
        COALESCE(SUM(total_amount), 0)::numeric AS total,
        COALESCE(SUM(total_amount) FILTER (WHERE payment_status = 'paid'), 0)::numeric AS collected
       FROM ecommerce_orders WHERE organization_id = $1`,
      [user.active_org_id]
    );
    const total = Number(res.rows[0]?.total || 0);
    const collected = Number(res.rows[0]?.collected || 0);
    return `E-commerce Revenue: ${total}, Collected: ${collected}, Outstanding: ${total - collected}.`;
  }

  return 'I can answer questions about: leads this month, top converting employee, strongest real estate project, overdue follow-ups, and outstanding collection.';
}
