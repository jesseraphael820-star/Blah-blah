import { getState, setState } from '../systemStore';
import type { FsNode } from '../systemTypes';
import { deleteBlobs, saveBlob } from '@/services/assets';
import * as vfs from '@/services/filesystem';
import { plural } from '@/services/format';
import { addRecent } from './recents';
import { alertDialog, announce, attempt, confirmDialog, promptDialog, showNotification } from './shell';
import { openApp } from './windows';

const commit = (fs: ReturnType<typeof getState>['fs']) => setState({ fs });

/** Throws FsError on invalid input; UI callers wrap it with attempt(). */
export function createFolder(parentId: string, name = 'New folder', exact = false): FsNode {
  const { fs, node } = vfs.createNode(getState().fs, parentId, { name, kind: 'folder' }, { exact });
  commit(fs);
  showNotification({ title: 'Folder created', body: `${node.name} is in ${getState().fs[parentId].name}.`, source: 'explorer', action: { label: 'Open', command: `open:explorer:folderId=${node.id}` } });
  return node;
}
export function createFile(parentId: string, spec: { name: string; content?: string; ref?: string; size?: number }, quiet = false): FsNode {
  const { fs, node } = vfs.createNode(getState().fs, parentId, { ...spec, kind: 'file' });
  commit(fs);
  if (!quiet) showNotification({ title: 'File created', body: `${node.name} is in ${getState().fs[parentId].name}.`, source: 'explorer', action: { label: 'Show in folder', command: `open:explorer:folderId=${parentId}` } });
  return node;
}
export const writeText = (id: string, content: string) => { if (getState().fs[id]) commit(vfs.writeFile(getState().fs, id, { content })); };
export function renameItem(id: string, name: string): void { commit(vfs.renameNode(getState().fs, id, name)); announce(`Renamed to ${name.trim()}`); }
export async function promptRename(id: string): Promise<void> {
  const n = getState().fs[id];
  if (!n) return;
  if (n.system) { void alertDialog('Can’t rename', `“${n.name}” is a system folder.`); return; }
  const name = await promptDialog({ title: `Rename ${n.kind}`, label: 'New name', value: n.name, confirmLabel: 'Rename', validate: (v) => { try { vfs.renameNode(getState().fs, id, v); return null; } catch (e) { return (e as Error).message; } } });
  if (name) attempt('Can’t rename', () => renameItem(id, name));
}
export function moveItems(ids: string[], targetId: string): void {
  let fs = getState().fs;
  for (const id of ids) fs = vfs.moveNode(fs, id, targetId);
  commit(fs);
  announce(`${plural(ids.length, 'item')} moved to ${fs[targetId].name}`);
}

/* clipboard */
export const copyItems = (ids: string[]) => { if (ids.length) { setState({ clipboard: { mode: 'copy', ids } }); announce(`${plural(ids.length, 'item')} copied`); } };
export const cutItems = (ids: string[]) => {
  const ok = ids.filter((id) => !getState().fs[id]?.system);
  if (ok.length) { setState({ clipboard: { mode: 'cut', ids: ok } }); announce(`${plural(ok.length, 'item')} ready to move`); }
};
export function pasteItems(targetId: string): void {
  const { clipboard } = getState();
  if (!clipboard) return;
  attempt('Can’t paste here', () => {
    const ids = clipboard.ids.filter((id) => getState().fs[id] && !vfs.isTrashed(getState().fs, id));
    if (!ids.length) throw new vfs.FsError('The copied items no longer exist.');
    if (clipboard.mode === 'cut') { moveItems(ids, targetId); setState({ clipboard: null }); return; }
    let fs = getState().fs;
    for (const id of ids) fs = vfs.copyNode(fs, id, targetId).fs;
    commit(fs);
    announce(`${plural(ids.length, 'item')} pasted`);
  });
}

/* recycle bin */
export function trashItems(ids: string[]): void {
  attempt('Can’t delete', () => {
    let fs = getState().fs;
    for (const id of ids) fs = vfs.trashNode(fs, id);
    const names = ids.map((id) => getState().fs[id].name);
    commit(fs);
    showNotification({ title: 'Moved to Recycle Bin', body: names.length === 1 ? names[0] : `${names.length} items`, source: 'explorer', action: { label: 'Undo', command: `restore:${ids.join(',')}` } });
  });
}
export function restoreItems(ids: string[]): void {
  let fs = getState().fs;
  let count = 0;
  for (const id of ids) if (fs[id]?.trashed) { fs = vfs.restoreNode(fs, id).fs; count++; }
  if (!count) return;
  commit(fs);
  announce(`${plural(count, 'item')} restored`);
}
export async function purgeItems(ids: string[], opts: { all?: boolean } = {}): Promise<boolean> {
  const { fs } = getState();
  const items = ids.map((id) => fs[id]).filter(Boolean);
  if (!items.length) return false;
  const ok = await confirmDialog({
    title: opts.all ? 'Empty the Recycle Bin?' : items.length === 1 ? `Delete “${items[0].name}” permanently?` : `Delete ${items.length} items permanently?`,
    body: `${opts.all ? `${plural(items.length, 'item')} will be removed` : 'This removes it'} from the simulated disk and can’t be undone. Your real files aren’t affected.`,
    confirmLabel: opts.all ? 'Empty Recycle Bin' : 'Delete permanently', danger: true,
  });
  if (!ok) return false;
  attempt('Can’t delete', () => {
    let next = getState().fs;
    for (const { id } of items) if (next[id]) next = vfs.purgeNode(next, id);
    const kept = new Set(Object.values(next).map((n) => n.ref));
    void deleteBlobs(Object.values(getState().fs).flatMap((n) => (n.ref && !next[n.id] && !kept.has(n.ref) ? [n.ref] : [])));
    commit(next);
    announce('Permanently deleted');
  });
  return true;
}
export const emptyRecycleBin = () => purgeItems(vfs.trashedItems(getState().fs).map((n) => n.id), { all: true });

/** Opens a node in the app that understands it. */
export function openNode(id: string, opts: { newWindow?: boolean } = {}): void {
  const { fs } = getState();
  const n = fs[id];
  if (!n) { void alertDialog('File not found', 'This item was moved or deleted.'); return; }
  if (vfs.isTrashed(fs, id)) { void alertDialog('This item is in the Recycle Bin', 'Restore it first, then open it.'); return; }
  switch (vfs.fileType(n)) {
    case 'folder': case 'drive': openApp('explorer', { folderId: id }, opts); return;
    case 'text': addRecent('file', id); openApp('notes', { fileId: id }); return;
    case 'image': addRecent('file', id); openApp('photos', { fileId: id }); return;
    case 'audio': addRecent('file', id); openApp('media', { fileId: id }); return;
    default: void alertDialog('No app can open this file', `“${n.name}” is a ${vfs.typeLabel(n)}. This desktop opens text, pictures and audio.`);
  }
}

/** Copies files the user picked into browser storage and links them into the virtual disk. */
export async function importFiles(files: File[], parentId: string, accept: vfs.FileType): Promise<FsNode[]> {
  const out: FsNode[] = [];
  const rejected: string[] = [];
  let volatile = false;
  for (const f of files) {
    const type = vfs.fileType({ kind: 'file', name: f.name });
    if (type !== accept || f.size > 60 * 1024 * 1024) { rejected.push(f.name); continue; }
    try {
      const safe = f.name.replace(/[\\/:*?"<>|]/g, '_');
      if (f.name.toLowerCase().endsWith('.svg')) out.push(createFile(parentId, { name: safe, content: await f.text() }, true));
      else { const { ref, persisted } = await saveBlob(f); volatile ||= !persisted; out.push(createFile(parentId, { name: safe, ref, size: f.size }, true)); }
    } catch { rejected.push(f.name); }
  }
  if (out.length) showNotification({ title: 'Import complete', body: `${plural(out.length, 'file')} copied into this browser’s storage.${volatile ? ' Storage is unavailable, so they will disappear on refresh.' : ''}`, source: accept === 'image' ? 'photos' : 'media' });
  if (rejected.length) void alertDialog('Some files weren’t imported', `${rejected.slice(0, 4).join(', ')}${rejected.length > 4 ? ` and ${rejected.length - 4} more` : ''}. Choose ${accept === 'image' ? 'PNG, JPG, WebP, GIF or SVG pictures' : 'MP3, WAV, OGG or M4A audio'} under 60 MB.`);
  return out;
}
/** Points a file at new binary data and discards the old blob when nothing else uses it. */
export function replaceAsset(id: string, ref: string, size: number): void {
  const old = getState().fs[id]?.ref;
  commit(vfs.writeFile(getState().fs, id, { ref, size }));
  if (old && !Object.values(getState().fs).some((n) => n.ref === old)) void deleteBlobs([old]);
}
