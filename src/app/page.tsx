'use client';

import React, { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { useAppContext } from '@/components/providers/AppProvider';
import { SignInCard } from '@/components/auth/SignInCard';

function resolveHomeDestination(
  role?: string | null,
  nextParam?: string | null
): string {
  const defaultTarget = role === 'super_admin' ? '/admin' : '/dashboard';
  if (
    !nextParam ||
    !nextParam.startsWith('/') ||
    nextParam.startsWith('//') ||
    nextParam === '/' ||
    nextParam === '/login'
  ) {
    return defaultTarget;
  }
  if (nextParam.startsWith('/admin') && role !== 'super_admin') {
    return '/dashboard';
  }
  if (!nextParam.startsWith('/admin') && role === 'super_admin') {
    return '/admin';
  }
  return nextParam;
}

function HomeContent() {
  const { profile, loading } = useAppContext();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');

  const workspaceHref = resolveHomeDestination(profile?.role, nextParam);

  useEffect(() => {
    if (loading || !profile) return;
    router.replace(workspaceHref);
  }, [loading, profile, router, workspaceHref]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-teal-50/70 via-white to-slate-50">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
              <FlaskConical className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold text-slate-900">Pathora</span>
              <span className="ml-2 rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-800">
                Lab Suite
              </span>
            </div>
          </div>

          {profile && (
            <Link
              href={workspaceHref}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              Open Workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-12">
        {/* Sign-In at Top (mobile-first & right column desktop) + Hero Overview */}
        <div className="grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="order-2 lg:order-1 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
              <WifiOff className="h-3.5 w-3.5" />
              Online &amp; Full Offline Lab PWA
            </span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Fast, Offline-Ready Pathology Lab Report Generation
            </h1>
            <p className="mt-4 text-base text-slate-600 sm:text-lg">
              Built for diagnostic technicians, pathologists, and multi-lab
              administrators. Generate CBC, LFT, KFT, Lipid, Thyroid, Serology,
              Urine, Microbiology &amp; Histopathology reports in seconds with
              auto-calculated formulas and QR verification.
            </p>

            <ul className="mt-6 grid gap-2.5 text-sm text-slate-700 sm:grid-cols-2">
              {[
                'A4 Letterhead & Pre-Printed Modes',
                'Works Offline — Auto-Syncs Online',
                'Privacy-Masked QR Verification',
                'Custom Panels & Auto Calculations',
              ].map((point) => (
                <li key={point} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-700" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="order-1 lg:order-2 lg:col-span-5">
            {loading ? (
              <div className="w-full space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-md sm:p-7">
                <div className="h-6 w-40 animate-pulse rounded-lg bg-slate-200" />
                <div className="h-4 w-60 animate-pulse rounded bg-slate-100" />
                <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
                <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
                <div className="h-10 w-full animate-pulse rounded-xl bg-slate-200" />
              </div>
            ) : profile ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-md sm:p-7">
                <div className="flex items-center gap-3">
                  <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
                  <div>
                    <div className="text-base font-bold text-slate-900">
                      Opening Overview...
                    </div>
                    <div className="text-xs text-slate-500">
                      Redirecting {profile.fullName} to your workspace
                    </div>
                  </div>
                </div>
                <Link
                  href={workspaceHref}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
                >
                  <span>Go to Overview</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ) : (
              <SignInCard nextPath={nextParam} />
            )}
          </div>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: FlaskConical,
              title: 'All Lab Tests, One Engine',
              desc: 'Pre-loaded Hematology, Biochemistry, Serology, Hormones, Urine, Culture & Sensitivity, and Histopathology templates plus custom test builder.',
            },
            {
              icon: WifiOff,
              title: 'Online + Offline Sync',
              desc: 'Syncs with Supabase when online and caches credentials, templates, branding & reports in IndexedDB so lab reporting never stops offline.',
            },
            {
              icon: Printer,
              title: 'Letterhead & Pre-Printed Modes',
              desc: 'Switch between digital letterhead or custom millimeter offsets for pre-printed lab stationery. Print A4 or export PDF directly.',
            },
            {
              icon: QrCode,
              title: 'QR Report Verification',
              desc: 'Every report gets a unique QR code pointing to a privacy-masked public verification page confirming authenticity.',
            },
            {
              icon: ShieldCheck,
              title: 'Multi-Lab & Subscription Admin',
              desc: 'Super Admin panel to onboard labs, manage subscription status/limits, and provision Technician & Pathologist accounts.',
            },
            {
              icon: Smartphone,
              title: 'Mobile-Friendly Entry & Sharing',
              desc: 'Enter results from desktop keyboards or mobile touch screens, toggle optional signatures, and share PDFs directly.',
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-base font-bold text-slate-900">
                  {f.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {f.desc}
                </p>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 px-4 py-12">
          <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="h-6 w-48 animate-pulse rounded-full bg-slate-200" />
              <div className="h-12 w-full animate-pulse rounded-xl bg-slate-200" />
              <div className="h-24 w-full animate-pulse rounded-xl bg-slate-100" />
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm lg:col-span-5">
              <div className="h-6 w-40 animate-pulse rounded-lg bg-slate-200" />
              <div className="mt-4 h-10 w-full animate-pulse rounded-xl bg-slate-100" />
              <div className="mt-3 h-10 w-full animate-pulse rounded-xl bg-slate-100" />
              <div className="mt-4 h-10 w-full animate-pulse rounded-xl bg-slate-200" />
            </div>
          </div>
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
