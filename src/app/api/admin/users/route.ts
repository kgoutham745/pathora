import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { mapProfileRow } from '@/lib/supabase/mappers';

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
  return user;
}

const createUserSchema = z.object({
  labId: z.string().uuid(),
  email: z.string().email(),
  password: z.string().min(6),
  fullName: z.string().min(2),
  role: z.enum(['lab_admin', 'pathologist', 'technician']),
  qualification: z.string().optional(),
});

const updateUserSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(['lab_admin', 'pathologist', 'technician']).optional(),
  isActive: z.boolean().optional(),
  fullName: z.string().min(2).optional(),
  qualification: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const adminUser = await verifySuperAdmin();
    if (!adminUser) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const labId = searchParams.get('labId');

    const admin = createAdminSupabaseClient();
    let query = admin
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (labId) {
      query = query.eq('lab_id', labId);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      users: (data ?? []).map((r) => mapProfileRow(r as Record<string, unknown>)),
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
    const adminUser = await verifySuperAdmin();
    if (!adminUser) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const parsed = createUserSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid input' },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const admin = createAdminSupabaseClient();

    // Enforce lab max_users seat limit
    const [{ data: lab }, { count: currentUsers }] = await Promise.all([
      admin.from('labs').select('max_users').eq('id', body.labId).single(),
      admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('lab_id', body.labId)
        .eq('is_active', true),
    ]);

    if (lab && (currentUsers ?? 0) >= lab.max_users) {
      return NextResponse.json(
        {
          error: `Lab user seat limit reached (${lab.max_users}). Increase max users in subscription settings first.`,
        },
        { status: 400 }
      );
    }

    const { data: createdAuth, error: authErr } =
      await admin.auth.admin.createUser({
        email: body.email,
        password: body.password,
        email_confirm: true,
        user_metadata: {
          full_name: body.fullName,
          role: body.role,
        },
      });

    if (authErr || !createdAuth.user) {
      return NextResponse.json(
        { error: authErr?.message ?? 'Could not create auth account' },
        { status: 400 }
      );
    }

    const { data: profileRow, error: profileErr } = await admin
      .from('profiles')
      .upsert({
        id: createdAuth.user.id,
        lab_id: body.labId,
        role: body.role,
        full_name: body.fullName,
        email: body.email,
        qualification: body.qualification ?? '',
        is_active: true,
      })
      .select('*')
      .single();

    if (profileErr) {
      return NextResponse.json({ error: profileErr.message }, { status: 400 });
    }

    return NextResponse.json({
      user: mapProfileRow(profileRow as Record<string, unknown>),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const adminUser = await verifySuperAdmin();
    if (!adminUser) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const parsed = updateUserSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid input' },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const updates: Record<string, unknown> = {};
    if (body.role !== undefined) updates.role = body.role;
    if (body.isActive !== undefined) updates.is_active = body.isActive;
    if (body.fullName !== undefined) updates.full_name = body.fullName;
    if (body.qualification !== undefined)
      updates.qualification = body.qualification;

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin
      .from('profiles')
      .update(updates)
      .eq('id', body.id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      user: mapProfileRow(data as Record<string, unknown>),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
