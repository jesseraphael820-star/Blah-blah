import { AppWindow, BatteryMedium, Bell, BellRing, Blend, Bluetooth, Crop, Grid2x2, Headphones, Image, Keyboard, Layers, Maximize, Monitor, MoonStar, Mouse, Palette, PanelBottom, Plane, RotateCcw, Smartphone, Sparkles, Sun, SunDim, Timer, Volume2, Wallpaper, Waves, Wifi, WifiHigh, WifiLow } from 'lucide-react';
import { useState } from 'react';
import * as act from '@/app/actions';
import { getState, resetState, setState, useSystem } from '@/app/systemStore';
import type { Resolution, Settings } from '@/app/systemTypes';
import { Button, Segmented, Select, Slider, Toggle } from '@/components/ui';
import { AccentPicker, ThemePicker, WallpaperGallery } from '@/components/ui/Pickers';
import { clearBlobs } from '@/services/assets';
import { eraseSaved } from '@/services/persistence';
import { playSound } from '@/services/sound';
import { uid } from '@/services/ids';
import { Group, Row } from './controls';

type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
export function SettingToggle({ k, label, invert }: { k: BoolKey; label: string; invert?: boolean }) { const v = useSystem((s) => s.settings[k]); return <Toggle label={label} checked={invert ? !v : v} onChange={(x) => act.updateSettings({ [k]: invert ? !x : x })} />; }

export async function resetDesktop(): Promise<void> {
  const ok = await act.confirmDialog({ title: 'Reset this desktop?', body: 'This removes every note, file, drawing, event, import and setting saved here, then restarts with defaults. It can’t be undone. Your real files aren’t affected.', confirmLabel: 'Reset everything', danger: true });
  if (!ok) return;
  eraseSaved(); await clearBlobs(); resetState(); location.reload();
}
export function SystemPage() {
  const s = useSystem((x) => x.settings), focus = useSystem((x) => x.device.focusMode), view = useSystem((x) => x.view);
  return <>
    <Group title="Display">
      <Row anchor="scale" icon={<Maximize size={18} />} title="Scale" detail="Changes the size of everything on this desktop"><Select label="Scale" value={String(s.displayScale)} onChange={(v) => act.updateSettings({ displayScale: Number(v) })} options={['0.8', '0.9', '1', '1.1', '1.25', '1.5'].map((v) => ({ value: v, label: `${Math.round(+v * 100)}%${v === '1' ? ' (recommended)' : ''}` }))} /></Row>
      <Row anchor="resolution" icon={<Monitor size={18} />} title="Desktop resolution" detail={`Simulated and scaled to fit. Now ${view.w} × ${view.h}`}><Select<Resolution> label="Resolution" value={s.resolution} onChange={(resolution) => act.updateSettings({ resolution })} options={[{ value: 'native', label: 'Match browser window' }, ...(['1280x720', '1440x900', '1920x1080', '2560x1440'] as const).map((v) => ({ value: v, label: v.replace('x', ' × ') }))]} /></Row>
      <Row anchor="brightness" icon={<Sun size={18} />} title="Brightness" detail="Dims this desktop only, not your display"><div className="set-slider"><Slider label="Brightness" min={20} value={s.brightness} valueText={`${s.brightness}%`} onChange={(brightness) => act.updateSettings({ brightness })} /><span className="num">{s.brightness}%</span></div></Row>
      <Row anchor="nightlight" icon={<SunDim size={18} />} title="Night light" detail="A warmer tint for the evening"><SettingToggle k="nightLight" label="Night light" /></Row>
    </Group>
    <Group title="Sound">
      <Row anchor="volume" icon={<Volume2 size={18} />} title="Volume" detail="Interface sounds and Media Player"><div className="set-slider"><Slider label="Volume" value={s.muted ? 0 : s.volume} onChange={act.setVolume} /><span className="num">{s.muted ? 'Muted' : `${s.volume}%`}</span></div></Row>
      <Row anchor="sounds" icon={<Waves size={18} />} title="Interface sounds" detail="Short synthesized cues, off by default"><Button variant="ghost" disabled={!s.sounds} onClick={() => playSound('notify')}>Test</Button><SettingToggle k="sounds" label="Interface sounds" /></Row>
    </Group>
    <Group title="Notifications">
      <Row anchor="notifications" icon={<Bell size={18} />} title="Notifications" detail="Record activity and show toasts"><SettingToggle k="notifications" label="Notifications" /></Row>
      <Row icon={<BellRing size={18} />} title="Notification sound" detail="Needs interface sounds to be on"><SettingToggle k="notificationSound" label="Notification sound" /></Row>
      <Row anchor="focus" icon={<MoonStar size={18} />} title="Focus mode" detail="Hold toasts back; they still collect in the notification center"><Toggle label="Focus mode" checked={focus} onChange={act.setFocusMode} /></Row>
    </Group>
    <Group title="Power">
      <Row anchor="power" icon={<BatteryMedium size={18} />} title="Battery saver" detail="Really does save power: turns off blur and wallpaper motion. The 84% reading is simulated"><SettingToggle k="batterySaver" label="Battery saver" /></Row>
      <Row icon={<Timer size={18} />} title="Lock when idle"><Select label="Lock when idle" value={String(s.idleLockMinutes)} onChange={(v) => act.updateSettings({ idleLockMinutes: Number(v) })} options={[['0', 'Never'], ['1', 'After 1 minute'], ['5', 'After 5 minutes'], ['15', 'After 15 minutes']].map(([value, label]) => ({ value, label }))} /></Row>
      <Row title="Show lock screen at startup"><SettingToggle k="lockOnStart" label="Show lock screen at startup" /></Row>
    </Group>
    <Group title="Multitasking">
      <Row anchor="multitasking" icon={<AppWindow size={18} />} title="Snap windows" detail="Drag to an edge, or hover the maximise button"><SettingToggle k="snapWindows" label="Snap windows" /></Row>
      <Row icon={<Layers size={18} />} title="Reopen windows after a refresh"><SettingToggle k="restoreWindows" label="Reopen windows after a refresh" /></Row>
    </Group>
    <Group title="Recovery">
      <Row anchor="reset" icon={<RotateCcw size={18} />} title="Reset this desktop" detail="Remove all saved data and start fresh"><Button variant="danger" onClick={() => void resetDesktop()}>Reset</Button></Row>
    </Group>
  </>;
}
const BT = { headphones: Headphones, mouse: Mouse, keyboard: Keyboard, phone: Smartphone };
const PAIRABLE = [{ name: 'Orbit Phone', kind: 'phone' }, { name: 'Drift Earbuds', kind: 'headphones' }, { name: 'Quill Mouse', kind: 'mouse' }] as const;
export function DevicesPage() {
  const d = useSystem((s) => s.device), [scan, setScan] = useState<'off' | 'busy' | 'done'>('off');
  const patch = (bluetoothDevices: typeof d.bluetoothDevices) => setState((s) => ({ device: { ...s.device, bluetoothDevices } }));
  const found = PAIRABLE.filter((p) => !d.bluetoothDevices.some((b) => b.name === p.name));
  return <><p className="set-note">Bluetooth here is simulated. These devices are fictional and nothing is paired with your computer.</p>
    <Group><Row anchor="bluetooth" icon={<Bluetooth size={18} />} title="Bluetooth" detail={d.bluetooth ? 'Discoverable as AETHER-13' : 'Off'}><Toggle label="Bluetooth" checked={d.bluetooth} onChange={act.setBluetooth} /></Row></Group>
    <Group title="Your devices">{d.bluetoothDevices.map((b) => { const I = BT[b.kind]; return <Row key={b.id} icon={<I size={18} />} title={b.name} detail={!d.bluetooth ? 'Bluetooth is off' : b.connected ? 'Connected' : 'Paired'}><Button disabled={!d.bluetooth} onClick={() => patch(d.bluetoothDevices.map((x) => (x.id === b.id ? { ...x, connected: !x.connected } : x)))}>{b.connected ? 'Disconnect' : 'Connect'}</Button><Button variant="ghost" onClick={() => patch(d.bluetoothDevices.filter((x) => x.id !== b.id))}>Remove</Button></Row>; })}{!d.bluetoothDevices.length && <Row title="No devices yet" detail="Look for one below." />}</Group>
    <Group title="Add a device"><Row title={scan === 'busy' ? 'Looking for devices' : 'Find something nearby'} detail="Lists fictional devices"><Button variant="primary" disabled={!d.bluetooth || scan === 'busy'} onClick={() => { setScan('busy'); setTimeout(() => setScan('done'), 1100); }}>{scan === 'busy' ? 'Scanning' : 'Scan'}</Button></Row>
      {scan === 'done' && d.bluetooth && (found.length ? found.map((p) => { const I = BT[p.kind]; return <Row key={p.name} icon={<I size={18} />} title={p.name} detail="Ready to pair"><Button onClick={() => { patch([...d.bluetoothDevices, { id: uid('bt'), name: p.name, kind: p.kind, connected: true }]); act.announce(`${p.name} paired`); }}>Pair</Button></Row>; }) : <Row title="Nothing new found" />)}</Group></>;
}
const NETS: { name: string; detail: string; icon: typeof Wifi }[] = [{ name: 'Aether Lab', detail: 'Secured, excellent signal', icon: Wifi }, { name: 'Northern Lights 5G', detail: 'Secured, good signal', icon: WifiHigh }, { name: 'Quiet Corner Café', detail: 'Open, fair signal', icon: WifiHigh }, { name: 'Lighthouse Guest', detail: 'Open, weak signal', icon: WifiLow }];
export function NetworkPage() {
  const d = useSystem((s) => s.device), [busy, setBusy] = useState<string | null>(null);
  const join = (n: string) => { setBusy(n); setTimeout(() => { setBusy(null); if (getState().device.wifi) act.connectNetwork(n); }, 900); };
  return <><p className="set-note">This panel is a simulation. It can’t see or change your real connection.</p>
    <Group><Row icon={<Wifi size={18} />} title={act.isOnline(d) ? d.network! : 'Not connected'} detail={act.isOnline(d) ? 'Connected, simulated' : d.airplane ? 'Airplane mode is on' : d.wifi ? 'Choose a network below' : 'Wi-Fi is off'}>{act.isOnline(d) && <Button onClick={() => act.connectNetwork(null)}>Disconnect</Button>}</Row>
      <Row anchor="wifi" title="Wi-Fi"><Toggle label="Wi-Fi" checked={d.wifi} onChange={act.setWifi} /></Row><Row anchor="airplane" icon={<Plane size={18} />} title="Airplane mode" detail="Turns off the simulated Wi-Fi and Bluetooth"><Toggle label="Airplane mode" checked={d.airplane} onChange={act.setAirplane} /></Row></Group>
    <Group title="Available networks (fictional)">{d.wifi ? NETS.map((n) => <Row key={n.name} icon={<n.icon size={18} />} title={n.name} detail={d.network === n.name ? 'Connected' : n.detail}>{d.network !== n.name && <Button disabled={!!busy} onClick={() => join(n.name)}>{busy === n.name ? 'Connecting' : 'Connect'}</Button>}</Row>) : <Row title="Turn on Wi-Fi to see networks" />}</Group></>;
}
export function PersonalizationPage() {
  const s = useSystem((x) => x.settings), tb = s.taskbar;
  const bar = (k: 'autoHide' | 'showNetwork' | 'showVolume' | 'showBattery' | 'showWidgets' | 'showAssistant' | 'showDesktops', title: string, detail?: string) => <Row title={title} detail={detail}><Toggle label={title} checked={tb[k]} onChange={(v) => act.updateTaskbar({ [k]: v })} /></Row>;
  return <>
    <Group title="Theme"><Row anchor="theme" stack icon={<Palette size={18} />} title="Choose a theme" detail="Applies to the shell and every app"><ThemePicker /></Row><Row anchor="accent" stack icon={<Sparkles size={18} />} title="Accent color" detail="Marks what’s active, selected or primary"><AccentPicker /></Row></Group>
    <Group title="Background"><Row anchor="wallpaper" stack icon={<Wallpaper size={18} />} title="Wallpaper" detail="Includes pictures from your virtual disk"><WallpaperGallery withPictures /></Row><Row icon={<Image size={18} />} title="Use your own picture" detail="Import it in Photos, then set it as wallpaper"><Button onClick={() => act.openApp('photos')}>Open Photos</Button></Row><Row icon={<Waves size={18} />} title="Living wallpaper" detail="Slow ambient light over the artwork"><SettingToggle k="wallpaperMotion" label="Living wallpaper" /></Row></Group>
    <Group title="Effects"><Row anchor="transparency" icon={<Blend size={18} />} title="Transparency"><SettingToggle k="transparency" label="Transparency" /></Row><Row anchor="animation" icon={<Sparkles size={18} />} title="Animation" detail="Windows, menus and panels"><SettingToggle k="motion" label="Animation" /></Row><Row anchor="corners" icon={<Crop size={18} />} title="Corners"><Segmented label="Corners" value={s.corners} onChange={(corners) => act.updateSettings({ corners })} options={[{ value: 'round', label: 'Round' }, { value: 'soft', label: 'Soft' }, { value: 'square', label: 'Square' }]} /></Row></Group>
    <Group title="Taskbar"><Row anchor="taskbar" icon={<PanelBottom size={18} />} title="Alignment"><Segmented label="Alignment" value={tb.align} onChange={(align) => act.updateTaskbar({ align })} options={[{ value: 'center', label: 'Center' }, { value: 'left', label: 'Left' }]} /></Row><Row title="Size"><Segmented label="Size" value={tb.size} onChange={(size) => act.updateTaskbar({ size })} options={[{ value: 'standard', label: 'Standard' }, { value: 'compact', label: 'Compact' }]} /></Row>{bar('autoHide', 'Hide automatically', 'Move to the bottom edge to bring it back')}{bar('showWidgets', 'Widgets button')}{bar('showDesktops', 'Desktop switcher')}{bar('showAssistant', 'Assistant button')}{bar('showNetwork', 'Network indicator')}{bar('showVolume', 'Volume indicator')}{bar('showBattery', 'Battery indicator')}</Group>
    <Group title="Desktop"><Row anchor="icons" icon={<Grid2x2 size={18} />} title="Show desktop icons"><SettingToggle k="desktopIcons" label="Show desktop icons" /></Row><Row title="Icon size"><Segmented label="Icon size" value={s.iconSize} onChange={(iconSize) => act.updateSettings({ iconSize })} options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }]} /></Row><Row title="Icon positions" detail="Return to the default order"><Button onClick={() => setState({ iconPositions: {} })}>Tidy up</Button></Row></Group>
  </>;
}
