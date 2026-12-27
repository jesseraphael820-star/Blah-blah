import { Settings2, Zap } from 'lucide-react';
import { type KeyboardEvent, useMemo, useState } from 'react';
import * as act from '@/app/actions';
import { useSystem } from '@/app/systemStore';
import { AppIcon } from '@/components/icons/AppIcons';
import { NodeIcon } from '@/components/icons/NodeIcon';
import { Empty } from '@/components/ui';
import { search, type SearchHit } from '@/services/search';

export function openHit(h: SearchHit, query?: string): void {
  if (query) act.addSearch(query);
  act.closePanel();
  if (h.kind === 'app') act.openApp(h.appId);
  else if (h.kind === 'setting') act.openApp('settings', { page: h.page, ...(h.anchor ? { anchor: h.anchor } : {}) });
  else if (h.kind === 'file') act.openNode(h.node.id);
  else h.run();
}
function Highlight({ text, query }: { text: string; query: string }) {
  const i = text.toLowerCase().indexOf(query.trim().toLowerCase());
  if (i < 0 || !query.trim()) return <>{text}</>;
  const n = query.trim().length;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + n)}</mark>{text.slice(i + n)}</>;
}
/** Keyboard-navigable results. The owner's text box keeps focus and forwards keys through `onKeyDown`. */
export function useSearch(query: string) {
  const fs = useSystem((s) => s.fs), recents = useSystem((s) => s.recents);
  const groups = useMemo(() => search(query, { fs, recents }), [query, fs, recents]);
  const flat = groups.flatMap((g) => g.hits);
  const [state, setState] = useState({ query, index: 0 });
  const index = state.query === query ? Math.min(state.index, flat.length - 1) : 0;
  const move = (i: number) => setState({ query, index: i });
  const onKeyDown = (e: KeyboardEvent) => {
    if (!query.trim() || !flat.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); move((index + 1) % flat.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move((index - 1 + flat.length) % flat.length); }
    else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); openHit(flat[index], query); }
  };
  const list = flat.length ? (
    <div className="results scroll" role="listbox" aria-label="Search results">
      {groups.map((g) => <section key={g.title} role="group" aria-label={g.title}><h3>{g.title}</h3>
        {g.hits.map((h) => { const i = flat.indexOf(h); return (
          <button key={`${h.kind}:${h.key}`} type="button" role="option" aria-selected={i === index} tabIndex={-1} className="result" ref={(el) => { if (i === index) el?.scrollIntoView({ block: 'nearest' }); }} onPointerMove={() => { if (i !== index) move(i); }} onClick={() => openHit(h, query)}>
            <span className="result-ic">{h.kind === 'app' ? <AppIcon id={h.appId} size={28} /> : h.kind === 'file' ? <NodeIcon node={h.node} size={28} /> : h.kind === 'setting' ? <Settings2 size={18} /> : <Zap size={18} />}</span>
            <span className="grow"><span className="truncate" style={{ display: 'block' }}><Highlight text={h.label} query={query} /></span><small className="truncate" style={{ display: 'block' }}>{h.detail}</small></span>
          </button>); })}
      </section>)}
    </div>
  ) : <Empty art="search" title={`No matches for “${query.trim()}”`}>Search covers apps, settings, virtual files and system actions. It doesn’t look at your computer or the web.</Empty>;
  return { list, onKeyDown };
}
