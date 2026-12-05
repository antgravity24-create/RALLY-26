// Modelo visual do carro de rally: carroceria loft, vidros, rodas com suspensão, sujeira progressiva e amassados
import * as THREE from 'three';
import { Vehicle } from './vehicle';
import { macroNoiseTexture } from './textures';
import { clamp, Noise } from './util';

const V3 = THREE.Vector3;
const dn = new Noise(321);

function loft(sections: { z: number; pts: [number, number][] }[], mirror = true, closeEnds = true, centerStart = true): THREE.BufferGeometry {
  const rows: [number, number, number][][] = [];
  for (const s of sections) {
    const ring: [number, number, number][] = s.pts.map(([x, y]) => [x, y, s.z]);
    if (mirror) for (let i = s.pts.length - 2; i >= (centerStart ? 1 : 0); i--) ring.push([-s.pts[i][0], s.pts[i][1], s.z]);
    rows.push(ring);
  }
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  const m = rows[0].length;
  rows.forEach((r, ri) => r.forEach((p, ci) => { pos.push(p[0], p[1], p[2]); uv.push(ci / m, ri / rows.length); }));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = i * m + ((j + 1) % m), c = (i + 1) * m + j, d = (i + 1) * m + ((j + 1) % m);
    if (!mirror && j === m - 1) continue;
    idx.push(a, b, d, a, d, c);
  }
  if (closeEnds) for (const e of [0, rows.length - 1]) {
    let cx = 0, cy = 0; rows[e].forEach((p) => { cx += p[0]; cy += p[1]; }); cx /= m; cy /= m;
    const ci = pos.length / 3; pos.push(cx, cy, rows[e][0][2]); uv.push(0.5, 0.5);
    for (let j = 0; j < m; j++) { const a = e * m + j, b = e * m + ((j + 1) % m); if (e === 0) idx.push(ci, b, a); else idx.push(ci, a, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface DirtUniforms { uDirt: { value: number }; uMud: { value: THREE.Color }; uNoise: { value: THREE.Texture } }

function dirtify(m: THREE.MeshStandardMaterial, U: DirtUniforms, mul: number, wheel = false) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDirt = U.uDirt; sh.uniforms.uMud = U.uMud; sh.uniforms.uNoise = U.uNoise; sh.uniforms.uMul = { value: mul };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLP; uniform float uDirt; uniform float uMul; uniform vec3 uMud; uniform sampler2D uNoise; float gD;')
      .replace('#include <map_fragment>', `#include <map_fragment>
float nz = texture2D(uNoise, vLP.xz*0.9+vLP.yy*0.7).r*0.6 + texture2D(uNoise, vLP.zy*2.3).g*0.4 + texture2D(uNoise, vLP.xy*5.1).b*0.25;
${wheel ? 'float low = 1.0;' : 'float low = smoothstep(0.6,-0.45,vLP.y) + smoothstep(0.8,-2.0,vLP.z)*0.35;'}
float amt = (low*0.9)*uDirt*uMul + uDirt*0.12;
gD = smoothstep(0.32, 0.62, amt*(0.55+nz*0.9));
diffuseColor.rgb = mix(diffuseColor.rgb, uMud*(0.55+0.7*nz), gD);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, gD);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - gD;');
  };
  m.customProgramCacheKey = () => 'dirt' + mul + wheel;
}

function liveryTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
  const c = cv.getContext('2d')!;
  c.clearRect(0, 0, 512, 512);
  c.fillStyle = '#fff'; c.beginPath(); c.arc(256, 256, 200, 0, 7); c.fill();
  c.strokeStyle = '#0d3b8c'; c.lineWidth = 16; c.stroke();
  c.fillStyle = '#0d3b8c'; c.font = 'bold 250px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('7', 256, 275);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function sponsorTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#0d3b8c'; c.fillRect(0, 0, 1024, 256);
  c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 18); c.fillRect(0, 238, 1024, 18);
  c.fillStyle = '#ffd400'; c.font = 'bold 150px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('REAL RALLY', 512, 132);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function treadTex(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#1b1b1b'; c.fillRect(0, 0, 64, 128);
  c.fillStyle = '#3c3c3c';
  for (let i = 0; i < 4; i++) { c.fillRect(2, 34 + i * 0, 0, 0); }
  for (let y = 0; y < 128; y += 128) { /* sidewall zones */ void y; }
  c.fillStyle = '#2a2a2a'; c.fillRect(0, 0, 64, 30); c.fillRect(0, 98, 64, 30);
  c.fillStyle = '#4a4a4a';
  for (let i = 0; i < 6; i++) { const x = i * 11; c.beginPath(); c.moveTo(x, 36); c.lineTo(x + 8, 52); c.lineTo(x + 8, 64); c.lineTo(x, 48); c.fill(); c.beginPath(); c.moveTo(x, 92); c.lineTo(x + 8, 76); c.lineTo(x + 8, 64); c.lineTo(x, 80); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class CarModel {
  group = new THREE.Group();
  wheelPivots: THREE.Group[] = [];
  wheelSpin: THREE.Object3D[] = [];
  dirt: DirtUniforms = { uDirt: { value: 0 }, uMud: { value: new THREE.Color(0.1, 0.07, 0.045) }, uNoise: { value: macroNoiseTexture() } };
  paint: THREE.MeshPhysicalMaterial;
  tailMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  headLights: THREE.SpotLight[] = [];
  private deform: { mesh: THREE.Mesh; orig: Float32Array }[] = [];
  private shake = 0;

  constructor(color = 0xf2f4f8) {
    const g = this.group;
    this.paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 });
    dirtify(this.paint, this.dirt, 1);
    const blue = new THREE.MeshPhysicalMaterial({ color: 0x0d3b8c, roughness: 0.3, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
    dirtify(blue, this.dirt, 1);
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x06090c, roughness: 0.05, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.8 });
    const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.7, metalness: 0.2 });
    dirtify(black, this.dirt, 0.9);
    const carbon = new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.4, metalness: 0.4 });
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1000, emissiveIntensity: 0.4, roughness: 0.3 });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xddddcc, emissive: 0xfff2cc, emissiveIntensity: 0.6, roughness: 0.2 });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, def = false) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m);
      if (def) this.deform.push({ mesh: m, orig: (geo.attributes.position.array as Float32Array).slice() });
      return m;
    };
    // --- carroceria ---
    const zs: number[] = []; for (let i = 0; i <= 36; i++) zs.push(-2.12 + (i / 36) * 4.22);
    const taper = (z: number) => z > 1.5 ? Math.sqrt(Math.max(0.03, 1 - Math.pow((z - 1.5) / 0.64, 2))) : z < -1.55 ? Math.sqrt(Math.max(0.03, 1 - Math.pow((-1.55 - z) / 0.6, 2))) : 1;
    const topY = (z: number) => z > 1.0 ? 0.36 - (z - 1.0) * 0.14 : z > -1.4 ? 0.42 - Math.max(0, (z - 0.2)) * 0.05 : 0.4 - (-1.4 - z) * 0.09;
    const sections = zs.map((z) => {
      const t = taper(z), w = 0.88 * t, yb = topY(z), yBot = -0.37 + (1 - t) * 0.12 + (z > 1.7 ? (z - 1.7) * 0.2 : 0);
      return { z, pts: [[0, yBot], [w * 0.9, yBot], [w, yBot + 0.13], [w * 1.0, yb - 0.12], [w * 0.97, yb - 0.02], [w * 0.8, yb + 0.02], [w * 0.4, yb + 0.045], [0, yb + 0.05]] as [number, number][] };
    });
    add(loft(sections), this.paint, 0, 0, 0, true);
    // cabine
    const cz = [-1.5, -1.3, -0.95, -0.4, 0.25, 0.65, 1.0];
    const cy = [0.41, 0.66, 0.97, 1.0, 0.99, 0.72, 0.44];
    const cabin = cz.map((z, i) => { const yb = topY(z) + 0.02, yt = cy[i], wb = 0.8 * taper(z) * (i === 0 || i === 6 ? 0.88 : 1), wt = 0.62 * (i === 0 || i === 6 ? 0.8 : 1); return { z, pts: [[wb, yb], [wt, yt - 0.09], [wt * 0.82, yt - 0.015], [0, yt]] as [number, number][] }; });
    add(loft(cabin, true, true, false), glass, 0, 0, 0, true);
    // painel do teto
    const roof = [-0.98, -0.55, 0, 0.26].map((z, i) => ({ z, pts: [[0.6, 0.955 + (i === 0 ? -0.04 : 0)], [0.5, 0.995 + (i === 0 ? -0.03 : 0)], [0, 1.015 + (i === 0 ? -0.03 : 0)]] as [number, number][] }));
    add(loft(roof, true, true, false), this.paint, 0, 0.0, 0, true);
    // colunas
    for (const sx of [-1, 1]) {
      for (const [a, b] of [[[0.8, 0.46, 1.0], [0.6, 0.97, 0.27]], [[0.78, 0.45, -1.42], [0.6, 0.96, -0.98]], [[0.82, 0.46, -0.1], [0.64, 0.98, -0.1]]] as number[][][]) {
        const p1 = new V3(a[0] * sx, a[1], a[2]), p2 = new V3(b[0] * sx, b[1], b[2]);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, p1.distanceTo(p2), 6), black);
        m.position.copy(p1).lerp(p2, 0.5); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), p2.clone().sub(p1).normalize()); g.add(m);
      }
    }
    // faixas azuis, capô, soleira
    add(new THREE.BoxGeometry(0.5, 0.012, 1.35), blue, 0, 0.405, 1.3).rotation.x = 0.1;
    add(new THREE.BoxGeometry(0.5, 0.012, 0.8), blue, 0, 0.425, -1.45).rotation.x = -0.05;
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.09, 3.4), blue, sx * 0.885, -0.2, 0);
    // adesivos
    const lt = liveryTexture(), sp = sponsorTexture();
    for (const sx of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshStandardMaterial({ map: lt, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
      d.position.set(sx * 0.892, 0.18, -0.15); d.rotation.y = sx * Math.PI / 2; g.add(d);
      const s2 = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.2), new THREE.MeshStandardMaterial({ map: sp, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
      s2.position.set(sx * 0.892, 0.08, 0.9); s2.rotation.y = sx * Math.PI / 2; g.add(s2);
    }
    // frente: para-choque, entradas, faróis
    add(new THREE.BoxGeometry(1.5, 0.2, 0.14), black, 0, -0.2, 2.0);
    add(new THREE.BoxGeometry(1.0, 0.1, 0.1), carbon, 0, -0.08, 2.03);
    add(new THREE.BoxGeometry(0.9, 0.05, 0.4), carbon, 0, -0.34, 2.0); // splitter
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.34, 0.1, 0.1), this.headMat, sx * 0.58, 0.07, 1.98).rotation.y = sx * 0.2;
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10).rotateX(Math.PI / 2), this.headMat, sx * 0.62, -0.1, 2.03);
    }
    add(new THREE.BoxGeometry(0.5, 0.05, 0.55), black, 0, 0.43, 1.2); // entrada do capô
    // traseira
    add(new THREE.BoxGeometry(1.55, 0.17, 0.12), black, 0, -0.18, -2.02);
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.42, 0.12, 0.06), this.tailMat, sx * 0.56, 0.13, -2.03);
      add(new THREE.CylinderGeometry(0.045, 0.05, 0.3, 10).rotateX(Math.PI / 2), carbon, sx * 0.4, -0.3, -2.1);
    }
    add(new THREE.BoxGeometry(0.9, 0.05, 0.05), this.tailMat, 0, 0.62, -1.78); // luz de freio alta
    // aerofólio
    for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(0.05, 0.28, 0.1), carbon, sx * 0.45, 0.55, -1.85); add(new THREE.BoxGeometry(0.03, 0.2, 0.42), blue, sx * 0.82, 0.76, -1.88); }
    add(new THREE.BoxGeometry(1.64, 0.04, 0.4), carbon, 0, 0.7, -1.9).rotation.x = 0.1;
    // retrovisores e para-lamas
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.16, 0.1, 0.12), black, sx * 0.93, 0.52, 0.55);
      for (const z of [1.3, -1.28]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.05, 6, 16, Math.PI), blue); t.rotation.y = Math.PI / 2; t.position.set(sx * 0.87, -0.29, z); t.castShadow = true; g.add(t); }
      add(new THREE.BoxGeometry(0.02, 0.28, 0.32), black, sx * 0.9, -0.3, -1.65); // paralama de lama
    }
    add(new THREE.BoxGeometry(1.6, 0.04, 3.2), carbon, 0, -0.4, 0); // proteção inferior
    // luz do teto / antena
    add(new THREE.CylinderGeometry(0.2, 0.22, 0.08, 12), black, 0, 1.03, -0.3);

    // --- rodas ---
    const tire = new THREE.LatheGeometry([[0.2, -0.13], [0.29, -0.145], [0.33, -0.12], [0.34, -0.06], [0.34, 0.06], [0.33, 0.12], [0.29, 0.145], [0.2, 0.13]].map(([r, y]) => new THREE.Vector2(r, y)), 28).rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ map: treadTex(), roughness: 0.92, color: 0xffffff });
    dirtify(tireMat, this.dirt, 2.2, true);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xc8a850, metalness: 0.9, roughness: 0.3 });
    dirtify(rimMat, this.dirt, 1.5, true);
    const discMat = new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 0.8, roughness: 0.5 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc01010, roughness: 0.4 });
    for (const wl of ['fl', 'fr', 'rl', 'rr']) {
      void wl;
      const pivot = new THREE.Group(), spin = new THREE.Group();
      const t = new THREE.Mesh(tire, tireMat); t.castShadow = true; spin.add(t);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.24, 24).rotateZ(Math.PI / 2), rimMat); spin.add(rim);
      for (let i = 0; i < 10; i++) { const sp2 = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.035, 0.18), rimMat); sp2.position.x = 0; const a = (i / 10) * Math.PI * 2; sp2.rotation.x = a; sp2.position.set(0, Math.sin(a) * 0.1, Math.cos(a) * 0.1); spin.add(sp2); }
      const dm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 20).rotateZ(Math.PI / 2), discMat); dm.position.x = 0; spin.add(dm);
      pivot.add(spin);
      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.1), redMat); cal.position.set(0, 0.13, -0.08); pivot.add(cal);
      g.add(pivot); this.wheelPivots.push(pivot); this.wheelSpin.push(spin);
    }
    // faróis (spots)
    for (const sx of [-1, 1]) {
      const sl = new THREE.SpotLight(0xfff0d8, 0, 90, 0.5, 0.6, 1.4);
      sl.position.set(sx * 0.6, 0.1, 2.0); sl.target.position.set(sx * 0.6, -0.8, 30);
      g.add(sl, sl.target); this.headLights.push(sl);
    }
  }

  update(veh: Vehicle, dt: number, wet: number, night: number, braking: number) {
    this.group.position.copy(veh.pos);
    this.group.quaternion.copy(veh.q);
    veh.wheels.forEach((w, i) => {
      const p = this.wheelPivots[i];
      p.position.set(w.local.x, w.local.y - w.L, w.local.z);
      p.rotation.y = w.steerAngle + (w.local.x < 0 ? 0 : 0);
      this.wheelSpin[i].rotation.x = w.spin;
    });
    this.paint.roughness = 0.34 - wet * 0.14;
    this.tailMat.emissiveIntensity = 0.35 + braking * 2.2 + night * 0.6;
    for (const l of this.headLights) l.intensity = night * 260;
    this.headMat.emissiveIntensity = 0.3 + night * 3;
    this.shake += dt;
  }

  setDirt(v: number, mud: [number, number, number]) { this.dirt.uDirt.value = v; this.dirt.uMud.value.setRGB(mud[0], mud[1], mud[2]); }

  /** amassados visuais nas colisões */
  dent(local: THREE.Vector3, dir: THREE.Vector3, mag: number) {
    const R = 0.55 + mag * 0.9, amt = Math.min(0.5, mag * 0.45);
    for (const d of this.deform) {
      const pos = d.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const o = d.orig;
      const lp = local.clone().sub(d.mesh.position);
      let touched = false;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const dist = Math.hypot(x - lp.x, y - lp.y, z - lp.z);
        if (dist > R) continue;
        const f = Math.pow(1 - dist / R, 1.6) * (0.65 + 0.7 * dn.n01(x * 6, z * 6 + y * 4));
        let nx = x - dir.x * amt * f, ny = y - dir.y * amt * f, nz = z - dir.z * amt * f;
        const ox = o[i * 3], oy = o[i * 3 + 1], oz = o[i * 3 + 2];
        const dx = nx - ox, dy = ny - oy, dz = nz - oz, dl = Math.hypot(dx, dy, dz);
        if (dl > 0.55) { const k = 0.55 / dl; nx = ox + dx * k; ny = oy + dy * k; nz = oz + dz * k; }
        pos.setXYZ(i, nx, ny, nz); touched = true;
      }
      if (touched) { pos.needsUpdate = true; d.mesh.geometry.computeVertexNormals(); d.mesh.geometry.computeBoundingSphere(); }
    }
  }
  resetDamage() {
    for (const d of this.deform) { const p = d.mesh.geometry.attributes.position as THREE.BufferAttribute; (p.array as Float32Array).set(d.orig); p.needsUpdate = true; d.mesh.geometry.computeVertexNormals(); }
  }
}
export { clamp };
