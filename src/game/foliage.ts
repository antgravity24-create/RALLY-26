// AGENTE 3 (Vegetation Specialist): texturas de casca, folhas, agulhas, samambaias e gramíneas (canvas)
import * as THREE from 'three';
import { mulberry32 } from './util';

const cache = new Map<string, any>();
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, r: () => number) => void, seed: number, srgb = true) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  draw(c, mulberry32(seed));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

function leafShape(c: CanvasRenderingContext2D, x: number, y: number, len: number, wid: number, ang: number, col: string, col2: string, vein = true) {
  c.save(); c.translate(x, y); c.rotate(ang);
  const g = c.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, col2); g.addColorStop(1, col);
  c.fillStyle = g;
  c.beginPath(); c.moveTo(0, 0);
  c.bezierCurveTo(len * 0.25, -wid, len * 0.7, -wid * 0.8, len, 0);
  c.bezierCurveTo(len * 0.7, wid * 0.8, len * 0.25, wid, 0, 0);
  c.fill();
  if (vein) { c.strokeStyle = 'rgba(20,40,10,0.45)'; c.lineWidth = Math.max(0.6, wid * 0.08); c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.95, 0); c.stroke(); }
  c.restore();
}

export type LeafKind = 'broad' | 'big' | 'needle' | 'fern' | 'grass' | 'meadow' | 'euca' | 'frond' | 'banana' | 'dry' | 'cypress' | 'snowy';

export function leafTexture(kind: LeafKind): THREE.CanvasTexture {
  const key = 'leaf' + kind;
  if (cache.has(key)) return cache.get(key);
  let t: THREE.CanvasTexture;
  switch (kind) {
    case 'broad':
    case 'snowy':
      t = canvasTex(256, 256, (c, r) => {
        for (let i = 0; i < 170; i++) {
          const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 100;
          const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
          const l = 28 + r() * 30;
          leafShape(c, x, y, 26 + r() * 16, 8 + r() * 5, r() * 6.28, hsl(85 + r() * 25, 45 + r() * 20, l + 8), hsl(95 + r() * 20, 50, l - 8));
        }
      }, 1);
      break;
    case 'big':
      t = canvasTex(256, 256, (c, r) => {
        for (let i = 0; i < 26; i++) {
          const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 70;
          leafShape(c, 128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 70 + r() * 36, 20 + r() * 12, a + (r() - 0.5) * 1.6, hsl(100 + r() * 25, 50 + r() * 15, 30 + r() * 14), hsl(110, 55, 20 + r() * 8));
        }
      }, 2);
      break;
    case 'needle':
      t = canvasTex(256, 512, (c, r) => {
        c.strokeStyle = 'rgb(70,48,28)'; c.lineWidth = 3; c.beginPath(); c.moveTo(128, 512); c.quadraticCurveTo(122, 250, 128, 6); c.stroke();
        for (let i = 0; i < 1500; i++) {
          const y = 8 + r() * 500, side = r() < 0.5 ? -1 : 1, taper = 1 - y / 560;
          const len = (22 + r() * 70) * (0.45 + 0.7 * (y / 512 < 0.1 ? y / 51 : 1)) * (0.5 + taper * 0.7);
          const a = 0.45 + r() * 0.7, x0 = 128 + (r() - 0.5) * 3;
          c.strokeStyle = hsl(100 + r() * 35, 35 + r() * 20, 14 + r() * 24 + (side > 0 ? 3 : 0));
          c.lineWidth = 1 + r() * 0.8;
          c.beginPath(); c.moveTo(x0, 512 - y);
          c.lineTo(x0 + side * Math.sin(a) * len, 512 - y - Math.cos(a) * len * 0.8 + r() * 6);
          c.stroke();
        }
      }, 3);
      break;
    case 'fern':
      t = canvasTex(256, 256, (c, r) => {
        c.strokeStyle = 'rgb(60,80,30)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(128, 256); c.quadraticCurveTo(122, 130, 135, 6); c.stroke();
        const n = 34;
        for (let i = 0; i < n; i++) {
          const f = i / n, y = 250 - f * 240, x = 128 + Math.sin(f * 2) * -4 + f * 6;
          const len = 105 * Math.sin(Math.PI * Math.min(1, f * 0.95 + 0.12)) * (1 - f * 0.55) + 8;
          for (const sd of [-1, 1]) leafShape(c, x, y, len, 5.5 * (1 - f * 0.4), sd > 0 ? -0.55 - f * 0.25 : Math.PI + 0.55 + f * 0.25, hsl(105 + r() * 15, 52, 32 + r() * 10), hsl(110, 55, 22), false);
        }
      }, 4);
      break;
    case 'grass':
    case 'meadow':
      t = canvasTex(256, 256, (c, r) => {
        const n = 60;
        for (let i = 0; i < n; i++) {
          const x = 20 + r() * 216, h = 90 + r() * 150, bend = (r() - 0.5) * 80, w = 3 + r() * 4;
          const g = c.createLinearGradient(0, 256, 0, 256 - h);
          g.addColorStop(0, hsl(85, 50, 16)); g.addColorStop(1, hsl(75 + r() * 25, 55, 34 + r() * 18));
          c.fillStyle = g;
          c.beginPath(); c.moveTo(x - w, 256); c.quadraticCurveTo(x - w * 0.5 + bend * 0.2, 256 - h * 0.55, x + bend, 256 - h);
          c.quadraticCurveTo(x + w * 0.5 + bend * 0.2, 256 - h * 0.55, x + w, 256); c.fill();
        }
        if (kind === 'meadow') {
          const cols = ['#f4f0e8', '#f2d44a', '#c070d0', '#ff7a50', '#fff'];
          for (let i = 0; i < 16; i++) {
            const x = 30 + r() * 196, y = 20 + r() * 110;
            c.strokeStyle = hsl(90, 45, 28); c.lineWidth = 2; c.beginPath(); c.moveTo(x, 256); c.lineTo(x + (r() - 0.5) * 20, y); c.stroke();
            c.fillStyle = cols[Math.floor(r() * cols.length)]; c.beginPath(); c.arc(x + (r() - 0.5) * 20, y, 5 + r() * 3, 0, 6.28); c.fill();
          }
        }
      }, kind === 'grass' ? 5 : 6);
      break;
    case 'euca':
      t = canvasTex(256, 256, (c, r) => {
        c.strokeStyle = 'rgb(90,70,50)'; c.lineWidth = 2; c.beginPath(); c.moveTo(128, 0); c.lineTo(128, 60); c.stroke();
        for (let i = 0; i < 70; i++) {
          const x = 128 + (r() - 0.5) * 120, y = 10 + r() * 80;
          leafShape(c, x, y, 70 + r() * 80, 5 + r() * 3, Math.PI / 2 + (r() - 0.5) * 0.9 + (x - 128) * 0.004, hsl(135 + r() * 20, 22 + r() * 12, 34 + r() * 14), hsl(120, 25, 25));
        }
      }, 7);
      break;
    case 'frond':
      t = canvasTex(512, 128, (c, r) => {
        c.strokeStyle = 'rgb(80,100,40)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 64); c.lineTo(512, 64); c.stroke();
        for (let i = 0; i < 52; i++) {
          const x = 20 + i * 9.2, len = 60 * Math.sin(Math.PI * (0.1 + 0.9 * (1 - i / 60))) + 10;
          for (const sd of [-1, 1]) leafShape(c, x, 64, len, 3.2, sd * (1.25 - i * 0.004) + (sd > 0 ? 0 : 0), hsl(100 + r() * 15, 55, 30 + r() * 12), hsl(110, 55, 22), false);
        }
      }, 8);
      break;
    case 'banana':
      t = canvasTex(256, 512, (c, r) => {
        const g = c.createLinearGradient(0, 512, 0, 0);
        g.addColorStop(0, hsl(100, 55, 24)); g.addColorStop(1, hsl(95, 55, 38));
        c.fillStyle = g;
        c.beginPath(); c.moveTo(128, 512); c.bezierCurveTo(0, 380, -10, 100, 128, 4); c.bezierCurveTo(266, 100, 256, 380, 128, 512); c.fill();
        c.strokeStyle = 'rgba(30,60,10,0.5)'; c.lineWidth = 1.2;
        for (let i = 0; i < 40; i++) { const y = 30 + i * 11.5; c.beginPath(); c.moveTo(128, y + 14); c.lineTo(128 + (r() < 0.5 ? -1 : 1) * 118 * Math.sin(y / 512 * 3), y - 8); c.stroke(); }
        c.strokeStyle = 'rgb(170,190,100)'; c.lineWidth = 4; c.beginPath(); c.moveTo(128, 512); c.lineTo(128, 4); c.stroke();
        c.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 12; i++) { const y = 40 + r() * 440, side = r() < 0.5 ? 0 : 256; c.beginPath(); c.moveTo(side, y); c.lineTo(side === 0 ? 40 + r() * 40 : 216 - r() * 40, y + 10 + r() * 20); c.lineTo(side, y + 22); c.fill(); }
      }, 9);
      break;
    case 'dry':
      t = canvasTex(256, 256, (c, r) => {
        for (let i = 0; i < 26; i++) {
          const a = -Math.PI / 2 + (r() - 0.5) * 2.2, len = 70 + r() * 100;
          c.strokeStyle = hsl(30 + r() * 15, 30, 30 + r() * 14); c.lineWidth = 1.5 + r() * 1.5;
          c.beginPath(); c.moveTo(128, 256); c.lineTo(128 + Math.cos(a) * len, 256 + Math.sin(a) * len); c.stroke();
          for (let j = 0; j < 8; j++) { const f = 0.3 + j * 0.09; leafShape(c, 128 + Math.cos(a) * len * f, 256 + Math.sin(a) * len * f, 18 + r() * 10, 4, a + (r() - 0.5) * 2, hsl(45 + r() * 20, 35, 40 + r() * 18), hsl(40, 30, 30), false); }
        }
      }, 10);
      break;
    case 'cypress':
      t = canvasTex(256, 256, (c, r) => {
        for (let i = 0; i < 420; i++) {
          const x = r() * 256, y = r() * 256, rad = 6 + r() * 12;
          c.fillStyle = hsl(110 + r() * 25, 35 + r() * 15, 14 + r() * 20);
          c.beginPath(); c.ellipse(x, y, rad, rad * 0.7, r() * 3, 0, 6.28); c.fill();
        }
      }, 11);
      break;
  }
  cache.set(key, t);
  return t;
}

export type BarkKind = 'rough' | 'birch' | 'pine' | 'palm' | 'euca' | 'dead';
export function barkTextures(kind: BarkKind): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const key = 'bark' + kind;
  if (cache.has(key)) return cache.get(key);
  const W = 256, H = 512;
  const hc = document.createElement('canvas'); hc.width = W; hc.height = H;
  const h = hc.getContext('2d')!;
  const r = mulberry32(kind.length * 31 + 5);
  h.fillStyle = '#808080'; h.fillRect(0, 0, W, H);
  const furrow = kind === 'birch' ? 0 : kind === 'euca' ? 14 : kind === 'palm' ? 0 : 70;
  for (let i = 0; i < furrow; i++) {
    const x0 = r() * W, wid = 2 + r() * 5;
    h.strokeStyle = `rgba(${r() < 0.7 ? '20,20,20' : '230,230,230'},${0.35 + r() * 0.4})`; h.lineWidth = wid;
    h.beginPath(); h.moveTo(x0, 0);
    let x = x0; for (let y = 0; y <= H; y += 32) { x += (r() - 0.5) * (kind === 'pine' ? 14 : 8); h.lineTo(x, y); }
    h.stroke();
  }
  if (kind === 'pine') for (let i = 0; i < 160; i++) { h.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.3})`; h.fillRect(r() * W, r() * H, 8 + r() * 24, 1.5 + r() * 2); }
  if (kind === 'palm' || kind === 'birch') for (let y = 0; y < H; y += kind === 'palm' ? 20 : 30 + r() * 30) { h.fillStyle = kind === 'palm' ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.5)'; h.fillRect(kind === 'birch' ? r() * W : 0, y, kind === 'birch' ? 20 + r() * 50 : W, kind === 'birch' ? 3 + r() * 4 : 3); }
  const id = h.getImageData(0, 0, W, H);
  for (let i = 0; i < id.data.length; i += 4) { const n = (r() - 0.5) * 40; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
  h.putImageData(id, 0, 0);
  const cc = document.createElement('canvas'); cc.width = W; cc.height = H;
  const c = cc.getContext('2d')!;
  const base: Record<BarkKind, string> = { rough: '#6a5a4a', birch: '#e6e2d8', pine: '#8a5a3a', palm: '#9a8a6a', euca: '#b8aa94', dead: '#8a8a82' };
  c.fillStyle = base[kind]; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'multiply'; c.globalAlpha = 1; c.drawImage(hc, 0, 0);
  c.globalCompositeOperation = 'source-over';
  if (kind === 'rough' || kind === 'pine') { c.globalAlpha = 0.22; c.fillStyle = '#5a7a30'; for (let i = 0; i < 40; i++) c.fillRect(r() * W, r() * H, 20 + r() * 40, 30 + r() * 80); c.globalAlpha = 1; }
  const mk = (cv: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
  const res = { map: mk(cc, true), bump: mk(hc, false) };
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
