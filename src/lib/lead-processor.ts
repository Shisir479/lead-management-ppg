import crypto from 'crypto';
import { query } from '@/lib/db';
import {
  extractContactsFromText,
  findDuplicateLead,
  mergeIntoExistingLead,
  normalizeEmail,
  normalizePhone,
} from '@/lib/lead-utils';
import { isValidCategory, isValidSource } from '@/lib/validation';
import { assignLeadRoundRobin } from '@/lib/assignment';
import { recalculateAndSaveLeadScore } from '@/lib/scoring';
import type { BusinessCategory, Lead, LeadSource } from '@/types/crm';

export interface IncomingLeadPayload {
  name: string;
  phone?: string | null;
  email?: string | null;
  source: LeadSource;
  external_id?: string | null;
  business_category?: BusinessCategory;
  interested_product_or_project?: string | null;
  budget?: string | null;
  location?: string | null;
  message_text?: string | null;
  event_id?: string | null;
}

export interface ProcessLeadResult {
  lead: Lead;
  isDuplicate: boolean;
  isDuplicateEvent?: boolean;
}

// Idempotency store for webhook event IDs (single-instance; use Redis in multi-instance)
const processedEvents = new Map<string, number>();

export function isDuplicateWebhookEvent(eventId?: string | null): boolean {
  if (!eventId) return false;
  const now = Date.now();
  // Prune entries older than 1 hour
  for (const [k, ts] of processedEvents.entries()) {
    if (now - ts > 60 * 60 * 1000) processedEvents.delete(k);
  }
  if (processedEvents.has(eventId)) return true;
  processedEvents.set(eventId, now);
  return false;
}

export function verifyHmacSha256(
  rawBody: string,
  signatureHeader: string | null,
  secret: string | undefined
): boolean {
  if (!secret || !signatureHeader) return false;
  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, 'utf8'),
      Buffer.from(signatureHeader, 'utf8')
    );
  } catch {
    return false;
  }
}

export async function processIncomingLead(
  payload: IncomingLeadPayload,
  actorId?: string | null
): Promise<ProcessLeadResult> {
  if (!isValidSource(payload.source)) {
    throw new Error(`Invalid lead source: ${payload.source}`);
  }

  const category: BusinessCategory =
    payload.business_category && isValidCategory(payload.business_category)
      ? payload.business_category
      : 'real_estate';

  const name = String(payload.name || '').trim() || 'Unknown Lead';
  const messageText = payload.message_text ? String(payload.message_text).trim() : null;

  // Extract phone/email from message only if not explicitly provided
  const extracted = messageText ? extractContactsFromText(messageText) : { phone: null, email: null };
  const finalPhone = payload.phone ? String(payload.phone).trim() : extracted.phone;
  const finalEmail = payload.email ? String(payload.email).trim() : extracted.email;

  const normPhone = normalizePhone(finalPhone);
  const normEmail = normalizeEmail(finalEmail);

  const existing = await findDuplicateLead(normPhone, normEmail, payload.external_id || null);

  let lead: Lead;
  let isDuplicate = false;

  if (existing) {
    isDuplicate = true;
    lead = await mergeIntoExistingLead(
      existing,
      {
        name,
        phone: finalPhone,
        email: finalEmail,
        source: payload.source,
        external_id: payload.external_id || null,
        business_category: category,
        interested_product_or_project: payload.interested_product_or_project || null,
        budget: payload.budget || null,
        location: payload.location || null,
        raw_message: messageText,
      },
      actorId || null
    );
  } else {
    const inserted = await query<Lead>(
      `INSERT INTO leads (
        name, phone, normalized_phone, email, normalized_email,
        source, external_id, business_category, status,
        interested_product_or_project, budget, location, raw_message
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'new',$9,$10,$11,$12)
      RETURNING *`,
      [
        name,
        finalPhone,
        normPhone,
        finalEmail,
        normEmail,
        payload.source,
        payload.external_id || null,
        category,
        payload.interested_product_or_project || null,
        payload.budget || null,
        payload.location || null,
        messageText,
      ]
    );
    lead = inserted.rows[0];
    await assignLeadRoundRobin(lead.id, actorId || null, 'auto_round_robin');
    await recalculateAndSaveLeadScore(lead, `Initial score (${payload.source})`);
  }

  if (messageText) {
    await query(
      `INSERT INTO lead_messages (
        lead_id, source, direction, sender_external_id, message_text, extracted_phone, extracted_email
      ) VALUES ($1, $2, 'inbound', $3, $4, $5, $6)`,
      [
        lead.id,
        payload.source,
        payload.external_id || null,
        messageText,
        extracted.phone,
        extracted.email,
      ]
    );
  }

  return { lead, isDuplicate };
}
