import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { hasPermission } from '@/lib/permissions';
import {
  findDuplicateLead,
  mergeIntoExistingLead,
  normalizeEmail,
  normalizePhone,
} from '@/lib/lead-utils';
import { isValidCategory, isValidSource, isValidStatus } from '@/lib/validation';
import { assignLeadRoundRobin } from '@/lib/assignment';
import { recalculateAndSaveLeadScore } from '@/lib/scoring';
import type { BusinessCategory, Lead, LeadSource, LeadStatus } from '@/types/crm';

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin' && !hasPermission(user.permissions, 'leads.create')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  const rows = Array.isArray(body.rows) ? body.rows : [];
  const duplicateMode = body.duplicateMode === 'update' ? 'update' : 'skip';

  if (rows.length === 0 || rows.length > 500) {
    return NextResponse.json(
      { error: 'Provide between 1 and 500 rows per import.' },
      { status: 400 }
    );
  }

  let created = 0;
  let updated = 0;
  let skipped = 0;
  let duplicates = 0;
  const errors: { row: number; name: string; error: string }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] || {};
    const name = String(r.name || '').trim();
    if (!name) {
      errors.push({ row: i + 1, name: '', error: 'Missing required name' });
      continue;
    }

    const phone = r.phone ? String(r.phone).trim() : null;
    const email = r.email ? String(r.email).trim() : null;
    const normPhone = normalizePhone(phone);
    const normEmail = normalizeEmail(email);

    const source: LeadSource = isValidSource(r.source) ? r.source : 'manual';
    const category: BusinessCategory = isValidCategory(r.business_category)
      ? r.business_category
      : 'real_estate';
    const status: LeadStatus = isValidStatus(r.status) ? r.status : 'new';

    try {
      const existing = await findDuplicateLead(normPhone, normEmail, null);
      if (existing) {
        duplicates++;
        if (duplicateMode === 'skip') {
          skipped++;
          continue;
        }
        await mergeIntoExistingLead(
          existing,
          {
            name,
            phone,
            email,
            source,
            business_category: category,
            interested_product_or_project: r.interested_product_or_project || null,
            budget: r.budget || null,
            location: r.location || null,
          },
          user.id
        );
        updated++;
        continue;
      }

      const ins = await query<Lead>(
        `INSERT INTO leads (
          organization_id, name, phone, normalized_phone, email, normalized_email,
          source, business_category, status,
          interested_product_or_project, budget, location
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        RETURNING *`,
        [
          user.active_org_id,
          name,
          phone,
          normPhone,
          email,
          normEmail,
          source,
          category,
          status,
          r.interested_product_or_project || null,
          r.budget || null,
          r.location || null,
        ]
      );
      const lead = ins.rows[0];
      await assignLeadRoundRobin(lead.id, user.id, 'csv_import');
      await recalculateAndSaveLeadScore(lead, 'CSV Import');
      created++;
    } catch (err) {
      errors.push({
        row: i + 1,
        name,
        error: String((err as Error).message || 'Import error'),
      });
    }
  }

  return NextResponse.json({
    total: rows.length,
    created,
    updated,
    skipped,
    duplicates,
    failed: errors.length,
    errors,
  });
}
