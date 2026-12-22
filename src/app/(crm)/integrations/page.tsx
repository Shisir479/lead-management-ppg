import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { IntegrationsClient } from '@/components/IntegrationsClient';

async function IntegrationsContent() {
  const user = await getSessionUser();
  if (!user) redirect('/login');

  const integrationStatuses = [
    {
      name: 'Facebook Lead Ads',
      endpoint: '/api/webhooks/meta',
      configured: Boolean(process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN),
      requiredEnv: ['META_APP_SECRET', 'META_VERIFY_TOKEN', 'META_PAGE_ACCESS_TOKEN'],
    },
    {
      name: 'Facebook Messenger',
      endpoint: '/api/webhooks/meta',
      configured: Boolean(process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN),
      requiredEnv: ['META_APP_SECRET', 'META_VERIFY_TOKEN', 'META_PAGE_ACCESS_TOKEN'],
    },
    {
      name: 'Instagram DM',
      endpoint: '/api/webhooks/meta',
      configured: Boolean(process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN),
      requiredEnv: ['META_APP_SECRET', 'META_VERIFY_TOKEN', 'META_PAGE_ACCESS_TOKEN'],
    },
    {
      name: 'WhatsApp Business Cloud API',
      endpoint: '/api/webhooks/whatsapp',
      configured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN && process.env.META_APP_SECRET),
      requiredEnv: ['WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_ACCESS_TOKEN', 'META_APP_SECRET'],
    },
    {
      name: 'TikTok Lead Generation',
      endpoint: '/api/webhooks/tiktok',
      configured: Boolean(process.env.TIKTOK_WEBHOOK_SECRET),
      requiredEnv: ['TIKTOK_WEBHOOK_SECRET'],
    },
    {
      name: 'Website / Landing Page Forms',
      endpoint: '/api/webhooks/website',
      configured: Boolean(process.env.WEBSITE_WEBHOOK_SECRET),
      requiredEnv: ['WEBSITE_WEBHOOK_SECRET'],
    },
  ];

  return (
    <>
      <IntegrationsClient statuses={integrationStatuses} userRole={user.role} />
    </>
  );
}

export default function IntegrationsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading Integrations...
        </div>
      }
    >
      <IntegrationsContent />
    </Suspense>
  );
}
