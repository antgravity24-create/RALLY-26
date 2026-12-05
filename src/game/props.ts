// AGENTE 1 (Environment Artist): construções, cercas, placas, barreiras, espectadores, pontes e riachos
import * as THREE from 'three';
import { World, DS, PAD0 } from './world';
import { KindDef, Item, Colliders, foliageMaterial } from './field';
import { GB, merge } from './vegetation';
import { CH } from './terrain';
import { PropKind } from './biomes';
import { mulberry32, hash2, clamp } from './util';
import { waterNormal } from './foliage';

type C3 = [number, number, number];

// ---------- texturas de superfície das construções ----------
const tcache = new Map<string, THREE.CanvasTexture>();
function surfTex(kind: string): THREE.CanvasTexture {
  const hit = tcache.get(kind);
  if (hit) return hit;
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d')!;
  const r = mulberry32(kind.length * 17 + kind.charCodeAt(0));
  const speck = (n: number, a: number) => { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * a})`; c.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); } };
  switch (kind) {
    case 'plaster': c.fillStyle = '#d8d2c4'; c.fillRect(0, 0, 256, 256); speck(1500, 0.12); for (let i = 0; i < 8; i++) { c.fillStyle = `rgba(80,70,50,${r() * 0.08})`; c.fillRect(r() * 256, r() * 256, 60 + r() * 80, 40 + r() * 80); } break;
    case 'wood': c.fillStyle = '#7a5a3a'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 32) { c.fillStyle = `hsl(28,${30 + r() * 10}%,${22 + r() * 12}%)`; c.fillRect(0, y, 256, 30); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(0, y + 30, 256, 2); for (let k = 0; k < 14; k++) { c.fillStyle = 'rgba(0,0,0,0.15)'; c.fillRect(r() * 256, y + r() * 28, 20 + r() * 80, 1); } } speck(500, 0.15); break;
    case 'stone': c.fillStyle = '#6a665e'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 32) for (let x = (y / 32) % 2 ? -20 : 0; x < 256; x += 48 + r() * 10) { c.fillStyle = `hsl(35,${5 + r() * 8}%,${34 + r() * 22}%)`; c.fillRect(x + 2, y + 2, 44, 28); } speck(900, 0.15); break;
    case 'tile': c.fillStyle = '#9a4a30'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 16) for (let x = (y / 16) % 2 ? -8 : 0; x < 256; x += 16) { c.fillStyle = `hsl(${10 + r() * 8},${48 + r() * 12}%,${30 + r() * 14}%)`; c.fillRect(x + 1, y + 1, 14, 14); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x, y + 13, 16, 3); } speck(400, 0.1); break;
    case 'metal': c.fillStyle = '#8c9094'; c.fillRect(0, 0, 256, 256); for (let x = 0; x < 256; x += 16) { const g = c.createLinearGradient(x, 0, x + 16, 0); g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.5, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0.35)'); c.fillStyle = g; c.fillRect(x, 0, 16, 256); } speck(700, 0.25); for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(120,60,20,${r() * 0.25})`; c.fillRect(r() * 256, r() * 256, 4 + r() * 20, 10 + r() * 40); } break;
    case 'thatch': c.fillStyle = '#9a8450'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 1400; i++) { c.strokeStyle = `hsl(${38 + r() * 8},${35 + r() * 15}%,${28 + r() * 28}%)`; c.lineWidth = 1 + r() * 1.5; const x = r() * 256, y = r() * 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 6, y + 10 + r() * 24); c.stroke(); } break;
    case 'concrete': c.fillStyle = '#9a9a96'; c.fillRect(0, 0, 256, 256); speck(1600, 0.18); for (let i = 0; i < 10; i++) { c.fillStyle = `rgba(40,40,30,${r() * 0.12})`; c.fillRect(r() * 256, 0, 6 + r() * 20, 256); } break;
    case 'adobe': c.fillStyle = '#c4a073'; c.fillRect(0, 0, 256, 256); speck(1800, 0.14); for (let i = 0; i < 10; i++) { c.fillStyle = `rgba(120,80,40,${r() * 0.1})`; c.fillRect(r() * 256, r() * 256, 50 + r() * 100, 30 + r() * 60); } break;
    case 'logs': c.fillStyle = '#5a3e26'; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 28) { const g = c.createLinearGradient(0, y, 0, y + 28); g.addColorStop(0, '#3c2814'); g.addColorStop(0.5, '#7a5634'); g.addColorStop(1, '#3c2814'); c.fillStyle = g; c.fillRect(0, y, 256, 28); } speck(500, 0.2); break;
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  tcache.set(kind, t);
  return t;
}
const matCache = new Map<string, THREE.Material>();
function pm(tex: string | null, rough = 0.9, metal = 0): THREE.Material {
  const key = `${tex ?? 'none'}:${rough}:${metal}`;
  let m = matCache.get(key);
  if (!m) { const mp: THREE.MeshStandardMaterialParameters = { vertexColors: true, roughness: rough, metalness: metal, side: THREE.DoubleSide }; if (tex) mp.map = surfTex(tex); m = new THREE.MeshStandardMaterial(mp); foliageMaterial(m as THREE.MeshStandardMaterial); matCache.set(key, m); }
  return m;
}

// ---------- primitivas ----------
function box(g: GB, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, col: C3, uvS = 0.4) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const faces: [number[], number[], number[], number, number][] = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1], sz, sy], [[-1, 0, 0], [0, 1, 0], [0, 0, -1], sz, sy],
    [[0, 1, 0], [0, 0, 1], [1, 0, 0], sx, sz], [[0, -1, 0], [0, 0, 1], [-1, 0, 0], sx, sz],
    [[0, 0, 1], [0, 1, 0], [-1, 0, 0], sx, sy], [[0, 0, -1], [0, 1, 0], [1, 0, 0], sx, sy],
  ];
  for (const [n, u, rr, w, h] of faces) {
    const k: number[] = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = cx + n[0] * hx + rr[0] * a * (rr[0] ? hx : rr[1] ? hy : hz) + u[0] * b * (u[0] ? hx : u[1] ? hy : hz);
      const y = cy + n[1] * hy + rr[1] * a * (rr[0] ? hx : rr[1] ? hy : hz) + u[1] * b * (u[0] ? hx : u[1] ? hy : hz);
      const z = cz + n[2] * hz + rr[2] * a * (rr[0] ? hx : rr[1] ? hy : hz) + u[2] * b * (u[0] ? hx : u[1] ? hy : hz);
      k.push(g.v(x, y, z, n[0], n[1], n[2], (a * 0.5 + 0.5) * w * uvS, (b * 0.5 + 0.5) * h * uvS, col, 0));
    }
    g.quad(k[0], k[1], k[2], k[3]);
  }
}
function gable(g: GB, cx: number, cy: number, cz: number, w: number, d: number, rh: number, over: number, col: C3) {
  // cume ao longo de z; w = largura (x)
  const hw = w / 2 + over, hd = d / 2 + over;
  const slope = Math.hypot(hw, rh);
  const nx = rh / slope, ny = (hw) / slope;
  for (const sd of [-1, 1]) {
    const k = [
      g.v(cx + sd * hw, cy, cz - hd, sd * nx, ny, 0, 0, 0, col, 0), g.v(cx + sd * hw, cy, cz + hd, sd * nx, ny, 0, hd * 2 * 0.4, 0, col, 0),
      g.v(cx, cy + rh, cz + hd, sd * nx, ny, 0, hd * 2 * 0.4, slope * 0.4, col, 0), g.v(cx, cy + rh, cz - hd, sd * nx, ny, 0, 0, slope * 0.4, col, 0),
    ];
    if (sd > 0) g.quad(k[0], k[1], k[2], k[3]); else g.quad(k[1], k[0], k[3], k[2]);
  }
}
function gableEnds(g: GB, cx: number, cy: number, cz: number, w: number, d: number, rh: number, col: C3) {
  for (const sd of [-1, 1]) {
    const z = cz + sd * d / 2;
    const a = g.v(cx - w / 2, cy, z, 0, 0, sd, 0, 0, col, 0), b = g.v(cx + w / 2, cy, z, 0, 0, sd, w * 0.4, 0, col, 0), c = g.v(cx, cy + rh, z, 0, 0, sd, w * 0.2, rh * 0.4, col, 0);
    if (sd > 0) g.idx.push(a, b, c); else g.idx.push(b, a, c);
  }
}
function cyl(g: GB, cx: number, cy: number, cz: number, r: number, h: number, seg: number, col: C3, cone = 0) {
  const base = g.p.length / 3;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
    g.v(cx + cs * r, cy, cz + sn * r, cs, 0, sn, i / seg * 6, 0, col, 0);
    g.v(cx + cs * r * (1 - cone), cy + h, cz + sn * r * (1 - cone), cs, cone ? 0.6 : 0, sn, i / seg * 6, h * 0.4, col, 0);
  }
  for (let i = 0; i < seg; i++) { const a = base + i * 2; g.quad(a, a + 2, a + 3, a + 1); }
}
function windowsFront(g: GB, cx: number, cy: number, cz: number, w: number, h: number, n: number, face: number, col: C3) {
  for (let i = 0; i < n; i++) {
    const x = cx - w / 2 + ((i + 0.5) * w) / n;
    box(g, x, cy, cz + face * 0.03, 0.9, 1.1, 0.08, col, 0.1);
    box(g, x, cy, cz + face * 0.05, 1.05, 0.08, 0.1, [0.9, 0.88, 0.82], 0.1);
    box(g, x, cy - 0.58, cz + face * 0.07, 1.1, 0.07, 0.16, [0.9, 0.88, 0.82], 0.1);
  }
  void h;
}

interface BuildP { w: number; d: number; h: number; wall: string; roof: string; wallC: C3; roofC: C3; rh: number; stilts?: number; flat?: boolean; chimney?: boolean; windows?: number }
function house(style: PropKind, r: () => number): GB[] {
  const walls = new GB(), roof = new GB(), dark = new GB();
  const P: Record<string, () => BuildP> = {
    farmhouse: () => ({ w: 8 + r() * 3, d: 10 + r() * 4, h: 3.4, wall: r() < 0.5 ? 'plaster' : 'stone', roof: 'tile', wallC: r() < 0.5 ? [1.05, 1.0, 0.9] : [1, 1, 1], roofC: [1, 1, 1], rh: 2.8, chimney: true, windows: 3 }),
    barn: () => ({ w: 10 + r() * 3, d: 16 + r() * 6, h: 5.2, wall: 'wood', roof: r() < 0.5 ? 'metal' : 'tile', wallC: r() < 0.6 ? [1.4, 0.45, 0.35] : [0.95, 0.9, 0.85], roofC: [0.7, 0.7, 0.72], rh: 4, windows: 0 }),
    shed: () => ({ w: 4 + r() * 2, d: 5 + r() * 3, h: 2.6, wall: 'wood', roof: 'metal', wallC: [0.9, 0.85, 0.8], roofC: [0.8, 0.78, 0.76], rh: 1, windows: 1 }),
    adobe: () => ({ w: 6 + r() * 3, d: 6 + r() * 3, h: 3.2, wall: 'adobe', roof: 'adobe', wallC: [1.05, 0.98, 0.9], roofC: [0.9, 0.82, 0.7], rh: 0.4, flat: true, windows: 2 }),
    cabin: () => ({ w: 6 + r() * 2, d: 8 + r() * 2, h: 3, wall: 'logs', roof: 'wood', wallC: [1, 1, 1], roofC: [0.9, 0.9, 0.95], rh: 2.4, chimney: true, windows: 2 }),
    coastHouse: () => ({ w: 7 + r() * 2, d: 8 + r() * 3, h: 3.4, wall: 'plaster', roof: 'tile', wallC: [1.1, 1.1, 1.08], roofC: r() < 0.5 ? [0.5, 0.65, 0.95] : [1.05, 0.8, 0.7], rh: 2.4, windows: 3 }),
    stiltHut: () => ({ w: 5 + r() * 2, d: 6 + r() * 2, h: 2.6, wall: 'wood', roof: 'thatch', wallC: [1.0, 0.85, 0.7], roofC: [1, 1, 1], rh: 2.6, stilts: 1.4, windows: 1 }),
    brHouse: () => ({ w: 7 + r() * 2, d: 9 + r() * 3, h: 3.2, wall: 'plaster', roof: 'tile', wallC: pick3(r, [[1.1, 0.95, 0.45], [0.6, 0.8, 1.1], [1.1, 1.1, 1.1], [1.1, 0.6, 0.55], [0.7, 1.05, 0.7]]), roofC: [1, 0.85, 0.8], rh: 2.4, windows: 3 }),
    basaltHut: () => ({ w: 5 + r() * 2, d: 6 + r() * 2, h: 2.8, wall: 'stone', roof: 'wood', wallC: [0.55, 0.55, 0.56], roofC: [0.45, 0.45, 0.47], rh: 1.6, windows: 1 }),
    silo: () => ({ w: 0, d: 0, h: 0, wall: 'metal', roof: 'metal', wallC: [1, 1, 1], roofC: [1, 1, 1], rh: 0 }),
  };
  const p = P[style]();
  if (style === 'silo') {
    const R = 2 + r(), H = 9 + r() * 4;
    cyl(walls, 0, -0.5, 0, R, H, 14, [1.1, 1.1, 1.1]);
    cyl(roof, 0, H - 0.5, 0, R * 1.02, 1.8, 14, [1, 1, 1], 1);
    return [walls, roof, dark];
  }
  const y0 = (p.stilts ?? 0);
  box(walls, 0, y0 + p.h / 2 - 0.5 + (y0 ? 0.5 : 0), 0, p.w, p.h + (y0 ? 0 : 1), p.d, p.wallC, 0.3);
  const top = y0 + p.h;
  if (p.stilts) for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(dark, sx * (p.w / 2 - 0.2), p.stilts / 2 - 0.5, sz * (p.d / 2 - 0.2), 0.25, p.stilts + 1, 0.25, [0.35, 0.25, 0.18]);
  if (p.flat) { box(roof, 0, top + 0.1, 0, p.w + 0.4, 0.3, p.d + 0.4, p.roofC, 0.3); } else {
    gable(roof, 0, top, 0, p.w, p.d, p.rh, 0.5, p.roofC);
    gableEnds(walls, 0, top, 0, p.w, p.d, p.rh, p.wallC);
  }
  // porta e janelas (frente em +z e verso)
  box(dark, 0, y0 + 1.0, p.d / 2 + 0.03, 1.1, 2.0, 0.1, [0.25, 0.16, 0.1], 0.1);
  if (p.stilts) box(dark, 0, 0.3, p.d / 2 + 1.0, 1.4, 0.15, 2.0, [0.4, 0.3, 0.2]);
  const nw = p.windows ?? 0;
  if (nw) { windowsFront(dark, -p.w / 4, y0 + 1.7, p.d / 2, p.w * 0.9, 1, Math.min(nw, 2), 1, [0.08, 0.1, 0.13]); windowsFront(dark, 0, y0 + 1.7, -p.d / 2, p.w * 0.9, 1, nw, -1, [0.08, 0.1, 0.13]); }
  if (style === 'barn') box(dark, 0, 2.2, p.d / 2 + 0.05, 4, 4.2, 0.1, [0.2, 0.1, 0.07], 0.1);
  if (p.chimney) box(walls, p.w * 0.25, top + p.rh * 0.8, 0, 0.8, p.rh * 1.2 + 0.6, 0.8, [0.7, 0.6, 0.55], 0.3);
  return [walls, roof, dark];
}
const pick3 = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length) % a.length];
function mergeN(gbs: GB[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], W: number[] = [], I: number[] = [];
  let off = 0;
  const groups: [number, number][] = [];
  for (const b of gbs) {
    groups.push([I.length, b.idx.length]);
    for (let i = 0; i < b.p.length; i++) P.push(b.p[i]);
    for (let i = 0; i < b.n.length; i++) N.push(b.n[i]);
    for (let i = 0; i < b.u.length; i++) U.push(b.u[i]);
    for (let i = 0; i < b.c.length; i++) C.push(b.c[i]);
    for (let i = 0; i < b.w.length; i++) W.push(b.w[i]);
    for (let i = 0; i < b.idx.length; i++) I.push(b.idx[i] + off);
    off += b.p.length / 3;
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(W, 1));
  g.setIndex(I);
  groups.forEach(([s, c], i) => g.addGroup(s, c, i));
  g.computeBoundingSphere();
  return g;
}

// ---------- peças repetitivas ----------
function fenceGeo(kind: 'wire' | 'wood'): THREE.BufferGeometry {
  const post = new GB(), wires = new GB(), dark = new GB();
  box(post, 0, 0.55, 0, 0.12, 1.3, 0.12, [0.7, 0.55, 0.4], 0.3);
  if (kind === 'wire') { for (const y of [0.45, 0.75, 1.05]) box(dark, 1.75, y, 0, 3.5, 0.015, 0.015, [0.5, 0.5, 0.52], 0.1); } else { for (const y of [0.55, 0.95]) box(wires, 1.75, y, 0, 3.5, 0.16, 0.04, [0.75, 0.6, 0.45], 0.3); }
  return mergeN([post, wires, dark]);
}
function armcoGeo(): THREE.BufferGeometry {
  const post = new GB(), rail = new GB();
  for (const x of [0.2, 2, 3.8]) box(post, x, 0.4, 0, 0.1, 0.85, 0.1, [0.5, 0.5, 0.52], 0.1);
  box(rail, 2, 0.62, 0.06, 4, 0.3, 0.05, [1, 1, 1], 0.5);
  return mergeN([post, rail]);
}
function poleGeo(): THREE.BufferGeometry {
  const a = new GB(), b = new GB();
  cyl(a, 0, 0, 0, 0.13, 9, 6, [0.55, 0.42, 0.3]);
  box(a, 0, 8.4, 0, 2.2, 0.12, 0.12, [0.5, 0.4, 0.3], 0.3);
  for (const x of [-1, 0, 1]) box(b, x, 8.55, 0, 0.1, 0.12, 0.1, [0.7, 0.75, 0.8], 0.1);
  return mergeN([a, b]);
}
let signTexture: THREE.CanvasTexture | null = null;
function signTex(): THREE.CanvasTexture {
  if (signTexture) return signTexture;
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 256;
  const c = cv.getContext('2d')!;
  const labels = ['1', '3', '5'];
  for (let dir = 0; dir < 2; dir++) for (let s = 0; s < 3; s++) {
    const x = s * 128, y = dir * 128;
    c.fillStyle = '#f2c500'; c.fillRect(x, y, 128, 128);
    c.strokeStyle = '#111'; c.lineWidth = 6; c.strokeRect(x + 4, y + 4, 120, 120);
    c.fillStyle = '#111'; c.font = 'bold 52px sans-serif'; c.textAlign = 'center';
    c.fillText(labels[s], x + 64, y + 112);
    c.save(); c.translate(x + 64, y + 50); if (dir === 1) c.scale(-1, 1);
    c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(22, 26); c.lineTo(22, -10 + s * 6); c.quadraticCurveTo(22, -26, -6, -26 + s * 4); c.stroke();
    c.beginPath(); c.moveTo(-28, -26 + s * 4); c.lineTo(-4, -44 + s * 4); c.lineTo(-4, -8 + s * 4); c.closePath(); c.fill(); c.restore();
  }
  signTexture = new THREE.CanvasTexture(cv); signTexture.colorSpace = THREE.SRGBColorSpace; signTexture.anisotropy = 8;
  return signTexture;
}
function signGeo(v: number): THREE.BufferGeometry {
  const post = new GB(), face = new GB();
  box(post, 0, 0.9, 0, 0.07, 1.8, 0.07, [0.4, 0.4, 0.42], 0.1);
  const dir = Math.floor(v / 3), s = v % 3;
  const u0 = s / 3, v0 = 1 - (dir + 1) / 2;
  const k = [[-0.5, 1.3], [0.5, 1.3], [0.5, 2.3], [-0.5, 2.3]].map(([x, y], i) => face.v(x, y, 0.05, 0, 0, 1, u0 + (i === 1 || i === 2 ? 1 / 3 : 0), v0 + (i >= 2 ? 0.5 : 0), [1, 1, 1], 0));
  face.quad(k[0], k[1], k[2], k[3]);
  return mergeN([post, face]);
}
function hayGeo(): THREE.BufferGeometry {
  const g = new GB();
  box(g, 0, 0.45, 0, 1.4, 0.9, 0.9, [1.3, 1.1, 0.55], 0.5);
  return mergeN([g]);
}
function spectatorGeo(v: number): THREE.BufferGeometry {
  const body = new GB(), skin = new GB();
  const h = 1.6 + v * 0.12;
  box(body, 0, h * 0.28, 0, 0.45, h * 0.5, 0.28, [1, 1, 1], 0.1);
  box(body, -0.12, h * 0.07, 0, 0.17, h * 0.15, 0.2, [0.15, 0.17, 0.25], 0.1); box(body, 0.12, h * 0.07, 0, 0.17, h * 0.15, 0.2, [0.15, 0.17, 0.25], 0.1);
  box(body, -0.3, h * 0.35, 0, 0.12, h * 0.4 + v * 0.1, 0.14, [0.9, 0.9, 0.9], 0.1); box(body, 0.3, h * 0.35, 0, 0.12, h * 0.4, 0.14, [0.9, 0.9, 0.9], 0.1);
  box(skin, 0, h * 0.62, 0, 0.22, 0.24, 0.22, [0.85, 0.62, 0.5], 0.1);
  return mergeN([body, skin]);
}

// ---------- cartazes de patrocinadores, placas chevron, fitas, pneus e balizadores ----------
const SPONSORS: [string, string, string][] = [['NITRO OIL', '#d90f0f', '#ffffff'], ['TURBO TYRES', '#0b2a6b', '#ffd400'], ['APEX BRAKES', '#141414', '#ff4a1c'], ['MUDDER ENERGY', '#14782f', '#ffffff'], ['REAL RALLY', '#c8102e', '#ffffff'], ['ROCKET FUEL', '#ff7a00', '#121212'], ['VOLTA RACING', '#f1f1ee', '#0b2a6b'], ['SPEEDLINE', '#5b1fa8', '#ffffff']];
let bannerTexture: THREE.CanvasTexture | null = null;
function bannerTex(): THREE.CanvasTexture {
  if (bannerTexture) return bannerTexture;
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const c = cv.getContext('2d')!; const r = mulberry32(99);
  SPONSORS.forEach(([name, bg, fg], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128;
    c.save(); c.beginPath(); c.rect(x, y, 512, 128); c.clip();
    c.fillStyle = bg; c.fillRect(x, y, 512, 128);
    c.fillStyle = fg; c.globalAlpha = 0.18; c.beginPath(); c.moveTo(x + 330, y); c.lineTo(x + 420, y); c.lineTo(x + 340, y + 128); c.lineTo(x + 250, y + 128); c.fill(); c.globalAlpha = 1;
    c.fillStyle = fg; c.fillRect(x, y + 6, 512, 5); c.fillRect(x, y + 117, 512, 5);
    c.font = 'italic 900 62px Impact, Arial Black, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 4; c.shadowOffsetY = 3;
    c.fillText(name, x + 256, y + 66, 470); c.shadowColor = 'transparent';
    // tecido: dobras verticais, sujeira e desgaste
    for (let k = 0; k < 14; k++) { const g = c.createLinearGradient(x + k * 37, 0, x + k * 37 + 30, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, `rgba(0,0,0,${0.05 + r() * 0.07})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x + k * 37, y, 30, 128); }
    const gd = c.createLinearGradient(0, y + 128, 0, y + 70); gd.addColorStop(0, 'rgba(60,40,20,0.38)'); gd.addColorStop(1, 'rgba(60,40,20,0)'); c.fillStyle = gd; c.fillRect(x, y + 70, 512, 58);
    for (let k = 0; k < 90; k++) { c.fillStyle = `rgba(70,50,30,${r() * 0.18})`; c.fillRect(x + r() * 512, y + 60 + r() * 68, 1 + r() * 4, 1 + r() * 8); }
    c.restore();
  });
  bannerTexture = new THREE.CanvasTexture(cv); bannerTexture.colorSpace = THREE.SRGBColorSpace; bannerTexture.anisotropy = 8;
  return bannerTexture;
}
function bannerGeo(v: number): THREE.BufferGeometry {
  const post = new GB(), face = new GB();
  for (const x of [-2.1, 2.1]) box(post, x, 1.15, 0, 0.08, 2.3, 0.08, [0.35, 0.35, 0.37], 0.1);
  box(post, 0, 1.45, 0, 4.4, 0.05, 0.06, [0.3, 0.3, 0.32], 0.1); box(post, 0, 0.55, 0, 4.4, 0.04, 0.06, [0.3, 0.3, 0.32], 0.1);
  const col = v % 2, row = Math.floor(v / 2), u0 = col * 0.5, v0 = 1 - (row + 1) / 4;
  const q = [[-2.2, 0.55], [2.2, 0.55], [2.2, 1.65], [-2.2, 1.65]];
  const uvs = [[u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v0 + 0.25], [u0, v0 + 0.25]];
  const k = q.map(([x, y], i) => face.v(x, y, 0.045, 0, 0, 1, uvs[i][0], uvs[i][1], [1, 1, 1], 0));
  face.quad(k[0], k[1], k[2], k[3]);
  const kb = q.map(([x, y], i) => face.v(x, y, -0.045, 0, 0, -1, uvs[i][0], uvs[i][1], [0.75, 0.75, 0.75], 0));
  face.quad(kb[1], kb[0], kb[3], kb[2]);
  return mergeN([post, face]);
}
let chevronTexture: THREE.CanvasTexture | null = null;
function chevronTex(): THREE.CanvasTexture {
  if (chevronTexture) return chevronTexture;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const c = cv.getContext('2d')!;
  for (let d = 0; d < 2; d++) {
    const x = d * 256;
    c.fillStyle = '#f5c800'; c.fillRect(x, 0, 256, 256);
    c.strokeStyle = '#111'; c.lineWidth = 14; c.strokeRect(x + 7, 7, 242, 242);
    c.strokeStyle = '#111'; c.lineWidth = 26; c.lineCap = 'butt'; c.lineJoin = 'miter';
    for (let k = 0; k < 2; k++) {
      const off = k * 70 - 35, sg = d === 0 ? -1 : 1;
      c.beginPath(); c.moveTo(x + 128 - sg * 40 + off * sg * -1, 50); c.lineTo(x + 128 + sg * 40 + off * sg * -1, 128); c.lineTo(x + 128 - sg * 40 + off * sg * -1, 206); c.stroke();
    }
  }
  for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(60,40,10,${Math.random() * 0.12})`; c.fillRect(Math.random() * 512, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  chevronTexture = new THREE.CanvasTexture(cv); chevronTexture.colorSpace = THREE.SRGBColorSpace; chevronTexture.anisotropy = 8;
  return chevronTexture;
}
function chevronGeo(v: number): THREE.BufferGeometry {
  const post = new GB(), face = new GB();
  for (const x of [-0.6, 0.6]) box(post, x, 0.9, 0, 0.07, 1.8, 0.07, [0.3, 0.3, 0.32], 0.1);
  const u0 = v * 0.5;
  const q = [[-0.9, 1.0], [0.9, 1.0], [0.9, 2.2], [-0.9, 2.2]];
  const uvs = [[u0, 0], [u0 + 0.5, 0], [u0 + 0.5, 1], [u0, 1]];
  const k = q.map(([x, y], i) => face.v(x, y, 0.045, 0, 0, 1, uvs[i][0], uvs[i][1], [1, 1, 1], 0));
  face.quad(k[0], k[1], k[2], k[3]);
  const kb = q.map(([x, y], i) => face.v(x, y, -0.045, 0, 0, -1, uvs[i][0], uvs[i][1], [0.6, 0.6, 0.6], 0));
  face.quad(kb[1], kb[0], kb[3], kb[2]);
  return mergeN([post, face]);
}
function tapeGeo(): THREE.BufferGeometry {
  const stake = new GB(), red = new GB(), white = new GB();
  box(stake, 0, 0.55, 0, 0.05, 1.1, 0.05, [0.75, 0.62, 0.45], 0.3);
  for (let i = 0; i < 14; i++) box(i % 2 ? white : red, 0.125 + i * 0.25, 0.92 - Math.sin((i / 13) * Math.PI) * 0.06, 0, 0.25, 0.07, 0.008, i % 2 ? [1.1, 1.1, 1.1] : [1.2, 0.12, 0.1], 0.3);
  return mergeN([stake, red, white]);
}
function tiresGeo(): THREE.BufferGeometry {
  const a = new GB(), b = new GB();
  const spots: [number, number][] = [[0, 0], [0.9, 0.15], [0.45, 0.75]];
  spots.forEach(([x, z], si) => { for (let i = 0; i < 3; i++) { const white = si === 1 && i === 1; cyl(white ? b : a, x, i * 0.27, z, 0.42, 0.27, 12, white ? [0.9, 0.9, 0.88] : [0.1, 0.1, 0.1]); cyl(a, x, i * 0.27, z, 0.2, 0.27, 8, [0.03, 0.03, 0.03]); } });
  return mergeN([a, b]);
}
function delineatorGeo(): THREE.BufferGeometry {
  const a = new GB(), b = new GB();
  cyl(a, 0, 0, 0, 0.045, 1.05, 6, [1.15, 1.15, 1.1]);
  box(b, 0, 0.82, 0, 0.1, 0.16, 0.1, [1.2, 0.1, 0.08], 0.1);
  return mergeN([a, b]);
}

export function buildPropKinds(world: World): { kinds: KindDef[]; index: Map<string, number> } {
  const B = world.biome;
  const kinds: KindDef[] = [], index = new Map<string, number>();
  const add = (id: string, geos: THREE.BufferGeometry[], mat: THREE.Material | THREE.Material[], o: Partial<KindDef> = {}) => {
    const mats = Array.isArray(mat) ? mat : [mat];
    mats.forEach((m) => m instanceof THREE.MeshStandardMaterial && foliageMaterial(m));
    index.set(id, kinds.length);
    kinds.push({ id, geos: geos.map((g) => [g, null]), mat, cap: [200, 0], maxDist: 200, lodDist: 200, fadeStart: 190, shadow: false, colliderR: 0, noLod: true, ...o });
  };
  const bs = new Set<string>();
  if (B.props.villages) B.props.villages.styles.forEach((s) => bs.add(s));
  const wallMat = (tex: string) => pm(tex, 0.9);
  const styleMats: Record<string, THREE.Material[]> = {
    farmhouse: [pm('plaster'), pm('tile'), pm(null, 0.5)], barn: [pm('wood'), pm('metal', 0.6, 0.4), pm(null, 0.9)], shed: [pm('wood'), pm('metal', 0.6, 0.4), pm(null, 0.9)],
    adobe: [pm('adobe'), pm('adobe'), pm(null, 0.9)], cabin: [pm('logs'), pm('wood'), pm(null, 0.9)], coastHouse: [pm('plaster'), pm('tile'), pm(null, 0.5)],
    stiltHut: [pm('wood'), pm('thatch'), pm(null, 0.9)], brHouse: [pm('plaster'), pm('tile'), pm(null, 0.5)], basaltHut: [pm('stone'), pm('wood'), pm(null, 0.9)], silo: [pm('metal', 0.5, 0.5), pm('metal', 0.5, 0.5), pm(null)],
  };
  void wallMat;
  bs.forEach((s) => {
    const geos: THREE.BufferGeometry[] = [];
    for (let v = 0; v < 3; v++) geos.push(mergeN(house(s as PropKind, mulberry32(v * 91 + s.length * 7 + B.seed))));
    const mats = (s === 'farmhouse' || s === 'brHouse' || s === 'coastHouse') && true ? styleMats[s] : styleMats[s];
    add(s, geos, mats, { maxDist: 460, lodDist: 460, fadeStart: 450, shadow: true, cap: [60, 0] });
    // brHouse/coastHouse variantes usam as cores de parede na própria geometria
  });
  const P = B.props;
  if (P.fence) add('fence', [fenceGeo(P.fence.kind)], [pm(null, 0.9), pm(null, 0.9), pm(null, 0.4, 0.6)], { maxDist: 170, lodDist: 170, fadeStart: 130, cap: [1400, 0], shadow: false });
  if (P.armco) add('armco', [armcoGeo()], [pm(null, 0.7, 0.4), pm(null, 0.4, 0.8)], { maxDist: 200, lodDist: 200, fadeStart: 150, cap: [900, 0] });
  if (P.poles) add('pole', [poleGeo()], [pm(null, 0.9), pm(null, 0.6)], { maxDist: 320, lodDist: 320, fadeStart: 280, cap: [140, 0], shadow: true });
  const sg: THREE.BufferGeometry[] = []; for (let v = 0; v < 6; v++) sg.push(signGeo(v));
  const signMat = new THREE.MeshStandardMaterial({ map: signTex(), roughness: 0.4, side: THREE.DoubleSide, vertexColors: true });
  add('sign', sg, [pm(null, 0.5, 0.5), signMat], { maxDist: 160, lodDist: 160, fadeStart: 120, cap: [60, 0] });
  if (P.hay) add('hay', [hayGeo()], pm('thatch', 0.95), { maxDist: 160, lodDist: 160, fadeStart: 100, cap: [300, 0], shadow: true });
  const bg: THREE.BufferGeometry[] = []; for (let v = 0; v < 8; v++) bg.push(bannerGeo(v));
  add('banner', bg, [pm(null, 0.5, 0.5), new THREE.MeshStandardMaterial({ map: bannerTex(), roughness: 0.85, side: THREE.DoubleSide, vertexColors: true })], { maxDist: 260, lodDist: 260, fadeStart: 210, cap: [200, 0], shadow: true });
  add('chevron', [chevronGeo(0), chevronGeo(1)], [pm(null, 0.5, 0.5), new THREE.MeshStandardMaterial({ map: chevronTex(), roughness: 0.45, side: THREE.DoubleSide, vertexColors: true })], { maxDist: 230, lodDist: 230, fadeStart: 180, cap: [80, 0] });
  add('tape', [tapeGeo()], [pm(null, 0.9), pm(null, 0.6), pm(null, 0.6)], { maxDist: 150, lodDist: 150, fadeStart: 110, cap: [900, 0] });
  add('tires', [tiresGeo()], [pm(null, 0.95), pm(null, 0.9)], { maxDist: 190, lodDist: 190, fadeStart: 140, cap: [90, 0], shadow: true });
  if (P.poles || P.armco || B.roadA === 'asphalt') add('post', [delineatorGeo()], [pm(null, 0.55), pm(null, 0.35)], { maxDist: 190, lodDist: 190, fadeStart: 150, cap: [500, 0] });
  add('spectator', [spectatorGeo(0), spectatorGeo(1), spectatorGeo(2)], [pm(null, 0.9), pm(null, 0.8)], { maxDist: 150, lodDist: 150, fadeStart: 90, cap: [300, 0], colored: true });
  return { kinds, index };
}

// ---------- posicionamento ao longo da pista ----------
export class Props {
  items = new Map<string, Item[]>();
  colliders = new Map<string, { x: number; z: number; r: number; y0: number; y1: number; hard: boolean }[]>();
  gates: { x: number; y: number; z: number; th: number; hw: number; label: string }[] = [];
  count = 0;

  constructor(private world: World, private index: Map<string, number>) { this.place(); }

  private put(it: Item, col?: { r: number; h: number }) {
    const key = Math.floor(it.x / CH) + ',' + Math.floor(it.z / CH);
    let a = this.items.get(key);
    if (!a) { a = []; this.items.set(key, a); }
    a.push(it);
    this.count++;
    if (col) {
      let c = this.colliders.get(key);
      if (!c) { c = []; this.colliders.set(key, c); }
      c.push({ x: it.x, z: it.z, r: col.r, y0: it.y, y1: it.y + col.h, hard: true });
    }
  }
  itemsFor(cx: number, cz: number) { return this.items.get(cx + ',' + cz) ?? []; }
  collidersFor(cx: number, cz: number) { return this.colliders.get(cx + ',' + cz) ?? []; }

  private nearFeature(s: number, pad = 22) { return this.world.features.some((f) => f.type !== 'jump' && Math.abs(f.sc - s) < (f.s1 - f.s0) / 2 + pad); }

  private place() {
    const w = this.world, B = w.biome, P = B.props, L = w.length;
    const rng = mulberry32(B.seed * 17 + 3);
    const idx = (k: string) => this.index.get(k)!;
    const side = (s: number, sd: number, off: number) => { const a = w.at(s); return { x: a.x + Math.cos(a.th) * (a.hw + off) * sd, z: a.z - Math.sin(a.th) * (a.hw + off) * sd, a }; };

    // cercas
    if (P.fence) {
      const fk = idx('fence');
      for (const sd of [-1, 1]) {
        for (let s = 10; s < L - 10; s += 3.5) {
          const n = w.noise.n01(s * 0.006 + sd * 33, B.seed);
          if (n > P.fence.coverage) continue;
          if (this.nearFeature(s, 12)) continue;
          const off = P.fence.offset + w.noise.perlin(s * 0.01, sd) * 0.8;
          const p0 = side(s, sd, off), p1 = side(s + 3.5, sd, off);
          const y0 = w.ground(p0.x, p0.z), y1 = w.ground(p1.x, p1.z);
          const dx = p1.x - p0.x, dz = p1.z - p0.z;
          if (Math.abs(y1 - y0) > 1.6) continue;
          this.put({ k: fk, v: 0, x: p0.x, y: y0 - 0.1, z: p0.z, r: Math.atan2(-dz, dx), s: 1, tx: 0, tz: Math.atan2(y1 - y0, Math.hypot(dx, dz)), rk: rng(), c: -1 }, { r: 0.16, h: 1.2 });
        }
      }
    }
    // barreiras de segurança em precipícios
    if (P.armco) {
      const ak = idx('armco');
      for (const sd of [-1, 1]) for (let s = 10; s < L - 10; s += 4) {
        if (this.nearFeature(s, 14)) continue;
        const a = w.at(s), q = side(s, sd, 4.5);
        const drop = a.y - w.ground(q.x, q.z);
        if (drop < 2.8 || w.noise.n01(s * 0.01 + sd * 7, 11) > P.armco) continue;
        const p0 = side(s, sd, 1.3), p1 = side(s + 4, sd, 1.3);
        const y0 = w.ground(p0.x, p0.z), y1 = w.ground(p1.x, p1.z);
        const dx = p1.x - p0.x, dz = p1.z - p0.z;
        this.put({ k: ak, v: 0, x: p0.x, y: y0 - 0.05, z: p0.z, r: Math.atan2(-dz, dx), s: 1, tx: 0, tz: Math.atan2(y1 - y0, Math.hypot(dx, dz)), rk: rng(), c: -1 }, { r: 0.45, h: 1 });
      }
    }
    // postes
    if (P.poles) {
      const pk = idx('pole');
      for (let s = 30; s < L; s += P.poles) {
        if (this.nearFeature(s, 10)) continue;
        const q = side(s, -1, 4.5);
        this.put({ k: pk, v: 0, x: q.x, y: w.ground(q.x, q.z), z: q.z, r: q.a.th, s: 1, tx: 0, tz: (rng() - 0.5) * 0.03, rk: 0, c: -1 }, { r: 0.22, h: 9 });
      }
    }
    // placas de rally e fardos de feno nas curvas
    const sk = idx('sign');
    for (const c of w.corners) {
      if (c.sev > 4 || c.s < 40) continue;
      const dir = c.dir > 0 ? 0 : 1; // curva à esquerda => seta esquerda
      const cls = c.sev <= 2 ? 0 : c.sev <= 4 ? 1 : 2;
      const sd = c.dir > 0 ? 1 : -1;
      const q = side(c.s - 55, sd, 2.8);
      this.put({ k: sk, v: dir * 3 + cls, x: q.x, y: w.ground(q.x, q.z), z: q.z, r: q.a.th + Math.PI, s: 1.1, tx: 0, tz: 0, rk: 0, c: -1 }, { r: 0.12, h: 2 });
      if (P.hay && c.sev <= 3) {
        const hk = idx('hay');
        const outer = c.dir > 0 ? -1 : 1;
        const mid = (c.s + c.e) / 2;
        for (let i = 0; i < 4; i++) { const qq = side(mid - 6 + i * 3.2, outer, 2.3 + rng() * 0.4); this.put({ k: hk, v: 0, x: qq.x, y: w.ground(qq.x, qq.z) - 0.05, z: qq.z, r: qq.a.th + (rng() - 0.5) * 0.3, s: 1, tx: 0, tz: 0, rk: 0, c: -1 }, { r: 0.75, h: 1 }); }
      }
    }
    // espectadores
    const spk = idx('spectator');
    const cols = [0xd23a2a, 0x2a62d2, 0xf2c200, 0x2aa05a, 0xffffff, 0xff7a1a, 0x8a3ad2, 0x111111];
    const clusters = [4, ...Array.from({ length: P.spectators }, () => 150 + rng() * (L - 300)), L - 8];
    for (const cs of clusters) {
      if (this.nearFeature(cs, 20)) continue;
      const sd = rng() < 0.5 ? 1 : -1, n = 5 + Math.floor(rng() * 9);
      for (let i = 0; i < n; i++) {
        const q = side(cs + (rng() - 0.5) * 16, sd, 5 + rng() * 4);
        const dEdge = w.at(cs).hw;
        void dEdge;
        const y = w.ground(q.x, q.z);
        this.put({ k: spk, v: Math.floor(rng() * 3), x: q.x, y, z: q.z, r: q.a.th + (sd > 0 ? -Math.PI / 2 : Math.PI / 2) + (rng() - 0.5) * 0.8, s: 1, tx: 0, tz: 0, rk: 0, c: cols[Math.floor(rng() * cols.length)] });
      }
    }
    // vilas e construções (também ao fundo)
    const V = P.villages;
    if (V) {
      const q = { ok: false, d: 0, lat: 0, s: 0, i: 0, y: 0, hw: 3, mixB: 0, rut: 0, px: 0, pz: 0, th: 0, h: 0, deck: NaN, carve: 0 };
      for (let s = 220 + rng() * 300; s < L - 120; s += V.every * (0.6 + rng() * 0.8)) {
        const sd = rng() < 0.5 ? 1 : -1;
        const off = V.dMin + rng() * (V.dMax - V.dMin);
        const cen = side(s, sd, off);
        const nh = V.count[0] + Math.floor(rng() * (V.count[1] - V.count[0] + 1));
        for (let i = 0; i < nh; i++) {
          const x = cen.x + (rng() - 0.5) * 55, z = cen.z + (rng() - 0.5) * 55;
          w.sample(x, z, q);
          if (q.ok && q.d - q.hw < 14) continue;
          if (B.ocean && q.h < 3) continue;
          const style = V.styles[Math.floor(rng() * V.styles.length)];
          const h0 = w.ground(x, z), h1 = w.ground(x + 6, z), h2 = w.ground(x, z + 6), h3 = w.ground(x - 6, z - 6);
          if (Math.max(Math.abs(h1 - h0), Math.abs(h2 - h0), Math.abs(h3 - h0)) > 2.2) continue;
          // virar a frente para a estrada
          const a = w.at(q.s);
          const fx = a.x - x, fz = a.z - z;
          const rot = Math.atan2(fx, fz) + (rng() - 0.5) * 0.6;
          const rad = style === 'barn' ? 9 : style === 'silo' ? 3.5 : style === 'shed' ? 4 : 6;
          this.put({ k: idx(style), v: Math.floor(rng() * 3), x, y: Math.min(h0, h1, h2, h3) , z, r: rot, s: 1, tx: 0, tz: 0, rk: 0, c: -1 }, { r: rad, h: 8 });
        }
      }
    }
    // ---- composição da pista: patrocinadores, chevrons, fitas, pneus, balizadores
    const facing = (a: { th: number }, sd: number) => Math.atan2(-sd * Math.cos(a.th), sd * Math.sin(a.th));
    const bk = idx('banner'), ck = idx('chevron'), tk = idx('tape'), tr = idx('tires');
    const line = (kind: number, s0: number, s1: number, sd: number, off: number, step: number, col?: { r: number; h: number }) => {
      for (let s = s0; s < s1; s += step) {
        if (this.nearFeature(s, 10)) continue;
        const p0 = side(s, sd, off), p1 = side(s + step, sd, off);
        const y0 = w.ground(p0.x, p0.z), y1 = w.ground(p1.x, p1.z), dx = p1.x - p0.x, dz = p1.z - p0.z;
        if (Math.abs(y1 - y0) > 1.4) continue;
        this.put({ k: kind, v: 0, x: p0.x, y: y0 - 0.05, z: p0.z, r: Math.atan2(-dz, dx), s: 1, tx: 0, tz: Math.atan2(y1 - y0, Math.hypot(dx, dz)), rk: rng(), c: -1 }, col);
      }
    };
    // cartazes de patrocinadores ao longo da prova
    for (let s = 60 + rng() * 90; s < L - 40; s += 90 + rng() * 140) {
      if (this.nearFeature(s, 22)) continue;
      const sd = rng() < 0.5 ? 1 : -1, q = side(s, sd, 5.2 + rng() * 2.4);
      if (Math.abs(w.ground(q.x, q.z) - q.a.y) > 3.2) continue;
      this.put({ k: bk, v: Math.floor(rng() * 8), x: q.x, y: w.ground(q.x, q.z) - 0.05, z: q.z, r: facing(q.a, sd) + (rng() - 0.5) * 0.35, s: 1, tx: 0, tz: 0, rk: rng(), c: -1 }, { r: 0.25, h: 2.3 });
    }
    for (const gs of [10, L - 14]) for (const sd of [-1, 1]) { const q = side(gs, sd, 6.5); this.put({ k: bk, v: sd > 0 ? 4 : 0, x: q.x, y: w.ground(q.x, q.z) - 0.05, z: q.z, r: facing(q.a, sd), s: 1, tx: 0, tz: 0, rk: 0, c: -1 }, { r: 0.25, h: 2.3 }); }
    // curvas: chevrons, fitas de isolamento e pilhas de pneus no lado externo
    for (const c of w.corners) {
      if (c.s < 60 || c.s > L - 60 || this.nearFeature((c.s + c.e) / 2, 24)) continue;
      const outer = c.dir > 0 ? -1 : 1;
      if (c.sev <= 4) {
        const n = c.sev <= 2 ? 3 : 2;
        for (let i = 0; i < n; i++) {
          const q = side(c.s + ((c.e - c.s) * (i + 0.5)) / n, outer, 2.6);
          this.put({ k: ck, v: c.dir > 0 ? 0 : 1, x: q.x, y: w.ground(q.x, q.z) - 0.05, z: q.z, r: q.a.th + Math.PI + outer * 0.35, s: 1.15, tx: 0, tz: 0, rk: rng(), c: -1 }, { r: 0.2, h: 2.2 });
        }
        line(tk, c.s - 8, c.e + 8, outer, 3.4, 3.5);
      }
      if (c.sev <= 2) { const q = side((c.s + c.e) / 2, outer, 2.1); this.put({ k: tr, v: 0, x: q.x, y: w.ground(q.x, q.z) - 0.05, z: q.z, r: q.a.th + (rng() - 0.5) * 0.4, s: 1.1, tx: 0, tz: 0, rk: 0, c: -1 }, { r: 0.9, h: 0.9 }); }
    }
    // fitas de isolamento diante das áreas de público
    for (const cs of clusters) { if (this.nearFeature(cs, 20)) continue; for (const sd of [-1, 1]) if (rng() < 0.6) line(tk, cs - 14, cs + 14, sd, 4.2, 3.5); }
    // balizadores refletivos
    if (this.index.has('post')) {
      const pk = idx('post');
      for (const sd of [-1, 1]) for (let s = 20; s < L - 10; s += 28) {
        if (this.nearFeature(s, 8)) continue;
        const q = side(s, sd, 1.1);
        this.put({ k: pk, v: 0, x: q.x, y: w.ground(q.x, q.z) - 0.03, z: q.z, r: 0, s: 1, tx: 0, tz: 0, rk: rng(), c: -1 });
      }
    }
    // arcos de setor
    [0.25, 0.5, 0.75].forEach((f, i) => { let sc = L * f; while (this.nearFeature(sc, 30) && sc < L - 40) sc += 12; this.gates.push({ ...w.at(sc), label: 'SETOR ' + (i + 1) } as any); });
    // portões de largada e chegada
    this.gates.push({ ...w.at(0), label: 'LARGADA' } as any, { ...w.at(L), label: 'CHEGADA' } as any);
  }
}

// ---------- pontes, riachos e portões (objetos únicos) ----------
export function buildFeatures(world: World, col: Colliders) {
  const group = new THREE.Group();
  const water = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.05, 0.1, 0.11), roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.9, normalMap: waterNormal(), envMapIntensity: 1.6 });
  water.normalMap!.repeat.set(5, 3);
  const wood = pm('wood', 0.9), conc = pm('concrete', 0.9), dark = pm(null, 0.8);
  for (const f of world.features) {
    if (f.type === 'jump') continue;
    const wm = new THREE.Mesh(new THREE.PlaneGeometry(46, f.type === 'bridge' ? 26 : 22).rotateX(-Math.PI / 2), water);
    wm.position.set(f.x, f.waterY, f.z); wm.rotation.y = f.th;
    group.add(wm);
    if (f.type === 'bridge') {
      const len = f.s1 - f.s0, wd = (f.hw + 0.5) * 2;
      const isWood = f.kind === 'wood';
      const g = new GB(), r = new GB(), d = new GB();
      const ya = world.at(f.s0).y, yb = world.at(f.s1).y;
      box(g, 0, -0.25, 0, wd, 0.5, len, isWood ? [0.9, 0.8, 0.7] : [1, 1, 1], 0.35);
      for (const sd of [-1, 1]) {
        if (isWood) {
          for (let i = 0; i <= len; i += 2) box(r, sd * (wd / 2 - 0.1), 0.55, -len / 2 + i, 0.2, 1.1, 0.2, [0.8, 0.7, 0.6], 0.3);
          box(r, sd * (wd / 2 - 0.1), 1.0, 0, 0.14, 0.16, len, [0.8, 0.7, 0.6], 0.3);
          box(r, sd * (wd / 2 - 0.1), 0.55, 0, 0.12, 0.14, len, [0.8, 0.7, 0.6], 0.3);
        } else box(r, sd * (wd / 2 - 0.2), 0.45, 0, 0.4, 0.9, len, [1, 1, 1], 0.35);
        for (let i = 0; i <= len; i += 1.6) col.add('static', { x: f.x + Math.cos(f.th) * sd * (wd / 2 - 0.1) + Math.sin(f.th) * (-len / 2 + i), z: f.z - Math.sin(f.th) * sd * (wd / 2 - 0.1) + Math.cos(f.th) * (-len / 2 + i), r: 0.35, y0: f.y - 1, y1: f.y + 1.2, hard: true });
      }
      for (const z of [-len / 2 + 0.6, len / 2 - 0.6]) for (const sd of [-1, 1]) box(d, sd * (wd / 2 - 0.5), -1.4, z, 0.5, 2.6, 0.5, [0.6, 0.5, 0.4], 0.3);
      const m1 = new THREE.Mesh(merge(g, null), isWood ? wood : conc);
      const mats = [isWood ? wood : conc];
      const m2 = new THREE.Mesh(merge(r, null), mats[0]);
      const m3 = new THREE.Mesh(merge(d, null), isWood ? wood : conc);
      void dark;
      const holder = new THREE.Group();
      holder.add(m1, m2, m3);
      holder.position.set(f.x, (ya + yb) / 2, f.z);
      holder.rotation.order = 'YXZ';
      holder.rotation.y = f.th; holder.rotation.x = -Math.atan2(yb - ya, len);
      holder.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      group.add(holder);
    }
  }
  // portões
  const mk = (label: string) => {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 192;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#c8102e'; c.fillRect(0, 0, 1024, 192);
    c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 20); c.fillRect(0, 172, 1024, 20);
    c.font = 'bold 110px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 22; i++) { c.fillStyle = i % 2 ? '#fff' : '#111'; c.fillRect(i * 12, 24, 12, 12); }
    c.fillStyle = '#fff'; c.fillText(label + ' — REAL RALLY', 512, 100);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  return { group, mk, water };
}

export function makeGate(world: World, pos: { x: number; y: number; z: number; th: number; hw: number }, tex: THREE.Texture) {
  const g = new THREE.Group();
  const wd = pos.hw + 2.2;
  const frame = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.6, roughness: 0.4 });
  for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6, 8), frame); p.position.set(sd * wd, 3, 0); p.castShadow = true; g.add(p); }
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(wd * 2, wd * 2 * 0.1875), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide }));
  banner.position.set(0, 5.4, 0); banner.castShadow = true; g.add(banner);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(wd * 2, 0.15, 0.15), frame); bar.position.set(0, 6, 0); g.add(bar);
  g.position.set(pos.x, world.ground(pos.x, pos.z), pos.z);
  g.rotation.y = pos.th;
  return g;
}
export { DS, PAD0, hash2, clamp };
