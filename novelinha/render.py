# -*- coding: utf-8 -*-
"""Renderiza "A Chave do 302" em 3840x2160 a 60 fps.

uso:
  python3 render.py --still T [T ...]        quadros de teste (PNG, 1920x1080)
  python3 render.py --workers 4              filme inteiro em segmentos MP4
"""
import argparse, json, math, os, subprocess, sys, time
import numpy as np
import skia

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import script, engine as E, sets, people

FPS = script.FPS
OUTW, OUTH = 3840, 2160
DW, DH = E.DW, E.DH
EYE = 1.65
BAR = 54           # tarjas de cinema (em px de 1080p)
BUILD = os.path.join(HERE, 'build')


# ------------------------------------------------------------------ dados
def load():
    meta = json.load(open(os.path.join(BUILD, 'voices', 'voices.json')))
    tl = script.build_timeline({k: v['dur'] for k, v in meta.items()})
    return tl, meta


def smooth(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def _num(v):
    return isinstance(v, (int, float)) or (isinstance(v, tuple) and all(isinstance(x, (int, float)) for x in v))


def _lerp(a, b, u):
    if isinstance(b, tuple):
        if not isinstance(a, tuple) or len(a) != len(b):
            return b
        return tuple(x + (y - x) * u for x, y in zip(a, b))
    if not isinstance(a, (int, float)):
        return b
    return a + (b - a) * u


class Track:
    """Valores animados: cada chave (t, valor, duração) interpola suavemente
    a partir do valor que a trilha tinha naquele instante."""

    def __init__(self, keys):
        import bisect
        self.keys = sorted(keys, key=lambda k: k[0])
        self.times = [k[0] for k in self.keys]
        self.starts = []
        for i, (kt, v, e) in enumerate(self.keys):
            self.starts.append(self._eval(i - 1, kt) if i > 0 else None)

    def _eval(self, i, t):
        if i < 0:
            return None
        kt, v, ease = self.keys[i]
        s = self.starts[i]
        if s is None or not _num(v) or not _num(s) or ease <= 0:
            return v
        return _lerp(s, v, smooth((t - kt) / ease))

    def __call__(self, t, default=0.0):
        import bisect
        i = bisect.bisect_right(self.times, t) - 1
        if i < 0:
            return default
        return self._eval(i, t)


class Film:
    def __init__(self):
        self.tl, self.meta = load()
        self.dur = self.tl['duration']
        self.nframes = int(math.ceil(self.dur * FPS))
        self.tracks = {k: Track(v) for k, v in self.tl['keys'].items()}
        self.scenes = self.tl['scenes']
        self.lines = self.tl['lines']
        self._sets = {}
        self._cam = None

    def k(self, name, t, default=0.0):
        tr = self.tracks.get(name)
        return tr(t, default) if tr else default

    def scene_at(self, t):
        for s in self.scenes:
            if s['start'] <= t < s.get('end', 1e9):
                return s
        return self.scenes[-1]

    def get_set(self, name):
        key = 'corredor' if name == 'porta302' else name
        if key not in self._sets:
            self._sets.clear()
            self._sets[key] = sets.BUILDERS[name]()
        return self._sets[key]

    # --------------------------------------------------- posições
    def char_pos(self, who, t, sc):
        p = self.k('pos:' + who, t, None)
        chars = sc['info'].get('chars', {})
        if p is None or not self._pos_in_scene(who, sc):
            p = chars.get(who)
        return p

    def _pos_in_scene(self, who, sc):
        tr = self.tracks.get('pos:' + who)
        if not tr:
            return False
        return any(sc['start'] - 1e-6 <= kt < sc.get('end', 1e9) for kt in tr.times)

    def cam_pos(self, t):
        p = self.k('pos:cam', t, (0.0, 0.0))
        return p

    # --------------------------------------------------- câmera (pré-calculada)
    def camera_tracks(self):
        if self._cam is not None:
            return self._cam
        tr = self.tracks['cam_look']
        yaw = np.zeros(self.nframes); pitch = np.zeros(self.nframes)
        cur_y, cur_p = 0.0, 0.0
        active = -1; sy = sp = 0.0
        for f in range(self.nframes):
            t = f / FPS
            import bisect
            i = bisect.bisect_right(tr.times, t) - 1
            if i >= 0:
                kt, v, ease = tr.keys[i]
                if i != active:
                    active = i; sy, sp = cur_y, cur_p
                ty, tp = self.resolve_look(v, t)
                # menor caminho angular
                while ty - sy > 180: ty -= 360
                while ty - sy < -180: ty += 360
                u = smooth((t - kt) / ease) if ease > 0 else 1.0
                cur_y = sy + (ty - sy) * u
                cur_p = sp + (tp - sp) * u
            yaw[f] = cur_y; pitch[f] = cur_p
        self._cam = (yaw, pitch)
        return self._cam

    def resolve_look(self, v, t):
        if v[0] == 'ang':
            return v[1], v[2]
        sc = self.scene_at(t)
        p = self.char_pos(v[1], t, sc)
        cx, cz = self.cam_pos(t)
        if p is None:
            return 0.0, 0.0
        H = people.STYLE[v[1]]['H'] / 100.0
        y, pch = E.look_angles((cx, EYE, cz), (p[0], H - 0.14, p[1]))
        return y, pch - 3.0

    # --------------------------------------------------- falas
    def speaking(self, t):
        """{personagem: (linha, abertura, arredondamento)} para quem fala em t."""
        out = {}
        for ln in self.lines:
            if ln['t'] <= t < ln['t'] + ln['dur']:
                m = self.meta[ln['id']]
                i = int((t - ln['t']) * FPS)
                o = m['open'][min(i, len(m['open']) - 1)]
                r = m['round'][min(i, len(m['round']) - 1)]
                out[ln['spk']] = (ln, o, r)
        return out

    def last_line(self, who, t, within=3.0):
        best = None
        for ln in self.lines:
            if ln['spk'] == who and ln['t'] <= t and t - (ln['t'] + ln['dur']) < within:
                best = ln
        return best

    def last_speaker(self, t):
        best = None
        for ln in self.lines:
            if ln['t'] <= t:
                best = ln
        return best


# ------------------------------------------------------------------ iluminação por cena
def flicker(t, seed, rate=1.0):
    v = math.sin(t * 3.1 * rate + seed) + math.sin(t * 7.7 * rate + seed * 2) + math.sin(t * 13.3 * rate + seed * 3)
    return v / 3


def scene_gains(F, sc, t, S):
    n = sc['name']
    g = {}
    if n == 'apto':
        ph = F.k('phone', t)
        g['phone'] = 0.15 + 0.85 * ph
        g['city'] = 1.0
        g['hall'] = F.k('hall_light', t)
    elif n in ('corredor', 'porta302'):
        hard = F.k('flicker_hard', t)
        for i in range(5):
            base = 1.0
            if i == 1:   # a lâmpada perto do 302 está ruim
                base = 0.85 + 0.15 * flicker(t, 3, 2)
                if (t * 2.3) % 7.0 < 0.18:
                    base = 0.15
            if hard > 0.5:
                base = 0.05 if (int(t * 17) % 5) else 0.8
            if n == 'porta302':
                base *= 0.8
            g['fluo%d' % i] = base
        g['cida'] = F.k('cida_door', t) if n == 'corredor' else 0.0
        g['candle'] = F.k('door302', t) * (0.85 + 0.2 * flicker(t, 1, 3)) if n == 'porta302' else 0.0
    elif n == 'portaria':
        g.update(ceil=1.0, desk=1.0, cctv=0.9 + 0.1 * flicker(t, 2, 4), city=1.0)
    elif n == 'dentro302':
        g['candle'] = 0.9 + 0.25 * flicker(t, 5, 4)
        g['lamp'] = F.k('lamp', t)
        g['hall'] = 1.0
        g['city'] = 1.0
    return g


def light_at(S, gains, pos, normal):
    lin = S.ambient.copy()
    for L in S.lights:
        d = L.pos - pos
        dist = np.linalg.norm(d) + 1e-6
        lam = max(0.0, float(np.dot(normal, d / dist))) * 0.7 + 0.3
        att = 1.0 / (1.0 + (dist / L.radius) ** 2)
        lin = lin + L.color * lam * att * L.intensity * gains.get(L.group, 1.0)
    c = 1 - np.exp(-lin * 1.6)
    return np.clip(c ** (1 / 2.0), 0, 1)


# ------------------------------------------------------------------ desenho de personagens
CHAR_KEY_SIDE = {'apto': 1, 'corredor': -1, 'porta302': -1, 'portaria': -1, 'dentro302': 1}


def blink_at(t, seed):
    period = 3.2 + (seed % 5) * 0.45
    ph = (t + seed * 0.77) % period
    if ph < 0.16:
        return math.sin(ph / 0.16 * math.pi)
    # piscada dupla de vez em quando
    if seed % 3 == 0 and 0.3 < ph < 0.44:
        return math.sin((ph - 0.3) / 0.14 * math.pi)
    return 0.0


def visible_chars(F, sc, t):
    n = sc['name']
    chars = list(sc['info'].get('chars', {}).keys())
    out = []
    for w in chars:
        if n == 'apto' and F.k('visible', t) < 0.5:
            continue
        if n == 'dentro302':
            if F.k('visible', t) < 0.5:
                continue
            if w == 'OSVALDO' and F.k('osv_visible', t) < 0.5:
                continue
        if n == 'corredor' and w == 'CIDA' and F.k('cida_door', t) < 0.4:
            continue
        out.append(w)
    return out


NAMES = [('Dona Cida', 'CIDA'), ('Seu Osvaldo', 'OSVALDO'), ('Rafa', 'RAFA'), ('Léo', 'LEO'), ('Marina', 'MARINA')]


def addressee(F, ln, who, screen):
    """Com quem a personagem está falando: nome no começo da fala, ou quem falou antes."""
    head = ln['text'][:14]
    for nm, code in NAMES:
        if head.startswith(nm) and code != who:
            return code
    prev = None
    for l2 in F.lines:
        if l2['t'] >= ln['t'] - 0.01:
            break
        if l2['spk'] != who and l2['scene'] == ln['scene']:
            prev = l2['spk']
    if prev and (prev in screen or prev == 'LEO'):
        return prev
    return 'LEO'


def char_state(F, sc, who, t, speak, screen, cam_screen_x):
    st = dict(t=t, open=0.0, round=0.0, talk=0.0, laugh=0.0, mood='neutral', nod=0.0, walk=0.0)
    seed = sum(map(ord, who))
    if who in speak:
        ln, o, r = speak[who]
        st.update(open=o, round=r, talk=1.0, mood=ln['mood'] or 'neutral', laugh=1.0 if ln['laugh'] else 0.0)
        st['nod'] = o * 0.6 * math.sin(t * 8.3 + seed) + (math.sin(t * 22) * 0.7 * o if ln['laugh'] else 0)
    else:
        ln = F.last_line(who, t, 2.5)
        if ln is not None:
            st['mood'] = ln['mood'] or 'neutral'
            if ln['laugh']:
                st['mood'] = 'smile'
    # reações de quem escuta
    for spk, (ln, o, r) in speak.items():
        if spk == who:
            continue
        if ln['laugh'] and who in ('RAFA', 'MARINA', 'OSVALDO') and st['talk'] == 0:
            st['mood'] = 'smile'
        if ln['mood'] == 'joke' and who == 'MARINA' and sc['name'] == 'apto':
            st['mood'] = 'angry'
        if ln['mood'] == 'joke' and who == 'CIDA':
            st['mood'] = 'angry'
    if sc['name'] == 'dentro302' and F.k('music_emotion', t) > 0.3 and st['talk'] == 0 and who != 'RAFA':
        st['mood'] = 'smile' if who in ('CIDA', 'OSVALDO') else 'cry_laugh'
    st['blink'] = blink_at(t, seed) if st['laugh'] == 0 else 0.0
    st['startle'] = F.k('startle', t)
    # para onde olhar
    gp = F.k('gaze_pt', t, None)
    sx = screen[who][0]
    if gp is not None and isinstance(gp, tuple):
        tx = screen.get('_gaze', (sx, 0))[0]
    else:
        target = None
        if who in speak:
            target = addressee(F, speak[who][0], who, screen)
        else:
            others = [s for s in speak if s != who]
            if others:
                target = others[0]
            else:
                ls = F.last_speaker(t)
                target = ls['spk'] if ls and ls['spk'] != who else 'LEO'
        tx = cam_screen_x if target == 'LEO' or target not in screen else screen[target][0]
    hy = max(-0.85, min(0.85, (tx - sx) / 520.0))
    st['hy'] = hy
    st['gx'] = max(-1, min(1, hy * 1.2))
    st['key_side'] = CHAR_KEY_SIDE.get(sc['name'], -1)
    st['walk'] = F.k('char_walk', t) if sc['name'] == 'corredor' else 0.0
    if who == 'RAFA' and sc['name'] == 'apto':
        st['coxinha'] = True
    if who == 'OSVALDO':
        st['reach'] = F.k('osv_reach', t)
    if st['talk'] and not st['laugh']:
        st['tilt'] = math.sin(t * 1.3 + seed) * 2.0
    return st


# ------------------------------------------------------------------ objetos de cena (sprites)
def sprite_cake(c, cam, t, S):
    x, y, z = cam.project((0.12, 0.77, 1.32))
    if z <= 0.2:
        return
    k = E.FOCAL / z / 100.0       # px por cm
    c.save(); c.translate(float(x), float(y)); c.scale(k, k)
    p = skia.Paint(AntiAlias=True)
    # prato
    c.drawOval(skia.Rect(-17, -4, 17, 4), people.P((230, 226, 220)))
    # bolo
    body = skia.Rect(-12, -16, 12, 0)
    c.drawRect(body, people.lin(-12, 0, 12, 0, people.C((250, 236, 220)), people.C((200, 180, 160))))
    c.drawOval(skia.Rect(-12, -19, 12, -13), people.P((255, 246, 236)))
    c.drawOval(skia.Rect(-12, -3, 12, 3), people.P((200, 180, 160)))
    for i in range(7):
        a = i / 7 * 2 * math.pi
        c.drawCircle(math.cos(a) * 9, -16 + math.sin(a) * 2, 1.2, people.P((200, 40, 60)))
    # vela
    c.drawRect(skia.Rect(-0.8, -27, 0.8, -16), people.P((240, 230, 120)))
    fl = 1 + 0.15 * math.sin(t * 23) + 0.1 * math.sin(t * 37)
    sw = math.sin(t * 9) * 0.6
    fp = skia.Path(); fp.moveTo(sw, -27 - 5.5 * fl); fp.cubicTo(1.8, -29, 1.4, -26.6, 0, -26.6)
    fp.cubicTo(-1.4, -26.6, -1.8, -29, sw, -27 - 5.5 * fl); fp.close()
    c.drawPath(fp, people.rad(0, -28, 4, people.C((255, 250, 210)), people.C((255, 150, 40))))
    c.restore()
    E.glow(c, float(x), float(y - 29 * k), 60 * k, (255, 170, 80), 0.55)
    E.glow(c, float(x), float(y - 29 * k), 14 * k, (255, 230, 170), 0.8)


def sprite_envelope(c, cam, t, F):
    if F.k('letter', t) > 0.2:
        return
    x, y, z = cam.project((-0.28, 0.775, 1.18))
    if z <= 0.2:
        return
    k = E.FOCAL / z / 100.0
    c.save(); c.translate(float(x), float(y)); c.scale(k, k * 0.55); c.rotate(-8)
    c.drawRect(skia.Rect(-11, -7, 11, 7), people.P((236, 222, 196)))
    pth = skia.Path(); pth.moveTo(-11, -7); pth.lineTo(0, 1); pth.lineTo(11, -7)
    c.drawPath(pth, people.P((170, 150, 120), stroke=0.5))
    f = skia.Font(skia.Typeface('FreeSerif', skia.FontStyle.Italic()), 4.2)
    c.drawString('Léo', -4, 5.5, f, people.P((60, 40, 30)))
    c.restore()


def sprite_desk_key(c, cam, t, F):
    if F.k('key_on_desk', t) < 0.5:
        return
    x, y, z = cam.project((0.05, 1.105, 1.66))
    k = E.FOCAL / z / 100.0
    c.save(); c.translate(float(x), float(y)); c.scale(k, k * 0.6); c.rotate(-20)
    draw_key(c, 1.0)
    c.restore()


def draw_key(c, s=1.0, tag=True):
    brass = (206, 170, 84)
    c.drawCircle(0, 0, 2.6 * s, people.rad(-0.8, -0.8, 3 * s, people.C(brass, 255, 1.25), people.C(brass, 255, 0.7)))
    c.drawCircle(0, 0, 0.9 * s, people.P((20, 20, 20)))
    blade = skia.Path(); blade.moveTo(2 * s, -0.6 * s); blade.lineTo(10 * s, -0.6 * s); blade.lineTo(10 * s, 0.2 * s)
    for i in range(4):
        blade.lineTo((9 - i * 1.6) * s, (1.4 if i % 2 == 0 else 0.8) * s); blade.lineTo((8.4 - i * 1.6) * s, 0.6 * s)
    blade.lineTo(2 * s, 0.6 * s); blade.close()
    c.drawPath(blade, people.lin(0, -1, 0, 1, people.C(brass, 255, 1.2), people.C(brass, 255, 0.7)))
    if tag:
        c.drawLine(-2 * s, 0, -5 * s, 2 * s, people.P((180, 180, 180), stroke=0.4 * s))
        r = skia.RRect.MakeRectXY(skia.Rect(-12 * s, 0.5 * s, -4 * s, 6.5 * s), 1.2 * s, 1.2 * s)
        c.drawRRect(r, people.P((180, 36, 40)))
        f = skia.Font(skia.Typeface('Inter', skia.FontStyle.Bold()), 4.0 * s)
        c.drawString('302', -11.2 * s, 5.2 * s, f, people.P((255, 240, 230)))


def sprite_rain(c, cam, t):
    # gotas escorrendo no vidro da janela (z = 4.0)
    poly = [cam.project(p) for p in [(-1.2, 0.9, 3.99), (1.2, 0.9, 3.99), (1.2, 2.25, 3.99), (-1.2, 2.25, 3.99)]]
    if min(p[2] for p in poly) <= 0.1:
        return
    path = skia.Path(); path.moveTo(float(poly[0][0]), float(poly[0][1]))
    for p in poly[1:]:
        path.lineTo(float(p[0]), float(p[1]))
    path.close()
    c.save(); c.clipPath(path, doAntiAlias=True)
    rng = np.random.default_rng(3)
    for i in range(90):
        x0 = rng.uniform(-1.2, 1.2); sp = rng.uniform(0.15, 0.6); ph = rng.uniform(0, 3)
        y0 = 2.25 - ((t * sp + ph) % 1.6)
        a, b = cam.project((x0, y0, 3.99)), cam.project((x0 + 0.01, y0 - 0.06, 3.99))
        c.drawLine(float(a[0]), float(a[1]), float(b[0]), float(b[1]), people.P((180, 200, 240), 70, stroke=1.4))
    for i in range(140):
        x0 = rng.uniform(-1.2, 1.2); y0 = rng.uniform(0.9, 2.25)
        a = cam.project((x0, y0, 3.99))
        c.drawCircle(float(a[0]), float(a[1]), float(rng.uniform(0.8, 2.2)), people.P((200, 215, 255), 45))
    c.restore()


def sprite_dust(c, cam, t, gain):
    rng = np.random.default_rng(11)
    for i in range(70):
        base = np.array([rng.uniform(-1.5, 2.8), rng.uniform(0.3, 2.4), rng.uniform(0.6, 4.0)])
        off = np.array([math.sin(t * 0.13 + i) * 0.15, math.sin(t * 0.09 + i * 2) * 0.12, math.cos(t * 0.11 + i) * 0.15])
        x, y, z = cam.project(base + off)
        if z < 0.3 or not (0 <= x <= DW and 0 <= y <= DH):
            continue
        r = 3.0 / z
        c.drawCircle(float(x), float(y), float(r), people.P((255, 230, 190), int(70 * gain)))


# ------------------------------------------------------------------ primeiro plano (mãos do Léo)
SKIN_LEO = (214, 168, 130)
SLEEVE_LEO = (70, 74, 82)


def draw_hand(c, x, y, ang, s, side, grip=0.7):
    """Mão fechada segurando algo, vista em primeira pessoa: punho com o polegar
    por cima do objeto e o pulso descendo até a borda da tela."""
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(s * side, s)
    skin = SKIN_LEO
    # manga
    sl = skia.Path(); sl.moveTo(-34, 70); sl.lineTo(44, 62); sl.lineTo(80, 420); sl.lineTo(-40, 430); sl.close()
    c.drawPath(sl, people.lin(-40, 0, 80, 0, people.C(SLEEVE_LEO, 255, 1.25), people.C(SLEEVE_LEO, 255, 0.65)))
    c.drawPath(sl, people.P((0, 0, 0), 60, stroke=1.5))
    cuff = skia.Path(); cuff.moveTo(-36, 64); cuff.lineTo(46, 56); cuff.lineTo(50, 84); cuff.lineTo(-34, 92); cuff.close()
    c.drawPath(cuff, people.P(SLEEVE_LEO, 255, 0.75))
    # punho (lado de fora da mão)
    fist = skia.RRect.MakeRectXY(skia.Rect(-10, -30, 62, 70), 30, 30)
    c.drawRRect(fist, people.rad(10, -5, 80, people.C(skin, 255, 1.08), people.C(skin, 255, 0.7)))
    # dedos dobrados (faixas)
    for i in range(4):
        yy = -24 + i * 22
        fr = skia.RRect.MakeRectXY(skia.Rect(28, yy, 70 - i * 2, yy + 22), 11, 11)
        c.drawRRect(fr, people.lin(28, 0, 70, 0, people.C(skin, 255, 1.02), people.C(skin, 255, 0.74)))
        c.drawLine(36, yy + 21, 64 - i * 2, yy + 21, people.P(skin, 150, 0.55, stroke=1.4))
    # polegar por cima do objeto
    th = skia.Path(); th.moveTo(4, 30); th.cubicTo(-8, 6, -14, -14, -6, -34)
    c.drawPath(th, people.P(skin, 255, 0.95, stroke=24))
    c.drawPath(th, people.P((0, 0, 0), 40, stroke=0.0) if False else people.P(skin, 255, 1.08, stroke=14))
    nail = skia.RRect.MakeRectXY(skia.Rect(-14, -46, 2, -30), 7, 7)
    c.drawRRect(nail, people.P((238, 208, 194), 230))
    c.drawLine(-2, -10, 10, -14, people.P(skin, 120, 0.6, stroke=1.2))
    c.restore()


def draw_phone(c, F, t, amount, msg):
    if amount <= 0.01:
        return
    W, Hh = 330, 640
    y = DH * 0.56 + (1 - amount) * 900 + math.sin(t * 1.3) * 6
    x = DW * 0.5 + math.sin(t * 0.7) * 8
    ang = math.sin(t * 0.5) * 1.5 - 4
    c.save(); c.translate(x, y); c.rotate(ang)
    E.glow(c, 0, 0, 520, (120, 160, 255), 0.18 * amount)
    body = skia.RRect.MakeRectXY(skia.Rect(-W / 2 - 12, -Hh / 2 - 12, W / 2 + 12, Hh / 2 + 12), 52, 52)
    c.drawRRect(body, people.P((18, 18, 22)))
    c.drawRRect(body, people.P((90, 90, 100), stroke=3))
    scr = skia.RRect.MakeRectXY(skia.Rect(-W / 2, -Hh / 2, W / 2, Hh / 2), 42, 42)
    c.save(); c.clipRRect(scr, doAntiAlias=True)
    c.drawPaint(people.lin(0, -Hh / 2, 0, Hh / 2, people.C((40, 60, 120)), people.C((12, 14, 30))))
    clock = '03:41' if msg == 3 else '03:07'
    ft = skia.Font(skia.Typeface('Inter', skia.FontStyle.Bold()), 92)
    tw = ft.measureText(clock)
    c.drawString(clock, -tw / 2, -Hh / 2 + 150, ft, people.P((235, 240, 255)))
    fd = skia.Font(skia.Typeface('Inter'), 22)
    d = 'quinta-feira, 3 de dezembro'
    c.drawString(d, -fd.measureText(d) / 2, -Hh / 2 + 190, fd, people.P((200, 210, 235)))
    cards = []
    if msg in (1, 2):
        cards.append(script.PHONE_MSGS[1])
    if msg == 2:
        cards.append(script.PHONE_MSGS[2])
    if msg == 3:
        cards.append(script.PHONE_MSGS[3])
    cy = -Hh / 2 + 240
    for i, (who, txt, hh) in enumerate(reversed(cards)):
        r = skia.RRect.MakeRectXY(skia.Rect(-W / 2 + 14, cy, W / 2 - 14, cy + 112), 22, 22)
        c.drawRRect(r, people.P((236, 238, 245), 235))
        c.drawRRect(skia.RRect.MakeRectXY(skia.Rect(-W / 2 + 28, cy + 16, -W / 2 + 64, cy + 52), 9, 9), people.P((52, 199, 89)))
        fb = skia.Font(skia.Typeface('Inter', skia.FontStyle.Bold()), 17)
        c.drawString(who, -W / 2 + 74, cy + 32, fb, people.P((20, 20, 25)))
        fs = skia.Font(skia.Typeface('Inter'), 15)
        c.drawString('agora', -W / 2 + 74, cy + 52, fs, people.P((110, 110, 120)))
        maxw = W - 64
        fm = skia.Font(skia.Typeface('Inter', skia.FontStyle.Bold()), 22)
        if fm.measureText(txt) > maxw:
            fm = skia.Font(skia.Typeface('Inter', skia.FontStyle.Bold()), 22 * maxw / fm.measureText(txt))
        c.drawString(txt, -W / 2 + 30, cy + 92, fm, people.P((10, 10, 14)))
        cy += 126
    c.restore()
    c.restore()
    # mãos segurando o celular
    draw_hand(c, x - 150, y + 250, 18 + ang, 1.9, -1)
    draw_hand(c, x + 150, y + 262, -16 + ang, 1.9, 1)


def draw_key_hand(c, t, amount, target=None):
    if amount <= 0.01:
        return
    x = DW * 0.62 + math.sin(t * 0.9) * 6
    y = DH * 0.7 + (1 - amount) * 700
    if target is not None:
        u = smooth((amount - 0.3) / 0.7)
        x = x + (target[0] + 30 - x) * u * 0.9
        y = y + (target[1] + 40 - y) * u * 0.9
    c.save(); c.translate(x, y); c.rotate(-120); c.scale(14, 14)
    draw_key(c, 1.0)
    c.restore()
    draw_hand(c, x + 20, y + 40, -25, 1.7, 1)


def draw_letter(c, t, amount):
    if amount <= 0.01:
        return
    W, Hh = 900, 620
    y = DH * 0.48 + (1 - amount) * 900 + math.sin(t * 0.8) * 5
    x = DW * 0.5
    c.save(); c.translate(x, y); c.rotate(math.sin(t * 0.6) * 1.2 - 1)
    c.drawRect(skia.Rect(-W / 2 + 12, -Hh / 2 + 14, W / 2 + 12, Hh / 2 + 14), people.P((0, 0, 0), 90))
    c.drawRect(skia.Rect(-W / 2, -Hh / 2, W / 2, Hh / 2), people.lin(0, -Hh / 2, 0, Hh / 2, people.C((248, 240, 220)), people.C((226, 212, 184))))
    for i in range(12):
        yy = -Hh / 2 + 90 + i * 42
        c.drawLine(-W / 2 + 50, yy, W / 2 - 50, yy, people.P((150, 170, 210), 60, stroke=1.5))
    f = skia.Font(skia.Typeface('FreeSerif', skia.FontStyle.Italic()), 46)
    lines = ['Léo,', 'se você abriu essa porta, é porque', 'é curioso igual ao seu pai.', '',
             'Este apartamento agora é seu.', '', '                                  — Jair']
    for i, s in enumerate(lines):
        c.drawString(s, -W / 2 + 70, -Hh / 2 + 80 + i * 72, f, people.P((30, 36, 90), 235))
    c.restore()
    draw_hand(c, x - W / 2 + 40, y + Hh / 2 - 30, 10, 1.8, -1)
    draw_hand(c, x + W / 2 - 40, y + Hh / 2 - 20, -10, 1.8, 1)


# ------------------------------------------------------------------ textos
FONT_SUB = None


def fonts():
    global FONT_SUB
    if FONT_SUB is None:
        FONT_SUB = skia.Font(skia.Typeface('Inter', skia.FontStyle.Bold()), 40)
    return FONT_SUB


def wrap(text, font, maxw):
    words = text.split(); lines = []; cur = ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if font.measureText(t) > maxw and cur:
            lines.append(cur); cur = w
        else:
            cur = t
    if cur:
        lines.append(cur)
    return lines


def draw_subtitle(c, F, t):
    f = fonts()
    act = [ln for ln in F.lines if ln['sub'] and ln['t'] - 0.05 <= t < ln['t'] + ln['dur'] + 0.25]
    if not act:
        return
    ln = act[-1]
    a = min(1.0, (t - ln['t'] + 0.05) / 0.12, (ln['t'] + ln['dur'] + 0.25 - t) / 0.15)
    txt = ln['text']
    if ln['muffled']:
        txt = '(atrás da porta) ' + txt
    ls = wrap(txt, f, 1500)
    y0 = DH - BAR - 30 - (len(ls) - 1) * 50
    for i, s in enumerate(ls):
        w = f.measureText(s)
        x = (DW - w) / 2
        y = y0 + i * 50
        stroke = skia.Paint(Color=skia.Color(0, 0, 0, int(200 * a)), AntiAlias=True, Style=skia.Paint.kStroke_Style,
                            StrokeWidth=7, StrokeJoin=skia.Paint.kRound_Join)
        c.drawString(s, x, y, f, stroke)
        c.drawString(s, x, y, f, skia.Paint(Color=skia.Color(255, 248, 225, int(255 * a)), AntiAlias=True))


def draw_caption(c, sc, t):
    title = sc['info'].get('title')
    if not title:
        return
    lt = t - sc['start']
    a = min(smooth((lt - 0.6) / 0.6), smooth((4.6 - lt) / 0.8))
    if a <= 0:
        return
    f = skia.Font(skia.Typeface('Inter', skia.FontStyle.Normal()), 26)
    c.drawRect(skia.Rect(70, BAR + 44, 74, BAR + 78), skia.Paint(Color=skia.Color(230, 60, 60, int(255 * a))))
    c.drawString(title.upper(), 88, BAR + 72, f, skia.Paint(Color=skia.Color(240, 240, 240, int(230 * a)), AntiAlias=True))


def draw_title(c, t, a, big='A CHAVE DO 302', small='uma novelinha em primeira pessoa'):
    if a <= 0:
        return
    c.drawRect(skia.Rect(0, 0, DW, DH), skia.Paint(Color=skia.Color(0, 0, 0, 255)))
    rng = np.random.default_rng(1)
    for i in range(80):   # poeira no ar
        x = (rng.uniform(0, DW) + t * rng.uniform(5, 20)) % DW
        y = (rng.uniform(0, DH) - t * rng.uniform(3, 12)) % DH
        c.drawCircle(x, y, rng.uniform(0.8, 2.2), skia.Paint(Color=skia.Color(255, 230, 200, int(60 * a)), AntiAlias=True))
    fb = skia.Font(skia.Typeface('DejaVu Serif', skia.FontStyle.Bold()), 120)
    w = fb.measureText(big)
    sc = 1 + 0.02 * t
    c.save(); c.translate(DW / 2, DH / 2); c.scale(sc, sc)
    E.glow(c, 0, -40, 700, (255, 170, 90), 0.12 * a)
    c.drawString(big, -w / 2, 0, fb, skia.Paint(Color=skia.Color(245, 225, 190, int(255 * a)), AntiAlias=True))
    fs = skia.Font(skia.Typeface('Inter', skia.FontStyle.Normal()), 34)
    ws = fs.measureText(small)
    c.drawString(small, -ws / 2, 80, fs, skia.Paint(Color=skia.Color(200, 200, 200, int(220 * a)), AntiAlias=True))
    c.restore()


# ------------------------------------------------------------------ quadro
def render_frame(F, f, canvas):
    t = f / FPS
    c = canvas
    c.clear(skia.ColorBLACK)
    sc = F.scene_at(t)
    n = sc['name']
    if n == 'titulo':
        draw_title(c, t - sc['start'], F.k('title', t))
        return
    if n == 'fim':
        draw_title(c, t - sc['start'], F.k('end_title', t), 'CONTINUA...', 'A CHAVE DO 302  ·  capítulo 1')
        return
    S = F.get_set(n)
    E.set_groups(S.groups)
    gains = scene_gains(F, sc, t, S)
    # ---- câmera
    yaw_a, pitch_a = F.camera_tracks()
    yaw, pitch = yaw_a[f], pitch_a[f]
    cx, cz = F.cam_pos(t)
    walk = F.k('walk', t)
    ph = t * 2 * math.pi * 1.0
    bob = walk * 0.022 * abs(math.sin(ph))
    breath = math.sin(t * 1.5) * 0.004
    hand_y = 0.18 * math.sin(t * 0.83) + 0.11 * math.sin(t * 1.91 + 1) + 0.05 * math.sin(t * 3.7)
    hand_p = 0.15 * math.sin(t * 0.71 + 2) + 0.08 * math.sin(t * 2.3) + walk * 0.5 * math.sin(ph * 2)
    stl = F.k('startle', t)
    roll = walk * 0.7 * math.sin(ph) + 0.15 * math.sin(t * 0.6)
    cam = E.Camera((cx, EYE + bob + breath - 0.03 * stl, cz), yaw + hand_y + stl * 0.8 * math.sin(t * 40),
                   pitch + hand_p + stl * 1.5, roll)
    # ---- portas
    if n == 'apto':
        S.doors['door'].set(F.k('door', t))
    elif n in ('corredor', 'porta302'):
        S.doors['door302'].set(F.k('door302', t) if n == 'porta302' else 0.0)
        S.doors['cida_door'].set(F.k('cida_door', t) if n == 'corredor' else 0.0)
        S.doors['door304'].set(0.0); S.doors['door303'].set(0.0)
    # ---- desenha o cenário
    for m in S.pre + S.shell:
        E.draw_mesh(c, cam, m, E.shade(m, gains, S.ambient), sets.T(m.material))
    items = []
    for m in S.objs + [d.mesh for d in S.doors.values()]:
        items.append((cam.depth(m.center), 'mesh', m))
    # ---- personagens
    vis = visible_chars(F, sc, t)
    speak = F.speaking(t)
    screen = {}
    for w in vis:
        p = F.char_pos(w, t, sc)
        x, y, z = cam.project((p[0], 0.0, p[1]))
        hx, hy, hz = cam.project((p[0], people.STYLE[w]['H'] / 100.0, p[1]))
        screen[w] = (float(hx), float(hy), float(z), float(x), float(y))
    gp = F.k('gaze_pt', t, None)
    if isinstance(gp, tuple):
        gx, gy, gz = cam.project(gp)
        screen['_gaze'] = (float(gx), float(gy))
    for w in vis:
        if screen[w][2] < 0.35:
            continue
        p = F.char_pos(w, t, sc)
        items.append((cam.depth((p[0], 1.0, p[1])), 'char', w))
    if n == 'dentro302':
        items.append((cam.depth((0.12, 0.8, 1.32)), 'cake', None))
        items.append((cam.depth((-0.28, 0.8, 1.18)), 'env', None))
    if n == 'portaria':
        items.append((cam.depth((0.05, 1.1, 1.66)), 'deskkey', None))
    if n == 'apto':
        items.append((cam.depth((0, 1.5, 3.99)), 'rain', None))
    items.sort(key=lambda it: -it[0])
    for d, kind, obj in items:
        if kind == 'mesh':
            E.draw_mesh(c, cam, obj, E.shade(obj, gains, S.ambient), sets.T(obj.material))
        elif kind == 'char':
            w = obj
            st = char_state(F, sc, w, t, speak, screen, DW / 2)
            p = F.char_pos(w, t, sc)
            _, _, z, fx, fy = screen[w]
            k = E.FOCAL / z / 100.0
            lc = light_at(S, gains, np.array([p[0], 1.5, p[1]]),
                          (cam.pos - np.array([p[0], 1.5, p[1]])) / (np.linalg.norm(cam.pos - np.array([p[0], 1.5, p[1]])) + 1e-6))
            lc = np.clip(lc * 1.25 + 0.04, 0, 1.05)
            c.save(); c.translate(fx, fy); c.scale(k, k)
            people.shadow(c, 28, 8, 120)
            cm = skia.ColorMatrix if hasattr(skia, 'ColorMatrix') else None
            mat = [float(lc[0]), 0, 0, 0, 0, 0, float(lc[1]), 0, 0, 0, 0, 0, float(lc[2]), 0, 0, 0, 0, 0, 1, 0]
            paint = skia.Paint(ColorFilter=skia.ColorFilters.Matrix(mat))
            H = people.STYLE[w]['H']
            c.saveLayer(skia.Rect(-60, -H - 30, 60, 20), paint)
            people.draw_person(c, w, st)
            c.restore()
            c.restore()
        elif kind == 'cake':
            sprite_cake(c, cam, t, S)
        elif kind == 'env':
            sprite_envelope(c, cam, t, F)
        elif kind == 'deskkey':
            sprite_desk_key(c, cam, t, F)
        elif kind == 'rain':
            sprite_rain(c, cam, t)
    # ---- brilhos das luzes
    for (pos, r, col, g, s) in S.glows:
        x, y, z = cam.project(pos)
        if z > 0.15:
            E.glow(c, float(x), float(y), float(r * E.FOCAL / z), col, s * gains.get(g, 1.0))
    if n == 'porta302' and F.k('door302', t) > 0.05:
        x, y, z = cam.project((-3.1, 0.95, 2.8))
        if z > 0.2:
            E.glow(c, float(x), float(y), float(0.8 * E.FOCAL / z), (255, 160, 80), 0.35 * F.k('door302', t))
    if n == 'dentro302':
        sprite_dust(c, cam, t, 0.4 + 0.6 * F.k('lamp', t))
    # ---- primeiro plano
    msg = int(round(F.k('phone_msg', t)))
    draw_phone(c, F, t, F.k('phone', t), msg)
    if n in ('portaria', 'porta302'):
        target = None
        if n == 'porta302':
            kx, ky, kz = cam.project(S.doors['door302'].knob - np.array([-0.03, 0, 0]))
            target = (float(kx), float(ky))
        draw_key_hand(c, t, F.k('key_hand', t), target)
    if n == 'dentro302':
        draw_letter(c, t, F.k('letter', t))
    # ---- escurecimento geral (cena 1 começa no escuro)
    fade = F.k('fade', t)
    if fade > 0.001:
        c.drawRect(skia.Rect(0, 0, DW, DH), skia.Paint(Color=skia.Color(0, 0, 0, int(255 * min(1, fade)))))
    draw_caption(c, sc, t)


def overlay(F, f, c):
    t = f / FPS
    c.drawRect(skia.Rect(0, 0, DW, BAR), skia.Paint(Color=skia.ColorBLACK))
    c.drawRect(skia.Rect(0, DH - BAR, DW, DH), skia.Paint(Color=skia.ColorBLACK))
    draw_subtitle(c, F, t)


# ------------------------------------------------------------------ saída
def make_surface(scale):
    return skia.Surface(int(DW * scale), int(DH * scale))


def draw(F, f, surf, scale):
    c = surf.getCanvas()
    c.save(); c.scale(scale, scale)
    render_frame(F, f, c)
    overlay(F, f, c)
    c.restore()


def stills(times, scale=1.0, outdir=None):
    F = Film()
    outdir = outdir or os.path.join(BUILD, 'stills')
    os.makedirs(outdir, exist_ok=True)
    surf = make_surface(scale)
    for t in times:
        f = int(t * FPS)
        t0 = time.time()
        draw(F, f, surf, scale)
        p = os.path.join(outdir, 'still_%06.2f.png' % t)
        surf.makeImageSnapshot().save(p)
        print('%7.2f  %.3fs  %s' % (t, time.time() - t0, p))


def worker(idx, f0, f1, out, scale, threads):
    F = Film()
    F.camera_tracks()
    W, H = int(DW * scale), int(DH * scale)
    surf = make_surface(scale)
    vf = 'vignette=angle=PI/5.2,noise=alls=5:allf=t'
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', f'{W}x{H}',
           '-r', str(FPS), '-i', '-', '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17',
           '-pix_fmt', 'yuv420p', '-threads', str(threads), '-x264-params', 'keyint=120:min-keyint=120:scenecut=0',
           out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    t0 = time.time()
    for f in range(f0, f1):
        draw(F, f, surf, scale)
        img = surf.makeImageSnapshot()
        proc.stdin.write(img.tobytes())
        if (f - f0) % 300 == 0:
            el = time.time() - t0
            print(f'[w{idx}] {f - f0}/{f1 - f0}  {el:.0f}s', flush=True)
    proc.stdin.close(); proc.wait()
    print(f'[w{idx}] done {time.time() - t0:.0f}s', flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--still', type=float, nargs='*')
    ap.add_argument('--scale', type=float, default=None)
    ap.add_argument('--workers', type=int, default=4)
    ap.add_argument('--seg', type=int, default=None, help='renderiza só o segmento i (uso interno)')
    ap.add_argument('--range', type=float, nargs=2, default=None, help='trecho em segundos (prévia)')
    ap.add_argument('--out', default=os.path.join(BUILD, 'video'))
    args = ap.parse_args()
    if args.still is not None:
        stills(args.still, args.scale or 1.0)
        return
    scale = args.scale or OUTW / DW
    F = Film()
    nf = F.nframes
    fa, fb = 0, nf
    if args.range:
        fa, fb = int(args.range[0] * FPS), int(args.range[1] * FPS)
    os.makedirs(args.out, exist_ok=True)
    nw = args.workers
    bounds = [fa + (fb - fa) * i // nw for i in range(nw + 1)]
    if args.seg is not None:
        i = args.seg
        worker(i, bounds[i], bounds[i + 1], os.path.join(args.out, 'seg%02d.mp4' % i), scale, 1)
        return
    procs = []
    for i in range(nw):
        procs.append(subprocess.Popen([sys.executable, __file__, '--seg', str(i), '--workers', str(nw),
                                       '--out', args.out] + (['--scale', str(scale)]) +
                                      (['--range', str(args.range[0]), str(args.range[1])] if args.range else [])))
    for p in procs:
        p.wait()
    with open(os.path.join(args.out, 'list.txt'), 'w') as fh:
        for i in range(nw):
            fh.write("file 'seg%02d.mp4'\n" % i)
    print('frames:', fb - fa)


if __name__ == '__main__':
    main()
