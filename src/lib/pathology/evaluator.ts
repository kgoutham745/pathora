import {
  AgeUnit,
  PatientSex,
  ReferenceRangeRule,
  TestParameter,
  ValueFlag,
} from '@/types/pathology';

/**
 * Converts patient age + unit into approximate days for uniform range comparison.
 */
export function ageToDays(age: number, unit: AgeUnit): number {
  if (!Number.isFinite(age) || age < 0) return 0;
  switch (unit) {
    case 'days':
      return age;
    case 'months':
      return age * 30;
    case 'years':
    default:
      return age * 365;
  }
}

/**
 * Selects the most specific ReferenceRangeRule matching patient sex and age.
 */
export function resolveReferenceRange(
  ranges: ReferenceRangeRule[],
  sex: PatientSex,
  age: number,
  ageUnit: AgeUnit
): ReferenceRangeRule | null {
  if (!ranges || ranges.length === 0) return null;
  const ageDays = ageToDays(age, ageUnit);

  const matchesAge = (rule: ReferenceRangeRule): boolean => {
    const minOk = rule.minAgeDays === undefined || ageDays >= rule.minAgeDays;
    const maxOk = rule.maxAgeDays === undefined || ageDays <= rule.maxAgeDays;
    return minOk && maxOk;
  };

  // Prefer exact sex + age match first
  const exactSex = ranges.find(
    (r) => r.sex !== 'all' && r.sex === sex && matchesAge(r)
  );
  if (exactSex) return exactSex;

  // Fallback to 'all' sex matching age
  const allSexAge = ranges.find((r) => r.sex === 'all' && matchesAge(r));
  if (allSexAge) return allSexAge;

  // Final fallback to first matching 'all' or first rule
  return ranges.find((r) => r.sex === 'all') ?? ranges[0];
}

/**
 * Safe recursive-descent arithmetic parser for pathology formulas.
 * Supports +, -, *, /, parentheses, numbers, and parameter identifier keys.
 * Rejects any unsafe tokens without using eval() or Function().
 */
export function evaluateFormula(
  formula: string,
  values: Record<string, string | number>,
  decimals = 2
): string {
  if (!formula || !formula.trim()) return '';

  const tokens = tokenizeFormula(formula);
  if (!tokens) return '';

  let pos = 0;

  const peek = (): string | undefined => tokens[pos];
  const consume = (): string => tokens[pos++];

  const parseExpression = (): number => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      if (op === '/') {
        if (right === 0) return Number.NaN;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  };

  const parseFactor = (): number => {
    const token = peek();
    if (!token) return Number.NaN;

    if (token === '+' || token === '-') {
      consume();
      const val = parseFactor();
      return token === '-' ? -val : val;
    }

    if (token === '(') {
      consume();
      const val = parseExpression();
      if (peek() !== ')') return Number.NaN;
      consume();
      return val;
    }

    consume();

    // Numeric literal
    if (/^\d+(\.\d+)?$/.test(token)) {
      return Number.parseFloat(token);
    }

    // Variable identifier lookup
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(token)) {
      const raw = values[token];
      if (raw === undefined || raw === null || String(raw).trim() === '') {
        return Number.NaN;
      }
      const num = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));
      return Number.isFinite(num) ? num : Number.NaN;
    }

    return Number.NaN;
  };

  const result = parseExpression();
  if (pos !== tokens.length || !Number.isFinite(result)) {
    return '';
  }

  return result.toFixed(decimals);
}

function tokenizeFormula(formula: string): string[] | null {
  const tokens: string[] = [];
  let i = 0;

  while (i < formula.length) {
    const ch = formula[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ('+-*/()'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(formula[i + 1] ?? ''))) {
      let numStr = '';
      let dotCount = 0;
      while (i < formula.length && (/\d/.test(formula[i]) || formula[i] === '.')) {
        if (formula[i] === '.') dotCount++;
        if (dotCount > 1) return null;
        numStr += formula[i++];
      }
      tokens.push(numStr);
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < formula.length && /[a-zA-Z0-9_]/.test(formula[i])) {
        ident += formula[i++];
      }
      tokens.push(ident);
      continue;
    }
    // Reject any unexpected character (e.g. quotes, semicolons, brackets)
    return null;
  }

  return tokens;
}

/**
 * Recomputes all calculated parameters in a test item based on current input values.
 */
export function recomputeCalculatedValues(
  parameters: TestParameter[],
  currentValues: Record<string, string>
): Record<string, string> {
  const next = { ...currentValues };
  // Run up to 2 passes so chained calculated fields resolve cleanly
  for (let pass = 0; pass < 2; pass++) {
    for (const param of parameters) {
      if (param.inputType === 'calculated' && param.formula) {
        next[param.key] = evaluateFormula(
          param.formula,
          next,
          param.decimals ?? 2
        );
      }
    }
  }
  return next;
}

/**
 * Computes abnormal/critical flags for numeric, calculated, or select results.
 */
export function computeValueFlag(
  parameter: TestParameter,
  rawValue: string | undefined,
  sex: PatientSex,
  age: number,
  ageUnit: AgeUnit
): ValueFlag {
  if (!rawValue || rawValue.trim() === '') return 'none';
  if (
    parameter.inputType === 'section_header' ||
    parameter.inputType === 'rich_text'
  ) {
    return 'none';
  }

  const rule = resolveReferenceRange(parameter.referenceRanges, sex, age, ageUnit);
  if (!rule) return 'none';

  if (parameter.inputType === 'select') {
    if (!rule.normalValues || rule.normalValues.length === 0) return 'none';
    const normalized = rawValue.trim().toLowerCase();
    const isNormal = rule.normalValues.some(
      (n) => n.trim().toLowerCase() === normalized
    );
    return isNormal ? 'normal' : 'abnormal';
  }

  if (parameter.inputType === 'numeric' || parameter.inputType === 'calculated') {
    const num = Number.parseFloat(rawValue);
    if (!Number.isFinite(num)) return 'none';

    if (rule.criticalMin !== undefined && num < rule.criticalMin) {
      return 'critical_low';
    }
    if (rule.criticalMax !== undefined && num > rule.criticalMax) {
      return 'critical_high';
    }
    if (rule.min !== undefined && num < rule.min) {
      return 'low';
    }
    if (rule.max !== undefined && num > rule.max) {
      return 'high';
    }
    if (rule.min !== undefined || rule.max !== undefined) {
      return 'normal';
    }
  }

  return 'none';
}

export function isAbnormalFlag(flag: ValueFlag): boolean {
  return (
    flag === 'low' ||
    flag === 'high' ||
    flag === 'critical_low' ||
    flag === 'critical_high' ||
    flag === 'abnormal'
  );
}
