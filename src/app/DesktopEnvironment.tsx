import { type CSSProperties, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { closeMenu, closePanel, lock, showNotification } from './actions';
import { getState, setState, useSystem } from './systemStore';
import { NARROW } from './actions/windows';
import { Desktop } from '@/desktop/Desktop';
import { Wallpaper } from '@/desktop/Wallpaper';
import { AssistantPanel } from '@/shell/AssistantPanel';
import { BootScreen, PowerScreen } from '@/shell/BootScreen';
import { ContextMenu } from '@/shell/ContextMenu';
import { Dialogs } from '@/shell/Dialogs';
import { LockScreen } from '@/shell/LockScreen';
import { NotificationCenter } from '@/shell/NotificationCenter';
import { QuickSettings } from '@/shell/QuickSettings';
import { SearchPanel } from '@/shell/SearchPanel';
import { StartMenu } from '@/shell/StartMenu';
import { Taskbar } from '@/shell/Taskbar';
import { Toasts } from '@/shell/Toasts';
import { Tooltips } from '@/shell/Tooltips';
import { WidgetsPanel } from '@/shell/WidgetsPanel';
import { WindowManager } from '@/windows/WindowManager';
import { WindowSwitcher } from '@/windows/WindowSwitcher';
import { inkOn } from '@/services/themes';
import { computeFit, type ViewportFit } from '@/services/viewport';

const FirstRun = lazy(() => import('@/shell/FirstRun'));
const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)');

function useFit(): ViewportFit {
  const scale = useSystem((s) => s.settings.displayScale), resolution = useSystem((s) => s.settings.resolution);
  const [fit, set] = useState(() => computeFit(innerWidth, innerHeight, scale, resolution));
  useLayoutEffect(() => {
    const update = () => {
      const f = computeFit(innerWidth, innerHeight, scale, resolution);
      const { view } = getState();
      if (view.w !== f.w || view.h !== f.h) {
        setState({ view: { w: f.w, h: f.h } });
        // Entering a narrow layout: floating windows become maximised so nothing is cut off.
        if (f.w < NARROW && view.w >= NARROW) setState((s) => ({ windows: s.windows.map((w) => ({ ...w, isMaximized: true, snap: null })) }));
      }
      set(f);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [scale, resolution]);
  return fit;
}
function useReducedMotion(): boolean {
  const [os, set] = useState(prefersReduced.matches);
  useEffect(() => { const f = () => set(prefersReduced.matches); prefersReduced.addEventListener('change', f); return () => prefersReduced.removeEventListener('change', f); }, []);
  return !useSystem((s) => s.settings.motion) || os;
}
/** Simulated idle behaviour from Settings > System > Power. */
function useIdleLock() {
  const minutes = useSystem((s) => s.settings.idleLockMinutes), phase = useSystem((s) => s.phase);
  useEffect(() => {
    if (!minutes || phase !== 'desktop') return;
    let t = 0;
    const arm = () => { clearTimeout(t); t = window.setTimeout(lock, minutes * 60_000); };
    const ev = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
    arm(); ev.forEach((e) => window.addEventListener(e, arm, { passive: true }));
    return () => { clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, arm)); };
  }, [minutes, phase]);
}
/** iOS never fires `contextmenu`; synthesize it from a steady press. */
function useLongPress(root: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let t = 0, sx = 0, sy = 0;
    const clear = () => clearTimeout(t);
    const down = (e: PointerEvent) => {
      clear();
      if (e.pointerType !== 'touch' || (e.target as HTMLElement).closest('input, textarea, canvas')) return;
      sx = e.clientX; sy = e.clientY;
      t = window.setTimeout(() => (e.target as HTMLElement).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: sx, clientY: sy })), 620);
    };
    const move = (e: PointerEvent) => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) clear(); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', clear); el.addEventListener('pointercancel', clear); el.addEventListener('contextmenu', clear);
    return () => { clear(); el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', clear); el.removeEventListener('pointercancel', clear); el.removeEventListener('contextmenu', clear); };
  }, [root]);
}

export function DesktopEnvironment() {
  const s = useSystem((x) => x.settings), phase = useSystem((x) => x.phase);
  const fit = useFit(), reduced = useReducedMotion(), root = useRef<HTMLDivElement>(null);
  useIdleLock();
  useLongPress(root);
  const storageOk = useSystem((x) => x.storageOk);
  useEffect(() => { if (!storageOk) showNotification({ title: 'Changes aren’t being saved', body: 'Browser storage is full or blocked. Everything still works until you close this tab.', source: 'system' }); }, [storageOk]);
  useEffect(() => {
    if (phase !== 'desktop' || getState().welcomed) return;
    const t = setTimeout(() => {
      if (getState().welcomed) return;
      setState({ welcomed: true });
      showNotification({ title: 'Welcome to Windows 13', body: 'An unofficial concept desktop. Make it yours in under a minute, or just look around.', source: 'system', action: { label: 'Personalize', command: 'setup' } });
    }, 900);
    return () => clearTimeout(t);
  }, [phase]);

  const live = phase === 'desktop';
  const style = {
    width: fit.w, height: fit.h, left: fit.left, top: fit.top, transform: fit.scale === 1 ? undefined : `scale(${fit.scale})`,
    '--accent': s.accent, '--on-accent': inkOn(s.accent), '--text-scale': s.textScale,
  } as CSSProperties;
  return (
    <div ref={root} className="os" style={style} data-theme={s.theme} data-transparency={s.transparency && !s.batterySaver ? 'on' : 'off'} data-motion={reduced ? 'off' : 'on'} data-contrast={s.highContrast ? 'high' : 'normal'}
      data-focus={s.strongFocus ? 'strong' : 'normal'} data-corners={s.corners} data-taskbar={s.taskbar.size} data-tb-align={s.taskbar.align} data-w={fit.w < 720 ? 'narrow' : fit.w < 1080 ? 'medium' : 'wide'}
      onPointerDownCapture={(e) => { const t = e.target as HTMLElement; if (!t.closest('[data-menu]')) closeMenu(); if (!t.closest('[data-panel], [data-panel-trigger], [data-menu], [data-dialog]')) closePanel(); }}
      onContextMenu={(e) => { if (!(e.target as HTMLElement).closest('input, textarea, .selectable')) e.preventDefault(); }}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}>
      {phase !== 'off' && phase !== 'boot' && <>
        <Wallpaper animate={s.wallpaperMotion && !reduced && !s.batterySaver} />
        <div className="session" inert={!live} data-hidden={phase === 'setup' || phase === 'lock' || undefined}>
          <Desktop />
          <WindowManager />
          <Taskbar />
          <StartMenu /><SearchPanel /><WidgetsPanel /><QuickSettings /><NotificationCenter /><AssistantPanel />
          <Toasts /><WindowSwitcher />
        </div>
      </>}
      <LockScreen open={phase === 'lock'} />
      {phase === 'setup' && <Suspense fallback={null}><FirstRun /></Suspense>}
      <Dialogs /><ContextMenu /><Tooltips />
      {phase === 'boot' && <BootScreen />}
      {(phase === 'off' || phase === 'shutdown' || phase === 'restart') && <PowerScreen phase={phase} />}
      {s.nightLight && <div className="dim night" />}
      {s.brightness < 100 && <div className="dim" style={{ opacity: ((100 - s.brightness) / 100) * 0.8 }} />}
      <Announcer /><span id="snap-hint" className="sr-only">Press Down arrow for snap layouts</span>
    </div>
  );
}
function Announcer() { const text = useSystem((s) => s.announcement); return <div className="sr-only" role="status" aria-live="polite">{text}</div>; }
