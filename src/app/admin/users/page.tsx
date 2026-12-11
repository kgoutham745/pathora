'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { ListRowsSkeleton } from '@/components/ui/Skeleton';
import { UserProfile } from '@/types/pathology';
import { getMemoryCache, setMemoryCache } from '@/lib/cache/memory-cache';
import { DEMO_PROFILES } from '@/lib/demo/sandbox';
import {
  AdminDisabledBanner,
  AdminToast,
  ConfirmDeleteModal,
  EditAccountModal,
  PendingDeleteTarget,
} from '@/components/admin/AdminShared';
import { useAdminLabs } from '@/components/admin/useAdminLabs';
import { cn } from '@/lib/utils';

export default function AdminLabUsersPage() {
  const { profile, supabaseConfigured } = useAppContext();
  const isDisabled = profile ? !profile.isActive : false;
  const { labs, refreshLabs } = useAdminLabs(isDisabled, supabaseConfigured);

  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);
  const [labUsers, setLabUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [newUserForm, setNewUserForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'technician' as 'lab_admin' | 'pathologist' | 'technician',
    qualification: '',
    canManageSettings: false,
    canEditCatalog: false,
  });

  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteTarget>(null);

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

  const loadUsersForLab = useCallback(
    async (labId: string) => {
      if (isDisabled) return;
      const cacheKey = `adminUsers:${labId}`;
      const cached = getMemoryCache<UserProfile[]>(cacheKey);
      if (cached) {
        setLabUsers(cached);
        setLoadingUsers(false);
      } else {
        setLoadingUsers(true);
      }
      try {
        if (!supabaseConfigured) {
          const stored = localStorage.getItem('pathora_demo_users');
          const all: UserProfile[] = stored
            ? JSON.parse(stored)
            : [DEMO_PROFILES.pathologist, DEMO_PROFILES.technician];
          const next = all.filter((u) => u.labId === labId);
          setLabUsers(next);
          setMemoryCache(cacheKey, next);
          return;
        }
        const res = await fetch(`/api/admin/users?labId=${labId}`);
        const data = await res.json();
        if (res.ok) {
          const next = data.users ?? [];
          setLabUsers(next);
          setMemoryCache(cacheKey, next);
        }
      } finally {
        setLoadingUsers(false);
      }
    },
    [isDisabled, supabaseConfigured]
  );

  useEffect(() => {
    if (selectedLabId) {
      void loadUsersForLab(selectedLabId);
    }
  }, [loadUsersForLab, selectedLabId]);

  const selectedLab = labs.find((l) => l.id === selectedLabId) ?? null;

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return labUsers;
    return labUsers.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [labUsers, searchQuery]);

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
        const updated = [...all, created];
        localStorage.setItem('pathora_demo_users', JSON.stringify(updated));
        setLabUsers(updated.filter((u) => u.labId === selectedLab.id));
        setNewUserForm({
          fullName: '',
          email: '',
          password: '',
          role: 'technician',
          qualification: '',
          canManageSettings: false,
          canEditCatalog: false,
        });
        setMessage({ type: 'ok', text: `Created user ${created.email}.` });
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
      await refreshLabs();
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'User creation failed',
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
        setLabUsers((prev) =>
          prev.map((u) =>
            u.id === user.id ? { ...u, isActive: !u.isActive } : u
          )
        );
        return;
      }

      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: user.id, isActive: !user.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Status update failed');
      if (selectedLabId) await loadUsersForLab(selectedLabId);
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

  const handleSaveEditedUser = async (updated: UserProfile) => {
    setMessage(null);
    if (!supabaseConfigured) {
      setLabUsers((prev) =>
        prev.map((u) => (u.id === updated.id ? updated : u))
      );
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
        role: updated.role,
        canManageSettings: updated.canManageSettings,
        canEditCatalog: updated.canEditCatalog,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage({ type: 'err', text: data.error || 'Update failed' });
      return;
    }
    if (selectedLabId) await loadUsersForLab(selectedLabId);
    setEditingUser(null);
    setMessage({ type: 'ok', text: `Updated account ${data.user.email}.` });
  };

  const handleConfirmDeleteUser = async () => {
    if (!pendingDelete || pendingDelete.kind !== 'user') return;
    const targetUser = pendingDelete.user;
    setMessage(null);
    if (!supabaseConfigured) {
      setLabUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
      setPendingDelete(null);
      setMessage({ type: 'ok', text: `Deleted user ${targetUser.email}.` });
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
    if (selectedLabId) await loadUsersForLab(selectedLabId);
    await refreshLabs();
    setMessage({ type: 'ok', text: `Deleted account ${targetUser.email}.` });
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
                  Lab User Accounts
                </h1>
                <p className="text-sm text-slate-600">
                  Provision lab staff, edit profiles &amp; permissions, enable/disable
                  access, and remove accounts.
                </p>
              </div>
              {labs.length > 0 && (
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold uppercase text-slate-500">
                    Lab:
                  </label>
                  <select
                    value={selectedLabId ?? ''}
                    onChange={(e) => setSelectedLabId(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
                  >
                    {labs.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.userCount ?? 0}/{l.maxUsers})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <AdminToast message={message} />

            {selectedLab ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-teal-700" />
                    <h2 className="text-base font-bold text-slate-900">
                      {selectedLab.name} — Staff ({labUsers.length} /{' '}
                      {selectedLab.maxUsers} max accounts)
                    </h2>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter users..."
                      className="w-full rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-sm"
                    />
                  </div>
                </div>

                <form
                  onSubmit={handleCreateUser}
                  className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-3"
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
                    <div className="flex flex-wrap gap-4 pt-1 sm:col-span-2 lg:col-span-3">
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

                {loadingUsers ? (
                  <ListRowsSkeleton rows={5} />
                ) : filteredUsers.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    No matching users in this lab.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {filteredUsers.map((u) => (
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
                            onClick={() =>
                              setPendingDelete({ kind: 'user', user: u })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No labs available. Add a lab under Labs &amp; Plans first.
              </div>
            )}
          </>
        )}

        {editingUser && (
          <EditAccountModal
            key={editingUser.id}
            user={editingUser}
            onClose={() => setEditingUser(null)}
            onSave={handleSaveEditedUser}
          />
        )}

        {pendingDelete && (
          <ConfirmDeleteModal
            key={`del-user-${pendingDelete.kind === 'user' ? pendingDelete.user.id : ''}`}
            target={pendingDelete}
            onCancel={() => setPendingDelete(null)}
            onConfirm={handleConfirmDeleteUser}
          />
        )}
      </div>
    </AppShell>
  );
}
