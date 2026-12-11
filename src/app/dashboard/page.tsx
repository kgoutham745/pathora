'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  FlaskConical,
  Settings,
  ShieldAlert,
  Timer,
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
  const maxTopTestCount = metrics.topTests[0]?.count || 1;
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

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Welcome, {profile?.fullName}
            </h1>
            <p className="text-sm text-slate-600">
              {lab?.name} • {templateCount} active test panels ready (online &amp; offline)
            </p>
          </div>
          {isDisabled ? (
            <span className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-5 py-3 text-sm font-semibold text-slate-500">
              <FilePlus2 className="h-4 w-4" />
              Account Disabled
            </span>
          ) : (
            <Link
              href="/reports/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              <FilePlus2 className="h-4 w-4" />
              Generate New Report
            </Link>
          )}
        </div>

        {/* Summary KPI Cards */}
        {dataLoading ? (
          <CardsGridSkeleton
            cards={6}
            colsClass="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* This Month Reports + Monthly Quota */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                This Month ({metrics.thisMonthLabel})
              </span>
              <CalendarDays className="h-4 w-4 text-teal-700" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-3xl font-bold text-slate-900">
                {metrics.thisMonthCount}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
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
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-[11px] text-slate-500">
                <span>Monthly Plan Usage</span>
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

          {/* Last Month Reports */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Last Month ({metrics.lastMonthLabel})
              </span>
              <Calendar className="h-4 w-4 text-slate-600" />
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">
              {metrics.lastMonthCount}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.lastMonthVerifiedCount} verified in{' '}
              {metrics.lastMonthLabel}
            </p>
          </div>

          {/* Today's Reports */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Today&apos;s Reports
              </span>
              <FilePlus2 className="h-4 w-4 text-teal-700" />
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">
              {metrics.todayCount}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.todayVerifiedCount} verified today •{' '}
              {metrics.thisMonthTestPanels} test panels this month
            </p>
          </div>

          {/* Pending Sign-off */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Pending Sign-off
              </span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">
              {metrics.pendingCount}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.enteredCount} entered • {metrics.draftCount} draft
            </p>
          </div>

          {/* Verified Reports & Verification Rate */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Verified Reports
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900">
                {metrics.verifiedCount}
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                {metrics.verificationRatePercent}% of {metrics.totalCount} total
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.thisMonthVerifiedCount} verified this month
            </p>
          </div>

          {/* Turnaround & Subscription Plan */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Avg Turnaround &amp; Plan
              </span>
              <Timer className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900">
                {avgTurnaroundLabel}
              </span>
              <span className="text-xs text-slate-500">
                sample to sign-off
              </span>
            </div>
            <p className="mt-1 text-xs capitalize text-slate-500">
              Plan: {lab?.subscriptionPlan ?? 'trial'} (
              {lab?.subscriptionStatus ?? 'trial'}) • {metrics.totalTestPanels}{' '}
              total panels
            </p>
          </div>
        </div>
        )}

        {/* Most Ordered Tests & Department Volume */}
        {metrics.totalCount > 0 && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <BarChart3 className="h-4 w-4 text-teal-700" />
                  Most Requested Tests
                </h2>
                <span className="text-xs text-slate-500">
                  Across all reports
                </span>
              </div>
              {metrics.topTests.length === 0 ? (
                <p className="text-xs text-slate-500">No test panels recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {metrics.topTests.map((t) => (
                    <div key={`${t.testCode}-${t.testName}`}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="truncate font-medium text-slate-700">
                          <span className="font-bold text-slate-900">
                            {t.testCode}
                          </span>{' '}
                          • {t.testName}
                        </span>
                        <span className="ml-2 shrink-0 font-semibold text-slate-700">
                          {t.count}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-teal-600"
                          style={{
                            width: `${Math.round((t.count / maxTopTestCount) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Activity className="h-4 w-4 text-indigo-600" />
                  Department Workload
                </h2>
                <span className="text-xs text-slate-500">
                  {metrics.totalTestPanels} test panels processed
                </span>
              </div>
              {metrics.departmentStats.length === 0 ? (
                <p className="text-xs text-slate-500">No department metrics yet.</p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {metrics.departmentStats.map((d) => (
                    <div
                      key={d.department}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                    >
                      <span className="truncate text-xs font-medium text-slate-700">
                        {d.department}
                      </span>
                      <span className="ml-2 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-900 ring-1 ring-slate-200">
                        {d.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Quick Actions & Recent Reports */}
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Quick Actions</h2>
            {!isDisabled && (
              <Link
                href="/reports/new"
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-500 hover:bg-teal-50/40"
              >
                <FilePlus2 className="h-5 w-5 text-teal-700" />
                <div>
                  <div className="text-sm font-semibold">New Lab Report</div>
                  <div className="text-xs text-slate-500">
                    CBC, LFT, KFT, Urine, Serology &amp; more
                  </div>
                </div>
              </Link>
            )}
            <Link
              href="/settings/tests"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-500 hover:bg-teal-50/40"
            >
              <FlaskConical className="h-5 w-5 text-teal-700" />
              <div>
                <div className="text-sm font-semibold">
                  {canEditCatalog ? 'Customize Test Catalog' : 'View Test Catalog'}
                </div>
                <div className="text-xs text-slate-500">
                  {canEditCatalog
                    ? 'Edit reference ranges or add custom tests'
                    : 'Browse standard & lab reference ranges'}
                </div>
              </div>
            </Link>
            {canManageUsers && (
              <Link
                href="/settings/users"
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-500 hover:bg-teal-50/40"
              >
                <Users className="h-5 w-5 text-teal-700" />
                <div>
                  <div className="text-sm font-semibold">
                    Lab Team &amp; Permissions
                  </div>
                  <div className="text-xs text-slate-500">
                    Enable/disable staff and grant settings/catalog access
                  </div>
                </div>
              </Link>
            )}
            <Link
              href="/settings"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-500 hover:bg-teal-50/40"
            >
              <Settings className="h-5 w-5 text-teal-700" />
              <div>
                <div className="text-sm font-semibold">
                  {canManageSettings
                    ? 'Lab Branding & Report Layout'
                    : 'View Lab Profile'}
                </div>
                <div className="text-xs text-slate-500">
                  Logo, signatures, margins &amp; QR settings
                </div>
              </div>
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Recent Lab Reports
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
                No reports generated yet. Click &ldquo;Generate New Report&rdquo; to create your first report.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.slice(0, 6).map((rep) => (
                  <Link
                    key={rep.id}
                    href={
                      !isOnline || rep.syncState === 'pending'
                        ? `/reports/new?id=${rep.id}`
                        : `/reports/${rep.id}`
                    }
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
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
