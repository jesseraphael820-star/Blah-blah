/** Three short original pieces, synthesized on demand with OfflineAudioContext. No audio files ship with the app. */
export interface TrackDef { id: string; title: string; artist: string; note: string; hue: [string, string] }
export const TRACKS: TrackDef[] = [
  { id: 'glass-tide', title: 'Glass Tide', artist: 'Aether Sound Lab', note: 'Slow bells over a warm pad', hue: ['#36d6d0', '#4a63d8'] },
  { id: 'low-orbit', title: 'Low Orbit', artist: 'Aether Sound Lab', note: 'A steady arpeggio in a minor key', hue: ['#8b5fd6', '#d9405a'] },
  { id: 'first-light', title: 'First Light', artist: 'Aether Sound Lab', note: 'Open chords for early mornings', hue: ['#f0b429', '#f08a5d'] },
];
const RATE = 32000, hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const SCORES: Record<string, { bpm: number; chords: number[][]; arp: number[]; pluck: OscillatorType; decay: number; bass: boolean }> = {
  'glass-tide': { bpm: 66, chords: [[50, 57, 62, 66], [47, 54, 62, 66], [43, 55, 59, 66], [45, 57, 61, 64]], arp: [3, 1, 2, 3], pluck: 'sine', decay: 2.6, bass: false },
  'low-orbit': { bpm: 104, chords: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]], arp: [0, 1, 2, 3, 2, 1, 3, 2], pluck: 'triangle', decay: 0.42, bass: true },
  'first-light': { bpm: 84, chords: [[48, 55, 64, 71], [53, 60, 64, 69], [45, 55, 60, 64], [43, 59, 62, 69]], arp: [1, 3, 2, 3], pluck: 'triangle', decay: 1.2, bass: true },
};
const cache = new Map<string, Promise<string>>();
export function trackUrl(id: string): Promise<string> {
  const hit = cache.get(id);
  if (hit) return hit;
  const p = render(id).then((b) => URL.createObjectURL(b));
  p.catch(() => cache.delete(id));
  cache.set(id, p);
  return p;
}
async function render(id: string): Promise<Blob> {
  const s = SCORES[id];
  if (!s) throw new Error('Unknown track');
  const beat = 60 / s.bpm, bar = beat * 4, bars = 12, len = bars * bar + 3, ac = new OfflineAudioContext(2, Math.ceil(len * RATE), RATE);
  const out = ac.createGain(), delay = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain();
  out.gain.value = 0.85; delay.delayTime.value = beat * 0.75; fb.gain.value = 0.38; wet.gain.value = 0.32;
  out.connect(ac.destination); delay.connect(fb).connect(delay); delay.connect(wet).connect(out);
  const note = (m: number, t: number, dur: number, g: number, type: OscillatorType, attack: number, pan = 0, send = false) => {
    const o = ac.createOscillator(), a = ac.createGain(), pn = ac.createStereoPanner();
    o.type = type; o.frequency.value = hz(m); o.detune.value = Math.sin(m * 7 + t) * 4; pn.pan.value = pan;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + attack); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(a).connect(pn); pn.connect(out); if (send) pn.connect(delay);
    o.start(t); o.stop(t + dur + 0.05);
  };
  for (let b = 0; b < bars; b++) {
    const chord = s.chords[b % 4], t0 = b * bar;
    chord.forEach((m, i) => note(m, t0, bar * 1.25, 0.045, 'sine', bar * 0.35, (i - 1.5) * 0.3));
    if (s.bass && b >= 2) [0, 2.5].forEach((q) => note(chord[0] - 12, t0 + q * beat, beat * 1.3, 0.13, 'sine', 0.02));
    if (b >= 1 && b < bars - 1) { const div = 4 / s.arp.length; s.arp.forEach((n, i) => note(chord[n] + 12, t0 + i * div * beat, s.decay, 0.075, s.pluck, 0.006, Math.sin(i * 2 + b) * 0.5, true)); }
  }
  return wav(await ac.startRendering());
}
function wav(buf: AudioBuffer): Blob {
  const n = buf.length, L = buf.getChannelData(0), R = buf.getChannelData(1), v = new DataView(new ArrayBuffer(44 + n * 4)), str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  return new Blob([v], { type: 'audio/wav' });
}
