import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { createSky, createSnowfall, MOON_DIR } from './atmosphere.js';
import { createVillage, groundHeight } from './village.js';
import { createReindeer } from './reindeer.js';
import { createSleigh, createReins, createGift } from './sleigh.js';
import { createAudio } from './audio.js';
import { stage, finishLoading } from './loader.js';
import { clamp, damp, lerp, smooth, wrapAngle } from './util.js';

const $ = (id) => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

await stage(3, 'Leszáll az este…');

/* ---------- Megjelenítő ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
document.body.prepend(renderer.domElement);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
// Két réteg: a világ (olcsó anyagok, egyszer kiszámolt árnyék) és a fogat (részletes anyagok, saját lámpák és árnyék)
const scene = new THREE.Scene(), hero = new THREE.Scene(); scene.fog = hero.fog = new THREE.FogExp2(0x203050, 0.001);
const camera = new THREE.PerspectiveCamera(50, 1, 0.2, 9000);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.65, 0.95);
const heroPass = new RenderPass(hero, camera); heroPass.clear = false; heroPass.clearDepth = true;
composer.addPass(new RenderPass(scene, camera)); composer.addPass(heroPass); composer.addPass(bloom); composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uT; varying vec2 vUv;
    void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; vec2 q=vUv-.5; c*=1.-dot(q,q)*.62;
      float g=fract(sin(dot(gl_FragCoord.xy+uT*61.,vec2(12.9898,78.233)))*43758.5453)-.5; c+=g*.018; gl_FragColor=vec4(c,1.); }`,
});
composer.addPass(grade);

// Minőségi szintek: ha a gép nem bírja, fokozatosan egyszerűbbre vált. [felbontás, élsimítás, szőrrétegek, ragyogás]
const LEVELS = [[1, 4, 9, 1], [0.8, 2, 3, 1], [0.7, 0, 2, 1], [0.55, 0, 0, 1], [0.42, 0, 0, 0]];
let level = 0;
function setLevel(n) {
  level = Math.min(n, LEVELS.length - 1); const [, samples, fur, glow] = LEVELS[level];
  for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== samples) { t.samples = samples; t.dispose(); }
  hero.traverse((o) => { if (o.userData.furLayer) o.visible = o.userData.furLayer <= fur; });
  village.detail([1, 1, 0.8, 0.6, 0.5][level]); bloom.enabled = !!glow; resize();
}
function resize() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return;
  const pr = Math.min(devicePixelRatio, 1.75) * LEVELS[level][0];
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); bloom.setSize((w * pr) / 2, (h * pr) / 2);
  camera.aspect = w / h; camera.fov = camera.aspect < 1 ? 66 : 50; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ---------- Világ ---------- */
const sky = createSky();
{ const s = new THREE.Scene(); s.add(sky); const pm = new THREE.PMREMGenerator(renderer); hero.environment = pm.fromScene(s, 0.02, 0.1, 10).texture; pm.dispose(); }
hero.environmentIntensity = 1.6; scene.add(sky);
const moon = new THREE.DirectionalLight(0xa9c4ff, 1.25); scene.add(moon, moon.target);
moon.castShadow = true; moon.shadow.mapSize.set(4096, 4096); moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.05;
Object.assign(moon.shadow.camera, { left: -270, right: 270, top: 200, bottom: -200, near: 1, far: 900 });
moon.position.copy(MOON_DIR).multiplyScalar(450); moon.shadow.autoUpdate = false; moon.shadow.needsUpdate = true;
const heroMoon = new THREE.DirectionalLight(0xb4ccff, 1.7); hero.add(heroMoon, heroMoon.target); heroMoon.castShadow = true; heroMoon.shadow.mapSize.set(1024, 1024); heroMoon.shadow.bias = -0.0006; heroMoon.shadow.normalBias = 0.02;
Object.assign(heroMoon.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 1, far: 40 });
scene.add(new THREE.HemisphereLight(0x6f92d6, 0x39435f, 0.75));
const townGlow = new THREE.HemisphereLight(0x32486f, 0xff9a4a, 0.32); hero.add(townGlow);
const village = await createVillage(scene, stage);
const snowfall = createSnowfall(); hero.add(snowfall);

/* ---------- Fogat ---------- */
const flyer = new THREE.Group(); flyer.rotation.order = 'YXZ'; hero.add(flyer);
await stage(62, 'Fényesítjük a szánt…');
const sleigh = createSleigh(); flyer.add(sleigh.root);
await stage(74, 'Rudolf és társa bemelegít…');
const rudolf = createReindeer({ rudolf: true }), mate = createReindeer();
const team = new THREE.Group(); team.position.z = 1.6; flyer.add(team); team.add(rudolf.root, mate.root);
rudolf.root.position.set(-0.68, 0.05, 1.85); mate.root.position.set(0.68, 0.05, 1.8); mate.root.scale.setScalar(0.97);
const reins = createReins(flyer, [
  ...[0, 1].map((i) => [sleigh.santa.hands[i], (i ? rudolf : mate).anchors.ring[i ? 1 : 0], 0.16, 0.0095]), ...[0, 1].map((i) => [sleigh.santa.hands[i], (i ? rudolf : mate).anchors.ring[i ? 0 : 1], 0.2, 0.0095]),
  ...[rudolf, mate].flatMap((r) => [0, 1].map((i) => [r.anchors.ring[i], r.anchors.rein[i], 0.05, 0.0085])),
  ...[0, 1].flatMap((i) => [[sleigh.hooks[0], mate.anchors.trace[i], 0.07, 0.014], [sleigh.hooks[1], rudolf.anchors.trace[i], 0.07, 0.014]]),
]);

/* ---------- Csillámok (nyomvonal és becsapódás) ---------- */
const SP = 700, sPos = new Float32Array(SP * 3), sVel = new Float32Array(SP * 3), sLife = new Float32Array(SP), sCol = new Float32Array(SP * 3); let sI = 0;
const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); spGeo.setAttribute('life', new THREE.BufferAttribute(sLife, 1)); spGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
const spMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uH: { value: 900 } },
  vertexShader: 'attribute float life; attribute vec3 color; uniform float uH; varying vec3 vC; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); vC=color*life*(.6+.4*sin(life*40.+position.x*9.)); gl_PointSize=life<=0.?0.:clamp(.085*uH/-m.z,1.5,22.); gl_Position=projectionMatrix*m; }',
  fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*(smoothstep(.35,.0,d)*2.+pow(max(1.-d,0.),3.)*.5),1.); }' });
const sparks = new THREE.Points(spGeo, spMat); sparks.frustumCulled = false; hero.add(sparks);
function spark(p, v, spread, c = [1, 0.62, 0.22], n = 1) {
  for (let i = 0; i < n; i++) { const o = sI * 3; for (let k = 0; k < 3; k++) { sPos[o + k] = p.getComponent(k) + (Math.random() - 0.5) * spread * 0.12; sVel[o + k] = v.getComponent(k) + (Math.random() - 0.5) * spread; sCol[o + k] = c[k]; } sLife[sI] = 0.7 + Math.random() * 0.3; sI = (sI + 1) % SP; }
}

/* ---------- Célházak: fénysugár és csillag ---------- */
const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
  vertexShader: 'varying float vY,vNear; varying vec3 vN,vV; void main(){ vY=position.y; vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.); vN=normalize(mat3(modelViewMatrix)*vec3(normal.x,0.,normal.z)); vV=normalize(-m.xyz); vNear=smoothstep(10.,48.,-m.z); gl_Position=projectionMatrix*m; }',
  fragmentShader: 'uniform float uT; varying float vY,vNear; varying vec3 vN,vV; void main(){ float r=pow(clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.),2.5); float a=r*pow(max(1.-vY,0.),1.7)*(.85+.15*sin(uT*2.+vY*14.)); gl_FragColor=vec4(vec3(2.3,1.15,.22),min(a*1.5,.85)*vNear); }' });
const GOALS = 12, beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.7, 0.8, 1, 20, 1, true).translate(0, 0.5, 0), beamMat, GOALS); beams.frustumCulled = false; scene.add(beams);
let goals = [];
function newGoals() {
  const pool = village.houses.slice().sort(() => Math.random() - 0.5); goals = [];
  for (const min of [48, 34, 20]) for (const h of pool) if (goals.length < GOALS && !goals.includes(h) && goals.every((g) => Math.hypot(g.x - h.x, g.z - h.z) > min)) goals.push(h);
  goals = goals.map((h) => ({ ...h, done: false }));
}
const M4 = new THREE.Matrix4();
const setBeams = () => { goals.forEach((g, i) => beams.setMatrixAt(i, g.done ? M4.makeScale(0, 0, 0) : M4.makeScale(1, 34, 1).setPosition(g.chimney))); beams.instanceMatrix.needsUpdate = true; };

/* ---------- Ajándékok ---------- */
const gifts = Array.from({ length: 10 }, (_, i) => { const m = createGift(i, 0.75); m.visible = false; scene.add(m); return { m, v: V(), spin: V(), goal: null, live: false, rest: 0 }; });
const GRAV = 9.8, THROW = 13; let gI = 0, cool = 0;
const aim = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.4, depthTest: false, depthWrite: false, fog: false })); aim.renderOrder = 30; aim.visible = false; hero.add(aim); // a szánon át is látszik

/* ---------- Állapot és irányítás ---------- */
const st = { pos: V(0, 46, -128), yaw: Math.PI / 2, pitch: 0, roll: 0, turn: 0, speed: 19, auto: true, idle: 0, playing: false, t: 0, delivered: 0, blend: 0 };
const cam = { side: 0, yaw: st.yaw, pitch: 0, ox: 0, oy: 0, hold: 0 };
const keys = new Set(), audio = createAudio(), steer = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
const fwd = V(), tmp = V(), tmp2 = V(), look = V(), camPos = V();
const say = (() => { let h; return (s, ms = 2600) => { $('msg').textContent = s; $('msg').classList.add('on'); clearTimeout(h); h = setTimeout(() => $('msg').classList.remove('on'), ms); }; })();

const landing = V();
function predict() { // hová esne most az ajándék
  const p = tmp.copy(st.pos).addScaledVector(fwd, -1), v = tmp2.copy(fwd).multiplyScalar(st.speed * 0.8 + THROW); v.y = -1;
  for (let i = 0; i < 200; i++) { v.y -= GRAV * 0.04; p.addScaledVector(v, 0.04); if (p.y < groundHeight(p.x, p.z)) break; }
  return landing.copy(p);
}
const fallTime = (h) => (-1 + Math.sqrt(1 + 2 * GRAV * Math.max(h, 1))) / GRAV;
function goalAhead() { // melyik házat találná el: a pályát a kémény magasságában nézzük
  let best = null, bd = 13; const v = st.speed * 0.8 + THROW;
  for (const g of goals) if (!g.done && !g.reserved) {
    const T = fallTime(st.pos.y - g.chimney.y), d = Math.hypot(g.chimney.x - st.pos.x - fwd.x * (v * T - 1), g.chimney.z - st.pos.z - fwd.z * (v * T - 1));
    if (d < bd) { bd = d; best = g; }
  }
  return best;
}
function drop() {
  if (!st.playing || cool > 0) return; cool = 0.45;
  const g = gifts[gI = (gI + 1) % gifts.length]; if (g.goal && g.live) g.goal.reserved = false;
  const goal = goalAhead();
  g.m.position.copy(st.pos).addScaledVector(fwd, -1); g.m.position.y += 0.4; g.v.copy(fwd).multiplyScalar(st.speed * 0.8 + THROW); g.v.y = -1; g.live = g.m.visible = true; g.rest = 0; g.goal = goal; g.spin.set(Math.random() * 4 - 2, Math.random() * 4 - 2, Math.random() * 4 - 2);
  if (goal) { // egy kis karácsonyi varázslat: a jó dobás pontosan a kéményhez talál
    goal.reserved = true; const T = fallTime(g.m.position.y - goal.chimney.y); g.v.x = (goal.chimney.x - g.m.position.x) / T; g.v.z = (goal.chimney.z - g.m.position.z) / T;
  }
  audio.whoosh();
}
function begin() {
  audio.start(); st.playing = true; st.delivered = 0; st.t0 = st.t; newGoals(); setBeams(); beams.visible = true;
  $('menu').classList.add('off'); $('hud').classList.add('on'); $('go').blur(); $('n').textContent = 0; $('of').textContent = `/ ${GOALS} ajándék`;
  say('A szán most magától köröz. Bármikor átveheted az irányítást.', 4500);
}
function finish() {
  st.playing = false; st.auto = true; beams.visible = false; const s = Math.round(st.t - st.t0);
  $('title').textContent = 'Boldog karácsonyt!'; $('lead').textContent = `Mind a ${GOALS} ház megkapta az ajándékát ${Math.floor(s / 60)} perc ${s % 60} másodperc alatt.`; $('go').textContent = 'Még egy kör';
  setTimeout(() => { $('menu').classList.remove('off'); $('hud').classList.remove('on'); }, 1600);
}
const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'ShiftLeft', 'ShiftRight'];
addEventListener('keydown', (e) => {
  if (!st.playing) return;
  if (GAME_KEYS.includes(e.code)) { keys.add(e.code); e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'Space') drop();
  if (e.code === 'KeyC') { st.auto = true; say('A szán magától köröz.'); }
  if (e.code === 'KeyM') say(audio.toggle() ? 'Hang kikapcsolva' : 'Hang bekapcsolva', 1200);
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const cv = renderer.domElement;
cv.addEventListener('pointerdown', (e) => { steer.id = e.pointerId; steer.touch = e.pointerType === 'touch'; steer.x0 = steer.px = e.clientX; steer.y0 = steer.py = e.clientY; steer.x = steer.y = 0; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => {
  if (e.pointerId !== steer.id) return;
  if (steer.touch) { steer.x = clamp((e.clientX - steer.x0) / 70, -1, 1); steer.y = clamp((steer.y0 - e.clientY) / 70, -1, 1); }
  else { cam.ox -= (e.clientX - steer.px) * 0.006; cam.oy = clamp(cam.oy + (e.clientY - steer.py) * 0.004, -0.45, 0.9); cam.hold = 1.6; steer.px = e.clientX; steer.py = e.clientY; }
});
const up = (e) => { if (e.pointerId === steer.id) { steer.id = null; steer.x = steer.y = 0; } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
$('drop').addEventListener('pointerdown', drop); $('go').addEventListener('click', begin);
document.addEventListener('visibilitychange', () => audio.suspend(document.hidden));

/* ---------- Szimuláció ---------- */
const ALT_MAX = 105, EDGE = 300;
function step(dt) {
  st.t += dt; cool -= dt; const k = (...c) => c.some((x) => keys.has(x));
  let tx = 0, ty = 0, boost = 0;
  if (st.playing) { tx = k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA') + steer.x; ty = k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS') + steer.y; boost = +k('ShiftLeft', 'ShiftRight'); }
  if (Math.abs(tx) + Math.abs(ty) > 0.05) st.auto = false;
  const r = Math.hypot(st.pos.x, st.pos.z) || 1, want = (x, z) => clamp(-wrapAngle(Math.atan2(x, z) - st.yaw) * 1.8, -1, 1);
  if (st.auto) { // körözés a falu felett, a templomtoronyra ügyelve
    const R = 84 + 14 * Math.sin(st.t * 0.05), c = clamp((R - r) / 45, -1.2, 1.2), x = st.pos.x / r, z = st.pos.z / r;
    tx = want(z + x * c, -x + z * c); ty = clamp((44 + 7 * Math.sin(st.t * 0.13) - st.pos.y) / 14, -0.5, 0.5);
  } else if (r > EDGE - 40) { const q = smooth(EDGE - 40, EDGE + 30, r); tx = lerp(tx, want(-st.pos.x, -st.pos.z), q); }
  st.turn = damp(st.turn, tx, 2.6, dt); st.yaw -= st.turn * 0.72 * dt;
  st.speed = damp(st.speed, 18 + boost * 15, 1.1, dt);
  // Lágy padló: a talaj, a háztetők és a torony fölött tartja a szánt
  let floor = groundHeight(st.pos.x, st.pos.z); floor = Math.max(floor, groundHeight(st.pos.x + fwd.x * 30, st.pos.z + fwd.z * 30)) + 17;
  const cd = Math.hypot(st.pos.x - village.church.x, st.pos.z - village.church.z); floor = Math.max(floor, lerp(43, floor, smooth(9, 48, cd)));
  if (st.pos.y < floor + 6) ty = Math.max(ty, (floor + 6 - st.pos.y) / 6); if (st.pos.y > ALT_MAX - 8) ty = Math.min(ty, (ALT_MAX - st.pos.y) / 8);
  st.pitch = damp(st.pitch, clamp(ty, -1, 1) * 0.42, 2.4, dt); st.roll = damp(st.roll, st.turn * 0.55, 3.5, dt);
  fwd.set(Math.sin(st.yaw) * Math.cos(st.pitch), Math.sin(st.pitch), Math.cos(st.yaw) * Math.cos(st.pitch));
  st.pos.addScaledVector(fwd, st.speed * dt); st.pos.y = Math.max(st.pos.y, floor - 3);

  flyer.position.copy(st.pos); flyer.position.y += 0.16 * Math.sin(st.t * 1.3); flyer.rotation.set(-st.pitch * 0.85 + 0.015 * Math.sin(st.t * 1.7), st.yaw, st.roll);
  team.rotation.y = -st.turn * 0.13; team.rotation.x = -st.pitch * 0.12; team.position.y = 0.12 + st.pitch * 0.25;
  const effort = smooth(16, 33, st.speed) + Math.max(0, st.pitch);
  if (!st.playing) rudolf.look.y = 0.35 * Math.sin(st.t * 0.5); else rudolf.look.y = damp(rudolf.look.y, -st.turn * 0.4, 3, dt);
  rudolf.update(st.t, effort, st.pitch); mate.update(st.t, effort, st.pitch); sleigh.update(st.t, st.turn);
  flyer.updateMatrixWorld(true); reins();

  for (let i = 0; i < gifts.length; i++) { const g = gifts[i]; if (!g.m.visible) continue;
    if (!g.live) { if ((g.rest += dt) > 12) g.m.visible = false; continue; }
    g.v.y -= GRAV * dt; const p = g.m.position; p.addScaledVector(g.v, dt); g.m.rotation.x += g.spin.x * dt; g.m.rotation.y += g.spin.y * dt; g.m.rotation.z += g.spin.z * dt; spark(p, tmp.set(0, 0.5, 0), 1.2);
    if (g.goal && p.y <= g.goal.chimney.y + 0.3) { g.live = g.m.visible = false; g.goal.done = true; setBeams(); spark(g.goal.chimney, tmp.set(0, 5, 0), 9, [1, 0.6, 0.2], 110); st.delivered++; $('n').textContent = st.delivered; audio.chime(); st.delivered === GOALS ? finish() : say(['Célba ért!', 'Egyenesen a kéménybe!', 'Hohohó!'][st.delivered % 3], 1700); }
    else { const h = groundHeight(p.x, p.z); if (p.y < h + 0.3) { p.y = h + 0.22; g.live = false; g.m.rotation.set(0.15, g.m.rotation.y, 0.1); spark(p, tmp.set(0, 2, 0), 4, [0.6, 0.7, 0.9], 30); audio.thud(); if (st.playing) say('Ez a hóba pottyant.', 1300); } }
  }
  for (let s = 0; s < 2; s++) if (Math.random() < dt * 55) spark(tmp.set(s ? 0.62 : -0.62, 0.1, -1.5).applyMatrix4(flyer.matrixWorld), tmp2.copy(fwd).multiplyScalar(st.speed * 0.55), 0.7, [0.9, 0.55, 0.22]);
  for (let i = 0; i < SP; i++) if (sLife[i] > 0) { sLife[i] -= dt * 0.75; for (let q = 0; q < 3; q++) sPos[i * 3 + q] += sVel[i * 3 + q] * dt; sVel[i * 3 + 1] -= 2.2 * dt; }
  spGeo.attributes.position.needsUpdate = spGeo.attributes.life.needsUpdate = spGeo.attributes.color.needsUpdate = true;
  updateCamera(dt); updateHud();
}
function updateCamera(dt) {
  cam.hold -= dt; if (cam.hold < 0 && steer.id === null) { cam.ox = damp(wrapAngle(cam.ox), 0, 2, dt); cam.oy = damp(cam.oy, 0, 2, dt); }
  cam.yaw += wrapAngle(st.yaw - cam.yaw) * (1 - Math.exp(-3.2 * dt)); cam.pitch = damp(cam.pitch, st.pitch, 2.6, dt);
  cam.side = damp(cam.side, st.auto ? 0.22 : 0, 1.2, dt); // körözéskor kissé a falu közepe felé fordul
  st.blend = damp(st.blend, st.playing ? 1 : 0, st.playing ? 1.6 : 0.7, dt);
  const b = smooth(0, 1, st.blend), orbit = 0.55 + 0.35 * Math.sin(st.t * 0.11); // menüben elölnézetből mutatjuk a fogatot
  const a = cam.yaw + Math.PI + cam.ox + cam.side * b * Math.sign(-st.turn || 1) + (1 - b) * (Math.PI - orbit), el = lerp(0.1, 0.25 - cam.pitch * 0.55, b) + cam.oy, d = lerp(8.2, 10.8 + (st.speed - 18) * 0.12, b) * (camera.aspect < 1 ? 1.25 : 1);
  look.set(0, lerp(0.9, 1.3, b), lerp(1.7, 1.6, b)).applyAxisAngle(tmp.set(0, 1, 0), st.yaw).add(st.pos);
  camPos.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)).multiplyScalar(d).add(look);
  camPos.y = Math.max(camPos.y, groundHeight(camPos.x, camPos.z) + 2);
  camera.position.copy(camPos); camera.up.set(0, 1, 0);
  look.y += lerp(-1.6, 1.75, b); camera.lookAt(look); camera.rotateZ(-st.roll * 0.22 * b);
  sky.material.uniforms.uTime.value = beamMat.uniforms.uT.value = snowfall.material.uniforms.uTime.value = st.t;
  heroMoon.target.position.copy(st.pos).addScaledVector(fwd, 1.3); heroMoon.position.copy(heroMoon.target.position).addScaledVector(MOON_DIR, 20);
  townGlow.intensity = 0.32 * smooth(260, 90, Math.hypot(st.pos.x, st.pos.z)) + 0.06;
}
let hudT = 0;
function updateHud() {
  aim.visible = st.playing && !st.auto; if (!st.playing) return;
  if (aim.visible) { predict(); const g = goalAhead(); aim.position.copy(g ? g.chimney : landing); aim.position.y += 0.4; aim.material.color.set(g ? 0x7dff9a : 0xffd9a0); aim.material.opacity = g ? 0.95 : 0.4; aim.scale.setScalar(g ? 1.5 + 0.12 * Math.sin(st.t * 9) : 1); }
  if (st.t - hudT < 0.08) return; hudT = st.t;
  let b = null, bd = 1e9; for (const g of goals) if (!g.done && !g.reserved) { const d = Math.hypot(g.x - st.pos.x, g.z - st.pos.z); if (d < bd) { bd = d; b = g; } }
  $('nav').style.visibility = b ? '' : 'hidden';
  if (b) { $('arrow').style.transform = `rotate(${-wrapAngle(Math.atan2(b.x - st.pos.x, b.z - st.pos.z) - cam.yaw)}rad)`; $('dist').textContent = `${Math.round(bd)} m`; }
  $('info').textContent = `${Math.round(st.pos.y - groundHeight(st.pos.x, st.pos.z))} m magasan, ${Math.round(st.speed * 3.6)} km/h`;
}
function render() {
  const H = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  spMat.uniforms.uH.value = snowfall.material.uniforms.uH.value = H; village.update(st.t, H); grade.uniforms.uT.value = st.t % 10; composer.render();
}

/* ---------- Főciklus, a géphez igazodó felbontással ---------- */
let last = performance.now(), acc = 0, frames = 0, warm = 0;
function loop(now) {
  const raw = (now - last) / 1000; last = now; step(clamp(raw, 0, 0.05)); audio.update(st.speed, smooth(16, 33, st.speed)); render();
  if (raw > 3 || document.hidden) { acc = frames = 0; return; } // háttérből visszatérve nem mérünk
  acc += raw; frames++;
  if (acc > 1.2 && frames >= 4) { const ms = (acc / frames) * 1000; acc = frames = 0; if (warm++ > 0 && ms > 27) { setLevel(level + (ms > 70 ? 2 : 1)); if (level >= 3) $('slow').hidden = false; } }
}
await stage(86, 'Meggyújtjuk a fényeket…');
setLevel(0); newGoals(); setBeams(); step(0.016);
// Az árnyalók a háttérben készülnek el, így közben sem fagy le az oldal
renderer.setRenderTarget(composer.renderTarget1);
const ready = [renderer.compileAsync(scene, camera), renderer.compileAsync(hero, camera)];
renderer.setRenderTarget(null); await Promise.all(ready);
await stage(95); beams.visible = false; render();
last = performance.now(); renderer.setAnimationLoop(loop);
if (import.meta.env.DEV || location.hash === "#debug") window.__game = { THREE, st, cam, camera, scene, hero, composer, renderer, step, render, begin, drop, goals: () => goals, village, moon, bloom, get level() { return level; }, setLevel, stop: () => renderer.setAnimationLoop(null), play: () => renderer.setAnimationLoop(loop) };
await finishLoading();
