'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { LabRecord, UserProfile } from '@/types/pathology';
import {
  getCachedLabContext,
  getPendingOutboxCount,
  refreshLabContextFromSupabase,
  saveCachedLabContext,
  trySyncOutbox,
} from '@/lib/offline/sync';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { clearDemoSession } from '@/lib/demo/sandbox';
import { getOfflineDB } from '@/lib/offline/db';

interface AppContextValue {
  profile: UserProfile | null;
  lab: LabRecord | null;
  loading: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  supabaseConfigured: boolean;
  refreshContext: () => Promise<void>;
  refreshPendingCount: () => Promise<void>;
  setLabLocal: (lab: LabRecord) => Promise<void>;
  syncNow: () => Promise<void>;
  signOut: () => Promise<void>;
}

const LAST_SYNCED_STORAGE_KEY = 'pathora_last_synced_at';

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [lab, setLab] = useState<LabRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const supabaseConfigured = isSupabaseConfigured();

  const markSyncedNow = useCallback(() => {
    const iso = new Date().toISOString();
    setLastSyncedAt(iso);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(LAST_SYNCED_STORAGE_KEY, iso);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refreshPendingCount = useCallback(async () => {
    try {
      const count = await getPendingOutboxCount();
      setPendingSyncCount(count);
    } catch {
      // Ignore SSR/non-browser
    }
  }, []);

  const syncNow = useCallback(async () => {
    setIsSyncing(true);
    const startedAt = Date.now();
    try {
      const result = await trySyncOutbox();
      setPendingSyncCount(result.remaining);
      if (
        result.remaining === 0 &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        markSyncedNow();
      }
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < 1000) {
        await new Promise((resolve) => setTimeout(resolve, 1000 - elapsed));
      }
      setIsSyncing(false);
    }
  }, [markSyncedNow]);

  const refreshContext = useCallback(async () => {
    setLoading(true);
    try {
      const cached = await getCachedLabContext();
      if (cached) {
        setProfile(cached.profile);
        setLab(cached.lab);
      }

      if (supabaseConfigured && typeof navigator !== 'undefined' && navigator.onLine) {
        const fresh = await refreshLabContextFromSupabase();
        if (fresh) {
          setProfile(fresh.profile);
          setLab(fresh.lab);
          const remaining = await getPendingOutboxCount();
          if (remaining === 0) {
            markSyncedNow();
          }
        } else if (!cached) {
          setProfile(null);
          setLab(null);
        }
      }
      await refreshPendingCount();
    } finally {
      setLoading(false);
    }
  }, [markSyncedNow, refreshPendingCount, supabaseConfigured]);

  const setLabLocal = useCallback(
    async (nextLab: LabRecord) => {
      setLab(nextLab);
      if (profile) {
        await saveCachedLabContext(profile, nextLab);
      }
    },
    [profile]
  );

  const signOut = useCallback(async () => {
    await clearDemoSession();
    const db = getOfflineDB();
    await db.labContext.clear();
    if (supabaseConfigured) {
      try {
        const supabase = createClient();
        await Promise.race([
          supabase.auth.signOut({ scope: 'local' }),
          new Promise((resolve) => setTimeout(resolve, 1500)),
        ]);
      } catch {
        // Offline signout still clears local session cleanly
      }
    }
    setProfile(null);
    setLab(null);
  }, [supabaseConfigured]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsOnline(navigator.onLine);
    try {
      const storedSync = localStorage.getItem(LAST_SYNCED_STORAGE_KEY);
      if (storedSync) setLastSyncedAt(storedSync);
    } catch {
      // Ignore storage errors
    }
    void refreshContext();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const handleOnline = () => {
      setIsOnline(true);
      void syncNow().then(() => refreshContext());
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const interval = window.setInterval(() => {
      void getPendingOutboxCount().then((count) => {
        setPendingSyncCount(count);
        if (navigator.onLine && count > 0) {
          void syncNow();
        }
      });
    }, 20000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(interval);
    };
  }, [refreshContext, refreshPendingCount, syncNow]);

  return (
    <AppContext.Provider
      value={{
        profile,
        lab,
        loading,
        isOnline,
        isSyncing,
        pendingSyncCount,
        lastSyncedAt,
        supabaseConfigured,
        refreshContext,
        refreshPendingCount,
        setLabLocal,
        syncNow,
        signOut,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider');
  }
  return ctx;
}
