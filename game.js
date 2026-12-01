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

  // prédios
  const wallMats = [mat(0xd9c7a3), mat(0xb9c7d9), mat(0xd9a3a3), mat(0xa3d9b4)];
  const roofMats = [mat(0x8a3b2c), mat(0x3b5a8a), mat(0x555555)];
  let tries = 0;
  while (buildingSpots.length < 15 && tries++ < 400) {
    const x = mr(-95, 95), z = mr(-95, 95);
    if (Math.hypot(x, z) > MAP_R - 28) continue;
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
    const a = mr(0, 6.28), d = mr(0, MAP_R - 12); const x = Math.cos(a) * d, z = Math.sin(a) * d;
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
const skin = mat(0xf0c8a0);
const darkMat = mat(0x222222);
const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd34d });
const shared = {
  torso: new THREE.BoxGeometry(0.62, 0.72, 0.36), leg: new THREE.BoxGeometry(0.24, 0.8, 0.26),
  arm: new THREE.BoxGeometry(0.16, 0.6, 0.16), head: new THREE.SphereGeometry(0.21, 8, 6),
  helm: new THREE.SphereGeometry(0.235, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), gun: new THREE.BoxGeometry(0.09, 0.12, 0.8),
  flash: new THREE.BoxGeometry(0.18, 0.18, 0.2),
};
function makeSoldier(colorHex) {
  const g = new THREE.Group();
  const cm = mat(colorHex);
  const legs = [];
  for (const sx of [-0.15, 0.15]) {
    const lg = new THREE.Group(); lg.position.set(sx, 0.8, 0);
    const m = new THREE.Mesh(shared.leg, mat(0x2d3a52)); m.position.y = -0.4; lg.add(m); g.add(lg); legs.push(lg);
  }
  const torso = new THREE.Mesh(shared.torso, cm); torso.position.y = 1.16; g.add(torso);
  const head = new THREE.Mesh(shared.head, skin); head.position.y = 1.7; g.add(head);
  const helm = new THREE.Mesh(shared.helm, mat(colorHex === 0xffffff ? 0x444444 : 0x333b2f)); helm.position.y = 1.72; g.add(helm);
  const armL = new THREE.Mesh(shared.arm, cm); armL.position.set(-0.4, 1.2, -0.12); armL.rotation.x = -1.2; g.add(armL);
  const armR = new THREE.Mesh(shared.arm, cm); armR.position.set(0.4, 1.2, -0.18); armR.rotation.x = -1.3; g.add(armR);
  const gun = new THREE.Mesh(shared.gun, darkMat); gun.position.set(0.22, 1.18, -0.5); g.add(gun);
  const flash = new THREE.Mesh(shared.flash, flashMat); flash.position.set(0.22, 1.18, -1.0); flash.visible = false; g.add(flash);
  g.userData = { legs, flash };
  return g;
}

class Entity {
  constructor(name, isPlayer, color) {
    this.name = name; this.isPlayer = isPlayer;
    this.x = 0; this.y = 0; this.z = 0; this.vy = 0; this.yaw = 0; this.pitch = 0;
    this.hp = 100; this.shield = 0; this.alive = true; this.kills = 0;
    this.mag = 30; this.reserve = 90; this.weapon = 'pistol'; this.dmgDealt = 0; this.shots = 0; this.hits = 0; this.heads = 0; this.latch = false; this.cd = 0; this.reloading = 0; this.moving = 0; this.flashT = 0;
    this.mesh = makeSoldier(color);
    scene.add(this.mesh);
    // IA
    this.wp = null; this.wpT = 0; this.target = null; this.tgtT = 0; this.strafe = Math.random() < 0.5 ? 1 : -1; this.strafeT = 0; this.stuck = 0;
  }
  head() { return [this.x, this.y + 1.55, this.z]; }
  damage(amount, attacker, headshot) {
    if (!this.alive || state !== 'playing') return;
    let a = amount;
    const dealt = Math.min(amount, this.hp + this.shield);
    if (this.shield > 0) { const s = Math.min(this.shield, a); this.shield -= s; a -= s; }
    this.hp -= a;
    if (this.isPlayer) { $('vig').style.opacity = '1'; setTimeout(() => $('vig').style.opacity = '0', 120); if (attacker) showTaken(dealt); }
    if (attacker === player && !this.isPlayer) {
      attacker.dmgDealt += dealt; attacker.hits++; if (headshot) attacker.heads++;
      hitmarker(headshot); dmgNumber(this, dealt, headshot);
    }
    if (this.hp <= 0) this.die(attacker);
  }
  die(attacker) {
    this.alive = false; this.hp = 0;
    scene.remove(this.mesh);
    if (attacker && attacker !== this) {
      attacker.kills++;
      feed(`${attacker.name} eliminou ${this.name}`, attacker === player || this === player);
      if (attacker === player) showMsg(`+1 Abate · ${this.name}`);
    } else feed(`${this.name} caiu fora da zona`);
    // drop
    spawnLoot(randLoot(1.3), this.x, this.z);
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
const gunGeo = new THREE.BoxGeometry(0.95, 0.2, 0.22);
const beamGeo = new THREE.CylinderGeometry(0.08, 0.08, 4, 6, 1, true);
const lootMats = {}, beamMats = {};
function spawnLoot(kind, x, z) {
  const def = LOOT[kind];
  const mt = lootMats[kind] || (lootMats[kind] = new THREE.MeshBasicMaterial({ color: def.color }));
  const bm = beamMats[kind] || (beamMats[kind] = new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: def.weapon ? 0.22 : 0.1, depthWrite: false, side: THREE.DoubleSide }));
  const m = new THREE.Mesh(def.weapon ? gunGeo : lootGeo, mt);
  m.position.set(x, 0.9, z);
  const beam = new THREE.Mesh(beamGeo, bm); beam.position.set(0, 1.4, 0); m.add(beam);
  scene.add(m);
  lootList.push({ kind, x, z, mesh: m, beam, t: Math.random() * 6 });
}
function clearLoot() { for (const l of lootList) scene.remove(l.mesh); lootList.length = 0; }
let nearW = null;
function pickWeapon(l) {
  const p = player, def = LOOT[l.kind], W = WEAPONS[l.kind];
  const i = lootList.indexOf(l); if (i < 0) return;
  scene.remove(l.mesh); lootList.splice(i, 1);
  if (p.weapon === l.kind) { p.reserve = Math.min(240, p.reserve + W.mag); showMsg(`+${W.mag} munição · ${def.label}`, 900); }
  else {
    const a = Math.random() * 6.28; spawnLoot(p.weapon, p.x + Math.cos(a) * 1.8, p.z + Math.sin(a) * 1.8); // solta a arma antiga
    p.weapon = l.kind; p.mag = W.mag; p.reloading = 0; p.latch = false;
    showMsg(`Equipou ${def.label}`, 1200);
  }
  sfx('pick');
}
function updateLoot(dt, now) {
  nearW = null; let nd = 2.4;
  for (let i = lootList.length - 1; i >= 0; i--) {
    const l = lootList[i];
    l.mesh.rotation.y += dt * 2; l.mesh.position.y = 0.9 + Math.sin(now * 3 + l.t) * 0.12; l.beam.rotation.y = -l.mesh.rotation.y;
    if (!player.alive) continue;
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
  } catch (e) { actx = null; }
}
function sfx(kind, vol = 1) {
  if (!actx || vol <= 0.02) return;
  try {
    const g = actx.createGain(); g.connect(actx.destination);
    if (kind === 'shot') {
      const s = actx.createBufferSource(); s.buffer = noiseBuf; const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
      g.gain.value = 0.35 * vol; s.connect(f); f.connect(g); s.start();
    } else {
      const o = actx.createOscillator(); o.type = 'sine'; o.frequency.value = kind === 'pick' ? 700 : 300;
      g.gain.setValueAtTime(0.15, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.15);
      o.connect(g); o.start(); o.stop(actx.currentTime + 0.16);
    }
  } catch (e) { /* ignore */ }
}

function castShot(shooter, ox, oy, oz, dx, dy, dz, dmg, falloff = false) {
  const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
  let best = rayBoxes(ox, oy, oz, dx, dy, dz, 160), hitE = null, head = false;
  for (const e of entities) {
    if (!e.alive || e === shooter) continue;
    const assist = shooter === player ? 1.25 : 1; // tolerância de mira no toque
    const th = raySphere(ox, oy, oz, dx, dy, dz, e.x, e.y + 1.7, e.z, 0.3 * assist);
    if (th < best) { best = th; hitE = e; head = true; }
    const tb = raySphere(ox, oy, oz, dx, dy, dz, e.x, e.y + 1.0, e.z, 0.6 * assist);
    if (tb < best) { best = tb; hitE = e; head = false; }
  }
  const mx = shooter.x - Math.sin(shooter.yaw) * 0.9 + Math.cos(shooter.yaw) * 0.22;
  const mz = shooter.z - Math.cos(shooter.yaw) * 0.9 - Math.sin(shooter.yaw) * 0.22;
  tracer(mx, shooter.y + 1.18, mz, ox + dx * best, oy + dy * best, oz + dz * best);
  shooter.flashT = 0.05;
  const dist = Math.hypot(shooter.x - player.x, shooter.z - player.z);
  sfx('shot', shooter === player ? 1 : clamp(1 - dist / 90, 0, 0.8));
  if (falloff) dmg *= clamp(1 - best / 30, 0.15, 1);
  if (hitE) hitE.damage(head ? dmg * 2 : dmg, shooter, head);
}

// ---------- jogador ----------
const input = { fx: 0, fy: 0, mx: 0, my: 0, fire: false, jump: false, reload: false, pick: false, ads: false };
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
  p.yaw = yaw; p.pitch = pitch;
  let ix = clamp(input.mx + (keys.d ? 1 : 0) - (keys.a ? 1 : 0), -1, 1);
  let iy = clamp(input.my + (keys.w ? 1 : 0) - (keys.s ? 1 : 0), -1, 1);
  const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
  const sp = 5.8;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  p.x += (fx * iy + rx * ix) * sp * dt; p.z += (fz * iy + rz * ix) * sp * dt;
  p.moving = Math.min(1, Math.hypot(ix, iy));
  if ((input.jump || keys[' ']) && p.onGround) { p.vy = 8; p.onGround = false; }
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
function updateCamera() {
  const p = player;
  const cp = Math.cos(pitch), d = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
  const hx = p.x, hy = p.y + 1.6, hz = p.z;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const want = 4.2;
  // posição desejada (atrás + ombro direito)
  const bx = -d[0], by = -d[1] + 0.12, bz = -d[2];
  const bl = Math.hypot(bx, by, bz);
  let t = rayBoxes(hx + rx * 0.5, hy, hz + rz * 0.5, bx / bl, by / bl, bz / bl, want + 0.3);
  const dist = Math.min(want, t - 0.3);
  const cx = hx + rx * 0.5 + (bx / bl) * Math.max(dist, 0.4), cy = Math.max(0.4, hy + (by / bl) * Math.max(dist, 0.4)), cz = hz + rz * 0.5 + (bz / bl) * Math.max(dist, 0.4);
  camera.position.set(cx, cy, cz);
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
  b.moving = Math.hypot(mvx, mvz) > 0.1 ? 1 : 0;
  const px = b.x, pz = b.z;
  b.x += mvx * speed * dt; b.z += mvz * speed * dt;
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
  clearEntities(); clearLoot(); clearDmgNumbers();
  $('feed').innerHTML = '';
  player = new Entity('Você', true, 0xff7a1a);
  const [px, pz] = spawnPos(0); player.x = px; player.z = pz; player.yaw = yaw = Math.random() * 6.28; pitch = 0.05;
  player.weapon = 'pistol'; player.mag = WEAPONS.pistol.mag; player.reserve = 60;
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
  adsT = 0; input.ads = false; camera.fov = BASE_FOV; camera.updateProjectionMatrix();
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
  const am = $('ammo'); const WW = WEAPONS[p.weapon]; const txt = `<small style="color:#${LOOT[p.weapon].color.toString(16).padStart(6, '0')}">${WW.name}</small><br>` + (p.reloading > 0 ? 'RECARREGANDO…' : `${p.mag} <small>/ ${p.reserve}</small>`);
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
  c.fillStyle = '#ff3b3b';
  for (const e of entities) { if (e === player || !e.alive) continue; if (Math.hypot(e.x - player.x, e.z - player.z) < 28 && e.moving) { const [ex, ez] = tr(e.x, e.z); c.beginPath(); c.arc(ex, ez, 4, 0, 6.283); c.fill(); } }
  c.fillStyle = '#ffb020'; c.beginPath(); c.moveTo(S / 2, S / 2 - 9); c.lineTo(S / 2 + 7, S / 2 + 7); c.lineTo(S / 2 - 7, S / 2 + 7); c.closePath(); c.fill();
}

// ---------- controles ----------
const touchLayer = $('touch');
const joy = { id: null, ox: 0, oy: 0 }, look = { id: null, x: 0, y: 0 };
const SENS = 0.0055;
function applyLook(dx, dy) { const k = camera.fov / BASE_FOV; yaw -= dx * SENS * k; pitch = clamp(pitch - dy * SENS * k, -1.0, 1.1); }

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
bindBtn('jump', () => input.jump = true);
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
window.addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (k === 'e' && !keys.e) input.pick = true; if (k === 'c' && !keys.c) $('crossbtn').dispatchEvent(new PointerEvent('pointerdown')); keys[k] = true; if (k === ' ') e.preventDefault(); });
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
    for (const e of entities) if (e.alive && !e.isPlayer) updateBot(e, dt, now);
    updateZone(dt);
    updateLoot(dt, now);
  }
  if (player && state !== 'menu') {
    // animação / malhas
    for (const e of entities) {
      if (!e.alive) continue;
      e.mesh.position.set(e.x, e.y, e.z); e.mesh.rotation.y = e.yaw;
      const ph = now * 10 + (e.x * 0.37);
      e.mesh.userData.legs[0].rotation.x = Math.sin(ph) * 0.7 * e.moving;
      e.mesh.userData.legs[1].rotation.x = -Math.sin(ph) * 0.7 * e.moving;
      e.flashT -= dt; e.mesh.userData.flash.visible = e.flashT > 0;
    }
    if (player.alive) updateCamera();
    else { camera.position.y += dt * 0.5; }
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
window.__game = { cam: camera, loot: lootList, camState, aim(y, p) { yaw = y; pitch = p; }, get state() { return state; }, get player() { return player; }, entities, zone, startGame };
