'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  FilePlus2,
  FlaskConical,
  Settings,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { loadLabReports, loadTestTemplates } from '@/lib/offline/sync';
import { LabReport } from '@/types/pathology';
import { cn, formatDateTime } from '@/lib/utils';

export default function LabDashboardPage() {
  const { lab, profile } = useAppContext();
  const [reports, setReports] = useState<LabReport[]>([]);
  const [templateCount, setTemplateCount] = useState(0);

  useEffect(() => {
    if (!lab?.id) return;
    void loadLabReports(lab.id).then(setReports);
    void loadTestTemplates(lab.id).then((t) => setTemplateCount(t.length));
  }, [lab?.id]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayReports = reports.filter((r) => r.createdAt.startsWith(todayStr));
  const pendingVerification = reports.filter((r) => r.status !== 'verified');
  const verifiedCount = reports.filter((r) => r.status === 'verified').length;

  return (
    <AppShell requireRole="lab">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Welcome, {profile?.fullName}
            </h1>
            <p className="text-sm text-slate-600">
              {lab?.name} • {templateCount} active test panels ready (online &amp; offline)
            </p>
          </div>
          <Link
            href="/reports/new"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            <FilePlus2 className="h-4 w-4" />
            Generate New Report
          </Link>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Today&apos;s Reports
              </span>
              <FilePlus2 className="h-4 w-4 text-teal-700" />
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">
              {todayReports.length}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Pending Sign-off
              </span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">
              {pendingVerification.length}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Verified Reports
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900">
              {verifiedCount}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">
                Subscription Plan
              </span>
              <FlaskConical className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-2 text-xl font-bold capitalize text-slate-900">
              {lab?.subscriptionPlan ?? 'trial'} ({lab?.subscriptionStatus ?? 'trial'})
            </div>
          </div>
        </div>

        {/* Quick Actions & Recent Reports */}
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Quick Actions</h2>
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
            <Link
              href="/settings/tests"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-500 hover:bg-teal-50/40"
            >
              <FlaskConical className="h-5 w-5 text-teal-700" />
              <div>
                <div className="text-sm font-semibold">Customize Test Catalog</div>
                <div className="text-xs text-slate-500">
                  Edit reference ranges or add custom tests
                </div>
              </div>
            </Link>
            <Link
              href="/settings"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-500 hover:bg-teal-50/40"
            >
              <Settings className="h-5 w-5 text-teal-700" />
              <div>
                <div className="text-sm font-semibold">
                  Lab Branding &amp; Report Layout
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

            {reports.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                No reports generated yet. Click &ldquo;Generate New Report&rdquo; to create your first report.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.slice(0, 6).map((rep) => (
                  <Link
                    key={rep.id}
                    href={`/reports/${rep.id}`}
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
