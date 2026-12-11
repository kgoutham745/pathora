'use client';

import { useCallback, useEffect, useState } from 'react';
import { LabRecord } from '@/types/pathology';
import { DEMO_LAB } from '@/lib/demo/sandbox';
import { getMemoryCache, setMemoryCache } from '@/lib/cache/memory-cache';
import { isSubscriptionActive } from '@/lib/utils';

export type AdminLabItem = LabRecord & {
  userCount?: number;
  reportCount?: number;
  thisMonthReportCount?: number;
  lastMonthReportCount?: number;
  monthDeltaCount?: number;
  monthDeltaPercent?: number | null;
  isActiveSubscription?: boolean;
};

export interface AdminPlatformSummary {
  totalLabs: number;
  activeLabs: number;
  expiredLabs: number;
  totalUserAccounts: number;
  totalReports: number;
  thisMonthReports: number;
  lastMonthReports: number;
  monthDeltaCount: number;
  monthDeltaPercent: number | null;
}

interface AdminLabsCache {
  labs: AdminLabItem[];
  summary: AdminPlatformSummary | null;
}

const ADMIN_LABS_CACHE_KEY = 'adminLabs';

export function useAdminLabs(isDisabled: boolean, supabaseConfigured: boolean) {
  const initialCache = getMemoryCache<AdminLabsCache>(ADMIN_LABS_CACHE_KEY);
  const [labs, setLabs] = useState<AdminLabItem[]>(() => initialCache?.labs ?? []);
  const [summary, setSummary] = useState<AdminPlatformSummary | null>(
    () => initialCache?.summary ?? null
  );
  const [loading, setLoading] = useState(() => !initialCache);
  const [error, setError] = useState<string | null>(null);

  const refreshLabs = useCallback(async () => {
    if (isDisabled) {
      setLoading(false);
      return;
    }
    const hasCached = Boolean(getMemoryCache<AdminLabsCache>(ADMIN_LABS_CACHE_KEY));
    if (!hasCached) {
      setLoading(true);
    }
    setError(null);
    try {
      if (!supabaseConfigured) {
        const stored = localStorage.getItem('pathora_demo_labs');
        const parsed: AdminLabItem[] = stored
          ? JSON.parse(stored)
          : [
              {
                ...DEMO_LAB,
                userCount: 2,
                reportCount: 0,
                thisMonthReportCount: 0,
                lastMonthReportCount: 0,
                monthDeltaCount: 0,
                monthDeltaPercent: null,
                isActiveSubscription: true,
              },
            ];
        setLabs(parsed);
        const activeCount = parsed.filter((l) =>
          isSubscriptionActive(l.subscriptionStatus, l.subscriptionExpiresAt)
        ).length;
        const nextSummary: AdminPlatformSummary = {
          totalLabs: parsed.length,
          activeLabs: activeCount,
          expiredLabs: parsed.length - activeCount,
          totalUserAccounts: parsed.reduce((acc, l) => acc + (l.userCount ?? 0), 0),
          totalReports: parsed.reduce((acc, l) => acc + (l.reportCount ?? 0), 0),
          thisMonthReports: parsed.reduce(
            (acc, l) => acc + (l.thisMonthReportCount ?? 0),
            0
          ),
          lastMonthReports: parsed.reduce(
            (acc, l) => acc + (l.lastMonthReportCount ?? 0),
            0
          ),
          monthDeltaCount: 0,
          monthDeltaPercent: null,
        };
        setSummary(nextSummary);
        setMemoryCache<AdminLabsCache>(ADMIN_LABS_CACHE_KEY, {
          labs: parsed,
          summary: nextSummary,
        });
        return;
      }

      const res = await fetch('/api/admin/labs');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load labs');
      const nextLabs = data.labs ?? [];
      const nextSummary = data.summary ?? null;
      setLabs(nextLabs);
      setSummary(nextSummary);
      setMemoryCache<AdminLabsCache>(ADMIN_LABS_CACHE_KEY, {
        labs: nextLabs,
        summary: nextSummary,
      });
    } catch (err) {
      if (!hasCached) {
        setError(err instanceof Error ? err.message : 'Unable to fetch labs');
      }
    } finally {
      setLoading(false);
    }
  }, [isDisabled, supabaseConfigured]);

  useEffect(() => {
    void refreshLabs();
  }, [refreshLabs]);

  return { labs, setLabs, summary, loading, error, refreshLabs };
}
