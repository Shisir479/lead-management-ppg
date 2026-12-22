import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { FollowUpsClient } from '@/components/FollowUpsClient';

async function FollowUpsContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  return <FollowUpsClient />;
}

export default function FollowUpsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Follow-ups...</div>}>
      <FollowUpsContent />
    </Suspense>
  );
}
