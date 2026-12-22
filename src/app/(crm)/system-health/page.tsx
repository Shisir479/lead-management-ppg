import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { SystemHealthClient } from '@/components/SystemHealthClient';

async function SystemHealthContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect('/');

  return <SystemHealthClient />;
}

export default function SystemHealthPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading System Health...</div>}>
      <SystemHealthContent />
    </Suspense>
  );
}
