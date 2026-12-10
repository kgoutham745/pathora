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
    .select('id, role, is_active, is_root_admin')
    .eq('id', user.id)
    .single();

  if (!profile || !profile.is_active || profile.role !== 'super_admin') {
    return null;
  }
  return {
    user,
    supabase,
    isRootAdmin: Boolean(profile.is_root_admin),
  };
}

const createUserSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('super_admin'),
    labId: z.null().optional(),
    email: z.string().email(),
    password: z.string().min(6),
    fullName: z.string().trim().min(2),
    qualification: z.string().optional(),
  }),
  z.object({
    role: z.enum(['lab_admin', 'pathologist', 'technician']),
    labId: z.string().uuid(),
    email: z.string().email(),
    password: z.string().min(6),
    fullName: z.string().trim().min(2),
    qualification: z.string().optional(),
    canManageSettings: z.boolean().optional(),
    canEditCatalog: z.boolean().optional(),
  }),
]);

const updateUserSchema = z.object({
  id: z.string().uuid(),
  role: z
    .enum(['super_admin', 'lab_admin', 'pathologist', 'technician'])
    .optional(),
  isActive: z.boolean().optional(),
  fullName: z.string().trim().min(2).optional(),
  email: z.string().email().optional(),
  qualification: z.string().optional(),
  canManageSettings: z.boolean().optional(),
  canEditCatalog: z.boolean().optional(),
});

export async function GET(req: Request) {
  try {
    const authCtx = await verifySuperAdmin();
    if (!authCtx) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const labId = searchParams.get('labId');
    const scope = searchParams.get('scope');

    const admin = createAdminSupabaseClient();
    let query = admin
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: true });

    if (scope === 'admins') {
      query = query.eq('role', 'super_admin');
    } else if (labId) {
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
    const adminCtx = await verifySuperAdmin();
    if (!adminCtx) {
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
    if (body.role === 'super_admin' && !adminCtx.isRootAdmin) {
      return NextResponse.json(
        { error: 'Only the master root admin can create other admin users.' },
        { status: 403 }
      );
    }

    const admin = createAdminSupabaseClient();

    if (body.role !== 'super_admin') {
      // Enforce lab max_users seat limit across created lab accounts
      const [{ data: lab }, { count: currentUsers }] = await Promise.all([
        admin.from('labs').select('max_users').eq('id', body.labId).single(),
        admin
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('lab_id', body.labId),
      ]);

      if (lab && (currentUsers ?? 0) >= lab.max_users) {
        return NextResponse.json(
          {
            error: `Lab user seat limit reached (${lab.max_users} max accounts). Increase max users or upgrade plan tier first.`,
          },
          { status: 400 }
        );
      }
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
        lab_id: body.role === 'super_admin' ? null : body.labId,
        role: body.role,
        full_name: body.fullName,
        email: body.email,
        qualification: body.qualification ?? '',
        is_active: true,
        is_root_admin: false,
        can_manage_settings:
          body.role === 'super_admin'
            ? false
            : body.role === 'lab_admin'
            ? true
            : Boolean(body.canManageSettings),
        can_edit_catalog:
          body.role === 'super_admin'
            ? false
            : body.role === 'lab_admin'
            ? true
            : Boolean(body.canEditCatalog),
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
    const authCtx = await verifySuperAdmin();
    if (!authCtx) {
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
    const admin = createAdminSupabaseClient();

    const { data: target, error: targetErr } = await admin
      .from('profiles')
      .select('*')
      .eq('id', body.id)
      .single();

    if (targetErr || !target) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const targetIsAdmin = target.role === 'super_admin';
    if ((targetIsAdmin || body.role === 'super_admin') && !authCtx.isRootAdmin) {
      return NextResponse.json(
        { error: 'Only the master root admin can edit or toggle admin users.' },
        { status: 403 }
      );
    }

    if (body.id === authCtx.user.id && body.isActive === false) {
      return NextResponse.json(
        { error: 'You cannot disable your own account.' },
        { status: 400 }
      );
    }

    if (body.email && body.email !== target.email) {
      const { error: authUpdateErr } = await admin.auth.admin.updateUserById(
        body.id,
        { email: body.email, email_confirm: true }
      );
      if (authUpdateErr) {
        return NextResponse.json(
          { error: authUpdateErr.message },
          { status: 400 }
        );
      }
    }

    const updates: Record<string, unknown> = {};
    if (body.role !== undefined && target.is_root_admin !== true) {
      updates.role = body.role;
      if (body.role === 'super_admin') updates.lab_id = null;
    }
    if (body.isActive !== undefined) updates.is_active = body.isActive;
    if (body.fullName !== undefined) updates.full_name = body.fullName;
    if (body.email !== undefined) updates.email = body.email;
    if (body.qualification !== undefined)
      updates.qualification = body.qualification;
    if (body.canManageSettings !== undefined)
      updates.can_manage_settings = body.canManageSettings;
    if (body.canEditCatalog !== undefined)
      updates.can_edit_catalog = body.canEditCatalog;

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

export async function DELETE(req: Request) {
  try {
    const authCtx = await verifySuperAdmin();
    if (!authCtx) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    let userId = searchParams.get('id');
    if (!userId) {
      const body = await req.json().catch(() => ({}));
      userId = typeof body?.id === 'string' ? body.id : null;
    }

    const idCheck = z.string().uuid().safeParse(userId);
    if (!idCheck.success) {
      return NextResponse.json({ error: 'Valid user id is required' }, { status: 400 });
    }

    const targetId = idCheck.data;
    if (targetId === authCtx.user.id) {
      return NextResponse.json(
        { error: 'You cannot delete your own account.' },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();
    const { data: target, error: targetErr } = await admin
      .from('profiles')
      .select('id, role, is_root_admin')
      .eq('id', targetId)
      .single();

    if (targetErr || !target) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (target.is_root_admin) {
      return NextResponse.json(
        { error: 'The master root admin account cannot be deleted.' },
        { status: 403 }
      );
    }

    if (target.role === 'super_admin' && !authCtx.isRootAdmin) {
      return NextResponse.json(
        { error: 'Only the master root admin can delete admin users.' },
        { status: 403 }
      );
    }

    const { error: deleteErr } = await admin.auth.admin.deleteUser(targetId);
    if (deleteErr) {
      return NextResponse.json({ error: deleteErr.message }, { status: 400 });
    }

    return NextResponse.json({ deletedId: targetId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
