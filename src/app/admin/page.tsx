'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Crown,
  Edit3,
  FileBarChart2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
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
import { isRootSuperAdmin } from '@/lib/pathology/permissions';
import { PLAN_TIER_CONFIG, computePlanExpiryIso } from '@/lib/pathology/plans';
import { DEMO_LAB, DEMO_PROFILES } from '@/lib/demo/sandbox';
import { cn, formatDateOnly, isSubscriptionActive } from '@/lib/utils';

type AdminLabItem = LabRecord & {
  userCount?: number;
  reportCount?: number;
  thisMonthReportCount?: number;
  lastMonthReportCount?: number;
  monthDeltaCount?: number;
  monthDeltaPercent?: number | null;
  isActiveSubscription?: boolean;
};

interface AdminPlatformSummary {
  totalLabs: number;
  activeLabs: number;
  expiredLabs: number;
  totalUserAccounts: number;
  totalReports: number;
  thisMonthReports: number;
  lastMonthReports: number;
  monthDeltaCount: number;
  monthDeltaPercent: number | null;
}

type PendingDelete =
  | { kind: 'lab'; lab: AdminLabItem }
  | { kind: 'user'; user: UserProfile }
  | null;

export default function SuperAdminPage() {
  const { profile, supabaseConfigured } = useAppContext();
  const isDisabled = profile ? !profile.isActive : false;
  const isRootAdmin = isRootSuperAdmin(profile);

  const [labs, setLabs] = useState<AdminLabItem[]>([]);
  const [summary, setSummary] = useState<AdminPlatformSummary | null>(null);
  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);
  const [labUsers, setLabUsers] = useState<UserProfile[]>([]);
  const [appAdmins, setAppAdmins] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [showNewLabModal, setShowNewLabModal] = useState(false);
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

  const [newUserForm, setNewUserForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'technician' as 'lab_admin' | 'pathologist' | 'technician',
    qualification: '',
    canManageSettings: false,
    canEditCatalog: false,
  });

  const [newAdminForm, setNewAdminForm] = useState({
    fullName: '',
    email: '',
    password: '',
    qualification: 'Platform Admin',
  });

  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const loadLabs = useCallback(async () => {
    if (isDisabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (!supabaseConfigured) {
        const stored = localStorage.getItem('pathora_demo_labs');
        const parsed: AdminLabItem[] = stored
          ? JSON.parse(stored)
          : [
              {
                ...DEMO_LAB,
                userCount: 2,
                reportCount: 0,
                thisMonthReportCount: 0,
                lastMonthReportCount: 0,
                monthDeltaCount: 0,
                monthDeltaPercent: null,
                isActiveSubscription: true,
              },
            ];
        setLabs(parsed);
        const activeCount = parsed.filter((l) =>
          isSubscriptionActive(l.subscriptionStatus, l.subscriptionExpiresAt)
        ).length;
        setSummary({
          totalLabs: parsed.length,
          activeLabs: activeCount,
          expiredLabs: parsed.length - activeCount,
          totalUserAccounts: parsed.reduce((acc, l) => acc + (l.userCount ?? 0), 0),
          totalReports: parsed.reduce((acc, l) => acc + (l.reportCount ?? 0), 0),
          thisMonthReports: parsed.reduce(
            (acc, l) => acc + (l.thisMonthReportCount ?? 0),
            0
          ),
          lastMonthReports: parsed.reduce(
            (acc, l) => acc + (l.lastMonthReportCount ?? 0),
            0
          ),
          monthDeltaCount: 0,
          monthDeltaPercent: null,
        });
        if (!selectedLabId && parsed[0]) {
          setSelectedLabId(parsed[0].id);
        }
        return;
      }

      const res = await fetch('/api/admin/labs');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load labs');
      setLabs(data.labs ?? []);
      setSummary(data.summary ?? null);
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
  }, [isDisabled, selectedLabId, supabaseConfigured]);

  const loadAppAdmins = useCallback(async () => {
    if (isDisabled || !isRootAdmin) return;
    if (!supabaseConfigured) {
      const stored = localStorage.getItem('pathora_demo_admins');
      const parsed: UserProfile[] = stored
        ? JSON.parse(stored)
        : [DEMO_PROFILES.super_admin];
      setAppAdmins(parsed);
      return;
    }
    const res = await fetch('/api/admin/users?scope=admins');
    const data = await res.json();
    if (res.ok) {
      setAppAdmins(data.users ?? []);
    }
  }, [isDisabled, isRootAdmin, supabaseConfigured]);

  const loadUsersForLab = useCallback(
    async (labId: string) => {
      if (isDisabled) return;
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
    [isDisabled, supabaseConfigured]
  );

  useEffect(() => {
    void loadLabs();
    void loadAppAdmins();
  }, [loadAppAdmins, loadLabs]);

  useEffect(() => {
    if (selectedLabId) {
      void loadUsersForLab(selectedLabId);
    } else {
      setLabUsers([]);
    }
  }, [loadUsersForLab, selectedLabId]);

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
    if (isDisabled) return;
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
    if (!selectedLab || isDisabled) return;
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
          canManageSettings:
            newUserForm.role === 'lab_admin' || newUserForm.canManageSettings,
          canEditCatalog:
            newUserForm.role === 'lab_admin' || newUserForm.canEditCatalog,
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
          canManageSettings: false,
          canEditCatalog: false,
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
        canManageSettings: false,
        canEditCatalog: false,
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

  const handleCreateAdminUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRootAdmin || isDisabled) return;
    setMessage(null);

    try {
      if (!supabaseConfigured) {
        const created: UserProfile = {
          id: crypto.randomUUID(),
          labId: null,
          role: 'super_admin',
          fullName: newAdminForm.fullName,
          email: newAdminForm.email,
          qualification: newAdminForm.qualification,
          signatureUrl: '',
          isActive: true,
          isRootAdmin: false,
        };
        const updated = [...appAdmins, created];
        localStorage.setItem('pathora_demo_admins', JSON.stringify(updated));
        setAppAdmins(updated);
        setNewAdminForm({
          fullName: '',
          email: '',
          password: '',
          qualification: 'Platform Admin',
        });
        setMessage({ type: 'ok', text: `Created app admin ${created.email}.` });
        return;
      }

      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'super_admin',
          labId: null,
          ...newAdminForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create app admin');

      setNewAdminForm({
        fullName: '',
        email: '',
        password: '',
        qualification: 'Platform Admin',
      });
      setMessage({
        type: 'ok',
        text: `Created app admin account ${data.user.email}.`,
      });
      await loadAppAdmins();
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not create app admin',
      });
    }
  };

  const handleToggleUserActive = async (user: UserProfile) => {
    if (isDisabled) return;
    if (
      user.isActive &&
      typeof window !== 'undefined' &&
      !window.confirm(
        `Disable ${user.email}? They can still log in, but will be blocked from performing any operations.`
      )
    ) {
      return;
    }
    setMessage(null);
    try {
      if (!supabaseConfigured) {
        if (user.role === 'super_admin') {
          const nextAdmins = appAdmins.map((u) =>
            u.id === user.id ? { ...u, isActive: !u.isActive } : u
          );
          localStorage.setItem('pathora_demo_admins', JSON.stringify(nextAdmins));
          setAppAdmins(nextAdmins);
        } else {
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
        }
        return;
      }

      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: user.id, isActive: !user.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      if (user.role === 'super_admin') {
        await loadAppAdmins();
      } else if (selectedLabId) {
        await loadUsersForLab(selectedLabId);
      }
      setMessage({
        type: 'ok',
        text: `${user.email} ${!user.isActive ? 'enabled' : 'disabled'}.`,
      });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Status update failed',
      });
    }
  };

  const handleSaveEditedUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || isDisabled) return;
    setMessage(null);

    try {
      if (!supabaseConfigured) {
        if (editingUser.role === 'super_admin') {
          const nextAdmins = appAdmins.map((u) =>
            u.id === editingUser.id ? editingUser : u
          );
          localStorage.setItem('pathora_demo_admins', JSON.stringify(nextAdmins));
          setAppAdmins(nextAdmins);
        } else {
          const nextLabUsers = labUsers.map((u) =>
            u.id === editingUser.id ? editingUser : u
          );
          setLabUsers(nextLabUsers);
        }
        setEditingUser(null);
        setMessage({ type: 'ok', text: `Updated ${editingUser.email}.` });
        return;
      }

      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingUser.id,
          fullName: editingUser.fullName,
          email: editingUser.email,
          qualification: editingUser.qualification,
          role: editingUser.role,
          canManageSettings: editingUser.canManageSettings,
          canEditCatalog: editingUser.canEditCatalog,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update user');

      if (editingUser.role === 'super_admin') {
        await loadAppAdmins();
      } else if (selectedLabId) {
        await loadUsersForLab(selectedLabId);
      }
      setMessage({ type: 'ok', text: `Updated account ${data.user.email}.` });
      setEditingUser(null);
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Update failed',
      });
    }
  };

  const executeConfirmedDelete = async () => {
    if (!pendingDelete || isDisabled || deleteConfirmText !== 'DELETE') return;
    setDeleting(true);
    setMessage(null);

    try {
      if (pendingDelete.kind === 'lab') {
        const targetLab = pendingDelete.lab;
        if (!supabaseConfigured) {
          const nextLabs = labs.filter((l) => l.id !== targetLab.id);
          localStorage.setItem('pathora_demo_labs', JSON.stringify(nextLabs));
          setLabs(nextLabs);
          if (selectedLabId === targetLab.id) {
            setSelectedLabId(nextLabs[0]?.id ?? null);
          }
          setMessage({ type: 'ok', text: `Deleted lab "${targetLab.name}".` });
        } else {
          const res = await fetch(`/api/admin/labs?id=${targetLab.id}`, {
            method: 'DELETE',
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to delete lab');
          if (selectedLabId === targetLab.id) {
            setSelectedLabId(null);
          }
          await loadLabs();
          setMessage({ type: 'ok', text: `Deleted lab "${targetLab.name}".` });
        }
      } else {
        const targetUser = pendingDelete.user;
        if (!supabaseConfigured) {
          if (targetUser.role === 'super_admin') {
            setAppAdmins((prev) => prev.filter((u) => u.id !== targetUser.id));
          } else {
            setLabUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
          }
          setMessage({ type: 'ok', text: `Deleted user ${targetUser.email}.` });
        } else {
          const res = await fetch(`/api/admin/users?id=${targetUser.id}`, {
            method: 'DELETE',
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to delete account');
          if (targetUser.role === 'super_admin') {
            await loadAppAdmins();
          } else if (selectedLabId) {
            await loadUsersForLab(selectedLabId);
          }
          await loadLabs();
          setMessage({
            type: 'ok',
            text: `Deleted user account ${targetUser.email}.`,
          });
        }
      }
      setPendingDelete(null);
      setDeleteConfirmText('');
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Delete failed',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell requireRole="super_admin">
      <div className="space-y-6">
        {isDisabled ? (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 p-6 text-rose-900 shadow-sm">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <h1 className="text-base font-bold">Account is Disabled</h1>
                <p className="mt-1 text-sm text-rose-800">
                  Your administrator account is currently disabled and cannot
                  perform any operations. Please contact the master root admin or
                  Pathora support team to re-enable your access.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold text-slate-900">
                    Super Admin — Labs &amp; Subscriptions
                  </h1>
                  {isRootAdmin && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      <Crown className="h-3.5 w-3.5 text-amber-700" />
                      Root Master Admin
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600">
                  Onboard diagnostic labs, configure subscription plans, manage
                  lab staff, and administer platform access.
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
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                )}
                <span>{message.text}</span>
              </div>
            )}

            {/* Platform Analytics Summary Cards */}
            {summary && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                    <span>Active Labs</span>
                    <Building2 className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {summary.activeLabs}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    of {summary.totalLabs} registered
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                    <span>Expired Labs</span>
                    <ShieldAlert className="h-4 w-4 text-rose-600" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {summary.expiredLabs}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Expired, past due, or suspended
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                    <span>User Accounts</span>
                    <Users className="h-4 w-4 text-indigo-600" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {summary.totalUserAccounts}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Total platform accounts
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                    <span>Reports This Month</span>
                    <FileBarChart2 className="h-4 w-4 text-teal-700" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-slate-900">
                      {summary.thisMonthReports}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
                        summary.monthDeltaCount > 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : summary.monthDeltaCount < 0
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      )}
                    >
                      {summary.monthDeltaCount > 0 ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : summary.monthDeltaCount < 0 ? (
                        <TrendingDown className="h-3 w-3" />
                      ) : null}
                      {summary.monthDeltaCount >= 0
                        ? `+${summary.monthDeltaCount}`
                        : summary.monthDeltaCount}
                      {summary.monthDeltaPercent !== null
                        ? ` (${summary.monthDeltaPercent > 0 ? '+' : ''}${summary.monthDeltaPercent}%)`
                        : ''}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Previous month: {summary.lastMonthReports}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
                    <span>Total Reports</span>
                    <CheckCircle2 className="h-4 w-4 text-teal-700" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {summary.totalReports}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Across all labs
                  </p>
                </div>
              </div>
            )}

            {/* Root Master Admin: Manage App Admin Users */}
            {isRootAdmin && (
              <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-amber-700" />
                  <h2 className="text-base font-bold text-slate-900">
                    App Admin Accounts (Root Master Controls)
                  </h2>
                </div>

                <form
                  onSubmit={handleCreateAdminUser}
                  className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5"
                >
                  <input
                    type="text"
                    required
                    placeholder="Admin Full Name"
                    value={newAdminForm.fullName}
                    onChange={(e) =>
                      setNewAdminForm((p) => ({ ...p, fullName: e.target.value }))
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Admin Email"
                    value={newAdminForm.email}
                    onChange={(e) =>
                      setNewAdminForm((p) => ({ ...p, email: e.target.value }))
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Initial Password"
                    value={newAdminForm.password}
                    onChange={(e) =>
                      setNewAdminForm((p) => ({ ...p, password: e.target.value }))
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Title / Qualification"
                    value={newAdminForm.qualification}
                    onChange={(e) =>
                      setNewAdminForm((p) => ({
                        ...p,
                        qualification: e.target.value,
                      }))
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    <UserPlus className="h-4 w-4" />
                    Create Admin
                  </button>
                </form>

                <div className="divide-y divide-slate-100">
                  {appAdmins.map((adm) => {
                    const isSelf = adm.id === profile?.id;
                    return (
                      <div
                        key={adm.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                            <span>{adm.fullName}</span>
                            {adm.isRootAdmin ? (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                                Root Master
                              </span>
                            ) : (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                                App Admin
                              </span>
                            )}
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                                adm.isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              )}
                            >
                              {adm.isActive ? 'Active' : 'Disabled'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500">
                            {adm.email}
                            {adm.qualification ? ` • ${adm.qualification}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingUser({ ...adm })}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>

                          {!isSelf && !adm.isRootAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleToggleUserActive(adm)}
                                className={cn(
                                  'rounded-lg border px-2.5 py-1 text-xs font-medium',
                                  adm.isActive
                                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-rose-50 hover:text-rose-700'
                                    : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                )}
                              >
                                {adm.isActive ? 'Disable' : 'Enable'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteConfirmText('');
                                  setPendingDelete({ kind: 'user', user: adm });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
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
                                      'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.2 font-semibold',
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
                                    {lab.monthDeltaPercent !== null &&
                                    lab.monthDeltaPercent !== undefined
                                      ? ` (${lab.monthDeltaPercent > 0 ? '+' : ''}${lab.monthDeltaPercent}%)`
                                      : ''}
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

              {/* Selected Lab Details: Subscription & Users */}
              <div className="space-y-6 lg:col-span-7">
                {selectedLab ? (
                  <>
                    {/* Subscription Config Card */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CalendarClock className="h-5 w-5 text-teal-700" />
                          <h2 className="text-base font-bold text-slate-900">
                            Subscription Configuration — {selectedLab.name}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteConfirmText('');
                            setPendingDelete({ kind: 'lab', lab: selectedLab });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Lab
                        </button>
                      </div>

                      {/* Selected Lab Quick Metrics */}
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
                            Total / Users
                          </div>
                          <div className="mt-1 text-lg font-bold text-slate-900">
                            {selectedLab.reportCount ?? 0}{' '}
                            <span className="text-xs font-normal text-slate-500">
                              / {selectedLab.userCount ?? 0}u
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-600">
                            Plan Tier (auto-applies duration &amp; limits)
                          </label>
                          <select
                            value={selectedLab.subscriptionPlan}
                            onChange={(e) => {
                              const nextPlan = e.target.value as SubscriptionPlan;
                              const spec = PLAN_TIER_CONFIG[nextPlan];
                              void handleUpdateSubscription(selectedLab, {
                                subscriptionPlan: nextPlan,
                                maxUsers: spec.defaultMaxUsers,
                                monthlyReportLimit:
                                  spec.defaultMonthlyReportLimit,
                                subscriptionExpiresAt:
                                  computePlanExpiryIso(nextPlan),
                              });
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
                            Max User Accounts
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
                            Max Reports / Month
                          </label>
                          <input
                            type="number"
                            min={10}
                            value={selectedLab.monthlyReportLimit}
                            onChange={(e) =>
                              void handleUpdateSubscription(selectedLab, {
                                monthlyReportLimit:
                                  Number(e.target.value) || 100,
                              })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>

                        <div className="sm:col-span-2">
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
                        {newUserForm.role !== 'lab_admin' && (
                          <div className="flex flex-wrap gap-4 pt-1 sm:col-span-2">
                            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                              <input
                                type="checkbox"
                                checked={newUserForm.canManageSettings}
                                onChange={(e) =>
                                  setNewUserForm((p) => ({
                                    ...p,
                                    canManageSettings: e.target.checked,
                                  }))
                                }
                                className="h-3.5 w-3.5 accent-teal-700"
                              />
                              Allow Lab Settings edits
                            </label>
                            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                              <input
                                type="checkbox"
                                checked={newUserForm.canEditCatalog}
                                onChange={(e) =>
                                  setNewUserForm((p) => ({
                                    ...p,
                                    canEditCatalog: e.target.checked,
                                  }))
                                }
                                className="h-3.5 w-3.5 accent-teal-700"
                              />
                              Allow Catalog edits
                            </label>
                          </div>
                        )}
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
                                <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900">
                                  <span>{u.fullName}</span>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] uppercase text-slate-600">
                                    {u.role.replace('_', ' ')}
                                  </span>
                                  {u.role !== 'lab_admin' && u.canManageSettings && (
                                    <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                                      Settings
                                    </span>
                                  )}
                                  {u.role !== 'lab_admin' && u.canEditCatalog && (
                                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                                      Catalog
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {u.email}
                                  {u.qualification ? ` • ${u.qualification}` : ''}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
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
                                  onClick={() => setEditingUser({ ...u })}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  Edit
                                </button>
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
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteConfirmText('');
                                    setPendingDelete({ kind: 'user', user: u });
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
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

        {/* Edit User Modal */}
        {editingUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <form
              onSubmit={handleSaveEditedUser}
              className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Edit Account
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editingUser.fullName}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, fullName: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={editingUser.email}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, email: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Qualification / Title
                </label>
                <input
                  type="text"
                  value={editingUser.qualification}
                  onChange={(e) =>
                    setEditingUser({
                      ...editingUser,
                      qualification: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {editingUser.role !== 'super_admin' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Role
                    </label>
                    <select
                      value={editingUser.role}
                      onChange={(e) =>
                        setEditingUser({
                          ...editingUser,
                          role: e.target.value as
                            | 'lab_admin'
                            | 'pathologist'
                            | 'technician',
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="technician">Lab Technician</option>
                      <option value="pathologist">Pathologist</option>
                      <option value="lab_admin">Lab Admin</option>
                    </select>
                  </div>

                  {editingUser.role !== 'lab_admin' && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(editingUser.canManageSettings)}
                          onChange={(e) =>
                            setEditingUser({
                              ...editingUser,
                              canManageSettings: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 accent-teal-700"
                        />
                        Allow changing Lab Settings
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(editingUser.canEditCatalog)}
                          onChange={(e) =>
                            setEditingUser({
                              ...editingUser,
                              canEditCatalog: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 accent-teal-700"
                        />
                        Allow editing Lab Test Catalog
                      </label>
                    </div>
                  )}
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Destructive Delete Confirmation Modal */}
        {pendingDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {pendingDelete.kind === 'lab'
                      ? `Delete Lab "${pendingDelete.lab.name}"?`
                      : `Delete Account "${pendingDelete.user.email}"?`}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    {pendingDelete.kind === 'lab'
                      ? `This permanently deletes the lab, its ${pendingDelete.lab.userCount ?? 0} user account(s), custom templates, and ${pendingDelete.lab.reportCount ?? 0} report(s). This action cannot be undone.`
                      : `This permanently deletes ${pendingDelete.user.fullName} (${pendingDelete.user.email}) and revokes login access. This action cannot be undone.`}
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Type <span className="font-bold text-rose-700">DELETE</span> to
                  confirm
                </label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => {
                    setPendingDelete(null);
                    setDeleteConfirmText('');
                  }}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting || deleteConfirmText !== 'DELETE'}
                  onClick={() => void executeConfirmedDelete()}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-45"
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
