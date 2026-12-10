import { describe, expect, it } from 'vitest';
import { LabReport } from '@/types/pathology';
import { computeDashboardMetrics } from './dashboard-metrics';

function makeRep(
  id: string,
  isoDate: string,
  status: LabReport['status'] = 'verified',
  codes: string[] = ['CBC']
): LabReport {
  return {
    id,
    labId: 'lab-1',
    reportNumber: `PATH-${id}`,
    verificationToken: `tok-${id}`,
    patientName: 'Patient',
    patientAge: 30,
    ageUnit: 'years',
    patientSex: 'male',
    patientPhone: '',
    referredBy: 'Self',
    registeredAt: isoDate,
    sampleCollectedAt: isoDate,
    reportedAt: isoDate,
    status,
    useLetterhead: true,
    items: codes.map((c, idx) => ({
      id: `${id}-${idx}`,
      templateId: `tpl-${c}`,
      testName: c === 'CBC' ? 'Complete Blood Count' : 'Lipid Profile',
      testCode: c,
      department: c === 'CBC' ? 'Hematology' : 'Biochemistry',
      sampleType: 'Blood',
      parameters: [],
      values: {},
      notes: '',
      sortOrder: idx + 1,
    })),
    createdAt: isoDate,
    updatedAt: isoDate,
  };
}

describe('computeDashboardMetrics', () => {
  it('computes this month, last month, and year-boundary rollovers accurately', () => {
    const now = new Date(2027, 0, 15, 12, 0, 0); // Jan 15, 2027
    const reports: LabReport[] = [
      makeRep('1', new Date(2027, 0, 15, 9, 0, 0).toISOString(), 'verified', ['CBC', 'LIPID']),
      makeRep('2', new Date(2027, 0, 10, 11, 0, 0).toISOString(), 'entered', ['CBC']),
      makeRep('3', new Date(2027, 0, 2, 10, 0, 0).toISOString(), 'draft', ['CBC']),
      makeRep('4', new Date(2026, 11, 20, 14, 0, 0).toISOString(), 'verified', ['LIPID']),
      makeRep('5', new Date(2026, 11, 5, 10, 0, 0).toISOString(), 'verified', ['CBC']),
    ];

    const metrics = computeDashboardMetrics(reports, now);

    expect(metrics.todayCount).toBe(1);
    expect(metrics.todayVerifiedCount).toBe(1);
    expect(metrics.thisMonthCount).toBe(3);
    expect(metrics.thisMonthVerifiedCount).toBe(1);
    expect(metrics.lastMonthCount).toBe(2);
    expect(metrics.lastMonthVerifiedCount).toBe(2);
    expect(metrics.monthDeltaCount).toBe(1);
    expect(metrics.monthDeltaPercent).toBe(50);
    expect(metrics.pendingCount).toBe(2);
    expect(metrics.draftCount).toBe(1);
    expect(metrics.enteredCount).toBe(1);
    expect(metrics.verifiedCount).toBe(3);
    expect(metrics.verificationRatePercent).toBe(60);
    expect(metrics.totalTestPanels).toBe(6);
    expect(metrics.thisMonthTestPanels).toBe(4);
    expect(metrics.topTests[0].testCode).toBe('CBC');
    expect(metrics.topTests[0].count).toBe(4);
  });
});
