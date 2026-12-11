import { MASTER_TEST_TEMPLATES } from '@/data/master-tests';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import {
  mapLabRow,
  mapReportRow,
  mapTemplateRow,
} from '@/lib/supabase/mappers';
import {
  LabRecord,
  LabReport,
  TestTemplate,
  UserProfile,
} from '@/types/pathology';
import { getOfflineDB, OutboxMutation } from './db';
import { updateCachedOfflineAccountContext } from './offline-auth';

export async function cacheImageAssetAsDataUrl(url: string): Promise<string> {
  if (!url) return '';
  if (url.startsWith('data:')) return url;

  const db = getOfflineDB();
  const existing = await db.assets.get(url);
  if (existing?.dataUrl) {
    return existing.dataUrl;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return '';
  }

  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
    if (dataUrl) {
      await db.assets.put({
        url,
        dataUrl,
        updatedAt: new Date().toISOString(),
      });
      return dataUrl;
    }
  } catch {
    // Fallback to raw URL when offline or CORS blocks fetch
  }
  return url;
}

export async function getCachedLabContext(): Promise<{
  profile: UserProfile;
  lab: LabRecord | null;
} | null> {
  const db = getOfflineDB();
  const row = await db.labContext.get('current');
  if (!row) return null;
  return { profile: row.profile, lab: row.lab };
}

export async function saveCachedLabContext(
  profile: UserProfile,
  lab: LabRecord | null
): Promise<void> {
  const db = getOfflineDB();
  await db.labContext.put({
    key: 'current',
    profile,
    lab,
    updatedAt: new Date().toISOString(),
  });
  await updateCachedOfflineAccountContext(profile, lab);

  if (lab) {
    const urls = [
      lab.logoUrl,
      lab.settings.technicianSignatureUrl,
      lab.settings.pathologistSignatureUrl,
    ].filter(Boolean);
    await Promise.all(urls.map((u) => cacheImageAssetAsDataUrl(u)));
  }
}

export async function readLocalTestTemplates(
  labId: string | null
): Promise<TestTemplate[]> {
  const db = getOfflineDB();
  const cached = await db.testTemplates.toArray();
  if (cached.length > 0) {
    return mergeTemplates(MASTER_TEST_TEMPLATES, cached, labId);
  }
  await db.testTemplates.bulkPut(MASTER_TEST_TEMPLATES);
  return MASTER_TEST_TEMPLATES;
}

export async function syncRemoteTestTemplates(
  labId: string | null
): Promise<TestTemplate[] | null> {
  if (
    !isSupabaseConfigured() ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return null;
  }
  try {
    const db = getOfflineDB();
    const supabase = createClient();
    const { data, error } = await supabase
      .from('test_templates')
      .select('*')
      .eq('is_active', true)
      .order('department', { ascending: true })
      .order('name', { ascending: true });

    if (!error && data && data.length > 0) {
      const mapped = data.map((r) => mapTemplateRow(r as Record<string, unknown>));
      const merged = mergeTemplates(MASTER_TEST_TEMPLATES, mapped, labId);
      await db.testTemplates.bulkPut(merged);
      return merged;
    }
  } catch {
    // Keep cached templates
  }
  return null;
}

export async function loadTestTemplates(labId: string | null): Promise<TestTemplate[]> {
  const remote = await syncRemoteTestTemplates(labId);
  if (remote) return remote;
  return readLocalTestTemplates(labId);
}

export function mergeTemplates(
  master: TestTemplate[],
  dbRows: TestTemplate[],
  labId: string | null
): TestTemplate[] {
  const byId = new Map<string, TestTemplate>();
  const overriddenMasterIds = new Set<string>();

  for (const m of master) {
    byId.set(m.id, m);
  }
  for (const row of dbRows) {
    if (row.labId === null) {
      byId.set(row.id, row);
    }
  }
  for (const row of dbRows) {
    if (labId && row.labId === labId) {
      if (row.sourceMasterId) {
        overriddenMasterIds.add(row.sourceMasterId);
      }
      byId.set(row.id, row);
    }
  }

  return Array.from(byId.values())
    .filter((t) => t.isActive && !overriddenMasterIds.has(t.id))
    .sort((a, b) =>
      a.department === b.department
        ? a.name.localeCompare(b.name)
        : a.department.localeCompare(b.department)
    );
}

export async function saveTemplateOfflineFirst(
  template: TestTemplate
): Promise<TestTemplate> {
  const db = getOfflineDB();
  const withTimestamp: TestTemplate = {
    ...template,
    updatedAt: new Date().toISOString(),
  };
  await db.testTemplates.put(withTimestamp);
  await enqueueOutbox({
    entityId: withTimestamp.id,
    type: 'UPSERT_TEMPLATE',
    payload: withTimestamp,
  });
  if (
    isSupabaseConfigured() &&
    (typeof navigator === 'undefined' || navigator.onLine)
  ) {
    await Promise.race([
      trySyncOutbox().catch(() => null),
      new Promise((resolve) => setTimeout(resolve, 3500)),
    ]);
  }
  return withTimestamp;
}

export async function readLocalLabReports(labId: string): Promise<LabReport[]> {
  const db = getOfflineDB();
  const localReports = await db.reports
    .where('labId')
    .equals(labId)
    .toArray();
  return localReports.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function syncRemoteLabReports(
  labId: string
): Promise<LabReport[] | null> {
  if (
    !isSupabaseConfigured() ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return null;
  }

  try {
    const db = getOfflineDB();
    const localReports = await db.reports
      .where('labId')
      .equals(labId)
      .toArray();

    const supabase = createClient();
    const { data, error } = await supabase
      .from('reports')
      .select('*')
      .eq('lab_id', labId)
      .order('created_at', { ascending: false })
      .limit(300);

    if (!error && data) {
      const remote = data.map((r) => mapReportRow(r as Record<string, unknown>));
      const pendingIds = new Set(
        localReports
          .filter((r) => r.syncState === 'pending')
          .map((r) => r.id)
      );
      const toStore = remote.filter((r) => !pendingIds.has(r.id));
      if (toStore.length > 0) {
        await db.reports.bulkPut(toStore);
      }
      return readLocalLabReports(labId);
    }
  } catch {
    // Offline fallback handled cleanly
  }
  return null;
}

export async function loadLabReports(labId: string): Promise<LabReport[]> {
  const remote = await syncRemoteLabReports(labId);
  if (remote) return remote;
  return readLocalLabReports(labId);
}

export async function getReportByIdOfflineFirst(
  reportId: string
): Promise<LabReport | null> {
  const db = getOfflineDB();
  const local = await db.reports.get(reportId);
  if (local) return local;

  if (
    isSupabaseConfigured() &&
    typeof navigator !== 'undefined' &&
    navigator.onLine
  ) {
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('reports')
        .select('*')
        .eq('id', reportId)
        .single();
      if (data) {
        const mapped = mapReportRow(data as Record<string, unknown>);
        await db.reports.put(mapped);
        return mapped;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export async function saveReportOfflineFirst(
  report: LabReport
): Promise<LabReport> {
  const db = getOfflineDB();
  const existing = await db.reports.get(report.id);
  if (existing?.status === 'verified') {
    throw new Error(
      'Verified reports are locked and cannot be modified. Save changes as a new report.'
    );
  }

  const nextReport: LabReport = {
    ...report,
    updatedAt: new Date().toISOString(),
    syncState: 'pending',
  };

  await db.reports.put(nextReport);
  await enqueueOutbox({
    entityId: nextReport.id,
    type: 'UPSERT_REPORT',
    payload: nextReport,
  });

  if (
    isSupabaseConfigured() &&
    (typeof navigator === 'undefined' || navigator.onLine)
  ) {
    await Promise.race([
      trySyncOutbox().catch(() => null),
      new Promise((resolve) => setTimeout(resolve, 3500)),
    ]);
    const refreshed = await db.reports.get(nextReport.id);
    return refreshed ?? nextReport;
  }

  return nextReport;
}

export async function saveLabSettingsOfflineFirst(
  lab: LabRecord
): Promise<LabRecord> {
  const db = getOfflineDB();
  const ctx = await db.labContext.get('current');
  if (ctx) {
    await db.labContext.put({
      ...ctx,
      lab,
      updatedAt: new Date().toISOString(),
    });
  }

  await enqueueOutbox({
    entityId: lab.id,
    type: 'UPDATE_LAB_SETTINGS',
    payload: lab,
  });

  if (
    isSupabaseConfigured() &&
    (typeof navigator === 'undefined' || navigator.onLine)
  ) {
    await Promise.race([
      trySyncOutbox().catch(() => null),
      new Promise((resolve) => setTimeout(resolve, 3500)),
    ]);
  }
  return lab;
}

export async function enqueueOutbox(
  mutation: Omit<OutboxMutation, 'id' | 'createdAt' | 'attempts'>
): Promise<void> {
  const db = getOfflineDB();
  // Deduplicate pending mutations for the same entity & type
  const existing = await db.outbox
    .where('entityId')
    .equals(mutation.entityId)
    .and((m) => m.type === mutation.type)
    .toArray();

  if (existing.length > 0 && existing[0].id !== undefined) {
    await db.outbox.update(existing[0].id, {
      payload: mutation.payload,
      createdAt: new Date().toISOString(),
    });
    return;
  }

  await db.outbox.add({
    ...mutation,
    createdAt: new Date().toISOString(),
    attempts: 0,
  });
}

export async function getPendingOutboxCount(): Promise<number> {
  const db = getOfflineDB();
  return db.outbox.count();
}

export async function trySyncOutbox(): Promise<{
  synced: number;
  failed: number;
  remaining: number;
}> {
  const db = getOfflineDB();
  const items = await db.outbox.orderBy('createdAt').toArray();

  if (
    !isSupabaseConfigured() ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return { synced: 0, failed: 0, remaining: items.length };
  }

  const supabase = createClient();
  let synced = 0;
  let failed = 0;

  for (const item of items) {
    try {
      if (item.type === 'UPSERT_REPORT') {
        const r = item.payload as LabReport;
        const { error } = await Promise.race([
          Promise.resolve(
            supabase.from('reports').upsert({
              id: r.id,
              lab_id: r.labId,
              report_number: r.reportNumber,
              verification_token: r.verificationToken,
              patient_name: r.patientName,
              patient_age: r.patientAge,
              age_unit: r.ageUnit,
              patient_sex: r.patientSex,
              patient_height: r.patientHeight ?? '',
              patient_weight: r.patientWeight ?? '',
              patient_phone: r.patientPhone,
              referred_by: r.referredBy,
              registered_at: r.registeredAt || r.createdAt,
              sample_collected_at: r.sampleCollectedAt,
              reported_at: r.reportedAt,
              status: r.status,
              use_letterhead: r.useLetterhead,
              items_json: r.items,
              created_by: r.createdBy ?? null,
              verified_by: r.verifiedBy ?? null,
              verified_by_name: r.verifiedByName ?? '',
              verified_at: r.verifiedAt ?? null,
            })
          ),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Sync timeout')), 5000)
          ),
        ]);
        if (error) throw error;
        await db.reports.update(r.id, { syncState: 'synced' });
      } else if (item.type === 'UPDATE_LAB_SETTINGS') {
        const l = item.payload as LabRecord;
        const { error } = await Promise.race([
          Promise.resolve(
            supabase
              .from('labs')
              .update({
                name: l.name,
                tagline: l.tagline,
                address: l.address,
                phone: l.phone,
                email: l.email,
                registration_no: l.registrationNo,
                logo_url: l.logoUrl,
                settings_json: l.settings,
                template_config_json: l.templateConfig,
              })
              .eq('id', l.id)
          ),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Sync timeout')), 5000)
          ),
        ]);
        if (error) throw error;
      } else if (item.type === 'UPSERT_TEMPLATE') {
        const t = item.payload as TestTemplate;
        const { error } = await Promise.race([
          Promise.resolve(
            supabase.from('test_templates').upsert({
              id: t.id,
              lab_id: t.labId,
              source_master_id: t.sourceMasterId ?? null,
              department: t.department,
              name: t.name,
              code: t.code,
              sample_type: t.sampleType,
              method: t.method ?? '',
              price: t.price,
              notes_template: t.notesTemplate ?? '',
              parameters_json: t.parameters,
              is_active: t.isActive,
            })
          ),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Sync timeout')), 5000)
          ),
        ]);
        if (error) throw error;
      }

      if (item.id !== undefined) {
        await db.outbox.delete(item.id);
      }
      synced++;
    } catch (err) {
      failed++;
      if (item.id !== undefined) {
        await db.outbox.update(item.id, {
          attempts: item.attempts + 1,
          lastError: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }
  }

  const remaining = await db.outbox.count();
  return { synced, failed, remaining };
}

export async function refreshLabContextFromSupabase(): Promise<{
  profile: UserProfile;
  lab: LabRecord | null;
} | null> {
  if (!isSupabaseConfigured()) return getCachedLabContext();
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getCachedLabContext();
  }

  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: profileRow } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (!profileRow) return null;

    const profile: UserProfile = {
      id: String(profileRow.id),
      labId: (profileRow.lab_id as string | null) ?? null,
      role: profileRow.role,
      fullName: String(profileRow.full_name ?? ''),
      email: String(profileRow.email ?? ''),
      qualification: String(profileRow.qualification ?? ''),
      signatureUrl: String(profileRow.signature_url ?? ''),
      isActive: Boolean(profileRow.is_active ?? true),
      isRootAdmin: Boolean(profileRow.is_root_admin ?? false),
      canManageSettings: Boolean(profileRow.can_manage_settings ?? false),
      canEditCatalog: Boolean(profileRow.can_edit_catalog ?? false),
    };

    let lab: LabRecord | null = null;
    if (profile.labId) {
      const { data: labRow } = await supabase
        .from('labs')
        .select('*')
        .eq('id', profile.labId)
        .single();
      if (labRow) {
        lab = mapLabRow(labRow as Record<string, unknown>);
      }
    }

    await saveCachedLabContext(profile, lab);
    return { profile, lab };
  } catch {
    return getCachedLabContext();
  }
}
