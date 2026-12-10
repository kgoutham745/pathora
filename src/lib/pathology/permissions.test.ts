import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAB_SETTINGS,
  DEFAULT_TEMPLATE_CONFIG,
  LabRecord,
  UserProfile,
} from '@/types/pathology';
import {
  canUserCreatePdf,
  canUserEditLabCatalog,
  canUserManageLabSettings,
  canUserManageLabUsers,
  isRootSuperAdmin,
} from './permissions';

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'u-1',
    labId: 'lab-1',
    role: 'technician',
    fullName: 'Test User',
    email: 'test@lab.com',
    qualification: 'DMLT',
    signatureUrl: '',
    isActive: true,
    isRootAdmin: false,
    canManageSettings: false,
    canEditCatalog: false,
    ...overrides,
  };
}

function makeLab(overrides: Partial<LabRecord> = {}): LabRecord {
  return {
    id: 'lab-1',
    name: 'Test Lab',
    slug: 'test-lab',
    tagline: '',
    address: '',
    phone: '',
    email: '',
    registrationNo: '',
    logoUrl: '',
    subscriptionPlan: 'pro',
    subscriptionStatus: 'active',
    subscriptionExpiresAt: null,
    maxUsers: 10,
    monthlyReportLimit: 1000,
    settings: DEFAULT_LAB_SETTINGS,
    templateConfig: DEFAULT_TEMPLATE_CONFIG,
    ...overrides,
  };
}

describe('RBAC permissions and subscription/disabled guards', () => {
  it('restricts lab settings, catalog editing, and user management to lab_admin unless granted', () => {
    const techDefault = makeProfile({ role: 'technician' });
    expect(canUserManageLabSettings(techDefault)).toBe(false);
    expect(canUserEditLabCatalog(techDefault)).toBe(false);
    expect(canUserManageLabUsers(techDefault)).toBe(false);

    const pathWithCatalog = makeProfile({
      role: 'pathologist',
      canEditCatalog: true,
      canManageSettings: false,
    });
    expect(canUserEditLabCatalog(pathWithCatalog)).toBe(true);
    expect(canUserManageLabSettings(pathWithCatalog)).toBe(false);

    const techWithSettings = makeProfile({
      role: 'technician',
      canManageSettings: true,
    });
    expect(canUserManageLabSettings(techWithSettings)).toBe(true);

    const labAdmin = makeProfile({ role: 'lab_admin' });
    expect(canUserManageLabSettings(labAdmin)).toBe(true);
    expect(canUserEditLabCatalog(labAdmin)).toBe(true);
    expect(canUserManageLabUsers(labAdmin)).toBe(true);
  });

  it('blocks all operations for disabled accounts even with elevated roles', () => {
    const disabledAdmin = makeProfile({
      role: 'lab_admin',
      isActive: false,
      canManageSettings: true,
      canEditCatalog: true,
    });
    const activeLab = makeLab();

    expect(canUserManageLabSettings(disabledAdmin)).toBe(false);
    expect(canUserEditLabCatalog(disabledAdmin)).toBe(false);
    expect(canUserManageLabUsers(disabledAdmin)).toBe(false);
    expect(canUserCreatePdf(disabledAdmin, activeLab)).toBe(false);
  });

  it('blocks creating PDFs when lab subscription is expired or suspended', () => {
    const labAdmin = makeProfile({ role: 'lab_admin', isActive: true });
    const expiredLab = makeLab({
      subscriptionStatus: 'active',
      subscriptionExpiresAt: '2020-01-01T00:00:00.000Z',
    });
    const suspendedLab = makeLab({ subscriptionStatus: 'suspended' });
    const activeLab = makeLab({ subscriptionStatus: 'active' });

    expect(canUserCreatePdf(labAdmin, expiredLab)).toBe(false);
    expect(canUserCreatePdf(labAdmin, suspendedLab)).toBe(false);
    expect(canUserCreatePdf(labAdmin, activeLab)).toBe(true);
  });

  it('distinguishes root super admin from delegated app admins', () => {
    const rootAdmin = makeProfile({
      role: 'super_admin',
      labId: null,
      isRootAdmin: true,
    });
    const subAdmin = makeProfile({
      role: 'super_admin',
      labId: null,
      isRootAdmin: false,
    });
    expect(isRootSuperAdmin(rootAdmin)).toBe(true);
    expect(isRootSuperAdmin(subAdmin)).toBe(false);
  });
});
