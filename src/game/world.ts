// AGENTE 7 (World Generation Engineer): pista procedural, relevo, pontes, riachos, saltos e consulta de superfícies
import { Biome, SURF, SurfParams, TREE_KINDS, VegRule } from './biomes';
import { Noise, mulberry32, clamp, lerp, smoothstep } from './util';

export const CELL = 24;
export const DS = 2;
export const PAD0 = 70;
export const PAD1 = 150;
const BLEND = 22;

export interface Hit {
  ok: boolean; d: number; lat: number; s: number; i: number; y: number; hw: number; mixB: number; rut: number; px: number; pz: number; th: number;
}
export interface Sample extends Hit { h: number; deck: number; carve: number }
export interface Feature { type: 'bridge' | 'ford' | 'jump'; s0: number; s1: number; sc: number; kind: 'wood' | 'concrete'; h: number; y: number; waterY: number; x: number; z: number; th: number; hw: number }
export interface Corner { s: number; e: number; dir: number; sev: number; angle: number; minR: number }

export interface SurfInfo {
  p: SurfParams; grip: number; rr: number; sink: number; marks: number; wetSens: number; onRoad: boolean; bridge: boolean; water: boolean; rut: number; puddle: number;
}

const newHit = (): Sample => ({ ok: false, d: 1e9, lat: 0, s: 0, i: 0, y: 0, hw: 3, mixB: 0, rut: 0, px: 0, pz: 0, th: 0, h: 0, deck: NaN, carve: 0 });

export class World {
  T: Biome['terrain'];
  noise: Noise;
  N = 0;
  xs!: Float32Array; zs!: Float32Array; ys!: Float32Array; th!: Float32Array;
  hwA!: Float32Array; mixA!: Float32Array; rutA!: Float32Array;
  length: number;
  cells = new Map<number, number[]>();
  features: Feature[] = [];
  corners: Corner[] = [];
  xc: number;
  private _h = newHit();
  private _q = newHit();
  stats = { minR: 999, maxGrade: 0, straights: 0, hairpins: 0, bridges: 0, fords: 0, jumps: 0, maxCurvature: 0 };

  constructor(public biome: Biome) {
    this.T = biome.terrain;
    this.noise = new Noise(biome.seed);
    this.length = biome.track.length;
    this.xc = (this.T.corridor[0] + this.T.corridor[1]) / 2;
    this.generate();
  }

  // ---------- terreno base ----------
  baseHeight(x: number, z: number): number {
    const T = this.T, n = this.noise;
    let h = T.elev + n.fbm(x * T.freq, z * T.freq, 4) * T.amp + n.fbm(x * T.freq * 4.1 + 50, z * T.freq * 4.1, 3) * T.amp * 0.2;
    const half = (T.corridor[1] - T.corridor[0]) / 2;
    const dx = Math.abs(x - this.xc) - half;
    const mt = smoothstep(T.mtnStart, T.mtnEnd, dx);
    if (mt > 0) h += mt * T.mtnAmp * (0.4 + 0.95 * n.ridged(x * 0.0028 + 11, z * 0.0028, 4));
    if (T.coast) h -= smoothstep(T.coast.x, T.coast.x + T.coast.w, x) * T.coast.drop;
    if (T.dunes) {
      const d = n.perlin(x * 0.0048 + z * 0.0021, z * 0.0024 - x * 0.0008);
      h += T.dunes * Math.pow(1 - Math.abs(d), 3) * (0.5 + 0.5 * n.perlin(x * 0.002, z * 0.002));
    }
    return h;
  }

  // ---------- geração da pista ----------
  private generate() {
    const B = this.biome, tr = B.track;
    const rng = mulberry32(B.seed * 31 + 5);
    const total = this.length + PAD0 + PAD1;
    const N = Math.ceil(total / DS) + 1;
    this.N = N;
    this.xs = new Float32Array(N); this.zs = new Float32Array(N); this.ys = new Float32Array(N); this.th = new Float32Array(N);
    this.hwA = new Float32Array(N); this.mixA = new Float32Array(N); this.rutA = new Float32Array(N);

    const [c0, c1] = this.T.corridor;
    let x = 0, z = -PAD0, th = 0, k = 0, kt = 0;
    let queue: { k: number; len: number }[] = [{ k: 0, len: PAD0 + 60 }];
    let segLeft = PAD0 + 60;

    const plan = () => {
      const room = (sg: number) => tr.maxHead - sg * th;
      let sg = rng() < 0.5 ? 1 : -1;
      const bias = clamp((this.xc - x) / ((c1 - c0) * 0.3), -1, 1) * 0.6 + clamp(-th / tr.maxHead, -1, 1) * 0.5;
      sg = rng() < 0.5 + 0.45 * bias ? 1 : -1;
      if (x > c1 - 60 && th > -0.3) sg = -1;
      if (x < c0 + 60 && th < 0.3) sg = 1;
      const r1 = rng();
      const pStraight = 0.22 / Math.pow(tr.twist, 0.8);
      const q: { k: number; len: number }[] = [];
      if (r1 < pStraight) {
        q.push({ k: 0, len: 50 + rng() * 230 / Math.sqrt(tr.twist) });
      } else if (r1 < pStraight + tr.hairpin && room(sg) > 1.9) {
        const R = tr.minR * (1 + 0.5 * rng());
        const ang = Math.min(room(sg) - 0.05, 1.9 + rng() * 0.5);
        q.push({ k: sg / R, len: R * ang * 1.1 });
        q.push({ k: 0, len: 25 + rng() * 40 });
      } else if (r1 < pStraight + tr.hairpin + 0.22) {
        // curva em S / chicane
        const R1 = Math.max(tr.minR, (30 + rng() * 40) / tr.twist);
        const R2 = Math.max(tr.minR, (30 + rng() * 40) / tr.twist);
        const a1 = Math.min(room(sg) - 0.1, 0.5 + rng() * 0.5);
        if (a1 > 0.25) {
          q.push({ k: sg / R1, len: R1 * a1 * 1.1 });
          q.push({ k: 0, len: 6 + rng() * 14 });
          q.push({ k: -sg / R2, len: R2 * (a1 + 0.1) * 1.1 });
          q.push({ k: 0, len: 15 + rng() * 40 });
        } else q.push({ k: 0, len: 60 });
      } else {
        const u = rng();
        let R = u < 0.25 ? 26 + 24 * rng() : u < 0.65 ? 50 + 50 * rng() : 100 + 170 * rng();
        R = Math.max(tr.minR + 1, R / Math.pow(tr.twist, 0.7));
        let ang = 0.3 + rng() * 1.05;
        if (room(sg) < 0.4) sg = -sg;
        ang = Math.min(ang, room(sg) - 0.05);
        if (ang < 0.15) { q.push({ k: 0, len: 70 }); } else {
          q.push({ k: sg / R, len: R * ang * 1.08 });
          if (rng() < 0.5) q.push({ k: 0, len: 20 + rng() * 60 });
        }
      }
      return q;
    };

    let s = -PAD0;
    for (let i = 0; i < N; i++) {
      this.xs[i] = x; this.zs[i] = z; this.th[i] = th;
      if (segLeft <= 0) {
        if (queue.length === 0) queue = plan();
        const sgm = queue.shift()!;
        kt = sgm.k; segLeft = sgm.len;
      }
      // corredor: força retorno ao centro quando a pista se aproxima do limite
      const half = (c1 - c0) / 2, off = x - this.xc;
      if (Math.abs(off) > half * 0.82 && s > 60) {
        const toward = off > 0 ? -1 : 1;
        if (toward * th < 0.55) kt = toward / (tr.minR * 2.4);
      }
      // limite rígido de rumo (evita retornos impossíveis)
      if (th > tr.maxHead && kt > -0.002) kt = -Math.max(0.012, Math.abs(kt) * 0.6);
      if (th < -tr.maxHead && kt < 0.002) kt = Math.max(0.012, Math.abs(kt) * 0.6);
      // fim da pista: reta
      if (s > this.length + 20) kt = 0;
      const ease = 11;
      k += (kt - k) * (1 - Math.exp(-DS / ease));
      const hm = th + (k * DS) / 2;
      x += Math.sin(hm) * DS; z += Math.cos(hm) * DS;
      th += k * DS;
      segLeft -= DS; s += DS;
      this.stats.maxCurvature = Math.max(this.stats.maxCurvature, Math.abs(k));
    }
    this.stats.minR = this.stats.maxCurvature > 0 ? 1 / this.stats.maxCurvature : 999;

    // alturas da pista: seguir o terreno suavizado, respeitando inclinação máxima
    const raw = new Float32Array(N);
    for (let i = 0; i < N; i++) raw[i] = this.baseHeight(this.xs[i], this.zs[i]);
    let cur = raw;
    const R = 9;
    for (let pass = 0; pass < 4; pass++) {
      const out = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        let sum = 0, cnt = 0;
        for (let j = Math.max(0, i - R); j <= Math.min(N - 1, i + R); j++) { sum += cur[j]; cnt++; }
        out[i] = sum / cnt;
      }
      cur = out;
    }
    const g = 0.115 * DS;
    for (let it = 0; it < 2; it++) {
      for (let i = 1; i < N; i++) cur[i] = clamp(cur[i], cur[i - 1] - g, cur[i - 1] + g);
      for (let i = N - 2; i >= 0; i--) cur[i] = clamp(cur[i], cur[i + 1] - g, cur[i + 1] + g);
    }
    const iStart = Math.round(PAD0 / DS);
    for (let i = 0; i < iStart; i++) cur[i] = cur[iStart];
    this.ys.set(cur);

    // largura, mistura de superfícies, sulcos
    const A = SURF[B.roadA], Bs = B.roadB ? SURF[B.roadB] : A;
    for (let i = 0; i < N; i++) {
      const sv = i * DS - PAD0;
      const narrow = this.noise.perlin(sv * 0.0031 + 40, 3.3) < -0.25 ? 0.86 : 1;
      this.hwA[i] = tr.hw * (0.94 + 0.12 * this.noise.n01(sv * 0.012, 9.1)) * narrow;
      const m = B.roadB ? smoothstep(0.36, 0.64, this.noise.n01(sv * 0.0042 + 100, 5.5) + B.mixBias * 0.25) : 0;
      this.mixA[i] = m;
      this.rutA[i] = lerp(A.rut, Bs.rut, m) * (0.75 + 0.55 * this.noise.n01(sv * 0.02 + 7, 1.7));
    }

    this.placeFeatures(rng);

    // lombadas / saltos naturais e platô de ponte
    for (const f of this.features) {
      const i0 = Math.max(0, Math.round((f.sc - 20 + PAD0) / DS)), i1 = Math.min(N - 1, Math.round((f.sc + 20 + PAD0) / DS));
      if (f.type === 'jump') {
        for (let i = i0; i <= i1; i++) {
          const u = i * DS - PAD0 - (f.sc - 14);
          let v = 0;
          if (u > 0 && u < 22) v = u < 14 ? smoothstep(0, 14, u) : 1 - smoothstep(14, 22, u);
          this.ys[i] += f.h * v;
        }
      } else if (f.type === 'bridge') {
        const ia = Math.round((f.s0 - 6 + PAD0) / DS), ib = Math.round((f.s1 + 6 + PAD0) / DS);
        const ya = this.ys[ia], yb = this.ys[ib];
        for (let i = ia; i <= ib; i++) this.ys[i] = lerp(ya, yb, (i - ia) / Math.max(1, ib - ia));
      }
    }
    for (const f of this.features) {
      const i = Math.round((f.sc + PAD0) / DS);
      f.y = this.ys[i];
      f.x = this.xs[i]; f.z = this.zs[i]; f.th = this.th[i]; f.hw = this.hwA[i];
      f.waterY = f.type === 'bridge' ? f.y - 1.55 : f.y - 0.1;
    }

    // estatísticas e índice espacial
    for (let i = 1; i < N; i++) this.stats.maxGrade = Math.max(this.stats.maxGrade, Math.abs(this.ys[i] - this.ys[i - 1]) / DS);
    for (let i = 0; i < N; i++) {
      const key = this.cellKey(Math.floor(this.xs[i] / CELL), Math.floor(this.zs[i] / CELL));
      let arr = this.cells.get(key);
      if (!arr) { arr = []; this.cells.set(key, arr); }
      arr.push(i);
    }
    this.buildCorners();
    this.stats.bridges = this.features.filter((f) => f.type === 'bridge').length;
    this.stats.fords = this.features.filter((f) => f.type === 'ford').length;
    this.stats.jumps = this.features.filter((f) => f.type === 'jump').length;
  }

  private cellKey(cx: number, cz: number) { return (cx + 2048) * 4096 + (cz + 2048); }

  private placeFeatures(rng: () => number) {
    const f = this.biome.features, L = this.length;
    const want: { type: Feature['type']; n: number }[] = [
      { type: 'bridge', n: Math.round((f.bridges * L) / 3000 + rng() * 0.8) },
      { type: 'ford', n: Math.round((f.fords * L) / 3000 + rng() * 0.8) },
      { type: 'jump', n: Math.round((f.jumps * L) / 1500 + rng() * 0.8) },
    ];
    if (this.biome.testArea) { want[0].n = 1; want[1].n = 1; want[2].n = 1; }
    const straightAt = (sc: number, r: number) => {
      const i0 = Math.round((sc - r + PAD0) / DS), i1 = Math.round((sc + r + PAD0) / DS);
      return Math.abs(this.th[i1] - this.th[i0]) < (this.biome.testArea ? 0.14 : 0.07);
    };
    for (const w of want) {
      for (let n = 0; n < w.n; n++) {
        for (let tries = 0; tries < 300; tries++) {
          const lo = this.biome.testArea ? 150 : 260;
          const sc = lo + rng() * (L - lo - 160);
          if (this.features.some((q) => Math.abs(q.sc - sc) < 160)) continue;
          if (!straightAt(sc, w.type === 'jump' ? 45 : 35)) continue;
          const i = Math.round((sc + PAD0) / DS);
          if (w.type !== 'jump') {
            // terreno lateral precisa estar acima do nível da água
            const cx = Math.cos(this.th[i]), cz = -Math.sin(this.th[i]);
            let ok = true;
            for (const sd of [-22, 22]) {
              const hh = this.baseHeight(this.xs[i] + cx * sd, this.zs[i] + cz * sd);
              if (hh < this.ys[i] - 0.5) ok = false;
            }
            if (!ok) continue;
          }
          const half = w.type === 'bridge' ? 6.5 + rng() * 3 : w.type === 'ford' ? 5 : 8;
          this.features.push({ type: w.type, sc, s0: sc - half, s1: sc + half, kind: f.bridgeKind, h: 0.75 + rng() * 0.65, y: 0, waterY: 0, x: 0, z: 0, th: 0, hw: 3 });
          break;
        }
      }
    }
    this.features.sort((a, b) => a.sc - b.sc);
  }

  private buildCorners() {
    const N = this.N;
    let i = 1;
    while (i < N - 1) {
      const k = (this.th[i + 1] - this.th[i]) / DS;
      if (Math.abs(k) > 1 / 170) {
        const start = i;
        let end = i, gap = 0, maxK = 0, ang = 0;
        const dir = Math.sign(k);
        for (let j = i; j < N - 1 && gap < 7; j++) {
          const kj = (this.th[j + 1] - this.th[j]) / DS;
          if (Math.abs(kj) > 1 / 170 && Math.sign(kj) === dir) { end = j; gap = 0; maxK = Math.max(maxK, Math.abs(kj)); ang += kj * DS; } else gap++;
        }
        const R = 1 / maxK;
        if (Math.abs(ang) > 0.28) {
          const sev = R < 19 ? 1 : R < 29 ? 2 : R < 43 ? 3 : R < 65 ? 4 : R < 100 ? 5 : 6;
          this.corners.push({ s: start * DS - PAD0, e: end * DS - PAD0, dir, sev, angle: Math.abs(ang), minR: R });
          if (sev === 1) this.stats.hairpins++;
        }
        i = end + 1;
      } else i++;
    }
  }

  // ---------- consulta espacial da estrada ----------
  query(x: number, z: number, H: Hit): boolean {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = -1, bd = 1e18;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const arr = this.cells.get(this.cellKey(cx + a, cz + b));
        if (!arr) continue;
        for (let n = 0; n < arr.length; n++) {
          const i = arr[n];
          const dx = x - this.xs[i], dz = z - this.zs[i];
          const d2 = dx * dx + dz * dz;
          if (d2 < bd) { bd = d2; best = i; }
        }
      }
    if (best < 0) { H.ok = false; H.d = 1e9; return false; }
    let bi = best, bt = 0, bdist = 1e18, bpx = 0, bpz = 0;
    for (let sgi = -1; sgi <= 0; sgi++) {
      const a = best + sgi, b = a + 1;
      if (a < 0 || b >= this.N) continue;
      const ax = this.xs[a], az = this.zs[a];
      const ex = this.xs[b] - ax, ez = this.zs[b] - az;
      const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1);
      const px = ax + ex * t, pz = az + ez * t;
      const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (d2 < bdist) { bdist = d2; bi = a; bt = t; bpx = px; bpz = pz; }
    }
    const i = bi, j = Math.min(this.N - 1, bi + 1);
    const th = lerp(this.th[i], this.th[j], bt);
    H.ok = true;
    H.d = Math.sqrt(bdist);
    H.i = i;
    H.s = (i + bt) * DS - PAD0;
    H.y = lerp(this.ys[i], this.ys[j], bt);
    H.hw = lerp(this.hwA[i], this.hwA[j], bt);
    H.mixB = lerp(this.mixA[i], this.mixA[j], bt);
    H.rut = lerp(this.rutA[i], this.rutA[j], bt);
    H.px = bpx; H.pz = bpz; H.th = th;
    H.lat = (x - bpx) * Math.cos(th) - (z - bpz) * Math.sin(th);
    return true;
  }

  /** altura da malha do terreno + dados do ponto */
  sample(x: number, z: number, S: Sample): number {
    const base = this.baseHeight(x, z);
    const ok = this.query(x, z, S);
    let h = base;
    S.deck = NaN; S.carve = 0;
    let roadW = 0;
    if (ok) {
      const hw = S.hw, d = S.d;
      roadW = 1 - smoothstep(hw + 1.5, hw + BLEND, d);
      const cold = this.biome.cold ? 2.2 : 1;
      const crown = 0.05 * (1 - (d / hw) * (d / hw)) * (1 - smoothstep(hw - 0.2, hw + 0.2, d));
      const berm = Math.exp(-Math.pow((d - (hw + 0.8)) / 0.85, 2)) * 0.17 * cold;
      const ditch = Math.exp(-Math.pow((d - (hw + 3)) / 1.2, 2)) * 0.3 * this.biome.ditch;
      const roadH = S.y + (d < hw + 0.3 ? crown : 0) + berm - ditch;
      h = lerp(base, roadH, roadW);
      // travessias de riacho
      for (let n = 0; n < this.features.length; n++) {
        const f = this.features[n];
        if (f.type === 'jump') continue;
        const ds = Math.abs(S.s - f.sc);
        if (ds > 24) continue;
        const half = (f.s1 - f.s0) / 2;
        if (f.type === 'bridge') {
          const fs = 1 - smoothstep(half + 1, half + 7, ds);
          const fl = 1 - smoothstep(3.5, 15, d);
          const roadMask = 1 - smoothstep(hw, hw + 1.4, d);
          const inZone = 1 - smoothstep(half - 1.5, half + 0.5, ds);
          const c = 2.55 * fs * fl * (roadMask > 0 ? lerp(1, inZone, roadMask) : 1);
          h -= c; S.carve = Math.max(S.carve, c);
          if (ds < half && Math.abs(S.lat) < hw + 0.5) S.deck = S.y;
        } else {
          const fs = 1 - smoothstep(half, half * 2, ds);
          const fl = 1 - smoothstep(3, 18, d);
          const c = 0.5 * fs * fl;
          h -= c; S.carve = Math.max(S.carve, c);
        }
      }
    }
    const T = this.T;
    const vW = 1 - roadW * 0.85;
    h += (this.noise.fbm(x * 0.7, z * 0.7, 2) * 0.1 + this.noise.fbm(x * 0.11, z * 0.11, 2) * 0.45) * T.rough * vW;
    h += this.noise.perlin(x * 1.9, z * 1.9) * 0.012 * roadW;
    S.h = h;
    return h;
  }

  height(x: number, z: number): number {
    return this.sample(x, z, this._q);
  }

  /** altura física do solo (inclui tabuleiro das pontes) */
  ground(x: number, z: number): number {
    const S = this._q;
    const h = this.sample(x, z, S);
    return !Number.isNaN(S.deck) && S.deck > h ? S.deck : h;
  }

  normal(x: number, z: number, out: { x: number; y: number; z: number }, e = 0.5) {
    const hl = this.ground(x - e, z), hr = this.ground(x + e, z), hd = this.ground(x, z - e), hu = this.ground(x, z + e);
    let nx = hl - hr, nz = hd - hu, ny = 2 * e;
    const l = Math.hypot(nx, ny, nz);
    out.x = nx / l; out.y = ny / l; out.z = nz / l;
  }

  // ---------- campos de vegetação ----------
  fieldVal(r: VegRule, idx: number, x: number, z: number): number {
    return smoothstep(r.thr - 0.12, r.thr + 0.12, this.noise.n01(x * r.freq + idx * 37.1, z * r.freq - idx * 11.3));
  }
  canopy(x: number, z: number): number {
    let c = 0;
    const vr = this.biome.veg;
    for (let i = 0; i < vr.length; i++) {
      const r = vr[i];
      if (TREE_KINDS.includes(r.kind)) c += this.fieldVal(r, i, x, z) * Math.min(1, r.density / 9);
    }
    return clamp(c * 0.65, 0, 1);
  }
  vergeMix(x: number, z: number): number {
    return clamp((this.noise.n01(x * 0.013 + 5.3, z * 0.013 - 2.1) - 0.5) * 3 + 0.5, 0, 1);
  }
  snowCover(y: number): number {
    const sl = this.T.snowline;
    if (sl === undefined || sl === 0) return 0;
    return smoothstep(sl, sl + 70, y);
  }

  // ---------- superfície física ----------
  surfaceAt(x: number, z: number, nY: number, out: SurfInfo, tmp: Sample = this._h): SurfInfo {
    const B = this.biome;
    this.query(x, z, tmp);
    out.bridge = false; out.water = false; out.onRoad = false; out.puddle = 0;
    let p: SurfParams;
    if (tmp.ok && tmp.d < tmp.hw + 0.3) {
      out.onRoad = true;
      let fp: SurfParams | null = null;
      for (let n = 0; n < this.features.length; n++) {
        const f = this.features[n];
        if (f.type === 'jump') continue;
        if (Math.abs(tmp.s - f.sc) < (f.s1 - f.s0) / 2) {
          if (f.type === 'bridge') { fp = SURF[f.kind]; out.bridge = true; } else { fp = SURF.water; out.water = true; }
        }
      }
      if (fp) {
        p = fp; out.grip = p.grip; out.rr = p.rr; out.sink = p.sink; out.marks = p.marks; out.wetSens = p.wetSens; out.rut = 0;
      } else {
        const A = SURF[B.roadA], Bs = B.roadB ? SURF[B.roadB] : A;
        const m = tmp.mixB;
        p = m >= 0.5 ? Bs : A;
        out.grip = lerp(A.grip, Bs.grip, m); out.rr = lerp(A.rr, Bs.rr, m); out.sink = lerp(A.sink, Bs.sink, m);
        out.marks = lerp(A.marks, Bs.marks, m); out.wetSens = lerp(A.wetSens, Bs.wetSens, m); out.rut = tmp.rut;
      }
    } else {
      const vm = this.vergeMix(x, z);
      const a = SURF[B.vergeA], b = SURF[B.vergeB];
      if (1 - nY > this.T.rockStart + 0.08) {
        p = SURF[B.rock];
        out.grip = p.grip; out.rr = p.rr; out.sink = p.sink; out.marks = p.marks; out.wetSens = p.wetSens;
      } else {
        p = vm >= 0.5 ? b : a;
        out.grip = lerp(a.grip, b.grip, vm); out.rr = lerp(a.rr, b.rr, vm); out.sink = lerp(a.sink, b.sink, vm);
        out.marks = lerp(a.marks, b.marks, vm); out.wetSens = lerp(a.wetSens, b.wetSens, vm);
      }
      out.rut = 0;
    }
    out.p = p;
    // poça (aproximação do shader)
    if (out.onRoad && !out.bridge) {
      const pn = this.noise.n01(x * 0.11 + 3, z * 0.11) * 0.55 + this.noise.n01(x * 0.43, z * 0.43 + 9) * 0.45;
      const lat = Math.abs(Math.abs(tmp.lat) - 0.92);
      const ruts = Math.exp(-(lat * lat) / 0.05);
      out.puddle = clamp(pn + ruts * 0.55 * Math.min(1, out.rut * 8) - 0.55, 0, 1);
    }
    return out;
  }

  // ---------- utilidades de pista ----------
  at(s: number) {
    const f = clamp((s + PAD0) / DS, 0, this.N - 1.001);
    const i = Math.floor(f), t = f - i;
    return { x: lerp(this.xs[i], this.xs[i + 1], t), z: lerp(this.zs[i], this.zs[i + 1], t), y: lerp(this.ys[i], this.ys[i + 1], t), th: lerp(this.th[i], this.th[i + 1], t), hw: lerp(this.hwA[i], this.hwA[i + 1], t) };
  }
  startPose() {
    const a = this.at(2);
    return { x: a.x, z: a.z, th: a.th, y: this.ground(a.x, a.z) };
  }
  nearestS(x: number, z: number): number {
    const H = this._h;
    if (this.query(x, z, H)) return H.s;
    return 0;
  }
}
