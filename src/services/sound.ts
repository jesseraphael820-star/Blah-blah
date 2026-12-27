import { getState } from '@/app/systemStore';

/** Tiny synthesized interface sounds. Off until the user enables them in Settings or Quick Settings. */
type Sound = 'startup' | 'notify' | 'open' | 'close' | 'error' | 'toggle' | 'timer';
let ctx: AudioContext | null = null;
export function audioContext(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  return ctx;
}
/** [frequency, start (s), length (s), gain] */
const VOICES: Record<Sound, [number, number, number, number][]> = {
  startup: [[294, 0, 1.4, 0.10], [440, 0.09, 1.4, 0.09], [659, 0.2, 1.6, 0.07], [988, 0.34, 1.7, 0.04]],
  notify: [[784, 0, 0.32, 0.09], [1175, 0.085, 0.42, 0.06]],
  open: [[523, 0, 0.13, 0.05], [784, 0.03, 0.15, 0.035]],
  close: [[587, 0, 0.12, 0.04], [392, 0.03, 0.15, 0.04]],
  error: [[233, 0, 0.26, 0.11], [220, 0.12, 0.32, 0.10]],
  toggle: [[880, 0, 0.055, 0.045]],
  timer: [[880, 0, 0.3, 0.12], [1109, 0.18, 0.3, 0.1], [880, 0.6, 0.3, 0.12], [1109, 0.78, 0.5, 0.1]],
};
export const outputLevel = () => { const { muted, volume } = getState().settings; return muted ? 0 : volume / 100; };
export function playSound(name: Sound): void {
  const level = outputLevel();
  if (!getState().settings.sounds || !level) return;
  const ac = audioContext();
  if (!ac) return;
  for (const [f, at, len, g] of VOICES[name]) {
    const osc = ac.createOscillator(), amp = ac.createGain(), t = ac.currentTime + at;
    osc.type = name === 'error' ? 'triangle' : 'sine';
    osc.frequency.value = f;
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(g * level, t + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(amp).connect(ac.destination);
    osc.start(t); osc.stop(t + len + 0.02);
  }
}
