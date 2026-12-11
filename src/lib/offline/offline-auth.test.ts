import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { getOfflineDB } from './db';
import {
  cacheOfflineAccount,
  OfflineAuthError,
  updateCachedOfflineAccountContext,
  verifyOfflineLogin,
} from './offline-auth';
import {
  DEFAULT_LAB_SETTINGS,
  DEFAULT_TEMPLATE_CONFIG,
  LabRecord,
  UserProfile,
} from '@/types/pathology';

const sampleProfile: UserProfile = {
  id: 'user-1',
  labId: 'lab-1',
  role: 'lab_admin',
  fullName: 'Dr. Ananya Rao',
  email: 'lab@pathora.app',
  qualification: 'MD Pathology',
  signatureUrl: '',
  isActive: true,
  isRootAdmin: false,
  canManageSettings: true,
  canEditCatalog: true,
};

const sampleLab: LabRecord = {
  id: 'lab-1',
  name: 'Pathora Diagnostics',
  slug: 'pathora-diagnostics',
  tagline: 'Precision Diagnostics',
  address: 'Hyderabad',
  phone: '040-123456',
  email: 'lab@pathora.app',
  registrationNo: 'REG-1',
  logoUrl: '',
  subscriptionPlan: 'pro',
  subscriptionStatus: 'active',
  subscriptionExpiresAt: null,
  monthlyReportLimit: 1000,
  maxUsers: 10,
  settings: {
    ...DEFAULT_LAB_SETTINGS,
    technicianName: 'Tech',
    technicianQualification: 'DMLT',
    pathologistName: 'Dr. Ananya Rao',
    pathologistQualification: 'MD Pathology',
  },
  templateConfig: DEFAULT_TEMPLATE_CONFIG,
};

describe('offline credential verification', () => {
  beforeEach(async () => {
    const db = getOfflineDB();
    await db.offlineAccounts.clear();
    await db.labContext.clear();
  });

  it('allows a previously signed-in user to log in while offline', async () => {
    await cacheOfflineAccount({
      email: 'Lab@Pathora.app ',
      password: 'secret-password-123',
      profile: sampleProfile,
      lab: sampleLab,
    });

    const result = await verifyOfflineLogin('lab@pathora.app', 'secret-password-123');
    expect(result.profile.id).toBe('user-1');
    expect(result.lab?.name).toBe('Pathora Diagnostics');

    const activeCtx = await getOfflineDB().labContext.get('current');
    expect(activeCtx?.profile.email).toBe('lab@pathora.app');
  });

  it('prompts a new/unknown user to connect to the network when offline', async () => {
    await expect(
      verifyOfflineLogin('newuser@pathora.app', 'anything')
    ).rejects.toMatchObject({
      name: 'OfflineAuthError',
      code: 'NETWORK_REQUIRED',
      message: expect.stringMatching(/connect to a network/i),
    });
  });

  it('rejects wrong password for a cached offline account', async () => {
    await cacheOfflineAccount({
      email: 'lab@pathora.app',
      password: 'correct-password',
      profile: sampleProfile,
      lab: sampleLab,
    });

    await expect(
      verifyOfflineLogin('lab@pathora.app', 'wrong-password')
    ).rejects.toBeInstanceOf(OfflineAuthError);
  });

  it('refreshes cached offline profile and lab context when updated online', async () => {
    await cacheOfflineAccount({
      email: 'lab@pathora.app',
      password: 'secret',
      profile: sampleProfile,
      lab: sampleLab,
    });

    await updateCachedOfflineAccountContext(
      { ...sampleProfile, fullName: 'Dr. Updated Name' },
      { ...sampleLab, name: 'Updated Lab Name' }
    );

    const res = await verifyOfflineLogin('lab@pathora.app', 'secret');
    expect(res.profile.fullName).toBe('Dr. Updated Name');
    expect(res.lab?.name).toBe('Updated Lab Name');
  });
});
