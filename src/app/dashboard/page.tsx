'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  FlaskConical,
  Settings,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import {
  CardsGridSkeleton,
  ListRowsSkeleton,
} from '@/components/ui/Skeleton';
import { loadLabReports, loadTestTemplates } from '@/lib/offline/sync';
import { computeDashboardMetrics } from '@/lib/pathology/dashboard-metrics';
import {
  canUserEditLabCatalog,
  canUserManageLabSettings,
  canUserManageLabUsers,
} from '@/lib/pathology/permissions';
import { LabReport } from '@/types/pathology';
import { cn, formatDateTime, isSubscriptionActive } from '@/lib/utils';

export default function LabDashboardPage() {
  const { lab, profile, isOnline } = useAppContext();
  const [reports, setReports] = useState<LabReport[]>([]);
  const [templateCount, setTemplateCount] = useState(0);
  const [dataLoading, setDataLoading] = useState(true);

  useEffect(() => {
    if (!lab?.id) {
      setDataLoading(false);
      return;
    }
    let active = true;
    setDataLoading(true);
    void Promise.all([loadLabReports(lab.id), loadTestTemplates(lab.id)]).then(
      ([reps, tpls]) => {
        if (!active) return;
        setReports(reps);
        setTemplateCount(tpls.length);
        setDataLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, [lab?.id]);

  const metrics = useMemo(() => computeDashboardMetrics(reports), [reports]);
  const monthlyLimit = lab?.monthlyReportLimit || 500;
  const monthlyUsagePct = Math.min(
    100,
    Math.round((metrics.thisMonthCount / monthlyLimit) * 100)
  );
  const avgTurnaroundLabel =
    metrics.avgTurnaroundMinutes === null
      ? '—'
      : metrics.avgTurnaroundMinutes < 60
      ? `${metrics.avgTurnaroundMinutes} min`
      : `${(metrics.avgTurnaroundMinutes / 60).toFixed(1)} hr`;

  const isDisabled = profile ? !profile.isActive : false;
  const subscriptionOk =
    !lab || isSubscriptionActive(lab.subscriptionStatus, lab.subscriptionExpiresAt);
  const canEditCatalog = canUserEditLabCatalog(profile);
  const canManageSettings = canUserManageLabSettings(profile);
  const canManageUsers = canUserManageLabUsers(profile);

  return (
    <AppShell requireRole="lab">
      <div className="space-y-6">
        {isDisabled && (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-900 shadow-sm">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <h2 className="text-sm font-bold">Account is Disabled</h2>
              <p className="mt-0.5 text-xs text-rose-800">
                Your account has been disabled and cannot perform any operations
                right now. Please contact your lab administrator or Pathora
                support team to restore access.
              </p>
            </div>
          </div>
        )}

        {!isDisabled && !subscriptionOk && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-sm">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <h2 className="text-sm font-bold">
                Account Subscription Expired
              </h2>
              <p className="mt-0.5 text-xs text-amber-900">
                Your lab&apos;s subscription ({lab?.subscriptionStatus}) has
                expired. You can still view all reports and manage records, but
                creating new PDFs or printing reports is disabled. Please contact
                your administrator or support team to renew your subscription.
              </p>
            </div>
          </div>
        )}

        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome, {profile?.fullName}
          </h1>
          <p className="text-sm text-slate-600">
            {lab?.name} • {templateCount} active test panels ready (online &amp;
            offline)
          </p>
        </div>

        {/* Quick Actions at Top */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-bold text-slate-900">
            Quick Actions
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {isDisabled ? (
              <div className="flex cursor-not-allowed items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 opacity-70">
                <FilePlus2 className="h-5 w-5 shrink-0 text-slate-400" />
                <div>
                  <div className="text-sm font-semibold text-slate-500">
                    Account Disabled
                  </div>
                  <div className="text-xs text-slate-400">
                    Contact administrator
                  </div>
                </div>
              </div>
            ) : (
              <Link
                href="/reports/new"
                className="flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/40 p-3 hover:border-teal-500 hover:bg-teal-50"
              >
                <FilePlus2 className="h-5 w-5 shrink-0 text-teal-700" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    New Lab Report
                  </div>
                  <div className="text-xs text-slate-600">
                    CBC, LFT, KFT, Urine &amp; more
                  </div>
                </div>
              </Link>
            )}

            <Link
              href="/settings/tests"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-500 hover:bg-teal-50/40"
            >
              <FlaskConical className="h-5 w-5 shrink-0 text-teal-700" />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {canEditCatalog ? 'Customize Test Catalog' : 'View Test Catalog'}
                </div>
                <div className="text-xs text-slate-500">
                  {canEditCatalog
                    ? 'Ranges, units & custom panels'
                    : 'Browse lab reference ranges'}
                </div>
              </div>
            </Link>

            {canManageUsers && (
              <Link
                href="/settings/users"
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-500 hover:bg-teal-50/40"
              >
                <Users className="h-5 w-5 shrink-0 text-teal-700" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Lab Team &amp; Permissions
                  </div>
                  <div className="text-xs text-slate-500">
                    Staff accounts &amp; access
                  </div>
                </div>
              </Link>
            )}

            <Link
              href="/settings"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-500 hover:bg-teal-50/40"
            >
              <Settings className="h-5 w-5 shrink-0 text-teal-700" />
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {canManageSettings
                    ? 'Lab Branding & Layout'
                    : 'View Lab Profile'}
                </div>
                <div className="text-xs text-slate-500">
                  Logo, signatures &amp; margins
                </div>
              </div>
            </Link>
          </div>
        </div>

        {/* Combined Metrics Single Card */}
        {dataLoading ? (
          <CardsGridSkeleton cards={1} colsClass="grid gap-4" />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Lab Performance Summary
              </h2>
              <span className="text-xs font-medium capitalize text-slate-500">
                Plan: {lab?.subscriptionPlan ?? 'trial'} (
                {lab?.subscriptionStatus ?? 'trial'}) • {metrics.totalTestPanels}{' '}
                total test panels
              </span>
            </div>

            <div className="grid gap-4 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-6">
              {/* This Month */}
              <div className="pt-1 sm:col-span-2 lg:col-span-2 lg:pr-4">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <span>This Month ({metrics.thisMonthLabel})</span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold normal-case',
                      metrics.monthDeltaCount > 0
                        ? 'bg-emerald-50 text-emerald-700'
                        : metrics.monthDeltaCount < 0
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-slate-100 text-slate-600'
                    )}
                  >
                    {metrics.monthDeltaCount > 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : metrics.monthDeltaCount < 0 ? (
                      <TrendingDown className="h-3 w-3" />
                    ) : null}
                    {metrics.monthDeltaCount >= 0
                      ? `+${metrics.monthDeltaCount}`
                      : metrics.monthDeltaCount}{' '}
                    vs last mo
                    {metrics.monthDeltaPercent !== null
                      ? ` (${metrics.monthDeltaPercent > 0 ? '+' : ''}${metrics.monthDeltaPercent}%)`
                      : ''}
                  </span>
                </div>
                <div className="mt-1.5 text-2xl font-bold text-slate-900">
                  {metrics.thisMonthCount}
                </div>
                <div className="mt-2">
                  <div className="mb-1 flex justify-between text-[11px] text-slate-500">
                    <span>Monthly Quota</span>
                    <span>
                      {metrics.thisMonthCount} / {monthlyLimit} ({monthlyUsagePct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all"
                      style={{ width: `${monthlyUsagePct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Last Month */}
              <div className="pt-3 sm:pt-1">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Last Month
                </div>
                <div className="mt-1.5 text-2xl font-bold text-slate-900">
                  {metrics.lastMonthCount}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {metrics.lastMonthVerifiedCount} verified ({metrics.lastMonthLabel})
                </p>
              </div>

              {/* Today */}
              <div className="pt-3 sm:pt-1">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Today
                </div>
                <div className="mt-1.5 text-2xl font-bold text-slate-900">
                  {metrics.todayCount}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {metrics.todayVerifiedCount} verified today
                </p>
              </div>

              {/* Pending Sign-off */}
              <div className="pt-3 sm:pt-1">
                <div className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                  <span>Pending</span>
                </div>
                <div className="mt-1.5 text-2xl font-bold text-slate-900">
                  {metrics.pendingCount}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {metrics.enteredCount} entered • {metrics.draftCount} draft
                </p>
              </div>

              {/* Verified & Turnaround */}
              <div className="pt-3 sm:pt-1">
                <div className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Verified</span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-slate-900">
                    {metrics.verifiedCount}
                  </span>
                  <span className="text-xs font-semibold text-emerald-700">
                    ({metrics.verificationRatePercent}%)
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Avg turnaround: {avgTurnaroundLabel}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Recent Reports */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Recent Reports
            </h2>
            <Link
              href="/reports"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              View All History
            </Link>
          </div>

          {dataLoading ? (
            <ListRowsSkeleton rows={4} />
          ) : reports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No reports generated yet. Use Quick Actions above to create your
              first report.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {reports.slice(0, 6).map((rep) => {
                const viewSuffix = rep.status === 'verified' ? 'view=preview' : '';
                const href =
                  !isOnline || rep.syncState === 'pending'
                    ? `/reports/new?id=${rep.id}${viewSuffix ? `&${viewSuffix}` : ''}`
                    : `/reports/${rep.id}${viewSuffix ? `?${viewSuffix}` : ''}`;

                return (
                  <Link
                    key={rep.id}
                    href={href}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-slate-50/70"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {rep.patientName}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          ({rep.patientAge} {rep.ageUnit}, {rep.patientSex})
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {rep.reportNumber} •{' '}
                        {rep.items.map((i) => i.testCode).join(', ') || 'No tests'} •{' '}
                        {formatDateTime(rep.createdAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {rep.syncState === 'pending' && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          Offline Queued
                        </span>
                      )}
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize',
                          rep.status === 'verified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rep.status === 'entered'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-slate-100 text-slate-700'
                        )}
                      >
                        {rep.status}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
