import type { LucideIcon } from 'lucide-react';

export function StatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  accent = 'slate',
}: {
  label: string;
  value: string | number;
  subtitle?: string;
  icon?: LucideIcon;
  accent?: 'slate' | 'blue' | 'emerald' | 'amber' | 'rose' | 'purple';
}) {
  const accentMap = {
    slate: 'bg-slate-100 text-slate-600',
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    purple: 'bg-purple-50 text-purple-600',
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs">
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">
          {label}
        </span>
        {Icon && (
          <span className={`p-2 rounded-lg ${accentMap[accent]}`}>
            <Icon className="w-4 h-4" />
          </span>
        )}
      </div>
      <div className="text-2xl font-semibold tracking-tight text-slate-900">{value}</div>
      {subtitle && <div className="text-xs text-slate-500 mt-1">{subtitle}</div>}
    </div>
  );
}
