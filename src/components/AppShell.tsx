'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Webhook,
  Menu,
  X,
  Building2,
  Kanban,
  BarChart3,
  UserCheck,
  MapPin,
  Shield,
  Sparkles,
  FileBarChart2,
  Search,
  Moon,
  Palette,
  User as UserIcon,
  Settings,
  Bell,
  LogOut,
  Activity,
  Zap,
  Inbox,
  CalendarClock,
} from 'lucide-react';
import { LogoutButton } from '@/components/LogoutButton';
import { NotificationBell } from '@/components/NotificationBell';
import type { SessionUser } from '@/lib/auth';

const NAV_GROUPS = [
  {
    label: 'Core',
    items: [
      { href: '/', label: 'Business Overview', icon: LayoutDashboard },
      { href: '/inbox', label: 'Inbox', icon: Inbox },
      { href: '/leads', label: 'Leads', icon: Users },
      { href: '/follow-ups', label: 'Follow-ups', icon: CalendarClock },
      { href: '/sales-team', label: 'Sales Team', icon: Users },
      { href: '/teams', label: 'Teams & Distribution', icon: Users },
      { href: '/customers', label: 'Customers 360°', icon: UserCheck },
      { href: '/pipeline', label: 'Pipeline', icon: Kanban },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { href: '/analytics', label: 'Analytics', icon: BarChart3 },
      { href: '/reports', label: 'Reports', icon: FileBarChart2 },
      { href: '/ai-insights', label: 'AI Intelligence', icon: Sparkles },
    ],
  },
];

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const initials = user.full_name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-950 text-slate-200 w-64 border-r border-slate-800">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-800/80">
        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shadow-xs">
          <Building2 className="w-4 h-4 text-white" />
        </div>
        <div>
          <div className="font-semibold text-sm tracking-tight text-white">LeadCRM</div>
          <div className="text-[11px] text-slate-400">Enterprise Operations</div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto no-scrollbar">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                      active
                        ? 'bg-slate-800/90 text-white border-l-2 border-blue-500'
                        : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}

        <div>
          <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Administration
          </div>
          <div className="space-y-0.5">
            <Link
              href="/integrations"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                pathname === '/integrations'
                  ? 'bg-slate-800/90 text-white border-l-2 border-blue-500'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
              }`}
            >
              <Webhook className="w-4 h-4 shrink-0" />
              Integrations
            </Link>
            {user.role === 'admin' && (
              <>
                <Link
                  href="/permissions"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                    pathname === '/permissions'
                      ? 'bg-slate-800/90 text-white border-l-2 border-blue-500'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  Permissions
                </Link>
                <Link
                  href="/system-health"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                    pathname === '/system-health'
                      ? 'bg-slate-800/90 text-white border-l-2 border-blue-500'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Activity className="w-4 h-4 shrink-0" />
                  System Health
                </Link>
                <Link
                  href="/workflows"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                    pathname === '/workflows'
                      ? 'bg-slate-800/90 text-white border-l-2 border-blue-500'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Zap className="w-4 h-4 shrink-0" />
                  Workflows
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <div className="p-4 border-t border-slate-800/80 space-y-3 bg-slate-900/40">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-medium text-white truncate">{user.full_name}</div>
            <div className="text-xs text-slate-400 truncate">{user.email}</div>
          </div>
          <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-slate-800 text-blue-300 border border-slate-700">
            {user.role}
          </span>
        </div>
        <div className="pt-1 flex items-center justify-between">
          <LogoutButton />
          <NotificationBell />
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-screen bg-slate-50/70 flex overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:shrink-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex">
            {sidebarContent}
            <button
              onClick={() => setMobileOpen(false)}
              className="ml-2 mt-3 p-2 rounded-lg bg-white text-slate-700 h-fit shadow"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Global Topbar (Desktop & Mobile) */}
        <header className="shrink-0 z-30 flex items-center justify-between bg-white border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 h-16">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-1.5 rounded-lg text-slate-700 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link
              href="/leads"
              className="hidden sm:flex items-center justify-between w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-400 hover:border-slate-300 transition"
            >
              <span className="inline-flex items-center gap-2">
                <Search className="w-3.5 h-3.5" />
                Search leads, customers, plots...
              </span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-medium bg-white border border-slate-200 rounded text-slate-500">
                ⌘K
              </kbd>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition"
              aria-label="Theme"
            >
              <Moon className="w-4 h-4" />
            </button>
            <button
              type="button"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition"
              aria-label="Appearance"
            >
              <Palette className="w-4 h-4" />
            </button>
            <NotificationBell />

            <div className="relative pl-1">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center text-xs font-semibold hover:bg-emerald-100 transition"
                aria-label="User menu"
              >
                {initials}
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-50">
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {user.full_name}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{user.email}</div>
                  </div>
                  <div className="py-1">
                    <Link
                      href="/leads"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <UserIcon className="w-4 h-4 text-slate-400" />
                      Profile
                    </Link>
                    <Link
                      href={user.role === 'admin' ? '/permissions' : '/integrations'}
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Settings className="w-4 h-4 text-slate-400" />
                      Settings
                    </Link>
                    <Link
                      href="/analytics"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <Bell className="w-4 h-4 text-slate-400" />
                      Notifications
                    </Link>
                  </div>
                  <div className="border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 text-left"
                    >
                      <LogOut className="w-4 h-4 text-slate-400" />
                      Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl w-full mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
