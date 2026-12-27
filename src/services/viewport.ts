/**
 * The desktop renders at a logical size and is scaled to fit the page. That one mechanism backs
 * both "display scale" and "resolution simulation". Pointer code converts through toLocal().
 */
export interface ViewportFit { w: number; h: number; scale: number; left: number; top: number }
let fit: ViewportFit = { w: 1440, h: 900, scale: 1, left: 0, top: 0 };
export const getFit = () => fit;
export function computeFit(pageW: number, pageH: number, displayScale: number, resolution: string): ViewportFit {
  if (resolution !== 'native') {
    const [w, h] = resolution.split('x').map(Number);
    const lw = Math.round(w / displayScale), lh = Math.round(h / displayScale);
    const scale = Math.min(pageW / lw, pageH / lh);
    fit = { w: lw, h: lh, scale, left: Math.round((pageW - lw * scale) / 2), top: Math.round((pageH - lh * scale) / 2) };
  } else fit = { w: Math.round(pageW / displayScale), h: Math.round(pageH / displayScale), scale: displayScale, left: 0, top: 0 };
  return fit;
}
export const toLocal = (clientX: number, clientY: number) => ({ x: (clientX - fit.left) / fit.scale, y: (clientY - fit.top) / fit.scale });
