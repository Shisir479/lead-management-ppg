'use client';

import { useEffect, useState } from 'react';
import { Activity, Database, HardDrive, Server } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatCard } from '@/components/ui/StatCard';

interface HealthData {
  database: { status: string; latencyMs: number; activeConnections: number };
  application: { uptimeSeconds: number; rssMb: number; heapUsedMb: number };
  socketio: string;
  backups: {
    id: string;
    file_name: string;
    size_bytes: number;
    status: string;
    encrypted: boolean;
    created_at: string;
  }[];
  logs: { id: string; level: string; category: string; message: string; created_at: string }[];
}

export function SystemHealthClient() {
  const [data, setData] = useState<HealthData | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/admin/system-health');
      if (res.ok && active) {
        setData(await res.json());
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading system health metrics...</div>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Health & Disaster Recovery"
        description="Live database, application memory, Socket.IO, and backup monitoring."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'System Health' }]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="PostgreSQL"
          value={data.database.status}
          subtitle={`${data.database.latencyMs}ms • ${data.database.activeConnections} conns`}
          icon={Database}
          accent={data.database.status === 'connected' ? 'emerald' : 'rose'}
        />
        <StatCard
          label="Memory (Heap)"
          value={`${data.application.heapUsedMb} MB`}
          subtitle={`RSS: ${data.application.rssMb} MB`}
          icon={Server}
          accent="blue"
        />
        <StatCard
          label="Socket.IO"
          value={data.socketio}
          subtitle={`Uptime: ${data.application.uptimeSeconds}s`}
          icon={Activity}
          accent="purple"
        />
        <StatCard
          label="Last Backup"
          value={data.backups[0]?.status || 'None'}
          subtitle={data.backups[0]?.file_name || 'Run scripts/backup-db.mjs'}
          icon={HardDrive}
          accent="slate"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="font-semibold text-slate-900 mb-3">Backup History</h2>
        {data.backups.length === 0 ? (
          <p className="text-xs text-slate-500">
            No backups recorded yet. Run <code className="bg-slate-100 px-1 rounded">node scripts/backup-db.mjs</code>.
          </p>
        ) : (
          <div className="space-y-2 text-xs">
            {data.backups.map((b) => (
              <div key={b.id} className="flex justify-between p-2.5 rounded bg-slate-50 border border-slate-100">
                <span className="font-medium">{b.file_name}</span>
                <span>
                  {b.status} • {b.size_bytes} bytes • {b.encrypted ? 'Encrypted' : 'Plain'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
