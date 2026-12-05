import { ALL_MAPS } from '../src/game/biomes';
import { World } from '../src/game/world';
import { Vehicle } from '../src/game/vehicle';
import { Colliders } from '../src/game/field';
for (const bi of [10, 7, 4]) {
const w = new World(ALL_MAPS[bi]);
const veh = new Vehicle(w, new Colliders());
const sp = w.startPose(); veh.place(sp.x, sp.z, sp.th, sp.y);
veh.wet = 0.5;
const log: string[] = [];
let t = 0; const dt = 1 / 60;
for (let i = 0; i < 60 * 25; i++) {
  const s = w.nearestS(veh.pos.x, veh.pos.z);
  // simple pure-pursuit steering on the road
  const la = w.at(s + 12 + veh.speed * 0.5);
  const fwd = veh.forward();
  const dx = la.x - veh.pos.x, dz = la.z - veh.pos.z;
  const ang = Math.atan2(fwd.z * dx - fwd.x * dz, fwd.x * dx + fwd.z * dz); // + => target to the right?
  const steer = Math.max(-1, Math.min(1, -ang * 2.5));
  veh.step(dt, { throttle: veh.speed < 22 ? 1 : 0.3, brake: 0, steer, hand: 0 });
  t += dt;
  if (!isFinite(veh.pos.x) || !isFinite(veh.v.x)) { console.log('NaN at', t); break; }
  if (i % 120 === 0) log.push(`t=${t.toFixed(0)} s=${s.toFixed(0)} v=${(veh.speed*3.6).toFixed(0)}km/h g${veh.gear} rpm${veh.rpm.toFixed(0)} y=${(veh.pos.y - w.ground(veh.pos.x, veh.pos.z)).toFixed(2)} lat=${(w.at(s).x).toFixed(0)} off=${Math.hypot(veh.pos.x - w.at(s).x, veh.pos.z - w.at(s).z).toFixed(1)} slip=${veh.wheels.map(x=>x.slip.toFixed(1)).join(',')} L=${veh.wheels.map(x=>x.L.toFixed(2)).join(',')}`);
}
console.log(ALL_MAPS[bi].id); console.log(log.join('\n'));
}
