create or replace function private.is_within_monthly_report_limit(p_lab_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select (
        select count(*)
        from public.reports r
        where r.lab_id = p_lab_id
          and coalesce(r.registered_at, r.created_at) >= date_trunc('month', now())
          and coalesce(r.registered_at, r.created_at) < date_trunc('month', now()) + interval '1 month'
    ) < coalesce(
        (select l.monthly_report_limit from public.labs l where l.id = p_lab_id),
        500
    );
$$;

revoke all on function private.is_within_monthly_report_limit(uuid) from public, anon;
grant execute on function private.is_within_monthly_report_limit(uuid) to authenticated;

drop policy if exists "reports_insert_authenticated" on public.reports;
create policy "reports_insert_authenticated"
    on public.reports for insert
    to authenticated
    with check (
        lab_id = (select private.current_user_lab_id())
        and (select private.is_within_monthly_report_limit(lab_id))
    );
