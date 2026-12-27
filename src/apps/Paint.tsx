import { Brush, Circle, Download, Eraser, Minus, Redo2, Save, Square, Trash2, Undo2, ArrowUpRight, PaintBucket } from 'lucide-react';
import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import * as act from '@/app/actions';
import type { AppProps } from '@/app/registry';
import { getState } from '@/app/systemStore';
import { Button, IconButton, Slider } from '@/components/ui';
import { saveBlob } from '@/services/assets';
import { PICTURES } from '@/services/filesystem';

type Tool = 'brush' | 'eraser' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'fill';
const TOOLS: { id: Tool; label: string; key: string; icon: React.ReactNode }[] = [
  { id: 'brush', label: 'Brush', key: 'b', icon: <Brush size={18} /> }, { id: 'eraser', label: 'Eraser', key: 'e', icon: <Eraser size={18} /> }, { id: 'fill', label: 'Fill', key: 'f', icon: <PaintBucket size={18} /> },
  { id: 'line', label: 'Line', key: 'l', icon: <Minus size={18} style={{ transform: 'rotate(-45deg)' }} /> }, { id: 'arrow', label: 'Arrow', key: 'a', icon: <ArrowUpRight size={18} /> }, { id: 'rect', label: 'Rectangle', key: 'r', icon: <Square size={17} /> }, { id: 'ellipse', label: 'Ellipse', key: 'o', icon: <Circle size={18} /> },
];
const PALETTE = ['#1b2431', '#ffffff', '#8796aa', '#d9405a', '#f08a5d', '#f0b429', '#3fa878', '#2f9fc4', '#4a63d8', '#8b5fd6', '#d980c8', '#7a4b32'];
const W = 1280, H = 800, PAPER = '#ffffff', MAX_UNDO = 30;
type Pt = { x: number; y: number };

function floodFill(ctx: CanvasRenderingContext2D, p: Pt, hex: string) {
  const img = ctx.getImageData(0, 0, W, H), px = new Uint32Array(img.data.buffer), x0 = Math.floor(p.x), y0 = Math.floor(p.y);
  if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H) return;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), to = (255 << 24 | b << 16 | g << 8 | r) >>> 0, from = px[y0 * W + x0];
  if (from === to) return;
  // Tolerance keeps antialiased edges from leaving a halo.
  const near = (c: number) => c !== to && Math.abs((c & 255) - (from & 255)) + Math.abs((c >> 8 & 255) - (from >> 8 & 255)) + Math.abs((c >> 16 & 255) - (from >> 16 & 255)) < 90;
  const stack = [y0 * W + x0];
  while (stack.length) {
    const i = stack.pop()!; if (!near(px[i])) continue;
    const row = Math.floor(i / W) * W; let l = i, r2 = i;
    while (l > row && near(px[l - 1])) l--; while (r2 < row + W - 1 && near(px[r2 + 1])) r2++;
    for (let j = l; j <= r2; j++) { px[j] = to; if (j >= W && near(px[j - W])) stack.push(j - W); if (j < W * (H - 1) && near(px[j + W])) stack.push(j + W); }
  }
  ctx.putImageData(img, 0, 0);
}
function shape(ctx: CanvasRenderingContext2D, tool: Tool, a: Pt, b: Pt, square: boolean) {
  let dx = b.x - a.x, dy = b.y - a.y;
  if (square) { if (tool === 'line' || tool === 'arrow') { const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(dx, dy); dx = Math.cos(ang) * len; dy = Math.sin(ang) * len; } else { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; } }
  ctx.beginPath();
  if (tool === 'rect') ctx.rect(a.x, a.y, dx, dy);
  else if (tool === 'ellipse') ctx.ellipse(a.x + dx / 2, a.y + dy / 2, Math.abs(dx / 2), Math.abs(dy / 2), 0, 0, Math.PI * 2);
  else { ctx.moveTo(a.x, a.y); ctx.lineTo(a.x + dx, a.y + dy); if (tool === 'arrow') { const ang = Math.atan2(dy, dx), h = 10 + ctx.lineWidth * 2.4; for (const s of [-0.5, 0.5]) { ctx.moveTo(a.x + dx, a.y + dy); ctx.lineTo(a.x + dx - Math.cos(ang + s) * h, a.y + dy - Math.sin(ang + s) * h); } } }
  ctx.stroke();
}

export default function Paint({ win }: AppProps) {
  const [tool, setTool] = useState<Tool>('brush'), [color, setColor] = useState('#2f9fc4'), [size, setSize] = useState(8), [hist, setHist] = useState({ undo: 0, redo: 0 }), [dirty, setDirty] = useState(false);
  const base = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null), undo = useRef<ImageData[]>([]), redo = useRef<ImageData[]>([]), stroke = useRef<{ start: Pt; last: Pt; mid: Pt } | null>(null), fileId = useRef<string | null>(null);
  const ctx = useCallback(() => base.current!.getContext('2d', { willReadFrequently: true })!, []);
  const sync = () => setHist({ undo: undo.current.length, redo: redo.current.length });
  useEffect(() => { const c = ctx(); c.fillStyle = PAPER; c.fillRect(0, 0, W, H); }, [ctx]);
  useEffect(() => { act.setWindowTitle(win.id, `${dirty ? '• ' : ''}${(fileId.current && getState().fs[fileId.current]?.name) || 'Untitled'} - Paint`); }, [dirty, win.id]);
  const snapshot = () => { undo.current.push(ctx().getImageData(0, 0, W, H)); if (undo.current.length > MAX_UNDO) undo.current.shift(); redo.current = []; sync(); setDirty(true); };
  const travel = (from: React.RefObject<ImageData[]>, to: React.RefObject<ImageData[]>) => { const img = from.current.pop(); if (!img) return; to.current.push(ctx().getImageData(0, 0, W, H)); ctx().putImageData(img, 0, 0); sync(); setDirty(true); };
  const at = (e: { clientX: number; clientY: number }): Pt => { const r = base.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  const style = (c: CanvasRenderingContext2D) => { c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = size; c.strokeStyle = c.fillStyle = tool === 'eraser' ? PAPER : color; };
  const free = tool === 'brush' || tool === 'eraser';
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const p = at(e); snapshot();
    if (tool === 'fill') { floodFill(ctx(), p, color); return; }
    e.currentTarget.setPointerCapture(e.pointerId); stroke.current = { start: p, last: p, mid: p };
    if (free) { const c = ctx(); style(c); c.beginPath(); c.arc(p.x, p.y, size / 2, 0, Math.PI * 2); c.fill(); }
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const s = stroke.current;
    if (!s) return;
    if (free) { const c = ctx(); style(c); for (const ev of e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) { const p = at(ev), mid = { x: (s.last.x + p.x) / 2, y: (s.last.y + p.y) / 2 }; c.beginPath(); c.moveTo(s.mid.x, s.mid.y); c.quadraticCurveTo(s.last.x, s.last.y, mid.x, mid.y); c.stroke(); s.last = p; s.mid = mid; } }
    else { const c = over.current!.getContext('2d')!; c.clearRect(0, 0, W, H); style(c); shape(c, tool, s.start, at(e), e.shiftKey); s.last = at(e); }
  };
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    const s = stroke.current; stroke.current = null;
    if (!s) return;
    const c = ctx(); style(c);
    if (free) { c.beginPath(); c.moveTo(s.mid.x, s.mid.y); c.lineTo(s.last.x, s.last.y); c.stroke(); }
    else { over.current!.getContext('2d')!.clearRect(0, 0, W, H); shape(c, tool, s.start, s.last, e.shiftKey); }
  };
  const clear = async () => { if (await act.confirmDialog({ title: 'Clear the canvas?', body: 'You can still undo this afterwards.', confirmLabel: 'Clear canvas', danger: true })) { snapshot(); const c = ctx(); c.fillStyle = PAPER; c.fillRect(0, 0, W, H); } };
  const blob = () => new Promise<Blob | null>((r) => base.current!.toBlob(r, 'image/png'));
  const save = async () => {
    const b = await blob();
    if (!b) { void act.alertDialog('Couldn’t save the drawing', 'The browser refused to encode the picture.'); return; }
    const { ref, persisted } = await saveBlob(b), node = fileId.current ? getState().fs[fileId.current] : undefined;
    if (node && !node.trashed) act.attempt('Couldn’t save', () => act.replaceAsset(node.id, ref, b.size));
    else fileId.current = act.createFile(PICTURES, { name: 'Drawing.png', ref, size: b.size }, true).id;
    setDirty(false);
    act.showNotification({ title: 'Drawing saved', body: `${getState().fs[fileId.current!].name} is in Pictures.${persisted ? '' : ' Storage is unavailable, so it will be lost on refresh.'}`, source: 'paint', action: { label: 'Open in Photos', command: `open:photos:fileId=${fileId.current}` } });
  };
  const exportPng = async () => { const b = await blob(); if (!b) return; const u = URL.createObjectURL(b); Object.assign(document.createElement('a'), { href: u, download: 'drawing.png' }).click(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).matches('input[type=text]')) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (c && k === 's') { e.preventDefault(); void save(); } else if (c && k === 'z' && !e.shiftKey) { e.preventDefault(); travel(undo, redo); } else if (c && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); travel(redo, undo); }
    else if (!c && !e.altKey) { const t = TOOLS.find((x) => x.key === k); if (t) setTool(t.id); if (k === '[') setSize((s) => Math.max(1, s - 2)); if (k === ']') setSize((s) => Math.min(80, s + 2)); }
  };
  return (
    <div className="paint" tabIndex={-1} data-autofocus onKeyDown={onKey}>
      <div className="toolbar"><IconButton label="Undo (Ctrl + Z)" disabled={!hist.undo} onClick={() => travel(undo, redo)}><Undo2 size={17} /></IconButton><IconButton label="Redo (Ctrl + Y)" disabled={!hist.redo} onClick={() => travel(redo, undo)}><Redo2 size={17} /></IconButton><span className="tb-sep" />
        <div className="paint-size"><i style={{ width: Math.max(3, Math.min(24, size)), height: Math.max(3, Math.min(24, size)), background: tool === 'eraser' ? 'var(--text-3)' : color }} /><Slider label="Brush size" min={1} max={80} value={size} valueText={`${size} pixels`} onChange={setSize} /><span className="num muted">{size}</span></div>
        <span className="grow" /><IconButton label="Clear canvas" onClick={() => void clear()}><Trash2 size={16} /></IconButton><IconButton label="Export PNG to your device" onClick={() => void exportPng()}><Download size={16} /></IconButton><Button variant="primary" onClick={() => void save()}><Save size={15} />Save</Button></div>
      <div className="paint-main">
        <div className="paint-tools" role="radiogroup" aria-label="Tools">{TOOLS.map((t) => <button key={t.id} type="button" role="radio" aria-checked={tool === t.id} aria-label={t.label} data-tip={`${t.label} (${t.key.toUpperCase()})`} onClick={() => setTool(t.id)}>{t.icon}</button>)}</div>
        <div className="paint-stage"><div className="paper"><canvas ref={base} width={W} height={H} /><canvas ref={over} width={W} height={H} className="overlay" aria-label="Drawing canvas" role="img" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} /></div></div>
      </div>
      <div className="paint-colors" role="radiogroup" aria-label="Color">{PALETTE.map((c) => <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Color ${c}`} style={{ background: c }} onClick={() => { setColor(c); if (tool === 'eraser') setTool('brush'); }} />)}<label className="paint-custom" data-tip="Custom color" style={{ background: color }}><input type="color" aria-label="Custom color" value={color} onChange={(e) => setColor(e.target.value)} /></label><span className="grow" /><small className="muted num">{W} × {H}</small></div>
    </div>
  );
}
