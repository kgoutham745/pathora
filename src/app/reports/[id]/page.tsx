'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { ReportEditor } from '@/components/reports/ReportEditor';
import { ReportEditorSkeleton } from '@/components/ui/Skeleton';
import { getReportByIdOfflineFirst } from '@/lib/offline/sync';
import { LabReport } from '@/types/pathology';

function ReportDetailContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get('view') === 'preview' ? 'preview' : undefined;

  const [report, setReport] = useState<LabReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params?.id) return;
    let active = true;
    void getReportByIdOfflineFirst(params.id).then((r) => {
      if (!active) return;
      setReport(r);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [params?.id]);

  if (loading) {
    return <ReportEditorSkeleton />;
  }

  if (!report) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Report not found locally or on server.
      </div>
    );
  }

  return (
    <ReportEditor
      key={`${report.id}-${initialTab ?? 'auto'}`}
      initialReport={report}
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
