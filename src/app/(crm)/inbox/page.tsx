import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { InboxClient } from '@/components/InboxClient';

async function InboxContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  return <InboxClient />;
}

export default function InboxPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Inbox...</div>}>
      <InboxContent />
    </Suspense>
  );
}
