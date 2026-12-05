// AGENTE 8 (Rendering) + AGENTE 6 (Camera): pós-processamento cinematográfico
//  • MotionBlurPass — desfoque de movimento por reprojeção de profundidade (por pixel, HDR), com máscara do carro
//  • LensPass       — gotas de chuva com refração, respingos de lama/água/neve na lente, raios de sol, brilho, aberração
//                     cromática, nitidez, split-toning, vinheta e grão
//  • LensFX         — simulação CPU dos respingos (nascem, escorrem, secam; tecla X limpa a lente)
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { WebGLRenderer, WebGLRenderTarget } from 'three';

// ---------------------------------------------------------------------------------------------
// Motion blur
// ---------------------------------------------------------------------------------------------
const MB_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uCurrToPrev: { value: new THREE.Matrix4() },
    uStrength: { value: 0 },
    uMaxLen: { value: 0.05 },
    uCarUV: { value: new THREE.Vector2(0.5, 0.3) },
    uCarRad: { value: new THREE.Vector2(0.2, 0.2) },
    uCarZ: { value: 6 },
    uNear: { value: 0.2 },
    uFar: { value: 5200 },
    uTime: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform mat4 uCurrToPrev;
uniform float uStrength, uMaxLen, uCarZ, uNear, uFar, uTime; uniform vec2 uCarUV, uCarRad;
varying vec2 vUv;
float linZ(float d){ float z = d*2.-1.; return 2.*uNear*uFar/(uFar+uNear - z*(uFar-uNear)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  vec4 c0 = texture2D(tDiffuse, vUv);
  if (uStrength <= 0.0001) { gl_FragColor = c0; return; }
  float d = texture2D(tDepth, vUv).x;
  vec4 clip = vec4(vUv*2.-1., d*2.-1., 1.);
  vec4 prev = uCurrToPrev * clip;
  vec2 pn = prev.xy / prev.w;
  vec2 vel = (clip.xy - pn) * 0.5 * uStrength;
  // o carro acompanha a câmera: não deve borrar
  float lz = linZ(d);
  vec2 cd = (vUv - uCarUV) / uCarRad;
  float carM = (1. - smoothstep(0.8, 1.2, length(cd))) * (1. - smoothstep(1.6, 3.4, abs(lz - uCarZ)));
  vel *= 1. - carM;
  float L = length(vel);
  if (L > uMaxLen) vel *= uMaxLen / L;
  if (L < 0.0007) { gl_FragColor = c0; return; }
  float j = ign(gl_FragCoord.xy + fract(uTime) * 91.);
  vec3 acc = c0.rgb; float ws = 1.;
  for (int i = 1; i < 13; i++) {
    float t = (float(i) + j - 0.5) / 12. - 0.5;
    vec2 suv = vUv + vel * t;
    float sd = texture2D(tDepth, suv).x;
    // não deixa o carro (ou objetos muito próximos) vazar sobre o fundo
    float sz = linZ(sd);
    float sc = (1. - smoothstep(0.8, 1.2, length((suv - uCarUV) / uCarRad))) * (1. - smoothstep(1.6, 3.4, abs(sz - uCarZ)));
    float w = 1. - sc * (1. - carM);
    acc += texture2D(tDiffuse, suv).rgb * w; ws += w;
  }
  gl_FragColor = vec4(acc / ws, c0.a);
}`,
};

export class MotionBlurPass extends ShaderPass {
  constructor() { super(MB_SHADER as never); }
  render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget, deltaTime: number, maskActive: boolean) {
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}

// ---------------------------------------------------------------------------------------------
// Lente (gotas, lama, raios de sol, grade de cor)
// ---------------------------------------------------------------------------------------------
export const LENS_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 }, uAspect: { value: 1.7 }, uRain: { value: 0 }, uSpeed: { value: 0 },
    uSat: { value: 1 }, uCon: { value: 1 }, uFlash: { value: 0 }, uVig: { value: 0.35 },
    uSunUV: { value: new THREE.Vector2(0.5, 0.5) }, uSunVis: { value: 0 }, uSunCol: { value: new THREE.Color(1, 0.9, 0.7) },
    uCA: { value: 0.0022 }, uWetLens: { value: 0 }, uSharp: { value: 0.35 }, uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uMud: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
    uMudC: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
uniform sampler2D tDiffuse;
uniform float uTime, uAspect, uRain, uSpeed, uSat, uCon, uFlash, uVig, uSunVis, uCA, uWetLens, uSharp;
uniform vec2 uSunUV, uPx; uniform vec3 uSunCol;
uniform vec4 uMud[8]; uniform vec4 uMudC[8];
varying vec2 vUv;

float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3 += dot(p3, p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x), f.y); }

vec2 dOff = vec2(0.); float dMask = 0.; float dSpec = 0.; float dEdge = 0.;

// gotas paradas que crescem e evaporam
void staticDrops(vec2 uv, float t, float scale, float dens, float seed){
  vec2 g = uv*scale; vec2 id = floor(g); vec2 f = fract(g) - .5;
  vec2 hh = h22(id + seed); float h3 = h21(id*1.7 + seed + 3.);
  if (h3 > dens) return;
  float life = fract(t*(0.012 + 0.02*hh.x) + hh.y*7.);
  float grow = smoothstep(0., .12, life) * (1. - smoothstep(.82, 1., life));
  vec2 c = (hh - .5) * .5;
  float rr = mix(.07, .23, h21(id + 9.1 + seed)) * grow;
  vec2 q = f - c;
  float d = length(q * vec2(1., 1.12));
  float m = smoothstep(rr, rr*.86, d);
  vec2 n = q / max(rr, 1e-3);
  float hgt = sqrt(max(0., 1. - dot(n, n)));
  dOff += -n * m * 0.05;
  dMask += m;
  dSpec += m * pow(max(dot(normalize(vec3(n, hgt + .001)), normalize(vec3(-.35, .55, .75))), 0.), 22.);
  dEdge += smoothstep(rr*.62, rr, d) * m;
}
// gotas que escorrem deixando rastro
void slideDrops(vec2 uv, float t, float cols, float dens, float seed){
  vec2 g = vec2(uv.x*cols, uv.y*cols*.5);
  float col = floor(g.x); float hc = h11(col + seed);
  g.y += hc*10. + t*(.05 + .09*hc);
  vec2 id = vec2(col, floor(g.y));
  float h3 = h21(id + seed*2.7);
  if (h3 > dens) return;
  vec2 f = vec2(fract(g.x) - .5, fract(g.y));
  float x = (h21(id + 3.3) - .5)*.46 + sin(uv.y*18. + hc*30.)*.05;
  float yh = .15 + .2*h21(id + 8.8);
  vec2 q = vec2(f.x - x, (f.y - yh)*2.);
  float rr = .1 + .06*hc;
  float d = length(q);
  float m = smoothstep(rr, rr*.8, d);
  float dx = abs(f.x - x);
  float above = step(yh, f.y);
  float tr = smoothstep(.05*(1. - (f.y - yh)*.9), 0., dx) * above * (1. - smoothstep(yh + .1, 1., f.y)) * .55;
  vec2 n = q / max(rr, 1e-3);
  dOff += -n*m*.05 + vec2(0., -.004)*tr;
  dMask += max(m, tr*.6);
  dSpec += m * pow(max(dot(normalize(vec3(n, sqrt(max(0., 1. - dot(n,n))) + .001)), normalize(vec3(-.35, .55, .75))), 0.), 22.);
  dEdge += smoothstep(rr*.62, rr, d) * m;
}

void main(){
  vec2 uv = vUv;
  vec2 ac = vec2(uAspect, 1.);

  // --- chuva na lente
  if (uRain > .02) {
    float dn = uRain;
    staticDrops(uv*ac, uTime, 7., dn*.75, 1.);
    staticDrops(uv*ac, uTime*1.2, 15., dn*.55, 5.);
    slideDrops(uv*ac, uTime, 8., dn*.5, 2.);
    slideDrops(uv*ac, uTime*.8, 13., dn*.35, 9.);
  }

  // --- respingos de água (refração) e lama (cobertura)
  vec4 mudL = vec4(0.);
  for (int i = 0; i < 8; i++) {
    vec4 m = uMud[i]; if (m.w <= .001) continue;
    vec4 mc = uMudC[i];
    vec2 d = (uv - m.xy) * ac;
    float rad = m.z; float fi = float(i);
    float ang = atan(d.y, d.x); float len = length(d);
    float n1 = vn(vec2(ang*2.2 + fi*3.7, fi)) + vn(vec2(ang*7. + fi*1.3, 5.))*.4;
    float edge = rad*(.7 + .55*n1);
    float body = smoothstep(edge, edge*.78, len);
    float sat = 0.;
    for (int k = 0; k < 5; k++) {
      float a = float(k)*1.9 + fi*2.3; float rr = rad*(1.3 + .7*h11(float(k) + fi*7.));
      vec2 sp = vec2(cos(a), sin(a))*rr; float sr = rad*.16*(.5 + h11(float(k)*3.1 + fi));
      sat = max(sat, smoothstep(sr, sr*.6, length(d - sp)));
    }
    float shape = max(body, sat);
    if (mc.w < .5) {
      float tex = .72 + .5*vn(d*70.);
      float rim = smoothstep(edge*.55, edge, len)*body;
      vec3 mudCol = mc.rgb*tex*(1. - rim*.3) + vec3(.9,.85,.75)*rim*.04;
      float spec = pow(max(0., 1. - length((d - vec2(-.25,.3)*edge)/edge)), 3.)*body*.22;
      float a = shape*m.w;
      mudL.rgb = mix(mudL.rgb, mudCol + spec, a); mudL.a = mudL.a + a*(1. - mudL.a);
      dOff += -normalize(d + 1e-5) * body * .006 * m.w; // leve distorção na borda
    } else {
      vec2 nrm = d / max(edge, 1e-3);
      dOff += -nrm * shape * .045 * m.w;
      dMask += shape*m.w*.5; dEdge += smoothstep(edge*.6, edge, len)*body*m.w;
      dSpec += body*m.w*pow(max(0., 1. - length((d - vec2(-.25,.3)*edge)/edge)), 4.)*1.2;
    }
  }

  vec2 suv = uv + dOff;
  // --- aberração cromática radial (aumenta com a velocidade)
  vec2 cd = suv - .5; float ca = uCA * (.6 + uSpeed*1.4) * dot(cd, cd) * 4.;
  vec3 col;
  col.r = texture2D(tDiffuse, suv - cd*ca).r; col.g = texture2D(tDiffuse, suv).g; col.b = texture2D(tDiffuse, suv + cd*ca).b;

  // --- película d'água na lente + nitidez
  float rad = 1.15 + uWetLens*3.2;
  vec3 bl = (texture2D(tDiffuse, suv + uPx*vec2(rad, rad)).rgb + texture2D(tDiffuse, suv + uPx*vec2(-rad, rad)).rgb + texture2D(tDiffuse, suv + uPx*vec2(rad, -rad)).rgb + texture2D(tDiffuse, suv + uPx*vec2(-rad, -rad)).rgb) * .25;
  col = mix(col, bl, clamp(uWetLens*.55 + dMask*.2, 0., .7));
  col += (col - bl) * uSharp * (1. - uWetLens) * (1. - clamp(dMask, 0., 1.));

  // --- gotas: sombra de borda e brilho especular
  col *= 1. - dEdge*.09;
  col += vec3(1.,.98,.95) * dSpec * .28;
  col = mix(col, col*1.06 + .012, clamp(dMask,0.,1.)*.5);

  // --- raios de sol (god rays) + brilho
  if (uSunVis > .01) {
    vec2 dir = uSunUV - uv; float dist = length(dir*ac);
    vec2 stp = dir / 14. * .92; vec2 p = uv + stp*h21(gl_FragCoord.xy*.37);
    vec3 shf = vec3(0.); float dec = 1.;
    for (int i = 0; i < 14; i++) { p += stp; vec3 s = texture2D(tDiffuse, p).rgb; float l = dot(s, vec3(.3,.59,.11)); shf += s*smoothstep(.6, .95, l)*dec; dec *= .93; }
    float fall = smoothstep(1.5, 0., dist);
    col += shf/14. * uSunCol * uSunVis * .55 * fall;
    float g = pow(max(0., 1. - dist*1.1), 3.);
    col += uSunCol * g * .16 * uSunVis;
    vec2 gp = uv - (.5 - (uSunUV - .5)*.9); col += uSunCol * smoothstep(.07, .0, abs(length((gp - .5)*ac) - .12)) * .02 * uSunVis * fall;
  }

  // --- lama sobre a lente
  col = mix(col, mudL.rgb, mudL.a);

  // --- grade de cor
  float lum = dot(col, vec3(.2126,.7152,.0722));
  col = mix(vec3(lum), col, uSat);
  col = (col - .5)*uCon + .5;
  col = mix(col, col*vec3(.94,.98,1.06), 1. - smoothstep(0., .42, lum));
  col = mix(col, col*vec3(1.06,1.01,.93), smoothstep(.5, 1., lum));
  float v = smoothstep(.98, .25, length(cd*vec2(1.,.86)));
  col *= mix(1. - uVig, 1., v);
  col += (h21(uv*vec2(1731.,911.) + uTime) - .5) * .022;
  col += vec3(uFlash*.25);
  gl_FragColor = vec4(max(col, 0.), 1.);
}`,
};

// ---------------------------------------------------------------------------------------------
// Simulação CPU dos respingos na lente
// ---------------------------------------------------------------------------------------------
interface Splat { x: number; y: number; r: number; a: number; age: number; life: number; type: number; col: [number, number, number]; vy: number; a0: number }

export class LensFX {
  splats: Splat[] = [];
  constructor(private mud: THREE.Vector4[], private mudC: THREE.Vector4[]) {}
  wet = 0;           // película/gotas de chuva (0..1)
  wipe = 0;
  dirt = 0;          // cobertura aproximada de lama (para HUD)

  /** type 0 = lama/neve (cobre), 1 = água (refração) */
  spawn(type: number, rgb: [number, number, number], size: number, ax = Math.random() * 0.84 + 0.08, ay = 0.18 + Math.random() * 0.75) {
    const life = type === 1 ? 2.6 + Math.random() * 2.2 : 22 + Math.random() * 14;
    const s: Splat = { x: ax, y: ay, r: size, a: 1, a0: type === 1 ? 0.85 : 0.95, age: 0, life, type, col: rgb, vy: type === 1 ? 0.012 + Math.random() * 0.02 : 0.0015 + Math.random() * 0.004 };
    if (this.splats.length < 8) this.splats.push(s);
    else { let oi = 0; for (let i = 1; i < this.splats.length; i++) if (this.splats[i].age / this.splats[i].life > this.splats[oi].age / this.splats[oi].life) oi = i; this.splats[oi] = s; }
  }
  clean() { this.wipe = 1; }

  update(dt: number, rain: number, speed: number) {
    // chuva: acumula água na lente; vento da velocidade seca mais rápido
    if (rain > 0.03) this.wet = Math.min(1, this.wet + rain * dt * 0.09);
    else this.wet = Math.max(0, this.wet - dt * (0.035 + speed * 0.0012));
    if (this.wipe > 0) { this.wipe = Math.max(0, this.wipe - dt * 2.4); this.wet = Math.max(0, this.wet - dt * 1.8); }
    const keep: Splat[] = [];
    let tot = 0;
    for (const s of this.splats) {
      s.age += dt * (this.wipe > 0 ? 7 : 1);
      const k = s.age / s.life;
      if (k >= 1) continue;
      // escorre devagar; lama seca e some no fim
      s.y -= s.vy * dt * (0.4 + k * 1.6);
      s.x += Math.sin(s.age * 0.7 + keep.length) * 0.0004;
      const fade = s.type === 1 ? 1 - k * k : 1 - Math.pow(k, 3) * 0.95;
      const appear = Math.min(1, s.age * 9);
      s.a = s.a0 * fade * appear;
      if (s.type === 0) tot += s.r * s.r * s.a * 60;
      keep.push(s);
    }
    this.splats = keep;
    for (let i = 0; i < 8; i++) {
      const s = keep[i], m = this.mud[i], c = this.mudC[i];
      if (!s) { m.set(0, 0, 0, 0); continue; }
      const k = s.age / s.life, appear = Math.min(1, s.age * 9);
      const grow = s.type === 1 ? 1 + k * 0.25 : 1 + Math.min(1, s.age * 5) * 0.08;
      m.set(s.x, s.y, s.r * grow * (0.6 + 0.4 * appear), s.a);
      c.set(Math.min(1, s.col[0] * 1.9), Math.min(1, s.col[1] * 1.9), Math.min(1, s.col[2] * 1.9), s.type);
    }
    this.dirt += (Math.min(1, tot) - this.dirt) * Math.min(1, dt * 3);
  }
}
