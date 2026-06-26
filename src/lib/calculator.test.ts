import { describe, it, expect } from 'vitest';
import {
  createState, fmtNum, withCommas, factorial, compute, applyScientific,
  opInputDigit, opDecimal, opHandleOp, opEquals, opClear, opBackspace,
  opApplyFunc, opHandleBinOp, opToggleAngle, opToggle2nd,
  opMemClear, opMemStore, opMemAdd, opMemSubtract, opMemRecall,
  type CalcState,
} from './calculator';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function stateWith(raw: string, extra?: Partial<CalcState>): CalcState {
  return { ...createState(), raw, ...extra };
}

/** Simulate sequential button presses like a user would */
function seq(...steps: string[]): CalcState {
  let s = createState();
  for (const step of steps) {
    if (step === '=') s = opEquals(s);
    else if (['+', '−', '×', '÷'].includes(step)) s = opHandleOp(s, step);
    else if (step === '.') s = opDecimal(s);
    else if (step === 'BS') s = opBackspace(s);
    else s = opInputDigit(s, step);
  }
  return s;
}

// ─────────────────────────────────────────────────────────────────────────────
//  fmtNum
// ─────────────────────────────────────────────────────────────────────────────
describe('fmtNum', () => {
  it('NaN → null',           () => expect(fmtNum(NaN)).toBeNull());
  it('Infinity → null',      () => expect(fmtNum(Infinity)).toBeNull());
  it('-Infinity → null',     () => expect(fmtNum(-Infinity)).toBeNull());
  it('0 → "0"',              () => expect(fmtNum(0)).toBe('0'));
  it('-0 → "0" (no -0)',     () => expect(fmtNum(-0)).toBe('0'));
  it('integer 42',           () => expect(fmtNum(42)).toBe('42'));
  it('negative -7',          () => expect(fmtNum(-7)).toBe('-7'));
  it('decimal 3.14',         () => expect(fmtNum(3.14)).toBe('3.14'));
  it('no trailing zeros',    () => expect(fmtNum(2.50)).toBe('2.5'));
  // Red test — floating-point noise must be stripped
  it('0.1 + 0.2 → "0.3"',   () => expect(fmtNum(0.1 + 0.2)).toBe('0.3'));
  it('0.3 - 0.1 → "0.2"',   () => expect(fmtNum(0.3 - 0.1)).toBe('0.2'));
  it('1e14 stays decimal',   () => expect(fmtNum(1e14)).not.toContain('e'));
  it('1e15 → scientific',    () => expect(fmtNum(1e15)).toContain('e'));
  it('1e-10 → scientific (JS toString does it)', () => expect(fmtNum(1e-10)).toContain('e'));
  it('1e-11 → scientific',   () => expect(fmtNum(1e-11)).toContain('e'));
  it('−1e16 → scientific',   () => expect(fmtNum(-1e16)).toMatch(/^-.*e/));
  it('very precise π rounds gracefully', () =>
    expect(parseFloat(fmtNum(Math.PI)!)).toBeCloseTo(Math.PI, 9));
});

// ─────────────────────────────────────────────────────────────────────────────
//  withCommas
// ─────────────────────────────────────────────────────────────────────────────
describe('withCommas', () => {
  it('3 digits unchanged',      () => expect(withCommas('999')).toBe('999'));
  it('4 digits → 1,000',        () => expect(withCommas('1000')).toBe('1,000'));
  it('7 digits',                () => expect(withCommas('1234567')).toBe('1,234,567'));
  it('negative',                () => expect(withCommas('-9999')).toBe('-9,999'));
  it('preserves decimal',       () => expect(withCommas('1234.56')).toBe('1,234.56'));
  it('scientific passthrough',  () => expect(withCommas('1.5e10')).toBe('1.5e10'));
  it('single digit passthrough',() => expect(withCommas('5')).toBe('5'));
  it('zero unchanged',          () => expect(withCommas('0')).toBe('0'));
});

// ─────────────────────────────────────────────────────────────────────────────
//  factorial
// ─────────────────────────────────────────────────────────────────────────────
describe('factorial', () => {
  it('0! = 1',              () => expect(factorial(0)).toBe(1));
  it('1! = 1',              () => expect(factorial(1)).toBe(1));
  it('5! = 120',            () => expect(factorial(5)).toBe(120));
  it('10! = 3628800',       () => expect(factorial(10)).toBe(3628800));
  it('170! is finite',      () => expect(isFinite(factorial(170))).toBe(true));
  it('171! overflows',      () => expect(factorial(171)).toBe(Infinity));
  it('negative → NaN',      () => expect(isNaN(factorial(-1))).toBe(true));
  it('float 2.5 → NaN',     () => expect(isNaN(factorial(2.5))).toBe(true));
  it('negative float → NaN',() => expect(isNaN(factorial(-0.5))).toBe(true));
});

// ─────────────────────────────────────────────────────────────────────────────
//  compute (binary operations)
// ─────────────────────────────────────────────────────────────────────────────
describe('compute', () => {
  describe('+', () => {
    it('2 + 3 = 5',                   () => expect(compute(2, 3, '+')).toBe(5));
    it('0.1 + 0.2 raw (fp noise ok)', () => expect(compute(0.1, 0.2, '+')).toBeCloseTo(0.3));
    it('negative + negative',         () => expect(compute(-3, -4, '+')).toBe(-7));
    it('identity x + 0',              () => expect(compute(999, 0, '+')).toBe(999));
    it('large numbers',               () => expect(compute(1e14, 1e14, '+')).toBe(2e14));
  });

  describe('−', () => {
    it('5 − 3 = 2',       () => expect(compute(5, 3, '−')).toBe(2));
    it('negative result', () => expect(compute(3, 5, '−')).toBe(-2));
    it('−(−) = positive', () => expect(compute(-3, -5, '−')).toBe(2));
    it('0 − 0 = 0',       () => expect(compute(0, 0, '−')).toBe(0));
  });

  describe('×', () => {
    it('6 × 7 = 42',       () => expect(compute(6, 7, '×')).toBe(42));
    it('−3 × −4 = 12',     () => expect(compute(-3, -4, '×')).toBe(12));
    it('x × 0 = 0',        () => expect(compute(999, 0, '×')).toBe(0));
    it('identity x × 1',   () => expect(compute(42, 1, '×')).toBe(42));
  });

  describe('÷', () => {
    it('10 ÷ 2 = 5',        () => expect(compute(10, 2, '÷')).toBe(5));
    it('0 ÷ 5 = 0',         () => expect(compute(0, 5, '÷')).toBe(0));
    it('−10 ÷ 2 = −5',      () => expect(compute(-10, 2, '÷')).toBe(-5));
    it('5 ÷ 0 → NaN',       () => expect(compute(5, 0, '÷')).toBeNaN());  // caller handles
    it('10 ÷ 3 ≈ 3.333',    () => expect(compute(10, 3, '÷')).toBeCloseTo(3.33333333333));
  });

  describe('xʸ', () => {
    it('2^10 = 1024',                  () => expect(compute(2, 10, 'xʸ')).toBe(1024));
    it('4^0.5 = 2',                    () => expect(compute(4, 0.5, 'xʸ')).toBe(2));
    it('0^0 = 1 (JS convention)',      () => expect(compute(0, 0, 'xʸ')).toBe(1));
    it('2^−1 = 0.5',                   () => expect(compute(2, -1, 'xʸ')).toBe(0.5));
    it('(−2)^3 = −8',                  () => expect(compute(-2, 3, 'xʸ')).toBe(-8));
    it('10^1000 → Infinity (overflow)',() => expect(compute(10, 1000, 'xʸ')).toBe(Infinity));
  });

  describe('ʸ√x (y-th root)', () => {
    it('8^(1/3) ≈ 2',    () => expect(compute(8, 3, 'ʸ√x')).toBeCloseTo(2));
    it('16^(1/4) = 2',   () => expect(compute(16, 4, 'ʸ√x')).toBeCloseTo(2));
    it('root 0 → NaN',   () => expect(compute(8, 0, 'ʸ√x')).toBeNaN());
    it('(−8)^(1/3) ≈ −2',() => expect(compute(-8, 3, 'ʸ√x')).toBeCloseTo(-2));
    it('4^(1/2) = 2',    () => expect(compute(4, 2, 'ʸ√x')).toBeCloseTo(2));
  });

  describe('EE (scientific notation entry)', () => {
    it('1 × 10^3 = 1000',     () => expect(compute(1, 3, 'EE')).toBe(1000));
    it('2.5 × 10^2 = 250',    () => expect(compute(2.5, 2, 'EE')).toBe(250));
    it('1 × 10^−3 = 0.001',   () => expect(compute(1, -3, 'EE')).toBeCloseTo(0.001));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  applyScientific
// ─────────────────────────────────────────────────────────────────────────────
describe('applyScientific', () => {

  // ── sin ──────────────────────────────────────────────────────────────────
  describe('sin (rad)', () => {
    it('sin(0) = 0',           () => expect(applyScientific('sin', 0, 'rad', false)).toBe(0));
    it('sin(π/2) = 1',         () => expect(applyScientific('sin', Math.PI / 2, 'rad', false)).toBeCloseTo(1));
    it('sin(π) ≈ 0',           () => expect(applyScientific('sin', Math.PI, 'rad', false)).toBeCloseTo(0, 10));
    it('sin(3π/2) = −1',       () => expect(applyScientific('sin', 3 * Math.PI / 2, 'rad', false)).toBeCloseTo(-1));
  });

  describe('sin (deg)', () => {
    it('sin(0°) = 0',          () => expect(applyScientific('sin', 0, 'deg', false)).toBe(0));
    it('sin(90°) = 1',         () => expect(applyScientific('sin', 90, 'deg', false)).toBeCloseTo(1));
    it('sin(180°) ≈ 0',        () => expect(applyScientific('sin', 180, 'deg', false)).toBeCloseTo(0, 10));
    it('sin(270°) = −1',       () => expect(applyScientific('sin', 270, 'deg', false)).toBeCloseTo(-1));
    it('sin(30°) = 0.5',       () => expect(applyScientific('sin', 30, 'deg', false)).toBeCloseTo(0.5));
  });

  describe('asin (2nd sin)', () => {
    it('asin(1) = π/2 rad',    () => expect(applyScientific('sin', 1, 'rad', true)).toBeCloseTo(Math.PI / 2));
    it('asin(1) = 90 deg',     () => expect(applyScientific('sin', 1, 'deg', true)).toBeCloseTo(90));
    it('asin(0) = 0',          () => expect(applyScientific('sin', 0, 'rad', true)).toBeCloseTo(0));
    it('asin(0.5) = π/6 rad',  () => expect(applyScientific('sin', 0.5, 'rad', true)).toBeCloseTo(Math.PI / 6));
    it('asin(1.1) → NaN',      () => expect(applyScientific('sin', 1.1, 'rad', true)).toBeNaN());
    it('asin(−1.1) → NaN',     () => expect(applyScientific('sin', -1.1, 'rad', true)).toBeNaN());
  });

  // ── cos ──────────────────────────────────────────────────────────────────
  describe('cos (rad)', () => {
    it('cos(0) = 1',           () => expect(applyScientific('cos', 0, 'rad', false)).toBe(1));
    it('cos(π) = −1',          () => expect(applyScientific('cos', Math.PI, 'rad', false)).toBeCloseTo(-1));
    it('cos(π/2) ≈ 0',         () => expect(applyScientific('cos', Math.PI / 2, 'rad', false)).toBeCloseTo(0, 10));
  });

  describe('cos (deg)', () => {
    it('cos(0°) = 1',          () => expect(applyScientific('cos', 0, 'deg', false)).toBe(1));
    it('cos(90°) ≈ 0',         () => expect(applyScientific('cos', 90, 'deg', false)).toBeCloseTo(0, 10));
    it('cos(180°) = −1',       () => expect(applyScientific('cos', 180, 'deg', false)).toBeCloseTo(-1));
    it('cos(60°) = 0.5',       () => expect(applyScientific('cos', 60, 'deg', false)).toBeCloseTo(0.5));
  });

  describe('acos (2nd cos)', () => {
    it('acos(1) = 0',          () => expect(applyScientific('cos', 1, 'rad', true)).toBe(0));
    it('acos(−1) = π rad',     () => expect(applyScientific('cos', -1, 'rad', true)).toBeCloseTo(Math.PI));
    it('acos(−1) = 180 deg',   () => expect(applyScientific('cos', -1, 'deg', true)).toBeCloseTo(180));
    it('acos(0.5) = 60 deg',   () => expect(applyScientific('cos', 0.5, 'deg', true)).toBeCloseTo(60));
    it('acos(2) → NaN',        () => expect(applyScientific('cos', 2, 'rad', true)).toBeNaN());
    it('acos(−2) → NaN',       () => expect(applyScientific('cos', -2, 'rad', true)).toBeNaN());
  });

  // ── tan ──────────────────────────────────────────────────────────────────
  describe('tan (rad)', () => {
    it('tan(0) = 0',           () => expect(applyScientific('tan', 0, 'rad', false)).toBe(0));
    it('tan(π/4) = 1',         () => expect(applyScientific('tan', Math.PI / 4, 'rad', false)).toBeCloseTo(1));
    it('tan(−π/4) = −1',       () => expect(applyScientific('tan', -Math.PI / 4, 'rad', false)).toBeCloseTo(-1));
  });

  describe('tan (deg) — red tests: 90° must be undefined', () => {
    it('tan(0°) = 0',          () => expect(applyScientific('tan', 0, 'deg', false)).toBe(0));
    it('tan(45°) = 1',         () => expect(applyScientific('tan', 45, 'deg', false)).toBeCloseTo(1));
    it('tan(90°) → NaN',       () => expect(applyScientific('tan', 90, 'deg', false)).toBeNaN());   // would be 1.6e16 without guard
    it('tan(−90°) → NaN',      () => expect(applyScientific('tan', -90, 'deg', false)).toBeNaN());
    it('tan(270°) → NaN',      () => expect(applyScientific('tan', 270, 'deg', false)).toBeNaN());
    it('tan(135°) = −1',       () => expect(applyScientific('tan', 135, 'deg', false)).toBeCloseTo(-1));
  });

  describe('atan (2nd tan)', () => {
    it('atan(1) = π/4 rad',    () => expect(applyScientific('tan', 1, 'rad', true)).toBeCloseTo(Math.PI / 4));
    it('atan(1) = 45 deg',     () => expect(applyScientific('tan', 1, 'deg', true)).toBeCloseTo(45));
    it('atan(0) = 0',          () => expect(applyScientific('tan', 0, 'rad', true)).toBeCloseTo(0));
    it('atan always defined',  () => expect(applyScientific('tan', 1e10, 'rad', true)).toBeCloseTo(Math.PI / 2, 5));
  });

  // ── Hyperbolic ───────────────────────────────────────────────────────────
  describe('hyperbolic', () => {
    it('sinh(0) = 0',           () => expect(applyScientific('sinh', 0, 'rad', false)).toBe(0));
    it('sinh(1) ≈ 1.1752',      () => expect(applyScientific('sinh', 1, 'rad', false)).toBeCloseTo(1.17520119364));
    it('cosh(0) = 1',           () => expect(applyScientific('cosh', 0, 'rad', false)).toBe(1));
    it('cosh(1) ≈ 1.5431',      () => expect(applyScientific('cosh', 1, 'rad', false)).toBeCloseTo(1.54308063482));
    it('tanh(0) = 0',           () => expect(applyScientific('tanh', 0, 'rad', false)).toBe(0));
    it('tanh(1) ≈ 0.7616',      () => expect(applyScientific('tanh', 1, 'rad', false)).toBeCloseTo(0.76159415595));
    it('tanh large x → 1',      () => expect(applyScientific('tanh', 100, 'rad', false)).toBeCloseTo(1));
    it('tanh negative',         () => expect(applyScientific('tanh', -1, 'rad', false)).toBeCloseTo(-0.76159415595));
  });

  describe('inverse hyperbolic', () => {
    it('asinh(0) = 0',          () => expect(applyScientific('sinh', 0, 'rad', true)).toBe(0));
    it('asinh(sinh(2)) = 2',    () => expect(applyScientific('sinh', Math.sinh(2), 'rad', true)).toBeCloseTo(2));
    it('acosh(1) = 0',          () => expect(applyScientific('cosh', 1, 'rad', true)).toBe(0));
    it('acosh(0.5) → NaN',      () => expect(applyScientific('cosh', 0.5, 'rad', true)).toBeNaN());   // domain < 1
    it('acosh(0) → NaN',        () => expect(applyScientific('cosh', 0, 'rad', true)).toBeNaN());
    it('atanh(0) = 0',          () => expect(applyScientific('tanh', 0, 'rad', true)).toBe(0));
    it('atanh(0.5) ≈ 0.5493',   () => expect(applyScientific('tanh', 0.5, 'rad', true)).toBeCloseTo(0.54930614434));
    it('atanh(1) → NaN',        () => expect(applyScientific('tanh', 1, 'rad', true)).toBeNaN());
    it('atanh(−1) → NaN',       () => expect(applyScientific('tanh', -1, 'rad', true)).toBeNaN());
    it('atanh(1.5) → NaN',      () => expect(applyScientific('tanh', 1.5, 'rad', true)).toBeNaN());
  });

  // ── Powers ───────────────────────────────────────────────────────────────
  describe('powers and roots', () => {
    it('x²: 3² = 9',             () => expect(applyScientific('x²', 3, 'rad', false)).toBe(9));
    it('x²: (−4)² = 16',         () => expect(applyScientific('x²', -4, 'rad', false)).toBe(16));
    it('x²: 0² = 0',             () => expect(applyScientific('x²', 0, 'rad', false)).toBe(0));
    it('x³: 3³ = 27',            () => expect(applyScientific('x³', 3, 'rad', false)).toBe(27));
    it('x³: (−2)³ = −8',         () => expect(applyScientific('x³', -2, 'rad', false)).toBe(-8));
    it('√x: √9 = 3',             () => expect(applyScientific('√x', 9, 'rad', false)).toBe(3));
    it('√x: √0 = 0',             () => expect(applyScientific('√x', 0, 'rad', false)).toBe(0));
    it('√x: √2 ≈ 1.4142',        () => expect(applyScientific('√x', 2, 'rad', false)).toBeCloseTo(Math.SQRT2));
    it('√x: √(−1) → NaN',        () => expect(applyScientific('√x', -1, 'rad', false)).toBeNaN());
    it('∛x: ∛8 = 2',             () => expect(applyScientific('∛x', 8, 'rad', false)).toBeCloseTo(2));
    it('∛x: ∛(−27) = −3',        () => expect(applyScientific('∛x', -27, 'rad', false)).toBeCloseTo(-3));
    it('∛x: ∛0 = 0',             () => expect(applyScientific('∛x', 0, 'rad', false)).toBe(0));
  });

  // ── Exponential / log ────────────────────────────────────────────────────
  describe('eˣ and ln (via 2nd)', () => {
    it('eˣ(0) = 1',              () => expect(applyScientific('eˣ', 0, 'rad', false)).toBe(1));
    it('eˣ(1) = e',              () => expect(applyScientific('eˣ', 1, 'rad', false)).toBeCloseTo(Math.E));
    it('eˣ 2nd = ln: ln(1) = 0', () => expect(applyScientific('eˣ', 1, 'rad', true)).toBe(0));
    it('eˣ 2nd = ln: ln(e) = 1', () => expect(applyScientific('eˣ', Math.E, 'rad', true)).toBeCloseTo(1));
    it('eˣ 2nd: ln(0) → NaN',    () => expect(applyScientific('eˣ', 0, 'rad', true)).toBeNaN());
    it('eˣ 2nd: ln(−1) → NaN',   () => expect(applyScientific('eˣ', -1, 'rad', true)).toBeNaN());
  });

  describe('10ˣ and log (via 2nd)', () => {
    it('10ˣ(0) = 1',              () => expect(applyScientific('10ˣ', 0, 'rad', false)).toBe(1));
    it('10ˣ(2) = 100',            () => expect(applyScientific('10ˣ', 2, 'rad', false)).toBe(100));
    it('10ˣ 2nd = log(100) = 2',  () => expect(applyScientific('10ˣ', 100, 'rad', true)).toBeCloseTo(2));
    it('10ˣ 2nd: log(0) → NaN',   () => expect(applyScientific('10ˣ', 0, 'rad', true)).toBeNaN());
    it('10ˣ 2nd: log(−5) → NaN',  () => expect(applyScientific('10ˣ', -5, 'rad', true)).toBeNaN());
  });

  describe('ln direct', () => {
    it('ln(1) = 0',              () => expect(applyScientific('ln', 1, 'rad', false)).toBe(0));
    it('ln(e) = 1',              () => expect(applyScientific('ln', Math.E, 'rad', false)).toBeCloseTo(1));
    it('ln(0) → NaN',            () => expect(applyScientific('ln', 0, 'rad', false)).toBeNaN());
    it('ln(−5) → NaN',           () => expect(applyScientific('ln', -5, 'rad', false)).toBeNaN());
  });

  describe('log (base 10)', () => {
    it('log(1) = 0',             () => expect(applyScientific('log', 1, 'rad', false)).toBe(0));
    it('log(10) = 1',            () => expect(applyScientific('log', 10, 'rad', false)).toBeCloseTo(1));
    it('log(100) = 2',           () => expect(applyScientific('log', 100, 'rad', false)).toBeCloseTo(2));
    it('log(0.001) = −3',        () => expect(applyScientific('log', 0.001, 'rad', false)).toBeCloseTo(-3));
    it('log(0) → NaN',           () => expect(applyScientific('log', 0, 'rad', false)).toBeNaN());
    it('log(−1) → NaN',          () => expect(applyScientific('log', -1, 'rad', false)).toBeNaN());
  });

  // ── Other unary functions ────────────────────────────────────────────────
  describe('1/x', () => {
    it('1/4 = 0.25',             () => expect(applyScientific('1/x', 4, 'rad', false)).toBe(0.25));
    it('1/(−2) = −0.5',          () => expect(applyScientific('1/x', -2, 'rad', false)).toBe(-0.5));
    it('1/0 → NaN',              () => expect(applyScientific('1/x', 0, 'rad', false)).toBeNaN());
    it('1/1 = 1',                () => expect(applyScientific('1/x', 1, 'rad', false)).toBe(1));
  });

  describe('x!', () => {
    it('0! = 1',                 () => expect(applyScientific('x!', 0, 'rad', false)).toBe(1));
    it('5! = 120',               () => expect(applyScientific('x!', 5, 'rad', false)).toBe(120));
    it('10! = 3628800',          () => expect(applyScientific('x!', 10, 'rad', false)).toBe(3628800));
    it('170! is finite',         () => expect(isFinite(applyScientific('x!', 170, 'rad', false))).toBe(true));
    it('171! → Infinity',        () => expect(applyScientific('x!', 171, 'rad', false)).toBe(Infinity));
    it('(−1)! → NaN',            () => expect(applyScientific('x!', -1, 'rad', false)).toBeNaN());
    it('2.5! → NaN',             () => expect(applyScientific('x!', 2.5, 'rad', false)).toBeNaN());
  });

  describe('constants and misc', () => {
    it('π = Math.PI',            () => expect(applyScientific('π', 0, 'rad', false)).toBe(Math.PI));
    it('e = Math.E',             () => expect(applyScientific('e', 0, 'rad', false)).toBe(Math.E));
    // +/- and % are state-level ops, tested via opApplyFunc below
    it('Rand in [0,1)',          () => {
      const r = applyScientific('Rand', 0, 'rad', false);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  State machine — digit input
// ─────────────────────────────────────────────────────────────────────────────
describe('opInputDigit', () => {
  it('replaces leading zero',       () => expect(opInputDigit(createState(), '7').raw).toBe('7'));
  it('keeps 0 when typing 0',       () => expect(opInputDigit(createState(), '0').raw).toBe('0'));
  it('appends digits',              () => expect(seq('1','2','3').raw).toBe('123'));
  it('respects 10-digit limit',     () => {
    let s = createState();
    for (let i = 0; i < 15; i++) s = opInputDigit(s, '1');
    expect(s.raw.length).toBe(10);
  });
  it('resets on shouldReset flag',  () => {
    const s = opInputDigit({ ...createState(), raw: '42', shouldReset: true }, '9');
    expect(s.raw).toBe('9');
    expect(s.shouldReset).toBe(false);
  });
  it('clears error before typing',  () => {
    const err = { ...createState(), isError: true, raw: 'Taşma' };
    const s   = opInputDigit(err, '5');
    expect(s.isError).toBe(false);
    expect(s.raw).toBe('5');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  State machine — decimal
// ─────────────────────────────────────────────────────────────────────────────
describe('opDecimal', () => {
  it('adds decimal point',           () => expect(opDecimal(createState()).raw).toBe('0.'));
  it('no double decimal',            () => {
    const s = opDecimal({ ...createState(), raw: '3.' });
    expect(s.raw).toBe('3.');
  });
  it('starts fresh after shouldReset',() => {
    const s = opDecimal({ ...createState(), shouldReset: true });
    expect(s.raw).toBe('0.');
    expect(s.shouldReset).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  State machine — basic arithmetic
// ─────────────────────────────────────────────────────────────────────────────
describe('arithmetic (state machine)', () => {
  it('2 + 3 = 5',                  () => expect(seq('2','+','3','=').raw).toBe('5'));
  it('10 − 4 = 6',                 () => expect(seq('1','0','−','4','=').raw).toBe('6'));
  it('6 × 7 = 42',                 () => expect(seq('6','×','7','=').raw).toBe('42'));
  it('15 ÷ 3 = 5',                 () => expect(seq('1','5','÷','3','=').raw).toBe('5'));

  // Red test: floating-point noise must be stripped
  it('0.1 + 0.2 = 0.3 (no noise)', () => expect(seq('0','.','1','+','0','.','2','=').raw).toBe('0.3'));
  it('0.3 − 0.1 = 0.2',            () => expect(seq('0','.','3','−','0','.','1','=').raw).toBe('0.2'));

  it('chained left-to-right: 2+3×4 = 20', () => expect(seq('2','+','3','×','4','=').raw).toBe('20'));
  it('chained: 5 + 3 − 2 = 6',     () => expect(seq('5','+','3','−','2','=').raw).toBe('6'));
  it('negative result',             () => expect(seq('3','−','5','=').raw).toBe('-2'));

  // Repeat equals
  it('repeat =: 5+3=8, then =→11, then =→14', () => {
    let s = seq('5', '+', '3', '='); // 8
    expect(s.raw).toBe('8');
    s = opEquals(s); // 8 + 3 = 11
    expect(s.raw).toBe('11');
    s = opEquals(s); // 11 + 3 = 14
    expect(s.raw).toBe('14');
  });

  // Operator after = uses previous result
  it('= then new op starts from result', () => {
    let s = seq('4', '+', '6', '='); // 10
    s = opHandleOp(s, '×');          // 10 ×
    s = opInputDigit(s, '3');
    s = opEquals(s);                 // 10 × 3 = 30
    expect(s.raw).toBe('30');
  });

  // Change pending operator before entering second operand
  it('changing op before 2nd operand updates op', () => {
    let s = seq('5', '+');
    s = opHandleOp(s, '×'); // change + to ×
    s = opInputDigit(s, '3');
    s = opEquals(s); // 5 × 3 = 15
    expect(s.raw).toBe('15');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  Error conditions
// ─────────────────────────────────────────────────────────────────────────────
describe('error handling', () => {

  it('division by zero via =',    () => {
    let s = seq('5', '÷');
    s = opInputDigit(s, '0');
    s = opEquals(s);
    expect(s.isError).toBe(true);
    expect(s.raw).toBe('Sıfıra bölünemez');
  });

  it('division by zero via chained op', () => {
    let s = seq('8', '÷');
    s = opInputDigit(s, '0');
    s = opHandleOp(s, '+'); // triggers computation of 8÷0
    expect(s.isError).toBe(true);
    expect(s.raw).toBe('Sıfıra bölünemez');
  });

  it('√(−1) → Tanımsız',          () => {
    const s = opApplyFunc(stateWith('-1'), '√x');
    expect(s.isError).toBe(true);
    expect(s.raw).toBe('Tanımsız');
  });

  it('ln(0) → Tanımsız',          () => {
    expect(opApplyFunc(stateWith('0'), 'ln').raw).toBe('Tanımsız');
  });

  it('ln(−3) → Tanımsız',         () => {
    expect(opApplyFunc(stateWith('-3'), 'ln').raw).toBe('Tanımsız');
  });

  it('log(0) → Tanımsız',         () => {
    expect(opApplyFunc(stateWith('0'), 'log').raw).toBe('Tanımsız');
  });

  it('1/0 → Sıfıra bölünemez',    () => {
    const s = opApplyFunc(stateWith('0'), '1/x');
    expect(s.raw).toBe('Sıfıra bölünemez');
  });

  it('asin(1.5) → Tanımsız',      () => {
    const s = opApplyFunc({ ...stateWith('1.5'), isSecond: true }, 'sin');
    expect(s.isError).toBe(true);
  });

  it('acos(−2) → Tanımsız',       () => {
    const s = opApplyFunc({ ...stateWith('-2'), isSecond: true }, 'cos');
    expect(s.isError).toBe(true);
  });

  it('acosh(0.9) → Tanımsız',     () => {
    const s = opApplyFunc({ ...stateWith('0.9'), isSecond: true }, 'cosh');
    expect(s.isError).toBe(true);
  });

  it('atanh(1) → Tanımsız',       () => {
    const s = opApplyFunc({ ...stateWith('1'), isSecond: true }, 'tanh');
    expect(s.isError).toBe(true);
  });

  it('(−5)! → Tanımsız',          () => {
    const s = opApplyFunc(stateWith('-5'), 'x!');
    expect(s.raw).toBe('Tanımsız');
  });

  it('2.5! → Tanımsız',           () => {
    const s = opApplyFunc(stateWith('2.5'), 'x!');
    expect(s.raw).toBe('Tanımsız');
  });

  it('171! → Taşma',              () => {
    const s = opApplyFunc(stateWith('171'), 'x!');
    expect(s.raw).toBe('Taşma');
  });

  it('10^1000 → Taşma',           () => {
    let s = opInputDigit(createState(), '1');
    s = opInputDigit(s, '0');
    s = opHandleBinOp(s, 'xʸ');
    s = opInputDigit(s, '1');
    s = opInputDigit(s, '0');
    s = opInputDigit(s, '0');
    s = opInputDigit(s, '0');
    s = opEquals(s);
    expect(s.isError).toBe(true);
    expect(s.raw).toBe('Taşma');
  });

  it('ʸ√x with exponent 0 → Tanımsız', () => {
    let s = opInputDigit(createState(), '8');
    s = opHandleBinOp(s, 'ʸ√x');
    s = opInputDigit(s, '0');
    s = opEquals(s);
    expect(s.isError).toBe(true);
    expect(s.raw).toBe('Tanımsız');
  });

  it('tan(90°) → Tanımsız',       () => {
    const s = opApplyFunc({ ...stateWith('90'), angleMode: 'deg' }, 'tan');
    expect(s.isError).toBe(true);
  });

  it('clear resets error state',   () => {
    const err = { ...createState(), isError: true, raw: 'Sıfıra bölünemez' };
    const s   = opClear(err);
    expect(s.isError).toBe(false);
    expect(s.raw).toBe('0');
  });

  it('op after error does nothing', () => {
    const err = { ...createState(), isError: true };
    expect(opHandleOp(err, '+').isError).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  Percent operator
// ─────────────────────────────────────────────────────────────────────────────
describe('percent operator', () => {
  it('simple %: 50% = 0.5',        () => {
    expect(opApplyFunc(stateWith('50'), '%').raw).toBe('0.5');
  });

  it('simple %: 100% = 1',         () => {
    expect(opApplyFunc(stateWith('100'), '%').raw).toBe('1');
  });

  // Red test: contextual percent must keep pendingOp so = can finish
  it('100 + 10% = 110 (contextual)', () => {
    let s = seq('1','0','0');
    s = opHandleOp(s, '+');
    s = opInputDigit(s, '1');
    s = opInputDigit(s, '0');
    s = opApplyFunc(s, '%'); // 10% of 100 = 10; pendingOp stays
    expect(s.raw).toBe('10');
    expect(s.pendingOp).toBe('+');   // must still be set
    expect(s.prev).toBe(100);        // must still be set
    s = opEquals(s);
    expect(s.raw).toBe('110');       // 100 + 10 = 110
  });

  it('200 − 25% = 150 (contextual)',() => {
    let s = seq('2','0','0');
    s = opHandleOp(s, '−');
    s = opInputDigit(s, '2');
    s = opInputDigit(s, '5');
    s = opApplyFunc(s, '%'); // 25% of 200 = 50
    s = opEquals(s);
    expect(s.raw).toBe('150');
  });

  it('200 × 10% just divides by 100', () => {
    let s = seq('2','0','0');
    s = opHandleOp(s, '×');
    s = opInputDigit(s, '1');
    s = opInputDigit(s, '0');
    s = opApplyFunc(s, '%'); // × context → just 10/100 = 0.1
    expect(parseFloat(s.raw)).toBeCloseTo(0.1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  Scientific functions via state machine
// ─────────────────────────────────────────────────────────────────────────────
describe('scientific via state machine', () => {
  it('sin(π/2) = 1',        () => {
    const s = opApplyFunc(stateWith(String(Math.PI / 2)), 'sin');
    expect(parseFloat(s.raw)).toBeCloseTo(1);
  });

  it('5! = 120',             () => {
    expect(opApplyFunc(stateWith('5'), 'x!').raw).toBe('120');
  });

  it('π constant',           () => {
    const s = opApplyFunc(stateWith('0'), 'π');
    expect(parseFloat(s.raw)).toBeCloseTo(Math.PI, 10);
  });

  it('e constant',           () => {
    const s = opApplyFunc(stateWith('0'), 'e');
    expect(parseFloat(s.raw)).toBeCloseTo(Math.E, 10);
  });

  it('2nd flag turns off after func', () => {
    const s = opApplyFunc({ ...stateWith('1'), isSecond: true }, 'sin');
    expect(s.isSecond).toBe(false);
  });

  it('asin(1) in DEG = 90',  () => {
    const s = opApplyFunc({ ...stateWith('1'), angleMode: 'deg', isSecond: true }, 'sin');
    expect(parseFloat(s.raw)).toBeCloseTo(90);
  });

  it('xʸ: 2 ^ 8 = 256',     () => {
    let s = opInputDigit(createState(), '2');
    s = opHandleBinOp(s, 'xʸ');
    s = opInputDigit(s, '8');
    s = opEquals(s);
    expect(s.raw).toBe('256');
  });

  it('ʸ√x: ∛8 = 2',         () => {
    let s = opInputDigit(createState(), '8');
    s = opHandleBinOp(s, 'ʸ√x');
    s = opInputDigit(s, '3');
    s = opEquals(s);
    expect(parseFloat(s.raw)).toBeCloseTo(2);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  +/- sign toggle
// ─────────────────────────────────────────────────────────────────────────────
describe('+/- toggle', () => {
  it('positive → negative',           () => expect(opApplyFunc(stateWith('5'), '+/-').raw).toBe('-5'));
  it('negative → positive',           () => expect(opApplyFunc(stateWith('-5'), '+/-').raw).toBe('5'));
  it('preserves pending op',          () => {
    const s = { ...stateWith('10'), prev: 100, pendingOp: '+' };
    const after = opApplyFunc(s, '+/-');
    expect(after.pendingOp).toBe('+');
    expect(after.raw).toBe('-10');
  });
  it('zero → −0 string',              () => expect(opApplyFunc(stateWith('0'), '+/-').raw).toBe('-0'));
  it('decimal preserved',             () => expect(opApplyFunc(stateWith('3.14'), '+/-').raw).toBe('-3.14'));
});

// ─────────────────────────────────────────────────────────────────────────────
//  Backspace
// ─────────────────────────────────────────────────────────────────────────────
describe('opBackspace', () => {
  it('removes last digit',           () => expect(opBackspace(stateWith('123')).raw).toBe('12'));
  it('single digit → 0',            () => expect(opBackspace(stateWith('7')).raw).toBe('0'));
  it('error state → clear',         () => {
    const s = opBackspace({ ...createState(), isError: true, raw: 'Taşma' });
    expect(s.raw).toBe('0');
    expect(s.isError).toBe(false);
  });
  it('shouldReset → clear',         () => {
    const s = opBackspace({ ...createState(), raw: '99', shouldReset: true });
    expect(s.raw).toBe('0');
  });
  it('-1 → 0',                      () => expect(opBackspace(stateWith('-1')).raw).toBe('0'));
  it('-12 → -1',                    () => expect(opBackspace(stateWith('-12')).raw).toBe('-1'));
});

// ─────────────────────────────────────────────────────────────────────────────
//  Memory
// ─────────────────────────────────────────────────────────────────────────────
describe('memory operations', () => {
  it('ms stores, mr recalls',        () => {
    let s = opMemStore(stateWith('42'));
    s = opInputDigit(s, '7'); // change display
    s = opMemRecall(s);
    expect(s.raw).toBe('42');
    expect(s.memHasVal).toBe(true);
  });

  it('mc clears memory',             () => {
    let s = opMemStore(stateWith('10'));
    s = opMemClear(s);
    expect(s.memory).toBe(0);
    expect(s.memHasVal).toBe(false);
  });

  it('mr with no memory → no change',() => {
    const s = opMemRecall(createState());
    expect(s.raw).toBe('0');
  });

  it('m+ accumulates',               () => {
    let s = opMemAdd(stateWith('5'));        // memory = 0+5 = 5
    s = opInputDigit({ ...s, shouldReset: true }, '3'); // reset display to '3'
    s = opMemAdd(s);                         // memory = 5+3 = 8
    expect(s.memory).toBe(8);
  });

  it('m− subtracts',                 () => {
    let s = opMemStore(stateWith('10'));
    s = opMemSubtract({ ...s, raw: '3' }); // memory = 10 - 3 = 7
    expect(s.memory).toBe(7);
  });

  it('clear preserves memory',        () => {
    let s = opMemStore(stateWith('99'));
    s = opClear(s);
    expect(s.memory).toBe(99);
    expect(s.memHasVal).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  Angle mode toggle
// ─────────────────────────────────────────────────────────────────────────────
describe('opToggleAngle', () => {
  it('rad → deg', () => expect(opToggleAngle(createState()).angleMode).toBe('deg'));
  it('deg → rad', () => expect(opToggleAngle({ ...createState(), angleMode: 'deg' }).angleMode).toBe('rad'));
  it('sin changes value with angle mode', () => {
    const inRad = opApplyFunc(stateWith(String(Math.PI / 2)), 'sin');
    const inDeg = opApplyFunc({ ...stateWith('90'), angleMode: 'deg' }, 'sin');
    expect(parseFloat(inRad.raw)).toBeCloseTo(1);
    expect(parseFloat(inDeg.raw)).toBeCloseTo(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
//  Edge cases & regression tests
// ─────────────────────────────────────────────────────────────────────────────
describe('edge cases', () => {
  it('= with no operator → no change',  () => {
    const s = opEquals(stateWith('5'));
    expect(s.raw).toBe('5');
  });

  it('very large chain stays finite',   () => {
    let s = seq('9','9','9','×','9','9','9','=');
    expect(s.isError).toBe(false);
    expect(parseFloat(s.raw)).toBe(998001);
  });

  it('opClear preserves angle mode',   () => {
    const s = opClear({ ...createState(), angleMode: 'deg' });
    expect(s.angleMode).toBe('deg');
  });

  it('inputDigit after = resets display', () => {
    let s = seq('3', '+', '4', '='); // 7
    s = opInputDigit(s, '9');
    expect(s.raw).toBe('9'); // started fresh
  });

  it('opToggle2nd flips flag', () => {
    let s = opToggle2nd(createState());
    expect(s.isSecond).toBe(true);
    s = opToggle2nd(s);
    expect(s.isSecond).toBe(false);
  });

  it('identity: x^1 = x',             () => {
    let s = seq('7');
    s = opHandleBinOp(s, 'xʸ');
    s = opInputDigit(s, '1');
    s = opEquals(s);
    expect(s.raw).toBe('7');
  });

  it('ln(eˣ) round-trips',            () => {
    const forward = opApplyFunc(stateWith('3'), 'eˣ');  // e^3
    const back    = opApplyFunc(forward, 'ln');           // ln(e^3) ≈ 3
    expect(parseFloat(back.raw)).toBeCloseTo(3, 8);
  });

  it('log(10^x) round-trips',         () => {
    const forward = opApplyFunc(stateWith('4'), '10ˣ'); // 10^4 = 10000
    const back    = opApplyFunc(forward, 'log');          // log(10000) = 4
    expect(parseFloat(back.raw)).toBeCloseTo(4, 8);
  });

  it('sin²+cos²=1 (Pythagorean identity)', () => {
    const angle = String(Math.PI / 7);
    const sinV  = parseFloat(opApplyFunc(stateWith(angle), 'sin').raw);
    const cosV  = parseFloat(opApplyFunc(stateWith(angle), 'cos').raw);
    expect(sinV * sinV + cosV * cosV).toBeCloseTo(1, 10);
  });

  it('sqrt(x)^2 = x for positive x',  () => {
    const sqrtS = opApplyFunc(stateWith('49'), '√x');  // √49 = 7
    const sq    = opApplyFunc(sqrtS, 'x²');             // 7² = 49
    expect(parseFloat(sq.raw)).toBeCloseTo(49);
  });
});
