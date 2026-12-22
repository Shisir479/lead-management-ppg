import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import {
  findDuplicateLead,
  mergeIntoExistingLead,
  normalizeEmail,
  normalizePhone,
} from '@/lib/lead-utils';
import {
  isValidCategory,
  isValidSource,
  isValidStatus,
  isValidUuid,
} from '@/lib/validation';
import type { Lead } from '@/types/crm';

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const category = searchParams.get('category');
  const status = searchParams.get('status');
  const source = searchParams.get('source');
  const search = searchParams.get('search');

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (user.active_org_id) {
    params.push(user.active_org_id);
    conditions.push(`l.organization_id = $${params.length}`);
  }

  if (user.role === 'agent') {
    params.push(user.id);
    conditions.push(`l.assigned_agent_id = $${params.length}`);
  }
  if (category && category !== 'all') {
    params.push(category);
    conditions.push(`l.business_category = $${params.length}`);
  }
  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`l.status = $${params.length}`);
  }
  if (source && source !== 'all') {
    params.push(source);
    conditions.push(`l.source = $${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    conditions.push(
      `(l.name ILIKE $${idx} OR l.phone ILIKE $${idx} OR l.email ILIKE $${idx} OR l.interested_product_or_project ILIKE $${idx} OR l.location ILIKE $${idx})`
    );
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await query<Lead & { assigned_agent_name?: string | null }>(
    `SELECT l.*, u.full_name AS assigned_agent_name
     FROM leads l
     LEFT JOIN users u ON u.id = l.assigned_agent_id
     ${where}
     ORDER BY l.created_at DESC
     LIMIT 200`,
    params
  );

  return NextResponse.json({ leads: res.rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Customer name is required.' }, { status: 400 });
    }

    const phone = body.phone ? String(body.phone).trim() : null;
    const email = body.email ? String(body.email).trim() : null;
    const normPhone = normalizePhone(phone);
    const normEmail = normalizeEmail(email);
    const source = body.source ?? 'manual';
    const businessCategory = body.business_category ?? 'real_estate';
    const status = body.status ?? 'new';
    const forceMerge = Boolean(body.force_merge);

    if (!isValidSource(source)) {
      return NextResponse.json({ error: 'Invalid lead source.' }, { status: 400 });
    }
    if (!isValidCategory(businessCategory)) {
      return NextResponse.json({ error: 'Invalid business category.' }, { status: 400 });
    }
    if (!isValidStatus(status)) {
      return NextResponse.json({ error: 'Invalid lead status.' }, { status: 400 });
    }
    if (body.assigned_agent_id && !isValidUuid(body.assigned_agent_id)) {
      return NextResponse.json({ error: 'Invalid assigned_agent_id.' }, { status: 400 });
    }

    // Duplicate detection
    const duplicate = await findDuplicateLead(normPhone, normEmail, null);
    if (duplicate) {
      if (!forceMerge) {
        return NextResponse.json(
          {
            error: 'Duplicate lead detected with matching phone or email.',
            duplicate,
          },
          { status: 409 }
        );
      }

      // Check authorization to merge into existing lead
      if (user.role === 'agent' && duplicate.assigned_agent_id !== user.id) {
        return NextResponse.json(
          { error: 'Forbidden: duplicate lead is assigned to another agent.' },
          { status: 403 }
        );
      }

      const merged = await mergeIntoExistingLead(
        duplicate,
        {
          name,
          phone,
          email,
          source,
          business_category: businessCategory,
          interested_product_or_project: body.interested_product_or_project || null,
          budget: body.budget || null,
          location: body.location || null,
          raw_message: body.raw_message || null,
        },
        user.id
      );
      return NextResponse.json({ lead: merged, merged: true }, { status: 200 });
    }

    // Agents can only assign to themselves
    const assignedAgentId =
      user.role === 'agent'
        ? user.id
        : body.assigned_agent_id
        ? String(body.assigned_agent_id)
        : null;

    const inserted = await query<Lead>(
      `INSERT INTO leads (
        organization_id, name, phone, normalized_phone, email, normalized_email,
        source, business_category, status,
        interested_product_or_project, budget, location, raw_message, assigned_agent_id
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      RETURNING *`,
      [
        user.active_org_id,
        name,
        phone,
        normPhone,
        email,
        normEmail,
        source,
        businessCategory,
        status,
        body.interested_product_or_project || null,
        body.budget || null,
        body.location || null,
        body.raw_message || null,
        assignedAgentId,
      ]
    );

    const lead = inserted.rows[0];
    await query(
      `INSERT INTO lead_notes (lead_id, author_id, note) VALUES ($1, $2, $3)`,
      [lead.id, user.id, `Lead created manually (${source}) by ${user.full_name}.`]
    );

    return NextResponse.json({ lead }, { status: 201 });
  } catch (error) {
    console.error('Create lead error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
