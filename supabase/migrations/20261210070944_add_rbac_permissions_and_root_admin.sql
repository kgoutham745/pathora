alter table public.profiles
    add column if not exists is_root_admin boolean not null default false,
    add column if not exists can_manage_settings boolean not null default false,
    add column if not exists can_edit_catalog boolean not null default false;

update public.profiles
set is_root_admin = true
where id = (
    select id
    from public.profiles
    where role = 'super_admin'
    order by created_at asc
    limit 1
)
and not exists (
    select 1 from public.profiles where is_root_admin = true
);

create or replace function private.current_user_is_root_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
          and is_active = true
          and role = 'super_admin'
          and is_root_admin = true
    );
$$;

create or replace function private.current_user_can_manage_settings()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
          and is_active = true
          and (role = 'lab_admin' or can_manage_settings = true)
    );
$$;

create or replace function private.current_user_can_edit_catalog()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
          and is_active = true
          and (role = 'lab_admin' or can_edit_catalog = true)
    );
$$;

revoke all on function private.current_user_is_root_admin() from public, anon;
revoke all on function private.current_user_can_manage_settings() from public, anon;
revoke all on function private.current_user_can_edit_catalog() from public, anon;
grant execute on function private.current_user_is_root_admin() to authenticated;
grant execute on function private.current_user_can_manage_settings() to authenticated;
grant execute on function private.current_user_can_edit_catalog() to authenticated;

drop policy if exists "labs_select_authenticated" on public.labs;
create policy "labs_select_authenticated"
    on public.labs for select
    to authenticated
    using (
        (select private.current_user_role()) = 'super_admin'
        or exists (
            select 1 from public.profiles p
            where p.id = (select auth.uid())
              and p.lab_id = labs.id
        )
    );

drop policy if exists "labs_update_authenticated" on public.labs;
create policy "labs_update_authenticated"
    on public.labs for update
    to authenticated
    using (
        (select private.current_user_role()) = 'super_admin'
        or (
            id = (select private.current_user_lab_id())
            and (select private.current_user_can_manage_settings())
        )
    )
    with check (
        (select private.current_user_role()) = 'super_admin'
        or (
            id = (select private.current_user_lab_id())
            and (select private.current_user_can_manage_settings())
        )
    );

drop policy if exists "profiles_update_authenticated" on public.profiles;
create policy "profiles_update_authenticated"
    on public.profiles for update
    to authenticated
    using ((select private.current_user_role()) = 'super_admin')
    with check ((select private.current_user_role()) = 'super_admin');

drop policy if exists "test_templates_select_authenticated" on public.test_templates;
create policy "test_templates_select_authenticated"
    on public.test_templates for select
    to authenticated
    using (
        (select private.current_user_role()) = 'super_admin'
        or lab_id is null
        or exists (
            select 1 from public.profiles p
            where p.id = (select auth.uid())
              and p.lab_id = test_templates.lab_id
        )
    );

drop policy if exists "test_templates_insert_authenticated" on public.test_templates;
create policy "test_templates_insert_authenticated"
    on public.test_templates for insert
    to authenticated
    with check (
        ((select private.current_user_role()) = 'super_admin' and lab_id is null)
        or (
            lab_id = (select private.current_user_lab_id())
            and (select private.current_user_can_edit_catalog())
        )
    );

drop policy if exists "test_templates_update_authenticated" on public.test_templates;
create policy "test_templates_update_authenticated"
    on public.test_templates for update
    to authenticated
    using (
        ((select private.current_user_role()) = 'super_admin' and lab_id is null)
        or (
            lab_id = (select private.current_user_lab_id())
            and (select private.current_user_can_edit_catalog())
        )
    )
    with check (
        ((select private.current_user_role()) = 'super_admin' and lab_id is null)
        or (
            lab_id = (select private.current_user_lab_id())
            and (select private.current_user_can_edit_catalog())
        )
    );

drop policy if exists "test_templates_delete_authenticated" on public.test_templates;
create policy "test_templates_delete_authenticated"
    on public.test_templates for delete
    to authenticated
    using (
        ((select private.current_user_role()) = 'super_admin' and lab_id is null)
        or (
            lab_id = (select private.current_user_lab_id())
            and (select private.current_user_can_edit_catalog())
        )
    );

drop policy if exists "reports_select_authenticated" on public.reports;
create policy "reports_select_authenticated"
    on public.reports for select
    to authenticated
    using (
        (select private.current_user_role()) = 'super_admin'
        or exists (
            select 1 from public.profiles p
            where p.id = (select auth.uid())
              and p.lab_id = reports.lab_id
        )
    );

drop policy if exists "reports_insert_authenticated" on public.reports;
create policy "reports_insert_authenticated"
    on public.reports for insert
    to authenticated
    with check (lab_id = (select private.current_user_lab_id()));

drop policy if exists "reports_update_authenticated" on public.reports;
create policy "reports_update_authenticated"
    on public.reports for update
    to authenticated
    using (lab_id = (select private.current_user_lab_id()))
    with check (lab_id = (select private.current_user_lab_id()));
