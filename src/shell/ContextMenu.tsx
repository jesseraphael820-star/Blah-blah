import { Check, ChevronRight } from 'lucide-react';
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { closeMenu } from '@/app/actions';
import { type MenuItem, useSystem } from '@/app/systemStore';

function MenuList({ items, x, y, label, flipX, onBack, autoFocus }: { items: MenuItem[]; x: number; y: number; label: string; flipX?: number; onBack?: () => void; autoFocus: boolean }) {
  const ref = useRef<HTMLDivElement>(null), view = useSystem((s) => s.view);
  const [pos, setPos] = useState({ x, y, ready: false }), [sub, setSub] = useState<{ i: number; x: number; y: number; left: number; focus: boolean } | null>(null);
  const timer = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const nx = x + w > view.w - 6 ? (flipX !== undefined ? flipX - w : view.w - w - 6) : x;
    setPos({ x: Math.max(6, nx), y: Math.max(6, Math.min(y, view.h - h - 6)), ready: true });
  }, [x, y, items]); // eslint-disable-line react-hooks/exhaustive-deps
  // A hidden element can't take focus, so wait until the menu has been placed.
  useLayoutEffect(() => { if (pos.ready && autoFocus) ref.current?.querySelector<HTMLElement>('button:not([aria-disabled=true])')?.focus({ preventScroll: true }); }, [pos.ready, autoFocus]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const openSub = (i: number, el: HTMLElement, focus: boolean) => { const m = ref.current!; setSub({ i, x: pos.x + m.offsetWidth - 4, y: pos.y + el.offsetTop - m.scrollTop - 6, left: pos.x + 4, focus }); };
  const run = (it: MenuItem, i: number, el: HTMLElement) => { if (it.disabled) return; if (it.submenu) { openSub(i, el, true); return; } closeMenu(); it.onSelect?.(); };
  const onKey = (e: KeyboardEvent) => {
    clearTimeout(timer.current); // the keyboard takes over from a pending hover
    const btns = [...ref.current!.querySelectorAll<HTMLElement>(':scope > button')], i = btns.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); e.stopPropagation(); btns[(n + btns.length) % btns.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'ArrowUp') go(i < 0 ? -1 : i - 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(-1);
    else if (e.key === 'ArrowRight' && i >= 0) { const idx = Number(btns[i].dataset.i); if (items[idx].submenu) { e.preventDefault(); e.stopPropagation(); openSub(idx, btns[i], true); } }
    else if (e.key === 'ArrowLeft' && onBack) { e.preventDefault(); e.stopPropagation(); onBack(); }
    else if (e.key === 'Tab') { e.preventDefault(); closeMenu(); }
    else if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey) { const hit = btns.slice(i + 1).concat(btns).find((b) => b.textContent?.trim().toLowerCase().startsWith(e.key.toLowerCase())); hit?.focus(); }
  };
  return <>
    <div ref={ref} className="menu glass" role="menu" aria-label={label} data-menu style={{ left: pos.x, top: pos.y, visibility: pos.ready ? 'visible' : 'hidden', maxHeight: view.h - 12 }} onKeyDown={onKey}>
      {items.map((it, i) => it.separator ? <hr key={i} /> : (
        <button key={i} type="button" data-i={i} role={it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={it.checked} aria-disabled={it.disabled || undefined} aria-haspopup={it.submenu ? 'menu' : undefined} aria-expanded={it.submenu ? sub?.i === i : undefined} data-danger={it.danger || undefined} data-open={sub?.i === i || undefined} tabIndex={-1}
          onPointerEnter={(e) => { if (e.pointerType !== 'mouse') return; const el = e.currentTarget; clearTimeout(timer.current); el.focus({ preventScroll: true }); timer.current = window.setTimeout(() => (it.submenu && !it.disabled ? openSub(i, el, false) : setSub(null)), 130); }}
          onClick={(e) => run(it, i, e.currentTarget)}>
          <span className="menu-ic">{it.checked ? <Check size={15} strokeWidth={2.6} /> : it.icon}</span><span className="grow truncate">{it.label}</span>
          {it.shortcut && <kbd>{it.shortcut}</kbd>}{it.submenu && <ChevronRight size={14} />}
        </button>
      ))}
    </div>
    {sub && items[sub.i]?.submenu && <MenuList key={sub.i} items={items[sub.i].submenu!} x={sub.x} y={sub.y} flipX={sub.left} label={items[sub.i].label ?? 'Submenu'} autoFocus={sub.focus} onBack={() => { const i = sub.i; setSub(null); ref.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)?.focus(); }} />}
  </>;
}
export function ContextMenu() {
  const menu = useSystem((s) => s.menu);
  const origin = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (menu) { origin.current = menu.origin; return; }
    // Return focus only if closing the menu left it nowhere.
    if (origin.current?.isConnected && (document.activeElement === document.body || !document.activeElement)) origin.current.focus({ preventScroll: true });
    origin.current = null;
  }, [menu]);
  return menu && <MenuList key={`${menu.x},${menu.y},${menu.label}`} items={menu.items} x={menu.x} y={menu.y} label={menu.label} autoFocus />;
}
