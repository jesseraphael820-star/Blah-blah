# -*- coding: utf-8 -*-
"""Mini motor 3D sobre skia: câmera em perspectiva, malhas iluminadas por
vértice com texturas procedurais, recorte no plano próximo e ordenação por
profundidade (algoritmo do pintor). Desenha em espaço de 1920x1080 e o
canvas é escalado para 4K pelo chamador.
"""
import math
import numpy as np
import skia

DW, DH = 1920.0, 1080.0
HFOV = 74.0
FOCAL = (DW / 2) / math.tan(math.radians(HFOV / 2))
NEAR = 0.06


# ------------------------------------------------------------------ câmera
class Camera:
    def __init__(self, pos, yaw, pitch, roll=0.0):
        self.pos = np.asarray(pos, dtype=np.float64)
        y, p = math.radians(yaw), math.radians(pitch)
        self.f = np.array([math.sin(y) * math.cos(p), math.sin(p), math.cos(y) * math.cos(p)])
        self.r = np.array([math.cos(y), 0.0, -math.sin(y)])
        self.u = np.cross(self.f, self.r)
        self.roll = math.radians(roll)
        self.yaw, self.pitch = yaw, pitch

    def to_cam(self, P):
        d = np.asarray(P, dtype=np.float64) - self.pos
        xc = d @ self.r; yc = d @ self.u; zc = d @ self.f
        if self.roll:
            c, s = math.cos(self.roll), math.sin(self.roll)
            xc, yc = c * xc - s * yc, s * xc + c * yc
        return xc, yc, zc

    def project(self, P):
        xc, yc, zc = self.to_cam(P)
        zc = np.maximum(zc, 1e-4)
        return DW / 2 + FOCAL * xc / zc, DH / 2 - FOCAL * yc / zc, zc

    def depth(self, P):
        return float(self.to_cam(P)[2])


def look_angles(frm, to):
    d = np.asarray(to, float) - np.asarray(frm, float)
    yaw = math.degrees(math.atan2(d[0], d[2]))
    pitch = math.degrees(math.atan2(d[1], math.hypot(d[0], d[2])))
    return yaw, pitch


# ------------------------------------------------------------------ texturas
_rng = np.random.default_rng(7)


def _noise(h, w, scale, seed=0, octaves=4):
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w))
    amp = 1.0; tot = 0
    for o in range(octaves):
        s = max(1, int(scale / (2 ** o)))
        gh, gw = h // s + 2, w // s + 2
        g = rng.random((gh, gw))
        yi = np.linspace(0, gh - 1.001, h); xi = np.linspace(0, gw - 1.001, w)
        y0 = yi.astype(int); x0 = xi.astype(int); fy = (yi - y0)[:, None]; fx = (xi - x0)[None, :]
        fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
        a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
        out += amp * (a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy)
        tot += amp; amp *= 0.5
    return out / tot


def _to_img(rgb):
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    h, w = rgb.shape[:2]
    a = np.full((h, w, 1), 255, np.uint8)
    return skia.Image.fromarray(np.ascontiguousarray(np.concatenate([rgb, a], 2)))


def tex_plaster(color, seed=1, size=512, strength=10):
    n = _noise(size, size, 64, seed) - 0.5
    n2 = _noise(size, size, 6, seed + 9, 2) - 0.5
    base = np.array(color, float)[None, None, :]
    return _to_img(base + (n * strength * 2 + n2 * strength * 0.6)[..., None])


def _grain(h, w, seed, period=9.0, along='y'):
    """Veio de madeira: linhas quase paralelas + fibras alongadas."""
    if along == 'x':
        return _grain(w, h, seed, period, 'y').T
    rng = np.random.default_rng(seed)
    xx = np.arange(w)[None, :].repeat(h, 0)
    low = _noise(h, w, 160, seed, 2)
    mid = _noise(h, w, 30, seed + 1, 2)
    lines = np.sin(2 * np.pi * xx / period + low * 9 + mid * 1.5) * 0.5 + 0.5
    fib = rng.random((max(2, h // 24), w))
    fib = np.repeat(fib, int(np.ceil(h / fib.shape[0])), 0)[:h]
    fib = np.convolve(fib.ravel(), np.ones(3) / 3, 'same').reshape(h, w)
    return 0.55 * lines ** 1.5 + 0.3 * fib + 0.15 * low


def tex_wood_floor(seed=2, size=1024, base=(122, 82, 52)):
    """Tacos de madeira em tábuas de 12 cm; 1024 px = 2.4 m."""
    rng = np.random.default_rng(seed)
    img = np.zeros((size, size, 3))
    plank_w = size // 20
    for i in range(20):
        x0 = i * plank_w
        off = int(rng.integers(0, size))
        tone = np.array(base, float) * rng.uniform(0.78, 1.18) + rng.normal(0, 3, 3)
        g = _grain(size, plank_w, seed * 100 + i, period=rng.uniform(5, 9))
        g = np.roll(g, off, 0)
        img[:, x0:x0 + plank_w] = tone[None, None, :] * (0.72 + 0.45 * g[..., None])
        img[:, x0:x0 + 2] *= 0.42
        img[off % size:off % size + 2, x0:x0 + plank_w] *= 0.45
    return _to_img(img)


def tex_tiles(seed=3, size=1024, tiles=4, c1=(196, 190, 176), c2=(168, 160, 146), checker=False, grout=(90, 86, 80)):
    n = _noise(size, size, 40, seed)
    vein = np.abs(np.sin(_noise(size, size, 120, seed + 3) * 18)) ** 8
    img = np.zeros((size, size, 3))
    ts = size // tiles
    yy, xx = np.mgrid[0:size, 0:size]
    chk = ((yy // ts + xx // ts) % 2 == 0) if checker else np.ones((size, size), bool)
    base = np.where(chk[..., None], np.array(c1, float), np.array(c2, float))
    img = base * (0.9 + 0.2 * n[..., None]) - vein[..., None] * 25
    g = ((yy % ts) < 3) | ((xx % ts) < 3)
    img[g] = grout
    return _to_img(img)


def tex_wallpaper(seed=4, size=512, c1=(150, 160, 128), c2=(126, 138, 108)):
    yy, xx = np.mgrid[0:size, 0:size]
    stripe = (np.sin(xx / size * 2 * np.pi * 8) > 0.55)
    img = np.where(stripe[..., None], np.array(c2, float), np.array(c1, float))
    # pequenos motivos florais
    for cy in range(32, size, 64):
        for cx in range(32, size, 64):
            if ((cx // 64) + (cy // 64)) % 2: continue
            r = np.hypot(yy - cy, xx - cx)
            img[r < 9] = img[r < 9] * 0.82 + np.array([170, 120, 110]) * 0.18
    stain = _noise(size, size, 90, seed)
    img *= (0.82 + 0.25 * stain[..., None])
    img += (_noise(size, size, 4, seed + 1, 2)[..., None] - 0.5) * 10
    return _to_img(img)


def tex_door(seed=5, w=256, h=560, base=(96, 60, 36), panels=True):
    yy, xx = np.mgrid[0:h, 0:w]
    grain = _grain(h, w, seed, period=11)
    img = np.array(base, float)[None, None, :] * (0.72 + 0.45 * grain[..., None])
    if panels:
        for (x0, y0, x1, y1) in [(30, 40, 226, 250), (30, 300, 226, 520)]:
            m = (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)
            img[m] *= 0.9
            for k, f in [(0, 0.6), (1, 0.7), (2, 0.8)]:
                img[(yy == y0 + k) & (xx >= x0) & (xx <= x1)] *= f
                img[(xx == x0 + k) & (yy >= y0) & (yy <= y1)] *= f
                img[(yy == y1 - k) & (xx >= x0) & (xx <= x1)] *= 1.25
                img[(xx == x1 - k) & (yy >= y0) & (yy <= y1)] *= 1.2
    return _to_img(img)


def tex_panel_wall(seed=6, size=512, base=(110, 74, 46)):
    yy, xx = np.mgrid[0:size, 0:size]
    grain = _grain(size, size, seed, period=13)
    img = np.array(base, float)[None, None, :] * (0.74 + 0.4 * grain[..., None])
    img[(xx % 64) < 3] *= 0.55
    return _to_img(img)


def tex_flat(color):
    a = np.zeros((8, 8, 3)) + np.array(color, float)
    return _to_img(a)


def tex_fabric(seed=8, size=512, color=(214, 208, 196)):
    yy, xx = np.mgrid[0:size, 0:size]
    folds = _noise(size, size, 120, seed, 3)
    weave = (np.sin(xx * 1.4) * np.sin(yy * 1.4)) * 4
    img = np.array(color, float)[None, None, :] * (0.72 + 0.4 * folds[..., None]) + weave[..., None]
    return _to_img(img)


def tex_city_night(seed=9, w=1024, h=1024):
    """Vista noturna pela janela: céu, prédios com janelas acesas."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w]
    sky = np.stack([18 + 30 * (yy / h), 22 + 34 * (yy / h), 40 + 40 * (yy / h)], -1).astype(float)
    img = sky.copy()
    x = 0
    while x < w:
        bw = rng.integers(60, 160); bh = rng.integers(int(h * 0.35), int(h * 0.9))
        top = h - bh
        col = np.array([14, 16, 24]) + rng.integers(0, 10)
        img[top:, x:x + bw] = col
        for wy in range(top + 12, h - 10, 22):
            for wx in range(x + 8, x + bw - 10, 18):
                if rng.random() < 0.28:
                    c = np.array([255, 200, 120]) if rng.random() < 0.75 else np.array([170, 210, 255])
                    img[wy:wy + 10, wx:wx + 8] = c * rng.uniform(0.45, 0.95)
        x += bw + rng.integers(0, 12)
    return _to_img(img)


def tex_cctv(seed=10, w=320, h=240):
    yy, xx = np.mgrid[0:h, 0:w]
    img = np.zeros((h, w, 3)) + 40
    # corredor em perspectiva
    vx, vy = w * 0.5, h * 0.45
    m = (np.abs(xx - vx) < (yy - vy) * 0.9 + 18) & (yy > vy - 30)
    img[m] = 90
    img[(np.abs(xx - vx) < 22) & (yy > vy - 30) & (yy < vy + 6)] = 60
    door = (xx > 40) & (xx < 70) & (yy > 70) & (yy < 190)
    img[door] = 55
    n = _noise(h, w, 2, seed, 1) * 40
    img = img + n[..., None]
    img[(yy % 3) == 0] *= 0.75
    img *= np.array([0.75, 1.0, 0.8])
    return _to_img(img)


def tex_keyboard(seed=11, w=512, h=360):
    """Quadro de chaves da portaria: ganchos e chaves com etiquetas."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w]
    g = _noise(h, w, 10, seed, 2)
    img = np.array([140, 98, 62], float)[None, None, :] * (0.85 + 0.25 * g[..., None])
    img[(yy < 8) | (yy > h - 8) | (xx < 8) | (xx > w - 8)] = (70, 46, 28)
    for r in range(4):
        for c in range(6):
            cx, cy = 50 + c * 80, 50 + r * 82
            img[(np.hypot(xx - cx, yy - cy) < 4)] = (200, 190, 160)
            if (r, c) == (2, 1):
                continue  # gancho vazio... a chave do 302 saiu daqui
            col = [(190, 40, 40), (40, 90, 180), (40, 150, 70), (220, 180, 40)][rng.integers(0, 4)]
            img[(np.abs(xx - cx) < 3) & (yy > cy) & (yy < cy + 30)] = (190, 170, 90)
            img[(np.abs(xx - cx) < 10) & (yy > cy + 30) & (yy < cy + 52)] = col
    return _to_img(img)


def tex_blob(size=128):
    yy, xx = np.mgrid[0:size, 0:size]
    r = np.hypot(yy - size / 2, xx - size / 2) / (size / 2)
    a = np.clip(1 - r, 0, 1) ** 1.6
    rgba = np.zeros((size, size, 4), np.uint8)
    rgba[..., 3] = (a * 255).astype(np.uint8)
    return skia.Image.fromarray(rgba)


def tex_elevator(w=256, h=512):
    yy, xx = np.mgrid[0:h, 0:w]
    img = np.zeros((h, w, 3)) + 150 + (np.sin(xx * 0.9) * 6)[..., None] + (_noise(h, w, 30, 12)[..., None] - 0.5) * 40
    img[:, w // 2 - 2:w // 2 + 2] = 70
    return _to_img(img)


def tex_number_plate(text, w=192, h=96, bg=(205, 175, 90), fg=(40, 30, 20)):
    s = skia.Surface(w, h); c = s.getCanvas()
    c.clear(skia.Color(*bg))
    p = skia.Paint(Color=skia.Color(*fg), AntiAlias=True)
    f = skia.Font(skia.Typeface('DejaVu Serif', skia.FontStyle.Bold()), 64)
    tw = f.measureText(text)
    c.drawString(text, (w - tw) / 2, h * 0.75, f, p)
    p2 = skia.Paint(Color=skia.Color(120, 95, 40), Style=skia.Paint.kStroke_Style, StrokeWidth=6)
    c.drawRect(skia.Rect(3, 3, w - 3, h - 3), p2)
    return s.makeImageSnapshot()


def tex_frame_photo(seed=12, w=256, h=320):
    """Porta-retrato desbotado: um homem segurando duas crianças."""
    s = skia.Surface(w, h); c = s.getCanvas()
    c.clear(skia.Color(70, 50, 30))
    c.drawRect(skia.Rect(18, 18, w - 18, h - 18), skia.Paint(Color=skia.Color(200, 180, 140)))
    sh = skia.GradientShader.MakeLinear([(0, 18), (0, h - 18)], [skia.Color(190, 175, 150), skia.Color(150, 130, 100)])
    c.drawRect(skia.Rect(26, 26, w - 26, h - 26), skia.Paint(Shader=sh))
    p = skia.Paint(Color=skia.Color(90, 70, 55), AntiAlias=True)
    c.drawCircle(w * 0.5, h * 0.36, 30, p)
    c.drawRRect(skia.RRect.MakeRectXY(skia.Rect(w * 0.28, h * 0.46, w * 0.72, h * 0.95), 30, 30), p)
    p2 = skia.Paint(Color=skia.Color(110, 88, 70), AntiAlias=True)
    for cx in (0.3, 0.7):
        c.drawCircle(w * cx, h * 0.6, 18, p2)
        c.drawRRect(skia.RRect.MakeRectXY(skia.Rect(w * cx - 22, h * 0.66, w * cx + 22, h * 0.95), 16, 16), p2)
    return s.makeImageSnapshot()


# ------------------------------------------------------------------ malhas
class Mesh:
    """Malha com material único. verts (N,3), normals (N,3), uv (N,2) em px de textura."""

    def __init__(self, material, verts, normals, uv, tris, cull=True, emissive=None, alpha=1.0,
                 shell=False, name=''):
        self.material = material
        self.v = np.asarray(verts, np.float64)
        self.n = np.asarray(normals, np.float64)
        self.uv = np.asarray(uv, np.float32)
        self.tris = np.asarray(tris, np.int32)
        self.cull = cull
        self.emissive = emissive      # None ou nome do grupo de luz que controla o brilho
        self.alpha = alpha
        self.shell = shell
        self.name = name
        self.center = self.v.mean(0)
        self.light = None             # (N, G, 3) contribuição por grupo de luz
        self.ao = np.ones(len(self.v))


def quad(material, p0, pu, pv, normal=None, step=0.3, ppm=256, uv0=(0, 0), **kw):
    """Quadrilátero a partir do canto p0 com arestas pu e pv (vetores), subdividido."""
    p0 = np.asarray(p0, float); pu = np.asarray(pu, float); pv = np.asarray(pv, float)
    lu, lv = np.linalg.norm(pu), np.linalg.norm(pv)
    nu = max(1, int(math.ceil(lu / step))); nv = max(1, int(math.ceil(lv / step)))
    if normal is None:
        normal = np.cross(pu, pv); normal /= np.linalg.norm(normal)
    us = np.linspace(0, 1, nu + 1); vs = np.linspace(0, 1, nv + 1)
    U, V = np.meshgrid(us, vs)
    verts = p0 + U.reshape(-1, 1) * pu + V.reshape(-1, 1) * pv
    uv = np.stack([uv0[0] + U.ravel() * lu * ppm, uv0[1] + (1 - V.ravel()) * lv * ppm], 1)
    tris = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            b_, c_, d_ = a + 1, a + nu + 2, a + nu + 1
            tris += [(a, b_, c_), (a, c_, d_)]
    nrm = np.repeat(np.asarray(normal, float)[None], len(verts), 0)
    return Mesh(material, verts, nrm, uv, tris, **kw)


def merge(meshes):
    m0 = meshes[0]
    off = 0; V = []; N = []; UV = []; T = []
    for m in meshes:
        V.append(m.v); N.append(m.n); UV.append(m.uv); T.append(m.tris + off); off += len(m.v)
    out = Mesh(m0.material, np.concatenate(V), np.concatenate(N), np.concatenate(UV), np.concatenate(T),
               cull=m0.cull, emissive=m0.emissive, alpha=m0.alpha, shell=m0.shell, name=m0.name)
    return out


def box(material, x0, y0, z0, x1, y1, z1, step=0.3, ppm=256, faces='all', **kw):
    """Caixa sólida (normais para fora). faces: string com letras l r b t n f."""
    L = []
    sx, sy, sz = x1 - x0, y1 - y0, z1 - z0
    if faces == 'all':
        faces = 'lrbtnf'
    if 'n' in faces:  # face z0 (voltada para -z)
        L.append(quad(material, (x1, y0, z0), (-sx, 0, 0), (0, sy, 0), (0, 0, -1), step, ppm, **kw))
    if 'f' in faces:
        L.append(quad(material, (x0, y0, z1), (sx, 0, 0), (0, sy, 0), (0, 0, 1), step, ppm, **kw))
    if 'l' in faces:
        L.append(quad(material, (x0, y0, z0), (0, 0, sz), (0, sy, 0), (-1, 0, 0), step, ppm, **kw))
    if 'r' in faces:
        L.append(quad(material, (x1, y0, z1), (0, 0, -sz), (0, sy, 0), (1, 0, 0), step, ppm, **kw))
    if 't' in faces:
        L.append(quad(material, (x0, y1, z0), (sx, 0, 0), (0, 0, sz), (0, 1, 0), step, ppm, **kw))
    if 'b' in faces:
        L.append(quad(material, (x0, y0, z1), (sx, 0, 0), (0, 0, -sz), (0, -1, 0), step, ppm, **kw))
    for q in L:
        # garante winding coerente com a normal (para backface culling)
        a, b_, c_ = q.v[q.tris[0]]
        if np.dot(np.cross(b_ - a, c_ - a), q.n[0]) < 0:
            q.tris = q.tris[:, ::-1].copy()
    return merge(L)


def fix_winding(m):
    a, b_, c_ = m.v[m.tris[0]]
    if np.dot(np.cross(b_ - a, c_ - a), m.n[0]) < 0:
        m.tris = m.tris[:, ::-1].copy()
    return m


# ------------------------------------------------------------------ iluminação
class Light:
    def __init__(self, pos, color, radius, group, intensity=1.0, spot=None):
        self.pos = np.asarray(pos, float); self.color = np.asarray(color, float) / 255.0
        self.radius = radius; self.group = group; self.intensity = intensity
        self.spot = spot   # (direção, cos_corte) opcional


def bake(mesh, lights, groups, room=None):
    N = len(mesh.v)
    out = np.zeros((N, len(groups), 3))
    for L in lights:
        gi = groups.index(L.group)
        d = L.pos[None] - mesh.v
        dist = np.linalg.norm(d, axis=1) + 1e-6
        ldir = d / dist[:, None]
        lam = np.clip((mesh.n * ldir).sum(1), 0, 1) * 0.85 + 0.15 * np.clip((mesh.n * ldir).sum(1) + 1, 0, 1) * 0.5
        att = 1.0 / (1.0 + (dist / L.radius) ** 2)
        if L.spot is not None:
            sd, cc = L.spot
            sd = np.asarray(sd, float); sd /= np.linalg.norm(sd)
            cosang = (-ldir * sd[None]).sum(1)
            att *= np.clip((cosang - cc) / (1 - cc), 0, 1) ** 0.7 * 0.85 + 0.15
        out[:, gi, :] += (lam * att * L.intensity)[:, None] * L.color[None]
    mesh.light = out
    if room is not None:
        # oclusão ambiente falsa: escurece cantos entre paredes/piso/teto
        x0, x1, y0, y1, z0, z1 = room
        v = mesh.v
        dists = np.stack([np.abs(v[:, 0] - x0), np.abs(v[:, 0] - x1), np.abs(v[:, 1] - y0),
                          np.abs(v[:, 1] - y1), np.abs(v[:, 2] - z0), np.abs(v[:, 2] - z1)], 1)
        dists.sort(1)
        d2 = dists[:, 1]   # a menor é a própria superfície
        mesh.ao = 1 - 0.42 * np.exp(-d2 / 0.45)
    else:
        mesh.ao = np.ones(N)


def shade(mesh, gains, ambient):
    if mesh.emissive is not None:
        g = gains.get(mesh.emissive, 1.0)
        c = np.clip(np.full((len(mesh.v), 3), 0.25 + 0.75 * g), 0, 1)
        return c
    lin = ambient[None] + (mesh.light * gains_vec(gains)[None, :, None]).sum(1)
    lin = lin * mesh.ao[:, None]
    c = 1 - np.exp(-lin * 1.6)          # tone mapping suave
    return np.clip(c ** (1 / 2.0), 0, 1)


_GAINS_ORDER = []


def gains_vec(gains):
    return np.array([gains.get(g, 1.0) for g in _GAINS_ORDER])


def set_groups(groups):
    _GAINS_ORDER[:] = groups


# ------------------------------------------------------------------ desenho
def draw_mesh(canvas, cam, mesh, colors, shader, alpha=1.0):
    xc, yc, zc = cam.to_cam(mesh.v)
    T = mesh.tris
    zt = zc[T]
    keep = (zt > NEAR).any(1)
    if not keep.any():
        return
    T = T[keep]; zt = zt[keep]
    sx = DW / 2 + FOCAL * xc / np.maximum(zc, NEAR)
    sy = DH / 2 - FOCAL * yc / np.maximum(zc, NEAR)
    # descarta triângulos totalmente fora da tela
    tx = sx[T]; ty = sy[T]
    allin = (zt > NEAR).all(1)
    off = allin & ((tx.max(1) < -50) | (tx.min(1) > DW + 50) | (ty.max(1) < -50) | (ty.min(1) > DH + 50))
    T = T[~off]; zt = zt[~off]; allin = allin[~off]
    if mesh.cull and len(T):
        v0 = mesh.v[T[:, 0]]
        ok = ((cam.pos[None] - v0) * mesh.n[T[:, 0]]).sum(1) > 0
        T = T[ok]; zt = zt[ok]; allin = allin[ok]
    if not len(T):
        return
    order = np.argsort(-zt.mean(1))
    T = T[order]; allin = allin[order]
    P = np.stack([sx, sy], 1)
    UV = mesh.uv.astype(np.float64)
    C = colors
    pts = []; uvs = []; cols = []
    # triângulos totalmente na frente: usa índices diretos
    good = T[allin]
    out_P = list(P); out_UV = list(UV); out_C = list(C)
    idx = good.ravel().tolist()
    # triângulos que cruzam o plano próximo: recorta
    bad = T[~allin]
    if len(bad):
        Vc = np.stack([xc, yc, zc], 1)
        for tri in bad:
            poly = [(Vc[i], UV[i], C[i]) for i in tri]
            clipped = []
            for k in range(3):
                a_, b_ = poly[k], poly[(k + 1) % 3]
                ina, inb = a_[0][2] > NEAR, b_[0][2] > NEAR
                if ina:
                    clipped.append(a_)
                if ina != inb:
                    t = (NEAR - a_[0][2]) / (b_[0][2] - a_[0][2])
                    clipped.append(tuple(a_[j] + t * (b_[j] - a_[j]) for j in range(3)))
            if len(clipped) < 3:
                continue
            base = len(out_P)
            for (v, uv, c) in clipped:
                out_P.append(np.array([DW / 2 + FOCAL * v[0] / v[2], DH / 2 - FOCAL * v[1] / v[2]]))
                out_UV.append(uv); out_C.append(c)
            for k in range(1, len(clipped) - 1):
                idx += [base, base + k, base + k + 1]
    if not idx:
        return
    Pa = np.asarray(out_P); UVa = np.asarray(out_UV); Ca = np.asarray(out_C)
    a8 = int(255 * alpha)
    ci = ((a8 << 24) | ((Ca[:, 0] * 255).astype(np.uint32) << 16) | ((Ca[:, 1] * 255).astype(np.uint32) << 8)
          | (Ca[:, 2] * 255).astype(np.uint32)).astype(np.uint32)
    verts = skia.Vertices(skia.Vertices.kTriangles_VertexMode,
                          [skia.Point(x, y) for x, y in Pa.tolist()],
                          [skia.Point(x, y) for x, y in UVa.tolist()],
                          ci.tolist(), idx)
    paint = skia.Paint(Shader=shader, AntiAlias=True)
    canvas.drawVertices(verts, paint, skia.BlendMode.kModulate)


def glow(canvas, x, y, r, color, alpha):
    if alpha <= 0.003 or r <= 0:
        return
    c0 = skia.Color4f(color[0] / 255, color[1] / 255, color[2] / 255, min(1.0, alpha))
    c1 = skia.Color4f(color[0] / 255, color[1] / 255, color[2] / 255, 0.0)
    sh = skia.GradientShader.MakeRadial((x, y), r, [c0.toColor(), c1.toColor()])
    p = skia.Paint(Shader=sh, BlendMode=skia.BlendMode.kPlus)
    canvas.drawCircle(x, y, r, p)
