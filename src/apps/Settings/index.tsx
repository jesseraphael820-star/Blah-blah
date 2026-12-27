import { Accessibility, Bluetooth, Clock3, Info, LayoutGrid, Monitor, Paintbrush, PanelLeft, RefreshCw, ShieldCheck, UserRound, Wifi } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { setWindowTitle } from '@/app/actions';
import type { AppProps } from '@/app/registry';
import { useSystem } from '@/app/systemStore';
import { Avatar } from '@/components/ui/Avatar';
import { IconButton, SearchField } from '@/components/ui';
import { score } from '@/services/search';
import { SETTINGS_INDEX, SETTINGS_PAGES, type SettingsPage } from '@/services/settingsIndex';
import { DevicesPage, NetworkPage, PersonalizationPage, SystemPage } from './pagesA';
import { AboutPage, AccessibilityPage, AccountsPage, AppsPage, PrivacyPage, TimePage, UpdatePage } from './pagesB';

const ICONS: Record<SettingsPage, ReactNode> = { system: <Monitor size={18} />, devices: <Bluetooth size={18} />, network: <Wifi size={18} />, personalization: <Paintbrush size={18} />, apps: <LayoutGrid size={18} />, accounts: <UserRound size={18} />, time: <Clock3 size={18} />, accessibility: <Accessibility size={18} />, privacy: <ShieldCheck size={18} />, update: <RefreshCw size={18} />, about: <Info size={18} /> };
const isPage = (p?: string): p is SettingsPage => SETTINGS_PAGES.some((x) => x.id === p);

export default function Settings({ win }: AppProps) {
  const { page: asked, anchor, app, nonce } = win.params;
  const [target, setTarget] = useState<{ page: SettingsPage; anchor?: string; app?: string; n: string }>({ page: isPage(asked) ? asked : 'system', anchor, app, n: 'first' });
  const [q, setQ] = useState(''), [drawer, setDrawer] = useState(false), pane = useRef<HTMLDivElement>(null), name = useSystem((s) => s.settings.userName);
  useEffect(() => { if (isPage(asked)) setTarget({ page: asked, anchor, app, n: nonce ?? 'first' }); }, [asked, anchor, app, nonce]);
  const title = SETTINGS_PAGES.find((p) => p.id === target.page)!.name;
  useEffect(() => { setWindowTitle(win.id, `${title} - Settings`); }, [win.id, title]);
  useEffect(() => {
    if (!target.anchor) { pane.current?.scrollTo(0, 0); return; }
    const el = pane.current?.querySelector<HTMLElement>(`[data-anchor="${target.anchor}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center' }); el.dataset.flash = '';
    const t = setTimeout(() => delete el.dataset.flash, 1800);
    return () => { clearTimeout(t); delete el.dataset.flash; };
  }, [target]);
  const go = (page: SettingsPage, a?: string) => { setTarget({ page, anchor: a, n: String(Date.now()) }); setQ(''); setDrawer(false); };
  const hits = q.trim() ? SETTINGS_INDEX.map((s) => ({ s, n: score(q, s.name, s.keywords) })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 9) : null;
  return (
    <div className="app-split settings" data-drawer={drawer || undefined}>
      <aside className="sidebar">
        <button type="button" className="set-user" onClick={() => go('accounts')}><Avatar size={42} /><span className="grow"><strong className="truncate">{name}</strong><small>Local profile</small></span></button>
        <SearchField value={q} onChange={setQ} placeholder="Find a setting" onKeyDown={(e) => { if (e.key === 'Enter' && hits?.[0]) go(hits[0].s.page, hits[0].s.anchor); }} />
        <nav className="scroll" aria-label="Settings categories">
          {hits ? <>{hits.map(({ s }) => <button key={s.anchor} type="button" className="side-item" onClick={() => go(s.page, s.anchor)}>{ICONS[s.page]}<span className="grow"><span className="truncate" style={{ display: 'block' }}>{s.name}</span><small>{SETTINGS_PAGES.find((p) => p.id === s.page)!.name}</small></span></button>)}{!hits.length && <p className="muted hint">No settings match that.</p>}</>
            : SETTINGS_PAGES.map((p) => <button key={p.id} type="button" className={`side-item ${p.id === target.page ? 'is-selected' : ''}`} aria-current={p.id === target.page ? 'page' : undefined} onClick={() => go(p.id)}>{ICONS[p.id]}<span className="truncate">{p.name}</span></button>)}
        </nav>
      </aside>
      {drawer && <div className="drawer-scrim" onClick={() => setDrawer(false)} />}
      <div className="pane scroll" ref={pane}><div className="set-page" key={target.page}><h2><IconButton className="drawer-btn" label="Categories" onClick={() => setDrawer(true)}><PanelLeft size={18} /></IconButton>{title}</h2>
        {target.page === 'system' && <SystemPage />}{target.page === 'devices' && <DevicesPage />}{target.page === 'network' && <NetworkPage />}{target.page === 'personalization' && <PersonalizationPage />}{target.page === 'apps' && <AppsPage focusApp={target.app} />}{target.page === 'accounts' && <AccountsPage />}
        {target.page === 'time' && <TimePage />}{target.page === 'accessibility' && <AccessibilityPage />}{target.page === 'privacy' && <PrivacyPage />}{target.page === 'update' && <UpdatePage />}{target.page === 'about' && <AboutPage />}
      </div></div>
    </div>
  );
}
