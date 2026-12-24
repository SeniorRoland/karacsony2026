import * as THREE from 'three';
import { meshSDF, cap, ell, strap, addFur } from './sdf.js';
import { tube, Bucket, mat, noise2 } from './util.js';

// Csontok: [név, szülő, nyugalmi hely]. A modell +Z felé néz, a paták y=0-n állnak.
const S = 1, BONES = [
  ['body', -1, [0, 1, 0]], ['neck', 0, [0, 1.1, 0.55]], ['head', 1, [0, 1.46, 0.98]],
  ...[1, -1].flatMap((s, i) => { const b = 3 + i * 6; return [
    ['fu', 0, [s * 0.13, 0.9, 0.46]], ['fl', b, [s * 0.12, 0.52, 0.5]], ['fh', b + 1, [s * 0.12, 0.13, 0.46]],
    ['ht', 0, [s * 0.13, 0.95, -0.45]], ['hs', b + 3, [s * 0.14, 0.6, -0.36]], ['hc', b + 4, [s * 0.13, 0.42, -0.62]]]; }),
];
const BODY = [0.17, 0.095, 0.052], DARK = [0.085, 0.045, 0.027], PALE = [0.52, 0.45, 0.37], WHITE = [0.72, 0.68, 0.61], HOOF = [0.02, 0.017, 0.015];

function prims() {
  const p = [
    ell([0, 0.98, 0.42], [0.225, 0.29, 0.33], { col: BODY, k: 0.14 }), ell([0, 0.99, 0.0], [0.245, 0.265, 0.5], { col: BODY, k: 0.14 }),
    ell([0, 0.87, 0.02], [0.18, 0.18, 0.42], { col: PALE, k: 0.1 }), ell([0, 1.03, -0.43], [0.215, 0.245, 0.3], { col: BODY, k: 0.14 }),
    cap([0, 1.17, 0.36], [0, 1.13, 0.0], 0.11, 0.1, { col: DARK, k: 0.12 }),
    ell([0, 1.02, -0.66], [0.13, 0.15, 0.09], { col: WHITE, k: 0.06, fur: 1.3 }),
    cap([0, 1.12, -0.7], [0, 1.0, -0.82], 0.05, 0.025, { col: WHITE, k: 0.04, fur: 1.6 }),
    cap([0, 1.1, 0.56], [0, 1.42, 0.92], 0.165, 0.098, { col: [0.36, 0.28, 0.21], bone: 1, k: 0.12, fur: 1.4 }),
    cap([0, 0.95, 0.68], [0, 1.27, 0.94], 0.12, 0.07, { col: WHITE, bone: 1, k: 0.09, fur: 2.6 }),
    ell([0, 1.5, 1.02], [0.088, 0.1, 0.13], { col: BODY, bone: 2, k: 0.07, fur: 0.5 }),
    cap([0, 1.46, 1.08], [0, 1.365, 1.33], 0.078, 0.05, { col: DARK, bone: 2, k: 0.06, fur: 0.35 }),
    ell([0, 1.355, 1.345], [0.056, 0.048, 0.05], { col: [0.3, 0.25, 0.22], bone: 2, k: 0.03, fur: 0.15 }),
    cap([0, 1.39, 1.06], [0, 1.325, 1.28], 0.05, 0.03, { col: PALE, bone: 2, k: 0.04, fur: 0.4 }),
  ];
  for (const s of [1, -1]) {
    const b = s > 0 ? 3 : 9;
    p.push(
      cap([s * 0.075, 1.54, 0.95], [s * 0.2, 1.58, 0.89], 0.036, 0.03, { col: BODY, bone: 2, k: 0.03, fur: 0.7 }), cap([s * 0.2, 1.58, 0.89], [s * 0.26, 1.585, 0.87], 0.03, 0.008, { col: DARK, bone: 2, k: 0.02, fur: 0.6 }),
      ell([s * 0.066, 1.525, 1.075], [0.025, 0.02, 0.04], { col: DARK, bone: 2, k: 0.03, fur: 0.1 }),
      cap([s * 0.13, 0.92, 0.46], [s * 0.12, 0.53, 0.5], 0.115, 0.05, { col: BODY, bone: b, k: 0.09, fur: 0.8 }),
      cap([s * 0.12, 0.52, 0.5], [s * 0.12, 0.16, 0.46], 0.044, 0.03, { col: DARK, bone: b + 1, k: 0.035, fur: 0.35 }),
      cap([s * 0.12, 0.14, 0.46], [s * 0.12, 0.09, 0.475], 0.037, 0.037, { col: WHITE, bone: b + 2, k: 0.03, fur: 0.7 }),
      cap([s * 0.12, 0.07, 0.48], [s * 0.12, 0.028, 0.51], 0.036, 0.046, { col: HOOF, bone: b + 2, k: 0.015, fur: 0, blend: 0.006 }),
      ell([s * 0.13, 0.85, -0.42], [0.12, 0.24, 0.17], { col: BODY, bone: b + 3, k: 0.1, fur: 0.9 }),
      cap([s * 0.13, 0.9, -0.43], [s * 0.14, 0.6, -0.36], 0.13, 0.075, { col: BODY, bone: b + 3, k: 0.09, fur: 0.8 }),
      cap([s * 0.14, 0.6, -0.36], [s * 0.13, 0.44, -0.61], 0.072, 0.04, { col: BODY, bone: b + 4, k: 0.05, fur: 0.45 }),
      cap([s * 0.13, 0.43, -0.62], [s * 0.13, 0.15, -0.555], 0.042, 0.03, { col: DARK, bone: b + 5, k: 0.03, fur: 0.35 }),
      cap([s * 0.13, 0.14, -0.555], [s * 0.13, 0.09, -0.54], 0.037, 0.037, { col: WHITE, bone: b + 5, k: 0.03, fur: 0.7 }),
      cap([s * 0.13, 0.07, -0.535], [s * 0.13, 0.028, -0.505], 0.036, 0.046, { col: HOOF, bone: b + 5, k: 0.015, fur: 0, blend: 0.006 }),
    );
  }
  return p;
}

let geo;
const GOLD = new THREE.MeshStandardMaterial({ color: 0xffb545, metalness: 1, roughness: 0.24 });
const LEATHER = new THREE.MeshStandardMaterial({ color: 0x8c0d0b, roughness: 0.42, side: THREE.DoubleSide });

function antlers() {
  const b = new Bucket(), v = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const s of [1, -1]) {
    const t = (pts, r0, r1, n = 18) => b.add(tube(pts.map((p) => v(p[0] * s, p[1], p[2])), (u) => (r0 + (r1 - r0) * Math.pow(u, 0.8)) * (1 + 0.12 * Math.sin(u * 40)), n, 7));
    t([[0.045, 1.57, 1.0], [0.12, 1.72, 0.92], [0.25, 1.92, 0.8], [0.35, 2.14, 0.78], [0.33, 2.36, 0.9], [0.24, 2.5, 1.04]], 0.026, 0.008, 30);
    t([[0.06, 1.61, 0.99], [0.08, 1.68, 1.1], [0.08, 1.72, 1.24], [0.06, 1.8, 1.32]], 0.017, 0.005);
    t([[0.08, 1.69, 1.13], [0.13, 1.76, 1.2], [0.15, 1.84, 1.25]], 0.011, 0.004, 8);
    t([[0.17, 1.8, 0.87], [0.23, 1.88, 1.0], [0.24, 1.99, 1.11]], 0.018, 0.005); t([[0.215, 1.87, 0.96], [0.29, 1.93, 1.04]], 0.011, 0.004, 6);
    t([[0.33, 2.06, 0.78], [0.41, 2.14, 0.66], [0.43, 2.24, 0.61]], 0.015, 0.004, 10);
    t([[0.355, 2.2, 0.79], [0.46, 2.32, 0.8], [0.49, 2.44, 0.86]], 0.015, 0.004, 10); t([[0.335, 2.34, 0.89], [0.4, 2.47, 0.93], [0.4, 2.57, 1.0]], 0.012, 0.004, 10);
  }
  return b.geometry().translate(...BONES[2][2].map((q) => -q));
}

export function createReindeer({ rudolf = false } = {}) {
  geo ??= meshSDF(prims(), 0.022, { bones: BONES.length, detail: (x, y, z) => (noise2(x * 9 + z * 7, y * 9) - 0.5) * 0.008 });
  const root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
  const bones = BONES.map(([name]) => { const b = new THREE.Bone(); b.name = name; return b; });
  BONES.forEach(([, parent, p], i) => {
    const o = parent < 0 ? [0, 0, 0] : BONES[parent][2]; bones[i].position.set(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
    (parent < 0 ? rig : bones[parent]).add(bones[i]);
  });
  const tint = rudolf ? 0xffffff : 0xd8ccc4;
  const skin = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, color: tint, roughness: 0.88 }));
  rig.add(skin); rig.updateMatrixWorld(true); skin.bind(new THREE.Skeleton(bones)); skin.castShadow = skin.receiveShadow = true; skin.frustumCulled = false;
  addFur(skin, { length: 0.026, layers: 5, freq: 92, comb: [0, -0.5, -1] });

  const on = (i, mesh, x = 0, y = 0, z = 0) => { mesh.position.set(x - BONES[i][2][0], y - BONES[i][2][1], z - BONES[i][2][2]); mesh.castShadow = true; bones[i].add(mesh); return mesh; };
  const ant = new THREE.Mesh(antlers(), new THREE.MeshStandardMaterial({ color: 0x9c8468, roughness: 0.62 })); ant.castShadow = true; bones[2].add(ant);
  const eye = new THREE.MeshPhysicalMaterial({ color: 0x0a0503, roughness: 0.06, clearcoat: 1 });
  for (const s of [1, -1]) {
    on(2, new THREE.Mesh(new THREE.SphereGeometry(0.0215, 16, 12), eye), s * 0.074, 1.513, 1.085);
    on(2, new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), eye), s * 0.024, 1.375, 1.393);
  }
  // Orr
  const nose = on(2, new THREE.Mesh(new THREE.SphereGeometry(rudolf ? 0.056 : 0.033, 24, 16), rudolf
    ? new THREE.MeshPhysicalMaterial({ color: 0x3a0202, emissive: 0xff0a04, emissiveIntensity: 1.6, roughness: 0.25, clearcoat: 1 }) : new THREE.MeshPhysicalMaterial({ color: 0x0c0908, roughness: 0.3, clearcoat: 0.6 })), 0, 1.372, rudolf ? 1.405 : 1.388);
  if (!rudolf) nose.scale.set(1.15, 0.8, 0.7);
  let noseLight, halo;
  if (rudolf) {
    noseLight = new THREE.PointLight(0xff2a14, 2.4, 9, 1.8); noseLight.position.set(0, 0.06, 0.32); nose.add(noseLight);
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    q.addColorStop(0, 'rgba(255,30,14,.5)'); q.addColorStop(0.2, 'rgba(255,35,18,.38)'); q.addColorStop(0.5, 'rgba(255,20,10,.1)'); q.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
    halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); halo.scale.setScalar(2.3); nose.add(halo);
  }
  // Hám: a test felszínére simuló hevederek, csengőkkel
  const f = geo.userData.field, bellG = new THREE.SphereGeometry(0.028, 12, 10);
  const band = (i, c, u, v, w, bells, o) => {
    const g = strap(f, c, u, v, w, { gap: 0.02, thick: 0.014, ...o }), m = on(i, new THREE.Mesh(g, LEATHER)); m.receiveShadow = true;
    const path = g.userData.path; if (bells) for (let q = 0; q < path.length - 1; q += bells) { const b = new THREE.Mesh(bellG, GOLD); b.position.copy(path[q]).add(new THREE.Vector3().subVectors(path[q], new THREE.Vector3(...c)).normalize().multiplyScalar(0.016)); m.add(b); }
    for (const e of [-1, 1]) m.add(new THREE.Mesh(tube(path.map((p, k) => { const q = path[(k + 1) % path.length], ax = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize(); return p.clone().addScaledVector(ax, (e * w) / 2); }), 0.005, 64, 5), GOLD));
    return path;
  };
  band(0, [0, 1.0, 0.2], [0, 1, 0], [1, 0, 0], 0.07, 4);
  band(0, [0, 1.06, 0.44], [0, 0.88, -0.36], [1, 0, 0], 0.075, 4);
  band(0, [0, 1.0, -0.22], [0, 1, 0], [1, 0, 0], 0.05, 0);
  band(2, [0, 1.41, 1.2], [0, 0.93, 0.36], [1, 0, 0], 0.022, 0, { start: 0.25, seg: 32 });
  // Piros takaró a háton
  const cloth = []; for (let q = 0; q <= 1; q += 0.5) cloth.push(q);
  const blanket = strap(f, [0, 1.0, -0.01], [1, -0.25, 0], [0, 1, 0], 0.4, { gap: 0.026, thick: 0.012, from: 0.0, to: Math.PI + 0.5, seg: 48 });
  on(0, new THREE.Mesh(blanket, new THREE.MeshStandardMaterial({ color: 0x9c0f10, roughness: 0.9, side: THREE.DoubleSide })));
  for (const e of [-1, 1]) on(0, new THREE.Mesh(tube(blanket.userData.path.map((p) => p.clone().add(new THREE.Vector3(0, 0, e * 0.2))), 0.012, 60, 6), GOLD));

  const mark = (i, x, y, z) => { const o = new THREE.Object3D(); on(i, o, x, y, z); return o; };
  const anchors = { rein: [mark(2, 0.075, 1.4, 1.2), mark(2, -0.075, 1.4, 1.2)], ring: [mark(0, 0.16, 1.24, 0.2), mark(0, -0.16, 1.24, 0.2)], trace: [mark(0, 0.27, 0.98, 0.2), mark(0, -0.27, 0.98, 0.2)] };

  const P = rudolf ? 0 : 1.1, look = { y: 0 };
  return {
    root, anchors, nose, look,
    update(t, effort, climb) {
      const w = t * (7 + effort * 3.5) + P, sin = Math.sin, bob = sin(w);
      rig.position.y = 0.07 * sin(w + 0.6); rig.rotation.x = 0.07 * sin(w + 2.0) - climb * 0.08;
      const leg = (b, ph, hind) => {
        const s = sin(w + ph), lift = Math.max(0, Math.cos(w + ph));
        if (!hind) { bones[b].rotation.x = -0.25 - s * 0.62; bones[b + 1].rotation.x = 0.25 + lift * 1.25; bones[b + 2].rotation.x = 0.2 + lift * 0.7; }
        else { bones[b].rotation.x = 0.12 - s * 0.55; bones[b + 1].rotation.x = 0.05 + lift * 0.65; bones[b + 2].rotation.x = 0.1 - lift * 0.75; }
      };
      leg(3, 0, false); leg(9, 0.75, false); leg(6, 2.5, true); leg(12, 3.1, true);
      bones[1].rotation.x = 0.16 + 0.07 * sin(w + 1.2); bones[2].rotation.x = -0.1 - 0.06 * sin(w + 0.7);
      bones[1].rotation.y = look.y * 0.5; bones[2].rotation.y = look.y * 0.6 + 0.04 * sin(t * 0.9 + P);
      if (rudolf) { const k = 0.85 + 0.15 * sin(t * 3.1); nose.material.emissiveIntensity = 1.6 * k; noseLight.intensity = 2.4 * k; halo.material.opacity = 0.85 * k; }
      return bob;
    },
  };
}
