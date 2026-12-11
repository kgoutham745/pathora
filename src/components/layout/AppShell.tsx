'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  CloudUpload,
  FilePlus2,
  FlaskConical,
  Loader2,
  LogOut,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAppContext } from '@/components/providers/AppProvider';
import { WorkspaceShellSkeleton } from '@/components/ui/Skeleton';
import { cn, formatDateTime, isSubscriptionActive } from '@/lib/utils';

export function AppShell({
  children,
  requireRole,
}: {
  children: React.ReactNode;
  requireRole?: 'super_admin' | 'lab';
}) {
  const {
    profile,
    lab,
    loading,
    isOnline,
    isSyncing,
    pendingSyncCount,
    lastSyncedAt,
    syncNow,
    signOut,
  } = useAppContext();
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [syncPinned, setSyncPinned] = useState(false);
  const [syncHovered, setSyncHovered] = useState(false);
  const syncWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      if (
        syncWrapRef.current &&
        !syncWrapRef.current.contains(e.target as Node)
      ) {
        setSyncPinned(false);
        setSyncHovered(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSyncPinned(false);
        setSyncHovered(false);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!profile) {
      router.replace('/login');
      return;
    }
    if (requireRole === 'super_admin' && profile.role !== 'super_admin') {
      router.replace('/dashboard');
    }
    if (requireRole === 'lab' && profile.role === 'super_admin') {
      router.replace('/admin');
    }
  }, [loading, profile, requireRole, router]);

  if (loading || !profile) {
    return <WorkspaceShellSkeleton />;
  }

  const isSuperAdmin = profile.role === 'super_admin';
  const isDisabled = !profile.isActive;
  const subscriptionOk =
    isSuperAdmin ||
    !lab ||
    isSubscriptionActive(lab.subscriptionStatus, lab.subscriptionExpiresAt);

  const navItems = isSuperAdmin
    ? [
        { href: '/admin', label: 'Overview', icon: Activity },
        { href: '/admin/labs', label: 'Labs & Plans', icon: Building2 },
        { href: '/admin/users', label: 'Lab Users', icon: Users },
        { href: '/admin/admins', label: 'App Admins', icon: ShieldCheck },
      ]
    : [
        { href: '/dashboard', label: 'Overview', icon: Activity },
        { href: '/reports/new', label: 'New Report', icon: FilePlus2 },
        { href: '/reports', label: 'History', icon: ClipboardList },
        { href: '/settings/tests', label: 'Test Catalog', icon: FlaskConical },
        ...(profile.role === 'lab_admin'
          ? [{ href: '/settings/users', label: 'Team', icon: Users }]
          : []),
        { href: '/settings', label: 'Lab Settings', icon: Settings },
      ];

  const isNavItemActive = (href: string) => {
    if (pathname === href) return true;
    if (!pathname.startsWith(`${href}/`)) return false;
    return !navItems.some(
      (other) =>
        other.href !== href &&
        other.href.startsWith(`${href}/`) &&
        (pathname === other.href || pathname.startsWith(`${other.href}/`))
    );
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await signOut();
      router.push('/login');
    } catch {
      setLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20 md:pb-0">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 md:flex-initial lg:min-w-0">
            <Link
              href={isSuperAdmin ? '/admin' : '/dashboard'}
              className="flex min-w-0 flex-1 items-center gap-2.5"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
                <FlaskConical className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-base font-bold leading-tight text-slate-900">
                  Pathora
                </div>
                <div className="w-full truncate text-xs text-slate-500">
                  {isSuperAdmin ? 'Platform Super Admin' : lab?.name ?? 'Lab Workspace'}
                </div>
              </div>
            </Link>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden shrink-0 items-center gap-1 whitespace-nowrap md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isNavItemActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    active
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Status & User Controls */}
          <div className="flex shrink-0 items-center gap-2">
            <div
              ref={syncWrapRef}
              onMouseEnter={() => setSyncHovered(true)}
              onMouseLeave={() => setSyncHovered(false)}
              className="relative"
            >
              <button
                type="button"
                onClick={() => setSyncPinned((prev) => !prev)}
                aria-expanded={syncPinned || syncHovered}
                title={
                  !profile.isActive
                    ? 'Account disabled'
                    : !isOnline
                    ? 'Offline — click for sync status'
                    : isSyncing
                    ? 'Syncing pending changes...'
                    : pendingSyncCount > 0
                    ? `${pendingSyncCount} change(s) pending sync`
                    : 'Online & up to date'
                }
                className={cn(
                  'relative flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors sm:min-w-[106px]',
                  !isOnline
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : isSyncing
                    ? 'border-sky-300 bg-sky-50 text-sky-800'
                    : pendingSyncCount > 0
                    ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                )}
              >
                {!isOnline ? (
                  <>
                    <WifiOff className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden truncate sm:inline">Offline</span>
                  </>
                ) : isSyncing ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    <span className="hidden truncate sm:inline">Syncing...</span>
                  </>
                ) : pendingSyncCount > 0 ? (
                  <>
                    <CloudUpload className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                    <span className="hidden truncate sm:inline">
                      {pendingSyncCount} Pending
                    </span>
                  </>
                ) : (
                  <>
                    <Wifi className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span className="hidden truncate sm:inline">Up to date</span>
                  </>
                )}
                {pendingSyncCount > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-bold text-white sm:hidden">
                    {pendingSyncCount}
                  </span>
                )}
              </button>

              {(syncPinned || syncHovered) && (
                <div
                  role="dialog"
                  aria-label="Sync status details"
                  className="absolute right-0 top-full z-40 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-lg"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      {!isOnline ? (
                        <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                      ) : isSyncing ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-600" />
                      ) : pendingSyncCount > 0 ? (
                        <CloudUpload className="h-3.5 w-3.5 text-amber-600" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                      {!isOnline
                        ? 'Offline Mode'
                        : isSyncing
                        ? 'Syncing Changes...'
                        : pendingSyncCount > 0
                        ? 'Sync Pending'
                        : 'Up to Date'}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        isOnline
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      )}
                    >
                      {isOnline ? 'Online' : 'Offline'}
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-slate-600">
                    {!isOnline
                      ? pendingSyncCount > 0
                        ? `${pendingSyncCount} offline change(s) queued to sync when connected.`
                        : 'Reports & settings work locally and auto-sync when online.'
                      : pendingSyncCount > 0
                      ? `${pendingSyncCount} local change(s) waiting to sync with cloud.`
                      : 'All reports and settings are synced with the cloud.'}
                  </p>

                  <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">
                      Last synced:{' '}
                      {lastSyncedAt ? formatDateTime(lastSyncedAt) : 'Not yet'}
                    </span>
                  </div>

                  {isOnline && profile.isActive && (
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => void syncNow()}
                      className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                    >
                      <RefreshCw
                        className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin')}
                      />
                      {isSyncing ? 'Syncing...' : 'Sync Now'}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="hidden text-right sm:block">
              <div className="max-w-[140px] truncate text-xs font-semibold text-slate-800">
                {profile.fullName}
              </div>
              <div className="text-[11px] uppercase tracking-wide text-slate-500">
                {profile.role.replace('_', ' ')}
              </div>
            </div>

            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              aria-busy={loggingOut}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-wait disabled:opacity-75"
              title={loggingOut ? 'Signing out...' : 'Sign out'}
            >
              {loggingOut ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                  <span className="hidden sm:inline">Signing out...</span>
                </>
              ) : (
                <LogOut className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Disabled Account Banner */}
        {isDisabled && (
          <div className="border-t border-rose-300 bg-rose-600 px-4 py-2 text-center text-xs font-semibold text-white">
            <ShieldAlert className="mr-1.5 inline h-4 w-4" />
            Account is disabled — you cannot perform any operations. Contact your administrator or support team.
          </div>
        )}

        {/* Subscription Warning Banner */}
        {!isDisabled && !subscriptionOk && (
          <div className="border-t border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">
            <ShieldAlert className="mr-1.5 inline h-4 w-4 text-amber-700" />
            Lab subscription has expired ({lab?.subscriptionStatus}). You can view and manage records, but creating new PDFs is disabled. Contact your administrator or support team to renew.
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl overflow-x-clip px-4 py-6 sm:px-6 print:max-w-none print:overflow-visible print:p-0">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-slate-200 bg-white md:hidden print:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isNavItemActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium',
                active ? 'text-teal-700' : 'text-slate-500'
              )}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-[68px]">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
