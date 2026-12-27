import { useEffect, useState } from 'react';
import type { FsNode } from '@/app/systemTypes';
import { fileType } from './filesystem';
import { uid } from './ids';
import { wallpaperUrl } from './wallpapers';

/** Binary storage (imported images, drawings, audio) in IndexedDB with an in-memory fallback. */
const DB = 'aether-win13', STORE = 'blobs';
const memory = new Map<string, Blob>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  dbPromise ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbPromise;
}
const wrap = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

/** Stores a blob and returns its `idb:` reference. `persisted` is false if it will not survive a refresh. */
export async function saveBlob(blob: Blob): Promise<{ ref: string; persisted: boolean }> {
  const key = uid('blob');
  memory.set(key, blob);
  const db = await openDb();
  if (!db) return { ref: `idb:${key}`, persisted: false };
  try {
    await wrap(db.transaction(STORE, 'readwrite').objectStore(STORE).put(blob, key));
    return { ref: `idb:${key}`, persisted: true };
  } catch { return { ref: `idb:${key}`, persisted: false }; }
}
export async function readBlob(ref: string): Promise<Blob | null> {
  const key = ref.replace(/^idb:/, '');
  const hit = memory.get(key);
  if (hit) return hit;
  const db = await openDb();
  if (!db) return null;
  try {
    const b = (await wrap(db.transaction(STORE).objectStore(STORE).get(key))) as Blob | undefined;
    if (b) memory.set(key, b);
    return b ?? null;
  } catch { return null; }
}
export async function deleteBlobs(refs: string[]): Promise<void> {
  const keys = refs.filter((r) => r.startsWith('idb:')).map((r) => r.slice(4));
  for (const k of keys) { memory.delete(k); const u = urls.get(k); if (u) URL.revokeObjectURL(u); urls.delete(k); }
  const db = keys.length ? await openDb() : null;
  if (db) { const s = db.transaction(STORE, 'readwrite').objectStore(STORE); keys.forEach((k) => s.delete(k)); }
}
export async function clearBlobs(): Promise<void> {
  memory.clear();
  const db = await openDb();
  if (db) await wrap(db.transaction(STORE, 'readwrite').objectStore(STORE).clear()).catch(() => undefined);
}

const urls = new Map<string, string>();
export async function urlForRef(ref: string): Promise<string | null> {
  if (ref.startsWith('builtin:')) return wallpaperUrl(ref.slice(8));
  const key = ref.replace(/^idb:/, '');
  const cached = urls.get(key);
  if (cached) return cached;
  const blob = await readBlob(ref);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urls.set(key, url);
  return url;
}
/** SVG text is only ever displayed through <img>, where browsers disable scripts and external loads. */
export async function imageUrlFor(node: FsNode): Promise<string | null> {
  if (node.ref) return urlForRef(node.ref);
  if (node.content && fileType(node) === 'image') return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(node.content)}`;
  return null;
}
/** undefined while loading, null when the picture is missing. */
export function useImageUrl(node: FsNode | null | undefined): string | null | undefined {
  const [url, set] = useState<string | null | undefined>(undefined);
  const ref = node?.ref, content = node?.content;
  useEffect(() => {
    let live = true;
    set(undefined);
    if (!node) { set(null); return; }
    void imageUrlFor(node).then((u) => live && set(u));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node?.id, ref, content]);
  return url;
}
export const pickFiles = (accept: string, multiple = true) => new Promise<File[]>((resolve) => {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept, multiple });
  input.onchange = () => resolve([...(input.files ?? [])]);
  input.oncancel = () => resolve([]);
  input.click();
});
