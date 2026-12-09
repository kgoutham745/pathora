-- Ensure service_role (used by /api/admin/* server routes) has full access to public tables
grant usage on schema public to service_role;
grant all privileges on table public.labs to service_role;
grant all privileges on table public.profiles to service_role;
grant all privileges on table public.test_templates to service_role;
grant all privileges on table public.reports to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
