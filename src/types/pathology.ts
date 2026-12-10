export type UserRole = 'super_admin' | 'lab_admin' | 'pathologist' | 'technician';

export type SubscriptionPlan = 'trial' | 'basic' | 'pro' | 'enterprise';
export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'suspended';
export type ReportStatus = 'draft' | 'entered' | 'verified';

export type AgeUnit = 'years' | 'months' | 'days';
export type PatientSex = 'male' | 'female' | 'other';

export type ParameterInputType =
  | 'numeric'
  | 'select'
  | 'text'
  | 'rich_text'
  | 'calculated'
  | 'section_header';

export type ValueFlag =
  | 'normal'
  | 'low'
  | 'high'
  | 'critical_low'
  | 'critical_high'
  | 'abnormal'
  | 'none';

export interface ReferenceRangeRule {
  sex: 'all' | 'male' | 'female';
  minAgeDays?: number;
  maxAgeDays?: number;
  min?: number;
  max?: number;
  criticalMin?: number;
  criticalMax?: number;
  normalValues?: string[]; // For select fields, e.g. ["Negative", "Non-Reactive"]
  displayText: string;
}

export interface TestParameter {
  id: string;
  key: string;
  name: string;
  inputType: ParameterInputType;
  unit?: string;
  method?: string;
  formula?: string;
  decimals?: number;
  options?: string[];
  defaultValue?: string;
  placeholder?: string;
  referenceRanges: ReferenceRangeRule[];
  sortOrder: number;
}

export interface TestTemplate {
  id: string;
  labId: string | null;
  sourceMasterId?: string | null;
  department: string;
  name: string;
  code: string;
  sampleType: string;
  method?: string;
  price: number;
  notesTemplate?: string;
  parameters: TestParameter[];
  isActive: boolean;
  updatedAt?: string;
}

export interface LabSettings {
  reportPrefix: string;
  showTechnicianSignature: boolean;
  showPathologistSignature: boolean;
  showElectronicStamp: boolean;
  showQrCode: boolean;
  qrPublicMode: 'masked' | 'full';
  defaultUseLetterhead: boolean;
  technicianName: string;
  technicianQualification: string;
  technicianSignatureUrl: string;
  pathologistName: string;
  pathologistQualification: string;
  pathologistSignatureUrl: string;
  footerNote: string;
}

export interface TemplateConfig {
  preset: 'classic' | 'modern' | 'compact';
  accentColor: string;
  fontScale: 'compact' | 'standard' | 'large';
  departmentPageBreaks: boolean;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  prePrintedTopOffsetMm: number;
  prePrintedBottomOffsetMm: number;
}

export interface LabRecord {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  registrationNo: string;
  logoUrl: string;
  subscriptionPlan: SubscriptionPlan;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
  maxUsers: number;
  monthlyReportLimit: number;
  settings: LabSettings;
  templateConfig: TemplateConfig;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserProfile {
  id: string;
  labId: string | null;
  role: UserRole;
  fullName: string;
  email: string;
  qualification: string;
  signatureUrl: string;
  isActive: boolean;
  isRootAdmin?: boolean;
  canManageSettings?: boolean;
  canEditCatalog?: boolean;
}

export interface ReportParameterResult {
  parameterId: string;
  key: string;
  name: string;
  inputType: ParameterInputType;
  value: string;
  unit?: string;
  referenceText: string;
  flag: ValueFlag;
}

export interface ReportTestItem {
  id: string;
  templateId: string;
  testName: string;
  testCode: string;
  department: string;
  sampleType: string;
  method?: string;
  parameters: TestParameter[];
  values: Record<string, string>; // keyed by parameter.key
  notes: string;
  sortOrder: number;
}

export interface LabReport {
  id: string;
  labId: string;
  reportNumber: string;
  verificationToken: string;
  patientName: string;
  patientAge: number;
  ageUnit: AgeUnit;
  patientSex: PatientSex;
  patientHeight?: string;
  patientWeight?: string;
  patientPhone: string;
  referredBy: string;
  registeredAt?: string;
  sampleCollectedAt: string;
  reportedAt: string;
  status: ReportStatus;
  useLetterhead: boolean;
  items: ReportTestItem[];
  createdBy?: string | null;
  verifiedBy?: string | null;
  verifiedByName?: string;
  verifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  syncState?: 'synced' | 'pending' | 'error';
}

export const DEFAULT_LAB_SETTINGS: LabSettings = {
  reportPrefix: 'PATH',
  showTechnicianSignature: true,
  showPathologistSignature: true,
  showElectronicStamp: true,
  showQrCode: true,
  qrPublicMode: 'masked',
  defaultUseLetterhead: true,
  technicianName: '',
  technicianQualification: 'DMLT',
  technicianSignatureUrl: '',
  pathologistName: '',
  pathologistQualification: 'MD (Pathology)',
  pathologistSignatureUrl: '',
  footerNote: 'Note: Laboratory results should be correlated clinically.',
};

export const DEFAULT_TEMPLATE_CONFIG: TemplateConfig = {
  preset: 'classic',
  accentColor: '#0f766e',
  fontScale: 'standard',
  departmentPageBreaks: false,
  marginTopMm: 12,
  marginBottomMm: 14,
  marginLeftMm: 12,
  marginRightMm: 12,
  prePrintedTopOffsetMm: 42,
  prePrintedBottomOffsetMm: 24,
};
