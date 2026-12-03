# -*- coding: utf-8 -*-
"""Personagens ilustrados (vetoriais), desenhados em centímetros com a
origem entre os pés (y para baixo, cabeça em y = -altura).

Estado por frame (dict st):
  open, round  -> boca (lip-sync vindo do áudio)
  blink        -> 0..1 pálpebra
  hy           -> giro da cabeça (-1 esquerda .. 1 direita)
  gx           -> olhar (íris) -1..1
  nod          -> inclinação vertical da cabeça (cm)
  mood         -> neutral/angry/scared/worried/joke/smile/serious/calm/shock/cry_laugh/brave/laugh
  laugh        -> 0..1 intensidade de riso
  talk         -> 0..1 está falando
  t            -> tempo (s)
  walk         -> 0..1 caminhando
  reach        -> 0..1 (Osvaldo pegando a chave)
  startle      -> 0..1 susto
  key_side     -> lado da luz principal (-1 esquerda / 1 direita)
"""
import math
import skia

STYLE = {
    'MARINA': dict(H=166, female=True, skin=(205, 156, 118), hair=(46, 30, 24), eyes=(92, 58, 34),
                   lips=(178, 98, 96), top=(94, 108, 72), inner=(236, 232, 224), pants=(48, 56, 78),
                   shoes=(40, 34, 32), hairstyle='long', outfit='jacket', brow=0.62),
    'RAFA': dict(H=178, female=False, skin=(122, 82, 58), hair=(22, 17, 15), eyes=(52, 33, 22),
                 lips=(120, 70, 62), top=(226, 172, 44), inner=(200, 150, 36), pants=(86, 88, 96),
                 shoes=(230, 230, 230), hairstyle='curly', outfit='hoodie', brow=0.85, stubble=True),
    'CIDA': dict(H=154, female=True, skin=(228, 190, 164), hair=(196, 192, 186), eyes=(84, 92, 98),
                 lips=(196, 120, 124), top=(214, 136, 156), inner=(240, 200, 210), pants=(214, 136, 156),
                 shoes=(150, 70, 90), hairstyle='rollers', outfit='robe', brow=0.55, glasses=True,
                 wrinkles=True),
    'OSVALDO': dict(H=173, female=False, skin=(98, 64, 46), hair=(176, 176, 172), eyes=(48, 30, 20),
                    lips=(96, 56, 50), top=(34, 46, 80), inner=(232, 232, 228), pants=(30, 38, 64),
                    shoes=(20, 20, 22), hairstyle='cap', outfit='uniform', brow=0.9, mustache=True,
                    wrinkles=True),
}


def C(rgb, a=255, k=1.0):
    return skia.Color(max(0, min(255, int(rgb[0] * k))), max(0, min(255, int(rgb[1] * k))),
                      max(0, min(255, int(rgb[2] * k))), max(0, min(255, int(a))))


def P(rgb, a=255, k=1.0, stroke=0.0, cap=True):
    p = skia.Paint(Color=C(rgb, a, k), AntiAlias=True)
    if stroke:
        p.setStyle(skia.Paint.kStroke_Style); p.setStrokeWidth(stroke)
        if cap:
            p.setStrokeCap(skia.Paint.kRound_Cap); p.setStrokeJoin(skia.Paint.kRound_Join)
    return p


def lin(x0, y0, x1, y1, c0, c1):
    return skia.Paint(Shader=skia.GradientShader.MakeLinear([(x0, y0), (x1, y1)], [c0, c1]), AntiAlias=True)


def rad(x, y, r, c0, c1):
    return skia.Paint(Shader=skia.GradientShader.MakeRadial((x, y), r, [c0, c1]), AntiAlias=True)


def ell(c, x, y, rx, ry, paint):
    c.drawOval(skia.Rect(x - rx, y - ry, x + rx, y + ry), paint)


# ------------------------------------------------------------------ cabeça
def head_path(rx, ry, dx):
    p = skia.Path()
    jaw = dx * 0.35
    p.moveTo(-rx, 0)
    p.cubicTo(-rx, -ry * 1.12, rx, -ry * 1.12, rx, 0)
    p.cubicTo(rx, ry * 0.58, rx * 0.5 + jaw, ry * 1.0, jaw, ry * 1.02)
    p.cubicTo(-rx * 0.5 + jaw, ry * 1.0, -rx, ry * 0.58, -rx, 0)
    p.close()
    return p


def draw_eye(c, s, ex, ey, st, S, squint, wide):
    rxe, rye = 1.55, 0.82 + 0.25 * wide
    if S.get('wrinkles'):
        rye *= 0.9
    # sombra da órbita
    c.drawOval(skia.Rect(ex - 2.3, ey - 2.0, ex + 2.3, ey + 1.0), P((0, 0, 0), 26))
    eye = skia.Path(); eye.addOval(skia.Rect(ex - rxe, ey - rye, ex + rxe, ey + rye))
    c.save(); c.clipPath(eye, doAntiAlias=True)
    c.drawPaint(P((236, 230, 224)))
    ix = ex + st['gx'] * 0.55
    ell(c, ix, ey + 0.05, 0.78, 0.78, rad(ix - 0.2, ey - 0.2, 0.9, C(S['eyes'], 255, 1.25), C(S['eyes'], 255, 0.6)))
    ell(c, ix, ey + 0.05, 0.36, 0.36, P((12, 10, 10)))
    ell(c, ix - 0.25, ey - 0.25, 0.17, 0.17, P((255, 255, 255), 230))
    # sombra da pálpebra superior sobre o olho
    c.drawRect(skia.Rect(ex - 2, ey - rye, ex + 2, ey - rye + 0.45), P((0, 0, 0), 50))
    c.restore()
    # pálpebra superior (piscar) e inferior (sorriso/apertar)
    bl = max(st['blink'], 0.22 * squint)
    c.save()
    big = skia.Path(); big.addOval(skia.Rect(ex - rxe - 0.15, ey - rye - 0.15, ex + rxe + 0.15, ey + rye + 0.15))
    c.clipPath(big, doAntiAlias=True)
    if bl > 0.02:
        lid = skia.Path()
        top = ey - rye - 0.1
        edge = top + (2 * rye + 0.2) * bl
        lid.moveTo(ex - rxe - 0.2, ey); lid.cubicTo(ex - rxe, top - 0.4, ex + rxe, top - 0.4, ex + rxe + 0.2, ey)
        lid.lineTo(ex + rxe + 0.2, edge); lid.quadTo(ex, edge + 0.5 * (1 - bl), ex - rxe - 0.2, edge); lid.close()
        c.drawPath(lid, P(S['skin'], 255, 0.92))
        c.drawLine(ex - rxe, edge, ex + rxe, edge, P((30, 20, 18), 220, stroke=0.28))
    if squint > 0.05:
        low = skia.Path()
        b = ey + rye + 0.15
        e2 = b - (rye * 1.1) * squint
        low.moveTo(ex - rxe - 0.2, ey + 0.2); low.lineTo(ex - rxe - 0.2, b + 0.3); low.lineTo(ex + rxe + 0.2, b + 0.3)
        low.lineTo(ex + rxe + 0.2, ey + 0.2); low.quadTo(ex, e2 - 0.3, ex - rxe - 0.2, ey + 0.2); low.close()
        c.drawPath(low, P(S['skin'], 255, 0.96))
    c.restore()
    # cílios / linha da pálpebra
    lash = skia.Path()
    lash.moveTo(ex - rxe - 0.1, ey + 0.05)
    lash.cubicTo(ex - rxe * 0.6, ey - rye - 0.25, ex + rxe * 0.6, ey - rye - 0.25, ex + rxe + 0.2 * s, ey - 0.15)
    if bl < 0.85:
        c.drawPath(lash, P((24, 16, 14), 235, stroke=0.42 if S['female'] else 0.3))
    # vinco da pálpebra
    crease = skia.Path()
    crease.moveTo(ex - rxe * 0.9, ey - rye - 0.35)
    crease.quadTo(ex, ey - rye - 1.15, ex + rxe * 0.95, ey - rye - 0.2)
    c.drawPath(crease, P(S['skin'], 160, 0.7, stroke=0.22))
    if S.get('wrinkles'):
        for k in range(2):
            c.drawLine(ex + s * (rxe + 0.4), ey + 0.1 + k * 0.6, ex + s * (rxe + 1.4), ey - 0.2 + k * 0.9,
                       P(S['skin'], 140, 0.6, stroke=0.15))


def draw_mouth(c, mx, my, st, S, smile):
    o = st['open']; r = st['round']; lg = st['laugh']
    w = 4.3 * (1 - 0.3 * r * o) * (1 + 0.16 * max(smile, 0) + 0.2 * lg)
    h = o * (2.4 + 1.8 * lg)
    cy = my - smile * 0.75 - lg * 0.6
    hw = w / 2
    top_in = my - 0.05 - h * 0.25
    bot_in = my + h * 0.75
    lipc = S['lips']
    # lábio superior
    up = skia.Path()
    up.moveTo(mx - hw, cy)
    up.cubicTo(mx - hw * 0.6, my - 0.65, mx - 0.4, my - 0.95, mx, my - 0.7)
    up.cubicTo(mx + 0.4, my - 0.95, mx + hw * 0.6, my - 0.65, mx + hw, cy)
    up.cubicTo(mx + hw * 0.5, top_in + 0.1, mx - hw * 0.5, top_in + 0.1, mx - hw, cy)
    up.close()
    # interior da boca
    if h > 0.08:
        inn = skia.Path()
        inn.moveTo(mx - hw * 0.95, cy)
        inn.cubicTo(mx - hw * 0.5, top_in, mx + hw * 0.5, top_in, mx + hw * 0.95, cy)
        inn.cubicTo(mx + hw * 0.55, bot_in, mx - hw * 0.55, bot_in, mx - hw * 0.95, cy)
        inn.close()
        c.drawPath(inn, P((58, 18, 22)))
        c.save(); c.clipPath(inn, doAntiAlias=True)
        c.drawRect(skia.Rect(mx - hw, top_in - 1, mx + hw, top_in + min(0.95, h * 0.45)), P((236, 232, 224)))
        if h > 1.2:
            ell(c, mx, bot_in - 0.2, hw * 0.55, 0.8, P((170, 70, 76)))
        c.restore()
    c.drawPath(up, P(lipc, 255, 0.92))
    # lábio inferior
    lo = skia.Path()
    lb = bot_in + 0.95
    lo.moveTo(mx - hw, cy)
    lo.cubicTo(mx - hw * 0.5, bot_in + 0.05, mx + hw * 0.5, bot_in + 0.05, mx + hw, cy)
    lo.cubicTo(mx + hw * 0.6, lb, mx - hw * 0.6, lb, mx - hw, cy)
    lo.close()
    c.drawPath(lo, P(lipc, 255, 1.05))
    ell(c, mx + 0.3, bot_in + 0.45, hw * 0.35, 0.18, P((255, 255, 255), 40))
    if h <= 0.08:
        line = skia.Path(); line.moveTo(mx - hw, cy)
        line.cubicTo(mx - hw * 0.4, my + 0.05, mx + hw * 0.4, my + 0.05, mx + hw, cy)
        c.drawPath(line, P((70, 30, 30), 200, stroke=0.28))
    # covinhas nos cantos
    for s in (-1, 1):
        c.drawLine(mx + s * hw, cy, mx + s * (hw + 0.35), cy - 0.25 * smile, P(S['skin'], 160, 0.6, stroke=0.25))


def mood_params(mood, lg):
    """(levanta sobrancelhas, ângulo interno, sorriso, apertar olhos, arregalar)"""
    m = {
        'neutral': (0, 0, 0.1, 0, 0), 'calm': (0, 0, 0.2, 0.1, 0), 'smile': (0.2, 0, 0.75, 0.35, 0),
        'joke': (0.5, -0.3, 0.8, 0.3, 0), 'angry': (-0.5, 1.0, -0.4, 0.15, 0),
        'scared': (0.8, -1.0, -0.3, 0, 0.6), 'worried': (0.5, -0.8, -0.2, 0, 0.2),
        'serious': (-0.2, 0.4, -0.1, 0.1, 0), 'shock': (1.2, -0.6, -0.3, 0, 0.9),
        'cry_laugh': (0.6, -0.9, 0.6, 0.45, 0), 'brave': (-0.3, 0.6, 0.15, 0.15, 0),
    }.get(mood or 'neutral', (0, 0, 0.1, 0, 0))
    lift, inner, smile, squint, wide = m
    if lg > 0:
        lift += 0.4 * lg; smile = smile * (1 - lg) + 1.0 * lg; squint = max(squint, 0.75 * lg); inner -= 0.3 * lg
    return lift, inner, smile, squint, wide


def draw_head(c, who, st, S, hx, hcy):
    hyaw = st['hy']
    rx = 7.6 if S['female'] else 8.3
    ry = 11.0 if S['female'] else 11.6
    dx = hyaw * rx * 0.42
    ks = st.get('key_side', -1)
    lift, inner, smile, squint, wide = mood_params(st['mood'], st['laugh'])
    wide = max(wide, st.get('startle', 0))
    lift += st.get('startle', 0) * 1.0
    c.save()
    c.translate(hx, hcy + st['nod'])
    c.rotate(st.get('tilt', 0))
    skin = S['skin']
    hs = S['hairstyle']
    # orelhas
    for s in (-1, 1):
        ex = s * (rx - 0.3) - dx * 0.55
        vis = 1.0 - max(0, s * hyaw) * 0.8
        ell(c, ex, 1.5, 1.6 * vis + 0.3, 3.0, P(skin, 255, 0.85))
        ell(c, ex, 1.6, 0.8 * vis, 1.8, P(skin, 255, 0.65))
        if who == 'CIDA':
            ell(c, ex, 4.6, 0.65, 0.65, P((245, 240, 230)))
    # rosto
    hp = head_path(rx, ry, dx)
    lx = -ks * -0.35 * rx
    c.drawPath(hp, rad(lx + dx * 0.3, -ry * 0.25, ry * 1.55, C(skin, 255, 1.1), C(skin, 255, 0.66)))
    # sombra lateral (lado oposto à luz)
    c.save(); c.clipPath(hp, doAntiAlias=True)
    sx = -ks * rx
    c.drawRect(skia.Rect(-rx * 2, -ry * 2, rx * 2, ry * 2),
               lin(sx, 0, sx * 0.2, 0, C((40, 20, 10), 90), C((40, 20, 10), 0)))
    # bochechas
    for s in (-1, 1):
        ell(c, s * 4.2 + dx, 4.0, 2.2, 1.4, P((210, 90, 90), 30 if S['female'] else 14))
    if S.get('stubble'):
        p = skia.Path(); p.moveTo(-rx, 3); p.cubicTo(-rx, ry * 0.9, rx, ry * 0.9, rx, 3)
        p.lineTo(rx, ry * 1.2); p.lineTo(-rx, ry * 1.2); p.close()
        c.drawPath(p, P((20, 14, 12), 55))
    c.restore()
    # sobrancelhas
    by = -3.4 - lift
    for s in (-1, 1):
        far = 1 - 0.3 * max(0, s * hyaw)
        x_in = dx + s * 1.5 * far; x_out = dx + s * 5.1 * far
        yin = by + inner * 0.9 * 1 - (0.0); yout = by + 0.2 - inner * 0.2
        bp = skia.Path(); bp.moveTo(x_in, yin)
        bp.quadTo((x_in + x_out) / 2, by - 0.9 - lift * 0.2, x_out, yout)
        c.drawPath(bp, P(S['hair'] if who != 'CIDA' else (120, 110, 104), 245, 0.9, stroke=S['brow']))
    # olhos
    for s in (-1, 1):
        far = 1 - 0.28 * max(0, s * hyaw)
        draw_eye(c, s, dx + s * 3.3 * far, -0.4, st, S, squint, wide)
    # nariz
    nx = dx * 1.3
    nose = skia.Path(); nose.moveTo(nx - ks * 0.2, -1.2)
    nose.cubicTo(nx + ks * 0.9, 1.0, nx + ks * 1.2, 2.8, nx + ks * 0.7, 3.6)
    c.drawPath(nose, P(skin, 120, 0.68, stroke=0.45))
    ell(c, nx, 3.55, 1.6, 0.9, P(skin, 255, 0.98))
    ell(c, nx - ks * 0.3, 3.2, 0.7, 0.45, P((255, 255, 255), 35))
    for s in (-1, 1):
        ell(c, nx + s * 0.85, 4.05, 0.45, 0.24, P((50, 26, 22), 170))
    c.drawLine(nx - 1.7, 4.5, nx - 1.9, 5.9, P(skin, 60, 0.6, stroke=0.25))
    if S.get('wrinkles'):
        for s in (-1, 1):
            w = skia.Path(); w.moveTo(nx + s * 1.9, 4.2); w.quadTo(nx + s * 3.2, 6.2, nx + s * 3.0, 7.6)
            c.drawPath(w, P(skin, 110, 0.6, stroke=0.25))
        c.drawLine(dx - 3, -6.0, dx + 3, -6.2, P(skin, 70, 0.65, stroke=0.25))
    if S.get('mustache'):
        m = skia.Path(); mx = dx * 1.15
        m.moveTo(mx - 3.4, 6.2); m.cubicTo(mx - 2.4, 4.4, mx - 0.6, 4.6, mx, 5.0)
        m.cubicTo(mx + 0.6, 4.6, mx + 2.4, 4.4, mx + 3.4, 6.2); m.quadTo(mx, 5.6, mx - 3.4, 6.2); m.close()
        c.drawPath(m, P((206, 204, 200)))
    draw_mouth(c, dx * 1.15, 6.5, st, S, smile)
    # óculos
    if S.get('glasses'):
        for s in (-1, 1):
            far = 1 - 0.28 * max(0, s * hyaw)
            gx = dx + s * 3.3 * far
            c.drawOval(skia.Rect(gx - 2.4, -2.3, gx + 2.4, 1.5), P((200, 220, 255), 30))
            c.drawOval(skia.Rect(gx - 2.4, -2.3, gx + 2.4, 1.5), P((120, 80, 60), 255, stroke=0.35))
            c.drawLine(gx - 1.2, -1.6, gx - 0.4, -1.2, P((255, 255, 255), 120, stroke=0.25))
        c.drawLine(dx - 0.9, -0.8, dx + 0.9, -0.8, P((120, 80, 60), 255, stroke=0.35))
    # cabelo da frente
    hair = S['hair']
    if hs == 'long':
        p = skia.Path()
        p.moveTo(-rx - 0.6, 4); p.cubicTo(-rx - 1.0, -ry * 1.25, rx * 0.9, -ry * 1.35, rx + 0.8, 2)
        p.cubicTo(rx + 0.2, -4, rx * 0.2 + dx, -9.2, -0.5 + dx * 0.5, -8.4)
        p.cubicTo(-rx * 0.6 + dx * 0.3, -7.6, -rx + 0.8, -3, -rx - 0.6, 4); p.close()
        c.drawPath(p, lin(-rx, -ry, rx, 0, C(hair, 255, 1.25), C(hair, 255, 0.8)))
        for s in (-1, 1):   # mechas emoldurando o rosto
            q = skia.Path(); q.moveTo(s * (rx - 0.5), -4)
            q.cubicTo(s * (rx + 1.5), 4, s * (rx + 1.2), 14, s * (rx + 2.6), 22)
            c.drawPath(q, P(hair, 255, 0.95, stroke=2.4))
        for k in range(5):
            q = skia.Path(); q.moveTo(-3 + k * 1.8, -ry * 1.02)
            q.quadTo(-4 + k * 2.2, -9, -6 + k * 2.5 + dx * 0.4, -6.5 + k * 0.4)
            c.drawPath(q, P(hair, 40, 1.4, stroke=0.25))
    elif hs == 'curly':
        import random
        rnd = random.Random(5)
        for k in range(46):
            a = rnd.uniform(math.pi * 1.02, math.pi * 1.98)
            rr = rnd.uniform(0.75, 1.02)
            x = math.cos(a) * rx * 1.05 * rr + dx * 0.25
            y = math.sin(a) * ry * 1.08 * rr - 1.2
            ell(c, x, y, 2.3, 2.1, rad(x - 0.6, y - 0.6, 2.6, C(hair, 255, 1.9), C(hair, 255, 0.8)))
        for s in (-1, 1):
            ell(c, s * (rx - 0.4) - dx * 0.3, -3.5, 1.4, 3.0, P(hair, 255, 1.2))
    elif hs == 'rollers':
        p = skia.Path(); p.moveTo(-rx - 1.2, 2); p.cubicTo(-rx - 2.4, -ry * 1.4, rx + 2.4, -ry * 1.4, rx + 1.2, 2)
        p.cubicTo(rx - 0.5, -5, -rx + 0.5, -5, -rx - 1.2, 2); p.close()
        c.drawPath(p, lin(0, -ry * 1.2, 0, 2, C(hair, 255, 1.1), C(hair, 255, 0.8)))
        for k, (x, y, col) in enumerate([(-6.2, -9.5, (236, 130, 160)), (-2.2, -12.2, (130, 170, 230)),
                                         (2.2, -12.2, (236, 130, 160)), (6.2, -9.5, (130, 170, 230)),
                                         (0, -8.0, (240, 200, 110))]):
            x += dx * 0.2
            r = skia.RRect.MakeRectXY(skia.Rect(x - 2.4, y - 1.6, x + 2.4, y + 1.6), 1.4, 1.4)
            c.drawRRect(r, lin(0, y - 1.6, 0, y + 1.6, C(col, 255, 1.15), C(col, 255, 0.7)))
            for j in range(3):
                c.drawLine(x - 1.6 + j * 1.6, y - 1.5, x - 1.6 + j * 1.6, y + 1.5, P(col, 120, 0.6, stroke=0.2))
    elif hs == 'cap':
        for s in (-1, 1):
            ell(c, s * (rx - 0.6) - dx * 0.3, -2.0, 1.3, 2.6, P(hair, 255, 0.9))
        cap = (30, 40, 72)
        p = skia.Path(); p.moveTo(-rx - 0.8, -5.2); p.cubicTo(-rx - 0.8, -ry * 1.5, rx + 0.8, -ry * 1.5, rx + 0.8, -5.2)
        p.close()
        c.drawPath(p, lin(-rx, -ry, rx, -5, C(cap, 255, 1.4), C(cap, 255, 0.8)))
        v = skia.Path(); v.moveTo(-rx - 1.2 + dx * 0.4, -5.4)
        v.cubicTo(-rx * 0.6 + dx, -2.6, rx * 0.6 + dx, -2.6, rx + 1.2 + dx * 0.4, -5.4)
        v.cubicTo(rx * 0.5 + dx, -6.2, -rx * 0.5 + dx, -6.2, -rx - 1.2 + dx * 0.4, -5.4); v.close()
        c.drawPath(v, P(cap, 255, 0.6))
        ell(c, dx * 0.6, -9.5, 1.6, 1.1, P((200, 170, 80)))
    c.restore()


# ------------------------------------------------------------------ corpo
def draw_body(c, who, st, S):
    H = S['H']; fem = S['female']
    t = st['t']
    hcy = -(H - 12)
    ys = hcy + 17.5                 # linha dos ombros
    sw = 18.5 if fem else 22.0
    ww = 14.0 if fem else 16.5
    hw = 17.0 if fem else 17.0
    breathe = math.sin(t * 1.6 + hash(who) % 7) * 0.5
    ks = st.get('key_side', -1)
    top = S['top']
    walkp = st.get('walk', 0)
    ph = t * 7.0
    # pernas
    yh = ys + 50
    for s in (-1, 1):
        lift = walkp * max(0, math.sin(ph + (0 if s < 0 else math.pi))) * 5
        x = s * 6.5
        lp = skia.Path(); lp.moveTo(x - 7, yh); lp.lineTo(x + 7, yh)
        lp.lineTo(x + 5, -6 - lift); lp.lineTo(x - 5, -6 - lift); lp.close()
        c.drawPath(lp, lin(x - 7, 0, x + 7, 0, C(S['pants'], 255, 1.15 if s == ks else 0.85), C(S['pants'], 255, 0.75)))
        ell(c, x, -3 - lift, 6.2, 4.0, P(S['shoes']))
    # tronco
    torso = skia.Path()
    torso.moveTo(-6, ys - 3)
    torso.cubicTo(-sw * 0.6, ys - 2.5, -sw, ys - 1 + breathe * 0.2, -sw, ys + 6)
    torso.cubicTo(-sw - 0.5, ys + 22, -ww, ys + 30, -ww, ys + 38)
    torso.lineTo(-hw, yh + 2); torso.lineTo(hw, yh + 2); torso.lineTo(ww, ys + 38)
    torso.cubicTo(ww, ys + 30, sw + 0.5, ys + 22, sw, ys + 6)
    torso.cubicTo(sw, ys - 1 + breathe * 0.2, sw * 0.6, ys - 2.5, 6, ys - 3)
    torso.close()
    # pescoço
    neck = skia.Path(); neck.addRect(skia.Rect(-4.2, hcy + 5, 4.2, ys + 1))
    c.drawPath(neck, lin(0, hcy + 6, 0, ys, C(S['skin'], 255, 0.55), C(S['skin'], 255, 0.85)))
    c.drawPath(torso, lin(-ks * -sw, ys, ks * -sw * -1, yh, C(top, 255, 1.18), C(top, 255, 0.68)))
    c.save(); c.clipPath(torso, doAntiAlias=True)
    c.drawRect(skia.Rect(-40, yh - 14, 40, yh + 4), P((0, 0, 0), 40))
    out = S['outfit']
    if out == 'jacket':
        tee = skia.Path(); tee.moveTo(-6, ys - 3); tee.lineTo(6, ys - 3); tee.lineTo(5, yh + 2); tee.lineTo(-5, yh + 2); tee.close()
        c.drawPath(tee, lin(0, ys, 0, yh, C(S['inner'], 255, 1.0), C(S['inner'], 255, 0.75)))
        neckline = skia.Path(); neckline.moveTo(-4.2, ys - 3); neckline.quadTo(0, ys + 3, 4.2, ys - 3)
        c.drawPath(neckline, P(S['skin'], 255, 0.8))
        for s in (-1, 1):
            lap = skia.Path(); lap.moveTo(s * 6, ys - 3.5); lap.lineTo(s * 10, ys + 4); lap.lineTo(s * 5.4, ys + 18)
            lap.lineTo(s * 5.6, yh + 2); lap.lineTo(s * 4.8, yh + 2); lap.lineTo(s * 4.7, ys + 2); lap.close()
            c.drawPath(lap, P(top, 255, 0.8))
            c.drawLine(s * 5.2, ys + 18, s * 5.4, yh, P(top, 255, 0.55, stroke=0.6))
        c.drawRect(skia.Rect(-14, ys + 20, -8, ys + 21), P(top, 255, 0.6))
    elif out == 'hoodie':
        hood = skia.Path(); hood.moveTo(-11, ys - 2); hood.cubicTo(-12, ys + 8, 12, ys + 8, 11, ys - 2)
        hood.cubicTo(8, ys - 5, -8, ys - 5, -11, ys - 2); hood.close()
        c.drawPath(hood, P(top, 255, 0.8))
        c.drawPath(hood, P(top, 255, 0.55, stroke=0.6))
        for s in (-1, 1):
            c.drawLine(s * 2.5, ys + 4, s * 2.8, ys + 18 + math.sin(t * 2 + s) * 0.5, P((240, 240, 240), 255, stroke=0.6))
            ell(c, s * 2.8, ys + 18.8, 0.6, 1.0, P((60, 60, 60)))
        pk = skia.Path(); pk.moveTo(-11, ys + 36); pk.lineTo(11, ys + 36); pk.lineTo(13, yh - 2); pk.lineTo(-13, yh - 2); pk.close()
        c.drawPath(pk, P(top, 255, 0.55, stroke=0.6))
        c.drawRect(skia.Rect(-hw, yh - 3, hw, yh + 2), P(top, 255, 0.7))
    elif out == 'robe':
        for s in (-1, 1):
            lap = skia.Path(); lap.moveTo(s * 5, ys - 3); lap.lineTo(s * 9, ys - 1); lap.lineTo(-s * 3, ys + 26)
            lap.lineTo(-s * 6, ys + 24); lap.close()
            c.drawPath(lap, P(S['inner'], 255, 0.92))
        v = skia.Path(); v.moveTo(-5, ys - 3); v.lineTo(0, ys + 12); v.lineTo(5, ys - 3); v.close()
        c.drawPath(v, P(S['skin'], 255, 0.85))
        c.drawRect(skia.Rect(-ww - 1, ys + 32, ww + 1, ys + 36), P((180, 90, 120)))
        ell(c, 4, ys + 36, 2.2, 3.4, P((180, 90, 120)))
        for k in range(26):
            x = -sw + (k * 7.3) % (2 * sw); y = ys + 6 + (k * 11.7) % 44
            ell(c, x, y, 0.9, 0.9, P((250, 220, 230), 150))
    elif out == 'uniform':
        v = skia.Path(); v.moveTo(-5.5, ys - 3); v.lineTo(0, ys + 12); v.lineTo(5.5, ys - 3); v.close()
        c.drawPath(v, P(S['inner']))
        tie = skia.Path(); tie.moveTo(-1, ys - 1); tie.lineTo(1, ys - 1); tie.lineTo(1.6, ys + 11); tie.lineTo(0, ys + 13); tie.lineTo(-1.6, ys + 11); tie.close()
        c.drawPath(tie, P((120, 30, 36)))
        for s in (-1, 1):
            lap = skia.Path(); lap.moveTo(s * 5.5, ys - 3); lap.lineTo(s * 9, ys); lap.lineTo(s * 2.5, ys + 16); lap.lineTo(0, ys + 12); lap.close()
            c.drawPath(lap, P(top, 255, 0.78))
        for k in range(4):
            ell(c, 2.6, ys + 18 + k * 8, 0.8, 0.8, P((210, 180, 90)))
        c.drawRRect(skia.RRect.MakeRectXY(skia.Rect(-14, ys + 10, -6.5, ys + 13.5), 0.5, 0.5), P((210, 180, 90)))
        c.drawLine(-15, ys + 3, -6, ys + 3, P((210, 180, 90), 255, stroke=0.5))
    c.restore()
    c.drawPath(torso, P((0, 0, 0), 60, stroke=0.35))
    return hcy, ys, sw


def draw_arms(c, who, st, S, ys, sw, front=True):
    t = st['t']
    ks = st.get('key_side', -1)
    sleeve = S['top']
    talk = st['talk']
    walkp = st.get('walk', 0)
    for s in (-1, 1):
        sx, sy = s * (sw - 3), ys + 4
        gest = talk * (0.5 + 0.5 * math.sin(t * 2.3 + s * 1.7)) * (1 if s == 1 else 0.5)
        swing = walkp * math.sin(t * 7.0 + (0 if s > 0 else math.pi)) * 4
        ex, ey = s * (sw + 1.5), ys + 30 + swing * 0.3
        hx, hy = s * (sw - 1) + swing * 0.2, ys + 54 - gest * 14
        scale_h = 1.0
        item = None
        if who == 'RAFA' and st.get('coxinha') and s == 1:
            ex, ey = s * (sw + 2), ys + 30
            hx, hy = s * (sw - 8), ys + 16 + math.sin(t * 1.3) * 1.5
            item = 'coxinha'
        if who == 'OSVALDO' and s == 1 and st.get('reach', 0) > 0:
            r = st['reach']
            ex, ey = s * (sw + 2) - r * 6, ys + 26 - r * 4
            hx, hy = s * (sw - 4) - r * 10, ys + 44 - r * 2
            scale_h = 1 + 0.5 * r
            item = 'keys' if r > 0.3 else None
        if who == 'CIDA' and s == -1 and st['mood'] in ('scared',) and st['talk'] > 0:
            ex, ey = s * (sw + 1), ys + 26
            hx, hy = s * 4, ys + 8      # mão no peito
        arm = skia.Path(); arm.moveTo(sx, sy); arm.quadTo(ex, ey, hx, hy)
        c.drawPath(arm, P(sleeve, 255, 0.95 if s == ks else 0.72, stroke=9.5 if not S['female'] else 8.0))
        c.drawPath(arm, P((0, 0, 0), 40, stroke=0.4))
        ell(c, hx, hy + 1.5, 4.0 * scale_h, 5.0 * scale_h,
            rad(hx - 1, hy, 6 * scale_h, C(S['skin'], 255, 1.05), C(S['skin'], 255, 0.7)))
        for k in range(3):
            c.drawLine(hx - 2.2 * scale_h + k * 2.2 * scale_h, hy + 3.5 * scale_h, hx - 2.2 * scale_h + k * 2.2 * scale_h,
                       hy + 6.2 * scale_h, P(S['skin'], 140, 0.6, stroke=0.3))
        if item == 'coxinha':
            p = skia.Path(); x, y = hx - 1, hy - 4
            p.moveTo(x, y - 7); p.cubicTo(x + 5, y - 1, x + 5.5, y + 4, x, y + 4.5); p.cubicTo(x - 5.5, y + 4, x - 5, y - 1, x, y - 7)
            p.close()
            c.drawPath(p, rad(x - 1.5, y - 1.5, 7, C((236, 170, 70)), C((170, 96, 30))))
            for k in range(10):
                ell(c, x - 3 + (k * 1.7) % 6, y - 3 + (k * 2.3) % 7, 0.35, 0.35, P((120, 70, 20), 160))
        if item == 'keys':
            ell(c, hx, hy + 8, 3.0, 3.0, P((210, 180, 90), 255, stroke=0.6))
            c.drawRect(skia.Rect(hx - 0.5, hy + 10, hx + 0.5, hy + 17), P((210, 180, 90)))


def draw_back_hair(c, S, hx, hcy, st):
    if S['hairstyle'] != 'long':
        return
    rx, ry = 7.6, 11.0
    c.save(); c.translate(hx, hcy + st['nod'])
    p = skia.Path()
    p.moveTo(-rx - 1.2, -2); p.cubicTo(-rx - 3, 10, -rx - 3.8, 24, -rx - 1, 31)
    p.quadTo(0, 34, rx + 1, 31); p.cubicTo(rx + 3.8, 24, rx + 3, 10, rx + 1.2, -2)
    p.cubicTo(rx + 1, -ry * 1.3, -rx - 1, -ry * 1.3, -rx - 1.2, -2); p.close()
    c.drawPath(p, lin(-rx, -ry, rx, 30, C(S['hair'], 255, 1.15), C(S['hair'], 255, 0.7)))
    c.restore()


def draw_person(c, who, st):
    S = STYLE[who]
    H = S['H']
    sway = math.sin(st['t'] * 0.7 + len(who)) * 0.7
    bob = st.get('walk', 0) * abs(math.sin(st['t'] * 7.0)) * -2.0
    lg = st['laugh']
    shake = lg * math.sin(st['t'] * 26) * 0.8
    c.save()
    c.translate(sway, bob + shake * 0.5)
    draw_back_hair(c, S, sway * 0.4 + st.get('hx', 0), -(H - 12) + shake, st)
    hcy, ys, sw = draw_body(c, who, st, S)
    draw_arms(c, who, st, S, ys, sw)
    draw_head(c, who, st, S, sway * 0.4 + st.get('hx', 0), hcy + shake)
    c.restore()


def shadow(c, rx=26, ry=7, a=110):
    c.drawOval(skia.Rect(-rx, -ry, rx, ry), rad(0, 0, rx, C((0, 0, 0), a), C((0, 0, 0), 0)))
