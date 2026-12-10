/* eslint-disable jsx-a11y/alt-text */
'use client';

import React from 'react';
import {
  Circle,
  Document,
  Image,
  Link,
  Page,
  Path,
  Rect,
  StyleSheet,
  Svg,
  Text,
  View,
  pdf,
} from '@react-pdf/renderer';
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
import { buildReportVerifyUrl, formatReportDateTime } from '@/lib/utils';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Times-Roman',
    fontSize: 9,
    color: '#000000',
    backgroundColor: '#ffffff',
    flexDirection: 'column',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 2,
  },
  modernHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 6,
    padding: 10,
    marginBottom: 6,
  },
  logo: {
    width: 56,
    height: 56,
    objectFit: 'contain',
  },
  headerRight: {
    flex: 1,
    paddingLeft: 16,
    alignItems: 'flex-end',
  },
  labName: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 22,
    color: '#000000',
    lineHeight: 1.1,
    textAlign: 'right',
  },
  labContactLine: {
    fontFamily: 'Times-Roman',
    fontSize: 8,
    color: '#000000',
    marginTop: 1.5,
    textAlign: 'right',
  },
  titleDividerWrap: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 10,
  },
  titleRule: {
    width: '100%',
    borderBottomWidth: 1,
    borderColor: '#000000',
    marginBottom: -9.5,
  },
  titleBadge: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 2.2,
    borderBottomWidth: 2.2,
    borderColor: '#000000',
    paddingVertical: 2.5,
    paddingHorizontal: 22,
    fontFamily: 'Times-Bold',
    fontSize: 9.5,
    letterSpacing: 0.6,
    color: '#000000',
  },
  patientSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderColor: '#000000',
    paddingBottom: 7,
    marginBottom: 10,
  },
  patientColsWrap: {
    flexDirection: 'row',
    flex: 1,
    gap: 8,
    marginRight: 6,
  },
  patientColLeft: {
    width: '47%',
    gap: 2.5,
  },
  patientColMid: {
    width: '51%',
    gap: 2.5,
  },
  metaRow: {
    flexDirection: 'row',
    fontSize: 8.8,
    lineHeight: 1.25,
  },
  metaLabelLeft: {
    width: 54,
    color: '#000000',
  },
  metaLabelMid: {
    width: 72,
    color: '#000000',
  },
  metaColon: {
    width: 8,
    color: '#000000',
  },
  metaValBold: {
    flex: 1,
    fontFamily: 'Times-Bold',
    color: '#000000',
  },
  metaVal: {
    flex: 1,
    fontFamily: 'Times-Roman',
    color: '#000000',
  },
  qrBox: {
    width: 54,
    height: 54,
    flexShrink: 0,
  },
  qrImg: {
    width: 54,
    height: 54,
  },
  testTitleWrap: {
    alignItems: 'center',
    marginTop: 2,
    marginBottom: 6,
  },
  testTitle: {
    fontFamily: 'Times-Bold',
    fontSize: 10,
    borderBottomWidth: 1,
    borderColor: '#000000',
    paddingBottom: 1,
    color: '#000000',
  },
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 5,
    marginBottom: 2,
    fontFamily: 'Times-Bold',
    fontSize: 8.8,
  },
  colTest: { width: '44%', paddingRight: 6 },
  colResult: { width: '24%', paddingHorizontal: 4 },
  colRef: { width: '32%', paddingLeft: 4 },
  colHeaderText: {
    textDecoration: 'underline',
    color: '#000000',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 3.5,
    fontSize: 9,
  },
  sectionHeaderRow: {
    paddingTop: 6,
    paddingBottom: 2,
    fontFamily: 'Times-BoldItalic',
    fontSize: 9,
    textDecoration: 'underline',
    color: '#000000',
  },
  paramName: {
    fontFamily: 'Times-Bold',
    fontSize: 9,
    color: '#000000',
  },
  paramMethod: {
    fontFamily: 'Times-Italic',
    fontSize: 7.5,
    color: '#1e293b',
    marginTop: 1,
  },
  resultWrap: {
    flexDirection: 'row',
  },
  resultColon: {
    width: 12,
    color: '#000000',
  },
  abnormalVal: {
    fontFamily: 'Times-Bold',
    fontSize: 9,
    color: '#000000',
  },
  normalVal: {
    fontFamily: 'Times-Roman',
    fontSize: 9,
    color: '#000000',
  },
  narrativeBox: {
    borderTopWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: '#cbd5e1',
    paddingVertical: 6,
    gap: 4,
  },
  commentsWrap: {
    marginTop: 10,
    fontSize: 8.6,
    lineHeight: 1.4,
    color: '#000000',
  },
  commentsTitle: {
    fontFamily: 'Times-Roman',
    fontSize: 8.8,
    marginBottom: 3,
  },
  commentsRule: {
    borderBottomWidth: 0.75,
    borderStyle: 'dashed',
    borderColor: '#475569',
    marginBottom: 4,
  },
  sigSection: {
    paddingTop: 14,
    marginTop: 10,
  },
  sigRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  sigBlockLeft: {
    width: '45%',
  },
  sigBlockRight: {
    width: '45%',
    alignItems: 'flex-start',
    paddingLeft: 40,
  },
  sigImage: {
    height: 30,
    width: 96,
    objectFit: 'contain',
    marginBottom: 2,
  },
  defaultSigWrap: {
    marginBottom: 3,
  },
  defaultSigText: {
    fontFamily: 'Times-Italic',
    fontSize: 13.5,
    color: '#0f172a',
    lineHeight: 1.05,
  },
  sigName: {
    fontFamily: 'Times-Bold',
    fontSize: 9.2,
    color: '#000000',
  },
  sigQual: {
    fontFamily: 'Times-Bold',
    fontSize: 8.3,
    color: '#000000',
  },
  fixedPageFooter: {
    position: 'absolute',
    bottom: 14,
    left: 34,
    right: 34,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.8,
    color: '#000000',
  },
});

const mmToPt = (mm: number) => mm * 2.83465;

interface PdfBundleAssets {
  verifyUrl: string;
  qrDataUrl: string;
  logoDataUrl: string;
  techSigDataUrl: string;
  pathSigDataUrl: string;
}

function PdfPathoraLogo() {
  return (
    <View style={{ width: 56, height: 56 }}>
      <Svg width={56} height={56} viewBox="0 0 128 128">
        <Rect x="0" y="0" width="128" height="128" rx="28" ry="28" fill="#0f766e" />
        <Path
          d="M44 30h40M52 30v26l-18 32a12 12 0 0 0 10.4 18h39.2A12 12 0 0 0 94 88L76 56V30"
          stroke="#ffffff"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Path
          d="M41 78h46"
          stroke="#99f6e4"
          strokeWidth="7"
          strokeLinecap="round"
          fill="none"
        />
        <Circle cx="58" cy="91" r="4" fill="#99f6e4" />
        <Circle cx="72" cy="87" r="3" fill="#ffffff" />
      </Svg>
    </View>
  );
}

function PdfAccreditationSeal() {
  return (
    <Svg width={28} height={28} viewBox="0 0 64 64">
      <Circle cx="32" cy="32" r="28" fill="none" stroke="#334155" strokeWidth="2" />
      <Circle cx="32" cy="32" r="21" fill="none" stroke="#334155" strokeWidth="1.2" />
      <Path
        d="M32 14v36M14 32h36M20 20l24 24M44 20L20 44"
        stroke="#475569"
        strokeWidth="1.4"
      />
      <Circle cx="32" cy="32" r="8" fill="#ffffff" stroke="#334155" strokeWidth="1.5" />
      <Path d="M28 32h8M32 28v8" stroke="#334155" strokeWidth="1.8" />
    </Svg>
  );
}

function PathoraPdfDocument({
  report,
  lab,
  assets,
}: {
  report: LabReport;
  lab: LabRecord | null;
  assets: PdfBundleAssets;
}) {
  const settings = lab?.settings ?? DEFAULT_LAB_SETTINGS;
  const tpl = lab?.templateConfig ?? DEFAULT_TEMPLATE_CONFIG;
  const accent = tpl.accentColor || '#0f766e';
  const isModern = tpl.preset === 'modern';
  const isCompact = tpl.preset === 'compact';

  const departments: Array<{ department: string; items: LabReport['items'] }> = [];
  for (const item of report.items) {
    const existing = departments.find((d) => d.department === item.department);
    if (existing) existing.items.push(item);
    else departments.push({ department: item.department, items: [item] });
  }

  const uniqueSampleTypes = Array.from(
    new Set(report.items.map((i) => i.sampleType).filter(Boolean))
  ).join(', ');

  const paddingTop = mmToPt(
    report.useLetterhead ? tpl.marginTopMm : tpl.prePrintedTopOffsetMm
  );
  const paddingBottom = mmToPt(
    report.useLetterhead ? tpl.marginBottomMm + 8 : tpl.prePrintedBottomOffsetMm + 8
  );
  const padLeft = mmToPt(tpl.marginLeftMm);
  const padRight = mmToPt(tpl.marginRightMm);

  return (
    <Document title={`Report-${report.reportNumber}`}>
      <Page
        size="A4"
        style={[
          styles.page,
          {
            paddingTop,
            paddingBottom,
            paddingLeft: padLeft,
            paddingRight: padRight,
            fontFamily: isModern ? 'Helvetica' : 'Times-Roman',
          },
        ]}
      >
        {/* Fixed Repeating Top Header + Metadata + QR on Every Page */}
        <View fixed>
          {report.useLetterhead && (
            <View>
              {isModern ? (
                <View style={[styles.modernHeader, { backgroundColor: accent }]}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      maxWidth: '65%',
                    }}
                  >
                    {assets.logoDataUrl ? (
                      <Image src={assets.logoDataUrl} style={styles.logo} />
                    ) : (
                      <PdfPathoraLogo />
                    )}
                    <View>
                      <Text
                        style={[
                          styles.labName,
                          { color: '#ffffff', fontSize: 16, textAlign: 'left' },
                        ]}
                      >
                        {lab?.name || 'Pathora Diagnostic Centre'}
                      </Text>
                      {lab?.tagline ? (
                        <Text
                          style={[
                            styles.labContactLine,
                            { color: '#f8fafc', textAlign: 'left' },
                          ]}
                        >
                          {lab.tagline}
                        </Text>
                      ) : null}
                      {lab?.address ? (
                        <Text
                          style={[
                            styles.labContactLine,
                            { color: '#f1f5f9', textAlign: 'left' },
                          ]}
                        >
                          {lab.address}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end', maxWidth: '34%' }}>
                    {lab?.phone ? (
                      <Text
                        style={[styles.labContactLine, { color: '#ffffff' }]}
                      >
                        Helpline : {lab.phone}
                      </Text>
                    ) : null}
                    {lab?.email ? (
                      <Text
                        style={[styles.labContactLine, { color: '#ffffff' }]}
                      >
                        Email : {lab.email}
                      </Text>
                    ) : null}
                    {lab?.registrationNo ? (
                      <Text
                        style={[styles.labContactLine, { color: '#ffffff' }]}
                      >
                        {lab.registrationNo}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ) : (
                <View style={styles.headerRow}>
                  <View style={{ paddingLeft: 4 }}>
                    {assets.logoDataUrl ? (
                      <Image src={assets.logoDataUrl} style={styles.logo} />
                    ) : (
                      <PdfPathoraLogo />
                    )}
                  </View>
                  <View style={styles.headerRight}>
                    <Text style={styles.labName}>
                      {lab?.name || 'Pathora Diagnostic Centre'}
                    </Text>
                    {lab?.address ? (
                      <Text style={styles.labContactLine}>{lab.address}</Text>
                    ) : null}
                    {lab?.phone ? (
                      <Text style={styles.labContactLine}>
                        Helpline : {lab.phone}
                      </Text>
                    ) : null}
                    {lab?.email ? (
                      <Text style={styles.labContactLine}>
                        Email : {lab.email}
                      </Text>
                    ) : null}
                    {lab?.registrationNo ? (
                      <Text style={styles.labContactLine}>
                        {lab.registrationNo}
                      </Text>
                    ) : null}
                  </View>
                </View>
              )}

              <View style={styles.titleDividerWrap}>
                <View
                  style={[
                    styles.titleRule,
                    isModern ? { borderColor: accent } : {},
                  ]}
                />
                <Text
                  style={[
                    styles.titleBadge,
                    isModern ? { borderColor: accent, color: accent } : {},
                  ]}
                >
                  LABORATORY TEST REPORT
                </Text>
              </View>
            </View>
          )}

          {/* Patient & Sample Metadata + Top-Right QR */}
          <View style={styles.patientSection}>
            <View style={styles.patientColsWrap}>
              <View style={styles.patientColLeft}>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelLeft}>Regn Date</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>
                    {formatReportDateTime(report.registeredAt || report.createdAt)}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelLeft}>Name</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaValBold}>
                    {report.patientName.toUpperCase()}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelLeft}>Regn No</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaValBold}>{report.reportNumber}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelLeft}>Ref By</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>
                    {(report.referredBy || 'SELF').toUpperCase()}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelLeft}>Sample Type</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>{uniqueSampleTypes || '-'}</Text>
                </View>
              </View>

              <View style={styles.patientColMid}>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelMid}>Sample Collection</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>
                    {formatReportDateTime(report.sampleCollectedAt)}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelMid}>Print Date</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>
                    {formatReportDateTime(report.reportedAt)}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelMid}>Age / Sex</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaValBold}>
                    {report.patientAge} {report.ageUnit} /{' '}
                    {report.patientSex.charAt(0).toUpperCase() +
                      report.patientSex.slice(1)}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelMid}>Regn Centre</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>
                    {lab?.tagline || lab?.name || '-'}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelMid}>
                    {report.patientPhone ? 'Contact' : 'Ref no.'}
                  </Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>{report.patientPhone || ''}</Text>
                </View>
                {report.patientHeight?.trim() || report.patientWeight?.trim() ? (
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabelMid}>Height / Weight</Text>
                    <Text style={styles.metaColon}>:</Text>
                    <Text style={styles.metaVal}>
                      {[report.patientHeight?.trim(), report.patientWeight?.trim()]
                        .filter(Boolean)
                        .join(' / ')}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {settings.showQrCode && assets.qrDataUrl ? (
              <View style={styles.qrBox}>
                <Link src={assets.verifyUrl}>
                  <Image src={assets.qrDataUrl} style={styles.qrImg} />
                </Link>
              </View>
            ) : null}
          </View>
        </View>

        {/* Flowable Clinical Test Body */}
        <View style={{ flex: 1 }}>
          {departments.map((dept, deptIdx) => (
            <View
              key={dept.department}
              break={tpl.departmentPageBreaks && deptIdx > 0}
              style={{ marginBottom: 6 }}
            >
              {dept.items.map((item) => {
                const isNarrativeOnly = item.parameters.every(
                  (p) => p.inputType === 'rich_text' || p.inputType === 'text'
                );

                return (
                  <View key={item.id} style={{ marginBottom: 10 }}>
                    <View style={styles.testTitleWrap}>
                      <Text
                        style={[
                          styles.testTitle,
                          isModern ? { color: accent, borderColor: accent } : {},
                        ]}
                      >
                        {item.testName.toUpperCase()}
                      </Text>
                    </View>

                    {isNarrativeOnly ? (
                      <View style={styles.narrativeBox}>
                        {item.method ? (
                          <Text style={styles.paramMethod}>
                            Method : {item.method}
                          </Text>
                        ) : null}
                        {item.parameters.map((param) => {
                          const val = item.values[param.key] ?? '';
                          if (!val.trim()) return null;
                          return (
                            <View key={param.id}>
                              <Text style={{ fontFamily: 'Times-Bold', fontSize: 9 }}>
                                {param.name} :
                              </Text>
                              <Text style={{ fontSize: 9 }}>{val}</Text>
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <View>
                        <View style={styles.tableHeader}>
                          <Text style={[styles.colTest, styles.colHeaderText]}>
                            TEST NAME
                          </Text>
                          <Text style={[styles.colResult, styles.colHeaderText]}>
                            RESULT
                          </Text>
                          <Text style={[styles.colRef, styles.colHeaderText]}>
                            BIOLOGICAL REFERENCE INTERVAL
                          </Text>
                        </View>

                        {item.parameters.map((param, pIdx) => {
                          if (param.inputType === 'section_header') {
                            return (
                              <View
                                key={param.id}
                                style={styles.sectionHeaderRow}
                              >
                                <Text>{param.name}</Text>
                              </View>
                            );
                          }

                          const rawVal = item.values[param.key] ?? '';
                          if (param.inputType === 'rich_text' && rawVal.trim()) {
                            return (
                              <View key={param.id} style={{ paddingVertical: 4 }}>
                                <Text
                                  style={{ fontFamily: 'Times-Bold', fontSize: 9 }}
                                >
                                  {param.name} :
                                </Text>
                                <Text style={{ fontSize: 9 }}>{rawVal}</Text>
                              </View>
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

                          const refDisplay = refRule?.displayText
                            ? `${refRule.displayText}${
                                param.unit &&
                                !refRule.displayText.includes(param.unit)
                                  ? ` ${param.unit}`
                                  : ''
                              }`
                            : '-';

                          return (
                            <View
                              key={param.id}
                              wrap={false}
                              style={[
                                styles.tableRow,
                                isCompact ? { paddingVertical: 2 } : {},
                              ]}
                            >
                              <View style={styles.colTest}>
                                <Text style={styles.paramName}>{param.name}</Text>
                                {paramMethod ? (
                                  <Text style={styles.paramMethod}>
                                    Method : {paramMethod}
                                  </Text>
                                ) : null}
                              </View>

                              <View style={[styles.colResult, styles.resultWrap]}>
                                <Text style={styles.resultColon}>:</Text>
                                <Text
                                  style={
                                    abnormal
                                      ? styles.abnormalVal
                                      : styles.normalVal
                                  }
                                >
                                  {rawVal || '-'}
                                  {flag === 'high' ? ' (H)' : ''}
                                  {flag === 'low' ? ' (L)' : ''}
                                  {flag === 'critical_high' ||
                                  flag === 'critical_low'
                                    ? ' (CRITICAL)'
                                    : ''}
                                </Text>
                              </View>

                              <Text style={styles.colRef}>{refDisplay}</Text>
                            </View>
                          );
                        })}
                      </View>
                    )}

                    {item.notes?.trim() ? (
                      <View style={styles.commentsWrap} wrap={false}>
                        <Text style={styles.commentsTitle}>
                          Comments / Interpretation :
                        </Text>
                        <View style={styles.commentsRule} />
                        <Text>{item.notes}</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}

          {/* Seal & Signatures at End of Clinical Content */}
          <View style={styles.sigSection} wrap={false}>
            <View style={styles.sigRow}>
              <View style={styles.sigBlockLeft}>
                {settings.showTechnicianSignature ? (
                  <View style={{ marginBottom: 6 }}>
                    {assets.techSigDataUrl ? (
                      <Image
                        src={assets.techSigDataUrl}
                        style={styles.sigImage}
                      />
                    ) : (
                      <View style={styles.defaultSigWrap}>
                        <Text style={styles.defaultSigText}>
                          {settings.technicianName?.trim() || 'Lab Technician'}
                        </Text>
                        <Svg width={82} height={6} viewBox="0 0 96 6">
                          <Path
                            d="M1 4.5 Q 44 0.8 94 3.5"
                            stroke="#0f172a"
                            strokeWidth="1.1"
                            strokeLinecap="round"
                            fill="none"
                          />
                        </Svg>
                      </View>
                    )}
                    <Text style={styles.sigName}>
                      {(
                        settings.technicianName || 'Lab Technician'
                      ).toUpperCase()}
                    </Text>
                    <Text style={styles.sigQual}>
                      {(
                        settings.technicianQualification || 'Lab Technologist'
                      ).toUpperCase()}
                    </Text>
                  </View>
                ) : null}

                <View style={{ paddingLeft: 12 }}>
                  <PdfAccreditationSeal />
                  {lab?.registrationNo ? (
                    <Text style={{ fontSize: 7.5, color: '#1e293b', marginTop: 2 }}>
                      {lab.registrationNo}
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.sigBlockRight}>
                {settings.showPathologistSignature ? (
                  <View>
                    {assets.pathSigDataUrl ? (
                      <Image
                        src={assets.pathSigDataUrl}
                        style={styles.sigImage}
                      />
                    ) : (
                      <View style={styles.defaultSigWrap}>
                        <Text style={styles.defaultSigText}>
                          {report.verifiedByName?.trim() ||
                            settings.pathologistName?.trim() ||
                            'Pathologist'}
                        </Text>
                        <Svg width={94} height={6} viewBox="0 0 110 6">
                          <Path
                            d="M1 4.5 Q 50 0.8 108 3.5"
                            stroke="#0f172a"
                            strokeWidth="1.15"
                            strokeLinecap="round"
                            fill="none"
                          />
                        </Svg>
                      </View>
                    )}
                    <Text style={styles.sigName}>
                      {(
                        report.verifiedByName ||
                        settings.pathologistName ||
                        'Pathologist'
                      ).toUpperCase()}
                    </Text>
                    <Text style={styles.sigQual}>
                      {(
                        settings.pathologistQualification ||
                        'CONSULTANT PATHOLOGIST'
                      ).toUpperCase()}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        </View>

        {/* Fixed Repeating Bottom Bar on Every Page */}
        <View
          style={[
            styles.fixedPageFooter,
            { left: padLeft, right: padRight },
          ]}
          fixed
        >
          <Text>
            <Text style={{ fontFamily: 'Times-Bold' }}>Released Date</Text>
            {'   '}
            {formatReportDateTime(report.verifiedAt || report.reportedAt)}
          </Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `Page ${pageNumber} of ${totalPages}`
            }
          />
          <Text style={{ fontSize: 7.5, color: '#475569' }}>
            {settings.showElectronicStamp && report.status === 'verified'
              ? 'Electronically Verified'
              : ''}
          </Text>
        </View>
      </Page>
    </Document>
  );
}

export async function generateReportPdfBlob(
  report: LabReport,
  lab: LabRecord | null
): Promise<Blob> {
  const settings = lab?.settings ?? DEFAULT_LAB_SETTINGS;
  const verifyUrl = buildReportVerifyUrl(report.verificationToken);

  const [qrDataUrl, logoDataUrl, techSigDataUrl, pathSigDataUrl] =
    await Promise.all([
      settings.showQrCode
        ? QRCode.toDataURL(verifyUrl, {
            width: 240,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: { dark: '#000000', light: '#ffffff' },
          }).catch(() => '')
        : Promise.resolve(''),
      lab?.logoUrl ? cacheImageAssetAsDataUrl(lab.logoUrl) : Promise.resolve(''),
      settings.technicianSignatureUrl
        ? cacheImageAssetAsDataUrl(settings.technicianSignatureUrl)
        : Promise.resolve(''),
      settings.pathologistSignatureUrl
        ? cacheImageAssetAsDataUrl(settings.pathologistSignatureUrl)
        : Promise.resolve(''),
    ]);

  return pdf(
    <PathoraPdfDocument
      report={report}
      lab={lab}
      assets={{ verifyUrl, qrDataUrl, logoDataUrl, techSigDataUrl, pathSigDataUrl }}
    />
  ).toBlob();
}
