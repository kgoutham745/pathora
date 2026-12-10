'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CalendarClock,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import {
  DEFAULT_LAB_SETTINGS,
  DEFAULT_TEMPLATE_CONFIG,
  SubscriptionPlan,
  SubscriptionStatus,
} from '@/types/pathology';
import { PLAN_TIER_CONFIG, computePlanExpiryIso } from '@/lib/pathology/plans';
import {
  AdminDisabledBanner,
  AdminToast,
  ConfirmDeleteModal,
  PendingDeleteTarget,
} from '@/components/admin/AdminShared';
import { AdminLabItem, useAdminLabs } from '@/components/admin/useAdminLabs';
import { cn, formatDateOnly, isSubscriptionActive } from '@/lib/utils';

export default function AdminLabsPage() {
  const { profile, supabaseConfigured } = useAppContext();
  const isDisabled = profile ? !profile.isActive : false;
  const { labs, setLabs, loading, error, refreshLabs } = useAdminLabs(
    isDisabled,
    supabaseConfigured
  );

  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [showNewLabModal, setShowNewLabModal] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteTarget>(null);

  const [newLabForm, setNewLabForm] = useState(() => ({
    name: '',
    slug: '',
    address: '',
    phone: '',
    email: '',
    registrationNo: '',
    subscriptionPlan: 'trial' as SubscriptionPlan,
    subscriptionStatus: 'trial' as SubscriptionStatus,
    subscriptionExpiresAt: computePlanExpiryIso('trial').slice(0, 10),
    maxUsers: PLAN_TIER_CONFIG.trial.defaultMaxUsers,
    monthlyReportLimit: PLAN_TIER_CONFIG.trial.defaultMonthlyReportLimit,
  }));

  useEffect(() => {
    if (labs.length === 0) return;
    if (typeof window !== 'undefined') {
      const paramId = new URLSearchParams(window.location.search).get('labId');
      if (paramId && labs.some((l) => l.id === paramId)) {
        setSelectedLabId((prev) => prev ?? paramId);
        return;
      }
    }
    setSelectedLabId((prev) =>
      prev && labs.some((l) => l.id === prev) ? prev : labs[0].id
    );
  }, [labs]);

  const selectedLab = labs.find((l) => l.id === selectedLabId) ?? null;

  const handleCreateLab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDisabled) return;
    setMessage(null);

    try {
      if (!supabaseConfigured) {
        const created: AdminLabItem = {
          id: crypto.randomUUID(),
          name: newLabForm.name,
          slug: newLabForm.slug,
          tagline: 'Diagnostic & Pathology Centre',
          address: newLabForm.address,
          phone: newLabForm.phone,
          email: newLabForm.email,
          registrationNo: newLabForm.registrationNo,
          logoUrl: '',
          subscriptionPlan: newLabForm.subscriptionPlan,
          subscriptionStatus: newLabForm.subscriptionStatus,
          subscriptionExpiresAt: newLabForm.subscriptionExpiresAt
            ? new Date(newLabForm.subscriptionExpiresAt).toISOString()
            : null,
          maxUsers: newLabForm.maxUsers,
          monthlyReportLimit: newLabForm.monthlyReportLimit,
          settings: DEFAULT_LAB_SETTINGS,
          templateConfig: DEFAULT_TEMPLATE_CONFIG,
          userCount: 0,
          reportCount: 0,
          thisMonthReportCount: 0,
          lastMonthReportCount: 0,
          monthDeltaCount: 0,
          monthDeltaPercent: null,
          isActiveSubscription: true,
        };
        const updated = [created, ...labs];
        localStorage.setItem('pathora_demo_labs', JSON.stringify(updated));
        setLabs(updated);
        setSelectedLabId(created.id);
        setShowNewLabModal(false);
        setMessage({ type: 'ok', text: `Created lab "${created.name}".` });
        return;
      }

      const res = await fetch('/api/admin/labs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newLabForm,
          subscriptionExpiresAt: newLabForm.subscriptionExpiresAt
            ? new Date(newLabForm.subscriptionExpiresAt).toISOString()
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create lab');

      setShowNewLabModal(false);
      setMessage({ type: 'ok', text: `Created lab "${data.lab.name}".` });
      await refreshLabs();
      setSelectedLabId(data.lab.id);
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error creating lab',
      });
    }
  };

  const [savingSub, setSavingSub] = useState(false);

  const handleSaveSubscription = async (
    lab: AdminLabItem,
    patch: {
      subscriptionPlan: SubscriptionPlan;
      subscriptionStatus: SubscriptionStatus;
      maxUsers: number;
      monthlyReportLimit: number;
      subscriptionExpiresAt: string | null;
    }
  ) => {
    if (isDisabled) return;
    setSavingSub(true);
    setMessage(null);
    try {
      if (!supabaseConfigured) {
        const updated = labs.map((l) =>
          l.id === lab.id
            ? {
                ...l,
                ...patch,
                isActiveSubscription: isSubscriptionActive(
                  patch.subscriptionStatus,
                  patch.subscriptionExpiresAt
                ),
              }
            : l
        );
        localStorage.setItem('pathora_demo_labs', JSON.stringify(updated));
        setLabs(updated);
        setMessage({ type: 'ok', text: 'Subscription & quotas saved.' });
        return;
      }

      const res = await fetch('/api/admin/labs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: lab.id,
          ...patch,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update subscription');
      await refreshLabs();
      setMessage({ type: 'ok', text: 'Subscription & quotas saved.' });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Update failed',
      });
    } finally {
      setSavingSub(false);
    }
  };

  const handleConfirmDeleteLab = async () => {
    if (!pendingDelete || pendingDelete.kind !== 'lab') return;
    const targetLab = pendingDelete.lab;
    setMessage(null);
    if (!supabaseConfigured) {
      const nextLabs = labs.filter((l) => l.id !== targetLab.id);
      localStorage.setItem('pathora_demo_labs', JSON.stringify(nextLabs));
      setLabs(nextLabs);
      setSelectedLabId(nextLabs[0]?.id ?? null);
      setPendingDelete(null);
      setMessage({ type: 'ok', text: `Deleted lab "${targetLab.name}".` });
      return;
    }

    const res = await fetch(`/api/admin/labs?id=${targetLab.id}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({
        type: 'err',
        text: data.error || 'Failed to delete lab',
      });
      setPendingDelete(null);
      return;
    }
    setSelectedLabId(null);
    setPendingDelete(null);
    await refreshLabs();
    setMessage({ type: 'ok', text: `Deleted lab "${targetLab.name}".` });
  };

  return (
    <AppShell requireRole="super_admin">
      <div className="space-y-6">
        {isDisabled ? (
          <AdminDisabledBanner />
        ) : (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  Labs &amp; Subscription Plans
                </h1>
                <p className="text-sm text-slate-600">
                  Onboard labs, manage Trial (1 mo) / Basic (3 mo) / Pro (6 mo) /
                  Enterprise (1 yr) plans, quotas, and deletions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewLabModal(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                Add New Lab
              </button>
            </div>

            <AdminToast
              message={
                message ?? (error ? { type: 'err', text: error } : null)
              }
            />

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Labs List */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">
                    Registered Labs ({labs.length})
                  </h2>

                  {loading ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      Loading labs...
                    </p>
                  ) : labs.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No labs registered yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {labs.map((lab) => {
                        const active = lab.id === selectedLabId;
                        const subActive =
                          lab.isActiveSubscription ??
                          isSubscriptionActive(
                            lab.subscriptionStatus,
                            lab.subscriptionExpiresAt
                          );
                        const delta = lab.monthDeltaCount ?? 0;
                        return (
                          <button
                            key={lab.id}
                            type="button"
                            onClick={() => setSelectedLabId(lab.id)}
                            className={cn(
                              'w-full rounded-xl border p-3.5 text-left transition-colors',
                              active
                                ? 'border-teal-600 bg-teal-50/70'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-semibold text-slate-900">
                                  {lab.name}
                                </div>
                                <div className="text-xs text-slate-500">
                                  /{lab.slug} • {lab.userCount ?? 0}/
                                  {lab.maxUsers} users • {lab.reportCount ?? 0}{' '}
                                  total reports
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="font-medium text-slate-700">
                                    This month: {lab.thisMonthReportCount ?? 0}/
                                    {lab.monthlyReportLimit}
                                  </span>
                                  <span
                                    className={cn(
                                      'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold',
                                      delta > 0
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : delta < 0
                                        ? 'bg-rose-50 text-rose-700'
                                        : 'bg-slate-100 text-slate-600'
                                    )}
                                  >
                                    {delta > 0 ? (
                                      <TrendingUp className="h-2.5 w-2.5" />
                                    ) : delta < 0 ? (
                                      <TrendingDown className="h-2.5 w-2.5" />
                                    ) : null}
                                    {delta >= 0 ? `+${delta}` : delta} vs prev mo
                                  </span>
                                </div>
                              </div>
                              <span
                                className={cn(
                                  'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase',
                                  subActive
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                )}
                              >
                                {lab.subscriptionPlan} •{' '}
                                {subActive ? 'Active' : 'Expired'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Selected Lab Plan & Metrics */}
              <div className="lg:col-span-7">
                {selectedLab ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CalendarClock className="h-5 w-5 text-teal-700" />
                        <h2 className="text-base font-bold text-slate-900">
                          Subscription &amp; Quotas — {selectedLab.name}
                        </h2>
                      </div>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/admin/users?labId=${selectedLab.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Users className="h-3.5 w-3.5 text-teal-700" />
                          View Users ({selectedLab.userCount ?? 0})
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({ kind: 'lab', lab: selectedLab })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Lab
                        </button>
                      </div>
                    </div>

                    <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] font-semibold uppercase text-slate-500">
                          This Month
                        </div>
                        <div className="mt-1 text-lg font-bold text-slate-900">
                          {selectedLab.thisMonthReportCount ?? 0}
                          <span className="text-xs font-normal text-slate-500">
                            {' '}
                            / {selectedLab.monthlyReportLimit}
                          </span>
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] font-semibold uppercase text-slate-500">
                          Prev Month
                        </div>
                        <div className="mt-1 text-lg font-bold text-slate-900">
                          {selectedLab.lastMonthReportCount ?? 0}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] font-semibold uppercase text-slate-500">
                          MoM Change
                        </div>
                        <div
                          className={cn(
                            'mt-1 text-lg font-bold',
                            (selectedLab.monthDeltaCount ?? 0) > 0
                              ? 'text-emerald-700'
                              : (selectedLab.monthDeltaCount ?? 0) < 0
                              ? 'text-rose-700'
                              : 'text-slate-800'
                          )}
                        >
                          {(selectedLab.monthDeltaCount ?? 0) >= 0
                            ? `+${selectedLab.monthDeltaCount ?? 0}`
                            : selectedLab.monthDeltaCount}
                          {selectedLab.monthDeltaPercent !== null &&
                          selectedLab.monthDeltaPercent !== undefined
                            ? ` (${selectedLab.monthDeltaPercent > 0 ? '+' : ''}${selectedLab.monthDeltaPercent}%)`
                            : ''}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] font-semibold uppercase text-slate-500">
                          Total Reports
                        </div>
                        <div className="mt-1 text-lg font-bold text-slate-900">
                          {selectedLab.reportCount ?? 0}
                        </div>
                      </div>
                    </div>

                    <LabSubscriptionForm
                      key={`${selectedLab.id}-${selectedLab.subscriptionPlan}-${selectedLab.subscriptionStatus}-${selectedLab.maxUsers}-${selectedLab.monthlyReportLimit}-${selectedLab.subscriptionExpiresAt ?? ''}`}
                      lab={selectedLab}
                      saving={savingSub}
                      onSave={(patch) =>
                        handleSaveSubscription(selectedLab, patch)
                      }
                    />
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                    <Building2 className="mx-auto mb-2 h-8 w-8 text-slate-400" />
                    Select a lab on the left to configure its subscription plan
                    and limits.
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* New Lab Modal */}
        {showNewLabModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">
                  Add New Pathology Lab
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewLabModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleCreateLab} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Lab Name (e.g. City Care Diagnostics)"
                  value={newLabForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    const slug = name
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, '');
                    setNewLabForm((p) => ({ ...p, name, slug }));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="URL Slug (lowercase letters, numbers, hyphens)"
                  value={newLabForm.slug}
                  onChange={(e) =>
                    setNewLabForm((p) => ({ ...p, slug: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Phone"
                    value={newLabForm.phone}
                    onChange={(e) =>
                      setNewLabForm((p) => ({ ...p, phone: e.target.value }))
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Registration / NABL No."
                    value={newLabForm.registrationNo}
                    onChange={(e) =>
                      setNewLabForm((p) => ({
                        ...p,
                        registrationNo: e.target.value,
                      }))
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Lab Address"
                  value={newLabForm.address}
                  onChange={(e) =>
                    setNewLabForm((p) => ({ ...p, address: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Plan Tier
                    </label>
                    <select
                      value={newLabForm.subscriptionPlan}
                      onChange={(e) => {
                        const plan = e.target.value as SubscriptionPlan;
                        const spec = PLAN_TIER_CONFIG[plan];
                        setNewLabForm((p) => ({
                          ...p,
                          subscriptionPlan: plan,
                          maxUsers: spec.defaultMaxUsers,
                          monthlyReportLimit: spec.defaultMonthlyReportLimit,
                          subscriptionExpiresAt: computePlanExpiryIso(plan).slice(
                            0,
                            10
                          ),
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="trial">Trial (1 Month)</option>
                      <option value="basic">Basic (3 Months)</option>
                      <option value="pro">Pro (6 Months)</option>
                      <option value="enterprise">Enterprise (1 Year)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Status
                    </label>
                    <select
                      value={newLabForm.subscriptionStatus}
                      onChange={(e) =>
                        setNewLabForm((p) => ({
                          ...p,
                          subscriptionStatus: e.target.value as SubscriptionStatus,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="trial">Trial</option>
                      <option value="active">Active</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Max Users
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={newLabForm.maxUsers}
                      onChange={(e) =>
                        setNewLabForm((p) => ({
                          ...p,
                          maxUsers: Number(e.target.value) || 5,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Max Reports / Month
                    </label>
                    <input
                      type="number"
                      min={10}
                      value={newLabForm.monthlyReportLimit}
                      onChange={(e) =>
                        setNewLabForm((p) => ({
                          ...p,
                          monthlyReportLimit: Number(e.target.value) || 100,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Subscription Expiry Date
                    </label>
                    <input
                      type="date"
                      value={newLabForm.subscriptionExpiresAt}
                      onChange={(e) =>
                        setNewLabForm((p) => ({
                          ...p,
                          subscriptionExpiresAt: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowNewLabModal(false)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                  >
                    Create Lab
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {pendingDelete && (
          <ConfirmDeleteModal
            key={`del-lab-${pendingDelete.kind === 'lab' ? pendingDelete.lab.id : ''}`}
            target={pendingDelete}
            onCancel={() => setPendingDelete(null)}
            onConfirm={handleConfirmDeleteLab}
          />
        )}
      </div>
    </AppShell>
  );
}

function LabSubscriptionForm({
  lab,
  saving,
  onSave,
}: {
  lab: AdminLabItem;
  saving: boolean;
  onSave: (patch: {
    subscriptionPlan: SubscriptionPlan;
    subscriptionStatus: SubscriptionStatus;
    maxUsers: number;
    monthlyReportLimit: number;
    subscriptionExpiresAt: string | null;
  }) => Promise<void>;
}) {
  const origDate = lab.subscriptionExpiresAt
    ? lab.subscriptionExpiresAt.slice(0, 10)
    : '';

  const [plan, setPlan] = useState<SubscriptionPlan>(lab.subscriptionPlan);
  const [status, setStatus] = useState<SubscriptionStatus>(lab.subscriptionStatus);
  const [maxUsersText, setMaxUsersText] = useState(String(lab.maxUsers));
  const [monthlyLimitText, setMonthlyLimitText] = useState(
    String(lab.monthlyReportLimit)
  );
  const [expiresDate, setExpiresDate] = useState(origDate);

  const parsedMaxUsers = Math.max(1, Number(maxUsersText) || lab.maxUsers);
  const parsedMonthlyLimit = Math.max(
    10,
    Number(monthlyLimitText) || lab.monthlyReportLimit
  );

  const isDirty =
    plan !== lab.subscriptionPlan ||
    status !== lab.subscriptionStatus ||
    parsedMaxUsers !== lab.maxUsers ||
    parsedMonthlyLimit !== lab.monthlyReportLimit ||
    expiresDate !== origDate;

  const handleReset = () => {
    setPlan(lab.subscriptionPlan);
    setStatus(lab.subscriptionStatus);
    setMaxUsersText(String(lab.maxUsers));
    setMonthlyLimitText(String(lab.monthlyReportLimit));
    setExpiresDate(origDate);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void onSave({
      subscriptionPlan: plan,
      subscriptionStatus: status,
      maxUsers: parsedMaxUsers,
      monthlyReportLimit: parsedMonthlyLimit,
      subscriptionExpiresAt: expiresDate
        ? new Date(expiresDate).toISOString()
        : null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Plan Tier (auto-fills duration &amp; limits)
          </label>
          <select
            value={plan}
            onChange={(e) => {
              const nextPlan = e.target.value as SubscriptionPlan;
              const spec = PLAN_TIER_CONFIG[nextPlan];
              setPlan(nextPlan);
              setMaxUsersText(String(spec.defaultMaxUsers));
              setMonthlyLimitText(String(spec.defaultMonthlyReportLimit));
              setExpiresDate(computePlanExpiryIso(nextPlan).slice(0, 10));
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="trial">
              Trial ({PLAN_TIER_CONFIG.trial.durationLabel})
            </option>
            <option value="basic">
              Basic ({PLAN_TIER_CONFIG.basic.durationLabel})
            </option>
            <option value="pro">
              Pro ({PLAN_TIER_CONFIG.pro.durationLabel})
            </option>
            <option value="enterprise">
              Enterprise ({PLAN_TIER_CONFIG.enterprise.durationLabel})
            </option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Subscription Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="trial">Trial</option>
            <option value="active">Active</option>
            <option value="past_due">Past Due</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Max User Accounts
          </label>
          <input
            type="number"
            min={1}
            max={500}
            required
            value={maxUsersText}
            onChange={(e) => setMaxUsersText(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Max Reports / Month
          </label>
          <input
            type="number"
            min={10}
            max={100000}
            required
            value={monthlyLimitText}
            onChange={(e) => setMonthlyLimitText(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Expiry Date (blank = no expiry)
          </label>
          <input
            type="date"
            value={expiresDate}
            onChange={(e) => setExpiresDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <p className="text-xs text-slate-500">
          Saved expiry:{' '}
          {lab.subscriptionExpiresAt
            ? formatDateOnly(lab.subscriptionExpiresAt)
            : 'Unlimited'}
        </p>

        <div className="flex items-center gap-2">
          {isDirty && (
            <button
              type="button"
              disabled={saving}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
          <button
            type="submit"
            disabled={saving || !isDirty}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </form>
  );
}
