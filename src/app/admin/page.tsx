'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Plus,
  ShieldAlert,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import {
  DEFAULT_LAB_SETTINGS,
  DEFAULT_TEMPLATE_CONFIG,
  LabRecord,
  SubscriptionPlan,
  SubscriptionStatus,
  UserProfile,
} from '@/types/pathology';
import { DEMO_LAB, DEMO_PROFILES } from '@/lib/demo/sandbox';
import { cn, formatDateOnly } from '@/lib/utils';

type AdminLabItem = LabRecord & { userCount?: number; reportCount?: number };

export default function SuperAdminPage() {
  const { supabaseConfigured } = useAppContext();
  const [labs, setLabs] = useState<AdminLabItem[]>([]);
  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);
  const [labUsers, setLabUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showNewLabModal, setShowNewLabModal] = useState(false);
  const [newLabForm, setNewLabForm] = useState({
    name: '',
    slug: '',
    address: '',
    phone: '',
    email: '',
    registrationNo: '',
    subscriptionPlan: 'trial' as SubscriptionPlan,
    subscriptionStatus: 'trial' as SubscriptionStatus,
    subscriptionExpiresAt: '',
    maxUsers: 5,
    monthlyReportLimit: 500,
  });

  const [newUserForm, setNewUserForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'technician' as 'lab_admin' | 'pathologist' | 'technician',
    qualification: '',
  });

  const loadLabs = useCallback(async () => {
    setLoading(true);
    try {
      if (!supabaseConfigured) {
        const stored = localStorage.getItem('pathora_demo_labs');
        const parsed: AdminLabItem[] = stored
          ? JSON.parse(stored)
          : [{ ...DEMO_LAB, userCount: 2, reportCount: 0 }];
        setLabs(parsed);
        if (!selectedLabId && parsed[0]) {
          setSelectedLabId(parsed[0].id);
        }
        return;
      }

      const res = await fetch('/api/admin/labs');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load labs');
      setLabs(data.labs ?? []);
      if (!selectedLabId && data.labs?.[0]) {
        setSelectedLabId(data.labs[0].id);
      }
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to fetch labs',
      });
    } finally {
      setLoading(false);
    }
  }, [selectedLabId, supabaseConfigured]);

  const loadUsersForLab = useCallback(
    async (labId: string) => {
      if (!supabaseConfigured) {
        const stored = localStorage.getItem('pathora_demo_users');
        const all: UserProfile[] = stored
          ? JSON.parse(stored)
          : [DEMO_PROFILES.pathologist, DEMO_PROFILES.technician];
        setLabUsers(all.filter((u) => u.labId === labId));
        return;
      }
      const res = await fetch(`/api/admin/users?labId=${labId}`);
      const data = await res.json();
      if (res.ok) {
        setLabUsers(data.users ?? []);
      }
    },
    [supabaseConfigured]
  );

  useEffect(() => {
    void loadLabs();
  }, [loadLabs]);

  useEffect(() => {
    if (selectedLabId) {
      void loadUsersForLab(selectedLabId);
    }
  }, [loadUsersForLab, selectedLabId]);

  const selectedLab = labs.find((l) => l.id === selectedLabId) ?? null;

  const handleCreateLab = async (e: React.FormEvent) => {
    e.preventDefault();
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
          subscriptionExpiresAt: newLabForm.subscriptionExpiresAt || null,
          maxUsers: newLabForm.maxUsers,
          monthlyReportLimit: newLabForm.monthlyReportLimit,
          settings: DEFAULT_LAB_SETTINGS,
          templateConfig: DEFAULT_TEMPLATE_CONFIG,
          userCount: 0,
          reportCount: 0,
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
      await loadLabs();
      setSelectedLabId(data.lab.id);
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error creating lab',
      });
    }
  };

  const handleUpdateSubscription = async (
    lab: AdminLabItem,
    patch: Partial<AdminLabItem>
  ) => {
    setMessage(null);
    try {
      if (!supabaseConfigured) {
        const updated = labs.map((l) =>
          l.id === lab.id ? { ...l, ...patch } : l
        );
        localStorage.setItem('pathora_demo_labs', JSON.stringify(updated));
        setLabs(updated);
        setMessage({ type: 'ok', text: 'Subscription updated.' });
        return;
      }

      const res = await fetch('/api/admin/labs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: lab.id,
          subscriptionPlan: patch.subscriptionPlan ?? lab.subscriptionPlan,
          subscriptionStatus: patch.subscriptionStatus ?? lab.subscriptionStatus,
          subscriptionExpiresAt:
            patch.subscriptionExpiresAt !== undefined
              ? patch.subscriptionExpiresAt
              : lab.subscriptionExpiresAt,
          maxUsers: patch.maxUsers ?? lab.maxUsers,
          monthlyReportLimit:
            patch.monthlyReportLimit ?? lab.monthlyReportLimit,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update subscription');
      await loadLabs();
      setMessage({ type: 'ok', text: 'Subscription updated.' });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Update failed',
      });
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLab) return;
    setMessage(null);

    try {
      if (!supabaseConfigured) {
        const stored = localStorage.getItem('pathora_demo_users');
        const all: UserProfile[] = stored
          ? JSON.parse(stored)
          : [DEMO_PROFILES.pathologist, DEMO_PROFILES.technician];

        const created: UserProfile = {
          id: crypto.randomUUID(),
          labId: selectedLab.id,
          role: newUserForm.role,
          fullName: newUserForm.fullName,
          email: newUserForm.email,
          qualification: newUserForm.qualification,
          signatureUrl: '',
          isActive: true,
        };
        const updatedUsers = [...all, created];
        localStorage.setItem('pathora_demo_users', JSON.stringify(updatedUsers));
        setLabUsers(updatedUsers.filter((u) => u.labId === selectedLab.id));
        setNewUserForm({
          fullName: '',
          email: '',
          password: '',
          role: 'technician',
          qualification: '',
        });
        setMessage({ type: 'ok', text: `Added user ${created.email}.` });
        return;
      }

      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          labId: selectedLab.id,
          ...newUserForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create user');

      setNewUserForm({
        fullName: '',
        email: '',
        password: '',
        role: 'technician',
        qualification: '',
      });
      setMessage({ type: 'ok', text: `Created user ${data.user.email}.` });
      await loadUsersForLab(selectedLab.id);
      await loadLabs();
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'User creation failed',
      });
    }
  };

  const handleToggleUserActive = async (user: UserProfile) => {
    if (
      user.isActive &&
      typeof window !== 'undefined' &&
      !window.confirm(`Disable login access for ${user.email}?`)
    ) {
      return;
    }
    try {
      if (!supabaseConfigured) {
        const stored = localStorage.getItem('pathora_demo_users');
        const all: UserProfile[] = stored
          ? JSON.parse(stored)
          : [DEMO_PROFILES.pathologist, DEMO_PROFILES.technician];
        const next = all.map((u) =>
          u.id === user.id ? { ...u, isActive: !u.isActive } : u
        );
        localStorage.setItem('pathora_demo_users', JSON.stringify(next));
        if (selectedLabId) {
          setLabUsers(next.filter((u) => u.labId === selectedLabId));
        }
        return;
      }

      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: user.id, isActive: !user.isActive }),
      });
      if (res.ok && selectedLabId) {
        await loadUsersForLab(selectedLabId);
      }
    } catch {
      // Ignore
    }
  };

  return (
    <AppShell requireRole="super_admin">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Super Admin — Labs &amp; Subscriptions
            </h1>
            <p className="text-sm text-slate-600">
              Onboard diagnostic labs, configure subscription plans, and provision lab user accounts.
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

        {message && (
          <div
            className={cn(
              'flex items-center gap-2 rounded-xl border px-4 py-3 text-sm',
              message.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            )}
          >
            {message.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <ShieldAlert className="h-4 w-4" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Labs List */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                  Registered Labs ({labs.length})
                </h2>
              </div>

              {loading ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Loading labs...
                </p>
              ) : labs.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No labs registered yet. Click &ldquo;Add New Lab&rdquo; to begin.
                </p>
              ) : (
                <div className="space-y-2">
                  {labs.map((lab) => {
                    const active = lab.id === selectedLabId;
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
                              /{lab.slug} • {lab.userCount ?? 0} users •{' '}
                              {lab.reportCount ?? 0} reports
                            </div>
                          </div>
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase',
                              lab.subscriptionStatus === 'active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : lab.subscriptionStatus === 'trial'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-rose-100 text-rose-800'
                            )}
                          >
                            {lab.subscriptionPlan} / {lab.subscriptionStatus}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Selected Lab Details: Subscription & Users */}
          <div className="space-y-6 lg:col-span-7">
            {selectedLab ? (
              <>
                {/* Subscription Config Card */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2">
                    <CalendarClock className="h-5 w-5 text-teal-700" />
                    <h2 className="text-base font-bold text-slate-900">
                      Subscription Configuration — {selectedLab.name}
                    </h2>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Plan Tier
                      </label>
                      <select
                        value={selectedLab.subscriptionPlan}
                        onChange={(e) =>
                          void handleUpdateSubscription(selectedLab, {
                            subscriptionPlan: e.target.value as SubscriptionPlan,
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      >
                        <option value="trial">Trial</option>
                        <option value="basic">Basic</option>
                        <option value="pro">Pro</option>
                        <option value="enterprise">Enterprise</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Subscription Status
                      </label>
                      <select
                        value={selectedLab.subscriptionStatus}
                        onChange={(e) =>
                          void handleUpdateSubscription(selectedLab, {
                            subscriptionStatus: e.target
                              .value as SubscriptionStatus,
                          })
                        }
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
                        Max Lab Users
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={selectedLab.maxUsers}
                        onChange={(e) =>
                          void handleUpdateSubscription(selectedLab, {
                            maxUsers: Number(e.target.value) || 1,
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Expiry Date (blank = no expiry)
                      </label>
                      <input
                        type="date"
                        value={
                          selectedLab.subscriptionExpiresAt
                            ? selectedLab.subscriptionExpiresAt.slice(0, 10)
                            : ''
                        }
                        onChange={(e) =>
                          void handleUpdateSubscription(selectedLab, {
                            subscriptionExpiresAt: e.target.value
                              ? new Date(e.target.value).toISOString()
                              : null,
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">
                    Current expiry:{' '}
                    {selectedLab.subscriptionExpiresAt
                      ? formatDateOnly(selectedLab.subscriptionExpiresAt)
                      : 'Unlimited'}
                  </p>
                </div>

                {/* Lab Users Management */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2">
                    <Users className="h-5 w-5 text-teal-700" />
                    <h2 className="text-base font-bold text-slate-900">
                      Lab User Accounts ({labUsers.length} / {selectedLab.maxUsers})
                    </h2>
                  </div>

                  <form
                    onSubmit={handleCreateUser}
                    className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Full Name (e.g. Dr. Sneha Rao)"
                      value={newUserForm.fullName}
                      onChange={(e) =>
                        setNewUserForm((p) => ({ ...p, fullName: e.target.value }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email address"
                      value={newUserForm.email}
                      onChange={(e) =>
                        setNewUserForm((p) => ({ ...p, email: e.target.value }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Initial password (min 6 chars)"
                      value={newUserForm.password}
                      onChange={(e) =>
                        setNewUserForm((p) => ({ ...p, password: e.target.value }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <select
                      value={newUserForm.role}
                      onChange={(e) =>
                        setNewUserForm((p) => ({
                          ...p,
                          role: e.target.value as
                            | 'lab_admin'
                            | 'pathologist'
                            | 'technician',
                        }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="technician">Lab Technician</option>
                      <option value="pathologist">Pathologist</option>
                      <option value="lab_admin">Lab Admin</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Qualification (e.g. DMLT / MD Pathology)"
                      value={newUserForm.qualification}
                      onChange={(e) =>
                        setNewUserForm((p) => ({
                          ...p,
                          qualification: e.target.value,
                        }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                    >
                      <UserPlus className="h-4 w-4" />
                      Add Lab User
                    </button>
                  </form>

                  <div className="divide-y divide-slate-200">
                    {labUsers.length === 0 ? (
                      <p className="py-4 text-center text-sm text-slate-500">
                        No users assigned to this lab yet.
                      </p>
                    ) : (
                      labUsers.map((u) => (
                        <div
                          key={u.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3"
                        >
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {u.fullName}{' '}
                              <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] uppercase text-slate-600">
                                {u.role.replace('_', ' ')}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">
                              {u.email}
                              {u.qualification ? ` • ${u.qualification}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                                u.isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              )}
                            >
                              {u.isActive ? 'Active' : 'Disabled'}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleToggleUserActive(u)}
                              className={cn(
                                'rounded-lg border px-2.5 py-1 text-xs font-medium',
                                u.isActive
                                  ? 'border-slate-300 bg-white text-slate-700 hover:bg-rose-50 hover:text-rose-700'
                                  : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              )}
                            >
                              {u.isActive ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                <Building2 className="mx-auto mb-2 h-8 w-8 text-slate-400" />
                Select a lab on the left to manage subscriptions and user accounts.
              </div>
            )}
          </div>
        </div>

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
                <div className="grid gap-3 sm:grid-cols-3">
                  <select
                    value={newLabForm.subscriptionPlan}
                    onChange={(e) =>
                      setNewLabForm((p) => ({
                        ...p,
                        subscriptionPlan: e.target.value as SubscriptionPlan,
                      }))
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="trial">Trial</option>
                    <option value="basic">Basic</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                  <select
                    value={newLabForm.subscriptionStatus}
                    onChange={(e) =>
                      setNewLabForm((p) => ({
                        ...p,
                        subscriptionStatus: e.target.value as SubscriptionStatus,
                      }))
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="trial">Trial</option>
                    <option value="active">Active</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    placeholder="Max Users"
                    value={newLabForm.maxUsers}
                    onChange={(e) =>
                      setNewLabForm((p) => ({
                        ...p,
                        maxUsers: Number(e.target.value) || 5,
                      }))
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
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
      </div>
    </AppShell>
  );
}
