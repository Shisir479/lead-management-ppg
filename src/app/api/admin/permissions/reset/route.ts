import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getPool, query } from '@/lib/db';
import { hasPermission, resolveEffectivePermissions } from '@/lib/permissions';
import { isValidUuid } from '@/lib/validation';
import type { UserRole } from '@/types/crm';

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin' && !hasPermission(user.permissions, 'users.manage')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json();
  const targetUserId = body.user_id;
  if (!isValidUuid(targetUserId)) {
    return NextResponse.json({ error: 'Valid user_id is required.' }, { status: 400 });
  }

  const mem = await query<{ role: UserRole }>(
    `SELECT role FROM organization_members WHERE organization_id = $1 AND user_id = $2`,
    [user.active_org_id, targetUserId]
  );
  if (mem.rows.length === 0) {
    return NextResponse.json({ error: 'Employee not found in organization.' }, { status: 404 });
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `DELETE FROM user_permissions WHERE organization_id = $1 AND user_id = $2`,
      [user.active_org_id, targetUserId]
    );
    await client.query(
      `INSERT INTO permission_audit_logs
         (organization_id, target_user_id, actor_user_id, action, granted_permissions, revoked_permissions)
       VALUES ($1, $2, $3, 'reset', '[]'::jsonb, '[]'::jsonb)`,
      [user.active_org_id, targetUserId, user.id]
    );
    await client.query('COMMIT');

    return NextResponse.json({
      effective_permissions: resolveEffectivePermissions(mem.rows[0].role),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Reset permissions error:', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  } finally {
    client.release();
  }
}
