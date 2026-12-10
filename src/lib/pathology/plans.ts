import { SubscriptionPlan } from '@/types/pathology';

export interface PlanTierSpec {
  label: string;
  durationMonths: number;
  durationLabel: string;
  defaultMaxUsers: number;
  defaultMonthlyReportLimit: number;
}

export const PLAN_TIER_CONFIG: Record<SubscriptionPlan, PlanTierSpec> = {
  trial: {
    label: 'Trial',
    durationMonths: 1,
    durationLabel: '1 Month',
    defaultMaxUsers: 3,
    defaultMonthlyReportLimit: 100,
  },
  basic: {
    label: 'Basic',
    durationMonths: 3,
    durationLabel: '3 Months',
    defaultMaxUsers: 5,
    defaultMonthlyReportLimit: 500,
  },
  pro: {
    label: 'Pro',
    durationMonths: 6,
    durationLabel: '6 Months',
    defaultMaxUsers: 15,
    defaultMonthlyReportLimit: 2500,
  },
  enterprise: {
    label: 'Enterprise',
    durationMonths: 12,
    durationLabel: '1 Year',
    defaultMaxUsers: 50,
    defaultMonthlyReportLimit: 25000,
  },
};

/** Computes expiry ISO timestamp by adding calendar months for the chosen plan tier. */
export function computePlanExpiryIso(
  plan: SubscriptionPlan,
  fromDate: Date = new Date()
): string {
  const { durationMonths } = PLAN_TIER_CONFIG[plan];
  const targetYear = fromDate.getFullYear();
  const targetMonthIndex = fromDate.getMonth() + durationMonths;
  const originalDay = fromDate.getDate();

  // First day of target month, then clamp day so Jan 31 + 1 mo stays in Feb
  const anchor = new Date(
    targetYear,
    targetMonthIndex,
    1,
    fromDate.getHours(),
    fromDate.getMinutes(),
    fromDate.getSeconds(),
    fromDate.getMilliseconds()
  );
  const lastDayOfTargetMonth = new Date(
    anchor.getFullYear(),
    anchor.getMonth() + 1,
    0
  ).getDate();
  anchor.setDate(Math.min(originalDay, lastDayOfTargetMonth));
  return anchor.toISOString();
}

export interface MonthlyReportSummary {
  totalCount: number;
  thisMonthCount: number;
  lastMonthCount: number;
  deltaCount: number;
  deltaPercent: number | null;
}

export function summarizeMonthlyReportCounts(
  isoDates: Array<string | null | undefined>,
  now: Date = new Date()
): MonthlyReportSummary {
  const curYear = now.getFullYear();
  const curMonth = now.getMonth();
  const prevYear = curMonth === 0 ? curYear - 1 : curYear;
  const prevMonth = curMonth === 0 ? 11 : curMonth - 1;

  let thisMonthCount = 0;
  let lastMonthCount = 0;

  for (const iso of isoDates) {
    if (!iso) continue;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) continue;
    const y = d.getFullYear();
    const m = d.getMonth();
    if (y === curYear && m === curMonth) {
      thisMonthCount++;
    } else if (y === prevYear && m === prevMonth) {
      lastMonthCount++;
    }
  }

  const deltaCount = thisMonthCount - lastMonthCount;
  const deltaPercent =
    lastMonthCount > 0
      ? Math.round((deltaCount / lastMonthCount) * 100)
      : null;

  return {
    totalCount: isoDates.length,
    thisMonthCount,
    lastMonthCount,
    deltaCount,
    deltaPercent,
  };
}
