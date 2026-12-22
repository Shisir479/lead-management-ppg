import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET() {
  let dbOk = false;
  try {
    await query('SELECT 1');
    dbOk = true;
  } catch {
    dbOk = false;
  }

  const jwtConfigured = Boolean(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16);

  const status = dbOk && jwtConfigured ? 200 : 503;

  return NextResponse.json(
    {
      status: status === 200 ? 'healthy' : 'degraded',
      database: dbOk ? 'connected' : 'unreachable',
      auth: jwtConfigured ? 'configured' : 'missing_jwt_secret',
      ai_provider: process.env.AI_API_KEY ? 'configured' : 'local_heuristic',
      webhooks: {
        meta: Boolean(process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN),
        whatsapp: Boolean(process.env.WHATSAPP_VERIFY_TOKEN && process.env.META_APP_SECRET),
        tiktok: Boolean(process.env.TIKTOK_WEBHOOK_SECRET),
        website: Boolean(process.env.WEBSITE_WEBHOOK_SECRET),
      },
      timestamp: new Date().toISOString(),
    },
    { status }
  );
}
