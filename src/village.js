import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, clamp, lerp, smooth, noise2, fbm, tube, Bucket, mat, canvasTexture, sectors } from './util.js';

const L = 280; // a fényfolt- és úttérkép fél szélessége méterben
export const GOLD = new THREE.Color(1.0, 0.62, 0.22);

/* ---------- Domborzat és utak ---------- */
const POND = { x: -78, z: 62, r: 30 };
export function groundHeight(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  let h = (fbm(x * 0.012 + 40, z * 0.012 + 40, 3) - 0.45) * 9 * smooth(20, 160, r);
  h += (fbm(x * 0.06, z * 0.06, 2) - 0.4) * 0.8 * smooth(40, 160, r);
  const hill = smooth(170, 620, r);
  h += hill * (22 + 75 * fbm(x * 0.0042 + 3, z * 0.0042 + 9, 4));
  const mt = smooth(560, 2100, r), ridge = 1 - Math.abs(2 * fbm(x * 0.0016 + 11, z * 0.0016 + 5, 5) - 0.95);
  h += mt * (90 + 430 * ridge * ridge + 90 * Math.sin(a * 3 + 1));
  const pd = Math.hypot(x - POND.x, (z - POND.z) * 1.35);
  return lerp(-1.6, h, smooth(POND.r, POND.r + 16, pd));
}

const catmull = (pts, n = 14) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], 0, p[1]))).getPoints(pts.length * n);
const ROADS = [
  { w: 7, p: catmull([[-275, -70], [-190, -48], [-110, -22], [-40, -6], [0, 0], [55, 10], [120, 2], [190, 34], [275, 60]]) },
  { w: 6, p: catmull([[-38, -215], [-22, -140], [-12, -70], [0, 0], [6, 62], [-8, 120], [14, 215]]) },
  { w: 4.6, p: catmull([[-110, -22], [-96, -78], [-50, -108], [-20, -118], [46, -100], [92, -62], [120, 2]]) },
  { w: 4.6, p: catmull([[120, 2], [118, 62], [72, 100], [0, 108], [-46, 116]]) },
  { w: 4.2, p: catmull([[-110, -22], [-128, 24], [-124, 78], [-84, 112], [-46, 116]]) },
  { w: 4.2, p: catmull([[92, -62], [140, -92], [168, -140]]) },
  { w: 4.2, p: catmull([[55, 10], [50, -34], [46, -100]]) },
];
function roadDist(x, z) {
  let best = 1e9;
  for (const r of ROADS) for (let i = 1; i < r.p.length; i++) {
    const a = r.p[i - 1], b = r.p[i], dx = b.x - a.x, dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t) - r.w / 2);
  }
  return best;
}

/* ---------- Textúrák ---------- */
const speck = (g, w, h, n, f) => { const r = rng(n); for (let i = 0; i < n; i++) f(g, r() * w, r() * h, r); };
const texPlaster = () => canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#ddd'; g.fillRect(0, 0, w, h);
  speck(g, w, h, 5000, (g, x, y, r) => { g.fillStyle = `rgba(${r() < 0.5 ? '90,85,80' : '255,255,255'},${r() * 0.13})`; g.beginPath(); g.arc(x, y, r() * 5, 0, 7); g.fill(); });
});
const texWood = () => canvasTexture(512, 512, (g, w, h) => {
  const r = rng(3);
  for (let i = 0; i < 16; i++) {
    const y = i * 32, l = 150 + r() * 70; g.fillStyle = `rgb(${l},${l * 0.93},${l * 0.86})`; g.fillRect(0, y, w, 32);
    for (let k = 0; k < 26; k++) { g.strokeStyle = `rgba(40,25,15,${r() * 0.28})`; g.beginPath(); const yy = y + r() * 30; g.moveTo(0, yy); g.bezierCurveTo(170, yy + r() * 6 - 3, 340, yy + r() * 6 - 3, w, yy); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(0, y, w, 3); g.fillRect(r() * w, y, 2, 32);
  }
});
const texBrick = () => canvasTexture(512, 512, (g, w, h) => {
  const r = rng(8); g.fillStyle = '#8f8a84'; g.fillRect(0, 0, w, h);
  for (let j = 0; j < 32; j++) for (let i = -1; i < 9; i++) { const l = 130 + r() * 90; g.fillStyle = `rgb(${l},${l * 0.8},${l * 0.72})`; g.fillRect(i * 64 + (j % 2) * 32 + 2, j * 16 + 2, 60, 12); }
});
// Ablak-atlasz: 4 változat (függöny, gyertyaív, karácsonyfa, sötét)
const texWindows = () => canvasTexture(1024, 256, (g) => {
  for (let i = 0; i < 4; i++) {
    g.save(); g.beginPath(); g.rect(i * 256, 0, 256, 256); g.clip(); g.translate(i * 256, 0);
    const dark = i === 3, q = g.createRadialGradient(128, 90, 10, 128, 130, 190);
    if (dark) { q.addColorStop(0, '#1a2233'); q.addColorStop(1, '#0c1019'); }
    else { q.addColorStop(0, '#fff0c0'); q.addColorStop(0.45, '#ffc168'); q.addColorStop(1, '#b85f1c'); }
    g.fillStyle = q; g.fillRect(0, 0, 256, 256);
    if (!dark) {
      g.fillStyle = 'rgba(90,40,14,.45)'; g.fillRect(20, 180, 70, 80); g.fillRect(180, 150, 50, 110);
      if (i !== 1) for (const s of [0, 1]) for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(255,${215 - k * 9},150,${0.35 + 0.1 * (k % 2)})`; const x = s ? 256 - k * 9 - 9 : k * 9; g.fillRect(x, 0, 9, 256); }
      if (i === 1) for (let k = 0; k < 7; k++) { const x = 62 + k * 22, y = 205 - Math.sin((k + 1) / 8 * Math.PI) * 70; g.fillStyle = '#5a2b10'; g.fillRect(x - 3, y, 6, 230 - y); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y - 8, 5, 10, 0, 0, 7); g.fill(); }
      if (i === 2) { g.fillStyle = '#20401c'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(128, 60 + k * 32); g.lineTo(80 - k * 6, 130 + k * 32); g.lineTo(176 + k * 6, 130 + k * 32); g.fill(); } const r = rng(4); for (let k = 0; k < 34; k++) { g.fillStyle = ['#fff', '#ffd23a', '#ff4530', '#58b0ff'][k % 4]; const y = 90 + r() * 140; g.beginPath(); g.arc(128 + (r() - 0.5) * (y - 50) * 0.55, y, 4, 0, 7); g.fill(); } }
    }
    g.strokeStyle = dark ? '#2b3038' : '#4a2a14'; g.lineWidth = 12; g.strokeRect(0, 0, 256, 256); g.lineWidth = 9;
    g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 88); g.lineTo(256, 88); g.stroke();
    // zúzmara az üveg alján
    const f = g.createLinearGradient(0, 256, 0, 205); f.addColorStop(0, 'rgba(215,228,250,.55)'); f.addColorStop(1, 'rgba(215,228,250,0)'); g.fillStyle = f; g.fillRect(0, 200, 256, 56);
    g.restore();
  }
}, { repeat: false });
const texBranch = () => {
  const t = canvasTexture(256, 512, (g, w, h) => {
    const r = rng(12); g.clearRect(0, 0, w, h); g.lineCap = 'round';
    const twig = (x, y, a, len, d) => {
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      for (let s = 0; s < len; s += 2.2) for (const e of [-1, 1]) {
        const nx = x + Math.cos(a) * s, ny = y + Math.sin(a) * s, na = a + e * (0.6 + r() * 0.5), nl = 13 + r() * 9, c = 34 + r() * 44;
        g.strokeStyle = `rgb(${c * 0.55},${c},${c * 0.62})`; g.lineWidth = 2.6; g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + Math.cos(na) * nl, ny + Math.sin(na) * nl); g.stroke();
      }
      g.strokeStyle = '#33241a'; g.lineWidth = d ? 2 : 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      if (!d) for (let s = 20; s < len; s += 21) for (const e of [-1, 1]) twig(x, y + Math.sin(a) * s, a + e * (0.85 + r() * 0.2), (len - s) * 0.32 + 14, 1);
    };
    twig(128, 508, -Math.PI / 2, 470, 0);
    g.globalCompositeOperation = 'source-atop'; // hópárnák csak az ágakon
    for (let i = 0; i < 300; i++) { const y = r() * h, x = 128 + (r() - 0.5) * 210 * (0.3 + y / h * 0.8), q = 5 + r() * 15, o = g.createRadialGradient(x, y, 0, x, y, q); o.addColorStop(0, 'rgba(236,243,255,.95)'); o.addColorStop(0.6, 'rgba(225,235,252,.7)'); o.addColorStop(1, 'rgba(220,232,250,0)'); g.fillStyle = o; g.fillRect(x - q, y - q, q * 2, q * 2); }
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#0c1712'; g.fillRect(0, 0, 26, 26);
  }, { repeat: false });
  return t;
};

/* ---------- Közös anyagmódosítás: a lámpák és ablakok fénye a térképről minden felületre rávetül ---------- */
// Csempézhető zajtérkép: RG = hófelszín lejtése, B = foltosság (olcsóbb, mint árnyalóban számolni)
const texNoise = () => {
  const n = 512, F = [[8, 1], [17, 0.42], [41, 0.17], [90, 0.07]], r = rng(31), grids = F.map(([f]) => Float32Array.from({ length: f * f }, r)), H = new Float32Array(n * n);
  F.forEach(([f, a], q) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x / n) * f, v = (y / n) * f, i = Math.floor(u), j = Math.floor(v), s = smooth(0, 1, u - i), t = smooth(0, 1, v - j), g = (a, b) => grids[q][(a % f) + (b % f) * f]; H[y * n + x] += a * lerp(lerp(g(i, j), g(i + 1, j), s), lerp(g(i, j + 1), g(i + 1, j + 1), s), t); } });
  return canvasTexture(n, n, (c) => { const d = c.createImageData(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, h = H[y * n + x], q = (a) => clamp(128 + a * 1100, 0, 255); d.data[o] = q(H[y * n + ((x + 1) % n)] - h); d.data[o + 1] = q(H[((y + 1) % n) * n + x] - h); d.data[o + 2] = clamp((h / 1.66) * 255, 0, 255); d.data[o + 3] = 255; } c.putImageData(d, 0, 0); }, { srgb: false });
};
const shared = { uLight: { value: null }, uMask: { value: null }, uNoise: { value: null }, uTime: { value: 0 } };
function lit(material, { terrain = false, hag = 'hag', fall = 4.5 } = {}) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${hag === 'hag' ? 'attribute float hag;' : ''} varying vec3 vWp; varying float vHag;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        { vec4 q = vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          q = instanceMatrix*q;
        #endif
        vWp = (modelMatrix*q).xyz; vHag = ${hag === 'hag' ? 'hag' : hag}; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uLight, uMask, uNoise; uniform float uTime; varying vec3 vWp; varying float vHag;
        float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float nn(vec2 p){ return smoothstep(.2,.8,texture2D(uNoise, vec2(p.x,-p.y)/8.).b); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec2 luv = vWp.xz/${(2 * L).toFixed(1)}+.5; vec2 e = step(vec2(0.),luv)*step(luv,vec2(1.));
          vec3 li = texture2D(uLight, vec2(luv.x,1.-luv.y)).rgb*e.x*e.y;
          totalEmissiveRadiance += diffuseColor.rgb*li*li*2.6*exp(-max(vHag,0.)/${fall.toFixed(1)}); }`);
    if (terrain) s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 muv = vWp.xz/${(2 * L).toFixed(1)}+.5; vec3 mk = texture2D(uMask, vec2(muv.x,1.-muv.y)).rgb;
        if (muv.x<0.||muv.y<0.||muv.x>1.||muv.y>1.) mk = vec3(0.,1.,0.);
        float cd = distance(vWp, cameraPosition);
        float grit = nn(vWp.xz*2.3);
        diffuseColor.rgb = mix(vec3(.80,.86,.95), vec3(.93,.95,.98), nn(vWp.xz*.05));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.30,.31,.35), vec3(.62,.66,.73), grit), mk.r*.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10,.17,.25)*(.8+.5*nn(vWp.xz*.4)), mk.b);
        diffuseColor.rgb *= mk.g;
        // távoli lejtőkön sötét erdőfoltok és sziklák
        float far = smoothstep(420.,900.,length(vWp.xz));
        float woods = smoothstep(.36,.62, nn(vWp.xz*.021)*.55+nn(vWp.xz*.13)*.45) * smoothstep(330.,190.,vWp.y) * far;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09,.13,.16)+.12*nn(vWp.xz*.25), woods*.82);`)
      .replace('#include <normal_fragment_maps>', `
        { vec2 g = (texture2D(uNoise, vWp.xz*vec2(1.,-1.)/34.).rg-.502)*vec2(1.,-1.) + (texture2D(uNoise, vWp.xz*vec2(1.,-1.)/7.).rg-.502)*vec2(1.,-1.)*.45;
          normal = normalize(normal - (viewMatrix*vec4(g.x,0.,-g.y,0.)).xyz*1.5*exp(-cd*.004)*(1.-mk.b)); }`)
      .replace('#include <opaque_fragment>', `
        { vec2 g = floor(vWp.xz*9.); float r = hh(g); vec3 V = normalize(cameraPosition-vWp);
          float s = pow(max(0., sin(r*600.+dot(V,vec3(31.,17.,23.))*3.)),50.)*step(.965,r);
          vec3 rd = reflect(-V, vec3(0.,1.,0.)); outgoingLight += eveningSky(rd)*mk.b*(.25+.75*pow(1.-max(V.y,0.),3.));
          outgoingLight += vec3(.7,.8,1.)*s*exp(-cd*.022)*(1.-mk.r)*.8; }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `lit${terrain}${hag}${fall}`;
  return material;
}

/* ---------- Építőelemek ---------- */
const BOX = new THREE.BoxGeometry(1, 1, 1);
const PLANE = new THREE.PlaneGeometry(1, 1);
const CONE = new THREE.ConeGeometry(1, 1, 4, 1, true);
const BLOB = new THREE.SphereGeometry(1, 7, 4);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8);

const wallBox = (w, h, d, uvScale = 0.4) => {
  const g = new THREE.BoxGeometry(w, h, d), n = g.attributes.normal, p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) u.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i)) * uvScale, p.getY(i) * uvScale);
  return g;
};
/** Vastag, legömbölyített szélű hótakaró nyeregtetőre (gerinc az X tengely mentén). */
function snowRoof(w, halfD, rise, thick, seed, cut = 1) {
  const nu = 14, nv = 16, pos = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const a = (i / nu) * 2 - 1, b = (j / nv) * 2 - 1;
    const sa = Math.sin((a * Math.PI) / 2), sb = Math.sign(b) * Math.pow(Math.abs(b), 0.8); // sűrűbb háló a széleken
    const x = (sa * w) / 2, z = sb * halfD, soft = Math.sqrt(z * z + 0.06) ;
    const edge = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(sa), 14)), 0.45) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(sb), 9)), 0.45);
    const lump = 0.75 + 0.55 * noise2(x * 0.8 + seed, z * 0.8 + seed * 2);
    pos.push(x, rise * (1 - (soft / halfD) * cut) + thick * edge * lump - 0.02, z);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function gable(w, rise, uvScale = 0.4) {
  const g = new THREE.BufferGeometry(), h = w / 2;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-h, 0, 0, h, 0, 0, 0, rise, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([-h * uvScale, 0, h * uvScale, 0, 0, rise * uvScale], 2));
  return g;
}

export async function createVillage(scene, stage) {
  await stage(8, 'Felépülnek a házak…');
  const R = rng(2412), group = new THREE.Group(); scene.add(group);
  const B = { plaster: new Bucket(), wood: new Bucket(), brick: new Bucket(), trim: new Bucket(), snow: new Bucket(), window: new Bucket(), ice: new Bucket() };
  const lights = [], ao = [], paths = [], bulbs = [], chimneys = [], houses = [], blocked = [];
  const light = (x, z, r, c, a = 1) => lights.push({ x, z, r, c, a });

  const addWindow = (M, x, y, z, ry, w, h, type, baseY, warm = 1) => {
    const T = M.clone().multiply(mat(x, y, z, 0, ry, 0));
    const g = PLANE.clone(), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, (u.getX(i) + type) / 4);
    const k = type === 3 ? 0.25 : warm;
    B.window.add(g, T.clone().multiply(mat(0, 0, 0.05, 0, 0, 0, w, h, 1)), [k, k * (0.9 + R() * 0.12), k * (0.8 + R() * 0.3)], baseY);
    const fr = [0.62, 0.55, 0.48];
    B.trim.add(BOX, T.clone().multiply(mat(0, 0.03, 0, 0, 0, 0, w + 0.24, h + 0.22, 0.08)), fr, baseY);
    B.trim.add(BOX, T.clone().multiply(mat(0, -h / 2 - 0.06, 0.1, 0, 0, 0, w + 0.34, 0.1, 0.3)), fr, baseY);
    B.snow.add(BLOB, T.clone().multiply(mat(0, -h / 2, 0.12, 0, 0, 0, w / 2 + 0.16, 0.12, 0.15)), [1, 1, 1], baseY);
  };
  const strand = (a, b, n, sag, colors) => {
    for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag; bulbs.push({ p, c: colors[i % colors.length], s: 1 }); }
  };
  const WARM = [[1, 0.62, 0.24]], MIX = [[1, 0.12, 0.07], [0.1, 0.9, 0.2], [0.15, 0.4, 1], [1, 0.65, 0.12]];

  /* ---- Házak ---- */
  const TINTS = [[0.93, 0.86, 0.72], [0.85, 0.62, 0.45], [0.72, 0.8, 0.82], [0.9, 0.78, 0.5], [0.95, 0.93, 0.88], [0.75, 0.42, 0.34]];
  const WOODS = [[0.42, 0.25, 0.15], [0.5, 0.13, 0.09], [0.32, 0.22, 0.17], [0.25, 0.33, 0.32]];
  function house(x, z, ry) {
    const w = 8 + R() * 4.5, d = 6.6 + R() * 2, two = R() < 0.45, hw = two ? 5 : 3, over = 0.65, rise = (d / 2 + over) * (0.85 + R() * 0.3);
    let base = 1e9, top = -1e9;
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const h = groundHeight(x + a * w / 2, z + b * d / 2); base = Math.min(base, h); top = Math.max(top, h); }
    const y0 = top + 0.15, M = mat(x, y0, z, 0, ry, 0), style = Math.floor(R() * 4), tint = TINTS[Math.floor(R() * TINTS.length)], wt = WOODS[Math.floor(R() * WOODS.length)];
    const wall = style === 1 ? B.wood : style === 3 ? B.brick : B.plaster, wc = style === 1 ? wt : style === 3 ? [0.75, 0.42, 0.34] : tint;
    const put = (b, g, m, c) => b.add(g, M.clone().multiply(m), c, y0);
    const found = top - base + 1;
    put(B.brick, wallBox(w + 0.2, found, d + 0.2), mat(0, -found / 2 + 0.3, 0), [0.5, 0.5, 0.52]);
    put(wall, wallBox(w, hw, d), mat(0, hw / 2, 0), wc);
    const slope = rise / (d / 2 + over), gr = slope * d / 2;
    const gb = R() < 0.5 ? [B.wood, wt] : [wall, wc];
    put(gb[0], gable(d, gr), mat(w / 2, hw, 0, 0, Math.PI / 2), gb[1]);
    put(gb[0], gable(d, gr), mat(-w / 2, hw, 0, 0, -Math.PI / 2), gb[1]);
    if (style === 2) { // favázas ház
      const bc = [0.2, 0.12, 0.08], beam = (px, py, pz, ry2, len, rot) => put(B.trim, BOX, mat(px, py, pz, 0, ry2, rot, 0.18, len, 0.08), bc);
      for (const s of [1, -1]) {
        for (let i = 0; i <= 5; i++) beam(-w / 2 + (w * i) / 5, hw / 2, s * d / 2, 0, hw, 0);
        beam(0, hw - 0.1, s * d / 2, 0, w, Math.PI / 2); beam(0, two ? 2.6 : 0.15, s * d / 2, 0, w, Math.PI / 2);
        for (let i = 0; i <= 3; i++) beam(s * w / 2, hw / 2, -d / 2 + (d * i) / 3, Math.PI / 2, hw, 0);
        beam(s * w / 2, hw, 0, Math.PI / 2, d, Math.PI / 2); beam(s * w / 2, hw + gr / 2, 0, Math.PI / 2, gr, 0);
      }
    }
    // Tető: deszkaél, hótakaró, jégcsapok
    const len = Math.hypot(d / 2 + over, rise), ang = Math.atan2(rise, d / 2 + over);
    for (const s of [1, -1]) put(B.trim, BOX, mat(0, hw + gr - rise / 2 + 0.02, s * (d / 4 + over / 2), s * ang, 0, 0, w + over * 2, 0.16, len), [0.24, 0.16, 0.12]);
    put(B.snow, snowRoof(w + over * 2 + 0.16, d / 2 + over + 0.12, rise, 0.42 + R() * 0.25, R() * 50), mat(0, hw + gr - rise + 0.1, 0), [1, 1, 1]);
    const eave = hw + gr - rise;
    for (const s of [1, -1]) for (let i = 0; i < 16; i++) { const l = 0.15 + R() * R() * 0.8; put(B.ice, CONE, mat((R() - 0.5) * (w + 1), eave - l / 2 + 0.05, s * (d / 2 + over + 0.03), Math.PI, 0, 0, 0.045, l, 0.045), [1, 1, 1]); }
    // Ajtó, lépcső, ajtókoszorú, tornác
    const dx = (R() - 0.5) * w * 0.35;
    put(B.trim, BOX, mat(dx, 1.05, d / 2 + 0.03, 0, 0, 0, 1.3, 2.25, 0.12), [0.75, 0.7, 0.62]);
    put(B.trim, BOX, mat(dx, 1.0, d / 2 + 0.07, 0, 0, 0, 1.0, 2.0, 0.12), [[0.42, 0.06, 0.05], [0.08, 0.22, 0.14], [0.3, 0.16, 0.08]][Math.floor(R() * 3)]);
    put(B.trim, new THREE.TorusGeometry(0.24, 0.075, 6, 14), mat(dx, 1.4, d / 2 + 0.16), [0.06, 0.2, 0.07]);
    put(B.snow, BOX, mat(dx, -0.02, d / 2 + 0.55, 0, 0, 0, 1.9, 0.26, 1.1), [0.9, 0.92, 0.97]);
    put(B.trim, BOX, mat(dx, 2.5, d / 2 + 0.55, 0.32, 0, 0, 2.1, 0.09, 1.3), [0.3, 0.2, 0.14]);
    put(B.snow, BLOB, mat(dx, 2.56, d / 2 + 0.55, 0.32, 0, 0, 1.08, 0.24, 0.68), [1, 1, 1]);
    const wp = (lx, lz) => new THREE.Vector3(lx, 0, lz).applyMatrix4(M);
    bulbs.push({ p: new THREE.Vector3(dx + 0.85, 2.05, d / 2 + 0.25).applyMatrix4(M), c: [1, 0.66, 0.3], s: 1.8 });
    let q = wp(dx, d / 2 + 1.6); light(q.x, q.z, 5, [255, 170, 80], 0.75);
    const home = R() < 0.9;
    const pick = () => (!home || R() < 0.2 ? 3 : Math.floor(R() * 3));
    // Ablakok minden oldalon, az ablakfény kivetül a hóra
    for (let f = 0; f < (two ? 2 : 1); f++) {
      const wy = 1.65 + f * 2.4;
      for (const s of [1, -1]) for (let i = 0, n = Math.floor(w / 2.7); i < n; i++) {
        const wx = -w / 2 + (w * (i + 0.5)) / n; if (s > 0 && f === 0 && Math.abs(wx - dx) < 1.45) continue;
        const t = pick(); addWindow(M, wx, wy, (s * d) / 2, s > 0 ? 0 : Math.PI, 1.15, 1.35, t, y0, 0.75 + R() * 0.5);
        if (t !== 3 && f === 0) { q = wp(wx, s * (d / 2 + 1.7)); light(q.x, q.z, 3.6, [255, 150, 60], 0.62); }
      }
      for (const s of [1, -1]) for (const wz of [-d / 4, d / 4]) {
        const t = pick(); addWindow(M, (s * w) / 2, wy, wz, (s * Math.PI) / 2, 1, 1.3, t, y0, 0.75 + R() * 0.5);
        if (t !== 3 && f === 0) { q = wp(s * (w / 2 + 1.7), wz); light(q.x, q.z, 3.4, [255, 150, 60], 0.55); }
      }
    }
    for (const s of [1, -1]) addWindow(M, (s * w) / 2, hw + gr * 0.35, 0, (s * Math.PI) / 2, 0.95, 1.05, pick(), y0);
    // Kémény
    const cx = (R() < 0.5 ? -1 : 1) * w * 0.27, cz = -d * 0.12, ct = hw + gr + 1.0;
    put(B.brick, wallBox(0.95, 2.6, 0.95), mat(cx, ct - 1.3, cz), [0.62, 0.33, 0.27]);
    put(B.trim, BOX, mat(cx, ct, cz, 0, 0, 0, 1.15, 0.14, 1.15), [0.35, 0.33, 0.33]);
    for (const a of [0, 1, 2, 3]) put(B.snow, BLOB, mat(cx + [0.42, -0.42, 0, 0][a], ct + 0.1, cz + [0, 0, 0.42, -0.42][a], 0, 0, 0, a < 2 ? 0.17 : 0.55, 0.13, a < 2 ? 0.55 : 0.17), [1, 1, 1]);
    const chimney = new THREE.Vector3(cx, ct + 0.2, cz).applyMatrix4(M);
    if (home) chimneys.push(chimney);
    if (home && R() < 0.62) {
      const cs = R() < 0.6 ? WARM : MIX, e = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(M), X = w / 2 + over;
      strand(e(-X, eave, d / 2 + over + 0.1), e(X, eave, d / 2 + over + 0.1), Math.round(w * 2.2), 0, cs);
      for (const s of [1, -1]) { strand(e(s * (X + 0.08), eave, d / 2 + over), e(s * (X + 0.08), eave + rise, 0), 12, 0, cs); strand(e(s * (X + 0.08), eave + rise, 0), e(s * (X + 0.08), eave, -d / 2 - over), 12, 0, cs); }
      q = wp(0, d / 2 + 1.5); light(q.x, q.z, 7, cs === WARM ? [255, 150, 60] : [255, 110, 90], 0.35);
    }
    ao.push({ x, z, w: w + 1.6, d: d + 1.6, ry });
    houses.push({ x, z, y: y0, chimney, top: y0 + hw + gr });
    return wp(dx, d / 2 + 1);
  }

  const free = (x, z, r) => blocked.every((b) => Math.hypot(x - b.x, z - b.z) > r + b.r);
  blocked.push({ x: 0, z: 0, r: 25 }, { x: -34, z: 32, r: 17 }, { x: POND.x, z: POND.z, r: POND.r + 5 });
  for (const road of ROADS) {
    let acc = 6;
    for (let i = 1; i < road.p.length; i++) {
      const a = road.p[i - 1], b = road.p[i], seg = a.distanceTo(b); acc += seg;
      if (acc < 8) continue; acc = 0;
      const tx = (b.x - a.x) / seg, tz = (b.z - a.z) / seg;
      for (const s of [1, -1]) {
        const off = road.w / 2 + 8.5 + R() * 5, x = b.x - tz * s * off, z = b.z + tx * s * off;
        if (Math.hypot(x, z) > 205 || R() < 0.12 || roadDist(x, z) < 6 || !free(x, z, 8)) continue;
        blocked.push({ x, z, r: 8 });
        const ry = Math.atan2(b.x - x, b.z - z) + (R() - 0.5) * 0.16;
        paths.push([house(x, z, ry), b.clone()]);
      }
    }
  }

  await stage(20, 'Kinyit a karácsonyi vásár…');
  /* ---- Templom ---- */
  {
    const x = -34, z = 32, y0 = groundHeight(x, z) + 0.2, ry = Math.atan2(-x, -z) , M = mat(x, y0, z, 0, ry, 0);
    const put = (b, g, m, c) => b.add(g, M.clone().multiply(m), c, y0), st = [0.95, 0.88, 0.76];
    put(B.brick, wallBox(11, 3, 24), mat(0, -1.2, -3), [0.5, 0.5, 0.52]);
    put(B.plaster, wallBox(10, 8, 18), mat(0, 4, -5), st);
    for (const s of [1, -1]) put(B.plaster, gable(10, 6), mat(0, 8, -5 + s * 9, 0, s > 0 ? 0 : Math.PI), st);
    const rise = 6.7, hd = 5.6, sl = Math.hypot(rise, hd), an = Math.atan2(rise, hd);
    for (const s of [1, -1]) put(B.trim, BOX, mat(s * hd / 2, 8 + 6 - rise / 2, -5, 0, 0, -s * an, sl, 0.2, 19), [0.22, 0.15, 0.12]);
    put(B.snow, snowRoof(19.3, hd + 0.1, rise, 0.55, 3), mat(0, 14 - rise + 0.12, -5, 0, Math.PI / 2), [1, 1, 1]);
    put(B.plaster, wallBox(5.4, 20, 5.4), mat(0, 10, 5.5), st);
    for (const h of [8.5, 14, 20]) put(B.trim, BOX, mat(0, h, 5.5, 0, 0, 0, 5.9, 0.35, 5.9), [0.8, 0.74, 0.64]);
    const spire = new THREE.CylinderGeometry(0.08, 4.1, 12, 8, 6).toNonIndexed(); spire.computeVertexNormals();
    put(B.trim, spire, mat(0, 26.1, 5.5, 0, Math.PI / 8), [0.13, 0.24, 0.24]);
    const sn = new THREE.CylinderGeometry(0.1, 4.2, 12, 8, 24, true), p = sn.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = noise2(p.getX(i) * 1.3 + 9, p.getY(i) * 0.9 + p.getZ(i)) - 0.52; const m = 1 + k * 0.16; p.setX(i, p.getX(i) * m); p.setZ(i, p.getZ(i) * m); }
    sn.computeVertexNormals(); put(B.snow, sn, mat(0, 26.15, 5.5, 0, Math.PI / 8), [1, 1, 1]);
    put(B.trim, BOX, mat(0, 33, 5.5, 0, 0, 0, 0.14, 2.2, 0.14), [1, 0.75, 0.3]); put(B.trim, BOX, mat(0, 33.4, 5.5, 0, 0, 0, 1.1, 0.14, 0.14), [1, 0.75, 0.3]);
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { addWindow(M, s * 5, 4.4, -12 + i * 4.4, (s * Math.PI) / 2, 1.3, 4, 0, y0, 1.1); const q = new THREE.Vector3(s * 7.4, 0, -12 + i * 4.4).applyMatrix4(M); light(q.x, q.z, 5, [255, 160, 70], 0.7); }
    for (const a of [0, 1, 2, 3]) addWindow(M, Math.sin(a * Math.PI / 2) * 2.7, 17, 5.5 + Math.cos(a * Math.PI / 2) * 2.7, a * Math.PI / 2, 1.5, 3, 0, y0, 1.1);
    addWindow(M, 0, 5.8, 8.2, 0, 1.4, 2.6, 0, y0, 1.2);
    put(B.trim, BOX, mat(0, 1.7, 8.25, 0, 0, 0, 2.4, 3.6, 0.2), [0.28, 0.14, 0.07]);
    const clock = canvasTexture(256, 256, (g) => { g.fillStyle = '#ffeec2'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#2a1a10'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.stroke(); for (let i = 0; i < 12; i++) { g.save(); g.translate(128, 128); g.rotate((i * Math.PI) / 6); g.fillRect(-4, -108, 8, 22); g.restore(); } const hand = (a, l, w) => { g.save(); g.translate(128, 128); g.rotate(a); g.fillRect(-w / 2, -l, w, l + 14); g.restore(); }; hand(5.76, 60, 12); hand(5.2, 92, 8); }, { repeat: false });
    const cm = new THREE.MeshStandardMaterial({ map: clock, emissiveMap: clock, emissive: 0xffd9a0, emissiveIntensity: 1.1 });
    for (const a of [0, 1, 3]) { const c = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), cm); c.applyMatrix4(M.clone().multiply(mat(Math.sin(a * Math.PI / 2) * 2.78, 11.6, 5.5 + Math.cos(a * Math.PI / 2) * 2.78, 0, a * Math.PI / 2))); group.add(c); }
    ao.push({ x: x + Math.sin(ry) * -3, z: z + Math.cos(ry) * -3, w: 12, d: 24, ry });
    const q = new THREE.Vector3(0, 0, 12).applyMatrix4(M); light(q.x, q.z, 12, [255, 180, 95], 0.9);
    paths.push([q, new THREE.Vector3(0, 0, 0)]);
  }

  /* ---- Karácsonyi vásár a főtéren ---- */
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.3, x = Math.cos(a) * 17.5, z = Math.sin(a) * 17.5; if (roadDist(x, z) < 1.2) continue;
    const y0 = groundHeight(x, z), M = mat(x, y0, z, 0, Math.atan2(-x, -z), 0), put = (b, g, m, c) => b.add(g, M.clone().multiply(m), c, y0);
    put(B.wood, wallBox(3.4, 1.1, 2), mat(0, 0.55, 0), [0.5, 0.3, 0.17]); put(B.wood, wallBox(3.4, 2.5, 0.12), mat(0, 1.25, -1), [0.5, 0.3, 0.17]);
    for (const s of [1, -1]) put(B.trim, BOX, mat(s * 1.65, 1.3, 0.95, 0, 0, 0, 0.1, 2.6, 0.1), [0.3, 0.18, 0.1]);
    for (let k = 0; k < 9; k++) put(B.trim, BOX, mat(-1.8 + k * 0.45, 2.45, 1.35, 0.5, 0, 0, 0.45, 0.05, 0.9), k % 2 ? [0.9, 0.88, 0.85] : [0.6, 0.04, 0.04]);
    put(B.snow, snowRoof(4.1, 1.35, 0.8, 0.25, i), mat(0, 2.55, 0), [1, 1, 1]);
    for (let k = 0; k < 9; k++) put(B.trim, BLOB, mat(-1.4 + k * 0.35, 1.2, 0.3 + (k % 3) * 0.25, 0, 0, 0, 0.13), [[0.8, 0.1, 0.05], [0.9, 0.6, 0.1], [0.15, 0.4, 0.15]][k % 3]);
    strand(new THREE.Vector3(-1.9, 2.35, 1.75).applyMatrix4(M), new THREE.Vector3(1.9, 2.35, 1.75).applyMatrix4(M), 9, 0.12, WARM);
    bulbs.push({ p: new THREE.Vector3(0, 2.1, 0.2).applyMatrix4(M), c: [1, 0.7, 0.35], s: 2.6 });
    const q = new THREE.Vector3(0, 0, 2.2).applyMatrix4(M); light(q.x, q.z, 6, [255, 165, 75], 0.85); ao.push({ x, z, w: 4, d: 3, ry: Math.atan2(-x, -z) });
    strand(new THREE.Vector3(0, 3.4, 0).applyMatrix4(M), new THREE.Vector3(0, groundHeight(0, 0) + 9, 0), 22, 1.6, WARM);
  }
  light(0, 0, 26, [255, 165, 80], 0.5);

  /* ---- Utcai lámpák, kerítések, hóemberek ---- */
  for (const road of ROADS) {
    let acc = 14, side = 1;
    for (let i = 1; i < road.p.length; i++) {
      const a = road.p[i - 1], b = road.p[i], seg = a.distanceTo(b); acc += seg; if (acc < 25) continue; acc = 0; side = -side;
      const x = b.x - ((b.z - a.z) / seg) * side * (road.w / 2 + 0.9), z = b.z + ((b.x - a.x) / seg) * side * (road.w / 2 + 0.9);
      if (Math.hypot(x, z) > 240 || Math.hypot(x, z) < 13 || roadDist(x, z) < 0.4) continue;
      const y = groundHeight(x, z), M = mat(x, y, z), ir = [0.06, 0.07, 0.075], put = (bk, g, m, c) => bk.add(g, M.clone().multiply(m), c, y);
      put(B.trim, CYL, mat(0, 2, 0, 0, 0, 0, 0.06, 4, 0.06), ir); put(B.trim, CYL, mat(0, 0.3, 0, 0, 0, 0, 0.14, 0.7, 0.14), ir);
      put(B.trim, CONE, mat(0, 4.72, 0, 0, 0, 0, 0.34, 0.3, 0.34), ir); put(B.snow, BLOB, mat(0, 4.82, 0, 0, 0, 0, 0.3, 0.16, 0.3), [1, 1, 1]);
      bulbs.push({ p: new THREE.Vector3(x, y + 4.35, z), c: [1, 0.68, 0.32], s: 4.2 }); light(x, z, 11, [255, 172, 84], 1);
    }
  }
  for (const h of houses) if (R() < 0.35) {
    const a = R() * 7, x = h.x + Math.cos(a) * 9.5, z = h.z + Math.sin(a) * 9.5; if (roadDist(x, z) < 1 || !free(x, z, 0.5)) continue;
    const y = groundHeight(x, z), M = mat(x, y, z, 0, R() * 7, 0), put = (b, g, m, c) => b.add(g, M.clone().multiply(m), c, y);
    put(B.snow, BLOB, mat(0, 0.5, 0, 0, 0, 0, 0.62), [1, 1, 1]); put(B.snow, BLOB, mat(0, 1.25, 0, 0, 0, 0, 0.44), [1, 1, 1]); put(B.snow, BLOB, mat(0, 1.8, 0, 0, 0, 0, 0.3), [1, 1, 1]);
    put(B.trim, CONE, mat(0, 1.8, 0.42, Math.PI / 2, 0, 0, 0.05, 0.36, 0.05), [0.9, 0.35, 0.05]); put(B.trim, CYL, mat(0, 2.2, 0, 0, 0, 0, 0.2, 0.34, 0.2), [0.04, 0.04, 0.05]); put(B.trim, CYL, mat(0, 2.05, 0, 0, 0, 0, 0.32, 0.04, 0.32), [0.04, 0.04, 0.05]);
  }
  const fence = new THREE.Vector3();
  for (const h of houses) { // kerítés a ház mögött
    const r0 = Math.atan2(h.x - paths[houses.indexOf(h)][1].x, h.z - paths[houses.indexOf(h)][1].z);
    for (let i = -8; i <= 8; i++) {
      fence.set(i * 1.1, 0, 8).applyAxisAngle(new THREE.Vector3(0, 1, 0), r0); const x = h.x + fence.x, z = h.z + fence.z;
      if (roadDist(x, z) < 1 || houses.some((o) => o !== h && Math.hypot(o.x - x, o.z - z) < 6.5)) continue;
      const y = groundHeight(x, z); B.trim.add(BOX, mat(x, y + 0.45, z, 0, r0, 0, 0.13, 1.1, 0.13), [0.3, 0.2, 0.14], y);
      B.trim.add(BOX, mat(x, y + 0.6, z, 0, r0, 0, 1.12, 0.12, 0.05), [0.3, 0.2, 0.14], y); B.snow.add(BLOB, mat(x, y + 0.7, z, 0, r0, 0, 0.6, 0.09, 0.1), [1, 1, 1], y);
    }
  }

  await stage(28, 'Kigyúlnak az utcai lámpák…');
  /* ---- Fény- és úttérkép ---- */
  const S = 2048, px = (v) => ((v + L) / (2 * L)) * S, k = S / (2 * L);
  shared.uNoise.value = texNoise();
  shared.uLight.value = canvasTexture(S, S, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter';
    for (const l of lights) { const r = l.r * k, q = g.createRadialGradient(px(l.x), px(l.z), 0, px(l.x), px(l.z), r), c = (a) => `rgba(${l.c.join(',')},${a * l.a})`; q.addColorStop(0, c(0.8)); q.addColorStop(0.3, c(0.5)); q.addColorStop(0.65, c(0.16)); q.addColorStop(1, c(0)); g.fillStyle = q; g.fillRect(px(l.x) - r, px(l.z) - r, 2 * r, 2 * r); }
  }, { srgb: false, repeat: false });
  shared.uMask.value = canvasTexture(S, S, (g) => { // R: út, G: takarás, B: jég
    g.fillStyle = 'rgb(0,255,0)'; g.fillRect(0, 0, S, S); g.lineCap = g.lineJoin = 'round';
    const line = (pts, w, c) => { g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(px(p.x), px(p.z)) : g.moveTo(px(p.x), px(p.z)))); g.stroke(); };
    g.filter = 'blur(2px)';
    for (const p of paths) line(p, 1.3, 'rgb(120,250,0)');
    for (const r of ROADS) line(r.p, r.w + 1.2, 'rgb(70,235,0)');
    for (const r of ROADS) line(r.p, r.w - 0.6, 'rgb(190,255,0)');
    g.fillStyle = 'rgb(170,255,0)'; g.beginPath(); g.arc(px(0), px(0), 21 * k, 0, 7); g.fill();
    g.fillStyle = 'rgb(0,255,255)'; g.beginPath(); g.ellipse(px(POND.x), px(POND.z), (POND.r - 1) * k, (POND.r / 1.35 - 1) * k, 0, 0, 7); g.fill();
    g.globalCompositeOperation = 'multiply'; g.filter = `blur(${1.1 * k}px)`;
    for (const a of ao) { g.save(); g.translate(px(a.x), px(a.z)); g.rotate(-a.ry); g.fillStyle = 'rgb(255,110,255)'; g.fillRect((-a.w / 2) * k, (-a.d / 2) * k, a.w * k, a.d * k); g.restore(); }
  }, { srgb: false, repeat: false });

  await stage(36, 'Hó borítja be a völgyet…');
  /* ---- Talaj: a középpontban sűrű, kifelé ritkuló körháló ---- */
  {
    const nr = 250, na = 420, pos = [0, groundHeight(0, 0), 0], idx = [];
    for (let i = 1; i <= nr; i++) { const t = i / nr, r = t * 330 + Math.pow(t, 5) * 3000; for (let j = 0; j < na; j++) { const a = (j / na) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, groundHeight(x, z), z); } }
    for (let j = 0; j < na; j++) idx.push(0, 1 + ((j + 1) % na), 1 + j);
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < na; j++) { const a = 1 + i * na + j, b = 1 + i * na + ((j + 1) % na), c = a + na, d = b + na; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    group.add(sectors(g, lit(new THREE.MeshLambertMaterial(), { terrain: true, hag: '0.0' }), { cast: false, key: (x, z) => `${Math.floor(((Math.atan2(z, x) / Math.PI + 1) / 2) * 11.999)},${Math.hypot(x, z) > 240}` }));
  }

  const std = (o) => lit(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }));
  const tp = texPlaster(), tw = texWood(), tb = texBrick(), win = texWindows();
  group.add(B.plaster.mesh(std({ map: tp, bumpMap: tp, bumpScale: 1.5 })), B.wood.mesh(std({ map: tw, bumpMap: tw, bumpScale: 3 })), B.brick.mesh(std({ map: tb, bumpMap: tb, bumpScale: 3 })));
  group.add(B.trim.mesh(std({ side: THREE.DoubleSide })), B.snow.mesh(std({ color: 0xe6edf8, side: THREE.DoubleSide })));
  const ice = B.ice.mesh(std({ color: 0xbfd8f2, transparent: true, opacity: 0.75 }), { cast: false }); group.add(ice);
  const wm = new THREE.MeshStandardMaterial({ map: win, vertexColors: true, roughness: 0.18, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 1.7 });
  wm.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb; diffuseColor.rgb *= .12;'); };
  group.add(B.window.mesh(wm, { cast: false }));

  await stage(48, 'Megnőnek a fenyők…');
  /* ---- Fenyők: ágkártyákból épített koronák ---- */
  const spruce = (whorls, per, seed) => {
    const r = rng(seed), b = new Bucket(), h = 1;
    for (let i = 0; i < whorls; i++) {
      const t = i / (whorls - 1), y = lerp(0.1, 0.97, Math.pow(t, 0.92)), len = lerp(0.3, 0.035, Math.pow(t, 0.85)) * (0.9 + r() * 0.2), n = Math.max(4, Math.round(per * (1 - t * 0.45)));
      for (let j = 0; j < n; j++) {
        const a = ((j + (i % 2) * 0.5 + r() * 0.35) / n) * Math.PI * 2, l = len * (0.82 + r() * 0.36), wd = l * 0.66 + 0.012, droop = lerp(0.42, -0.25, t) + r() * 0.15;
        const g = new THREE.PlaneGeometry(wd, l, 2, 1), p = g.attributes.position, c = [];
        for (let q = 0; q < p.count; q++) { const u = p.getY(q) / l + 0.5, x = p.getX(q); p.setXYZ(q, x, -Math.abs(x) * 0.5 - u * u * l * droop * 0.8, u * l); const s = lerp(0.6, 1.5, u); c.push(s, s, s * 1.05); }
        g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.index.array.reverse(); g.computeVertexNormals(); // felülről a színe látszódjon
        const N = g.attributes.normal; for (let q = 0; q < N.count; q++) if (N.getY(q) < 0) N.setXYZ(q, -N.getX(q), -N.getY(q), -N.getZ(q));
        b.add(g, mat(0, y * h, 0, 0.12, a, 0));
      }
    }
    // sötét belső kúp, hogy ne lehessen átlátni a koronán
    const core = new THREE.ConeGeometry(0.17, 0.8, 7, 1, true), u = core.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.02, 0.98);
    b.add(core, mat(0, 0.5, 0), [0.8, 0.8, 0.8]);
    return b.geometry();
  };
  // Távoli fenyő: egymásra ültetett, csipkés szélű havas kúpok
  const farSpruce = () => {
    const r = rng(3), pos = [], col = [], K = 9;
    for (let l = 0; l < 5; l++) { const y0 = 0.06 + l * 0.17, y1 = Math.min(1, y0 + 0.33), R0 = 0.25 * (1 - l * 0.185); for (let i = 0; i < K; i++) { const v = (q) => { const a = ((q % K) / K) * 6.2832 + l, k = R0 * (q % 2 ? 0.62 : 1.05); return [Math.cos(a) * k, y0 + (q % 2 ? 0.035 : -0.015), Math.sin(a) * k]; }; pos.push(...v(i + 1), ...v(i), 0, y1, 0); const s = 0.26 + r() * 0.34; col.push(0.05, 0.08, 0.09, 0.05, 0.08, 0.09, s, s * 1.06, s * 1.16); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  };
  const bt = texBranch();
  const treeMat = (tint = 0xffffff) => lit(new THREE.MeshLambertMaterial({ map: bt, color: tint, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide }), { hag: 'transformed.y*14.0', fall: 5 });
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: bt, alphaTest: 0.42, side: THREE.DoubleSide });
  const near = [], far = [], r2 = rng(77);
  for (let i = 0; i < 30000 && near.length < 780; i++) {
    const a = r2() * Math.PI * 2, r = 30 + Math.sqrt(r2()) * 300, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const dens = smooth(120, 230, r) * smooth(0.32, 0.56, fbm(x * 0.013 + 7, z * 0.013, 3)) + 0.03;
    if (r2() > dens || roadDist(x, z) < 3 || !free(x, z, 2.2) || Math.hypot(x - POND.x, z - POND.z) < POND.r + 3) continue;
    near.push([x, z]);
  }
  for (let i = 0; i < 60000 && far.length < 5200; i++) {
    const a = r2() * Math.PI * 2, r = 235 + Math.pow(r2(), 1.5) * 800, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (r2() > smooth(0.36, 0.52, fbm(x * 0.009 + 7, z * 0.009, 3)) || roadDist(x, z) < 4) continue; far.push([x, z]);
  }
  const nearMat = treeMat(), farMat = lit(new THREE.MeshLambertMaterial({ vertexColors: true }), { hag: 'transformed.y*14.0', fall: 5 });
  const forests = [], sector = (n) => (p) => Math.floor(((Math.atan2(p[1], p[0]) / Math.PI + 1) / 2) * (n - 0.001));
  const plant = (list, geo, cast) => {
    const m = new THREE.InstancedMesh(geo, cast ? nearMat : farMat, list.length), c = new THREE.Color();
    list.forEach(([x, z], i) => { const h = 7 + r2() * r2() * 13, s = h * (0.85 + r2() * 0.35); m.setMatrixAt(i, mat(x, groundHeight(x, z) - 0.4, z, 0, r2() * 7, 0, s, h, s)); c.setScalar(0.75 + r2() * 0.4); m.setColorAt(i, c); });
    m.castShadow = cast; m.receiveShadow = cast; m.customDepthMaterial = depthMat; m.computeBoundingSphere(); group.add(m); forests.push([m, list.length]);
  };
  const hi = [spruce(12, 9, 1), spruce(13, 8, 2)], lo = farSpruce();
  for (let q = 0; q < 10; q++) plant(near.filter((p) => sector(10)(p) === q), hi[q % 2], true);
  for (let q = 0; q < 12; q++) plant(far.filter((p) => sector(12)(p) === q), lo, false);
  { // a főtér nagy karácsonyfája
    const H = 17, y = groundHeight(0, 0), t = new THREE.Mesh(spruce(20, 14, 9), treeMat()); t.scale.set(H * 1.15, H, H * 1.15); t.position.y = y; t.castShadow = true; t.customDepthMaterial = depthMat; group.add(t);
    const r = rng(6); for (let i = 0; i < 520; i++) { const u = Math.pow(r(), 0.75), rad = lerp(0.31, 0.03, Math.pow(1 - u, 0.88)) * H * 1.12, a = i * 2.39996; bulbs.push({ p: new THREE.Vector3(Math.cos(a) * rad, y + lerp(0.95, 0.07, u) * H, Math.sin(a) * rad), c: i % 3 ? [1, 0.62, 0.22] : MIX[i % 4], s: 1.5 }); }
    bulbs.push({ p: new THREE.Vector3(0, y + H + 0.3, 0), c: [1, 0.85, 0.5], s: 9 });
  }
  { // törzsek
    const all = near, m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.22, 2.4, 6), new THREE.MeshLambertMaterial({ color: 0x2c2019 }), all.length);
    all.forEach(([x, z], i) => m.setMatrixAt(i, mat(x, groundHeight(x, z) + 0.6, z))); m.computeBoundingSphere(); group.add(m);
  }

  /* ---- Izzók: puha fénypontok ---- */
  const bulbMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.uTime, uH: { value: 900 } },
    vertexShader: `attribute vec3 color; attribute vec2 sz; uniform float uTime,uH; varying vec3 vC;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float px=sz.x*.30*uH/-mv.z; float m=max(px,2.4);
        float tw = sz.x<1.7 ? .72+.28*sin(uTime*(1.+sz.y*2.)+sz.y*60.) : 1.;
        vC=color*tw*(sz.x>3.?3.2:4.2)*min(1.,pow(px/m,1.2))*exp(mv.z*.0011); gl_PointSize=m; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(.42,.12,d)+.22*pow(max(1.-d,0.),2.); gl_FragColor=vec4(vC*a,1.); }`,
  });
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(bulbs.flatMap((b) => b.p.toArray()), 3));
  bg.setAttribute('color', new THREE.Float32BufferAttribute(bulbs.flatMap((b) => b.c), 3));
  bg.setAttribute('sz', new THREE.Float32BufferAttribute(bulbs.flatMap((b, i) => [b.s, noise2(i * 7.7, 3)]), 2));
  const bp = new THREE.Points(bg, bulbMat); bp.frustumCulled = false; group.add(bp);

  /* ---- Kéményfüst ---- */
  const PUFF = 16, sp = [], sd = [];
  chimneys.forEach((c, i) => { for (let j = 0; j < PUFF; j++) { sp.push(c.x, c.y, c.z); sd.push(j / PUFF, noise2(i * 3.3, j * 1.7)); } });
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('sd', new THREE.Float32BufferAttribute(sd, 2));
  const smokeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uH: bulbMat.uniforms.uH },
    vertexShader: `attribute vec2 sd; uniform float uTime,uH; varying float vA; varying float vT; varying float vS;
      void main(){ float t=fract(sd.x+uTime*.05); vec3 p=position; p.y+=t*11.; p.x+=t*t*7.+sin(t*7.+sd.y*20.+uTime*.3)*t*.9; p.z+=t*t*3.+cos(t*6.+sd.y*30.)*t*.8;
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_PointSize=min((.5+t*3.4)*uH/-mv.z,260.); vT=t; vS=sd.y; vA=smoothstep(0.,.08,t)*pow(1.-t,1.6)*.26*smoothstep(4.,18.,-mv.z)*exp(mv.z*.003); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vA,vT,vS; void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)+.05*sin(atan(q.y,q.x)*3.+vS*40.); gl_FragColor=vec4(mix(vec3(.34,.27,.24),vec3(.17,.22,.34),smoothstep(0.,.35,vT)), smoothstep(.45,.0,d)*vA); }`,
  });
  const smoke = new THREE.Points(sg, smokeMat); smoke.frustumCulled = false; smoke.renderOrder = 5; group.add(smoke);

  return {
    houses,
    detail(k) { ice.visible = k >= 1; for (const [m, n] of forests) m.count = Math.ceil(n * k); },
    church: { x: -34, z: 32, h: 36 },
    update(t, H) { shared.uTime.value = t; bulbMat.uniforms.uH.value = H; },
  };
}
export { RoundedBoxGeometry };
