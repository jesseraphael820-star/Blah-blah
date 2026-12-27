import { Copy, Minus, Square, X } from 'lucide-react';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import * as act from '@/app/actions';
import type { WindowState } from '@/app/systemTypes';
import { AppIcon } from '@/components/icons/AppIcons';
import { useSystem } from '@/app/systemStore';
import { SnapLayouts } from './SnapLayouts';
import { windowMenu } from './windowMenu';

export function WindowTitleBar({ win, left, width, onDragStart }: { win: WindowState; left: number; width: number; onDragStart: (e: PointerEvent<HTMLElement>) => void }) {
  const [chooser, setChooser] = useState(false);
  const canSnap = useSystem((s) => s.settings.snapWindows && s.view.w >= 720), viewW = useSystem((s) => s.view.w);
  const timer = useRef(0);
  const later = (v: boolean, ms: number) => { clearTimeout(timer.current); timer.current = window.setTimeout(() => setChooser(v), ms); };
  useEffect(() => () => clearTimeout(timer.current), []);
  // Flyout is ~300px wide: keep it on screen for windows hanging off either side.
  const FLY = 304, right = 8, over = left + width - right - FLY, shift = over < 8 ? over - 8 : left + width - right > viewW - 8 ? left + width - right - viewW + 8 : 0;
  return (
    <header className="titlebar" onPointerDown={onDragStart} onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button')) act.toggleMaximize(win.id); }} onContextMenu={(e) => act.openMenu(e, windowMenu(win.id), 'Window menu')}>
      <button type="button" className="title-icon" aria-label={`${win.title} window menu`} aria-haspopup="menu" onClick={(e) => act.openMenu(e.currentTarget, windowMenu(win.id), 'Window menu')} onDoubleClick={() => act.closeWindow(win.id)}><AppIcon id={win.appId} size={18} /></button>
      <h2 className="title truncate">{win.title}</h2>
      <div className="win-controls">
        <button type="button" aria-label="Minimize" data-tip="Minimize" onClick={() => act.minimizeWindow(win.id)}><Minus size={16} /></button>
        <div className="max-wrap" onPointerEnter={(e) => { if (canSnap && e.pointerType === 'mouse') later(true, 380); }} onPointerLeave={() => later(false, 220)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setChooser(false); }}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' && canSnap) { e.preventDefault(); setChooser(true); } if (e.key === 'Escape' && chooser) { e.stopPropagation(); setChooser(false); } }}>
          <button type="button" aria-label={win.isMaximized ? 'Restore' : 'Maximize'} aria-describedby={canSnap ? 'snap-hint' : undefined} onClick={() => { clearTimeout(timer.current); setChooser(false); act.toggleMaximize(win.id); }}>{win.isMaximized ? <Copy size={13} style={{ transform: 'scaleX(-1)' }} /> : <Square size={13} />}</button>
          {chooser && <SnapLayouts windowId={win.id} onDone={() => setChooser(false)} style={{ right: -(46 - right) + shift }} />}
        </div>
        <button type="button" className="close" aria-label="Close" data-tip="Close" onClick={() => act.closeWindow(win.id)}><X size={17} /></button>
      </div>
    </header>
  );
}
