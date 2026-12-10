create or replace function public.get_public_report_verification(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_report public.reports%rowtype;
    v_lab public.labs%rowtype;
    v_tests jsonb;
begin
    select * into v_report from public.reports where verification_token = p_token;
    if not found then
        return jsonb_build_object('valid', false, 'verified', false);
    end if;

    select * into v_lab from public.labs where id = v_report.lab_id;

    select coalesce(jsonb_agg(item->>'testName'), '[]'::jsonb)
    into v_tests
    from jsonb_array_elements(v_report.items_json) as item;

    return jsonb_build_object(
        'valid', true,
        'verified', (v_report.status = 'verified'),
        'reportNumber', v_report.report_number,
        'status', v_report.status,
        'registeredAt', coalesce(v_report.registered_at, v_report.created_at),
        'sampleCollectedAt', v_report.sample_collected_at,
        'reportedAt', v_report.reported_at,
        'verifiedAt', v_report.verified_at,
        'verifiedByName', v_report.verified_by_name,
        'labName', v_lab.name,
        'labAddress', v_lab.address,
        'labPhone', v_lab.phone,
        'labRegistrationNo', v_lab.registration_no,
        'qrPublicMode', 'masked',
        'patientName', public.mask_person_name(v_report.patient_name),
        'patientAge', v_report.patient_age,
        'ageUnit', v_report.age_unit,
        'patientSex', v_report.patient_sex,
        'testNames', v_tests
    );
end;
$$;
