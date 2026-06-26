// Pure calculator logic — no DOM dependencies.
// All state-mutation functions return a NEW CalcState (immutable pattern).

export type AngleMode = 'rad' | 'deg';

export interface CalcState {
  raw: string;           // current display string (no commas)
  prev: number | null;   // first operand for binary ops
  pendingOp: string | null;
  shouldReset: boolean;  // next digit replaces display
  isError: boolean;
  memory: number;
  memHasVal: boolean;
  angleMode: AngleMode;
  isSecond: boolean;     // 2nd function toggle
  repeatOp: string | null;
  repeatVal: number | null;
}

export function createState(): CalcState {
  return {
    raw: '0', prev: null, pendingOp: null,
    shouldReset: false, isError: false,
    memory: 0, memHasVal: false,
    angleMode: 'rad', isSecond: false,
    repeatOp: null, repeatVal: null,
  };
}

function errState(s: CalcState, msg: string): CalcState {
  return {
    ...s,
    raw: msg, isError: true, prev: null,
    pendingOp: null, shouldReset: true,
    repeatOp: null, repeatVal: null,
  };
}

// ─── Formatting ─────────────────────────────────────────────────────────────

export function fmtNum(v: number): string | null {
  if (!isFinite(v) || isNaN(v)) return null;

  // Large / very small → scientific notation
  if (Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-10)) {
    return v.toExponential(8).replace(/\.?0+e/, 'e');
  }

  // Round to 12 sig-figs to strip float noise (0.1+0.2 → 0.3)
  const rounded = parseFloat(v.toPrecision(12));
  return rounded.toString();
}

export function withCommas(str: string): string {
  if (!str || str.includes('e') || str.includes('E')) return str ?? '';
  const neg = str.startsWith('-');
  const abs = neg ? str.slice(1) : str;
  const [int, dec] = abs.split('.');
  const intFmt = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const result = dec !== undefined ? `${intFmt}.${dec}` : intFmt;
  return neg ? `-${result}` : result;
}

// ─── Pure math helpers ──────────────────────────────────────────────────────

export function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) return NaN;
  if (n > 170) return Infinity;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/** Binary compute — returns NaN/Infinity for caller to handle as errors. */
export function compute(a: number, b: number, op: string): number {
  switch (op) {
    case '+':    return a + b;
    case '−':    return a - b;
    case '×':    return a * b;
    case '÷':    return b === 0 ? NaN : a / b;
    case 'xʸ':   return Math.pow(a, b);
    case 'ʸ√x':
      if (b === 0) return NaN;
      // JS Math.pow(-8, 1/3) = NaN; handle negative base with odd integer root explicitly
      if (a < 0 && Number.isInteger(b) && Math.abs(b) % 2 !== 0) return -Math.pow(-a, 1 / b);
      return Math.pow(a, 1 / b);
    case 'EE':   return a * Math.pow(10, b);
    default:     return b;
  }
}

/**
 * Unary scientific function — returns NaN for domain errors, Infinity for
 * overflow. Does NOT set error state; caller decides the error message.
 */
export function applyScientific(
  fn: string, v: number, angleMode: AngleMode, isSecond: boolean,
): number {
  const rad = angleMode === 'rad';
  const toR = (d: number) => d * Math.PI / 180;
  const toD = (r: number) => r * 180 / Math.PI;

  switch (fn) {
    // ── Trigonometry ──────────────────────────────────────────────────────
    case 'sin':
      if (isSecond) {
        if (Math.abs(v) > 1) return NaN;
        return rad ? Math.asin(v) : toD(Math.asin(v));
      }
      return rad ? Math.sin(v) : Math.sin(toR(v));

    case 'cos':
      if (isSecond) {
        if (Math.abs(v) > 1) return NaN;
        return rad ? Math.acos(v) : toD(Math.acos(v));
      }
      return rad ? Math.cos(v) : Math.cos(toR(v));

    case 'tan':
      if (isSecond) return rad ? Math.atan(v) : toD(Math.atan(v));
      if (!rad) {
        const norm = ((v % 180) + 180) % 180;
        if (Math.abs(norm - 90) < 1e-9) return NaN;
      }
      return rad ? Math.tan(v) : Math.tan(toR(v));

    // ── Hyperbolic ────────────────────────────────────────────────────────
    case 'sinh': return isSecond ? Math.asinh(v) : Math.sinh(v);

    case 'cosh':
      if (isSecond) { if (v < 1) return NaN; return Math.acosh(v); }
      return Math.cosh(v);

    case 'tanh':
      if (isSecond) { if (Math.abs(v) >= 1) return NaN; return Math.atanh(v); }
      return Math.tanh(v);

    // ── Powers ────────────────────────────────────────────────────────────
    case 'x²':  return Math.pow(v, 2);
    case 'x³':  return Math.pow(v, 3);
    case '√x':  return v < 0 ? NaN : Math.sqrt(v);
    case '∛x':  return Math.cbrt(v);

    case 'eˣ':
      if (isSecond) { if (v <= 0) return NaN; return Math.log(v); }
      return Math.exp(v);

    case '10ˣ':
      if (isSecond) { if (v <= 0) return NaN; return Math.log10(v); }
      return Math.pow(10, v);

    // ── Logarithms ────────────────────────────────────────────────────────
    case 'ln':  if (v <= 0) return NaN; return Math.log(v);
    case 'log': if (v <= 0) return NaN; return Math.log10(v);

    // ── Other ─────────────────────────────────────────────────────────────
    case '1/x': return v === 0 ? NaN : 1 / v;

    case 'x!':
      if (v < 0 || !Number.isInteger(v)) return NaN;
      if (v > 170) return Infinity;
      return factorial(v);

    case 'π':    return Math.PI;
    case 'e':    return Math.E;
    case 'Rand': return Math.random();

    default: return NaN;
  }
}

// ─── State-machine operations ────────────────────────────────────────────────

export function opInputDigit(state: CalcState, d: string): CalcState {
  if (state.isError) state = createState();
  const maxLen = 10;

  if (state.shouldReset) {
    return { ...state, raw: d === '0' ? '0' : d, shouldReset: false };
  }

  let raw = state.raw;
  if (raw === '0') { raw = d === '0' ? '0' : d; }
  else if (raw === '-0') { raw = '-' + d; }
  else {
    const digits = raw.replace('-', '').replace('.', '').length;
    if (digits >= maxLen) return state;
    raw += d;
  }
  return { ...state, raw };
}

export function opDecimal(state: CalcState): CalcState {
  if (state.isError) state = createState();
  if (state.shouldReset) return { ...state, raw: '0.', shouldReset: false };
  if (state.raw.includes('.')) return state;
  return { ...state, raw: state.raw + '.' };
}

export function opHandleOp(state: CalcState, op: string): CalcState {
  if (state.isError) return state;
  const cur = parseFloat(state.raw);
  let raw = state.raw;
  let prev: number = cur;

  if (state.pendingOp !== null && !state.shouldReset) {
    // Detect division-by-zero before compute
    if (state.pendingOp === '÷' && cur === 0) return errState(state, 'Sıfıra bölünemez');
    if (state.pendingOp === 'ʸ√x' && cur === 0) return errState(state, 'Tanımsız');

    const r = compute(state.prev!, cur, state.pendingOp);
    if (isNaN(r) || !isFinite(r)) return errState(state, 'Taşma');
    const str = fmtNum(r);
    if (!str) return errState(state, 'Taşma');
    raw = str;
    prev = r;
  }

  return { ...state, raw, prev, pendingOp: op, shouldReset: true, repeatOp: null, repeatVal: null };
}

export function opEquals(state: CalcState): CalcState {
  if (state.isError) return state;
  const cur = parseFloat(state.raw);
  let first: number, second: number, op: string;

  if (state.pendingOp !== null) {
    first = state.prev!;
    second = cur;
    op = state.pendingOp;
  } else if (state.repeatOp !== null) {
    first = cur;
    second = state.repeatVal!;
    op = state.repeatOp;
  } else {
    return state;
  }

  if (op === '÷' && second === 0) return errState(state, 'Sıfıra bölünemez');
  if (op === 'ʸ√x' && second === 0) return errState(state, 'Tanımsız');

  const r = compute(first, second, op);
  if (isNaN(r) || !isFinite(r)) return errState(state, 'Taşma');
  const str = fmtNum(r);
  if (!str) return errState(state, 'Taşma');

  return { ...state, raw: str, prev: r, pendingOp: null, shouldReset: true, repeatOp: op, repeatVal: second };
}

export function opClear(state: CalcState): CalcState {
  return { ...createState(), memory: state.memory, memHasVal: state.memHasVal, angleMode: state.angleMode };
}

export function opBackspace(state: CalcState): CalcState {
  if (state.isError || state.shouldReset) return opClear(state);
  const raw = state.raw;
  if (raw.length <= 1 || (raw.length === 2 && raw.startsWith('-'))) return { ...state, raw: '0' };
  const next = raw.slice(0, -1);
  return { ...state, raw: next === '-' ? '0' : next };
}

export function opApplyFunc(state: CalcState, fn: string): CalcState {
  if (state.isError) return createState();

  // +/- toggles sign at string level; preserves pending binary op
  if (fn === '+/-') {
    const raw = state.raw.startsWith('-') ? state.raw.slice(1) : '-' + state.raw;
    return { ...state, raw };
  }

  // EE delegates to binary-op path
  if (fn === 'EE') return opHandleBinOp(state, 'EE');

  const v = parseFloat(state.raw);

  // Contextual percent: keeps pendingOp/prev so user can press = to finish
  if (fn === '%') {
    let result: number;
    if (state.prev !== null && state.pendingOp !== null &&
        (state.pendingOp === '+' || state.pendingOp === '−')) {
      result = state.prev * v / 100;
      const str = fmtNum(result);
      if (!str) return errState(state, 'Taşma');
      // Intentionally keep prev + pendingOp so = works
      return { ...state, raw: str, shouldReset: true };
    }
    result = v / 100;
    const str = fmtNum(result);
    if (!str) return errState(state, 'Taşma');
    return { ...state, raw: str, shouldReset: true, prev: null, pendingOp: null };
  }

  const result = applyScientific(fn, v, state.angleMode, state.isSecond);

  if (isNaN(result)) {
    if (fn === '1/x' && v === 0) return errState(state, 'Sıfıra bölünemez');
    return errState(state, 'Tanımsız');
  }
  if (!isFinite(result)) return errState(state, 'Taşma');

  const str = fmtNum(result);
  if (!str) return errState(state, 'Taşma');

  return { ...state, raw: str, prev: null, pendingOp: null, shouldReset: true, isSecond: false };
}

export function opHandleBinOp(state: CalcState, op: string): CalcState {
  if (state.isError) return state;
  return { ...state, prev: parseFloat(state.raw), pendingOp: op, shouldReset: true };
}

export function opToggleAngle(state: CalcState): CalcState {
  return { ...state, angleMode: state.angleMode === 'rad' ? 'deg' : 'rad' };
}

export function opToggle2nd(state: CalcState): CalcState {
  return { ...state, isSecond: !state.isSecond };
}

// ─── Memory ──────────────────────────────────────────────────────────────────

export function opMemClear(state: CalcState):    CalcState { return { ...state, memory: 0, memHasVal: false }; }
export function opMemStore(state: CalcState):    CalcState { const v = parseFloat(state.raw); return isNaN(v) ? state : { ...state, memory: v, memHasVal: true }; }
export function opMemAdd(state: CalcState):      CalcState { const v = parseFloat(state.raw); return isNaN(v) ? state : { ...state, memory: state.memory + v, memHasVal: true }; }
export function opMemSubtract(state: CalcState): CalcState { const v = parseFloat(state.raw); return isNaN(v) ? state : { ...state, memory: state.memory - v, memHasVal: true }; }

export function opMemRecall(state: CalcState): CalcState {
  if (!state.memHasVal) return state;
  const str = fmtNum(state.memory);
  return str ? { ...state, raw: str, shouldReset: true } : state;
}
