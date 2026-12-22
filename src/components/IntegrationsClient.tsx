'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, AlertCircle, Play, Webhook } from 'lucide-react';
import type { BusinessCategory, LeadSource, UserRole } from '@/types/crm';

interface IntegrationStatus {
  name: string;
  endpoint: string;
  configured: boolean;
  requiredEnv: string[];
}

export function IntegrationsClient({
  statuses,
  userRole,
}: {
  statuses: IntegrationStatus[];
  userRole: UserRole;
}) {
  const [source, setSource] = useState<LeadSource>('facebook_lead_ads');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState<BusinessCategory>('real_estate');
  const [interest, setInterest] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    leadId: string;
    isDuplicate: boolean;
  } | null>(null);
  const [error, setError] = useState('');

  async function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setResult(null);

    try {
      const res = await fetch('/api/simulator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source,
          name,
          phone,
          email,
          business_category: category,
          interested_product_or_project: interest,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Simulation failed');
      } else {
        setResult({ leadId: data.lead.id, isDuplicate: data.isDuplicate });
      }
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Integrations & Lead Simulator</h1>
        <p className="text-sm text-slate-500">
          Real webhook configuration status (credentials stay in server environment variables).
        </p>
      </div>

      {/* Integration Status Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {statuses.map((item) => (
          <div
            key={item.name}
            className="bg-white rounded-xl border border-slate-200 p-5 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Webhook className="w-4 h-4 text-blue-600 shrink-0" />
                <h3 className="font-semibold text-sm text-slate-900">{item.name}</h3>
              </div>
              {item.configured ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3" />
                  Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                  <AlertCircle className="w-3 h-3" />
                  Not Configured
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500">
              Endpoint: <code className="bg-slate-100 px-1.5 py-0.5 rounded">{item.endpoint}</code>
            </div>
            <div className="text-[11px] text-slate-400">
              Required env: {item.requiredEnv.join(', ')}
            </div>
          </div>
        ))}
      </div>

      {/* Lead Simulator (Admin Only) */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Lead Simulator (Testing Only)</h2>
          <p className="text-xs text-slate-500">
            Simulates incoming leads through the unified lead-processing service without paid APIs.
          </p>
        </div>

        {userRole !== 'admin' ? (
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-600">
            Only Administrators can run the Lead Simulator.
          </div>
        ) : (
          <form onSubmit={handleSimulate} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {error}
              </div>
            )}
            {result && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center justify-between">
                <span>
                  {result.isDuplicate
                    ? 'Duplicate detected & merged into existing lead!'
                    : 'New lead created via unified processor!'}
                </span>
                <Link
                  href={`/leads/${result.leadId}`}
                  className="font-semibold underline ml-2"
                >
                  View Lead
                </Link>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Channel</label>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value as LeadSource)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="facebook_lead_ads">Facebook Lead Ads</option>
                  <option value="facebook_messenger">Facebook Messenger</option>
                  <option value="instagram_dm">Instagram DM</option>
                  <option value="whatsapp">WhatsApp Business</option>
                  <option value="tiktok_lead_gen">TikTok Lead Generation</option>
                  <option value="website_form">Website Form</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Customer Name *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kamal Hossain"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Optional (auto-extracted from message)"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Business Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BusinessCategory)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="real_estate">Real Estate</option>
                  <option value="ecommerce">E-commerce</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Interested Product / Project
                </label>
                <input
                  value={interest}
                  onChange={(e) => setInterest(e.target.value)}
                  placeholder="e.g. 5 Katha Plot"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Customer Message
              </label>
              <textarea
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="e.g. Hi, please call me on 01711000111 regarding the plot."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
            >
              <Play className="w-4 h-4" />
              {loading ? 'Simulating...' : 'Simulate Incoming Lead'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
