import { Delete } from 'lucide-react';
import { type KeyboardEvent, useReducer, useState } from 'react';
import type { AppProps } from '@/app/registry';
import { Segmented } from '@/components/ui';
import { type CalcKey, groupDigits, initialCalc, press } from '@/services/calculator';

type Key = { label: string; say: string; key: CalcKey; cls?: string };
const d = (n: string): Key => ({ label: n, say: n, key: { t: 'digit', d: n }, cls: 'digit' });
const op = (o: '+' | '-' | '×' | '÷', say: string): Key => ({ label: o === '-' ? '−' : o, say, key: { t: 'op', op: o }, cls: 'op' });
const BASIC: Key[] = [
  { label: 'C', say: 'Clear', key: { t: 'clear' } }, { label: '±', say: 'Change sign', key: { t: 'sign' } }, { label: '%', say: 'Percent', key: { t: 'percent' } }, op('÷', 'Divide'),
  d('7'), d('8'), d('9'), op('×', 'Multiply'), d('4'), d('5'), d('6'), op('-', 'Subtract'), d('1'), d('2'), d('3'), op('+', 'Add'),
  { label: '⌫', say: 'Backspace', key: { t: 'back' }, cls: 'digit' }, d('0'), { label: '.', say: 'Decimal point', key: { t: 'dot' }, cls: 'digit' }, { label: '=', say: 'Equals', key: { t: 'equals' }, cls: 'eq' },
];
const ADVANCED: Key[] = [
  { label: '√', say: 'Square root', key: { t: 'sqrt' } }, { label: 'x²', say: 'Square', key: { t: 'square' } }, { label: '1/x', say: 'Reciprocal', key: { t: 'inverse' } }, { label: 'CE', say: 'Clear entry', key: { t: 'clear-entry' } },
  { label: 'MC', say: 'Memory clear', key: { t: 'mc' } }, { label: 'MR', say: 'Memory recall', key: { t: 'mr' } }, { label: 'M+', say: 'Memory add', key: { t: 'm+' } }, { label: 'M−', say: 'Memory subtract', key: { t: 'm-' } },
];
function fromKeyboard(k: string): CalcKey | null {
  if (/^\d$/.test(k)) return { t: 'digit', d: k };
  const m: Record<string, CalcKey> = { '.': { t: 'dot' }, ',': { t: 'dot' }, '+': { t: 'op', op: '+' }, '-': { t: 'op', op: '-' }, '*': { t: 'op', op: '×' }, x: { t: 'op', op: '×' }, '/': { t: 'op', op: '÷' }, '%': { t: 'percent' }, Enter: { t: 'equals' }, '=': { t: 'equals' }, Backspace: { t: 'back' }, Delete: { t: 'clear-entry' }, Escape: { t: 'clear' } };
  return m[k] ?? null;
}
export default function Calculator(_: AppProps) {
  const [s, send] = useReducer(press, initialCalc), [mode, setMode] = useState<'basic' | 'advanced'>('basic');
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('[role=radiogroup]')) return;
    const k = fromKeyboard(e.key);
    if (k) { e.preventDefault(); send(k); }
  };
  const shown = s.error ?? groupDigits(s.display).replace('-', '−');
  return (
    <div className="calc" data-mode={mode} data-autofocus tabIndex={0} aria-label="Calculator" role="application" onKeyDown={onKey}>
      <div className="calc-top"><Segmented label="Mode" value={mode} onChange={setMode} options={[{ value: 'basic', label: 'Basic' }, { value: 'advanced', label: 'Advanced' }]} />{s.memory !== 0 && <span className="calc-mem">M</span>}</div>
      <div className="calc-display selectable"><small className="num">{s.tape.replace(/-/g, '−') || '\u00a0'}</small><output aria-live="polite" className="num" data-len={shown.length > 14 ? 'xl' : shown.length > 9 ? 'l' : 's'} data-error={!!s.error || undefined}>{shown}</output></div>
      <div className="calc-keys">{[...(mode === 'advanced' ? ADVANCED : []), ...BASIC].map((k) => <button key={k.say} type="button" className={k.cls ?? 'fn'} aria-label={k.say} aria-pressed={k.key.t === 'op' && s.op === k.key.op && s.fresh ? true : undefined} disabled={(k.key.t === 'mc' || k.key.t === 'mr') && s.memory === 0} onClick={() => send(k.key)}>{k.key.t === 'back' ? <Delete size={19} /> : k.label}</button>)}</div>
    </div>
  );
}
