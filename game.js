import * as THREE from './lib/three.module.min.js';

// ---------- util ----------
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mapRand = mulberry32(1337);
const mr = (a = 0, b = 1) => a + (b - a) * mapRand();

const MAP_R = 128;
const BOT_COUNT = 24; // + jogador
const PLAYER_H = 1.9, PLAYER_RAD = 0.4;
const NAMES = ['Raio', 'Lobo', 'Fênix', 'Sombra', 'Tigre', 'Falcão', 'Cobra', 'Viper', 'Trovão', 'Nômade', 'Ás', 'Jaguar', 'Corvo', 'Titã', 'Furia', 'Gelo', 'Zen', 'Kira', 'Duque', 'Neo', 'Blaze', 'Onça', 'Pirata', 'Mestre', 'Ninja'];

// ---------- renderer / scene ----------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
const scene = new THREE.Scene();
const SKY = 0x8ec9f0;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 40, 190);
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 260);
scene.add(new THREE.HemisphereLight(0xdff1ff, 0x5a6b45, 1.0));
const sun = new THREE.DirectionalLight(0xfff2d0, 1.3);
sun.position.set(60, 100, 40);
scene.add(sun);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

// ---------- world ----------
const boxes = []; // colisão e raios
function addBox(x0, x1, y0, y1, z0, z1) { const b = { x0, x1, y0, y1, z0, z1 }; boxes.push(b); return b; }
function boxMesh(x0, x1, y0, y1, z0, z1, material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  scene.add(m);
  return m;
}
function solid(x0, x1, y0, y1, z0, z1, material) { addBox(x0, x1, y0, y1, z0, z1); return boxMesh(x0, x1, y0, y1, z0, z1, material); }

const buildingSpots = [];
const lootSpots = [];

function buildWorld() {
  // chão, praia, água
  const ground = new THREE.Mesh(new THREE.CircleGeometry(MAP_R + 4, 48), mat(0x5fae4e));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const beach = new THREE.Mesh(new THREE.RingGeometry(MAP_R - 8, MAP_R + 12, 48), mat(0xe6d49a));
  beach.rotation.x = -Math.PI / 2; beach.position.y = 0.02; scene.add(beach);
  const water = new THREE.Mesh(new THREE.CircleGeometry(600, 32), new THREE.MeshBasicMaterial({ color: 0x2f7fc4 }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.3; scene.add(water);
  for (let i = 0; i < 30; i++) {
    const r = mr(5, 16), a = mr(0, 6.28), d = mr(0, MAP_R - 25);
    const p = new THREE.Mesh(new THREE.CircleGeometry(r, 10), mat(mr() > 0.5 ? 0x6bbd57 : 0x4f9a43));
    p.rotation.x = -Math.PI / 2; p.position.set(Math.cos(a) * d, 0.01, Math.sin(a) * d); scene.add(p);
  }

  // estrada em anel
  const road = new THREE.Mesh(new THREE.RingGeometry(57.5, 66.5, 72), mat(0x8a7b62));
  road.rotation.x = -Math.PI / 2; road.position.y = 0.025; scene.add(road);
  const lane = new THREE.Mesh(new THREE.RingGeometry(61.85, 62.15, 72), mat(0xd9d2b0));
  lane.rotation.x = -Math.PI / 2; lane.position.y = 0.03; scene.add(lane);

  // prédios
  const wallMats = [mat(0xd9c7a3), mat(0xb9c7d9), mat(0xd9a3a3), mat(0xa3d9b4)];
  const roofMats = [mat(0x8a3b2c), mat(0x3b5a8a), mat(0x555555)];
  let tries = 0;
  while (buildingSpots.length < 15 && tries++ < 400) {
    const x = mr(-95, 95), z = mr(-95, 95);
    if (Math.hypot(x, z) > MAP_R - 28) continue;
    if (Math.abs(Math.hypot(x, z) - 62) < 12) continue;
    if (buildingSpots.some(s => Math.hypot(s.x - x, s.z - z) < 34)) continue;
    const w = mr(9, 13), d = mr(8, 11), h = 3, t = 0.4;
    const wm = wallMats[(mapRand() * wallMats.length) | 0];
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    const door = 2.4;
    solid(x0, x1, 0, h, z0, z0 + t, wm); // fundo
    solid(x0, x0 + t, 0, h, z0, z1, wm);
    solid(x1 - t, x1, 0, h, z0, z1, wm);
    solid(x0, x - door / 2, 0, h, z1 - t, z1, wm); // frente com porta
    solid(x + door / 2, x1, 0, h, z1 - t, z1, wm);
    // janela lateral (vão): reabrir não é necessário, um teto cobre
    solid(x0 - 0.3, x1 + 0.3, h, h + 0.4, z0 - 0.3, z1 + 0.3, roofMats[(mapRand() * roofMats.length) | 0]);
    buildingSpots.push({ x, z, w, d });
    // interior
    const cx = mr(x0 + 2, x1 - 2), cz = mr(z0 + 2, z1 - 3);
    lootSpots.push({ x: cx, z: cz }, { x: mr(x0 + 1.5, x1 - 1.5), z: mr(z0 + 1.5, z1 - 3) });
    solid(x0 + 1, x0 + 2, 0, 1, z0 + 1, z0 + 2, mat(0x8a6a3b));
  }

  // caixas (instanciadas)
  const crates = [];
  for (const b of buildingSpots) {
    for (let i = 0; i < 4; i++) crates.push([b.x + mr(-b.w, b.w) * 0.9, b.z + mr(-b.d, b.d) * 1.2]);
  }
  for (let i = 0; i < 40; i++) { const a = mr(0, 6.28), d = mr(0, MAP_R - 15); crates.push([Math.cos(a) * d, Math.sin(a) * d]); }
  const crateOk = [];
  for (const [x, z] of crates) {
    if (Math.hypot(x, z) > MAP_R - 10) continue;
    if (Math.abs(Math.hypot(x, z) - 62) < 6) continue;
    if (buildingSpots.some(s => Math.abs(x - s.x) < s.w / 2 + 1.5 && Math.abs(z - s.z) < s.d / 2 + 1.5)) continue;
    crateOk.push([x, z]);
  }
  const crateMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 1, 1.4), mat(0xffffff), crateOk.length);
  const dummy = new THREE.Object3D(); const col = new THREE.Color();
  crateOk.forEach(([x, z], i) => {
    addBox(x - 0.7, x + 0.7, 0, 1, z - 0.7, z + 0.7);
    dummy.position.set(x, 0.5, z); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); crateMesh.setMatrixAt(i, dummy.matrix);
    crateMesh.setColorAt(i, col.setHex([0x9c6b30, 0x7a5524, 0x4f6f8f][i % 3]));
    if (i % 2 === 0) lootSpots.push({ x: x + 1.6, z });
  });
  scene.add(crateMesh);

  // árvores (instanciadas)
  const trees = [];
  let tt = 0;
  while (trees.length < 170 && tt++ < 1500) {
    const a = mr(0, 6.28), d = Math.sqrt(mapRand()) * (MAP_R - 6);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(d - 62) < 6) continue;
    if (buildingSpots.some(s => Math.abs(x - s.x) < s.w / 2 + 3 && Math.abs(z - s.z) < s.d / 2 + 3)) continue;
    if (crateOk.some(([cx, cz]) => Math.hypot(cx - x, cz - z) < 2)) continue;
    if (trees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 3)) continue;
    trees.push([x, z]);
  }
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.32, 2.4, 5), mat(0x6b4a2b), trees.length);
  const leaf1 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 2.6, 6), mat(0x2f7d3a), trees.length);
  const leaf2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.25, 2.2, 6), mat(0x38924a), trees.length);
  trees.forEach(([x, z], i) => {
    addBox(x - 0.3, x + 0.3, 0, 4, z - 0.3, z + 0.3);
    const s = mr(0.85, 1.3);
    dummy.rotation.set(0, mr(0, 6), 0); dummy.scale.set(s, s, s);
    dummy.position.set(x, 1.2 * s, z); dummy.updateMatrix(); trunk.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 3.0 * s, z); dummy.updateMatrix(); leaf1.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 4.5 * s, z); dummy.updateMatrix(); leaf2.setMatrixAt(i, dummy.matrix);
  });
  scene.add(trunk, leaf1, leaf2);

  // pedras
  const rockMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat(0x8d8d8d), 28);
  for (let i = 0; i < 28; i++) {
    const a = mr(0, 6.28); let d = mr(0, MAP_R - 12); if (Math.abs(d - 62) < 7) d = d < 62 ? 50 : 72; const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const s = mr(0.8, 1.8);
    dummy.position.set(x, s * 0.4, z); dummy.scale.set(s, s * 0.8, s); dummy.rotation.set(mr(0, 3), mr(0, 3), 0); dummy.updateMatrix();
    rockMesh.setMatrixAt(i, dummy.matrix);
    if (!buildingSpots.some(b => Math.abs(x - b.x) < b.w / 2 + 2 && Math.abs(z - b.z) < b.d / 2 + 2)) addBox(x - s * 0.7, x + s * 0.7, 0, s * 0.8, z - s * 0.7, z + s * 0.7);
  }
  scene.add(rockMesh);
}
buildWorld();

// ---------- colisão ----------
function blocked(x, z, y, h) {
  for (const b of boxes) {
    if (y + h > b.y0 && y < b.y1 - 0.15 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true;
  }
  return false;
}
function collide(e) {
  for (const b of boxes) {
    if (!(e.y + PLAYER_H > b.y0 && e.y < b.y1 - 0.15)) continue;
    const cx = clamp(e.x, b.x0, b.x1), cz = clamp(e.z, b.z0, b.z1);
    let dx = e.x - cx, dz = e.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= PLAYER_RAD * PLAYER_RAD) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (PLAYER_RAD - d) / d; e.x += dx * k; e.z += dz * k; e.hitWall = true; }
    else {
      const l = e.x - b.x0, r = b.x1 - e.x, t = e.z - b.z0, f = b.z1 - e.z;
      const m = Math.min(l, r, t, f);
      if (m === l) e.x = b.x0 - PLAYER_RAD; else if (m === r) e.x = b.x1 + PLAYER_RAD; else if (m === t) e.z = b.z0 - PLAYER_RAD; else e.z = b.z1 + PLAYER_RAD;
      e.hitWall = true;
    }
  }
}
function groundAt(e) {
  let g = 0;
  for (const b of boxes) {
    if (b.y1 <= e.y + 0.35 && b.y1 > g && e.x > b.x0 - 0.15 && e.x < b.x1 + 0.15 && e.z > b.z0 - 0.15 && e.z < b.z1 + 0.15) g = b.y1;
  }
  return g;
}
function physics(e, dt) {
  e.hitWall = false;
  const acc = e.onGround ? 18 : 3.5, kk = 1 - Math.exp(-acc * dt);
  e.vx += (e.tvx - e.vx) * kk; e.vz += (e.tvz - e.vz) * kk;
  e.x += (e.vx + e.kx) * dt; e.z += (e.vz + e.kz) * dt;
  const dk = Math.exp(-(e.onGround ? 5 : 1) * dt); e.kx *= dk; e.kz *= dk;
  const r = Math.hypot(e.x, e.z);
  if (r > MAP_R) { e.x *= MAP_R / r; e.z *= MAP_R / r; }
  collide(e);
  const g = groundAt(e);
  e.vy -= 24 * dt;
  e.y += e.vy * dt;
  if (e.y <= g) { e.y = g; e.vy = 0; e.onGround = true; } else e.onGround = e.y - g < 0.05;
}

// ray vs box (slab). retorna t ou Infinity
function rayBox(ox, oy, oz, dx, dy, dz, b, maxT) {
  let t0 = 0, t1 = maxT;
  const o = [ox, oy, oz], d = [dx, dy, dz], lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return Infinity; continue; }
    let a = (lo[i] - o[i]) / d[i], c = (hi[i] - o[i]) / d[i];
    if (a > c) { const s = a; a = c; c = s; }
    if (a > t0) t0 = a; if (c < t1) t1 = c;
    if (t0 > t1) return Infinity;
  }
  return t0;
}
function rayBoxes(ox, oy, oz, dx, dy, dz, maxT) {
  let best = maxT;
  for (const b of boxes) { const t = rayBox(ox, oy, oz, dx, dy, dz, b, best); if (t < best) best = t; }
  return best;
}
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz;
  const tc = lx * dx + ly * dy + lz * dz;
  if (tc < 0) return Infinity;
  const d2 = lx * lx + ly * ly + lz * lz - tc * tc;
  if (d2 > r * r) return Infinity;
  return tc - Math.sqrt(r * r - d2);
}

// ---------- entidades ----------
const entities = [];
let player = null;
// ---------- modelos (geometria mesclada, cor por vértice) ----------
const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd34d });
const _m4 = new THREE.Matrix4(), _qq = new THREE.Quaternion(), _ee = new THREE.Euler(), _one = new THREE.Vector3(1, 1, 1), _pp = new THREE.Vector3();
function merge(parts) {
  const Pp = [], Nn = [], Cc = [], col = new THREE.Color();
  for (const it of parts) {
    const g = it.g.index ? it.g.toNonIndexed() : it.g.clone();
    const r = it.r || [0, 0, 0];
    _ee.set(r[0], r[1], r[2]); _qq.setFromEuler(_ee); _pp.set(it.p[0], it.p[1], it.p[2]); _m4.compose(_pp, _qq, _one);
    g.applyMatrix4(_m4);
    const pa = g.attributes.position.array, na = g.attributes.normal.array;
    for (let i = 0; i < pa.length; i++) { Pp.push(pa[i]); Nn.push(na[i]); }
    col.setHex(it.c);
    for (let i = 0; i < pa.length / 3; i++) Cc.push(col.r, col.g, col.b);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
  return out;
}
const B = (w, h, d, p, c, r) => ({ g: new THREE.BoxGeometry(w, h, d), p, c, r });
const CZ = (rad, len, p, c) => ({ g: new THREE.CylinderGeometry(rad, rad, len, 8), p, c, r: [Math.PI / 2, 0, 0] });
const SP = (rad, p, c) => ({ g: new THREE.SphereGeometry(rad, 8, 6), p, c });

// origem na empunhadura; cano aponta para -Z; m = distância da boca do cano
const GUNS = {
  pistol: { m: 0.3, parts: [
    B(.05, .075, .24, [0, .04, -.1], 0x2e2e33), B(.045, .11, .055, [0, -.04, .03], 0x1c1c1c, [.28, 0, 0]),
    CZ(.013, .07, [0, .045, -.25], 0x111111), B(.02, .02, .03, [0, .092, -.02], 0x111111), B(.012, .02, .02, [0, .092, -.2], 0x111111)] },
  smg: { m: 0.42, parts: [
    B(.06, .1, .3, [0, .02, -.12], 0x34363a), CZ(.014, .14, [0, .03, -.34], 0x151515), B(.04, .19, .06, [0, -.11, -.08], 0x1a1a1a),
    B(.04, .1, .05, [0, -.07, .05], 0x222222, [.2, 0, 0]), B(.035, .05, .16, [0, .02, .16], 0x222222), B(.03, .03, .08, [0, .09, -.1], 0x111111),
    B(.05, .04, .1, [0, .0, -.3], 0x4a4d52)] },
  ar: { m: 0.82, parts: [
    B(.07, .11, .46, [0, .02, -.1], 0x3a3d33), B(.075, .085, .3, [0, .0, -.44], 0x2a2c25), CZ(.014, .22, [0, .02, -.7], 0x111111),
    B(.05, .21, .075, [0, -.14, -.12], 0x1a1a1a, [.22, 0, 0]), B(.06, .1, .26, [0, 0, .22], 0x4a3b2a), B(.04, .1, .05, [0, -.08, .04], 0x222222, [.2, 0, 0]),
    B(.03, .05, .12, [0, .095, -.1], 0x111111), B(.015, .05, .015, [0, .08, -.62], 0x111111), B(.045, .03, .14, [0, .08, -.3], 0x555a50)] },
  shotgun: { m: 0.84, parts: [
    CZ(.022, .72, [0, .035, -.46], 0x2a2a2a), CZ(.016, .56, [0, -.015, -.42], 0x3a3a3a), B(.07, .06, .24, [0, -.02, -.4], 0x5a3a1e),
    B(.06, .1, .32, [0, .0, -.02], 0x2d2d30), B(.06, .11, .3, [0, -.015, .26], 0x6b4a2b), B(.04, .1, .05, [0, -.07, .04], 0x2a2a2a, [.2, 0, 0]),
    B(.015, .025, .015, [0, .07, -.8], 0xd0d0d0)] },
  sniper: { m: 1.1, parts: [
    CZ(.016, .92, [0, .035, -.64], 0x1a1a1a), B(.06, .1, .52, [0, 0, -.12], 0x2e3a2e), CZ(.033, .3, [0, .13, -.14], 0x111111),
    SP(.035, [0, .13, -.3], 0x4aa8ff), SP(.03, [0, .13, .02], 0x2a2a2a), B(.03, .05, .12, [0, .09, -.14], 0x111111), B(.06, .11, .36, [0, -.01, .3], 0x2e3a2e),
    B(.04, .1, .06, [0, -.09, -.04], 0x1a1a1a), B(.01, .1, .01, [-.035, -.04, -.78], 0x111111, [0, 0, .5]), B(.01, .1, .01, [.035, -.04, -.78], 0x111111, [0, 0, -.5]),
    B(.04, .1, .05, [0, -.07, .08], 0x222222, [.2, 0, 0])] },
};
const gunGeos = {};
for (const k in GUNS) gunGeos[k] = merge(GUNS[k].parts);

const pick4 = (a) => a[(Math.random() * a.length) | 0];
function makeSoldier(outfit) {
  const skinC = pick4([0xf0c8a0, 0xd9a77c, 0xb07a52, 0x7a5233]);
  const pants = pick4([0x2d3a52, 0x3b3a30, 0x2b2b2b, 0x4a4036]);
  const vest = pick4([0x3b3f35, 0x2e3440, 0x5a4a32, 0x2a2a2a]);
  const helm = pick4([0x333b2f, 0x2c2f38, 0x4a4a4a, 0x6b3a2a]);
  const g = new THREE.Group();
  const body = new THREE.Mesh(merge([
    B(.38, .2, .24, [0, .92, 0], pants), B(.5, .56, .28, [0, 1.26, 0], outfit), B(.54, .4, .33, [0, 1.3, 0], vest),
    B(.46, .08, .3, [0, 1.04, 0], 0x1c1c1c), B(.12, .1, .06, [-.12, 1.2, -.18], 0x2a2a2a), B(.12, .1, .06, [.12, 1.2, -.18], 0x2a2a2a),
    B(.34, .44, .16, [0, 1.3, .25], pick4([0x4a4030, 0x2f3a2f, 0x3a3a45])),
    { g: new THREE.CylinderGeometry(.06, .07, .1, 6), p: [0, 1.58, 0], c: skinC },
    SP(.17, [0, 1.73, 0], skinC),
    { g: new THREE.SphereGeometry(.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), p: [0, 1.75, 0], c: helm },
    B(.3, .03, .1, [0, 1.77, -.18], helm), B(.27, .06, .05, [0, 1.73, -.17], 0x111118)]), vcMat);
  g.add(body);
  const legGeo = merge([
    B(.17, .46, .2, [0, -.23, 0], pants), B(.15, .4, .18, [0, -.65, 0], pants), B(.17, .1, .05, [0, -.46, -.1], vest), B(.17, .13, .3, [0, -.86, -.05], 0x1a1a1a)]);
  const legs = [];
  for (const sx of [-0.12, 0.12]) { const lg = new THREE.Group(); lg.position.set(sx, 0.9, 0); lg.add(new THREE.Mesh(legGeo, vcMat)); g.add(lg); legs.push(lg); }
  const armGeo = merge([B(.12, .3, .12, [0, -.15, 0], outfit), B(.1, .28, .1, [0, -.44, 0], outfit), B(.11, .1, .12, [0, -.62, 0], 0x222222)]);
  const arms = [];
  for (const sx of [-0.33, 0.33]) {
    const ag = new THREE.Group(); ag.position.set(sx, 1.46, 0); ag.rotation.order = 'YXZ'; ag.rotation.y = sx < 0 ? -0.5 : 0.28;
    ag.add(new THREE.Mesh(armGeo, vcMat)); g.add(ag); arms.push(ag);
  }
  const holder = new THREE.Group(); holder.position.set(0.14, 1.38, -0.55); g.add(holder);
  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.2), flashMat); flash.visible = false; holder.add(flash);
  let gunMesh = null;
  const setWeapon = (k) => {
    if (gunMesh) holder.remove(gunMesh);
    gunMesh = new THREE.Mesh(gunGeos[k], vcMat); holder.add(gunMesh);
    flash.position.set(0, 0.04, -(GUNS[k].m + 0.1));
  };
  g.userData = { legs, arms, holder, flash, setWeapon, body, colors: { o: outfit, p: pants, s: skinC, h: helm } };
  setWeapon('ar');
  return g;
}

class Entity {
  constructor(name, isPlayer, color) {
    this.name = name; this.isPlayer = isPlayer;
    this.x = 0; this.y = 0; this.z = 0; this.vy = 0; this.yaw = 0; this.pitch = 0;
    this.hp = 100; this.shield = 0; this.alive = true; this.kills = 0;
    this.mag = 30; this.reserve = 90; this.weapon = 'pistol'; this.dmgDealt = 0; this.shots = 0; this.hits = 0; this.heads = 0; this.latch = false; this.cd = 0; this.reloading = 0; this.moving = 0; this.flashT = 0;
    this.vx = 0; this.vz = 0; this.tvx = 0; this.tvz = 0; this.kx = 0; this.kz = 0; this.stun = 0; this.hitCar = 0; this.driving = null; this.coyote = 0; this.jbuf = 0;
    this.dodge = Math.random() < 0.6;
    this.mesh = makeSoldier(color);
    scene.add(this.mesh);
    if (!isPlayer) this.setWeapon(pick4(['smg', 'ar', 'ar', 'pistol', 'shotgun']));
    // IA
    this.wp = null; this.wpT = 0; this.target = null; this.tgtT = 0; this.strafe = Math.random() < 0.5 ? 1 : -1; this.strafeT = 0; this.stuck = 0;
  }
  head() { return [this.x, this.y + 1.55, this.z]; }
  setWeapon(k) { this.weapon = k; this.mesh.userData.setWeapon(k); }
  damage(amount, attacker, headshot, dir, how, vel) {
    if (!this.alive || state !== 'playing') return;
    if (this.driving && attacker) amount *= 0.5;
    let a = amount;
    const dealt = Math.min(amount, this.hp + this.shield);
    if (this.shield > 0) { const sh = Math.min(this.shield, a); this.shield -= sh; a -= sh; }
    this.hp -= a;
    if (dir && this.hp > 0) { const kb = Math.min(2.5, amount * 0.06); this.kx += dir[0] * kb; this.kz += dir[2] * kb; }
    if (this.isPlayer) { shake += Math.min(0.25, dealt * 0.008); $('vig').style.opacity = '1'; setTimeout(() => $('vig').style.opacity = '0', 120); if (attacker || how) showTaken(dealt); }
    if (attacker === player && !this.isPlayer) {
      attacker.dmgDealt += dealt; attacker.hits++; if (headshot) attacker.heads++;
      hitmarker(headshot); dmgNumber(this, dealt, headshot);
    }
    if (this.hp <= 0) this.die(attacker, vel || (dir ? [dir[0] * 6, 2.5 + Math.min(3, amount * 0.04), dir[2] * 6] : [0, 1, 0]), how);
  }
  die(attacker, vel = [0, 1, 0], how = 'gun') {
    this.alive = false; this.hp = 0;
    if (this.driving) { this.driving.driver = null; this.driving = null; }
    scene.remove(this.mesh);
    spawnRagdoll(this, vel);
    if (this.isPlayer) { adsT = 0; input.ads = false; camera.fov = BASE_FOV; camera.updateProjectionMatrix(); $('scope').style.display = 'none'; lastHud.scope = false; $('cross').style.visibility = 'hidden'; }
    if (how === 'crash') feed(`${this.name} bateu o carro`, this === player);
    else if (attacker && attacker !== this) {
      attacker.kills++;
      feed(how === 'car' ? `${attacker.name} atropelou ${this.name}` : `${attacker.name} eliminou ${this.name}`, attacker === player || this === player);
      if (attacker === player) showMsg(how === 'car' ? `🚗 Atropelou ${this.name}!` : `+1 Abate · ${this.name}`);
    } else feed(`${this.name} caiu fora da zona`);
    spawnLoot(randLoot(1.3), this.x, this.z, true);
    onDeath(this, attacker);
  }
}

// ---------- itens ----------
const lootList = [];
const RARITY = { common: 0xdddddd, rare: 0x3da5ff, epic: 0xb65cff, legend: 0xffb020 };
const LOOT = {
  med: { color: 0x2ee86b, label: '+Vida' }, shield: { color: 0x3da5ff, label: '+Escudo' }, ammo: { color: 0xffd23d, label: '+Munição' },
  pistol: { color: RARITY.common, label: 'Pistola', weapon: true }, smg: { color: RARITY.rare, label: 'SMG', weapon: true },
  ar: { color: RARITY.epic, label: 'Rifle AR', weapon: true }, shotgun: { color: RARITY.epic, label: 'Escopeta', weapon: true },
  sniper: { color: RARITY.legend, label: 'Sniper', weapon: true },
};
const LOOT_TABLE = [['med', 20], ['shield', 15], ['ammo', 22], ['pistol', 6], ['smg', 14], ['ar', 12], ['shotgun', 9], ['sniper', 4]];
function randLoot(boost = 1) {
  const tbl = LOOT_TABLE.map(([k, w]) => [k, LOOT[k].weapon ? w * boost : w]);
  let t = tbl.reduce((a, x) => a + x[1], 0) * Math.random();
  for (const [k, w] of tbl) { if ((t -= w) <= 0) return k; }
  return 'ammo';
}
const lootGeo = new THREE.OctahedronGeometry(0.35);
const beamGeo = new THREE.CylinderGeometry(0.08, 0.08, 4, 6, 1, true);
const ringGeo = new THREE.RingGeometry(0.5, 0.68, 20);
const lootMats = {}, beamMats = {}, ringMats = {};
function spawnLoot(kind, x, z, toss = false) {
  const def = LOOT[kind];
  const mt = lootMats[kind] || (lootMats[kind] = new THREE.MeshBasicMaterial({ color: def.color }));
  const bm = beamMats[kind] || (beamMats[kind] = new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: def.weapon ? 0.22 : 0.1, depthWrite: false, side: THREE.DoubleSide }));
  const g = new THREE.Group();
  if (def.weapon) {
    const item = new THREE.Mesh(gunGeos[kind], vcMat); item.scale.setScalar(1.7); g.add(item);
    const rm = ringMats[kind] || (ringMats[kind] = new THREE.MeshBasicMaterial({ color: def.color, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
    const ring = new THREE.Mesh(ringGeo, rm); ring.rotation.x = -Math.PI / 2; ring.position.y = -0.85; g.add(ring);
  } else g.add(new THREE.Mesh(lootGeo, mt));
  const beam = new THREE.Mesh(beamGeo, bm); beam.position.set(0, 1.4, 0); g.add(beam);
  g.position.set(x, toss ? 1.3 : 0.9, z); scene.add(g);
  lootList.push({ kind, x, z, mesh: g, beam, t: Math.random() * 6, h: toss ? 1.3 : 0.9, vy: toss ? 4 + Math.random() * 2 : 0, vx: toss ? (Math.random() - 0.5) * 5 : 0, vz: toss ? (Math.random() - 0.5) * 5 : 0, air: toss });
}
function clearLoot() { for (const l of lootList) scene.remove(l.mesh); lootList.length = 0; }
let nearW = null;
function pickWeapon(l) {
  const p = player, def = LOOT[l.kind], W = WEAPONS[l.kind];
  const i = lootList.indexOf(l); if (i < 0) return;
  scene.remove(l.mesh); lootList.splice(i, 1);
  if (p.weapon === l.kind) { p.reserve = Math.min(240, p.reserve + W.mag); showMsg(`+${W.mag} munição · ${def.label}`, 900); }
  else {
    const a = Math.random() * 6.28; spawnLoot(p.weapon, p.x + Math.cos(a) * 1.8, p.z + Math.sin(a) * 1.8, true); // solta a arma antiga
    p.setWeapon(l.kind); p.mag = W.mag; p.reloading = 0; p.latch = false;
    showMsg(`Equipou ${def.label}`, 1200);
  }
  sfx('pick');
}
function updateLoot(dt, now) {
  nearW = null; let nd = 2.4;
  for (let i = lootList.length - 1; i >= 0; i--) {
    const l = lootList[i];
    if (l.air) {
      l.vy -= 22 * dt; l.h += l.vy * dt; l.x += l.vx * dt; l.z += l.vz * dt;
      if (blocked(l.x, l.z, 0.2, 0.3)) { l.x -= l.vx * dt; l.z -= l.vz * dt; l.vx *= -0.3; l.vz *= -0.3; }
      if (l.h <= 0.9) { l.h = 0.9; l.vy *= -0.45; l.vx *= 0.6; l.vz *= 0.6; if (Math.abs(l.vy) < 1.5) { l.air = false; l.vy = 0; } }
    }
    l.mesh.rotation.y += dt * 2; l.mesh.position.set(l.x, l.h + (l.air ? 0 : Math.sin(now * 3 + l.t) * 0.12), l.z);
    if (!player.alive || player.driving) continue;
    const d = Math.hypot(l.x - player.x, l.z - player.z);
    if (LOOT[l.kind].weapon) { if (d < nd && Math.abs(player.y) < 3.5) { nd = d; nearW = l; } continue; }
    if (d < 1.6 && Math.abs(player.y - 0) < 3.5) {
      let used = true;
      if (l.kind === 'med') { if (player.hp >= 100) used = false; else player.hp = Math.min(100, player.hp + 40); }
      else if (l.kind === 'shield') { if (player.shield >= 100) used = false; else player.shield = Math.min(100, player.shield + 50); }
      else player.reserve = Math.min(240, player.reserve + 30);
      if (used) { showMsg(LOOT[l.kind].label, 700); scene.remove(l.mesh); lootList.splice(i, 1); sfx('pick'); }
    }
  }
  if (nearW && input.pick) pickWeapon(nearW);
  input.pick = false;
  const pb = $('pickbtn'), want = nearW && lootList.includes(nearW) ? 'PEGAR\n' + LOOT[nearW.kind].label : '';
  if (lastHud.pick !== want) { lastHud.pick = want; pb.style.display = want ? 'flex' : 'none'; pb.innerText = want; pb.style.borderColor = want ? '#' + LOOT[nearW.kind].color.toString(16).padStart(6, '0') : ''; }
}

// ---------- partículas ----------
const partGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
const parts = [];
for (let i = 0; i < 64; i++) { const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })); m.visible = false; scene.add(m); parts.push({ m, vx: 0, vy: 0, vz: 0, t: 0 }); }
let partI = 0;
function burst(x, y, z, color, n = 4, spd = 3) {
  for (let k = 0; k < n; k++) {
    const p = parts[partI++ % parts.length];
    p.m.material.color.setHex(color); p.m.position.set(x, y, z); p.m.visible = true; p.m.scale.setScalar(1);
    p.vx = (Math.random() - 0.5) * spd; p.vy = Math.random() * spd * 0.8 + 0.5; p.vz = (Math.random() - 0.5) * spd; p.t = 0.45 + Math.random() * 0.3;
  }
}
function updateParticles(dt) {
  for (const p of parts) {
    if (!p.m.visible) continue;
    p.t -= dt; if (p.t <= 0) { p.m.visible = false; continue; }
    p.vy -= 14 * dt; const m = p.m;
    m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt;
    if (m.position.y < 0.04) { m.position.y = 0.04; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
    m.scale.setScalar(Math.min(1, p.t * 3));
  }
}
function clearParticles() { for (const p of parts) p.m.visible = false; }

// ---------- ragdoll (verlet) ----------
const ragdolls = [];
const rdBone = new THREE.BoxGeometry(1, 1, 1), rdHead = new THREE.SphereGeometry(0.17, 8, 6), rdHelm = new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
const matCache = {}; const cmat = (c) => matCache[c] || (matCache[c] = mat(c));
const RD_NAMES = ['head', 'neck', 'pelvis', 'shL', 'shR', 'elL', 'elR', 'haL', 'haR', 'hpL', 'hpR', 'knL', 'knR', 'ftL', 'ftR'];
const RD_POSE = {
  head: [0, 1.72, 0], neck: [0, 1.5, 0], pelvis: [0, .95, 0], shL: [-.26, 1.45, 0], shR: [.26, 1.45, 0], elL: [-.3, 1.3, -.28], elR: [.3, 1.3, -.28],
  haL: [-.12, 1.32, -.55], haR: [.18, 1.32, -.55], hpL: [-.12, .9, 0], hpR: [.12, .9, 0], knL: [-.12, .48, -.02], knR: [.12, .48, -.02], ftL: [-.12, .06, 0], ftR: [.12, .06, 0],
};
const RD_STICKS = [['head', 'neck'], ['neck', 'pelvis'], ['neck', 'shL'], ['neck', 'shR'], ['shL', 'shR'], ['shL', 'elL'], ['elL', 'haL'], ['shR', 'elR'], ['elR', 'haR'],
  ['pelvis', 'hpL'], ['pelvis', 'hpR'], ['hpL', 'hpR'], ['hpL', 'knL'], ['knL', 'ftL'], ['hpR', 'knR'], ['knR', 'ftR'],
  ['shL', 'pelvis'], ['shR', 'pelvis'], ['neck', 'hpL'], ['neck', 'hpR'], ['head', 'shL'], ['head', 'shR'], ['shL', 'hpL'], ['shR', 'hpR']];
const RD_BONES = [['neck', 'pelvis', 0.4, 'o', 0.24], ['shL', 'shR', 0.12, 'o'], ['hpL', 'hpR', 0.14, 'p'], ['shL', 'elL', 0.11, 'o'], ['shR', 'elR', 0.11, 'o'],
  ['elL', 'haL', 0.09, 'k'], ['elR', 'haR', 0.09, 'k'], ['hpL', 'knL', 0.15, 'p'], ['hpR', 'knR', 0.15, 'p'], ['knL', 'ftL', 0.13, 'p'], ['knR', 'ftR', 0.13, 'p']];
const RDH = 1 / 60;
function spawnRagdoll(e, vel) {
  if (ragdolls.length >= 8) removeRagdoll(ragdolls[0]);
  const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw), rx = Math.cos(e.yaw), rz = -Math.sin(e.yaw);
  const cols = e.mesh.userData.colors;
  const rd = { owner: e, t: 0, acc: 0, p: {}, prev: {}, sticks: [], bones: [], head: null, helm: null };
  for (const n of RD_NAMES) {
    const [lx, ly, lz] = RD_POSE[n];
    const pos = [e.x + rx * lx - fx * lz, e.y + ly, e.z + rz * lx - fz * lz];
    const j = (n === 'head' || n.startsWith('ha') || n.startsWith('ft')) ? 1.6 : 0.5;
    const v = [vel[0] + (Math.random() - 0.5) * j, vel[1] + (Math.random() - 0.5) * j * 0.5, vel[2] + (Math.random() - 0.5) * j];
    rd.p[n] = pos; rd.prev[n] = [pos[0] - v[0] * RDH, pos[1] - v[1] * RDH, pos[2] - v[2] * RDH];
  }
  for (const [a, b] of RD_STICKS) { const A = rd.p[a], Bq = rd.p[b]; rd.sticks.push({ a, b, len: Math.hypot(A[0] - Bq[0], A[1] - Bq[1], A[2] - Bq[2]) }); }
  const cmap = { o: cols.o, p: cols.p, k: cols.s };
  for (const [a, b, t, c, tz] of RD_BONES) { const m = new THREE.Mesh(rdBone, cmat(cmap[c])); scene.add(m); rd.bones.push({ a, b, t, tz: tz || t, m }); }
  rd.head = new THREE.Mesh(rdHead, cmat(cols.s)); scene.add(rd.head);
  rd.helm = new THREE.Mesh(rdHelm, cmat(cols.h)); scene.add(rd.helm);
  ragdolls.push(rd);
}
function removeRagdoll(rd) {
  for (const b of rd.bones) scene.remove(b.m);
  scene.remove(rd.head); scene.remove(rd.helm);
  const i = ragdolls.indexOf(rd); if (i >= 0) ragdolls.splice(i, 1);
}
function clearRagdolls() { while (ragdolls.length) removeRagdoll(ragdolls[0]); }
function rdCollide(p, q, doBoxes) {
  const R = 0.09;
  if (p[1] < R) { p[1] = R; q[0] += (p[0] - q[0]) * 0.18; q[2] += (p[2] - q[2]) * 0.18; q[1] = p[1]; }
  if (!doBoxes) return;
  for (const b of boxes) {
    if (p[0] <= b.x0 - R || p[0] >= b.x1 + R || p[1] <= b.y0 - R || p[1] >= b.y1 + R || p[2] <= b.z0 - R || p[2] >= b.z1 + R) continue;
    const dx0 = p[0] - (b.x0 - R), dx1 = (b.x1 + R) - p[0], dz0 = p[2] - (b.z0 - R), dz1 = (b.z1 + R) - p[2], dy1 = (b.y1 + R) - p[1];
    const m = Math.min(dx0, dx1, dz0, dz1, dy1);
    if (m === dy1) { p[1] = b.y1 + R; q[1] = p[1]; q[0] += (p[0] - q[0]) * 0.18; q[2] += (p[2] - q[2]) * 0.18; }
    else if (m === dx0) p[0] = b.x0 - R; else if (m === dx1) p[0] = b.x1 + R; else if (m === dz0) p[2] = b.z0 - R; else p[2] = b.z1 + R;
  }
}
function stepRagdoll(rd) {
  const G = -22 * RDH * RDH;
  for (const n of RD_NAMES) {
    const p = rd.p[n], q = rd.prev[n];
    const vx = (p[0] - q[0]) * 0.992, vy = (p[1] - q[1]) * 0.992, vz = (p[2] - q[2]) * 0.992;
    q[0] = p[0]; q[1] = p[1]; q[2] = p[2];
    p[0] += vx; p[1] += vy + G; p[2] += vz;
  }
  for (let it = 0; it < 6; it++) {
    for (const st of rd.sticks) {
      const a = rd.p[st.a], b = rd.p[st.b];
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dy, dz) || 1e-6, k = (d - st.len) / d * 0.5;
      a[0] += dx * k; a[1] += dy * k; a[2] += dz * k; b[0] -= dx * k; b[1] -= dy * k; b[2] -= dz * k;
    }
    for (const n of RD_NAMES) rdCollide(rd.p[n], rd.prev[n], it % 3 === 0);
  }
}
const _up = new THREE.Vector3(0, 1, 0), _dv = new THREE.Vector3(), _cv = new THREE.Vector3();
function updateRagdolls(dt) {
  for (let i = ragdolls.length - 1; i >= 0; i--) {
    const rd = ragdolls[i]; rd.t += dt; rd.acc += dt;
    let n = 0; while (rd.acc >= RDH && n < 3) { stepRagdoll(rd); rd.acc -= RDH; n++; }
    if (rd.acc > RDH) rd.acc = 0;
    if (rd.t > 10) { removeRagdoll(rd); continue; }
    const sink = rd.t > 8 ? (rd.t - 8) * 0.5 : 0;
    for (const bn of rd.bones) {
      const a = rd.p[bn.a], b = rd.p[bn.b];
      _dv.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _dv.length() || 1e-4; _dv.divideScalar(len);
      bn.m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sink, (a[2] + b[2]) / 2);
      bn.m.quaternion.setFromUnitVectors(_up, _dv); bn.m.scale.set(bn.t, len + 0.07, bn.tz);
    }
    const h = rd.p.head, nk = rd.p.neck;
    rd.head.position.set(h[0], h[1] - sink, h[2]);
    _dv.set(h[0] - nk[0], h[1] - nk[1], h[2] - nk[2]).normalize();
    rd.helm.position.set(h[0] + _dv.x * 0.04, h[1] + _dv.y * 0.04 - sink, h[2] + _dv.z * 0.04); rd.helm.quaternion.setFromUnitVectors(_up, _dv);
  }
}
function deathCam(dt) {
  const rd = ragdolls.find(r => r.owner === player);
  if (rd) { const p = rd.p.pelvis; _cv.set(p[0] + 5, p[1] + 4, p[2] + 5); camera.position.lerp(_cv, Math.min(1, dt * 1.5)); camera.lookAt(p[0], p[1] + 0.5, p[2]); }
  else camera.position.y += dt * 0.5;
}

// ---------- carros ----------
const cars = [];
const CAR_COLORS = [0xd23b3b, 0x2f6fd6, 0xf0b020, 0xe8e8e8, 0x2f9e5a, 0x2a2a30, 0xe0702a, 0x8e44c8];
const wheelGeo = merge([
  { g: new THREE.CylinderGeometry(0.39, 0.39, 0.3, 12), p: [0, 0, 0], r: [0, 0, Math.PI / 2], c: 0x1b1b1d },
  { g: new THREE.CylinderGeometry(0.2, 0.2, 0.32, 8), p: [0, 0, 0], r: [0, 0, Math.PI / 2], c: 0xb5b8bd }]);
function carBodyGeo(color, type) {
  const P = [
    B(1.9, .42, 4.2, [0, .6, 0], color), B(1.95, .14, 4.25, [0, .38, 0], 0x222226),
    B(1.96, .2, .18, [0, .46, -2.1], 0x2a2a2e), B(1.96, .2, .18, [0, .46, 2.1], 0x2a2a2e),
    B(.44, .16, .06, [-.62, .7, -2.12], 0xfff3b8), B(.44, .16, .06, [.62, .7, -2.12], 0xfff3b8),
    B(.44, .16, .06, [-.62, .7, 2.12], 0xc42020), B(.44, .16, .06, [.62, .7, 2.12], 0xc42020), B(.8, .12, .04, [0, .55, -2.12], 0x15151a),
  ];
  if (type === 'sedan') {
    P.push(B(1.64, .46, 2.1, [0, 1.06, .35], 0x1e2c3c), B(1.74, .08, 1.9, [0, 1.32, .35], color), B(1.84, .1, 1.1, [0, .85, -1.45], color),
      B(.08, .46, .08, [-.84, 1.06, -.65], color), B(.08, .46, .08, [.84, 1.06, -.65], color), B(.08, .46, .08, [-.84, 1.06, 1.35], color), B(.08, .46, .08, [.84, 1.06, 1.35], color));
  } else {
    P.push(B(1.64, .46, 1.2, [0, 1.06, -.45], 0x1e2c3c), B(1.74, .08, 1.1, [0, 1.32, -.45], color), B(1.84, .1, 1.0, [0, .85, -1.6], color),
      B(1.8, .06, 1.95, [0, .84, 1.1], 0x303034), B(.08, .34, 1.95, [-.9, 1.0, 1.1], color), B(.08, .34, 1.95, [.9, 1.0, 1.1], color),
      B(1.88, .34, .08, [0, 1.0, 2.07], color), B(1.88, .34, .08, [0, 1.0, .15], color), B(1.7, .06, .08, [0, 1.5, .1], 0x303034));
  }
  return merge(P);
}
function makeCarMesh(color, type) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(carBodyGeo(color, type), vcMat); g.add(body);
  const wheels = [];
  for (const [sx, sz, front] of [[-1, -1.38, true], [1, -1.38, true], [-1, 1.38, false], [1, 1.38, false]]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.98, 0.39, sz);
    const m = new THREE.Mesh(wheelGeo, vcMat); pivot.add(m); g.add(pivot); wheels.push({ pivot, m, front });
  }
  g.userData = { body, wheels };
  return g;
}
class Car {
  constructor(x, z, yaw, color, type) {
    this.x = x; this.z = z; this.y = 0; this.yaw = yaw; this.vx = 0; this.vz = 0; this.steer = 0; this.driver = null; this.spin = 0; this.type = type; this.hitT = 0; this.pvf = 0; this.acc = 0;
    this.mesh = makeCarMesh(color, type); scene.add(this.mesh);
  }
}
function clearCars() { for (const c of cars) scene.remove(c.mesh); cars.length = 0; }
function spawnCars() {
  clearCars();
  const ok = (x, z, yaw) => {
    if (Math.hypot(x, z) > MAP_R - 8) return false;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    for (const f of [-2.4, -1.2, 0, 1.2, 2.4]) for (const sd of [-1.2, 0, 1.2]) if (blocked(x + fx * f + rx * sd, z + fz * f + rz * sd, 0, 1.2)) return false;
    return !cars.some(c => Math.hypot(c.x - x, c.z - z) < 9);
  };
  const N = 9;
  for (let i = 0; i < N; i++) {
    for (let tr = 0; tr < 12; tr++) {
      const a = (i / N) * 6.283 + (Math.random() - 0.5) * 0.35, r = 62 + (Math.random() - 0.5) * 3;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, yaw = Math.atan2(Math.sin(a), -Math.cos(a)) + (Math.random() < 0.5 ? 0 : Math.PI);
      if (ok(x, z, yaw)) { cars.push(new Car(x, z, yaw, pick4(CAR_COLORS), i % 3 === 2 ? 'truck' : 'sedan')); break; }
    }
  }
  for (let tr = 0; tr < 60; tr++) { // um carro perto do jogador
    const a = Math.random() * 6.28, d = 9 + Math.random() * 7, x = player.x + Math.cos(a) * d, z = player.z + Math.sin(a) * d, yaw = Math.random() * 6.28;
    if (ok(x, z, yaw)) { cars.push(new Car(x, z, yaw, pick4(CAR_COLORS), 'sedan')); break; }
  }
}
function stepCar(c, dt, throttle, steerIn, hand) {
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  let vf = c.vx * fx + c.vz * fz, vl = c.vx * rx + c.vz * rz;
  const MAXV = c.type === 'truck' ? 24 : 27;
  if (throttle > 0.05) { if (vf < -0.5) vf += 30 * dt; else vf += throttle * 16 * Math.max(0, 1 - vf / MAXV) * dt; }
  else if (throttle < -0.05) { if (vf > 0.5) vf -= 26 * dt; else vf = Math.max(-9, vf - 8 * dt * -throttle); }
  else { vf -= Math.sign(vf) * Math.min(Math.abs(vf), 3.5 * dt); vf *= Math.exp(-0.25 * dt); }
  if (hand) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 14 * dt);
  vl *= Math.exp(-(hand ? 1.4 : 6.5) * dt);
  const target = steerIn * 0.6 / (1 + Math.abs(vf) / 13);
  c.steer += (target - c.steer) * Math.min(1, dt * 9);
  c.yaw -= (vf / 2.7) * Math.tan(c.steer) * dt;
  c.vx = fx * vf + rx * vl; c.vz = fz * vf + rz * vl;
  c.x += c.vx * dt; c.z += c.vz * dt;
  c.hitT -= dt;
  collideCar(c);
}
function idleCar(c, dt) { if (Math.hypot(c.vx, c.vz) > 0.05 || Math.abs(c.steer) > 0.01) stepCar(c, dt, 0, 0, true); else { c.vx = c.vz = 0; } }
function collideCar(c) {
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), R = 0.98;
  let hit = 0;
  for (const off of [-1.3, 0, 1.3]) {
    const cx0 = c.x + fx * off, cz0 = c.z + fz * off;
    for (const b of boxes) {
      if (b.y1 < 0.3 || b.y0 > 1.4) continue;
      if (cx0 < b.x0 - R || cx0 > b.x1 + R || cz0 < b.z0 - R || cz0 > b.z1 + R) continue;
      const px = clamp(cx0, b.x0, b.x1), pz = clamp(cz0, b.z0, b.z1);
      const dx = cx0 - px, dz = cz0 - pz, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      let nx, nz, pen;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = R - d; }
      else {
        const l = cx0 - b.x0, r = b.x1 - cx0, t = cz0 - b.z0, f = b.z1 - cz0, m = Math.min(l, r, t, f);
        if (m === l) { nx = -1; nz = 0; pen = l + R; } else if (m === r) { nx = 1; nz = 0; pen = r + R; } else if (m === t) { nx = 0; nz = -1; pen = t + R; } else { nx = 0; nz = 1; pen = f + R; }
      }
      c.x += nx * pen; c.z += nz * pen;
      const vn = c.vx * nx + c.vz * nz;
      if (vn < 0) { c.vx -= 1.3 * vn * nx; c.vz -= 1.3 * vn * nz; hit = Math.max(hit, -vn); }
    }
  }
  const rr = Math.hypot(c.x, c.z), LIM = MAP_R - 3;
  if (rr > LIM) { const k = LIM / rr; c.x *= k; c.z *= k; const nx = c.x / LIM, nz = c.z / LIM, vn = c.vx * nx + c.vz * nz; if (vn > 0) { c.vx -= 1.3 * vn * nx; c.vz -= 1.3 * vn * nz; hit = Math.max(hit, vn); } }
  for (const o of cars) {
    if (o === c) continue;
    const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz);
    if (d < 3.2 && d > 1e-3) {
      const nx = dx / d, nz = dz / d, pen = 3.2 - d;
      c.x += nx * pen * 0.5; c.z += nz * pen * 0.5; o.x -= nx * pen * 0.5; o.z -= nz * pen * 0.5;
      const rel = (c.vx - o.vx) * nx + (c.vz - o.vz) * nz;
      if (rel < 0) { const j = -rel * 0.65; c.vx += nx * j; c.vz += nz * j; o.vx -= nx * j; o.vz -= nz * j; hit = Math.max(hit, -rel); }
    }
  }
  if (hit > 6 && c.hitT <= 0) { c.hitT = 0.25; onCarCrash(c, hit); }
}
function onCarCrash(c, impact) {
  shake += Math.min(0.5, impact * 0.025);
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  burst(c.x + fx * 2, 0.7, c.z + fz * 2, 0xffc860, 8, 5);
  sfx('crash', clamp(impact / 15, 0.2, 1));
  if (c.driver === player && impact > 9) player.damage((impact - 9) * 3.2, null, false, null, 'crash');
}
function runOver(c) {
  const sp = Math.hypot(c.vx, c.vz); if (sp < 3.5) return;
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  for (const e of entities) {
    if (e === player || !e.alive || e.hitCar > 0 || e.y > 1.2) continue;
    const dx = e.x - c.x, dz = e.z - c.z, along = dx * fx + dz * fz, lat = dx * rx + dz * rz;
    if (Math.abs(along) > 2.5 || Math.abs(lat) > 1.4) continue;
    e.hitCar = 0.7;
    const side = Math.sign(lat) || 1;
    const vel = [c.vx * 1.05 + rx * side * 3, 4.5 + sp * 0.28, c.vz * 1.05 + rz * side * 3];
    e.kx = c.vx * 0.9; e.kz = c.vz * 0.9; e.vy = 5; e.stun = 1.4;
    burst(e.x, 1, e.z, 0xb01818, 6, 4);
    e.damage(Math.min(200, sp * 8), player, false, null, 'car', vel);
    c.vx *= 0.93; c.vz *= 0.93; shake += 0.2; sfx('thud');
  }
}
function carVisual(c, dt) {
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), vf = c.vx * fx + c.vz * fz, u = c.mesh.userData;
  c.mesh.position.set(c.x, 0, c.z); c.mesh.rotation.y = c.yaw;
  c.spin += vf * dt / 0.39;
  for (const w of u.wheels) { w.m.rotation.x = -c.spin; w.pivot.rotation.y = w.front ? -c.steer : 0; }
  const acc = (vf - c.pvf) / Math.max(dt, 0.001); c.pvf = vf; c.acc = lerp(c.acc, acc, Math.min(1, dt * 6));
  u.body.rotation.x = clamp(c.acc * 0.003, -0.06, 0.06); u.body.rotation.z = clamp(c.steer * vf * 0.004, -0.08, 0.08);
}
function nearestCar(maxD) {
  let best = null, bd = maxD;
  for (const c of cars) { if (c.driver) continue; const d = Math.hypot(c.x - player.x, c.z - player.z); if (d < bd) { bd = d; best = c; } }
  return best;
}
function enterCar(c) {
  const p = player; p.driving = c; c.driver = p; p.mesh.visible = false;
  input.fire = false; input.ads = false; adsT = 0; keys.mouse = false;
  $('scope').style.display = 'none'; lastHud.scope = false; $('cross').style.visibility = 'hidden'; $('adsbtn').classList.remove('on');
  showMsg('Joystick: cima acelera, baixo dá ré · FREIO = freio de mão', 3000); sfx('pick');
}
function leaveCar() {
  const p = player, c = p.driving; if (!c) return;
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
  let placed = false;
  for (const [sx, sz] of [[rx, rz], [-rx, -rz], [-fx, -fz], [fx, fz]]) {
    const x = c.x + sx * 2.6, z = c.z + sz * 2.6;
    if (!blocked(x, z, 0, PLAYER_H)) { p.x = x; p.z = z; placed = true; break; }
  }
  if (!placed) { p.x = c.x + rx * 2.6; p.z = c.z + rz * 2.6; }
  p.y = 0; p.vy = 0; p.vx = c.vx * 0.4; p.vz = c.vz * 0.4; p.tvx = p.tvz = 0;
  c.driver = null; p.driving = null; p.mesh.visible = true;
  camera.fov = BASE_FOV; camera.updateProjectionMatrix(); $('cross').style.visibility = 'visible';
}
function updateCarPrompt() {
  const p = player; let want = '';
  if (p.alive) { if (p.driving) want = 'SAIR 🚗'; else if (nearestCar(4.2)) want = 'ENTRAR 🚗'; }
  if (lastHud.car !== want) { lastHud.car = want; const b = $('carbtn'); b.style.display = want ? 'flex' : 'none'; b.textContent = want; }
  const jl = p.driving ? 'FREIO' : 'PULAR'; if (lastHud.jl !== jl) { lastHud.jl = jl; $('jump').textContent = jl; }
  if (input.car) { input.car = false; if (p.alive) { if (p.driving) leaveCar(); else { const c = nearestCar(4.2); if (c) enterCar(c); } } }
}
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; return d; };
function driveUpdate(dt) {
  const p = player, c = p.driving;
  const ix = clamp(input.mx + (keys.d ? 1 : 0) - (keys.a ? 1 : 0), -1, 1), iy = clamp(input.my + (keys.w ? 1 : 0) - (keys.s ? 1 : 0), -1, 1);
  stepCar(c, dt, iy, ix, !!(keys[' '] || input.jumpHeld));
  runOver(c);
  p.x = c.x; p.z = c.z; p.y = 0; p.vy = 0; p.yaw = c.yaw; p.moving = 0; input.jump = false;
  const sp = Math.hypot(c.vx, c.vz);
  if (performance.now() - lastLookT > 1200) yaw += angDiff(c.yaw, yaw) * Math.min(1, dt * (sp > 2 ? 2.5 : 0.4));
  pitch += (-0.22 - pitch) * Math.min(1, dt * 1.5);
  const f = BASE_FOV + Math.min(14, sp * 0.45);
  if (Math.abs(camera.fov - f) > 0.05) { camera.fov = f; camera.updateProjectionMatrix(); }
}
let engOsc = null, engGain = null;
function setEngine(sp) {
  if (!engGain || !actx) return;
  const t = actx.currentTime;
  if (sp < 0) engGain.gain.setTargetAtTime(0, t, 0.08);
  else { engOsc.frequency.setTargetAtTime(48 + sp * 5.5, t, 0.08); engGain.gain.setTargetAtTime(0.05 + Math.min(0.05, sp * 0.003), t, 0.08); }
}

// ---------- zona ----------
const PHASES = [
  { wait: 30, shrink: 28, r: 78, dmg: 1.5 }, { wait: 20, shrink: 22, r: 52, dmg: 2.5 },
  { wait: 15, shrink: 20, r: 30, dmg: 4 }, { wait: 12, shrink: 16, r: 14, dmg: 6 }, { wait: 8, shrink: 14, r: 3, dmg: 9 },
];
const zone = { cx: 0, cz: 0, r: MAP_R + 5, from: null, to: null, phase: -1, t: 0, shrinking: false, dmg: 0 };
const zoneMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 90, 48, 1, true),
  new THREE.MeshBasicMaterial({ color: 0x3a7bff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, fog: false }));
zoneMesh.position.y = 40; scene.add(zoneMesh);
function nextPhase() {
  zone.phase++;
  const p = PHASES[zone.phase];
  if (!p) { zone.phase = PHASES.length; return; }
  zone.from = { cx: zone.cx, cz: zone.cz, r: zone.r };
  const maxOff = Math.max(0, zone.r - p.r) * 0.85, a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * maxOff;
  zone.to = { cx: zone.cx + Math.cos(a) * d, cz: zone.cz + Math.sin(a) * d, r: p.r };
  zone.t = p.wait; zone.shrinking = false; zone.dmg = p.dmg;
  showMsg(`Zona segura marcada · fecha em ${p.wait}s`, 2500);
}
function resetZone() { zone.cx = 0; zone.cz = 0; zone.r = MAP_R + 5; zone.phase = -1; nextPhase(); }
function updateZone(dt) {
  const p = PHASES[zone.phase];
  if (!p) return;
  zone.t -= dt;
  if (!zone.shrinking) {
    if (zone.t <= 0) { zone.shrinking = true; zone.t = p.shrink; showMsg('A zona está fechando!', 2000); }
  } else {
    const k = clamp(1 - zone.t / p.shrink, 0, 1);
    zone.cx = lerp(zone.from.cx, zone.to.cx, k); zone.cz = lerp(zone.from.cz, zone.to.cz, k); zone.r = lerp(zone.from.r, zone.to.r, k);
    if (zone.t <= 0) { zone.cx = zone.to.cx; zone.cz = zone.to.cz; zone.r = zone.to.r; nextPhase(); }
  }
  zoneMesh.scale.set(zone.r, 1, zone.r); zoneMesh.position.x = zone.cx; zoneMesh.position.z = zone.cz;
  for (const e of entities) {
    if (e.alive && Math.hypot(e.x - zone.cx, e.z - zone.cz) > zone.r) e.damage(zone.dmg * dt, null, false);
  }
}

// ---------- tiros / efeitos ----------
const tracers = [];
const tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 1);
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe9a0 });
for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(tracerGeo, tracerMat); m.visible = false; scene.add(m); tracers.push({ m, t: 0 }); }
let tracerI = 0;
function tracer(ax, ay, az, bx, by, bz) {
  const tr = tracers[tracerI++ % tracers.length];
  const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz);
  tr.m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  tr.m.lookAt(bx, by, bz); tr.m.scale.set(1, 1, Math.max(len, 0.1)); tr.m.visible = true; tr.t = 0.06;
}
let actx = null, noiseBuf = null;
function initAudio() {
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.15, actx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    engOsc = actx.createOscillator(); engOsc.type = 'sawtooth'; const ef = actx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 380;
    engGain = actx.createGain(); engGain.gain.value = 0; engOsc.connect(ef); ef.connect(engGain); engGain.connect(actx.destination); engOsc.start();
  } catch (e) { actx = null; }
}
function sfx(kind, vol = 1) {
  if (!actx || vol <= 0.02) return;
  try {
    const g = actx.createGain(); g.connect(actx.destination);
    if (kind === 'shot' || kind === 'crash' || kind === 'thud') {
      const s = actx.createBufferSource(); s.buffer = noiseBuf; const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'shot' ? 2200 : 500;
      g.gain.value = (kind === 'shot' ? 0.35 : 0.8) * vol; s.connect(f); f.connect(g); s.start();
    } else {
      const o = actx.createOscillator(); o.type = 'sine'; o.frequency.value = kind === 'pick' ? 700 : 300;
      g.gain.setValueAtTime(0.15, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.15);
      o.connect(g); o.start(); o.stop(actx.currentTime + 0.16);
    }
  } catch (e) { /* ignore */ }
}

function castShot(shooter, ox, oy, oz, dx, dy, dz, dmg, falloff = false) {
  const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
  let best = rayBoxes(ox, oy, oz, dx, dy, dz, 160), hitE = null, head = false, ground = false;
  if (dy < -1e-4) { const tg = -oy / dy; if (tg > 0 && tg < best) { best = tg; ground = true; } }
  for (const e of entities) {
    if (!e.alive || e === shooter) continue;
    const assist = shooter === player ? 1.25 : 1; // tolerância de mira no toque
    const th = raySphere(ox, oy, oz, dx, dy, dz, e.x, e.y + 1.7, e.z, 0.3 * assist);
    if (th < best) { best = th; hitE = e; head = true; ground = false; }
    const tb = raySphere(ox, oy, oz, dx, dy, dz, e.x, e.y + 1.0, e.z, 0.6 * assist);
    if (tb < best) { best = tb; hitE = e; head = false; ground = false; }
  }
  const mx = shooter.x - Math.sin(shooter.yaw) * 0.9 + Math.cos(shooter.yaw) * 0.22;
  const mz = shooter.z - Math.cos(shooter.yaw) * 0.9 - Math.sin(shooter.yaw) * 0.22;
  tracer(mx, shooter.y + 1.18, mz, ox + dx * best, oy + dy * best, oz + dz * best);
  shooter.flashT = 0.05;
  const dist = Math.hypot(shooter.x - player.x, shooter.z - player.z);
  sfx('shot', shooter === player ? 1 : clamp(1 - dist / 90, 0, 0.8));
  if (falloff) dmg *= clamp(1 - best / 30, 0.15, 1);
  const ex = ox + dx * best, ey = oy + dy * best, ez = oz + dz * best;
  if (hitE) burst(ex, ey, ez, 0xb01818, head ? 7 : 4, 3); else if (best < 159) burst(ex, ey, ez, ground ? 0x8a7a4a : 0xd8d8d8, 3, 2.5);
  if (hitE) hitE.damage(head ? dmg * 2 : dmg, shooter, head, [dx, dy, dz]);
}

// ---------- jogador ----------
const input = { fx: 0, fy: 0, mx: 0, my: 0, fire: false, jump: false, reload: false, pick: false, ads: false, car: false, jumpHeld: false };
const keys = {};
let yaw = 0, pitch = 0.05;
const WEAPONS = {
  pistol: { name: 'Pistola', dmg: 18, rate: 0.28, mag: 12, spread: 0.004, pellets: 1, reload: 1.2, zoom: 1.35, auto: false, kick: 0.006 },
  smg: { name: 'SMG', dmg: 9, rate: 0.065, mag: 40, spread: 0.014, pellets: 1, reload: 1.5, zoom: 1.4, auto: true, kick: 0.0025 },
  ar: { name: 'Rifle AR', dmg: 15, rate: 0.115, mag: 30, spread: 0.007, pellets: 1, reload: 1.7, zoom: 1.7, auto: true, kick: 0.0035 },
  shotgun: { name: 'Escopeta', dmg: 9, rate: 0.85, mag: 6, spread: 0.055, pellets: 8, reload: 2.4, zoom: 1.2, auto: false, kick: 0.03, falloff: true },
  sniper: { name: 'Sniper', dmg: 75, rate: 1.15, mag: 5, spread: 0.0, pellets: 1, reload: 2.5, zoom: 4, auto: false, kick: 0.05, scope: true },
};
let adsT = 0;
const BASE_FOV = 70;

function updatePlayer(dt) {
  const p = player;
  if (!p.alive) return;
  if (p.driving) { driveUpdate(dt); return; }
  p.yaw = yaw; p.pitch = pitch;
  let ix = clamp(input.mx + (keys.d ? 1 : 0) - (keys.a ? 1 : 0), -1, 1);
  let iy = clamp(input.my + (keys.w ? 1 : 0) - (keys.s ? 1 : 0), -1, 1);
  const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
  if (p.stun > 0) { p.stun -= dt; ix = iy = 0; }
  const sp = 5.8 * (1 - 0.3 * adsT);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  p.tvx = (fx * iy + rx * ix) * sp; p.tvz = (fz * iy + rz * ix) * sp;
  p.moving = Math.min(1, Math.hypot(ix, iy));
  p.coyote = p.onGround ? 0.12 : p.coyote - dt;
  p.jbuf = (input.jump || keys[' ']) ? 0.12 : p.jbuf - dt;
  if (p.jbuf > 0 && p.coyote > 0) { p.vy = 8; p.onGround = false; p.coyote = 0; p.jbuf = 0; }
  input.jump = false;
  physics(p, dt);

  const W = WEAPONS[p.weapon];
  const ads = input.ads || keys.ads;
  adsT = lerp(adsT, ads ? 1 : 0, Math.min(1, dt * 12));
  const fov = lerp(BASE_FOV, BASE_FOV / W.zoom, adsT);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const scoped = !!W.scope && adsT > 0.85;
  if (lastHud.scope !== scoped) { lastHud.scope = scoped; $('scope').style.display = scoped ? 'block' : 'none'; $('cross').style.visibility = scoped ? 'hidden' : 'visible'; }
  $('adsbtn').classList.toggle('on', !!ads);

  p.cd -= dt;
  if (p.reloading > 0) { p.reloading -= dt; if (p.reloading <= 0) finishReload(p); }
  if (input.reload || keys.r) { startReload(p); input.reload = false; }
  const wantFire = input.fire || keys.mouse;
  if (!wantFire) p.latch = false;
  if (wantFire && p.reloading <= 0 && p.cd <= 0 && (W.auto || !p.latch)) {
    if (p.mag <= 0) startReload(p);
    else {
      p.mag--; p.cd = W.rate; p.latch = true; p.shots++;
      const cam = camState; // origem na câmera, direção da mira
      const sp2 = W.spread * (1 - 0.5 * adsT) * (1 + 0.6 * p.moving);
      for (let k = 0; k < W.pellets; k++) {
        castShot(p, cam.x, cam.y, cam.z, cam.dx + (Math.random() - 0.5) * sp2 * 2, cam.dy + (Math.random() - 0.5) * sp2 * 2, cam.dz + (Math.random() - 0.5) * sp2 * 2, W.dmg, !!W.falloff);
      }
      pitch = clamp(pitch + W.kick * (1 - 0.4 * adsT), -1.2, 1.2);
    }
  }
}
function startReload(e) { const W = e.isPlayer ? WEAPONS[e.weapon] : null; if (e.reloading > 0 || e.mag >= (W ? W.mag : 30) || e.reserve <= 0) return; e.reloading = W ? W.reload : 1.6; }
function finishReload(e) { const n = Math.min(WEAPONS[e.weapon].mag - e.mag, e.reserve); e.mag += n; e.reserve -= n; }

// ---------- câmera ----------
const camState = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1 };
let shake = 0, lastLookT = 0;
function updateCamera(dt = 0.016) {
  const p = player;
  shake *= Math.exp(-9 * dt);
  const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
  const cp = Math.cos(pitch), d = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
  if (p.driving) {
    const c = p.driving, hx = c.x, hy = 1.4, hz = c.z, want = 7.5;
    const t = rayBoxes(hx, hy, hz, -d[0], -d[1], -d[2], want + 0.3);
    const dist = Math.max(1.5, Math.min(want, t - 0.4));
    const cx = hx - d[0] * dist, cy = Math.max(0.6, hy - d[1] * dist), cz = hz - d[2] * dist;
    camera.position.set(cx + sx, cy + sy, cz); camera.lookAt(hx, hy + 0.3, hz);
    camState.x = cx; camState.y = cy; camState.z = cz; camState.dx = d[0]; camState.dy = d[1]; camState.dz = d[2];
    return;
  }
  const hx = p.x, hy = p.y + 1.6, hz = p.z;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const want = 4.2;
  // posição desejada (atrás + ombro direito)
  const bx = -d[0], by = -d[1] + 0.12, bz = -d[2];
  const bl = Math.hypot(bx, by, bz);
  let t = rayBoxes(hx + rx * 0.5, hy, hz + rz * 0.5, bx / bl, by / bl, bz / bl, want + 0.3);
  const dist = Math.min(want, t - 0.3);
  const cx = hx + rx * 0.5 + (bx / bl) * Math.max(dist, 0.4), cy = Math.max(0.4, hy + (by / bl) * Math.max(dist, 0.4)), cz = hz + rz * 0.5 + (bz / bl) * Math.max(dist, 0.4);
  camera.position.set(cx + sx, cy + sy, cz);
  // olha para um ponto longe ao longo da mira para o crosshair coincidir
  camera.lookAt(cx + d[0] * 50, cy + d[1] * 50, cz + d[2] * 50);
  camState.x = cx; camState.y = cy; camState.z = cz; camState.dx = d[0]; camState.dy = d[1]; camState.dz = d[2];
}

// ---------- bots ----------
function spawnPos(minFromPlayer) {
  for (let i = 0; i < 80; i++) {
    const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * (MAP_R - 15);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (blocked(x, z, 0, PLAYER_H)) continue;
    if (player && minFromPlayer && Math.hypot(x - player.x, z - player.z) < minFromPlayer) continue;
    return [x, z];
  }
  return [0, 0];
}
function updateBot(b, dt, now) {
  if (b.stun > 0) { b.stun -= dt; b.tvx = b.tvz = 0; b.moving = 0; physics(b, dt); return; }
  b.cd -= dt;
  b.tgtT -= dt;
  if (b.reloading > 0) { b.reloading -= dt; if (b.reloading <= 0) { b.mag = 30; } }
  // alvo
  if (graceT > 0) b.target = null;
  else if (b.tgtT <= 0) {
    b.tgtT = 0.4 + Math.random() * 0.2;
    let best = null, bd = 42;
    const [hx, hy, hz] = b.head();
    for (const e of entities) {
      if (e === b || !e.alive) continue;
      const d = Math.hypot(e.x - b.x, e.z - b.z);
      if (d >= bd) continue;
      const dx = e.x - hx, dy = e.y + 1.4 - hy, dz = e.z - hz, l = Math.hypot(dx, dy, dz);
      if (rayBoxes(hx, hy, hz, dx / l, dy / l, dz / l, l) < l - 0.5) continue;
      bd = d; best = e;
    }
    if (best !== b.target) { b.target = best; if (best) b.cd = Math.max(b.cd, 0.45 + Math.random() * 0.4); }
  }
  let mvx = 0, mvz = 0, speed = 4.2;
  const t = b.target;
  if (t && t.alive) {
    const dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz) || 1;
    const want = Math.atan2(-dx, -dz);
    let da = want - b.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
    b.yaw += clamp(da, -5 * dt, 5 * dt);
    b.strafeT -= dt; if (b.strafeT <= 0) { b.strafeT = 1 + Math.random() * 2; b.strafe = -b.strafe; }
    const fwd = d > 14 ? 1 : d < 6 ? -1 : 0;
    mvx = (dx / d) * fwd + (-dz / d) * b.strafe * 0.7; mvz = (dz / d) * fwd + (dx / d) * b.strafe * 0.7;
    if (Math.abs(da) < 0.25 && b.cd <= 0 && b.reloading <= 0) {
      if (b.mag <= 0) b.reloading = 2.2;
      else {
        b.mag--; b.cd = 0.3 + Math.random() * 0.3;
        const [hx, hy, hz] = b.head(); const sp = 0.06 + d * 0.002;
        castShot(b, hx, hy, hz, dx + (Math.random() - 0.5) * sp * d * 2, (t.y + 1.2 - hy) + (Math.random() - 0.5) * sp * d * 2, dz + (Math.random() - 0.5) * sp * d * 2, 5);
      }
    }
  } else {
    b.wpT -= dt;
    if (!b.wp || b.wpT <= 0 || Math.hypot(b.wp[0] - b.x, b.wp[1] - b.z) < 2.5 || b.stuck > 0.8) {
      const to = zone.to || zone, a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * to.r * 0.85;
      b.wp = [to.cx + Math.cos(a) * d, to.cz + Math.sin(a) * d]; b.wpT = 8 + Math.random() * 8; b.stuck = 0;
    }
    const dx = b.wp[0] - b.x, dz = b.wp[1] - b.z, d = Math.hypot(dx, dz) || 1;
    mvx = dx / d; mvz = dz / d;
    const want = Math.atan2(-dx, -dz);
    let da = want - b.yaw; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
    b.yaw += clamp(da, -4 * dt, 4 * dt);
    if (Math.hypot(b.x - zone.cx, b.z - zone.cz) > zone.r - 3) speed = 5.4;
  }
  const dc = player.driving;
  if (dc && player.alive && b.dodge) { // desvia do carro em alta velocidade
    const csp = Math.hypot(dc.vx, dc.vz);
    if (csp > 6) {
      const dx = b.x - dc.x, dz = b.z - dc.z, d = Math.hypot(dx, dz) || 1;
      if (d < 18 && (dx * dc.vx + dz * dc.vz) / (d * csp) > 0.4) { const rx = Math.cos(dc.yaw), rz = -Math.sin(dc.yaw), side = (dx * rx + dz * rz) >= 0 ? 1 : -1; mvx = rx * side; mvz = rz * side; speed = 6.8; }
    }
  }
  b.moving = Math.hypot(mvx, mvz) > 0.1 ? 1 : 0;
  const px = b.x, pz = b.z;
  b.tvx = mvx * speed; b.tvz = mvz * speed;
  physics(b, dt);
  if (b.hitWall && b.onGround && Math.random() < 0.5) b.vy = 8;
  const moved = Math.hypot(b.x - px, b.z - pz);
  if (b.moving && moved < speed * dt * 0.3) b.stuck += dt; else b.stuck = Math.max(0, b.stuck - dt);
}

// ---------- ciclo do jogo ----------
let state = 'menu';
let aliveCount = 0;
let startedAt = 0;
let graceT = 0;

function clearEntities() { for (const e of entities) scene.remove(e.mesh); entities.length = 0; }
function resetGame() {
  clearEntities(); clearLoot(); clearDmgNumbers(); clearRagdolls(); clearParticles();
  $('feed').innerHTML = '';
  player = new Entity('Você', true, 0xff7a1a);
  const [px, pz] = spawnPos(0); player.x = px; player.z = pz; player.yaw = yaw = Math.random() * 6.28; pitch = 0.05;
  player.setWeapon('pistol'); player.mag = WEAPONS.pistol.mag; player.reserve = 60;
  entities.push(player);
  const colors = [0x4f7fd1, 0xc24b4b, 0x6aa84f, 0x8e5bc2, 0xd1b84f, 0x4fb3b3];
  for (let i = 0; i < BOT_COUNT; i++) {
    const b = new Entity(NAMES[i % NAMES.length] + (i >= NAMES.length ? i : ''), false, colors[i % colors.length]);
    const [x, z] = spawnPos(14); b.x = x; b.z = z; b.yaw = Math.random() * 6.28;
    entities.push(b);
  }
  for (const s of lootSpots) spawnLoot(randLoot(2.2), s.x, s.z);
  for (let i = 0; i < 40; i++) { const [x, z] = spawnPos(0); spawnLoot(randLoot(1), x, z); }
  { const sx = blocked(player.x + 3, player.z, 0, 1) ? -3 : 3; spawnLoot('smg', player.x + sx, player.z); }
  spawnCars();
  adsT = 0; input.ads = false; camera.fov = BASE_FOV; camera.updateProjectionMatrix(); $('cross').style.visibility = 'visible';
  resetZone(); aliveCount = entities.length; startedAt = performance.now(); graceT = 6;
}
function onDeath(e, attacker) {
  aliveCount = entities.filter(x => x.alive).length;
  if (state !== 'playing') return;
  if (e === player) { setTimeout(() => endGame(false), 900); }
  else if (aliveCount === 1 && player.alive) { setTimeout(() => endGame(true), 700); }
}
function endGame(win) {
  if (state !== 'playing') return;
  state = 'over';
  input.fire = false; keys.mouse = false;
  const rank = win ? 1 : aliveCount + 1 > entities.length ? entities.length : aliveCount + 1;
  $('overTitle').textContent = win ? '🏆 CAMPEÃO!' : 'ELIMINADO';
  const acc = player.shots ? Math.round(player.hits / player.shots * 100) : 0;
  $('overText').innerHTML = `Posição #${rank} de ${entities.length} · ${player.kills} abates · ${Math.round((performance.now() - startedAt) / 1000)}s<br>💥 Dano causado: <b>${Math.round(player.dmgDealt)}</b> · 🎯 Precisão: <b>${acc}%</b> · Headshots: <b>${player.heads}</b>`;
  $('over').classList.add('show');
  if (document.pointerLockElement) document.exitPointerLock();
}
function startGame() {
  resetGame(); state = 'playing';
  $('menu').classList.remove('show'); $('over').classList.remove('show');
  showMsg('Sobreviva! Fique dentro da zona.', 2500);
}

// ---------- números de dano ----------
const dnList = [];
const _v = new THREE.Vector3();
function dmgNumber(ent, val, head) {
  const now = performance.now(); let d = ent.dn;
  if (d && now - d.born < 800) { d.sum += val; d.head = d.head || head; d.born = now; d.pop = now; }
  else {
    const el = document.createElement('div'); $('dmg').appendChild(el);
    d = { el, sum: val, head, born: now, pop: now, ent, x: 0, y: 0, z: 0 }; ent.dn = d; dnList.push(d);
  }
  d.x = ent.x; d.y = ent.y; d.z = ent.z;
  d.el.textContent = Math.round(d.sum);
  d.el.className = 'dn' + (d.head ? ' head' : '') + (d.sum >= 60 ? ' big' : '');
}
function updateDmgNumbers() {
  const now = performance.now(), w = window.innerWidth, h = window.innerHeight;
  camera.updateMatrixWorld();
  for (let i = dnList.length - 1; i >= 0; i--) {
    const d = dnList[i], age = (now - d.born) / 900;
    if (age >= 1) { d.el.remove(); if (d.ent.dn === d) d.ent.dn = null; dnList.splice(i, 1); continue; }
    if (d.ent.alive) { d.x = d.ent.x; d.y = d.ent.y; d.z = d.ent.z; }
    _v.set(d.x, d.y + 2.2 + age * 0.9, d.z).project(camera);
    if (_v.z > 1) { d.el.style.opacity = 0; continue; }
    const pop = Math.max(0, 1 - (now - d.pop) / 140);
    d.el.style.opacity = 1 - age * age;
    d.el.style.transform = `translate(${((_v.x + 1) / 2 * w).toFixed(1)}px,${((1 - _v.y) / 2 * h).toFixed(1)}px) translate(-50%,-50%) scale(${(1 + pop * 0.5).toFixed(2)})`;
  }
}
function clearDmgNumbers() { for (const d of dnList) d.el.remove(); dnList.length = 0; }
let takenSum = 0, takenTimer = 0;
function showTaken(v) {
  takenSum += v; const el = $('taken'); el.textContent = '-' + Math.round(takenSum); el.style.opacity = '1';
  clearTimeout(takenTimer); takenTimer = setTimeout(() => { el.style.opacity = '0'; takenSum = 0; }, 900);
}

// ---------- HUD ----------
let msgTimer = 0;
function showMsg(t, ms = 1600) { const m = $('msg'); m.textContent = t; m.style.opacity = '1'; clearTimeout(msgTimer); msgTimer = setTimeout(() => m.style.opacity = '0', ms); }
function feed(t, mine) { const f = $('feed'); const d = document.createElement('div'); d.textContent = t; if (mine) d.style.background = '#c2410ccc'; f.prepend(d); while (f.children.length > 4) f.lastChild.remove(); setTimeout(() => d.remove(), 5000); }
function hitmarker(head) { const c = $('cross'); c.classList.add('hit'); setTimeout(() => c.classList.remove('hit'), head ? 160 : 90); }
const mini = $('minimap').getContext('2d');
let lastHud = {};
function setText(id, v) { if (lastHud[id] !== v) { lastHud[id] = v; $(id).textContent = v; } }
function updateHud() {
  const p = player;
  $('hpbar').firstElementChild.style.width = clamp(p.hp, 0, 100) + '%';
  $('shbar').firstElementChild.style.width = clamp(p.shield, 0, 100) + '%';
  setText('alive', `👥 ${aliveCount}`); setText('kills', `☠ ${p.kills}`); setText('dmgTotal', `💥 ${Math.round(p.dmgDealt)}`);
  const am = $('ammo'); const WW = WEAPONS[p.weapon]; const txt = p.driving ? `🚗 ${Math.round(Math.hypot(p.driving.vx, p.driving.vz) * 3.6)} <small>km/h</small>` : `<small style="color:#${LOOT[p.weapon].color.toString(16).padStart(6, '0')}">${WW.name}</small><br>` + (p.reloading > 0 ? 'RECARREGANDO…' : `${p.mag} <small>/ ${p.reserve}</small>`);
  if (lastHud.ammo !== txt) { lastHud.ammo = txt; am.innerHTML = txt; }
  const ph = PHASES[zone.phase]; const outside = Math.hypot(p.x - zone.cx, p.z - zone.cz) > zone.r;
  const z = $('zone');
  const zt = !ph ? 'Zona final' : zone.shrinking ? `Zona fechando ${Math.ceil(zone.t)}s` : `Zona fecha em ${Math.ceil(zone.t)}s`;
  const zs = outside ? '⚠ FORA DA ZONA! ' + zt : zt;
  if (lastHud.zone !== zs) { lastHud.zone = zs; z.textContent = zs; z.classList.toggle('danger', outside); }
  drawMinimap();
}
function drawMinimap() {
  const c = mini, S = 220, sc = 1.8; // px por metro
  c.clearRect(0, 0, S, S);
  const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
  const tr = (x, z) => { const dx = x - player.x, dz = z - player.z; return [S / 2 + (dx * cy - dz * sy) * sc, S / 2 + (dx * sy + dz * cy) * sc]; };
  c.fillStyle = '#2a4a2a'; c.fillRect(0, 0, S, S);
  // fora da zona (vermelho transparente) via evenodd
  const [zx, zz] = tr(zone.cx, zone.cz);
  c.beginPath(); c.rect(0, 0, S, S); c.arc(zx, zz, zone.r * sc, 0, 6.283, true); c.fillStyle = '#ff000055'; c.fill('evenodd');
  c.lineWidth = 3; c.strokeStyle = '#fff'; c.beginPath(); c.arc(zx, zz, zone.r * sc, 0, 6.283); c.stroke();
  if (zone.to && zone.phase < PHASES.length) { const [tx, tz] = tr(zone.to.cx, zone.to.cz); c.strokeStyle = '#4aa8ff'; c.beginPath(); c.arc(tx, tz, zone.to.r * sc, 0, 6.283); c.stroke(); }
  c.fillStyle = '#c9a'; for (const b of buildingSpots) { const [bx, bz] = tr(b.x, b.z); c.fillRect(bx - 4, bz - 4, 8, 8); }
  c.fillStyle = '#4aa8ff'; for (const cr of cars) { const [cx2, cz2] = tr(cr.x, cr.z); c.fillRect(cx2 - 4, cz2 - 6, 8, 12); }
  c.fillStyle = '#ff3b3b';
  for (const e of entities) { if (e === player || !e.alive) continue; if (Math.hypot(e.x - player.x, e.z - player.z) < 28 && e.moving) { const [ex, ez] = tr(e.x, e.z); c.beginPath(); c.arc(ex, ez, 4, 0, 6.283); c.fill(); } }
  c.fillStyle = '#ffb020'; c.beginPath(); c.moveTo(S / 2, S / 2 - 9); c.lineTo(S / 2 + 7, S / 2 + 7); c.lineTo(S / 2 - 7, S / 2 + 7); c.closePath(); c.fill();
}

// ---------- controles ----------
const touchLayer = $('touch');
const joy = { id: null, ox: 0, oy: 0 }, look = { id: null, x: 0, y: 0 };
const SENS = 0.0055;
function applyLook(dx, dy) { lastLookT = performance.now(); const k = camera.fov / BASE_FOV; yaw -= dx * SENS * k; pitch = clamp(pitch - dy * SENS * k, -1.0, 1.1); }

touchLayer.addEventListener('pointerdown', (ev) => {
  if (ev.pointerType === 'mouse') { if (state === 'playing' && !document.pointerLockElement) canvas.requestPointerLock?.(); return; }
  ev.preventDefault();
  if (ev.clientX < window.innerWidth * 0.45 && joy.id === null) {
    joy.id = ev.pointerId; joy.ox = ev.clientX; joy.oy = ev.clientY;
    const b = $('joyBase'); b.style.display = 'block'; b.style.left = ev.clientX + 'px'; b.style.top = ev.clientY + 'px';
    $('joyKnob').style.transform = 'translate(0,0)';
  } else if (look.id === null && ev.clientX >= window.innerWidth * 0.45) { look.id = ev.pointerId; look.x = ev.clientX; look.y = ev.clientY; }
  try { touchLayer.setPointerCapture(ev.pointerId); } catch (_) {}
});
touchLayer.addEventListener('pointermove', (ev) => {
  if (ev.pointerType === 'mouse') return;
  if (ev.pointerId === joy.id) {
    let dx = ev.clientX - joy.ox, dy = ev.clientY - joy.oy; const l = Math.hypot(dx, dy), R = 55;
    if (l > R) { dx = dx / l * R; dy = dy / l * R; }
    $('joyKnob').style.transform = `translate(${dx}px,${dy}px)`;
    const k = Math.min(1, l / R); const dead = k < 0.12 ? 0 : k;
    input.mx = l ? dx / Math.max(l, 1e-6) * dead * (l > R ? 1 : 1) : 0; input.my = l ? -dy / Math.max(l, 1e-6) * dead : 0;
  } else if (ev.pointerId === look.id) { applyLook(ev.clientX - look.x, ev.clientY - look.y); look.x = ev.clientX; look.y = ev.clientY; }
});
function endTouch(ev) {
  if (ev.pointerId === joy.id) { joy.id = null; input.mx = input.my = 0; $('joyBase').style.display = 'none'; }
  if (ev.pointerId === look.id) look.id = null;
}
touchLayer.addEventListener('pointerup', endTouch); touchLayer.addEventListener('pointercancel', endTouch);

function bindBtn(id, down, up, move) {
  const el = $(id); let pid = null, lx = 0, ly = 0;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pid = e.pointerId; lx = e.clientX; ly = e.clientY; try { el.setPointerCapture(pid); } catch (_) {} el.classList.add('on'); down?.(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId !== pid) return; move?.(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; });
  const end = (e) => { if (e.pointerId !== pid) return; pid = null; el.classList.remove('on'); up?.(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
bindBtn('fire', () => input.fire = true, () => input.fire = false, applyLook);
bindBtn('jump', () => { input.jump = true; input.jumpHeld = true; }, () => { input.jumpHeld = false; });
bindBtn('carbtn', () => input.car = true);
bindBtn('reloadbtn', () => input.reload = true);
bindBtn('pickbtn', () => input.pick = true);
(() => { const el = $('adsbtn'); el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); input.ads = !input.ads; }); })();
const CROSS = ['s-cross', 's-dot', 's-ring'];
let crossI = 0;
try { crossI = clamp(parseInt(localStorage.getItem('bi3d-cross') || '0', 10) || 0, 0, CROSS.length - 1); } catch (e) { /* ignore */ }
function applyCross() { const c = $('cross'); CROSS.forEach(k => c.classList.remove(k)); c.classList.add(CROSS[crossI]); }
applyCross();
$('crossbtn').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); crossI = (crossI + 1) % CROSS.length; applyCross(); try { localStorage.setItem('bi3d-cross', String(crossI)); } catch (_) { /* ignore */ } });

// PC
window.addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (k === 'e' && !keys.e) input.pick = true; if (k === 'f' && !keys.f) input.car = true; if (k === 'c' && !keys.c) $('crossbtn').dispatchEvent(new PointerEvent('pointerdown')); keys[k] = true; if (k === ' ') e.preventDefault(); });
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
document.addEventListener('mousemove', (e) => { if (document.pointerLockElement) applyLook(e.movementX, e.movementY); });
document.addEventListener('mousedown', (e) => { if (document.pointerLockElement && e.button === 0) keys.mouse = true; if (e.button === 2) keys.ads = true; });
document.addEventListener('mouseup', (e) => { if (e.button === 0) keys.mouse = false; if (e.button === 2) keys.ads = false; });
document.addEventListener('contextmenu', (e) => e.preventDefault());

// menu
async function enterFullscreen() {
  try { await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch (e) { /* ignore */ }
  try { await screen.orientation?.lock?.('landscape'); } catch (e) { /* ignore */ }
}
function begin() { initAudio(); if (window.matchMedia('(pointer:coarse)').matches) enterFullscreen(); startGame(); }
$('play').addEventListener('click', begin);
function toggleFullscreen() { if (document.fullscreenElement) document.exitFullscreen?.(); else enterFullscreen(); }
$('fsbtn').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); toggleFullscreen(); });
$('again').addEventListener('click', begin);
const isTouch = window.matchMedia('(pointer:coarse)').matches;
if (!isTouch) for (const id of ['fire', 'jump', 'reloadbtn', 'joyHint', 'adsbtn']) $(id).style.display = 'none';

// ---------- loop ----------
let last = performance.now();
function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
  const now = nowMs / 1000;
  if (state === 'playing') {
    graceT -= dt;
    updatePlayer(dt);
    for (const c of cars) if (c.driver !== player) idleCar(c, dt);
    for (const e of entities) if (e.alive && !e.isPlayer) { e.hitCar -= dt; updateBot(e, dt, now); }
    updateZone(dt);
    updateLoot(dt, now);
    updateCarPrompt();
    setEngine(player.driving ? Math.hypot(player.driving.vx, player.driving.vz) : -1);
  } else setEngine(-1);
  if (state !== 'menu') { updateRagdolls(dt); updateParticles(dt); }
  if (player && state !== 'menu') {
    // animação / malhas
    for (const e of entities) {
      if (!e.alive) continue;
      const u = e.mesh.userData, ph = now * 10 + (e.x * 0.37), mv = e.moving;
      e.mesh.position.set(e.x, e.y, e.z); e.mesh.rotation.y = e.yaw;
      u.legs[0].rotation.x = Math.sin(ph) * 0.75 * mv; u.legs[1].rotation.x = -Math.sin(ph) * 0.75 * mv;
      const aim = 0.9 * e.pitch;
      u.arms[0].rotation.x = 1.38 + aim; u.arms[1].rotation.x = 1.5 + aim;
      u.holder.rotation.x = aim; u.holder.position.z = -0.55 + (e.flashT > 0 ? 0.06 : 0);
      e.flashT -= dt; u.flash.visible = e.flashT > 0;
    }
    for (const c of cars) carVisual(c, dt);
    if (player.alive) updateCamera(dt); else deathCam(dt);
    updateDmgNumbers();
    updateHud();
  } else {
    const a = now * 0.1; camera.position.set(Math.cos(a) * 70, 30, Math.sin(a) * 70); camera.lookAt(0, 4, 0);
    zoneMesh.visible = false;
  }
  if (state !== 'menu') zoneMesh.visible = true;
  for (const t of tracers) if (t.m.visible) { t.t -= dt; if (t.t <= 0) t.m.visible = false; }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__game = { blocked, rayBoxes, cars, ragdolls, enterCar, leaveCar, input, keys, cam: camera, loot: lootList, camState, aim(y, p) { yaw = y; pitch = p; }, get state() { return state; }, get player() { return player; }, entities, zone, startGame };
