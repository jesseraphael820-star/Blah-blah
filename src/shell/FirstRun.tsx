import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useState } from 'react';
import * as act from '@/app/actions';
import { setState, useSystem } from '@/app/systemStore';
import { LogoMark } from '@/components/icons/AppIcons';
import { Button, useFocusTrap } from '@/components/ui';
import { AccentPicker, ThemePicker, WallpaperGallery } from '@/components/ui/Pickers';
import { Toggle } from '@/components/ui';

const STEPS = ['Welcome', 'Appearance', 'Accent', 'Wallpaper', 'Motion', 'Finish'];
/** Six short steps applied live, so the preview is the real desktop behind the card. */
export default function FirstRun() {
  const [step, setStep] = useState(0), s = useSystem((x) => x.settings), ref = useFocusTrap(true, '.btn.primary');
  const finish = () => setState({ phase: 'desktop', setupDone: true, welcomed: true });
  const body = [
    <div className="fr-hero" key="0"><LogoMark size={84} /><h1>Welcome to Windows 13</h1><p>An unofficial concept built around the Aether design language. Set it up in a minute, or skip and use the defaults.</p></div>,
    <div key="1"><h1>Choose an appearance</h1><p>Themes restyle the shell and every app.</p><ThemePicker /></div>,
    <div key="2"><h1>Pick an accent</h1><p>One color drives every highlight. Any color works, and text on top adjusts to stay readable.</p><AccentPicker /></div>,
    <div key="3"><h1>Set the scene</h1><p>Six original wallpapers. You can import your own from Photos later.</p><WallpaperGallery /></div>,
    <div key="4"><h1>How much motion?</h1><p>Your device’s reduced-motion preference is always respected.</p>
      <label className="fr-row"><span className="grow">Reduce motion<small>Windows and panels appear without travelling</small></span><Toggle label="Reduce motion" checked={!s.motion} onChange={(v) => act.updateSettings({ motion: !v })} /></label>
      <label className="fr-row"><span className="grow">Living wallpaper<small>Slow, ambient light over the artwork</small></span><Toggle label="Living wallpaper" checked={s.wallpaperMotion} onChange={(v) => act.updateSettings({ wallpaperMotion: v })} /></label></div>,
    <div className="fr-hero" key="5"><span className="fr-check"><Check size={40} /></span><h1>You’re ready</h1><p>Your choices are saved in this browser. Change anything in Settings, or ask the assistant.</p></div>,
  ];
  return (
    <div className="screen setup"><div ref={ref} className="fr-card glass" role="dialog" aria-label="Set up Windows 13 concept" tabIndex={-1}>
      <ol className="fr-steps" aria-label="Progress">{STEPS.map((n, i) => <li key={n} aria-current={i === step ? 'step' : undefined} data-done={i <= step || undefined}><span className="sr-only">{n}</span></li>)}</ol>
      <div className="fr-body scroll" key={step}>{body[step]}</div>
      <footer>{step > 0 ? <Button variant="ghost" onClick={() => setStep(step - 1)}><ArrowLeft size={15} />Back</Button> : <Button variant="ghost" onClick={finish}>Skip setup</Button>}
        <span className="grow" />{step > 0 && step < 5 && <Button variant="ghost" onClick={finish}>Skip the rest</Button>}<Button variant="primary" onClick={() => (step === 5 ? finish() : setStep(step + 1))}>{step === 0 ? 'Get started' : step === 5 ? 'Go to desktop' : 'Next'}<ArrowRight size={15} /></Button></footer>
    </div></div>
  );
}
