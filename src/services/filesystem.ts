import type { FsMap, FsNode } from '@/app/systemTypes';
import { uid } from './ids';

/**
 * Pure operations on the virtual filesystem. The tree is a flat id → node map; every
 * mutation returns a new map so it can live in the store. Nothing here touches real files.
 */
export class FsError extends Error {}

export const ROOT = 'c';
export const HOME = 'user';
export const DESKTOP = 'desktop';
export const DOCUMENTS = 'documents';
export const PICTURES = 'pictures';
export const DOWNLOADS = 'downloads';
export const MUSIC = 'music';

const byteSize = (s: string) => new TextEncoder().encode(s).length;
export const isContainer = (n?: FsNode) => !!n && n.kind !== 'file';
export const extOf = (name: string) => { const i = name.lastIndexOf('.'); return i > 0 ? name.slice(i + 1).toLowerCase() : ''; };

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
export function validateName(raw: string): string {
  const name = raw.trim();
  if (!name) throw new FsError('Enter a name.');
  if (name.length > 120) throw new FsError('That name is too long (120 characters at most).');
  if (/[\\/:*?"<>|]/.test(name)) throw new FsError('Names can’t contain \\ / : * ? " < > |');
  if (name === '.' || name === '..' || name.endsWith('.')) throw new FsError('Names can’t end with a period.');
  if (RESERVED.test(name)) throw new FsError(`“${name}” is a reserved name.`);
  return name;
}

export const childrenOf = (fs: FsMap, parentId: string): FsNode[] =>
  Object.values(fs).filter((n) => n.parentId === parentId && !n.trashed);
export const trashedItems = (fs: FsMap): FsNode[] => Object.values(fs).filter((n) => n.trashed);

export function need(fs: FsMap, id: string): FsNode {
  const n = fs[id];
  if (!n) throw new FsError('That item no longer exists.');
  return n;
}

export function pathOf(fs: FsMap, id: string): string {
  const parts: string[] = [];
  let n: FsNode | undefined = fs[id];
  while (n) { parts.unshift(n.kind === 'drive' ? 'C:' : n.name); n = n.parentId ? fs[n.parentId] : undefined; }
  return parts.length === 1 ? 'C:\\' : parts.join('\\');
}

export function ancestors(fs: FsMap, id: string): FsNode[] {
  const out: FsNode[] = [];
  let n: FsNode | undefined = fs[id];
  while (n) { out.unshift(n); n = n.parentId ? fs[n.parentId] : undefined; }
  return out;
}
/** True when the node, or any folder above it, is in the Recycle Bin. */
export const isTrashed = (fs: FsMap, id: string) => ancestors(fs, id).some((n) => n.trashed);

export const findChild = (fs: FsMap, parentId: string, name: string) =>
  childrenOf(fs, parentId).find((n) => n.name.toLowerCase() === name.toLowerCase());

/** Resolves absolute or relative paths, accepting both slash styles, `..` and `~`. */
export function resolvePath(fs: FsMap, cwd: string, path: string): FsNode | null {
  const p = path.trim().replace(/^"(.*)"$/, '$1').replace(/\\/g, '/');
  let cur = cwd;
  let rest = p;
  if (/^c:/i.test(p)) { cur = ROOT; rest = p.slice(2); }
  else if (p.startsWith('~')) { cur = HOME; rest = p.slice(1); }
  else if (p.startsWith('/')) cur = ROOT;
  for (const seg of rest.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { cur = fs[cur]?.parentId ?? cur; continue; }
    const next = findChild(fs, cur, seg);
    if (!next) return null;
    cur = next.id;
  }
  return fs[cur] ?? null;
}

/** "Report.txt" → "Report (2).txt" when the name is taken in that folder. */
export function uniqueName(fs: FsMap, parentId: string, name: string, ignoreId?: string): string {
  const taken = new Set(childrenOf(fs, parentId).filter((n) => n.id !== ignoreId).map((n) => n.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  const ext = extOf(name);
  const stem = ext ? name.slice(0, -(ext.length + 1)) : name;
  for (let i = 2; ; i++) {
    const candidate = `${stem} (${i})${ext ? `.${ext}` : ''}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

const touch = (fs: FsMap, id: string | null, now: number): FsMap => (id && fs[id] ? { ...fs, [id]: { ...fs[id], modified: now } } : fs);

export function createNode(
  fs: FsMap, parentId: string,
  spec: { name: string; kind: 'folder' | 'file'; content?: string; ref?: string; size?: number },
  opts: { exact?: boolean; now?: number } = {},
): { fs: FsMap; node: FsNode } {
  const parent = need(fs, parentId);
  if (!isContainer(parent)) throw new FsError('Items can only be created inside a folder.');
  if (isTrashed(fs, parentId)) throw new FsError('That folder is in the Recycle Bin.');
  let name = validateName(spec.name);
  if (opts.exact && findChild(fs, parentId, name)) throw new FsError(`“${name}” already exists in this location.`);
  name = uniqueName(fs, parentId, name);
  const now = opts.now ?? Date.now();
  const node: FsNode = {
    id: uid('fs'), parentId, name, kind: spec.kind, created: now, modified: now,
    size: spec.size ?? (spec.content ? byteSize(spec.content) : 0),
    ...(spec.kind === 'file' && spec.content !== undefined ? { content: spec.content } : {}),
    ...(spec.ref ? { ref: spec.ref } : {}),
  };
  return { fs: touch({ ...fs, [node.id]: node }, parentId, now), node };
}

export function writeFile(fs: FsMap, id: string, patch: { content?: string; ref?: string; size?: number }): FsMap {
  const n = need(fs, id);
  if (n.kind !== 'file') throw new FsError('Only files can be written to.');
  return { ...fs, [id]: { ...n, ...patch, size: patch.size ?? (patch.content !== undefined ? byteSize(patch.content) : n.size), modified: Date.now() } };
}

export function renameNode(fs: FsMap, id: string, raw: string): FsMap {
  const n = need(fs, id);
  if (n.system || n.kind === 'drive') throw new FsError(`“${n.name}” is a system item and can’t be renamed.`);
  const name = validateName(raw);
  const clash = n.parentId ? findChild(fs, n.parentId, name) : undefined;
  if (clash && clash.id !== id) throw new FsError(`“${name}” already exists in this location.`);
  return { ...fs, [id]: { ...n, name, modified: Date.now() } };
}

const isInside = (fs: FsMap, id: string, maybeAncestor: string) => ancestors(fs, id).some((a) => a.id === maybeAncestor);

export function moveNode(fs: FsMap, id: string, targetId: string): FsMap {
  const n = need(fs, id);
  const t = need(fs, targetId);
  if (n.system || n.kind === 'drive') throw new FsError(`“${n.name}” is a system item and can’t be moved.`);
  if (!isContainer(t)) throw new FsError('Choose a folder as the destination.');
  if (isInside(fs, targetId, id)) throw new FsError('A folder can’t be moved into itself.');
  if (n.parentId === targetId) return fs;
  return { ...fs, [id]: { ...n, parentId: targetId, name: uniqueName(fs, targetId, n.name) } };
}

export function copyNode(fs: FsMap, id: string, targetId: string): { fs: FsMap; node: FsNode } {
  const src = need(fs, id);
  if (src.kind === 'drive') throw new FsError('A drive can’t be copied.');
  if (!isContainer(need(fs, targetId))) throw new FsError('Choose a folder as the destination.');
  if (isInside(fs, targetId, id)) throw new FsError('A folder can’t be copied into itself.');
  const now = Date.now();
  const out: FsMap = { ...fs };
  const clone = (nodeId: string, parentId: string, name: string): FsNode => {
    const { system: _s, trashed: _t, ...rest } = fs[nodeId];
    const copy: FsNode = { ...rest, id: uid('fs'), parentId, name, created: now };
    out[copy.id] = copy;
    for (const c of childrenOf(fs, nodeId)) clone(c.id, copy.id, c.name);
    return copy;
  };
  const node = clone(id, targetId, uniqueName(fs, targetId, src.name));
  return { fs: out, node };
}

export function trashNode(fs: FsMap, id: string): FsMap {
  const n = need(fs, id);
  if (n.system || n.kind === 'drive') throw new FsError(`“${n.name}” is a system item and can’t be deleted.`);
  if (n.trashed || !n.parentId) return fs;
  return { ...fs, [id]: { ...n, trashed: { at: Date.now(), parentId: n.parentId, path: pathOf(fs, n.parentId) } } };
}

export function restoreNode(fs: FsMap, id: string): { fs: FsMap; restoredTo: string } {
  const n = need(fs, id);
  if (!n.trashed) return { fs, restoredTo: n.parentId ?? ROOT };
  // The original folder may itself be gone or in the bin: fall back to Documents.
  const home = n.trashed.parentId;
  const target = fs[home] && !isTrashed(fs, home) ? home : DOCUMENTS;
  const { trashed: _t, ...rest } = n;
  return { fs: { ...fs, [id]: { ...rest, parentId: target, name: uniqueName(fs, target, n.name) } }, restoredTo: target };
}

/** Permanently removes a node and its subtree. */
export function purgeNode(fs: FsMap, id: string): FsMap {
  const n = need(fs, id);
  if (n.system || n.kind === 'drive') throw new FsError(`“${n.name}” is a system item and can’t be deleted.`);
  const out = { ...fs };
  const drop = (x: string) => { delete out[x]; for (const c of Object.values(fs)) if (c.parentId === x) drop(c.id); };
  drop(id);
  return out;
}

export function sizeOf(fs: FsMap, id: string): number {
  const n = fs[id];
  if (!n) return 0;
  return n.kind === 'file' ? n.size : childrenOf(fs, id).reduce((s, c) => s + sizeOf(fs, c.id), 0);
}

const IMAGE = new Set(['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif', 'avif']);
const TEXT = new Set(['txt', 'md', 'log', 'json', 'csv', 'ini', 'css', 'js', 'ts', 'html', '']);
const AUDIO = new Set(['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac']);
export type FileType = 'folder' | 'drive' | 'image' | 'text' | 'audio' | 'other';
export function fileType(n: Pick<FsNode, 'kind' | 'name'>): FileType {
  if (n.kind !== 'file') return n.kind;
  const e = extOf(n.name);
  return IMAGE.has(e) ? 'image' : TEXT.has(e) ? 'text' : AUDIO.has(e) ? 'audio' : 'other';
}
export function typeLabel(n: Pick<FsNode, 'kind' | 'name'>): string {
  const e = extOf(n.name).toUpperCase();
  switch (fileType(n)) {
    case 'folder': return 'File folder';
    case 'drive': return 'Local disk';
    case 'image': return `${e} image`;
    case 'text': return e === 'TXT' || !e ? 'Text document' : `${e} document`;
    case 'audio': return `${e} audio`;
    default: return e ? `${e} file` : 'File';
  }
}

export type SortKey = 'name' | 'type' | 'size' | 'modified';
export function sortNodes(nodes: FsNode[], key: SortKey, dir: 1 | -1): FsNode[] {
  const cmp = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
  return [...nodes].sort((a, b) => {
    const fa = a.kind === 'file' ? 1 : 0, fb = b.kind === 'file' ? 1 : 0;
    if (fa !== fb) return fa - fb;
    let r = 0;
    if (key === 'type') r = cmp(typeLabel(a), typeLabel(b));
    else if (key === 'size') r = a.size - b.size;
    else if (key === 'modified') r = a.modified - b.modified;
    return (r || cmp(a.name, b.name)) * dir;
  });
}
