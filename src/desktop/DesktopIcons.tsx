import { type KeyboardEvent, type PointerEvent, type ReactNode, useMemo, useRef } from 'react';
import * as act from '@/app/actions';
import { getState, type MenuItem, setState, useSystem } from '@/app/systemStore';
import type { AppId, FsMap } from '@/app/systemTypes';
import { AppIcon, RecycleIcon, ThisPcIcon } from '@/components/icons/AppIcons';
import { NodeIcon } from '@/components/icons/NodeIcon';
import { InlineRename } from '@/components/ui/InlineRename';
import { childrenOf, DESKTOP, isContainer, sortNodes, trashedItems } from '@/services/filesystem';
import { toLocal } from '@/services/viewport';
import type { IconSort } from './DesktopContextMenu';

interface Entry { id: string; label: string; icon: (n: number) => ReactNode; open: () => void; appId?: AppId; fileId?: string }
const CELL = { small: { w: 84, h: 88, icon: 34 }, medium: { w: 98, h: 104, icon: 46 }, large: { w: 118, h: 126, icon: 62 } };
const PAD = 14;
const app = (id: AppId, label: string): Entry => ({ id: `app:${id}`, label, appId: id, icon: (n) => <AppIcon id={id} size={n} />, open: () => { act.openApp(id); } });

function entries(fs: FsMap): Entry[] {
  const full = trashedItems(fs).length > 0;
  return [
    { id: 'sys:pc', label: 'This PC', icon: (n) => <ThisPcIcon size={n} />, open: () => { act.openApp('explorer', { folderId: 'this-pc' }); } },
    app('explorer', 'File Explorer'), app('settings', 'Settings'), app('browser', 'Browser'), app('terminal', 'Terminal'),
    { id: 'sys:bin', label: 'Recycle Bin', icon: (n) => <RecycleIcon size={n} full={full} />, open: () => { act.openApp('explorer', { folderId: 'recycle' }); } },
    ...sortNodes(childrenOf(fs, DESKTOP), 'name', 1).map((f): Entry => ({ id: f.id, label: f.name, fileId: f.id, icon: (n) => <NodeIcon node={f} size={n} />, open: () => act.openNode(f.id) })),
  ];
}
const cell = () => CELL[getState().settings.iconSize];
const rows = () => Math.max(1, Math.floor((getState().view.h - 84 - PAD) / cell().h));

/** Saved cells win; everything else fills column by column. Cells outside the viewport are reassigned. */
function place(list: Entry[], saved: Record<string, { col: number; row: number }>, maxRows: number, maxCols: number) {
  const used = new Set<string>(), out: Record<string, { col: number; row: number }> = {};
  for (const e of list) { const p = saved[e.id]; const k = p && `${p.col},${p.row}`; if (p && k && p.row < maxRows && p.col < maxCols && !used.has(k)) { used.add(k); out[e.id] = p; } }
  let i = 0;
  for (const e of list) { if (out[e.id]) continue; while (used.has(`${Math.floor(i / maxRows)},${i % maxRows}`)) i++; const p = { col: Math.floor(i / maxRows), row: i % maxRows }; used.add(`${p.col},${p.row}`); out[e.id] = p; }
  return out;
}
const cols = () => Math.max(1, Math.floor((getState().view.w - PAD) / cell().w));
const currentLayout = () => { const s = getState(); return place(entries(s.fs), s.iconPositions, rows(), cols()); };

export function layoutSorted(key: IconSort): void {
  const s = getState(), list = entries(s.fs);
  const rank = (e: Entry) => (e.fileId ? 1 : 0);
  list.sort((a, b) => {
    if (key === 'modified') return (s.fs[b.fileId ?? '']?.modified ?? 0) - (s.fs[a.fileId ?? '']?.modified ?? 0);
    if (key === 'type' && rank(a) !== rank(b)) return rank(a) - rank(b);
    return a.label.localeCompare(b.label, undefined, { numeric: true });
  });
  const r = rows();
  setState({ iconPositions: Object.fromEntries(list.map((e, i) => [e.id, { col: Math.floor(i / r), row: i % r }])) });
}
export function selectInRect(r: { x: number; y: number; w: number; h: number }): void {
  const c = cell(), layout = currentLayout();
  const ids = Object.keys(layout).filter((id) => { const x = PAD + layout[id].col * c.w, y = PAD + layout[id].row * c.h; return x < r.x + r.w && x + c.w > r.x && y < r.y + r.h && y + c.h > r.y; });
  if (ids.join() !== getState().iconSelection.join()) setState({ iconSelection: ids });
}

function iconMenu(e: Entry): MenuItem[] {
  const s = getState(), sel = s.iconSelection.includes(e.id) ? s.iconSelection : [e.id];
  const files = sel.filter((id) => s.fs[id]);
  const open: MenuItem = { label: 'Open', onSelect: e.open };
  if (e.id === 'sys:bin') return [open, { separator: true }, { label: 'Empty Recycle Bin', danger: true, disabled: !trashedItems(s.fs).length, onSelect: () => void act.emptyRecycleBin() }];
  if (!e.fileId) return [open, ...(e.appId ? [{ label: s.pinned.includes(e.appId) ? 'Unpin from taskbar' : 'Pin to taskbar', onSelect: () => act.togglePin(e.appId!) }] : []), { separator: true }, { label: e.appId ? 'App info' : 'System information', onSelect: () => { act.openApp('settings', e.appId ? { page: 'apps', app: e.appId } : { page: 'about' }); } }];
  return [
    open, { label: 'Show in File Explorer', onSelect: () => { act.openApp('explorer', { folderId: DESKTOP }); } }, { separator: true },
    { label: 'Cut', onSelect: () => act.cutItems(files) }, { label: 'Copy', onSelect: () => act.copyItems(files) },
    ...(isContainer(s.fs[e.fileId]) ? [{ label: 'Paste into folder', disabled: !s.clipboard, onSelect: () => act.pasteItems(e.fileId!) }] : []),
    { separator: true }, { label: 'Rename', shortcut: 'F2', onSelect: () => setState({ renamingIcon: e.id }) }, { label: 'Delete', shortcut: 'Del', danger: true, onSelect: () => act.trashItems(files) },
  ];
}

export function DesktopIcons() {
  const fs = useSystem((s) => s.fs), saved = useSystem((s) => s.iconPositions), size = useSystem((s) => s.settings.iconSize), view = useSystem((s) => s.view);
  const selection = useSystem((s) => s.iconSelection), renaming = useSystem((s) => s.renamingIcon);
  const list = useMemo(() => entries(fs), [fs]);
  // `size` and `view` feed rows()/cols().
  const layout = useMemo(() => place(list, saved, rows(), cols()), [list, saved, size, view]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = CELL[size], root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; moved: boolean; els: HTMLElement[] } | null>(null);

  const down = (e: PointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0) return;
    act.blurWindows();
    const sel = getState().iconSelection;
    if (e.ctrlKey || e.metaKey) setState({ iconSelection: sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id] });
    else if (!sel.includes(id)) setState({ iconSelection: [id] });
    const p = toLocal(e.clientX, e.clientY);
    drag.current = { id, ...p, moved: false, els: [] };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toLocal(e.clientX, e.clientY), dx = p.x - d.x, dy = p.y - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    if (!d.moved) { d.moved = true; const ids = getState().iconSelection.includes(d.id) ? getState().iconSelection : [d.id]; d.els = ids.flatMap((id) => root.current?.querySelector<HTMLElement>(`[data-icon="${id}"]`) ?? []); }
    for (const el of d.els) { el.style.translate = `${dx}px ${dy}px`; el.dataset.dragging = ''; }
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    const ids = d.els.map((el) => { el.style.translate = ''; delete el.dataset.dragging; return el.dataset.icon!; });
    const p = toLocal(e.clientX, e.clientY);
    const files = ids.filter((id) => getState().fs[id]);
    // Dropping files on the bin or on a folder does what it looks like.
    const target = Object.keys(layout).find((id) => !ids.includes(id) && layout[id].col === Math.floor((p.x - PAD) / c.w) && layout[id].row === Math.floor((p.y - PAD) / c.h));
    if (target === 'sys:bin' && files.length) { act.trashItems(files); return; }
    if (target && isContainer(getState().fs[target]) && files.length) { act.attempt('Can’t move', () => act.moveItems(files, target)); return; }
    const dc = Math.round((p.x - d.x) / c.w), dr = Math.round((p.y - d.y) / c.h);
    const next = { ...layout }, taken = new Set(Object.entries(layout).filter(([id]) => !ids.includes(id)).map(([, v]) => `${v.col},${v.row}`));
    for (const id of ids) {
      let col = Math.min(cols() - 1, Math.max(0, layout[id].col + dc)), row = Math.min(rows() - 1, Math.max(0, layout[id].row + dr));
      for (let guard = 0; taken.has(`${col},${row}`) && guard < 400; guard++) { row++; if (row >= rows()) { row = 0; col = (col + 1) % cols(); } }
      taken.add(`${col},${row}`); next[id] = { col, row };
    }
    setState({ iconPositions: next });
  };
  const key = (e: KeyboardEvent, entry: Entry) => {
    const sel = getState().iconSelection, files = (sel.includes(entry.id) ? sel : [entry.id]).filter((id) => getState().fs[id]);
    const go = (dc: number, dr: number) => {
      const from = layout[entry.id];
      const cand = list.filter((x) => x.id !== entry.id).map((x) => ({ x, p: layout[x.id] })).filter(({ p }) => (dc ? Math.sign(p.col - from.col) === dc : p.col === from.col && Math.sign(p.row - from.row) === dr))
        .sort((a, b) => (Math.abs(a.p.col - from.col) * 10 + Math.abs(a.p.row - from.row)) - (Math.abs(b.p.col - from.col) * 10 + Math.abs(b.p.row - from.row)))[0];
      if (cand) { root.current?.querySelector<HTMLElement>(`[data-icon="${cand.x.id}"]`)?.focus(); setState({ iconSelection: [cand.x.id] }); }
    };
    const map: Record<string, () => void> = { Enter: entry.open, ' ': () => setState({ iconSelection: [entry.id] }), ArrowLeft: () => go(-1, 0), ArrowRight: () => go(1, 0), ArrowUp: () => go(0, -1), ArrowDown: () => go(0, 1), F2: () => entry.fileId && setState({ renamingIcon: entry.id }), Delete: () => files.length && act.trashItems(files), Escape: () => setState({ iconSelection: [] }) };
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); act.openMenu(e.currentTarget as HTMLElement, iconMenu(entry), entry.label); return; }
    if (map[e.key] && e.target === e.currentTarget) { e.preventDefault(); map[e.key](); }
  };
  const focusId = selection.at(-1) ?? list[0]?.id;
  return (
    <div ref={root} className="desk-icons" data-size={size} role="listbox" aria-label="Desktop icons" aria-multiselectable>
      {list.map((e) => {
        const p = layout[e.id], on = selection.includes(e.id);
        return (
          <div key={e.id} data-icon={e.id} className={`desk-icon ${on ? 'is-selected' : ''}`} style={{ left: PAD + p.col * c.w, top: PAD + p.row * c.h, width: c.w, height: c.h }} role="option" aria-selected={on} aria-label={e.label} tabIndex={e.id === focusId ? 0 : -1}
            onPointerDown={(ev) => { if (renaming !== e.id) down(ev, e.id); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            onDoubleClick={() => { if (renaming !== e.id) e.open(); }} onKeyDown={(ev) => key(ev, e)}
            onClick={(ev) => { if ((ev.nativeEvent as globalThis.PointerEvent).pointerType === 'touch' && selection.length === 1 && on && ev.detail === 1) e.open(); }}
            onContextMenu={(ev) => { if (!on) setState({ iconSelection: [e.id] }); act.openMenu(ev, iconMenu(e), e.label); }}>
            <span className="desk-icon-art">{e.icon(c.icon)}</span>
            {renaming === e.id && e.fileId
              ? <InlineRename value={e.label} onDone={(name) => { setState({ renamingIcon: null }); if (name && name !== e.label) act.attempt('Can’t rename', () => act.renameItem(e.id, name)); }} />
              : <span className="desk-icon-label">{e.label}</span>}
          </div>
        );
      })}
    </div>
  );
}
