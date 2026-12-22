import type { UserRole } from '@/types/crm';

export const PERMISSION_MODULES = {
  Leads: [
    'leads.view_all',
    'leads.view_assigned',
    'leads.create',
    'leads.edit',
    'leads.delete',
    'leads.assign',
    'leads.export',
  ],
  Customers: [
    'customers.view',
    'customers.create',
    'customers.edit',
    'customers.delete',
    'customers.export',
  ],
  'Follow-ups': [
    'followups.view_all',
    'followups.view_assigned',
    'followups.create',
    'followups.edit',
    'followups.delete',
  ],
  Analytics: [
    'analytics.view_team',
    'analytics.view_own',
    'analytics.export',
  ],
  'Real Estate': [
    'projects.view',
    'projects.manage',
    'plots.view',
    'plots.manage',
    'bookings.view',
    'bookings.manage',
  ],
  'E-commerce': [
    'products.view',
    'products.manage',
    'orders.view',
    'orders.manage',
  ],
  Other: [
    'users.view',
    'users.manage',
    'simulator.use',
    'settings.manage',
  ],
} as const;

export type Permission =
  (typeof PERMISSION_MODULES)[keyof typeof PERMISSION_MODULES][number];

export const ALL_PERMISSIONS: Permission[] = Object.values(PERMISSION_MODULES).flat();

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, Permission[]> = {
  admin: [...ALL_PERMISSIONS],
  manager: [
    'leads.view_all',
    'leads.view_assigned',
    'leads.create',
    'leads.edit',
    'leads.assign',
    'leads.export',
    'customers.view',
    'customers.create',
    'customers.edit',
    'customers.export',
    'followups.view_all',
    'followups.view_assigned',
    'followups.create',
    'followups.edit',
    'analytics.view_team',
    'analytics.view_own',
    'analytics.export',
    'projects.view',
    'projects.manage',
    'plots.view',
    'plots.manage',
    'bookings.view',
    'bookings.manage',
    'products.view',
    'products.manage',
    'orders.view',
    'orders.manage',
    'users.view',
  ],
  agent: [
    'leads.view_assigned',
    'leads.create',
    'leads.edit',
    'customers.view',
    'customers.create',
    'followups.view_assigned',
    'followups.create',
    'followups.edit',
    'analytics.view_own',
    'projects.view',
    'plots.view',
    'bookings.view',
    'products.view',
    'orders.view',
  ],
};

export function resolveEffectivePermissions(
  role: UserRole,
  granted: string[] = [],
  revoked: string[] = []
): Permission[] {
  const base = new Set<string>(ROLE_DEFAULT_PERMISSIONS[role] || []);
  for (const g of granted) {
    if ((ALL_PERMISSIONS as string[]).includes(g)) base.add(g);
  }
  for (const r of revoked) {
    base.delete(r);
  }
  return Array.from(base) as Permission[];
}

export function hasPermission(
  permissions: string[] | undefined,
  required: Permission
): boolean {
  return Array.isArray(permissions) && permissions.includes(required);
}
