import { query } from '@/lib/db';
import type { SessionUser } from '@/lib/auth';
import type { BusinessCategory, Lead, LeadSource, LeadStatus } from '@/types/crm';

export interface DashboardStats {
  total: number;
  new: number;
  contacted: number;
  interested: number;
  converted: number;
  lost: number;
}

export interface SourceBreakdownItem {
  source: LeadSource;
  count: number;
}

export interface DashboardData {
  stats: DashboardStats;
  sourceBreakdown: SourceBreakdownItem[];
  leads: (Lead & { assigned_agent_name?: string | null })[];
}

export async function getDashboardData(
  user: SessionUser,
  filters?: {
    category?: BusinessCategory | 'all';
    status?: LeadStatus | 'all';
    source?: LeadSource | 'all';
    search?: string;
  }
): Promise<DashboardData> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (user.active_org_id) {
    params.push(user.active_org_id);
    conditions.push(`l.organization_id = $${params.length}`);
  }

  // Role-based access control: agents only see leads assigned to them
  if (user.role === 'agent') {
    params.push(user.id);
    conditions.push(`l.assigned_agent_id = $${params.length}`);
  }

  if (filters?.category && filters.category !== 'all') {
    params.push(filters.category);
    conditions.push(`l.business_category = $${params.length}`);
  }

  if (filters?.status && filters.status !== 'all') {
    params.push(filters.status);
    conditions.push(`l.status = $${params.length}`);
  }

  if (filters?.source && filters.source !== 'all') {
    params.push(filters.source);
    conditions.push(`l.source = $${params.length}`);
  }

  if (filters?.search && filters.search.trim()) {
    params.push(`%${filters.search.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(l.name ILIKE $${idx} OR l.phone ILIKE $${idx} OR l.email ILIKE $${idx} OR l.interested_product_or_project ILIKE $${idx} OR l.location ILIKE $${idx})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const statsQuery = `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE l.status = 'new')::int AS new,
      COUNT(*) FILTER (WHERE l.status = 'contacted')::int AS contacted,
      COUNT(*) FILTER (WHERE l.status = 'interested')::int AS interested,
      COUNT(*) FILTER (WHERE l.status = 'converted')::int AS converted,
      COUNT(*) FILTER (WHERE l.status = 'lost')::int AS lost
    FROM leads l
    ${whereClause}
  `;

  const sourceQuery = `
    SELECT l.source, COUNT(*)::int AS count
    FROM leads l
    ${whereClause}
    GROUP BY l.source
    ORDER BY count DESC
  `;

  const leadsQuery = `
    SELECT l.*, u.full_name AS assigned_agent_name
    FROM leads l
    LEFT JOIN users u ON u.id = l.assigned_agent_id
    ${whereClause}
    ORDER BY l.created_at DESC
    LIMIT 50
  `;

  const [statsRes, sourceRes, leadsRes] = await Promise.all([
    query<DashboardStats>(statsQuery, params),
    query<SourceBreakdownItem>(sourceQuery, params),
    query<Lead & { assigned_agent_name?: string | null }>(leadsQuery, params),
  ]);

  return {
    stats: statsRes.rows[0] || {
      total: 0,
      new: 0,
      contacted: 0,
      interested: 0,
      converted: 0,
      lost: 0,
    },
    sourceBreakdown: sourceRes.rows,
    leads: leadsRes.rows,
  };
}
