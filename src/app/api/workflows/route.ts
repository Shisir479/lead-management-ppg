import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';
import { ALLOWED_TRIGGERS } from '@/lib/workflow-engine';
import { isValidUuid } from '@/lib/validation';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const [wfRes, execRes] = await Promise.all([
    query(
      `SELECT * FROM workflows WHERE organization_id = $1 ORDER BY created_at DESC`,
      [user.active_org_id]
    ),
    query(
      `SELECT e.*, w.name AS workflow_name
       FROM workflow_executions e
       JOIN workflows w ON w.id = e.workflow_id
       WHERE e.organization_id = $1
       ORDER BY e.executed_at DESC LIMIT 30`,
      [user.active_org_id]
    ),
  ]);

  return NextResponse.json({
    workflows: wfRes.rows,
    executions: execRes.rows,
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  const name = String(body.name || '').trim();
  const triggerType = String(body.trigger_type || '');
  const conditionLogic = body.condition_logic === 'OR' ? 'OR' : 'AND';

  if (!name || !(ALLOWED_TRIGGERS as readonly string[]).includes(triggerType)) {
    return NextResponse.json({ error: 'Valid name and trigger_type are required.' }, { status: 400 });
  }

  const res = await query(
    `INSERT INTO workflows (
      organization_id, name, description, trigger_type, condition_logic, conditions, actions, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)
    RETURNING *`,
    [
      user.active_org_id,
      name,
      body.description || null,
      triggerType,
      conditionLogic,
      JSON.stringify(Array.isArray(body.conditions) ? body.conditions : []),
      JSON.stringify(Array.isArray(body.actions) ? body.actions : []),
      user.id,
    ]
  );

  return NextResponse.json({ workflow: res.rows[0] }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  if (!isValidUuid(body.id)) {
    return NextResponse.json({ error: 'Valid workflow id is required.' }, { status: 400 });
  }

  const res = await query(
    `UPDATE workflows SET is_active = $1, updated_at = NOW()
     WHERE id = $2 AND organization_id = $3 RETURNING *`,
    [Boolean(body.is_active), body.id, user.active_org_id]
  );

  if (res.rows.length === 0) {
    return NextResponse.json({ error: 'Workflow not found.' }, { status: 404 });
  }

  return NextResponse.json({ workflow: res.rows[0] });
}

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: 'Valid workflow id is required.' }, { status: 400 });
  }

  await query(`DELETE FROM workflows WHERE id = $1 AND organization_id = $2`, [
    id,
    user.active_org_id,
  ]);
  return NextResponse.json({ ok: true });
}
