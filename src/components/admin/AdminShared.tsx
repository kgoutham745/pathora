'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { UserProfile } from '@/types/pathology';
import { cn } from '@/lib/utils';
import { AdminLabItem } from './useAdminLabs';

export function AdminDisabledBanner() {
  return (
    <div className="rounded-2xl border border-rose-300 bg-rose-50 p-6 text-rose-900 shadow-sm">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        <div>
          <h1 className="text-base font-bold">Account is Disabled</h1>
          <p className="mt-1 text-sm text-rose-800">
            Your administrator account is currently disabled and cannot perform
            any operations. Please contact the master root admin or Pathora
            support team to re-enable your access.
          </p>
        </div>
      </div>
    </div>
  );
}

export function AdminToast({
  message,
}: {
  message: { type: 'ok' | 'err'; text: string } | null;
}) {
  if (!message) return null;
  return (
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
  );
}

export function EditAccountModal({
  user,
  onClose,
  onSave,
}: {
  user: UserProfile | null;
  onClose: () => void;
  onSave: (updated: UserProfile) => Promise<void>;
}) {
  const [draft, setDraft] = useState<UserProfile | null>(user);
  const [saving, setSaving] = useState(false);

  if (!draft) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Edit Account</h2>
          <button
            type="button"
            onClick={onClose}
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
            value={draft.fullName}
            onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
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
            value={draft.email}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Qualification / Title
          </label>
          <input
            type="text"
            value={draft.qualification}
            onChange={(e) =>
              setDraft({ ...draft, qualification: e.target.value })
            }
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {draft.role !== 'super_admin' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Role
              </label>
              <select
                value={draft.role}
                onChange={(e) =>
                  setDraft({
                    ...draft,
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

            {draft.role !== 'lab_admin' && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.canManageSettings)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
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
                    checked={Boolean(draft.canEditCatalog)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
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
            disabled={saving}
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}

export type PendingDeleteTarget =
  | { kind: 'lab'; lab: AdminLabItem }
  | { kind: 'user'; user: UserProfile }
  | null;

export function ConfirmDeleteModal({
  target,
  onCancel,
  onConfirm,
}: {
  target: PendingDeleteTarget;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  if (!target) return null;

  const handleConfirm = async () => {
    if (confirmText !== 'DELETE') return;
    setDeleting(true);
    try {
      await onConfirm();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {target.kind === 'lab'
                ? `Delete Lab "${target.lab.name}"?`
                : `Delete Account "${target.user.email}"?`}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {target.kind === 'lab'
                ? `This permanently deletes the lab, its ${target.lab.userCount ?? 0} user account(s), custom templates, and ${target.lab.reportCount ?? 0} report(s). This action cannot be undone.`
                : `This permanently deletes ${target.user.fullName} (${target.user.email}) and revokes login access. This action cannot be undone.`}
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
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting || confirmText !== 'DELETE'}
            onClick={() => void handleConfirm()}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-45"
          >
            {deleting ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
