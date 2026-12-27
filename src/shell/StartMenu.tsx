import { ChevronLeft, ChevronRight, Lock, Power, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { type KeyboardEvent, useMemo, useState } from 'react';
import * as act from '@/app/actions';
import { ALL_APPS, APP_META } from '@/app/appMeta';
import { type MenuItem, useSystem } from '@/app/systemStore';
import type { AppId } from '@/app/systemTypes';
import { AppIcon } from '@/components/icons/AppIcons';
import { NodeIcon } from '@/components/icons/NodeIcon';
import { Button, IconButton, SearchField } from '@/components/ui';
import { Avatar } from '@/components/ui/Avatar';
import { relativeTime } from '@/services/format';
import { resolveRecents } from '@/services/search';
import { Panel } from './Panel';
import { useSearch } from './SearchResults';
import { appMenu } from './Taskbar';

export const powerMenu = (): MenuItem[] => [
  { label: 'Lock', icon: <Lock size={16} />, onSelect: act.lock }, { label: 'Restart simulation', icon: <RotateCcw size={16} />, onSelect: act.restart }, { label: 'Shut down simulation', icon: <Power size={16} />, onSelect: act.shutDown },
];
/** Arrow-key movement across a visual grid of buttons. */
function gridKeys(e: KeyboardEvent<HTMLElement>) {
  if (!e.key.startsWith('Arrow')) return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('button')], cur = document.activeElement as HTMLElement, i = items.indexOf(cur);
  if (i < 0) return;
  e.preventDefault();
  const per = items.filter((x) => x.offsetTop === items[0].offsetTop).length || 1;
  items[i + ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: per, ArrowUp: -per } as Record<string, number>)[e.key]]?.focus();
}
function AllApps() {
  const groups = useMemo(() => { const m = new Map<string, typeof ALL_APPS>(); for (const a of ALL_APPS) m.set(a.name[0], [...(m.get(a.name[0]) ?? []), a]); return [...m]; }, []);
  return <div className="all-apps scroll">{groups.map(([l, apps]) => <section key={l} aria-label={`Apps starting with ${l}`}><h3>{l}</h3>{apps.map((a) => <button key={a.id} type="button" className="result" onClick={() => act.openApp(a.id)} onContextMenu={(e) => act.openMenu(e, appMenu(a.id), a.name)}><span className="result-ic"><AppIcon id={a.id} size={28} /></span><span className="grow">{a.name}<small className="truncate" style={{ display: 'block' }}>{a.description}</small></span></button>)}</section>)}</div>;
}
function Body() {
  const [q, setQ] = useState(''), [all, setAll] = useState(false);
  const { list, onKeyDown } = useSearch(q);
  const pins = useSystem((s) => s.startPinned), recents = useSystem((s) => s.recents), fs = useSystem((s) => s.fs), name = useSystem((s) => s.settings.userName), keep = useSystem((s) => s.settings.keepRecents);
  const recent = resolveRecents(recents, fs).slice(0, 6);
  return <>
    <SearchField value={q} onChange={setQ} placeholder="Search apps, settings and files" autoFocus onKeyDown={onKeyDown} />
    <div className="start-body">
      {q.trim() ? list : all ? <>
        <div className="head-row"><h2>All apps</h2><Button variant="ghost" onClick={() => setAll(false)}><ChevronLeft size={15} />Back</Button></div><AllApps />
      </> : <div className="scroll start-home">
        <div className="head-row"><h2>Pinned</h2><Button variant="ghost" onClick={() => setAll(true)}>All apps<ChevronRight size={15} /></Button></div>
        <div className="start-grid" onKeyDown={gridKeys}>{pins.map((id: AppId) => <button key={id} type="button" className="tile" onClick={() => act.openApp(id)} onContextMenu={(e) => act.openMenu(e, appMenu(id), APP_META[id].name)}><AppIcon id={id} size={38} /><span className="truncate">{APP_META[id].name}</span></button>)}
          {!pins.length && <p className="muted hint">Right-click any app and choose Pin to Start.</p>}</div>
        <div className="head-row"><h2>Recent</h2>{recent.length > 0 && <Button variant="ghost" onClick={act.clearRecents}>Clear</Button>}</div>
        {recent.length ? <div className="recent-grid" onKeyDown={gridKeys}>{recent.map((r) => <button key={r.key} type="button" className="result" onClick={() => { act.closePanel(); if (r.appId) act.openApp(r.appId); else if (r.node) act.openNode(r.node.id); }}><span className="result-ic">{r.appId ? <AppIcon id={r.appId} size={28} /> : r.node && <NodeIcon node={r.node} size={28} />}</span><span className="grow"><span className="truncate" style={{ display: 'block' }}>{r.label}</span><small>{relativeTime(r.time)}</small></span></button>)}</div>
          : <p className="muted hint">{keep ? 'Apps and files you open will show up here.' : 'Activity history is off in Settings > Privacy.'}</p>}
      </div>}
    </div>
    <footer className="start-foot">
      <button type="button" className="profile" onClick={() => act.openApp('settings', { page: 'accounts' })}><Avatar size={30} /><span className="truncate">{name}</span></button>
      <IconButton label="Settings" onClick={() => act.openApp('settings')}><SlidersHorizontal size={17} /></IconButton>
      <IconButton label="Power" aria-haspopup="menu" onClick={(e) => act.openMenu(e.currentTarget, powerMenu(), 'Power')}><Power size={17} /></IconButton>
    </footer>
  </>;
}
export const StartMenu = () => <Panel id="start" label="Start" className="panel-start">{() => <Body />}</Panel>;
