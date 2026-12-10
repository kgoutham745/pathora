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
  const isModern = tpl.preset === 'modern';
  const isCompact = tpl.preset === 'compact';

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

  const uniqueSampleTypes = Array.from(
    new Set(report.items.map((i) => i.sampleType).filter(Boolean))
  ).join(', ');

  const fontSizeClass =
    tpl.fontScale === 'compact'
      ? 'text-[10.5px]'
      : tpl.fontScale === 'large'
      ? 'text-[12.5px]'
      : 'text-[11.5px]';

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
        fontFamily: isModern
          ? 'var(--font-geist-sans), system-ui, sans-serif'
          : 'Georgia, "Times New Roman", Times, serif',
      }}
      className={cn(
        'a4-sheet mx-auto flex min-h-[297mm] w-full max-w-[210mm] flex-col justify-between bg-white text-slate-950 shadow-md ring-1 ring-slate-200',
        fontSizeClass
      )}
    >
      <div>
        {/* Digital Letterhead (hidden on Pre-Printed Paper mode) */}
        {report.useLetterhead && (
          <header className="mb-3">
            {isModern ? (
              <div
                style={{ backgroundColor: accent }}
                className="mb-3 flex items-center justify-between gap-4 rounded-xl px-4 py-3 text-white"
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
                    <h1 className="font-sans text-xl font-extrabold tracking-tight">
                      {lab?.name || 'Pathology Laboratory'}
                    </h1>
                    {lab?.tagline && (
                      <p className="text-[11px] text-white/90">{lab.tagline}</p>
                    )}
                    {lab?.address && (
                      <p className="mt-0.5 text-[10px] text-white/85">
                        {lab.address}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right text-[10px] leading-relaxed text-white/90">
                  {lab?.phone && <div>Helpline: {lab.phone}</div>}
                  {lab?.email && <div>Email: {lab.email}</div>}
                  {lab?.registrationNo && (
                    <div className="font-semibold">Reg: {lab.registrationNo}</div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-4 pb-2">
                <div className="flex items-center gap-3">
                  {logoSrc && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoSrc}
                      alt="Lab logo"
                      className="h-16 w-16 object-contain"
                    />
                  )}
                </div>

                <div className="text-right">
                  <h1
                    style={{
                      fontFamily:
                        'var(--font-geist-sans), Arial, Helvetica, sans-serif',
                      color: '#0f172a',
                    }}
                    className="text-2xl font-extrabold tracking-tight"
                  >
                    {lab?.name || 'Pathology Laboratory'}
                  </h1>
                  <div className="mt-1 space-y-0.5 text-[10px] leading-snug text-slate-800">
                    {lab?.address && <div>{lab.address}</div>}
                    {lab?.phone && <div>Helpline : {lab.phone}</div>}
                    {lab?.email && <div>Email : {lab.email}</div>}
                    {lab?.registrationNo && (
                      <div>Reg. No : {lab.registrationNo}</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Horizontal rule + Centered Boxed "LABORATORY TEST REPORT" badge */}
            <div className="relative mt-2 flex items-center justify-center">
              <div
                style={{ borderColor: isModern ? accent : '#1e293b' }}
                className="w-full border-t-[1.5px]"
              />
              <span
                style={{
                  borderColor: isModern ? accent : '#1e293b',
                  color: isModern ? accent : '#0f172a',
                }}
                className="absolute bg-white px-6 py-0.5 text-[11px] font-bold uppercase tracking-wider border rounded-sm"
              >
                Laboratory Test Report
              </span>
            </div>
          </header>
        )}

        {/* Patient & Sample Metadata + Top-Right QR Code */}
        <section className="mt-4 mb-3 flex items-start justify-between gap-3 border-b-[1.5px] border-slate-900 pb-3 text-[11px]">
          <div className="grid flex-1 grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex">
                <span className="w-24 shrink-0 text-slate-700">Regn Date</span>
                <span className="mr-1.5">:</span>
                <span className="font-medium">
                  {formatDateTime(report.createdAt)}
                </span>
              </div>
              <div className="flex">
                <span className="w-24 shrink-0 text-slate-700">Name</span>
                <span className="mr-1.5">:</span>
                <span className="font-bold uppercase text-slate-950">
                  {report.patientName}
                </span>
              </div>
              <div className="flex">
                <span className="w-24 shrink-0 text-slate-700">Regn No</span>
                <span className="mr-1.5">:</span>
                <span className="font-bold text-slate-950">
                  {report.reportNumber}
                </span>
              </div>
              <div className="flex">
                <span className="w-24 shrink-0 text-slate-700">Ref By</span>
                <span className="mr-1.5">:</span>
                <span className="uppercase">{report.referredBy || 'SELF'}</span>
              </div>
              <div className="flex">
                <span className="w-24 shrink-0 text-slate-700">Sample Type</span>
                <span className="mr-1.5">:</span>
                <span>{uniqueSampleTypes || '-'}</span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex">
                <span className="w-28 shrink-0 text-slate-700">
                  Sample Collection
                </span>
                <span className="mr-1.5">:</span>
                <span>{formatDateTime(report.sampleCollectedAt)}</span>
              </div>
              <div className="flex">
                <span className="w-28 shrink-0 text-slate-700">
                  Reported Date
                </span>
                <span className="mr-1.5">:</span>
                <span>{formatDateTime(report.reportedAt)}</span>
              </div>
              <div className="flex">
                <span className="w-28 shrink-0 text-slate-700">Age / Sex</span>
                <span className="mr-1.5">:</span>
                <span className="font-bold capitalize">
                  {report.patientAge} {report.ageUnit} / {report.patientSex}
                </span>
              </div>
              <div className="flex">
                <span className="w-28 shrink-0 text-slate-700">
                  Regn Centre
                </span>
                <span className="mr-1.5">:</span>
                <span className="truncate">
                  {lab?.tagline || lab?.name || '-'}
                </span>
              </div>
              <div className="flex">
                <span className="w-28 shrink-0 text-slate-700">
                  {report.patientPhone ? 'Contact' : 'Status'}
                </span>
                <span className="mr-1.5">:</span>
                <span className="uppercase">
                  {report.patientPhone || report.status}
                </span>
              </div>
            </div>
          </div>

          {settings.showQrCode && qrDataUrl && (
            <div className="shrink-0 pl-1 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt="Report Verification QR"
                className="h-16 w-16 border border-slate-300 p-0.5"
              />
            </div>
          )}
        </section>

        {/* Test Departments & Clinical Results */}
        <div className="space-y-4">
          {departments.map((dept, deptIdx) => (
            <div
              key={dept.department}
              className={cn(
                tpl.departmentPageBreaks && deptIdx > 0 && 'dept-page-break'
              )}
            >
              {departments.length > 1 && (
                <div
                  style={{ color: isModern ? accent : '#334155' }}
                  className="mb-1.5 text-[10px] font-bold uppercase tracking-widest"
                >
                  Department of {dept.department}
                </div>
              )}

              <div className="space-y-4">
                {dept.items.map((item) => {
                  const isNarrativeOnly = item.parameters.every(
                    (p) => p.inputType === 'rich_text' || p.inputType === 'text'
                  );

                  return (
                    <div key={item.id} className="avoid-break">
                      {/* Centered Underlined Test Panel Heading */}
                      <div className="mb-2 text-center">
                        <h3
                          style={isModern ? { color: accent } : undefined}
                          className="inline-block border-b border-slate-900 pb-0.5 text-[12.5px] font-bold uppercase tracking-wide text-slate-950"
                        >
                          {item.testName}
                        </h3>
                        {item.method && (
                          <div className="mt-0.5 text-[10px] italic text-slate-600">
                            Method : {item.method}
                          </div>
                        )}
                      </div>

                      {isNarrativeOnly ? (
                        <div className="space-y-2 border-y border-slate-200 py-2.5">
                          {item.parameters.map((param) => {
                            const val = item.values[param.key] ?? '';
                            if (!val.trim()) return null;
                            return (
                              <div key={param.id}>
                                <div className="text-[11px] font-bold text-slate-900">
                                  {param.name} :
                                </div>
                                <div className="mt-0.5 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-800">
                                  {val}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <table className="w-full border-collapse">
                          <thead>
                            <tr className="text-left text-[10.5px] font-bold uppercase tracking-wide text-slate-950">
                              <th className="w-[44%] pb-1.5 pr-2">
                                <span className="border-b border-slate-900 pb-0.5">
                                  TEST NAME
                                </span>
                              </th>
                              <th className="w-[26%] pb-1.5 px-2">
                                <span className="border-b border-slate-900 pb-0.5">
                                  RESULT
                                </span>
                              </th>
                              <th className="w-[30%] pb-1.5 pl-2">
                                <span className="border-b border-slate-900 pb-0.5">
                                  BIOLOGICAL REFERENCE INTERVAL
                                </span>
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {item.parameters.map((param) => {
                              if (param.inputType === 'section_header') {
                                return (
                                  <tr key={param.id}>
                                    <td
                                      colSpan={3}
                                      className="pt-2.5 pb-1 text-[11px] font-bold uppercase tracking-wide text-slate-800 underline underline-offset-2"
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
                                    <td colSpan={3} className="py-1.5">
                                      <div className="font-bold text-slate-900">
                                        {param.name} :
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

                              const rowPad = isCompact ? 'py-0.5' : 'py-1.5';

                              return (
                                <tr key={param.id} className="align-top">
                                  <td className={cn('pr-2 text-slate-900', rowPad)}>
                                    <div className="font-semibold">
                                      {param.name}
                                    </div>
                                  </td>
                                  <td className={cn('px-2', rowPad)}>
                                    <span className="mr-2 text-slate-700">:</span>
                                    <span
                                      className={cn(
                                        abnormal
                                          ? 'font-bold text-rose-700'
                                          : 'font-semibold text-slate-950'
                                      )}
                                    >
                                      {rawVal || '-'}
                                      {rawVal && param.unit
                                        ? ` ${param.unit}`
                                        : ''}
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
                                    </span>
                                  </td>
                                  <td
                                    className={cn(
                                      'pl-2 text-slate-800',
                                      rowPad
                                    )}
                                  >
                                    {refRule?.displayText
                                      ? `${refRule.displayText}${
                                          param.unit &&
                                          !refRule.displayText.includes(
                                            param.unit
                                          )
                                            ? ` ${param.unit}`
                                            : ''
                                        }`
                                      : '-'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}

                      {item.notes?.trim() && (
                        <div className="mt-2.5 text-[10.5px] leading-relaxed text-slate-800">
                          <div className="font-bold underline underline-offset-2">
                            Comments / Interpretation :
                          </div>
                          <div className="mt-1 whitespace-pre-wrap">
                            {item.notes}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 text-center text-[10px] font-semibold tracking-widest text-slate-500">
          *** End of Report ***
        </div>
      </div>

      {/* Footer: Optional Signatures + Stamp + Released Date */}
      <footer className="avoid-break mt-8 pt-4">
        <div className="flex items-end justify-between gap-4 pb-3">
          {/* Left: Registration / Accreditation & Optional Technician Signature */}
          <div className="min-w-[160px] space-y-2">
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
                <div className="text-[11px] font-bold uppercase text-slate-950">
                  {settings.technicianName || 'Lab Technician'}
                </div>
                <div className="text-[10px] uppercase text-slate-700">
                  {settings.technicianQualification || 'Lab Technologist'}
                </div>
              </div>
            )}
            {lab?.registrationNo && (
              <div className="text-[9.5px] font-medium text-slate-600">
                {lab.registrationNo}
              </div>
            )}
          </div>

          {/* Right: Optional Pathologist Signature */}
          <div className="min-w-[180px] text-right">
            {settings.showPathologistSignature && (
              <div className="flex flex-col items-end">
                {pathSigSrc && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pathSigSrc}
                    alt="Pathologist signature"
                    className="mb-1 h-11 object-contain"
                  />
                )}
                <div className="text-[11px] font-bold uppercase text-slate-950">
                  {report.verifiedByName ||
                    settings.pathologistName ||
                    'Pathologist'}
                </div>
                <div className="text-[10px] font-semibold uppercase text-slate-700">
                  {settings.pathologistQualification ||
                    'Consultant Pathologist'}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Metadata Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-1.5 text-[9.5px] text-slate-700">
          <div>
            <span className="font-bold">Released Date : </span>
            <span>
              {formatDateTime(report.verifiedAt || report.reportedAt)}
            </span>
          </div>
          <div className="font-medium">Page 1 of 1</div>
          <div className="text-right">
            {settings.showElectronicStamp && report.status === 'verified' ? (
              <span className="font-semibold text-emerald-700">
                Electronically Verified
              </span>
            ) : (
              <span>{settings.footerNote}</span>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
});
