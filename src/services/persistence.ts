import { createPersistent, PERSISTED_KEYS, type PersistentState, setState, useSystem } from '@/app/systemStore';
import { APP_META } from '@/app/appMeta';
import { DESKTOP, DOCUMENTS, HOME, PICTURES, ROOT } from './filesystem';
import { isHex, THEMES } from './themes';

export const STORAGE_KEY = 'aether.win13';
export const SCHEMA_VERSION = 2;
type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Migrations upgrade a payload from version N to N + 1. */
const migrations: Record<number, (d: Json) => Json> = {
  // v1 stored a single `timer`; v2 keeps the Clock timer and the focus widget apart.
  1: ({ timer: _timer, ...rest }) => rest,
};

/** Fills gaps with defaults and drops values whose type no longer matches. */
function mergeShape<T>(def: T, raw: unknown): T {
  if (Array.isArray(def)) return (Array.isArray(raw) ? raw : def) as T;
  if (isObj(def)) {
    if (!isObj(raw)) return def;
    const out: Json = { ...def };
    for (const k of Object.keys(def)) if (k in raw) out[k] = mergeShape((def as Json)[k], raw[k]);
    return out as T;
  }
  if (def === null) return (raw ?? null) as T;
  if (raw === null) return def;
  return (typeof raw === typeof def ? raw : def) as T;
}

export function sanitize(raw: Json): PersistentState {
  const def = createPersistent();
  const out = { ...def } as unknown as Json;
  for (const k of PERSISTED_KEYS) {
    if (!(k in raw)) continue;
    // Free-form maps keep unknown keys; everything else is merged against its default shape.
    out[k] = k === 'fs' || k === 'iconPositions' ? (isObj(raw[k]) ? raw[k] : def[k]) : mergeShape(def[k], raw[k]);
  }
  const s = out as unknown as PersistentState;
  const fsOk = [ROOT, HOME, DESKTOP, DOCUMENTS, PICTURES].every((id) => isObj(s.fs[id]))
    && Object.values(s.fs).every((n) => isObj(n) && typeof (n as unknown as Json).name === 'string' && typeof (n as unknown as Json).kind === 'string');
  if (!fsOk) s.fs = def.fs;
  if (!THEMES.some((t) => t.id === s.settings.theme)) s.settings.theme = def.settings.theme;
  if (!isHex(s.settings.accent)) s.settings.accent = def.settings.accent;
  if (!isHex(s.settings.avatar)) s.settings.avatar = def.settings.avatar;
  const network = (raw.device as Json | undefined)?.network;
  s.device.network = typeof network === 'string' || network === null ? network : def.device.network;
  if (!s.desktops.length || !s.desktops.every((d) => isObj(d) && typeof d.id === 'string')) s.desktops = def.desktops;
  if (!s.desktops.some((d) => d.id === s.activeDesktopId)) s.activeDesktopId = s.desktops[0].id;
  // A single malformed list entry must not take an app down, so entries missing required text are dropped.
  const rows = <T,>(list: T[], ...fields: string[]) => list.filter((x) => isObj(x) && fields.every((f) => typeof (x as Json)[f] === 'string'));
  const strings = (list: string[]) => list.filter((x) => typeof x === 'string');
  s.notes = rows(s.notes, 'id', 'title', 'body'); s.events = rows(s.events, 'id', 'title', 'date', 'color'); s.notifications = rows(s.notifications, 'id', 'title', 'body', 'source');
  s.recents = rows(s.recents, 'kind', 'ref'); s.assistant = rows(s.assistant, 'id', 'role', 'text'); s.device.bluetoothDevices = rows(s.device.bluetoothDevices, 'id', 'name', 'kind');
  const zone = (z: string) => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } };
  s.searches = strings(s.searches); s.worldClocks = strings(s.worldClocks).filter(zone); s.favorites = strings(s.favorites); s.browser.bookmarks = strings(s.browser.bookmarks); s.browser.history = rows(s.browser.history, 'url'); s.update.history = rows(s.update.history, 'name', 'build');
  const known = (id: unknown) => typeof id === 'string' && id in APP_META;
  s.pinned = s.pinned.filter(known);
  s.startPinned = s.startPinned.filter(known);
  s.windows = s.windows.filter((w) => isObj(w) && known(w.appId) && !w.closing && [w.x, w.y, w.width, w.height, w.zIndex].every(Number.isFinite) && isObj(w.params) && s.desktops.some((d) => d.id === w.desktopId));
  if (!s.settings.restoreWindows) s.windows = [];
  s.widgets = rows(s.widgets, 'id');
  s.widgets = [...s.widgets.filter((w) => def.widgets.some((d) => d.id === w.id)), ...def.widgets.filter((d) => !s.widgets.some((w) => w.id === d.id))];
  // An update caught mid-flight by a refresh goes back to a state the user can act on.
  if (s.update.status === 'checking') s.update.status = 'idle';
  if (s.update.status === 'installing') s.update = { ...s.update, status: 'available', progress: 0 };
  return s;
}

export type LoadResult = { state: PersistentState; issue: null | 'corrupt' | 'newer' };
export function parsePayload(text: string | null): LoadResult {
  if (!text) return { state: createPersistent(), issue: null };
  try {
    const payload: unknown = JSON.parse(text);
    if (!isObj(payload) || !isObj(payload.data) || typeof payload.version !== 'number') throw new Error('shape');
    if (payload.version > SCHEMA_VERSION) return { state: createPersistent(), issue: 'newer' };
    let data = payload.data;
    for (let v = payload.version; v < SCHEMA_VERSION; v++) data = migrations[v]?.(data) ?? data;
    return { state: sanitize(data), issue: null };
  } catch { return { state: createPersistent(), issue: 'corrupt' }; }
}

const pick = (s: PersistentState) => Object.fromEntries(PERSISTED_KEYS.map((k) => [k, s[k]]));

let timer = 0;
let paused = false;
export function flush(): void {
  window.clearTimeout(timer); timer = 0;
  if (paused) return;
  const s = useSystem.getState();
  const data = pick(s);
  if (!s.settings.keepAssistantHistory) data.assistant = [];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SCHEMA_VERSION, data }));
    if (!s.storageOk) setState({ storageOk: true });
  } catch { if (s.storageOk) setState({ storageOk: false }); }
}

/** Loads saved state into the store and starts autosaving. Returns any problem worth telling the user about. */
export function startPersistence(): { issue: LoadResult['issue']; stop: () => void } {
  let text: string | null = null;
  try { text = localStorage.getItem(STORAGE_KEY); } catch { setState({ storageOk: false }); }
  const { state, issue } = parsePayload(text);
  // Keep the unreadable payload aside instead of silently overwriting it.
  if (issue && text) try { localStorage.setItem(`${STORAGE_KEY}.backup`, text); } catch { /* storage full: nothing else to do */ }
  const top = state.windows.filter((w) => w.desktopId === state.activeDesktopId && !w.isMinimized).sort((a, b) => b.zIndex - a.zIndex)[0];
  setState({ ...state, activeWindowId: top?.id ?? null });
  const unsub = useSystem.subscribe((s, prev) => {
    if (!timer && PERSISTED_KEYS.some((k) => s[k] !== prev[k])) timer = window.setTimeout(flush, 300);
  });
  const onHide = () => { if (timer) flush(); };
  window.addEventListener('pagehide', onHide);
  document.addEventListener('visibilitychange', onHide);
  return { issue, stop: () => { unsub(); window.removeEventListener('pagehide', onHide); document.removeEventListener('visibilitychange', onHide); } };
}

export function eraseSaved(): void {
  paused = true;
  window.clearTimeout(timer); timer = 0;
  try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(`${STORAGE_KEY}.backup`); sessionStorage.clear(); } catch { /* unavailable */ }
}
