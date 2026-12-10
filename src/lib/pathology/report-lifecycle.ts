import { LabReport } from '@/types/pathology';
import { generateReportNumber } from '@/lib/utils';

function extractEditableSnapshot(report: LabReport) {
  return {
    patientName: report.patientName,
    patientAge: report.patientAge,
    ageUnit: report.ageUnit,
    patientSex: report.patientSex,
    patientHeight: report.patientHeight ?? '',
    patientWeight: report.patientWeight ?? '',
    patientPhone: report.patientPhone,
    referredBy: report.referredBy,
    registeredAt: report.registeredAt ?? report.createdAt,
    sampleCollectedAt: report.sampleCollectedAt,
    items: report.items,
  };
}

/** Returns true when there is no persisted baseline or editable report fields differ from it. */
export function hasReportContentChanges(
  draft: LabReport,
  persisted: LabReport | null
): boolean {
  if (!persisted) return true;
  return (
    JSON.stringify(extractEditableSnapshot(draft)) !==
    JSON.stringify(extractEditableSnapshot(persisted))
  );
}

/** A report can only be printed or downloaded as PDF once saved, verified, and unmodified. */
export function canPrintOrDownloadReport(
  draft: LabReport,
  persisted: LabReport | null
): boolean {
  if (!persisted) return false;
  if (persisted.status !== 'verified') return false;
  return !hasReportContentChanges(draft, persisted);
}

export interface BuildReportSaveParams {
  current: LabReport;
  persisted: LabReport | null;
  verify: boolean;
  labId: string;
  reportPrefix: string;
  actorId: string | null;
  actorName: string;
  nowIso?: string;
}

/**
 * Prepares a report payload for persistence.
 * If the baseline report was already verified, it forks a brand-new separate document
 * (new ID, report number, and verification token) so the verified record stays immutable.
 */
export function buildReportSavePayload({
  current,
  persisted,
  verify,
  labId,
  reportPrefix,
  actorId,
  actorName,
  nowIso = new Date().toISOString(),
}: BuildReportSaveParams): { payload: LabReport; forkedFromVerified: boolean } {
  const forkedFromVerified = persisted?.status === 'verified';
  const nextStatus = verify ? 'verified' : 'entered';

  if (forkedFromVerified) {
    return {
      forkedFromVerified: true,
      payload: {
        ...current,
        id: crypto.randomUUID(),
        labId,
        reportNumber: generateReportNumber(reportPrefix || 'PATH'),
        verificationToken: crypto.randomUUID(),
        status: nextStatus,
        items: current.items.map((item) => ({
          ...item,
          id: crypto.randomUUID(),
          parameters: item.parameters.map((p) => ({
            ...p,
            referenceRanges: p.referenceRanges.map((r) => ({ ...r })),
          })),
          values: { ...item.values },
        })),
        createdBy: actorId,
        verifiedBy: verify ? actorId : null,
        verifiedByName: verify ? actorName : '',
        verifiedAt: verify ? nowIso : null,
        registeredAt: current.registeredAt || current.createdAt || nowIso,
        reportedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        syncState: 'pending',
      },
    };
  }

  return {
    forkedFromVerified: false,
    payload: {
      ...current,
      labId,
      reportedAt: nowIso,
      updatedAt: nowIso,
      status: nextStatus,
      verifiedBy: verify ? actorId : null,
      verifiedByName: verify ? actorName : '',
      verifiedAt: verify ? nowIso : null,
    },
  };
}
