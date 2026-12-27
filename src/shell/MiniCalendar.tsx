import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { openApp } from '@/app/actions';
import { useLocale, useNow } from '@/app/hooks';
import { useSystem } from '@/app/systemStore';
import { IconButton } from '@/components/ui';
import { dateKey, monthGrid } from '@/services/format';

export function MiniCalendar() {
  const now = useNow(), locale = useLocale(), weekStart = useSystem((s) => s.settings.weekStart), events = useSystem((s) => s.events);
  const [off, setOff] = useState(0);
  const m = new Date(now.getFullYear(), now.getMonth() + off, 1), days = monthGrid(m.getFullYear(), m.getMonth(), weekStart), today = dateKey(now), busy = new Set(events.map((e) => e.date));
  return (
    <div className="mini-cal">
      <div className="head-row"><button type="button" className="mini-month" onClick={() => setOff(0)}>{m.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</button><span className="row" style={{ gap: 0 }}><IconButton small label="Previous month" onClick={() => setOff(off - 1)}><ChevronLeft size={16} /></IconButton><IconButton small label="Next month" onClick={() => setOff(off + 1)}><ChevronRight size={16} /></IconButton></span></div>
      <div className="mini-grid num">{days.slice(0, 7).map((d) => <span key={d.getDay()} className="muted">{d.toLocaleDateString(locale, { weekday: 'narrow' })}</span>)}
        {days.map((d) => { const k = dateKey(d); return <button key={k} type="button" data-out={d.getMonth() !== m.getMonth() || undefined} data-today={k === today || undefined} data-busy={busy.has(k) || undefined} aria-label={`${d.toLocaleDateString(locale, { dateStyle: 'long' })}${busy.has(k) ? ', has events' : ''}`} onClick={() => openApp('calendar', { date: k })}>{d.getDate()}</button>; })}</div>
    </div>
  );
}
