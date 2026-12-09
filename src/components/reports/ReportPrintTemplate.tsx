'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  DEFAULT_LAB_SETTINGS,
  DEFAULT_TEMPLATE_CONFIG,
  LabRecord,
  LabReport,
} from '@/types/pathology';
import {
  computeValueFlag,
  isAbnormalFlag,
  resolveReferenceRange,
} from '@/lib/pathology/evaluator';
import { cacheImageAssetAsDataUrl } from '@/lib/offline/sync';
import { cn, formatDateTime } from '@/lib/utils';

interface ReportPrintTemplateProps {
  report: LabReport;
  lab: LabRecord | null;
}

export const ReportPrintTemplate = React.forwardRef<
  HTMLDivElement,
  ReportPrintTemplateProps
>(function ReportPrintTemplate({ report, lab }, ref) {
  const settings = lab?.settings ?? DEFAULT_LAB_SETTINGS;
  const tpl = lab?.templateConfig ?? DEFAULT_TEMPLATE_CONFIG;
  const accent = tpl.accentColor || '#0f766e';

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [logoSrc, setLogoSrc] = useState(lab?.logoUrl ?? '');
  const [techSigSrc, setTechSigSrc] = useState(
    settings.technicianSignatureUrl ?? ''
  );
  const [pathSigSrc, setPathSigSrc] = useState(
    settings.pathologistSignatureUrl ?? ''
  );

  useEffect(() => {
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      (typeof window !== 'undefined' ? window.location.origin : '');
    const verifyUrl = `${baseUrl}/verify/${report.verificationToken}`;
    if (settings.showQrCode) {
      QRCode.toDataURL(verifyUrl, {
        width: 160,
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' },
      })
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(''));
    }
  }, [report.verificationToken, settings.showQrCode]);

  useEffect(() => {
    let active = true;
    if (lab?.logoUrl) {
      cacheImageAssetAsDataUrl(lab.logoUrl).then((d) => {
        if (active && d) setLogoSrc(d);
      });
    } else {
      setLogoSrc('');
    }
    if (settings.technicianSignatureUrl) {
      cacheImageAssetAsDataUrl(settings.technicianSignatureUrl).then((d) => {
        if (active && d) setTechSigSrc(d);
      });
    } else {
      setTechSigSrc('');
    }
    if (settings.pathologistSignatureUrl) {
      cacheImageAssetAsDataUrl(settings.pathologistSignatureUrl).then((d) => {
        if (active && d) setPathSigSrc(d);
      });
    } else {
      setPathSigSrc('');
    }
    return () => {
      active = false;
    };
  }, [
    lab?.logoUrl,
    settings.pathologistSignatureUrl,
    settings.technicianSignatureUrl,
  ]);

  // Group items by department preserving order
  const departments: Array<{ department: string; items: LabReport['items'] }> = [];
  for (const item of report.items) {
    const existing = departments.find((d) => d.department === item.department);
    if (existing) {
      existing.items.push(item);
    } else {
      departments.push({ department: item.department, items: [item] });
    }
  }

  const fontSizeClass =
    tpl.fontScale === 'compact'
      ? 'text-[11px]'
      : tpl.fontScale === 'large'
      ? 'text-[13px]'
      : 'text-[12px]';

  const topPad = report.useLetterhead
    ? `${tpl.marginTopMm}mm`
    : `${tpl.prePrintedTopOffsetMm}mm`;
  const bottomPad = report.useLetterhead
    ? `${tpl.marginBottomMm}mm`
    : `${tpl.prePrintedBottomOffsetMm}mm`;

  return (
    <div
      ref={ref}
      style={{
        paddingTop: topPad,
        paddingBottom: bottomPad,
        paddingLeft: `${tpl.marginLeftMm}mm`,
        paddingRight: `${tpl.marginRightMm}mm`,
      }}
      className={cn(
        'a4-sheet mx-auto flex min-h-[297mm] w-full max-w-[210mm] flex-col justify-between bg-white text-slate-900 shadow-md ring-1 ring-slate-200',
        fontSizeClass
      )}
    >
      <div>
        {/* Digital Letterhead (hidden on Pre-Printed Paper mode) */}
        {report.useLetterhead && (
          <div
            style={{ borderColor: accent }}
            className={cn(
              'mb-4 flex items-center justify-between gap-4 pb-3',
              tpl.preset === 'modern'
                ? 'rounded-xl px-4 py-3 text-white'
                : 'border-b-2'
            )}
          >
            <div
              style={
                tpl.preset === 'modern' ? { backgroundColor: accent } : undefined
              }
              className={cn(
                'flex w-full items-center justify-between gap-4',
                tpl.preset === 'modern' && '-mx-4 -my-3 rounded-xl px-4 py-3'
              )}
            >
              <div className="flex items-center gap-3">
                {logoSrc && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoSrc}
                    alt="Lab logo"
                    className="h-14 w-14 rounded-lg bg-white object-contain p-0.5"
                  />
                )}
                <div>
                  <h1
                    style={
                      tpl.preset === 'modern' ? undefined : { color: accent }
                    }
                    className="text-xl font-extrabold tracking-tight"
                  >
                    {lab?.name || 'Pathology Laboratory'}
                  </h1>
                  {lab?.tagline && (
                    <p
                      className={cn(
                        'text-[11px] font-medium',
                        tpl.preset === 'modern'
                          ? 'text-white/90'
                          : 'text-slate-600'
                      )}
                    >
                      {lab.tagline}
                    </p>
                  )}
                  <p
                    className={cn(
                      'mt-0.5 text-[10px]',
                      tpl.preset === 'modern'
                        ? 'text-white/85'
                        : 'text-slate-500'
                    )}
                  >
                    {lab?.address}
                  </p>
                </div>
              </div>

              <div
                className={cn(
                  'text-right text-[10px] leading-relaxed',
                  tpl.preset === 'modern' ? 'text-white/90' : 'text-slate-600'
                )}
              >
                {lab?.phone && <div>Ph: {lab.phone}</div>}
                {lab?.email && <div>{lab.email}</div>}
                {lab?.registrationNo && (
                  <div className="font-semibold">Reg: {lab.registrationNo}</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Patient & Sample Metadata Box */}
        <div
          className={cn(
            'mb-4 grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-lg border px-3.5 py-2.5 text-[11px]',
            tpl.preset === 'modern'
              ? 'border-slate-200 bg-slate-50'
              : 'border-slate-300'
          )}
        >
          <div className="space-y-1">
            <div>
              <span className="font-semibold text-slate-500">Patient Name: </span>
              <span className="font-bold uppercase text-slate-900">
                {report.patientName}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-500">Age / Sex: </span>
              <span className="font-medium">
                {report.patientAge} {report.ageUnit} /{' '}
                <span className="capitalize">{report.patientSex}</span>
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-500">Referred By: </span>
              <span>{report.referredBy || 'Self'}</span>
            </div>
            {report.patientPhone && (
              <div>
                <span className="font-semibold text-slate-500">Contact: </span>
                <span>{report.patientPhone}</span>
              </div>
            )}
          </div>

          <div className="space-y-1 text-right">
            <div>
              <span className="font-semibold text-slate-500">Report ID: </span>
              <span className="font-bold text-slate-900">
                {report.reportNumber}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-500">Collected: </span>
              <span>{formatDateTime(report.sampleCollectedAt)}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-500">Reported: </span>
              <span>{formatDateTime(report.reportedAt)}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-500">Status: </span>
              <span className="font-semibold uppercase">
                {report.status}
              </span>
            </div>
          </div>
        </div>

        {/* Test Departments & Results */}
        <div className="space-y-4">
          {departments.map((dept, deptIdx) => (
            <div
              key={dept.department}
              className={cn(
                tpl.departmentPageBreaks && deptIdx > 0 && 'dept-page-break'
              )}
            >
              <div
                style={{
                  borderBottomColor: accent,
                  color: accent,
                }}
                className="mb-2 border-b pb-1 text-center text-xs font-bold uppercase tracking-wider"
              >
                Department of {dept.department}
              </div>

              <div className="space-y-4">
                {dept.items.map((item) => {
                  const isNarrativeOnly = item.parameters.every(
                    (p) => p.inputType === 'rich_text' || p.inputType === 'text'
                  );

                  return (
                    <div key={item.id} className="avoid-break">
                      <div className="mb-1.5 flex items-baseline justify-between">
                        <h3 className="text-[12px] font-bold text-slate-900">
                          {item.testName}
                        </h3>
                        <span className="text-[10px] text-slate-500">
                          {item.sampleType}
                          {item.method ? ` • ${item.method}` : ''}
                        </span>
                      </div>

                      {isNarrativeOnly ? (
                        <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                          {item.parameters.map((param) => {
                            const val = item.values[param.key] ?? '';
                            if (!val.trim()) return null;
                            return (
                              <div key={param.id}>
                                <div className="text-[11px] font-bold text-slate-700">
                                  {param.name}
                                </div>
                                <div className="whitespace-pre-wrap text-[11px] text-slate-800">
                                  {val}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <table className="w-full border-collapse">
                          <thead>
                            <tr
                              className={cn(
                                'border-y border-slate-300 text-left text-[10px] font-bold uppercase tracking-wide text-slate-600',
                                tpl.preset === 'modern' && 'bg-slate-100'
                              )}
                            >
                              <th className="py-1.5 pr-2">Test Parameter</th>
                              <th className="py-1.5 px-2">Result</th>
                              <th className="py-1.5 px-2">Unit</th>
                              <th className="py-1.5 pl-2 text-right">
                                Biological Ref. Interval
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {item.parameters.map((param) => {
                              if (param.inputType === 'section_header') {
                                return (
                                  <tr key={param.id} className="bg-slate-50/80">
                                    <td
                                      colSpan={4}
                                      className="py-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-700"
                                    >
                                      {param.name}
                                    </td>
                                  </tr>
                                );
                              }

                              const rawVal = item.values[param.key] ?? '';
                              if (
                                param.inputType === 'rich_text' &&
                                rawVal.trim()
                              ) {
                                return (
                                  <tr key={param.id}>
                                    <td colSpan={4} className="py-2">
                                      <div className="font-semibold text-slate-700">
                                        {param.name}
                                      </div>
                                      <div className="whitespace-pre-wrap text-slate-800">
                                        {rawVal}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              }

                              const refRule = resolveReferenceRange(
                                param.referenceRanges,
                                report.patientSex,
                                report.patientAge,
                                report.ageUnit
                              );
                              const flag = computeValueFlag(
                                param,
                                rawVal,
                                report.patientSex,
                                report.patientAge,
                                report.ageUnit
                              );
                              const abnormal = isAbnormalFlag(flag);

                              return (
                                <tr
                                  key={param.id}
                                  className={cn(
                                    tpl.preset === 'compact'
                                      ? 'leading-tight'
                                      : 'leading-normal'
                                  )}
                                >
                                  <td
                                    className={cn(
                                      'pr-2 text-slate-800',
                                      tpl.preset === 'compact' ? 'py-0.5' : 'py-1.5'
                                    )}
                                  >
                                    {param.name}
                                  </td>
                                  <td
                                    className={cn(
                                      'px-2',
                                      tpl.preset === 'compact' ? 'py-0.5' : 'py-1.5',
                                      abnormal
                                        ? 'font-bold text-rose-700'
                                        : 'font-semibold text-slate-900'
                                    )}
                                  >
                                    {rawVal || '-'}
                                    {flag === 'high' && (
                                      <span className="ml-1 text-[10px] font-bold">
                                        (H)
                                      </span>
                                    )}
                                    {flag === 'low' && (
                                      <span className="ml-1 text-[10px] font-bold">
                                        (L)
                                      </span>
                                    )}
                                    {(flag === 'critical_high' ||
                                      flag === 'critical_low') && (
                                      <span className="ml-1 rounded bg-rose-100 px-1 text-[9px] font-bold text-rose-800">
                                        CRITICAL
                                      </span>
                                    )}
                                    {flag === 'abnormal' && (
                                      <span className="ml-1 text-[10px] font-bold">
                                        *
                                      </span>
                                    )}
                                  </td>
                                  <td
                                    className={cn(
                                      'px-2 text-slate-500',
                                      tpl.preset === 'compact' ? 'py-0.5' : 'py-1.5'
                                    )}
                                  >
                                    {param.unit || ''}
                                  </td>
                                  <td
                                    className={cn(
                                      'pl-2 text-right text-slate-600',
                                      tpl.preset === 'compact' ? 'py-0.5' : 'py-1.5'
                                    )}
                                  >
                                    {refRule?.displayText || '-'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}

                      {item.notes?.trim() && (
                        <p className="mt-1.5 text-[10px] italic text-slate-600">
                          <strong>Interpretation / Note:</strong> {item.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 border-t border-dashed border-slate-300 pt-2 text-center text-[10px] font-semibold tracking-wider text-slate-400">
          *** END OF REPORT ***
        </div>
      </div>

      {/* Footer: Optional Signatures + QR Verification + Note */}
      <div className="avoid-break mt-8 pt-4">
        <div className="flex items-end justify-between gap-4 border-t border-slate-200 pt-4">
          {/* Technician Signature (Optional) */}
          <div className="min-w-[140px]">
            {settings.showTechnicianSignature && (
              <div>
                {techSigSrc && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={techSigSrc}
                    alt="Technician signature"
                    className="mb-1 h-10 object-contain"
                  />
                )}
                <div className="border-t border-slate-300 pt-1 text-[11px] font-bold text-slate-800">
                  {settings.technicianName || 'Lab Technician'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {settings.technicianQualification || 'Lab Technologist'}
                </div>
              </div>
            )}
          </div>

          {/* QR Verification Code */}
          {settings.showQrCode && qrDataUrl && (
            <div className="flex flex-col items-center text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt="Report Verification QR"
                className="h-16 w-16 rounded border border-slate-200 p-0.5"
              />
              <span className="mt-0.5 text-[9px] text-slate-500">
                Scan to Verify Report
              </span>
            </div>
          )}

          {/* Pathologist Signature (Optional) */}
          <div className="min-w-[140px] text-right">
            {settings.showPathologistSignature && (
              <div className="flex flex-col items-end">
                {pathSigSrc && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pathSigSrc}
                    alt="Pathologist signature"
                    className="mb-1 h-10 object-contain"
                  />
                )}
                <div className="w-full border-t border-slate-300 pt-1 text-[11px] font-bold text-slate-800">
                  {report.verifiedByName ||
                    settings.pathologistName ||
                    'Pathologist'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {settings.pathologistQualification || 'Consultant Pathologist'}
                </div>
              </div>
            )}
          </div>
        </div>

        {(settings.showElectronicStamp || settings.footerNote) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[9px] text-slate-500">
            <span>{settings.footerNote}</span>
            {settings.showElectronicStamp && report.status === 'verified' && (
              <span className="font-semibold text-emerald-700">
                Electronically Verified • {formatDateTime(report.verifiedAt)}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
