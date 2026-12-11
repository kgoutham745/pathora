'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Lock,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAppContext } from '@/components/providers/AppProvider';
import { ListRowsSkeleton } from '@/components/ui/Skeleton';
import { canUserManageLabUsers } from '@/lib/pathology/permissions';
import { getMemoryCache, setMemoryCache } from '@/lib/cache/memory-cache';
import { UserProfile } from '@/types/pathology';
import { DEMO_PROFILES } from '@/lib/demo/sandbox';
import { cn } from '@/lib/utils';

export default function LabUsersPage() {
  const { profile, lab, supabaseConfigured } = useAppContext();
  const cacheKey = lab?.id ? `labUsers:${lab.id}` : '';
  const initialUsers = cacheKey ? getMemoryCache<UserProfile[]>(cacheKey) : undefined;
  const [users, setUsers] = useState<UserProfile[]>(() => initialUsers ?? []);
  const [loading, setLoading] = useState(() => !initialUsers);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const allowed = canUserManageLabUsers(profile);

  const fetchUsers = useCallback(async () => {
    if (!allowed || !lab?.id) {
      setLoading(false);
      return;
    }
    const cached = getMemoryCache<UserProfile[]>(`labUsers:${lab.id}`);
    if (!cached) {
      setLoading(true);
    }
    try {
      if (!supabaseConfigured) {
        const stored = localStorage.getItem('pathora_demo_users');
        const all: UserProfile[] = stored
          ? JSON.parse(stored)
          : [DEMO_PROFILES.pathologist, DEMO_PROFILES.technician];
        const filtered = all.filter((u) => u.labId === lab.id);
        setUsers(filtered);
        setMemoryCache(`labUsers:${lab.id}`, filtered);
        return;
      }

      const res = await fetch('/api/lab/users');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load team users');
      const nextUsers = data.users ?? [];
      setUsers(nextUsers);
      setMemoryCache(`labUsers:${lab.id}`, nextUsers);
    } catch (err) {
      if (!cached) {
        setMsg({
          type: 'err',
          text: err instanceof Error ? err.message : 'Unable to fetch lab users',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [allowed, lab?.id, supabaseConfigured]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const patchUser = async (
    target: UserProfile,
    patch: Partial<{
      fullName: string;
      qualification: string;
      role: 'lab_admin' | 'pathologist' | 'technician';
      isActive: boolean;
      canManageSettings: boolean;
      canEditCatalog: boolean;
    }>
  ) => {
    setMsg(null);
    setSavingId(target.id);
    try {
      if (!supabaseConfigured) {
        const next = users.map((u) =>
          u.id === target.id ? { ...u, ...patch } : u
        );
        setUsers(next);
        localStorage.setItem('pathora_demo_users', JSON.stringify(next));
        setMsg({ type: 'ok', text: `Updated ${target.email}.` });
        return;
      }

      const res = await fetch('/api/lab/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: target.id, ...patch }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      setUsers((prev) =>
        prev.map((u) => (u.id === target.id ? (data.user as UserProfile) : u))
      );
      setMsg({ type: 'ok', text: `Updated ${target.email}.` });
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update user',
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const roleVal =
      editingUser.role === 'super_admin' ? 'technician' : editingUser.role;
    await patchUser(editingUser, {
      fullName: editingUser.fullName,
      qualification: editingUser.qualification,
      role: roleVal,
    });
    setEditingUser(null);
  };

  return (
    <AppShell requireRole="lab">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Lab Team &amp; Permissions
          </h1>
          <p className="text-sm text-slate-600">
            Manage your lab staff accounts, enable or disable login access, and
            grant Settings or Test Catalog permissions.
          </p>
        </div>

        {!allowed ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900 shadow-sm">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <h2 className="text-sm font-bold">Lab Admin Access Required</h2>
                <p className="mt-1 text-xs text-amber-800">
                  {profile && !profile.isActive
                    ? 'Your account is currently disabled. Contact your administrator or support team.'
                    : 'Only an active Lab Admin can view team accounts, enable/disable users, and grant settings or catalog permissions.'}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {msg && (
              <div
                className={cn(
                  'flex items-center gap-2 rounded-xl border px-4 py-3 text-sm',
                  msg.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                )}
              >
                {msg.type === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                )}
                <span>{msg.text}</span>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-teal-700" />
                  <h2 className="text-base font-bold text-slate-900">
                    {lab?.name || 'Lab'} Users ({users.length} /{' '}
                    {lab?.maxUsers ?? 5})
                  </h2>
                </div>
              </div>

              {loading ? (
                <ListRowsSkeleton rows={5} />
              ) : users.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  No users found in this lab.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isSelf = u.id === profile?.id;
                    const isAdminRole = u.role === 'lab_admin';
                    const busy = savingId === u.id;

                    return (
                      <div
                        key={u.id}
                        className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900">
                              {u.fullName}
                            </span>
                            {isSelf && (
                              <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                                You
                              </span>
                            )}
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                              {u.role.replace('_', ' ')}
                            </span>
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
                          </div>
                          <div className="text-xs text-slate-500">
                            {u.email}
                            {u.qualification ? ` • ${u.qualification}` : ''}
                          </div>

                          {/* Granular Permissions */}
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            {isAdminRole ? (
                              <span className="text-xs font-medium text-teal-700">
                                Full Lab Admin access (Settings + Master Catalog + Team)
                              </span>
                            ) : (
                              <>
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
                                  <input
                                    type="checkbox"
                                    disabled={busy}
                                    checked={Boolean(u.canManageSettings)}
                                    onChange={(e) =>
                                      void patchUser(u, {
                                        canManageSettings: e.target.checked,
                                      })
                                    }
                                    className="h-3.5 w-3.5 accent-teal-700"
                                  />
                                  <span>Change Lab Settings</span>
                                </label>

                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
                                  <input
                                    type="checkbox"
                                    disabled={busy}
                                    checked={Boolean(u.canEditCatalog)}
                                    onChange={(e) =>
                                      void patchUser(u, {
                                        canEditCatalog: e.target.checked,
                                      })
                                    }
                                    className="h-3.5 w-3.5 accent-teal-700"
                                  />
                                  <span>Edit Lab Catalog</span>
                                </label>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setEditingUser({ ...u })}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </button>

                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                if (
                                  u.isActive &&
                                  !window.confirm(
                                    `Disable ${u.email}? They will still be able to log in, but cannot perform any operations.`
                                  )
                                ) {
                                  return;
                                }
                                void patchUser(u, { isActive: !u.isActive });
                              }}
                              className={cn(
                                'rounded-lg border px-2.5 py-1.5 text-xs font-semibold',
                                u.isActive
                                  ? 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
                                  : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              )}
                            >
                              {u.isActive ? 'Disable' : 'Enable'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* Edit User Modal */}
        {editingUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <form
              onSubmit={handleEditSubmit}
              className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Edit User — {editingUser.email}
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
                  Qualification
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

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Role
                </label>
                <select
                  value={editingUser.role}
                  disabled={editingUser.id === profile?.id}
                  onChange={(e) =>
                    setEditingUser({
                      ...editingUser,
                      role: e.target.value as
                        | 'lab_admin'
                        | 'pathologist'
                        | 'technician',
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  <option value="technician">Lab Technician</option>
                  <option value="pathologist">Pathologist</option>
                  <option value="lab_admin">Lab Admin</option>
                </select>
              </div>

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
      </div>
    </AppShell>
  );
}
