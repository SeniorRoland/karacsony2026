import * as THREE from 'three';

/*
 * Szerves formák (szarvas, Télapó) távolságmezőből: összeolvadó primitívekből
 * "naive surface nets" eljárással készül sima háromszögháló.
 */
const V = (a) => ({ x: a[0], y: a[1], z: a[2] });

/** Kúpos kapszula a→b. o: {k: összeolvadás, col, bone, fur, sx: lapítás x-ben} */
export const cap = (a, b, ra, rb = ra, o = {}) => ({ t: 0, a: V(a), b: V(b), ra, rb, k: 0.05, ...o });
export const ell = (c, r, o = {}) => ({ t: 1, a: V(c), r: V(r), k: 0.05, ...o });

function dPrim(p, x, y, z) {
  if (p.t === 0) {
    const bx = p.b.x - p.a.x, by = p.b.y - p.a.y, bz = p.b.z - p.a.z;
    const ax = x - p.a.x, ay = y - p.a.y, az = z - p.a.z;
    let h = (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz);
    h = h < 0 ? 0 : h > 1 ? 1 : h;
    return Math.hypot(ax - bx * h, ay - by * h, az - bz * h) - (p.ra + (p.rb - p.ra) * h);
  }
  const ax = x - p.a.x, ay = y - p.a.y, az = z - p.a.z;
  const k0 = Math.hypot(ax / p.r.x, ay / p.r.y, az / p.r.z);
  const k1 = Math.hypot(ax / (p.r.x * p.r.x), ay / (p.r.y * p.r.y), az / (p.r.z * p.r.z));
  return k1 < 1e-6 ? -Math.min(p.r.x, p.r.y, p.r.z) : (k0 * (k0 - 1)) / k1;
}

export function field(prims, detail) {
  return (x, y, z) => {
    let d = 1e3;
    for (const p of prims) {
      const e = dPrim(p, x, y, z), k = p.k, h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return detail && Math.abs(d) < 0.12 ? d + detail(x, y, z) : d;
  };
}

export function meshSDF(prims, cell, { detail, bones = 0, pad = 0.06 } = {}) {
  const f = field(prims, detail);
  const lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3];
  for (const p of prims) {
    const ends = p.t === 0 ? [[p.a, p.ra, p.ra, p.ra], [p.b, p.rb, p.rb, p.rb]] : [[p.a, p.r.x, p.r.y, p.r.z]];
    for (const [c, rx, ry, rz] of ends) [[c.x, rx], [c.y, ry], [c.z, rz]].forEach(([v, r], i) => {
      lo[i] = Math.min(lo[i], v - r - pad); hi[i] = Math.max(hi[i], v + r + pad);
    });
  }
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 2);
  const [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k);
  const val = new Float32Array(nx * ny * nz);
  const B = 6, rad = Math.sqrt(3) * B * cell * 0.5 + 0.09; // blokkonként kihagyjuk, ami messze van a felszíntől
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + B / 2) * cell, lo[1] + (j + B / 2) * cell, lo[2] + (k + B / 2) * cell);
    const far = Math.abs(c) > rad * 1.6;
    for (let kk = k; kk < Math.min(k + B, nz); kk++) for (let jj = j; jj < Math.min(j + B, ny); jj++) for (let ii = i; ii < Math.min(i + B, nx); ii++)
      val[at(ii, jj, kk)] = far ? c : f(lo[0] + ii * cell, lo[1] + jj * cell, lo[2] + kk * cell);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  const edges = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b]);
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0;
    for (let c = 0; c < 8; c++) { const q = corners[c]; cv[c] = val[at(i + q[0], j + q[1], k + q[2])]; if (cv[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, cnt = 0;
    for (const [a, b] of edges) if ((cv[a] < 0) !== (cv[b] < 0)) {
      const t = cv[a] / (cv[a] - cv[b]), A = corners[a], C = corners[b];
      x += A[0] + (C[0] - A[0]) * t; y += A[1] + (C[1] - A[1]) * t; z += A[2] + (C[2] - A[2]) * t; cnt++;
    }
    vid[at(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + x / cnt) * cell, lo[1] + (j + y / cnt) * cell, lo[2] + (k + z / cnt) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[at(i, j, k)] < 0;
    if (s !== val[at(i + 1, j, k)] < 0) quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[at(i, j, k)], vid[at(i, j - 1, k)], !s);
    if (s !== val[at(i, j + 1, k)] < 0) quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[at(i, j, k)], vid[at(i, j, k - 1)], !s);
    if (s !== val[at(i, j, k + 1)] < 0) quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[at(i, j, k)], vid[at(i - 1, j, k)], !s);
  }
  // Csúcsadatok: normális, szín, szőrhossz, csontsúlyok a közeli primitívekből
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3), fur = new Float32Array(N);
  const si = bones ? new Uint16Array(N * 4) : null, sw = bones ? new Float32Array(N * 4) : null, e = cell * 0.7;
  for (let v = 0; v < N; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1; nor.set([gx / l, gy / l, gz / l], v * 3);
    let W = 0, r = 0, g = 0, b = 0, fu = 0; const bw = new Float32Array(bones);
    for (const p of prims) {
      const d = Math.max(dPrim(p, x, y, z), -0.02), w = Math.exp(-d / (p.blend || 0.018)) + 1e-9, c = p.col || [1, 1, 1];
      W += w; r += w * c[0]; g += w * c[1]; b += w * c[2]; fu += w * (p.fur ?? 1);
      if (bones) bw[p.bone || 0] += w;
    }
    col.set([r / W, g / W, b / W], v * 3); fur[v] = fu / W;
    if (bones) {
      const top = [...bw.keys()].sort((a, c) => bw[c] - bw[a]).slice(0, 4), s = top.reduce((a, t) => a + bw[t], 0);
      top.forEach((t, q) => { si[v * 4 + q] = t; sw[v * 4 + q] = bw[t] / s; });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('fur', new THREE.BufferAttribute(fur, 1));
  if (bones) { geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
  geo.setIndex(idx);
  geo.userData.field = f;
  return geo;
}

/** Szalag (heveder, öv), amely pontosan a test felszínére simul: kívülről befelé "ráfekszik". */
export function strap(f, center, u, v, width, { gap = 0.006, thick = 0.012, start = 0.8, seg = 64, from = 0, to = Math.PI * 2 } = {}) {
  const c = new THREE.Vector3(...center), U = new THREE.Vector3(...u).normalize(), W = new THREE.Vector3(...v).normalize();
  const axis = new THREE.Vector3().crossVectors(U, W).normalize(), pos = [], idx = [], p = new THREE.Vector3(), dir = new THREE.Vector3();
  const path = [];
  for (let i = 0; i <= seg; i++) {
    const a = from + ((to - from) * i) / seg;
    dir.copy(U).multiplyScalar(Math.cos(a)).addScaledVector(W, Math.sin(a));
    const row = [];
    for (const s of [-0.5, 0.5]) {
      let t = start;
      for (let q = 0; q < 60; q++) { p.copy(c).addScaledVector(axis, s * width).addScaledVector(dir, t); const d = f(p.x, p.y, p.z) - gap; if (d < 0.001) break; t -= Math.max(d * 0.7, 0.001); if (t < 0.02) break; }
      row.push(p.clone(), p.clone().addScaledVector(dir, thick));
    }
    path.push(row[1].clone().add(row[3]).multiplyScalar(0.5));
    for (const q of [row[0], row[1], row[3], row[2]]) pos.push(q.x, q.y, q.z);
    if (i < seg) for (let q = 0; q < 3; q++) { const A = i * 4 + q, B = A + 1, C = A + 4, D = A + 5; idx.push(A, B, C, B, D, C); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.userData.path = path;
  return g;
}

/** Szőrhéjak: ugyanaz a háló néhány rétegben, szálanként ritkulva. Csontvázas hálóval is működik. */
export function addFur(mesh, { length = 0.03, layers = 8, freq = 85, comb = [0, -0.4, -1], tint = 1 } = {}) {
  const out = [];
  for (let i = 1; i <= layers; i++) {
    const h = i / layers, m = mesh.material.clone();
    m.onBeforeCompile = (s) => {
      s.uniforms.uH = { value: h }; s.uniforms.uLen = { value: length };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fur; uniform float uH, uLen; varying vec3 vRest; varying float vFur;')
        .replace('#include <begin_vertex>', `vRest = position; vFur = fur;
          vec3 comb = vec3(${comb.map((x) => x.toFixed(3)).join(',')}); comb -= normal*dot(comb,normal);
          vec3 transformed = position + (normal*uH + comb*uH*uH*0.9)*uLen*fur;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          uniform float uH; varying vec3 vRest; varying float vFur;
          float fh(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 q = vRest*${freq.toFixed(1)}; vec3 id = floor(q); float r = fh(id);
            float dd = length(fract(q)-.5);
            if (vFur < .06 || r < uH*.92 || dd > (1.0-uH)*.62+.16) discard;
            diffuseColor.rgb *= (0.72 + 0.5*uH) * (0.85+0.3*r) * ${tint.toFixed(2)}; }`);
    };
    m.customProgramCacheKey = () => 'fur' + freq + comb + tint;
    let s;
    if (mesh.isSkinnedMesh) { s = new THREE.SkinnedMesh(mesh.geometry, m); s.bind(mesh.skeleton, mesh.bindMatrix); }
    else s = new THREE.Mesh(mesh.geometry, m);
    s.userData.furLayer = i; s.frustumCulled = false; s.receiveShadow = true;
    mesh.parent ? mesh.parent.add(s) : mesh.add(s);
    out.push(s);
  }
  return out;
}
