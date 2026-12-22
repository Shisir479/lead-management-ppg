import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { normalizeEmail, normalizePhone } from '@/lib/lead-utils';
import { isValidUuid } from '@/lib/validation';
import type { FollowUp, Lead, LeadMessage, LeadNote } from '@/types/crm';

async function getAuthorizedLead(
  leadId: string,
  userId: string,
  role: string,
  activeOrgId?: string
) {
  if (!isValidUuid(leadId)) {
    return { lead: null, forbidden: false, invalidId: true };
  }
  const res = await query<Lead & { assigned_agent_name?: string | null; organization_id?: string }>(
    `SELECT l.*, u.full_name AS assigned_agent_name
     FROM leads l
     LEFT JOIN users u ON u.id = l.assigned_agent_id
     WHERE l.id = $1`,
    [leadId]
  );
  const lead = res.rows[0];
  if (!lead) return { lead: null, forbidden: false, invalidId: false };
  if (activeOrgId && lead.organization_id !== activeOrgId) {
    return { lead: null, forbidden: true, invalidId: false };
  }
  if (role === 'agent' && lead.assigned_agent_id !== userId) {
    return { lead: null, forbidden: true, invalidId: false };
  }
  return { lead, forbidden: false, invalidId: false };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const { lead, forbidden, invalidId } = await getAuthorizedLead(
    id,
    user.id,
    user.role,
    user.active_org_id
  );
  if (invalidId) return NextResponse.json({ error: 'Invalid lead ID' }, { status: 400 });
  if (forbidden) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });

  const [notesRes, messagesRes, followUpsRes] = await Promise.all([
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
  ]);

  return NextResponse.json({
    lead,
    notes: notesRes.rows,
    messages: messagesRes.rows,
    followUps: followUpsRes.rows,
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const { lead: existing, forbidden, invalidId } = await getAuthorizedLead(
    id,
    user.id,
    user.role,
    user.active_org_id
  );
  if (invalidId) return NextResponse.json({ error: 'Invalid lead ID' }, { status: 400 });
  if (forbidden) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!existing) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });

  try {
    const body = await request.json();

    const nextName = body.name !== undefined ? String(body.name).trim() : existing.name;
    if (!nextName) {
      return NextResponse.json({ error: 'Name cannot be empty.' }, { status: 400 });
    }

    const nextPhone = body.phone !== undefined ? (body.phone ? String(body.phone).trim() : null) : existing.phone;
    const nextEmail = body.email !== undefined ? (body.email ? String(body.email).trim() : null) : existing.email;
    const nextStatus = body.status ?? existing.status;
    const nextCategory = body.business_category ?? existing.business_category;
    const nextInterest =
      body.interested_product_or_project !== undefined
        ? body.interested_product_or_project || null
        : existing.interested_product_or_project;
    const nextBudget = body.budget !== undefined ? body.budget || null : existing.budget;
    const nextLocation = body.location !== undefined ? body.location || null : existing.location;

    // Only admin/manager can reassign leads
    let nextAgentId = existing.assigned_agent_id;
    if (body.assigned_agent_id !== undefined) {
      if (user.role === 'agent') {
        return NextResponse.json(
          { error: 'Only Admin or Manager can assign leads.' },
          { status: 403 }
        );
      }
      nextAgentId = body.assigned_agent_id || null;
    }

    const updated = await query<Lead>(
      `UPDATE leads SET
        name = $1,
        phone = $2,
        normalized_phone = $3,
        email = $4,
        normalized_email = $5,
        status = $6,
        business_category = $7,
        interested_product_or_project = $8,
        budget = $9,
        location = $10,
        assigned_agent_id = $11
       WHERE id = $12
       RETURNING *`,
      [
        nextName,
        nextPhone,
        normalizePhone(nextPhone),
        nextEmail,
        normalizeEmail(nextEmail),
        nextStatus,
        nextCategory,
        nextInterest,
        nextBudget,
        nextLocation,
        nextAgentId,
        id,
      ]
    );

    // Record activity logs for status or assignment changes
    if (nextStatus !== existing.status) {
      await query(
        `INSERT INTO lead_notes (lead_id, author_id, note) VALUES ($1, $2, $3)`,
        [id, user.id, `Status changed from "${existing.status}" to "${nextStatus}" by ${user.full_name}.`]
      );
    }
    if (nextAgentId !== existing.assigned_agent_id) {
      await query(
        `INSERT INTO lead_notes (lead_id, author_id, note) VALUES ($1, $2, $3)`,
        [
          id,
          user.id,
          nextAgentId
            ? `Lead assigned to agent (${nextAgentId}) by ${user.full_name}.`
            : `Lead unassigned by ${user.full_name}.`,
        ]
      );
    }

    return NextResponse.json({ lead: updated.rows[0] });
  } catch (error) {
    console.error('Update lead error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Only Admins can delete leads.' }, { status: 403 });
  }

  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Invalid lead ID' }, { status: 400 });
  }
  const del = await query(
    'DELETE FROM leads WHERE id = $1 AND organization_id = $2 RETURNING id',
    [id, user.active_org_id]
  );
  if (del.rows.length === 0) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
