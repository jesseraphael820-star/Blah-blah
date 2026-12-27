import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { dismissToast } from '@/app/actions';
import { appName, runCommand } from '@/app/commands';
import { useSystem } from '@/app/systemStore';
import type { SystemNotification } from '@/app/systemTypes';
import { AppIcon, LogoMark } from '@/components/icons/AppIcons';
import { Button, IconButton } from '@/components/ui';

export const SourceIcon = ({ source, size = 20 }: { source: SystemNotification['source']; size?: number }) => (source === 'system' ? <LogoMark size={size} /> : <AppIcon id={source} size={size} />);
function Toast({ n }: { n: SystemNotification }) {
  const [hold, setHold] = useState(false);
  useEffect(() => { if (hold) return; const t = setTimeout(() => dismissToast(n.id), n.action ? 7000 : 4500); return () => clearTimeout(t); }, [hold, n]);
  return (
    <div className="toast glass" onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <SourceIcon source={n.source} size={28} />
      <div className="grow"><small>{appName(n.source)}</small><strong>{n.title}</strong><p>{n.body}</p>{n.action && <Button onClick={() => { runCommand(n.action!.command); dismissToast(n.id); }}>{n.action.label}</Button>}</div>
      <IconButton small label="Dismiss" onClick={() => dismissToast(n.id)}><X size={14} /></IconButton>
    </div>
  );
}
export function Toasts() {
  const ids = useSystem((s) => s.toasts), all = useSystem((s) => s.notifications), panel = useSystem((s) => s.panel);
  if (panel === 'notifications' || panel === 'quick' || panel === 'assistant') return null;
  return <div className="toasts">{ids.map((id) => { const n = all.find((x) => x.id === id); return n && <Toast key={id} n={n} />; })}</div>;
}
