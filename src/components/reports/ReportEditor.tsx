'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useReactToPrint } from 'react-to-print';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FlaskConical,
  PenLine,
  Plus,
  Printer,
  Save,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { useAppContext } from '@/components/providers/AppProvider';
import {
  AgeUnit,
  LabReport,
  PatientSex,
  ReportTestItem,
  TestTemplate,
} from '@/types/pathology';
import {
  computeValueFlag,
  isAbnormalFlag,
  recomputeCalculatedValues,
  resolveReferenceRange,
} from '@/lib/pathology/evaluator';
import {
  loadTestTemplates,
  saveReportOfflineFirst,
} from '@/lib/offline/sync';
import { cn, generateReportNumber, isSubscriptionActive } from '@/lib/utils';
import { ReportPrintTemplate } from './ReportPrintTemplate';

interface ReportEditorProps {
  initialReport?: LabReport | null;
}

export function ReportEditor({ initialReport }: ReportEditorProps) {
  const { lab, profile } = useAppContext();
  const router = useRouter();
  const printRef = useRef<HTMLDivElement>(null);

  const [templates, setTemplates] = useState<TestTemplate[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');
  const [mobileTab, setMobileTab] = useState<'entry' | 'preview'>('entry');
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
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
      patientPhone: '',
      referredBy: 'Self',
      sampleCollectedAt: nowIso,
      reportedAt: nowIso,
      status: 'draft',
      useLetterhead: lab?.settings.defaultUseLetterhead ?? true,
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

  const subscriptionOk =
    !lab || isSubscriptionActive(lab.subscriptionStatus, lab.subscriptionExpiresAt);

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

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Pathora-${report.reportNumber}`,
  });

  const handleAddTest = (tpl: TestTemplate) => {
    if (report.items.some((i) => i.templateId === tpl.id)) {
      setToast({ type: 'err', text: `${tpl.name} is already added to this report.` });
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
      parameters: tpl.parameters,
      values: recomputeCalculatedValues(tpl.parameters, defaultValues),
      notes: tpl.notesTemplate || '',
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
    if (!subscriptionOk) {
      setToast({
        type: 'err',
        text: 'Subscription is inactive. Cannot save or modify reports.',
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
      const nextStatus = verify
        ? 'verified'
        : report.status === 'draft'
        ? 'entered'
        : report.status;

      const payload: LabReport = {
        ...report,
        labId: lab?.id ?? report.labId,
        reportedAt: new Date().toISOString(),
        status: nextStatus,
        verifiedBy: verify ? profile?.id ?? null : report.verifiedBy,
        verifiedByName: verify
          ? profile?.fullName || lab?.settings.pathologistName || 'Pathologist'
          : report.verifiedByName,
        verifiedAt: verify ? new Date().toISOString() : report.verifiedAt,
      };

      const saved = await saveReportOfflineFirst(payload);
      setReport(saved);
      setToast({
        type: 'ok',
        text:
          saved.syncState === 'pending'
            ? 'Saved offline! Will sync automatically when online.'
            : verify
            ? 'Report verified & saved.'
            : 'Report saved successfully.',
      });

      if (!initialReport) {
        router.replace(`/reports/${saved.id}`);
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

  const handleDownloadPdf = async (share = false) => {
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

  const canVerify =
    profile?.role === 'pathologist' || profile?.role === 'lab_admin';

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-slate-900">
              {initialReport ? `Report ${report.reportNumber}` : 'New Lab Report'}
            </h1>
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase',
                report.status === 'verified'
                  ? 'bg-emerald-100 text-emerald-800'
                  : report.status === 'entered'
                  ? 'bg-sky-100 text-sky-800'
                  : 'bg-slate-100 text-slate-700'
              )}
            >
              {report.status}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Tab through parameters; derived formulas &amp; High/Low flags update live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Letterhead vs Pre-Printed Toggle */}
          <button
            type="button"
            onClick={() =>
              setReport((p) => ({ ...p, useLetterhead: !p.useLetterhead }))
            }
            className={cn(
              'rounded-xl border px-3 py-2 text-xs font-semibold transition-colors',
              report.useLetterhead
                ? 'border-teal-300 bg-teal-50 text-teal-800'
                : 'border-amber-300 bg-amber-50 text-amber-800'
            )}
          >
            {report.useLetterhead ? 'Digital Letterhead' : 'Pre-Printed Paper'}
          </button>

          <button
            type="button"
            disabled={saving || !subscriptionOk}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save'}
          </button>

          {canVerify && (
            <button
              type="button"
              disabled={saving || !subscriptionOk}
              onClick={() => void handleSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Verify &amp; Sign
            </button>
          )}

          <button
            type="button"
            onClick={() => handlePrint()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print A4
          </button>

          <button
            type="button"
            disabled={downloadingPdf}
            onClick={() => void handleDownloadPdf(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {downloadingPdf ? 'Building PDF...' : 'PDF'}
          </button>

          <button
            type="button"
            disabled={downloadingPdf}
            onClick={() => void handleDownloadPdf(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:hidden"
            title="Share PDF"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={cn(
            'flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm print:hidden',
            toast.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          )}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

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
            'space-y-5 lg:col-span-6 print:hidden',
            mobileTab === 'preview' && 'hidden lg:block'
          )}
        >
          {/* Patient Details */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">
              1. Patient &amp; Sample Details
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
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

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Age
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
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Unit
                  </label>
                  <select
                    value={report.ageUnit}
                    onChange={(e) =>
                      setReport((p) => ({
                        ...p,
                        ageUnit: e.target.value as AgeUnit,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-2 py-2 text-sm"
                  >
                    <option value="years">Years</option>
                    <option value="months">Months</option>
                    <option value="days">Days</option>
                  </select>
                </div>
              </div>

              <div>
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
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={report.patientPhone}
                  onChange={(e) =>
                    setReport((p) => ({ ...p, patientPhone: e.target.value }))
                  }
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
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
            </div>
          </div>

          {/* Test Picker */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-bold text-slate-900">
              2. Select Lab Tests
            </h2>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search CBC, LFT, Thyroid, Urine, Widal..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm"
                />
              </div>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-3 flex max-h-48 flex-wrap gap-2 overflow-y-auto">
              {filteredTemplates.map((tpl) => {
                const added = report.items.some((i) => i.templateId === tpl.id);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleAddTest(tpl)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors',
                      added
                        ? 'border-teal-600 bg-teal-50 text-teal-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-500 hover:bg-white'
                    )}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{tpl.code}</span>
                    <span className="text-slate-500">• {tpl.name}</span>
                  </button>
                );
              })}
            </div>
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
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {item.testName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {item.department} • {item.sampleType}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveTest(item.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Remove test"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-3">
                    {item.parameters.map((param) => {
                      if (param.inputType === 'section_header') {
                        return (
                          <div
                            key={param.id}
                            className="border-b border-slate-100 pt-2 text-xs font-bold uppercase tracking-wide text-teal-800"
                          >
                            {param.name}
                          </div>
                        );
                      }

                      const currentVal = item.values[param.key] ?? '';
                      const refRule = resolveReferenceRange(
                        param.referenceRanges,
                        report.patientSex,
                        report.patientAge,
                        report.ageUnit
                      );
                      const flag = computeValueFlag(
                        param,
                        currentVal,
                        report.patientSex,
                        report.patientAge,
                        report.ageUnit
                      );
                      const abnormal = isAbnormalFlag(flag);

                      return (
                        <div
                          key={param.id}
                          className="grid gap-1.5 sm:grid-cols-12 sm:items-center"
                        >
                          <div className="sm:col-span-5">
                            <div className="text-xs font-semibold text-slate-800">
                              {param.name}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Ref: {refRule?.displayText || '-'}{' '}
                              {param.unit ? `(${param.unit})` : ''}
                            </div>
                          </div>

                          <div className="sm:col-span-5">
                            {param.inputType === 'calculated' ? (
                              <input
                                type="text"
                                readOnly
                                value={currentVal}
                                placeholder="Auto-calculated"
                                className={cn(
                                  'w-full rounded-lg border bg-slate-100 px-3 py-1.5 text-sm font-semibold',
                                  abnormal
                                    ? 'border-rose-300 text-rose-700'
                                    : 'border-slate-200 text-slate-700'
                                )}
                              />
                            ) : param.inputType === 'select' ? (
                              <select
                                value={currentVal}
                                onChange={(e) =>
                                  handleParamChange(
                                    item.id,
                                    param.key,
                                    e.target.value
                                  )
                                }
                                className={cn(
                                  'w-full rounded-lg border px-2.5 py-1.5 text-sm',
                                  abnormal
                                    ? 'border-rose-300 bg-rose-50 font-semibold text-rose-800'
                                    : 'border-slate-300 bg-white'
                                )}
                              >
                                <option value="">Select...</option>
                                {(param.options ?? []).map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : param.inputType === 'rich_text' ? (
                              <textarea
                                rows={3}
                                value={currentVal}
                                placeholder={param.placeholder}
                                onChange={(e) =>
                                  handleParamChange(
                                    item.id,
                                    param.key,
                                    e.target.value
                                  )
                                }
                                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                              />
                            ) : (
                              <input
                                type="text"
                                inputMode={
                                  param.inputType === 'numeric'
                                    ? 'decimal'
                                    : 'text'
                                }
                                value={currentVal}
                                placeholder={param.placeholder || 'Enter value'}
                                onChange={(e) =>
                                  handleParamChange(
                                    item.id,
                                    param.key,
                                    e.target.value
                                  )
                                }
                                className={cn(
                                  'w-full rounded-lg border px-3 py-1.5 text-sm',
                                  abnormal
                                    ? 'border-rose-400 bg-rose-50 font-bold text-rose-800'
                                    : 'border-slate-300'
                                )}
                              />
                            )}
                          </div>

                          <div className="flex items-center justify-end sm:col-span-2">
                            {flag !== 'none' && flag !== 'normal' && (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-800">
                                {flag.replace('_', ' ')}
                              </span>
                            )}
                            {flag === 'normal' && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Normal
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    <div className="pt-2">
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Test Notes / Interpretation (Optional)
                      </label>
                      <input
                        type="text"
                        value={item.notes}
                        onChange={(e) =>
                          handleNotesChange(item.id, e.target.value)
                        }
                        placeholder="Optional comment shown below this test..."
                        className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Live A4 Print Preview */}
        <div
          className={cn(
            'lg:col-span-6',
            mobileTab === 'entry' && 'hidden lg:block'
          )}
        >
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-200/70 p-3 sm:p-5 print:border-none print:bg-white print:p-0">
            <ReportPrintTemplate ref={printRef} report={report} lab={lab} />
          </div>
        </div>
      </div>
    </div>
  );
}
