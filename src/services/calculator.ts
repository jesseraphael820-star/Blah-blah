/** Calculator engine: an explicit state machine plus a tiny expression parser. No eval anywhere. */
export type Op = '+' | '-' | '×' | '÷';
export interface CalcState { display: string; acc: number | null; op: Op | null; last: { op: Op; value: number } | null; fresh: boolean; error: string | null; memory: number; tape: string }
export type CalcKey =
  | { t: 'digit'; d: string } | { t: 'dot' } | { t: 'op'; op: Op } | { t: 'equals' } | { t: 'percent' } | { t: 'clear' } | { t: 'clear-entry' }
  | { t: 'back' } | { t: 'sign' } | { t: 'sqrt' } | { t: 'square' } | { t: 'inverse' } | { t: 'mc' } | { t: 'mr' } | { t: 'm+' } | { t: 'm-' };
export const initialCalc: CalcState = { display: '0', acc: null, op: null, last: null, fresh: true, error: null, memory: 0, tape: '' };
const MAX_DIGITS = 16;

/** Rounds away binary noise (0.1 + 0.2) and switches to exponent form for extreme values. */
export function toDisplay(n: number): string {
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e16 || a < 1e-9) return n.toExponential(9).replace(/\.?0+e/, 'e');
  return String(Number(n.toPrecision(14)));
}
export function groupDigits(s: string): string {
  if (/e/i.test(s)) return s;
  const [i, f] = s.split('.');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f !== undefined ? `.${f}` : '');
}
const apply = (a: number, op: Op, b: number) => (op === '+' ? a + b : op === '-' ? a - b : op === '×' ? a * b : a / b);
const fail = (s: CalcState, error: string): CalcState => ({ ...initialCalc, memory: s.memory, error, display: '0' });

export function press(s: CalcState, k: CalcKey): CalcState {
  if (s.error && k.t !== 'mc') s = { ...initialCalc, memory: s.memory };
  const v = Number(s.display);
  const result = (n: number, extra: Partial<CalcState> = {}): CalcState => (Number.isFinite(n) ? { ...s, display: toDisplay(n), fresh: true, ...extra } : fail(s, 'That number is too large'));
  switch (k.t) {
    case 'digit':
      if (s.fresh) return { ...s, display: k.d, fresh: false, tape: s.op ? s.tape : '' };
      if (s.display.replace(/\D/g, '').length >= MAX_DIGITS) return s;
      return { ...s, display: s.display === '0' ? k.d : s.display === '-0' ? `-${k.d}` : s.display + k.d };
    case 'dot':
      if (s.fresh) return { ...s, display: '0.', fresh: false, tape: s.op ? s.tape : '' };
      return s.display.includes('.') ? s : { ...s, display: `${s.display}.` };
    case 'op': {
      if (s.op && s.fresh && s.acc !== null) return { ...s, op: k.op, tape: `${toDisplay(s.acc)} ${k.op}` };
      if (s.op && s.acc !== null) {
        if (s.op === '÷' && v === 0) return fail(s, 'Can’t divide by zero');
        const r = apply(s.acc, s.op, v);
        return result(r, { acc: Number(toDisplay(r)), op: k.op, tape: `${toDisplay(r)} ${k.op}`, last: null });
      }
      return { ...s, acc: v, op: k.op, fresh: true, last: null, tape: `${toDisplay(v)} ${k.op}` };
    }
    case 'equals': {
      const op = s.op ?? s.last?.op;
      if (!op) return { ...s, fresh: true, tape: `${toDisplay(v)} =` };
      const a = s.op ? s.acc! : v, b = s.op ? v : s.last!.value;
      if (op === '÷' && b === 0) return fail(s, 'Can’t divide by zero');
      return result(apply(a, op, b), { acc: null, op: null, last: { op, value: b }, tape: `${toDisplay(a)} ${op} ${b < 0 ? `(${toDisplay(b)})` : toDisplay(b)} =` });
    }
    // As on a desk calculator: 200 + 10 % means 10 % of 200.
    case 'percent': return result(s.op && s.acc !== null && (s.op === '+' || s.op === '-') ? (s.acc * v) / 100 : v / 100, { fresh: false });
    case 'clear': return { ...initialCalc, memory: s.memory };
    case 'clear-entry': return { ...s, display: '0', fresh: true };
    case 'back': {
      if (s.fresh || /e/.test(s.display)) return s;
      const d = s.display.slice(0, -1);
      return { ...s, display: d === '' || d === '-' ? '0' : d };
    }
    case 'sign': return s.display === '0' ? s : { ...s, display: s.display.startsWith('-') ? s.display.slice(1) : `-${s.display}` };
    case 'sqrt': return v < 0 ? fail(s, 'Can’t take the root of a negative number') : result(Math.sqrt(v), { tape: `√${toDisplay(v)}` });
    case 'square': return result(v * v, { tape: `${toDisplay(v)}²` });
    case 'inverse': return v === 0 ? fail(s, 'Can’t divide by zero') : result(1 / v, { tape: `1 ÷ ${toDisplay(v)}` });
    case 'mc': return { ...s, memory: 0 };
    case 'mr': return { ...s, display: toDisplay(s.memory), fresh: true };
    case 'm+': return { ...s, memory: s.memory + v, fresh: true };
    case 'm-': return { ...s, memory: s.memory - v, fresh: true };
  }
}

/** Recursive-descent parser for + − × ÷ % and parentheses. Returns null for anything else. */
export function evaluate(src: string): string | null {
  const s = src.replace(/[x×]/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  let i = 0;
  const num = (): number => {
    if (s[i] === '-') { i++; return -num(); }
    if (s[i] === '(') { i++; const v = sum(); if (s[i] !== ')') throw new Error(); i++; return v; }
    const m = /^\d+(\.\d+)?|^\.\d+/.exec(s.slice(i));
    if (!m) throw new Error();
    i += m[0].length;
    let v = Number(m[0]);
    if (s[i] === '%' && !/[\d(]/.test(s[i + 1] ?? '')) { i++; v /= 100; }
    return v;
  };
  const prod = (): number => { let v = num(); while (s[i] === '*' || s[i] === '/' || s[i] === '%') { const o = s[i++]; const r = num(); v = o === '*' ? v * r : o === '/' ? v / r : v % r; } return v; };
  const sum = (): number => { let v = prod(); while (s[i] === '+' || s[i] === '-') { const o = s[i++]; const r = prod(); v = o === '+' ? v + r : v - r; } return v; };
  try { const v = sum(); return i === s.length && Number.isFinite(v) ? toDisplay(v) : null; } catch { return null; }
}
