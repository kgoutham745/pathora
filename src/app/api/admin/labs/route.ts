import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { mapLabRow } from '@/lib/supabase/mappers';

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
  maxUsers: z.number().int().min(1).max(500).default(5),
  monthlyReportLimit: z.number().int().min(10).max(100000).default(500),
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

    const { supabase } = authCtx;
    const [{ data: labs, error }, { data: profiles }, { data: reports }] =
      await Promise.all([
        supabase.from('labs').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('id, lab_id'),
        supabase.from('reports').select('id, lab_id'),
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

    const reportCountMap = new Map<string, number>();
    for (const r of reports ?? []) {
      if (r.lab_id) {
        reportCountMap.set(r.lab_id, (reportCountMap.get(r.lab_id) ?? 0) + 1);
      }
    }

    const enriched = (labs ?? []).map((row) => ({
      ...mapLabRow(row as Record<string, unknown>),
      userCount: userCountMap.get(String(row.id)) ?? 0,
      reportCount: reportCountMap.get(String(row.id)) ?? 0,
    }));

    return NextResponse.json({ labs: enriched });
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
        subscription_expires_at: body.subscriptionExpiresAt ?? null,
        max_users: body.maxUsers,
        monthly_report_limit: body.monthlyReportLimit,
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
