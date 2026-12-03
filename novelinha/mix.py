# -*- coding: utf-8 -*-
"""Trilha sonora completa: diálogos (com reverberação do ambiente e posição
estéreo de quem fala), ambiência, efeitos sonoros sintetizados e música.
Saída: build/audio/mix.wav (48 kHz estéreo)."""
import math, os, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import render, engine as E, people

SR = 48000
rng = np.random.default_rng(42)


# ------------------------------------------------------------------ utilidades
def lp(x, f, order=2):
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x)


def bp(x, f0, f1, order=2):
    return sosfilt(butter(order, [f0, f1], 'band', fs=SR, output='sos'), x)


def put(out, i, s):
    i = max(0, int(i))
    m = min(len(s), len(out) - i)
    if m > 0:
        out[i:i + m] += s[:m]


def env_exp(n, tau):
    return np.exp(-np.arange(n) / (tau * SR))


def noise(n):
    return rng.standard_normal(n)


def pink(n):
    w = noise(n)
    f = np.fft.rfft(w)
    k = np.arange(len(f)); k[0] = 1
    return np.fft.irfft(f / np.sqrt(k), n) * 8


def ir(rt60, predelay=0.012, bright=6000, n=None):
    n = n or int(rt60 * SR * 1.2)
    t = np.arange(n) / SR
    e = np.exp(-6.9 * t / rt60)
    l = lp(noise(n), bright) * e; r = lp(noise(n), bright) * e
    pd = int(predelay * SR)
    L = np.concatenate([np.zeros(pd), l]); R = np.concatenate([np.zeros(pd), r])
    return L / np.sqrt((L ** 2).sum()), R / np.sqrt((R ** 2).sum())


class Bus:
    def __init__(self, dur):
        self.n = int(dur * SR) + SR * 4
        self.x = np.zeros((self.n, 2))

    def add(self, sig, t, gain=1.0, pan=0.0):
        i = int(t * SR)
        if i >= self.n or i + len(sig) <= 0:
            return
        if sig.ndim == 1:
            a = (pan + 1) * math.pi / 4
            sig = np.stack([sig * math.cos(a), sig * math.sin(a)], 1) * math.sqrt(2)
        j0 = max(0, -i); i = max(0, i)
        m = min(len(sig) - j0, self.n - i)
        self.x[i:i + m] += sig[j0:j0 + m] * gain


# ------------------------------------------------------------------ efeitos
def thump(f=90, dur=0.25, tau=0.05, click=0.4, bright=2500):
    n = int(dur * SR); t = np.arange(n) / SR
    body = np.sin(2 * np.pi * f * t * (1 - 0.25 * t / dur)) * env_exp(n, tau)
    body += 0.5 * np.sin(2 * np.pi * f * 2.3 * t) * env_exp(n, tau * 0.6)
    cl = lp(noise(n), bright) * env_exp(n, 0.006) * click
    return body + cl


def sfx_knock(heavy=True, n=3, muffle=False):
    out = np.zeros(int(1.6 * SR))
    for k in range(n):
        s = thump(85 if heavy else 120, 0.35, 0.07, 0.9, 3500) + 0.3 * bp(noise(int(0.35 * SR)), 300, 900) * env_exp(int(0.35 * SR), 0.03)
        if muffle:
            s = lp(s, 500)
        i = int((0.03 + k * 0.27 + rng.uniform(-0.02, 0.02)) * SR)
        put(out, i, s * (1.0 - 0.1 * k))
    return out / np.abs(out).max()


def sfx_step(surface='wood', g=1.0):
    n = int(0.3 * SR)
    if surface == 'wood':
        s = thump(70, 0.3, 0.04, 0.35, 1800) + 0.25 * bp(noise(n), 200, 1200) * env_exp(n, 0.03)
        if rng.random() < 0.4:   # rangido do taco
            t = np.arange(n) / SR
            s += 0.06 * np.sin(2 * np.pi * (500 + 80 * np.sin(t * 30)) * t) * env_exp(n, 0.08)
    else:
        s = thump(110, 0.3, 0.02, 0.9, 6000) + 0.35 * hp(noise(n), 2500) * env_exp(n, 0.012)
    return s * g * rng.uniform(0.75, 1.0)


def sfx_steps(n, rate, surface, muffle=False):
    out = np.zeros(int((n / rate + 0.5) * SR))
    for k in range(n):
        s = sfx_step(surface)
        if muffle:
            s = lp(s, 400) * 1.5
        i = int((k / rate + rng.uniform(-0.03, 0.03) + 0.02) * SR)
        put(out, i, s)
    return out / (np.abs(out).max() + 1e-9)


def sfx_phone_buzz():
    n = int(1.2 * SR); t = np.arange(n) / SR
    gate = ((t % 0.6) < 0.38).astype(float)
    gate = lp(gate, 40)
    motor = np.sign(np.sin(2 * np.pi * 172 * t)) * 0.5 + np.sin(2 * np.pi * 344 * t) * 0.3
    rattle = hp(noise(n), 1500) * (np.sin(2 * np.pi * 172 * t) > 0.8) * 0.4
    s = lp(motor + rattle, 2500) * gate
    return s / np.abs(s).max()


def creak(dur, f0=180, f1=420, rough=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    f = f0 + (f1 - f0) * (0.5 - 0.5 * np.cos(np.pi * t / dur)) + 30 * np.sin(2 * np.pi * 1.7 * t)
    ph = np.cumsum(f) / SR * 2 * np.pi
    stick = (np.sin(2 * np.pi * np.cumsum(f * 0.12) / SR) > 0.2).astype(float)
    s = sum(np.sin(ph * k) / k for k in range(1, 8)) * (0.5 + 0.5 * lp(stick, 60))
    s = bp(s, 250, 3500) + 0.05 * rough * bp(noise(n), 800, 3000)
    a = np.minimum(1, t / 0.05) * np.minimum(1, (dur - t) / 0.2)
    return s * a / (np.abs(s).max() + 1e-9)


def sfx_click(f=3000, tau=0.004, g=1.0):
    n = int(0.08 * SR)
    return (hp(noise(n), f) * env_exp(n, tau) + 0.4 * thump(400, 0.08, 0.01, 0, 3000)) * g


def sfx_door_unlock():
    out = np.zeros(int(0.7 * SR))
    for k, tt in enumerate([0.0, 0.12, 0.35]):
        s = sfx_click(2000 + 800 * k, 0.006, 1.0 - 0.2 * k)
        i = int(tt * SR); put(out, i, s)
    return out / np.abs(out).max()


def sfx_door_open():
    lat = sfx_door_unlock()[:int(0.3 * SR)]
    cr = creak(1.1, 200, 330)
    sw = lp(noise(int(1.2 * SR)), 400) * np.hanning(int(1.2 * SR)) * 0.3
    out = np.zeros(int(1.6 * SR))
    put(out, 0, lat)
    put(out, int(0.15 * SR), cr * 0.6)
    put(out, int(0.2 * SR), sw)
    return out / np.abs(out).max()


def sfx_keys(dur=0.7):
    n = int(dur * SR); out = np.zeros(n)
    for k in range(26):
        f = rng.uniform(3000, 9000); m = int(rng.uniform(0.02, 0.08) * SR)
        t = np.arange(m) / SR
        s = np.sin(2 * np.pi * f * t) * env_exp(m, rng.uniform(0.005, 0.02)) + 0.3 * hp(noise(m), 5000) * env_exp(m, 0.003)
        i = int(rng.uniform(0, dur - 0.1) * SR); out[i:i + m] += s * rng.uniform(0.3, 1)
    return out / np.abs(out).max()


def sfx_key_drop():
    out = sfx_keys(0.5) * 0.6
    out[:int(0.1 * SR)] += thump(300, 0.1, 0.01, 0.6, 5000)
    return out / np.abs(out).max()


def sfx_key_lock():
    n = int(1.2 * SR); out = np.zeros(n)
    sc = bp(noise(int(0.45 * SR)), 1500, 6000) * np.hanning(int(0.45 * SR)) * 0.5
    put(out, 0, sc)
    for tt in (0.6, 0.85):
        s = sfx_click(1500, 0.008, 1.0); put(s, 0, thump(200, 0.08, 0.015, 0, 3000))
        i = int(tt * SR); put(out, i, s)
    return out / np.abs(out).max()


def sfx_paper():
    n = int(0.6 * SR)
    g = np.abs(lp(noise(n), 30)); g /= g.max()
    s = bp(noise(n), 1500, 9000) * g ** 2 * np.hanning(n)
    return s / np.abs(s).max()


def sfx_switch():
    s = sfx_click(1200, 0.005); put(s, 0, 0.5 * thump(900, 0.05, 0.006, 0, 4000))
    return s / np.abs(s).max()


def sfx_boom(dur=3.5):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * 45 * t * (1 - 0.3 * t / dur)) * env_exp(n, 0.9)
    s += 0.6 * lp(noise(n), 200) * env_exp(n, 0.5)
    s += 0.3 * hp(noise(n), 3000) * env_exp(n, 0.02)
    return s / np.abs(s).max()


def sfx_sting(dur=3.0):
    n = int(dur * SR); t = np.arange(n) / SR
    s = 0.7 * sfx_boom(dur)
    for f in (466.2, 493.9, 523.3, 698.5, 739.9):   # cluster dissonante
        vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t)
        ph = np.cumsum(f * vib) / SR * 2 * np.pi
        saw = sum(np.sin(ph * k) / k for k in range(1, 6))
        s += 0.12 * lp(saw, 3000) * np.minimum(1, t / 0.03) * env_exp(n, 1.0)
    return s / np.abs(s).max()


def sfx_buzz_off():
    n = int(1.4 * SR); t = np.arange(n) / SR
    hum = sum(np.sin(2 * np.pi * 120 * k * t) / k for k in range(1, 9))
    gate = (rng.random(n // 800 + 1) > 0.45).repeat(800)[:n].astype(float)
    crackle = hp(noise(n), 3000) * (rng.random(n) > 0.997) * 3
    return (hum * gate * 0.4 + crackle) * np.minimum(1, (1.4 - t) / 0.2)


# ------------------------------------------------------------------ ambiências
def amb_rain(n):
    base = lp(hp(pink(n), 400), 6000) * 0.5
    drops = np.zeros(n)
    idx = rng.integers(0, n, n // 300)
    drops[idx] = rng.uniform(0.2, 1, len(idx))
    drops = bp(fftconvolve(drops, env_exp(400, 0.002))[:n], 1500, 7000) * 0.8
    gust = 0.7 + 0.3 * lp(noise(n), 0.3) / 0.02
    return (base + drops) * np.clip(gust, 0.4, 1.3)


def amb_room(n, hum_f=0, hum_g=0.0, lowcut=60):
    s = lp(hp(pink(n), lowcut), 900) * 0.25
    if hum_f:
        t = np.arange(n) / SR
        s += hum_g * sum(np.sin(2 * np.pi * hum_f * k * t + k) / (k * k) for k in range(1, 7))
    return s


def amb_traffic(n):
    s = lp(pink(n), 300) * 0.6
    t = np.arange(n) / SR
    for k in range(4):   # carros passando
        c = rng.uniform(5, n / SR - 5); w = rng.uniform(2, 4)
        s += lp(noise(n), 500) * np.exp(-((t - c) / w) ** 2) * 0.6
    return s


# ------------------------------------------------------------------ música
def synth_pad(freqs, dur, bright=1200):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.zeros(n)
    for f in freqs:
        for det in (-0.12, 0.0, 0.13):
            ph = 2 * np.pi * f * (1 + det / 100) * t
            s += sum(np.sin(ph * k + rng.uniform(0, 6)) / (k ** 1.3) for k in range(1, 7))
    return lp(s, bright) / (len(freqs) * 3)


def piano_note(f, dur, vel=0.6):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.zeros(n)
    for k in range(1, 10):
        fk = f * k * math.sqrt(1 + 0.0004 * k * k)
        s += np.sin(2 * np.pi * fk * t) * (vel ** (0.5 + k * 0.15)) / k * np.exp(-t * (0.6 + k * 0.45))
    hammer = hp(noise(int(0.01 * SR)), 2000) * 0.05
    s[:len(hammer)] += hammer
    return s * np.minimum(1, (dur - t) / 0.3)


def music_tension(total, gain_fn):
    n = int(total * SR); t = np.arange(n) / SR
    drone = synth_pad([36.7, 73.4, 77.8], total, 500) * 1.2          # Ré grave + Mi bemol (tensão)
    high = synth_pad([587.3, 622.3], total, 2500) * 0.25 * (0.5 + 0.5 * np.sin(2 * np.pi * t / 11))
    beat = np.zeros(n)
    for k in np.arange(0, total, 1.0):   # batida de coração
        for off, g in ((0, 1.0), (0.22, 0.7)):
            s = thump(48, 0.3, 0.07, 0.05, 300) * g
            i = int((k + off) * SR); beat[i:i + len(s)] += s[:max(0, min(len(s), n - i))]
    g = gain_fn(t)
    hb = np.clip((g - 0.6) / 0.4, 0, 1)
    return (drone + high) * g[:None] * 0.5 + beat * hb * 0.45


def music_emotion(total, gain_fn):
    n = int(total * SR)
    out = np.zeros(n)
    # Lá menor - Fá - Dó - Sol, 2,6 s cada, com melodia simples
    chords = [(220.0, 261.6, 329.6), (174.6, 220.0, 261.6), (196.0, 261.6, 329.6), (196.0, 246.9, 293.7)]
    bass = [110.0, 87.3, 130.8, 98.0]
    mel = [659.3, 587.3, 523.3, 493.9, 523.3, 440.0, 392.0, 493.9]
    step = 2.6
    k = 0
    for start in np.arange(0, total, step):
        ci = k % 4
        for j, f in enumerate(chords[ci]):
            s = piano_note(f, step + 1.5, 0.45)
            i = int((start + j * 0.11) * SR); m = min(len(s), n - i)
            if m > 0: out[i:i + m] += s[:m] * 0.5
        s = piano_note(bass[ci], step + 1.5, 0.5); i = int(start * SR); m = min(len(s), n - i)
        if m > 0: out[i:i + m] += s[:m] * 0.6
        for h in range(2):
            s = piano_note(mel[(k * 2 + h) % len(mel)], 1.8, 0.55); i = int((start + h * step / 2 + 0.3) * SR)
            m = min(len(s), n - i)
            if m > 0: out[i:i + m] += s[:m] * 0.45
        k += 1
    pad = synth_pad([220.0, 329.6], total, 900) * 0.25
    t = np.arange(n) / SR
    return (out + pad) * gain_fn(t)


# ------------------------------------------------------------------ montagem
ROOM = {'apto': (0.4, 0.10), 'corredor': (1.1, 0.22), 'porta302': (1.1, 0.22), 'portaria': (0.8, 0.16),
        'dentro302': (0.55, 0.13), 'titulo': (0.5, 0), 'fim': (0.5, 0)}


def speaker_pan(F, ln):
    """Posição estéreo de quem fala, a partir da câmera no meio da fala."""
    if ln['spk'] == 'LEO':
        return 0.0, 1.0
    tm = ln['t'] + ln['dur'] / 2
    sc = F.scene_at(tm)
    p = F.char_pos(ln['spk'], tm, sc)
    if p is None:
        return 0.0, 0.8
    yaw_a, pitch_a = F.camera_tracks()
    f = min(int(tm * render.FPS), len(yaw_a) - 1)
    cx, cz = F.cam_pos(tm)
    cam = E.Camera((cx, 1.65, cz), yaw_a[f], pitch_a[f])
    xc, yc, zc = cam.to_cam((p[0], 1.5, p[1]))
    ang = math.atan2(float(xc), float(zc))
    dist = math.hypot(float(xc), float(zc))
    return max(-0.8, min(0.8, math.sin(ang) * 0.9)), max(0.55, min(1.0, 1.6 / max(dist, 1.0)))


def main():
    F = render.Film()
    tl = F.tl
    total = F.dur + 1.0
    n = int(total * SR)
    dlg = Bus(total); fx = Bus(total); amb = Bus(total); mus = Bus(total)
    irs = {k: ir(max(v[0], 0.2)) for k, v in ROOM.items()}

    # ---- diálogos
    vdir = os.path.join(render.BUILD, 'voices')
    for ln in tl['lines']:
        a, sr = sf.read(os.path.join(vdir, ln['id'] + '.wav'), dtype='float64')
        pan, g = speaker_pan(F, ln)
        if ln['muffled']:
            a = lp(a, 700, 4) * 1.6
            pan = 0.5
        rt, wet = ROOM.get(ln['scene'], (0.5, 0.1))
        if ln['spk'] == 'LEO':
            wet *= 0.5
        L, R = irs[ln['scene']]
        rev = np.stack([fftconvolve(a, L), fftconvolve(a, R)], 1)
        dlg.add(a, ln['t'], g * 1.0, pan)
        dlg.add(rev, ln['t'], wet * g * 0.9)

    # ---- efeitos
    for e in tl['sfx']:
        nm = e['name']; t = e['t']; g = e.get('gain', 1.0); pan = e.get('pan', 0.0)
        sc = e['scene']
        if nm == 'phone_buzz':
            s = sfx_phone_buzz(); gg = 0.35
        elif nm == 'knock_heavy':
            s = sfx_knock(True); gg = 0.9; pan = 0.55
        elif nm == 'knock_wall':
            s = sfx_knock(True, 3, muffle=True); gg = 1.0; pan = 0.7
        elif nm == 'sting':
            s = sfx_sting(); gg = 0.55
        elif nm == 'title_hit':
            s = sfx_boom(4.0); gg = 0.7
        elif nm == 'steps':
            s = sfx_steps(e.get('n', 4), e.get('rate', 2.0), e.get('surface', 'wood')); gg = 0.32
        elif nm == 'ghost_steps':
            s = sfx_steps(e.get('n', 4), 1.4, 'wood', muffle=True); gg = 0.5; pan = -0.5
        elif nm == 'door_unlock':
            s = sfx_door_unlock(); gg = 0.4; pan = 0.4
        elif nm == 'door_open':
            s = sfx_door_open(); gg = 0.45; pan = pan or 0.3
        elif nm == 'door_creak_long':
            s = creak(3.3, 140, 380); gg = 0.45
        elif nm == 'light_buzz_off':
            s = sfx_buzz_off(); gg = 0.25
        elif nm == 'keys_jingle':
            s = sfx_keys(); gg = 0.25
        elif nm == 'key_drop':
            s = sfx_key_drop(); gg = 0.35
        elif nm == 'key_lock':
            s = sfx_key_lock(); gg = 0.4
        elif nm == 'switch_click':
            s = sfx_switch(); gg = 0.35; pan = -0.3
        elif nm == 'paper':
            s = sfx_paper(); gg = 0.25
        else:
            print('efeito desconhecido', nm); continue
        L, R = irs.get(sc, irs['apto'])
        fx.add(s, t, gg * g, pan)
        fx.add(np.stack([fftconvolve(s, L), fftconvolve(s, R)], 1), t, gg * g * ROOM.get(sc, (0, 0.1))[1] * 1.2)

    # ---- ambiências por cena
    for s in tl['scenes']:
        a, b = s['start'], s.get('end', total)
        m = int((b - a) * SR)
        if m <= 0:
            continue
        name = s['name']
        if name == 'apto':
            bed = np.stack([amb_rain(m), amb_rain(m)], 1) * 0.07
            bed += np.stack([amb_room(m, 60, 0.02)] * 2, 1) * 0.5
        elif name in ('corredor', 'porta302'):
            hum = amb_room(m, 120, 0.05)
            bed = np.stack([hum, hum * 0.9 + amb_room(m) * 0.2], 1) * 0.35
        elif name == 'portaria':
            bed = np.stack([amb_traffic(m), amb_traffic(m)], 1) * 0.05 + np.stack([amb_room(m, 60, 0.03)] * 2, 1) * 0.4
        elif name == 'dentro302':
            bed = np.stack([amb_rain(m), amb_rain(m)], 1) * 0.025 + np.stack([amb_room(m)] * 2, 1) * 0.3
        else:
            continue
        fade = np.minimum(1, np.minimum(np.arange(m) / (0.6 * SR), (m - np.arange(m)) / (0.6 * SR)))[:, None]
        amb.add(bed * fade, a)

    # ---- música
    def kgain(name):
        tr = F.tracks.get(name)
        ts = np.arange(0, total, 0.01)
        vals = np.array([tr(x, 0.0) if tr else 0.0 for x in ts], float)
        return lambda t: np.interp(t, ts, vals)
    mus.add(music_tension(total, kgain('music_tension')) * 0.5, 0)
    mus.add(music_emotion(total, kgain('music_emotion')) * 0.55, 0)
    # tema nas cartelas
    for s in tl['scenes']:
        if s['name'] in ('titulo', 'fim'):
            d = s['end'] - s['start']
            p = synth_pad([73.4, 110.0, 146.8], d + 1, 800) * np.hanning(int((d + 1) * SR)) * 0.5
            mus.add(p, s['start'])

    # ---- ducking: música e ambiência abaixam quando há fala
    vo = np.abs(dlg.x).max(1)
    envv = lp(np.minimum(vo * 6, 1.0), 4)
    duck = (1 - 0.45 * np.clip(envv, 0, 1))[:, None]
    mixx = dlg.x * 1.0 + fx.x * 0.9 + amb.x * duck * 0.9 + mus.x * duck * 0.8
    mixx = mixx[:n]
    # limitador simples
    pk = np.abs(mixx).max()
    mixx = np.tanh(mixx / pk * 1.4) * 0.89
    out = os.path.join(render.BUILD, 'audio'); os.makedirs(out, exist_ok=True)
    sf.write(os.path.join(out, 'mix.wav'), mixx.astype(np.float32), SR, subtype='PCM_24')
    print('mix: %.1f s' % (len(mixx) / SR))


if __name__ == '__main__':
    main()
