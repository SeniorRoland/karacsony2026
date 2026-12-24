import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { meshSDF, cap, ell, strap, addFur } from './sdf.js';
import { tube, Bucket, mat, noise2, rng, canvasTexture } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SLEIGH_NAME = 'Rolcsi apó';
const GIFT_COLORS = [[0x9e1018, 0xf3c14b], [0x0f5a35, 0xe9e4d8], [0x173f8a, 0xf1c659], [0xe8e0d2, 0xb01620], [0x5b2075, 0xf1c659]];

export function createGift(i = 0, size = 0.42) {
  const [a, b] = GIFT_COLORS[i % GIFT_COLORS.length], g = new THREE.Group(), r = rng(i + 3), w = size, h = size * (0.7 + r() * 0.5), d = size * (0.8 + r() * 0.3);
  const box = new THREE.MeshPhysicalMaterial({ color: a, roughness: 0.35, clearcoat: 0.5 }), rib = new THREE.MeshPhysicalMaterial({ color: b, roughness: 0.28, metalness: 0.35 });
  const add = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
  add(new RoundedBoxGeometry(w, h, d, 3, 0.02), box); add(new RoundedBoxGeometry(w * 0.16, h + 0.012, d + 0.012, 2, 0.006), rib); add(new RoundedBoxGeometry(w + 0.012, h + 0.012, d * 0.16, 2, 0.006), rib);
  for (const s of [1, -1]) { const t = add(new THREE.TorusGeometry(w * 0.15, w * 0.045, 8, 20), rib); t.scale.set(1.3, 0.8, 1.6); t.position.set(s * w * 0.17, h / 2 + w * 0.09, 0); t.rotation.z = s * 0.5; }
  return g;
}

/** Szövegből átlátszósági és domborulati térkép: a betűk széle legömbölyített, mint egy aranyrúdé. */
function embossedText(text) {
  const W = 1536, H = 384, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.font = 'italic bold 285px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif'; x.textAlign = 'center'; x.lineJoin = 'round';
  const k = Math.min(1, (W - 70) / x.measureText(text).width); x.translate(W / 2, 268); x.scale(k, k); x.fillStyle = x.strokeStyle = '#fff'; x.lineWidth = 9; x.strokeText(text, 0, 0); x.fillText(text, 0, 0);
  const src = x.getImageData(0, 0, W, H).data, D = new Float32Array(W * H), R = 21;
  for (let i = 0; i < D.length; i++) D[i] = src[i * 4] > 127 ? 1e4 : 0;
  const pass = (from, to, st, q) => { for (let i = from; i !== to; i += st) if (D[i]) D[i] = Math.min(D[i], D[i - q] + 1, D[i - q * W] + 1, D[i - q * W - q] + 1.414, D[i - q * W + q] + 1.414); };
  pass(W + 1, W * H - W - 1, 1, 1); pass(W * H - W - 2, W, -1, -1);
  let h = D.map((d) => { const t = 1 - Math.min(d / R, 1); return Math.sqrt(1 - t * t) * R; });
  for (let n = 0; n < 3; n++) { const o = h; h = new Float32Array(o.length); for (let i = W + 1; i < o.length - W - 1; i++) h[i] = (o[i] * 4 + (o[i - 1] + o[i + 1] + o[i - W] + o[i + W]) * 2 + o[i - W - 1] + o[i - W + 1] + o[i + W - 1] + o[i + W + 1]) / 16; }
  const normal = canvasTexture(W, H, (g) => {
    const im = g.createImageData(W, H);
    for (let i = 0; i < h.length; i++) { const inner = i > W && i < h.length - W, nx = inner ? (h[i - 1] - h[i + 1]) / 2 : 0, ny = inner ? (h[i + W] - h[i - W]) / 2 : 0, l = Math.hypot(nx, ny, 1); im.data.set([(nx / l) * 127 + 128, (ny / l) * 127 + 128, (1 / l) * 127 + 128, 255], i * 4); }
    g.putImageData(im, 0, 0);
  }, { srgb: false, repeat: false });
  const alpha = new THREE.CanvasTexture(c); alpha.anisotropy = 8;
  return { alpha, normal };
}

/* ---------- Télapó ---------- */
function createSanta() {
  const g = new THREE.Group(), RED = [0.42, 0.012, 0.014], WH = [0.86, 0.85, 0.83], SK = [0.62, 0.32, 0.22];
  const velvet = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.82, sheen: 1, sheenColor: new THREE.Color(0.9, 0.18, 0.14), sheenRoughness: 0.45 });
  const white = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const add = (geo, m, parent = g) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; parent.add(q); return q; };
  const folds = (x, y, z) => 0.011 * Math.sin(y * 34 + Math.sin(x * 9) * 2 + z * 13) * (0.4 + noise2(x * 6 + 4, y * 6 + z * 4)) + (noise2(x * 14, y * 14 + z * 11) - 0.5) * 0.012;
  // Kabát; az origó az ülés közepe, +Z előre
  const coat = [
    ell([0, 0.27, 0.05], [0.35, 0.33, 0.33], { col: RED, k: 0.12 }), cap([0, 0.35, 0], [0, 0.68, -0.03], 0.3, 0.23, { col: RED, k: 0.12 }), ell([0, 0.32, 0.15], [0.29, 0.26, 0.27], { col: RED, k: 0.1 }),
    ell([0, 0.09, 0.02], [0.4, 0.14, 0.34], { col: RED, k: 0.08 }),
  ];
  for (const s of [1, -1]) coat.push(
    cap([s * 0.25, 0.71, -0.02], [s * 0.4, 0.42, 0.1], 0.135, 0.115, { col: RED, k: 0.07 }), cap([s * 0.4, 0.42, 0.1], [s * 0.24, 0.42, 0.45], 0.115, 0.095, { col: RED, k: 0.05 }),
    cap([s * 0.17, 0.08, 0.15], [s * 0.2, 0.07, 0.56], 0.15, 0.12, { col: RED, k: 0.07 }), cap([s * 0.2, 0.05, 0.56], [s * 0.2, -0.14, 0.62], 0.115, 0.1, { col: RED, k: 0.05 }));
  const coatG = meshSDF(coat, 0.022, { detail: folds }); add(coatG, velvet);
  const f = coatG.userData.field;
  const belt = strap(f, [0, 0.36, 0.03], [0, 0, 1], [1, 0, 0], 0.085, { gap: 0.004, thick: 0.02, start: 0.75, seg: 72 });
  add(belt, new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: 0.35, side: THREE.DoubleSide }));
  const gold = new THREE.MeshStandardMaterial({ color: 0xffb845, metalness: 1, roughness: 0.22 });
  const bk = add(new THREE.TorusGeometry(0.062, 0.013, 8, 4), gold); bk.position.copy(belt.userData.path[0]).add(V(0, 0, 0.016)); bk.rotation.z = Math.PI / 4;
  // Fehér prém: gallér, mandzsetta, szegély
  const wo = { col: WH, k: 0.03 }, trims = [], ring = (c, rx, rz, r, n = 18) => { for (let i = 0; i < n; i++) { const a = (i / n) * 7, b = ((i + 1) / n) * 7; if (a > Math.PI * 2) break; trims.push(cap([c[0] + Math.cos(a) * rx, c[1], c[2] + Math.sin(a) * rz], [c[0] + Math.cos(b) * rx, c[1], c[2] + Math.sin(b) * rz], r, r, wo)); } };
  ring([0, 0.85, -0.02], 0.17, 0.16, 0.062); ring([0, 0.03, 0.02], 0.39, 0.33, 0.05, 22);
  for (const s of [1, -1]) trims.push(cap([s * 0.285, 0.42, 0.37], [s * 0.255, 0.42, 0.425], 0.112, 0.112, wo));
  for (let i = 0; i < 5; i++) { const y = 0.42 + i * 0.09, y2 = y + 0.09, z = (yy) => 0.41 - Math.pow(Math.max(0, yy - 0.3), 1.35) * 0.55; trims.push(cap([0, y, z(y)], [0, y2, z(y2)], 0.042, 0.042, wo)); }
  const lump = (x, y, z) => (noise2(x * 24 + z * 9, y * 24 + z * 15) - 0.5) * 0.026;
  const tm = add(meshSDF(trims, 0.024, { detail: lump }), white); addFur(tm, { length: 0.03, layers: 4, freq: 75, comb: [0, -0.7, -0.4] });
  // Kesztyű, csizma
  const black = [], bo = { col: [0.018, 0.016, 0.016], k: 0.03 };
  for (const s of [1, -1]) black.push(ell([s * 0.225, 0.42, 0.52], [0.075, 0.08, 0.09], bo), cap([s * 0.17, 0.46, 0.5], [s * 0.16, 0.48, 0.55], 0.032, 0.028, bo), cap([s * 0.2, -0.08, 0.61], [s * 0.2, -0.22, 0.6], 0.108, 0.085, bo), cap([s * 0.2, -0.23, 0.6], [s * 0.2, -0.2, 0.73], 0.08, 0.07, bo));
  add(meshSDF(black, 0.02), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35 }));

  // Fej külön csoportban, hogy mozoghasson
  const head = new THREE.Group(); head.position.set(0, 0.9, 0.01); g.add(head);
  const sk = { col: SK, k: 0.04 }, blush = { col: [0.68, 0.2, 0.15], k: 0.04 };
  add(meshSDF([ell([0, 0.13, 0.01], [0.128, 0.16, 0.145], sk), ell([0, 0.125, 0.165], [0.034, 0.032, 0.036], { ...blush, k: 0.03 }), ell([0.062, 0.1, 0.115], [0.044, 0.036, 0.036], blush), ell([-0.062, 0.1, 0.115], [0.044, 0.036, 0.036], blush), cap([0.02, 0.185, 0.135], [0.08, 0.18, 0.115], 0.02, 0.018, sk), cap([-0.02, 0.185, 0.135], [-0.08, 0.18, 0.115], 0.02, 0.018, sk), ell([0.13, 0.12, 0], [0.022, 0.045, 0.03], sk), ell([-0.13, 0.12, 0], [0.022, 0.045, 0.03], sk)], 0.012), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, sheen: 0.3, sheenColor: new THREE.Color(1, 0.4, 0.3) }), head);
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x142334, roughness: 0.05, clearcoat: 1 });
  for (const s of [1, -1]) { const e = add(new THREE.SphereGeometry(0.0155, 14, 10), eyeM, head); e.position.set(s * 0.049, 0.152, 0.137); }
  const hair = [
    ell([0, -0.0, 0.1], [0.135, 0.12, 0.085], { col: WH, k: 0.06, fur: 1.2 }), ell([0, -0.13, 0.13], [0.105, 0.14, 0.07], { col: WH, k: 0.06, fur: 1.6 }), cap([0, -0.2, 0.14], [0, -0.3, 0.16], 0.06, 0.02, { col: WH, k: 0.05, fur: 1.6 }),
    ...[1, -1].flatMap((s) => [cap([s * 0.015, 0.082, 0.165], [s * 0.1, 0.055, 0.135], 0.026, 0.012, { ...wo, k: 0.012 }), cap([s * 0.118, 0.16, 0.06], [s * 0.115, 0.0, 0.075], 0.032, 0.05, { col: WH, k: 0.05 }), cap([s * 0.032, 0.196, 0.15], [s * 0.078, 0.2, 0.13], 0.012, 0.009, { ...wo, k: 0.008, fur: 0.4 }), cap([s * 0.07, 0.12, -0.1], [s * 0.075, -0.02, -0.12], 0.075, 0.06, { col: WH, k: 0.06 })]),
    ell([0, 0.06, -0.11], [0.12, 0.13, 0.06], { col: WH, k: 0.05 }),
  ];
  const strands = (x, y, z) => 0.006 * Math.sin(Math.atan2(x, z) * 46 + y * 26 + 3 * noise2(x * 12, y * 12)) + (noise2(x * 22 + z * 18, y * 9) - 0.5) * 0.014;
  const hm = add(meshSDF(hair, 0.015, { detail: strands }), white, head); addFur(hm, { length: 0.034, layers: 4, freq: 105, comb: [0, -1, -0.15] });
  // Sapka hátrahajló csúccsal
  const hat = [ell([0, 0.235, -0.01], [0.148, 0.11, 0.155], { col: RED, k: 0.06 }), cap([0, 0.27, -0.02], [0.02, 0.41, -0.1], 0.128, 0.085, { col: RED, k: 0.07 }), cap([0.02, 0.41, -0.1], [0.06, 0.42, -0.25], 0.085, 0.055, { col: RED, k: 0.06 }), cap([0.06, 0.42, -0.25], [0.1, 0.3, -0.36], 0.055, 0.035, { col: RED, k: 0.05 })];
  add(meshSDF(hat, 0.014, { detail: (x, y, z) => folds(x * 1.4, y * 1.4, z * 1.4) * 0.8 }), velvet, head);
  trims.length = 0; ring([0, 0.215, 0], 0.142, 0.152, 0.036); trims.push(ell([0.115, 0.245, -0.385], [0.062, 0.062, 0.062], wo));
  const ht = add(meshSDF(trims, 0.017, { detail: (x, y, z) => lump(x, y, z) * 0.7 }), white, head); addFur(ht, { length: 0.03, layers: 4, freq: 85, comb: [0, -0.3, -0.6] });

  const hands = [1, -1].map((s) => { const o = new THREE.Object3D(); o.position.set(s * 0.225, 0.44, 0.58); g.add(o); return o; });
  return { group: g, head, hands };
}

/* ---------- Szán ---------- */
export function createSleigh() {
  const root = new THREE.Group();
  const lacquer = new THREE.MeshPhysicalMaterial({ color: 0x8e0a0d, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.07, side: THREE.DoubleSide });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffb03c, metalness: 1, roughness: 0.24 });
  const add = (geo, m, parent = root) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; parent.add(q); return q; };
  // Oldalnézeti vonal: hátsó csiga → háttámla → fenék → orr
  const hull = new THREE.CatmullRomCurve3([V(0, 1.62, -1.32), V(0, 1.42, -1.2), V(0, 1.02, -1.1), V(0, 0.62, -0.95), V(0, 0.47, -0.55), V(0, 0.45, 0.1), V(0, 0.48, 0.65), V(0, 0.66, 1.05), V(0, 1.0, 1.24), V(0, 1.27, 1.38)]);
  const rim = new THREE.CatmullRomCurve3([V(0, 1.27, 1.38), V(0, 1.1, 1.14), V(0, 0.93, 0.78), V(0, 0.88, 0.35), V(0, 0.96, -0.12), V(0, 1.18, -0.6), V(0, 1.47, -1.0), V(0, 1.62, -1.32)]);
  const N = 64, hp = hull.getPoints(N), rp = rim.getPoints(N), halfW = 0.66;
  const flare = (y) => halfW + 0.2 * Math.pow(Math.max(0, (y - 0.45) / 1.2), 0.8);
  // Oldalfalak: a fenékvonal és a perem közti hajlított felület; vastagságot két réteg ad
  for (const s of [1, -1]) for (const inset of [0, 0.045]) {
    const pos = [], idx = [], M = 12, up = hp.slice().reverse();
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const p = up[i].clone().lerp(rp[i], j / M); pos.push(s * (flare(p.y) + 0.035 * Math.sin((j / M) * Math.PI) - inset), p.y, p.z); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); add(g, lacquer);
  }
  { // hátfal–fenék–orr szalag, két rétegben
    for (const inset of [0, 0.04]) {
      const pos = [], idx = [], M = 16;
      for (let i = 0; i <= N; i++) { const p = hp[i], t = hull.getTangent(i / N), nx = V(0, t.z, -t.y); for (let j = 0; j <= M; j++) { const u = (j / M) * 2 - 1; pos.push(u * flare(p.y), p.y + nx.y * inset * -1, p.z + nx.z * inset * -1 - 0.05 * (1 - u * u) * (i < N * 0.35 ? 1 : i > N * 0.75 ? -1 : 0)); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); add(g, lacquer);
    }
  }
  const spiral = (cx, cy, cz, r0, turns, dir, a0, plane) => { const p = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = a0 + dir * t * turns * Math.PI * 2, r = r0 * (1 - t * 0.86); p.push(plane === 'x' ? V(cx, cy + Math.sin(a) * r, cz + Math.cos(a) * r) : V(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz)); } return p; };
  for (const s of [1, -1]) {
    const off = (p, k = 0.012) => V(s * (flare(p.y) + k), p.y, p.z);
    add(tube(rp.map((p) => off(p, -0.02)), (t) => 0.026 + 0.012 * Math.sin(t * Math.PI), 90, 10), gold); add(tube(hp.map((p) => off(p)), 0.017, 90, 8), gold);
    // csigák a peremek végén
    add(tube(spiral(s * (flare(1.6) - 0.01), 1.62, -1.44, 0.12, 1.4, -1, 0, 'x'), (t) => 0.03 * (1 - t * 0.55), 50, 8), gold); add(tube(spiral(s * (flare(1.27) - 0.01), 1.27, 1.5, 0.12, 1.4, 1, Math.PI, 'x'), (t) => 0.03 * (1 - t * 0.55), 50, 8), gold);
    // indadíszek az oldalfalon
    const X = s * (flare(0.8) + 0.05);
    for (const [cz, cy, r, d, a] of [[-0.62, 0.86, 0.15, 1, 3.4], [-0.3, 0.74, 0.1, -1, 0], [0.02, 0.7, 0.11, 1, 3.3], [0.32, 0.7, 0.09, -1, 0], [0.86, 0.79, 0.09, 1, 3.4]]) add(tube(spiral(X, cy, cz, r, 1.3, d, a, 'x'), (t) => 0.0125 * (1 - t * 0.5), 44, 6), gold);
    // Szántalpak és tartók
    add(tube([V(s * 0.62, 0.1, -1.5), V(s * 0.62, 0.07, -0.9), V(s * 0.62, 0.07, 0.6), V(s * 0.62, 0.1, 1.3), V(s * 0.62, 0.3, 1.8), V(s * 0.62, 0.62, 1.95), V(s * 0.62, 0.84, 1.78), V(s * 0.62, 0.78, 1.6), V(s * 0.62, 0.68, 1.68)], (t) => 0.032 * (1 - Math.max(0, t - 0.8) * 1.6), 110, 9), gold);
    for (const z of [-0.8, -0.05, 0.7]) { add(tube([V(s * 0.6, 0.5, z), V(s * 0.72, 0.34, z + 0.06), V(s * 0.62, 0.08, z)], 0.02, 16, 7), gold); add(tube([V(s * 0.6, 0.47, z + 0.1), V(s * 0.6, 0.25, z + 0.2), V(s * 0.62, 0.08, z + 0.34)], 0.013, 12, 6), gold); }
    // díszek a hátfalon – ez látszik legtöbbször a kamerából
    for (const [cx, cy, r, d, a] of [[0.3, 1.0, 0.16, 1, Math.PI], [0.52, 0.78, 0.09, -1, Math.PI]]) { const zb = -1.17 - (cy - 1) * 0.32; add(tube(spiral(0, cy, 0, r, 1.35, d, a, 'z').map((p) => V(s * (cx + p.x), p.y, zb - (p.y - cy) * 0.35 - 0.05)), (t) => 0.015 * (1 - t * 0.5), 44, 6), gold); }
  }
  for (const p of [hp[0], hp[N]]) add(tube([V(-flare(p.y), p.y, p.z), V(0, p.y + 0.07, p.z), V(flare(p.y), p.y, p.z)], 0.034, 24, 10), gold);
  for (const z of [-0.8, 0.7]) add(tube([V(-0.62, 0.3, z), V(0.62, 0.3, z)], 0.017, 4, 7), gold);
  { // Domború aranyfelirat és inda a hátfalon, a csigadíszekkel azonos anyagból
    const backZ = (x, y) => { let j = 0; while (j < N - 1 && hp[j + 1].y > y) j++; const t = (hp[j].y - y) / (hp[j].y - hp[j + 1].y), u = x / flare(y); return hp[j].z + (hp[j + 1].z - hp[j].z) * t - 0.05 * (1 - u * u) - 0.066; }; // a külső lemez 4 cm vastag
    const { alpha, normal } = embossedText(SLEIGH_NAME), g = new THREE.PlaneGeometry(1.28, 0.32, 24, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = -p.getX(i), y = p.getY(i) + 1.375; p.setXYZ(i, x, y, backZ(x, y)); } // hátulról nézve balról jobbra olvasható
    g.computeVertexNormals();
    const m = gold.clone(); Object.assign(m, { alphaMap: alpha, normalMap: normal, transparent: true, alphaTest: 0.3, emissive: new THREE.Color(0xff9a24), emissiveIntensity: 0.28, polygonOffset: true, polygonOffsetFactor: -2 }); add(g, m).castShadow = false;
    for (const s of [1, -1]) {
      const pts = []; for (let i = 0; i <= 8; i++) { const x = (i / 8) * 0.63; pts.push(V(s * x, 1.212 - 0.022 * Math.sin((i / 8) * Math.PI), 0)); }
      pts.push(...spiral(0.63, 1.257, 0, 0.045, 1.2, 1, -Math.PI / 2, 'z').slice(1).map((q) => V(s * q.x, q.y, 0)));
      add(tube(pts.map((q) => V(q.x, q.y, backZ(q.x, q.y) - 0.004)), (t) => 0.013 * (1 - t * 0.5), 70, 7), gold);
    }
  }
  // Ülés
  const cushion = new THREE.MeshPhysicalMaterial({ color: 0x4a0a10, roughness: 0.85, sheen: 1, sheenColor: new THREE.Color(0.7, 0.15, 0.15) });
  for (const s of [-0.62, 0, 0.62]) { const a = add(new RoundedBoxGeometry(0.4, 0.2, 0.52, 4, 0.08), cushion); a.position.set(s * 0.66, 0.78, 0.0); const b = add(new RoundedBoxGeometry(0.4, 0.42, 0.14, 4, 0.06), cushion); b.position.set(s * 0.66, 1.03, -0.3); b.rotation.x = -0.16; }
  add(new RoundedBoxGeometry(1.24, 0.3, 0.54, 2, 0.03), lacquer).position.set(0, 0.6, 0);

  // Zsák és kikandikáló ajándékok
  const burlap = canvasTexture(256, 256, (g, w, h) => { g.fillStyle = '#b79a74'; g.fillRect(0, 0, w, h); for (let i = 0; i < 64; i++) { g.fillStyle = `rgba(50,30,12,${0.12 + (i % 2) * 0.2})`; g.fillRect(i * 4, 0, 2, h); g.fillRect(0, i * 4, w, 2); } });
  const sackG = meshSDF([ell([0, 0.86, -0.72], [0.5, 0.42, 0.33], { k: 0.15 }), ell([0.12, 1.14, -0.76], [0.36, 0.26, 0.27], { k: 0.14 }), ell([-0.25, 0.9, -0.7], [0.32, 0.3, 0.3], { k: 0.12 })], 0.028, { detail: (x, y, z) => 0.02 * Math.sin(x * 19 + Math.sin(y * 8) * 2.4) * (noise2(x * 5, y * 5) + 0.3) + (noise2(x * 7 + z * 5, y * 7) - 0.5) * 0.045 });
  { const p = sackG.attributes.position, uv = []; for (let i = 0; i < p.count; i++) uv.push(p.getX(i) * 2.4, p.getY(i) * 2.4 + p.getZ(i) * 1.2); sackG.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
  add(sackG, new THREE.MeshStandardMaterial({ map: burlap, bumpMap: burlap, bumpScale: 2, color: 0xc9a77c, roughness: 0.95 }));
  [[-0.42, 1.24, -0.74, 0.3, 0.5, 0.2, 0], [-0.12, 1.38, -0.82, 0.24, -0.3, 0.3, 1], [0.46, 1.2, -0.72, 0.27, 0.2, -0.35, 2], [0.2, 1.43, -0.72, 0.25, 0.8, -0.15, 3]].forEach(([x, y, z, s, ry, rz, i]) => { const q = createGift(i, s); q.position.set(x, y, z); q.rotation.set(0.15, ry, rz); root.add(q); });

  // Lámpások
  const lamps = [], glow = canvasTexture(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,200,110,.9)'); q.addColorStop(0.18, 'rgba(255,160,70,.32)'); q.addColorStop(0.5, 'rgba(255,130,50,.08)'); q.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }, { repeat: false });
  for (const [x, y, z] of [[0.98, 1.16, 1.2], [-0.98, 1.16, 1.2], [0.98, 1.3, -1.22], [-0.98, 1.3, -1.22]]) {
    const l = new THREE.Group(); l.position.set(x, y, z); root.add(l);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.15, 6), new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xff9a3c, emissiveIntensity: 4.5 }), l).castShadow = false;
    add(new THREE.ConeGeometry(0.085, 0.08, 6), gold, l).position.y = 0.115; add(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 6), gold, l).position.y = -0.085; add(new THREE.TorusGeometry(0.03, 0.007, 6, 14), gold, l).position.y = 0.18;
    for (let i = 0; i < 6; i++) { const b = add(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 4), gold, l); b.position.set(Math.cos(i * 1.047) * 0.062, 0, Math.sin(i * 1.047) * 0.062); }
    add(tube([V(0, 0.2, 0), V(-Math.sign(x) * 0.08, 0.27, 0), V(-Math.sign(x) * 0.2, 0.14, 0)], 0.01, 10, 6), gold, l);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); sp.scale.setScalar(0.95); l.add(sp); lamps.push(sp);
  }
  const front = new THREE.PointLight(0xffa650, 5, 13, 1.7); front.position.set(0, 1.9, 1.5); root.add(front);
  const rear = new THREE.PointLight(0xffb066, 3.2, 9, 1.7); rear.position.set(0.5, 2.3, -2.5); root.add(rear);

  const santa = createSanta(); santa.group.position.set(0, 0.9, 0.06); root.add(santa.group);
  const hooks = [V(0.3, 0.62, 1.2), V(-0.3, 0.62, 1.2)].map((p) => { const o = new THREE.Object3D(); o.position.copy(p); root.add(o); return o; });
  return {
    root, santa, hooks,
    update(t, turn) {
      const fl = 1 + 0.08 * Math.sin(t * 11) * Math.sin(t * 7.3); front.intensity = 5 * fl; rear.intensity = 3.2 * fl; lamps.forEach((l) => (l.material.opacity = 0.75 * fl));
      santa.group.rotation.z = -turn * 0.1 + 0.012 * Math.sin(t * 2.1); santa.group.position.y = 0.9 + 0.01 * Math.sin(t * 5);
      santa.head.rotation.y = turn * -0.35 + 0.12 * Math.sin(t * 0.45); santa.head.rotation.x = 0.05 + 0.03 * Math.sin(t * 1.3);
    },
  };
}

/** Gyeplők és istrángok: minden képkockában a rögzítési pontok közé feszülő csövek. */
export function createReins(parent, pairs) {
  const SEG = 14, RAD = 5, n = pairs.length, pos = new Float32Array(n * (SEG + 1) * RAD * 3), nor = new Float32Array(pos.length), idx = [];
  for (let k = 0; k < n; k++) for (let i = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) { const o = k * (SEG + 1) * RAD, a = o + i * RAD + j, b = o + i * RAD + ((j + 1) % RAD); idx.push(a, b, a + RAD, b, b + RAD, a + RAD); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3b1409, roughness: 0.5, side: THREE.DoubleSide })); m.frustumCulled = false; m.castShadow = true; parent.add(m);
  const a = V(), b = V(), d = V(), s = V(), u = V(), c = V();
  return () => {
    pairs.forEach(([A, B, sag, r], k) => {
      parent.worldToLocal(A.getWorldPosition(a)); parent.worldToLocal(B.getWorldPosition(b)); d.subVectors(b, a).normalize(); s.set(-d.z, 0, d.x).normalize(); u.crossVectors(s, d);
      for (let i = 0; i <= SEG; i++) { const t = i / SEG; c.lerpVectors(a, b, t); c.y -= Math.sin(t * Math.PI) * sag; for (let j = 0; j < RAD; j++) { const q = (j / RAD) * 6.2832, o = (k * (SEG + 1) * RAD + i * RAD + j) * 3, x = Math.cos(q), y = Math.sin(q); nor[o] = s.x * x + u.x * y; nor[o + 1] = s.y * x + u.y * y; nor[o + 2] = s.z * x + u.z * y; pos[o] = c.x + nor[o] * r; pos[o + 1] = c.y + nor[o + 1] * r; pos[o + 2] = c.z + nor[o + 2] * r; } }
    });
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  };
}
