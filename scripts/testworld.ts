import { ALL_MAPS } from '../src/game/biomes';
import { World, Hit } from '../src/game/world';
for (const b of ALL_MAPS) {
  const t0 = Date.now();
  const w = new World(b);
  const t1 = Date.now();
  let nan = 0; let minH = 1e9, maxH = -1e9;
  for (let i = 0; i < 20000; i++) { const x = (Math.random() - 0.5) * 800, z = Math.random() * b.track.length; const h = w.ground(x, z); if (!isFinite(h)) nan++; minH = Math.min(minH, h); maxH = Math.max(maxH, h); }
  const t2 = Date.now();
  const last = w.at(b.track.length);
  console.log(b.id.padEnd(12), 'gen', t1 - t0, 'ms', '20k h', t2 - t1, 'ms', 'nan', nan, 'minR', w.stats.minR.toFixed(1), 'grade', w.stats.maxGrade.toFixed(3), 'hp', w.stats.hairpins, 'corners', w.corners.length, 'feat', w.stats.bridges, w.stats.fords, w.stats.jumps, 'x end', last.x.toFixed(0), 'h range', minH.toFixed(0), maxH.toFixed(0), 'xrange', Math.min(...w.xs).toFixed(0), Math.max(...w.xs).toFixed(0));
}
