import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getOfflineDB } from './db';
import {
  enqueueOutbox,
  getPendingOutboxCount,
  mergeTemplates,
  saveReportOfflineFirst,
} from './sync';
import { MASTER_TEST_TEMPLATES } from '@/data/master-tests';
import { LabReport } from '@/types/pathology';

describe('offline IndexedDB cache & sync queue', () => {
  beforeEach(async () => {
    const db = getOfflineDB();
    await db.reports.clear();
    await db.outbox.clear();
    await db.testTemplates.clear();
  });

  it('queues and deduplicates outbox mutations per entity & type', async () => {
    await enqueueOutbox({
      entityId: 'rep-1',
      type: 'UPSERT_REPORT',
      payload: { patientName: 'First' },
    });
    await enqueueOutbox({
      entityId: 'rep-1',
      type: 'UPSERT_REPORT',
      payload: { patientName: 'Updated' },
    });

    expect(await getPendingOutboxCount()).toBe(1);
    const all = await getOfflineDB().outbox.toArray();
    expect((all[0].payload as { patientName: string }).patientName).toBe('Updated');
  });

  it('saves a report locally offline and marks it pending', async () => {
    const report: LabReport = {
      id: 'rep-offline-1',
      labId: 'lab-1',
      reportNumber: 'PATH-20261209-1001',
      verificationToken: 'token-1234',
      patientName: 'Aarav Sharma',
      patientAge: 34,
      ageUnit: 'years',
      patientSex: 'male',
      patientPhone: '9876543210',
      referredBy: 'Dr. Verma',
      sampleCollectedAt: new Date().toISOString(),
      reportedAt: new Date().toISOString(),
      status: 'entered',
      useLetterhead: true,
      items: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const saved = await saveReportOfflineFirst(report);
    expect(saved.syncState).toBe('pending');
    expect(await getPendingOutboxCount()).toBe(1);
  });

  it('overrides master template when lab customizes it', () => {
    const cbc = MASTER_TEST_TEMPLATES.find((t) => t.id === 'master-cbc')!;
    const labOverride = {
      ...cbc,
      id: 'lab-cbc-override',
      labId: 'lab-1',
      sourceMasterId: 'master-cbc',
      price: 450,
    };

    const merged = mergeTemplates(MASTER_TEST_TEMPLATES, [labOverride], 'lab-1');
    expect(merged.some((t) => t.id === 'master-cbc')).toBe(false);
    expect(merged.find((t) => t.id === 'lab-cbc-override')?.price).toBe(450);
  });

  it('prevents overwriting an already verified report with the same id', async () => {
    const verifiedReport: LabReport = {
      id: 'rep-verified-1',
      labId: 'lab-1',
      reportNumber: 'PATH-20261210-1009',
      verificationToken: 'token-verified-1',
      patientName: 'Priya Nair',
      patientAge: 28,
      ageUnit: 'years',
      patientSex: 'female',
      patientPhone: '9876543210',
      referredBy: 'Self',
      sampleCollectedAt: new Date().toISOString(),
      reportedAt: new Date().toISOString(),
      status: 'verified',
      useLetterhead: true,
      items: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await saveReportOfflineFirst(verifiedReport);
    await expect(
      saveReportOfflineFirst({
        ...verifiedReport,
        patientName: 'Modified Name',
      })
    ).rejects.toThrow(/verified reports are locked/i);
  });

  it('saves and verifies a draft report cleanly when offline', async () => {
    const originalNav = globalThis.navigator;
    vi.stubGlobal('navigator', { onLine: false });
    try {
      const draft: LabReport = {
        id: 'rep-offline-verify-1',
        labId: 'lab-1',
        reportNumber: 'PATH-20261211-1010',
        verificationToken: 'token-offline-1',
        patientName: 'Meera Iyer',
        patientAge: 41,
        ageUnit: 'years',
        patientSex: 'female',
        patientPhone: '',
        referredBy: 'Self',
        sampleCollectedAt: new Date().toISOString(),
        reportedAt: new Date().toISOString(),
        status: 'draft',
        useLetterhead: true,
        items: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const savedDraft = await saveReportOfflineFirst(draft);
      expect(savedDraft.syncState).toBe('pending');
      expect(savedDraft.status).toBe('draft');

      const verifiedOffline = await saveReportOfflineFirst({
        ...savedDraft,
        status: 'verified',
        verifiedAt: new Date().toISOString(),
        verifiedByName: 'Dr. Test',
      });
      expect(verifiedOffline.status).toBe('verified');
      expect(verifiedOffline.syncState).toBe('pending');
      expect(await getPendingOutboxCount()).toBe(1);
    } finally {
      vi.stubGlobal('navigator', originalNav);
    }
  });
});
