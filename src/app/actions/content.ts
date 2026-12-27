import { getState, setState, useSystem } from '../systemStore';
import type { CalendarEvent, Note, UpdateState } from '../systemTypes';
import { uid } from '@/services/ids';
import { formatDuration } from '@/services/format';
import { announce, NEXT_BUILD, showNotification } from './shell';

/* ---- notes ---- */
export function createNote(p: Partial<Note> = {}): Note {
  const now = Date.now();
  const note: Note = { id: uid('note'), title: 'Untitled note', body: '', created: now, modified: now, ...p };
  setState((s) => ({ notes: [note, ...s.notes] }));
  return note;
}
export const updateNote = (id: string, p: Partial<Pick<Note, 'title' | 'body'>>) => setState((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...p, modified: Date.now() } : n)) }));
export const deleteNote = (id: string) => { setState((s) => ({ notes: s.notes.filter((n) => n.id !== id) })); announce('Note deleted'); };

/* ---- calendar ---- */
export function saveEvent(e: Omit<CalendarEvent, 'id'> & { id?: string }): void {
  if (e.id) setState((s) => ({ events: s.events.map((x) => (x.id === e.id ? { ...x, ...e, id: x.id } : x)) }));
  else setState((s) => ({ events: [...s.events, { ...e, id: uid('ev') }] }));
  announce('Event saved');
}
export const deleteEvent = (id: string) => { setState((s) => ({ events: s.events.filter((e) => e.id !== id) })); announce('Event deleted'); };
export const eventsOn = (events: CalendarEvent[], date: string) => events.filter((e) => e.date === date).sort((a, b) => (a.time || '00').localeCompare(b.time || '00'));

/* ---- timers: remaining time is always derived from a wall-clock end time ---- */
export type TimerKey = 'main' | 'focus';
const patchTimer = (k: TimerKey, f: (t: ReturnType<typeof getState>['timers'][TimerKey]) => Partial<ReturnType<typeof getState>['timers'][TimerKey]>) =>
  setState((s) => ({ timers: { ...s.timers, [k]: { ...s.timers[k], ...f(s.timers[k]) } } }));
export const timerRemaining = (t: { endAt: number | null; remaining: number }, now = Date.now()) => (t.endAt ? Math.max(0, t.endAt - now) : t.remaining);
export const setTimerDuration = (k: TimerKey, ms: number) => patchTimer(k, () => ({ duration: ms, remaining: ms, endAt: null }));
export const startTimer = (k: TimerKey) => patchTimer(k, (t) => { const r = t.remaining > 0 ? t.remaining : t.duration; return r > 0 ? { endAt: Date.now() + r, remaining: r } : {}; });
export const pauseTimer = (k: TimerKey) => patchTimer(k, (t) => ({ remaining: timerRemaining(t), endAt: null }));
export const resetTimer = (k: TimerKey) => patchTimer(k, (t) => ({ remaining: t.duration, endAt: null }));
export function runTimer(ms: number, label = 'Timer'): void { patchTimer('main', () => ({ duration: ms, remaining: ms, endAt: Date.now() + ms, label })); }

/** Watches both timers and announces completion even when no Clock window is open. */
export function startTimerService(): () => void {
  let handle = 0;
  const schedule = () => {
    window.clearTimeout(handle);
    const now = Date.now();
    const { timers } = getState();
    for (const k of ['main', 'focus'] as const) {
      const t = timers[k];
      if (t.endAt && t.endAt <= now) {
        patchTimer(k, () => ({ endAt: null, remaining: 0 }));
        if (k === 'focus') setState((s) => ({ device: { ...s.device, focusMode: false } }));
        showNotification({ title: k === 'focus' ? 'Focus session complete' : 'Timer finished', body: `${formatDuration(t.duration)} is up.`, source: 'clock', action: { label: 'Open Clock', command: 'open:clock:tab=timer' } });
      }
    }
    const next = Math.min(...(['main', 'focus'] as const).map((k) => getState().timers[k].endAt ?? Infinity));
    // Re-check at least once a minute so a sleeping laptop catches up.
    if (Number.isFinite(next)) handle = window.setTimeout(schedule, Math.min(60_000, Math.max(20, next - Date.now())));
  };
  let last = getState().timers;
  const unsub = useSystem.subscribe(() => { const t = getState().timers; if (t !== last) { last = t; schedule(); } });
  schedule();
  return () => { unsub(); window.clearTimeout(handle); };
}

/* ---- simulated update ---- */
const patchUpdate = (p: Partial<UpdateState>) => setState((s) => ({ update: { ...s.update, ...p } }));
export function checkForUpdates(): void {
  if (getState().update.status === 'checking' || getState().update.status === 'installing') return;
  patchUpdate({ status: 'checking' });
  setTimeout(() => patchUpdate({ lastChecked: Date.now(), status: getState().update.build === NEXT_BUILD ? 'current' : 'available' }), 1600);
}
export function installUpdate(): void {
  patchUpdate({ status: 'installing', progress: 0 });
  const step = () => {
    const { update } = getState();
    if (update.status !== 'installing') return;
    const progress = Math.min(100, update.progress + 2 + Math.random() * 7);
    if (progress >= 100) {
      patchUpdate({ progress: 100, status: 'restart' });
      showNotification({ title: 'Concept update ready', body: 'Restart the simulation to finish. Nothing on your computer was changed.', source: 'settings', action: { label: 'Restart now', command: 'restart' } });
      return;
    }
    patchUpdate({ progress });
    setTimeout(step, 180);
  };
  setTimeout(step, 180);
}
