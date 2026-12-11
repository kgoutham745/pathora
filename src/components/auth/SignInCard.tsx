'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Lock,
  Mail,
  WifiOff,
} from 'lucide-react';
import { useAppContext } from '@/components/providers/AppProvider';
import { activateDemoSession } from '@/lib/demo/sandbox';
import { cacheOfflineAccount, verifyOfflineLogin } from '@/lib/offline/offline-auth';
import { saveCachedLabContext } from '@/lib/offline/sync';
import { mapLabRow } from '@/lib/supabase/mappers';
import { createClient } from '@/lib/supabase/client';
import { UserProfile } from '@/types/pathology';

interface SignInCardProps {
  nextPath?: string | null;
  compactHeader?: boolean;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'string' && err.trim()) return err.trim();
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.message === 'string' && rec.message.trim()) {
      return rec.message.trim();
    }
    if (
      typeof rec.error_description === 'string' &&
      rec.error_description.trim()
    ) {
      return rec.error_description.trim();
    }
  }
  return fallback;
}

function isNetworkFailure(err: unknown): boolean {
  const msg = extractErrorMessage(err, '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('timed out') ||
    msg.includes('fetch')
  );
}

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  timeoutMessage: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function SignInCard({ nextPath, compactHeader = false }: SignInCardProps) {
  const router = useRouter();
  const { supabaseConfigured, refreshContext, isOnline } = useAppContext();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [submitting, setSubmitting] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    router.prefetch('/dashboard');
  }, [router]);

  const getSafeNext = (role?: string) => {
    const defaultTarget = role === 'super_admin' ? '/admin' : '/dashboard';
    if (
      !nextPath ||
      !nextPath.startsWith('/') ||
      nextPath.startsWith('//') ||
      nextPath === '/' ||
      nextPath === '/login'
    ) {
      return defaultTarget;
    }
    if (nextPath.startsWith('/admin') && role !== 'super_admin') {
      return '/dashboard';
    }
    if (!nextPath.startsWith('/admin') && role === 'super_admin') {
      return '/admin';
    }
    return nextPath;
  };

  const handleSupabaseLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    let startedNavigation = false;

    const tryOfflineSignIn = async () => {
      const offlineSession = await verifyOfflineLogin(cleanEmail, password);
      await refreshContext();
      startedNavigation = true;
      setNavigating(true);
      router.replace(getSafeNext(offlineSession.profile.role));
    };

    try {
      const offlineNow =
        typeof navigator !== 'undefined' ? !navigator.onLine : !isOnline;

      if (offlineNow) {
        await tryOfflineSignIn();
        return;
      }

      const supabase = createClient();
      let signInData: Awaited<
        ReturnType<typeof supabase.auth.signInWithPassword>
      >;

      try {
        signInData = await withTimeout(
          supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          }),
          15000,
          'Sign-in request timed out. Please check your connection and try again.'
        );
      } catch (networkErr) {
        if (isNetworkFailure(networkErr)) {
          await tryOfflineSignIn();
          return;
        }
        throw networkErr;
      }

      if (signInData.error) {
        if (isNetworkFailure(signInData.error)) {
          await tryOfflineSignIn();
          return;
        }
        setError(signInData.error.message || 'Invalid email or password.');
        return;
      }

      const authUser = signInData.data.user;
      if (!authUser) {
        setError('Authentication succeeded without a user session. Please try again.');
        return;
      }

      const { data: profileRow, error: profileErr } = await withTimeout(
        Promise.resolve(
          supabase
            .from('profiles')
            .select('*')
            .eq('id', authUser.id)
            .maybeSingle()
        ),
        12000,
        'Timed out while loading your lab profile. Please try again.'
      );

      if (profileErr) {
        setError(
          `Unable to load account profile: ${profileErr.message || 'Permission or network error.'}`
        );
        return;
      }

      if (!profileRow) {
        setError(
          'Your login succeeded, but no Pathora profile exists for this account. Contact your administrator.'
        );
        return;
      }

      const userProfile: UserProfile = {
        id: String(profileRow.id),
        labId: (profileRow.lab_id as string | null) ?? null,
        role: profileRow.role,
        fullName: String(profileRow.full_name ?? ''),
        email: String(profileRow.email ?? cleanEmail),
        qualification: String(profileRow.qualification ?? ''),
        signatureUrl: String(profileRow.signature_url ?? ''),
        isActive: Boolean(profileRow.is_active ?? true),
        isRootAdmin: Boolean(profileRow.is_root_admin ?? false),
        canManageSettings: Boolean(profileRow.can_manage_settings ?? false),
        canEditCatalog: Boolean(profileRow.can_edit_catalog ?? false),
      };

      let userLab = null;
      if (userProfile.labId) {
        const { data: labRow, error: labErr } = await withTimeout(
          Promise.resolve(
            supabase
              .from('labs')
              .select('*')
              .eq('id', userProfile.labId)
              .maybeSingle()
          ),
          12000,
          'Timed out while loading lab settings. Please try again.'
        );
        if (labErr) {
          setError(
            `Unable to load lab workspace: ${labErr.message || 'Please contact support.'}`
          );
          return;
        }
        if (labRow) {
          userLab = mapLabRow(labRow as Record<string, unknown>);
        }
      }

      await saveCachedLabContext(userProfile, userLab);
      await cacheOfflineAccount({
        email: cleanEmail,
        password,
        profile: userProfile,
        lab: userLab,
      });

      await refreshContext();
      startedNavigation = true;
      setNavigating(true);
      router.replace(getSafeNext(userProfile.role));
    } catch (err) {
      setError(
        extractErrorMessage(
          err,
          'Unable to sign in right now. Please verify your credentials and try again.'
        )
      );
    } finally {
      if (!startedNavigation) {
        setSubmitting(false);
      }
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError('Connect to a network to send a password reset email.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error: resetErr } = await withTimeout(
        supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/`,
        }),
        12000,
        'Password reset request timed out. Please try again.'
      );
      if (resetErr) {
        setError(resetErr.message);
        return;
      }
      setInfoMsg('Password reset link sent to your email.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not send reset email.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (
    role: 'super_admin' | 'pathologist' | 'technician'
  ) => {
    setError('');
    setSubmitting(true);
    setNavigating(true);
    await activateDemoSession(role);
    await refreshContext();
    router.push(role === 'super_admin' ? '/admin' : '/dashboard');
  };

  const isBusy = submitting || navigating;

  return (
    <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-md sm:p-7">
      {!compactHeader && (
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
            <FlaskConical className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {mode === 'login' ? 'Sign in to Pathora' : 'Reset Password'}
            </h2>
            <p className="text-xs text-slate-500">
              Access your diagnostic lab portal or admin console
            </p>
          </div>
        </div>
      )}

      {compactHeader && (
        <div className="mb-5">
          <h2 className="text-xl font-bold text-slate-900">
            {mode === 'login' ? 'Sign in to Lab Portal' : 'Reset Password'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Technicians, pathologists, and lab administrators sign in here.
          </p>
        </div>
      )}

      {!isOnline && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            You are currently offline. Accounts that signed in previously on this
            device can sign in offline; new accounts require an internet
            connection.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {infoMsg && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{infoMsg}</span>
        </div>
      )}

      {supabaseConfigured ? (
        mode === 'login' ? (
          <form onSubmit={handleSupabaseLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  disabled={isBusy}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="pathologist@yourlab.com"
                  autoComplete="email"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  disabled={isBusy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setMode('forgot');
                  setError('');
                  setInfoMsg('');
                }}
                className="font-medium text-teal-700 hover:underline disabled:opacity-50"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-75"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {navigating ? 'Opening workspace...' : 'Signing in...'}
                  </span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Registered Email
              </label>
              <input
                type="email"
                required
                disabled={isBusy}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pathologist@yourlab.com"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-70"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending Link...</span>
                </>
              ) : (
                'Send Password Reset Link'
              )}
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setMode('login');
                setError('');
                setInfoMsg('');
              }}
              className="w-full text-center text-xs font-medium text-slate-600 hover:underline"
            >
              Back to Sign In
            </button>
          </form>
        )
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Supabase environment variables are not configured in this preview.
            Choose a local offline demo profile to test all features right away.
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleDemoLogin('pathologist')}
            className="flex w-full items-center justify-between rounded-xl bg-teal-700 px-4 py-3 text-left text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            <div>
              <div>Lab Pathologist (Demo)</div>
              <div className="text-xs font-normal text-teal-100">
                Create, verify, print A4 &amp; edit catalog
              </div>
            </div>
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleDemoLogin('technician')}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            <div>
              <div>Lab Technician (Demo)</div>
              <div className="text-xs font-normal text-slate-500">
                Enter test values &amp; save drafts offline
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleDemoLogin('super_admin')}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            <div>
              <div>Super Admin (Demo)</div>
              <div className="text-xs font-normal text-slate-500">
                Onboard labs, plans &amp; team accounts
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </button>
        </div>
      )}
    </div>
  );
}
