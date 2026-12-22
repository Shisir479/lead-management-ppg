import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { getDashboardData } from '@/lib/leads-query';
import { DashboardClient } from '@/components/DashboardClient';
import type { BusinessCategory, LeadSource, LeadStatus } from '@/types/crm';

async function DashboardContent({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    status?: string;
    source?: string;
    search?: string;
  }>;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  const params = await searchParams;
  const category = (params.category as BusinessCategory | 'all') || 'all';
  const status = (params.status as LeadStatus | 'all') || 'all';
  const source = (params.source as LeadSource | 'all') || 'all';
  const search = params.search || '';

  const data = await getDashboardData(user, { category, status, source, search });

  return (
    <>
      <DashboardClient
        data={data}
        initialFilters={{ category, status, source, search }}
      />
    </>
  );
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    status?: string;
    source?: string;
    search?: string;
  }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading CRM Dashboard...
        </div>
      }
    >
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
