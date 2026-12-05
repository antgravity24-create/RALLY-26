// Utilidades matemáticas e ruído — compartilhadas por todos os agentes
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const sign = (x: number) => (x < 0 ? -1 : 1);

export function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x: number, y: number, s = 0): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const GX = [1, -1, 1, -1, 0.7071, -0.7071, 0.7071, -0.7071];
const GY = [1, 1, -1, -1, 0.7071, 0.7071, -0.7071, -0.7071];

export class Noise {
  p = new Uint8Array(512);
  constructor(seed: number) {
    const r = mulberry32(seed * 9973 + 17);
    const a = new Uint8Array(256);
    for (let i = 0; i < 256; i++) a[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    for (let i = 0; i < 512; i++) this.p[i] = a[i & 255];
  }
  /** Perlin 2D, resultado aprox. -1..1 */
  perlin(x: number, y: number): number {
    const xi = Math.floor(x),
      yi = Math.floor(y);
    const xf = x - xi,
      yf = y - yi;
    const X = xi & 255,
      Y = yi & 255;
    const p = this.p;
    const g00 = p[p[X] + Y] & 7,
      g10 = p[p[X + 1] + Y] & 7,
      g01 = p[p[X] + Y + 1] & 7,
      g11 = p[p[X + 1] + Y + 1] & 7;
    const n00 = GX[g00] * xf + GY[g00] * yf;
    const n10 = GX[g10] * (xf - 1) + GY[g10] * yf;
    const n01 = GX[g01] * xf + GY[g01] * (yf - 1);
    const n11 = GX[g11] * (xf - 1) + GY[g11] * (yf - 1);
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const a = n00 + (n10 - n00) * u;
    const b = n01 + (n11 - n01) * u;
    return (a + (b - a) * v) * 1.41;
  }
  n01(x: number, y: number) {
    return clamp(0.5 + 0.5 * this.perlin(x, y), 0, 1);
  }
  fbm(x: number, y: number, oct = 4, lac = 2.03, gain = 0.5): number {
    let a = 1,
      f = 1,
      s = 0,
      n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * this.perlin(x * f + i * 31.7, y * f - i * 17.3);
      n += a;
      a *= gain;
      f *= lac;
    }
    return s / n;
  }
  ridged(x: number, y: number, oct = 4): number {
    let a = 0.5,
      f = 1,
      s = 0,
      w = 1;
    for (let i = 0; i < oct; i++) {
      let n = 1 - Math.abs(this.perlin(x * f + i * 13.1, y * f + i * 7.7));
      n = n * n * w;
      w = clamp(n * 1.6, 0, 1);
      s += n * a;
      a *= 0.5;
      f *= 2.1;
    }
    return clamp(s * 1.25, 0, 1);
  }
}

export const rnd = (r: () => number, a: number, b: number) => a + (r() - 0.5 + 0.5) * (b - a);

/** Estado global de qualidade gráfica (definido antes de gerar texturas/materiais) */
export const GFX = { tex: 1 as 0 | 1 | 2, msaa: 0, a2c: false };
