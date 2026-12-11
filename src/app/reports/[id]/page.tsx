'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { ReportEditor } from '@/components/reports/ReportEditor';
import { ReportEditorSkeleton } from '@/components/ui/Skeleton';
import { getReportByIdOfflineFirst } from '@/lib/offline/sync';
import { LabReport } from '@/types/pathology';

export default function ReportDetailPage() {
  const params = useParams<{ id: string }>();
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

  return (
    <AppShell requireRole="lab">
      {loading ? (
        <ReportEditorSkeleton />
      ) : report ? (
        <ReportEditor key={report.id} initialReport={report} />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Report not found locally or on server.
        </div>
      )}
    </AppShell>
  );
}
