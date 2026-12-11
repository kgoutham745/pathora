'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  FlaskConical,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/Skeleton';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { getOfflineDB } from '@/lib/offline/db';
import { formatDateTime, maskName } from '@/lib/utils';

interface VerificationPayload {
  valid: boolean;
  verified?: boolean;
  reportNumber?: string;
  status?: string;
  registeredAt?: string;
  sampleCollectedAt?: string;
  reportedAt?: string;
  verifiedAt?: string | null;
  verifiedByName?: string;
  labName?: string;
  labAddress?: string;
  labPhone?: string;
  labRegistrationNo?: string;
  patientName?: string;
  patientAge?: number;
  ageUnit?: string;
  patientSex?: string;
  testNames?: string[];
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
        if (isSupabaseConfigured() && UUID_REGEX.test(token)) {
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
          setData({ valid: false, verified: false });
          return;
        }

        const ctx = await db.labContext.get('current');
        setData({
          valid: true,
          verified: local.status === 'verified',
          reportNumber: local.reportNumber,
          status: local.status,
          registeredAt: local.registeredAt || local.createdAt,
          sampleCollectedAt: local.sampleCollectedAt,
          reportedAt: local.reportedAt,
          verifiedAt: local.verifiedAt,
          verifiedByName: local.verifiedByName,
          labName: ctx?.lab?.name ?? 'Diagnostic Lab',
          labAddress: ctx?.lab?.address ?? '',
          labPhone: ctx?.lab?.phone ?? '',
          labRegistrationNo: ctx?.lab?.registrationNo ?? '',
          patientName: maskName(local.patientName),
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

  const isVerified = Boolean(
    data?.valid && (data.verified ?? data.status === 'verified')
  );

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
              QR Authenticity &amp; Verification Status
            </div>
          </div>
        </div>

        {loading ? (
          <div className="space-y-4 py-4">
            <Skeleton className="h-16 w-full rounded-xl" />
            <div className="space-y-2.5 rounded-xl border border-slate-100 p-4">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        ) : !data || !data.valid ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-center">
            <ShieldAlert className="mx-auto h-8 w-8 text-rose-600" />
            <h1 className="mt-2 text-base font-bold text-rose-900">
              Not Verified — Report Not Found
            </h1>
            <p className="mt-1 text-xs text-rose-700">
              This QR code does not match any laboratory report on record. If the
              report was just saved offline, please try again once synced.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {isVerified ? (
              <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <ShieldCheck className="h-7 w-7 shrink-0 text-emerald-700" />
                <div>
                  <div className="text-sm font-bold text-emerald-900">
                    Verified Laboratory Report
                  </div>
                  <div className="text-xs text-emerald-800">
                    Issued by {data.labName}
                    {data.labRegistrationNo
                      ? ` (Reg: ${data.labRegistrationNo})`
                      : ''}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <Clock className="h-7 w-7 shrink-0 text-amber-700" />
                <div>
                  <div className="text-sm font-bold text-amber-900">
                    Report Not Verified
                  </div>
                  <div className="text-xs text-amber-800">
                    Issued by {data.labName} • Current status is{' '}
                    <span className="font-semibold uppercase">
                      {data.status || 'pending'}
                    </span>
                    . It has not been finalized and verified yet.
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Regn No</span>
                <span className="font-bold text-slate-900">
                  {data.reportNumber}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Patient Name (Masked)</span>
                <span className="font-semibold text-slate-900">
                  {data.patientName}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Age / Sex</span>
                <span className="capitalize text-slate-800">
                  {data.patientAge} {data.ageUnit}, {data.patientSex}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Verification Status</span>
                {isVerified ? (
                  <span className="inline-flex items-center gap-1 font-semibold uppercase text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold uppercase text-amber-700">
                    <Clock className="h-3.5 w-3.5" />
                    Not Verified ({data.status})
                  </span>
                )}
              </div>
              {data.registeredAt && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Registration Date</span>
                  <span className="text-slate-800">
                    {formatDateTime(data.registeredAt)}
                  </span>
                </div>
              )}
              {data.sampleCollectedAt && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Sample Collection</span>
                  <span className="text-slate-800">
                    {formatDateTime(data.sampleCollectedAt)}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">
                  {isVerified ? 'Verified Date' : 'Report Date'}
                </span>
                <span className="text-slate-800">
                  {formatDateTime(data.verifiedAt || data.reportedAt)}
                </span>
              </div>
              {isVerified && data.verifiedByName && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Verified By</span>
                  <span className="text-slate-800">{data.verifiedByName}</span>
                </div>
              )}
            </div>

            {data.testNames && data.testNames.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Tests Included
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.testNames.map((name, i) => (
                    <span
                      key={`${name}-${i}`}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
