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
    fontFamily: 'Helvetica',
    fontSize: 9.5,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1.5,
    paddingBottom: 8,
    marginBottom: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '65%',
  },
  logo: {
    width: 42,
    height: 42,
    objectFit: 'contain',
  },
  labName: {
    fontSize: 15,
    fontFamily: 'Helvetica-Bold',
  },
  subText: {
    fontSize: 8,
    color: '#475569',
    marginTop: 1,
  },
  headerRight: {
    textAlign: 'right',
    fontSize: 8,
    color: '#475569',
  },
  patientBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    padding: 8,
    marginBottom: 12,
    backgroundColor: '#f8fafc',
  },
  patientCol: {
    width: '48%',
    gap: 2,
  },
  patientColRight: {
    width: '48%',
    alignItems: 'flex-end',
    gap: 2,
  },
  metaLine: {
    fontSize: 8.5,
  },
  metaLabel: {
    color: '#64748b',
    fontFamily: 'Helvetica-Bold',
  },
  deptTitle: {
    textAlign: 'center',
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    borderBottomWidth: 1,
    paddingBottom: 3,
    marginBottom: 6,
    marginTop: 4,
  },
  testHeadingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 3,
    marginTop: 6,
  },
  testTitle: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
  },
  testSample: {
    fontSize: 7.5,
    color: '#64748b',
  },
  tableHeader: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#94a3b8',
    backgroundColor: '#f1f5f9',
    paddingVertical: 4,
    paddingHorizontal: 2,
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#475569',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderColor: '#e2e8f0',
    paddingVertical: 4,
    paddingHorizontal: 2,
    fontSize: 9,
  },
  colParam: { width: '40%' },
  colVal: { width: '20%' },
  colUnit: { width: '15%', color: '#64748b' },
  colRef: { width: '25%', textAlign: 'right', color: '#475569' },
  abnormalVal: {
    fontFamily: 'Helvetica-Bold',
    color: '#be123c',
  },
  normalVal: {
    fontFamily: 'Helvetica-Bold',
    color: '#0f172a',
  },
  narrativeBox: {
    borderWidth: 0.75,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    padding: 8,
    marginTop: 3,
    gap: 4,
  },
  footer: {
    borderTopWidth: 1,
    borderColor: '#cbd5e1',
    paddingTop: 8,
    marginTop: 14,
  },
  sigRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  sigBlock: {
    width: '32%',
  },
  sigBlockRight: {
    width: '32%',
    alignItems: 'flex-end',
  },
  sigImage: {
    height: 28,
    width: 90,
    objectFit: 'contain',
    marginBottom: 2,
  },
  sigLine: {
    borderTopWidth: 0.75,
    borderColor: '#94a3b8',
    paddingTop: 2,
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
  },
  qrImg: {
    width: 48,
    height: 48,
  },
  footerBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    fontSize: 7.5,
    color: '#64748b',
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

  const departments: Array<{ department: string; items: LabReport['items'] }> = [];
  for (const item of report.items) {
    const existing = departments.find((d) => d.department === item.department);
    if (existing) existing.items.push(item);
    else departments.push({ department: item.department, items: [item] });
  }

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
          },
        ]}
      >
        <View>
          {report.useLetterhead && (
            <View style={[styles.header, { borderBottomColor: accent }]}>
              <View style={styles.headerLeft}>
                {assets.logoDataUrl ? (
                  <Image src={assets.logoDataUrl} style={styles.logo} />
                ) : null}
                <View>
                  <Text style={[styles.labName, { color: accent }]}>
                    {lab?.name || 'Pathology Laboratory'}
                  </Text>
                  {lab?.tagline ? (
                    <Text style={styles.subText}>{lab.tagline}</Text>
                  ) : null}
                  {lab?.address ? (
                    <Text style={styles.subText}>{lab.address}</Text>
                  ) : null}
                </View>
              </View>
              <View style={styles.headerRight}>
                {lab?.phone ? <Text>Ph: {lab.phone}</Text> : null}
                {lab?.email ? <Text>{lab.email}</Text> : null}
                {lab?.registrationNo ? (
                  <Text>Reg: {lab.registrationNo}</Text>
                ) : null}
              </View>
            </View>
          )}

          {/* Patient Metadata */}
          <View style={styles.patientBox}>
            <View style={styles.patientCol}>
              <Text style={styles.metaLine}>
                <Text style={styles.metaLabel}>Patient: </Text>
                {report.patientName.toUpperCase()}
              </Text>
              <Text style={styles.metaLine}>
                <Text style={styles.metaLabel}>Age / Sex: </Text>
                {report.patientAge} {report.ageUnit} / {report.patientSex}
              </Text>
              <Text style={styles.metaLine}>
                <Text style={styles.metaLabel}>Referred By: </Text>
                {report.referredBy || 'Self'}
              </Text>
            </View>
            <View style={styles.patientColRight}>
              <Text style={styles.metaLine}>
                <Text style={styles.metaLabel}>Report ID: </Text>
                {report.reportNumber}
              </Text>
              <Text style={styles.metaLine}>
                <Text style={styles.metaLabel}>Collected: </Text>
                {formatDateTime(report.sampleCollectedAt)}
              </Text>
              <Text style={styles.metaLine}>
                <Text style={styles.metaLabel}>Reported: </Text>
                {formatDateTime(report.reportedAt)}
              </Text>
            </View>
          </View>

          {departments.map((dept) => (
            <View key={dept.department} style={{ marginBottom: 8 }}>
              <Text
                style={[
                  styles.deptTitle,
                  { borderBottomColor: accent, color: accent },
                ]}
              >
                DEPARTMENT OF {dept.department.toUpperCase()}
              </Text>

              {dept.items.map((item) => {
                const isNarrativeOnly = item.parameters.every(
                  (p) => p.inputType === 'rich_text' || p.inputType === 'text'
                );

                return (
                  <View key={item.id} wrap={false} style={{ marginBottom: 6 }}>
                    <View style={styles.testHeadingRow}>
                      <Text style={styles.testTitle}>{item.testName}</Text>
                      <Text style={styles.testSample}>
                        {item.sampleType}
                        {item.method ? ` • ${item.method}` : ''}
                      </Text>
                    </View>

                    {isNarrativeOnly ? (
                      <View style={styles.narrativeBox}>
                        {item.parameters.map((param) => {
                          const val = item.values[param.key] ?? '';
                          if (!val.trim()) return null;
                          return (
                            <View key={param.id}>
                              <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 8.5 }}>
                                {param.name}
                              </Text>
                              <Text style={{ fontSize: 8.5 }}>{val}</Text>
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <View>
                        <View style={styles.tableHeader}>
                          <Text style={styles.colParam}>PARAMETER</Text>
                          <Text style={styles.colVal}>RESULT</Text>
                          <Text style={styles.colUnit}>UNIT</Text>
                          <Text style={styles.colRef}>REF. INTERVAL</Text>
                        </View>
                        {item.parameters.map((param) => {
                          if (param.inputType === 'section_header') {
                            return (
                              <View
                                key={param.id}
                                style={[
                                  styles.tableRow,
                                  { backgroundColor: '#f8fafc' },
                                ]}
                              >
                                <Text
                                  style={{
                                    fontFamily: 'Helvetica-Bold',
                                    fontSize: 8.5,
                                  }}
                                >
                                  {param.name}
                                </Text>
                              </View>
                            );
                          }

                          const rawVal = item.values[param.key] ?? '';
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
                            <View key={param.id} style={styles.tableRow}>
                              <Text style={styles.colParam}>{param.name}</Text>
                              <Text
                                style={[
                                  styles.colVal,
                                  abnormal ? styles.abnormalVal : styles.normalVal,
                                ]}
                              >
                                {rawVal || '-'}
                                {flag === 'high' ? ' (H)' : ''}
                                {flag === 'low' ? ' (L)' : ''}
                                {flag === 'critical_high' ||
                                flag === 'critical_low'
                                  ? ' (!)'
                                  : ''}
                              </Text>
                              <Text style={styles.colUnit}>
                                {param.unit || ''}
                              </Text>
                              <Text style={styles.colRef}>
                                {refRule?.displayText || '-'}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    )}

                    {item.notes?.trim() ? (
                      <Text
                        style={{
                          marginTop: 3,
                          fontSize: 8,
                          color: '#475569',
                        }}
                      >
                        Note: {item.notes}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>

        <View style={styles.footer} wrap={false}>
          <View style={styles.sigRow}>
            <View style={styles.sigBlock}>
              {settings.showTechnicianSignature ? (
                <View>
                  {assets.techSigDataUrl ? (
                    <Image src={assets.techSigDataUrl} style={styles.sigImage} />
                  ) : null}
                  <Text style={styles.sigLine}>
                    {settings.technicianName || 'Lab Technician'}
                  </Text>
                  <Text style={{ fontSize: 7.5, color: '#64748b' }}>
                    {settings.technicianQualification || 'Lab Technologist'}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={{ alignItems: 'center' }}>
              {settings.showQrCode && assets.qrDataUrl ? (
                <>
                  <Image src={assets.qrDataUrl} style={styles.qrImg} />
                  <Text style={{ fontSize: 7, color: '#64748b', marginTop: 2 }}>
                    Scan to Verify
                  </Text>
                </>
              ) : null}
            </View>

            <View style={styles.sigBlockRight}>
              {settings.showPathologistSignature ? (
                <View style={{ alignItems: 'flex-end', width: '100%' }}>
                  {assets.pathSigDataUrl ? (
                    <Image src={assets.pathSigDataUrl} style={styles.sigImage} />
                  ) : null}
                  <Text style={[styles.sigLine, { textAlign: 'right', width: '100%' }]}>
                    {report.verifiedByName ||
                      settings.pathologistName ||
                      'Pathologist'}
                  </Text>
                  <Text style={{ fontSize: 7.5, color: '#64748b' }}>
                    {settings.pathologistQualification || 'Consultant Pathologist'}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.footerBottom}>
            <Text>{settings.footerNote}</Text>
            {settings.showElectronicStamp && report.status === 'verified' ? (
              <Text style={{ color: '#047857' }}>
                Verified • {formatDateTime(report.verifiedAt)}
              </Text>
            ) : null}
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
