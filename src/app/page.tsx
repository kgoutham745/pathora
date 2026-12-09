'use client';

import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { useAppContext } from '@/components/providers/AppProvider';

export default function HomePage() {
  const { profile } = useAppContext();

  const workspaceHref = profile
    ? profile.role === 'super_admin'
      ? '/admin'
      : '/dashboard'
    : '/login';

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

          <Link
            href={workspaceHref}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            {profile ? 'Open Workspace' : 'Sign In'}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Fast, Offline-Ready Pathology Lab Report Generation
          </h1>
          <p className="mt-4 text-base text-slate-600 sm:text-lg">
            Built for diagnostic technicians, pathologists, and multi-lab administrators.
            Generate CBC, LFT, KFT, Lipid, Thyroid, Serology, Urine, Microbiology &amp;
            Histopathology reports in seconds with auto-calculated formulas and QR verification.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href={workspaceHref}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              {profile ? 'Go to Dashboard' : 'Login to Lab Portal'}
              <ArrowRight className="h-4 w-4" />
            </Link>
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
              desc: 'Syncs with Supabase when online and caches templates, branding & reports in IndexedDB so lab printing never stops during internet outages.',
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

        <div className="mt-12 rounded-2xl border border-teal-200 bg-teal-50/70 p-6 text-sm text-teal-900">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
            <div>
              <span className="font-semibold">Free-Tier Ready Deployment:</span>{' '}
              Hosted on Vercel + Supabase PostgreSQL/Auth/Storage with 100% client-side PDF generation and IndexedDB offline caching.
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
