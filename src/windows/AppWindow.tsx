import { type CSSProperties, memo, Suspense, useLayoutEffect, useRef } from 'react';
import { focusWindow, resolveBounds, workArea } from '@/app/actions';
import { APPS } from '@/app/registry';
import { useSystem } from '@/app/systemStore';
import type { WindowState } from '@/app/systemTypes';
import { AppIcon } from '@/components/icons/AppIcons';
import { getFit } from '@/services/viewport';
import { AppErrorBoundary } from './AppErrorBoundary';
import { type Edge, useWindowDrag } from './useWindowDrag';
import { WindowTitleBar } from './WindowTitleBar';

const EDGES: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
/** Apps load on demand, after their window took focus. Hand focus on once the app exists, unless the user has moved it. */
function FocusWhenReady({ windowId }: { windowId: string }) {
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-window="${windowId}"]`);
    if (el && document.activeElement === el) el.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
  }, [windowId]);
  return null;
}
const Body = memo(function Body({ win }: { win: WindowState }) {
  const def = APPS[win.appId], App = def.component;
  if (!App) return null;
  return <AppErrorBoundary key={win.generation} windowId={win.id} name={def.name}><Suspense fallback={<div className="app-loading" role="status" aria-label={`Loading ${def.name}`}><AppIcon id={win.appId} size={56} /></div>}><App win={win} /><FocusWhenReady windowId={win.id} /></Suspense></AppErrorBoundary>;
});

export const AppWindow = memo(function AppWindow({ id, slot }: { id: string; slot?: { x: number; y: number; scale: number } }) {
  const win = useSystem((s) => s.windows.find((w) => w.id === id));
  const active = useSystem((s) => s.activeWindowId === id);
  const side = useSystem((s) => { if (!win) return 0; return Math.sign(s.desktops.findIndex((d) => d.id === win.desktopId) - s.desktops.findIndex((d) => d.id === s.activeDesktopId)); });
  useSystem((s) => s.view); useSystem((s) => s.settings.taskbar); // work area inputs
  const ref = useRef<HTMLElement>(null), body = useRef<HTMLDivElement>(null);
  const { startDrag, startResize } = useWindowDrag(id, ref);
  const minimized = !!win?.isMinimized && !slot;

  // Aim the minimise transition at this app's taskbar button.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!minimized || !el || !win) return;
    const btn = document.querySelector(`[data-task-app="${win.appId}"]`)?.getBoundingClientRect(), f = getFit();
    const area = workArea(), b = resolveBounds(win, area);
    const tx = btn ? (btn.left + btn.width / 2 - f.left) / f.scale : area.width / 2, ty = btn ? (btn.top + btn.height / 2 - f.top) / f.scale : area.height;
    el.style.setProperty('--mx', `${tx - b.x - b.width / 2}px`);
    el.style.setProperty('--my', `${ty - b.y - b.height / 2}px`);
  }, [minimized]); // eslint-disable-line react-hooks/exhaustive-deps

  // Give keyboard focus to a window when it becomes active, unless focus is already inside.
  useLayoutEffect(() => {
    if (!active || minimized || slot) return;
    const el = ref.current;
    if (el && !el.contains(document.activeElement)) (el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus({ preventScroll: true });
  }, [active, minimized, !slot]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!win) return null;
  const b = resolveBounds(win, workArea());
  const hidden = minimized || side !== 0;
  const style: CSSProperties = { width: b.width, height: b.height, zIndex: win.zIndex, transform: slot ? `translate3d(${slot.x}px, ${slot.y}px, 0) scale(${slot.scale})` : `translate3d(${b.x}px, ${b.y}px, 0)` };
  return (
    <section ref={ref} className="win" style={style} role="dialog" aria-label={win.title} tabIndex={-1} data-window={id} data-app={win.appId} data-active={active || undefined} data-max={win.isMaximized || undefined} data-min={minimized || undefined}
      data-side={side || undefined} data-closing={win.closing || undefined} data-slot={slot ? '' : undefined} inert={hidden || !!slot || win.closing}
      onPointerDownCapture={() => focusWindow(id)} onFocusCapture={() => { if (!active && !slot) focusWindow(id); }}>
      <div className="win-frame edge">
        <WindowTitleBar win={win} left={b.x} width={b.width} onDragStart={startDrag} />
        <div className="win-body" ref={body}><Body win={win} /></div>
      </div>
      {!win.isMaximized && EDGES.map((e) => <div key={e} className={`rz rz-${e}`} aria-hidden onPointerDown={(ev) => startResize(ev, e)} />)}
    </section>
  );
});
