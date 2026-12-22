'use client';

import { useEffect, useState } from 'react';
import { Shield, RotateCcw, Save } from 'lucide-react';
import {
  PERMISSION_MODULES,
  ROLE_DEFAULT_PERMISSIONS,
  type Permission,
} from '@/lib/permissions';
import type { UserRole } from '@/types/crm';

interface EmployeePerm {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  granted_permissions: string[];
  revoked_permissions: string[];
  effective_permissions: Permission[];
}

export function PermissionsClient({ currentUserId }: { currentUserId: string }) {
  const [employees, setEmployees] = useState<EmployeePerm[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function loadEmployees() {
    const res = await fetch('/api/admin/permissions');
    if (res.ok) {
      const data = await res.json();
      setEmployees(data.employees);
      if (data.employees.length > 0 && !selectedId) {
        selectEmployee(data.employees[0]);
      }
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/admin/permissions');
      if (res.ok && active) {
        const data = await res.json();
        setEmployees(data.employees);
        if (data.employees.length > 0) {
          setSelectedId(data.employees[0].id);
          setChecked(new Set(data.employees[0].effective_permissions));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function selectEmployee(emp: EmployeePerm) {
    setSelectedId(emp.id);
    setChecked(new Set(emp.effective_permissions));
    setMessage('');
    setError('');
  }

  const selected = employees.find((e) => e.id === selectedId);

  function togglePerm(perm: string) {
    const next = new Set(checked);
    if (next.has(perm)) next.delete(perm);
    else next.add(perm);
    setChecked(next);
  }

  async function handleSave() {
    if (!selected) return;
    setSaving(true);
    setMessage('');
    setError('');

    const defaults = new Set<string>(ROLE_DEFAULT_PERMISSIONS[selected.role] || []);
    const granted = Array.from(checked).filter((p) => !defaults.has(p));
    const revoked = Array.from(defaults).filter((p) => !checked.has(p));

    const res = await fetch('/api/admin/permissions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: selected.id,
        granted_permissions: granted,
        revoked_permissions: revoked,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to save permissions.');
    } else {
      setMessage('Permissions saved and applied immediately.');
      await loadEmployees();
    }
    setSaving(false);
  }

  async function handleReset() {
    if (!selected) return;
    setSaving(true);
    setMessage('');
    setError('');

    const res = await fetch('/api/admin/permissions/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: selected.id }),
    });

    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to reset permissions.');
    } else {
      setChecked(new Set(data.effective_permissions));
      setMessage('Permissions reset to role defaults.');
      await loadEmployees();
    }
    setSaving(false);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Shield className="w-6 h-6 text-blue-600" />
          Employee Permission Management
        </h1>
        <p className="text-sm text-slate-500">
          Grant or revoke granular permissions per employee. Changes take effect immediately.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Employee List */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 h-fit">
          <h2 className="font-semibold text-sm text-slate-800 mb-3">Employees</h2>
          {employees.map((emp) => (
            <button
              key={emp.id}
              onClick={() => selectEmployee(emp)}
              className={`w-full text-left p-3 rounded-lg border transition ${
                emp.id === selectedId
                  ? 'bg-blue-50 border-blue-300'
                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <div className="font-medium text-sm text-slate-900">
                {emp.full_name} {emp.id === currentUserId ? '(You)' : ''}
              </div>
              <div className="text-xs text-slate-500">{emp.email}</div>
              <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-white border border-slate-200 text-slate-700">
                {emp.role}
              </span>
            </button>
          ))}
        </div>

        {/* Permission Editor */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          {!selected ? (
            <p className="text-sm text-slate-500">Select an employee to edit permissions.</p>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{selected.full_name}</h2>
                  <p className="text-xs text-slate-500">
                    Role: <span className="uppercase font-semibold">{selected.role}</span> •{' '}
                    {checked.size} enabled
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleReset}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset to Default
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Changes
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                  {error}
                </div>
              )}
              {message && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
                  {message}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {Object.entries(PERMISSION_MODULES).map(([moduleName, perms]) => (
                  <div key={moduleName} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-600">
                      {moduleName}
                    </h3>
                    <div className="space-y-1.5">
                      {perms.map((perm) => (
                        <label
                          key={perm}
                          className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked.has(perm)}
                            onChange={() => togglePerm(perm)}
                            className="rounded border-slate-300 text-blue-600"
                          />
                          <span>{perm}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
