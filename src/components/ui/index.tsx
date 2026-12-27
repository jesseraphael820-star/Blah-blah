import { Check, ChevronDown, Search, X } from 'lucide-react';
import { type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type ReactNode, type Ref, useEffect, useRef } from 'react';
import { openMenu } from '@/app/actions/shell';
import { playSound } from '@/services/sound';
import { EmptyArt } from '../icons/AppIcons';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { ref?: Ref<HTMLButtonElement> };
export function Button({ variant, className = '', ...p }: BtnProps & { variant?: 'primary' | 'danger' | 'ghost' }) {
  return <button type="button" className={`btn ${variant ?? ''} ${className}`} {...p} />;
}
/** Icon-only button; the label doubles as tooltip and accessible name. */
export function IconButton({ label, small, on, className = '', ...p }: BtnProps & { label: string; small?: boolean; on?: boolean }) {
  return <button type="button" aria-label={label} data-tip={label} aria-pressed={on} className={`icon-btn ${small ? 'sm' : ''} ${className}`} {...p} />;
}
export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="toggle" onClick={() => { onChange(!checked); playSound('toggle'); }} />;
}
export function Slider({ value, min = 0, max = 100, step = 1, onChange, label, valueText }: { value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void; label: string; valueText?: string }) {
  return <input type="range" className="slider" aria-label={label} aria-valuetext={valueText} min={min} max={max} step={step} value={value} style={{ '--p': `${((value - min) / (max - min || 1)) * 100}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />;
}
export interface Option<T extends string> { value: T; label: string; icon?: ReactNode }
/** Radio group (default) or tab list. Arrow keys move the selection, as the ARIA patterns expect. */
export function Segmented<T extends string>({ value, options, onChange, label, tabs }: { value: T; options: Option<T>[]; onChange: (v: T) => void; label: string; tabs?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const i = (options.findIndex((o) => o.value === value) + d + options.length) % options.length;
    onChange(options[i].value);
    (ref.current?.children[i] as HTMLElement | undefined)?.focus();
  };
  return <div className="segmented" role={tabs ? 'tablist' : 'radiogroup'} aria-label={label} ref={ref} onKeyDown={onKey}>
    {options.map((o) => <button key={o.value} type="button" role={tabs ? 'tab' : 'radio'} {...(tabs ? { 'aria-selected': o.value === value } : { 'aria-checked': o.value === value })} tabIndex={o.value === value ? 0 : -1} onClick={() => onChange(o.value)}>{o.icon}{o.label}</button>)}
  </div>;
}
/** Dropdown backed by the system menu, so it matches every other menu. */
export function Select<T extends string>({ value, options, onChange, label }: { value: T; options: Option<T>[]; onChange: (v: T) => void; label: string }) {
  const cur = options.find((o) => o.value === value);
  return <button type="button" className="select-btn" aria-haspopup="menu" aria-label={`${label}: ${cur?.label ?? value}`}
    onClick={(e) => openMenu(e.currentTarget, options.map((o) => ({ label: o.label, checked: o.value === value, onSelect: () => onChange(o.value) })), label)}>
    <span className="truncate">{cur?.label ?? value}</span><ChevronDown size={14} />
  </button>;
}
export function SearchField({ value, onChange, placeholder, autoFocus, inputRef, onKeyDown }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean; inputRef?: Ref<HTMLInputElement>; onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void }) {
  return <div className="search-field"><Search size={15} aria-hidden /><input ref={inputRef} type="search" value={value} autoFocus={autoFocus} placeholder={placeholder} aria-label={placeholder} spellCheck={false} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} />
    {value && <button type="button" className="icon-btn sm" aria-label="Clear search" onClick={() => onChange('')}><X size={13} /></button>}</div>;
}
export function Empty({ art, title, children, action }: { art: Parameters<typeof EmptyArt>[0]['kind']; title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty"><EmptyArt kind={art} /><strong>{title}</strong>{children && <p>{children}</p>}{action}</div>;
}
export const CheckMark = () => <Check size={14} strokeWidth={2.6} aria-hidden />;

/** Keeps Tab inside a modal surface and returns focus to the opener afterwards. */
export function useFocusTrap(active = true, selector = '[data-autofocus], input, button') {
  const ref = useRef<HTMLDivElement>(null), opener = useRef<HTMLElement | null>(null), wasActive = useRef(false);
  // Read during render: an autoFocus field inside the surface takes focus before any effect runs.
  if (active && !wasActive.current) opener.current = document.activeElement as HTMLElement | null;
  wasActive.current = active;
  useEffect(() => {
    if (!active) return;
    const el = ref.current, before = opener.current;
    if (!el) return;
    if (!el.contains(document.activeElement)) (el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>(selector) ?? el).focus({ preventScroll: true });
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll<HTMLElement>('button, input, textarea, a[href], [tabindex]')].filter((x) => x.tabIndex >= 0 && !x.hasAttribute('disabled') && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    el.addEventListener('keydown', onKey);
    return () => { el.removeEventListener('keydown', onKey); 
      // Hand focus back only if nothing else (a newly opened window, say) has claimed it.
      const now = document.activeElement;
      if (before?.isConnected && (!now || now === document.body || el.contains(now))) before.focus({ preventScroll: true });
    };
  }, [active, selector]);
  return ref;
}
