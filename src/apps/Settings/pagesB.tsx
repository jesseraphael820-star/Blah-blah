import { CheckCircle2, ChevronDown, Clock, Contrast, Database, Focus, Globe2, History, Info, Keyboard, MessageSquare, Pin, PinOff, RefreshCw, RotateCcw, ScanText, Search, ShieldCheck, Type, UserRound, Wind } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as act from '@/app/actions';
import { ALL_APPS } from '@/app/appMeta';
import { useLocale, useTimeFormat } from '@/app/hooks';
import { SHORTCUTS } from '@/app/shortcuts';
import { createPersistent, setState, useSystem } from '@/app/systemStore';
import type { AppId } from '@/app/systemTypes';
import { AppIcon, LogoMark } from '@/components/icons/AppIcons';
import { Avatar } from '@/components/ui/Avatar';
import { Button, SearchField, Segmented, Select } from '@/components/ui';
import { formatBytes, formatDateTime, plural } from '@/services/format';
import { STORAGE_KEY } from '@/services/persistence';
import { ACCENTS } from '@/services/themes';
import { wallpaperThumb } from '@/services/wallpapers';
import { Group, Row } from './controls';
import { resetDesktop, SettingToggle } from './pagesA';

/** Data an app owns, and how to put it back to defaults. */
const RESETS: Partial<Record<AppId, { what: string; run: () => void }>> = {
  notes: { what: 'All notes are replaced by the two samples.', run: () => setState({ notes: createPersistent().notes }) }, calendar: { what: 'All events are replaced by the samples.', run: () => setState({ events: createPersistent().events }) },
  clock: { what: 'World clocks, timer and stopwatch go back to defaults.', run: () => { const d = createPersistent(); setState({ worldClocks: d.worldClocks, timers: d.timers, stopwatch: d.stopwatch }); } }, browser: { what: 'Bookmarks and history go back to defaults.', run: () => setState({ browser: createPersistent().browser }) },
  photos: { what: 'Favorites are cleared. Pictures are kept.', run: () => setState({ favorites: [] }) }, assistant: { what: 'The conversation is cleared.', run: () => setState({ assistant: [] }) },
};
export function AppsPage({ focusApp }: { focusApp?: string }) {
  const [q, setQ] = useState(''), [open, setOpen] = useState<string | null>(focusApp ?? null), pinned = useSystem((s) => s.pinned), windows = useSystem((s) => s.windows);
  useEffect(() => { if (focusApp) { setOpen(focusApp); setQ(''); requestAnimationFrame(() => document.querySelector(`[data-setapp="${focusApp}"]`)?.scrollIntoView({ block: 'center' })); } }, [focusApp]);
  const list = ALL_APPS.filter((a) => a.name.toLowerCase().includes(q.trim().toLowerCase()));
  return <><div data-anchor="installed"><SearchField value={q} onChange={setQ} placeholder="Search installed apps" /></div><p className="set-note">{plural(list.length, 'app')}. All of them are part of the desktop, so none can be uninstalled.</p>
    <div className="set-card">{list.map((a) => { const on = open === a.id, pin = pinned.includes(a.id), r = RESETS[a.id], n = windows.filter((w) => w.appId === a.id && !w.closing).length; return <div key={a.id} data-setapp={a.id} className="set-app"><button type="button" className="set-row" aria-expanded={on} onClick={() => setOpen(on ? null : a.id)}><AppIcon id={a.id} size={32} /><span className="grow"><strong>{a.name}</strong><small>{a.description}</small></span><ChevronDown size={16} style={{ transform: on ? 'rotate(180deg)' : undefined }} /></button>
      {on && <div className="set-app-body"><dl className="props">{[['Category', a.category], ['Version', '13.0 concept'], ['Windows', a.surface === 'panel' ? 'Opens as a panel' : a.supportsMultipleInstances ? 'Several at once' : 'One at a time'], ['Open now', String(n)]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><div className="row" style={{ flexWrap: 'wrap' }}><Button variant="primary" onClick={() => act.openApp(a.id)}>Open</Button><Button onClick={() => act.togglePin(a.id)}>{pin ? <PinOff size={14} /> : <Pin size={14} />}{pin ? 'Unpin from taskbar' : 'Pin to taskbar'}</Button>{r && <Button onClick={async () => { if (await act.confirmDialog({ title: `Reset ${a.name}?`, body: r.what, confirmLabel: 'Reset app', danger: true })) { r.run(); act.announce(`${a.name} reset`); } }}><RotateCcw size={14} />Reset</Button>}</div></div>}</div>; })}{!list.length && <Row title="No apps match" />}</div></>;
}
export function AccountsPage() {
  const s = useSystem((x) => x.settings), [name, setName] = useState(s.userName);
  return <><div className="set-hero"><Avatar size={76} /><div><h3>{s.userName}</h3><p>Local profile, stored in this browser. There’s no account and no password.</p></div></div>
    <Group title="Your profile"><Row anchor="profile" icon={<UserRound size={18} />} title="Name" detail="Shown in Start and on the lock screen"><form className="row" onSubmit={(e) => { e.preventDefault(); act.updateSettings({ userName: name.trim() || 'User' }); if (!name.trim()) setName('User'); act.announce('Name saved'); }}><input className="field" aria-label="Name" maxLength={32} value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit" variant="primary" disabled={name.trim() === s.userName}>Save</Button></form></Row>
      <Row stack title="Avatar color"><div className="accents" role="radiogroup" aria-label="Avatar color">{ACCENTS.map((a) => <button key={a.value} type="button" role="radio" aria-checked={s.avatar === a.value} aria-label={a.name} style={{ background: a.value }} onClick={() => act.updateSettings({ avatar: a.value })} />)}</div></Row></Group>
    <Group title="Session"><Row title="Lock the desktop"><Button onClick={act.lock}>Lock now</Button></Row><Row title="First-time setup" detail="Walk through the look and feel again"><Button onClick={act.startSetup}>Run setup</Button></Row></Group></>;
}
const LOCALES = [['default', 'Browser default'], ['en-US', 'English (United States)'], ['en-GB', 'English (United Kingdom)'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español'], ['pt-BR', 'Português (Brasil)'], ['ja-JP', '日本語']];
export function TimePage() {
  const s = useSystem((x) => x.settings), time = useTimeFormat(), locale = useLocale(), now = new Date();
  return <><div className="set-hero"><div><h3 className="num" style={{ fontSize: 'var(--fs-3xl)' }}>{time(now, { seconds: s.clockSeconds })}</h3><p>{now.toLocaleDateString(locale, { dateStyle: 'full' })}. Time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ')}, from your browser.</p></div></div>
    <Group title="Clock"><Row anchor="clock" icon={<Clock size={18} />} title="Clock format"><Segmented label="Clock format" value={s.hour12 ? '12' : '24'} onChange={(v) => act.updateSettings({ hour12: v === '12' })} options={[{ value: '24', label: '24-hour' }, { value: '12', label: '12-hour' }]} /></Row><Row title="Show seconds in the taskbar"><SettingToggle k="clockSeconds" label="Show seconds in the taskbar" /></Row></Group>
    <Group title="Region"><Row anchor="region" icon={<Globe2 size={18} />} title="Regional format" detail="Dates and times only. The interface is in English"><Select label="Regional format" value={s.locale} onChange={(v) => act.updateSettings({ locale: v })} options={LOCALES.map(([value, label]) => ({ value, label }))} /></Row><Row title="First day of the week"><Segmented label="First day of the week" value={String(s.weekStart)} onChange={(v) => act.updateSettings({ weekStart: v === '0' ? 0 : 1 })} options={[{ value: '1', label: 'Monday' }, { value: '0', label: 'Sunday' }]} /></Row></Group></>;
}
export function AccessibilityPage() {
  const s = useSystem((x) => x.settings);
  return <>
    <Group title="Vision"><Row anchor="textsize" icon={<Type size={18} />} title="Text size" detail="Affects every app"><Segmented label="Text size" value={String(s.textScale)} onChange={(v) => act.updateSettings({ textScale: Number(v) })} options={[{ value: '1', label: '100%' }, { value: '1.12', label: '112%' }, { value: '1.25', label: '125%' }, { value: '1.4', label: '140%' }]} /></Row><Row anchor="contrast" icon={<Contrast size={18} />} title="High contrast" detail="Solid surfaces, strong borders"><SettingToggle k="highContrast" label="High contrast" /></Row><Row icon={<ScanText size={18} />} title="Reduce transparency"><SettingToggle k="transparency" invert label="Reduce transparency" /></Row><Row anchor="focusring" icon={<Focus size={18} />} title="Stronger focus indicators" detail="A thicker outline around whatever the keyboard is on"><SettingToggle k="strongFocus" label="Stronger focus indicators" /></Row></Group>
    <Group title="Motion"><Row anchor="reducedmotion" icon={<Wind size={18} />} title="Reduce motion" detail="Your device’s own preference is always respected too"><SettingToggle k="motion" invert label="Reduce motion" /></Row></Group>
    <section className="set-group" data-anchor="shortcuts"><h3><Keyboard size={15} /> Keyboard shortcuts</h3><div className="set-card">{SHORTCUTS.map((k) => <Row key={k.keys} title={k.action} detail={k.note}><span className="keys">{k.keys.split(' + ').map((x, i) => <span key={i}>{i > 0 && ' + '}<kbd className="kbd">{x}</kbd></span>)}</span></Row>)}</div></section></>;
}
export function PrivacyPage() {
  const [use, setUse] = useState<{ local: number; est: number | null }>({ local: 0, est: null }), recents = useSystem((s) => s.recents.length), searches = useSystem((s) => s.searches.length), msgs = useSystem((s) => s.assistant.length);
  useEffect(() => { let n = 0; try { n = (localStorage.getItem(STORAGE_KEY) ?? '').length; } catch { /* blocked */ } setUse({ local: n, est: null }); void navigator.storage?.estimate?.().then((e) => setUse({ local: n, est: e.usage ?? null })).catch(() => undefined); }, []);
  return <><div className="set-hero"><ShieldCheck size={44} strokeWidth={1.4} color="var(--success)" /><div><h3>Everything stays in this browser</h3><p>No accounts, no analytics, no servers. This desktop never asks for passwords and can’t read your files unless you pick one yourself.</p></div></div>
    <Group title="Activity"><Row anchor="activity" icon={<History size={18} />} title="Remember recent apps and files" detail={plural(recents, 'item')}><Button variant="ghost" disabled={!recents} onClick={act.clearRecents}>Clear</Button><SettingToggle k="keepRecents" label="Remember recent apps and files" /></Row><Row icon={<Search size={18} />} title="Remember searches" detail={plural(searches, 'search', 'searches')}><Button variant="ghost" disabled={!searches} onClick={act.clearSearches}>Clear</Button><SettingToggle k="keepSearches" label="Remember searches" /></Row><Row icon={<MessageSquare size={18} />} title="Keep assistant conversations after a refresh" detail={plural(msgs, 'message')}><Button variant="ghost" disabled={!msgs} onClick={() => setState({ assistant: [] })}>Clear</Button><SettingToggle k="keepAssistantHistory" label="Keep assistant conversations" /></Row></Group>
    <Group title="Storage"><Row anchor="storage" icon={<Database size={18} />} title="Browser storage in use" detail={`${formatBytes(use.local)} of settings, notes and files${use.est !== null && use.est > use.local ? `; about ${formatBytes(use.est)} for this site in total` : ''}`} /><Row title="Erase everything"><Button variant="danger" onClick={() => void resetDesktop()}>Reset this desktop</Button></Row></Group></>;
}
export function UpdatePage() {
  const u = useSystem((s) => s.update), txt = { idle: ['Check for something new', 'Updates here are fictional and only change the build number.'], checking: ['Checking', 'Looking at a list that was here all along.'], available: [act.UPDATE_NAME, 'A pretend update. It downloads nothing and installs nothing.'], installing: ['Installing (simulated)', `${Math.round(u.progress)}% complete`], restart: ['Restart to finish', 'Restarts this simulation, not your computer.'], current: ['You’re up to date', 'There are no more concept updates.'] }[u.status];
  return <><div className="set-hero" data-anchor="update"><span className="upd-ic" data-s={u.status}>{u.status === 'current' ? <CheckCircle2 size={40} strokeWidth={1.5} /> : <RefreshCw size={38} strokeWidth={1.5} />}</span><div className="grow"><h3 aria-live="polite">{txt[0]}</h3><p>{txt[1]}</p>{u.status === 'installing' && <div className="bar" role="progressbar" aria-valuenow={Math.round(u.progress)} aria-label="Simulated install progress"><i style={{ width: `${u.progress}%` }} /></div>}<small className="muted">{u.lastChecked ? `Last checked ${formatDateTime(u.lastChecked)}` : 'Not checked yet'}. Build {u.build}</small></div>
      {u.status === 'available' ? <Button variant="primary" onClick={act.installUpdate}>Install</Button> : u.status === 'restart' ? <Button variant="primary" onClick={act.restart}>Restart now</Button> : <Button variant="primary" disabled={u.status === 'checking' || u.status === 'installing'} onClick={act.checkForUpdates}>Check for updates</Button>}</div>
    {u.status === 'available' && <Group title="What’s in it"><Row title="A higher build number" /><Row title="A satisfying progress bar" /><Row title="An entry in the list below" /></Group>}
    <Group title="Update history">{u.history.map((h, i) => <Row key={i} title={h.name} detail={`${formatDateTime(h.date)}. Build ${h.build}`}><span className="tag"><CheckCircle2 size={13} />Installed</span></Row>)}</Group></>;
}
function browserName(): string { const ua = navigator.userAgent, m = /(Edg|OPR|Firefox|Chrome|Version)\/([\d]+)/.exec(ua.includes('Edg/') ? ua.slice(ua.indexOf('Edg/')) : ua.includes('OPR/') ? ua.slice(ua.indexOf('OPR/')) : ua); return m ? `${{ Edg: 'Microsoft Edge', OPR: 'Opera', Firefox: 'Firefox', Chrome: 'Chromium-based', Version: 'Safari' }[m[1]]} ${m[2]}` : 'Unknown'; }
export function AboutPage() {
  const build = useSystem((s) => s.update.build), view = useSystem((s) => s.view);
  const list = (rows: [string, string][]) => rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="selectable">{v}</dd></div>);
  return <><div className="about-hero" data-anchor="about" style={{ '--about-art': `url("${wallpaperThumb('aurora-glass')}")` } as React.CSSProperties}><LogoMark size={72} /><div><h3>Windows 13</h3><p>Aether Desktop Edition</p></div></div>
    <p className="set-note strong"><Info size={16} />Unofficial design concept. Not affiliated with, endorsed by or distributed by Microsoft. Windows is a trademark of Microsoft Corporation.</p>
    <Group title="Concept"><dl className="props pad">{list([['Edition', 'Windows 13 Aether Desktop Edition'], ['Version', build.startsWith('131') ? '13.1 (concept)' : '13.0 (concept)'], ['Build', build], ['Design language', 'Aether 1.0']])}</dl></Group>
    <Group title="Device (simulated)"><dl className="props pad">{list([['Device name', 'AETHER-13'], ['Processor', 'Aether A1, 12 imaginary cores'], ['Memory', '16 GB, fictional'], ['Storage', '512 GB virtual disk']])}</dl></Group>
    <Group title="Your browser (real)"><dl className="props pad">{list([['Browser', browserName()], ['Page size', `${innerWidth} × ${innerHeight} at ${devicePixelRatio}x`], ['Desktop size', `${view.w} × ${view.h}`], ['Language', navigator.language]])}</dl></Group>
    <p className="set-note">This is a web page that behaves like an operating system. It can’t install software, control hardware or run programs on your computer.</p></>;
}
