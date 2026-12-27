import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, ClipboardPaste, Copy, FolderPlus, LayoutGrid, List, PanelLeft, Pencil, RotateCcw, Scissors, Trash2 } from 'lucide-react';
import { type KeyboardEvent, type MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import * as act from '@/app/actions';
import type { AppProps } from '@/app/registry';
import { getState, type MenuItem, useSystem } from '@/app/systemStore';
import type { FsNode } from '@/app/systemTypes';
import { RecycleIcon, ThisPcIcon } from '@/components/icons/AppIcons';
import { NodeIcon } from '@/components/icons/NodeIcon';
import { Button, Empty, IconButton, SearchField, Segmented } from '@/components/ui';
import { InlineRename } from '@/components/ui/InlineRename';
import * as vfs from '@/services/filesystem';
import { formatBytes, formatDateTime, plural } from '@/services/format';

const PC = 'this-pc', BIN = 'recycle';
const PLACES = [vfs.DESKTOP, vfs.DOCUMENTS, vfs.DOWNLOADS, vfs.PICTURES, vfs.MUSIC, 'videos'];
const DISK = 512 * 1024 ** 3;
const nameOf = (loc: string) => (loc === PC ? 'This PC' : loc === BIN ? 'Recycle Bin' : getState().fs[loc]?.name ?? 'Missing folder');

function showProperties(ids: string[]) {
  const { fs } = getState(), n = fs[ids[0]];
  if (!n) return;
  const total = ids.reduce((s, id) => s + vfs.sizeOf(fs, id), 0);
  const rows: [string, string][] = ids.length > 1 ? [['Items', String(ids.length)], ['Total size', formatBytes(total)]] : [['Type', vfs.typeLabel(n)], ['Location', n.trashed?.path ?? (n.parentId ? vfs.pathOf(fs, n.parentId) : 'This PC')], ['Size', formatBytes(total)], ...(n.kind !== 'file' ? [['Contains', plural(vfs.childrenOf(fs, n.id).length, 'item')] as [string, string]] : []), ['Created', formatDateTime(n.created)], ['Modified', formatDateTime(n.modified)], ['Protected', n.system ? 'Yes, system item' : 'No']];
  void act.confirmDialog({ title: ids.length > 1 ? `${ids.length} items` : n.name, confirmLabel: 'Done', cancelLabel: null, body: <dl className="props">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> });
}

export default function FileExplorer({ win }: AppProps) {
  const fs = useSystem((s) => s.fs), clipboard = useSystem((s) => s.clipboard);
  const [nav, setNav] = useState({ stack: [win.params.folderId || PC], at: 0 }), loc = nav.stack[nav.at];
  const [sel, setSel] = useState<string[]>([]), [q, setQ] = useState(''), [view, setView] = useState<'details' | 'grid'>('details'), [sort, setSort] = useState<{ key: vfs.SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 }), [renaming, setRenaming] = useState<string | null>(null), [editPath, setEditPath] = useState(false), [drawer, setDrawer] = useState(false), [drop, setDrop] = useState<string | null>(null);
  const anchor = useRef<string | null>(null), listRef = useRef<HTMLDivElement>(null), refocus = useRef(false);
  const go = (to: string) => { if (to !== loc) setNav((n) => ({ stack: [...n.stack.slice(0, n.at + 1), to], at: n.at + 1 })); setSel([]); setQ(''); setRenaming(null); setEditPath(false); setDrawer(false); };
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (win.params.folderId) go(win.params.folderId); }, [win.params.folderId, win.params.nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { act.setWindowTitle(win.id, nameOf(loc)); }, [win.id, loc, fs]);

  const folder = fs[loc], inBin = loc === BIN, isPc = loc === PC, gone = !isPc && !inBin && (!folder || vfs.isTrashed(fs, loc));
  const items = useMemo(() => {
    if (isPc && !q) return [];
    const base = inBin ? vfs.trashedItems(fs) : q ? Object.values(fs).filter((n) => n.kind !== 'drive' && !vfs.isTrashed(fs, n.id) && (isPc || vfs.ancestors(fs, n.id).some((a) => a.id === loc && a.id !== n.id))) : vfs.childrenOf(fs, loc);
    const t = q.trim().toLowerCase();
    return vfs.sortNodes(t ? base.filter((n) => n.name.toLowerCase().includes(t)) : base, sort.key, sort.dir);
  }, [fs, loc, q, sort, inBin, isPc]);
  const selected = sel.filter((id) => items.some((n) => n.id === id));
  const canWrite = !isPc && !inBin && !gone;
  useEffect(() => { if (refocus.current) { refocus.current = false; listRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus(); } }, [sel]);

  const select = (id: string, e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => {
    if (e.shiftKey && anchor.current) { const a = items.findIndex((n) => n.id === anchor.current), b = items.findIndex((n) => n.id === id); setSel(items.slice(Math.min(a, b), Math.max(a, b) + 1).map((n) => n.id)); return; }
    anchor.current = id;
    setSel(e.ctrlKey || e.metaKey ? (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]) : [id]);
  };
  const open = (n: FsNode) => { if (inBin) { showProperties([n.id]); return; } if (vfs.isContainer(n)) go(n.id); else act.openNode(n.id); };
  const newFolder = () => { if (!canWrite) return; const n = act.attempt('Can’t create folder', () => act.createFolder(loc)); if (n) { setQ(''); setSel([n.id]); setRenaming(n.id); } };
  const rename = (id: string) => { if (fs[id]?.system) void act.alertDialog('Can’t rename', `“${fs[id].name}” is a system folder.`); else if (!inBin) setRenaming(id); };
  const del = (ids = selected) => { if (!ids.length) return; if (inBin) void act.purgeItems(ids); else act.trashItems(ids); };
  const up = () => { if (folder?.parentId) go(folder.parentId); else if (!isPc) go(PC); };
  const step = (d: 1 | -1) => { setNav((n) => ({ ...n, at: Math.max(0, Math.min(n.stack.length - 1, n.at + d)) })); setSel([]); setQ(''); };

  const itemMenu = (ids: string[]): MenuItem[] => {
    const n = fs[ids[0]], one = ids.length === 1, t = vfs.fileType(n);
    if (inBin) return [{ label: 'Restore', icon: <RotateCcw size={15} />, onSelect: () => act.restoreItems(ids) }, { separator: true }, { label: 'Delete permanently', danger: true, onSelect: () => del(ids) }, { label: 'Properties', onSelect: () => showProperties(ids) }];
    return [{ label: 'Open', disabled: !one, onSelect: () => open(n) }, ...(vfs.isContainer(n) && one ? [{ label: 'Open in new window', onSelect: () => act.openNode(n.id, { newWindow: true }) }, { label: 'Open in Terminal', onSelect: () => { act.openApp('terminal', { folderId: n.id }, { newWindow: true }); } }] : []),
      ...(t === 'image' && one ? [{ label: 'Set as wallpaper', onSelect: () => act.setWallpaper(n.ref?.startsWith('builtin:') ? n.ref.slice(8) : `fs:${n.id}`) }] : []), ...(q && n.parentId && one ? [{ label: 'Open file location', onSelect: () => go(n.parentId!) }] : []),
      { separator: true }, { label: 'Cut', shortcut: 'Ctrl+X', onSelect: () => act.cutItems(ids) }, { label: 'Copy', shortcut: 'Ctrl+C', onSelect: () => act.copyItems(ids) }, ...(vfs.isContainer(n) && one ? [{ label: 'Paste into folder', disabled: !clipboard, onSelect: () => act.pasteItems(n.id) }] : []),
      { separator: true }, { label: 'Rename', shortcut: 'F2', disabled: !one || n.system, onSelect: () => rename(n.id) }, { label: 'Delete', shortcut: 'Del', danger: true, disabled: ids.every((i) => fs[i].system), onSelect: () => del(ids) }, { separator: true }, { label: 'Properties', onSelect: () => showProperties(ids) }];
  };
  const bgMenu = (): MenuItem[] => inBin ? [{ label: 'Restore all items', disabled: !items.length, onSelect: () => act.restoreItems(items.map((n) => n.id)) }, { label: 'Empty Recycle Bin', danger: true, disabled: !items.length, onSelect: () => void act.emptyRecycleBin() }] : [
    { label: 'New folder', icon: <FolderPlus size={16} />, disabled: !canWrite, onSelect: newFolder }, { label: 'New text document', disabled: !canWrite, onSelect: () => { const n = act.createFile(loc, { name: 'New text document.txt', content: '' }); setSel([n.id]); setRenaming(n.id); } }, { label: 'Paste', shortcut: 'Ctrl+V', disabled: !canWrite || !clipboard, onSelect: () => act.pasteItems(loc) }, { separator: true },
    { label: 'Sort by', submenu: (['name', 'type', 'size', 'modified'] as const).map((k) => ({ label: k === 'modified' ? 'Date modified' : k[0].toUpperCase() + k.slice(1), checked: sort.key === k, onSelect: () => setSort({ key: k, dir: 1 }) })) }, { label: 'Select all', shortcut: 'Ctrl+A', disabled: !items.length, onSelect: () => setSel(items.map((n) => n.id)) }, { label: 'Properties', disabled: !folder, onSelect: () => showProperties([loc]) }];

  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input')) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), hit = (f: () => void) => { e.preventDefault(); f(); };
    if (e.key === 'Delete') return hit(() => del());
    if (e.key === 'F2' && selected[0]) return hit(() => rename(selected[0]));
    if (e.key === 'F5') return hit(() => setSel([]));
    if ((c || e.altKey) && e.shiftKey && e.code === 'KeyN') return hit(newFolder);
    if (e.altKey && e.key === 'ArrowLeft') return hit(() => step(-1));
    if (e.altKey && e.key === 'ArrowRight') return hit(() => step(1));
    if (e.altKey && e.key === 'ArrowUp' || e.key === 'Backspace') return hit(up);
    if (c && k === 'a') return hit(() => setSel(items.map((n) => n.id)));
    if (c && k === 'c' && !inBin) return hit(() => act.copyItems(selected));
    if (c && k === 'x' && !inBin) return hit(() => act.cutItems(selected));
    if (c && k === 'v' && canWrite) return hit(() => act.pasteItems(loc));
    if (e.altKey && e.key === 'Enter' && selected.length) return hit(() => showProperties(selected));
    if ((e.target as HTMLElement).closest('.files')) {
      if (e.key === 'Enter' && selected[0]) return hit(() => open(fs[selected[0]]));
      if ((e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) && selected[0]) return hit(() => act.openMenu(listRef.current!.querySelector<HTMLElement>(`[data-id="${selected[0]}"]`)!, itemMenu(selected)));
      const cols = view === 'grid' && listRef.current ? [...listRef.current.querySelectorAll<HTMLElement>('[data-id]')].filter((x, _, a) => x.offsetTop === a[0].offsetTop).length : 1;
      const d = ({ ArrowDown: cols, ArrowUp: -cols, ...(view === 'grid' ? { ArrowRight: 1, ArrowLeft: -1 } : {}) } as Record<string, number>)[e.key];
      if (d && items.length) { const i = items.findIndex((n) => n.id === selected.at(-1)); const n = items[Math.max(0, Math.min(items.length - 1, i < 0 ? 0 : i + d))]; hit(() => { refocus.current = true; select(n.id, e); }); }
      else if (e.key.length === 1 && !c && !e.altKey && /\S/.test(e.key)) { const i = items.findIndex((n) => n.id === selected[0]); const n = [...items.slice(i + 1), ...items.slice(0, i + 1)].find((x) => x.name.toLowerCase().startsWith(k)); if (n) { refocus.current = true; setSel([n.id]); } }
    }
  };
  const dropOn = (target: string) => ({
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('application/x-aether-files')) { e.preventDefault(); e.stopPropagation(); setDrop(target); } }, onDragLeave: () => setDrop(null),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setDrop(null); const ids = JSON.parse(e.dataTransfer.getData('application/x-aether-files') || '[]') as string[]; if (!ids.length || ids.includes(target)) return; if (target === BIN) act.trashItems(ids); else act.attempt('Can’t move', () => act.moveItems(ids, target)); },
  });
  const crumbs = isPc || inBin ? [{ id: loc, name: nameOf(loc) }] : [{ id: PC, name: 'This PC' }, ...vfs.ancestors(fs, loc)];
  const side = (id: string, icon: React.ReactNode) => <button key={id} type="button" className={`side-item ${loc === id ? 'is-selected' : ''}`} aria-current={loc === id ? 'page' : undefined} data-drop={drop === id || undefined} onClick={() => go(id)} {...(id === PC ? {} : dropOn(id))}>{icon}<span className="truncate">{nameOf(id)}</span></button>;
  const used = vfs.sizeOf(fs, vfs.ROOT) + 61.4 * 1024 ** 3;
  const head = (k: vfs.SortKey, label: string) => <button type="button" role="columnheader" aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (-s.dir as 1 | -1) : 1 }))}>{label}{sort.key === k && (sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button>;
  const cut = clipboard?.mode === 'cut' ? clipboard.ids : [], roving = selected.at(-1) ?? items[0]?.id;

  return (
    <div className="explorer" data-drawer={drawer || undefined} onKeyDown={onKey}>
      <div className="toolbar ex-nav">
        <IconButton className="drawer-btn" label="Places" onClick={() => setDrawer(true)}><PanelLeft size={17} /></IconButton>
        <IconButton label="Back" disabled={!nav.at} onClick={() => step(-1)}><ArrowLeft size={17} /></IconButton><IconButton label="Forward" disabled={nav.at >= nav.stack.length - 1} onClick={() => step(1)}><ArrowRight size={17} /></IconButton><IconButton label="Up" disabled={isPc} onClick={up}><ArrowUp size={17} /></IconButton>
        {editPath ? <input className="field ex-path" aria-label="Path" autoFocus defaultValue={folder ? vfs.pathOf(fs, loc) : nameOf(loc)} spellCheck={false} onFocus={(e) => e.target.select()} onBlur={() => setEditPath(false)} onKeyDown={(e) => { if (e.key === 'Escape') setEditPath(false); if (e.key === 'Enter') { const v = e.currentTarget.value.trim(), n = /^this pc$/i.test(v) ? PC : /^recycle bin$/i.test(v) ? BIN : vfs.resolvePath(fs, folder ? loc : vfs.ROOT, v); if (!n) void act.alertDialog('Path not found', `There’s nothing at “${v}”. Check the spelling and try again.`); else if (typeof n === 'string') go(n); else if (vfs.isContainer(n)) go(n.id); else act.openNode(n.id); setEditPath(false); } }} />
          : <nav className="crumbs ex-path" aria-label="Path" onClick={(e: MouseEvent) => { if (e.target === e.currentTarget) setEditPath(true); }}>{crumbs.map((c, i) => <span key={c.id}>{i > 0 && <ChevronRight size={13} aria-hidden />}<button type="button" className="truncate" aria-current={c.id === loc ? 'page' : undefined} data-drop={drop === c.id || undefined} onClick={() => (c.id === loc ? setEditPath(true) : go(c.id))} {...(c.id === PC || c.id === BIN ? {} : dropOn(c.id))}>{c.name}</button></span>)}</nav>}
        <div className="ex-search"><SearchField value={q} onChange={setQ} placeholder={`Search ${nameOf(loc)}`} /></div>
      </div>
      <div className="toolbar ex-cmd">
        {inBin ? <><Button variant="ghost" disabled={!selected.length} onClick={() => act.restoreItems(selected)}><RotateCcw size={15} />Restore selected</Button><Button variant="ghost" disabled={!items.length} onClick={() => act.restoreItems(items.map((n) => n.id))}>Restore all</Button><Button variant="ghost" disabled={!selected.length} onClick={() => del()}><Trash2 size={15} />Delete permanently</Button><Button variant="ghost" disabled={!items.length} onClick={() => void act.emptyRecycleBin()}>Empty Recycle Bin</Button></>
          : <><Button variant="ghost" disabled={!canWrite} onClick={newFolder}><FolderPlus size={16} />New folder</Button><span className="tb-sep" /><IconButton label="Cut" disabled={!selected.length} onClick={() => act.cutItems(selected)}><Scissors size={16} /></IconButton><IconButton label="Copy" disabled={!selected.length} onClick={() => act.copyItems(selected)}><Copy size={16} /></IconButton><IconButton label="Paste" disabled={!canWrite || !clipboard} onClick={() => act.pasteItems(loc)}><ClipboardPaste size={16} /></IconButton><IconButton label="Rename" disabled={selected.length !== 1} onClick={() => rename(selected[0])}><Pencil size={15} /></IconButton><IconButton label="Delete" disabled={!selected.length} onClick={() => del()}><Trash2 size={16} /></IconButton></>}
        <span className="grow" /><Segmented label="View" value={view} onChange={setView} options={[{ value: 'details', label: '', icon: <List size={15} aria-label="Details" /> }, { value: 'grid', label: '', icon: <LayoutGrid size={15} aria-label="Grid" /> }]} />
      </div>
      <div className="ex-main">
        <aside className="sidebar scroll">{side(PC, <ThisPcIcon size={20} />)}<h3>Places</h3>{PLACES.map((id) => fs[id] && side(id, <NodeIcon node={fs[id]} size={20} />))}<h3>Storage</h3>{side(vfs.ROOT, <NodeIcon node={fs[vfs.ROOT]} size={20} />)}{side(BIN, <RecycleIcon size={20} full={vfs.trashedItems(fs).length > 0} />)}</aside>
        {drawer && <div className="drawer-scrim" onClick={() => setDrawer(false)} />}
        <div className="files scroll" data-view={view} data-drop={drop === loc || undefined} data-autofocus tabIndex={items.length ? -1 : 0} ref={listRef} {...(canWrite ? dropOn(loc) : {})} onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('[data-id], button')) setSel([]); }} onContextMenu={(e) => act.openMenu(e, bgMenu(), nameOf(loc))}>
          {isPc && !q ? <div className="pc-home"><h3>Folders</h3><div className="pc-grid">{PLACES.map((id) => <button key={id} type="button" className="pc-tile" onClick={() => go(id)}><NodeIcon node={fs[id]} size={44} /><span><strong>{fs[id].name}</strong><small>{plural(vfs.childrenOf(fs, id).length, 'item')}</small></span></button>)}</div>
            <h3>Drives</h3><button type="button" className="pc-tile drive" onClick={() => go(vfs.ROOT)}><NodeIcon node={fs[vfs.ROOT]} size={50} /><span className="grow"><strong>Local Disk (C:)</strong><span className="bar"><i style={{ width: `${(used / DISK) * 100}%` }} /></span><small>{formatBytes(DISK - used)} free of {formatBytes(DISK)} (simulated)</small></span></button></div>
            : gone ? <Empty art="folder" title="This folder isn’t here anymore" action={<Button onClick={() => go(PC)}>Go to This PC</Button>}>It was moved, deleted or sent to the Recycle Bin.</Empty>
            : !items.length ? <Empty art={q ? 'search' : inBin ? 'bin' : 'folder'} title={q ? 'No matches' : inBin ? 'Recycle Bin is empty' : 'This folder is empty'}>{q ? `Nothing in ${nameOf(loc)} matches “${q}”.` : inBin ? 'Deleted files wait here until you restore or remove them.' : 'Create a folder, or paste something here.'}</Empty>
            : <div role="grid" aria-label={nameOf(loc)} aria-multiselectable className={view === 'details' ? `ftable ${inBin ? 'bin' : ''}` : 'fgrid'}>
              {view === 'details' && <div className="frow fhead" role="row">{head('name', 'Name')}{inBin ? <><span role="columnheader">Original location</span><span role="columnheader">Deleted</span></> : head('modified', 'Date modified')}{head('type', 'Type')}{!inBin && head('size', 'Size')}</div>}
              {items.map((n) => { const on = selected.includes(n.id); return (
                <div key={n.id} data-id={n.id} role="row" aria-selected={on} aria-label={n.name} tabIndex={n.id === roving ? 0 : -1} className={`${view === 'details' ? 'frow' : 'fcard'} ${on ? 'is-selected' : ''}`} data-cut={cut.includes(n.id) || undefined} data-drop={drop === n.id || undefined}
                  draggable={renaming !== n.id && !inBin} onDragStart={(e) => { const ids = on ? selected : [n.id]; if (!on) setSel(ids); e.dataTransfer.setData('application/x-aether-files', JSON.stringify(ids)); e.dataTransfer.effectAllowed = 'move'; }} {...(vfs.isContainer(n) && !inBin ? dropOn(n.id) : {})}
                  onClick={(e) => { if (renaming !== n.id) select(n.id, e); }} onDoubleClick={() => { if (renaming !== n.id) open(n); }} onFocus={(e) => { if (e.target === e.currentTarget && !selected.length) setSel([n.id]); }} onContextMenu={(e) => { const ids = on ? selected : [n.id]; if (!on) setSel(ids); act.openMenu(e, itemMenu(ids), n.name); }}>
                  <span className="fname" role="gridcell"><NodeIcon node={n} size={view === 'details' ? 22 : 64} />{renaming === n.id ? <InlineRename value={n.name} onDone={(v) => { setRenaming(null); if (v && v !== n.name) act.attempt('Can’t rename', () => act.renameItem(n.id, v)); refocus.current = true; setSel([n.id]); }} /> : <span className="truncate">{n.name}</span>}</span>
                  {view === 'details' && (inBin ? <><span role="gridcell" className="truncate">{n.trashed!.path}</span><span role="gridcell" className="num truncate">{formatDateTime(n.trashed!.at)}</span></> : <span role="gridcell" className="num truncate">{formatDateTime(n.modified)}</span>)}
                  {view === 'details' && <span role="gridcell" className="truncate">{vfs.typeLabel(n)}</span>}{view === 'details' && !inBin && <span role="gridcell" className="num fsize">{n.kind === 'file' ? formatBytes(n.size) : ''}</span>}
                </div>); })}
            </div>}
        </div>
      </div>
      <footer className="statusbar num"><span>{isPc && !q ? plural(PLACES.length + 1, 'item') : plural(items.length, 'item')}</span>{selected.length > 0 && <span>{selected.length} selected, {formatBytes(selected.reduce((s, id) => s + vfs.sizeOf(fs, id), 0))}</span>}<span className="grow" /><span className="truncate">Virtual disk, stored in this browser</span></footer>
    </div>
  );
}
