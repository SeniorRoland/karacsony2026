import * as THREE from 'three';
import { rng } from './util.js';

export const MOON_DIR = new THREE.Vector3(0.62, 0.5, 0.42).normalize();

// Az ég és a köd ugyanabból a függvényből kapja a színét, így a távoli hegyek beleolvadnak az égbe.
const SKY_GLSL = /* glsl */`
vec3 eveningSky(vec3 d){
  float y = max(d.y, 0.0);
  vec2 h = normalize(d.xz + 1e-5);
  float west = max(dot(h, normalize(vec2(-1.0, -0.35))) * 0.5 + 0.5, 0.0);
  vec3 c = mix(vec3(0.050,0.085,0.170), vec3(0.014,0.030,0.082), smoothstep(0.0,0.35,y));
  c = mix(c, vec3(0.006,0.013,0.045), smoothstep(0.2,0.95,y));
  float w3 = west*west*west;
  c += vec3(0.95,0.34,0.12) * w3*w3 * exp(-y*13.0) * 0.5;
  c += vec3(0.30,0.15,0.24) * w3 * exp(-y*6.0) * 0.26;
  float m = max(dot(d, vec3(${MOON_DIR.toArray().map((v) => v.toFixed(5)).join(',')})), 0.0);
  c += vec3(0.30,0.40,0.62) * (pow(m, 24.0)*0.10 + pow(m, 260.0)*0.35);
  return c;
}
float airFog(vec3 rel, float camY){
  float dist = length(rel);
  float dy = rel.y / 55.0;
  float k = abs(dy) < 1e-3 ? 1.0 : (1.0 - exp(-dy)) / dy;
  return 1.0 - exp(-dist * (0.00030 + 0.0019 * exp(-max(camY,0.0)/55.0) * k));
}`;

const C = THREE.ShaderChunk;
C.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec3 vFogRel;
#endif`;
C.fog_vertex = `
#ifdef USE_FOG
  vFogRel = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
#endif`;
C.fog_pars_fragment = `
#ifdef USE_FOG
  varying vec3 vFogRel;
  ${SKY_GLSL}
#endif`;
C.fog_fragment = `
#ifdef USE_FOG
  vec3 fogDir = normalize(vFogRel);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, eveningSky(vec3(fogDir.x, max(fogDir.y, 0.015), fogDir.z)), airFog(vFogRel, cameraPosition.y));
#endif`;

export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uTime: { value: 0 }, uMoon: { value: MOON_DIR } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }`,
    fragmentShader: /* glsl */`
      varying vec3 vD; uniform float uTime; uniform vec3 uMoon;
      ${SKY_GLSL}
      float h3(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.x+p.y)*p.z); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+7.7; a*=.5; } return s; }
      void main(){
        vec3 d = normalize(vD);
        vec3 c = eveningSky(d);
        float up = smoothstep(0.02, 0.45, d.y);
        // Csillagok két méretben, enyhe pislákolással
        for (int k=0;k<2;k++){
          float f = k==0 ? 170.0 : 75.0;
          vec3 p = d*f, id = floor(p); float r = h3(id + float(k)*91.0);
          vec3 o = fract(p) - 0.5 - (vec3(h3(id+3.1),h3(id+5.7),h3(id+9.2))-0.5)*0.5;
          float s = smoothstep(k==0?0.20:0.10, 0.0, length(o)) * step(k==0?0.965:0.985, r);
          float tw = 0.75 + 0.25*sin(uTime*(1.5+r*3.0) + r*400.0);
          c += s * tw * up * mix(vec3(.75,.85,1.), vec3(1.,.86,.7), h3(id+1.3)) * (k==0?0.55:1.6);
        }
        float band = exp(-pow(dot(d, normalize(vec3(.5,.35,-.8)))*4.0, 2.0));
        c += band * up * vec3(.045,.05,.075) * smoothstep(.3,.8,fbm(d*5.0));
        // Hold kráterekkel
        float md = acos(clamp(dot(d,uMoon),-1.,1.)), R = 0.026;
        float disc = smoothstep(R, R*0.94, md);
        c = mix(c, vec3(2.6,2.5,2.25) * (0.62 + 0.5*fbm(d*95.0)), disc);
        // Vékony fátyolfelhők, a hold és az alkonyat világítja meg őket
        if (d.y > 0.0) {
          vec3 q = vec3(d.xz/(d.y+0.16)*1.5 + uTime*0.004, 0.0);
          float cl = smoothstep(0.50, 0.85, fbm(q + fbm(q*2.0)*0.7)) * smoothstep(0.0,0.14,d.y);
          vec3 cc = eveningSky(normalize(vec3(d.x,0.03,d.z)))*0.75 + vec3(.32,.38,.52)*pow(max(dot(d,uMoon),0.),10.0)*0.8;
          c = mix(c, cc, cl*0.5);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -1000;
  return mesh;
}

/** Hópelyhek a kamera körül "körbeforgó" dobozban. */
export function createSnowfall(count = 7000) {
  const r = rng(5), p = new Float32Array(count * 3), s = new Float32Array(count);
  for (let i = 0; i < count; i++) { p.set([r(), r(), r()], i * 3); s[i] = 0.5 + r(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('size', new THREE.BufferAttribute(s, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uH: { value: 900 } },
    vertexShader: /* glsl */`
      attribute float size; uniform float uTime, uH; varying float vA;
      const vec3 B = vec3(70.0, 50.0, 70.0);
      void main(){
        vec3 w = position*B + vec3(uTime*1.6 + sin(uTime*.7+position.y*40.)*.8, -uTime*(1.6+size), cos(uTime*.6+position.x*40.)*.8);
        w = mod(w - cameraPosition + B*.5, B) - B*.5;
        vec4 mv = viewMatrix * vec4(cameraPosition + w, 1.0);
        float px = 0.045*size*uH/max(-mv.z, .1);
        vA = min(px/1.4, 1.0) * smoothstep(1.5, 5.0, -mv.z) * smoothstep(35.0, 22.0, length(w));
        gl_PointSize = clamp(px, 1.4, 14.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.62,.70,.85), smoothstep(.5,.1,d)*vA*.75); }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 20;
  return pts;
}
