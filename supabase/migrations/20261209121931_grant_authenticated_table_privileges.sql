-- Grant least-privilege table permissions to authenticated role for Data API access
-- (RLS policies restrict row-level visibility per tenant and role).
-- anon intentionally has no direct table privileges; it uses get_public_report_verification(uuid).

grant usage on schema public to anon, authenticated;

revoke all on public.labs from anon, public;
revoke all on public.profiles from anon, public;
revoke all on public.test_templates from anon, public;
revoke all on public.reports from anon, public;

grant select, insert, update, delete on public.labs to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.test_templates to authenticated;
grant select, insert, update, delete on public.reports to authenticated;
