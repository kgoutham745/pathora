'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  FilePlus2,
  Search,
  ExternalLink,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { ListRowsSkeleton } from '@/components/ui/Skeleton';
import { loadLabReports } from '@/lib/offline/sync';
import { LabReport } from '@/types/pathology';
import { cn, formatDateTime } from '@/lib/utils';

export default function ReportHistoryPage() {
  const { lab, isOnline } = useAppContext();
  const [reports, setReports] = useState<LabReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    if (!lab?.id) return;
    setLoading(true);
    void loadLabReports(lab.id).then((list) => {
      setReports(list);
      setLoading(false);
    });
  }, [lab?.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      const statusOk = statusFilter === 'all' || r.status === statusFilter;
      const match =
        !q ||
        r.patientName.toLowerCase().includes(q) ||
        r.reportNumber.toLowerCase().includes(q) ||
        r.patientPhone.toLowerCase().includes(q) ||
        r.referredBy.toLowerCase().includes(q);
      return statusOk && match;
    });
  }, [query, reports, statusFilter]);

  return (
    <AppShell requireRole="lab">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Report History</h1>
            <p className="text-sm text-slate-600">
              Search patient reports, check verification status, or reprint anytime.
            </p>
          </div>
          <Link
            href="/reports/new"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <FilePlus2 className="h-4 w-4" />
            New Report
          </Link>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by Patient Name, Report ID, Phone, or Doctor..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="entered">Entered</option>
            <option value="verified">Verified</option>
          </select>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <ListRowsSkeleton rows={6} />
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No matching reports found.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-col gap-3 p-4 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {rep.patientName}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({rep.patientAge} {rep.ageUnit}, {rep.patientSex})
                      </span>
                      {rep.syncState === 'pending' && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Pending Sync
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        {rep.reportNumber}
                      </span>{' '}
                      • {rep.items.map((i) => i.testCode).join(', ')} • Ref:{' '}
                      {rep.referredBy || 'Self'} • {formatDateTime(rep.createdAt)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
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
                    <Link
                      href={
                        !isOnline || rep.syncState === 'pending'
                          ? `/reports/new?id=${rep.id}`
                          : `/reports/${rep.id}`
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {rep.status === 'verified' ? 'Open / Print' : 'Open / Verify'}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
