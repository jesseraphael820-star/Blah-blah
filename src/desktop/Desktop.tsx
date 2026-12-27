import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { blurWindows, openMenu } from '@/app/actions';
import { setState, useSystem } from '@/app/systemStore';
import { toLocal } from '@/services/viewport';
import { type IconSort, desktopMenu } from './DesktopContextMenu';
import { DesktopIcons, layoutSorted, selectInRect } from './DesktopIcons';

/** Desktop surface: marquee selection, context menu and the icon grid. */
export function Desktop() {
  const show = useSystem((s) => s.settings.desktopIcons);
  const box = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(0), 240); return () => clearTimeout(t); }, [flash]);
  const rect = (e: PointerEvent) => { const p = toLocal(e.clientX, e.clientY), s = start.current!; return { x: Math.min(p.x, s.x), y: Math.min(p.y, s.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) }; };
  const menu = () => desktopMenu((k: IconSort) => layoutSorted(k), () => setFlash(Date.now()));
  return (
    <main className="desktop" aria-label="Desktop" tabIndex={-1}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        blurWindows(); setState({ iconSelection: [], renamingIcon: null });
        if (e.button !== 0) return;
        start.current = toLocal(e.clientX, e.clientY); e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!start.current || !box.current) return;
        const r = rect(e);
        if (r.w + r.h < 6) return;
        Object.assign(box.current.style, { display: 'block', transform: `translate(${r.x}px, ${r.y}px)`, width: `${r.w}px`, height: `${r.h}px` });
        selectInRect(r);
      }}
      onPointerUp={() => { start.current = null; if (box.current) box.current.style.display = 'none'; }}
      onPointerCancel={() => { start.current = null; if (box.current) box.current.style.display = 'none'; }}
      onContextMenu={(e) => openMenu(e, menu(), 'Desktop')}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) { e.preventDefault(); openMenu(e.currentTarget, menu(), 'Desktop'); } }}>
      {show && !flash && <DesktopIcons />}
      <div ref={box} className="marquee" />
    </main>
  );
}
