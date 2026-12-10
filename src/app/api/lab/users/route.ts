import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { mapProfileRow } from '@/lib/supabase/mappers';

async function verifyLabAdmin() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, lab_id, role, is_active')
    .eq('id', user.id)
    .single();

  if (
    !profile ||
    !profile.is_active ||
    profile.role !== 'lab_admin' ||
    !profile.lab_id
  ) {
    return null;
  }

  return {
    userId: user.id,
    labId: String(profile.lab_id),
  };
}

const updateLabUserSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().trim().min(2).max(120).optional(),
  qualification: z.string().trim().max(120).optional(),
  role: z.enum(['lab_admin', 'pathologist', 'technician']).optional(),
  isActive: z.boolean().optional(),
  canManageSettings: z.boolean().optional(),
  canEditCatalog: z.boolean().optional(),
});

export async function GET() {
  try {
    const ctx = await verifyLabAdmin();
    if (!ctx) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin
      .from('profiles')
      .select('*')
      .eq('lab_id', ctx.labId)
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      users: (data ?? []).map((row) =>
        mapProfileRow(row as Record<string, unknown>)
      ),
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
    const ctx = await verifyLabAdmin();
    if (!ctx) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const parsed = updateLabUserSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid input' },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data: target, error: fetchErr } = await admin
      .from('profiles')
      .select('id, lab_id, role')
      .eq('id', body.id)
      .single();

    if (fetchErr || !target || String(target.lab_id) !== ctx.labId) {
      return NextResponse.json(
        { error: 'User does not belong to your lab.' },
        { status: 404 }
      );
    }

    if (target.role === 'super_admin') {
      return NextResponse.json(
        { error: 'Cannot modify platform admin accounts.' },
        { status: 403 }
      );
    }

    if (body.id === ctx.userId && body.isActive === false) {
      return NextResponse.json(
        { error: 'You cannot disable your own account.' },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (body.fullName !== undefined) updates.full_name = body.fullName;
    if (body.qualification !== undefined) updates.qualification = body.qualification;
    if (body.role !== undefined) updates.role = body.role;
    if (body.isActive !== undefined) updates.is_active = body.isActive;
    if (body.canManageSettings !== undefined)
      updates.can_manage_settings = body.canManageSettings;
    if (body.canEditCatalog !== undefined)
      updates.can_edit_catalog = body.canEditCatalog;

    const { data: updated, error: updateErr } = await admin
      .from('profiles')
      .update(updates)
      .eq('id', body.id)
      .select('*')
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 });
    }

    return NextResponse.json({
      user: mapProfileRow(updated as Record<string, unknown>),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
