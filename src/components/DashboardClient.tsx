'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  Search,
  Users,
  Sparkles,
  PhoneCall,
  Star,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import type { DashboardData } from '@/lib/leads-query';
import type { BusinessCategory, LeadSource, LeadStatus } from '@/types/crm';

const SOURCE_LABELS: Record<LeadSource, string> = {
  facebook_lead_ads: 'Facebook Lead Ads',
  facebook_messenger: 'Facebook Messenger',
  instagram_dm: 'Instagram DM',
  whatsapp: 'WhatsApp',
  tiktok_lead_gen: 'TikTok Lead Gen',
  website_form: 'Website Form',
  phone_call: 'Phone Call',
  manual: 'Manual Entry',
};

const STATUS_BADGES: Record<LeadStatus, string> = {
  new: 'bg-blue-50 text-blue-700 border-blue-200',
  contacted: 'bg-amber-50 text-amber-700 border-amber-200',
  interested: 'bg-purple-50 text-purple-700 border-purple-200',
  converted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  lost: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function DashboardClient({
  data,
  initialFilters,
}: {
  data: DashboardData;
  initialFilters: {
    category: BusinessCategory | 'all';
    status: LeadStatus | 'all';
    source: LeadSource | 'all';
    search: string;
  };
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(initialFilters.search);

  function updateFilter(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (!value || value === 'all') {
      params.delete(key);
    } else {
      params.set(key, value);
    }
    router.push(`/?${params.toString()}`);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    updateFilter('search', searchInput.trim());
  }

  const kpiCards = [
    { label: 'Total Leads', value: data.stats.total, icon: Users, color: 'text-slate-700 bg-slate-100' },
    { label: 'New', value: data.stats.new, icon: Sparkles, color: 'text-blue-700 bg-blue-100' },
    { label: 'Contacted', value: data.stats.contacted, icon: PhoneCall, color: 'text-amber-700 bg-amber-100' },
    { label: 'Interested', value: data.stats.interested, icon: Star, color: 'text-purple-700 bg-purple-100' },
    { label: 'Converted', value: data.stats.converted, icon: CheckCircle2, color: 'text-emerald-700 bg-emerald-100' },
    { label: 'Lost', value: data.stats.lost, icon: XCircle, color: 'text-rose-700 bg-rose-100' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Overview"
        description="Monitor your business performance, lead pipeline, and daily operations."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Business Overview' }]}
        actions={
          <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1 shadow-2xs">
            {(
              [
                { id: 'all', label: 'All Businesses' },
                { id: 'real_estate', label: 'Real Estate' },
                { id: 'ecommerce', label: 'E-commerce' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => updateFilter('category', tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                  initialFilters.category === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <span className={`p-1.5 rounded-lg ${card.color}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900">{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, phone, email, product/project, location..."
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800 transition"
          >
            Search
          </button>
        </form>

        <div className="flex gap-2">
          <select
            value={initialFilters.status}
            onChange={(e) => updateFilter('status', e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white text-slate-700"
          >
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="contacted">Contacted</option>
            <option value="interested">Interested</option>
            <option value="converted">Converted</option>
            <option value="lost">Lost</option>
          </select>

          <select
            value={initialFilters.source}
            onChange={(e) => updateFilter('source', e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white text-slate-700"
          >
            <option value="all">All Sources</option>
            {Object.entries(SOURCE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Grid: Source Breakdown + Recent Leads */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Source-wise Breakdown */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Lead Source Breakdown
          </h2>
          {data.sourceBreakdown.length === 0 ? (
            <p className="text-sm text-slate-500">No leads match current filters.</p>
          ) : (
            <div className="space-y-3">
              {data.sourceBreakdown.map((item) => {
                const pct =
                  data.stats.total > 0
                    ? Math.round((item.count / data.stats.total) * 100)
                    : 0;
                return (
                  <div key={item.source}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-700 font-medium">
                        {SOURCE_LABELS[item.source] || item.source}
                      </span>
                      <span className="text-slate-500">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Leads */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Recent Leads</h2>
          {data.leads.length === 0 ? (
            <p className="text-sm text-slate-500">No leads found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                    <th className="py-2.5 pr-4">Customer</th>
                    <th className="py-2.5 pr-4">Category</th>
                    <th className="py-2.5 pr-4">Source</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Interest</th>
                    <th className="py-2.5">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.leads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900">{lead.name}</div>
                        <div className="text-xs text-slate-500">
                          {lead.phone || lead.email || 'No contact'}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 capitalize">
                        {lead.business_category.replace('_', ' ')}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {SOURCE_LABELS[lead.source] || lead.source}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium border capitalize ${
                            STATUS_BADGES[lead.status]
                          }`}
                        >
                          {lead.status}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 max-w-[200px] truncate">
                        {lead.interested_product_or_project || '—'}
                      </td>
                      <td className="py-3 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(lead.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
