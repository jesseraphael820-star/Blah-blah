import { ArrowLeft, ArrowRight, BookOpen, Clock3, ExternalLink, Globe, Home, LifeBuoy, Palette, Plus, RotateCw, Search, Sparkles, Star, X } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { setWindowTitle } from '@/app/actions';
import { runCommand } from '@/app/commands';
import type { AppProps } from '@/app/registry';
import { setState, useSystem } from '@/app/systemStore';
import { AppIcon } from '@/components/icons/AppIcons';
import { Button, Empty, IconButton } from '@/components/ui';
import { relativeTime } from '@/services/format';
import { uid } from '@/services/ids';
import { HISTORY_URL, HOME_URL, pageByUrl, PAGES, parseAddress, searchPages, titleFor } from '@/services/pages';

interface Tab { id: string; stack: string[]; at: number }
const newTab = (url = HOME_URL): Tab => ({ id: uid('tab'), stack: [url], at: 0 });
const SEARCH = 'aether://search?q=';
const ICON: Record<string, ReactNode> = { 'aether://welcome': <Sparkles size={18} />, 'aether://design': <BookOpen size={18} />, 'aether://help': <LifeBuoy size={18} />, 'aether://personalization': <Palette size={18} /> };
const openExternal = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

function rich(text: string, go: (u: string) => void): ReactNode[] {
  return text.split(/(\[[^\]]+\]\([^)]+\))/g).map((p, i) => { const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(p); if (!m) return p; return <button key={i} type="button" className="link" onClick={() => (m[2].startsWith('cmd:') ? runCommand(m[2].slice(4)) : go(m[2]))}>{m[1]}</button>; });
}
function Article({ body, go }: { body: string; go: (u: string) => void }) {
  const out: ReactNode[] = []; let list: ReactNode[] = [];
  const flush = (k: number) => { if (list.length) { out.push(<ul key={`l${k}`}>{list}</ul>); list = []; } };
  body.split('\n').forEach((l, i) => { if (l.startsWith('- ')) { list.push(<li key={i}>{rich(l.slice(2), go)}</li>); return; } flush(i); if (l.startsWith('## ')) out.push(<h2 key={i}>{l.slice(3)}</h2>); else if (l.startsWith('# ')) out.push(<h1 key={i}>{l.slice(2)}</h1>); else if (l.trim()) out.push(<p key={i}>{rich(l, go)}</p>); });
  flush(-1);
  return <article className="page selectable">{out}</article>;
}
function StartPage({ go }: { go: (u: string) => void }) {
  const history = useSystem((s) => s.browser.history), [q, setQ] = useState('');
  const recent = [...new Map(history.map((h) => [h.url, h])).values()].filter((h) => pageByUrl(h.url)).slice(0, 4);
  return <div className="br-start"><AppIcon id="browser" size={64} /><h1>Where to?</h1>
    <form className="search-field big" onSubmit={(e: FormEvent) => { e.preventDefault(); if (q.trim()) go(q); }}><Search size={18} aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the built-in guides or type an address" aria-label="Search or enter address" /></form>
    <div className="br-links">{PAGES.map((p) => <button key={p.url} type="button" onClick={() => go(p.url)}><span>{ICON[p.url]}</span><b>{p.title}</b><small>{p.summary}</small></button>)}</div>
    {recent.length > 0 && <section className="br-recent"><h3>Recently visited</h3>{recent.map((h) => <button key={h.url} type="button" className="result" onClick={() => go(h.url)}><span className="result-ic">{ICON[h.url]}</span><span className="grow">{titleFor(h.url)}</span><small>{relativeTime(h.time)}</small></button>)}</section>}</div>;
}
function View({ url, go }: { url: string; go: (u: string) => void }) {
  const history = useSystem((s) => s.browser.history);
  if (url === HOME_URL) return <StartPage go={go} />;
  if (url === HISTORY_URL) return <div className="page"><div className="head-row"><h1>History</h1>{history.length > 0 && <Button onClick={() => setState((s) => ({ browser: { ...s.browser, history: [] } }))}>Clear history</Button>}</div>{history.map((h, i) => <button key={i} type="button" className="result" onClick={() => go(h.url)}><span className="result-ic">{ICON[h.url] ?? <Globe size={18} />}</span><span className="grow truncate">{titleFor(h.url)}</span><small>{relativeTime(h.time)}</small></button>)}{!history.length && <p>Pages you visit are listed here.</p>}</div>;
  if (url.startsWith(SEARCH)) { const q = decodeURIComponent(url.slice(SEARCH.length)), hits = searchPages(q); return <div className="page"><h1>Results for “{q}”</h1><p className="muted">From the guides built into this desktop.</p>{hits.map(({ page, snippet }) => <button key={page.url} type="button" className="br-hit" onClick={() => go(page.url)}><b>{page.title}</b><small>{page.url}</small><span>{snippet}</span></button>)}{!hits.length && <p>The built-in guides don’t mention that.</p>}<Button onClick={() => openExternal(`https://duckduckgo.com/?q=${encodeURIComponent(q)}`)}><ExternalLink size={14} />Search the web in a real tab</Button></div>; }
  const page = pageByUrl(url);
  if (page) return <Article body={page.body} go={go} />;
  if (/^https?:/.test(url)) return <div className="br-ext"><Globe size={52} strokeWidth={1.2} /><h1>{titleFor(url)} opens in a real tab</h1><p>Most sites refuse to be embedded in another page, and this browser respects that. It only displays the guides built into the desktop.</p><p className="br-url selectable">{url}</p><Button variant="primary" onClick={() => openExternal(url)}><ExternalLink size={15} />Open in a new browser tab</Button></div>;
  return <Empty art="search" title="There’s no page at that address" action={<Button onClick={() => go(HOME_URL)}>Go to the start page</Button>}>{url} isn’t one of the built-in pages.</Empty>;
}
export default function Browser({ win }: AppProps) {
  const [tabs, setTabs] = useState<Tab[]>(() => [newTab(win.params.url || HOME_URL)]), [cur, setCur] = useState(tabs[0].id), [text, setText] = useState(''), [spin, setSpin] = useState(0);
  const bookmarks = useSystem((s) => s.browser.bookmarks), addr = useRef<HTMLInputElement>(null), view = useRef<HTMLDivElement>(null);
  const tab = tabs.find((t) => t.id === cur) ?? tabs[0], url = tab.stack[tab.at], marked = bookmarks.includes(url);
  const shown = url === HOME_URL ? '' : url.startsWith(SEARCH) ? decodeURIComponent(url.slice(SEARCH.length)) : url;
  useEffect(() => setText(shown), [shown, cur]);
  useEffect(() => { setWindowTitle(win.id, `${url.startsWith(SEARCH) ? 'Search' : titleFor(url)} - Browser`); view.current?.scrollTo(0, 0); }, [win.id, url, cur]);
  const patch = (f: (t: Tab) => Tab) => setTabs((ts) => ts.map((t) => (t.id === cur ? f(t) : t)));
  const go = (raw: string) => {
    if (!raw.trim()) return;
    const a = parseAddress(raw), to = raw.startsWith(SEARCH) ? raw : a.kind === 'search' ? SEARCH + encodeURIComponent(a.query) : a.url;
    if (to !== url) patch((t) => ({ ...t, stack: [...t.stack.slice(0, t.at + 1), to], at: t.at + 1 }));
    if (to !== HOME_URL && to !== HISTORY_URL && !to.startsWith(SEARCH)) setState((s) => ({ browser: { ...s.browser, history: [{ url: to, time: Date.now() }, ...s.browser.history].slice(0, 60) } }));
  };
  const add = () => { const t = newTab(); setTabs((ts) => [...ts, t]); setCur(t.id); requestAnimationFrame(() => addr.current?.focus()); };
  const close = (id: string) => { const i = tabs.findIndex((t) => t.id === id), rest = tabs.filter((t) => t.id !== id); if (!rest.length) { const t = newTab(); setTabs([t]); setCur(t.id); return; } setTabs(rest); if (id === cur) setCur((rest[i] ?? rest[i - 1]).id); };
  const mark = () => setState((s) => ({ browser: { ...s.browser, bookmarks: marked ? s.browser.bookmarks.filter((b) => b !== url) : [...s.browser.bookmarks, url] } }));
  const onKey = (e: KeyboardEvent) => { if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); patch((t) => ({ ...t, at: Math.max(0, t.at - 1) })); } if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); patch((t) => ({ ...t, at: Math.min(t.stack.length - 1, t.at + 1) })); } if ((e.ctrlKey || e.metaKey) && e.key === 'l') { e.preventDefault(); addr.current?.select(); } };
  const tabKeys = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d || e.altKey) return; e.preventDefault(); const n = tabs[(tabs.indexOf(tab) + d + tabs.length) % tabs.length]; setCur(n.id); requestAnimationFrame(() => document.getElementById(n.id)?.focus()); };
  return (
    <div className="browser" onKeyDown={onKey}>
      <div className="br-tabs"><div role="tablist" aria-label="Browser tabs" onKeyDown={tabKeys}>{tabs.map((t) => { const u = t.stack[t.at], n = u.startsWith(SEARCH) ? 'Search' : titleFor(u); return <div key={t.id} className="br-tab" data-on={t.id === cur || undefined}><button type="button" id={t.id} role="tab" aria-selected={t.id === cur} tabIndex={t.id === cur ? 0 : -1} onClick={() => setCur(t.id)} onAuxClick={(e) => { if (e.button === 1) close(t.id); }}>{ICON[u] ?? <Globe size={15} />}<span className="truncate">{n}</span></button><button type="button" className="icon-btn sm" aria-label={`Close tab ${n}`} onClick={() => close(t.id)}><X size={13} /></button></div>; })}</div><IconButton small label="New tab" onClick={add}><Plus size={16} /></IconButton></div>
      <div className="toolbar"><IconButton label="Back" disabled={!tab.at} onClick={() => patch((t) => ({ ...t, at: t.at - 1 }))}><ArrowLeft size={17} /></IconButton><IconButton label="Forward" disabled={tab.at >= tab.stack.length - 1} onClick={() => patch((t) => ({ ...t, at: t.at + 1 }))}><ArrowRight size={17} /></IconButton><IconButton label="Refresh" onClick={() => setSpin(spin + 1)}><RotateCw key={spin} size={15} className={spin ? 'once' : ''} /></IconButton><IconButton label="Start page" onClick={() => go(HOME_URL)}><Home size={16} /></IconButton>
        <form className="search-field br-addr" onSubmit={(e) => { e.preventDefault(); go(text); addr.current?.blur(); }}><Globe size={14} aria-hidden /><input ref={addr} data-autofocus value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} placeholder="Search guides or enter an address" aria-label="Address" spellCheck={false} /></form>
        <IconButton label={marked ? 'Remove bookmark' : 'Bookmark this page'} on={marked} disabled={url === HOME_URL} onClick={mark}><Star size={16} fill={marked ? 'currentColor' : 'none'} /></IconButton><IconButton label="History" onClick={() => go(HISTORY_URL)}><Clock3 size={16} /></IconButton></div>
      {bookmarks.length > 0 && <nav className="br-marks" aria-label="Bookmarks">{bookmarks.map((b) => <button key={b} type="button" onClick={() => go(b)}>{ICON[b] ?? <Globe size={14} />}<span className="truncate">{b.startsWith(SEARCH) ? `Search: ${decodeURIComponent(b.slice(SEARCH.length))}` : titleFor(b)}</span></button>)}</nav>}
      <div className="br-view scroll" ref={view} role="tabpanel" key={`${cur}${spin}`}><View url={url} go={go} /></div>
    </div>
  );
}
