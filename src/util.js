import * as THREE from 'three';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h2(ix, iy), h2(ix + 1, iy), u), lerp(h2(ix, iy + 1), h2(ix + 1, iy + 1), u), v);
}
export function fbm(x, y, o = 4) {
  let s = 0, a = 0.5;
  for (let i = 0; i < o; i++) { s += a * noise2(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= 0.5; }
  return s;
}

/** Változó sugarú cső egy pontsoron. radius: szám vagy t => szám */
export function tube(points, radius, seg = 24, radial = 8, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), closed);
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, closed);
  const pos = g.attributes.position, nor = g.attributes.normal;
  const r = typeof radius === 'function' ? radius : () => radius;
  for (let i = 0; i <= seg; i++) {
    const c = curve.getPointAt(closed && i === seg ? 0 : i / seg), k = r(i / seg);
    for (let j = 0; j <= radial; j++) {
      const n = i * (radial + 1) + j;
      pos.setXYZ(n, c.x + nor.getX(n) * k, c.y + nor.getY(n) * k, c.z + nor.getZ(n) * k);
    }
  }
  return g;
}

/** Sok geometriát gyűjt egyetlen rajzolási hívásba. A "hag" a talaj feletti magasság a fényfoltokhoz. */
export class Bucket {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.hag = []; this.idx = []; }
  add(geo, matrix = new THREE.Matrix4(), color = [1, 1, 1], baseY = 0) {
    const p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv, c = geo.attributes.color;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix), v = new THREE.Vector3(), off = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.pos.push(v.x, v.y, v.z); this.hag.push(v.y - baseY);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      if (c) this.col.push(c.getX(i) * color[0], c.getY(i) * color[1], c.getZ(i) * color[2]);
      else this.col.push(...color);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(geo.index.getX(i) + off);
    else for (let i = 0; i < p.count; i++) this.idx.push(i + off);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('hag', new THREE.Float32BufferAttribute(this.hag, 1));
    g.setIndex(this.idx);
    return g;
  }
  mesh(material, { cast = true, receive = true } = {}) {
    return sectors(this.geometry(), material, { cast, receive });
  }
}

/** Egy nagy hálót cellákra bont közös csúcsadatokkal, így ami nincs a képen, azt a kártya sem dolgozza fel. */
export function sectors(g, material, { cast = true, receive = true, key = (x, z) => `${Math.floor(x / 75)},${Math.floor(z / 75)}` } = {}) {
  const p = g.attributes.position, ix = g.index.array, cells = new Map(), group = new THREE.Group(), v = new THREE.Vector3();
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i], k = key(p.getX(a), p.getZ(a)); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(a, ix[i + 1], ix[i + 2]); }
  for (const idx of cells.values()) {
    const s = new THREE.BufferGeometry(); for (const n in g.attributes) s.setAttribute(n, g.attributes[n]); s.setIndex(idx);
    const box = new THREE.Box3(); for (const i of idx) box.expandByPoint(v.fromBufferAttribute(p, i));
    s.boundingBox = box; s.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(s, material); m.castShadow = cast; m.receiveShadow = receive; group.add(m);
  }
  return group;
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export const mat = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));

export function canvasTexture(w, h, draw, { srgb = true, repeat = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
