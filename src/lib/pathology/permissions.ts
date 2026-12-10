import { LabRecord, UserProfile } from '@/types/pathology';
import { isSubscriptionActive } from '@/lib/utils';

export function isRootSuperAdmin(profile: UserProfile | null): boolean {
  return Boolean(
    profile &&
      profile.isActive &&
      profile.role === 'super_admin' &&
      profile.isRootAdmin
  );
}

export function isLabAdmin(profile: UserProfile | null): boolean {
  return Boolean(profile && profile.isActive && profile.role === 'lab_admin');
}

export function canUserManageLabSettings(profile: UserProfile | null): boolean {
  if (!profile || !profile.isActive) return false;
  if (profile.role === 'lab_admin') return true;
  return Boolean(profile.labId && profile.canManageSettings);
}

export function canUserEditLabCatalog(profile: UserProfile | null): boolean {
  if (!profile || !profile.isActive) return false;
  if (profile.role === 'lab_admin') return true;
  return Boolean(profile.labId && profile.canEditCatalog);
}

export function canUserManageLabUsers(profile: UserProfile | null): boolean {
  return Boolean(
    profile &&
      profile.isActive &&
      profile.role === 'lab_admin' &&
      profile.labId
  );
}

export function canUserVerifyReports(profile: UserProfile | null): boolean {
  return Boolean(
    profile &&
      profile.isActive &&
      (profile.role === 'lab_admin' || profile.role === 'pathologist')
  );
}

export function canUserCreatePdf(
  profile: UserProfile | null,
  lab: LabRecord | null
): boolean {
  if (!profile || !profile.isActive) return false;
  if (!lab) return true;
  return isSubscriptionActive(lab.subscriptionStatus, lab.subscriptionExpiresAt);
}
