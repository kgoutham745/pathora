import { describe, expect, it } from 'vitest';
import {
  PLAN_TIER_CONFIG,
  computePlanExpiryIso,
  summarizeMonthlyReportCounts,
} from './plans';

describe('plan tiers, expiry durations, and monthly summary metrics', () => {
  it('defines exact durations and default report/user limits per plan tier', () => {
    expect(PLAN_TIER_CONFIG.trial.durationMonths).toBe(1);
    expect(PLAN_TIER_CONFIG.basic.durationMonths).toBe(3);
    expect(PLAN_TIER_CONFIG.pro.durationMonths).toBe(6);
    expect(PLAN_TIER_CONFIG.enterprise.durationMonths).toBe(12);

    expect(PLAN_TIER_CONFIG.trial.defaultMonthlyReportLimit).toBeGreaterThan(0);
    expect(PLAN_TIER_CONFIG.trial.defaultMaxUsers).toBeGreaterThan(0);
    expect(PLAN_TIER_CONFIG.enterprise.defaultMonthlyReportLimit).toBeGreaterThan(
      PLAN_TIER_CONFIG.pro.defaultMonthlyReportLimit
    );
  });

  it('computes calendar expiry dates accurately including month-end clamping', () => {
    const base = new Date(2026, 0, 31, 10, 0, 0); // Jan 31, 2026
    const trialExp = new Date(computePlanExpiryIso('trial', base));
    expect(trialExp.getFullYear()).toBe(2026);
    expect(trialExp.getMonth()).toBe(1); // Feb
    expect(trialExp.getDate()).toBe(28);

    const basicExp = new Date(computePlanExpiryIso('basic', base));
    expect(basicExp.getMonth()).toBe(3); // Apr
    expect(basicExp.getDate()).toBe(30);

    const proExp = new Date(computePlanExpiryIso('pro', base));
    expect(proExp.getMonth()).toBe(6); // Jul
    expect(proExp.getDate()).toBe(31);

    const entExp = new Date(computePlanExpiryIso('enterprise', base));
    expect(entExp.getFullYear()).toBe(2027);
    expect(entExp.getMonth()).toBe(0); // Jan 2027
    expect(entExp.getDate()).toBe(31);
  });

  it('computes monthly report delta across year boundaries', () => {
    const janNow = new Date(2027, 0, 12, 12, 0, 0);
    const dates = [
      new Date(2027, 0, 2, 10, 0, 0).toISOString(),
      new Date(2027, 0, 8, 10, 0, 0).toISOString(),
      new Date(2027, 0, 11, 10, 0, 0).toISOString(),
      new Date(2026, 11, 15, 10, 0, 0).toISOString(),
      new Date(2026, 11, 22, 10, 0, 0).toISOString(),
    ];

    const summary = summarizeMonthlyReportCounts(dates, janNow);
    expect(summary.totalCount).toBe(5);
    expect(summary.thisMonthCount).toBe(3);
    expect(summary.lastMonthCount).toBe(2);
    expect(summary.deltaCount).toBe(1);
    expect(summary.deltaPercent).toBe(50);
  });
});
