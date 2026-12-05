// AGENTE 2 + 8: material de terreno (sulcos, poças, lama, mistura de camadas) e streaming de chunks com LOD
import * as THREE from 'three';
import { World, Sample } from './world';
import { SURF, SurfParams } from './biomes';
import { terrainTexture, macroNoiseTexture } from './textures';
import { smoothstep } from './util';

export const CH = 64;
const RES = [64, 32, 16];

export interface TerrainUniforms {
  uTime: { value: number }; uWet: { value: number }; uPud: { value: number }; uRain: { value: number };
}

export function createTerrainMaterial(world: World, U: TerrainUniforms): THREE.MeshStandardMaterial {
  const B = world.biome;
  const ids = [B.roadA, B.roadB ?? B.roadA, B.vergeA, B.vergeB, B.rock];
  const ps: SurfParams[] = ids.map((i) => SURF[i]);
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  const tex = ps.map((p) => terrainTexture(p.tex));
  const sh = {
    uT0: { value: tex[0] }, uT1: { value: tex[1] }, uT2: { value: tex[2] }, uT3: { value: tex[3] }, uT4: { value: tex[4] },
    uNoise: { value: macroNoiseTexture() },
    uTint: { value: ps.map((p) => new THREE.Vector3(...p.tint)) },
    uLP: { value: ps.map((p) => new THREE.Vector4(p.scale, p.rough, p.wetSens, p.bump)) },
    uCenterGrass: { value: B.centerGrass },
    uMark: { value: B.roadA === 'asphalt' ? 1 : 0 },
    uSpill: { value: B.roadA === 'mud' || B.roadA === 'redMud' || B.roadB === 'mud' || B.roadB === 'redMud' ? 1 : B.roadA === 'asphalt' ? 0.3 : B.cold ? 0 : 0.7 },
    uRockStart: { value: B.terrain.rockStart },
    uVT0: { value: new THREE.Vector3(...B.vergeTintA) }, uVT1: { value: new THREE.Vector3(...B.vergeTintB) },
    uTime: U.uTime, uWet: U.uWet, uPud: U.uPud, uRain: U.uRain,
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sh);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aRoad; attribute vec4 aEx;
varying vec3 vWPos; varying vec4 vRoad; varying vec4 vEx; varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vWPos = position; vRoad = aRoad; vEx = aEx; vWN = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uT0,uT1,uT2,uT3,uT4,uNoise;
uniform vec3 uTint[5]; uniform vec4 uLP[5];
uniform float uWet,uPud,uTime,uRain,uCenterGrass,uRockStart,uMark,uSpill; uniform vec3 uVT0,uVT1;
varying vec3 vWPos; varying vec4 vRoad; varying vec4 vEx; varying vec3 vWN;
float gH; float gR; float gRough; float gPud; float gFade;
float hsh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec4 sampL(sampler2D t, vec2 p, float sc){
  vec4 a = texture2D(t, p/sc); vec4 b = texture2D(t, p/(sc*4.37)+vec2(.37,.11));
  return vec4(mix(a.rgb, b.rgb, 0.3), a.a*0.72+b.a*0.28);
}
vec3 bumpN(vec3 sp, vec3 sn, vec2 dH, float fd){
  vec3 sx = dFdx(sp), sy = dFdy(sp);
  vec3 R1 = cross(sy, sn), R2 = cross(sn, sx);
  float det = dot(sx, R1) * fd;
  vec3 g = sign(det) * (dH.x * R1 + dH.y * R2);
  return normalize(abs(det) * sn - g);
}`)
      .replace('#include <map_fragment>', `
vec2 wp = vWPos.xz;
float dist = length(vViewPosition);
vec4 nM = texture2D(uNoise, wp*0.0113);
vec4 nD = texture2D(uNoise, wp*0.047+vec2(.31,.77));
vec4 nF = texture2D(uNoise, wp*0.31);
vec4 l0 = sampL(uT0,wp,uLP[0].x), l1 = sampL(uT1,wp,uLP[1].x), l2 = sampL(uT2,wp,uLP[2].x), l3 = sampL(uT3,wp,uLP[3].x), l4 = sampL(uT4,wp,uLP[4].x);
float mixRoad = smoothstep(.35,.65, vRoad.z + (nD.g-.5)*.5);
vec3 cRoad = mix(l0.rgb*uTint[0], l1.rgb*uTint[1], mixRoad);
float hRoad = mix(l0.a*uLP[0].w, l1.a*uLP[1].w, mixRoad);
vec4 rp = mix(uLP[0], uLP[1], mixRoad);
float vm = smoothstep(.42,.58, vEx.y + (nD.b-.5)*.35);
vec3 cV = mix(l2.rgb*uTint[2]*uVT0, l3.rgb*uTint[3]*uVT1, vm) * (0.78+0.44*nM.r);
float hV = mix(l2.a*uLP[2].w, l3.a*uLP[3].w, vm);
vec4 vp = mix(uLP[2], uLP[3], vm);
float slope = 1.0 - normalize(vWN).y;
float rockW = smoothstep(uRockStart, uRockStart+.14, slope + (nD.r-.5)*.1);
vec3 bw = pow(abs(normalize(vWN)), vec3(4.)); bw /= (bw.x+bw.y+bw.z);
vec4 l4t = l4*bw.y + sampL(uT4, vWPos.zy, uLP[4].x)*bw.x + sampL(uT4, vWPos.xy, uLP[4].x)*bw.z;
cV = mix(cV, l4t.rgb*uTint[4]*(0.85+0.3*nM.g), rockW); hV = mix(hV, l4t.a*uLP[4].w, rockW); vp = mix(vp, uLP[4], rockW);
float cover = vEx.z * (1.0 - smoothstep(.45,.75,slope));
cV = mix(cV, vec3(.9,.93,1.)*(.9+.12*nF.r), cover); vp.y = mix(vp.y,.7,cover); hV = mix(hV, .03, cover);
float hw = vEx.w; float alat = abs(vRoad.x);
float edgeN = (nF.r-.5)*.8 + (nD.g-.5)*1.4;
float roadM = 1.0 - smoothstep(hw-0.45, hw+0.55, alat + edgeN*0.55);
float cg = uCenterGrass * (1.-smoothstep(.25,.8, alat+(nF.g-.5)*.5)) * smoothstep(.42,.66,nD.g);
float roadM2 = roadM*(1.0-cg*0.85);
// sulcos deixados por veiculos anteriores
float rutD = vRoad.w; float sA = vRoad.y;
float lat2 = vRoad.x + (texture2D(uNoise, vec2(sA*0.011,0.13)).r-.5)*0.8;
float rc = 0.93 + (texture2D(uNoise, vec2(sA*0.007,.4)).g-.5)*.2;
float dr = abs(abs(lat2)-rc);
float depthVar = 0.45 + texture2D(uNoise, vec2(sA*0.035,.8)).b*1.1;
float groove = exp(-dr*dr/0.05);
float berm = exp(-pow(dr-0.46,2.)/0.02)*0.32;
float dr2 = abs(abs(lat2+(nD.a-.5)*.6)-1.6);
float groove2 = exp(-dr2*dr2/0.12)*0.45;
float rutH = (-(groove+groove2) + berm + exp(-lat2*lat2/0.3)*0.22) * rutD * depthVar * roadM;
float shoulder = smoothstep(hw-1.7,hw-0.1,alat)*roadM;
rutH += shoulder * rutD * 0.35 * (nF.g-.3);
float spill = (1.0 - smoothstep(hw+0.2, hw+2.8, alat + (nF.r-.5)*1.4 + (nD.g-.5)*1.2)) * (1.0-roadM) * smoothstep(0.3,0.6,nD.b+(nF.g-.5)*.5) * uSpill;
cV = mix(cV, cRoad*0.72, spill*0.75);
vec3 col = mix(cV, cRoad, roadM2);
vec4 P = mix(vp, rp, roadM2);
P.y = mix(P.y, rp.y, spill*0.6);
float h = mix(hV, hRoad, roadM2) + rutH + spill*0.05*nF.b;
h += (texture2D(uNoise, wp*2.7).a - .5)*0.026 + (texture2D(uNoise, wp*7.3).g - .5)*0.008;
float paint = 0.;
if (uMark > 0.5) {
  float onA = (1.0 - mixRoad) * roadM;
  float edgeL = smoothstep(0.09, 0.04, abs(alat - (hw-0.6)));
  float centerL = smoothstep(0.1, 0.045, abs(vRoad.x)) * step(fract(vRoad.y/9.0), 0.38);
  float wear = smoothstep(0.3, 0.75, texture2D(uNoise, wp*0.8).r*0.6 + texture2D(uNoise, wp*3.1).g*0.5);
  paint = (edgeL + centerL) * wear * onA;
  col = mix(col, vec3(0.66,0.64,0.58), paint*0.85);
  h += paint*0.01;
}
float rutK = clamp(rutD*7.,0.,1.);
col *= 1.0 - (groove+groove2)*0.3*rutK*roadM;
col = mix(col, col*vec3(.8,.78,.74), shoulder*rutK*0.6);
float lowness = (groove+groove2)*rutK;
float pot = nD.r*.55 + nM.g*.45 + lowness*.55;
float pthr = mix(1.12, 0.52, uPud);
float cap = roadM*clamp(0.2+rutD*7.,0.,1.);
float pud = smoothstep(pthr, pthr+.08, pot)*cap;
float wetBand = smoothstep(pthr-.25, pthr, pot)*cap*uWet;
float wk = P.z;
col *= 1.0 - 0.45*uWet*wk;
col *= 1.0 - 0.32*wetBand;
col = mix(col, col*0.28 + vec3(.02,.018,.015), pud*0.9);
gRough = mix(P.y, 0.3, uWet*wk*(0.5+0.5*nF.b));
gRough = mix(gRough, 0.55, paint);
gRough = mix(gRough, 0.06, wetBand*0.6);
gRough = mix(gRough, 0.035, pud);
col *= mix(0.4, 1.0, vEx.x);
gH = h; gPud = pud; gFade = 1.0 - smoothstep(25.,160.,dist);
// ondulações de chuva nas poças
vec2 rq = wp*3.0; vec2 rcell = floor(rq); vec2 rf = fract(rq)-.5;
float rph = fract(uTime*1.1 + hsh(rcell));
vec2 roff = (vec2(hsh(rcell+7.), hsh(rcell+3.))-.5)*.5;
float rr = length(rf-roff);
gR = sin((rr-rph*.45)*60.) * smoothstep(.45,0.,abs(rr-rph*.45)*2.) * (1.-rph) * uRain * 0.004;
diffuseColor.rgb = col;
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', `
vec2 dH = vec2(dFdx(gH), dFdy(gH)) * gFade * (1.0 - gPud) + vec2(dFdx(gR), dFdy(gR)) * gPud;
normal = bumpN(-vViewPosition, normal, dH, faceDirection);
`);
  };
  mat.customProgramCacheKey = () => 'terrain';
  return mat;
}

interface Chunk { cx: number; cz: number; lod: number; mesh: THREE.Mesh }

export interface ChunkHooks {
  onCreate?: (cx: number, cz: number, dChunks: number) => void;
  onRemove?: (key: string) => void;
}

export class Terrain {
  group = new THREE.Group();
  chunks = new Map<string, Chunk>();
  private mat: THREE.MeshStandardMaterial;
  private S: Sample;
  private lastC = '';
  private wanted: { cx: number; cz: number; d: number }[] = [];
  R = 8;
  constructor(private world: World, U: TerrainUniforms, private hooks: ChunkHooks) {
    this.mat = createTerrainMaterial(world, U);
    this.S = { ok: false, d: 1e9, lat: 0, s: 0, i: 0, y: 0, hw: 3, mixB: 0, rut: 0, px: 0, pz: 0, th: 0, h: 0, deck: NaN, carve: 0 };
  }

  setR(r: number) { this.R = r; this.lastC = ''; }

  private desired(d: number, cur: number) {
    const th = [1.5, 3.5];
    const raw = d < th[0] ? 0 : d < th[1] ? 1 : 2;
    if (cur < 0 || raw === cur) return raw;
    if (raw < cur) return d < th[cur - 1] - 0.25 ? raw : cur;
    return d > th[cur] + 0.5 ? raw : cur;
  }

  private build(cx: number, cz: number, lod: number): THREE.Mesh {
    const w = this.world, S = this.S, n = RES[lod], step = CH / n, x0 = cx * CH, z0 = cz * CH;
    const m = n + 3;
    const hs = new Float32Array(m * m);
    const nv = (n + 1) * (n + 1), ns = 4 * (n + 1), tot = nv + ns;
    const pos = new Float32Array(tot * 3), nor = new Float32Array(tot * 3), road = new Float32Array(tot * 4), ex = new Float32Array(tot * 4);
    for (let j = -1; j <= n + 1; j++)
      for (let i = -1; i <= n + 1; i++) {
        const x = x0 + i * step, z = z0 + j * step;
        const interior = i >= 0 && i <= n && j >= 0 && j <= n;
        if (interior) {
          const h = w.sample(x, z, S);
          hs[(j + 1) * m + i + 1] = h;
          const k = j * (n + 1) + i;
          pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
          if (S.ok) { road[k * 4] = S.lat; road[k * 4 + 1] = S.s; road[k * 4 + 2] = S.mixB; road[k * 4 + 3] = S.rut; ex[k * 4 + 3] = S.hw; }
          else { road[k * 4] = 999; ex[k * 4 + 3] = 3; }
          const dEdge = S.ok ? S.d - S.hw : 999;
          const can = w.canopy(x, z) * smoothstep(3, 20, dEdge);
          ex[k * 4] = 1 - 0.6 * can;
          ex[k * 4 + 1] = w.vergeMix(x, z);
          ex[k * 4 + 2] = w.biome.cold && w.T.snowline === 0 ? 0 : w.snowCover(h);
        } else hs[(j + 1) * m + i + 1] = w.height(x, z);
      }
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const c = (j + 1) * m + i + 1;
        let nx = hs[c - 1] - hs[c + 1], nz = hs[c - m] - hs[c + m], ny = 2 * step;
        const l = Math.hypot(nx, ny, nz);
        const k = j * (n + 1) + i;
        nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l;
      }
    // saias para esconder rachaduras entre LODs
    const drop = [2.5, 5, 9][lod];
    const edges: number[][] = [[], [], [], []];
    for (let t = 0; t <= n; t++) { edges[0].push(t); edges[1].push(n * (n + 1) + t); edges[2].push(t * (n + 1)); edges[3].push(t * (n + 1) + n); }
    let sk = nv;
    const idx: number[] = [];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    for (const e of edges) {
      const base = sk;
      for (let t = 0; t < e.length; t++) {
        const o = e[t];
        pos[sk * 3] = pos[o * 3]; pos[sk * 3 + 1] = pos[o * 3 + 1] - drop; pos[sk * 3 + 2] = pos[o * 3 + 2];
        nor[sk * 3] = nor[o * 3]; nor[sk * 3 + 1] = nor[o * 3 + 1]; nor[sk * 3 + 2] = nor[o * 3 + 2];
        for (let q = 0; q < 4; q++) { road[sk * 4 + q] = road[o * 4 + q]; ex[sk * 4 + q] = ex[o * 4 + q]; }
        sk++;
      }
      for (let t = 0; t < e.length - 1; t++) idx.push(e[t], base + t, e[t + 1], e[t + 1], base + t, base + t + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aRoad', new THREE.BufferAttribute(road, 4));
    g.setAttribute('aEx', new THREE.BufferAttribute(ex, 4));
    g.setIndex(new THREE.BufferAttribute(tot > 65000 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  update(px: number, pz: number, budgetMs: number) {
    const pcx = Math.floor(px / CH), pcz = Math.floor(pz / CH);
    const ck = pcx + ',' + pcz;
    if (ck !== this.lastC) {
      this.lastC = ck;
      this.wanted = [];
      const R = this.R;
      for (let dz = -R; dz <= R; dz++)
        for (let dx = -R; dx <= R; dx++) {
          const d = Math.hypot(dx, dz);
          if (d <= R + 0.3) this.wanted.push({ cx: pcx + dx, cz: pcz + dz, d });
        }
      this.wanted.sort((a, b) => a.d - b.d);
      for (const [key, c] of this.chunks) {
        if (Math.hypot(c.cx - pcx, c.cz - pcz) > R + 1.6) {
          this.group.remove(c.mesh); c.mesh.geometry.dispose(); this.chunks.delete(key); this.hooks.onRemove?.(key);
        }
      }
    }
    const t0 = performance.now();
    let built = 0;
    for (const wc of this.wanted) {
      const key = wc.cx + ',' + wc.cz;
      const cur = this.chunks.get(key);
      const d = Math.hypot(wc.cx + 0.5 - px / CH, wc.cz + 0.5 - pz / CH);
      const lod = this.desired(d, cur ? cur.lod : -1);
      if (cur && cur.lod === lod) continue;
      const mesh = this.build(wc.cx, wc.cz, lod);
      if (cur) { this.group.remove(cur.mesh); cur.mesh.geometry.dispose(); }
      this.group.add(mesh);
      this.chunks.set(key, { cx: wc.cx, cz: wc.cz, lod, mesh });
      if (!cur) this.hooks.onCreate?.(wc.cx, wc.cz, d);
      built++;
      if (performance.now() - t0 > budgetMs) break;
    }
    return built;
  }

  /** carrega sincronamente a área ao redor do jogador (tela de carregamento) */
  pending(): number {
    let n = 0;
    for (const wc of this.wanted) if (!this.chunks.has(wc.cx + ',' + wc.cz)) n++;
    return n;
  }
}
