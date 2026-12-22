import { getPool, query } from '@/lib/db';
import type { AdditionalSource, BusinessCategory, Lead, LeadSource, LeadStatus } from '@/types/crm';

export function normalizePhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  // Normalize Bangladesh local 01XXXXXXXXX -> 8801XXXXXXXXX
  if (digits.length === 11 && digits.startsWith('01')) {
    return `88${digits}`;
  }
  return digits;
}

export function normalizeEmail(email?: string | null): string | null {
  if (!email) return null;
  const cleaned = email.trim().toLowerCase();
  return cleaned.includes('@') ? cleaned : null;
}

export function extractContactsFromText(text: string): {
  phone: string | null;
  email: string | null;
} {
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?88)?01[3-9]\d{8}|\+?\d{10,15}/);

  return {
    phone: phoneMatch ? phoneMatch[0] : null,
    email: emailMatch ? emailMatch[0] : null,
  };
}

export async function findDuplicateLead(
  normalizedPhone: string | null,
  normalizedEmail: string | null,
  externalId?: string | null
): Promise<Lead | null> {
  if (!normalizedPhone && !normalizedEmail && !externalId) return null;

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (normalizedPhone) {
    params.push(normalizedPhone);
    conditions.push(`normalized_phone = $${params.length}`);
  }
  if (normalizedEmail) {
    params.push(normalizedEmail);
    conditions.push(`normalized_email = $${params.length}`);
  }
  if (externalId) {
    params.push(externalId);
    conditions.push(`external_id = $${params.length}`);
  }

  const res = await query<Lead>(
    `SELECT * FROM leads WHERE ${conditions.join(' OR ')} ORDER BY created_at ASC LIMIT 1`,
    params
  );

  return res.rows[0] || null;
}

export async function mergeIntoExistingLead(
  existing: Lead,
  incoming: {
    name?: string;
    phone?: string | null;
    email?: string | null;
    source: LeadSource;
    external_id?: string | null;
    business_category?: BusinessCategory;
    interested_product_or_project?: string | null;
    budget?: string | null;
    location?: string | null;
    raw_message?: string | null;
  },
  actorId?: string | null
): Promise<Lead> {
  const normPhone = normalizePhone(incoming.phone);
  const normEmail = normalizeEmail(incoming.email);

  const additionalSources: AdditionalSource[] = Array.isArray(existing.additional_sources)
    ? [...existing.additional_sources]
    : [];

  if (
    incoming.source !== existing.source ||
    (incoming.external_id && incoming.external_id !== existing.external_id)
  ) {
    additionalSources.push({
      source: incoming.source,
      external_id: incoming.external_id || null,
      merged_at: new Date().toISOString(),
    });
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    const updated = await client.query<Lead>(
      `UPDATE leads SET
        phone = COALESCE(phone, $1),
        normalized_phone = COALESCE(normalized_phone, $2),
        email = COALESCE(email, $3),
        normalized_email = COALESCE(normalized_email, $4),
        interested_product_or_project = COALESCE(interested_product_or_project, $5),
        budget = COALESCE(budget, $6),
        location = COALESCE(location, $7),
        additional_sources = $8::jsonb
       WHERE id = $9
       RETURNING *`,
      [
        incoming.phone || null,
        normPhone,
        incoming.email || null,
        normEmail,
        incoming.interested_product_or_project || null,
        incoming.budget || null,
        incoming.location || null,
        JSON.stringify(additionalSources),
        existing.id,
      ]
    );

    await client.query(
      `INSERT INTO lead_notes (lead_id, author_id, note) VALUES ($1, $2, $3)`,
      [
        existing.id,
        actorId || null,
        `Merged duplicate submission from ${incoming.source}${
          incoming.raw_message ? `: "${incoming.raw_message}"` : ''
        }`,
      ]
    );

    await client.query('COMMIT');
    return updated.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export const VALID_STATUSES: LeadStatus[] = [
  'new',
  'contacted',
  'interested',
  'converted',
  'lost',
];
