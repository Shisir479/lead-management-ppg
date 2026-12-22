import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { SalesTeamClient } from '@/components/SalesTeamClient';

async function SalesTeamContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role === 'agent') redirect('/');

  return <SalesTeamClient />;
}

export default function SalesTeamPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Sales Team...</div>}>
      <SalesTeamContent />
    </Suspense>
  );
}
