'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Eye,
  Image as ImageIcon,
  LayoutTemplate,
  Lock,
  PenLine,
  QrCode,
  Save,
  Signature,
  Upload,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { MobileA4PreviewBox } from '@/components/reports/MobileA4PreviewBox';
import { ReportPrintTemplate } from '@/components/reports/ReportPrintTemplate';
import { SampleLabLogo } from '@/components/reports/SampleLabLogo';
import { FormSectionSkeleton, Skeleton } from '@/components/ui/Skeleton';
import {
  canUserManageLabSettings,
  canUserManageLabUsers,
} from '@/lib/pathology/permissions';
import {
  DEFAULT_LAB_SETTINGS,
  DEFAULT_TEMPLATE_CONFIG,
  LabRecord,
  LabReport,
} from '@/types/pathology';
import {
  saveLabSettingsOfflineFirst,
  saveCachedLabContext,
} from '@/lib/offline/sync';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { getOfflineDB } from '@/lib/offline/db';
import { cn } from '@/lib/utils';

export default function LabSettingsPage() {
  const { lab, profile, setLabLocal, isOnline } = useAppContext();
  const [form, setForm] = useState<LabRecord | null>(lab);
  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (lab) setForm(lab);
  }, [lab]);

  const previewReport = useMemo<LabReport | null>(() => {
    if (!form) return null;
    const nowIso = new Date().toISOString();
    const prefix = form.settings?.reportPrefix || 'PATH';
    return {
      id: 'settings-preview',
      labId: form.id,
      reportNumber: `${prefix}-PREVIEW-001`,
      verificationToken: 'preview-verification-token',
      patientName: 'Rajesh Kumar',
      patientAge: 34,
      ageUnit: 'years',
      patientSex: 'male',
      patientPhone: '9876543210',
      referredBy: 'Dr. S. Sharma',
      registeredAt: nowIso,
      sampleCollectedAt: nowIso,
      reportedAt: nowIso,
      verifiedAt: nowIso,
      verifiedByName: form.settings?.pathologistName || 'Dr. Pathologist',
      status: 'verified',
      useLetterhead: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      items: [
        {
          id: 'preview-item-1',
          templateId: 'master-cbc',
          testName: 'Complete Blood Count (CBC)',
          testCode: 'CBC',
          department: 'Hematology',
          sampleType: 'EDTA Whole Blood',
          method: 'Automated Cell Counter',
          notes: '',
          sortOrder: 1,
          values: { hb: '14.2', wbc: '7200', platelets: '245000' },
          parameters: [
            {
              id: 'p-hb',
              key: 'hb',
              name: 'Hemoglobin (Hb)',
              inputType: 'numeric',
              unit: 'g/dL',
              decimals: 1,
              sortOrder: 1,
              referenceRanges: [
                { sex: 'male', min: 13.0, max: 17.0, displayText: '13.0 - 17.0' },
              ],
            },
            {
              id: 'p-wbc',
              key: 'wbc',
              name: 'Total Leucocyte Count (WBC)',
              inputType: 'numeric',
              unit: 'cells/cu.mm',
              decimals: 0,
              sortOrder: 2,
              referenceRanges: [
                { sex: 'all', min: 4000, max: 11000, displayText: '4000 - 11000' },
              ],
            },
            {
              id: 'p-plt',
              key: 'platelets',
              name: 'Platelet Count',
              inputType: 'numeric',
              unit: 'cells/cu.mm',
              decimals: 0,
              sortOrder: 3,
              referenceRanges: [
                {
                  sex: 'all',
                  min: 150000,
                  max: 450000,
                  displayText: '150000 - 450000',
                },
              ],
            },
          ],
        },
      ],
    };
  }, [form]);

  if (!form) {
    return (
      <AppShell requireRole="lab">
        <div className="mx-auto max-w-4xl space-y-6">
          <div className="space-y-2">
            <Skeleton className="h-7 w-52" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <FormSectionSkeleton fields={6} />
          <FormSectionSkeleton fields={4} />
        </div>
      </AppShell>
    );
  }

  const handleAssetUpload = async (
    file: File,
    field: 'logoUrl' | 'technicianSignatureUrl' | 'pathologistSignatureUrl'
  ) => {
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result ?? ''));
      reader.readAsDataURL(file);
    });

    let finalUrl = dataUrl;

    if (isSupabaseConfigured() && isOnline) {
      try {
        const supabase = createClient();
        const ext = file.name.split('.').pop() || 'png';
        const path = `${form.id}/${field}-${Date.now()}.${ext}`;
        const { error } = await supabase.storage
          .from('lab-assets')
          .upload(path, file, { upsert: true });
        if (!error) {
          const { data } = supabase.storage
            .from('lab-assets')
            .getPublicUrl(path);
          finalUrl = data.publicUrl;
          // Cache locally for offline printing
          await getOfflineDB().assets.put({
            url: finalUrl,
            dataUrl,
            updatedAt: new Date().toISOString(),
          });
        }
      } catch {
        // Fallback to embedded dataUrl when offline
      }
    }

    if (field === 'logoUrl') {
      setForm((p) => (p ? { ...p, logoUrl: finalUrl } : p));
    } else {
      setForm((p) =>
        p
          ? {
              ...p,
              settings: { ...p.settings, [field]: finalUrl },
            }
          : p
      );
    }
  };

  const canManageSettings = canUserManageLabSettings(profile);
  const canManageUsers = canUserManageLabUsers(profile);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !canManageSettings) return;
    setSaving(true);
    setSavedMsg('');
    try {
      const saved = await saveLabSettingsOfflineFirst(form);
      await setLabLocal(saved);
      if (profile) {
        await saveCachedLabContext(profile, saved);
      }
      setSavedMsg('Lab settings & report template saved.');
    } finally {
      setSaving(false);
    }
  };

  const settings = form.settings ?? DEFAULT_LAB_SETTINGS;
  const tpl = form.templateConfig ?? DEFAULT_TEMPLATE_CONFIG;

  return (
    <AppShell requireRole="lab">
      <form onSubmit={handleSave} className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Lab Settings &amp; Report Customization
            </h1>
            <p className="text-sm text-slate-600">
              Configure lab branding, optional signatures, A4/pre-printed margins, and QR privacy.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManageUsers && (
              <Link
                href="/settings/users"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Users className="h-4 w-4 text-teal-700" />
                Manage Team &amp; Permissions
              </Link>
            )}
            {canManageSettings && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save All Settings'}
              </button>
            )}
          </div>
        </div>

        {!canManageSettings && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              {profile && !profile.isActive
                ? 'Your account is disabled. Lab settings are read-only.'
                : 'Read-only view: Only the Lab Admin or staff granted Settings permission can modify lab settings.'}
            </span>
          </div>
        )}

        {savedMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            <span>{savedMsg}</span>
          </div>
        )}

        {/* Sticky Top Mobile Edit / A4 Preview Switcher */}
        <div className="sticky top-[62px] z-20 flex rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab('edit')}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold',
              mobileTab === 'edit'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600'
            )}
          >
            <PenLine className="h-3.5 w-3.5" />
            Lab Settings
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
          <div
            className={cn(
              'min-w-0 lg:col-span-7',
              mobileTab === 'preview' && 'hidden lg:block'
            )}
          >
            <fieldset disabled={!canManageSettings} className="grid gap-6">
          {/* Lab Identity & Logo */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">
                Lab Identity &amp; Logo
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Lab Name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm((p) => (p ? { ...p, name: e.target.value } : p))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Tagline / Accreditation
                </label>
                <input
                  type="text"
                  value={form.tagline}
                  onChange={(e) =>
                    setForm((p) => (p ? { ...p, tagline: e.target.value } : p))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Address
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) =>
                    setForm((p) => (p ? { ...p, address: e.target.value } : p))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Phone
                </label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) =>
                    setForm((p) => (p ? { ...p, phone: e.target.value } : p))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Registration / NABL No.
                </label>
                <input
                  type="text"
                  value={form.registrationNo}
                  onChange={(e) =>
                    setForm((p) =>
                      p ? { ...p, registrationNo: e.target.value } : p
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Report Number Prefix
                </label>
                <input
                  type="text"
                  value={settings.reportPrefix}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            settings: {
                              ...p.settings,
                              reportPrefix: e.target.value.toUpperCase(),
                            },
                          }
                        : p
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Lab Logo
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-teal-600 hover:bg-teal-50/50 hover:text-teal-800">
                  <Upload className="h-3.5 w-3.5 text-teal-700" />
                  <span>{form.logoUrl ? 'Change Lab Logo' : 'Upload Lab Logo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleAssetUpload(file, 'logoUrl');
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
            {form.logoUrl ? (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={form.logoUrl}
                  alt="Lab Logo Preview"
                  className="h-12 w-12 rounded object-contain"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => (p ? { ...p, logoUrl: '' } : p))
                  }
                  className="text-xs font-medium text-rose-600 hover:underline"
                >
                  Remove logo
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <SampleLabLogo className="h-12 w-12 shrink-0" />
                <p className="text-xs text-slate-600">
                  Using default Pathora logo on reports. Upload an image above to
                  replace it with your lab&apos;s logo.
                </p>
              </div>
            )}
          </div>

          {/* Optional Signatures */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Signature className="h-5 w-5 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">
                Signatures (Optional Visibility)
              </h2>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <label className="flex items-center justify-between text-sm font-semibold text-slate-800">
                <span>Show Technician Signature on Report</span>
                <input
                  type="checkbox"
                  checked={settings.showTechnicianSignature}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            settings: {
                              ...p.settings,
                              showTechnicianSignature: e.target.checked,
                            },
                          }
                        : p
                    )
                  }
                  className="h-4 w-4 accent-teal-700"
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Technician Name"
                  value={settings.technicianName}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            settings: {
                              ...p.settings,
                              technicianName: e.target.value,
                            },
                          }
                        : p
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Qualification (e.g. DMLT)"
                  value={settings.technicianQualification}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            settings: {
                              ...p.settings,
                              technicianQualification: e.target.value,
                            },
                          }
                        : p
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-teal-600 hover:bg-teal-50/50 hover:text-teal-800">
                  <Upload className="h-3.5 w-3.5 text-teal-700" />
                  <span>
                    {settings.technicianSignatureUrl
                      ? 'Replace Signature Image'
                      : 'Upload Signature Image'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleAssetUpload(f, 'technicianSignatureUrl');
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
                {settings.technicianSignatureUrl ? (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={settings.technicianSignatureUrl}
                      alt="Technician Signature Preview"
                      className="h-8 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) =>
                          p
                            ? {
                                ...p,
                                settings: {
                                  ...p.settings,
                                  technicianSignatureUrl: '',
                                },
                              }
                            : p
                        )
                      }
                      className="text-xs font-medium text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">
                    Default italic signature:{' '}
                    <span className="font-serif italic text-slate-800">
                      {settings.technicianName?.trim() || 'Lab Technician'}
                    </span>
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <label className="flex items-center justify-between text-sm font-semibold text-slate-800">
                <span>Show Pathologist Signature on Report</span>
                <input
                  type="checkbox"
                  checked={settings.showPathologistSignature}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            settings: {
                              ...p.settings,
                              showPathologistSignature: e.target.checked,
                            },
                          }
                        : p
                    )
                  }
                  className="h-4 w-4 accent-teal-700"
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Pathologist Name"
                  value={settings.pathologistName}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            settings: {
                              ...p.settings,
                              pathologistName: e.target.value,
                            },
                          }
                        : p
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Qualification (e.g. MD Pathology)"
                  value={settings.pathologistQualification}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            settings: {
                              ...p.settings,
                              pathologistQualification: e.target.value,
                            },
                          }
                        : p
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-teal-600 hover:bg-teal-50/50 hover:text-teal-800">
                  <Upload className="h-3.5 w-3.5 text-teal-700" />
                  <span>
                    {settings.pathologistSignatureUrl
                      ? 'Replace Signature Image'
                      : 'Upload Signature Image'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleAssetUpload(f, 'pathologistSignatureUrl');
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
                {settings.pathologistSignatureUrl ? (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={settings.pathologistSignatureUrl}
                      alt="Pathologist Signature Preview"
                      className="h-8 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) =>
                          p
                            ? {
                                ...p,
                                settings: {
                                  ...p.settings,
                                  pathologistSignatureUrl: '',
                                },
                              }
                            : p
                        )
                      }
                      className="text-xs font-medium text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">
                    Default italic signature:{' '}
                    <span className="font-serif italic text-slate-800">
                      {settings.pathologistName?.trim() || 'Pathologist'}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Template Layout & Pre-Printed Paper Offsets */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <LayoutTemplate className="h-5 w-5 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">
                Report Template &amp; Paper Margins
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Design Preset
                </label>
                <select
                  value={tpl.preset}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            templateConfig: {
                              ...p.templateConfig,
                              preset: e.target.value as
                                | 'classic'
                                | 'modern'
                                | 'compact',
                            },
                          }
                        : p
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="classic">Classic Medical</option>
                  <option value="modern">Modern Header</option>
                  <option value="compact">Compact Density</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Font Scale
                </label>
                <select
                  value={tpl.fontScale}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            templateConfig: {
                              ...p.templateConfig,
                              fontScale: e.target.value as
                                | 'compact'
                                | 'standard'
                                | 'large',
                            },
                          }
                        : p
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="compact">Compact</option>
                  <option value="standard">Standard</option>
                  <option value="large">Large</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Accent Color
                </label>
                <input
                  type="color"
                  value={tpl.accentColor}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            templateConfig: {
                              ...p.templateConfig,
                              accentColor: e.target.value,
                            },
                          }
                        : p
                    )
                  }
                  className="h-10 w-full cursor-pointer rounded-xl border border-slate-300 p-1"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Pre-Printed Paper Top Margin (mm)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={tpl.prePrintedTopOffsetMm}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            templateConfig: {
                              ...p.templateConfig,
                              prePrintedTopOffsetMm: Number(e.target.value) || 0,
                            },
                          }
                        : p
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Pre-Printed Paper Bottom Margin (mm)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={tpl.prePrintedBottomOffsetMm}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            templateConfig: {
                              ...p.templateConfig,
                              prePrintedBottomOffsetMm:
                                Number(e.target.value) || 0,
                            },
                          }
                        : p
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1 text-sm">
              <label className="flex items-center justify-between">
                <span>Default to Digital Letterhead (vs Pre-Printed)</span>
                <input
                  type="checkbox"
                  checked={settings.defaultUseLetterhead}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            settings: {
                              ...p.settings,
                              defaultUseLetterhead: e.target.checked,
                            },
                          }
                        : p
                    )
                  }
                  className="h-4 w-4 accent-teal-700"
                />
              </label>

              <label className="flex items-center justify-between">
                <span>Start Each Department on a New Page</span>
                <input
                  type="checkbox"
                  checked={tpl.departmentPageBreaks}
                  onChange={(e) =>
                    setForm((p) =>
                      p
                        ? {
                            ...p,
                            templateConfig: {
                              ...p.templateConfig,
                              departmentPageBreaks: e.target.checked,
                            },
                          }
                        : p
                    )
                  }
                  className="h-4 w-4 accent-teal-700"
                />
              </label>
            </div>
          </div>

          {/* QR Verification & Footer */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">
                QR Verification &amp; Footer Note
              </h2>
            </div>

            <label className="flex items-center justify-between text-sm font-medium">
              <span>Include QR Verification Code on Reports</span>
              <input
                type="checkbox"
                checked={settings.showQrCode}
                onChange={(e) =>
                  setForm((p) =>
                    p
                      ? {
                          ...p,
                          settings: {
                            ...p.settings,
                            showQrCode: e.target.checked,
                          },
                        }
                      : p
                  )
                }
                className="h-4 w-4 accent-teal-700"
              />
            </label>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Public QR Scan Privacy Mode
              </label>
              <select
                value={settings.qrPublicMode}
                onChange={(e) =>
                  setForm((p) =>
                    p
                      ? {
                          ...p,
                          settings: {
                            ...p.settings,
                            qrPublicMode: e.target.value as 'masked' | 'full',
                          },
                        }
                      : p
                  )
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="masked">
                  Masked Patient Info + Verified Status (Recommended)
                </option>
                <option value="full">
                  Full Patient Name &amp; Test Results
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Report Footer Disclaimer
              </label>
              <textarea
                rows={2}
                value={settings.footerNote}
                onChange={(e) =>
                  setForm((p) =>
                    p
                      ? {
                          ...p,
                          settings: {
                            ...p.settings,
                            footerNote: e.target.value,
                          },
                        }
                      : p
                  )
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
            </fieldset>
          </div>

          {previewReport && (
            <div
              className={cn(
                'min-w-0 lg:col-span-5',
                mobileTab === 'edit' && 'hidden lg:block'
              )}
            >
              <MobileA4PreviewBox
                triggerKey={{ mobileTab, form }}
                className="lg:sticky lg:top-20"
              >
                <ReportPrintTemplate report={previewReport} lab={form} />
              </MobileA4PreviewBox>
            </div>
          )}
        </div>
      </form>
    </AppShell>
  );
}
