import { BatteryMedium, MoonStar, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { isOnline, unlock } from '@/app/actions';
import { useLocale, useNow, usePresence, useTimeFormat } from '@/app/hooks';
import { useSystem } from '@/app/systemStore';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui';

export function LockScreen({ open }: { open: boolean }) { const state = usePresence(open, 380); return state && <Lock leaving={state === 'closing'} />; }
function Lock({ leaving }: { leaving: boolean }) {
  const now = useNow('minute'), time = useTimeFormat(), locale = useLocale(), name = useSystem((s) => s.settings.userName), device = useSystem((s) => s.device), unread = useSystem((s) => s.notifications.filter((n) => !n.read).length);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus(); }, []);
  return (
    <div className="screen lock" data-leaving={leaving || undefined} role="dialog" aria-label="Lock screen" inert={leaving} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); unlock(); } }} onDoubleClick={unlock}>
      <div className="lock-time"><h1 className="num">{time(now).replace(/\s?[AP]M$/i, '')}</h1><p>{now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
      <div className="lock-user"><Avatar size={64} /><strong>{name}</strong><Button ref={btn} variant="primary" onClick={unlock}>Unlock desktop</Button><small>No password needed. This is a simulation.</small></div>
      <div className="lock-status"><span>{unread ? `${unread} unread notification${unread > 1 ? 's' : ''}` : 'No new notifications'}</span>{device.focusMode && <MoonStar size={17} aria-label="Focus mode on" />}{isOnline(device) ? <Wifi size={17} aria-label="Simulated Wi-Fi connected" /> : <WifiOff size={17} aria-label="Offline" />}<BatteryMedium size={20} aria-label="Simulated battery 84%" /></div>
    </div>
  );
}
