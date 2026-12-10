import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { mapLabRow } from '@/lib/supabase/mappers';
import {
  PLAN_TIER_CONFIG,
  computePlanExpiryIso,
  summarizeMonthlyReportCounts,
} from '@/lib/pathology/plans';
import { isSubscriptionActive } from '@/lib/utils';

async function verifySuperAdmin() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .single();

  if (!profile || !profile.is_active || profile.role !== 'super_admin') {
    return null;
  }
  return { user, supabase };
}

const createLabSchema = z.object({
  name: z.string().min(2),
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/),
  tagline: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  registrationNo: z.string().optional(),
  subscriptionPlan: z.enum(['trial', 'basic', 'pro', 'enterprise']).default('trial'),
  subscriptionStatus: z.enum(['trial', 'active', 'past_due', 'suspended']).default('trial'),
  subscriptionExpiresAt: z.string().nullable().optional(),
  maxUsers: z.number().int().min(1).max(500).optional(),
  monthlyReportLimit: z.number().int().min(10).max(100000).optional(),
});

const updateLabSchema = z.object({
  id: z.string().uuid(),
  subscriptionPlan: z.enum(['trial', 'basic', 'pro', 'enterprise']).optional(),
  subscriptionStatus: z.enum(['trial', 'active', 'past_due', 'suspended']).optional(),
  subscriptionExpiresAt: z.string().nullable().optional(),
  maxUsers: z.number().int().min(1).max(500).optional(),
  monthlyReportLimit: z.number().int().min(10).max(100000).optional(),
  name: z.string().min(2).optional(),
});

export async function GET() {
  try {
    const authCtx = await verifySuperAdmin();
    if (!authCtx) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const admin = createAdminSupabaseClient();
    const [{ data: labs, error }, { data: profiles }, { data: reports }] =
      await Promise.all([
        admin.from('labs').select('*').order('created_at', { ascending: false }),
        admin.from('profiles').select('id, lab_id'),
        admin.from('reports').select('id, lab_id, registered_at, created_at'),
      ]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const userCountMap = new Map<string, number>();
    for (const p of profiles ?? []) {
      if (p.lab_id) {
        userCountMap.set(p.lab_id, (userCountMap.get(p.lab_id) ?? 0) + 1);
      }
    }

    const reportDatesMap = new Map<string, string[]>();
    const allReportDates: string[] = [];
    for (const r of reports ?? []) {
      const dt = String(r.registered_at || r.created_at);
      allReportDates.push(dt);
      if (r.lab_id) {
        const list = reportDatesMap.get(r.lab_id);
        if (list) list.push(dt);
        else reportDatesMap.set(r.lab_id, [dt]);
      }
    }

    const now = new Date();
    let activeLabs = 0;
    let expiredLabs = 0;

    const enriched = (labs ?? []).map((row) => {
      const mapped = mapLabRow(row as Record<string, unknown>);
      const activeSub = isSubscriptionActive(
        mapped.subscriptionStatus,
        mapped.subscriptionExpiresAt
      );
      if (activeSub) activeLabs++;
      else expiredLabs++;

      const monthly = summarizeMonthlyReportCounts(
        reportDatesMap.get(mapped.id) ?? [],
        now
      );

      return {
        ...mapped,
        isActiveSubscription: activeSub,
        userCount: userCountMap.get(mapped.id) ?? 0,
        reportCount: monthly.totalCount,
        thisMonthReportCount: monthly.thisMonthCount,
        lastMonthReportCount: monthly.lastMonthCount,
        monthDeltaCount: monthly.deltaCount,
        monthDeltaPercent: monthly.deltaPercent,
      };
    });

    const overallMonthly = summarizeMonthlyReportCounts(allReportDates, now);

    return NextResponse.json({
      labs: enriched,
      summary: {
        totalLabs: enriched.length,
        activeLabs,
        expiredLabs,
        totalUserAccounts: (profiles ?? []).length,
        totalReports: overallMonthly.totalCount,
        thisMonthReports: overallMonthly.thisMonthCount,
        lastMonthReports: overallMonthly.lastMonthCount,
        monthDeltaCount: overallMonthly.deltaCount,
        monthDeltaPercent: overallMonthly.deltaPercent,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const authCtx = await verifySuperAdmin();
    if (!authCtx) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const parsed = createLabSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid input' },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const tierDefaults = PLAN_TIER_CONFIG[body.subscriptionPlan];
    const resolvedExpiresAt =
      body.subscriptionExpiresAt !== undefined
        ? body.subscriptionExpiresAt
        : computePlanExpiryIso(body.subscriptionPlan);

    const { supabase } = authCtx;
    const { data, error } = await supabase
      .from('labs')
      .insert({
        name: body.name,
        slug: body.slug,
        tagline: body.tagline ?? 'Diagnostic & Pathology Centre',
        address: body.address ?? '',
        phone: body.phone ?? '',
        email: body.email ?? '',
        registration_no: body.registrationNo ?? '',
        subscription_plan: body.subscriptionPlan,
        subscription_status: body.subscriptionStatus,
        subscription_expires_at: resolvedExpiresAt,
        max_users: body.maxUsers ?? tierDefaults.defaultMaxUsers,
        monthly_report_limit:
          body.monthlyReportLimit ?? tierDefaults.defaultMonthlyReportLimit,
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ lab: mapLabRow(data as Record<string, unknown>) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const authCtx = await verifySuperAdmin();
    if (!authCtx) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const parsed = updateLabSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid input' },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) updates.name = body.name;
    if (body.subscriptionPlan !== undefined)
      updates.subscription_plan = body.subscriptionPlan;
    if (body.subscriptionStatus !== undefined)
      updates.subscription_status = body.subscriptionStatus;
    if (body.subscriptionExpiresAt !== undefined)
      updates.subscription_expires_at = body.subscriptionExpiresAt;
    if (body.maxUsers !== undefined) updates.max_users = body.maxUsers;
    if (body.monthlyReportLimit !== undefined)
      updates.monthly_report_limit = body.monthlyReportLimit;

    const { supabase } = authCtx;
    const { data, error } = await supabase
      .from('labs')
      .update(updates)
      .eq('id', body.id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ lab: mapLabRow(data as Record<string, unknown>) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const authCtx = await verifySuperAdmin();
    if (!authCtx) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    let labId = searchParams.get('id');
    if (!labId) {
      const body = await req.json().catch(() => ({}));
      labId = typeof body?.id === 'string' ? body.id : null;
    }

    const idCheck = z.string().uuid().safeParse(labId);
    if (!idCheck.success) {
      return NextResponse.json({ error: 'Valid lab id is required' }, { status: 400 });
    }

    const targetLabId = idCheck.data;
    const admin = createAdminSupabaseClient();

    // Remove auth accounts for all users in this lab so no orphaned auth users remain
    const { data: labProfiles } = await admin
      .from('profiles')
      .select('id, role')
      .eq('lab_id', targetLabId);

    for (const p of labProfiles ?? []) {
      if (p.role !== 'super_admin') {
        await admin.auth.admin.deleteUser(String(p.id)).catch(() => undefined);
      }
    }

    const { error: deleteErr } = await admin
      .from('labs')
      .delete()
      .eq('id', targetLabId);

    if (deleteErr) {
      return NextResponse.json({ error: deleteErr.message }, { status: 400 });
    }

    return NextResponse.json({ deletedId: targetLabId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
