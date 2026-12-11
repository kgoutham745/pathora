'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { ReportEditor } from '@/components/reports/ReportEditor';
import { ReportEditorSkeleton } from '@/components/ui/Skeleton';
import { getReportByIdOfflineFirst } from '@/lib/offline/sync';
import { LabReport } from '@/types/pathology';

function ReportDetailContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get('view') === 'preview' ? 'preview' : undefined;

  const { reports } = useAppContext();
  const memoryMatch = params?.id
    ? reports.find((r) => r.id === params.id) ?? null
    : null;

  const [fetchedReport, setFetchedReport] = useState<LabReport | null>(null);
  const [loading, setLoading] = useState(!memoryMatch);

  useEffect(() => {
    if (!params?.id || memoryMatch) {
      setLoading(false);
      return;
    }
    let active = true;
    void getReportByIdOfflineFirst(params.id).then((r) => {
      if (!active) return;
      setFetchedReport(r);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [memoryMatch, params?.id]);

  const activeReport = memoryMatch ?? fetchedReport;

  if (loading && !activeReport) {
    return <ReportEditorSkeleton />;
  }

  if (!activeReport) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Report not found locally or on server.
      </div>
    );
  }

  return (
    <ReportEditor
      key={`${activeReport.id}-${initialTab ?? 'auto'}`}
      initialReport={activeReport}
      initialTab={initialTab}
    />
  );
}

export default function ReportDetailPage() {
  return (
    <AppShell requireRole="lab">
      <Suspense fallback={<ReportEditorSkeleton />}>
        <ReportDetailContent />
      </Suspense>
    </AppShell>
  );
}
