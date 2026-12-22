import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { query } from '@/lib/db';
import { resolveEffectivePermissions, type Permission } from '@/lib/permissions';
import type { UserRole } from '@/types/crm';

export const SESSION_COOKIE_NAME = 'crm_session';

export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  active_org_id?: string;
  permissions?: Permission[];
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      'CRITICAL: JWT_SECRET environment variable is missing or too short (min 16 chars).'
    );
  }
  return new TextEncoder().encode(secret);
}

export function getSessionCookieOptions(maxAgeSeconds = 60 * 60 * 24 * 7) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
    active_org_id: user.active_org_id,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || !payload.email || !payload.role) return null;
    return {
      id: String(payload.sub),
      email: String(payload.email),
      full_name: String(payload.full_name || ''),
      role: payload.role as UserRole,
      active_org_id: payload.active_org_id ? String(payload.active_org_id) : undefined,
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const user = await verifySessionToken(token);
  if (!user) return null;

  // Verify organization membership server-side (backward compatible with older JWTs)
  let resolvedOrgId = user.active_org_id;
  let resolvedRole = user.role;

  if (resolvedOrgId) {
    const mem = await query<{ role: UserRole }>(
      `SELECT role FROM organization_members WHERE organization_id = $1 AND user_id = $2`,
      [resolvedOrgId, user.id]
    );
    if (mem.rows.length > 0) {
      resolvedRole = mem.rows[0].role;
    } else {
      resolvedOrgId = undefined;
    }
  }

  if (!resolvedOrgId) {
    const fallback = await query<{ organization_id: string; role: UserRole }>(
      `SELECT organization_id, role FROM organization_members WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1`,
      [user.id]
    );
    if (fallback.rows.length > 0) {
      resolvedOrgId = fallback.rows[0].organization_id;
      resolvedRole = fallback.rows[0].role;
    }
  }

  let permissions = resolveEffectivePermissions(resolvedRole);
  if (resolvedOrgId) {
    const permRes = await query<{
      granted_permissions: string[];
      revoked_permissions: string[];
    }>(
      `SELECT granted_permissions, revoked_permissions
       FROM user_permissions WHERE organization_id = $1 AND user_id = $2`,
      [resolvedOrgId, user.id]
    );
    if (permRes.rows.length > 0) {
      permissions = resolveEffectivePermissions(
        resolvedRole,
        permRes.rows[0].granted_permissions || [],
        permRes.rows[0].revoked_permissions || []
      );
    }
  }

  return {
    ...user,
    active_org_id: resolvedOrgId,
    role: resolvedRole,
    permissions,
  };
}
