import { BatteryMedium, Bell, BellDot, ChevronUp, Copy, Layers, MoonStar, Plane, Search, Volume1, Volume2, VolumeX, Wifi, WifiOff, X, LayoutPanelLeft } from 'lucide-react';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import * as act from '@/app/actions';
import { APP_META } from '@/app/appMeta';
import { useLocale, useNow, useTimeFormat } from '@/app/hooks';
import { getState, type MenuItem, useSystem } from '@/app/systemStore';
import type { AppId, PanelId } from '@/app/systemTypes';
import { AppIcon, AssistantIcon, LogoMark } from '@/components/icons/AppIcons';
import { getFit } from '@/services/viewport';

export function appMenu(id: AppId): MenuItem[] {
  const s = getState(), m = APP_META[id], wins = s.windows.filter((w) => w.appId === id && !w.closing), i = s.pinned.indexOf(id);
  return [
    ...(wins.length ? [...wins.map((w): MenuItem => ({ label: w.title, icon: <AppIcon id={id} size={16} />, onSelect: () => act.focusWindow(w.id) })), { separator: true }] : []),
    { label: m.surface === 'panel' ? 'Open' : wins.length && m.supportsMultipleInstances ? 'New window' : 'Open', onSelect: () => { act.openApp(id, {}, { newWindow: true }); } },
    { label: i >= 0 ? 'Unpin from taskbar' : 'Pin to taskbar', disabled: !m.pinnable, onSelect: () => act.togglePin(id) },
    ...(i >= 0 && s.pinned.length > 1 ? [{ label: 'Move left', disabled: i === 0, onSelect: () => act.movePin(id, -1) }, { label: 'Move right', disabled: i === s.pinned.length - 1, onSelect: () => act.movePin(id, 1) }] : []),
    { label: s.startPinned.includes(id) ? 'Unpin from Start' : 'Pin to Start', onSelect: () => act.toggleStartPin(id) },
    { label: 'App info', onSelect: () => { act.openApp('settings', { page: 'apps', app: id }); } },
    ...(wins.length ? [{ separator: true }, { label: wins.length > 1 ? 'Close all windows' : 'Close window', icon: <X size={16} />, onSelect: () => act.closeApp(id) }] : []),
  ];
}
const taskbarMenu = (): MenuItem[] => { const { taskbar } = getState().settings; return [
  { label: 'Center icons', checked: taskbar.align === 'center', onSelect: () => act.updateTaskbar({ align: taskbar.align === 'center' ? 'left' : 'center' }) },
  { label: 'Compact size', checked: taskbar.size === 'compact', onSelect: () => act.updateTaskbar({ size: taskbar.size === 'compact' ? 'standard' : 'compact' }) },
  { label: 'Hide automatically', checked: taskbar.autoHide, onSelect: () => act.updateTaskbar({ autoHide: !taskbar.autoHide }) },
  { separator: true }, { label: 'Task Manager', onSelect: () => { act.openApp('taskmanager'); } }, { label: 'Taskbar settings', onSelect: () => { act.openApp('settings', { page: 'personalization', anchor: 'taskbar' }); } }]; };

function AppButton({ id, onPick }: { id: AppId; onPick: (id: AppId | null, el?: HTMLElement, delay?: number) => void }) {
  const windows = useSystem((s) => s.windows), active = useSystem((s) => s.activeWindowId), panel = useSystem((s) => s.panel);
  const wins = windows.filter((w) => w.appId === id && !w.closing);
  const isActive = wins.some((w) => w.id === active), m = APP_META[id];
  const click = (el: HTMLElement) => {
    if (m.surface === 'panel') { act.togglePanel('assistant'); return; }
    if (!wins.length) { act.openApp(id); return; }
    if (wins.length > 1) { act.closePanel(); onPick(id, el, 0); return; }
    const w = wins[0], here = getState().activeDesktopId === w.desktopId;
    act.closePanel(); onPick(null);
    if (isActive && here && !w.isMinimized && panel !== 'taskview') act.minimizeWindow(w.id); else act.focusWindow(w.id);
  };
  const state = wins.length ? `, ${wins.length > 1 ? `${wins.length} windows` : isActive ? 'active' : wins[0].isMinimized ? 'minimized' : 'running'}` : '';
  return (
    <button type="button" className="tb-app" data-task-app={id} data-running={wins.length || undefined} data-active={isActive || undefined} aria-label={`${m.name}${state}`} data-tip={wins.length ? undefined : m.name} data-panel-trigger={m.surface === 'panel' ? '' : undefined}
      onClick={(e) => click(e.currentTarget)} onAuxClick={(e) => { if (e.button === 1) act.openApp(id, {}, { newWindow: true }); }} onContextMenu={(e) => { onPick(null); act.openMenu(e, appMenu(id), m.name); }}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse' && wins.length) onPick(id, e.currentTarget, 420); }} onPointerLeave={() => onPick(null, undefined, 200)}>
      <AppIcon id={id} size={30} />
      <span className="tb-ind" aria-hidden>{wins.slice(0, 3).map((w) => <i key={w.id} />)}</span>
    </button>
  );
}
/** Lists every window of an app above its taskbar button. */
function WindowPicker({ appId, x, hold, leave }: { appId: AppId; x: number; hold: () => void; leave: () => void }) {
  const windows = useSystem((s) => s.windows), desktops = useSystem((s) => s.desktops), active = useSystem((s) => s.activeWindowId), vw = useSystem((s) => s.view.w);
  const wins = windows.filter((w) => w.appId === appId && !w.closing);
  if (!wins.length) return null;
  return (
    <div className="picker glass" data-picker role="group" aria-label={`${APP_META[appId].name} windows`} style={{ left: Math.max(130, Math.min(x, vw - 130)) }} onPointerEnter={hold} onPointerLeave={leave}>
      {wins.map((w) => (
        <div key={w.id} className="picker-item" data-active={w.id === active || undefined}>
          <button type="button" onClick={() => { act.focusWindow(w.id); leave(); }}><AppIcon id={appId} size={22} /><span className="grow"><span className="truncate" style={{ display: 'block' }}>{w.title}</span><small>{w.isMinimized ? 'Minimized' : w.id === active ? 'Active' : 'Open'}{desktops.length > 1 ? ` · ${desktops.find((d) => d.id === w.desktopId)?.name ?? ''}` : ''}</small></span></button>
          <button type="button" className="icon-btn sm" aria-label={`Close ${w.title}`} onClick={() => act.closeWindow(w.id)}><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}
function PanelButton({ panel, label, children, className = 'tb-btn' }: { panel: PanelId; label: string; children: React.ReactNode; className?: string }) {
  const on = useSystem((s) => s.panel === panel);
  return <button type="button" className={className} data-panel-trigger data-on={on || undefined} aria-label={label} aria-expanded={on} data-tip={label} onClick={() => act.togglePanel(panel)}>{children}</button>;
}
function ClockButton() {
  const seconds = useSystem((s) => s.settings.clockSeconds), now = useNow(seconds ? 'second' : 'minute'), time = useTimeFormat(), locale = useLocale();
  const unread = useSystem((s) => s.notifications.filter((n) => !n.read).length), focus = useSystem((s) => s.device.focusMode);
  return <PanelButton panel="notifications" className="tb-btn tb-clock" label={`Notifications and calendar${unread ? `, ${unread} unread` : ''}`}>
    <span className="tb-time num"><b>{time(now, { seconds })}</b><span>{now.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}</span></span>
    <span className="tb-bell" data-unread={unread || undefined}>{focus ? <MoonStar size={16} /> : unread ? <BellDot size={16} /> : <Bell size={16} />}</span>
  </PanelButton>;
}
function DesktopDots() {
  const desktops = useSystem((s) => s.desktops), active = useSystem((s) => s.activeDesktopId);
  return <div className="tb-desks" role="group" aria-label="Desktops">{desktops.slice(0, 6).map((d, i) => <button key={d.id} type="button" data-active={d.id === active || undefined} aria-label={d.name} aria-current={d.id === active || undefined} data-tip={d.name} onClick={() => act.switchDesktop(d.id)} onContextMenu={(e) => act.openMenu(e, [{ label: 'New desktop', onSelect: () => { act.createDesktop(); } }, { label: 'Close desktop', disabled: desktops.length < 2, onSelect: () => act.closeDesktop(d.id) }], d.name)}>{i + 1}</button>)}</div>;
}

export function Taskbar() {
  const tb = useSystem((s) => s.settings.taskbar), pinned = useSystem((s) => s.pinned), windows = useSystem((s) => s.windows), panel = useSystem((s) => s.panel);
  const device = useSystem((s) => s.device), volume = useSystem((s) => s.settings.volume), muted = useSystem((s) => s.settings.muted), saver = useSystem((s) => s.settings.batterySaver);
  const [picker, setPicker] = useState<{ id: AppId; x: number } | null>(null), [revealed, setRevealed] = useState(false);
  const timer = useRef(0), hideTimer = useRef(0);
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(hideTimer.current); }, []);
  useEffect(() => {
    if (!picker) return;
    const f = (e: globalThis.PointerEvent) => { if (!(e.target as HTMLElement).closest('[data-picker], [data-task-app]')) setPicker(null); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setPicker(null); };
    window.addEventListener('pointerdown', f, true); window.addEventListener('keydown', k);
    return () => { window.removeEventListener('pointerdown', f, true); window.removeEventListener('keydown', k); };
  }, [picker]);
  const pick = (id: AppId | null, el?: HTMLElement, delay = 0) => {
    clearTimeout(timer.current);
    const f = () => { if (!id || !el) { setPicker(null); return; } const r = el.getBoundingClientRect(), fit = getFit(); setPicker({ id, x: (r.left + r.width / 2 - fit.left) / fit.scale }); };
    if (delay) timer.current = window.setTimeout(f, delay); else f();
  };
  const running = [...new Set(windows.filter((w) => !w.closing).map((w) => w.appId))].filter((id) => !pinned.includes(id));
  const show = !tb.autoHide || revealed || !!panel || !!picker;
  const reveal = (e: PointerEvent, on: boolean) => { if (e.pointerType === 'touch' && !on) return; clearTimeout(hideTimer.current); hideTimer.current = window.setTimeout(() => setRevealed(on), on ? 60 : 450); };
  const online = device.wifi && !device.airplane && device.network, Vol = muted || !volume ? VolumeX : volume < 45 ? Volume1 : Volume2;
  const Net = device.airplane ? Plane : online ? Wifi : WifiOff;
  return <>
    {tb.autoHide && <div className="tb-reveal" onPointerEnter={(e) => reveal(e, true)} onPointerDown={() => setRevealed((v) => !v)} />}
    <nav className="taskbar" aria-label="Taskbar" data-align={tb.align} data-hidden={!show || undefined} onPointerEnter={(e) => reveal(e, true)} onPointerLeave={(e) => reveal(e, false)} onFocus={() => setRevealed(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setRevealed(false); }}
      onContextMenu={(e) => { if (!(e.target as HTMLElement).closest('.tb-app, .tb-desks')) act.openMenu(e, taskbarMenu(), 'Taskbar'); }}>
      {(tb.showWidgets || tb.showDesktops) && <div className="island glass island-side">
        {tb.showWidgets && <PanelButton panel="widgets" label="Widgets"><LayoutPanelLeft size={18} /></PanelButton>}
        {tb.showDesktops && <DesktopDots />}
      </div>}
      <div className="island glass island-main">
        <PanelButton panel="start" label="Start" className="tb-btn tb-start"><LogoMark size={26} /></PanelButton>
        <PanelButton panel="search" label="Search (Ctrl + K)"><Search size={18} /></PanelButton>
        <PanelButton panel="taskview" label="Task View (Ctrl + Shift + Space)"><Copy size={17} /></PanelButton>
        {tb.showAssistant && <PanelButton panel="assistant" label="Aether Assistant (Ctrl + Shift + A)"><AssistantIcon size={24} /></PanelButton>}
        <span className="tb-sep" />
        <div className="tb-apps">{pinned.map((id) => <AppButton key={id} id={id} onPick={pick} />)}
          {running.length > 0 && <><span className="tb-sep" />{running.map((id) => <AppButton key={id} id={id} onPick={pick} />)}</>}</div>
      </div>
      <div className="island glass island-tray">
        {(tb.showNetwork || tb.showVolume || tb.showBattery) ? <PanelButton panel="quick" className="tb-btn tb-status" label={`Quick settings. ${device.airplane ? 'Airplane mode' : online ? `Connected to ${device.network} (simulated)` : 'Offline'}, volume ${muted ? 'muted' : `${volume}%`}, battery 84% (simulated)`}>
          {tb.showNetwork && <Net size={17} />}{tb.showVolume && <Vol size={17} />}{tb.showBattery && <BatteryMedium size={19} color={saver ? 'var(--warning)' : undefined} />}
        </PanelButton> : <PanelButton panel="quick" label="Quick settings"><ChevronUp size={17} /></PanelButton>}
        <ClockButton />
        <button type="button" className="tb-peek" aria-label="Show desktop" data-tip="Show desktop" onClick={act.showDesktop}><Layers size={12} /></button>
      </div>
    </nav>
    {picker && show && <WindowPicker appId={picker.id} x={picker.x} hold={() => clearTimeout(timer.current)} leave={() => pick(null, undefined, 220)} />}
  </>;
}
