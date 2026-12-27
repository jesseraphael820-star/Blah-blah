import { Power } from 'lucide-react';
import { useEffect, useState } from 'react';
import { powerOn } from '@/app/actions';
import { getState, setState } from '@/app/systemStore';
import type { Phase } from '@/app/systemTypes';
import { LogoMark } from '@/components/icons/AppIcons';
import { playSound } from '@/services/sound';

const DURATION = 1500;
export function BootScreen() {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const finish = () => { setLeaving(true); playSound('startup'); setState({ phase: getState().settings.lockOnStart ? 'lock' : 'desktop' }); };
    const t = setTimeout(finish, DURATION);
    const skip = () => { clearTimeout(t); finish(); };
    window.addEventListener('keydown', skip); window.addEventListener('pointerdown', skip);
    return () => { clearTimeout(t); window.removeEventListener('keydown', skip); window.removeEventListener('pointerdown', skip); };
  }, []);
  return (
    <div className="screen boot" data-leaving={leaving || undefined} role="status" aria-label="Starting Windows 13 concept">
      <div className="boot-mark" style={{ '--mark': `url("${import.meta.env.BASE_URL}logo.svg")` } as React.CSSProperties}><LogoMark size={104} /><i className="boot-sweep" /></div>
      <div className="boot-bar"><i style={{ animationDuration: `${DURATION - 150}ms` }} /></div>
      <p>Click or press any key to skip</p>
    </div>
  );
}
export function PowerScreen({ phase }: { phase: Extract<Phase, 'shutdown' | 'restart' | 'off'> }) {
  if (phase !== 'off') return <div className="screen power" role="status"><i className="spinner" /><p>{phase === 'restart' ? 'Restarting' : 'Shutting down'}</p></div>;
  return (
    <div className="screen power off">
      <button type="button" className="power-btn" autoFocus aria-label="Power on" onClick={powerOn}><Power size={34} strokeWidth={1.6} /></button>
      <p>The simulation is off. Press the button to start it again.</p>
    </div>
  );
}
