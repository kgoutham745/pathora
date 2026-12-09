'use client';

import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { ReportEditor } from '@/components/reports/ReportEditor';

export default function NewReportPage() {
  return (
    <AppShell requireRole="lab">
      <ReportEditor />
    </AppShell>
  );
}
