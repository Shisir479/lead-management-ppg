import type { Lead } from '@/types/crm';

export interface LeadAiInsights {
  intent: string;
  qualification: string;
  suggested_priority: 'low' | 'medium' | 'high';
  next_action: string;
  suggested_reply: string;
  lost_reason_analysis: string | null;
  advisory_only: true;
  provider: 'local_heuristic' | 'configured_external';
}

/**
 * Generates advisory-only lead insights.
 * Never sends PII (phone/email) to external providers and never modifies CRM records.
 */
export function generateLeadInsights(
  lead: Pick<
    Lead,
    | 'business_category'
    | 'status'
    | 'interested_product_or_project'
    | 'budget'
    | 'location'
    | 'raw_message'
  > & { lead_score?: number }
): LeadAiInsights {
  const msg = (lead.raw_message || '').toLowerCase();
  const hasBudget = Boolean(lead.budget);
  const hasInterest = Boolean(lead.interested_product_or_project);

  let intent = 'General Inquiry';
  if (msg.includes('visit') || msg.includes('site') || msg.includes('friday')) {
    intent = 'High-Intent Site Visit Request';
  } else if (msg.includes('price') || msg.includes('payment') || msg.includes('plan')) {
    intent = 'Pricing & Payment Plan Inquiry';
  } else if (msg.includes('order') || msg.includes('delivery') || msg.includes('stock')) {
    intent = 'Purchase & Availability Inquiry';
  }

  const score = typeof lead.lead_score === 'number' ? lead.lead_score : 0;
  const suggested_priority: 'low' | 'medium' | 'high' =
    score >= 60 || (hasBudget && hasInterest) ? 'high' : hasInterest ? 'medium' : 'low';

  const qualification =
    hasBudget && hasInterest
      ? 'Qualified: Budget and specific product/project interest provided.'
      : hasInterest
      ? 'Partially Qualified: Interest identified; confirm budget.'
      : 'Unqualified: Needs discovery call to identify requirements.';

  const next_action =
    lead.status === 'new'
      ? 'Contact within 15 minutes to confirm requirements and schedule next step.'
      : lead.status === 'contacted'
      ? 'Send brochure/catalog and propose a follow-up call.'
      : lead.status === 'interested'
      ? 'Schedule site visit or send formal quotation/checkout link.'
      : lead.status === 'converted'
      ? 'Ensure onboarding/delivery handoff is complete.'
      : 'Review lost reason and schedule 30-day re-engagement check-in.';

  const interestLabel = lead.interested_product_or_project || 'our offerings';
  const suggested_reply =
    lead.business_category === 'real_estate'
      ? `Hello! Thank you for your interest in ${interestLabel}. Would you like us to share the payment plan and schedule a site visit this week?`
      : `Hello! Thank you for reaching out about ${interestLabel}. It is available—would you like us to confirm your delivery details?`;

  const lost_reason_analysis =
    lead.status === 'lost'
      ? msg.includes('outside') || msg.includes('delivery')
        ? 'Likely lost due to delivery/location constraints.'
        : 'Lost during pipeline; review pricing, response time, or follow-up cadence.'
      : null;

  return {
    intent,
    qualification,
    suggested_priority,
    next_action,
    suggested_reply,
    lost_reason_analysis,
    advisory_only: true,
    provider: process.env.AI_API_KEY ? 'configured_external' : 'local_heuristic',
  };
}
