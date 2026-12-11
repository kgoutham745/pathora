import Dexie, { type Table } from 'dexie';
import {
  LabRecord,
  LabReport,
  TestTemplate,
  UserProfile,
} from '@/types/pathology';

export interface CachedLabContext {
  key: string; // 'current'
  profile: UserProfile;
  lab: LabRecord | null;
  updatedAt: string;
}

export interface CachedAsset {
  url: string;
  dataUrl: string;
  updatedAt: string;
}

export interface OfflineAccountRecord {
  email: string;
  userId: string;
  salt: string;
  passwordHash: string;
  profile: UserProfile;
  lab: LabRecord | null;
  updatedAt: string;
}

export interface OutboxMutation {
  id?: number;
  entityId: string;
  type: 'UPSERT_REPORT' | 'UPDATE_LAB_SETTINGS' | 'UPSERT_TEMPLATE' | 'DELETE_TEMPLATE';
  payload: unknown;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

export class PathoraOfflineDB extends Dexie {
  labContext!: Table<CachedLabContext, string>;
  testTemplates!: Table<TestTemplate, string>;
  reports!: Table<LabReport, string>;
  assets!: Table<CachedAsset, string>;
  offlineAccounts!: Table<OfflineAccountRecord, string>;
  outbox!: Table<OutboxMutation, number>;

  constructor() {
    super('pathora_offline_v1');
    this.version(1).stores({
      labContext: 'key',
      testTemplates: 'id, labId, department, code, name',
      reports: 'id, labId, reportNumber, verificationToken, status, createdAt, patientPhone',
      assets: 'url',
      outbox: '++id, entityId, type, createdAt',
    });
    this.version(2).stores({
      labContext: 'key',
      testTemplates: 'id, labId, department, code, name',
      reports: 'id, labId, reportNumber, verificationToken, status, createdAt, patientPhone',
      assets: 'url',
      offlineAccounts: 'email, userId, updatedAt',
      outbox: '++id, entityId, type, createdAt',
    });
    this.on('versionchange', () => {
      this.close();
      dbInstance = null;
    });
  }
}

let dbInstance: PathoraOfflineDB | null = null;

export function getOfflineDB(): PathoraOfflineDB {
  if (!dbInstance) {
    dbInstance = new PathoraOfflineDB();
  }
  return dbInstance;
}
