-- Harden functions, move internal SECURITY DEFINER helpers to private schema,
-- scope all RLS policies TO authenticated with single permissive policy per action,
-- replace deprecated auth.role(), and add missing FK indexes.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
    select role
    from public.profiles
    where id = (select auth.uid())
      and is_active = true;
$$;

create or replace function private.current_user_lab_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
    select lab_id
    from public.profiles
    where id = (select auth.uid())
      and is_active = true;
$$;

create or replace function private.is_lab_subscription_active(p_lab_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.labs
        where id = p_lab_id
          and subscription_status in ('trial', 'active')
          and (subscription_expires_at is null or subscription_expires_at > now())
    );
$$;

revoke all on function private.current_user_role() from public, anon;
revoke all on function private.current_user_lab_id() from public, anon;
revoke all on function private.is_lab_subscription_active(uuid) from public, anon;
grant execute on function private.current_user_role() to authenticated;
grant execute on function private.current_user_lab_id() to authenticated;
grant execute on function private.is_lab_subscription_active(uuid) to authenticated;

-- Fix search_path on public functions
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

create or replace function public.mask_person_name(p_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
    parts text[];
    part text;
    res text := '';
begin
    if p_name is null or trim(p_name) = '' then
        return 'Patient';
    end if;
    parts := regexp_split_to_array(trim(p_name), '\s+');
    foreach part in array parts loop
        if length(part) <= 1 then
            res := res || part || ' ';
        else
            res := res || substr(part, 1, 1) || repeat('*', greatest(length(part) - 1, 2)) || ' ';
        end if;
    end loop;
    return trim(res);
end;
$$;

create or replace function public.get_public_report_verification(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_report public.reports%rowtype;
    v_lab public.labs%rowtype;
    v_qr_mode text;
    v_tests jsonb;
begin
    select * into v_report from public.reports where verification_token = p_token;
    if not found then
        return jsonb_build_object('valid', false);
    end if;

    select * into v_lab from public.labs where id = v_report.lab_id;
    v_qr_mode := coalesce(v_lab.settings_json->>'qrPublicMode', 'masked');

    select coalesce(jsonb_agg(item->>'testName'), '[]'::jsonb)
    into v_tests
    from jsonb_array_elements(v_report.items_json) as item;

    return jsonb_build_object(
        'valid', true,
        'reportNumber', v_report.report_number,
        'status', v_report.status,
        'sampleCollectedAt', v_report.sample_collected_at,
        'reportedAt', v_report.reported_at,
        'verifiedAt', v_report.verified_at,
        'verifiedByName', v_report.verified_by_name,
        'labName', v_lab.name,
        'labAddress', v_lab.address,
        'labPhone', v_lab.phone,
        'labRegistrationNo', v_lab.registration_no,
        'qrPublicMode', v_qr_mode,
        'patientName', case when v_qr_mode = 'full' then v_report.patient_name else public.mask_person_name(v_report.patient_name) end,
        'patientAge', v_report.patient_age,
        'ageUnit', v_report.age_unit,
        'patientSex', v_report.patient_sex,
        'testNames', v_tests,
        'items', case when v_qr_mode = 'full' then v_report.items_json else null end
    );
end;
$$;

-- Drop old overlapping policies
drop policy if exists "Super admins manage all labs" on public.labs;
drop policy if exists "Lab users read own lab" on public.labs;
drop policy if exists "Lab admins update own lab settings" on public.labs;

drop policy if exists "Super admins manage all profiles" on public.profiles;
drop policy if exists "Users read own profile and lab teammates" on public.profiles;
drop policy if exists "Users update own display details" on public.profiles;

drop policy if exists "Authenticated users read global master and own lab templates" on public.test_templates;
drop policy if exists "Super admins manage global master templates" on public.test_templates;
drop policy if exists "Lab users manage own lab custom templates" on public.test_templates;

drop policy if exists "Super admins read all reports" on public.reports;
drop policy if exists "Lab users read own lab reports (even if subscription expired)" on public.reports;
drop policy if exists "Lab users create reports when subscription active" on public.reports;
drop policy if exists "Lab users update reports when subscription active" on public.reports;
drop policy if exists "Lab admins delete draft reports" on public.reports;

drop policy if exists "Authenticated lab users upload own lab assets" on storage.objects;
drop policy if exists "Authenticated lab users update own lab assets" on storage.objects;

-- Drop old public helper functions now that no policy depends on them
drop function if exists public.current_user_role();
drop function if exists public.current_user_lab_id();
drop function if exists public.is_lab_subscription_active(uuid);

-- LABS: single permissive policy per action, TO authenticated
create policy "labs_select_authenticated"
    on public.labs for select
    to authenticated
    using (
        (select private.current_user_role()) = 'super_admin'
        or id = (select private.current_user_lab_id())
    );

create policy "labs_insert_super_admin"
    on public.labs for insert
    to authenticated
    with check ((select private.current_user_role()) = 'super_admin');

create policy "labs_update_authenticated"
    on public.labs for update
    to authenticated
    using (
        (select private.current_user_role()) = 'super_admin'
        or (
            id = (select private.current_user_lab_id())
            and (select private.current_user_role()) in ('lab_admin', 'pathologist')
        )
    )
    with check (
        (select private.current_user_role()) = 'super_admin'
        or (
            id = (select private.current_user_lab_id())
            and (select private.current_user_role()) in ('lab_admin', 'pathologist')
        )
    );

create policy "labs_delete_super_admin"
    on public.labs for delete
    to authenticated
    using ((select private.current_user_role()) = 'super_admin');

-- PROFILES: single permissive policy per action, TO authenticated
create policy "profiles_select_authenticated"
    on public.profiles for select
    to authenticated
    using (
        (select private.current_user_role()) = 'super_admin'
        or id = (select auth.uid())
        or lab_id = (select private.current_user_lab_id())
    );

create policy "profiles_insert_super_admin"
    on public.profiles for insert
    to authenticated
    with check ((select private.current_user_role()) = 'super_admin');

create policy "profiles_update_authenticated"
    on public.profiles for update
    to authenticated
    using (
        (select private.current_user_role()) = 'super_admin'
        or id = (select auth.uid())
    )
    with check (
        (select private.current_user_role()) = 'super_admin'
        or id = (select auth.uid())
    );

create policy "profiles_delete_super_admin"
    on public.profiles for delete
    to authenticated
    using ((select private.current_user_role()) = 'super_admin');

-- TEST TEMPLATES: single permissive policy per action, TO authenticated
create policy "test_templates_select_authenticated"
    on public.test_templates for select
    to authenticated
    using (
        (select private.current_user_role()) = 'super_admin'
        or lab_id is null
        or lab_id = (select private.current_user_lab_id())
    );

create policy "test_templates_insert_authenticated"
    on public.test_templates for insert
    to authenticated
    with check (
        ((select private.current_user_role()) = 'super_admin' and lab_id is null)
        or (
            lab_id = (select private.current_user_lab_id())
            and (select private.is_lab_subscription_active(lab_id))
        )
    );

create policy "test_templates_update_authenticated"
    on public.test_templates for update
    to authenticated
    using (
        ((select private.current_user_role()) = 'super_admin' and lab_id is null)
        or (
            lab_id = (select private.current_user_lab_id())
            and (select private.is_lab_subscription_active(lab_id))
        )
    )
    with check (
        ((select private.current_user_role()) = 'super_admin' and lab_id is null)
        or (
            lab_id = (select private.current_user_lab_id())
            and (select private.is_lab_subscription_active(lab_id))
        )
    );

create policy "test_templates_delete_authenticated"
    on public.test_templates for delete
    to authenticated
    using (
        ((select private.current_user_role()) = 'super_admin' and lab_id is null)
        or (
            lab_id = (select private.current_user_lab_id())
            and (select private.is_lab_subscription_active(lab_id))
        )
    );

-- REPORTS: single permissive policy per action, TO authenticated
create policy "reports_select_authenticated"
    on public.reports for select
    to authenticated
    using (
        (select private.current_user_role()) = 'super_admin'
        or lab_id = (select private.current_user_lab_id())
    );

create policy "reports_insert_authenticated"
    on public.reports for insert
    to authenticated
    with check (
        lab_id = (select private.current_user_lab_id())
        and (select private.is_lab_subscription_active(lab_id))
    );

create policy "reports_update_authenticated"
    on public.reports for update
    to authenticated
    using (
        lab_id = (select private.current_user_lab_id())
        and (select private.is_lab_subscription_active(lab_id))
    )
    with check (
        lab_id = (select private.current_user_lab_id())
        and (select private.is_lab_subscription_active(lab_id))
    );

create policy "reports_delete_authenticated"
    on public.reports for delete
    to authenticated
    using (
        lab_id = (select private.current_user_lab_id())
        and (select private.current_user_role()) in ('lab_admin', 'pathologist')
        and status = 'draft'
    );

-- STORAGE OBJECTS: replace deprecated auth.role() with TO authenticated
create policy "Authenticated lab users upload own lab assets"
    on storage.objects for insert
    to authenticated
    with check (
        bucket_id = 'lab-assets'
        and (storage.foldername(name))[1] = (select private.current_user_lab_id())::text
    );

create policy "Authenticated lab users update own lab assets"
    on storage.objects for update
    to authenticated
    using (
        bucket_id = 'lab-assets'
        and (storage.foldername(name))[1] = (select private.current_user_lab_id())::text
    )
    with check (
        bucket_id = 'lab-assets'
        and (storage.foldername(name))[1] = (select private.current_user_lab_id())::text
    );

-- Covering indexes for foreign keys
create index if not exists idx_reports_created_by on public.reports(created_by);
create index if not exists idx_reports_verified_by on public.reports(verified_by);
create index if not exists idx_test_templates_source_master_id on public.test_templates(source_master_id);
