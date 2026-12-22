import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { TeamsClient } from '@/components/TeamsClient';

async function TeamsContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  return <TeamsClient userRole={user.role} />;
}

export default function TeamsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Teams...</div>}>
      <TeamsContent />
    </Suspense>
  );
}
