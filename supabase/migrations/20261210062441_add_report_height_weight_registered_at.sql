alter table public.reports
    add column if not exists patient_height text not null default '',
    add column if not exists patient_weight text not null default '',
    add column if not exists registered_at timestamptz;

update public.reports
set registered_at = created_at
where registered_at is null;

alter table public.reports
    alter column registered_at set default now();
