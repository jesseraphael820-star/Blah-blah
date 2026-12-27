import { Flag, Pause, Play, Plus, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import * as act from '@/app/actions';
import { useLocale, useNow, useTick, useTimeFormat } from '@/app/hooks';
import type { AppProps } from '@/app/registry';
import { getState, setState, useSystem } from '@/app/systemStore';
import { Button, IconButton, SearchField, Segmented } from '@/components/ui';
import { formatDuration } from '@/services/format';

type Tab = 'world' | 'timer' | 'stopwatch';
const cityOf = (z: string) => z.split('/').at(-1)!.replace(/_/g, ' ');
const zones = (): string[] => { try { return Intl.supportedValuesOf('timeZone'); } catch { return ['Europe/London', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles', 'America/Sao_Paulo', 'Asia/Tokyo', 'Asia/Kolkata', 'Asia/Dubai', 'Australia/Sydney', 'Africa/Nairobi']; } };
function offsetLabel(zone: string, now: Date): string {
  const at = (z?: string) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(now).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
  const m = Math.round((at(zone) - at()) / 60_000), h = Math.abs(m) / 60;
  return m === 0 ? 'Same time as here' : `${Number.isInteger(h) ? h : h.toFixed(2).replace(/0$/, '')} hr ${m > 0 ? 'ahead' : 'behind'}`;
}
function Face({ now, zone, size = 60 }: { now: Date; zone?: string; size?: number }) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now).split(':').map(Number), night = h < 6 || h >= 19;
  return <svg width={size} height={size} viewBox="0 0 60 60" className="face" data-night={night || undefined} aria-hidden><circle cx="30" cy="30" r="28" />{Array.from({ length: 12 }, (_, i) => <path key={i} d="M30 5v3" transform={`rotate(${i * 30} 30 30)`} />)}<path className="hh" d="M30 31V17" transform={`rotate(${(h % 12) * 30 + m / 2} 30 30)`} /><path className="mh" d="M30 32V10" transform={`rotate(${m * 6} 30 30)`} /><circle className="pin" cx="30" cy="30" r="2" /></svg>;
}
function World() {
  const now = useNow('second'), time = useTimeFormat(), locale = useLocale(), clocks = useSystem((s) => s.worldClocks), hour12 = useSystem((s) => s.settings.hour12), [adding, setAdding] = useState(false), [q, setQ] = useState('');
  const all = useMemo(zones, []), hits = all.filter((z) => !clocks.includes(z) && z.toLowerCase().replace(/_/g, ' ').includes(q.toLowerCase())).slice(0, 40);
  return <div className="clock-world">
    <div className="clock-hero"><b className="num">{time(now, { seconds: true })}</b><span>{now.toLocaleDateString(locale, { dateStyle: 'full' })}</span><small>{Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ')}</small></div>
    <div className="head-row"><h3>World clocks</h3><Button onClick={() => { setAdding(!adding); setQ(''); }}>{adding ? <X size={14} /> : <Plus size={14} />}{adding ? 'Done' : 'Add city'}</Button></div>
    {adding && <div className="zone-pick"><SearchField autoFocus value={q} onChange={setQ} placeholder="Search cities and time zones" /><div className="scroll">{hits.map((z) => <button key={z} type="button" className="result" onClick={() => { setState((s) => ({ worldClocks: [...s.worldClocks, z] })); setAdding(false); }}><span className="grow">{cityOf(z)}<small style={{ display: 'block' }}>{z.replace(/_/g, ' ')}</small></span><Plus size={14} /></button>)}{!hits.length && <p className="muted hint">No time zone matches that.</p>}</div></div>}
    <ul className="zones">{clocks.map((z) => <li key={z}><Face now={now} zone={z} /><div className="grow"><strong className="truncate">{cityOf(z)}</strong><small>{offsetLabel(z, now)}</small></div><b className="num">{now.toLocaleTimeString(locale, { timeZone: z, hour: hour12 ? 'numeric' : '2-digit', minute: '2-digit', hour12 })}</b><IconButton small label={`Remove ${cityOf(z)}`} onClick={() => setState((s) => ({ worldClocks: s.worldClocks.filter((x) => x !== z) }))}><X size={14} /></IconButton></li>)}</ul>
    {!clocks.length && <p className="muted hint">Add a city to compare times.</p>}
  </div>;
}
function Timer() {
  const t = useSystem((s) => s.timers.main); useTick(!!t.endAt, 100);
  const left = act.timerRemaining(t), idle = !t.endAt && left === t.duration, done = !t.endAt && left === 0, R = 104, C = 2 * Math.PI * R;
  const [h, m, s] = [Math.floor(t.duration / 3_600_000), Math.floor(t.duration / 60_000) % 60, Math.round(t.duration / 1000) % 60];
  const set = (hh: number, mm: number, ss: number) => act.setTimerDuration('main', (Math.min(23, hh || 0) * 3600 + Math.min(59, mm || 0) * 60 + Math.min(59, ss || 0)) * 1000);
  return <div className="clock-timer">
    <div className="ring" role="timer" aria-label={`${formatDuration(left)} remaining`}><svg viewBox="0 0 230 230" aria-hidden><circle cx="115" cy="115" r={R} /><circle className="p" cx="115" cy="115" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - (t.duration ? left / t.duration : 0))} transform="rotate(-90 115 115)" /></svg><div><b className="num">{formatDuration(left)}</b><small>{done ? 'Time’s up' : t.endAt ? `Ends ${new Date(t.endAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : idle ? 'Ready' : 'Paused'}</small></div></div>
    {idle && <><div className="hms">{([['Hours', h, 23], ['Minutes', m, 59], ['Seconds', s, 59]] as const).map(([l, v, max], i) => <label key={l}><input className="field num" type="number" min={0} max={max} value={v} onChange={(e) => { const n = Math.max(0, Math.floor(Number(e.target.value))); set(i === 0 ? n : h, i === 1 ? n : m, i === 2 ? n : s); }} onFocus={(e) => e.target.select()} /><small>{l}</small></label>)}</div>
      <div className="row chips">{[1, 5, 10, 25, 45].map((x) => <button key={x} type="button" className="chip" aria-pressed={t.duration === x * 60_000} onClick={() => act.setTimerDuration('main', x * 60_000)}>{x} min</button>)}</div></>}
    <div className="row"><Button variant="primary" disabled={!t.duration} onClick={() => (t.endAt ? act.pauseTimer('main') : (done && act.resetTimer('main'), act.startTimer('main')))}>{t.endAt ? <Pause size={15} /> : <Play size={15} />}{t.endAt ? 'Pause' : idle ? 'Start' : done ? 'Start again' : 'Resume'}</Button><Button disabled={idle} onClick={() => act.resetTimer('main')}><RotateCcw size={14} />Reset</Button></div>
    <p className="muted">You’ll get a notification when it ends, even with this window closed.</p>
  </div>;
}
const fmt = (ms: number) => { const c = Math.floor(ms / 10), p = (n: number) => String(n).padStart(2, '0'), h = Math.floor(c / 360_000); return `${h ? `${h}:` : ''}${p(Math.floor(c / 6000) % 60)}:${p(Math.floor(c / 100) % 60)}.${p(c % 100)}`; };
function Stopwatch() {
  const w = useSystem((s) => s.stopwatch); useTick(!!w.startedAt, 33);
  const total = () => { const x = getState().stopwatch; return x.accumulated + (x.startedAt ? Date.now() - x.startedAt : 0); }, el = total();
  const set = (p: Partial<typeof w>) => setState((s) => ({ stopwatch: { ...s.stopwatch, ...p } }));
  const splits = w.laps.map((l, i) => l - (w.laps[i - 1] ?? 0)), best = Math.min(...splits), worst = Math.max(...splits);
  return <div className="clock-timer"><b className="sw num" role="timer">{fmt(el)}</b>
    <div className="row"><Button variant="primary" onClick={() => (w.startedAt ? set({ accumulated: total(), startedAt: null }) : set({ startedAt: Date.now() }))}>{w.startedAt ? <Pause size={15} /> : <Play size={15} />}{w.startedAt ? 'Pause' : el ? 'Resume' : 'Start'}</Button><Button disabled={!w.startedAt} onClick={() => set({ laps: [...w.laps, total()] })}><Flag size={14} />Lap</Button><Button disabled={!el} onClick={() => set({ startedAt: null, accumulated: 0, laps: [] })}><RotateCcw size={14} />Reset</Button></div>
    {w.laps.length ? <table className="laps num"><thead><tr><th>Lap</th><th>Split</th><th>Total</th></tr></thead><tbody>{w.laps.map((l, i) => <tr key={i}><td>{i + 1}</td><td>{fmt(splits[i])}{splits.length > 1 && splits[i] === best ? <em> fastest</em> : splits.length > 1 && splits[i] === worst ? <em> slowest</em> : null}</td><td>{fmt(l)}</td></tr>).reverse()}</tbody></table> : <p className="muted">Laps show up here while the stopwatch runs.</p>}
  </div>;
}
export default function Clock({ win }: AppProps) {
  const [tab, setTab] = useState<Tab>((win.params.tab as Tab) || 'world');
  useEffect(() => { if (win.params.tab) setTab(win.params.tab as Tab); }, [win.params.tab, win.params.nonce]);
  return <div className="clock scroll"><div className="center-tabs"><Segmented tabs label="Clock" value={tab} onChange={setTab} options={[{ value: 'world', label: 'World clock' }, { value: 'timer', label: 'Timer' }, { value: 'stopwatch', label: 'Stopwatch' }]} /></div>{tab === 'world' ? <World /> : tab === 'timer' ? <Timer /> : <Stopwatch />}</div>;
}
