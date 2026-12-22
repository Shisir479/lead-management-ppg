import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { WorkflowsClient } from '@/components/WorkflowsClient';

async function WorkflowsContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect('/');

  return <WorkflowsClient />;
}

export default function WorkflowsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Workflows...</div>}>
      <WorkflowsContent />
    </Suspense>
  );
}
