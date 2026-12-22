import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { getPool, query } from '@/lib/db';
import {
  ALL_PERMISSIONS,
  hasPermission,
  resolveEffectivePermissions,
} from '@/lib/permissions';
import { isValidUuid } from '@/lib/validation';
import type { UserRole } from '@/types/crm';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin' && !hasPermission(user.permissions, 'users.manage')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const res = await query<{
    id: string;
    full_name: string;
    email: string;
    role: UserRole;
    granted_permissions: string[] | null;
    revoked_permissions: string[] | null;
  }>(
    `SELECT u.id, u.full_name, u.email, m.role,
            p.granted_permissions, p.revoked_permissions
     FROM users u
     JOIN organization_members m ON m.user_id = u.id
     LEFT JOIN user_permissions p
       ON p.user_id = u.id AND p.organization_id = m.organization_id
     WHERE m.organization_id = $1 AND u.is_active = true
     ORDER BY u.full_name ASC`,
    [user.active_org_id]
  );

  const employees = res.rows.map((r) => {
    const granted = Array.isArray(r.granted_permissions) ? r.granted_permissions : [];
    const revoked = Array.isArray(r.revoked_permissions) ? r.revoked_permissions : [];
    return {
      id: r.id,
      full_name: r.full_name,
      email: r.email,
      role: r.role,
      granted_permissions: granted,
      revoked_permissions: revoked,
      effective_permissions: resolveEffectivePermissions(r.role, granted, revoked),
    };
  });

  return NextResponse.json({ employees });
}

export async function PUT(request: Request) {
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

  const granted = Array.isArray(body.granted_permissions)
    ? body.granted_permissions.filter((p: unknown) =>
        (ALL_PERMISSIONS as readonly string[]).includes(String(p))
      )
    : [];
  const revoked = Array.isArray(body.revoked_permissions)
    ? body.revoked_permissions.filter((p: unknown) =>
        (ALL_PERMISSIONS as readonly string[]).includes(String(p))
      )
    : [];

  // Prevent Admin from revoking their own users.manage / settings.manage access
  if (
    targetUserId === user.id &&
    (revoked.includes('users.manage') || revoked.includes('settings.manage'))
  ) {
    return NextResponse.json(
      { error: 'Admins cannot revoke their own administrative permissions.' },
      { status: 400 }
    );
  }

  // Verify target user belongs to this organization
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
      `INSERT INTO user_permissions (organization_id, user_id, granted_permissions, revoked_permissions, updated_at)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, NOW())
       ON CONFLICT (organization_id, user_id)
       DO UPDATE SET
         granted_permissions = EXCLUDED.granted_permissions,
         revoked_permissions = EXCLUDED.revoked_permissions,
         updated_at = NOW()`,
      [user.active_org_id, targetUserId, JSON.stringify(granted), JSON.stringify(revoked)]
    );

    await client.query(
      `INSERT INTO permission_audit_logs
         (organization_id, target_user_id, actor_user_id, action, granted_permissions, revoked_permissions)
       VALUES ($1, $2, $3, 'update', $4::jsonb, $5::jsonb)`,
      [user.active_org_id, targetUserId, user.id, JSON.stringify(granted), JSON.stringify(revoked)]
    );

    await client.query('COMMIT');
    return NextResponse.json({
      effective_permissions: resolveEffectivePermissions(mem.rows[0].role, granted, revoked),
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Update permissions error:', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  } finally {
    client.release();
  }
}
