import { Clock3, CornerDownLeft } from 'lucide-react';
import { useState } from 'react';
import * as act from '@/app/actions';
import { useSystem } from '@/app/systemStore';
import type { AppId } from '@/app/systemTypes';
import { APP_META } from '@/app/appMeta';
import { AppIcon } from '@/components/icons/AppIcons';
import { NodeIcon } from '@/components/icons/NodeIcon';
import { Button, SearchField } from '@/components/ui';
import { resolveRecents } from '@/services/search';
import { Panel } from './Panel';
import { useSearch } from './SearchResults';

const SUGGESTED: AppId[] = ['settings', 'explorer', 'notes', 'clock', 'photos'];
function Body() {
  const [q, setQ] = useState('');
  const { list, onKeyDown } = useSearch(q);
  const searches = useSystem((s) => s.searches), recents = useSystem((s) => s.recents), fs = useSystem((s) => s.fs);
  const files = resolveRecents(recents, fs, 'file').slice(0, 4);
  return <>
    <SearchField value={q} onChange={setQ} placeholder="Search apps, settings, files and actions" autoFocus onKeyDown={onKeyDown} />
    {q.trim() ? list : (
      <div className="search-home scroll">
        <h3>Suggested apps</h3>
        <div className="tile-row">{SUGGESTED.map((id) => <button key={id} type="button" className="tile" onClick={() => act.openApp(id)}><AppIcon id={id} size={36} /><span className="truncate">{APP_META[id].name}</span></button>)}</div>
        {searches.length > 0 && <><div className="head-row"><h3>Recent searches</h3><Button variant="ghost" onClick={act.clearSearches}>Clear</Button></div>
          {searches.map((s) => <button key={s} type="button" className="result" onClick={() => setQ(s)}><span className="result-ic"><Clock3 size={17} /></span><span className="grow truncate">{s}</span><CornerDownLeft size={14} className="muted" /></button>)}</>}
        {files.length > 0 && <><h3>Recent files</h3>{files.map((f) => f.node && <button key={f.key} type="button" className="result" onClick={() => { act.closePanel(); act.openNode(f.node!.id); }}><span className="result-ic"><NodeIcon node={f.node} size={28} /></span><span className="grow"><span className="truncate" style={{ display: 'block' }}>{f.label}</span><small>{f.detail}</small></span></button>)}</>}
        {!searches.length && !files.length && <p className="muted hint">Try “wifi”, “wallpaper”, “ideas” or “lock”.</p>}
      </div>
    )}
  </>;
}
export const SearchPanel = () => <Panel id="search" label="Search" className="panel-search">{() => <Body />}</Panel>;
