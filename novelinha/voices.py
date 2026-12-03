# -*- coding: utf-8 -*-
"""Gera todas as falas (TTS neural Kokoro, PT-BR) e os dados de lip-sync.

Saída em build/voices/: <id>.wav (48 kHz mono) e voices.json com duração
e, por frame (60 fps), abertura da boca e "arredondamento" (vogais o/u vs i/e).
"""
import json, os, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import resample_poly, butter, sosfilt

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import script
from kokoro_pt import synth

OUT = os.path.join(HERE, 'build', 'voices')
SR = 48000


def trim(a, thr=0.012, pad=0.04):
    env = np.convolve(np.abs(a), np.ones(240) / 240, 'same')
    idx = np.where(env > thr)[0]
    if len(idx) == 0:
        return a
    s = max(0, idx[0] - int(pad * SR)); e = min(len(a), idx[-1] + int(pad * SR))
    return a[s:e]


def pitch_shift(a, semis):
    if abs(semis) < 0.01:
        return a
    src = os.path.join(OUT, '_ps_in.wav'); dst = os.path.join(OUT, '_ps_out.wav')
    sf.write(src, a, SR)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-af',
                    f'rubberband=pitch={2 ** (semis / 12):.5f}:formant=preserved', dst], check=True)
    b, _ = sf.read(dst, dtype='float32')
    return b


def lipsync(a):
    """Abertura da boca (0..1) e arredondamento (0..1) a 60 fps."""
    hop = SR // script.FPS
    n = len(a) // hop + 1
    sos = butter(4, [300, 3400], 'bandpass', fs=SR, output='sos')
    v = sosfilt(sos, a)
    openv = np.zeros(n); roundv = np.zeros(n)
    for i in range(n):
        seg = v[i * hop: i * hop + hop * 2]
        if len(seg) < 64:
            continue
        rms = np.sqrt(np.mean(seg ** 2))
        openv[i] = rms
        spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
        f = np.fft.rfftfreq(len(seg), 1 / SR)
        lo = spec[(f > 250) & (f < 1000)].sum(); hi = spec[(f > 1500) & (f < 3500)].sum()
        roundv[i] = lo / (lo + hi + 1e-9)
    ref = np.percentile(openv[openv > 0], 95) if np.any(openv > 0) else 1
    openv = np.clip(openv / (ref + 1e-9), 0, 1) ** 0.8
    # suaviza um pouco (músculos não teleportam) mas mantém ataques
    sm = np.copy(openv)
    for i in range(1, n):
        k = 0.65 if openv[i] > sm[i - 1] else 0.35
        sm[i] = sm[i - 1] + k * (openv[i] - sm[i - 1])
    roundv = np.convolve(roundv, np.ones(5) / 5, 'same')
    return sm.round(3).tolist(), roundv.round(3).tolist()


def main():
    os.makedirs(OUT, exist_ok=True)
    meta_path = os.path.join(OUT, 'voices.json')
    meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
    tl = script.build_timeline({})
    todo = {r['id']: r for r in tl['requests']}
    for lid, r in todo.items():
        wav = os.path.join(OUT, lid + '.wav')
        if lid in meta and os.path.exists(wav):
            continue
        c = script.CAST[r['spk']]
        a, sr, ps = synth(r['text'], c['voice'], c['speed'] * r['speed'])
        a = resample_poly(a, SR, sr).astype(np.float32)
        a = pitch_shift(a, c['pitch'])
        a = trim(a)
        a = a / (np.sqrt(np.mean(a ** 2)) + 1e-9) * 0.08     # mesmo nível RMS
        a = np.clip(a, -0.98, 0.98)
        sf.write(wav, a, SR)
        o, rd = lipsync(a)
        meta[lid] = dict(spk=r['spk'], text=r['text'], dur=len(a) / SR, open=o, round=rd, ps=ps)
        print(f'{r["spk"]:8s} {len(a)/SR:5.2f}s  {r["text"]}')
    json.dump(meta, open(meta_path, 'w'))
    tl = script.build_timeline({k: v['dur'] for k, v in meta.items()})
    print('duração total: %.1f s' % tl['duration'])


if __name__ == '__main__':
    main()
