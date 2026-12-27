import { APP_META } from '../appMeta';
import { getState, setState } from '../systemStore';
import type { AppId, Device, Settings, TaskbarSettings, ThemeId } from '../systemTypes';
import { isHex, themeById } from '@/services/themes';
import { wallpaperById } from '@/services/wallpapers';
import { playSound } from '@/services/sound';
import { announce, showNotification } from './shell';

export const updateSettings = (p: Partial<Settings>) => setState((s) => ({ settings: { ...s.settings, ...p } }));
export const updateTaskbar = (p: Partial<TaskbarSettings>) => setState((s) => ({ settings: { ...s.settings, taskbar: { ...s.settings.taskbar, ...p } } }));

export function setTheme(id: ThemeId, quiet = false): void {
  if (getState().settings.theme === id) return;
  const t = themeById(id);
  updateSettings({ theme: t.id });
  if (quiet) announce(`Theme: ${t.name}`);
  else showNotification({ title: 'Theme changed', body: `${t.name} is now active across the desktop.`, source: 'settings', action: { label: 'Personalize', command: 'open:settings:page=personalization' } });
}
/** Flips between the light and dark Aether themes. */
export const toggleThemeMode = () => setTheme(themeById(getState().settings.theme).mode === 'dark' ? 'aether-light' : 'aether-dark', true);
export const setAccent = (hex: string) => { if (isHex(hex)) updateSettings({ accent: hex.toLowerCase() }); };

/** Accepts a built-in wallpaper id or `fs:<node id>` for a picture from the virtual disk. */
export function setWallpaper(id: string, quiet = false): void {
  updateSettings({ wallpaper: id });
  setState((s) => ({ desktops: s.desktops.map((d) => (d.id === s.activeDesktopId ? { ...d, wallpaper: null } : d)) }));
  const name = wallpaperById(id)?.name ?? getState().fs[id.replace(/^fs:/, '')]?.name ?? 'Picture';
  if (quiet) announce(`Wallpaper: ${name}`);
  else showNotification({ title: 'Wallpaper changed', body: name, source: 'photos' });
}

/* simulated radios */
const patchDevice = (p: Partial<Device>) => { setState((s) => ({ device: { ...s.device, ...p } })); playSound('toggle'); };
export function setWifi(on: boolean): void { patchDevice(on ? { wifi: true, airplane: false, network: getState().device.network ?? 'Aether Lab' } : { wifi: false }); announce(`Wi-Fi ${on ? 'on' : 'off'}`); }
export function connectNetwork(name: string | null): void { patchDevice({ network: name, ...(name ? { wifi: true, airplane: false } : {}) }); announce(name ? `Connected to ${name}` : 'Disconnected'); }
export function setBluetooth(on: boolean): void { patchDevice(on ? { bluetooth: true } : { bluetooth: false }); announce(`Bluetooth ${on ? 'on' : 'off'}`); }
export function setAirplane(on: boolean): void { patchDevice(on ? { airplane: true, wifi: false, bluetooth: false } : { airplane: false, wifi: true, bluetooth: true }); announce(`Airplane mode ${on ? 'on' : 'off'}`); }
export function setFocusMode(on: boolean): void { patchDevice({ focusMode: on }); announce(`Focus mode ${on ? 'on' : 'off'}`); }
export const setVolume = (volume: number) => updateSettings({ volume: Math.max(0, Math.min(100, Math.round(volume))), muted: false });
export const isOnline = (d: Device) => d.wifi && !d.airplane && !!d.network;

/* pinning */
export function togglePin(id: AppId): void {
  if (!APP_META[id].pinnable) return;
  const on = getState().pinned.includes(id);
  setState((s) => ({ pinned: on ? s.pinned.filter((x) => x !== id) : [...s.pinned, id] }));
  announce(`${APP_META[id].name} ${on ? 'unpinned from' : 'pinned to'} taskbar`);
}
export const toggleStartPin = (id: AppId) => setState((s) => ({ startPinned: s.startPinned.includes(id) ? s.startPinned.filter((x) => x !== id) : [...s.startPinned, id] }));
export const movePin = (id: AppId, step: 1 | -1) => setState((s) => {
  const i = s.pinned.indexOf(id), j = i + step;
  if (i < 0 || j < 0 || j >= s.pinned.length) return s;
  const pinned = [...s.pinned];
  [pinned[i], pinned[j]] = [pinned[j], pinned[i]];
  return { pinned };
});
