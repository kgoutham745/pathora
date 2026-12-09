-- Pathora Multi-Tenant Pathology Lab Report Generator Schema
-- Run this migration in your Supabase SQL Editor or via Supabase CLI.

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. ENUMS & CORE TABLES
-- ============================================================================

create type public.user_role as enum ('super_admin', 'lab_admin', 'pathologist', 'technician');
create type public.subscription_plan as enum ('trial', 'basic', 'pro', 'enterprise');
create type public.subscription_status as enum ('trial', 'active', 'past_due', 'suspended');
create type public.report_status as enum ('draft', 'entered', 'verified');

create table public.labs (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    slug text unique not null,
    tagline text default 'Diagnostic & Pathology Centre',
    address text default '',
    phone text default '',
    email text default '',
    registration_no text default '',
    logo_url text default '',
    subscription_plan public.subscription_plan not null default 'trial',
    subscription_status public.subscription_status not null default 'trial',
    subscription_expires_at timestamptz,
    max_users integer not null default 5,
    monthly_report_limit integer not null default 500,
    settings_json jsonb not null default '{
        "reportPrefix": "PATH",
        "showTechnicianSignature": true,
        "showPathologistSignature": true,
        "showElectronicStamp": true,
        "showQrCode": true,
        "qrPublicMode": "masked",
        "defaultUseLetterhead": true,
        "technicianName": "",
        "technicianQualification": "DMLT",
        "technicianSignatureUrl": "",
        "pathologistName": "",
        "pathologistQualification": "MD (Pathology)",
        "pathologistSignatureUrl": "",
        "footerNote": "Note: Laboratory results should be correlated clinically."
    }'::jsonb,
    template_config_json jsonb not null default '{
        "preset": "classic",
        "accentColor": "#0f766e",
        "fontScale": "standard",
        "departmentPageBreaks": false,
        "marginTopMm": 12,
        "marginBottomMm": 14,
        "marginLeftMm": 12,
        "marginRightMm": 12,
        "prePrintedTopOffsetMm": 42,
        "prePrintedBottomOffsetMm": 24
    }'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    lab_id uuid references public.labs(id) on delete set null,
    role public.user_role not null default 'technician',
    full_name text not null,
    email text not null,
    qualification text default '',
    signature_url text default '',
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.test_templates (
    id uuid primary key default gen_random_uuid(),
    lab_id uuid references public.labs(id) on delete cascade, -- NULL = global master catalog
    source_master_id uuid references public.test_templates(id) on delete set null,
    department text not null,
    name text not null,
    code text not null,
    sample_type text default 'Whole Blood / Serum',
    method text default '',
    price numeric(10, 2) not null default 0,
    notes_template text default '',
    parameters_json jsonb not null default '[]'::jsonb,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.reports (
    id uuid primary key default gen_random_uuid(),
    lab_id uuid not null references public.labs(id) on delete cascade,
    report_number text not null,
    verification_token uuid not null default gen_random_uuid(),
    patient_name text not null,
    patient_age numeric(6, 2) not null,
    age_unit text not null default 'years', -- 'years' | 'months' | 'days'
    patient_sex text not null default 'male', -- 'male' | 'female' | 'other'
    patient_phone text default '',
    referred_by text default 'Self',
    sample_collected_at timestamptz not null default now(),
    reported_at timestamptz not null default now(),
    status public.report_status not null default 'draft',
    use_letterhead boolean not null default true,
    items_json jsonb not null default '[]'::jsonb,
    created_by uuid references public.profiles(id) on delete set null,
    verified_by uuid references public.profiles(id) on delete set null,
    verified_by_name text default '',
    verified_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (lab_id, report_number),
    unique (verification_token)
);

-- Indexes for fast lab report search & QR verification
create index idx_profiles_lab_id on public.profiles(lab_id);
create index idx_test_templates_lab_id on public.test_templates(lab_id);
create index idx_reports_lab_created on public.reports(lab_id, created_at desc);
create index idx_reports_verification_token on public.reports(verification_token);
create index idx_reports_patient_phone on public.reports(lab_id, patient_phone);

-- ============================================================================
-- 2. UPDATED_AT TRIGGER & HELPER FUNCTIONS
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

create trigger trg_labs_updated_at before update on public.labs
    for each row execute function public.set_updated_at();
create trigger trg_profiles_updated_at before update on public.profiles
    for each row execute function public.set_updated_at();
create trigger trg_test_templates_updated_at before update on public.test_templates
    for each row execute function public.set_updated_at();
create trigger trg_reports_updated_at before update on public.reports
    for each row execute function public.set_updated_at();

-- Helper functions using SECURITY DEFINER so RLS checks do not recurse on profiles
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
    select role from public.profiles where id = auth.uid() and is_active = true;
$$;

create or replace function public.current_user_lab_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
    select lab_id from public.profiles where id = auth.uid() and is_active = true;
$$;

create or replace function public.is_lab_subscription_active(p_lab_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1 from public.labs
        where id = p_lab_id
          and subscription_status in ('trial', 'active')
          and (subscription_expires_at is null or subscription_expires_at > now())
    );
$$;

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

alter table public.labs enable row level security;
alter table public.profiles enable row level security;
alter table public.test_templates enable row level security;
alter table public.reports enable row level security;

-- LABS
create policy "Super admins manage all labs"
    on public.labs for all
    using (public.current_user_role() = 'super_admin')
    with check (public.current_user_role() = 'super_admin');

create policy "Lab users read own lab"
    on public.labs for select
    using (id = public.current_user_lab_id());

create policy "Lab admins update own lab settings"
    on public.labs for update
    using (id = public.current_user_lab_id() and public.current_user_role() in ('lab_admin', 'pathologist'))
    with check (id = public.current_user_lab_id() and public.current_user_role() in ('lab_admin', 'pathologist'));

-- PROFILES
create policy "Super admins manage all profiles"
    on public.profiles for all
    using (public.current_user_role() = 'super_admin')
    with check (public.current_user_role() = 'super_admin');

create policy "Users read own profile and lab teammates"
    on public.profiles for select
    using (id = auth.uid() or lab_id = public.current_user_lab_id());

create policy "Users update own display details"
    on public.profiles for update
    using (id = auth.uid())
    with check (id = auth.uid());

-- TEST TEMPLATES (Global Master + Per-Lab Custom / Overrides)
create policy "Authenticated users read global master and own lab templates"
    on public.test_templates for select
    using (
        public.current_user_role() = 'super_admin'
        or lab_id is null
        or lab_id = public.current_user_lab_id()
    );

create policy "Super admins manage global master templates"
    on public.test_templates for all
    using (public.current_user_role() = 'super_admin' and lab_id is null)
    with check (public.current_user_role() = 'super_admin' and lab_id is null);

create policy "Lab users manage own lab custom templates"
    on public.test_templates for all
    using (lab_id = public.current_user_lab_id() and public.is_lab_subscription_active(lab_id))
    with check (lab_id = public.current_user_lab_id() and public.is_lab_subscription_active(lab_id));

-- REPORTS
create policy "Super admins read all reports"
    on public.reports for select
    using (public.current_user_role() = 'super_admin');

create policy "Lab users read own lab reports (even if subscription expired)"
    on public.reports for select
    using (lab_id = public.current_user_lab_id());

create policy "Lab users create reports when subscription active"
    on public.reports for insert
    with check (
        lab_id = public.current_user_lab_id()
        and public.is_lab_subscription_active(lab_id)
    );

create policy "Lab users update reports when subscription active"
    on public.reports for update
    using (
        lab_id = public.current_user_lab_id()
        and public.is_lab_subscription_active(lab_id)
    )
    with check (
        lab_id = public.current_user_lab_id()
        and public.is_lab_subscription_active(lab_id)
    );

create policy "Lab admins delete draft reports"
    on public.reports for delete
    using (
        lab_id = public.current_user_lab_id()
        and public.current_user_role() in ('lab_admin', 'pathologist')
        and status = 'draft'
    );

-- ============================================================================
-- 4. PUBLIC QR VERIFICATION RPC (MASKED PATIENT INFO BY DEFAULT)
-- ============================================================================

create or replace function public.mask_person_name(p_name text)
returns text
language plpgsql
immutable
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
set search_path = public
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

grant execute on function public.get_public_report_verification(uuid) to anon, authenticated;

-- ============================================================================
-- 5. SUPABASE STORAGE BUCKET FOR LOGOS & SIGNATURES
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('lab-assets', 'lab-assets', true)
on conflict (id) do nothing;

create policy "Public read lab assets"
    on storage.objects for select
    using (bucket_id = 'lab-assets');

create policy "Authenticated lab users upload own lab assets"
    on storage.objects for insert
    with check (
        bucket_id = 'lab-assets'
        and auth.role() = 'authenticated'
        and (storage.foldername(name))[1] = public.current_user_lab_id()::text
    );

create policy "Authenticated lab users update own lab assets"
    on storage.objects for update
    using (
        bucket_id = 'lab-assets'
        and auth.role() = 'authenticated'
        and (storage.foldername(name))[1] = public.current_user_lab_id()::text
    );
