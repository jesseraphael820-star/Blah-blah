import type { ReactNode } from 'react';
import { getState, type DialogState, type MenuItem, setState } from '../systemStore';
import type { PanelId, SystemNotification } from '../systemTypes';
import { uid } from '@/services/ids';
import { playSound } from '@/services/sound';
import { toLocal } from '@/services/viewport';

/* ---- panels ---- */
export const openPanel = (panel: PanelId) => setState({ panel, menu: null });
export const closePanel = () => { if (getState().panel) setState({ panel: null }); };
export const togglePanel = (panel: PanelId) => setState((s) => ({ panel: s.panel === panel ? null : panel, menu: null }));
export const announce = (announcement: string) => setState({ announcement });

/* ---- context menus ---- */
interface PointLike { clientX: number; clientY: number; preventDefault?: () => void; stopPropagation?: () => void; currentTarget?: EventTarget | null }
/** Opens a menu at a pointer event, or under an element when invoked from the keyboard. */
export function openMenu(at: PointLike | HTMLElement, items: MenuItem[], label = 'Context menu'): void {
  let x: number, y: number, origin: HTMLElement | null;
  if (at instanceof HTMLElement) {
    const r = at.getBoundingClientRect();
    ({ x, y } = toLocal(r.left, r.bottom + 4)); origin = at;
  } else {
    at.preventDefault?.(); at.stopPropagation?.();
    origin = document.activeElement as HTMLElement | null;
    const el = at.currentTarget;
    // Keyboard-triggered contextmenu events report 0,0 in some browsers.
    if (at.clientX === 0 && at.clientY === 0 && el instanceof HTMLElement) { const r = el.getBoundingClientRect(); ({ x, y } = toLocal(r.left + 12, r.top + Math.min(r.height, 40))); }
    else ({ x, y } = toLocal(at.clientX, at.clientY));
  }
  setState({ menu: { x, y, items, label, origin } });
}
export const closeMenu = () => { if (getState().menu) setState({ menu: null }); };

/* ---- dialogs ---- */
function dialog(d: Omit<DialogState, 'id' | 'resolve'>): Promise<string | boolean | null> {
  return new Promise((resolve) => {
    const id = uid('dlg');
    setState((s) => ({ menu: null, dialogs: [...s.dialogs, { ...d, id, resolve: (v) => { setState((x) => ({ dialogs: x.dialogs.filter((y) => y.id !== id) })); resolve(v); } }] }));
  });
}
export const confirmDialog = async (o: { title: string; body?: ReactNode; confirmLabel: string; danger?: boolean; cancelLabel?: string | null }): Promise<boolean> => (await dialog({ cancelLabel: 'Cancel', ...o })) === true;
export async function alertDialog(title: string, body: ReactNode): Promise<void> { playSound('error'); await dialog({ title, body, confirmLabel: 'OK', cancelLabel: null }); }
export async function promptDialog(o: { title: string; label: string; value?: string; confirmLabel: string; validate?: (v: string) => string | null }): Promise<string | null> {
  const v = await dialog({ title: o.title, confirmLabel: o.confirmLabel, cancelLabel: 'Cancel', input: { label: o.label, value: o.value ?? '', validate: o.validate } });
  return typeof v === 'string' ? v : null;
}
/** Runs a file operation and turns a thrown error into a dialog. */
export function attempt<T>(title: string, fn: () => T): T | undefined {
  try { return fn(); } catch (e) { void alertDialog(title, e instanceof Error ? e.message : 'Something went wrong.'); return undefined; }
}

/* ---- notifications ---- */
export function showNotification(n: Pick<SystemNotification, 'title' | 'body'> & Partial<SystemNotification>): string {
  const item: SystemNotification = { source: 'system', ...n, id: uid('ntf'), time: Date.now(), read: false };
  const { settings, device } = getState();
  if (!settings.notifications) return item.id;
  const toast = !device.focusMode;
  setState((s) => ({ notifications: [item, ...s.notifications].slice(0, 60), toasts: toast ? [...s.toasts, item.id].slice(-3) : s.toasts, announcement: `${item.title}. ${item.body}` }));
  if (toast && settings.notificationSound) playSound('notify');
  return item.id;
}
export const dismissToast = (id: string) => setState((s) => ({ toasts: s.toasts.filter((t) => t !== id) }));
export const dismissNotification = (id: string) => setState((s) => ({ notifications: s.notifications.filter((n) => n.id !== id), toasts: s.toasts.filter((t) => t !== id) }));
export const clearNotifications = () => setState({ notifications: [], toasts: [] });
export const markNotificationsRead = () => setState((s) => (s.notifications.some((n) => !n.read) ? { notifications: s.notifications.map((n) => ({ ...n, read: true })) } : s));

/* ---- session / power ---- */
export const lock = () => setState({ phase: 'lock', panel: null, menu: null, switcher: null });
export const unlock = () => setState({ phase: 'desktop' });
function endSession(phase: 'shutdown' | 'restart') {
  setState({ phase, panel: null, menu: null, switcher: null, dialogs: [], toasts: [] });
  setTimeout(() => {
    const { update } = getState();
    const done = update.status === 'restart';
    const build = done ? NEXT_BUILD : update.build;
    setState({
      windows: [], activeWindowId: null, phase: phase === 'shutdown' ? 'off' : 'boot',
      ...(done ? { update: { ...update, status: 'current' as const, progress: 0, build, history: [{ name: UPDATE_NAME, date: Date.now(), build }, ...update.history] } } : {}),
    });
  }, 1100);
}
export const UPDATE_NAME = 'Aether Feature Drop 13.1 (concept)';
export const NEXT_BUILD = '13100.2040';
export const restart = () => endSession('restart');
export const shutDown = () => endSession('shutdown');
export const powerOn = () => setState({ phase: 'boot' });
export const startSetup = () => setState({ phase: 'setup', panel: null, menu: null });
