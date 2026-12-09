'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAppContext } from '@/components/providers/AppProvider';
import { activateDemoSession } from '@/lib/demo/sandbox';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { supabaseConfigured, refreshContext } = useAppContext();

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (searchParams.get('error') === 'inactive') {
      setError('Your account has been deactivated by your lab administrator.');
    }
  }, [searchParams]);

  const getSafeNext = (role?: string): string => {
    const nextParam = searchParams.get('next');
    if (nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')) {
      if (role === 'super_admin' && !nextParam.startsWith('/admin')) {
        return '/admin';
      }
      if (role !== 'super_admin' && nextParam.startsWith('/admin')) {
        return '/dashboard';
      }
      return nextParam;
    }
    return role === 'super_admin' ? '/admin' : '/dashboard';
  };

  const handleSupabaseLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setSubmitting(true);

    try {
      const supabase = createClient();
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInErr || !data.user) {
        setError(signInErr?.message ?? 'Invalid email or password.');
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profile && !profile.is_active) {
        await supabase.auth.signOut();
        setError('Your account has been deactivated by your lab administrator.');
        return;
      }

      await refreshContext();
      router.push(getSafeNext(profile?.role));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to sign in right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setSubmitting(true);

    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/auth/update-password`;
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo }
      );
      if (resetErr) {
        setError(resetErr.message);
        return;
      }
      setInfoMsg(
        'If an account exists for that email, a password reset link has been sent.'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not send reset email.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (
    role: 'super_admin' | 'pathologist' | 'technician'
  ) => {
    setSubmitting(true);
    try {
      await activateDemoSession(role);
      await refreshContext();
      router.push(role === 'super_admin' ? '/admin' : '/dashboard');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
            <FlaskConical className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            {mode === 'login' ? 'Sign in to Pathora' : 'Reset Your Password'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Diagnostic Report Generation &amp; Lab Management
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {supabaseConfigured ? (
            mode === 'login' ? (
              <form onSubmit={handleSupabaseLogin} className="space-y-4">
                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tech@yourlab.com"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="block text-sm font-medium text-slate-700">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setInfoMsg('');
                        setMode('forgot');
                      }}
                      className="text-xs font-medium text-teal-700 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {submitting ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                {infoMsg && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tech@yourlab.com"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {submitting ? 'Sending...' : 'Send Reset Link'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfoMsg('');
                    setMode('login');
                  }}
                  className="w-full text-center text-xs font-medium text-slate-600 hover:underline"
                >
                  Back to Sign In
                </button>
              </form>
            )
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <strong>Local Offline Sandbox Mode:</strong> Supabase environment
                variables are not configured yet. Choose a role below to test
                the full offline IndexedDB workflow, or add{' '}
                <code>.env.local</code> to connect Supabase.
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemoLogin('technician')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-teal-500 hover:bg-teal-50/50"
                >
                  <div className="flex items-center gap-3">
                    <Wrench className="h-5 w-5 text-teal-700" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Lab Technician
                      </div>
                      <div className="text-xs text-slate-500">
                        Create reports, print/PDF, customize test catalog
                      </div>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemoLogin('pathologist')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-teal-500 hover:bg-teal-50/50"
                >
                  <div className="flex items-center gap-3">
                    <UserCheck className="h-5 w-5 text-teal-700" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Pathologist / Lab Admin
                      </div>
                      <div className="text-xs text-slate-500">
                        Verify &amp; sign reports, edit branding &amp; templates
                      </div>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemoLogin('super_admin')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-teal-500 hover:bg-teal-50/50"
                >
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="h-5 w-5 text-indigo-600" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Platform Super Admin
                      </div>
                      <div className="text-xs text-slate-500">
                        Add labs, configure subscriptions &amp; lab user accounts
                      </div>
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading sign-in...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
