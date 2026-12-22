import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { PermissionsClient } from '@/components/PermissionsClient';

async function PermissionsContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin' && !hasPermission(user.permissions, 'users.manage')) {
    redirect('/');
  }

  return (
    <>
      <PermissionsClient currentUserId={user.id} />
    </>
  );
}

export default function PermissionsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Permissions...</div>}>
      <PermissionsContent />
    </Suspense>
  );
}
