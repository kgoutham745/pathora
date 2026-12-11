'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  LabRecord,
  LabReport,
  TestTemplate,
  UserProfile,
} from '@/types/pathology';
import {
  getCachedLabContext,
  getPendingOutboxCount,
  readLocalLabReports,
  readLocalTestTemplates,
  refreshLabContextFromSupabase,
  saveCachedLabContext,
  syncRemoteLabReports,
  syncRemoteTestTemplates,
  trySyncOutbox,
} from '@/lib/offline/sync';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { clearDemoSession } from '@/lib/demo/sandbox';
import { getOfflineDB } from '@/lib/offline/db';
import { clearMemoryCache } from '@/lib/cache/memory-cache';

interface AppContextValue {
  profile: UserProfile | null;
  lab: LabRecord | null;
  reports: LabReport[];
  templates: TestTemplate[];
  workspaceReady: boolean;
  loading: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  supabaseConfigured: boolean;
  refreshContext: () => Promise<void>;
  refreshWorkspaceSilently: (targetLabId?: string | null) => Promise<void>;
  upsertReportLocal: (report: LabReport) => void;
  upsertTemplateLocal: (template: TestTemplate) => void;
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
  const [reports, setReports] = useState<LabReport[]>([]);
  const [templates, setTemplates] = useState<TestTemplate[]>([]);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const supabaseConfigured = isSupabaseConfigured();

  const loadedLabIdRef = useRef<string | null>(null);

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

  const refreshWorkspaceSilently = useCallback(
    async (targetLabId?: string | null) => {
      const activeLabId = targetLabId ?? lab?.id ?? null;
      try {
        // 1. Read IndexedDB locally first so UI paints immediately
        const [localReports, localTemplates] = await Promise.all([
          activeLabId ? readLocalLabReports(activeLabId) : Promise.resolve([]),
          readLocalTestTemplates(activeLabId),
        ]);
        setReports(localReports);
        setTemplates(localTemplates);
        setWorkspaceReady(true);

        // 2. Silently refresh from Supabase in background without flickers
        if (
          supabaseConfigured &&
          (typeof navigator === 'undefined' || navigator.onLine)
        ) {
          const [remoteReports, remoteTemplates] = await Promise.all([
            activeLabId ? syncRemoteLabReports(activeLabId) : Promise.resolve(null),
            syncRemoteTestTemplates(activeLabId),
          ]);
          if (remoteReports) setReports(remoteReports);
          if (remoteTemplates) setTemplates(remoteTemplates);
        }
      } catch {
        setWorkspaceReady(true);
      }
    },
    [lab?.id, supabaseConfigured]
  );

  const upsertReportLocal = useCallback((saved: LabReport) => {
    setReports((prev) => {
      const idx = prev.findIndex((r) => r.id === saved.id);
      const next =
        idx >= 0
          ? prev.map((r) => (r.id === saved.id ? saved : r))
          : [saved, ...prev];
      return next.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
  }, []);

  const upsertTemplateLocal = useCallback((saved: TestTemplate) => {
    setTemplates((prev) => {
      const filtered = prev.filter(
        (t) => t.id !== saved.id && t.id !== saved.sourceMasterId
      );
      return [...filtered, saved].sort((a, b) =>
        a.department === b.department
          ? a.name.localeCompare(b.name)
          : a.department.localeCompare(b.department)
      );
    });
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
      if (
        typeof navigator === 'undefined' ||
        navigator.onLine
      ) {
        const currentLabId = lab?.id ?? null;
        const [remoteReports, remoteTemplates] = await Promise.all([
          currentLabId ? syncRemoteLabReports(currentLabId) : Promise.resolve(null),
          syncRemoteTestTemplates(currentLabId),
        ]);
        if (remoteReports) setReports(remoteReports);
        if (remoteTemplates) setTemplates(remoteTemplates);
      }
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < 1000) {
        await new Promise((resolve) => setTimeout(resolve, 1000 - elapsed));
      }
      setIsSyncing(false);
    }
  }, [lab?.id, markSyncedNow]);

  const refreshContext = useCallback(async () => {
    let hadCached = false;
    try {
      const cached = await getCachedLabContext();
      if (cached) {
        hadCached = true;
        setProfile(cached.profile);
        setLab(cached.lab);
        setLoading(false);
        const targetLabId = cached.lab?.id ?? null;
        if (loadedLabIdRef.current !== targetLabId) {
          loadedLabIdRef.current = targetLabId;
          void refreshWorkspaceSilently(targetLabId);
        }
      }

      if (supabaseConfigured && typeof navigator !== 'undefined' && navigator.onLine) {
        const fresh = await refreshLabContextFromSupabase();
        if (fresh) {
          setProfile(fresh.profile);
          setLab(fresh.lab);
          const freshLabId = fresh.lab?.id ?? null;
          if (loadedLabIdRef.current !== freshLabId || !hadCached) {
            loadedLabIdRef.current = freshLabId;
            await refreshWorkspaceSilently(freshLabId);
          }
          const remaining = await getPendingOutboxCount();
          if (remaining === 0) {
            markSyncedNow();
          }
        } else if (!cached) {
          setProfile(null);
          setLab(null);
          setReports([]);
          setTemplates([]);
        }
      } else if (!hadCached) {
        setProfile(null);
        setLab(null);
      }
      await refreshPendingCount();
    } finally {
      setLoading(false);
    }
  }, [
    markSyncedNow,
    refreshPendingCount,
    refreshWorkspaceSilently,
    supabaseConfigured,
  ]);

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
    clearMemoryCache();
    loadedLabIdRef.current = null;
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
    setReports([]);
    setTemplates([]);
    setWorkspaceReady(false);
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
  }, [refreshContext, syncNow]);

  return (
    <AppContext.Provider
      value={{
        profile,
        lab,
        reports,
        templates,
        workspaceReady,
        loading,
        isOnline,
        isSyncing,
        pendingSyncCount,
        lastSyncedAt,
        supabaseConfigured,
        refreshContext,
        refreshWorkspaceSilently,
        upsertReportLocal,
        upsertTemplateLocal,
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
