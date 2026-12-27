import type { Bounds, SnapZone } from '@/app/systemTypes';

const z = (x: number, y: number, w: number, h: number): SnapZone => ({ x, y, w, h });
const T = 1 / 3;
export interface SnapLayout { id: string; name: string; zones: SnapZone[]; minWidth: number }
export const LAYOUTS: SnapLayout[] = [
  { id: 'halves', name: 'Two columns', zones: [z(0, 0, 0.5, 1), z(0.5, 0, 0.5, 1)], minWidth: 0 },
  { id: 'focus', name: 'Wide and narrow', zones: [z(0, 0, 0.64, 1), z(0.64, 0, 0.36, 1)], minWidth: 900 },
  { id: 'rows', name: 'Two rows', zones: [z(0, 0, 1, 0.5), z(0, 0.5, 1, 0.5)], minWidth: 0 },
  { id: 'quads', name: 'Four quarters', zones: [z(0, 0, 0.5, 0.5), z(0.5, 0, 0.5, 0.5), z(0, 0.5, 0.5, 0.5), z(0.5, 0.5, 0.5, 0.5)], minWidth: 0 },
  { id: 'thirds', name: 'Three columns', zones: [z(0, 0, T, 1), z(T, 0, T, 1), z(2 * T, 0, T, 1)], minWidth: 1080 },
  { id: 'stage', name: 'Centre stage', zones: [z(0, 0, 0.25, 1), z(0.25, 0, 0.5, 1), z(0.75, 0, 0.25, 1)], minWidth: 1280 },
];
export function zoneName(q: SnapZone): string {
  if (q.w === 1) return q.y === 0 ? 'top half' : 'bottom half';
  const h = q.x < 0.001 ? 'left' : q.x + q.w > 0.999 ? 'right' : 'centre';
  if (q.h === 1) return q.w === 0.5 && h !== 'centre' ? `${h} half` : `${h} column`;
  return `${q.y === 0 ? 'top' : 'bottom'} ${h}`;
}
const EDGE = 14, CORNER = 110;
/** Which snap target a dragged pointer is over, if any. */
export function edgeTarget(px: number, py: number, area: Bounds): SnapZone | 'max' | null {
  const left = px <= EDGE, right = px >= area.width - EDGE, top = py <= 5, bottom = py >= area.height - 6;
  if (left || right) {
    const x = left ? 0 : 0.5;
    if (py < CORNER) return z(x, 0, 0.5, 0.5);
    if (py > area.height - CORNER) return z(x, 0.5, 0.5, 0.5);
    return z(x, 0, 0.5, 1);
  }
  if (top) return 'max';
  if (bottom) return z(0, 0.5, 1, 0.5);
  return null;
}
/** Task View: fits every window into rows at one shared scale, preserving aspect ratios. */
export function layoutPreviews<T extends { id: string; width: number; height: number }>(items: T[], area: Bounds, gap = 34, label = 38): Record<string, { x: number; y: number; scale: number }> {
  const out: Record<string, { x: number; y: number; scale: number }> = {};
  if (!items.length) return out;
  let best = { scale: 0, rows: [items] as T[][] };
  for (let r = 1; r <= items.length; r++) {
    const per = Math.ceil(items.length / r), rows: T[][] = [];
    for (let i = 0; i < items.length; i += per) rows.push(items.slice(i, i + per));
    const h = rows.reduce((s, row) => s + Math.max(...row.map((w) => w.height)), 0);
    const sy = (area.height - rows.length * label - (rows.length - 1) * gap) / h;
    const sx = Math.min(...rows.map((row) => (area.width - (row.length - 1) * gap) / row.reduce((s, w) => s + w.width, 0)));
    const scale = Math.min(0.62, sx, sy);
    if (scale > best.scale) best = { scale, rows };
  }
  const { scale, rows } = best;
  const heights = rows.map((row) => Math.max(...row.map((w) => w.height)) * scale + label);
  let y = area.y + Math.max(0, (area.height - heights.reduce((a, b) => a + b, 0) - (rows.length - 1) * gap) / 2);
  rows.forEach((row, ri) => {
    let x = area.x + (area.width - row.reduce((s, w) => s + w.width * scale, 0) - (row.length - 1) * gap) / 2;
    for (const w of row) { out[w.id] = { x, y: y + label + (heights[ri] - label - w.height * scale) / 2, scale }; x += w.width * scale + gap; }
    y += heights[ri] + gap;
  });
  return out;
}
