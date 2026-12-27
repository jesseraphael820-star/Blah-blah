import { getState, setState } from '../systemStore';
import type { RecentItem } from '../systemTypes';
import { uid } from '@/services/ids';

export function addRecent(kind: RecentItem['kind'], ref: string): void {
  if (!getState().settings.keepRecents) return;
  setState((s) => ({ recents: [{ id: uid('r'), kind, ref, time: Date.now() }, ...s.recents.filter((r) => !(r.kind === kind && r.ref === ref))].slice(0, 24) }));
}
export const clearRecents = () => setState({ recents: [] });
export function addSearch(q: string): void {
  const t = q.trim();
  if (t.length < 2 || !getState().settings.keepSearches) return;
  setState((s) => ({ searches: [t, ...s.searches.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6) }));
}
export const clearSearches = () => setState({ searches: [] });
