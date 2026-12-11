'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { ReportEditor } from '@/components/reports/ReportEditor';
import { ReportEditorSkeleton } from '@/components/ui/Skeleton';
import { getReportByIdOfflineFirst } from '@/lib/offline/sync';
import { LabReport } from '@/types/pathology';

function NewReportContent() {
  const searchParams = useSearchParams();
  const reportId = searchParams.get('id');
  const initialTab =
    searchParams.get('view') === 'preview' ? 'preview' : undefined;

  const { reports } = useAppContext();
  const memoryMatch = reportId
    ? reports.find((r) => r.id === reportId) ?? null
    : null;

  const [fetchedReport, setFetchedReport] = useState<LabReport | null>(null);
  const [loading, setLoading] = useState(
    Boolean(reportId && !memoryMatch)
  );
  const [notFound, setNotFound] = useState(false);

  // Keep ReportEditor mounted across in-place offline saves (`replaceState` -> `?id=saved.id`)
  const prevReportIdRef = useRef<string | null>(reportId);
  const [editorSessionKey, setEditorSessionKey] = useState<string>(
    () => reportId || 'new'
  );

  useEffect(() => {
    const prevId = prevReportIdRef.current;
    if (!reportId && prevId !== null) {
      prevReportIdRef.current = null;
      setEditorSessionKey(`new-${Date.now()}`);
    } else if (reportId && prevId !== null && prevId !== reportId) {
      prevReportIdRef.current = reportId;
      setEditorSessionKey(reportId);
    } else {
      prevReportIdRef.current = reportId;
    }
  }, [reportId]);

  useEffect(() => {
    if (!reportId) {
      setFetchedReport(null);
      setLoading(false);
      setNotFound(false);
      return;
    }

    if (memoryMatch) {
      setLoading(false);
      setNotFound(false);
      return;
    }

    let active = true;
    setLoading(true);
    setNotFound(false);
    void getReportByIdOfflineFirst(reportId).then((r) => {
      if (!active) return;
      if (r) {
        setFetchedReport(r);
      } else {
        setNotFound(true);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [memoryMatch, reportId]);

  const activeReport = memoryMatch ?? fetchedReport;

  if (loading && !activeReport) {
    return <ReportEditorSkeleton />;
  }

  if (reportId && notFound && !activeReport) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Report not found locally or on server.
      </div>
    );
  }

  return (
    <ReportEditor
      key={`${editorSessionKey}-${initialTab ?? 'auto'}`}
      initialReport={activeReport}
      initialTab={initialTab}
    />
  );
}

export default function NewReportPage() {
  return (
    <AppShell requireRole="lab">
      <Suspense fallback={<ReportEditorSkeleton />}>
        <NewReportContent />
      </Suspense>
    </AppShell>
  );
}
