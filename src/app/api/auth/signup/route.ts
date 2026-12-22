import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  getSessionCookieOptions,
  hashPassword,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { validatePasswordStrength } from '@/lib/validation';
import type { UserRole } from '@/types/crm';

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`signup:${ip}`, 5, 15 * 60 * 1000);
    if (!rl.allowed) {
      console.warn(`[AUTH] Rate limit exceeded for signup from IP=${ip}`);
      return NextResponse.json(
        { error: 'Too many signup attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const fullName = String(body.full_name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!fullName || !email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Full name and a valid email are required.' },
        { status: 400 }
      );
    }

    const pwError = validatePasswordStrength(password);
    if (pwError) {
      return NextResponse.json({ error: pwError }, { status: 400 });
    }

    const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return NextResponse.json({ error: 'Email is already registered.' }, { status: 409 });
    }

    // First registered user becomes admin; subsequent signups default to agent
    const countRes = await query<{ count: number }>('SELECT COUNT(*)::int AS count FROM users');
    const role: UserRole = countRes.rows[0].count === 0 ? 'admin' : 'agent';

    const passwordHash = await hashPassword(password);
    const insertRes = await query<{
      id: string;
      full_name: string;
      email: string;
      role: UserRole;
    }>(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, role`,
      [fullName, email, passwordHash, role]
    );

    const user = insertRes.rows[0];
    const token = await signSessionToken(user);

    const response = NextResponse.json({ user }, { status: 201 });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());

    return response;
  } catch (error) {
    console.error('Signup error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
