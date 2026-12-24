'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Search, Trash2, Edit2, Eye, AlertTriangle, X, Upload } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { formatDhakaDateTime, formatRelativeTime } from '@/lib/date-utils';
import type { SessionUser } from '@/lib/auth';
import type { BusinessCategory, Lead, LeadSource, LeadStatus } from '@/types/crm';

type LeadRow = Lead & {
  assigned_agent_name?: string | null;
  source_created_at?: string | null;
};

const STATUS_BADGES: Record<LeadStatus, string> = {
  new: 'bg-blue-50 text-blue-700 border-blue-200',
  contacted: 'bg-amber-50 text-amber-700 border-amber-200',
  interested: 'bg-purple-50 text-purple-700 border-purple-200',
  converted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  lost: 'bg-rose-50 text-rose-700 border-rose-200',
};

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  source: 'manual' as LeadSource,
  business_category: 'real_estate' as BusinessCategory,
  status: 'new' as LeadStatus,
  interested_product_or_project: '',
  budget: '',
  location: '',
  raw_message: '',
  assigned_agent_id: '',
};

export function LeadsClient({
  initialLeads,
  agents,
  currentUser,
}: {
  initialLeads: LeadRow[];
  agents: { id: string; full_name: string; role: string }[];
  currentUser: SessionUser;
}) {
  const [leads, setLeads] = useState<LeadRow[]>(initialLeads);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [showModal, setShowModal] = useState(false);
  const [editingLead, setEditingLead] = useState<LeadRow | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [duplicateLead, setDuplicateLead] = useState<Lead | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LeadRow | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [importRows, setImportRows] = useState<Record<string, string>[]>([]);
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [importSummary, setImportSummary] = useState<{
    total: number;
    created: number;
    updated: number;
    skipped: number;
    failed: number;
  } | null>(null);

  const filtered = leads.filter((l) => {
    if (categoryFilter !== 'all' && l.business_category !== categoryFilter) return false;
    if (statusFilter !== 'all' && l.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${l.name} ${l.phone || ''} ${l.email || ''} ${l.interested_product_or_project || ''} ${l.location || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  function openAddModal() {
    setEditingLead(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setDuplicateLead(null);
    setShowModal(true);
  }

  function openEditModal(lead: LeadRow) {
    setEditingLead(lead);
    setForm({
      name: lead.name,
      phone: lead.phone || '',
      email: lead.email || '',
      source: lead.source,
      business_category: lead.business_category,
      status: lead.status,
      interested_product_or_project: lead.interested_product_or_project || '',
      budget: lead.budget || '',
      location: lead.location || '',
      raw_message: lead.raw_message || '',
      assigned_agent_id: lead.assigned_agent_id || '',
    });
    setFormError('');
    setDuplicateLead(null);
    setShowModal(true);
  }

  async function refreshLeads() {
    const res = await fetch('/api/leads');
    if (res.ok) {
      const data = await res.json();
      setLeads(data.leads);
    }
  }

  async function handleSave(e: React.FormEvent, forceMerge = false) {
    e.preventDefault();
    setSaving(true);
    setFormError('');

    try {
      const url = editingLead ? `/api/leads/${editingLead.id}` : '/api/leads';
      const method = editingLead ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, force_merge: forceMerge }),
      });

      const data = await res.json();
      if (res.status === 409 && data.duplicate) {
        setDuplicateLead(data.duplicate);
        setSaving(false);
        return;
      }

      if (!res.ok) {
        setFormError(data.error || 'Failed to save lead.');
        setSaving(false);
        return;
      }

      await refreshLeads();
      setShowModal(false);
      setDuplicateLead(null);
    } catch {
      setFormError('Network error.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/leads/${deleteTarget.id}`, { method: 'DELETE' });
    if (res.ok) {
      setLeads((prev) => prev.filter((l) => l.id !== deleteTarget.id));
      setDeleteTarget(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lead Management"
        description="Manage, track, deduplicate, and convert your business leads."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Leads' }]}
        actions={
          <>
            <button
              onClick={() => {
                setImportRows([]);
                setImportSummary(null);
                setShowImport(true);
              }}
              className="inline-flex items-center gap-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-lg text-sm font-medium transition"
            >
              <Upload className="w-4 h-4" />
              Import CSV
            </button>
            <a
              href="/api/analytics/export"
              className="inline-flex items-center gap-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-lg text-sm font-medium transition"
            >
              Export CSV
            </a>
            <button
              onClick={openAddModal}
              className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition"
            >
              <Plus className="w-4 h-4" />
              Add Lead
            </button>
          </>
        }
      />

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, email, project, location..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
        >
          <option value="all">All Categories</option>
          <option value="real_estate">Real Estate</option>
          <option value="ecommerce">E-commerce</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="interested">Interested</option>
          <option value="converted">Converted</option>
          <option value="lost">Lost</option>
        </select>
      </div>

      {/* Leads Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No leads found matching your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Assigned Agent</th>
                  <th className="py-3 px-4">Received At (BDT)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <Link
                        href={`/leads/${lead.id}`}
                        className="font-medium text-blue-600 hover:underline"
                      >
                        {lead.name}
                      </Link>
                      <div className="text-xs text-slate-500">
                        {lead.phone || '—'} {lead.email ? `• ${lead.email}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs capitalize text-slate-600">
                      {lead.business_category.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {lead.source.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium border capitalize ${
                          STATUS_BADGES[lead.status]
                        }`}
                      >
                        {lead.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {lead.assigned_agent_name || 'Unassigned'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                      <div>{formatDhakaDateTime(lead.source_created_at || lead.created_at)}</div>
                      <div className="text-[11px] text-slate-400">
                        {formatRelativeTime(lead.source_created_at || lead.created_at)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <Link
                        href={`/leads/${lead.id}`}
                        className="inline-flex p-1.5 rounded hover:bg-slate-100 text-slate-600"
                        title="View Details"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                      <button
                        onClick={() => openEditModal(lead)}
                        className="inline-flex p-1.5 rounded hover:bg-slate-100 text-slate-600"
                        title="Edit Lead"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {currentUser.role === 'admin' && (
                        <button
                          onClick={() => setDeleteTarget(lead)}
                          className="inline-flex p-1.5 rounded hover:bg-rose-50 text-rose-600"
                          title="Delete Lead"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingLead ? 'Edit Lead' : 'Add New Lead'}
              </h2>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {formError}
              </div>
            )}

            {duplicateLead && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 text-amber-800 font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  Duplicate Lead Detected
                </div>
                <p className="text-xs text-amber-700">
                  Existing lead: <strong>{duplicateLead.name}</strong> ({duplicateLead.phone || duplicateLead.email}) — Source: {duplicateLead.source}.
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={(e) => handleSave(e, true)}
                    className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-medium hover:bg-amber-700"
                  >
                    Merge with Existing Lead
                  </button>
                  <Link
                    href={`/leads/${duplicateLead.id}`}
                    className="px-3 py-1.5 bg-white border border-amber-300 text-amber-800 rounded-lg text-xs font-medium"
                  >
                    View Existing
                  </Link>
                </div>
              </div>
            )}

            <form onSubmit={(e) => handleSave(e, false)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+88017..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={form.business_category}
                    onChange={(e) =>
                      setForm({ ...form, business_category: e.target.value as BusinessCategory })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="real_estate">Real Estate</option>
                    <option value="ecommerce">E-commerce</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as LeadStatus })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="interested">Interested</option>
                    <option value="converted">Converted</option>
                    <option value="lost">Lost</option>
                  </select>
                </div>
                {currentUser.role !== 'agent' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Assign Agent
                    </label>
                    <select
                      value={form.assigned_agent_id}
                      onChange={(e) => setForm({ ...form, assigned_agent_id: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      <option value="">Unassigned</option>
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.full_name} ({a.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Interested Product / Project
                </label>
                <input
                  value={form.interested_product_or_project}
                  onChange={(e) =>
                    setForm({ ...form, interested_product_or_project: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Budget</label>
                  <input
                    value={form.budget}
                    onChange={(e) => setForm({ ...form, budget: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
                  <input
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-sm text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingLead ? 'Update Lead' : 'Create Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Delete Lead?</h3>
            <p className="text-sm text-slate-600">
              Are you sure you want to permanently delete <strong>{deleteTarget.name}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 bg-rose-600 text-white rounded-lg text-sm font-medium hover:bg-rose-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Import Leads (CSV)</h3>
              <button onClick={() => setShowImport(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              type="file"
              accept=".csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file || file.size > 2 * 1024 * 1024) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const lines = String(reader.result || '').split(/\r?\n/).filter(Boolean);
                  if (lines.length < 2) return;
                  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
                  const parsed = lines.slice(1, 501).map((line) => {
                    const cols = line.split(',');
                    const obj: Record<string, string> = {};
                    headers.forEach((h, idx) => {
                      obj[h] = (cols[idx] || '').trim().replace(/^"|"$/g, '');
                    });
                    return obj;
                  });
                  setImportRows(parsed);
                };
                reader.readAsText(file);
              }}
              className="w-full text-xs border border-slate-200 rounded-lg p-2"
            />

            <div className="flex items-center gap-3 text-xs">
              <span className="font-medium text-slate-700">Duplicate handling:</span>
              <select
                value={duplicateMode}
                onChange={(e) => setDuplicateMode(e.target.value as 'skip' | 'update')}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
              >
                <option value="skip">Skip duplicates</option>
                <option value="update">Update existing leads</option>
              </select>
            </div>

            {importRows.length > 0 && (
              <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
                Ready to import <strong>{importRows.length}</strong> rows.
              </div>
            )}

            {importSummary && (
              <div className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-lg">
                Total: {importSummary.total} • Created: {importSummary.created} • Updated:{' '}
                {importSummary.updated} • Skipped: {importSummary.skipped} • Failed:{' '}
                {importSummary.failed}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowImport(false)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-sm"
              >
                Close
              </button>
              <button
                disabled={importRows.length === 0 || saving}
                onClick={async () => {
                  setSaving(true);
                  const res = await fetch('/api/leads/import', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ rows: importRows, duplicateMode }),
                  });
                  if (res.ok) {
                    setImportSummary(await res.json());
                    await refreshLeads();
                  }
                  setSaving(false);
                }}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
              >
                {saving ? 'Importing...' : 'Confirm Import'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
