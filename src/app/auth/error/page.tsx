import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';

export default function AuthErrorPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">
          Authentication Link Expired or Invalid
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Please request a new sign-in or password reset link from the login page.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-flex rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}
