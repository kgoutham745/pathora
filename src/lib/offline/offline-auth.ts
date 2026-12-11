import { LabRecord, UserProfile } from '@/types/pathology';
import { getOfflineDB } from './db';

export type OfflineAuthErrorCode = 'NETWORK_REQUIRED' | 'INVALID_CREDENTIALS';

export class OfflineAuthError extends Error {
  code: OfflineAuthErrorCode;

  constructor(code: OfflineAuthErrorCode, message: string) {
    super(message);
    this.name = 'OfflineAuthError';
    this.code = code;
  }
}

export function normalizeOfflineEmail(email: string): string {
  return email.trim().toLowerCase();
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

export async function hashPasswordWithSalt(
  password: string,
  saltHex: string
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  const encoder = new TextEncoder();

  if (subtle) {
    const keyMaterial = await subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derived = await subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: hexToBytes(saltHex).buffer as ArrayBuffer,
        iterations: 50000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return `pbkdf2:${bytesToHex(new Uint8Array(derived))}`;
  }

  // Fallback for constrained non-secure test contexts without crypto.subtle
  let hash = 2166136261;
  const input = `${saltHex}:${password}`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv:${(hash >>> 0).toString(16)}`;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function cacheOfflineAccount(params: {
  email: string;
  password: string;
  profile: UserProfile;
  lab: LabRecord | null;
}): Promise<void> {
  const normalized = normalizeOfflineEmail(params.email);
  if (!normalized || !params.password) return;

  const db = getOfflineDB();
  const salt = generateSaltHex();
  const passwordHash = await hashPasswordWithSalt(params.password, salt);

  await db.offlineAccounts.put({
    email: normalized,
    userId: params.profile.id,
    salt,
    passwordHash,
    profile: params.profile,
    lab: params.lab,
    updatedAt: new Date().toISOString(),
  });
}

export async function updateCachedOfflineAccountContext(
  profile: UserProfile,
  lab: LabRecord | null
): Promise<void> {
  const normalized = normalizeOfflineEmail(profile.email);
  if (!normalized) return;

  const db = getOfflineDB();
  const existing = await db.offlineAccounts.get(normalized);
  if (!existing) return;

  await db.offlineAccounts.put({
    ...existing,
    userId: profile.id,
    profile,
    lab,
    updatedAt: new Date().toISOString(),
  });
}

export async function hasCachedOfflineAccount(email: string): Promise<boolean> {
  const normalized = normalizeOfflineEmail(email);
  if (!normalized) return false;
  const db = getOfflineDB();
  const record = await db.offlineAccounts.get(normalized);
  return Boolean(record);
}

export async function verifyOfflineLogin(
  email: string,
  password: string
): Promise<{ profile: UserProfile; lab: LabRecord | null }> {
  const normalized = normalizeOfflineEmail(email);
  const db = getOfflineDB();
  const record = await db.offlineAccounts.get(normalized);

  if (!record) {
    throw new OfflineAuthError(
      'NETWORK_REQUIRED',
      'You are offline. Connect to a network to log in with this account.'
    );
  }

  const candidateHash = await hashPasswordWithSalt(password, record.salt);
  if (!constantTimeEqual(candidateHash, record.passwordHash)) {
    throw new OfflineAuthError(
      'INVALID_CREDENTIALS',
      'Invalid email or password.'
    );
  }

  const now = new Date().toISOString();
  await db.labContext.put({
    key: 'current',
    profile: record.profile,
    lab: record.lab,
    updatedAt: now,
  });

  return { profile: record.profile, lab: record.lab };
}
