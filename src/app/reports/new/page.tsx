'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { ReportEditor } from '@/components/reports/ReportEditor';
import { ReportEditorSkeleton } from '@/components/ui/Skeleton';
import { getReportByIdOfflineFirst } from '@/lib/offline/sync';
import { LabReport } from '@/types/pathology';

function NewReportContent() {
  const searchParams = useSearchParams();
  const reportId = searchParams.get('id');
  const initialTab =
    searchParams.get('view') === 'preview' ? 'preview' : undefined;
  const [loadedReport, setLoadedReport] = useState<LabReport | null>(null);
  const [loading, setLoading] = useState(Boolean(reportId));
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!reportId) {
      setLoadedReport(null);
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
        setLoadedReport(r);
      } else {
        setNotFound(true);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [reportId]);

  if (loading) {
    return <ReportEditorSkeleton />;
  }

  if (reportId && notFound) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Report not found locally or on server.
      </div>
    );
  }

  return (
    <ReportEditor
      key={`${loadedReport?.id || 'new'}-${initialTab ?? 'auto'}`}
      initialReport={loadedReport}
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
