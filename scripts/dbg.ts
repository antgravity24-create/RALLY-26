import { ALL_MAPS } from '../src/game/biomes';
import { World } from '../src/game/world';
const w = new World(ALL_MAPS[7]);
for (let i = 0; i < w.N; i += 60) console.log((i*2-70), w.xs[i].toFixed(0), w.th[i].toFixed(2));
