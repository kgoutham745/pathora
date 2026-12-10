import { describe, expect, it } from 'vitest';
import { LabReport } from '@/types/pathology';
import {
  buildReportSavePayload,
  canPrintOrDownloadReport,
  hasReportContentChanges,
} from './report-lifecycle';

function makeReport(overrides: Partial<LabReport> = {}): LabReport {
  const now = '2026-12-10T06:00:00.000Z';
  return {
    id: 'report-original-1',
    labId: 'lab-1',
    reportNumber: 'PATH-20261210-1001',
    verificationToken: 'token-original-1',
    patientName: 'Ananya Rao',
    patientAge: 29,
    ageUnit: 'years',
    patientSex: 'female',
    patientPhone: '9876543210',
    referredBy: 'Dr. Mehta',
    sampleCollectedAt: now,
    reportedAt: now,
    status: 'draft',
    useLetterhead: true,
    items: [
      {
        id: 'item-1',
        templateId: 'master-cbc',
        testName: 'Complete Blood Count',
        testCode: 'CBC',
        department: 'Hematology',
        sampleType: 'EDTA Blood',
        parameters: [],
        values: { hb: '13.2' },
        notes: 'Normal study',
        sortOrder: 1,
      },
    ],
    createdBy: 'user-1',
    verifiedBy: null,
    verifiedByName: '',
    verifiedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('report lifecycle: verified immutability and export rules', () => {
  it('blocks printing and PDF download until report is saved, verified, and clean', () => {
    const unsaved = makeReport({ status: 'draft' });
    expect(canPrintOrDownloadReport(unsaved, null)).toBe(false);

    const savedEntered = makeReport({ status: 'entered' });
    expect(canPrintOrDownloadReport(savedEntered, savedEntered)).toBe(false);

    const savedVerified = makeReport({ status: 'verified' });
    expect(canPrintOrDownloadReport(savedVerified, savedVerified)).toBe(true);

    const modifiedVerified = {
      ...savedVerified,
      patientName: 'Ananya Rao Updated',
    };
    expect(hasReportContentChanges(modifiedVerified, savedVerified)).toBe(true);
    expect(canPrintOrDownloadReport(modifiedVerified, savedVerified)).toBe(false);
  });

  it('forks a new separate document when saving changes to a verified report', () => {
    const persisted = makeReport({
      status: 'verified',
      verifiedBy: 'path-1',
      verifiedByName: 'Dr. Ravi',
      verifiedAt: '2026-12-10T06:10:00.000Z',
    });
    const edited = {
      ...persisted,
      items: [
        {
          ...persisted.items[0],
          values: { hb: '11.4' },
        },
      ],
    };

    const { payload, forkedFromVerified } = buildReportSavePayload({
      current: edited,
      persisted,
      verify: false,
      labId: 'lab-1',
      reportPrefix: 'PATH',
      actorId: 'tech-2',
      actorName: 'Tech User',
      nowIso: '2026-12-10T07:00:00.000Z',
    });

    expect(forkedFromVerified).toBe(true);
    expect(payload.id).not.toBe(persisted.id);
    expect(payload.reportNumber).not.toBe(persisted.reportNumber);
    expect(payload.verificationToken).not.toBe(persisted.verificationToken);
    expect(payload.items[0].id).not.toBe(persisted.items[0].id);
    expect(payload.items[0].values.hb).toBe('11.4');
    expect(payload.status).toBe('entered');
    expect(payload.verifiedBy).toBeNull();
    expect(payload.verifiedAt).toBeNull();
    // Original persisted object must stay intact
    expect(persisted.items[0].values.hb).toBe('13.2');
    expect(persisted.status).toBe('verified');
  });

  it('creates and verifies a new separate document when verify=true on a modified verified report', () => {
    const persisted = makeReport({ status: 'verified' });
    const edited = { ...persisted, referredBy: 'Dr. Nair' };

    const { payload, forkedFromVerified } = buildReportSavePayload({
      current: edited,
      persisted,
      verify: true,
      labId: 'lab-1',
      reportPrefix: 'PATH',
      actorId: 'path-1',
      actorName: 'Dr. Ravi',
      nowIso: '2026-12-10T07:30:00.000Z',
    });

    expect(forkedFromVerified).toBe(true);
    expect(payload.id).not.toBe(persisted.id);
    expect(payload.status).toBe('verified');
    expect(payload.verifiedBy).toBe('path-1');
    expect(payload.verifiedByName).toBe('Dr. Ravi');
    expect(payload.verifiedAt).toBe('2026-12-10T07:30:00.000Z');
  });

  it('tracks edits to height, weight, registration date, and collection date', () => {
    const persisted = makeReport({
      status: 'verified',
      patientHeight: '170 cm',
      patientWeight: '68 kg',
      registeredAt: '2026-12-10T06:00:00.000Z',
    });

    expect(hasReportContentChanges({ ...persisted }, persisted)).toBe(false);
    expect(
      hasReportContentChanges(
        { ...persisted, patientHeight: '172 cm' },
        persisted
      )
    ).toBe(true);
    expect(
      hasReportContentChanges(
        { ...persisted, patientWeight: '70 kg' },
        persisted
      )
    ).toBe(true);
    expect(
      hasReportContentChanges(
        { ...persisted, registeredAt: '2026-12-09T10:00:00.000Z' },
        persisted
      )
    ).toBe(true);
    expect(
      hasReportContentChanges(
        { ...persisted, sampleCollectedAt: '2026-12-09T09:30:00.000Z' },
        persisted
      )
    ).toBe(true);
  });
});
