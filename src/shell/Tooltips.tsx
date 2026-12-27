import { useEffect, useState } from 'react';
import { useSystem } from '@/app/systemStore';
import { toLocal } from '@/services/viewport';

/** One delegated tooltip for everything carrying `data-tip`. */
export function Tooltips() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null), vw = useSystem((s) => s.view.w);
  useEffect(() => {
    let t = 0, cur: Element | null = null;
    const hide = () => { clearTimeout(t); cur = null; setTip(null); };
    const show = (el: HTMLElement) => { const r = el.getBoundingClientRect(), a = toLocal(r.left + r.width / 2, r.top), b = toLocal(0, r.bottom), below = a.y < 44; setTip({ text: el.dataset.tip!, x: a.x, y: below ? b.y + 8 : a.y - 8, below }); };
    const over = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; const el = (e.target as Element).closest?.<HTMLElement>('[data-tip]') ?? null; if (el === cur) return; hide(); if (!el) return; cur = el; t = window.setTimeout(() => el.isConnected && show(el), 550); };
    const focus = (e: FocusEvent) => { const el = e.target as HTMLElement; if (el.dataset?.tip && el.matches(':focus-visible')) { hide(); cur = el; show(el); } };
    document.addEventListener('pointerover', over); document.addEventListener('pointerdown', hide, true); document.addEventListener('keydown', hide, true); document.addEventListener('focusin', focus); document.addEventListener('focusout', hide);
    return () => { clearTimeout(t); document.removeEventListener('pointerover', over); document.removeEventListener('pointerdown', hide, true); document.removeEventListener('keydown', hide, true); document.removeEventListener('focusin', focus); document.removeEventListener('focusout', hide); };
  }, []);
  if (!tip) return null;
  const half = tip.text.length * 3.4 + 12;
  return <div className="tooltip" aria-hidden style={{ left: Math.max(half, Math.min(tip.x, vw - half)), top: tip.y, transform: tip.below ? 'translate(-50%, 0)' : undefined }}>{tip.text}</div>;
}
