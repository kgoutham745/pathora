'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useReactToPrint } from 'react-to-print';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FlaskConical,
  Lock,
  PenLine,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/providers/AppProvider';
import {
  LabReport,
  PatientSex,
  ReportTestItem,
  TestTemplate,
} from '@/types/pathology';
import { recomputeCalculatedValues } from '@/lib/pathology/evaluator';
import {
  buildReportSavePayload,
  canPrintOrDownloadReport,
  hasReportContentChanges,
} from '@/lib/pathology/report-lifecycle';
import {
  canUserCreatePdf,
  canUserEditLabCatalog,
  canUserVerifyReports,
} from '@/lib/pathology/permissions';
import { summarizeMonthlyReportCounts } from '@/lib/pathology/plans';
import {
  loadLabReports,
  loadTestTemplates,
  saveReportOfflineFirst,
  saveTemplateOfflineFirst,
} from '@/lib/offline/sync';
import { cn, generateReportNumber } from '@/lib/utils';
import { A4PreviewScaler } from './A4PreviewScaler';
import { ReportPrintTemplate } from './ReportPrintTemplate';
import { TestItemCard } from './TestItemCard';

function toDateTimeLocalValue(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

interface ReportEditorProps {
  initialReport?: LabReport | null;
  initialTab?: 'entry' | 'preview';
}

export function ReportEditor({ initialReport, initialTab }: ReportEditorProps) {
  const { lab, profile, isOnline, refreshPendingCount } = useAppContext();
  const router = useRouter();
  const printRef = useRef<HTMLDivElement>(null);

  const [templates, setTemplates] = useState<TestTemplate[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [thisMonthReportCount, setThisMonthReportCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');
  const [mobileTab, setMobileTab] = useState<'entry' | 'preview'>(
    () =>
      initialTab ??
      (initialReport?.status === 'verified' ? 'preview' : 'entry')
  );
  const [showOptionalPatient, setShowOptionalPatient] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [persistedReport, setPersistedReport] = useState<LabReport | null>(
    () => initialReport ?? null
  );

  const [report, setReport] = useState<LabReport>(() => {
    if (initialReport) return initialReport;
    const nowIso = new Date().toISOString();
    return {
      id: crypto.randomUUID(),
      labId: lab?.id ?? 'demo-lab-001',
      reportNumber: generateReportNumber(lab?.settings.reportPrefix || 'PATH'),
      verificationToken: crypto.randomUUID(),
      patientName: '',
      patientAge: 30,
      ageUnit: 'years',
      patientSex: 'male',
      patientHeight: '',
      patientWeight: '',
      patientPhone: '',
      referredBy: 'Self',
      registeredAt: nowIso,
      sampleCollectedAt: nowIso,
      reportedAt: nowIso,
      status: 'draft',
      useLetterhead: true,
      items: [],
      createdBy: profile?.id ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });

  useEffect(() => {
    if (lab?.id) {
      setReport((prev) => ({
        ...prev,
        labId: prev.labId || lab.id,
      }));
    }
  }, [lab?.id]);

  useEffect(() => {
    void loadTestTemplates(lab?.id ?? null).then(setTemplates);
  }, [lab?.id]);

  useEffect(() => {
    if (!lab?.id) return;
    const storageKey = `pathora_recent_tests_${lab.id}`;
    const fromStorage: string[] = (() => {
      try {
        const raw = localStorage.getItem(storageKey);
        return raw ? (JSON.parse(raw) as string[]) : [];
      } catch {
        return [];
      }
    })();

    void loadLabReports(lab.id).then((past) => {
      const monthly = summarizeMonthlyReportCounts(
        past.map((r) => r.registeredAt || r.createdAt)
      );
      setThisMonthReportCount(monthly.thisMonthCount);

      const merged = [...fromStorage];
      for (const rep of past.slice(0, 15)) {
        for (const item of rep.items) {
          if (item.templateId && !merged.includes(item.templateId)) {
            merged.push(item.templateId);
          }
        }
      }
      setRecentIds(merged.slice(0, 8));
    });
  }, [lab?.id]);

  const recordRecentTemplateIds = (ids: string[]) => {
    if (!lab?.id || ids.length === 0) return;
    setRecentIds((prev) => {
      const next = Array.from(new Set([...ids, ...prev])).slice(0, 8);
      try {
        localStorage.setItem(
          `pathora_recent_tests_${lab.id}`,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const isAccountActive = profile?.isActive ?? true;
  const pdfAllowed = canUserCreatePdf(profile, lab);
  const canEditCatalog = canUserEditLabCatalog(profile);
  const monthlyLimit = lab?.monthlyReportLimit || 500;
  const isCreatingNewDocument =
    !persistedReport || persistedReport.status === 'verified';
  const monthlyQuotaExceeded = Boolean(
    lab && isCreatingNewDocument && thisMonthReportCount >= monthlyLimit
  );

  const isDirty = useMemo(
    () => hasReportContentChanges(report, persistedReport),
    [report, persistedReport]
  );
  const isVerifiedLocked = persistedReport?.status === 'verified';
  const canExport = useMemo(
    () => pdfAllowed && canPrintOrDownloadReport(report, persistedReport),
    [pdfAllowed, persistedReport, report]
  );

  const departments = useMemo(() => {
    const set = new Set(templates.map((t) => t.department));
    return ['All', ...Array.from(set)];
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((t) => {
      const deptOk = selectedDept === 'All' || t.department === selectedDept;
      const queryOk =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q);
      return deptOk && queryOk;
    });
  }, [searchQuery, selectedDept, templates]);

  const recentTemplates = useMemo(() => {
    const byId = new Map(templates.map((t) => [t.id, t]));
    return recentIds
      .map((id) => byId.get(id))
      .filter((t): t is TestTemplate => Boolean(t));
  }, [recentIds, templates]);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Pathora-${report.reportNumber}`,
  });

  const handleToggleTest = (tpl: TestTemplate) => {
    const existing = report.items.find((i) => i.templateId === tpl.id);
    if (existing) {
      setReport((prev) => ({
        ...prev,
        items: prev.items.filter((i) => i.templateId !== tpl.id),
      }));
      return;
    }

    const defaultValues: Record<string, string> = {};
    for (const p of tpl.parameters) {
      if (p.defaultValue) defaultValues[p.key] = p.defaultValue;
    }

    const newItem: ReportTestItem = {
      id: crypto.randomUUID(),
      templateId: tpl.id,
      testName: tpl.name,
      testCode: tpl.code,
      department: tpl.department,
      sampleType: tpl.sampleType,
      method: tpl.method,
      parameters: tpl.parameters.map((p) => ({
        ...p,
        referenceRanges: p.referenceRanges.map((r) => ({ ...r })),
      })),
      values: recomputeCalculatedValues(tpl.parameters, defaultValues),
      notes: tpl.notesTemplate || '',
      sortOrder: report.items.length + 1,
    };

    recordRecentTemplateIds([tpl.id]);
    setReport((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
    }));
  };

  const handleAddBlankCustomTest = () => {
    const paramId = crypto.randomUUID();
    const newItem: ReportTestItem = {
      id: crypto.randomUUID(),
      templateId: `custom-${crypto.randomUUID()}`,
      testName: 'Custom Pathology Test',
      testCode: 'CUSTOM',
      department: 'General',
      sampleType: 'Serum / Whole Blood',
      method: '',
      parameters: [
        {
          id: paramId,
          key: 'result_1',
          name: 'Parameter 1',
          inputType: 'numeric',
          unit: '',
          decimals: 2,
          referenceRanges: [{ sex: 'all', displayText: '' }],
          sortOrder: 1,
        },
      ],
      values: {},
      notes: '',
      sortOrder: report.items.length + 1,
    };
    setReport((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
    }));
  };

  const handleRemoveTest = (itemId: string) => {
    setReport((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== itemId),
    }));
  };

  const handleUpdateItem = (
    itemId: string,
    updater: (item: ReportTestItem) => ReportTestItem
  ) => {
    setReport((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === itemId ? updater(item) : item)),
    }));
  };

  const handleSaveItemAsLabTemplate = async (item: ReportTestItem) => {
    if (!lab?.id) return;
    const existing = templates.find((t) => t.id === item.templateId);
    const isLabOwned = existing && existing.labId === lab.id;
    const templateToSave: TestTemplate = {
      id: isLabOwned ? existing.id : crypto.randomUUID(),
      labId: lab.id,
      sourceMasterId: existing
        ? existing.labId === null
          ? existing.id
          : existing.sourceMasterId ?? null
        : null,
      department: item.department,
      name: item.testName,
      code: item.testCode,
      sampleType: item.sampleType,
      method: item.method,
      price: existing?.price ?? 250,
      notesTemplate: item.notes,
      parameters: item.parameters,
      isActive: true,
    };

    const saved = await saveTemplateOfflineFirst(templateToSave);
    const refreshed = await loadTestTemplates(lab.id);
    setTemplates(refreshed);
    handleUpdateItem(item.id, (prev) => ({ ...prev, templateId: saved.id }));
    setToast({
      type: 'ok',
      text: `Saved "${saved.name}" layout & ranges to your lab catalog.`,
    });
  };

  const handleParamChange = (itemId: string, paramKey: string, value: string) => {
    setReport((prev) => ({
      ...prev,
      status: prev.status === 'draft' ? 'entered' : prev.status,
      items: prev.items.map((item) => {
        if (item.id !== itemId) return item;
        const nextValues = recomputeCalculatedValues(item.parameters, {
          ...item.values,
          [paramKey]: value,
        });
        return { ...item, values: nextValues };
      }),
    }));
  };

  const handleNotesChange = (itemId: string, notes: string) => {
    setReport((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === itemId ? { ...i, notes } : i)),
    }));
  };

  const handleSave = async (verify = false) => {
    setToast(null);
    if (!isAccountActive) {
      setToast({
        type: 'err',
        text: 'Your account is disabled. Contact your administrator or support team.',
      });
      return;
    }
    if (monthlyQuotaExceeded && lab) {
      setToast({
        type: 'err',
        text: `Monthly report quota reached (${thisMonthReportCount}/${monthlyLimit}) for your ${lab.subscriptionPlan} plan. Contact your admin to upgrade.`,
      });
      return;
    }
    if (isVerifiedLocked && !isDirty) {
      setToast({
        type: 'err',
        text: 'This verified report is locked. Edit any field first to save a new separate report document.',
      });
      return;
    }
    if (!report.patientName.trim()) {
      setToast({ type: 'err', text: 'Please enter the patient name.' });
      return;
    }
    if (report.items.length === 0) {
      setToast({ type: 'err', text: 'Add at least one lab test panel.' });
      return;
    }

    setSaving(true);
    try {
      const { payload, forkedFromVerified } = buildReportSavePayload({
        current: report,
        persisted: persistedReport,
        verify,
        labId: lab?.id ?? report.labId,
        reportPrefix: lab?.settings.reportPrefix || 'PATH',
        actorId: profile?.id ?? null,
        actorName: profile?.fullName || lab?.settings.pathologistName || 'Pathologist',
      });

      const saved = await saveReportOfflineFirst(payload);
      await refreshPendingCount();
      recordRecentTemplateIds(saved.items.map((i) => i.templateId));
      setReport(saved);
      setPersistedReport(saved);
      setToast({
        type: 'ok',
        text: forkedFromVerified
          ? verify
            ? `Created & verified new report ${saved.reportNumber}. Original ${persistedReport?.reportNumber} remains unchanged.`
            : `Saved changes as new report ${saved.reportNumber}. Original ${persistedReport?.reportNumber} remains unchanged.`
          : saved.syncState === 'pending'
          ? verify
            ? 'Verified & saved offline! Will sync automatically when online.'
            : 'Saved offline! Will sync automatically when online.'
          : verify
          ? 'Report verified & saved.'
          : 'Report saved successfully.',
      });

      const canNavigateOnline =
        isOnline && (typeof navigator === 'undefined' || navigator.onLine);
      if (!canNavigateOnline) {
        if (typeof window !== 'undefined') {
          window.history.replaceState(
            null,
            '',
            `/reports/new?id=${encodeURIComponent(saved.id)}`
          );
        }
      } else if (!initialReport) {
        router.replace(`/reports/${saved.id}`);
      } else if (forkedFromVerified) {
        router.push(`/reports/${saved.id}`);
      }
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save report',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRequestPrint = () => {
    if (!isAccountActive) {
      setToast({
        type: 'err',
        text: 'Your account is disabled and cannot print reports.',
      });
      return;
    }
    if (!pdfAllowed) {
      setToast({
        type: 'err',
        text: 'Lab subscription has expired. Contact your admin or support team to renew before printing or generating PDFs.',
      });
      return;
    }
    if (!canExport) {
      setToast({
        type: 'err',
        text: 'Verify the report first to perform this action (Print A4).',
      });
      return;
    }
    handlePrint();
  };

  const handleDownloadPdf = async (share = false) => {
    if (!isAccountActive) {
      setToast({
        type: 'err',
        text: 'Your account is disabled and cannot download PDFs.',
      });
      return;
    }
    if (!pdfAllowed) {
      setToast({
        type: 'err',
        text: 'Lab subscription has expired. Contact your admin or support team to renew before generating PDFs.',
      });
      return;
    }
    if (!canExport) {
      setToast({
        type: 'err',
        text: share
          ? 'Verify the report first to share the PDF.'
          : 'Verify the report first to download the PDF.',
      });
      return;
    }
    setDownloadingPdf(true);
    setToast(null);
    try {
      const { generateReportPdfBlob } = await import('./ReportPdfDocument');
      const blob = await generateReportPdfBlob(report, lab);
      const filename = `${report.reportNumber}-${report.patientName || 'Report'}.pdf`.replace(
        /\s+/g,
        '_'
      );

      if (
        share &&
        typeof navigator !== 'undefined' &&
        'share' in navigator &&
        'canShare' in navigator
      ) {
        const file = new File([blob], filename, { type: 'application/pdf' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `Lab Report ${report.reportNumber}`,
            text: `Pathology report for ${report.patientName}`,
            files: [file],
          });
          return;
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'PDF generation failed',
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const canVerify = canUserVerifyReports(profile);

  if (!isAccountActive) {
    return (
      <div className="rounded-2xl border border-rose-300 bg-rose-50 p-6 text-rose-900 shadow-sm">
        <div className="flex items-start gap-3">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <h1 className="text-base font-bold">Account is Disabled</h1>
            <p className="mt-1 text-sm text-rose-800">
              Your account is currently disabled, so report editing, saving,
              printing, and PDF generation are blocked. Please contact your lab
              administrator or support team.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const optionalSummary = [
    report.patientHeight?.trim(),
    report.patientWeight?.trim(),
    report.patientPhone?.trim(),
  ]
    .filter(Boolean)
    .join(' • ');

  const modeSwitcherBar = (
    <div className="flex rounded-xl border border-slate-200 bg-white p-1 lg:hidden print:hidden">
      <button
        type="button"
        onClick={() => setMobileTab('entry')}
        className={cn(
          'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold',
          mobileTab === 'entry'
            ? 'bg-teal-700 text-white'
            : 'text-slate-600'
        )}
      >
        <PenLine className="h-3.5 w-3.5" />
        Enter Details
      </button>
      <button
        type="button"
        onClick={() => setMobileTab('preview')}
        className={cn(
          'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold',
          mobileTab === 'preview'
            ? 'bg-teal-700 text-white'
            : 'text-slate-600'
        )}
      >
        <Eye className="h-3.5 w-3.5" />
        A4 Preview
      </button>
    </div>
  );

  return (
    <div className="space-y-4 pb-32 lg:pb-0 print:pb-0">
      {monthlyQuotaExceeded && lab && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 print:hidden">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            Monthly report limit reached ({thisMonthReportCount}/{monthlyLimit})
            for your {lab.subscriptionPlan} plan. Contact your administrator or
            support team to upgrade before creating new reports.
          </span>
        </div>
      )}

      {(!pdfAllowed || isVerifiedLocked) && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-sm print:hidden">
          <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span>
            {!pdfAllowed
              ? 'Lab subscription expired — you can view and edit records, but PDF & printing require renewal.'
              : isVerifiedLocked && isDirty
              ? `Original ${persistedReport?.reportNumber} is verified & locked. Saving will create a new separate report.`
              : 'Verified report is locked. Editing any field and saving will create a new separate report.'}
          </span>
        </div>
      )}

      {/* Desktop Action Bar */}
      <div className="hidden flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex lg:flex-row lg:items-center lg:justify-between print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-bold text-slate-900">
            {persistedReport ? `Report ${persistedReport.reportNumber}` : 'New Lab Report'}
          </h1>
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase',
              isVerifiedLocked && isDirty
                ? 'bg-amber-100 text-amber-800'
                : report.status === 'verified'
                ? 'bg-emerald-100 text-emerald-800'
                : report.status === 'entered'
                ? 'bg-sky-100 text-sky-800'
                : 'bg-slate-100 text-slate-700'
            )}
          >
            {isVerifiedLocked && !isDirty && <Lock className="h-3 w-3" />}
            {isVerifiedLocked && isDirty
              ? 'Modified Copy (Unsaved)'
              : report.status}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isVerifiedLocked && isDirty && persistedReport && (
            <button
              type="button"
              onClick={() => {
                setReport(persistedReport);
                setToast(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Discard Edits
            </button>
          )}

          <button
            type="button"
            disabled={saving || (isVerifiedLocked && !isDirty)}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving
              ? 'Saving...'
              : isVerifiedLocked
              ? 'Save as New'
              : 'Save'}
          </button>

          {canVerify && (
            <button
              type="button"
              disabled={saving || (isVerifiedLocked && !isDirty)}
              onClick={() => void handleSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              {isVerifiedLocked
                ? isDirty
                  ? 'Verify & Save New'
                  : 'Verified'
                : 'Verify & Sign'}
            </button>
          )}

          <button
            type="button"
            title={
              !pdfAllowed
                ? 'Subscription expired — renew to print reports'
                : canExport
                ? 'Print A4 Report'
                : 'Verify the report first to print'
            }
            onClick={() => handleRequestPrint()}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50',
              !canExport && 'opacity-55'
            )}
          >
            <Printer className="h-3.5 w-3.5" />
            Print A4
          </button>

          <button
            type="button"
            disabled={downloadingPdf}
            title={
              !pdfAllowed
                ? 'Subscription expired — renew to download PDF'
                : canExport
                ? 'Download PDF Report'
                : 'Verify the report first to download PDF'
            }
            onClick={() => void handleDownloadPdf(false)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50',
              !canExport && 'opacity-55'
            )}
          >
            <Download className="h-3.5 w-3.5" />
            {downloadingPdf ? 'Building PDF...' : 'PDF'}
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={cn(
            'flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm print:hidden',
            toast.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          )}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Dismiss message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top Mobile View Switcher */}
      {modeSwitcherBar}

      {/* Mobile View Switcher */}
      <div className="flex rounded-xl border border-slate-200 bg-white p-1 lg:hidden print:hidden">
        <button
          type="button"
          onClick={() => setMobileTab('entry')}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold',
            mobileTab === 'entry'
              ? 'bg-teal-700 text-white'
              : 'text-slate-600'
          )}
        >
          <PenLine className="h-3.5 w-3.5" />
          Enter Results
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('preview')}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold',
            mobileTab === 'preview'
              ? 'bg-teal-700 text-white'
              : 'text-slate-600'
          )}
        >
          <Eye className="h-3.5 w-3.5" />
          A4 Preview
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Entry Workspace */}
        <div
          className={cn(
            'min-w-0 space-y-5 lg:col-span-6 print:hidden',
            mobileTab === 'preview' && 'hidden lg:block'
          )}
        >
          {/* Patient Details */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">
              1. Patient &amp; Sample Details
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Patient Full Name *
                </label>
                <input
                  type="text"
                  value={report.patientName}
                  onChange={(e) =>
                    setReport((p) => ({ ...p, patientName: e.target.value }))
                  }
                  placeholder="e.g. Rajesh Kumar"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Age (Years)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={report.patientAge}
                  onChange={(e) =>
                    setReport((p) => ({
                      ...p,
                      patientAge: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Sex
                </label>
                <select
                  value={report.patientSex}
                  onChange={(e) =>
                    setReport((p) => ({
                      ...p,
                      patientSex: e.target.value as PatientSex,
                    }))
                  }
                  className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Referred By
                </label>
                <input
                  type="text"
                  value={report.referredBy}
                  onChange={(e) =>
                    setReport((p) => ({ ...p, referredBy: e.target.value }))
                  }
                  placeholder="Self / Dr. Name"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-1 block truncate text-xs font-medium text-slate-600">
                  Registration Date
                </label>
                <input
                  type="datetime-local"
                  value={toDateTimeLocalValue(
                    report.registeredAt || report.createdAt
                  )}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    const parsed = new Date(val);
                    if (!Number.isNaN(parsed.getTime())) {
                      setReport((p) => ({
                        ...p,
                        registeredAt: parsed.toISOString(),
                      }));
                    }
                  }}
                  className="w-full min-w-0 rounded-xl border border-slate-300 px-2 py-2 text-xs sm:px-3 sm:text-sm"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-1 block truncate text-xs font-medium text-slate-600">
                  Sample Collection Date
                </label>
                <input
                  type="datetime-local"
                  value={toDateTimeLocalValue(report.sampleCollectedAt)}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    const parsed = new Date(val);
                    if (!Number.isNaN(parsed.getTime())) {
                      setReport((p) => ({
                        ...p,
                        sampleCollectedAt: parsed.toISOString(),
                      }));
                    }
                  }}
                  className="w-full min-w-0 rounded-xl border border-slate-300 px-2 py-2 text-xs sm:px-3 sm:text-sm"
                />
              </div>

              {/* Optional Patient Details Accordion (Height, Weight, Phone Number) */}
              <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setShowOptionalPatient((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-700"
                >
                  <span className="truncate">
                    Optional Details (Height, Weight, Phone)
                    {!showOptionalPatient && optionalSummary ? (
                      <span className="ml-2 font-normal text-teal-700">
                        {optionalSummary}
                      </span>
                    ) : null}
                  </span>
                  {showOptionalPatient ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
                </button>

                {showOptionalPatient && (
                  <div className="grid grid-cols-2 gap-2.5 border-t border-slate-200 p-3 sm:gap-3">
                    <div className="min-w-0">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Height (Optional)
                      </label>
                      <input
                        type="text"
                        value={report.patientHeight ?? ''}
                        onChange={(e) =>
                          setReport((p) => ({
                            ...p,
                            patientHeight: e.target.value,
                          }))
                        }
                        placeholder="e.g. 170 cm"
                        className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="min-w-0">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Weight (Optional)
                      </label>
                      <input
                        type="text"
                        value={report.patientWeight ?? ''}
                        onChange={(e) =>
                          setReport((p) => ({
                            ...p,
                            patientWeight: e.target.value,
                          }))
                        }
                        placeholder="e.g. 68 kg"
                        className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        value={report.patientPhone}
                        onChange={(e) =>
                          setReport((p) => ({
                            ...p,
                            patientPhone: e.target.value,
                          }))
                        }
                        placeholder="Optional"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Test Picker */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">
              2. Select Lab Tests{' '}
              <span className="text-xs font-normal text-slate-500">
                (Click to select or deselect)
              </span>
            </h2>

            {/* Combined Search Bar + Department Filter */}
            <div className="flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-teal-600">
              <div className="relative flex min-w-0 flex-1 items-center">
                <Search className="pointer-events-none ml-3 h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search CBC, LFT, Thyroid..."
                  className="w-full min-w-0 bg-transparent py-2 pl-2.5 pr-7 text-sm focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="h-5 w-px shrink-0 bg-slate-200" />
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                aria-label="Filter by department"
                className="max-w-[130px] shrink-0 rounded-r-xl bg-transparent py-2 pl-2.5 pr-2 text-xs font-medium text-slate-700 focus:outline-none sm:max-w-[165px] sm:text-sm"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* Filtered Results (shown only while searching or filtering by department) */}
            {(searchQuery.trim() || selectedDept !== 'All') && (
              <div className="mt-3 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                {filteredTemplates.length === 0 ? (
                  <p className="py-2 text-center text-xs text-slate-500">
                    No matching lab tests found.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {filteredTemplates.map((tpl) => {
                      const added = report.items.some(
                        (i) => i.templateId === tpl.id
                      );
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleToggleTest(tpl)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors',
                            added
                              ? 'border-teal-600 bg-teal-600 text-white hover:bg-teal-700'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500'
                          )}
                        >
                          {added ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          <span>{tpl.code}</span>
                          <span
                            className={added ? 'text-teal-50' : 'text-slate-500'}
                          >
                            • {tpl.name}
                          </span>
                          {added && <X className="ml-0.5 h-3 w-3 opacity-80" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Recent Report Types Quick Picker */}
            <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Clock className="h-3 w-3 text-teal-700" />
                Recent Report Types
              </div>
              {recentTemplates.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Search above to add tests; recently used panels will appear here.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {recentTemplates.map((tpl) => {
                    const added = report.items.some(
                      (i) => i.templateId === tpl.id
                    );
                    return (
                      <button
                        key={`recent-${tpl.id}`}
                        type="button"
                        onClick={() => handleToggleTest(tpl)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                          added
                            ? 'border-teal-600 bg-teal-600 text-white hover:bg-teal-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-teal-500'
                        )}
                      >
                        {added ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Plus className="h-3 w-3 text-teal-700" />
                        )}
                        <span>{tpl.code}</span>
                        <span
                          className={cn(
                            'max-w-[140px] truncate',
                            added ? 'text-teal-50' : 'text-slate-500'
                          )}
                        >
                          {tpl.name}
                        </span>
                        {added && <X className="ml-0.5 h-3 w-3 opacity-80" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleAddBlankCustomTest}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Blank Custom Test
            </button>
          </div>

          {/* Result Entry Cards */}
          <div className="space-y-4">
            {report.items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                <FlaskConical className="mx-auto mb-2 h-7 w-7 text-slate-400" />
                Select one or more tests above to enter laboratory results.
              </div>
            ) : (
              report.items.map((item) => (
                <TestItemCard
                  key={item.id}
                  item={item}
                  patientSex={report.patientSex}
                  patientAge={report.patientAge}
                  ageUnit={report.ageUnit}
                  onRemoveTest={handleRemoveTest}
                  onValueChange={handleParamChange}
                  onNotesChange={handleNotesChange}
                  onUpdateItem={handleUpdateItem}
                  onSaveAsLabTemplate={
                    canEditCatalog && lab?.id ? handleSaveItemAsLabTemplate : undefined
                  }
                />
              ))
            )}
          </div>
        </div>

        {/* Right: Live A4 Print Preview */}
        <div
          className={cn(
            'min-w-0 lg:col-span-6',
            mobileTab === 'entry' && 'hidden lg:block'
          )}
        >
          <A4PreviewScaler triggerKey={{ mobileTab, report }}>
            <ReportPrintTemplate ref={printRef} report={report} lab={lab} />
          </A4PreviewScaler>
        </div>
      </div>

      {/* Mobile Floating Toast when triggered near bottom */}
      {toast && (
        <div
          className={cn(
            'fixed bottom-[154px] left-3 right-3 z-30 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium shadow-lg md:bottom-[104px] lg:hidden print:hidden',
            toast.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          )}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Switcher + Action Bar */}
      <div className="fixed bottom-[57px] left-0 right-0 z-20 space-y-2 border-t border-slate-200 bg-white/95 px-2.5 py-2 shadow-[0_-4px_12px_rgba(15,23,42,0.06)] backdrop-blur md:bottom-0 lg:hidden print:hidden">
        <div className="mx-auto max-w-3xl space-y-2">
          {modeSwitcherBar}

          <div className="flex items-center gap-1.5">
            {isVerifiedLocked && isDirty && persistedReport && (
              <button
                type="button"
                onClick={() => {
                  setReport(persistedReport);
                  setToast(null);
                }}
                title="Discard Edits"
                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              disabled={saving || (isVerifiedLocked && !isDirty)}
              onClick={() => void handleSave(false)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-900 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {saving
                  ? 'Saving...'
                  : isVerifiedLocked
                  ? 'Save New'
                  : 'Save'}
              </span>
            </button>

            {canVerify && (
              <button
                type="button"
                disabled={saving || (isVerifiedLocked && !isDirty)}
                onClick={() => void handleSave(true)}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-700 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {isVerifiedLocked
                    ? isDirty
                      ? 'Verify New'
                      : 'Verified'
                    : 'Verify'}
                </span>
              </button>
            )}

            <button
              type="button"
              title={
                !pdfAllowed
                  ? 'Subscription expired — renew to print reports'
                  : canExport
                  ? 'Print A4 Report'
                  : 'Verify the report first to print'
              }
              onClick={() => handleRequestPrint()}
              className={cn(
                'inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50',
                !canExport && 'opacity-55'
              )}
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Print</span>
            </button>

            <button
              type="button"
              disabled={downloadingPdf}
              title={
                !pdfAllowed
                  ? 'Subscription expired — renew to download PDF'
                  : canExport
                  ? 'Download PDF Report'
                  : 'Verify the report first to download PDF'
              }
              onClick={() => void handleDownloadPdf(false)}
              className={cn(
                'inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-teal-700 px-2.5 py-2 text-[11px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50',
                !canExport && 'opacity-55'
              )}
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{downloadingPdf ? '...' : 'PDF'}</span>
            </button>

            <button
              type="button"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadPdf(true)}
              className={cn(
                'inline-flex shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 disabled:opacity-50',
                !canExport && 'opacity-55'
              )}
              title={canExport ? 'Share PDF' : 'Verify the report first to share'}
              aria-label="Share PDF"
            >
              <Share2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
