import { useEffect, useState } from 'react';
import { useSystem } from './systemStore';

/** Keeps a surface mounted while its exit animation plays. */
export function usePresence(open: boolean, ms = 170): 'open' | 'closing' | null {
  const [state, set] = useState<'open' | 'closing' | null>(open ? 'open' : null);
  if (open && state !== 'open') set('open');
  if (!open && state === 'open') set('closing');
  useEffect(() => { if (state !== 'closing') return; const t = setTimeout(() => set(null), ms); return () => clearTimeout(t); }, [state, ms]);
  return state;
}
/** Current time, aligned to the next second or minute boundary. */
export function useNow(every: 'second' | 'minute' = 'minute'): Date {
  const [now, set] = useState(() => new Date());
  useEffect(() => {
    const step = every === 'second' ? 1000 : 60_000;
    let t = 0;
    const tick = () => { set(new Date()); t = window.setTimeout(tick, step - (Date.now() % step) + 5); };
    t = window.setTimeout(tick, step - (Date.now() % step) + 5);
    const vis = () => { if (!document.hidden) set(new Date()); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', vis); };
  }, [every]);
  return now;
}
/** Re-renders at an interval while `active`; the value itself should come from the clock. */
export function useTick(active: boolean, ms: number): void {
  const [, set] = useState(0);
  useEffect(() => { if (!active) return; const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [active, ms]);
}
export const useLocale = () => useSystem((s) => (s.settings.locale === 'default' ? undefined : s.settings.locale));
export function useTimeFormat(): (d: Date, o?: { seconds?: boolean }) => string {
  const hour12 = useSystem((s) => s.settings.hour12), locale = useLocale();
  return (d, o) => d.toLocaleTimeString(locale, { hour: hour12 ? 'numeric' : '2-digit', minute: '2-digit', second: o?.seconds ? '2-digit' : undefined, hour12 });
}
