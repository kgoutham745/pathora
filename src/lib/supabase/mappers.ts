import {
  DEFAULT_LAB_SETTINGS,
  DEFAULT_TEMPLATE_CONFIG,
  LabRecord,
  LabReport,
  TestTemplate,
  UserProfile,
} from '@/types/pathology';

export function mapLabRow(row: Record<string, unknown>): LabRecord {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    slug: String(row.slug ?? ''),
    tagline: String(row.tagline ?? ''),
    address: String(row.address ?? ''),
    phone: String(row.phone ?? ''),
    email: String(row.email ?? ''),
    registrationNo: String(row.registration_no ?? ''),
    logoUrl: String(row.logo_url ?? ''),
    subscriptionPlan: (row.subscription_plan as LabRecord['subscriptionPlan']) ?? 'trial',
    subscriptionStatus: (row.subscription_status as LabRecord['subscriptionStatus']) ?? 'trial',
    subscriptionExpiresAt: (row.subscription_expires_at as string | null) ?? null,
    maxUsers: Number(row.max_users ?? 5),
    monthlyReportLimit: Number(row.monthly_report_limit ?? 500),
    settings: {
      ...DEFAULT_LAB_SETTINGS,
      ...((row.settings_json as Record<string, unknown>) ?? {}),
    },
    templateConfig: {
      ...DEFAULT_TEMPLATE_CONFIG,
      ...((row.template_config_json as Record<string, unknown>) ?? {}),
    },
    createdAt: row.created_at as string | undefined,
    updatedAt: row.updated_at as string | undefined,
  };
}

export function mapProfileRow(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    labId: (row.lab_id as string | null) ?? null,
    role: (row.role as UserProfile['role']) ?? 'technician',
    fullName: String(row.full_name ?? ''),
    email: String(row.email ?? ''),
    qualification: String(row.qualification ?? ''),
    signatureUrl: String(row.signature_url ?? ''),
    isActive: Boolean(row.is_active ?? true),
    isRootAdmin: Boolean(row.is_root_admin ?? false),
    canManageSettings: Boolean(row.can_manage_settings ?? false),
    canEditCatalog: Boolean(row.can_edit_catalog ?? false),
  };
}

export function mapTemplateRow(row: Record<string, unknown>): TestTemplate {
  return {
    id: String(row.id),
    labId: (row.lab_id as string | null) ?? null,
    sourceMasterId: (row.source_master_id as string | null) ?? null,
    department: String(row.department ?? 'General'),
    name: String(row.name ?? ''),
    code: String(row.code ?? ''),
    sampleType: String(row.sample_type ?? ''),
    method: String(row.method ?? ''),
    price: Number(row.price ?? 0),
    notesTemplate: String(row.notes_template ?? ''),
    parameters: (row.parameters_json as TestTemplate['parameters']) ?? [],
    isActive: Boolean(row.is_active ?? true),
    updatedAt: row.updated_at as string | undefined,
  };
}

export function mapReportRow(row: Record<string, unknown>): LabReport {
  return {
    id: String(row.id),
    labId: String(row.lab_id),
    reportNumber: String(row.report_number),
    verificationToken: String(row.verification_token),
    patientName: String(row.patient_name),
    patientAge: Number(row.patient_age),
    ageUnit: (row.age_unit as LabReport['ageUnit']) ?? 'years',
    patientSex: (row.patient_sex as LabReport['patientSex']) ?? 'male',
    patientHeight: String(row.patient_height ?? ''),
    patientWeight: String(row.patient_weight ?? ''),
    patientPhone: String(row.patient_phone ?? ''),
    referredBy: String(row.referred_by ?? 'Self'),
    registeredAt: (row.registered_at as string | null) ?? String(row.created_at),
    sampleCollectedAt: String(row.sample_collected_at),
    reportedAt: String(row.reported_at),
    status: (row.status as LabReport['status']) ?? 'draft',
    useLetterhead: Boolean(row.use_letterhead ?? true),
    items: (row.items_json as LabReport['items']) ?? [],
    createdBy: (row.created_by as string | null) ?? null,
    verifiedBy: (row.verified_by as string | null) ?? null,
    verifiedByName: String(row.verified_by_name ?? ''),
    verifiedAt: (row.verified_at as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    syncState: 'synced',
  };
}
