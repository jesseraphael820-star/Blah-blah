import type { PointerEvent, RefObject } from 'react';
import * as act from '@/app/actions';
import { APP_META } from '@/app/appMeta';
import { getState, setState } from '@/app/systemStore';
import type { Bounds } from '@/app/systemTypes';
import { toLocal } from '@/services/viewport';
import { edgeTarget } from './snap';

export type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export function applyBounds(el: HTMLElement, b: Bounds): void {
  el.style.transform = `translate3d(${b.x}px, ${b.y}px, 0)`;
  el.style.width = `${b.width}px`;
  el.style.height = `${b.height}px`;
}
/**
 * Dragging and resizing write straight to the element once per frame and touch the store only
 * on release, so no React render happens while the pointer moves.
 */
export function useWindowDrag(id: string, ref: RefObject<HTMLElement | null>) {
  const track = (e: PointerEvent<HTMLElement>, onMove: (dx: number, dy: number, p: { x: number; y: number }) => Bounds | null, onEnd: (b: Bounds) => void) => {
    const el = ref.current, handle = e.currentTarget;
    if (!el) return;
    const start = toLocal(e.clientX, e.clientY);
    let last: Bounds | null = null, frame = 0, p = start;
    const paint = () => { frame = 0; const b = onMove(p.x - start.x, p.y - start.y, p); if (b) { last = b; el.dataset.moving = ''; applyBounds(el, b); } };
    const move = (ev: globalThis.PointerEvent) => { p = toLocal(ev.clientX, ev.clientY); frame ||= requestAnimationFrame(paint); };
    const end = () => {
      cancelAnimationFrame(frame);
      if (frame) paint();
      handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', end); handle.removeEventListener('pointercancel', end); handle.removeEventListener('lostpointercapture', end);
      delete el.dataset.moving;
      if (last) onEnd(last);
      // React skips style props it believes unchanged, so settle the element explicitly.
      const w = act.findWindow(id);
      if (last && w) applyBounds(el, act.resolveBounds(w, act.workArea()));
    };
    handle.setPointerCapture(e.pointerId);
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end); handle.addEventListener('lostpointercapture', end);
  };

  const startDrag = (e: PointerEvent<HTMLElement>) => {
    const w = act.findWindow(id);
    if (e.button !== 0 || !w || (e.target as HTMLElement).closest('button, input')) return;
    const area = act.workArea(), from = act.resolveBounds(w, area), docked = w.isMaximized || !!w.snap;
    const p0 = toLocal(e.clientX, e.clientY);
    const width = docked ? Math.min(w.width, area.width) : from.width, height = docked ? Math.min(w.height, area.height) : from.height;
    // Pulling a docked window loose keeps the pointer at the same relative spot on its title bar.
    const ox = docked ? ((p0.x - from.x) / from.width) * width : p0.x - from.x, oy = p0.y - from.y;
    let active = false;
    track(e, (dx, dy, p) => {
      if (!active && Math.hypot(dx, dy) < 5) return null;
      active = true;
      const { settings, snapPreview } = getState();
      const target = settings.snapWindows ? edgeTarget(p.x, p.y, area) : null;
      if (JSON.stringify(target) !== JSON.stringify(snapPreview)) setState({ snapPreview: target });
      return { x: Math.round(p.x - ox), y: Math.round(Math.min(Math.max(0, p.y - oy), area.height - 40)), width, height };
    }, (b) => {
      const target = getState().snapPreview;
      setState({ snapPreview: null });
      if (target === 'max') { act.setWindowBounds(id, docked ? {} : { x: w.x, y: w.y }); act.toggleMaximize(id); }
      else if (target) act.snapWindow(id, target);
      else act.setWindowBounds(id, b);
    });
  };

  const startResize = (e: PointerEvent<HTMLElement>, edge: Edge) => {
    const w = act.findWindow(id);
    if (e.button !== 0 || !w) return;
    e.stopPropagation();
    act.focusWindow(id);
    const area = act.workArea(), from = act.resolveBounds(w, area), { minimumWidth, minimumHeight } = APP_META[w.appId];
    const minW = Math.min(minimumWidth, area.width), minH = Math.min(minimumHeight, area.height);
    track(e, (dx, dy) => {
      let { x, y, width, height } = from;
      if (edge.includes('e')) width = Math.max(minW, Math.min(from.width + dx, area.width - from.x));
      if (edge.includes('s')) height = Math.max(minH, Math.min(from.height + dy, area.height - from.y));
      if (edge.includes('w')) { x = Math.min(Math.max(0, from.x + dx), from.x + from.width - minW); width = from.x + from.width - x; }
      if (edge.includes('n')) { y = Math.min(Math.max(0, from.y + dy), from.y + from.height - minH); height = from.y + from.height - y; }
      return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
    }, (b) => act.setWindowBounds(id, b));
  };
  return { startDrag, startResize };
}
