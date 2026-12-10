import { LabReport } from '@/types/pathology';

export interface TopTestStat {
  testCode: string;
  testName: string;
  count: number;
}

export interface DepartmentStat {
  department: string;
  count: number;
}

export interface DashboardMetrics {
  todayCount: number;
  todayVerifiedCount: number;
  thisMonthCount: number;
  thisMonthVerifiedCount: number;
  thisMonthLabel: string;
  lastMonthCount: number;
  lastMonthVerifiedCount: number;
  lastMonthLabel: string;
  monthDeltaCount: number;
  monthDeltaPercent: number | null;
  pendingCount: number;
  draftCount: number;
  enteredCount: number;
  verifiedCount: number;
  totalCount: number;
  verificationRatePercent: number;
  totalTestPanels: number;
  thisMonthTestPanels: number;
  avgTurnaroundMinutes: number | null;
  topTests: TopTestStat[];
  departmentStats: DepartmentStat[];
}

function getPrevMonth(year: number, month: number): { year: number; month: number } {
  if (month === 0) return { year: year - 1, month: 11 };
  return { year, month: month - 1 };
}

function formatMonthLabel(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleString('en-US', {
    month: 'short',
    year: 'numeric',
  });
}

/** Computes calendar-aware monthly, verification, test-panel, and turnaround metrics for a lab dashboard. */
export function computeDashboardMetrics(
  reports: LabReport[],
  now: Date = new Date()
): DashboardMetrics {
  const todayYear = now.getFullYear();
  const todayMonth = now.getMonth();
  const todayDate = now.getDate();
  const prev = getPrevMonth(todayYear, todayMonth);

  let todayCount = 0;
  let todayVerifiedCount = 0;
  let thisMonthCount = 0;
  let thisMonthVerifiedCount = 0;
  let lastMonthCount = 0;
  let lastMonthVerifiedCount = 0;
  let draftCount = 0;
  let enteredCount = 0;
  let verifiedCount = 0;
  let totalTestPanels = 0;
  let thisMonthTestPanels = 0;
  let turnaroundSumMins = 0;
  let turnaroundSamples = 0;

  const testCounts = new Map<string, TopTestStat>();
  const deptCounts = new Map<string, number>();

  for (const r of reports) {
    const dt = new Date(r.registeredAt || r.createdAt);
    const validDt = !Number.isNaN(dt.getTime());
    const y = validDt ? dt.getFullYear() : -1;
    const m = validDt ? dt.getMonth() : -1;
    const d = validDt ? dt.getDate() : -1;

    const isVerified = r.status === 'verified';
    if (isVerified) verifiedCount++;
    else if (r.status === 'entered') enteredCount++;
    else draftCount++;

    const panelCount = r.items.length;
    totalTestPanels += panelCount;

    if (y === todayYear && m === todayMonth && d === todayDate) {
      todayCount++;
      if (isVerified) todayVerifiedCount++;
    }

    if (y === todayYear && m === todayMonth) {
      thisMonthCount++;
      if (isVerified) thisMonthVerifiedCount++;
      thisMonthTestPanels += panelCount;
    } else if (y === prev.year && m === prev.month) {
      lastMonthCount++;
      if (isVerified) lastMonthVerifiedCount++;
    }

    if (isVerified && r.verifiedAt && r.sampleCollectedAt) {
      const startMs = new Date(r.sampleCollectedAt).getTime();
      const endMs = new Date(r.verifiedAt).getTime();
      if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
        turnaroundSumMins += (endMs - startMs) / 60000;
        turnaroundSamples++;
      }
    }

    for (const item of r.items) {
      const key = item.testCode || item.testName;
      const existing = testCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        testCounts.set(key, {
          testCode: item.testCode || 'TEST',
          testName: item.testName,
          count: 1,
        });
      }
      const dept = item.department || 'General';
      deptCounts.set(dept, (deptCounts.get(dept) ?? 0) + 1);
    }
  }

  const totalCount = reports.length;
  const pendingCount = draftCount + enteredCount;
  const verificationRatePercent =
    totalCount > 0 ? Math.round((verifiedCount / totalCount) * 100) : 0;
  const monthDeltaCount = thisMonthCount - lastMonthCount;
  const monthDeltaPercent =
    lastMonthCount > 0
      ? Math.round(((thisMonthCount - lastMonthCount) / lastMonthCount) * 100)
      : null;

  const avgTurnaroundMinutes =
    turnaroundSamples > 0
      ? Math.round(turnaroundSumMins / turnaroundSamples)
      : null;

  const topTests = Array.from(testCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const departmentStats = Array.from(deptCounts.entries())
    .map(([department, count]) => ({ department, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return {
    todayCount,
    todayVerifiedCount,
    thisMonthCount,
    thisMonthVerifiedCount,
    thisMonthLabel: formatMonthLabel(todayYear, todayMonth),
    lastMonthCount,
    lastMonthVerifiedCount,
    lastMonthLabel: formatMonthLabel(prev.year, prev.month),
    monthDeltaCount,
    monthDeltaPercent,
    pendingCount,
    draftCount,
    enteredCount,
    verifiedCount,
    totalCount,
    verificationRatePercent,
    totalTestPanels,
    thisMonthTestPanels,
    avgTurnaroundMinutes,
    topTests,
    departmentStats,
  };
}
