import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AiInsightsClient } from '@/components/AiInsightsClient';

async function AiInsightsContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  return (
    <>
      <AiInsightsClient />
    </>
  );
}

export default function AiInsightsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading AI Intelligence...</div>}>
      <AiInsightsContent />
    </Suspense>
  );
}
