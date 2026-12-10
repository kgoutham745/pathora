import { describe, expect, it } from 'vitest';
import {
  ageToDays,
  computeValueFlag,
  evaluateFormula,
  recomputeCalculatedValues,
  resolveReferenceRange,
} from './evaluator';
import { MASTER_TEST_TEMPLATES } from '@/data/master-tests';

describe('pathology formula & reference range engine', () => {
  it('converts age units into days accurately', () => {
    expect(ageToDays(10, 'days')).toBe(10);
    expect(ageToDays(6, 'months')).toBe(180);
    expect(ageToDays(25, 'years')).toBe(9125);
  });

  it('evaluates LFT, Lipid, and CBC formulas safely', () => {
    expect(
      evaluateFormula('total_bilirubin - direct_bilirubin', {
        total_bilirubin: '1.8',
        direct_bilirubin: '0.4',
      }, 2)
    ).toBe('1.40');

    expect(
      evaluateFormula('total_cholesterol - hdl - (triglycerides / 5)', {
        total_cholesterol: '210',
        hdl: '45',
        triglycerides: '150',
      }, 1)
    ).toBe('135.0');

    expect(
      evaluateFormula('(pcv / rbc) * 10', { pcv: '45', rbc: '5' }, 1)
    ).toBe('90.0');
  });

  it('returns empty string on division by zero, missing variables, or unsafe tokens', () => {
    expect(evaluateFormula('total_cholesterol / hdl', { total_cholesterol: '180', hdl: '0' })).toBe('');
    expect(evaluateFormula('hb + 1', {})).toBe('');
    expect(evaluateFormula('process.exit(1)', { process: '1' })).toBe('');
    expect(evaluateFormula('alert("xss")', {})).toBe('');
  });

  it('resolves sex- and age-specific hemoglobin reference ranges', () => {
    const cbc = MASTER_TEST_TEMPLATES.find((t) => t.code === 'CBC')!;
    const hb = cbc.parameters.find((p) => p.key === 'hb')!;

    const adultMale = resolveReferenceRange(hb.referenceRanges, 'male', 30, 'years');
    expect(adultMale?.displayText).toBe('13.0 - 17.0');

    const adultFemale = resolveReferenceRange(hb.referenceRanges, 'female', 30, 'years');
    expect(adultFemale?.displayText).toBe('12.0 - 15.5');

    const child = resolveReferenceRange(hb.referenceRanges, 'male', 5, 'years');
    expect(child?.displayText).toBe('11.0 - 14.5 (Child)');
  });

  it('flags low, high, critical, and abnormal select values properly', () => {
    const cbc = MASTER_TEST_TEMPLATES.find((t) => t.code === 'CBC')!;
    const hb = cbc.parameters.find((p) => p.key === 'hb')!;
    expect(computeValueFlag(hb, '14.2', 'male', 30, 'years')).toBe('normal');
    expect(computeValueFlag(hb, '10.5', 'male', 30, 'years')).toBe('low');
    expect(computeValueFlag(hb, '6.2', 'male', 30, 'years')).toBe('critical_low');

    const widal = MASTER_TEST_TEMPLATES.find((t) => t.code === 'WIDAL')!;
    const typhiO = widal.parameters.find((p) => p.key === 's_typhi_o')!;
    expect(computeValueFlag(typhiO, 'Negative (<1:20)', 'male', 25, 'years')).toBe('normal');
    expect(computeValueFlag(typhiO, '1:160', 'male', 25, 'years')).toBe('abnormal');
  });

  it('recomputes chained calculated fields on LFT', () => {
    const lft = MASTER_TEST_TEMPLATES.find((t) => t.code === 'LFT')!;
    const result = recomputeCalculatedValues(lft.parameters, {
      total_bilirubin: '2.5',
      direct_bilirubin: '0.8',
      total_protein: '7.2',
      albumin: '4.2',
    });
    expect(result.indirect_bilirubin).toBe('1.70');
    expect(result.globulin).toBe('3.00');
    expect(result.ag_ratio).toBe('1.40');
  });

  it('computes derived formulas and flags on newly added Iron, ACR, and Dengue panels', () => {
    const iron = MASTER_TEST_TEMPLATES.find((t) => t.code === 'IRON')!;
    const ironRes = recomputeCalculatedValues(iron.parameters, {
      serum_iron: '90',
      tibc: '300',
    });
    expect(ironRes.tsat).toBe('30.0');

    const acr = MASTER_TEST_TEMPLATES.find((t) => t.code === 'ACR')!;
    const acrRes = recomputeCalculatedValues(acr.parameters, {
      urine_microalbumin: '45',
      urine_creatinine: '100',
    });
    expect(acrRes.acr_ratio).toBe('45.0');

    const dengue = MASTER_TEST_TEMPLATES.find((t) => t.code === 'DENGUE')!;
    const ns1 = dengue.parameters.find((p) => p.key === 'dengue_ns1')!;
    expect(computeValueFlag(ns1, 'Positive', 'female', 28, 'years')).toBe('abnormal');
    expect(computeValueFlag(ns1, 'Negative', 'female', 28, 'years')).toBe('normal');
  });
});
