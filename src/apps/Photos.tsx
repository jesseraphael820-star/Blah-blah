import { ChevronLeft, ChevronRight, Heart, ImagePlus, Info, Monitor, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import * as act from '@/app/actions';
import type { AppProps } from '@/app/registry';
import { setState, useSystem } from '@/app/systemStore';
import type { FsNode } from '@/app/systemTypes';
import { Button, Empty, IconButton, Segmented } from '@/components/ui';
import { pickFiles, useImageUrl } from '@/services/assets';
import { fileType, isTrashed, pathOf, PICTURES, typeLabel } from '@/services/filesystem';
import { formatBytes, formatDateTime, plural } from '@/services/format';
import { wallpaperThumb } from '@/services/wallpapers';

type Filter = 'all' | 'favorites' | 'mine';
const isBuiltIn = (n: FsNode) => !!n.ref?.startsWith('builtin:') || n.id.startsWith('art-');
const toggleFavorite = (id: string) => setState((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id] }));
const asWallpaper = (n: FsNode) => act.setWallpaper(n.ref?.startsWith('builtin:') ? n.ref.slice(8) : `fs:${n.id}`);
const photoMenu = (n: FsNode, fav: boolean, open?: () => void) => [...(open ? [{ label: 'Open', onSelect: open }] : []), { label: fav ? 'Remove from favorites' : 'Add to favorites', onSelect: () => toggleFavorite(n.id) }, { label: 'Set as wallpaper', onSelect: () => asWallpaper(n) }, { label: 'Show in File Explorer', onSelect: () => { act.openApp('explorer', { folderId: n.parentId! }); } }, { separator: true }, { label: 'Delete', danger: true, onSelect: () => act.trashItems([n.id]) }];
function Thumb({ n, fav, onOpen }: { n: FsNode; fav: boolean; onOpen: () => void }) {
  const small = n.ref?.startsWith('builtin:') ? wallpaperThumb(n.ref.slice(8)) : null, url = useImageUrl(small ? null : n);
  return <div className="ph-cell"><button type="button" className="ph-thumb" aria-label={`Open ${n.name}`} onClick={onOpen} onContextMenu={(e) => act.openMenu(e, photoMenu(n, fav, onOpen), n.name)}>{(small ?? url) ? <img src={(small ?? url)!} alt="" loading="lazy" draggable={false} /> : <span className="muted">{url === null ? 'Missing' : ''}</span>}<span className="ph-name truncate">{n.name}</span></button>
    <button type="button" className="ph-fav" aria-pressed={fav} aria-label={`Favorite ${n.name}`} onClick={() => toggleFavorite(n.id)}><Heart size={15} fill={fav ? 'currentColor' : 'none'} /></button></div>;
}
function Viewer({ n, list, onPick, onClose }: { n: FsNode; list: FsNode[]; onPick: (id: string) => void; onClose: () => void }) {
  const url = useImageUrl(n), fs = useSystem((s) => s.fs), fav = useSystem((s) => s.favorites.includes(n.id));
  const [z, setZ] = useState({ k: 1, x: 0, y: 0 }), [info, setInfo] = useState(false), [dim, setDim] = useState(''), drag = useRef<{ x: number; y: number } | null>(null), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { setZ({ k: 1, x: 0, y: 0 }); setDim(''); }, [n.id]);
  useEffect(() => { ref.current?.focus(); }, []);
  const i = list.findIndex((x) => x.id === n.id), nav = (d: number) => { if (list.length > 1) onPick(list[(i + d + list.length) % list.length].id); };
  const zoom = (f: number) => setZ((v) => { const k = Math.max(1, Math.min(8, v.k * f)); return k === 1 ? { k: 1, x: 0, y: 0 } : { ...v, k }; });
  const onKey = (e: KeyboardEvent) => { const m: Record<string, () => void> = { ArrowLeft: () => nav(-1), ArrowRight: () => nav(1), '+': () => zoom(1.25), '=': () => zoom(1.25), '-': () => zoom(0.8), '0': () => setZ({ k: 1, x: 0, y: 0 }), Escape: onClose, f: () => toggleFavorite(n.id), i: () => setInfo(!info) }; if (m[e.key] && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); m[e.key](); } };
  return (
    <div className="viewer" ref={ref} tabIndex={-1} role="group" aria-label={`Viewing ${n.name}`} onKeyDown={onKey}>
      <div className="toolbar"><IconButton label="Back to gallery" onClick={onClose}><X size={17} /></IconButton><strong className="truncate grow">{n.name}</strong><IconButton label="Zoom out" disabled={z.k <= 1} onClick={() => zoom(0.8)}><ZoomOut size={17} /></IconButton><span className="num muted vw-zoom">{Math.round(z.k * 100)}%</span><IconButton label="Zoom in" disabled={z.k >= 8} onClick={() => zoom(1.25)}><ZoomIn size={17} /></IconButton><IconButton label={fav ? 'Remove from favorites' : 'Add to favorites'} on={fav} onClick={() => toggleFavorite(n.id)}><Heart size={16} fill={fav ? 'currentColor' : 'none'} /></IconButton><IconButton label="Details" on={info} onClick={() => setInfo(!info)}><Info size={17} /></IconButton><IconButton label="Delete" onClick={() => { const next = list[i + 1] ?? list[i - 1]; act.trashItems([n.id]); if (next) onPick(next.id); else onClose(); }}><Trash2 size={16} /></IconButton><Button className="hide-narrow" onClick={() => asWallpaper(n)}><Monitor size={15} />Set as wallpaper</Button></div>
      <div className="stage" onWheel={(e) => zoom(e.deltaY < 0 ? 1.12 : 0.89)} onDoubleClick={() => (z.k > 1 ? setZ({ k: 1, x: 0, y: 0 }) : zoom(2))}
        onPointerDown={(e) => { if (z.k > 1 && !(e.target as HTMLElement).closest('button')) { drag.current = { x: e.clientX - z.x, y: e.clientY - z.y }; e.currentTarget.setPointerCapture(e.pointerId); } }} onPointerMove={(e) => { const d = drag.current; if (d) { const x = e.clientX - d.x, y = e.clientY - d.y; setZ((v) => ({ ...v, x, y })); } }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onContextMenu={(e) => act.openMenu(e, photoMenu(n, fav), n.name)}>
        {url ? <img key={n.id} src={url} alt={n.name} draggable={false} data-pan={z.k > 1 || undefined} style={{ transform: `translate(${z.x}px, ${z.y}px) scale(${z.k})` }} onLoad={(e) => setDim(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`)} /> : url === null && <Empty art="folder" title="Picture data is missing">The browser may have cleared its storage.</Empty>}
        {list.length > 1 && <><IconButton className="vw-nav prev" label="Previous" onClick={() => nav(-1)}><ChevronLeft size={22} /></IconButton><IconButton className="vw-nav next" label="Next" onClick={() => nav(1)}><ChevronRight size={22} /></IconButton></>}
        {info && <dl className="props vw-info glass">{[['Name', n.name], ['Type', typeLabel(n)], ['Dimensions', dim || 'Loading'], ['Size', formatBytes(n.size)], ['Modified', formatDateTime(n.modified)], ['Folder', pathOf(fs, n.parentId!)]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="selectable">{v}</dd></div>)}</dl>}
      </div>
    </div>
  );
}
export default function Photos({ win }: AppProps) {
  const fs = useSystem((s) => s.fs), favorites = useSystem((s) => s.favorites), [filter, setFilter] = useState<Filter>('all'), [open, setOpen] = useState<string | null>(win.params.fileId || null);
  useEffect(() => { if (win.params.fileId) setOpen(win.params.fileId); }, [win.params.fileId, win.params.nonce]);
  const all = useMemo(() => Object.values(fs).filter((n) => fileType(n) === 'image' && !isTrashed(fs, n.id)).sort((a, b) => b.modified - a.modified), [fs]);
  const list = all.filter((n) => (filter === 'all' ? true : filter === 'favorites' ? favorites.includes(n.id) : !isBuiltIn(n)));
  const cur = open ? all.find((n) => n.id === open) : undefined;
  useEffect(() => { act.setWindowTitle(win.id, cur ? `${cur.name} - Photos` : 'Photos'); }, [win.id, cur]);
  const importPics = async () => { const files = await pickFiles('image/*'); if (files.length) { const out = await act.importFiles(files, PICTURES, 'image'); if (out.length) setFilter('mine'); } };
  if (cur) return <Viewer n={cur} list={list.includes(cur) ? list : all} onPick={setOpen} onClose={() => setOpen(null)} />;
  return (
    <div className="photos"><div className="toolbar"><Segmented label="Show" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'favorites', label: 'Favorites' }, { value: 'mine', label: 'My pictures' }]} /><span className="muted hide-narrow">{plural(list.length, 'picture')}</span><span className="grow" /><Button variant="primary" onClick={() => void importPics()}><ImagePlus size={15} />Import</Button></div>
      {list.length ? <div className="ph-grid scroll">{list.map((n) => <Thumb key={n.id} n={n} fav={favorites.includes(n.id)} onOpen={() => setOpen(n.id)} />)}</div>
        : <Empty art="folder" title={filter === 'favorites' ? 'No favorites yet' : 'Nothing of yours here yet'} action={filter === 'mine' ? <Button onClick={() => void importPics()}>Import pictures</Button> : undefined}>{filter === 'favorites' ? 'Use the heart on any picture to keep it here.' : 'Import pictures or save a drawing from Paint. Files you pick are copied into this browser only.'}</Empty>}
    </div>
  );
}
