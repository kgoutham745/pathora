'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  Search,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { ListRowsSkeleton } from '@/components/ui/Skeleton';
import { loadLabReports } from '@/lib/offline/sync';
import { LabReport } from '@/types/pathology';
import { cn, formatDateOnly, formatDateTime } from '@/lib/utils';

function getLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unknown';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getFriendlyDayLabel(dateKey: string): string {
  if (dateKey === 'unknown') return 'Unknown Date';
  const [y, m, d] = dateKey.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const todayKey = getLocalDateKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday.toISOString());

  const formatted = target.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  if (dateKey === todayKey) return `Today • ${formatted}`;
  if (dateKey === yesterdayKey) return `Yesterday • ${formatted}`;
  return formatted;
}

function getReportTypeGroupLabel(rep: LabReport): string {
  if (!rep.items || rep.items.length === 0) return 'Custom / Empty Report';
  if (rep.items.length === 1) {
    const item = rep.items[0];
    return item.testCode
      ? `${item.testName} (${item.testCode})`
      : item.testName;
  }
  return rep.items.map((i) => i.testCode || i.testName).join(' + ');
}

function getSearchableDateStrings(rep: LabReport): string {
  const dates = [rep.createdAt, rep.registeredAt, rep.reportedAt].filter(
    Boolean
  ) as string[];
  return dates
    .flatMap((iso) => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return [];
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return [
        `${yyyy}-${mm}-${dd}`,
        `${dd}/${mm}/${yyyy}`,
        `${dd}-${mm}-${yyyy}`,
        formatDateOnly(iso),
        formatDateTime(iso),
      ];
    })
    .join(' ')
    .toLowerCase();
}

export default function ReportHistoryPage() {
  const { lab, isOnline } = useAppContext();
  const [reports, setReports] = useState<LabReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});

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
      if (!statusOk) return false;
      if (!q) return true;

      const testText = r.items
        .map((i) => `${i.testCode} ${i.testName} ${i.department}`)
        .join(' ')
        .toLowerCase();
      const dateText = getSearchableDateStrings(r);

      return (
        r.patientName.toLowerCase().includes(q) ||
        r.reportNumber.toLowerCase().includes(q) ||
        r.patientPhone.toLowerCase().includes(q) ||
        r.referredBy.toLowerCase().includes(q) ||
        testText.includes(q) ||
        dateText.includes(q)
      );
    });
  }, [query, reports, statusFilter]);

  const dailySections = useMemo(() => {
    const byDay = new Map<string, Map<string, LabReport[]>>();

    for (const rep of filtered) {
      const dayKey = getLocalDateKey(rep.createdAt);
      const typeLabel = getReportTypeGroupLabel(rep);

      if (!byDay.has(dayKey)) {
        byDay.set(dayKey, new Map());
      }
      const typeMap = byDay.get(dayKey)!;
      if (!typeMap.has(typeLabel)) {
        typeMap.set(typeLabel, []);
      }
      typeMap.get(typeLabel)!.push(rep);
    }

    return Array.from(byDay.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dayKey, typeMap]) => {
        const typeGroups = Array.from(typeMap.entries()).map(
          ([typeLabel, list]) => ({
            typeLabel,
            reports: list,
          })
        );
        const totalForDay = typeGroups.reduce(
          (sum, g) => sum + g.reports.length,
          0
        );
        return {
          dayKey,
          dayLabel: getFriendlyDayLabel(dayKey),
          totalForDay,
          typeGroups,
        };
      });
  }, [filtered]);

  const toggleGroupAccordion = (groupKey: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupKey]: !(prev[groupKey] ?? false),
    }));
  };

  return (
    <AppShell requireRole="lab">
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Report History</h1>
          <p className="text-sm text-slate-600">
            Daily segregated reports grouped by test type — search by patient,
            report ID, test, doctor, or date.
          </p>
        </div>

        {/* Combined Search Bar + Status Dropdown */}
        <div className="flex items-center rounded-2xl border border-slate-300 bg-white p-1 shadow-sm focus-within:border-teal-600">
          <div className="relative flex min-w-0 flex-1 items-center">
            <Search className="pointer-events-none ml-3 h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search patient, ID, test, doctor, or date (e.g. 11 Dec, 2026-12-11)..."
              className="w-full min-w-0 bg-transparent py-2 pl-2.5 pr-8 text-sm focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="h-6 w-px shrink-0 bg-slate-200" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="shrink-0 rounded-r-xl bg-transparent py-2 pl-3 pr-2.5 text-xs font-semibold text-slate-700 focus:outline-none sm:text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="entered">Entered</option>
            <option value="verified">Verified</option>
          </select>
        </div>

        {loading ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <ListRowsSkeleton rows={6} />
          </div>
        ) : dailySections.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
            No matching reports found.
          </div>
        ) : (
          <div className="space-y-5">
            {dailySections.map((section) => (
              <section
                key={section.dayKey}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/90 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-teal-700" />
                    <h2 className="text-sm font-bold text-slate-900">
                      {section.dayLabel}
                    </h2>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                    {section.totalForDay}{' '}
                    {section.totalForDay === 1 ? 'report' : 'reports'}
                  </span>
                </div>

                <div className="divide-y divide-slate-200">
                  {section.typeGroups.map((group) => {
                    const groupKey = `${section.dayKey}::${group.typeLabel}`;
                    const isCollapsed = collapsedGroups[groupKey] ?? false;

                    return (
                      <div key={groupKey}>
                        <button
                          type="button"
                          onClick={() => toggleGroupAccordion(groupKey)}
                          className="flex w-full items-center justify-between gap-2 bg-white px-4 py-2.5 text-left hover:bg-slate-50"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {isCollapsed ? (
                              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                            ) : (
                              <ChevronDown className="h-4 w-4 shrink-0 text-teal-700" />
                            )}
                            <FolderOpen className="h-4 w-4 shrink-0 text-teal-700" />
                            <span className="truncate text-xs font-bold text-slate-800 sm:text-sm">
                              {group.typeLabel}
                            </span>
                          </div>
                          <span className="shrink-0 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                            {group.reports.length}
                          </span>
                        </button>

                        {!isCollapsed && (
                          <div className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/30">
                            {group.reports.map((rep) => {
                              const openHref =
                                !isOnline || rep.syncState === 'pending'
                                  ? `/reports/new?id=${rep.id}&view=preview`
                                  : `/reports/${rep.id}?view=preview`;

                              return (
                                <div
                                  key={rep.id}
                                  className="flex flex-col gap-3 px-4 py-3.5 pl-8 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-bold text-slate-900">
                                        {rep.patientName}
                                      </span>
                                      <span className="text-xs text-slate-500">
                                        ({rep.patientAge} {rep.ageUnit},{' '}
                                        {rep.patientSex})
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
                                      • Ref: {rep.referredBy || 'Self'} •{' '}
                                      {formatDateTime(rep.createdAt)}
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
                                      href={openHref}
                                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                      {rep.status === 'verified'
                                        ? 'Open / Print'
                                        : 'Open / Verify'}
                                      <ExternalLink className="h-3.5 w-3.5" />
                                    </Link>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
