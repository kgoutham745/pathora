'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  CheckCircle2,
  FlaskConical,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { getOfflineDB } from '@/lib/offline/db';
import { formatDateTime, maskName } from '@/lib/utils';

interface VerificationPayload {
  valid: boolean;
  reportNumber?: string;
  status?: string;
  sampleCollectedAt?: string;
  reportedAt?: string;
  verifiedAt?: string | null;
  verifiedByName?: string;
  labName?: string;
  labAddress?: string;
  labPhone?: string;
  labRegistrationNo?: string;
  qrPublicMode?: 'masked' | 'full';
  patientName?: string;
  patientAge?: number;
  ageUnit?: string;
  patientSex?: string;
  testNames?: string[];
}

export default function PublicVerifyReportPage() {
  const params = useParams<{ token: string }>();
  const [data, setData] = useState<VerificationPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = params?.token;
    if (!token) return;

    async function verify() {
      setLoading(true);
      try {
        if (isSupabaseConfigured()) {
          const supabase = createClient();
          const { data: rpcData, error } = await supabase.rpc(
            'get_public_report_verification',
            { p_token: token }
          );
          if (!error && rpcData) {
            setData(rpcData as VerificationPayload);
            return;
          }
        }

        // Local IndexedDB fallback (for local/offline browser testing)
        const db = getOfflineDB();
        const local = await db.reports
          .where('verificationToken')
          .equals(token)
          .first();

        if (!local) {
          setData({ valid: false });
          return;
        }

        const ctx = await db.labContext.get('current');
        const mode = ctx?.lab?.settings.qrPublicMode ?? 'masked';
        setData({
          valid: true,
          reportNumber: local.reportNumber,
          status: local.status,
          sampleCollectedAt: local.sampleCollectedAt,
          reportedAt: local.reportedAt,
          verifiedAt: local.verifiedAt,
          verifiedByName: local.verifiedByName,
          labName: ctx?.lab?.name ?? 'Diagnostic Lab',
          labAddress: ctx?.lab?.address ?? '',
          labPhone: ctx?.lab?.phone ?? '',
          labRegistrationNo: ctx?.lab?.registrationNo ?? '',
          qrPublicMode: mode,
          patientName:
            mode === 'full' ? local.patientName : maskName(local.patientName),
          patientAge: local.patientAge,
          ageUnit: local.ageUnit,
          patientSex: local.patientSex,
          testNames: local.items.map((i) => i.testName),
        });
      } finally {
        setLoading(false);
      }
    }

    void verify();
  }, [params?.token]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white">
            <FlaskConical className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900">
              Pathora Report Verification
            </div>
            <div className="text-xs text-slate-500">
              QR Authenticity Check
            </div>
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Verifying report signature...
          </p>
        ) : !data || !data.valid ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-rose-600" />
            <h1 className="mt-2 text-base font-bold text-rose-900">
              Report Not Found or Not Synced Yet
            </h1>
            <p className="mt-1 text-xs text-rose-700">
              This QR token does not match any verified report on record. If the
              lab generated this report offline, please try again once synced.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <ShieldCheck className="h-7 w-7 shrink-0 text-emerald-700" />
              <div>
                <div className="text-sm font-bold text-emerald-900">
                  Authentic Laboratory Report
                </div>
                <div className="text-xs text-emerald-800">
                  Issued by {data.labName}
                  {data.labRegistrationNo
                    ? ` (Reg: ${data.labRegistrationNo})`
                    : ''}
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Report ID</span>
                <span className="font-bold text-slate-900">
                  {data.reportNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  Patient ({data.qrPublicMode === 'masked' ? 'Privacy Masked' : 'Full'})
                </span>
                <span className="font-semibold text-slate-900">
                  {data.patientName} ({data.patientAge} {data.ageUnit},{' '}
                  {data.patientSex})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <span className="inline-flex items-center gap-1 font-semibold uppercase text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {data.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Reported On</span>
                <span className="text-slate-800">
                  {formatDateTime(data.reportedAt)}
                </span>
              </div>
              {data.verifiedByName && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Verified By</span>
                  <span className="text-slate-800">{data.verifiedByName}</span>
                </div>
              )}
            </div>

            <div>
              <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                Tests Included
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(data.testNames ?? []).map((name, i) => (
                  <span
                    key={`${name}-${i}`}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
