// AGENTE 2/4: partículas de lama, água, poeira, neve, cascalho + marcas de pneus persistentes
import * as THREE from 'three';
import { Vehicle } from './vehicle';
import { World } from './world';
import { treadTexture } from './foliage';
import { clamp } from './util';

const V3 = THREE.Vector3;

export class Particles {
  points: THREE.Points;
  private pos: Float32Array; private col: Float32Array; private size: Float32Array;
  private vel: Float32Array; private life: Float32Array; private maxLife: Float32Array; private grow: Float32Array; private grav: Float32Array; private drag: Float32Array; private base: Float32Array;
  private idx = 0;
  mat: THREE.ShaderMaterial;
  constructor(private max: number, soft: boolean) {
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max).fill(1);
    this.grow = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.base = new Float32Array(max);
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -9999;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uPx: { value: 800 }, uFogC: { value: new THREE.Color() }, uFogD: { value: 0.005 }, uLight: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 aCol; attribute float aSize; uniform float uPx; uniform float uFogD; varying vec4 vC; varying float vF;
void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; float d=-mv.z; gl_PointSize = clamp(aSize*uPx/max(d,0.5), 0., 260.); vC = aCol; vF = 1.-exp(-pow(uFogD*d,2.)); }`,
      fragmentShader: `varying vec4 vC; varying float vF; uniform vec3 uFogC; uniform vec3 uLight;
void main(){ vec2 c = gl_PointCoord-.5; float d = length(c)*2.;
 ${soft ? 'float a = smoothstep(1.,0.,d); a = a*a*(0.6+0.4*fract(sin(dot(floor(c*7.),vec2(12.9,78.2)))*437.5));' : 'float a = smoothstep(1.,0.78,d); float sh = 0.55+0.6*(1.-d)*(1.-c.y*0.8);'}
 vec3 col = vC.rgb * uLight ${soft ? '' : '* sh'};
 col = mix(col, uFogC, vF);
 gl_FragColor = vec4(col, vC.a*a*(1.-vF*0.6)); if(gl_FragColor.a<0.01) discard; }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 10;
  }
  emit(p: THREE.Vector3, v: THREE.Vector3, rgb: [number, number, number], a: number, size: number, life: number, grow: number, grav: number, drag: number) {
    const i = this.idx; this.idx = (this.idx + 1) % this.max;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    this.col[i * 4] = rgb[0]; this.col[i * 4 + 1] = rgb[1]; this.col[i * 4 + 2] = rgb[2]; this.col[i * 4 + 3] = a;
    this.base[i] = a; this.size[i] = size; this.life[i] = life; this.maxLife[i] = life; this.grow[i] = grow; this.grav[i] = grav; this.drag[i] = drag;
  }
  update(dt: number, wind: THREE.Vector3, ground: (x: number, z: number) => number) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] = this.vel[i * 3] * k + wind.x * dt * 0.4; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.grav[i] * dt; this.vel[i * 3 + 2] = this.vel[i * 3 + 2] * k + wind.z * dt * 0.4;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.size[i] += this.grow[i] * dt;
      this.col[i * 4 + 3] = this.base[i] * Math.min(1, t * 2.2) * (this.grow[i] > 0 ? Math.min(1, (1 - t) * 8) : 1);
      if (this.grav[i] > 5) { const gy = ground(this.pos[i * 3], this.pos[i * 3 + 2]); if (this.pos[i * 3 + 1] < gy + 0.02 && this.vel[i * 3 + 1] < 0) { this.pos[i * 3 + 1] = gy + 0.02; this.vel[i * 3 + 1] = 0; this.vel[i * 3] *= 0.3; this.vel[i * 3 + 2] *= 0.3; this.life[i] = Math.min(this.life[i], 0.6); } }
    }
    const g = this.points.geometry;
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true; (g.attributes.aCol as THREE.BufferAttribute).needsUpdate = true; (g.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
  }
}

// ---------- marcas de pneus ----------
class Strip {
  mesh: THREE.Mesh; n = 0; last: THREE.Vector3 | null = null; brk = true; dist = 0;
  pos: Float32Array; col: Float32Array; uv: Float32Array; idx: Uint32Array; nor: Float32Array;
  constructor(public N: number, mat: THREE.Material) {
    this.pos = new Float32Array(N * 2 * 3); this.col = new Float32Array(N * 2 * 4); this.uv = new Float32Array(N * 2 * 2); this.idx = new Uint32Array((N - 1) * 6); this.nor = new Float32Array(N * 2 * 3);
    for (let i = 0; i < N * 2; i++) { this.nor[i * 3 + 1] = 1; this.pos[i * 3 + 1] = -9999; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(this.idx, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.receiveShadow = true;
  }
  add(a: THREE.Vector3, b: THREE.Vector3, rgb: [number, number, number], alpha: number, dist: number) {
    const k = this.n;
    this.pos.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6);
    for (let q = 0; q < 2; q++) { this.col.set([rgb[0], rgb[1], rgb[2], alpha], (k * 2 + q) * 4); }
    this.uv.set([0, dist, 1, dist], k * 4);
    if (k > 0) {
      const i = (k - 1) * 6, p = (k - 1) * 2, c = k * 2;
      if (this.brk) this.idx.fill(0, i, i + 6); else this.idx.set([p, p + 1, c + 1, p, c + 1, c], i);
    }
    this.brk = false;
    this.n = (k + 1) % this.N;
    if (this.n === 0) this.brk = true;
    // invalida o segmento que liga o último ao próximo (ring)
    if (this.n > 0) this.idx.fill(0, (this.n - 1) * 6, this.n * 6);
    const g = this.mesh.geometry;
    for (const nm of ['position', 'color', 'uv']) (g.attributes[nm] as THREE.BufferAttribute).needsUpdate = true;
    g.index!.needsUpdate = true;
  }
}

export class TireMarks {
  group = new THREE.Group();
  strips: Strip[] = [];
  constructor() {
    const t = treadTexture();
    const mat = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, normalScale: new THREE.Vector2(1.2, 1.2), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    for (let i = 0; i < 4; i++) { const s = new Strip(1100, mat); this.strips.push(s); this.group.add(s.mesh); }
  }
  update(veh: Vehicle, world: World, wet: number) {
    const left = new V3(1, 0, 0).applyQuaternion(veh.q); left.y = 0; left.normalize();
    veh.wheels.forEach((w, i) => {
      const s = this.strips[i];
      const S = w.surf;
      let inten = 0;
      if (w.contact && S.marks > 0.02 && !S.bridge && !S.water) {
        const slipBoost = clamp(w.slip * 0.5, 0, 1);
        inten = S.marks * (0.6 + 0.4 * slipBoost);
        if (S.p.id === 'asphalt') inten = clamp((w.slip - 1.2) * 0.7, 0, 1) * (1 - wet * 0.5);
        if (S.p.id === 'ice') inten = 0.1;
      }
      if (inten < 0.04) { if (s.last) { s.last = null; s.brk = true; } return; }
      const dir = left.clone();
      if (!s.last || w.pc.distanceTo(s.last) > 0.32) {
        const prev = s.last;
        if (prev) s.dist += w.pc.distanceTo(prev) / 0.9;
        const y = world.ground(w.pc.x, w.pc.z) + 0.03;
        const c = new V3(w.pc.x, y, w.pc.z);
        const rgb: [number, number, number] = [S.p.track[0], S.p.track[1], S.p.track[2]];
        const a = clamp(inten * (S.p.id === 'mud' || S.p.id === 'redMud' ? 1 : 0.85) * (0.8 + 0.2 * wet), 0, 0.95);
        s.add(c.clone().addScaledVector(dir, 0.15), c.clone().addScaledVector(dir, -0.15), rgb, a, s.dist);
        s.last = c;
      }
    });
  }
}

// ---------- emissão de efeitos pelos pneus ----------
export class Effects {
  solid = new Particles(1800, false);
  soft = new Particles(1600, true);
  marks = new TireMarks();
  private acc = [0, 0, 0, 0];
  private tmpP = new V3(); private tmpV = new V3();
  constructor() {}
  r(a: number, b: number) { return a + Math.random() * (b - a); }

  update(veh: Vehicle, dt: number, wet: number, rain: number, cold: boolean) {
    const sp = Math.hypot(veh.v.x, veh.v.z);
    const back = new V3(veh.v.x, 0, veh.v.z).normalize().multiplyScalar(-1);
    const fwd = veh.forward(); fwd.y = 0; fwd.normalize();
    veh.wheels.forEach((w, i) => {
      if (!w.contact) return;
      const S = w.surf, P = S.p;
      const spinSlip = Math.abs(w.omega * veh.R - w.vf);
      const slipSpeed = Math.hypot(spinSlip * 0.8, w.vl);
      const energy = slipSpeed * 0.9 + sp * 0.18;
      const pud = S.puddle * wet;
      this.acc[i] += dt;
      const p = w.pc;
      const emitDir = (k: number) => this.tmpV.set(back.x * (sp * 0.22 + slipSpeed * 0.35) * this.r(0.4, 1.2) + this.r(-1, 1) * k, this.r(1.5, 4.5) * k, back.z * (sp * 0.22 + slipSpeed * 0.35) * this.r(0.4, 1.2) + this.r(-1, 1) * k);
      const n = (rate: number) => { const a = this.acc[i] * rate; const c = Math.floor(a); if (c > 0) this.acc[i] = 0; return Math.min(c, 6); };
      const spray = P.spray;
      if ((spray === 'mud') && energy > 1.5) {
        const c = n(18 * Math.min(energy, 20) * (0.4 + wet * 0.6) * (S.onRoad ? 1 : 0.5));
        for (let k = 0; k < c; k++) this.solid.emit(this.tmpP.set(p.x, p.y + 0.1, p.z), emitDir(1.2), [P.debris[0] * this.r(0.8, 1.3), P.debris[1] * this.r(0.8, 1.3), P.debris[2] * this.r(0.8, 1.3)], 0.95, this.r(0.05, 0.14), this.r(1.1, 2), 0, 11, 0.15);
        if (Math.random() < dt * 14 * Math.min(1, energy / 10)) this.soft.emit(this.tmpP.set(p.x, p.y + 0.2, p.z), emitDir(0.3), [P.debris[0] * 1.2, P.debris[1] * 1.2, P.debris[2] * 1.2], 0.25, 0.5, 1.2, 1.2, -0.4, 1.4);
      } else if (spray === 'gravel' && energy > 2) {
        const c = n(16 * Math.min(energy, 20));
        for (let k = 0; k < c; k++) this.solid.emit(this.tmpP.set(p.x, p.y + 0.05, p.z), emitDir(1), [0.55 * this.r(0.7, 1.2), 0.5 * this.r(0.7, 1.2), 0.44 * this.r(0.7, 1.2)], 0.9, this.r(0.025, 0.06), this.r(0.8, 1.4), 0, 11, 0.1);
        if (Math.random() < dt * 20 * Math.min(1, energy / 12)) this.soft.emit(this.tmpP.set(p.x, p.y + 0.15, p.z), emitDir(0.25), [0.6, 0.57, 0.5], 0.2 * (1 - wet * 0.6), 0.7, 1.6, 1.4, -0.2, 1.2);
      } else if (spray === 'dust' && energy > 2.5) {
        if (Math.random() < dt * 40 * Math.min(1, energy / 14) * (1 - wet * 0.7)) this.soft.emit(this.tmpP.set(p.x + this.r(-0.2, 0.2), p.y + 0.2, p.z + this.r(-0.2, 0.2)), emitDir(0.3), [Math.min(1, P.debris[0] * 1.3), Math.min(1, P.debris[1] * 1.3), Math.min(1, P.debris[2] * 1.3)], 0.32, this.r(0.9, 1.6), this.r(1.8, 3.2), this.r(1, 1.8), -0.3, 0.9);
        const c = n(9 * Math.min(energy, 16));
        for (let k = 0; k < c; k++) this.solid.emit(this.tmpP.set(p.x, p.y + 0.05, p.z), emitDir(0.7), [P.debris[0] * 0.8, P.debris[1] * 0.8, P.debris[2] * 0.8], 0.9, this.r(0.03, 0.07), this.r(0.7, 1.2), 0, 11, 0.2);
      } else if (spray === 'snow' && energy > 2) {
        if (Math.random() < dt * 55 * Math.min(1, energy / 12)) this.soft.emit(this.tmpP.set(p.x + this.r(-0.2, 0.2), p.y + 0.15, p.z + this.r(-0.2, 0.2)), emitDir(0.5), [0.95, 0.97, 1], 0.5, this.r(0.7, 1.6), this.r(1.5, 2.8), this.r(0.8, 1.6), 0.5, 1.1);
        const c = n(7 * Math.min(energy, 14));
        for (let k = 0; k < c; k++) this.solid.emit(this.tmpP.set(p.x, p.y + 0.05, p.z), emitDir(0.9), [0.95, 0.97, 1], 0.9, this.r(0.04, 0.09), this.r(0.9, 1.5), 0, 8, 0.2);
      }
      // água: poças, chuva, travessias
      const wetRoad = S.water ? 1 : Math.max(pud, S.p.id === 'asphalt' || S.bridge ? wet * 0.5 : 0);
      if (wetRoad > 0.2 && sp > 3 && !cold) {
        const amt = Math.min(1, sp / 18) * wetRoad * (S.water ? 2 : 1);
        if (Math.random() < dt * 70 * amt) this.soft.emit(this.tmpP.set(p.x + this.r(-0.2, 0.2), p.y + 0.1, p.z + this.r(-0.2, 0.2)), this.tmpV.set(back.x * sp * 0.15 + this.r(-1.5, 1.5) * (1 + (i % 2 ? 1 : -1) * 0.5), this.r(1, 3.5) * amt, back.z * sp * 0.15 + this.r(-1.5, 1.5)), [0.8, 0.85, 0.9], 0.38 * Math.min(1, amt + 0.2), this.r(0.4, 0.9), this.r(0.8, 1.6), this.r(0.6, 1.2), 3.5, 1.1);
        if (S.water || pud > 0.5) { const c = n(40 * amt); for (let k = 0; k < c; k++) this.solid.emit(this.tmpP.set(p.x, p.y + 0.1, p.z), this.tmpV.set(this.r(-3, 3) * (i % 2 ? 1 : -1), this.r(2, 6) * amt, this.r(-3, 3) + back.z * sp * 0.2), [0.85, 0.9, 0.95], 0.65, this.r(0.03, 0.07), this.r(0.6, 1.2), 0, 9.8, 0.1); }
      }
      // fumaça de pneu no asfalto
      if (P.id === 'asphalt' && w.slip > 2.2 && sp > 5 && Math.random() < dt * 40) this.soft.emit(this.tmpP.set(p.x, p.y + 0.1, p.z), this.tmpV.set(this.r(-0.3, 0.3), this.r(0.5, 1.2), this.r(-0.3, 0.3)), [0.8, 0.8, 0.8], 0.3, 0.6, 1.8, 1.2, -0.3, 1);
    });
    // impactos e pousos
    for (const im of veh.impacts) {
      const wp = im.local.clone().applyQuaternion(veh.q).add(veh.pos);
      const c = Math.floor(8 + im.mag * 30);
      for (let k = 0; k < c; k++) this.solid.emit(wp, this.tmpV.set(this.r(-4, 4), this.r(0, 5), this.r(-4, 4)), [0.5, 0.45, 0.35], 0.9, this.r(0.03, 0.09), this.r(0.6, 1.4), 0, 9.8, 0.2);
      for (let k = 0; k < 5; k++) this.soft.emit(wp, this.tmpV.set(this.r(-2, 2), this.r(0.5, 2.5), this.r(-2, 2)), [0.55, 0.5, 0.42], 0.4, this.r(0.8, 1.6), 2.2, 1.4, -0.3, 1.2);
    }
    if (veh.landing > 0.3 && Math.random() < 0.7) for (const w of veh.wheels) for (let k = 0; k < 4; k++) this.soft.emit(w.pc, this.tmpV.set(this.r(-3, 3), this.r(0.5, 2), this.r(-3, 3)), [w.surf.p.debris[0], w.surf.p.debris[1], w.surf.p.debris[2]], 0.4, this.r(0.8, 1.6), 1.8, 1.5, -0.2, 1.4);
    // fumaça do motor com dano
    if (veh.damage.front > 0.45 && Math.random() < dt * 25 * veh.damage.front) {
      const e = new V3(0, 0.45, 1.3).applyQuaternion(veh.q).add(veh.pos);
      this.soft.emit(e, this.tmpV.set(this.r(-0.3, 0.3), this.r(1, 2), this.r(-0.3, 0.3)), [0.25, 0.25, 0.25], 0.45, 0.5, 2.2, 1.3, -0.5, 0.5);
    }
    void fwd; void rain;
  }

  setView(px: number, fogC: THREE.Color, fogD: number, light: THREE.Color) {
    for (const p of [this.solid, this.soft]) {
      p.mat.uniforms.uPx.value = px; (p.mat.uniforms.uFogC.value as THREE.Color).copy(fogC); p.mat.uniforms.uFogD.value = fogD; (p.mat.uniforms.uLight.value as THREE.Color).copy(light);
    }
  }
}
