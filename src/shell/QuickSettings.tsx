import { BatteryMedium, Bluetooth, Moon, MoonStar, Plane, Settings2, Sparkle, Sun, SunDim, Volume2, VolumeX, Wifi, Blend, BellRing } from 'lucide-react';
import type { ReactNode } from 'react';
import * as act from '@/app/actions';
import { useSystem } from '@/app/systemStore';
import { Button, IconButton, Slider } from '@/components/ui';
import { themeById } from '@/services/themes';
import { Panel } from './Panel';

function Tile({ icon, label, detail, on, onClick }: { icon: ReactNode; label: string; detail: string; on: boolean; onClick: () => void }) {
  return <button type="button" className="qs-tile" aria-pressed={on} onClick={onClick}><span className="qs-ic">{icon}</span><span className="grow"><b className="truncate">{label}</b><small className="truncate">{detail}</small></span></button>;
}
function Body() {
  const d = useSystem((s) => s.device), s = useSystem((x) => x.settings);
  const dark = themeById(s.theme).mode === 'dark', onOff = (b: boolean) => (b ? 'On' : 'Off');
  return <>
    <div className="qs-grid">
      <Tile icon={<Wifi size={18} />} label="Wi-Fi" detail={d.wifi ? d.network ?? 'Not connected' : 'Off'} on={d.wifi} onClick={() => act.setWifi(!d.wifi)} />
      <Tile icon={<Bluetooth size={18} />} label="Bluetooth" detail={d.bluetooth ? `${d.bluetoothDevices.filter((b) => b.connected).length} connected` : 'Off'} on={d.bluetooth} onClick={() => act.setBluetooth(!d.bluetooth)} />
      <Tile icon={<Plane size={18} />} label="Airplane mode" detail={onOff(d.airplane)} on={d.airplane} onClick={() => act.setAirplane(!d.airplane)} />
      <Tile icon={<MoonStar size={18} />} label="Focus mode" detail={d.focusMode ? 'Toasts silenced' : 'Off'} on={d.focusMode} onClick={() => act.setFocusMode(!d.focusMode)} />
      <Tile icon={<Blend size={18} />} label="Transparency" detail={onOff(s.transparency)} on={s.transparency} onClick={() => act.updateSettings({ transparency: !s.transparency })} />
      <Tile icon={dark ? <Moon size={18} /> : <Sun size={18} />} label="Dark theme" detail={themeById(s.theme).name} on={dark} onClick={act.toggleThemeMode} />
      <Tile icon={<SunDim size={18} />} label="Night light" detail={onOff(s.nightLight)} on={s.nightLight} onClick={() => act.updateSettings({ nightLight: !s.nightLight })} />
      <Tile icon={<BellRing size={18} />} label="Interface sounds" detail={onOff(s.sounds)} on={s.sounds} onClick={() => act.updateSettings({ sounds: !s.sounds })} />
    </div>
    <div className="qs-sliders">
      <div className="row"><IconButton label={s.muted ? 'Unmute' : 'Mute'} on={s.muted} onClick={() => act.updateSettings({ muted: !s.muted })}>{s.muted || !s.volume ? <VolumeX size={18} /> : <Volume2 size={18} />}</IconButton><Slider label="Volume" value={s.muted ? 0 : s.volume} valueText={`${s.volume}%`} onChange={act.setVolume} /><span className="num qs-val">{s.muted ? 0 : s.volume}</span></div>
      <div className="row"><span className="icon-btn" aria-hidden><Sun size={18} /></span><Slider label="Desktop brightness" min={20} value={s.brightness} valueText={`${s.brightness}%`} onChange={(brightness) => act.updateSettings({ brightness })} /><span className="num qs-val">{s.brightness}</span></div>
    </div>
    <footer className="panel-foot"><span className="muted row"><BatteryMedium size={18} />84%, simulated</span><Button variant="ghost" onClick={() => act.openApp('settings')}><Settings2 size={16} />All settings</Button></footer>
    <p className="qs-note"><Sparkle size={12} aria-hidden />These controls affect this desktop only, never your hardware.</p>
  </>;
}
export const QuickSettings = () => <Panel id="quick" label="Quick settings" className="panel-quick">{() => <Body />}</Panel>;
