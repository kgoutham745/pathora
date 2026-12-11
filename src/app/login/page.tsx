'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FlaskConical } from 'lucide-react';
import { SignInCard } from '@/components/auth/SignInCard';

function LoginContent() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-teal-50 via-white to-slate-100 px-4 py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <Link
            href="/"
            className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-md"
          >
            <FlaskConical className="h-6 w-6" />
          </Link>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">
            Pathora Lab Portal
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in to generate &amp; verify diagnostic reports
          </p>
        </div>

        <SignInCard nextPath={nextParam} compactHeader />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="h-6 w-40 animate-pulse rounded-lg bg-slate-200" />
            <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
            <div className="h-10 w-full animate-pulse rounded-xl bg-slate-100" />
            <div className="h-10 w-full animate-pulse rounded-xl bg-slate-200" />
          </div>
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
