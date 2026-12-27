import { ALL_APPS, APP_META, isAppId } from '@/app/appMeta';
import { COMMANDS } from '@/app/commands';
import type { AppId, FsMap, FsNode, RecentItem } from '@/app/systemTypes';
import { isTrashed, pathOf } from './filesystem';
import { SETTINGS_INDEX, SETTINGS_PAGES, type SettingsPage } from './settingsIndex';

export type SearchHit =
  | { kind: 'app'; key: string; label: string; detail: string; score: number; appId: AppId }
  | { kind: 'setting'; key: string; label: string; detail: string; score: number; page: SettingsPage; anchor?: string }
  | { kind: 'file'; key: string; label: string; detail: string; score: number; node: FsNode }
  | { kind: 'action'; key: string; label: string; detail: string; score: number; run: () => void };
export interface SearchGroup { title: string; hits: SearchHit[] }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const squash = (s: string) => norm(s).replace(/[^a-z0-9]/g, '');

/** 0 = no match. Name matches beat keyword matches; prefixes beat substrings. */
export function score(query: string, name: string, keywords = ''): number {
  const q = norm(query).trim(), n = norm(name), k = norm(keywords);
  if (!q) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 90;
  if (n.split(/[\s\-&.]+/).some((w) => w.startsWith(q))) return 75;
  const sq = squash(q);
  if (sq.length > 1 && squash(n).startsWith(sq)) return 70;
  if (n.includes(q)) return 60;
  if (k.split(/[\s,]+/).some((w) => w.startsWith(q))) return 50;
  const words = q.split(/\s+/);
  if (words.length > 1 && words.every((w) => `${n} ${k}`.includes(w))) return 40;
  return 0;
}

export function search(query: string, ctx: { fs: FsMap; recents: RecentItem[] }): SearchGroup[] {
  if (!query.trim()) return [];
  const recent = new Set(ctx.recents.map((r) => r.ref));
  const rank = (h: SearchHit[], n: number) => h.filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, n);
  const boost = (s: number, ref: string) => (s && recent.has(ref) ? s + 5 : s);
  const apps = ALL_APPS.filter((a) => a.searchable).map((a): SearchHit => ({ kind: 'app', key: a.id, label: a.name, detail: a.description, score: boost(score(query, a.name, a.keywords.join(' ')), a.id), appId: a.id }));
  const settings = [
    ...SETTINGS_INDEX.map((s): SearchHit => ({ kind: 'setting', key: s.anchor, label: s.name, detail: SETTINGS_PAGES.find((p) => p.id === s.page)!.name, score: score(query, s.name, s.keywords), page: s.page, anchor: s.anchor })),
    ...SETTINGS_PAGES.map((p): SearchHit => ({ kind: 'setting', key: p.id, label: p.name, detail: 'Settings page', score: score(query, p.name) - 1, page: p.id })),
  ];
  const files = Object.values(ctx.fs).filter((n) => n.kind !== 'drive' && !isTrashed(ctx.fs, n.id))
    .map((n): SearchHit => ({ kind: 'file', key: n.id, label: n.name, detail: n.parentId ? pathOf(ctx.fs, n.parentId) : '', score: boost(score(query, n.name), n.id), node: n }));
  const actions = COMMANDS.map((c): SearchHit => ({ kind: 'action', key: c.id, label: c.label, detail: 'System action', score: score(query, c.label, c.keywords), run: c.run }));
  return [
    { title: 'Apps', hits: rank(apps, 5) }, { title: 'Settings', hits: rank(settings, 5) },
    { title: 'Files and folders', hits: rank(files, 7) }, { title: 'Actions', hits: rank(actions, 4) },
  ].filter((g) => g.hits.length).sort((a, b) => b.hits[0].score - a.hits[0].score);
}

export interface RecentView { key: string; label: string; detail: string; time: number; appId?: AppId; node?: FsNode }
/** Joins recents with live data, dropping anything deleted since. */
export function resolveRecents(recents: RecentItem[], fs: FsMap, kind?: RecentItem['kind']): RecentView[] {
  return recents.flatMap((r): RecentView[] => {
    if (kind && r.kind !== kind) return [];
    if (r.kind === 'app') return isAppId(r.ref) ? [{ key: r.id, label: APP_META[r.ref].name, detail: 'App', time: r.time, appId: r.ref }] : [];
    const n = fs[r.ref];
    return n && !isTrashed(fs, n.id) ? [{ key: r.id, label: n.name, detail: n.parentId ? fs[n.parentId].name : '', time: r.time, node: n }] : [];
  });
}
