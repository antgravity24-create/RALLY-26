// AGENTE 8 (Rendering & Optimization): campos instanciados com LOD, afinamento por distância, vento e colisores
import * as THREE from 'three';
import { CH } from './terrain';

export interface Item { k: number; v: number; x: number; y: number; z: number; r: number; s: number; tx: number; tz: number; rk: number; c: number; sy?: number }
export interface KindDef {
  id: string;
  geos: (THREE.BufferGeometry | null)[][]; // [variante][lod]
  mat: THREE.Material | THREE.Material[];
  cap: [number, number];
  maxDist: number; lodDist: number; fadeStart: number;
  shadow: boolean;
  colliderR: number;
  colored?: boolean;
  noLod?: boolean;
  near?: boolean; // vegetação rasteira: gerada só perto
}
export interface FieldChunk { cx: number; cz: number; far: Item[]; near: Item[]; hasNear: boolean }

export const WIND = { uTime: { value: 0 }, uWind: { value: 0.5 } };

/** luz do sol em espaço de vista + cor, usado na translucidez das folhas (atualizado por Atmosphere) */
export const LEAFU = { uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(0, 0, 0) } };

/** injeta vento, variação de tom por instância, translucidez (folhas) e remove inversão de normais em faces traseiras */
export function foliageMaterial(m: THREE.MeshStandardMaterial, leaf = false) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WIND.uTime; sh.uniforms.uWind = WIND.uWind;
    sh.uniforms.uSunV = LEAFU.uSunV; sh.uniforms.uSunC = LEAFU.uSunC;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSway; uniform float uTime; uniform float uWind; varying float vTone;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
vec3 ip = vec3(instanceMatrix[3]);
#else
vec3 ip = vec3(0.);
#endif
vTone = 0.84 + 0.3*fract(sin(dot(ip.xz, vec2(12.9898,78.233)))*43758.5453);
float ph = uTime*1.5 + ip.x*0.13 + ip.z*0.11;
transformed += vec3(sin(ph)+0.5*sin(ph*2.3+position.y*0.3), 0., cos(ph*0.8+1.3)*0.7) * aSway * uWind * 0.35;
transformed.x += sin(uTime*6.0 + position.x*4.0 + position.z*3.0 + ip.x) * 0.025 * aSway * uWind;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTone; uniform vec3 uSunV; uniform vec3 uSunC;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTone;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
${leaf ? `{ vec3 lvd = normalize(vViewPosition); float trn = pow(clamp(dot(-lvd, uSunV), 0.0, 1.0), 2.6);
  totalEmissiveRadiance += diffuseColor.rgb * uSunC * trn * 0.5; }` : ''}`);
  };
  m.customProgramCacheKey = () => 'foliage' + (leaf ? 'L' : '');
}

export class Field {
  group = new THREE.Group();
  chunks = new Map<string, FieldChunk>();
  meshes: (THREE.InstancedMesh | null)[][][] = [];
  cnt: number[][][] = [];
  private dummy = new THREE.Object3D();
  private lastPos = new THREE.Vector3(1e9, 0, 0);
  private lastYaw = 0;
  private timer = 0;
  nearRadius = 3.2;
  stats = { drawn: 0, items: 0 };

  constructor(public kinds: KindDef[]) {
    kinds.forEach((kd, ki) => {
      this.meshes[ki] = []; this.cnt[ki] = [];
      kd.geos.forEach((lods, vi) => {
        this.meshes[ki][vi] = []; this.cnt[ki][vi] = [0, 0];
        lods.forEach((g, li) => {
          if (!g) { this.meshes[ki][vi][li] = null; return; }
          const im = new THREE.InstancedMesh(g, kd.mat, kd.cap[li]);
          im.frustumCulled = false;
          im.castShadow = kd.shadow && li === 0;
          im.receiveShadow = true;
          im.count = 0;
          if (kd.colored) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(kd.cap[li] * 3), 3);
          this.group.add(im);
          this.meshes[ki][vi][li] = im;
        });
      });
    });
  }

  setChunk(key: string, c: FieldChunk) { this.chunks.set(key, c); this.lastPos.set(1e9, 0, 0); }
  removeChunk(key: string) { this.chunks.delete(key); }

  update(dt: number, cam: THREE.Vector3, fwd: THREE.Vector3, force = false) {
    this.timer += dt;
    const moved = cam.distanceToSquared(this.lastPos);
    const yaw = Math.atan2(fwd.x, fwd.z);
    const dy = Math.abs(Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)));
    if (!force && !(this.timer > 0.2 && (moved > 16 || dy > 0.12)) && this.timer < 1) return;
    this.timer = 0; this.lastPos.copy(cam); this.lastYaw = yaw;
    for (const a of this.cnt) for (const b of a) { b[0] = 0; b[1] = 0; }
    const d = this.dummy;
    const ccx = cam.x / CH, ccz = cam.z / CH;
    let drawn = 0;
    for (const ch of this.chunks.values()) {
      const cd = Math.hypot(ch.cx + 0.5 - ccx, ch.cz + 0.5 - ccz);
      this.run(ch.far, cam, fwd, d);
      if (ch.hasNear && cd < this.nearRadius) this.run(ch.near, cam, fwd, d);
    }
    for (let ki = 0; ki < this.kinds.length; ki++)
      for (let vi = 0; vi < this.meshes[ki].length; vi++)
        for (let li = 0; li < 2; li++) {
          const m = this.meshes[ki][vi][li];
          if (!m) continue;
          const c = this.cnt[ki][vi][li];
          m.count = c; m.visible = c > 0;
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
          drawn += c;
        }
    this.stats.drawn = drawn;
  }

  private run(items: Item[], cam: THREE.Vector3, fwd: THREE.Vector3, d: THREE.Object3D) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const kd = this.kinds[it.k];
      const dx = it.x - cam.x, dz = it.z - cam.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > kd.maxDist * kd.maxDist) continue;
      const dist = Math.sqrt(d2);
      if (dist > kd.fadeStart) {
        const p = 1 - (dist - kd.fadeStart) / (kd.maxDist - kd.fadeStart);
        if (it.rk > p) continue;
      }
      if (dist > 55 && (dx * fwd.x + dz * fwd.z) < -0.3 * dist) continue;
      const lod = dist < kd.lodDist ? 0 : 1;
      const m = this.meshes[it.k][it.v][lod];
      if (!m) continue;
      const c = this.cnt[it.k][it.v];
      const idx = c[lod];
      if (idx >= kd.cap[lod]) continue;
      d.position.set(it.x, it.y, it.z);
      d.rotation.set(it.tx, it.r, it.tz, 'YXZ');
      d.scale.set(it.s, it.sy ?? it.s, it.s);
      d.updateMatrix();
      m.setMatrixAt(idx, d.matrix);
      if (it.c >= 0 && m.instanceColor) m.setColorAt(idx, this.tmpC.setHex(it.c));
      c[lod] = idx + 1;
    }
  }
  private tmpC = new THREE.Color();
}

// ---------- colisores circulares com hash espacial ----------
export interface Collider { x: number; z: number; r: number; y0: number; y1: number; hard: boolean }
export class Colliders {
  cells = new Map<number, Collider[]>();
  byChunk = new Map<string, { key: number; c: Collider }[]>();
  static K(cx: number, cz: number) { return (cx + 4096) * 8192 + (cz + 4096); }
  add(chunk: string, c: Collider) {
    const key = Colliders.K(Math.floor(c.x / 8), Math.floor(c.z / 8));
    let a = this.cells.get(key);
    if (!a) { a = []; this.cells.set(key, a); }
    a.push(c);
    let l = this.byChunk.get(chunk);
    if (!l) { l = []; this.byChunk.set(chunk, l); }
    l.push({ key, c });
  }
  remove(chunk: string) {
    const l = this.byChunk.get(chunk);
    if (!l) return;
    for (const { key, c } of l) {
      const a = this.cells.get(key);
      if (a) { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); }
    }
    this.byChunk.delete(chunk);
  }
  near(x: number, z: number, out: Collider[]) {
    out.length = 0;
    const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const arr = this.cells.get(Colliders.K(cx + a, cz + b));
      if (arr) for (const c of arr) out.push(c);
    }
    return out;
  }
}
