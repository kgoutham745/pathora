'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Crown,
  Edit3,
  Lock,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { ListRowsSkeleton } from '@/components/ui/Skeleton';
import { isRootSuperAdmin } from '@/lib/pathology/permissions';
import { getMemoryCache, setMemoryCache } from '@/lib/cache/memory-cache';
import { UserProfile } from '@/types/pathology';
import { DEMO_PROFILES } from '@/lib/demo/sandbox';
import {
  AdminDisabledBanner,
  AdminToast,
  ConfirmDeleteModal,
  EditAccountModal,
  PendingDeleteTarget,
} from '@/components/admin/AdminShared';
import { cn } from '@/lib/utils';

export default function AdminAppAdminsPage() {
  const { profile, supabaseConfigured } = useAppContext();
  const isDisabled = profile ? !profile.isActive : false;
  const isRootAdmin = isRootSuperAdmin(profile);

  const initialAdmins = getMemoryCache<UserProfile[]>('appAdmins');
  const [appAdmins, setAppAdmins] = useState<UserProfile[]>(
    () => initialAdmins ?? []
  );
  const [loading, setLoading] = useState(() => !initialAdmins);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [newAdminForm, setNewAdminForm] = useState({
    fullName: '',
    email: '',
    password: '',
    qualification: 'Platform Admin',
  });

  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteTarget>(null);

  const loadAdmins = useCallback(async () => {
    if (isDisabled) {
      setLoading(false);
      return;
    }
    const cached = getMemoryCache<UserProfile[]>('appAdmins');
    if (!cached) {
      setLoading(true);
    }
    try {
      if (!supabaseConfigured) {
        const stored = localStorage.getItem('pathora_demo_admins');
        const parsed: UserProfile[] = stored
          ? JSON.parse(stored)
          : [DEMO_PROFILES.super_admin];
        setAppAdmins(parsed);
        setMemoryCache('appAdmins', parsed);
        return;
      }

      const res = await fetch('/api/admin/users?scope=admins');
      const data = await res.json();
      if (res.ok) {
        const next = data.users ?? [];
        setAppAdmins(next);
        setMemoryCache('appAdmins', next);
      }
    } finally {
      setLoading(false);
    }
  }, [isDisabled, supabaseConfigured]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  const handleCreateAdmin = async (e: React.FormEvent) => {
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
        const next = [...appAdmins, created];
        localStorage.setItem('pathora_demo_admins', JSON.stringify(next));
        setAppAdmins(next);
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
      await loadAdmins();
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Creation failed',
      });
    }
  };

  const handleToggleActive = async (adm: UserProfile) => {
    if (!isRootAdmin || isDisabled) return;
    if (
      adm.isActive &&
      !window.confirm(
        `Disable ${adm.email}? They can still log in, but will be blocked from performing any operations.`
      )
    ) {
      return;
    }
    setMessage(null);
    if (!supabaseConfigured) {
      const next = appAdmins.map((u) =>
        u.id === adm.id ? { ...u, isActive: !u.isActive } : u
      );
      localStorage.setItem('pathora_demo_admins', JSON.stringify(next));
      setAppAdmins(next);
      return;
    }

    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: adm.id, isActive: !adm.isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: 'err', text: data.error || 'Status update failed' });
      return;
    }
    await loadAdmins();
    setMessage({
      type: 'ok',
      text: `${adm.email} ${!adm.isActive ? 'enabled' : 'disabled'}.`,
    });
  };

  const handleSaveEditedAdmin = async (updated: UserProfile) => {
    setMessage(null);
    if (!supabaseConfigured) {
      const next = appAdmins.map((u) => (u.id === updated.id ? updated : u));
      localStorage.setItem('pathora_demo_admins', JSON.stringify(next));
      setAppAdmins(next);
      setEditingUser(null);
      setMessage({ type: 'ok', text: `Updated ${updated.email}.` });
      return;
    }

    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: updated.id,
        fullName: updated.fullName,
        email: updated.email,
        qualification: updated.qualification,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: 'err', text: data.error || 'Update failed' });
      return;
    }
    await loadAdmins();
    setEditingUser(null);
    setMessage({ type: 'ok', text: `Updated account ${data.user.email}.` });
  };

  const handleConfirmDeleteAdmin = async () => {
    if (!pendingDelete || pendingDelete.kind !== 'user') return;
    const targetUser = pendingDelete.user;
    setMessage(null);
    if (!supabaseConfigured) {
      const next = appAdmins.filter((u) => u.id !== targetUser.id);
      localStorage.setItem('pathora_demo_admins', JSON.stringify(next));
      setAppAdmins(next);
      setPendingDelete(null);
      setMessage({ type: 'ok', text: `Deleted ${targetUser.email}.` });
      return;
    }

    const res = await fetch(`/api/admin/users?id=${targetUser.id}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: 'err', text: data.error || 'Delete failed' });
      setPendingDelete(null);
      return;
    }
    setPendingDelete(null);
    await loadAdmins();
    setMessage({
      type: 'ok',
      text: `Deleted app admin ${targetUser.email}.`,
    });
  };

  return (
    <AppShell requireRole="super_admin">
      <div className="mx-auto max-w-4xl space-y-6">
        {isDisabled ? (
          <AdminDisabledBanner />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold text-slate-900">
                    Pathora App Admins
                  </h1>
                  {isRootAdmin && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      <Crown className="h-3.5 w-3.5 text-amber-700" />
                      Root Master Admin
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600">
                  Manage Pathora application administrators. Only the Root
                  Master Admin can create, edit, enable/disable, or delete app
                  admin accounts.
                </p>
              </div>
            </div>

            <AdminToast message={message} />

            {!isRootAdmin && (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Read-only view: Only the Master Root Admin can create, modify,
                  enable/disable, or delete Pathora App Admin accounts.
                </span>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-amber-700" />
                <h2 className="text-base font-bold text-slate-900">
                  Administrator Accounts ({appAdmins.length})
                </h2>
              </div>

              {isRootAdmin && (
                <form
                  onSubmit={handleCreateAdmin}
                  className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5"
                >
                  <input
                    type="text"
                    required
                    placeholder="Admin Full Name"
                    value={newAdminForm.fullName}
                    onChange={(e) =>
                      setNewAdminForm((p) => ({
                        ...p,
                        fullName: e.target.value,
                      }))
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
                      setNewAdminForm((p) => ({
                        ...p,
                        password: e.target.value,
                      }))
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
              )}

              {loading ? (
                <ListRowsSkeleton rows={4} />
              ) : (
                <div className="divide-y divide-slate-100">
                  {appAdmins.map((adm) => {
                    const isSelf = adm.id === profile?.id;
                    return (
                      <div
                        key={adm.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-3"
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

                        {isRootAdmin && (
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
                                  onClick={() => void handleToggleActive(adm)}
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
                                  onClick={() =>
                                    setPendingDelete({ kind: 'user', user: adm })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {editingUser && (
          <EditAccountModal
            key={editingUser.id}
            user={editingUser}
            onClose={() => setEditingUser(null)}
            onSave={handleSaveEditedAdmin}
          />
        )}

        {pendingDelete && (
          <ConfirmDeleteModal
            key={`del-adm-${pendingDelete.kind === 'user' ? pendingDelete.user.id : ''}`}
            target={pendingDelete}
            onCancel={() => setPendingDelete(null)}
            onConfirm={handleConfirmDeleteAdmin}
          />
        )}
      </div>
    </AppShell>
  );
}
