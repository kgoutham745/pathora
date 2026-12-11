'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Crown,
  FileBarChart2,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { CardsGridSkeleton, ListRowsSkeleton } from '@/components/ui/Skeleton';
import { isRootSuperAdmin } from '@/lib/pathology/permissions';
import {
  AdminDisabledBanner,
  AdminToast,
} from '@/components/admin/AdminShared';
import { useAdminLabs } from '@/components/admin/useAdminLabs';
import { cn, formatDateOnly, isSubscriptionActive } from '@/lib/utils';

export default function AdminOverviewPage() {
  const { profile, supabaseConfigured } = useAppContext();
  const isDisabled = profile ? !profile.isActive : false;
  const isRootAdmin = isRootSuperAdmin(profile);
  const { labs, summary, loading, error } = useAdminLabs(
    isDisabled,
    supabaseConfigured
  );

  return (
    <AppShell requireRole="super_admin">
      <div className="space-y-6">
        {isDisabled ? (
          <AdminDisabledBanner />
        ) : (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold text-slate-900">
                    Pathora Admin Overview
                  </h1>
                  {isRootAdmin && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      <Crown className="h-3.5 w-3.5 text-amber-700" />
                      Root Master Admin
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600">
                  Platform health, lab subscriptions, user capacity, and monthly
                  report volume across all registered diagnostic centres.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/admin/labs"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  <Building2 className="h-4 w-4" />
                  Manage Labs &amp; Plans
                </Link>
                <Link
                  href="/admin/users"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Users className="h-4 w-4 text-teal-700" />
                  Manage Lab Users
                </Link>
                {isRootAdmin && (
                  <Link
                    href="/admin/admins"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <ShieldCheck className="h-4 w-4 text-amber-700" />
                    App Admins
                  </Link>
                )}
              </div>
            </div>

            {error && <AdminToast message={{ type: 'err', text: error }} />}

            {/* Platform Analytics Summary Cards */}
            {loading && !summary ? (
              <CardsGridSkeleton
                cards={5}
                colsClass="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
              />
            ) : (
              summary && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                    <span>Active Labs</span>
                    <Building2 className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {summary.activeLabs}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    of {summary.totalLabs} registered
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                    <span>Expired Labs</span>
                    <ShieldAlert className="h-4 w-4 text-rose-600" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {summary.expiredLabs}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Expired, past due, or suspended
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                    <span>Total User Accounts</span>
                    <Users className="h-4 w-4 text-indigo-600" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {summary.totalUserAccounts}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    All lab &amp; admin accounts
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                    <span>Reports This Month</span>
                    <FileBarChart2 className="h-4 w-4 text-teal-700" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-slate-900">
                      {summary.thisMonthReports}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
                        summary.monthDeltaCount > 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : summary.monthDeltaCount < 0
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      )}
                    >
                      {summary.monthDeltaCount > 0 ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : summary.monthDeltaCount < 0 ? (
                        <TrendingDown className="h-3 w-3" />
                      ) : null}
                      {summary.monthDeltaCount >= 0
                        ? `+${summary.monthDeltaCount}`
                        : summary.monthDeltaCount}
                      {summary.monthDeltaPercent !== null
                        ? ` (${summary.monthDeltaPercent > 0 ? '+' : ''}${summary.monthDeltaPercent}%)`
                        : ''}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Previous month: {summary.lastMonthReports}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                    <span>Total Reports</span>
                    <CheckCircle2 className="h-4 w-4 text-teal-700" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {summary.totalReports}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Across all labs
                  </p>
                </div>
              </div>
              )
            )}

            {/* Per-Lab Analytics Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h2 className="text-base font-bold text-slate-900">
                  Lab Activity &amp; Monthly Volume ({labs.length})
                </h2>
                <Link
                  href="/admin/labs"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                >
                  Open Labs &amp; Plans
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {loading ? (
                <ListRowsSkeleton rows={5} />
              ) : labs.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No labs onboarded yet. Go to Labs &amp; Plans to add one.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Lab</th>
                        <th className="px-4 py-3">Plan &amp; Status</th>
                        <th className="px-4 py-3">Expiry</th>
                        <th className="px-4 py-3">Users</th>
                        <th className="px-4 py-3">This Month</th>
                        <th className="px-4 py-3">Prev Month</th>
                        <th className="px-4 py-3">MoM Change</th>
                        <th className="px-4 py-3">Total Reports</th>
                        <th className="px-4 py-3 text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {labs.map((lab) => {
                        const subActive =
                          lab.isActiveSubscription ??
                          isSubscriptionActive(
                            lab.subscriptionStatus,
                            lab.subscriptionExpiresAt
                          );
                        const delta = lab.monthDeltaCount ?? 0;
                        return (
                          <tr key={lab.id} className="hover:bg-slate-50/60">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">
                                {lab.name}
                              </div>
                              <div className="text-xs text-slate-500">
                                /{lab.slug}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={cn(
                                  'rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase',
                                  subActive
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                )}
                              >
                                {lab.subscriptionPlan} •{' '}
                                {subActive ? 'Active' : 'Expired'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {lab.subscriptionExpiresAt
                                ? formatDateOnly(lab.subscriptionExpiresAt)
                                : 'Unlimited'}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium text-slate-700">
                              {lab.userCount ?? 0} / {lab.maxUsers}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                              {lab.thisMonthReportCount ?? 0} /{' '}
                              {lab.monthlyReportLimit}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {lab.lastMonthReportCount ?? 0}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                  delta > 0
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : delta < 0
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-slate-100 text-slate-600'
                                )}
                              >
                                {delta > 0 ? (
                                  <TrendingUp className="h-3 w-3" />
                                ) : delta < 0 ? (
                                  <TrendingDown className="h-3 w-3" />
                                ) : null}
                                {delta >= 0 ? `+${delta}` : delta}
                                {lab.monthDeltaPercent !== null &&
                                lab.monthDeltaPercent !== undefined
                                  ? ` (${lab.monthDeltaPercent > 0 ? '+' : ''}${lab.monthDeltaPercent}%)`
                                  : ''}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                              {lab.reportCount ?? 0}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2 text-xs font-semibold">
                                <Link
                                  href={`/admin/labs?labId=${lab.id}`}
                                  className="text-teal-700 hover:underline"
                                >
                                  Plan
                                </Link>
                                <span className="text-slate-300">|</span>
                                <Link
                                  href={`/admin/users?labId=${lab.id}`}
                                  className="text-indigo-700 hover:underline"
                                >
                                  Users
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
