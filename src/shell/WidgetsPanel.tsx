import { ArrowDown, ArrowUp, CloudSun, EyeOff, Pause, Pencil, Play, Plus, RotateCcw } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import * as act from '@/app/actions';
import { useLocale, useNow, useTick, useTimeFormat } from '@/app/hooks';
import { setState, useSystem } from '@/app/systemStore';
import type { WidgetId } from '@/app/systemTypes';
import { NodeIcon } from '@/components/icons/NodeIcon';
import { Button, IconButton } from '@/components/ui';
import { formatDuration, plural } from '@/services/format';
import { resolveRecents } from '@/services/search';
import { WALLPAPERS, wallpaperThumb } from '@/services/wallpapers';
import { MiniCalendar } from './MiniCalendar';
import { Panel } from './Panel';

function ClockWidget() { const now = useNow('second'), locale = useLocale(), time = useTimeFormat(); return <div className="w-clock"><b className="num">{time(now)}</b><span>{now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</span><div className="bar" aria-hidden><i style={{ width: `${(now.getSeconds() / 59) * 100}%` }} /></div></div>; }
function StatusWidget() {
  const w = useSystem((s) => s.windows.filter((x) => !x.closing).length), d = useSystem((s) => s.device), files = useSystem((s) => Object.values(s.fs).filter((n) => n.kind === 'file' && !n.trashed).length), desks = useSystem((s) => s.desktops.length);
  const rows: [string, string][] = [['Network', act.isOnline(d) ? d.network! : 'Offline'], ['Open windows', String(w)], ['Desktops', String(desks)], ['Virtual files', String(files)], ['Focus mode', d.focusMode ? 'On' : 'Off']];
  return <><dl className="w-rows">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="truncate num">{v}</dd></div>)}</dl><Button onClick={() => act.openApp('taskmanager')}>Open Task Manager</Button></>;
}
function NoteWidget() { const note = useSystem((s) => s.quickNote); return <><textarea className="field" rows={4} aria-label="Quick note" placeholder="Jot something down" value={note} onChange={(e) => setState({ quickNote: e.target.value })} /><Button disabled={!note.trim()} onClick={() => { const t = note.trim(); const n = act.createNote({ title: t.split('\n')[0].slice(0, 48), body: t }); setState({ quickNote: '' }); act.showNotification({ title: 'Note saved', body: n.title, source: 'notes', action: { label: 'Open', command: `open:notes:noteId=${n.id}` } }); }}>Save to Notes</Button></>; }
function FilesWidget() { const recents = useSystem((s) => s.recents), fs = useSystem((s) => s.fs), l = resolveRecents(recents, fs, 'file').slice(0, 4); return l.length ? <>{l.map((f) => f.node && <button key={f.key} type="button" className="result" onClick={() => { act.closePanel(); act.openNode(f.node!.id); }}><span className="result-ic"><NodeIcon node={f.node} size={26} /></span><span className="grow truncate">{f.label}</span></button>)}</> : <p className="muted">Files you open will be listed here.</p>; }
function FocusWidget() {
  const t = useSystem((s) => s.timers.focus); useTick(!!t.endAt, 250);
  const left = act.timerRemaining(t);
  const start = () => { act.startTimer('focus'); act.setFocusMode(true); };
  return <div className="w-focus"><b className="num">{formatDuration(left)}</b><div className="bar" aria-hidden><i style={{ width: `${100 - (left / t.duration) * 100}%` }} /></div>
    <div className="row"><Button variant="primary" onClick={() => (t.endAt ? act.pauseTimer('focus') : start())}>{t.endAt ? <Pause size={14} /> : <Play size={14} />}{t.endAt ? 'Pause' : left < t.duration && left > 0 ? 'Resume' : 'Start focus'}</Button><IconButton label="Reset focus timer" onClick={() => { act.resetTimer('focus'); act.setFocusMode(false); }}><RotateCcw size={15} /></IconButton>
      {!t.endAt && [15, 25, 50].map((m) => <button key={m} type="button" className="chip" aria-pressed={t.duration === m * 60_000} onClick={() => act.setTimerDuration('focus', m * 60_000)}>{m} min</button>)}</div></div>;
}
function WallpaperWidget() { const cur = useSystem((s) => s.settings.wallpaper); return <div className="w-walls">{WALLPAPERS.map((w) => <button key={w.id} type="button" aria-label={w.name} aria-pressed={cur === w.id} data-tip={w.name} style={{ backgroundImage: `url("${wallpaperThumb(w.id)}")` }} onClick={() => act.setWallpaper(w.id, true)} />)}</div>; }
const WeatherWidget = () => <div className="w-weather"><CloudSun size={42} strokeWidth={1.4} /><div><b>18°</b><span>Partly cloudy</span></div><p className="muted">Demonstration data. This isn’t a real forecast.</p></div>;

const WIDGETS: Record<WidgetId, { title: string; body: () => ReactNode }> = {
  clock: { title: 'Clock', body: () => <ClockWidget /> }, status: { title: 'System status', body: () => <StatusWidget /> }, calendar: { title: 'Calendar', body: () => <MiniCalendar /> }, note: { title: 'Quick note', body: () => <NoteWidget /> },
  files: { title: 'Recent files', body: () => <FilesWidget /> }, focus: { title: 'Focus timer', body: () => <FocusWidget /> }, wallpaper: { title: 'Wallpaper', body: () => <WallpaperWidget /> }, weather: { title: 'Weather demo', body: WeatherWidget },
};
function Body() {
  const widgets = useSystem((s) => s.widgets), [edit, setEdit] = useState(false);
  const shown = widgets.filter((w) => !w.hidden), hidden = widgets.filter((w) => w.hidden);
  const setHidden = (id: WidgetId, h: boolean) => setState((s) => ({ widgets: s.widgets.map((w) => (w.id === id ? { ...w, hidden: h } : w)) }));
  const move = (id: WidgetId, step: 1 | -1) => setState((s) => { const v = s.widgets.filter((w) => !w.hidden), i = v.findIndex((w) => w.id === id), j = i + step; if (j < 0 || j >= v.length) return s; [v[i], v[j]] = [v[j], v[i]]; return { widgets: [...v, ...s.widgets.filter((w) => w.hidden)] }; });
  return <>
    <header className="head-row w-head"><h2>Widgets</h2><Button variant={edit ? 'primary' : 'ghost'} aria-pressed={edit} onClick={() => setEdit(!edit)}><Pencil size={14} />{edit ? 'Done' : 'Edit'}</Button></header>
    <div className="w-scroll scroll"><div className="w-grid">
      {shown.map((w, i) => <section key={w.id} className={`widget w-${w.id}`} aria-label={WIDGETS[w.id].title}><div className="head-row"><h3>{WIDGETS[w.id].title}</h3>{edit && <span className="row" style={{ gap: 0 }}><IconButton small label="Move earlier" disabled={!i} onClick={() => move(w.id, -1)}><ArrowUp size={14} /></IconButton><IconButton small label="Move later" disabled={i === shown.length - 1} onClick={() => move(w.id, 1)}><ArrowDown size={14} /></IconButton><IconButton small label={`Hide ${WIDGETS[w.id].title}`} onClick={() => setHidden(w.id, true)}><EyeOff size={14} /></IconButton></span>}</div>{WIDGETS[w.id].body()}</section>)}
      {hidden.length > 0 && (edit || !shown.length) && <section className="widget"><h3>{plural(hidden.length, 'hidden widget')}</h3><div className="row" style={{ flexWrap: 'wrap' }}>{hidden.map((w) => <button key={w.id} type="button" className="chip" onClick={() => setHidden(w.id, false)}><Plus size={13} />{WIDGETS[w.id].title}</button>)}</div></section>}
    </div></div>
  </>;
}
export const WidgetsPanel = () => <Panel id="widgets" label="Widgets" className="panel-widgets">{() => <Body />}</Panel>;
