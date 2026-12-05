const img = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
const mk = (): any => new Proxy(function () {}, { get: (_t, p) => (p === 'then' ? undefined : p === 'canvas' ? {} : p === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => img(w, h) : p === 'createImageData' ? img : mk()), set: () => true, apply: () => mk() });
(globalThis as any).document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => mk() }) };
(globalThis as any).window = { devicePixelRatio: 1, innerWidth: 1000, innerHeight: 600, addEventListener() {}, removeEventListener() {} };
import * as THREE from 'three';
import { ALL_MAPS } from '../src/game/biomes';
import { World } from '../src/game/world';
import { buildVegKinds, Vegetation } from '../src/game/vegetation';
import { buildPropKinds, Props, buildFeatures } from '../src/game/props';
import { Field, Colliders } from '../src/game/field';
import { Terrain } from '../src/game/terrain';
import { CarModel } from '../src/game/carModel';
import { Vehicle } from '../src/game/vehicle';
import { Effects } from '../src/game/fx';

function chk(g: THREE.BufferGeometry, name: string) {
  for (const k of Object.keys(g.attributes)) { const a = g.attributes[k].array as Float32Array; for (let i = 0; i < a.length; i++) if (!isFinite(a[i])) { console.log('NaN in', name, k, i); return; } }
  const idx = g.index; if (!idx) return; const n = g.attributes.position.count; for (let i = 0; i < idx.count; i++) if (idx.getX(i) >= n) { console.log('bad index', name); return; }
}
const U = { uTime: { value: 0 }, uWet: { value: 0 }, uPud: { value: 0 }, uRain: { value: 0 } };
for (const b of ALL_MAPS) {
  const t0 = Date.now();
  const world = new World(b);
  const vk = buildVegKinds(world);
  const pk = buildPropKinds(world);
  const off = vk.kinds.length; const pidx = new Map<string, number>(); pk.index.forEach((v, k) => pidx.set(k, v + off));
  const props = new Props(world, pidx);
  const kinds = [...vk.kinds, ...pk.kinds];
  let tris = 0;
  kinds.forEach((k) => k.geos.forEach((row, vi) => row.forEach((g, li) => { if (g) { chk(g, `${b.id}:${k.id}:${vi}:${li}`); if (vi === 0 && li === 0) tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } })));
  const field = new Field(kinds);
  const col = new Colliders();
  const veg = new Vegetation(world, field, col, vk.index, props);
  const terr = new Terrain(world, U as any, { onCreate: (cx, cz, d) => veg.create(cx, cz, d), onRemove: (k) => veg.remove(k) });
  terr.setR(2);
  const sp = world.startPose();
  const t1 = Date.now();
  terr.update(sp.x, sp.z, 100000);
  veg.upgrade(sp.x, sp.z, 100);
  const t2 = Date.now();
  terr.group.children.forEach((m: any) => chk(m.geometry, 'terrain'));
  const cam = new THREE.Vector3(sp.x, sp.y + 2, sp.z - 5);
  field.update(0, cam, new THREE.Vector3(0, 0, 1), true);
  buildFeatures(world, col);
  const veh = new Vehicle(world, col); veh.place(sp.x, sp.z, sp.th, sp.y);
  const car = new CarModel(); const fx = new Effects();
  for (let i = 0; i < 120; i++) { veh.step(1 / 60, { throttle: 1, brake: 0, steer: 0.2, hand: 0 }); fx.update(veh, 1 / 60, 0.6, 0.5, false); fx.marks.update(veh, world, 0.6); car.update(veh, 1 / 60, 0.5, 0.3, 0); }
  car.dent(new THREE.Vector3(0, 0, 2), new THREE.Vector3(0, 0, -1), 0.6);
  console.log(b.id.padEnd(12), 'kinds', kinds.length, 'tris(v0)', Math.round(tris), 'props', props.count, 'veg items', veg.count, 'chunks', terr.chunks.size, 'drawn', field.stats.drawn, 'setup', t1 - t0, 'ms', 'chunks', t2 - t1, 'ms', 'veh', veh.speed.toFixed(1));
}
