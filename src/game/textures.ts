// AGENTE 2 (Terrain & Material Specialist): texturas PBR procedurais (albedo + altura) ladrilháveis
import * as THREE from 'three';
import { TexKind } from './biomes';
import { mulberry32, GFX } from './util';

const tables = new Map<string, Float32Array>();
function table(per: number, seed: number): Float32Array {
  const key = per + ':' + seed;
  let t = tables.get(key);
  if (!t) {
    const r = mulberry32(seed * 7919 + per * 131);
    t = new Float32Array(per * per);
    for (let i = 0; i < t.length; i++) t[i] = r();
    tables.set(key, t);
  }
  return t;
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

// ruído de valor ladrilhável; per = potência de 2
function vnoise(x: number, y: number, per: number, seed: number): number {
  const t = table(per, seed);
  const m = per - 1;
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = fade(x - xi), yf = fade(y - yi);
  const x0 = xi & m, x1 = (xi + 1) & m, y0 = yi & m, y1 = (yi + 1) & m;
  const a = t[y0 * per + x0], b = t[y0 * per + x1], c = t[y1 * per + x0], d = t[y1 * per + x1];
  return a + (b - a) * xf + (c - a + (a - b - c + d) * xf) * yf;
}
function fbmT(u: number, v: number, per: number, oct: number, seed: number): number {
  let a = 0.5, s = 0, n = 0, p = per;
  for (let o = 0; o < oct; o++) {
    s += a * vnoise(u * p, v * p, p, seed + o * 13);
    n += a; a *= 0.5; p *= 2;
  }
  return s / n;
}
// Voronoi ladrilhável: retorna f1, f2 e id
const vor = { f1: 0, f2: 0, id: 0, cx: 0, cy: 0 };
function voronoi(u: number, v: number, per: number, seed: number, sx = 1, sy = 1) {
  const tx = table(per, seed), ty = table(per, seed + 77);
  const x = u * per, y = v * per;
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j;
      const k = (((cy % per) + per) % per) * per + (((cx % per) + per) % per);
      const px = cx + tx[k], py = cy + ty[k];
      const d = Math.hypot((px - x) * sx, (py - y) * sy);
      if (d < f1) { f2 = f1; f1 = d; id = k; } else if (d < f2) f2 = d;
    }
  vor.f1 = f1; vor.f2 = f2; vor.id = id;
  return vor;
}
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const idr = (id: number, s: number) => { const x = Math.sin(id * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };

const warpU = (u: number, v: number, seed: number, amt: number) => (fbmT(u, v, 8, 3, seed) - 0.5) * amt;
const warpV = (u: number, v: number, seed: number, amt: number) => (fbmT(u, v, 8, 3, seed + 50) - 0.5) * amt;

type Gen = (u: number, v: number, o: number[]) => void; // o = [r,g,b,h] em 0..1

const GEN: Record<TexKind, Gen> = {
  mud: (u, v, o) => {
    const wu = u + warpU(u, v, 5, 0.12), wv = v + warpV(u, v, 5, 0.12);
    const base = fbmT(wu, wv, 4, 5, 1), fine = fbmT(u, v, 32, 3, 2), mid = fbmT(wu, wv, 12, 3, 3);
    // grumos de lama espessa (voronoi deformado, sem linhas rígidas)
    const c = voronoi(wu * 1, wv * 1, 7, 4);
    const clump = sstep(0.0, 0.7, c.f1);
    let h = 0.4 * base + 0.2 * fine + 0.2 * mid + 0.2 * (1 - clump) * (0.6 + 0.4 * idr(c.id, 8));
    // vales escuros e úmidos
    const wet = sstep(0.55, 0.28, fbmT(wu, wv, 3, 4, 6));
    let r = mix(0.07, 0.3, h), g = mix(0.045, 0.2, h), b = mix(0.026, 0.115, h);
    r *= 1 - 0.45 * wet; g *= 1 - 0.45 * wet; b *= 1 - 0.35 * wet;
    const tone = fbmT(u, v, 2, 3, 9);
    r *= 0.82 + 0.4 * tone; b *= 1.15 - 0.45 * tone;
    // trechos secos e claros nos topos
    const dry = sstep(0.62, 0.8, h) * sstep(0.45, 0.65, fbmT(u, v, 6, 3, 12));
    r = mix(r, 0.42, dry * 0.45); g = mix(g, 0.31, dry * 0.45); b = mix(b, 0.2, dry * 0.45);
    // pedras de vários tamanhos misturadas à lama (formas irregulares)
    for (let pass = 0; pass < 2; pass++) {
      const per = pass === 0 ? 11 : 24;
      const sw = u + warpU(u, v, 20 + pass, 0.05), sv = v + warpV(u, v, 20 + pass, 0.05);
      const st = voronoi(sw, sv, per, 31 + pass * 9);
      const lim = pass === 0 ? 0.34 : 0.3;
      if (idr(st.id, 3) > (pass === 0 ? 0.8 : 0.72) && st.f1 < lim) {
        const t = 1 - st.f1 / lim, k = idr(st.id, 5);
        const sh = 0.35 + 0.65 * Math.pow(t, 0.6);
        const wetStone = 0.75;
        const a = sstep(0, 0.25, t);
        r = mix(r, mix(0.3, 0.52, k) * sh * wetStone, a); g = mix(g, mix(0.26, 0.44, k) * sh * wetStone, a); b = mix(b, mix(0.2, 0.36, k) * sh * wetStone, a);
        h = mix(h, 0.5 + 0.5 * t, a);
      }
    }
    // gravetos e matéria orgânica
    const org = idr(Math.floor(u * 384) * 131 + Math.floor(v * 384), 3);
    if (org > 0.994) { r = 0.25; g = 0.17; b = 0.08; }
    // microdetalhe de grãos e filmes de água nas depressões
    const micro = fbmT(u, v, 128, 2, 15), sheen = sstep(0.3, 0.1, h) * sstep(0.4, 0.7, fbmT(u, v, 5, 3, 16));
    const mm = 0.86 + 0.28 * micro;
    r *= mm; g *= mm; b *= mm * (1 + sheen * 0.25);
    r *= 1 - sheen * 0.3; g *= 1 - sheen * 0.3; b *= 1 - sheen * 0.22;
    h = Math.min(1, Math.max(0, h + (micro - 0.5) * 0.14));
    o[0] = r; o[1] = g; o[2] = b; o[3] = h;
  },
  dirt: (u, v, o) => {
    const wu = u + warpU(u, v, 15, 0.1), wv = v + warpV(u, v, 15, 0.1);
    const base = fbmT(wu, wv, 4, 5, 11), fine = fbmT(u, v, 64, 2, 12), mid = fbmT(wu, wv, 16, 3, 13);
    let h = 0.45 * base + 0.25 * mid + 0.25 * fine;
    let r = mix(0.28, 0.52, h), g = mix(0.2, 0.38, h), b = mix(0.12, 0.25, h);
    for (let pass = 0; pass < 2; pass++) {
      const per = pass === 0 ? 14 : 30;
      const peb = voronoi(u + warpU(u, v, 40 + pass, 0.04), v + warpV(u, v, 40 + pass, 0.04), per, 14 + pass * 3);
      const lim = pass === 0 ? 0.3 : 0.26;
      if (idr(peb.id, 2) > 0.62 && peb.f1 < lim) {
        const t = 1 - peb.f1 / lim, k = idr(peb.id, 4);
        const sh = 0.4 + 0.6 * Math.pow(t, 0.6), a = sstep(0, 0.3, t);
        r = mix(r, mix(0.4, 0.64, k) * sh, a); g = mix(g, mix(0.33, 0.52, k) * sh, a); b = mix(b, mix(0.25, 0.4, k) * sh, a);
        h = mix(h, 0.45 + 0.55 * t, a);
      }
    }
    const dark = sstep(0.6, 0.3, fbmT(u, v, 3, 3, 15));
    r *= 1 - 0.25 * dark; g *= 1 - 0.25 * dark; b *= 1 - 0.2 * dark;
    const micro = fbmT(u, v, 128, 2, 17);
    r *= 0.88 + 0.24 * micro; g *= 0.88 + 0.24 * micro; b *= 0.88 + 0.24 * micro;
    h = Math.min(1, Math.max(0, h + (micro - 0.5) * 0.12));
    o[0] = r; o[1] = g; o[2] = b; o[3] = h;
  },
  gravel: (u, v, o) => {
    const gu = u + warpU(u, v, 25, 0.06), gv = v + warpV(u, v, 25, 0.06);
    const a = voronoi(gu, gv, 22, 21);
    const ida = a.id, fa = a.f1;
    const k = idr(ida, 1), k2 = idr(ida, 2);
    const b = voronoi(gu + 0.01, gv, 64, 22);
    const dome = 1 - sstep(0.0, 0.62, fa);
    const domeB = 1 - sstep(0.0, 0.55, b.f1);
    const useB = sstep(0.55, 0.85, fa);
    let h = mix(dome, domeB * 0.7, useB * 0.8);
    const sh = 0.55 + 0.6 * dome;
    // cores: cinza, bege, ocre, ardósia
    const pal = [[0.55, 0.53, 0.5], [0.62, 0.55, 0.43], [0.42, 0.42, 0.44], [0.58, 0.5, 0.4], [0.35, 0.34, 0.33]];
    const p = pal[Math.floor(k * pal.length) % pal.length];
    let r = p[0] * sh * (0.85 + 0.3 * k2), g = p[1] * sh * (0.85 + 0.3 * k2), bb = p[2] * sh * (0.85 + 0.3 * k2);
    const pb = pal[Math.floor(idr(b.id, 6) * pal.length) % pal.length];
    r = mix(r, pb[0] * (0.5 + 0.6 * domeB), useB * 0.6); g = mix(g, pb[1] * (0.5 + 0.6 * domeB), useB * 0.6); bb = mix(bb, pb[2] * (0.5 + 0.6 * domeB), useB * 0.6);
    const gap = sstep(0.55, 0.9, Math.min(fa, b.f1 * 1.2));
    const soil = fbmT(u, v, 32, 2, 23);
    r = mix(r, 0.2 + 0.1 * soil, gap * 0.6); g = mix(g, 0.16 + 0.08 * soil, gap * 0.6); bb = mix(bb, 0.12 + 0.06 * soil, gap * 0.6);
    o[0] = r; o[1] = g; o[2] = bb; o[3] = h;
  },
  sand: (u, v, o) => {
    const warp = fbmT(u, v, 4, 3, 31) * 0.5;
    const rip = Math.sin((u * 6 + warp * 2 + fbmT(u, v, 8, 2, 32) * 0.4) * Math.PI * 2 * 3.0);
    const grain = fbmT(u, v, 128, 1, 33);
    const large = fbmT(u, v, 4, 4, 34);
    let h = 0.5 + 0.22 * rip * (0.4 + large) + 0.2 * (grain - 0.5) + 0.2 * (large - 0.5);
    h = Math.min(1, Math.max(0, h));
    const sh = 0.82 + 0.3 * h;
    const speck = idr(Math.floor(u * 512) * 977 + Math.floor(v * 512), 7) > 0.97 ? 0.15 : 0;
    o[0] = (0.74 + speck) * sh; o[1] = (0.6 + speck * 0.8) * sh; o[2] = (0.4 + speck * 0.5) * sh; o[3] = h;
  },
  snow: (u, v, o) => {
    const big = fbmT(u, v, 3, 5, 41), fine = fbmT(u, v, 64, 2, 42), mid = fbmT(u, v, 12, 3, 43);
    const h = 0.55 * big + 0.25 * mid + 0.2 * fine;
    const sh = 0.86 + 0.2 * h;
    const bl = sstep(0.55, 0.3, h) * 0.08;
    o[0] = (0.9 - bl) * sh; o[1] = (0.93 - bl * 0.5) * sh; o[2] = 1.0 * sh; o[3] = h;
  },
  ice: (u, v, o) => {
    const c = voronoi(u, v, 7, 51);
    const edge = c.f2 - c.f1;
    const crack = sstep(0.07, 0.0, edge);
    const base = fbmT(u, v, 3, 4, 52), mid = fbmT(u, v, 10, 3, 53);
    const bub = voronoi(u, v, 40, 54);
    const bubble = bub.f1 < 0.12 && idr(bub.id, 2) > 0.75 ? 0.15 : 0;
    const h = 0.6 + 0.2 * (base - 0.5) - crack * 0.35;
    const w = crack * 0.7 + bubble;
    o[0] = mix(0.52 + 0.1 * mid, 0.92, w); o[1] = mix(0.68 + 0.1 * mid, 0.96, w); o[2] = mix(0.8 + 0.08 * base, 1, w); o[3] = h;
  },
  grass: (u, v, o) => {
    const blades = fbmT(u * 1, v * 1, 128, 1, 61);
    const stretch = vnoise(u * 90, v * 12, 128, 62) * 0.5 + vnoise(u * 160, v * 20, 256, 63) * 0.5;
    const patch = fbmT(u, v, 4, 4, 64), dry = fbmT(u, v, 6, 3, 65);
    const clover = voronoi(u, v, 14, 66);
    let h = 0.5 * stretch + 0.3 * blades + 0.2 * patch;
    let r = mix(0.06, 0.27, h) * (0.8 + 0.5 * dry), g = mix(0.09, 0.33, h) * (0.9 + 0.2 * patch), b = mix(0.028, 0.095, h);
    r = mix(r, r * 1.5 + 0.06, sstep(0.55, 0.8, dry) * 0.6); g = mix(g, g * 0.9 + 0.02, sstep(0.55, 0.8, dry) * 0.6);
    if (clover.f1 < 0.22 && idr(clover.id, 1) > 0.6) { r *= 0.8; g = g * 1.15 + 0.03; h = 0.7; }
    const soil = sstep(0.62, 0.78, fbmT(u, v, 5, 3, 67));
    r = mix(r, 0.2 * (0.6 + h), soil * 0.55); g = mix(g, 0.14 * (0.6 + h), soil * 0.55); b = mix(b, 0.08 * (0.6 + h), soil * 0.55);
    const straw = sstep(0.68, 0.86, fbmT(u, v, 24, 2, 68)) * stretch;
    r = mix(r, 0.46 * (0.6 + h), straw * 0.5); g = mix(g, 0.38 * (0.6 + h), straw * 0.5); b = mix(b, 0.2 * (0.6 + h), straw * 0.5);
    o[0] = r; o[1] = g; o[2] = b; o[3] = h;
  },
  forest: (u, v, o) => {
    const wu = u + warpU(u, v, 70, 0.03), wv = v + warpV(u, v, 70, 0.03);
    const base = fbmT(u, v, 4, 5, 71), fine = fbmT(u, v, 48, 2, 72);
    let r = mix(0.1, 0.19, base), g = mix(0.07, 0.125, base), b = mix(0.04, 0.07, base);
    let h = 0.35 * base + 0.2 * fine;
    const pal = [[0.38, 0.21, 0.08], [0.5, 0.33, 0.11], [0.3, 0.17, 0.07], [0.42, 0.27, 0.1], [0.32, 0.29, 0.1], [0.55, 0.4, 0.15]];
    // camadas de folhas secas sobrepostas (alongadas e rotacionadas por região)
    for (let pass = 0; pass < 3; pass++) {
      const per = [10, 16, 26][pass];
      const sxs = [0.5, 1, 0.65][pass], sys = [1, 0.55, 0.9][pass];
      const lf = voronoi(wu, wv, per, 73 + pass * 5, sxs, sys);
      const lim = 0.5;
      if (lf.f1 < lim) {
        const kk = idr(lf.id, 1 + pass);
        const t = 1 - lf.f1 / lim;
        const a = sstep(0.05, 0.4, t) * (pass === 0 ? 0.9 : 0.7);
        const p = pal[Math.floor(kk * pal.length) % pal.length];
        const sh = 0.45 + 0.65 * t;
        r = mix(r, p[0] * sh, a); g = mix(g, p[1] * sh, a); b = mix(b, p[2] * sh, a);
        h = mix(h, 0.4 + 0.5 * t * (0.5 + 0.5 * kk), a * 0.8);
      }
    }
    // agulhas de pinheiro (traços finos)
    const nd = vnoise(u * 220 + vnoise(u * 20, v * 20, 32, 77) * 6, v * 24, 256, 78);
    const needle = sstep(0.78, 0.86, nd) * 0.55;
    r = mix(r, 0.45, needle * 0.5); g = mix(g, 0.28, needle * 0.5); b = mix(b, 0.12, needle * 0.5);
    // musgo
    const moss = sstep(0.58, 0.72, fbmT(wu, wv, 5, 4, 74));
    r = mix(r, 0.09 + 0.05 * fine, moss * 0.8); g = mix(g, 0.2 + 0.1 * fine, moss * 0.8); b = mix(b, 0.04, moss * 0.8);
    h += moss * 0.2;
    o[0] = r; o[1] = g; o[2] = b; o[3] = Math.min(1, h);
  },
  rock: (u, v, o) => {
    const wu = u + warpU(u, v, 80, 0.18), wv = v + warpV(u, v, 80, 0.18);
    const strata = 0.5 + 0.5 * Math.sin((wv * 6 + fbmT(wu, wv, 4, 3, 81) * 2.4) * Math.PI * 2);
    const big = fbmT(wu, wv, 4, 5, 82), fine = fbmT(u, v, 64, 2, 83);
    // fendas orgânicas: cristas de ruído deformado
    const rid = Math.abs(fbmT(wu * 1, wv * 1, 4, 4, 84) - 0.5);
    const rid2 = Math.abs(fbmT(wu * 1, wv * 1, 8, 3, 85) - 0.5);
    const crack = Math.max(sstep(0.05, 0.012, rid), sstep(0.03, 0.008, rid2) * 0.45) * sstep(0.4, 0.6, fbmT(u, v, 3, 3, 89));
    let h = 0.4 * big + 0.15 * strata + 0.2 * fine + 0.2 * sstep(0.0, 0.15, rid) - crack * 0.45;
    h = Math.min(1, Math.max(0, h));
    const sh = 0.4 + 0.75 * h;
    const warm = fbmT(u, v, 3, 3, 86);
    let r = (0.5 + 0.1 * warm) * sh, g = (0.48 + 0.04 * warm) * sh, b = (0.45 - 0.05 * warm) * sh;
    const band = 0.9 + 0.2 * strata;
    r *= band; g *= band; b *= band;
    const lich = fbmT(u, v, 14, 3, 87);
    if (lich > 0.66) { const t = sstep(0.66, 0.76, lich) * 0.3; r = mix(r, 0.52, t); g = mix(g, 0.56, t); b = mix(b, 0.2, t); }
    const moss = sstep(0.7, 0.8, fbmT(wu, wv, 6, 4, 88)) * 0.3;
    r = mix(r, 0.12, moss); g = mix(g, 0.22, moss); b = mix(b, 0.06, moss);
    r *= 1 - crack * 0.7; g *= 1 - crack * 0.7; b *= 1 - crack * 0.7;
    o[0] = r; o[1] = g; o[2] = b; o[3] = h;
  },
  asphalt: (u, v, o) => {
    const grain = vnoise(u * 256, v * 256, 256, 91), grain2 = vnoise(u * 128, v * 128, 128, 92);
    const patch = fbmT(u, v, 4, 4, 93), big = fbmT(u, v, 2, 3, 94);
    const cr = Math.abs(fbmT(u, v, 8, 4, 95) - 0.5);
    const crack = sstep(0.012, 0.0, cr) * sstep(0.45, 0.6, patch);
    const agg = grain > 0.86 ? 0.2 : grain2 > 0.9 ? 0.12 : 0;
    const l = 0.095 + 0.05 * patch + 0.03 * big + agg + 0.03 * (grain - 0.5);
    const h = 0.5 + 0.35 * (grain - 0.5) + agg - crack * 0.5;
    o[0] = l * (1 - crack * 0.7); o[1] = l * (1 - crack * 0.7); o[2] = l * 1.04 * (1 - crack * 0.7); o[3] = h;
  },
};

const cache = new Map<string, THREE.DataTexture>();
export function terrainTexture(kind: TexKind, size = [256, 384, 512][GFX.tex]): THREE.DataTexture {
  const key = kind + size;
  const c = cache.get(key);
  if (c) return c;
  const data = new Uint8Array(size * size * 4);
  const o = [0, 0, 0, 0];
  const f = GEN[kind];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      f((x + 0.5) / size, (y + 0.5) / size, o);
      const i = (y * size + x) * 4;
      const gr = 1 + (idr(x * 7919 + y, 11) - 0.5) * 0.07;
      data[i] = Math.min(255, Math.max(0, o[0] * 255 * gr));
      data[i + 1] = Math.min(255, Math.max(0, o[1] * 255 * gr));
      data[i + 2] = Math.min(255, Math.max(0, o[2] * 255 * gr));
      data[i + 3] = Math.min(255, Math.max(0, o[3] * 255));
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  cache.set(key, t);
  return t;
}

let noiseTex: THREE.DataTexture | null = null;
export function macroNoiseTexture(): THREE.DataTexture {
  if (noiseTex) return noiseTex;
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size, i = (y * size + x) * 4;
      data[i] = fbmT(u, v, 4, 4, 101) * 255;
      data[i + 1] = fbmT(u, v, 8, 4, 102) * 255;
      data[i + 2] = fbmT(u, v, 16, 3, 103) * 255;
      data[i + 3] = fbmT(u, v, 32, 2, 104) * 255;
    }
  noiseTex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true;
  noiseTex.needsUpdate = true;
  return noiseTex;
}

export function disposeTextureCache() { /* texturas são reaproveitadas entre mapas */ }
