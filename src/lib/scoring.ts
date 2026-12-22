import { query } from '@/lib/db';
import type { Lead, LeadStatus } from '@/types/crm';

export const SCORING_RULES = {
  hasPhone: 20,
  hasEmail: 15,
  hasBudget: 20,
  hasLocation: 10,
  hasInterest: 10,
  statusBonus: {
    new: 0,
    contacted: 10,
    interested: 20,
    converted: 25,
    lost: -20,
  } as Record<LeadStatus, number>,
};

export function computeLeadScore(lead: {
  phone?: string | null;
  email?: string | null;
  budget?: string | null;
  location?: string | null;
  interested_product_or_project?: string | null;
  status: LeadStatus;
}): { score: number; priority: 'low' | 'medium' | 'high' } {
  let score = 0;
  if (lead.phone) score += SCORING_RULES.hasPhone;
  if (lead.email) score += SCORING_RULES.hasEmail;
  if (lead.budget) score += SCORING_RULES.hasBudget;
  if (lead.location) score += SCORING_RULES.hasLocation;
  if (lead.interested_product_or_project) score += SCORING_RULES.hasInterest;
  score += SCORING_RULES.statusBonus[lead.status] ?? 0;

  const clamped = Math.max(0, Math.min(100, score));
  const priority = clamped >= 60 ? 'high' : clamped >= 30 ? 'medium' : 'low';
  return { score: clamped, priority };
}

export async function recalculateAndSaveLeadScore(
  lead: Lead & { lead_score?: number },
  reason: string
): Promise<void> {
  const { score, priority } = computeLeadScore(lead);
  const previousScore = typeof lead.lead_score === 'number' ? lead.lead_score : 0;
  const delta = score - previousScore;

  if (delta === 0 && previousScore !== 0) return;

  await query(
    `UPDATE leads SET lead_score = $1, priority = $2 WHERE id = $3`,
    [score, priority, lead.id]
  );

  if (delta !== 0) {
    await query(
      `INSERT INTO lead_score_history (lead_id, delta, new_score, reason)
       VALUES ($1, $2, $3, $4)`,
      [lead.id, delta, score, reason]
    );
  }
}
