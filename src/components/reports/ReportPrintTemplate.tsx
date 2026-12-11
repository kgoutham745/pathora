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
import { buildReportVerifyUrl, cn, formatReportDateTime } from '@/lib/utils';
import { SampleAccreditationSeal, SampleLabLogo } from './SampleLabLogo';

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

  const verifyUrl = buildReportVerifyUrl(report.verificationToken);

  useEffect(() => {
    if (settings.showQrCode) {
      QRCode.toDataURL(verifyUrl, {
        width: 240,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#000000', light: '#ffffff' },
      })
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(''));
    }
  }, [settings.showQrCode, verifyUrl]);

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

  const departments: Array<{ department: string; items: LabReport['items'] }> = [];
  for (const item of report.items) {
    const existing = departments.find((d) => d.department === item.department);
    if (existing) existing.items.push(item);
    else departments.push({ department: item.department, items: [item] });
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
          ? 'var(--font-geist-sans), Arial, Helvetica, sans-serif'
          : '"Times New Roman", Times, Georgia, serif',
      }}
      className={cn(
        'a4-sheet mx-auto flex min-h-[297mm] w-[210mm] lg:w-full lg:max-w-[210mm] flex-col justify-between bg-white text-black shadow-md ring-1 ring-slate-200',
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
                  {logoSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoSrc}
                      alt="Lab logo"
                      className="h-14 w-14 rounded-lg bg-white object-contain p-0.5"
                    />
                  ) : (
                    <SampleLabLogo className="h-14 w-14 rounded-lg" />
                  )}
                  <div>
                    <h1 className="font-sans text-xl font-bold tracking-tight">
                      {lab?.name || 'Pathology Diagnostic Centre'}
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
                  {lab?.phone && <div>Helpline : {lab.phone}</div>}
                  {lab?.email && <div>Email : {lab.email}</div>}
                  {lab?.registrationNo && (
                    <div className="font-semibold">
                      Reg. No : {lab.registrationNo}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-4 pb-1">
                <div className="shrink-0 pl-1">
                  {logoSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoSrc}
                      alt="Lab logo"
                      className="h-[64px] w-[64px] object-contain"
                    />
                  ) : (
                    <SampleLabLogo className="h-[64px] w-[64px]" />
                  )}
                </div>

                <div className="flex-1 text-right">
                  <h1
                    style={{
                      fontFamily: 'Arial, Helvetica, sans-serif',
                      color: '#000000',
                    }}
                    className="text-[22pt] font-bold leading-tight tracking-tight"
                  >
                    {lab?.name || 'Pathora Diagnostic Centre'}
                  </h1>
                  <div className="mt-1 space-y-0.5 text-[8.5pt] leading-[1.3] text-black">
                    {lab?.address && <div>{lab.address}</div>}
                    {lab?.phone && <div>Helpline : {lab.phone}</div>}
                    {lab?.email && <div>Email : {lab.email}</div>}
                    {lab?.registrationNo && <div>{lab.registrationNo}</div>}
                  </div>
                </div>
              </div>
            )}

            {/* Horizontal rule + Centered Boxed "LABORATORY TEST REPORT" */}
            <div className="relative mt-2.5 mb-3 flex items-center justify-center">
              <div
                style={{ borderColor: isModern ? accent : '#000000' }}
                className="w-full border-t"
              />
              <span
                style={{
                  borderColor: isModern ? accent : '#000000',
                  color: isModern ? accent : '#000000',
                  boxShadow: isModern ? 'none' : '2px 2px 0px #000000',
                }}
                className="absolute border bg-white px-7 py-0.5 text-[10pt] font-bold uppercase tracking-wide"
              >
                LABORATORY TEST REPORT
              </span>
            </div>
          </header>
        )}

        {/* Patient & Sample Metadata + Top-Right QR Code */}
        <section className="mt-4 mb-2.5 flex items-start justify-between gap-2 border-b border-black pb-2.5 text-[9pt] leading-[1.35]">
          <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-0.5">
            <div className="space-y-0.5">
              <div className="flex">
                <span className="w-[74px] shrink-0">Regn Date</span>
                <span className="mr-1.5">:</span>
                <span>
                  {formatReportDateTime(report.registeredAt || report.createdAt)}
                </span>
              </div>
              <div className="flex">
                <span className="w-[74px] shrink-0">Name</span>
                <span className="mr-1.5">:</span>
                <span className="font-bold uppercase">{report.patientName}</span>
              </div>
              <div className="flex">
                <span className="w-[74px] shrink-0">Regn No</span>
                <span className="mr-1.5">:</span>
                <span className="font-bold">{report.reportNumber}</span>
              </div>
              <div className="flex">
                <span className="w-[74px] shrink-0">Ref By</span>
                <span className="mr-1.5">:</span>
                <span className="uppercase">{report.referredBy || 'SELF'}</span>
              </div>
              <div className="flex">
                <span className="w-[74px] shrink-0">Sample Type</span>
                <span className="mr-1.5">:</span>
                <span>{uniqueSampleTypes || '-'}</span>
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="flex">
                <span className="w-[92px] shrink-0">Sample Collection</span>
                <span className="mr-1.5">:</span>
                <span>{formatReportDateTime(report.sampleCollectedAt)}</span>
              </div>
              <div className="flex">
                <span className="w-[92px] shrink-0">Print Date</span>
                <span className="mr-1.5">:</span>
                <span>{formatReportDateTime(report.reportedAt)}</span>
              </div>
              <div className="flex">
                <span className="w-[92px] shrink-0">Age / Sex</span>
                <span className="mr-1.5">:</span>
                <span className="font-bold capitalize">
                  {report.patientAge} {report.ageUnit} &nbsp;/&nbsp;{' '}
                  {report.patientSex}
                </span>
              </div>
              <div className="flex">
                <span className="w-[92px] shrink-0">Regn Centre</span>
                <span className="mr-1.5">:</span>
                <span className="truncate">
                  {lab?.tagline || lab?.name || '-'}
                </span>
              </div>
              <div className="flex">
                <span className="w-[92px] shrink-0">
                  {report.patientPhone ? 'Contact' : 'Ref no.'}
                </span>
                <span className="mr-1.5">:</span>
                <span>{report.patientPhone || ''}</span>
              </div>
              {(report.patientHeight?.trim() || report.patientWeight?.trim()) && (
                <div className="flex">
                  <span className="w-[92px] shrink-0">Height / Weight</span>
                  <span className="mr-1.5">:</span>
                  <span>
                    {[report.patientHeight?.trim(), report.patientWeight?.trim()]
                      .filter(Boolean)
                      .join(' / ')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {settings.showQrCode && qrDataUrl && (
            <div className="shrink-0 pl-1">
              <a
                href={verifyUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open Report Verification"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt="Report Verification QR"
                  className="h-[64px] w-[64px]"
                />
              </a>
            </div>
          )}
        </section>

        {/* Test Panels & Clinical Results */}
        <div className="space-y-4">
          {departments.map((dept, deptIdx) => (
            <div
              key={dept.department}
              className={cn(
                tpl.departmentPageBreaks && deptIdx > 0 && 'dept-page-break'
              )}
            >
              <div className="space-y-4">
                {dept.items.map((item) => {
                  const isNarrativeOnly = item.parameters.every(
                    (p) => p.inputType === 'rich_text' || p.inputType === 'text'
                  );

                  return (
                    <div key={item.id} className="avoid-break">
                      {/* Centered Bold Underlined Test Heading */}
                      <div className="mb-2 text-center">
                        <h3
                          style={isModern ? { color: accent } : undefined}
                          className="inline-block border-b border-black pb-[1px] text-[10.5pt] font-bold uppercase tracking-wide"
                        >
                          {item.testName}
                        </h3>
                      </div>

                      {isNarrativeOnly ? (
                        <div className="space-y-2 border-y border-slate-300 py-2">
                          {item.method && (
                            <div className="text-[8pt] italic text-slate-800">
                              Method : {item.method}
                            </div>
                          )}
                          {item.parameters.map((param) => {
                            const val = item.values[param.key] ?? '';
                            if (!val.trim()) return null;
                            return (
                              <div key={param.id}>
                                <div className="text-[9pt] font-bold">
                                  {param.name} :
                                </div>
                                <div className="mt-0.5 whitespace-pre-wrap text-[9pt] leading-relaxed">
                                  {val}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <table className="w-full border-collapse">
                          <thead>
                            <tr className="text-left text-[9pt] font-bold uppercase">
                              <th className="w-[44%] pb-1.5 pr-2">
                                <span className="border-b border-black pb-[1px]">
                                  TEST NAME
                                </span>
                              </th>
                              <th className="w-[24%] pb-1.5 px-2">
                                <span className="border-b border-black pb-[1px]">
                                  RESULT
                                </span>
                              </th>
                              <th className="w-[32%] pb-1.5 pl-2">
                                <span className="border-b border-black pb-[1px]">
                                  BIOLOGICAL REFERENCE INTERVAL
                                </span>
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {item.parameters.map((param, pIdx) => {
                              if (param.inputType === 'section_header') {
                                return (
                                  <tr key={param.id}>
                                    <td
                                      colSpan={3}
                                      className="pt-2.5 pb-1 text-[9pt] font-bold italic underline underline-offset-2"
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
                                      <div className="text-[9pt] font-bold">
                                        {param.name} :
                                      </div>
                                      <div className="whitespace-pre-wrap text-[9pt]">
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

                              const paramMethod =
                                param.method ||
                                (param.inputType === 'calculated'
                                  ? 'Calculation'
                                  : pIdx === 0
                                  ? item.method
                                  : undefined);

                              const refText = refRule?.displayText
                                ? `${refRule.displayText}${
                                    param.unit &&
                                    !refRule.displayText.includes(param.unit)
                                      ? ` ${param.unit}`
                                      : ''
                                  }`
                                : '-';

                              return (
                                <tr key={param.id} className="align-top">
                                  <td
                                    className={cn(
                                      'pr-2',
                                      isCompact ? 'py-0.5' : 'py-1.5'
                                    )}
                                  >
                                    <div className="text-[9pt] font-bold leading-snug">
                                      {param.name}
                                    </div>
                                    {paramMethod && (
                                      <div className="text-[7.5pt] italic leading-tight text-slate-800">
                                        Method : {paramMethod}
                                      </div>
                                    )}
                                  </td>

                                  <td
                                    className={cn(
                                      'px-2 text-[9.2pt]',
                                      isCompact ? 'py-0.5' : 'py-1.5'
                                    )}
                                  >
                                    <div className="flex items-baseline">
                                      <span className="mr-3">:</span>
                                      <span
                                        className={cn(
                                          abnormal
                                            ? 'font-bold text-black'
                                            : 'font-normal text-black'
                                        )}
                                      >
                                        {rawVal || '-'}
                                        {flag === 'high' && ' (H)'}
                                        {flag === 'low' && ' (L)'}
                                        {(flag === 'critical_high' ||
                                          flag === 'critical_low') &&
                                          ' (CRITICAL)'}
                                      </span>
                                    </div>
                                  </td>

                                  <td
                                    className={cn(
                                      'whitespace-pre-line pl-2 text-[9pt] leading-snug',
                                      isCompact ? 'py-0.5' : 'py-1.5'
                                    )}
                                  >
                                    {refText}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}

                      {item.notes?.trim() && (
                        <div className="mt-3 text-[8.8pt] leading-relaxed">
                          <div>Comments / Interpretation :</div>
                          <div className="my-1 border-t border-dashed border-slate-500" />
                          <div className="whitespace-pre-wrap">{item.notes}</div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Footer: Seal + Signatures + Released Date + Page */}
      <footer className="avoid-break mt-6 pt-3">
        <div className="flex items-end justify-between gap-4 pb-4">
          <div className="min-w-[160px] space-y-2">
            {settings.showTechnicianSignature && (
              <div>
                {techSigSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={techSigSrc}
                    alt="Technician signature"
                    className="mb-1 h-9 object-contain"
                  />
                ) : (
                  <div className="mb-1 inline-flex flex-col items-start">
                    <div
                      style={{
                        fontFamily:
                          '"Segoe Script", "Brush Script MT", "Apple Chancery", Georgia, "Times New Roman", serif',
                      }}
                      className="-rotate-1 text-[13.5pt] italic leading-tight text-slate-900"
                    >
                      {settings.technicianName?.trim() || 'Lab Technician'}
                    </div>
                    <svg
                      viewBox="0 0 96 6"
                      className="h-1.5 w-24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M1 4.5 Q 44 0.8 94 3.5"
                        stroke="#0f172a"
                        strokeWidth="1.1"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                )}
                <div className="text-[9pt] font-bold uppercase">
                  {settings.technicianName || 'Lab Technician'}
                </div>
                <div className="text-[8pt] uppercase">
                  {settings.technicianQualification || 'Lab Technologist'}
                </div>
              </div>
            )}

            <div className="flex flex-col items-start pl-4">
              <SampleAccreditationSeal className="h-9 w-9" />
              {lab?.registrationNo && (
                <div className="mt-0.5 text-[7.5pt] text-slate-800">
                  {lab.registrationNo}
                </div>
              )}
            </div>
          </div>

          <div className="min-w-[180px] text-left">
            {settings.showPathologistSignature && (
              <div className="inline-flex flex-col items-start">
                {pathSigSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pathSigSrc}
                    alt="Pathologist signature"
                    className="mb-1 h-10 object-contain"
                  />
                ) : (
                  <div className="mb-1 inline-flex flex-col items-start">
                    <div
                      style={{
                        fontFamily:
                          '"Segoe Script", "Brush Script MT", "Apple Chancery", Georgia, "Times New Roman", serif',
                      }}
                      className="-rotate-1 text-[14.5pt] italic leading-tight text-slate-900"
                    >
                      {report.verifiedByName?.trim() ||
                        settings.pathologistName?.trim() ||
                        'Pathologist'}
                    </div>
                    <svg
                      viewBox="0 0 110 6"
                      className="h-1.5 w-28"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M1 4.5 Q 50 0.8 108 3.5"
                        stroke="#0f172a"
                        strokeWidth="1.15"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                )}
                <div className="text-[9.5pt] font-bold uppercase">
                  {report.verifiedByName ||
                    settings.pathologistName ||
                    'Pathologist'}
                </div>
                <div className="text-[8.5pt] font-bold uppercase">
                  {settings.pathologistQualification ||
                    'CONSULTANT PATHOLOGIST'}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[8pt] text-black">
          <div>
            <span className="font-bold">Released Date</span>
            <span className="ml-3">
              {formatReportDateTime(report.verifiedAt || report.reportedAt)}
            </span>
          </div>
          <div>Page 1 of 1</div>
          <div className="text-right text-[7.5pt] text-slate-700">
            {settings.showElectronicStamp && report.status === 'verified'
              ? 'Electronically Verified'
              : settings.footerNote}
          </div>
        </div>
      </footer>
    </div>
  );
});
