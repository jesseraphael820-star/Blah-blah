import { APP_META } from '../appMeta';
import { getState, setState } from '../systemStore';
import type { AppId, Bounds, SnapZone, WindowParams, WindowState } from '../systemTypes';
import { uid } from '@/services/ids';
import { playSound } from '@/services/sound';
import { announce, closePanel } from './shell';
import { addRecent } from './recents';

const EXIT_MS = 180;
/** Narrower than this and windows open maximised. */
export const NARROW = 720;

export const taskbarReserve = (): number => {
  const { taskbar } = getState().settings;
  return taskbar.autoHide ? 0 : taskbar.size === 'compact' ? 56 : 68;
};
export function workArea(): Bounds {
  const { view } = getState();
  return { x: 0, y: 0, width: view.w, height: Math.max(200, view.h - taskbarReserve()) };
}

/** Where a window is actually drawn, given its state and the current work area. */
export function resolveBounds(w: Pick<WindowState, 'x' | 'y' | 'width' | 'height' | 'isMaximized' | 'snap'>, area: Bounds): Bounds {
  if (w.isMaximized) return area;
  if (w.snap) return zoneBounds(w.snap, area);
  const width = Math.min(w.width, area.width), height = Math.min(w.height, area.height);
  // Keep a grabbable part of the title bar on screen whatever the viewport does.
  return { width, height, x: Math.round(Math.min(Math.max(w.x, 120 - width), area.width - 120)), y: Math.round(Math.min(Math.max(w.y, 0), Math.max(0, area.height - 44))) };
}
const GAP = 8;
export function zoneBounds(z: SnapZone, area: Bounds): Bounds {
  const x0 = area.x + z.x * area.width + (z.x < 0.001 ? GAP : GAP / 2), x1 = area.x + (z.x + z.w) * area.width - (z.x + z.w > 0.999 ? GAP : GAP / 2);
  const y0 = area.y + z.y * area.height + (z.y < 0.001 ? GAP : GAP / 2), y1 = area.y + (z.y + z.h) * area.height - (z.y + z.h > 0.999 ? GAP / 2 : GAP / 2);
  return { x: Math.round(x0), y: Math.round(y0), width: Math.round(x1 - x0), height: Math.round(y1 - y0) };
}

const patch = (id: string, p: Partial<WindowState>) => setState((s) => ({ windows: s.windows.map((w) => (w.id === id ? { ...w, ...p } : w)) }));
const topZ = () => getState().windows.reduce((m, w) => Math.max(m, w.zIndex), 0);
const live = () => getState().windows.filter((w) => !w.closing);
export const findWindow = (id: string) => getState().windows.find((w) => w.id === id);

/** After closing/minimising, hand focus to the next visible window on this desktop. */
function focusNext(excluding: string) {
  const { activeDesktopId } = getState();
  const next = live().filter((w) => w.id !== excluding && w.desktopId === activeDesktopId && !w.isMinimized).sort((a, b) => b.zIndex - a.zIndex)[0];
  setState({ activeWindowId: next?.id ?? null });
}

export function openApp(appId: AppId, params: WindowParams = {}, opts: { newWindow?: boolean } = {}): string | null {
  const meta = APP_META[appId];
  if (!meta) return null;
  addRecent('app', appId);
  if (meta.surface === 'panel') { setState({ panel: 'assistant', menu: null }); return null; }
  closePanel();
  const existing = live().filter((w) => w.appId === appId).sort((a, b) => b.zIndex - a.zIndex);
  const match = meta.supportsMultipleInstances
    ? (opts.newWindow ? undefined : existing.find((w) => sameTarget(w.params, params)))
    : existing[0];
  if (match) {
    // `nonce` lets a running app notice that it was asked to navigate again.
    if (Object.keys(params).length) patch(match.id, { params: { ...match.params, ...params, nonce: uid('n') } });
    focusWindow(match.id);
    return match.id;
  }
  const area = workArea();
  const width = Math.min(meta.defaultWidth, area.width - 32), height = Math.min(meta.defaultHeight, area.height - 24);
  const n = live().filter((w) => w.desktopId === getState().activeDesktopId).length % 7;
  const x = Math.max(8, Math.min((area.width - width) / 2 + (n - 1) * 34, area.width - width - 8));
  const y = Math.max(8, Math.min((area.height - height) / 2.4 + (n - 1) * 28, area.height - height - 8));
  const win: WindowState = {
    id: uid('win'), appId, title: meta.name, x: Math.round(x), y: Math.round(y), width, height, isMinimized: false,
    isMaximized: getState().view.w < NARROW, snap: null, desktopId: getState().activeDesktopId, zIndex: topZ() + 1, openedAt: Date.now(), generation: 0, params,
  };
  setState((s) => ({ windows: [...s.windows, win], activeWindowId: win.id }));
  playSound('open');
  announce(`${meta.name} opened`);
  return win.id;
}
const TARGET_KEYS = ['fileId', 'folderId', 'noteId', 'url'] as const;
const sameTarget = (a: WindowParams, b: WindowParams) => TARGET_KEYS.some((k) => b[k]) && TARGET_KEYS.every((k) => a[k] === b[k]);

export function focusWindow(id: string): void {
  const w = findWindow(id);
  if (!w || w.closing) return;
  const s = getState();
  if (s.activeWindowId === id && !w.isMinimized && s.activeDesktopId === w.desktopId && w.zIndex === topZ()) return;
  if (s.activeDesktopId !== w.desktopId) setState({ activeDesktopId: w.desktopId });
  patch(id, { isMinimized: false, zIndex: topZ() + 1 });
  setState({ activeWindowId: id });
}
export const blurWindows = () => { if (getState().activeWindowId) setState({ activeWindowId: null }); };

export function closeWindow(id: string): void {
  const w = findWindow(id);
  if (!w || w.closing) return;
  patch(id, { closing: true });
  playSound('close');
  if (getState().activeWindowId === id) focusNext(id);
  setTimeout(() => setState((s) => ({ windows: s.windows.filter((x) => x.id !== id) })), EXIT_MS);
}
export const closeApp = (appId: AppId) => live().filter((w) => w.appId === appId).forEach((w) => closeWindow(w.id));

export function minimizeWindow(id: string): void { patch(id, { isMinimized: true }); if (getState().activeWindowId === id) focusNext(id); }
export const restoreWindow = (id: string) => { const w = findWindow(id); if (!w) return; if (w.isMinimized) focusWindow(id); else patch(id, { isMaximized: false, snap: null }); };
export function toggleMaximize(id: string): void {
  const w = findWindow(id);
  if (!w) return;
  patch(id, w.isMaximized ? { isMaximized: false } : { isMaximized: true, snap: null });
  focusWindow(id);
}
export function snapWindow(id: string, zone: SnapZone): void { patch(id, { snap: zone, isMaximized: false, isMinimized: false }); focusWindow(id); }
/** Commits a drag or resize. Passing bounds always returns the window to its floating state. */
export const setWindowBounds = (id: string, b: Partial<Bounds>) => patch(id, { ...b, isMaximized: false, snap: null });
export function setWindowTitle(id: string, title: string): void { const w = findWindow(id); if (w && w.title !== title) patch(id, { title }); }
export function setWindowParams(id: string, params: WindowParams): void { const w = findWindow(id); if (w) patch(id, { params: { ...w.params, ...params } }); }
export const reopenApp = (id: string) => { const w = findWindow(id); if (w) patch(id, { generation: w.generation + 1 }); };

export function showDesktop(): void {
  const { activeDesktopId } = getState();
  const here = live().filter((w) => w.desktopId === activeDesktopId);
  const anyOpen = here.some((w) => !w.isMinimized);
  setState((s) => ({ windows: s.windows.map((w) => (w.desktopId === activeDesktopId ? { ...w, isMinimized: anyOpen } : w)), activeWindowId: anyOpen ? null : here.sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null }));
}

/* ---- virtual desktops ---- */
export function createDesktop(name?: string): string {
  const { desktops } = getState();
  let n = desktops.length + 1;
  while (desktops.some((d) => d.name === `Desktop ${n}`)) n++;
  const d = { id: uid('desk'), name: name?.trim() || `Desktop ${n}`, wallpaper: null };
  setState({ desktops: [...desktops, d] });
  announce(`${d.name} created`);
  return d.id;
}
export function switchDesktop(id: string): void {
  const s = getState();
  const d = s.desktops.find((x) => x.id === id);
  if (!d || s.activeDesktopId === id) return;
  const top = live().filter((w) => w.desktopId === id && !w.isMinimized).sort((a, b) => b.zIndex - a.zIndex)[0];
  setState({ activeDesktopId: id, activeWindowId: top?.id ?? null });
  announce(`Switched to ${d.name}`);
}
export function cycleDesktop(step: 1 | -1): void {
  const { desktops, activeDesktopId } = getState();
  const i = desktops.findIndex((d) => d.id === activeDesktopId);
  const next = desktops[i + step];
  if (next) switchDesktop(next.id);
}
export const renameDesktop = (id: string, name: string) => { const n = name.trim(); if (n) setState((s) => ({ desktops: s.desktops.map((d) => (d.id === id ? { ...d, name: n.slice(0, 40) } : d)) })); };
export const setDesktopWallpaper = (id: string, wallpaper: string | null) => setState((s) => ({ desktops: s.desktops.map((d) => (d.id === id ? { ...d, wallpaper } : d)) }));
/** Windows on a closed desktop move to its neighbour. At least one desktop always remains. */
export function closeDesktop(id: string): void {
  const { desktops, activeDesktopId, windows } = getState();
  if (desktops.length < 2) return;
  const i = desktops.findIndex((d) => d.id === id);
  if (i < 0) return;
  const heir = desktops[i - 1] ?? desktops[i + 1];
  setState({
    desktops: desktops.filter((d) => d.id !== id),
    windows: windows.map((w) => (w.desktopId === id ? { ...w, desktopId: heir.id } : w)),
    activeDesktopId: activeDesktopId === id ? heir.id : activeDesktopId,
  });
  announce(`${desktops[i].name} closed`);
}
export function moveWindowToDesktop(id: string, desktopId: string): void {
  if (!getState().desktops.some((d) => d.id === desktopId)) return;
  patch(id, { desktopId });
  if (getState().activeWindowId === id && desktopId !== getState().activeDesktopId) focusNext(id);
}
