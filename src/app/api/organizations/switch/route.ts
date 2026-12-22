import { NextResponse } from 'next/server';
import {
  getSessionCookieOptions,
  getSessionUser,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from '@/lib/auth';
import { query } from '@/lib/db';
import { isValidUuid } from '@/lib/validation';
import type { UserRole } from '@/types/crm';

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json();
  const orgId = body.organization_id;
  if (!isValidUuid(orgId)) {
    return NextResponse.json({ error: 'Valid organization_id is required.' }, { status: 400 });
  }

  // Server-side membership verification
  const mem = await query<{ role: UserRole }>(
    `SELECT role FROM organization_members WHERE organization_id = $1 AND user_id = $2`,
    [orgId, user.id]
  );

  if (mem.rows.length === 0) {
    return NextResponse.json(
      { error: 'Forbidden: you are not a member of this organization.' },
      { status: 403 }
    );
  }

  const updatedUser = {
    ...user,
    active_org_id: orgId,
    role: mem.rows[0].role,
  };

  const token = await signSessionToken(updatedUser);
  const response = NextResponse.json({ user: updatedUser });
  response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return response;
}
