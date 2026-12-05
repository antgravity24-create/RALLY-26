// AGENTE 3 (Vegetation Specialist): árvores procedurais (troncos, galhos, raízes, folhas), pinheiros, palmeiras,
// arbustos, samambaias, troncos caídos, pedras — e distribuição natural por chunk
import * as THREE from 'three';
import { VegKind, VegRule } from './biomes';
import { World } from './world';
import { KindDef, Field, Colliders, Item, foliageMaterial } from './field';
import { CH } from './terrain';
import { barkTextures, leafTexture, leafNormal, BarkKind, LeafKind } from './foliage';
import { terrainTexture } from './textures';
import { mulberry32, hash2, Noise, clamp, GFX } from './util';

type C3 = [number, number, number];
const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);

export class GB {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; w: number[] = []; idx: number[] = [];
  H = 10; amp = 1;
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, col: C3, sw?: number) {
    const k = this.p.length / 3;
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(col[0], col[1], col[2]);
    const t = clamp(y / this.H, 0, 1);
    this.w.push(sw ?? t * t * this.amp);
    return k;
  }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
}

export function merge(bark: GB, leaf: GB | null): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const L = leaf && leaf.p.length ? leaf : null;
  const off = bark.p.length / 3;
  const cat = (a: number[], b?: number[]) => new Float32Array(b ? a.concat(b) : a);
  g.setAttribute('position', new THREE.BufferAttribute(cat(bark.p, L?.p), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(cat(bark.n, L?.n), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(cat(bark.u, L?.u), 2));
  g.setAttribute('color', new THREE.BufferAttribute(cat(bark.c, L?.c), 3));
  g.setAttribute('aSway', new THREE.BufferAttribute(cat(bark.w, L?.w), 1));
  const idx = bark.idx.concat(L ? L.idx.map((i) => i + off) : []);
  g.setIndex(idx);
  g.addGroup(0, bark.idx.length, 0);
  if (L) g.addGroup(bark.idx.length, L.idx.length, 1);
  g.computeBoundingSphere();
  return g;
}

function tube(g: GB, pts: THREE.Vector3[], radii: number[], sides: number, col: C3, _vTile = 1, jit = 0, cap = false, r?: () => number) {
  const n = pts.length;
  const t = new V3(), nrm = new V3(), bin = new V3();
  t.subVectors(pts[1], pts[0]).normalize();
  nrm.crossVectors(t, Math.abs(t.y) > 0.95 ? new V3(1, 0, 0) : UP).normalize();
  let len = 0;
  const base = g.p.length / 3;
  for (let i = 0; i < n; i++) {
    if (i > 0) len += pts[i].distanceTo(pts[i - 1]);
    if (i === 0) t.subVectors(pts[1], pts[0]); else if (i === n - 1) t.subVectors(pts[i], pts[i - 1]); else t.subVectors(pts[i + 1], pts[i - 1]);
    t.normalize();
    nrm.addScaledVector(t, -nrm.dot(t)).normalize();
    bin.crossVectors(t, nrm);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const dx = nrm.x * Math.cos(a) + bin.x * Math.sin(a), dy = nrm.y * Math.cos(a) + bin.y * Math.sin(a), dz = nrm.z * Math.cos(a) + bin.z * Math.sin(a);
      const rr = radii[i] * (1 + (jit ? jit * Math.sin(a * 5 + i * 1.7) * 0.5 + (r ? (r() - 0.5) * jit * 0.5 : 0) : 0));
      const sh = 0.8 + 0.2 * Math.cos(a);
      g.v(pts[i].x + dx * rr, pts[i].y + dy * rr, pts[i].z + dz * rr, dx, dy, dz, j / sides * 2, len / Math.max(0.35, radii[0] * 6.283 * 1.15), [col[0] * sh, col[1] * sh, col[2] * sh]);
    }
  }
  const row = sides + 1;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = base + i * row + j; g.quad(a, a + 1, a + 1 + row, a + row); }
  if (cap) {
    const c = g.v(pts[n - 1].x, pts[n - 1].y, pts[n - 1].z, t.x, t.y, t.z, 0.5, 0.5, [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7]);
    const last = base + (n - 1) * row;
    for (let j = 0; j < sides; j++) g.idx.push(c, last + j, last + j + 1);
  }
}

function card(g: GB, c: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, w: number, h: number, col: C3, cc: THREE.Vector3 | null, nMix: number, bottom = false, sw?: number) {
  const fn = new V3().crossVectors(right, up).normalize();
  const ks: number[] = [];
  const pts = [[-0.5, bottom ? 0 : -0.5], [0.5, bottom ? 0 : -0.5], [0.5, bottom ? 1 : 0.5], [-0.5, bottom ? 1 : 0.5]];
  const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const p = new V3(), nn = new V3();
  for (let i = 0; i < 4; i++) {
    p.copy(c).addScaledVector(right, pts[i][0] * w).addScaledVector(up, pts[i][1] * h);
    if (cc) { nn.subVectors(p, cc).normalize().multiplyScalar(nMix).addScaledVector(fn, (1 - nMix) * (fn.dot(nn.subVectors(p, cc)) < 0 ? -1 : 1)); } else nn.set(0, 1, 0).multiplyScalar(nMix).addScaledVector(fn, 1 - nMix);
    nn.normalize();
    ks.push(g.v(p.x, p.y, p.z, nn.x, nn.y, nn.z, uvs[i][0], uvs[i][1], col, sw));
  }
  g.quad(ks[0], ks[1], ks[2], ks[3]);
}

function strip(g: GB, pts: THREE.Vector3[], width: (t: number) => number, side: THREE.Vector3, col: C3, uAlong: boolean, up = true) {
  const ks: number[][] = [];
  const t = new V3(), nn = new V3();
  for (let i = 0; i < pts.length; i++) {
    const f = i / (pts.length - 1);
    if (i === 0) t.subVectors(pts[1], pts[0]); else if (i === pts.length - 1) t.subVectors(pts[i], pts[i - 1]); else t.subVectors(pts[i + 1], pts[i - 1]);
    nn.crossVectors(t, side).normalize(); if (nn.y < 0) nn.negate();
    if (up) nn.lerp(UP, 0.45).normalize();
    const w = width(f);
    const a = pts[i].clone().addScaledVector(side, w / 2), b = pts[i].clone().addScaledVector(side, -w / 2);
    ks.push([g.v(a.x, a.y, a.z, nn.x, nn.y, nn.z, uAlong ? f : 0, uAlong ? 0 : f, col), g.v(b.x, b.y, b.z, nn.x, nn.y, nn.z, uAlong ? f : 1, uAlong ? 1 : f, col)]);
  }
  for (let i = 0; i < ks.length - 1; i++) g.quad(ks[i][0], ks[i][1], ks[i + 1][1], ks[i + 1][0]);
}

const rv = (r: () => number, a: number, b: number) => a + r() * (b - a);
const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length) % a.length];
const randDir = (r: () => number) => new V3(r() - 0.5, (r() - 0.5) * 0.6, r() - 0.5).normalize();

function cluster(g: GB, pos: THREE.Vector3, size: number, cols: C3[], cc: THREE.Vector3, ccR: number, r: () => number, nCards = 3, flat = false, hang = false) {
  for (let i = 0; i < nCards; i++) {
    const n = i === 0 || flat ? new V3((r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5).normalize() : new V3(r() - 0.5, (r() - 0.5) * 0.5, r() - 0.5).normalize();
    const right = new V3().crossVectors(n, Math.abs(n.y) > 0.9 ? new V3(1, 0, 0) : UP).normalize();
    const up = new V3().crossVectors(n, right).normalize();
    if (hang) { up.set((r() - 0.5) * 0.3, -1, (r() - 0.5) * 0.3).normalize(); right.crossVectors(up, n).normalize(); }
    const c = pick(r, cols), d = pos.distanceTo(cc);
    const dn = clamp(d / ccR, 0, 1.1);
    const topK = clamp((pos.y - cc.y) / Math.max(1, ccR), -1, 1);
    const shade = (0.3 + 0.78 * Math.pow(dn, 0.85)) * (0.86 + 0.2 * topK);
    const k = (0.86 + 0.28 * r()) * shade;
    const sz = size * (0.8 + 0.4 * r());
    card(g, pos.clone().addScaledVector(randDir(r), size * 0.15), right, up, sz, sz, [c[0] * k, c[1] * k, c[2] * k], cc, 0.85, false);
  }
}

// ---------- árvores de folhas largas ----------
interface TreeP {
  H: [number, number]; R: number; crown: number; spread: number; levels: number; nb: number; roots: number; lean: number;
  cols: C3[]; leafSize: number; flat?: boolean; upward: number; bare?: boolean; droop?: number; hang?: boolean; vines?: boolean; bark: BarkKind;
}
const GREEN: C3[] = [[1.05, 1.18, 0.78], [1.25, 1.34, 0.76], [0.95, 1.1, 0.72], [1.4, 1.38, 0.7]];
const TREES: Record<string, TreeP> = {
  oak: { H: [14, 20], R: 0.5, crown: 0.28, spread: 0.55, levels: 2, nb: 8, roots: 6, lean: 0.4, cols: GREEN, leafSize: 3.4, upward: 0.4, bark: 'rough' },
  beech: { H: [18, 26], R: 0.42, crown: 0.4, spread: 0.4, levels: 2, nb: 7, roots: 5, lean: 0.25, cols: [[0.95, 1.2, 0.7], [1.1, 1.3, 0.7], [1.5, 1.15, 0.55]], leafSize: 3.2, upward: 0.6, bark: 'euca' },
  birch: { H: [11, 17], R: 0.22, crown: 0.38, spread: 0.3, levels: 2, nb: 7, roots: 0, lean: 0.6, cols: [[1.25, 1.5, 0.7], [1.45, 1.55, 0.62], [1.1, 1.35, 0.7]], leafSize: 2.2, upward: 0.7, bark: 'birch', droop: 0.3 },
  birchBare: { H: [10, 16], R: 0.2, crown: 0.3, spread: 0.3, levels: 3, nb: 8, roots: 0, lean: 0.6, cols: GREEN, leafSize: 1, upward: 0.7, bark: 'birch', bare: true, droop: 0.4 },
  deadTree: { H: [6, 11], R: 0.3, crown: 0.25, spread: 0.45, levels: 3, nb: 7, roots: 4, lean: 0.8, cols: GREEN, leafSize: 1, upward: 0.45, bark: 'dead', bare: true },
  acacia: { H: [5, 8], R: 0.3, crown: 0.55, spread: 0.85, levels: 2, nb: 6, roots: 3, lean: 1.2, cols: [[1.3, 1.3, 0.7], [1.15, 1.25, 0.65]], leafSize: 2.4, upward: 0.05, flat: true, bark: 'rough' },
  eucalypt: { H: [22, 30], R: 0.38, crown: 0.62, spread: 0.3, levels: 2, nb: 7, roots: 3, lean: 0.8, cols: [[1.2, 1.3, 1.05], [1.05, 1.2, 0.98], [1.35, 1.4, 1.0]], leafSize: 3.2, upward: 0.5, hang: true, bark: 'euca' },
  canopy: { H: [22, 30], R: 0.7, crown: 0.45, spread: 0.45, levels: 2, nb: 8, roots: 8, lean: 0.4, cols: [[0.95, 1.3, 0.7], [1.1, 1.4, 0.7], [0.8, 1.15, 0.62]], leafSize: 4.2, upward: 0.45, vines: true, bark: 'rough' },
  mangoTree: { H: [9, 13], R: 0.42, crown: 0.2, spread: 0.62, levels: 2, nb: 8, roots: 5, lean: 0.3, cols: [[0.82, 1.15, 0.6], [0.98, 1.28, 0.6], [0.72, 1.02, 0.56]], leafSize: 2.8, upward: 0.35, bark: 'rough' },
};
const LEAF_OF: Record<string, LeafKind> = { oak: 'broad', beech: 'broad', birch: 'broad', birchBare: 'broad', deadTree: 'broad', acacia: 'broad', eucalypt: 'euca', canopy: 'big', mangoTree: 'broad' };

function broadleaf(kind: string, r: () => number, detail: number): [GB, GB] {
  const P = TREES[kind];
  const bk = new GB(), lf = new GB();
  const H = rv(r, P.H[0], P.H[1]);
  bk.H = lf.H = H; bk.amp = 0.7; lf.amp = 1.1;
  const sides = detail > 0.6 ? 9 : 5;
  const top = H * 0.93;
  const bc: C3 = P.bark === 'birch' ? [1.05, 1.05, 1.0] : [1, 1, 1];
  const trunk: THREE.Vector3[] = [], radii: number[] = [];
  const lx = (r() - 0.5) * 2 * P.lean, lz = (r() - 0.5) * 2 * P.lean;
  const N = detail > 0.6 ? 8 : 4;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    trunk.push(new V3(lx * t * t * H * 0.06 + Math.sin(t * 5 + r()) * 0.05 * H * 0.1, t * top, lz * t * t * H * 0.06));
    radii.push(P.R * (1 - 0.8 * t) * (1 + 0.5 * Math.exp(-t * 16)));
  }
  tube(bk, trunk, radii, sides, bc, 1, 0.07, true, r);
  const at = (t: number) => { const f = t * N, i = Math.min(N - 1, Math.floor(f)); return trunk[i].clone().lerp(trunk[i + 1], f - i); };
  for (let i = 0; i < P.roots * (detail > 0.6 ? 1 : 0); i++) {
    const a = (i / P.roots) * 6.28 + r(), R = P.R, rl = R * rv(r, 2, 3.4);
    const d = new V3(Math.cos(a), 0, Math.sin(a));
    tube(bk, [d.clone().multiplyScalar(R * 0.3).setY(R * 1.6), d.clone().multiplyScalar(R * 1.2).setY(R * 0.55), d.clone().multiplyScalar(rl).setY(-0.1)], [R * 0.45, R * 0.28, R * 0.08], 5, bc, 1, 0.1, false, r);
  }
  const cc = new V3(trunk[N].x, H * (P.crown + (1 - P.crown) * 0.55), trunk[N].z);
  const crownR = H * P.spread * 0.9;
  const levels = detail > 0.6 ? P.levels : Math.max(1, P.levels - 1);
  const nb = Math.round(P.nb * (detail > 0.6 ? 1 : 0.7));
  const lsz = P.leafSize * (detail > 0.6 ? 1 : 1.5);
  const branch = (start: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, level: number) => {
    const pts = [start.clone()];
    const d = dir.clone();
    for (let s = 0; s < 3; s++) {
      d.add(randDir(r).multiplyScalar(0.28)); d.y += (P.flat ? 0.02 : 0.06) - (P.droop ?? 0.1) * 0.12;
      d.normalize();
      pts.push(pts[s].clone().addScaledVector(d, len / 3));
    }
    tube(bk, pts, [rad, rad * 0.75, rad * 0.5, rad * 0.2], detail > 0.6 ? 5 : 3, bc, 1, 0.05, false, r);
    if (level < levels) {
      const nc = level === 0 ? (detail > 0.6 ? 3 : 2) : 2;
      for (let c = 0; c < nc; c++) {
        const t = 0.35 + 0.6 * r(), pi = Math.min(2, Math.floor(t * 3));
        const sp = pts[pi].clone().lerp(pts[pi + 1], t * 3 - pi);
        const nd = d.clone().applyAxisAngle(randDir(r), rv(r, 0.6, 1.1)); if (!P.flat) nd.y = Math.abs(nd.y) * 0.5 + 0.15; nd.normalize();
        branch(sp, nd, len * rv(r, 0.5, 0.7), rad * 0.5, level + 1);
      }
      if (!P.bare && level === levels - 1) cluster(lf, pts[3], lsz, P.cols, cc, crownR, r, detail > 0.6 ? 3 : 2, P.flat, P.hang);
    } else if (!P.bare) {
      cluster(lf, pts[3], lsz, P.cols, cc, crownR, r, detail > 0.6 ? 3 : 2, P.flat, P.hang);
      if (detail > 0.6) cluster(lf, pts[2], lsz * 0.8, P.cols, cc, crownR, r, 2, P.flat, P.hang);
    }
  };
  for (let k = 0; k < nb; k++) {
    const trel = (k + r() * 0.8) / nb;
    const t = P.crown + (0.98 - P.crown) * trel;
    const a = k * 2.4 + r();
    const el = P.flat ? rv(r, 0.1, 0.35) : 0.2 + P.upward * (0.4 + 0.9 * trel);
    const dir = new V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const len = H * P.spread * (0.45 + 0.55 * Math.sin(Math.PI * (trel * 0.8 + 0.1))) * rv(r, 0.7, 1.2);
    branch(at(t), dir, len, Math.max(0.05, radii[Math.floor(t * N)] * 0.6), 0);
  }
  if (!P.bare) cluster(lf, at(1).add(new V3(0, 0.5, 0)), lsz * 1.1, P.cols, cc, crownR, r, 3, false, false);
  if (P.vines && detail > 0.6) for (let i = 0; i < 4; i++) { const a = r() * 6.28, rr = crownR * rv(r, 0.3, 0.8), y0 = H * rv(r, 0.5, 0.7); const base = new V3(Math.cos(a) * rr, y0, Math.sin(a) * rr); tube(bk, [base, base.clone().add(new V3(0.2, -y0 * 0.3, 0.1)), base.clone().add(new V3(0.1, -y0 * 0.6, -0.1)), base.clone().add(new V3(0, -y0 * 0.85, 0))], [0.04, 0.035, 0.03, 0.02], 3, [0.6, 0.8, 0.4], 1); }
  return [bk, lf];
}

// ---------- coníferas ----------
interface PineP { H: [number, number]; R: number; crown: number; tiers: number; per: number; blen: number; droop: number; snow: number; cols: C3[]; skip?: number }
const PINES: Record<string, PineP> = {
  pineTall: { H: [20, 30], R: 0.38, crown: 0.3, tiers: 20, per: 5, blen: 0.17, droop: 0.35, snow: 0, cols: [[1.25, 1.5, 1.1], [1.1, 1.4, 1.1], [1.4, 1.55, 1.05]] },
  spruce: { H: [16, 25], R: 0.35, crown: 0.12, tiers: 26, per: 6, blen: 0.17, droop: 0.55, snow: 0, cols: [[1.05, 1.35, 1.1], [0.9, 1.2, 1.0], [1.2, 1.45, 1.1]] },
  pineSnow: { H: [18, 26], R: 0.36, crown: 0.2, tiers: 24, per: 6, blen: 0.17, droop: 0.5, snow: 0.8, cols: [[1.05, 1.35, 1.15], [0.9, 1.2, 1.05]] },
  giantPine: { H: [32, 44], R: 0.5, crown: 0.58, tiers: 16, per: 4, blen: 0.15, droop: 0.3, snow: 0.2, cols: [[1.2, 1.45, 1.0], [1.05, 1.32, 0.95]], skip: 0.3 },
};
function pine(kind: string, r: () => number, detail: number): [GB, GB] {
  const P = PINES[kind];
  const bk = new GB(), lf = new GB();
  const H = rv(r, P.H[0], P.H[1]);
  bk.H = lf.H = H; bk.amp = 0.5; lf.amp = 0.9;
  const N = detail > 0.6 ? 7 : 3;
  const trunk: THREE.Vector3[] = [], radii: number[] = [];
  const lx = (r() - 0.5) * 1.2, lz = (r() - 0.5) * 1.2;
  for (let i = 0; i <= N; i++) { const t = i / N; trunk.push(new V3(lx * t * t * 0.8 + Math.sin(t * 4 + r()) * 0.1, t * H, lz * t * t * 0.8)); radii.push(Math.max(0.03, P.R * (1 - t * 0.97) * (1 + 0.4 * Math.exp(-t * 18)))); }
  tube(bk, trunk, radii, detail > 0.6 ? 8 : 4, kind === 'giantPine' ? [1.1, 0.85, 0.7] : [1, 1, 1], 1, 0.06, false, r);
  const at = (t: number) => { const f = t * N, i = Math.min(N - 1, Math.floor(f)); return trunk[i].clone().lerp(trunk[i + 1], f - i); };
  const tiers = Math.round(P.tiers * (detail > 0.6 ? 1 : 0.55));
  const per = detail > 0.6 ? P.per : Math.max(3, P.per - 2);
  for (let i = 0; i < tiers; i++) {
    const trel = i / tiers;
    const t = P.crown + (0.98 - P.crown) * trel;
    const L = H * P.blen * Math.pow(1 - trel * 0.93, 0.85) * (kind === 'giantPine' ? 1.1 : 1) + 0.5;
    for (let j = 0; j < per; j++) {
      if (P.skip && r() < P.skip) continue;
      const a = i * 2.4 + (j / per) * 6.283 + r() * 0.6;
      const dropv = P.droop * (0.4 + 0.6 * (1 - trel)) * rv(r, 0.7, 1.2);
      const dir = new V3(Math.cos(a), -dropv * 0.5, Math.sin(a)).normalize();
      const p0 = at(t), p1 = p0.clone().addScaledVector(dir, L * 0.5).add(new V3(0, L * 0.06, 0)), p2 = p0.clone().addScaledVector(dir, L).add(new V3(0, -dropv * L * 0.3, 0));
      if (detail > 0.6) tube(bk, [p0, p1, p2], [0.045 + L * 0.01, 0.03, 0.01], 3, [1, 0.9, 0.8], 1);
      const bd = p2.clone().sub(p0).normalize();
      const side = new V3().crossVectors(bd, UP).normalize();
      const nOut = new V3(dir.x, 0.65, dir.z).normalize();
      const snowK = P.snow * (0.55 + 0.45 * trel);
      const c0 = pick(r, P.cols);
      const col: C3 = [c0[0] + (1.9 - c0[0]) * snowK, c0[1] + (1.95 - c0[1]) * snowK, c0[2] + (1.95 - c0[2]) * snowK];
      const shade = 0.55 + 0.45 * Math.min(1, (t - P.crown) / (1 - P.crown) * 1.4 + 0.2);
      const cc: C3 = [col[0] * shade, col[1] * shade, col[2] * shade];
      const nCards = detail > 0.6 ? 2 : 1;
      for (let q = 0; q < nCards; q++) {
        const sd = q === 0 ? side : side.clone().applyAxisAngle(bd, 1.0 + r() * 0.3);
        const up = bd.clone();
        const ctr = p0.clone().addScaledVector(bd, L * 0.08);
        // cartão alongado ao longo do galho; textura: base (v=0) -> ponta (v=1)
        const ks: number[] = [];
        const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];
        for (const [cx, cy] of corners) {
          const w = L * (0.62 + 0.2 * cy);
          const pos = ctr.clone().addScaledVector(sd, cx * w).addScaledVector(up, cy * L * 1.0).add(new V3(0, -dropv * L * 0.25 * cy * cy, 0));
          ks.push(lf.v(pos.x, pos.y, pos.z, nOut.x, nOut.y, nOut.z, cx + 0.5, cy, cc));
        }
        lf.quad(ks[0], ks[1], ks[2], ks[3]);
      }
    }
  }
  // líder
  const tp = at(1);
  for (let q = 0; q < 2; q++) { const sd = new V3(Math.cos(q * 1.57), 0, Math.sin(q * 1.57)); card(lf, tp.clone().add(new V3(0, -H * 0.04, 0)), sd, UP, H * 0.035, H * 0.09, [1.3, 1.7, 1.1], null, 0.6, true); }
  return [bk, lf];
}

// ---------- palmeira / bananeira / cactos / agave ----------
function palm(r: () => number, detail: number): [GB, GB] {
  const bk = new GB(), lf = new GB();
  const H = rv(r, 7, 13); bk.H = lf.H = H; bk.amp = 0.6; lf.amp = 1.2;
  const trunk: THREE.Vector3[] = [], radii: number[] = [];
  const lx = (r() - 0.5) * 3, lz = (r() - 0.5) * 3;
  for (let i = 0; i <= 6; i++) { const t = i / 6; trunk.push(new V3(lx * t * t, t * H, lz * t * t)); radii.push(0.2 * (1 - t * 0.3) * (1 + 0.6 * Math.exp(-t * 14))); }
  tube(bk, trunk, radii, detail > 0.6 ? 8 : 4, [1, 1, 1], 1, 0.03, true, r);
  const top = trunk[6];
  const nf = detail > 0.6 ? 15 : 9;
  for (let i = 0; i < nf; i++) {
    const a = i * 2.4 + r() * 0.3, el = rv(r, 0.2, 1.0), L = rv(r, 3.4, 5.2);
    const dh = new V3(Math.cos(a), 0, Math.sin(a));
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 5; s++) { const t = s / 5; pts.push(top.clone().addScaledVector(dh, L * t * Math.cos(el)).add(new V3(0, L * t * Math.sin(el) - (0.55 + (1 - el) * 0.5) * L * t * t, 0))); }
    const side = new V3().crossVectors(dh, UP).normalize();
    strip(lf, pts, (t) => 1.9 * (1 - t * 0.35), side, [1.1, 1.4, 0.7], true);
  }
  return [bk, lf];
}
function banana(r: () => number): [GB, GB] {
  const bk = new GB(), lf = new GB(); bk.H = lf.H = 3; lf.amp = 1.3;
  const n = 7 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.4, el = rv(r, 0.7, 1.35), L = rv(r, 2, 3.3);
    const dh = new V3(Math.cos(a), 0, Math.sin(a));
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 4; s++) { const t = s / 4; pts.push(new V3(0, 0.1, 0).addScaledVector(dh, L * t * Math.cos(el) * 0.9).add(new V3(0, L * t * Math.sin(el) - 0.9 * L * t * t * 0.7, 0))); }
    strip(lf, pts, () => rv(r, 0.7, 0.95), new V3().crossVectors(dh, UP).normalize(), [1.1, 1.5, 0.8], false);
  }
  tube(bk, [new V3(0, 0, 0), new V3(0, 1.3, 0), new V3(0, 2, 0)], [0.12, 0.09, 0.06], 5, [0.6, 0.8, 0.3], 1);
  return [bk, lf];
}
function cactus(r: () => number, detail: number): [GB, GB] {
  const bk = new GB(); bk.H = 5; bk.amp = 0.1;
  const H = rv(r, 2.6, 5);
  const fl = (R: number) => R;
  const pts: THREE.Vector3[] = [], rad: number[] = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new V3(0, t * H, 0)); rad.push(fl(0.24) * (i === 6 ? 0.45 : i === 5 ? 0.85 : 1)); }
  const cg: C3 = [0.45, 0.7, 0.4];
  tube(bk, pts, rad, detail > 0.6 ? 12 : 6, cg, 3, 0.18, true, r);
  const arms = Math.floor(r() * 3.2);
  for (let a = 0; a < arms; a++) {
    const ang = r() * 6.28, y0 = H * rv(r, 0.3, 0.6), out = rv(r, 0.7, 1.2), up = rv(r, 0.9, 1.7);
    const d = new V3(Math.cos(ang), 0, Math.sin(ang));
    tube(bk, [new V3(0, y0, 0), d.clone().multiplyScalar(out * 0.6).setY(y0 + 0.1), d.clone().multiplyScalar(out).setY(y0 + 0.25), d.clone().multiplyScalar(out).setY(y0 + up * 0.5), d.clone().multiplyScalar(out).setY(y0 + up)], [0.15, 0.14, 0.14, 0.13, 0.06], detail > 0.6 ? 10 : 5, cg, 3, 0.18, true, r);
  }
  return [bk, new GB()];
}
function agave(r: () => number): [GB, GB] {
  const bk = new GB(); bk.H = 1.5; bk.amp = 0.3;
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, el = 0.35 + (i / n) * 1.0 + r() * 0.15, L = 0.9 * (1 - (i / n) * 0.45) + r() * 0.2;
    const dh = new V3(Math.cos(a), 0, Math.sin(a));
    const side = new V3().crossVectors(dh, UP).normalize();
    const pts = [0, 0.33, 0.66, 1].map((t) => new V3(0, 0.1, 0).addScaledVector(dh, L * t * Math.cos(el)).add(new V3(0, L * t * Math.sin(el) - 0.35 * L * t * t, 0)));
    strip(bk, pts, (t) => 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.25)) * (1 - t * 0.8), side, [0.5 + r() * 0.1, 0.78, 0.7], true);
  }
  return [bk, new GB()];
}

// ---------- plantas rasteiras ----------
function tuft(r: () => number, h: number, w: number, n: number, cols: C3[], dry = false): [GB, GB] {
  const bk = new GB(), lf = new GB(); bk.H = lf.H = h; lf.amp = 1.4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI + r() * 0.4;
    const right = new V3(Math.cos(a), 0, Math.sin(a));
    const c = pick(r, cols);
    card(lf, new V3((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3), right, UP.clone().add(new V3((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3)).normalize(), w * rv(r, 0.8, 1.2), h * rv(r, 0.7, 1.2), c, null, dry ? 0.5 : 0.7, true);
  }
  return [bk, lf];
}
function fern(r: () => number): [GB, GB] {
  const bk = new GB(), lf = new GB(); bk.H = lf.H = 1; lf.amp = 1.3;
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.3, el = rv(r, 0.5, 1.1), L = rv(r, 0.9, 1.5);
    const dh = new V3(Math.cos(a), 0, Math.sin(a));
    const pts = [0, 0.3, 0.6, 1].map((t) => new V3(0, 0.05, 0).addScaledVector(dh, L * t * Math.cos(el)).add(new V3(0, L * t * Math.sin(el) - 0.6 * L * t * t, 0)));
    strip(lf, pts, () => L * 0.5, new V3().crossVectors(dh, UP).normalize(), [1.1 + r() * 0.5, 1.6 + r() * 0.4, 0.8], false);
  }
  return [bk, lf];
}
function bush(r: () => number, size: number, cols: C3[], flat: boolean): [GB, GB] {
  const bk = new GB(), lf = new GB(); bk.H = lf.H = size * 1.4; lf.amp = 1.2; bk.amp = 0.3;
  const cc = new V3(0, size * 0.5, 0);
  for (let i = 0; i < 6; i++) { const a = r() * 6.28; tube(bk, [new V3(0, 0, 0), new V3(Math.cos(a) * size * 0.3, size * 0.5, Math.sin(a) * size * 0.3), new V3(Math.cos(a) * size * 0.55, size * 0.9, Math.sin(a) * size * 0.55)], [0.04, 0.03, 0.015], 3, [0.8, 0.7, 0.6], 1); }
  for (let i = 0; i < 12; i++) { const a = r() * 6.28, rr = Math.sqrt(r()) * size * 0.65; cluster(lf, new V3(Math.cos(a) * rr, size * (0.2 + r() * 0.75), Math.sin(a) * rr), size * 0.7, cols, cc, size * 0.9, r, 2, flat); }
  return [bk, lf];
}
function sapling(r: () => number): [GB, GB] {
  const bk = new GB(), lf = new GB(); const H = rv(r, 1.8, 3); bk.H = lf.H = H; lf.amp = 1.3; bk.amp = 0.5;
  tube(bk, [new V3(0, 0, 0), new V3(0.1, H * 0.5, 0), new V3(0, H, 0.05)], [0.04, 0.03, 0.01], 4, [1, 1, 1], 1);
  const cc = new V3(0, H * 0.7, 0);
  for (let i = 0; i < 6; i++) { const a = r() * 6.28; cluster(lf, new V3(Math.cos(a) * 0.4, H * (0.4 + r() * 0.6), Math.sin(a) * 0.4), 0.9, GREEN, cc, H, r, 2); }
  return [bk, lf];
}
function cypress(r: () => number, detail: number): [GB, GB] {
  const bk = new GB(), lf = new GB(); const H = rv(r, 10, 16); bk.H = lf.H = H; lf.amp = 1; bk.amp = 0.4;
  tube(bk, [new V3(0, 0, 0), new V3(0, H * 0.5, 0), new V3(0, H * 0.9, 0)], [0.25, 0.14, 0.03], 5, [1, 1, 1], 1);
  const cc = new V3(0, H * 0.5, 0);
  const n = detail > 0.6 ? 42 : 18;
  for (let i = 0; i < n; i++) {
    const t = 0.08 + 0.9 * (i / n), R = 1.5 * Math.sin(Math.PI * Math.pow(t, 0.7)) * 0.9 + 0.2, a = i * 2.4;
    cluster(lf, new V3(Math.cos(a) * R * 0.6, t * H, Math.sin(a) * R * 0.6), (1.9 + R * 0.8) * (detail > 0.6 ? 1 : 1.6), [[0.9, 1.15, 0.8], [0.7, 1, 0.7]], cc, H * 0.5, r, 2);
  }
  return [bk, lf];
}

// ---------- troncos, tocos, galhos, pedras ----------
function logGeo(r: () => number): [GB, GB] {
  const bk = new GB(); bk.H = 4; bk.amp = 0;
  const L = rv(r, 3, 7), R = rv(r, 0.2, 0.4);
  const pts = [0, 1, 2, 3].map((i) => new V3(-L / 2 + (L * i) / 3, R * 0.8 + Math.sin(i + r()) * 0.05, (i - 1.5) * 0.04 * r()));
  tube(bk, pts, [R * 1.05, R, R * 0.95, R * 0.9], 8, [0.9, 0.9, 0.85], 1, 0.08, true, r);
  tube(bk, pts.slice().reverse().slice(0, 2).map((p) => p.clone()), [R, R], 3, [0.5, 0.4, 0.3], 1, 0, true);
  for (let i = 0; i < 2; i++) { const x = rv(r, -L / 3, L / 3); tube(bk, [new V3(x, R * 1.1, 0), new V3(x + 0.2, R * 1.9, 0.3 * (i ? 1 : -1))], [0.05, 0.02], 4, [0.8, 0.75, 0.7], 1); }
  return [bk, new GB()];
}
function stumpGeo(r: () => number): [GB, GB] {
  const bk = new GB(); bk.H = 1; bk.amp = 0;
  const R = rv(r, 0.3, 0.5), H = rv(r, 0.4, 1.0);
  tube(bk, [new V3(0, -0.1, 0), new V3(0, H * 0.4, 0), new V3(0, H, 0)], [R * 1.4, R * 1.0, R * 0.85 * (0.8 + r() * 0.3)], 9, [0.95, 0.9, 0.85], 1, 0.15, true, r);
  for (let i = 0; i < 4; i++) { const a = r() * 6.28; const d = new V3(Math.cos(a), 0, Math.sin(a)); tube(bk, [d.clone().multiplyScalar(R * 0.5).setY(0.3), d.clone().multiplyScalar(R * 1.3).setY(0.1), d.clone().multiplyScalar(R * 2.2).setY(-0.05)], [R * 0.3, R * 0.2, R * 0.06], 4, [1, 1, 1], 1); }
  return [bk, new GB()];
}
function brokenGeo(r: () => number): [GB, GB] {
  const bk = new GB(); bk.H = 9; bk.amp = 0;
  const H = rv(r, 5, 9), R = rv(r, 0.3, 0.5);
  const lean = (r() - 0.5) * 1.2;
  const pts = [0, 1, 2, 3, 4].map((i) => new V3(lean * (i / 4) * (i / 4), (H * i) / 4, 0));
  tube(bk, pts, [R * 1.3, R, R * 0.9, R * 0.8, R * 0.7], 8, [0.95, 0.9, 0.85], 1, 0.1, false, r);
  const topP = pts[4];
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28, h = rv(r, 0.4, 1.8); const b = topP.clone().add(new V3(Math.cos(a) * R * 0.6, 0, Math.sin(a) * R * 0.6)); tube(bk, [b, b.clone().add(new V3(-Math.cos(a) * R * 0.3, h, -Math.sin(a) * R * 0.3))], [R * 0.25, 0.01], 3, [0.85, 0.75, 0.6], 1); }
  const L = rv(r, 3, 5);
  tube(bk, [new V3(2, 0.3, 1), new V3(2 + L * 0.5, 0.35, 1.5), new V3(2 + L, 0.3, 2)], [R * 0.8, R * 0.7, R * 0.5], 7, [0.85, 0.82, 0.75], 1, 0.1, true, r);
  return [bk, new GB()];
}
function branchesGeo(r: () => number): [GB, GB] {
  const bk = new GB(); bk.H = 1; bk.amp = 0;
  for (let i = 0; i < 8; i++) { const a = r() * 3.14, L = rv(r, 0.8, 2.2); const x = (r() - 0.5) * 0.8, z = (r() - 0.5) * 0.8; const d = new V3(Math.cos(a), 0, Math.sin(a)); tube(bk, [new V3(x, 0.05, z), new V3(x + d.x * L * 0.5, 0.09 + r() * 0.1, z + d.z * L * 0.5), new V3(x + d.x * L, 0.05, z + d.z * L)], [0.03, 0.025, 0.012], 4, [0.9, 0.8, 0.7], 1); }
  return [bk, new GB()];
}
const rockNoise = new Noise(77);
function rockGeo(r: () => number, big: boolean, tint: C3, snow: boolean, moss: boolean): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, big ? 3 : 2);
  const p = g.attributes.position;
  const sx = rv(r, 0.8, 1.5), sy = rv(r, 0.5, 0.9), sz = rv(r, 0.8, 1.4), ph = r() * 40;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = rockNoise.fbm(x * 1.4 + ph, y * 1.4 + z * 0.7, 3) * 0.5 + rockNoise.perlin(x * 4 + ph, z * 4 - y * 3) * 0.1;
    const k = 1 + n;
    x *= k * sx; y *= k * sy; z *= k * sz;
    p.setXYZ(i, x, Math.max(y, -0.35 * sy) , z);
  }
  g.computeVertexNormals();
  const col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2), nrm = g.attributes.normal, sw = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const ny = nrm.getY(i), ax = Math.abs(nrm.getX(i)), az = Math.abs(nrm.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(ny) > ax && Math.abs(ny) > az) { uv[i * 2] = x * 0.35; uv[i * 2 + 1] = z * 0.35; } else if (ax > az) { uv[i * 2] = z * 0.35; uv[i * 2 + 1] = y * 0.35; } else { uv[i * 2] = x * 0.35; uv[i * 2 + 1] = y * 0.35; }
    const up = clamp((ny - 0.45) / 0.45, 0, 1), v = 0.8 + 0.4 * rockNoise.perlin(x * 3, z * 3 + y);
    let cr = tint[0] * v, cg = tint[1] * v, cb = tint[2] * v;
    if (moss) { const m = up * 0.65; cr += (0.3 - cr) * m; cg += (0.55 - cg) * m; cb += (0.2 - cb) * m; }
    if (snow) { const m = clamp(up * 1.3, 0, 1); cr += (2 - cr) * m; cg += (2 - cg) * m; cb += (2.1 - cb) * m; }
    col[i * 3] = cr; col[i * 3 + 1] = cg; col[i * 3 + 2] = cb;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
  g.computeBoundingSphere();
  return g;
}

// ---------- registro de espécies ----------
interface Def {
  variants: number; leaf: LeafKind | null; bark: BarkKind | null;
  build: (r: () => number, detail: number, vi: number) => [GB, GB] | THREE.BufferGeometry;
  cap: [number, number]; maxDist: number; lodDist: number; fadeStart: number; shadow: boolean; col: number; near?: boolean; noLod?: boolean; plain?: boolean; rock?: boolean;
}
const treeDef = (k: string, col: number, o: Partial<Def> = {}): Def => ({ variants: 3, leaf: LEAF_OF[k] ?? 'broad', bark: TREES[k].bark, build: (r, d) => broadleaf(k, r, d), cap: [90, 900], maxDist: 360, lodDist: 90, fadeStart: 150, shadow: true, col, ...o });
const pineDef = (k: string, col: number, o: Partial<Def> = {}): Def => ({ variants: 3, leaf: 'needle', bark: 'pine', build: (r, d) => pine(k, r, d), cap: [90, 1000], maxDist: 380, lodDist: 90, fadeStart: 160, shadow: true, col, ...o });
const DEFS: Record<VegKind, Def> = {
  oak: treeDef('oak', 0.55), beech: treeDef('beech', 0.45), birch: treeDef('birch', 0.22), birchBare: treeDef('birchBare', 0.2), deadTree: treeDef('deadTree', 0.3),
  acacia: treeDef('acacia', 0.3), eucalypt: treeDef('eucalypt', 0.38), canopy: treeDef('canopy', 0.8), mangoTree: treeDef('mangoTree', 0.42),
  pineTall: pineDef('pineTall', 0.38), spruce: pineDef('spruce', 0.35), pineSnow: pineDef('pineSnow', 0.36), giantPine: pineDef('giantPine', 0.5),
  palm: { variants: 3, leaf: 'frond', bark: 'palm', build: (r, d) => palm(r, d), cap: [60, 300], maxDist: 280, lodDist: 80, fadeStart: 120, shadow: true, col: 0.22 },
  banana: { variants: 2, leaf: 'banana', bark: 'rough', build: (r) => banana(r), cap: [250, 0], maxDist: 100, lodDist: 100, fadeStart: 55, shadow: false, col: 0, near: true, noLod: true },
  cactus: { variants: 3, leaf: null, bark: null, build: (r, d) => cactus(r, d), cap: [60, 200], maxDist: 220, lodDist: 70, fadeStart: 110, shadow: true, col: 0.28, plain: true },
  agave: { variants: 2, leaf: null, bark: null, build: (r) => agave(r), cap: [120, 0], maxDist: 130, lodDist: 130, fadeStart: 70, shadow: false, col: 0, plain: true, noLod: true },
  cypress: { variants: 3, leaf: 'cypress', bark: 'rough', build: (r, d) => cypress(r, d), cap: [60, 300], maxDist: 320, lodDist: 90, fadeStart: 140, shadow: true, col: 0.3 },
  scrub: { variants: 2, leaf: 'broad', bark: 'dead', build: (r) => bush(r, 0.9, [[0.9, 1.1, 0.55], [1.1, 1.2, 0.6]], false), cap: [200, 0], maxDist: 130, lodDist: 130, fadeStart: 60, shadow: false, col: 0, noLod: true },
  fern: { variants: 3, leaf: 'fern', bark: null, build: (r) => fern(r), cap: [500, 0], maxDist: 75, lodDist: 75, fadeStart: 35, shadow: false, col: 0, near: true, noLod: true },
  grassTuft: { variants: 2, leaf: 'grass', bark: null, build: (r) => tuft(r, 0.6, 0.6, 4, [[1.2, 1.5, 0.8], [1.5, 1.6, 0.7]]), cap: [900, 0], maxDist: 55, lodDist: 55, fadeStart: 25, shadow: false, col: 0, near: true, noLod: true },
  tallGrass: { variants: 2, leaf: 'grass', bark: null, build: (r) => tuft(r, 1.2, 0.9, 4, [[1.9, 1.6, 0.8], [1.6, 1.7, 0.7]], true), cap: [700, 0], maxDist: 85, lodDist: 85, fadeStart: 40, shadow: false, col: 0, near: true, noLod: true },
  meadow: { variants: 2, leaf: 'meadow', bark: null, build: (r) => tuft(r, 0.7, 0.7, 4, [[1.2, 1.5, 0.8], [1.4, 1.6, 0.75]]), cap: [800, 0], maxDist: 60, lodDist: 60, fadeStart: 28, shadow: false, col: 0, near: true, noLod: true },
  reeds: { variants: 2, leaf: 'grass', bark: null, build: (r) => tuft(r, 1.8, 0.9, 5, [[1.4, 1.6, 0.8]]), cap: [300, 0], maxDist: 90, lodDist: 90, fadeStart: 45, shadow: false, col: 0, near: true, noLod: true },
  bush: { variants: 3, leaf: 'broad', bark: 'dead', build: (r) => bush(r, 1.2, GREEN, false), cap: [250, 0], maxDist: 140, lodDist: 140, fadeStart: 70, shadow: false, col: 0, near: true, noLod: true },
  dryBush: { variants: 2, leaf: 'dry', bark: 'dead', build: (r) => tuft(r, 0.9, 1.1, 5, [[1.5, 1.3, 0.8], [1.3, 1.1, 0.7]], true), cap: [300, 0], maxDist: 150, lodDist: 150, fadeStart: 70, shadow: false, col: 0, noLod: true },
  snowBush: { variants: 2, leaf: 'broad', bark: 'dead', build: (r) => bush(r, 1.1, [[1.7, 1.8, 1.9], [1.5, 1.7, 1.8], [0.9, 1.1, 0.8]], false), cap: [250, 0], maxDist: 110, lodDist: 110, fadeStart: 55, shadow: false, col: 0, noLod: true },
  sapling: { variants: 2, leaf: 'broad', bark: 'birch', build: (r) => sapling(r), cap: [200, 0], maxDist: 110, lodDist: 110, fadeStart: 55, shadow: false, col: 0, near: true, noLod: true },
  log: { variants: 3, leaf: null, bark: 'rough', build: (r) => logGeo(r), cap: [60, 0], maxDist: 130, lodDist: 130, fadeStart: 70, shadow: true, col: 0.3, noLod: true },
  stump: { variants: 2, leaf: null, bark: 'rough', build: (r) => stumpGeo(r), cap: [60, 0], maxDist: 110, lodDist: 110, fadeStart: 60, shadow: true, col: 0.4, noLod: true },
  brokenTree: { variants: 2, leaf: null, bark: 'rough', build: (r) => brokenGeo(r), cap: [30, 0], maxDist: 220, lodDist: 220, fadeStart: 120, shadow: true, col: 0.38, noLod: true },
  branches: { variants: 2, leaf: null, bark: 'dead', build: (r) => branchesGeo(r), cap: [200, 0], maxDist: 60, lodDist: 60, fadeStart: 30, shadow: false, col: 0, near: true, noLod: true },
  rockSmall: { variants: 3, leaf: null, bark: null, rock: true, build: (r) => rockGeo(r, false, [0.8, 0.78, 0.74], false, true), cap: [250, 0], maxDist: 130, lodDist: 130, fadeStart: 70, shadow: false, col: 0, noLod: true },
  rockBig: { variants: 3, leaf: null, bark: null, rock: true, build: (r) => rockGeo(r, true, [0.8, 0.78, 0.74], false, true), cap: [90, 0], maxDist: 280, lodDist: 280, fadeStart: 150, shadow: true, col: 0.8, noLod: true },
  rockDark: { variants: 3, leaf: null, bark: null, rock: true, build: (r) => rockGeo(r, true, [0.28, 0.27, 0.27], false, false), cap: [120, 0], maxDist: 280, lodDist: 280, fadeStart: 150, shadow: true, col: 0.8, noLod: true },
};

const matCache = new Map<string, THREE.Material>();
function barkMat(kind: BarkKind, tint: THREE.Color): THREE.Material {
  const key = 'b' + kind;
  let m = matCache.get(key);
  if (!m) {
    const t = barkTextures(kind);
    const mm = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, normalScale: new THREE.Vector2(1.25, 1.25), vertexColors: true, roughness: 0.96, color: tint, envMapIntensity: 0.6 });
    foliageMaterial(mm);
    m = mm; matCache.set(key, m);
  }
  return m;
}
function leafMat(kind: LeafKind, tint: THREE.Color): THREE.Material {
  const key = 'l' + kind;
  let m = matCache.get(key);
  if (!m) {
    const ln = leafNormal(kind);
    const mm = new THREE.MeshStandardMaterial({ map: leafTexture(kind), ...(ln ? { normalMap: ln, normalScale: new THREE.Vector2(0.8, 0.8) } : {}), alphaTest: 0.4, alphaToCoverage: GFX.a2c, side: THREE.DoubleSide, vertexColors: true, roughness: 0.68, color: tint, envMapIntensity: 0.55 });
    foliageMaterial(mm, true);
    m = mm; matCache.set(key, m);
  }
  return m;
}
function plainMat(): THREE.Material {
  let m = matCache.get('plain');
  if (!m) { const mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }); foliageMaterial(mm); m = mm; matCache.set('plain', m); }
  return m;
}
function rockMat(): THREE.Material {
  let m = matCache.get('rock');
  if (!m) { m = new THREE.MeshStandardMaterial({ map: terrainTexture('rock'), vertexColors: true, roughness: 0.88 }); matCache.set('rock', m); }
  return m;
}
export function clearMatCache() { matCache.clear(); }

export function buildVegKinds(world: World): { kinds: KindDef[]; index: Map<VegKind, number> } {
  clearMatCache();
  const B = world.biome;
  const tint = new THREE.Color(B.treeTint[0], B.treeTint[1], B.treeTint[2]);
  const white = new THREE.Color(1, 1, 1);
  const kinds: KindDef[] = [], index = new Map<VegKind, number>();
  const used = new Set(B.veg.map((v) => v.kind));
  used.forEach((k) => {
    const d = DEFS[k];
    const snowRock = B.cold && (k === 'rockBig' || k === 'rockSmall');
    const geos: (THREE.BufferGeometry | null)[][] = [];
    for (let v = 0; v < d.variants; v++) {
      const row: (THREE.BufferGeometry | null)[] = [];
      for (let lod = 0; lod < 2; lod++) {
        if (lod === 1 && d.noLod) { row.push(null); continue; }
        const r = mulberry32(k.length * 977 + v * 131 + B.seed + (lod ? 0 : 0));
        let gg: any;
        if (d.rock) { const rr = mulberry32(v * 31 + k.length * 7 + 3); const bb = (DEFS[k].build as any)(rr, 1, v); gg = bb; if (snowRock) gg = rockGeo(mulberry32(v * 31 + k.length * 7 + 3), k === 'rockBig', [0.8, 0.78, 0.74], true, false); } else {
          const res = d.build(r, lod === 0 ? 1 : 0.35, v) as [GB, GB];
          gg = merge(res[0], res[1]);
        }
        row.push(gg);
      }
      geos.push(row);
    }
    let mat: THREE.Material | THREE.Material[];
    if (d.rock) mat = rockMat();
    else if (d.plain) mat = plainMat();
    else {
      const bm = barkMat(d.bark ?? 'rough', k === 'birch' || k === 'birchBare' || k === 'sapling' ? white : white);
      mat = d.leaf ? [bm, leafMat(d.leaf, d.leaf === 'frond' || d.leaf === 'banana' || d.leaf === 'fern' || d.leaf === 'grass' || d.leaf === 'meadow' ? white : tint)] : [bm, bm];
    }
    index.set(k, kinds.length);
    kinds.push({ id: k, geos, mat, cap: d.cap, maxDist: d.maxDist, lodDist: d.lodDist, fadeStart: d.fadeStart, shadow: d.shadow, colliderR: d.col, near: d.near, noLod: d.noLod });
  });
  return { kinds, index };
}

export interface PropSource { itemsFor(cx: number, cz: number): Item[]; collidersFor?(cx: number, cz: number): { x: number; z: number; r: number; y0: number; y1: number; hard: boolean }[] }

export class Vegetation {
  private S = { ok: false, d: 1e9, lat: 0, s: 0, i: 0, y: 0, hw: 3, mixB: 0, rut: 0, px: 0, pz: 0, th: 0, h: 0, deck: NaN, carve: 0 };
  private nrm = { x: 0, y: 1, z: 0 };
  chunkInfo = new Map<string, { cx: number; cz: number; hasNear: boolean }>();
  count = 0;
  constructor(private world: World, private field: Field, private col: Colliders, private index: Map<VegKind, number>, private props: PropSource) {}

  private gen(cx: number, cz: number, wantNear: boolean, wantFar: boolean, far: Item[], near: Item[], key: string) {
    const w = this.world, S = this.S;
    const rules = w.biome.veg;
    const rng = mulberry32(hash2(cx, cz, w.biome.seed) * 4294967296);
    const x0 = cx * CH, z0 = cz * CH;
    for (let ri = 0; ri < rules.length; ri++) {
      const rule: VegRule = rules[ri];
      const ki = this.index.get(rule.kind)!;
      const d = DEFS[rule.kind];
      const isNear = !!d.near;
      const r2 = mulberry32(hash2(cx * 7 + ri, cz * 13 + ri, w.biome.seed + 5) * 4294967296); // determinístico por regra
      if (isNear ? !wantNear : !wantFar) continue;
      const n = (rule.density * CH * CH) / 1000 / 0.5;
      const cnt = Math.floor(n) + (r2() < n - Math.floor(n) ? 1 : 0);
      for (let c = 0; c < cnt; c++) {
        const x = x0 + r2() * CH, z = z0 + r2() * CH;
        if (r2() > w.fieldVal(rule, ri, x, z)) continue;
        const h = w.sample(x, z, S);
        const dEdge = S.ok ? S.d - S.hw : 999;
        if (dEdge < rule.dMin || dEdge > rule.dMax) { r2(); r2(); continue; }
        if (S.carve > 0.05) continue;
        if (w.biome.ocean && h < 2) continue;
        if (rule.minAlt !== undefined && h < rule.minAlt) continue;
        if (rule.maxAlt !== undefined && h > rule.maxAlt) continue;
        w.normal(x, z, this.nrm, 0.8);
        const slope = Math.hypot(this.nrm.x, this.nrm.z);
        const isRock = d.rock;
        if (slope > (rule.maxSlope ?? (isRock ? 0.95 : 0.5))) continue;
        const s = rule.scale[0] + r2() * (rule.scale[1] - rule.scale[0]);
        const lean = rule.kind === 'brokenTree' || rule.kind === 'log' ? 0 : (r2() - 0.5) * 0.08;
        const it: Item = { k: ki, v: Math.floor(r2() * d.variants), x, y: h - (isRock ? 0.12 * s : d.rock ? 0 : 0.08), z, r: r2() * 6.283, s, tx: lean, tz: lean * 0.7 + this.nrm.x * 0.3 * (isNear ? 1 : 0), rk: r2(), c: -1 };
        if (rule.kind === 'rockBig' || rule.kind === 'rockDark') it.sy = s * (0.8 + r2() * 0.5);
        (isNear ? near : far).push(it);
        if (d.col > 0) this.col.add(key, { x, z, r: d.col * (isRock ? s * 1.1 : s), y0: h, y1: h + 12, hard: true });
        void rng;
      }
    }
  }

  create(cx: number, cz: number, dChunks: number) {
    const key = cx + ',' + cz;
    const far: Item[] = [], near: Item[] = [];
    const wantNear = dChunks < this.field.nearRadius + 0.3;
    this.gen(cx, cz, wantNear, true, far, near, key);
    // props (casas, cercas, placas...) vêm pré-calculados
    for (const it of this.props.itemsFor(cx, cz)) far.push(it);
    for (const c of this.props.collidersFor?.(cx, cz) ?? []) this.col.add(key, c);
    this.field.setChunk(key, { cx, cz, far, near, hasNear: wantNear });
    this.chunkInfo.set(key, { cx, cz, hasNear: wantNear });
    this.count += far.length + near.length;
  }

  remove(key: string) {
    this.field.removeChunk(key); this.col.remove(key); this.col.remove(key + ':n'); this.chunkInfo.delete(key);
  }

  /** gera vegetação rasteira quando o chunk fica próximo */
  upgrade(px: number, pz: number, budget = 1) {
    let n = 0;
    for (const [key, ci] of this.chunkInfo) {
      if (ci.hasNear) continue;
      if (Math.hypot(ci.cx + 0.5 - px / CH, ci.cz + 0.5 - pz / CH) < this.field.nearRadius) {
        const fc = this.field.chunks.get(key);
        if (!fc) continue;
        this.gen(ci.cx, ci.cz, true, false, [], fc.near, key + ':n');
        fc.hasNear = true; ci.hasNear = true;
        if (++n >= budget) break;
      }
    }
  }
}
