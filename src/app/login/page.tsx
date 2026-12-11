'use client';

import React, { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { WorkspaceShellSkeleton } from '@/components/ui/Skeleton';

function LoginRedirectInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');

  useEffect(() => {
    const target = next ? `/?next=${encodeURIComponent(next)}` : '/';
    router.replace(target);
  }, [next, router]);

  return <WorkspaceShellSkeleton />;
}

export default function LoginRedirectPage() {
  return (
    <Suspense fallback={<WorkspaceShellSkeleton />}>
      <LoginRedirectInner />
    </Suspense>
  );
}
