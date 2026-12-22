import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { query } from '@/lib/db';

export async function GET() {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const start = Date.now();
  let dbStatus = 'connected';
  let activeConnections = 0;

  try {
    await query('SELECT 1');
    const connRes = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM pg_stat_activity WHERE datname = current_database()`
    );
    activeConnections = connRes.rows[0]?.count || 0;
  } catch {
    dbStatus = 'unreachable';
  }
  const dbLatencyMs = Date.now() - start;

  const [backupsRes, logsRes] = await Promise.all([
    query(
      `SELECT id, file_name, size_bytes, status, encrypted, notes, created_at
       FROM system_backups ORDER BY created_at DESC LIMIT 10`
    ),
    query(
      `SELECT id, level, category, message, created_at
       FROM system_health_logs ORDER BY created_at DESC LIMIT 15`
    ),
  ]);

  const mem = process.memoryUsage();
  const ioActive = Boolean((globalThis as unknown as { __io?: unknown }).__io);

  return NextResponse.json({
    database: { status: dbStatus, latencyMs: dbLatencyMs, activeConnections },
    application: {
      uptimeSeconds: Math.round(process.uptime()),
      rssMb: Math.round(mem.rss / 1024 / 1024),
      heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
    },
    socketio: ioActive ? 'active' : 'standby',
    backups: backupsRes.rows,
    logs: logsRes.rows,
  });
}
