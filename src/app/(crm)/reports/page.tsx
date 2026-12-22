import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { ReportsClient } from '@/components/ReportsClient';

async function ReportsContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  const canView =
    user.role === 'admin' ||
    hasPermission(user.permissions, 'analytics.view_team') ||
    hasPermission(user.permissions, 'analytics.view_own');

  if (!canView) redirect('/');

  return (
    <>
      <ReportsClient />
    </>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Reports...</div>}>
      <ReportsContent />
    </Suspense>
  );
}
