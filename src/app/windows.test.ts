import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as act from './actions';
import { getState, resetState, setState } from './systemStore';
import { edgeTarget, layoutPreviews } from '@/windows/snap';

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); vi.stubGlobal('document', new EventTarget()); resetState(); setState({ phase: 'desktop', view: { w: 1440, h: 900 } }); });
const win = (id: string) => act.findWindow(id)!;

describe('window lifecycle', () => {
  it('opens on the current desktop, on top and active', () => {
    const a = act.openApp('notes')!, b = act.openApp('calculator')!;
    expect(getState().activeWindowId).toBe(b);
    expect(win(b).zIndex).toBeGreaterThan(win(a).zIndex);
    expect(win(a).desktopId).toBe(getState().activeDesktopId);
  });
  it('focuses a single-instance app instead of duplicating it', () => {
    const a = act.openApp('settings')!; act.openApp('notes');
    expect(act.openApp('settings', { page: 'about' })).toBe(a);
    expect(getState().windows.filter((w) => w.appId === 'settings')).toHaveLength(1);
    expect(win(a).params.page).toBe('about');
    expect(getState().activeWindowId).toBe(a);
  });
  it('allows several windows of a multi-instance app', () => {
    act.openApp('notes'); act.openApp('notes', {}, { newWindow: true });
    expect(getState().windows.filter((w) => w.appId === 'notes')).toHaveLength(2);
  });
  it('focusing raises a window and restores it if minimised', () => {
    const a = act.openApp('notes')!, b = act.openApp('clock')!;
    act.minimizeWindow(a); act.focusWindow(a);
    expect(win(a).isMinimized).toBe(false); expect(win(a).zIndex).toBeGreaterThan(win(b).zIndex);
  });
  it('minimising hands focus to the next window', () => {
    const a = act.openApp('notes')!, b = act.openApp('clock')!;
    act.minimizeWindow(b); expect(getState().activeWindowId).toBe(a);
  });
  it('removes closed windows once the exit animation has run', () => {
    const a = act.openApp('notes')!; act.closeWindow(a); vi.runAllTimers();
    expect(act.findWindow(a)).toBeUndefined(); expect(getState().activeWindowId).toBeNull();
  });
});

describe('maximise and snap', () => {
  it('keeps the restored size through maximise and snap', () => {
    const id = act.openApp('notes')!, { x, y, width, height } = win(id);
    act.toggleMaximize(id);
    expect(act.resolveBounds(win(id), act.workArea()).width).toBe(1440);
    act.toggleMaximize(id); act.snapWindow(id, { x: 0.5, y: 0, w: 0.5, h: 1 });
    expect(act.resolveBounds(win(id), act.workArea()).width).toBeLessThan(730);
    act.restoreWindow(id);
    expect(win(id)).toMatchObject({ x, y, width, height, snap: null, isMaximized: false });
  });
  it('maps screen edges to zones', () => {
    const area = { x: 0, y: 0, width: 1440, height: 840 };
    expect(edgeTarget(2, 400, area)).toMatchObject({ x: 0, w: 0.5, h: 1 });
    expect(edgeTarget(1438, 400, area)).toMatchObject({ x: 0.5, w: 0.5, h: 1 });
    expect(edgeTarget(2, 2, area)).toMatchObject({ x: 0, y: 0, w: 0.5, h: 0.5 });
    expect(edgeTarget(700, 1, area)).toBe('max');
    expect(edgeTarget(700, 400, area)).toBeNull();
  });
  it('lays out Task View previews without overlap', () => {
    const items = Array.from({ length: 7 }, (_, i) => ({ id: String(i), width: 900, height: 600 })), area = { x: 48, y: 178, width: 1344, height: 600 }, r = layoutPreviews(items, area);
    const box = items.map((i) => ({ x: r[i.id].x, y: r[i.id].y, w: 900 * r[i.id].scale, h: 600 * r[i.id].scale }));
    for (const [i, a] of box.entries()) { expect(a.x).toBeGreaterThanOrEqual(47); expect(a.y + a.h).toBeLessThanOrEqual(779); for (const b of box.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true); }
  });
});

describe('virtual desktops', () => {
  it('moves windows between desktops and rehomes them when one closes', () => {
    const first = getState().activeDesktopId, id = act.openApp('notes')!, d = act.createDesktop('Focus');
    act.moveWindowToDesktop(id, d); expect(win(id).desktopId).toBe(d);
    act.switchDesktop(d); act.closeDesktop(d);
    expect(getState().desktops.some((x) => x.id === d)).toBe(false);
    expect(getState().desktops.some((x) => x.id === win(id).desktopId)).toBe(true);
    expect(getState().desktops.some((x) => x.id === first)).toBe(true);
  });
  it('never closes the last desktop', () => {
    for (const d of getState().desktops) act.closeDesktop(d.id);
    expect(getState().desktops).toHaveLength(1);
  });
});

describe('system state', () => {
  it('keeps radios consistent with airplane mode', () => {
    act.setAirplane(true); expect(getState().device).toMatchObject({ wifi: false, bluetooth: false, airplane: true });
    act.setWifi(true); expect(getState().device).toMatchObject({ wifi: true, airplane: false }); expect(act.isOnline(getState().device)).toBe(true);
  });
  it('silences toasts in focus mode but still records them', () => {
    act.setFocusMode(true); act.showNotification({ title: 'Hi', body: '', source: 'system' });
    expect(getState().toasts).toHaveLength(0); expect(getState().notifications[0].title).toBe('Hi');
  });
  it('rejects invalid accents and clamps volume', () => {
    const before = getState().settings.accent; act.setAccent('red;background:url(x)'); expect(getState().settings.accent).toBe(before);
    act.setVolume(900); expect(getState().settings.volume).toBe(100);
  });
  it('fires a timer notification when time runs out', () => {
    const stop = act.startTimerService(); act.runTimer(2000); vi.advanceTimersByTime(4000); stop();
    expect(getState().timers.main.endAt).toBeNull(); expect(getState().notifications.some((n) => n.source === 'clock')).toBe(true);
  });
});
