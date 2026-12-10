/* eslint-disable jsx-a11y/alt-text */
'use client';

import React from 'react';
import {
  Document,
  Image,
  Page,
  StyleSheet,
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
import { formatDateTime } from '@/lib/utils';

const styles = StyleSheet.create({
  page: {
    fontFamily: 'Times-Roman',
    fontSize: 9.5,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 6,
  },
  modernHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 6,
    padding: 10,
    marginBottom: 8,
  },
  logo: {
    width: 48,
    height: 48,
    objectFit: 'contain',
  },
  headerRight: {
    textAlign: 'right',
    maxWidth: '72%',
  },
  labName: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 17,
    color: '#0f172a',
  },
  labContactLine: {
    fontFamily: 'Times-Roman',
    fontSize: 8.5,
    color: '#1e293b',
    marginTop: 1.5,
  },
  titleDividerWrap: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 10,
  },
  titleRule: {
    width: '100%',
    borderBottomWidth: 1.25,
    borderColor: '#1e293b',
    marginBottom: -9,
  },
  titleBadge: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#1e293b',
    paddingVertical: 2.5,
    paddingHorizontal: 18,
    fontFamily: 'Times-Bold',
    fontSize: 9.5,
    letterSpacing: 0.8,
  },
  patientSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1.25,
    borderColor: '#0f172a',
    paddingBottom: 8,
    marginBottom: 10,
  },
  patientColsWrap: {
    flexDirection: 'row',
    flex: 1,
    gap: 10,
  },
  patientCol: {
    width: '49%',
    gap: 3,
  },
  metaRow: {
    flexDirection: 'row',
    fontSize: 8.8,
  },
  metaLabelLeft: {
    width: 58,
    color: '#334155',
  },
  metaLabelMid: {
    width: 74,
    color: '#334155',
  },
  metaColon: {
    width: 8,
    color: '#334155',
  },
  metaValBold: {
    flex: 1,
    fontFamily: 'Times-Bold',
  },
  metaVal: {
    flex: 1,
    fontFamily: 'Times-Roman',
  },
  qrImg: {
    width: 52,
    height: 52,
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    padding: 1.5,
    marginLeft: 6,
  },
  deptLabel: {
    fontFamily: 'Times-Bold',
    fontSize: 8.5,
    color: '#334155',
    marginBottom: 4,
    letterSpacing: 0.8,
  },
  testTitleWrap: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 6,
  },
  testTitle: {
    fontFamily: 'Times-Bold',
    fontSize: 10.5,
    borderBottomWidth: 1,
    borderColor: '#0f172a',
    paddingBottom: 1.5,
  },
  testMethod: {
    fontFamily: 'Times-Italic',
    fontSize: 8.5,
    color: '#475569',
    marginTop: 2,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 4,
    marginBottom: 2,
    fontFamily: 'Times-Bold',
    fontSize: 8.8,
  },
  colTest: { width: '44%', paddingRight: 6 },
  colResult: { width: '26%', paddingHorizontal: 4 },
  colRef: { width: '30%', paddingLeft: 4 },
  colHeaderText: {
    textDecoration: 'underline',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 3.5,
    fontSize: 9.3,
  },
  sectionHeaderRow: {
    paddingTop: 6,
    paddingBottom: 2,
    fontFamily: 'Times-Bold',
    fontSize: 9.3,
    textDecoration: 'underline',
  },
  paramName: {
    fontFamily: 'Times-Bold',
    color: '#0f172a',
  },
  resultWrap: {
    flexDirection: 'row',
  },
  resultColon: {
    width: 10,
    color: '#334155',
  },
  abnormalVal: {
    fontFamily: 'Times-Bold',
    color: '#be123c',
  },
  normalVal: {
    fontFamily: 'Times-Bold',
    color: '#0f172a',
  },
  narrativeBox: {
    borderTopWidth: 0.75,
    borderBottomWidth: 0.75,
    borderColor: '#cbd5e1',
    paddingVertical: 6,
    gap: 4,
  },
  commentsWrap: {
    marginTop: 6,
    fontSize: 8.8,
    lineHeight: 1.4,
  },
  commentsTitle: {
    fontFamily: 'Times-Bold',
    textDecoration: 'underline',
    marginBottom: 2,
  },
  endOfReport: {
    textAlign: 'center',
    fontSize: 8.5,
    color: '#64748b',
    marginTop: 14,
    letterSpacing: 1.2,
  },
  footer: {
    paddingTop: 10,
    marginTop: 12,
  },
  sigRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingBottom: 8,
  },
  sigBlockLeft: {
    width: '45%',
  },
  sigBlockRight: {
    width: '45%',
    alignItems: 'flex-end',
  },
  sigImage: {
    height: 30,
    width: 96,
    objectFit: 'contain',
    marginBottom: 3,
  },
  sigName: {
    fontFamily: 'Times-Bold',
    fontSize: 9.2,
    color: '#0f172a',
  },
  sigQual: {
    fontFamily: 'Times-Bold',
    fontSize: 8.2,
    color: '#334155',
  },
  footerBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 0.75,
    borderColor: '#cbd5e1',
    paddingTop: 4,
    fontSize: 8,
    color: '#334155',
  },
});

const mmToPt = (mm: number) => mm * 2.83465;

interface PdfBundleAssets {
  qrDataUrl: string;
  logoDataUrl: string;
  techSigDataUrl: string;
  pathSigDataUrl: string;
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
    report.useLetterhead ? tpl.marginBottomMm : tpl.prePrintedBottomOffsetMm
  );

  return (
    <Document title={`Report-${report.reportNumber}`}>
      <Page
        size="A4"
        style={[
          styles.page,
          {
            paddingTop,
            paddingBottom,
            paddingLeft: mmToPt(tpl.marginLeftMm),
            paddingRight: mmToPt(tpl.marginRightMm),
            fontFamily: isModern ? 'Helvetica' : 'Times-Roman',
          },
        ]}
      >
        <View>
          {report.useLetterhead && (
            <View>
              {isModern ? (
                <View style={[styles.modernHeader, { backgroundColor: accent }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '65%' }}>
                    {assets.logoDataUrl ? (
                      <Image src={assets.logoDataUrl} style={styles.logo} />
                    ) : null}
                    <View>
                      <Text style={[styles.labName, { color: '#ffffff', fontSize: 15 }]}>
                        {lab?.name || 'Pathology Laboratory'}
                      </Text>
                      {lab?.tagline ? (
                        <Text style={[styles.labContactLine, { color: '#f8fafc' }]}>
                          {lab.tagline}
                        </Text>
                      ) : null}
                      {lab?.address ? (
                        <Text style={[styles.labContactLine, { color: '#f1f5f9' }]}>
                          {lab.address}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <View style={{ textAlign: 'right' }}>
                    {lab?.phone ? (
                      <Text style={[styles.labContactLine, { color: '#ffffff' }]}>
                        Helpline: {lab.phone}
                      </Text>
                    ) : null}
                    {lab?.email ? (
                      <Text style={[styles.labContactLine, { color: '#ffffff' }]}>
                        {lab.email}
                      </Text>
                    ) : null}
                    {lab?.registrationNo ? (
                      <Text style={[styles.labContactLine, { color: '#ffffff' }]}>
                        Reg: {lab.registrationNo}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ) : (
                <View style={styles.headerRow}>
                  <View>
                    {assets.logoDataUrl ? (
                      <Image src={assets.logoDataUrl} style={styles.logo} />
                    ) : null}
                  </View>
                  <View style={styles.headerRight}>
                    <Text style={styles.labName}>
                      {lab?.name || 'Pathology Laboratory'}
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
                        Reg. No : {lab.registrationNo}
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

          {/* Patient Metadata + Top-Right QR */}
          <View style={styles.patientSection}>
            <View style={styles.patientColsWrap}>
              <View style={styles.patientCol}>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelLeft}>Regn Date</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>
                    {formatDateTime(report.createdAt)}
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

              <View style={styles.patientCol}>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelMid}>Sample Collection</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>
                    {formatDateTime(report.sampleCollectedAt)}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelMid}>Reported Date</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>
                    {formatDateTime(report.reportedAt)}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabelMid}>Age / Sex</Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaValBold}>
                    {report.patientAge} {report.ageUnit} / {report.patientSex}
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
                    {report.patientPhone ? 'Contact' : 'Status'}
                  </Text>
                  <Text style={styles.metaColon}>:</Text>
                  <Text style={styles.metaVal}>
                    {(report.patientPhone || report.status).toUpperCase()}
                  </Text>
                </View>
              </View>
            </View>

            {settings.showQrCode && assets.qrDataUrl ? (
              <Image src={assets.qrDataUrl} style={styles.qrImg} />
            ) : null}
          </View>

          {departments.map((dept, deptIdx) => (
            <View
              key={dept.department}
              break={tpl.departmentPageBreaks && deptIdx > 0}
              style={{ marginBottom: 8 }}
            >
              {departments.length > 1 ? (
                <Text
                  style={[
                    styles.deptLabel,
                    isModern ? { color: accent } : {},
                  ]}
                >
                  DEPARTMENT OF {dept.department.toUpperCase()}
                </Text>
              ) : null}

              {dept.items.map((item) => {
                const isNarrativeOnly = item.parameters.every(
                  (p) => p.inputType === 'rich_text' || p.inputType === 'text'
                );

                return (
                  <View key={item.id} wrap={false} style={{ marginBottom: 10 }}>
                    <View style={styles.testTitleWrap}>
                      <Text
                        style={[
                          styles.testTitle,
                          isModern ? { color: accent, borderColor: accent } : {},
                        ]}
                      >
                        {item.testName.toUpperCase()}
                      </Text>
                      {item.method ? (
                        <Text style={styles.testMethod}>
                          Method : {item.method}
                        </Text>
                      ) : null}
                    </View>

                    {isNarrativeOnly ? (
                      <View style={styles.narrativeBox}>
                        {item.parameters.map((param) => {
                          const val = item.values[param.key] ?? '';
                          if (!val.trim()) return null;
                          return (
                            <View key={param.id}>
                              <Text
                                style={{
                                  fontFamily: 'Times-Bold',
                                  fontSize: 9,
                                }}
                              >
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

                        {item.parameters.map((param) => {
                          if (param.inputType === 'section_header') {
                            return (
                              <View
                                key={param.id}
                                style={styles.sectionHeaderRow}
                              >
                                <Text>{param.name.toUpperCase()}</Text>
                              </View>
                            );
                          }

                          const rawVal = item.values[param.key] ?? '';
                          if (param.inputType === 'rich_text' && rawVal.trim()) {
                            return (
                              <View key={param.id} style={{ paddingVertical: 4 }}>
                                <Text style={{ fontFamily: 'Times-Bold', fontSize: 9 }}>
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
                              style={[
                                styles.tableRow,
                                isCompact ? { paddingVertical: 2 } : {},
                              ]}
                            >
                              <Text style={[styles.colTest, styles.paramName]}>
                                {param.name}
                              </Text>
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
                                  {rawVal && param.unit
                                    ? ` ${param.unit}`
                                    : ''}
                                  {flag === 'high' ? ' (H)' : ''}
                                  {flag === 'low' ? ' (L)' : ''}
                                  {flag === 'critical_high' ||
                                  flag === 'critical_low'
                                    ? ' (CRITICAL)'
                                    : ''}
                                  {flag === 'abnormal' ? ' *' : ''}
                                </Text>
                              </View>
                              <Text style={styles.colRef}>{refDisplay}</Text>
                            </View>
                          );
                        })}
                      </View>
                    )}

                    {item.notes?.trim() ? (
                      <View style={styles.commentsWrap}>
                        <Text style={styles.commentsTitle}>
                          Comments / Interpretation :
                        </Text>
                        <Text>{item.notes}</Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}

          <Text style={styles.endOfReport}>*** End of Report ***</Text>
        </View>

        <View style={styles.footer} wrap={false}>
          <View style={styles.sigRow}>
            <View style={styles.sigBlockLeft}>
              {settings.showTechnicianSignature ? (
                <View style={{ marginBottom: 4 }}>
                  {assets.techSigDataUrl ? (
                    <Image src={assets.techSigDataUrl} style={styles.sigImage} />
                  ) : null}
                  <Text style={styles.sigName}>
                    {(settings.technicianName || 'Lab Technician').toUpperCase()}
                  </Text>
                  <Text style={styles.sigQual}>
                    {(
                      settings.technicianQualification || 'Lab Technologist'
                    ).toUpperCase()}
                  </Text>
                </View>
              ) : null}
              {lab?.registrationNo ? (
                <Text style={{ fontSize: 8, color: '#475569' }}>
                  {lab.registrationNo}
                </Text>
              ) : null}
            </View>

            <View style={styles.sigBlockRight}>
              {settings.showPathologistSignature ? (
                <View style={{ alignItems: 'flex-end' }}>
                  {assets.pathSigDataUrl ? (
                    <Image src={assets.pathSigDataUrl} style={styles.sigImage} />
                  ) : null}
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
                      'Consultant Pathologist'
                    ).toUpperCase()}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.footerBottom} fixed>
            <Text>
              Released Date :{' '}
              {formatDateTime(report.verifiedAt || report.reportedAt)}
            </Text>
            <Text
              render={({ pageNumber, totalPages }) =>
                `Page ${pageNumber} of ${totalPages}`
              }
            />
            {settings.showElectronicStamp && report.status === 'verified' ? (
              <Text style={{ color: '#047857' }}>Electronically Verified</Text>
            ) : (
              <Text>{settings.footerNote}</Text>
            )}
          </View>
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
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  const verifyUrl = `${baseUrl}/verify/${report.verificationToken}`;

  const [qrDataUrl, logoDataUrl, techSigDataUrl, pathSigDataUrl] =
    await Promise.all([
      settings.showQrCode
        ? QRCode.toDataURL(verifyUrl, { width: 160, margin: 1 }).catch(() => '')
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
      assets={{ qrDataUrl, logoDataUrl, techSigDataUrl, pathSigDataUrl }}
    />
  ).toBlob();
}
