import { terrainTexture } from '../src/game/textures';
const kinds = ['mud','dirt','gravel','sand','snow','ice','grass','forest','rock','asphalt'] as const;
// stub: only measure generator time using a fake THREE? skip: run with real three in node
for (const k of kinds) { const t0=Date.now(); const t = terrainTexture(k as any); console.log(k, Date.now()-t0,'ms', (t.image as any).data.slice(0,4)); }
