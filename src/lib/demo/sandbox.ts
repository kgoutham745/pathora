import {
  DEFAULT_LAB_SETTINGS,
  DEFAULT_TEMPLATE_CONFIG,
  LabRecord,
  UserProfile,
} from '@/types/pathology';
import { getOfflineDB } from '@/lib/offline/db';
import { saveCachedLabContext } from '@/lib/offline/sync';

export const DEMO_LAB: LabRecord = {
  id: 'demo-lab-001',
  name: 'Apex Diagnostics & Pathology Lab',
  slug: 'apex-diagnostics',
  tagline: 'NABL Accredited Clinical Pathology & Biochemistry Centre',
  address: '42 MG Road, Medical Square, Pune - 411001',
  phone: '+91 98220 12345 | 020-25530101',
  email: 'reports@apexdiagnostics.in',
  registrationNo: 'REG/MH/PUNE/2024/8812',
  logoUrl: '',
  subscriptionPlan: 'pro',
  subscriptionStatus: 'active',
  subscriptionExpiresAt: null,
  maxUsers: 10,
  monthlyReportLimit: 5000,
  settings: {
    ...DEFAULT_LAB_SETTINGS,
    reportPrefix: 'APX',
    technicianName: 'Rohan Kulkarni',
    technicianQualification: 'B.Sc, DMLT',
    pathologistName: 'Dr. Meera Deshmukh',
    pathologistQualification: 'MD (Pathology)',
  },
  templateConfig: DEFAULT_TEMPLATE_CONFIG,
};

export const DEMO_PROFILES: Record<'super_admin' | 'pathologist' | 'technician', UserProfile> = {
  super_admin: {
    id: 'demo-super-admin',
    labId: null,
    role: 'super_admin',
    fullName: 'Platform Super Admin',
    email: 'admin@pathora.local',
    qualification: 'System Administrator',
    signatureUrl: '',
    isActive: true,
    isRootAdmin: true,
    canManageSettings: true,
    canEditCatalog: true,
  },
  pathologist: {
    id: 'demo-pathologist-001',
    labId: DEMO_LAB.id,
    role: 'pathologist',
    fullName: 'Dr. Meera Deshmukh',
    email: 'pathologist@apex.local',
    qualification: 'MD (Pathology)',
    signatureUrl: '',
    isActive: true,
    canManageSettings: false,
    canEditCatalog: false,
  },
  technician: {
    id: 'demo-tech-001',
    labId: DEMO_LAB.id,
    role: 'technician',
    fullName: 'Rohan Kulkarni',
    email: 'tech@apex.local',
    qualification: 'B.Sc, DMLT',
    signatureUrl: '',
    isActive: true,
    canManageSettings: false,
    canEditCatalog: false,
  },
};

export async function activateDemoSession(
  role: 'super_admin' | 'pathologist' | 'technician'
): Promise<void> {
  const profile = DEMO_PROFILES[role];
  const lab = role === 'super_admin' ? null : DEMO_LAB;
  await saveCachedLabContext(profile, lab);
  if (typeof window !== 'undefined') {
    localStorage.setItem('pathora_demo_role', role);
  }
}

export async function clearDemoSession(): Promise<void> {
  const db = getOfflineDB();
  await db.labContext.delete('current');
  if (typeof window !== 'undefined') {
    localStorage.removeItem('pathora_demo_role');
  }
}
