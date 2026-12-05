// AGENTE 3 (Vegetation Specialist): texturas de casca (altura → normal map), folhas, agulhas, samambaias e gramíneas
// Cascas são geradas por ruído periódico (sem emendas), com fissuras, placas, líquen e musgo.
import * as THREE from 'three';
import { mulberry32, GFX } from './util';

const cache = new Map<string, any>();
const LEAF_SIZE = () => [256, 384, 512][GFX.tex];

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, r: () => number) => void, seed: number, srgb = true, scale = 1) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
  const c = cv.getContext('2d')!;
  c.scale(scale, scale);
  draw(c, mulberry32(seed));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

/** folha com contorno escuro, degradê, nervura central e nervuras laterais */
function leafShape(c: CanvasRenderingContext2D, x: number, y: number, len: number, wid: number, ang: number, col: string, col2: string, vein = true, edge = true) {
  c.save(); c.translate(x, y); c.rotate(ang);
  const g = c.createLinearGradient(0, -wid, 0, wid);
  g.addColorStop(0, col2); g.addColorStop(0.5, col); g.addColorStop(1, col2);
  c.fillStyle = g;
  c.beginPath(); c.moveTo(0, 0);
  c.bezierCurveTo(len * 0.25, -wid, len * 0.7, -wid * 0.8, len, 0);
  c.bezierCurveTo(len * 0.7, wid * 0.8, len * 0.25, wid, 0, 0);
  c.fill();
  if (edge) { c.strokeStyle = 'rgba(14,26,8,0.55)'; c.lineWidth = Math.max(0.5, wid * 0.07); c.stroke(); }
  if (vein) {
    c.strokeStyle = 'rgba(200,215,150,0.38)'; c.lineWidth = Math.max(0.5, wid * 0.07);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.95, 0); c.stroke();
    c.strokeStyle = 'rgba(30,50,15,0.28)'; c.lineWidth = Math.max(0.4, wid * 0.035);
    c.beginPath();
    for (let k = 1; k <= 4; k++) { const f = k / 5; for (const sd of [-1, 1]) { c.moveTo(len * f, 0); c.lineTo(len * (f + 0.14), sd * wid * 0.62 * (1 - f * 0.5)); } }
    c.stroke();
  }
  c.restore();
}

export type LeafKind = 'broad' | 'big' | 'needle' | 'fern' | 'grass' | 'meadow' | 'euca' | 'frond' | 'banana' | 'dry' | 'cypress' | 'snowy';

/** normal map derivada da luminância × alfa da folha (nervuras e relevo) */
function normalFromCanvas(cv: HTMLCanvasElement, strength: number): THREE.DataTexture {
  const W = cv.width, H = cv.height;
  const d = cv.getContext('2d')!.getImageData(0, 0, W, H).data;
  const h = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) h[i] = (d[i * 4 + 3] / 255) * (0.35 + 0.65 * ((d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255));
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const xl = h[y * W + ((x - 1 + W) % W)], xr = h[y * W + ((x + 1) % W)];
    const yu = h[((y - 1 + H) % H) * W + x], yd = h[((y + 1) % H) * W + x];
    // canvas: linha 0 = topo (v=1) → inverter o eixo Y da normal
    let nx = (xl - xr) * strength, ny = (yd - yu) * strength * -1, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const o = (y * W + x) * 4; out[o] = (nx * 0.5 + 0.5) * 255; out[o + 1] = (ny * 0.5 + 0.5) * 255; out[o + 2] = (nz * 0.5 + 0.5) * 255; out[o + 3] = 255;
  }
  // DataTexture usa v crescente por linha; o canvas é invertido (flipY): espelha as linhas
  const flip = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) flip.set(out.subarray(y * W * 4, (y + 1) * W * 4), (H - 1 - y) * W * 4);
  const t = new THREE.DataTexture(flip, W, H, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
export function leafNormal(kind: LeafKind): THREE.DataTexture | null {
  const key = 'leafN' + kind;
  if (cache.has(key)) return cache.get(key);
  const tex = leafTexture(kind);
  const small = kind === 'grass' || kind === 'meadow' || kind === 'dry' || kind === 'cypress';
  const n = small ? null : normalFromCanvas(tex.image as HTMLCanvasElement, 1.6);
  cache.set(key, n);
  return n;
}

export function leafTexture(kind: LeafKind): THREE.CanvasTexture {
  const key = 'leaf' + kind;
  if (cache.has(key)) return cache.get(key);
  let t: THREE.CanvasTexture;
  const S = LEAF_SIZE() / 256;
  switch (kind) {
    case 'broad':
    case 'snowy':
      t = canvasTex(256, 256, (c, r) => {
        // camada de fundo: folhas escuras (sombra interna da copa)
        for (let i = 0; i < 120; i++) {
          const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 104;
          leafShape(c, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 28 + r() * 16, 9 + r() * 5, r() * 6.28, hsl(92 + r() * 20, 30 + r() * 10, 13 + r() * 6), hsl(100, 32, 8), false);
        }
        // folhas médias
        for (let i = 0; i < 130; i++) {
          const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 100;
          leafShape(c, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 26 + r() * 16, 8.5 + r() * 5, r() * 6.28, hsl(86 + r() * 26, 34 + r() * 12, 20 + r() * 9), hsl(96, 34, 12), true);
        }
        // folhas da frente, mais claras, com sombra projetada
        c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 3; c.shadowOffsetX = 1.2; c.shadowOffsetY = 2;
        for (let i = 0; i < 90; i++) {
          const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 96;
          const yel = r() < 0.12;
          leafShape(c, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 26 + r() * 16, 8.5 + r() * 5, r() * 6.28, yel ? hsl(62 + r() * 12, 42, 33 + r() * 8) : hsl(84 + r() * 28, 36 + r() * 14, 27 + r() * 11), hsl(92, 36, 16), true);
        }
      }, 1, true, S);
      break;
    case 'big':
      t = canvasTex(256, 256, (c, r) => {
        c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 3; c.shadowOffsetY = 2;
        for (let i = 0; i < 30; i++) {
          const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 70;
          leafShape(c, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 70 + r() * 36, 20 + r() * 12, a + (r() - 0.5) * 1.6, hsl(100 + r() * 24, 38 + r() * 12, 20 + r() * 12), hsl(108, 40, 11 + r() * 6));
        }
      }, 2, true, S);
      break;
    case 'needle':
      t = canvasTex(256, 512, (c, r) => {
        c.strokeStyle = 'rgb(58,40,24)'; c.lineWidth = 3; c.beginPath(); c.moveTo(128, 512); c.quadraticCurveTo(122, 250, 128, 6); c.stroke();
        for (let i = 0; i < 2600; i++) {
          const y = 8 + r() * 500, side = r() < 0.5 ? -1 : 1, taper = 1 - y / 560;
          const len = (22 + r() * 70) * (0.45 + 0.7 * (y / 512 < 0.1 ? y / 51 : 1)) * (0.5 + taper * 0.7);
          const a = 0.45 + r() * 0.7, x0 = 128 + (r() - 0.5) * 3;
          const tip = r();
          c.strokeStyle = hsl(98 + r() * 30, 30 + r() * 14, 9 + r() * 18 + (side > 0 ? 2 : 0));
          c.lineWidth = 0.9 + r() * 0.8;
          c.beginPath(); c.moveTo(x0, 512 - y);
          c.lineTo(x0 + side * Math.sin(a) * len, 512 - y - Math.cos(a) * len * 0.8 + r() * 6);
          c.stroke();
          if (tip > 0.8) { c.strokeStyle = hsl(86, 40, 32, 0.6); c.lineWidth = 0.8; c.beginPath(); c.moveTo(x0 + side * Math.sin(a) * len * 0.8, 512 - y - Math.cos(a) * len * 0.64); c.lineTo(x0 + side * Math.sin(a) * len, 512 - y - Math.cos(a) * len * 0.8); c.stroke(); }
        }
      }, 3, true, S);
      break;
    case 'fern':
      t = canvasTex(256, 256, (c, r) => {
        c.strokeStyle = 'rgb(52,70,26)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(128, 256); c.quadraticCurveTo(122, 130, 135, 6); c.stroke();
        const n = 34;
        for (let i = 0; i < n; i++) {
          const f = i / n, y = 250 - f * 240, x = 128 + Math.sin(f * 2) * -4 + f * 6;
          const len = 105 * Math.sin(Math.PI * Math.min(1, f * 0.95 + 0.12)) * (1 - f * 0.55) + 8;
          for (const sd of [-1, 1]) leafShape(c, x, y, len, 5.5 * (1 - f * 0.4), sd > 0 ? -0.55 - f * 0.25 : Math.PI + 0.55 + f * 0.25, hsl(100 + r() * 16, 40 + r() * 8, 20 + r() * 10), hsl(108, 44, 11), false);
        }
      }, 4, true, S);
      break;
    case 'grass':
    case 'meadow':
      t = canvasTex(256, 256, (c, r) => {
        const n = 70;
        for (let i = 0; i < n; i++) {
          const x = 20 + r() * 216, h = 90 + r() * 150, bend = (r() - 0.5) * 80, w = 2.4 + r() * 3.6;
          const g = c.createLinearGradient(0, 256, 0, 256 - h);
          const dry = r() < 0.18;
          g.addColorStop(0, hsl(82, 40, 10)); g.addColorStop(0.55, hsl(dry ? 52 : 76 + r() * 14, dry ? 34 : 38, dry ? 30 : 22 + r() * 6)); g.addColorStop(1, hsl(dry ? 46 : 70 + r() * 20, dry ? 40 : 44, dry ? 44 : 34 + r() * 12));
          c.fillStyle = g;
          c.beginPath(); c.moveTo(x - w, 256); c.quadraticCurveTo(x - w * 0.5 + bend * 0.2, 256 - h * 0.55, x + bend, 256 - h);
          c.quadraticCurveTo(x + w * 0.5 + bend * 0.2, 256 - h * 0.55, x + w, 256); c.fill();
        }
        if (kind === 'meadow') {
          const cols = ['#ece6da', '#e8c840', '#b868c4', '#f07a50', '#f8f8f8'];
          for (let i = 0; i < 16; i++) {
            const x = 30 + r() * 196, y = 20 + r() * 110;
            c.strokeStyle = hsl(90, 38, 24); c.lineWidth = 2; c.beginPath(); c.moveTo(x, 256); c.lineTo(x + (r() - 0.5) * 20, y); c.stroke();
            c.fillStyle = cols[Math.floor(r() * cols.length)]; c.beginPath(); c.arc(x + (r() - 0.5) * 20, y, 4.5 + r() * 3, 0, 6.28); c.fill();
            c.fillStyle = 'rgba(220,170,40,0.9)'; c.beginPath(); c.arc(x + (r() - 0.5) * 20, y, 1.6, 0, 6.28); c.fill();
          }
        }
      }, kind === 'grass' ? 5 : 6, true, S);
      break;
    case 'euca':
      t = canvasTex(256, 256, (c, r) => {
        c.strokeStyle = 'rgb(90,70,50)'; c.lineWidth = 2; c.beginPath(); c.moveTo(128, 0); c.lineTo(128, 60); c.stroke();
        c.shadowColor = 'rgba(0,0,0,0.4)'; c.shadowBlur = 2; c.shadowOffsetY = 1.5;
        for (let i = 0; i < 80; i++) {
          const x = 128 + (r() - 0.5) * 120, y = 10 + r() * 80;
          leafShape(c, x, y, 70 + r() * 80, 4.6 + r() * 3, Math.PI / 2 + (r() - 0.5) * 0.9 + (x - 128) * 0.004, hsl(128 + r() * 24, 18 + r() * 12, 26 + r() * 14), hsl(120, 22, 17));
        }
      }, 7, true, S);
      break;
    case 'frond':
      t = canvasTex(512, 128, (c, r) => {
        c.strokeStyle = 'rgb(70,88,34)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 64); c.lineTo(512, 64); c.stroke();
        for (let i = 0; i < 52; i++) {
          const x = 20 + i * 9.2, len = 60 * Math.sin(Math.PI * (0.1 + 0.9 * (1 - i / 60))) + 10;
          for (const sd of [-1, 1]) leafShape(c, x, 64, len, 3.2, sd * (1.25 - i * 0.004), hsl(96 + r() * 16, 42, 20 + r() * 12), hsl(106, 44, 12), false);
        }
      }, 8, true, S);
      break;
    case 'banana':
      t = canvasTex(256, 512, (c, r) => {
        const g = c.createLinearGradient(0, 512, 0, 0);
        g.addColorStop(0, hsl(100, 42, 17)); g.addColorStop(1, hsl(92, 46, 30));
        c.fillStyle = g;
        c.beginPath(); c.moveTo(128, 512); c.bezierCurveTo(0, 380, -10, 100, 128, 4); c.bezierCurveTo(266, 100, 256, 380, 128, 512); c.fill();
        c.strokeStyle = 'rgba(20,50,8,0.45)'; c.lineWidth = 1.2;
        for (let i = 0; i < 40; i++) { const y = 30 + i * 11.5; c.beginPath(); c.moveTo(128, y + 14); c.lineTo(128 + (r() < 0.5 ? -1 : 1) * 118 * Math.sin(y / 512 * 3), y - 8); c.stroke(); }
        c.strokeStyle = 'rgb(150,172,90)'; c.lineWidth = 4; c.beginPath(); c.moveTo(128, 512); c.lineTo(128, 4); c.stroke();
        c.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 12; i++) { const y = 40 + r() * 440, side = r() < 0.5 ? 0 : 256; c.beginPath(); c.moveTo(side, y); c.lineTo(side === 0 ? 40 + r() * 40 : 216 - r() * 40, y + 10 + r() * 20); c.lineTo(side, y + 22); c.fill(); }
      }, 9, true, S);
      break;
    case 'dry':
      t = canvasTex(256, 256, (c, r) => {
        for (let i = 0; i < 26; i++) {
          const a = -Math.PI / 2 + (r() - 0.5) * 2.2, len = 70 + r() * 100;
          c.strokeStyle = hsl(30 + r() * 15, 26, 28 + r() * 14); c.lineWidth = 1.5 + r() * 1.5;
          c.beginPath(); c.moveTo(128, 256); c.lineTo(128 + Math.cos(a) * len, 256 + Math.sin(a) * len); c.stroke();
          for (let j = 0; j < 8; j++) { const f = 0.3 + j * 0.09; leafShape(c, 128 + Math.cos(a) * len * f, 256 + Math.sin(a) * len * f, 18 + r() * 10, 4, a + (r() - 0.5) * 2, hsl(42 + r() * 20, 30, 36 + r() * 18), hsl(38, 28, 26), false); }
        }
      }, 10, true, S);
      break;
    case 'cypress':
      t = canvasTex(256, 256, (c, r) => {
        for (let i = 0; i < 520; i++) {
          const x = r() * 256, y = r() * 256, rad = 5 + r() * 11;
          c.fillStyle = hsl(112 + r() * 22, 28 + r() * 12, 9 + r() * 15);
          c.beginPath(); c.ellipse(x, y, rad, rad * 0.7, r() * 3, 0, 6.28); c.fill();
        }
      }, 11, true, S);
      break;
  }
  cache.set(key, t);
  return t;
}

// ---------------------------------------------------------------------------------------------
// Cascas: campo de altura periódico → albedo + normal map (DataTexture, mipmaps)
// ---------------------------------------------------------------------------------------------
export type BarkKind = 'rough' | 'birch' | 'pine' | 'palm' | 'euca' | 'dead';

function hsh(ix: number, iy: number, s: number) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function pn(x: number, y: number, px: number, py: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = hsh(x0, y0, s), b = hsh(x1, y0, s), c = hsh(x0, y1, s), d = hsh(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function pf(u: number, v: number, px: number, py: number, oct: number, s: number) {
  let a = 0.5, sum = 0, n = 0;
  for (let o = 0; o < oct; o++) { sum += a * pn(u * px, v * py, px, py, s + o * 17); n += a; a *= 0.5; px *= 2; py *= 2; }
  return sum / n;
}
/** celular periódico: [f1, f2, id] */
const CEL = { f1: 0, f2: 0, id: 0 };
function cell(u: number, v: number, px: number, py: number, s: number) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ((xi + i) % px + px) % px, cy = ((yi + j) % py + py) % py;
    const fx = xi + i + hsh(cx, cy, s), fy = yi + j + hsh(cx, cy, s + 9);
    const d = Math.hypot((fx - x) * (py / px), fy - y) ;
    if (d < f1) { f2 = f1; f1 = d; id = hsh(cx, cy, s + 21); } else if (d < f2) f2 = d;
  }
  CEL.f1 = f1; CEL.f2 = f2; CEL.id = id;
  return CEL;
}
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mx = (a: number, b: number, t: number) => a + (b - a) * t;

function barkPixel(kind: BarkKind, u: number, v: number, o: number[]) {
  const s = kind.length * 13;
  let r: number, g: number, b: number, h: number;
  const tone = pf(u, v, 4, 4, 3, s + 40);
  const fine = pf(u, v, 64, 96, 2, s + 4);
  if (kind === 'rough') {
    const w = (pf(u, v, 3, 3, 3, s + 1) - 0.5) * 0.11;
    const n = pf(u + w, v, 10, 3, 4, s + 2);
    const ridge = Math.abs(n - 0.5) * 2;
    h = ss(0.015, 0.42, ridge);
    const cross = pf(u, v, 10, 22, 2, s + 3);
    h *= 0.72 + 0.28 * ss(0.3, 0.55, cross);
    h = h * 0.82 + (fine - 0.5) * 0.3;
    const L = mx(0.05, 0.36, ss(0, 1, h));
    r = L * (1.0 + 0.25 * (tone - 0.5)); g = L * 0.82 * (1 + 0.12 * (tone - 0.5)); b = L * 0.66;
    const moss = ss(0.6, 0.78, pf(u, v, 6, 5, 3, s + 5)) * (0.45 + 0.55 * h);
    r = mx(r, 0.2 * (0.6 + h), moss * 0.7); g = mx(g, 0.3 * (0.6 + h), moss * 0.7); b = mx(b, 0.12 * (0.6 + h), moss * 0.7);
    const lich = ss(0.86, 0.94, pn(u * 40, v * 60, 40, 60, s + 6)) * h;
    r = mx(r, 0.55, lich * 0.6); g = mx(g, 0.58, lich * 0.6); b = mx(b, 0.42, lich * 0.6);
  } else if (kind === 'pine') {
    const w = (pf(u, v, 3, 4, 3, s + 1) - 0.5) * 0.08;
    const c = cell(u + w, v, 6, 8, s + 2);
    const plate = ss(0.02, 0.2, c.f2 - c.f1);
    const flake = pf(u, v, 12, 44, 2, s + 3);
    h = plate * (0.7 + 0.3 * c.id) * (0.85 + 0.25 * ss(0.3, 0.6, flake)) + (fine - 0.5) * 0.18;
    const L = mx(0.04, 0.34, Math.min(1, Math.max(0, h)));
    r = L * (1.0 + 0.5 * c.id * 0.5); g = L * (0.58 + 0.12 * c.id); b = L * 0.42;
    const moss = ss(0.66, 0.82, pf(u, v, 5, 5, 3, s + 5)) * 0.5;
    r = mx(r, 0.16, moss); g = mx(g, 0.24, moss); b = mx(b, 0.1, moss);
  } else if (kind === 'birch') {
    const crack = ss(0.035, 0.0, Math.abs(pf(u, v, 5, 3, 3, s + 1) - 0.5));
    const dash = ss(0.72, 0.8, pn(u * 6, v * 74, 6, 74, s + 2)) * ss(0.35, 0.6, pf(u, v, 3, 5, 2, s + 3));
    const dash2 = ss(0.8, 0.86, pn(u * 12, v * 40, 12, 40, s + 7)) * 0.7;
    h = 0.62 - Math.max(dash, dash2) * 0.35 - crack * 0.3 + (fine - 0.5) * 0.12;
    const L = 0.62 + 0.18 * (tone - 0.5) + 0.12 * (fine - 0.5);
    r = L * 1.04; g = L * 1.02; b = L * 0.95;
    const dk = Math.max(dash, dash2, crack * 0.9);
    r = mx(r, 0.05, dk * 0.9); g = mx(g, 0.045, dk * 0.9); b = mx(b, 0.04, dk * 0.9);
    const moss = ss(0.68, 0.84, pf(u, v, 4, 4, 3, s + 5)) * 0.35; r = mx(r, 0.3, moss); g = mx(g, 0.34, moss); b = mx(b, 0.22, moss);
  } else if (kind === 'euca') {
    const streak = pf(u, v, 16, 2, 3, s + 1);
    const patch = pf(u, v, 3, 2, 3, s + 2);
    const ribbon = ss(0.45, 0.55, pf(u, v, 8, 3, 2, s + 3));
    h = 0.5 + 0.28 * (streak - 0.5) + 0.12 * ribbon + (fine - 0.5) * 0.1;
    const cream = [0.62, 0.56, 0.46], gray = [0.45, 0.48, 0.42], tan = [0.6, 0.42, 0.3];
    const k1 = ss(0.38, 0.55, patch), k2 = ss(0.55, 0.7, patch);
    r = mx(mx(cream[0], gray[0], k1), tan[0], k2); g = mx(mx(cream[1], gray[1], k1), tan[1], k2); b = mx(mx(cream[2], gray[2], k1), tan[2], k2);
    const sh = 0.78 + 0.4 * h; r *= sh; g *= sh; b *= sh;
  } else if (kind === 'palm') {
    const ring = Math.pow(Math.abs(Math.sin((v + (pf(u, v, 4, 4, 2, s + 1) - 0.5) * 0.02) * Math.PI * 2 * 18)), 0.5);
    const fib = pf(u, v, 40, 5, 3, s + 2);
    h = 0.35 + 0.4 * ring + 0.25 * fib;
    const L = 0.2 + 0.28 * h;
    r = L * 1.12; g = L * 0.95; b = L * 0.72;
    const moss = ss(0.65, 0.8, pf(u, v, 4, 4, 3, s + 5)) * 0.3; r = mx(r, 0.18, moss); g = mx(g, 0.26, moss);
  } else {
    // 'dead' — madeira cinza, rachada ao longo da fibra
    const w = (pf(u, v, 3, 3, 2, s + 1) - 0.5) * 0.09;
    const n = pf(u + w, v, 14, 2, 4, s + 2);
    const crack = ss(0.05, 0.0, Math.abs(n - 0.5) * 2 - 0.02);
    const grain = pf(u, v, 48, 6, 3, s + 3);
    h = 0.65 + 0.25 * (grain - 0.5) - crack * 0.55 + (fine - 0.5) * 0.2;
    const L = 0.42 + 0.22 * (grain - 0.5) + 0.12 * (tone - 0.5);
    r = L * 1.0; g = L * 0.95; b = L * 0.88;
    r *= 1 - crack * 0.75; g *= 1 - crack * 0.75; b *= 1 - crack * 0.75;
  }
  o[0] = r; o[1] = g; o[2] = b; o[3] = h;
}

export function barkTextures(kind: BarkKind): { map: THREE.Texture; bump: THREE.Texture; normal: THREE.Texture } {
  const key = 'bark' + kind;
  if (cache.has(key)) return cache.get(key);
  const k = [0.5, 1, 1][GFX.tex];
  const W = Math.round(512 * k), H = Math.round(1024 * k);
  const col = new Uint8Array(W * H * 4), hgt = new Float32Array(W * H);
  const o = [0, 0, 0, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    barkPixel(kind, (x + 0.5) / W, (y + 0.5) / H, o);
    const i = y * W + x;
    hgt[i] = o[3];
    // grão fino por pixel
    const n = (hsh(x, y, 7) - 0.5) * 0.05;
    col[i * 4] = Math.min(255, Math.max(0, (o[0] + n) * 255)); col[i * 4 + 1] = Math.min(255, Math.max(0, (o[1] + n) * 255)); col[i * 4 + 2] = Math.min(255, Math.max(0, (o[2] + n) * 255)); col[i * 4 + 3] = 255;
  }
  const nrm = new Uint8Array(W * H * 4);
  const str = kind === 'birch' ? 3 : kind === 'euca' ? 3.5 : 7;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const xl = hgt[y * W + ((x - 1 + W) % W)], xr = hgt[y * W + ((x + 1) % W)], yu = hgt[((y - 1 + H) % H) * W + x], yd = hgt[((y + 1) % H) * W + x];
    let nx = (xl - xr) * str, ny = (yu - yd) * str, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * W + x) * 4; nrm[i] = (nx * 0.5 + 0.5) * 255; nrm[i + 1] = (ny * 0.5 + 0.5) * 255; nrm[i + 2] = (nz * 0.5 + 0.5) * 255; nrm[i + 3] = 255;
  }
  const mk = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
  };
  const map = mk(col, true), normal = mk(nrm, false);
  const res = { map, normal, bump: normal };
  cache.set(key, res);
  return res;
}

// ---- texturas diversas ----
export function softTexture(): THREE.CanvasTexture {
  if (cache.has('soft')) return cache.get('soft');
  const t = canvasTex(128, 128, (c, r) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) { const x = r() * 128, y = r() * 128, rr = 10 + r() * 24; const gg = c.createRadialGradient(x, y, 0, x, y, rr); gg.addColorStop(0, 'rgba(255,255,255,0.12)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gg; c.fillRect(0, 0, 128, 128); }
    c.globalCompositeOperation = 'destination-in';
    const m = c.createRadialGradient(64, 64, 8, 64, 64, 64); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = m; c.fillRect(0, 0, 128, 128);
  }, 21);
  cache.set('soft', t);
  return t;
}
export function beamTexture(): THREE.CanvasTexture {
  if (cache.has('beam')) return cache.get('beam');
  const t = canvasTex(64, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 256);
    c.globalCompositeOperation = 'destination-in';
    const v = c.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.25, 'rgba(0,0,0,1)'); v.addColorStop(0.7, 'rgba(0,0,0,0.8)'); v.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = v; c.fillRect(0, 0, 64, 256);
  }, 22);
  cache.set('beam', t);
  return t;
}
export function waterNormal(): THREE.CanvasTexture {
  if (cache.has('wn')) return cache.get('wn');
  const S = 256;
  const t = canvasTex(S, S, (c, r) => {
    const hgt = new Float32Array(S * S);
    for (let k = 0; k < 90; k++) {
      const cx = r() * S, cy = r() * S, rad = 6 + r() * 20, a = (r() - 0.5) * 0.7;
      for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) { const d = Math.hypot(x, y) / rad; if (d < 1) hgt[(((cy + y) | 0) & (S - 1)) * S + (((cx + x) | 0) & (S - 1))] += Math.cos(d * Math.PI) * a * 0.5; }
    }
    const id = c.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = hgt[y * S + ((x + 1) & (S - 1))] - hgt[y * S + ((x - 1) & (S - 1))], dy = hgt[((y + 1) & (S - 1)) * S + x] - hgt[((y - 1) & (S - 1)) * S + x];
      const i = (y * S + x) * 4; id.data[i] = 128 + dx * 90; id.data[i + 1] = 128 + dy * 90; id.data[i + 2] = 255; id.data[i + 3] = 255;
    }
    c.putImageData(id, 0, 0);
  }, 23, false);
  cache.set('wn', t);
  return t;
}
export function treadTexture(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  if (cache.has('tread')) return cache.get('tread');
  const map = canvasTex(64, 64, (c, r) => {
    c.clearRect(0, 0, 64, 64);
    // sulco central com cristas laterais e padrão de chevron
    const g = c.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.12, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(0.88, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    c.globalCompositeOperation = 'destination-out'; c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 5;
    for (let y = -16; y < 80; y += 16) { c.beginPath(); c.moveTo(6, y + 16); c.lineTo(32, y); c.lineTo(58, y + 16); c.stroke(); }
    c.globalAlpha = 0.5; for (let i = 0; i < 60; i++) c.fillRect(r() * 64, r() * 64, 2, 2);
  }, 24);
  const normal = canvasTex(64, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, '#b8808a'); g.addColorStop(0.2, '#d88090'); g.addColorStop(0.5, '#8080ff'); g.addColorStop(0.8, '#2880a0'); g.addColorStop(1, '#4880a0');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  }, 25, false);
  const res = { map, normal };
  res.map.wrapS = res.map.wrapT = THREE.RepeatWrapping;
  cache.set('tread', res);
  return res;
}
