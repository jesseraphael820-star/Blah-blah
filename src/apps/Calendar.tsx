import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import * as act from '@/app/actions';
import { useLocale, useNow } from '@/app/hooks';
import type { AppProps } from '@/app/registry';
import { useSystem } from '@/app/systemStore';
import type { CalendarEvent } from '@/app/systemTypes';
import { Button, Empty, IconButton } from '@/components/ui';
import { dateKey, monthGrid, parseDateKey } from '@/services/format';
import { ACCENTS } from '@/services/themes';

type Draft = Omit<CalendarEvent, 'id'> & { id?: string };
function Editor({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const [d, setD] = useState(draft), [err, setErr] = useState('');
  const submit = (e: FormEvent) => { e.preventDefault(); if (!d.title.trim()) { setErr('Give the event a title.'); return; } if (!d.date) { setErr('Choose a date.'); return; } act.saveEvent({ ...d, title: d.title.trim() }); onClose(); };
  return <form className="ev-form" onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
    <h3>{d.id ? 'Edit event' : 'New event'}</h3>
    <label><span>Title</span><input className="field" autoFocus value={d.title} maxLength={100} aria-invalid={!!err && !d.title.trim()} onChange={(e) => { setD({ ...d, title: e.target.value }); setErr(''); }} /></label>
    <div className="row"><label className="grow"><span>Date</span><input className="field" type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} /></label><label className="grow"><span>Time</span><input className="field" type="time" value={d.time} onChange={(e) => setD({ ...d, time: e.target.value })} /></label></div>
    <label><span>Notes</span><textarea className="field" rows={3} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} /></label>
    <div className="accents small" role="radiogroup" aria-label="Color">{ACCENTS.slice(0, 7).map((a) => <button key={a.value} type="button" role="radio" aria-checked={d.color === a.value} aria-label={a.name} style={{ background: a.value }} onClick={() => setD({ ...d, color: a.value })} />)}</div>
    {err && <p className="field-error" role="alert">{err}</p>}
    <div className="row"><Button type="submit" variant="primary">Save event</Button><Button onClick={onClose}>Cancel</Button></div>
  </form>;
}
export default function Calendar({ win }: AppProps) {
  const now = useNow(), today = dateKey(now), locale = useLocale(), weekStart = useSystem((s) => s.settings.weekStart), events = useSystem((s) => s.events);
  const [sel, setSel] = useState(win.params.date || today), [draft, setDraft] = useState<Draft | null>(null), grid = useRef<HTMLDivElement>(null), refocus = useRef(false);
  const day = parseDateKey(sel), [view, setView] = useState({ y: day.getFullYear(), m: day.getMonth() });
  const go = (d: Date) => { setSel(dateKey(d)); setView({ y: d.getFullYear(), m: d.getMonth() }); };
  useEffect(() => { if (win.params.date) go(parseDateKey(win.params.date)); }, [win.params.date, win.params.nonce]);
  useEffect(() => { if (refocus.current) { refocus.current = false; grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus(); } }, [sel]);
  const month = (n: number) => { const d = new Date(view.y, view.m + n, 1); setView({ y: d.getFullYear(), m: d.getMonth() }); };
  const onKey = (e: KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [-7, 0], ArrowDown: [7, 0], PageUp: [0, -1], PageDown: [0, 1] };
    const s = step[e.key];
    if (s) { e.preventDefault(); refocus.current = true; const lastDay = new Date(day.getFullYear(), day.getMonth() + s[1] + 1, 0).getDate(); go(new Date(day.getFullYear(), day.getMonth() + s[1], (s[1] ? Math.min(day.getDate(), lastDay) : day.getDate()) + s[0])); }
    else if (e.key === 'Home') { e.preventDefault(); refocus.current = true; go(new Date()); }
  };
  const days = monthGrid(view.y, view.m, weekStart), list = act.eventsOn(events, sel), first = new Date(view.y, view.m, 1);
  const tabbable = days.some((d) => dateKey(d) === sel) ? sel : dateKey(first);
  const blank = (date: string): Draft => ({ date, title: '', time: '', notes: '', color: ACCENTS[0].value });
  const remove = async (ev: CalendarEvent) => { if (await act.confirmDialog({ title: `Delete “${ev.title}”?`, confirmLabel: 'Delete event', danger: true })) act.deleteEvent(ev.id); };
  return (
    <div className="calendar">
      <section className="cal-main">
        <div className="cal-head"><h2 aria-live="polite">{first.toLocaleDateString(locale, { month: 'long' })} <span>{view.y}</span></h2><IconButton label="Previous month" onClick={() => month(-1)}><ChevronLeft size={18} /></IconButton><IconButton label="Next month" onClick={() => month(1)}><ChevronRight size={18} /></IconButton><Button onClick={() => go(new Date())}>Today</Button><Button variant="primary" onClick={() => setDraft(blank(sel))}><Plus size={15} />New event</Button></div>
        <div className="cal-week" aria-hidden>{days.slice(0, 7).map((d) => <span key={d.getDay()}>{d.toLocaleDateString(locale, { weekday: 'short' })}</span>)}</div>
        <div className="cal-grid" role="grid" aria-label={first.toLocaleDateString(locale, { month: 'long', year: 'numeric' })} ref={grid} onKeyDown={onKey}>
          {Array.from({ length: 6 }, (_, r) => <div role="row" key={r}>{days.slice(r * 7, r * 7 + 7).map((d) => { const k = dateKey(d), ev = act.eventsOn(events, k); return (
            <button key={k} type="button" role="gridcell" aria-selected={k === sel} aria-current={k === today ? 'date' : undefined} aria-label={`${d.toLocaleDateString(locale, { dateStyle: 'full' })}${ev.length ? `, ${ev.length} event${ev.length > 1 ? 's' : ''}` : ''}`} tabIndex={k === tabbable ? 0 : -1} data-out={d.getMonth() !== view.m || undefined} onClick={() => go(d)} onDoubleClick={() => setDraft(blank(k))}>
              <span className="cal-num num">{d.getDate()}</span><span className="cal-evs">{ev.slice(0, 3).map((e) => <i key={e.id} style={{ '--c': e.color } as React.CSSProperties}>{e.title}</i>)}{ev.length > 3 && <small>+{ev.length - 3} more</small>}</span></button>); })}</div>)}
        </div>
      </section>
      <aside className="cal-side scroll">{draft ? <Editor key={draft.id ?? draft.date} draft={draft} onClose={() => setDraft(null)} /> : <>
        <h3>{day.toLocaleDateString(locale, { weekday: 'long' })}</h3><p className="cal-big num">{day.toLocaleDateString(locale, { day: 'numeric', month: 'long' })}</p>
        {list.map((e) => <article key={e.id} className="ev" style={{ '--c': e.color } as React.CSSProperties}><div className="grow"><strong>{e.title}</strong><small className="num">{e.time || 'All day'}</small>{e.notes && <p>{e.notes}</p>}</div><IconButton small label={`Edit ${e.title}`} onClick={() => setDraft(e)}><Pencil size={14} /></IconButton><IconButton small label={`Delete ${e.title}`} onClick={() => void remove(e)}><Trash2 size={14} /></IconButton></article>)}
        {!list.length && <Empty art="calendar" title="Nothing planned" action={<Button onClick={() => setDraft(blank(sel))}><Plus size={14} />Add event</Button>} />}
      </>}</aside>
    </div>
  );
}
