import { APP_META } from '@/app/appMeta';
import type { AppId, WindowState } from '@/app/systemTypes';

/** Fictional resource model. Values are derived from what is open, never measured from the machine. */
export const TOTAL_MEMORY = 16_384;
const BASE_MEMORY = 2_350;
const wobble = (seed: number, t: number) => 0.5 + 0.5 * Math.sin(t * 0.9 + seed * 12.9) * Math.sin(t * 0.37 + seed * 4.1);
export interface Usage { cpu: number; memory: number }
export function appUsage(appId: AppId, wins: WindowState[], activeId: string | null, t: number): Usage {
  const s = APP_META[appId].simulated, seed = appId.length + appId.charCodeAt(0), active = wins.some((w) => w.id === activeId), idle = wins.every((w) => w.isMinimized);
  return { cpu: s.cpu * (idle ? 0.15 : active ? 2.4 : 0.8) * (0.55 + wobble(seed, t)) * Math.sqrt(wins.length), memory: Math.round(s.memory * (1 + 0.55 * (wins.length - 1)) * (0.97 + 0.05 * wobble(seed + 2, t * 0.2))) };
}
export function systemUsage(windows: WindowState[], activeId: string | null, t: number): Usage {
  const by = new Map<AppId, WindowState[]>();
  for (const w of windows) if (!w.closing) by.set(w.appId, [...(by.get(w.appId) ?? []), w]);
  let cpu = 2.2 + 2.6 * wobble(1, t), memory = BASE_MEMORY + 40 * wobble(3, t * 0.1);
  for (const [id, ws] of by) { const u = appUsage(id, ws, activeId, t); cpu += u.cpu; memory += u.memory; }
  return { cpu: Math.min(96, cpu), memory: Math.round(memory) };
}
