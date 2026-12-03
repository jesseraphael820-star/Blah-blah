# -*- coding: utf-8 -*-
"""Cenários 3D de "A Chave do 302"."""
import math
import numpy as np
import skia
import engine as E
from engine import quad, box, Light, Mesh

_TEX = {}


def T(name):
    """Shader de textura (criado uma vez por processo)."""
    if name not in _TEX:
        f = {
            'wood_floor': lambda: E.tex_wood_floor(),
            'wood_floor_old': lambda: E.tex_wood_floor(seed=21, base=(98, 70, 50)),
            'tiles': lambda: E.tex_tiles(),
            'tiles_hall': lambda: E.tex_tiles(seed=31, tiles=2, c1=(150, 146, 136), c2=(120, 116, 108), checker=True, grout=(70, 68, 62)),
            'lobby_floor': lambda: E.tex_tiles(seed=41, tiles=4, c1=(216, 208, 192), c2=(60, 58, 56), checker=True, grout=(40, 40, 40)),
            'wall_apto': lambda: E.tex_plaster((196, 186, 168), 1),
            'wall_hall': lambda: E.tex_plaster((178, 172, 150), 2),
            'wall_hall_low': lambda: E.tex_plaster((112, 96, 78), 3),
            'wall_lobby': lambda: E.tex_plaster((200, 194, 180), 4),
            'ceiling': lambda: E.tex_plaster((214, 212, 206), 5, strength=5),
            'wallpaper': lambda: E.tex_wallpaper(),
            'door': lambda: E.tex_door(),
            'door_dark': lambda: E.tex_door(seed=7, base=(70, 44, 28)),
            'door_white': lambda: E.tex_door(seed=8, base=(205, 198, 184)),
            'panel': lambda: E.tex_panel_wall(),
            'frame': lambda: E.tex_flat((70, 50, 34)),
            'frame_light': lambda: E.tex_flat((228, 224, 214)),
            'black': lambda: E.tex_flat((12, 12, 14)),
            'dark': lambda: E.tex_flat((34, 30, 28)),
            'metal': lambda: E.tex_flat((150, 152, 156)),
            'brass': lambda: E.tex_flat((196, 160, 80)),
            'fabric': lambda: E.tex_fabric(),
            'sofa': lambda: E.tex_fabric(seed=9, color=(126, 90, 70)),
            'curtain': lambda: E.tex_fabric(seed=10, color=(150, 60, 50)),
            'lace': lambda: E.tex_fabric(seed=11, color=(236, 230, 214)),
            'city': lambda: E.tex_city_night(),
            'cctv': lambda: E.tex_cctv(),
            'keyboard': lambda: E.tex_keyboard(),
            'elevator': lambda: E.tex_elevator(),
            'fluo': lambda: E.tex_flat((250, 252, 255)),
            'warm': lambda: E.tex_flat((255, 226, 170)),
            'shade': lambda: E.tex_flat((236, 200, 150)),
            'counter_top': lambda: E.tex_tiles(seed=51, tiles=1, c1=(70, 66, 64), c2=(70, 66, 64), grout=(70, 66, 64)),
            'tv': lambda: E.tex_flat((40, 44, 42)),
            'cabinet': lambda: E.tex_panel_wall(seed=13, base=(90, 60, 40)),
            'photo': lambda: E.tex_frame_photo(),
            'n301': lambda: E.tex_number_plate('301'),
            'n302': lambda: E.tex_number_plate('302'),
            'n303': lambda: E.tex_number_plate('303'),
            'n304': lambda: E.tex_number_plate('304'),
            'n204': lambda: E.tex_number_plate('204'),
            'blob': lambda: E.tex_blob(),
            'glass': lambda: E.tex_flat((30, 44, 60)),
            'plant': lambda: E.tex_fabric(seed=14, color=(52, 92, 50)),
            'pot': lambda: E.tex_flat((150, 80, 50)),
        }[name]
        img = f()
        _TEX[name] = img.makeShader(skia.TileMode.kRepeat, skia.TileMode.kRepeat)
    return _TEX[name]


# ------------------------------------------------------------ utilidades
def wall(material, axis, const, a0, a1, y0, y1, inward, holes=(), ppm=256, step=0.35, **kw):
    """Parede plana com buracos retangulares (portas/janelas).
    axis='x': parede no plano x=const, estende-se em z de a0 a a1.
    axis='z': parede no plano z=const, estende-se em x de a0 a a1.
    inward: sinal da normal ao longo do eixo (+1/-1)."""
    cuts = sorted(set([a0, a1] + [h[0] for h in holes] + [h[1] for h in holes]))
    meshes = []
    for i in range(len(cuts) - 1):
        s0, s1 = cuts[i], cuts[i + 1]
        mid = (s0 + s1) / 2
        ivs = [(y0, y1)]
        for (h0, h1, hy0, hy1) in holes:
            if h0 <= mid <= h1:
                new = []
                for (u0, u1) in ivs:
                    if hy1 <= u0 or hy0 >= u1:
                        new.append((u0, u1)); continue
                    if hy0 > u0: new.append((u0, hy0))
                    if hy1 < u1: new.append((hy1, u1))
                ivs = new
        for (u0, u1) in ivs:
            if u1 - u0 < 1e-3:
                continue
            if axis == 'x':
                p0 = (const, u0, s0); pu = (0, 0, s1 - s0); pv = (0, u1 - u0, 0); n = (inward, 0, 0)
            else:
                p0 = (s0, u0, const); pu = (s1 - s0, 0, 0); pv = (0, u1 - u0, 0); n = (0, 0, inward)
            q = quad(material, p0, pu, pv, n, step, ppm, uv0=(s0 * ppm, (y1 - u1) * ppm), **kw)
            meshes.append(E.fix_winding(q))
    return meshes


def floor_ceiling(room, fmat, cmat, fppm=420, cppm=256, step=0.35):
    x0, x1, y0, y1, z0, z1 = room
    f = quad(fmat, (x0, y0, z0), (x1 - x0, 0, 0), (0, 0, z1 - z0), (0, 1, 0), step, fppm, uv0=(x0 * fppm, z0 * fppm), shell=True)
    c = quad(cmat, (x0, y1, z0), (x1 - x0, 0, 0), (0, 0, z1 - z0), (0, -1, 0), step, cppm, shell=True)
    return [E.fix_winding(f), E.fix_winding(c)]


def door_frame(axis, const, a0, a1, h, inward, depth=0.12, w=0.07, mat='frame_light'):
    """Batente (três réguas) em volta de um vão de porta."""
    out = []
    d = depth * inward
    if axis == 'x':
        xa, xb = sorted([const - 0.01 * inward, const + d])
        out.append(box(mat, xa, 0, a0 - w, xb, h + w, a0, step=0.5, ppm=128))
        out.append(box(mat, xa, 0, a1, xb, h + w, a1 + w, step=0.5, ppm=128))
        out.append(box(mat, xa, h, a0 - w, xb, h + w, a1 + w, step=0.5, ppm=128))
    else:
        za, zb = sorted([const - 0.01 * inward, const + d])
        out.append(box(mat, a0 - w, 0, za, a0, h + w, zb, step=0.5, ppm=128))
        out.append(box(mat, a1, 0, za, a1 + w, h + w, zb, step=0.5, ppm=128))
        out.append(box(mat, a0 - w, h, za, a1 + w, h + w, zb, step=0.5, ppm=128))
    return out


def plate(mat, axis, const, a, y, inward, w=0.16, h=0.08):
    """Plaquinha com número na parede."""
    off = 0.015 * inward
    if axis == 'x':
        if inward > 0:
            q = quad(mat, (const + off, y, a - w / 2), (0, 0, w), (0, h, 0), (1, 0, 0), 1, 192 / w)
        else:
            q = quad(mat, (const + off, y, a + w / 2), (0, 0, -w), (0, h, 0), (-1, 0, 0), 1, 192 / w)
    else:
        if inward > 0:
            q = quad(mat, (a + w / 2, y, const + off), (-w, 0, 0), (0, h, 0), (0, 0, 1), 1, 192 / w)
        else:
            q = quad(mat, (a - w / 2, y, const + off), (w, 0, 0), (0, h, 0), (0, 0, -1), 1, 192 / w)
    return E.fix_winding(q)


class Door:
    """Folha de porta que gira em torno da dobradiça.
    hinge: (x, z); closed_dir: vetor unitário (dx, dz) da dobradiça para a outra borda
    com a porta fechada; open_sign: +1/-1 sentido de abertura."""

    def __init__(self, mat, hinge, closed_dir, width, height, open_sign, max_angle=100, thick=0.045):
        self.hinge = np.array([hinge[0], 0, hinge[1]], float)
        self.cd = np.array([closed_dir[0], 0, closed_dir[1]], float)
        self.width = width; self.height = height; self.open_sign = open_sign
        self.max_angle = max_angle
        nrm = np.array([-self.cd[2], 0, self.cd[0]])
        # malha local: eixo u ao longo da folha, eixo n espessura
        L = []
        u = self.cd * width; v = np.array([0, height, 0])
        for side in (+1, -1):
            p0 = self.hinge + nrm * side * thick / 2
            q = quad(mat, p0, u, v, nrm * side, 0.3, 560 / height)
            L.append(E.fix_winding(q))
        edge = quad('frame', self.hinge + self.cd * width - nrm * thick / 2, nrm * thick, v,
                    self.cd, 0.5, 128)
        L.append(E.fix_winding(edge))
        self.mesh = E.merge(L)
        self.mesh.material = mat
        # maçaneta
        self.knob_local = self.hinge + self.cd * (width - 0.07) + np.array([0, 1.02, 0])
        self.v0 = self.mesh.v.copy(); self.n0 = self.mesh.n.copy()
        self.angle = 0.0

    def set(self, amount):
        a = math.radians(self.max_angle * amount) * self.open_sign
        c, s = math.cos(a), math.sin(a)
        R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
        self.mesh.v = (self.v0 - self.hinge) @ R.T + self.hinge
        self.mesh.n = self.n0 @ R.T
        self.mesh.center = self.mesh.v.mean(0)
        self.knob = (self.knob_local - self.hinge) @ R.T + self.hinge


class Sprite:
    """Elemento 2D ancorado num ponto 3D (ordenado junto com as malhas)."""

    def __init__(self, pos, fn, name=''):
        self.pos = np.asarray(pos, float); self.fn = fn; self.name = name


class Set:
    def __init__(self, name):
        self.name = name
        self.pre = []        # malhas atrás das paredes (espaços vistos por portas)
        self.shell = []      # cômodo
        self.objs = []       # móveis
        self.doors = {}
        self.lights = []
        self.ambient = np.array([0.02, 0.02, 0.025])
        self.sprites = []
        self.glows = []      # (pos, raio_m, cor, grupo, força)
        self.room = None

    def finalize(self):
        groups = sorted(set(L.group for L in self.lights)) or ['none']
        self.groups = groups
        for m in self.pre + self.shell + self.objs + [d.mesh for d in self.doors.values()]:
            E.bake(m, self.lights, groups, self.room if m.shell else None)
        return self


# ============================================================ apartamento do Léo
def build_apto():
    S = Set('apto')
    room = (-3.0, 3.0, 0.0, 2.7, -2.2, 4.0)
    S.room = room
    x0, x1, y0, y1, z0, z1 = room
    # corredor externo, atrás da porta (parede x=3)
    hall = (3.0, 5.2, 0, 2.6, -3.0, 6.0)
    S.pre += wall('wall_hall', 'x', 5.2, -3, 6, 0, 2.6, -1)
    S.pre += wall('wall_hall', 'z', -3.0, 3, 5.2, 0, 2.6, 1)
    S.pre += wall('wall_hall', 'z', 6.0, 3, 5.2, 0, 2.6, -1)
    S.pre += floor_ceiling(hall, 'tiles_hall', 'ceiling')
    S.pre.append(E.fix_winding(quad('door_dark', (5.19, 0, 1.2), (0, 0, 0.95), (0, 2.1, 0), (-1, 0, 0), 0.4, 560 / 2.1)))
    for m in S.pre:
        m.shell = False
    # cômodo
    S.shell += floor_ceiling(room, 'wood_floor', 'ceiling')
    S.shell += wall('wall_apto', 'x', x0, z0, z1, y0, y1, 1)
    S.shell += wall('wall_apto', 'x', x1, z0, z1, y0, y1, -1, holes=[(1.175, 2.125, 0, 2.1)])
    S.shell += wall('wall_apto', 'z', z1, x0, x1, y0, y1, -1, holes=[(-1.2, 1.2, 0.9, 2.25)])
    S.shell += wall('wall_apto', 'z', z0, x0, x1, y0, y1, 1)
    for m in S.shell:
        m.shell = True
    # janela com vista da cidade
    S.objs.append(E.fix_winding(quad('city', (-1.2, 0.9, z1 + 0.25), (2.4, 0, 0), (0, 1.35, 0), (0, 0, -1), 0.6, 1024 / 2.4, uv0=(0, 448), emissive='city')))
    S.objs.append(box('frame_light', -1.25, 0.86, z1 - 0.12, 1.25, 0.92, z1 + 0.02, step=1, ppm=64))
    S.objs.append(box('frame_light', -0.03, 0.9, z1 - 0.06, 0.03, 2.25, z1 + 0.02, step=1, ppm=64))
    S.objs += door_frame('x', x1, 1.175, 2.125, 2.1, -1)
    # sofá, mesinha, estante, tapete
    S.objs.append(box('sofa', -2.9, 0, 0.2, -2.05, 0.45, 2.4))
    S.objs.append(box('sofa', -2.95, 0.45, 0.2, -2.7, 0.85, 2.4))
    S.objs.append(box('sofa', -2.9, 0.45, 0.2, -2.05, 0.65, 0.4))
    S.objs.append(box('sofa', -2.9, 0.45, 2.2, -2.05, 0.65, 2.4))
    S.objs.append(box('cabinet', -1.3, 0, 1.4, -0.5, 0.42, 2.1))
    S.objs.append(box('cabinet', 1.5, 0, 3.55, 2.9, 1.9, 3.95))
    S.objs.append(box('dark', 1.6, 1.0, 3.5, 2.8, 1.05, 3.6))
    tv = box('tv', -0.6, 0.55, 3.88, 0.6, 1.25, 3.95)
    S.objs.append(tv)
    S.doors['door'] = Door('door', (3.0, 2.125), (0, -1), 0.95, 2.1, +1, max_angle=95)
    # luzes
    S.lights.append(Light((0.0, 1.35, 0.45), (150, 185, 255), 0.9, 'phone', 0.9))
    S.lights.append(Light((0.0, 1.6, 4.4), (90, 110, 170), 3.5, 'city', 0.55))
    S.lights.append(Light((4.1, 2.45, 1.65), (230, 240, 255), 2.4, 'hall', 2.4))
    S.lights.append(Light((3.4, 1.5, 1.65), (230, 240, 255), 1.6, 'hall', 0.9))
    S.ambient = np.array([0.012, 0.014, 0.022])
    S.glows.append(((4.1, 2.58, 1.65), 0.9, (230, 240, 255), 'hall', 0.5))
    S.hall_fixture = box('fluo', 3.8, 2.56, 1.2, 4.4, 2.6, 2.1, step=1, emissive='hall')
    S.pre.append(S.hall_fixture)
    return S.finalize()


# ============================================================ corredor do 3º andar
def build_corredor():
    S = Set('corredor')
    room = (-1.0, 1.0, 0.0, 2.6, -4.0, 14.0)
    S.room = room
    x0, x1, y0, y1, z0, z1 = room
    # apartamento da Dona Cida (atrás da porta 301, parede direita x=1)
    cida = (1.0, 4.5, 0, 2.6, 0.0, 3.5)
    S.pre += wall('wallpaper', 'x', 4.5, 0, 3.5, 0, 2.6, -1)
    S.pre += wall('wall_apto', 'z', 0.0, 1, 4.5, 0, 2.6, 1)
    S.pre += wall('wall_apto', 'z', 3.5, 1, 4.5, 0, 2.6, -1)
    S.pre += floor_ceiling(cida, 'wood_floor', 'ceiling')
    # 302 por dentro (parede esquerda x=-1): escuro, com brilho de vela
    r302 = (-5.0, -1.0, 0, 2.7, 1.0, 5.0)
    S.pre += wall('wallpaper', 'x', -5.0, 1, 5, 0, 2.7, 1)
    S.pre += wall('wallpaper', 'z', 1.0, -5, -1, 0, 2.7, 1)
    S.pre += wall('wallpaper', 'z', 5.0, -5, -1, 0, 2.7, -1)
    S.pre += floor_ceiling(r302, 'wood_floor_old', 'ceiling')
    S.pre.append(box('lace', -3.6, 0, 2.3, -2.6, 0.76, 3.3))
    for m in S.pre:
        m.shell = False
    S.shell += floor_ceiling(room, 'tiles_hall', 'ceiling')
    # rodapé escuro + parede clara: duas faixas
    left_holes = [(2.4, 3.3, 0, 2.1), (8.0, 8.9, 0, 2.1)]
    right_holes = [(0.9, 1.8, 0, 2.1), (5.5, 6.4, 0, 2.1)]
    S.shell += wall('wall_hall', 'x', x0, z0, z1, y0, y1, 1, holes=left_holes)
    S.shell += wall('wall_hall', 'x', x1, z0, z1, y0, y1, -1, holes=right_holes)
    S.shell += wall('wall_hall', 'z', z0, x0, x1, y0, y1, 1)
    S.shell += wall('wall_hall', 'z', z1, x0, x1, y0, y1, -1, holes=[(-0.55, 0.55, 0, 2.1)])
    for m in S.shell:
        m.shell = True
    # elevador no fim
    S.objs.append(E.fix_winding(quad('elevator', (-0.55, 0, z1 - 0.02), (1.1, 0, 0), (0, 2.1, 0), (0, 0, -1), 0.5, 512 / 2.1)))
    S.objs += door_frame('z', z1, -0.55, 0.55, 2.1, -1, mat='metal')
    # faixa de lambri nas paredes
    for (axis, c, inw) in (('x', x0, 1), ('x', x1, -1)):
        holes = left_holes if c == x0 else right_holes
        for m in wall('wall_hall_low', axis, c + 0.004 * inw, z0, z1, 0, 0.95, inw, holes=holes):
            S.objs.append(m)
    # portas e batentes
    S.objs += door_frame('x', x0, 2.4, 3.3, 2.1, 1)
    S.objs += door_frame('x', x0, 8.0, 8.9, 2.1, 1)
    S.objs += door_frame('x', x1, 0.9, 1.8, 2.1, -1)
    S.objs += door_frame('x', x1, 5.5, 6.4, 2.1, -1)
    S.doors['door302'] = Door('door_dark', (-1.0, 3.3), (0, -1), 0.9, 2.1, +1, max_angle=88)
    S.doors['door304'] = Door('door', (-1.0, 8.9), (0, -1), 0.9, 2.1, -1)
    S.doors['cida_door'] = Door('door', (1.0, 0.9), (0, 1), 0.9, 2.1, +1, max_angle=75)
    S.doors['door303'] = Door('door', (1.0, 5.5), (0, 1), 0.9, 2.1, -1)
    S.objs.append(plate('n302', 'x', x0 + 0.005, 2.85, 2.18, 1))
    S.objs.append(plate('n304', 'x', x0 + 0.005, 8.45, 2.18, 1))
    S.objs.append(plate('n301', 'x', x1 - 0.005, 1.35, 2.18, -1))
    S.objs.append(plate('n303', 'x', x1 - 0.005, 5.95, 2.18, -1))
    # luminárias fluorescentes
    for i, z in enumerate([-1.5, 2.0, 5.5, 9.0, 12.5]):
        g = 'fluo%d' % i
        S.objs.append(box('fluo', -0.12, 2.56, z - 0.6, 0.12, 2.6, z + 0.6, step=1, emissive=g))
        S.lights.append(Light((0, 2.45, z), (225, 238, 255), 2.2, g, 1.5))
        S.glows.append(((0, 2.56, z), 0.75, (225, 238, 255), g, 0.35))
    S.lights.append(Light((3.0, 2.2, 1.8), (255, 190, 120), 1.6, 'cida', 1.2))
    S.lights.append(Light((-3.1, 0.9, 2.8), (255, 160, 80), 0.9, 'candle', 1.0))
    S.ambient = np.array([0.03, 0.032, 0.035])
    return S.finalize()


# ============================================================ portaria
def build_portaria():
    S = Set('portaria')
    room = (-4.0, 4.0, 0.0, 3.0, -2.5, 5.0)
    S.room = room
    x0, x1, y0, y1, z0, z1 = room
    # rua lá fora (porta de vidro na parede esquerda)
    S.pre.append(E.fix_winding(quad('city', (-6.0, -0.5, 4.0), (0, 0, -6.0), (0, 3.5, 0), (1, 0, 0), 0.8, 1024 / 6.0, uv0=(0, 420), emissive='city')))
    S.shell += floor_ceiling(room, 'lobby_floor', 'ceiling', fppm=300)
    S.shell += wall('wall_lobby', 'x', x0, z0, z1, y0, y1, 1, holes=[(0.2, 2.6, 0.0, 2.5)])
    S.shell += wall('wall_lobby', 'x', x1, z0, z1, y0, y1, -1, holes=[(1.4, 2.5, 0, 2.2)])
    S.shell += wall('panel', 'z', z1, x0, x1, y0, y1, -1)
    S.shell += wall('wall_lobby', 'z', z0, x0, x1, y0, y1, 1)
    for m in S.shell:
        m.shell = True
    S.objs += door_frame('x', x0, 0.2, 2.6, 2.5, 1, mat='metal', w=0.06)
    S.objs.append(box('metal', x0 - 0.02, 0, 1.38, x0 + 0.06, 2.5, 1.42, step=1))
    S.objs.append(E.fix_winding(quad('elevator', (x1 - 0.01, 0, 2.5), (0, 0, -1.1), (0, 2.2, 0), (-1, 0, 0), 0.5, 512 / 2.2)))
    S.objs += door_frame('x', x1, 1.4, 2.5, 2.2, -1, mat='metal')
    # balcão
    S.objs.append(box('panel', -1.3, 0, 1.55, 1.3, 1.05, 2.0, step=0.3))
    S.objs.append(box('counter_top', -1.38, 1.05, 1.5, 1.38, 1.1, 2.08, step=0.3))
    # monitores CCTV na parede do fundo
    for i, x in enumerate([-1.05, -0.35]):
        S.objs.append(box('black', x - 0.32, 1.95, z1 - 0.2, x + 0.32, 2.42, z1 - 0.02, step=1))
        S.objs.append(E.fix_winding(quad('cctv', (x - 0.28, 1.99, z1 - 0.205), (0.56, 0, 0), (0, 0.39, 0), (0, 0, -1), 1, 320 / 0.56, emissive='cctv')))
    S.objs.append(E.fix_winding(quad('keyboard', (0.75, 1.25, z1 - 0.03), (1.1, 0, 0), (0, 0.77, 0), (0, 0, -1), 1, 512 / 1.1)))
    # vaso de planta
    S.objs.append(box('pot', 2.9, 0, 4.1, 3.5, 0.55, 4.7))
    S.objs.append(box('plant', 2.75, 0.55, 3.95, 3.65, 1.6, 4.85, step=0.3))
    # luzes
    for i, (x, z) in enumerate([(-2.0, 0.0), (2.0, 0.0), (0, 3.6), (-2.2, 3.4), (2.2, 3.4)]):
        S.lights.append(Light((x, 2.9, z), (255, 222, 180), 2.2, 'ceil', 0.9))
        S.objs.append(box('warm', x - 0.12, 2.97, z - 0.12, x + 0.12, 3.0, z + 0.12, step=1, emissive='ceil'))
        S.glows.append(((x, 2.97, z), 0.45, (255, 220, 170), 'ceil', 0.3))
    S.lights.append(Light((-0.6, 1.5, 1.8), (255, 200, 130), 1.0, 'desk', 1.2))
    S.lights.append(Light((-0.7, 2.2, 4.6), (150, 220, 170), 0.9, 'cctv', 0.6))
    S.lights.append(Light((-5.0, 2.0, 1.4), (130, 160, 230), 3.0, 'city', 0.4))
    S.ambient = np.array([0.05, 0.045, 0.04])
    return S.finalize()


# ============================================================ dentro do 302
def build_dentro302():
    S = Set('dentro302')
    room = (-3.0, 3.0, 0.0, 2.7, -1.6, 4.5)
    S.room = room
    x0, x1, y0, y1, z0, z1 = room
    # corredor visto pela porta de entrada (parede esquerda x=-3)
    hall = (-5.0, -3.0, 0, 2.6, -2.0, 3.0)
    S.pre += wall('wall_hall', 'x', -5.0, -2, 3, 0, 2.6, 1)
    S.pre += floor_ceiling(hall, 'tiles_hall', 'ceiling')
    for m in S.pre:
        m.shell = False
    S.shell += floor_ceiling(room, 'wood_floor_old', 'ceiling')
    S.shell += wall('wallpaper', 'x', x0, z0, z1, y0, y1, 1, holes=[(0.3, 1.2, 0, 2.1)])
    S.shell += wall('wallpaper', 'x', x1, z0, z1, y0, y1, -1)
    S.shell += wall('wallpaper', 'z', z1, x0, x1, y0, y1, -1, holes=[(1.0, 2.4, 0.95, 2.2)])
    S.shell += wall('wallpaper', 'z', z0, x0, x1, y0, y1, 1)
    for m in S.shell:
        m.shell = True
    S.objs += door_frame('x', x0, 0.3, 1.2, 2.1, 1, mat='frame')
    S.doors['entry'] = Door('door_dark', (-3.0, 1.2), (0, -1), 0.9, 2.1, +1, max_angle=80)
    S.doors['entry'].set(1.0)
    # janela com cortinas
    S.objs.append(E.fix_winding(quad('city', (1.0, 0.95, z1 + 0.2), (1.4, 0, 0), (0, 1.25, 0), (0, 0, -1), 0.6, 1024 / 1.4, uv0=(0, 110), emissive='city')))
    S.objs.append(box('curtain', 0.75, 0.6, z1 - 0.12, 1.15, 2.45, z1 - 0.02, step=0.3))
    S.objs.append(box('curtain', 2.25, 0.6, z1 - 0.12, 2.65, 2.45, z1 - 0.02, step=0.3))
    # mesa com toalha de renda
    S.objs.append(box('lace', -0.62, 0.72, 0.95, 0.62, 0.77, 1.85, step=0.25))
    S.objs.append(box('lace', -0.6, 0.35, 0.97, 0.6, 0.72, 1.83, step=0.25, faces='lrnf'))
    for (lx, lz) in [(-0.52, 1.05), (0.52, 1.05), (-0.52, 1.75), (0.52, 1.75)]:
        S.objs.append(box('cabinet', lx - 0.03, 0, lz - 0.03, lx + 0.03, 0.35, lz + 0.03, step=1))
    # sofá coberto com lençol
    S.objs.append(box('fabric', -1.3, 0, 3.6, 1.0, 0.5, 4.4, step=0.25))
    S.objs.append(box('fabric', -1.3, 0.5, 4.1, 1.0, 1.0, 4.45, step=0.25))
    # TV antiga no móvel
    S.objs.append(box('cabinet', -2.85, 0, 3.6, -1.75, 0.7, 4.35))
    S.objs.append(box('tv', -2.65, 0.7, 3.75, -1.95, 1.25, 4.3))
    S.objs.append(box('black', -2.58, 0.76, 3.74, -2.02, 1.18, 3.75, step=1))
    # porta-retrato na parede do fundo
    S.objs.append(E.fix_winding(quad('photo', (-0.55, 1.45, z1 - 0.015), (0.4, 0, 0), (0, 0.5, 0), (0, 0, -1), 1, 256 / 0.4)))
    # abajur de pé
    S.objs.append(box('dark', 2.42, 0, 3.32, 2.48, 1.45, 3.38, step=1))
    S.objs.append(box('shade', 2.2, 1.45, 3.1, 2.7, 1.8, 3.6, step=0.5, emissive='lamp'))
    # luzes
    S.lights.append(Light((0.1, 0.95, 1.3), (255, 170, 90), 1.1, 'candle', 1.3))
    S.lights.append(Light((2.45, 1.6, 3.35), (255, 200, 140), 2.6, 'lamp', 1.6))
    S.lights.append(Light((-4.0, 2.4, 0.75), (225, 235, 255), 2.0, 'hall', 1.2))
    S.lights.append(Light((1.7, 1.6, 4.9), (100, 120, 180), 2.0, 'city', 0.35))
    S.glows.append(((2.45, 1.62, 3.35), 0.9, (255, 200, 140), 'lamp', 0.45))
    S.ambient = np.array([0.02, 0.018, 0.016])
    return S.finalize()


BUILDERS = {'apto': build_apto, 'corredor': build_corredor, 'porta302': build_corredor,
            'portaria': build_portaria, 'dentro302': build_dentro302}
