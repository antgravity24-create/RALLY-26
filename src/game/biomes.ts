// AGENTE 1 (Environment Artist) + AGENTE 2 (Terrain & Material): identidade de cada região
export type TexKind = 'mud' | 'dirt' | 'gravel' | 'sand' | 'snow' | 'ice' | 'grass' | 'forest' | 'rock' | 'asphalt';

export type SurfId =
  | 'mud' | 'redMud' | 'dirt' | 'redDirt' | 'gravel' | 'gravelCoarse' | 'sand' | 'snow' | 'snowPacked' | 'ice'
  | 'grass' | 'forestFloor' | 'rock' | 'asphalt' | 'ash' | 'wood' | 'concrete' | 'water' | 'basalt' | 'dryGrass';

export type Spray = 'mud' | 'dust' | 'snow' | 'gravel' | 'water' | 'none';

export interface SurfParams {
  id: SurfId;
  label: string;
  tex: TexKind;
  tint: [number, number, number];
  scale: number; // metros por repetição de textura
  grip: number;
  rr: number; // resistência ao rolamento
  sink: number; // afundamento m
  rough: number;
  rut: number; // profundidade dos sulcos (m)
  marks: number; // visibilidade de marcas de pneu
  track: [number, number, number];
  debris: [number, number, number];
  spray: Spray;
  wetSens: number; // sensibilidade à chuva
  bump: number; // amplitude do relevo da textura (m)
}

const S = (p: Partial<SurfParams> & { id: SurfId; label: string; tex: TexKind }): SurfParams => ({
  tint: [1, 1, 1], scale: 3, grip: 0.8, rr: 0.03, sink: 0.01, rough: 0.9, rut: 0.03, marks: 0.3,
  track: [0.1, 0.08, 0.06], debris: [0.2, 0.15, 0.1], spray: 'dust', wetSens: 0.5, bump: 0.05, ...p,
});

export const SURF: Record<SurfId, SurfParams> = {
  mud: S({ id: 'mud', label: 'Lama espessa', tex: 'mud', scale: 3.4, grip: 0.5, rr: 0.075, sink: 0.07, rough: 0.5, rut: 0.17, marks: 1, track: [0.09, 0.06, 0.04], debris: [0.14, 0.09, 0.055], spray: 'mud', wetSens: 0.7, bump: 0.09 }),
  redMud: S({ id: 'redMud', label: 'Lama vermelha', tex: 'mud', tint: [1.55, 0.72, 0.5], scale: 3.4, grip: 0.52, rr: 0.07, sink: 0.065, rough: 0.5, rut: 0.15, marks: 1, track: [0.2, 0.07, 0.04], debris: [0.3, 0.1, 0.06], spray: 'mud', wetSens: 0.7, bump: 0.085 }),
  dirt: S({ id: 'dirt', label: 'Terra compactada', tex: 'dirt', scale: 3.6, grip: 0.88, rr: 0.03, sink: 0.015, rough: 0.88, rut: 0.045, marks: 0.35, track: [0.17, 0.12, 0.08], debris: [0.38, 0.28, 0.18], spray: 'dust', wetSens: 0.6, bump: 0.05 }),
  redDirt: S({ id: 'redDirt', label: 'Terra vermelha', tex: 'dirt', tint: [1.35, 0.62, 0.44], scale: 3.6, grip: 0.85, rr: 0.032, sink: 0.018, rough: 0.88, rut: 0.05, marks: 0.4, track: [0.28, 0.1, 0.06], debris: [0.55, 0.22, 0.12], spray: 'dust', wetSens: 0.6, bump: 0.05 }),
  gravel: S({ id: 'gravel', label: 'Cascalho fino', tex: 'gravel', scale: 2.4, grip: 0.76, rr: 0.045, sink: 0.02, rough: 0.92, rut: 0.04, marks: 0.25, track: [0.42, 0.4, 0.36], debris: [0.5, 0.47, 0.42], spray: 'gravel', wetSens: 0.4, bump: 0.07 }),
  gravelCoarse: S({ id: 'gravelCoarse', label: 'Cascalho grosso', tex: 'gravel', tint: [0.85, 0.82, 0.78], scale: 4.6, grip: 0.7, rr: 0.058, sink: 0.03, rough: 0.95, rut: 0.05, marks: 0.2, track: [0.38, 0.36, 0.33], debris: [0.45, 0.42, 0.38], spray: 'gravel', wetSens: 0.4, bump: 0.12 }),
  sand: S({ id: 'sand', label: 'Areia solta', tex: 'sand', scale: 3.2, grip: 0.6, rr: 0.095, sink: 0.06, rough: 0.95, rut: 0.07, marks: 0.65, track: [0.46, 0.38, 0.26], debris: [0.78, 0.65, 0.45], spray: 'dust', wetSens: 0.3, bump: 0.05 }),
  snow: S({ id: 'snow', label: 'Neve fofa', tex: 'snow', scale: 4, grip: 0.42, rr: 0.085, sink: 0.09, rough: 0.8, rut: 0.13, marks: 0.95, track: [0.5, 0.56, 0.66], debris: [0.95, 0.97, 1], spray: 'snow', wetSens: 0.1, bump: 0.08 }),
  snowPacked: S({ id: 'snowPacked', label: 'Neve compactada', tex: 'snow', tint: [0.9, 0.93, 0.98], scale: 3.4, grip: 0.55, rr: 0.04, sink: 0.02, rough: 0.55, rut: 0.05, marks: 0.6, track: [0.55, 0.6, 0.7], debris: [0.9, 0.93, 0.98], spray: 'snow', wetSens: 0.1, bump: 0.04 }),
  ice: S({ id: 'ice', label: 'Gelo escorregadio', tex: 'ice', scale: 3, grip: 0.2, rr: 0.02, sink: 0, rough: 0.12, rut: 0, marks: 0.15, track: [0.5, 0.6, 0.7], debris: [0.85, 0.92, 1], spray: 'snow', wetSens: 0, bump: 0.015 }),
  grass: S({ id: 'grass', label: 'Grama úmida', tex: 'grass', scale: 2.2, grip: 0.62, rr: 0.065, sink: 0.03, rough: 0.8, rut: 0.03, marks: 0.5, track: [0.1, 0.12, 0.05], debris: [0.12, 0.1, 0.05], spray: 'mud', wetSens: 0.5, bump: 0.08 }),
  dryGrass: S({ id: 'dryGrass', label: 'Capim seco', tex: 'grass', tint: [1.5, 1.3, 0.62], scale: 2.4, grip: 0.68, rr: 0.06, sink: 0.025, rough: 0.85, rut: 0.025, marks: 0.4, track: [0.25, 0.2, 0.1], debris: [0.4, 0.32, 0.15], spray: 'dust', wetSens: 0.3, bump: 0.08 }),
  forestFloor: S({ id: 'forestFloor', label: 'Serrapilheira', tex: 'forest', scale: 2.8, grip: 0.6, rr: 0.07, sink: 0.035, rough: 0.85, rut: 0.03, marks: 0.45, track: [0.08, 0.06, 0.04], debris: [0.1, 0.08, 0.05], spray: 'mud', wetSens: 0.5, bump: 0.09 }),
  rock: S({ id: 'rock', label: 'Rocha', tex: 'rock', scale: 4.5, grip: 0.85, rr: 0.05, sink: 0, rough: 0.8, rut: 0, marks: 0, track: [0.2, 0.2, 0.2], debris: [0.4, 0.4, 0.4], spray: 'gravel', wetSens: 0.3, bump: 0.2 }),
  basalt: S({ id: 'basalt', label: 'Rocha vulcânica', tex: 'rock', tint: [0.32, 0.31, 0.31], scale: 4, grip: 0.8, rr: 0.055, sink: 0, rough: 0.85, rut: 0, marks: 0, track: [0.05, 0.05, 0.05], debris: [0.1, 0.1, 0.1], spray: 'gravel', wetSens: 0.3, bump: 0.22 }),
  asphalt: S({ id: 'asphalt', label: 'Asfalto', tex: 'asphalt', scale: 2.6, grip: 1.05, rr: 0.015, sink: 0, rough: 0.78, rut: 0, marks: 0.05, track: [0.02, 0.02, 0.02], debris: [0.2, 0.2, 0.2], spray: 'water', wetSens: 1, bump: 0.012 }),
  ash: S({ id: 'ash', label: 'Cinza vulcânica', tex: 'sand', tint: [0.22, 0.21, 0.21], scale: 3, grip: 0.66, rr: 0.078, sink: 0.05, rough: 0.92, rut: 0.075, marks: 0.7, track: [0.04, 0.04, 0.04], debris: [0.17, 0.16, 0.16], spray: 'dust', wetSens: 0.4, bump: 0.055 }),
  wood: S({ id: 'wood', label: 'Ponte de madeira', tex: 'dirt', grip: 0.78, rr: 0.02, rut: 0, marks: 0, spray: 'water', wetSens: 0.9 }),
  concrete: S({ id: 'concrete', label: 'Ponte de concreto', tex: 'asphalt', grip: 0.92, rr: 0.016, rut: 0, marks: 0, spray: 'water', wetSens: 0.8 }),
  water: S({ id: 'water', label: 'Travessia de riacho', tex: 'gravel', grip: 0.5, rr: 0.13, sink: 0.03, rut: 0, marks: 0, spray: 'water', wetSens: 0 }),
};

export type WeatherId = 'clear' | 'partly' | 'overcast' | 'fog' | 'lightRain' | 'storm';
export const WEATHER: Record<WeatherId, { label: string; cover: number; rain: number; fog: number; dark: number; wind: number }> = {
  clear: { label: 'Limpo', cover: 0.22, rain: 0, fog: 0.75, dark: 0, wind: 0.35 },
  partly: { label: 'Parcialmente encoberto', cover: 0.55, rain: 0, fog: 1, dark: 0.1, wind: 0.5 },
  overcast: { label: 'Nublado', cover: 0.92, rain: 0, fog: 1.3, dark: 0.35, wind: 0.5 },
  fog: { label: 'Neblina densa', cover: 0.8, rain: 0, fog: 4.2, dark: 0.3, wind: 0.2 },
  lightRain: { label: 'Chuva leve', cover: 0.96, rain: 0.35, fog: 1.9, dark: 0.5, wind: 0.65 },
  storm: { label: 'Tempestade', cover: 1, rain: 1, fog: 2.8, dark: 0.85, wind: 1 },
};

export type VegKind =
  | 'oak' | 'beech' | 'birch' | 'birchBare' | 'pineTall' | 'spruce' | 'pineSnow' | 'giantPine' | 'eucalypt'
  | 'canopy' | 'palm' | 'banana' | 'acacia' | 'cactus' | 'agave' | 'deadTree' | 'cypress' | 'scrub'
  | 'fern' | 'grassTuft' | 'tallGrass' | 'bush' | 'dryBush' | 'meadow' | 'reeds' | 'sapling'
  | 'log' | 'stump' | 'brokenTree' | 'rockSmall' | 'rockBig' | 'rockDark' | 'branches' | 'snowBush' | 'mangoTree';

export const TREE_KINDS: VegKind[] = ['oak', 'beech', 'birch', 'birchBare', 'pineTall', 'spruce', 'pineSnow', 'giantPine', 'eucalypt', 'canopy', 'palm', 'acacia', 'deadTree', 'cypress', 'mangoTree'];

export interface VegRule {
  kind: VegKind;
  density: number; // por 1000 m²
  dMin: number; // dist. mínima da borda da estrada
  dMax: number;
  scale: [number, number];
  freq: number;
  thr: number; // limiar do campo de agrupamento
  maxSlope?: number;
  minAlt?: number;
  maxAlt?: number;
}

export type PropKind =
  | 'farmhouse' | 'barn' | 'shed' | 'adobe' | 'cabin' | 'coastHouse' | 'stiltHut' | 'brHouse' | 'basaltHut' | 'silo';

export interface Biome {
  id: string;
  name: string;
  tagline: string;
  seed: number;
  accent: string;
  art: [string, string, string]; // gradiente do cartão
  track: { length: number; hw: number; twist: number; hairpin: number; minR: number; maxHead: number };
  roadA: SurfId;
  roadB: SurfId | null;
  mixBias: number;
  vergeA: SurfId;
  vergeB: SurfId;
  rock: SurfId;
  centerGrass: number;
  ditch: number;
  terrain: {
    elev: number; amp: number; freq: number; mtnAmp: number; mtnStart: number; mtnEnd: number;
    corridor: [number, number]; coast?: { x: number; w: number; drop: number }; dunes?: number; rough: number;
    snowline?: number; rockStart: number;
  };
  veg: VegRule[];
  features: { bridges: number; fords: number; jumps: number; bridgeKind: 'wood' | 'concrete' };
  props: {
    fence?: { kind: 'wire' | 'wood'; offset: number; coverage: number };
    armco?: number; // 0..1
    poles?: number; // espaçamento m (0 = nenhum)
    hay: boolean;
    spectators: number;
    villages: { every: number; styles: PropKind[]; dMin: number; dMax: number; count: [number, number] } | null;
  };
  sky: { zenith: string; horizon: string; sun: string; sunElev: number; sunAz: number; fog: string; fogDensity: number; overcast: string; haze: number };
  ring: { color: string; snow: number; amp: number; volcano?: boolean };
  cold: boolean;
  ocean: boolean;
  wetBase: number;
  weather: WeatherId[];
  grade: { exposure: number; sat: number; contrast: number };
  treeTint: [number, number, number];
  vergeTintA: [number, number, number];
  vergeTintB: [number, number, number];
  testArea?: boolean;
}

const V = (kind: VegKind, density: number, dMin: number, dMax: number, scale: [number, number], freq = 0.012, thr = 0.4, extra: Partial<VegRule> = {}): VegRule => ({ kind, density, dMin, dMax, scale, freq, thr, ...extra });

const baseTrack = { length: 5600, hw: 3.1, twist: 1, hairpin: 0.1, minR: 14, maxHead: 1.1 };

export const BIOMES: Biome[] = [
  {
    id: 'temperada', name: 'Floresta Temperada', tagline: 'Lama escura, carvalhos, pinheiros e neblina baixa sob céu cinzento.',
    seed: 11, accent: '#8a6a3c', art: ['#2c3a2a', '#6b5a3a', '#9aa593'],
    track: { ...baseTrack, length: 6200, hw: 3.2, twist: 1.05, hairpin: 0.1 },
    roadA: 'mud', roadB: 'dirt', mixBias: -0.2, vergeA: 'forestFloor', vergeB: 'grass', rock: 'rock', centerGrass: 0.35, ditch: 1,
    terrain: { elev: 90, amp: 28, freq: 0.0035, mtnAmp: 260, mtnStart: 120, mtnEnd: 520, corridor: [-170, 170], rough: 1, rockStart: 0.34 },
    veg: [
      V('oak', 6.5, 3.8, 300, [0.9, 1.35], 0.011, 0.38), V('beech', 5.5, 3.8, 300, [0.9, 1.3], 0.013, 0.42),
      V('birch', 2.6, 3.5, 260, [0.8, 1.2], 0.02, 0.55), V('pineTall', 7, 4, 320, [0.9, 1.4], 0.009, 0.35),
      V('spruce', 5, 4, 320, [0.9, 1.3], 0.015, 0.45), V('brokenTree', 0.35, 4, 120, [0.9, 1.2], 0.01, 0.2),
      V('log', 0.9, 2.8, 70, [0.8, 1.3], 0.02, 0.2), V('stump', 0.8, 2.8, 70, [0.8, 1.3], 0.02, 0.2),
      V('fern', 42, 1.4, 55, [0.7, 1.3], 0.03, 0.35), V('bush', 15, 1.8, 90, [0.7, 1.4], 0.04, 0.4),
      V('grassTuft', 44, 1.2, 40, [0.7, 1.3], 0.05, 0.3), V('sapling', 8, 2.5, 80, [0.8, 1.4], 0.04, 0.4),
      V('rockSmall', 6, 1.6, 100, [0.6, 1.4], 0.03, 0.3), V('rockBig', 1.3, 3, 120, [0.9, 1.8], 0.02, 0.3),
      V('branches', 3.5, 1.5, 40, [0.8, 1.3], 0.05, 0.25),
    ],
    features: { bridges: 1.2, fords: 1.3, jumps: 1.5, bridgeKind: 'wood' },
    props: { fence: { kind: 'wood', offset: 6.5, coverage: 0.12 }, armco: 0, poles: 0, hay: true, spectators: 7, villages: { every: 1800, styles: ['farmhouse', 'barn', 'shed'], dMin: 45, dMax: 140, count: [2, 4] } },
    sky: { zenith: '#6f84a0', horizon: '#b8c0c2', sun: '#fff0d8', sunElev: 28, sunAz: 40, fog: '#9ba5a3', fogDensity: 0.0052, overcast: '#7d8588', haze: 0.7 },
    ring: { color: '#3b4d44', snow: 0, amp: 360 }, cold: false, ocean: false, wetBase: 0.35,
    weather: ['overcast', 'lightRain', 'storm', 'lightRain', 'fog', 'partly'],
    grade: { exposure: 0.95, sat: 1.0, contrast: 1.05 }, treeTint: [0.95, 1, 0.82], vergeTintA: [0.85, 0.9, 0.7], vergeTintB: [0.8, 1, 0.55],
  },
  {
    id: 'nevada', name: 'Montanhas Nevadas', tagline: 'Neve profunda, estradas estreitas sobre penhascos e picos gigantes.',
    seed: 23, accent: '#9fc4e8', art: ['#2e4258', '#a9bfd6', '#f3f6fa'],
    track: { ...baseTrack, length: 6000, hw: 2.7, twist: 1.25, hairpin: 0.17, minR: 13 },
    roadA: 'snowPacked', roadB: 'snow', mixBias: 0, vergeA: 'snow', vergeB: 'snowPacked', rock: 'rock', centerGrass: 0, ditch: 0.3,
    terrain: { elev: 150, amp: 40, freq: 0.0032, mtnAmp: 520, mtnStart: 25, mtnEnd: 420, corridor: [-130, 90], rough: 1.2, snowline: 0, rockStart: 0.4 },
    veg: [
      V('pineSnow', 8, 3.5, 320, [0.9, 1.4], 0.01, 0.35, { maxSlope: 0.75 }), V('spruce', 3, 4, 300, [0.8, 1.2], 0.015, 0.5, { maxSlope: 0.7 }),
      V('birchBare', 1.2, 4, 160, [0.8, 1.1], 0.02, 0.55), V('snowBush', 10, 2, 90, [0.7, 1.3], 0.04, 0.4),
      V('rockBig', 3.5, 2.5, 160, [1, 2.2], 0.02, 0.2), V('rockSmall', 8, 1.5, 100, [0.6, 1.4], 0.03, 0.2),
      V('log', 0.4, 3, 70, [0.8, 1.2], 0.02, 0.2), V('grassTuft', 8, 1.5, 40, [0.7, 1.1], 0.05, 0.5),
    ],
    features: { bridges: 0.7, fords: 0.3, jumps: 1.2, bridgeKind: 'concrete' },
    props: { armco: 0.7, poles: 0, hay: false, spectators: 5, villages: { every: 2600, styles: ['cabin', 'shed'], dMin: 40, dMax: 110, count: [2, 3] } },
    sky: { zenith: '#5c86b5', horizon: '#c9d8e8', sun: '#fff4e6', sunElev: 22, sunAz: 70, fog: '#bccbda', fogDensity: 0.0035, overcast: '#a8b4c2', haze: 0.8 },
    ring: { color: '#6a7a8c', snow: 0.7, amp: 700 }, cold: true, ocean: false, wetBase: 0,
    weather: ['partly', 'clear', 'overcast', 'lightRain', 'fog', 'partly'],
    grade: { exposure: 1.0, sat: 0.95, contrast: 1.05 }, treeTint: [0.8, 0.95, 0.85], vergeTintA: [1, 1, 1], vergeTintB: [1, 1, 1],
  },
  {
    id: 'deserto', name: 'Deserto', tagline: 'Areia solta, dunas, rochas e pequenas construções de adobe.',
    seed: 37, accent: '#d9a45a', art: ['#6b4a2b', '#d9a45a', '#f3dcae'],
    track: { ...baseTrack, length: 6400, hw: 3.6, twist: 0.8, hairpin: 0.05, minR: 18 },
    roadA: 'sand', roadB: 'dirt', mixBias: 0.1, vergeA: 'sand', vergeB: 'dryGrass', rock: 'rock', centerGrass: 0, ditch: 0,
    terrain: { elev: 40, amp: 16, freq: 0.004, mtnAmp: 300, mtnStart: 150, mtnEnd: 700, corridor: [-200, 200], dunes: 20, rough: 0.7, rockStart: 0.5 },
    veg: [
      V('cactus', 1.1, 5, 220, [0.8, 1.4], 0.01, 0.45), V('agave', 2.2, 4, 160, [0.7, 1.3], 0.02, 0.45),
      V('dryBush', 10, 2.2, 200, [0.7, 1.4], 0.03, 0.4), V('acacia', 1.1, 6, 260, [0.9, 1.3], 0.008, 0.5),
      V('deadTree', 0.35, 6, 200, [0.9, 1.2], 0.01, 0.3), V('rockSmall', 9, 1.6, 150, [0.6, 1.6], 0.03, 0.25),
      V('rockBig', 2.6, 3.5, 200, [1, 2.4], 0.02, 0.3), V('tallGrass', 12, 2, 90, [0.7, 1.2], 0.04, 0.5),
    ],
    features: { bridges: 0.3, fords: 0, jumps: 2, bridgeKind: 'concrete' },
    props: { fence: { kind: 'wood', offset: 7, coverage: 0.06 }, armco: 0, poles: 55, hay: false, spectators: 6, villages: { every: 1700, styles: ['adobe', 'adobe', 'shed', 'silo'], dMin: 40, dMax: 150, count: [2, 5] } },
    sky: { zenith: '#4d86c4', horizon: '#e8d2ac', sun: '#fff0cc', sunElev: 48, sunAz: 120, fog: '#dcc7a2', fogDensity: 0.0026, overcast: '#b8aa92', haze: 1 },
    ring: { color: '#9a6e4a', snow: 0, amp: 420 }, cold: false, ocean: false, wetBase: 0,
    weather: ['clear', 'clear', 'partly', 'clear', 'partly', 'overcast'],
    grade: { exposure: 1.02, sat: 1.05, contrast: 1.08 }, treeTint: [1.1, 1, 0.7], vergeTintA: [1, 1, 1], vergeTintB: [1, 1, 1],
  },
  {
    id: 'tropical', name: 'Floresta Tropical', tagline: 'Mata fechada, raízes expostas, riachos, lama vermelha e névoa úmida.',
    seed: 41, accent: '#58a05a', art: ['#14301d', '#3f6b35', '#a7c79a'],
    track: { ...baseTrack, length: 6000, hw: 2.9, twist: 1.2, hairpin: 0.12, minR: 14 },
    roadA: 'redMud', roadB: 'mud', mixBias: 0, vergeA: 'forestFloor', vergeB: 'grass', rock: 'rock', centerGrass: 0.45, ditch: 1,
    terrain: { elev: 60, amp: 24, freq: 0.0038, mtnAmp: 280, mtnStart: 100, mtnEnd: 480, corridor: [-150, 150], rough: 1.3, rockStart: 0.33 },
    veg: [
      V('canopy', 8, 3.5, 300, [0.9, 1.4], 0.011, 0.34), V('palm', 4, 3.5, 200, [0.8, 1.3], 0.016, 0.45),
      V('banana', 14, 2, 110, [0.8, 1.4], 0.03, 0.4), V('fern', 48, 1.2, 60, [0.8, 1.5], 0.03, 0.3),
      V('bush', 22, 1.5, 100, [0.8, 1.5], 0.035, 0.35), V('reeds', 8, 2, 60, [0.8, 1.3], 0.05, 0.5),
      V('log', 1.2, 2.8, 70, [0.9, 1.4], 0.02, 0.2), V('stump', 0.7, 2.8, 70, [0.9, 1.3], 0.02, 0.2),
      V('rockSmall', 5, 1.6, 100, [0.6, 1.3], 0.03, 0.3), V('rockBig', 1.2, 3, 120, [0.9, 1.7], 0.02, 0.3),
      V('grassTuft', 28, 1.2, 40, [0.8, 1.4], 0.05, 0.3), V('branches', 3, 1.5, 40, [0.8, 1.3], 0.05, 0.25),
    ],
    features: { bridges: 1.4, fords: 1.8, jumps: 1.3, bridgeKind: 'wood' },
    props: { fence: { kind: 'wood', offset: 6, coverage: 0.05 }, armco: 0, poles: 0, hay: true, spectators: 6, villages: { every: 2200, styles: ['stiltHut', 'stiltHut', 'shed'], dMin: 40, dMax: 120, count: [2, 3] } },
    sky: { zenith: '#6d8fa0', horizon: '#c0d0c8', sun: '#fff2d6', sunElev: 55, sunAz: 200, fog: '#a8bcae', fogDensity: 0.0072, overcast: '#8a9a94', haze: 0.8 },
    ring: { color: '#2a4a3a', snow: 0, amp: 380 }, cold: false, ocean: false, wetBase: 0.6,
    weather: ['lightRain', 'storm', 'lightRain', 'fog', 'overcast', 'lightRain'],
    grade: { exposure: 0.95, sat: 1.1, contrast: 1.04 }, treeTint: [0.8, 1.05, 0.65], vergeTintA: [0.8, 1, 0.6], vergeTintB: [0.7, 1, 0.45],
  },
  {
    id: 'europeu', name: 'Campo Europeu', tagline: 'Estradas rurais, campos verdes, cercas, celeiros e pequenas vilas.',
    seed: 53, accent: '#8fbf5a', art: ['#436b35', '#a8c46a', '#d6e3b8'],
    track: { ...baseTrack, length: 6200, hw: 3.3, twist: 0.95, hairpin: 0.07, minR: 15 },
    roadA: 'asphalt', roadB: 'gravel', mixBias: -0.25, vergeA: 'grass', vergeB: 'grass', rock: 'rock', centerGrass: 0, ditch: 0.6,
    terrain: { elev: 70, amp: 24, freq: 0.0032, mtnAmp: 230, mtnStart: 260, mtnEnd: 800, corridor: [-190, 190], rough: 0.6, rockStart: 0.5 },
    veg: [
      V('oak', 0.9, 7, 300, [1.1, 1.6], 0.006, 0.55), V('beech', 0.5, 7, 260, [1, 1.4], 0.008, 0.6),
      V('cypress', 1.2, 5, 150, [0.9, 1.4], 0.012, 0.55), V('birch', 0.8, 8, 220, [0.9, 1.2], 0.01, 0.55),
      V('bush', 8, 3, 100, [0.9, 1.6], 0.03, 0.5), V('meadow', 70, 1.3, 60, [0.8, 1.3], 0.04, 0.3),
      V('grassTuft', 60, 1, 40, [0.8, 1.3], 0.05, 0.25), V('tallGrass', 18, 2, 50, [0.8, 1.2], 0.04, 0.4),
      V('rockSmall', 2.2, 2, 80, [0.5, 1], 0.03, 0.4), V('pineTall', 1.6, 12, 300, [0.9, 1.3], 0.005, 0.6),
    ],
    features: { bridges: 1.1, fords: 0.3, jumps: 1.2, bridgeKind: 'concrete' },
    props: { fence: { kind: 'wood', offset: 5.2, coverage: 0.55 }, armco: 0.1, poles: 45, hay: true, spectators: 8, villages: { every: 1000, styles: ['farmhouse', 'barn', 'farmhouse', 'shed', 'silo'], dMin: 25, dMax: 130, count: [3, 6] } },
    sky: { zenith: '#5f93d0', horizon: '#cfdde8', sun: '#fff4e0', sunElev: 38, sunAz: 150, fog: '#bcc9d4', fogDensity: 0.0032, overcast: '#98a3ad', haze: 0.8 },
    ring: { color: '#5f7a75', snow: 0.15, amp: 360 }, cold: false, ocean: false, wetBase: 0.2,
    weather: ['partly', 'overcast', 'lightRain', 'partly', 'clear', 'overcast'],
    grade: { exposure: 1.0, sat: 1.05, contrast: 1.04 }, treeTint: [0.85, 1.02, 0.7], vergeTintA: [0.8, 1.05, 0.55], vergeTintB: [1, 1.05, 0.62],
  },
  {
    id: 'rochosas', name: 'Montanhas Rochosas', tagline: 'Cascalho, paredões, curvas perigosas e grandes vales.',
    seed: 67, accent: '#b78a60', art: ['#4a4038', '#a08468', '#d7cdbd'],
    track: { ...baseTrack, length: 6400, hw: 3.3, twist: 1.3, hairpin: 0.2, minR: 13 },
    roadA: 'gravel', roadB: 'gravelCoarse', mixBias: 0, vergeA: 'dirt', vergeB: 'gravelCoarse', rock: 'rock', centerGrass: 0.05, ditch: 0.8,
    terrain: { elev: 160, amp: 55, freq: 0.0034, mtnAmp: 560, mtnStart: 18, mtnEnd: 380, corridor: [-110, 70], rough: 1.5, snowline: 330, rockStart: 0.36 },
    veg: [
      V('pineTall', 3.8, 4, 280, [0.9, 1.4], 0.011, 0.45, { maxSlope: 0.7 }), V('spruce', 2, 4, 260, [0.8, 1.2], 0.014, 0.5, { maxSlope: 0.7 }),
      V('scrub', 9, 1.8, 140, [0.7, 1.4], 0.04, 0.35), V('rockBig', 6, 2.5, 220, [1, 2.8], 0.02, 0.2),
      V('rockSmall', 15, 1.2, 140, [0.6, 1.6], 0.03, 0.2), V('deadTree', 0.35, 5, 150, [0.9, 1.2], 0.01, 0.3),
      V('grassTuft', 12, 1.5, 40, [0.7, 1.2], 0.05, 0.4), V('tallGrass', 6, 2, 60, [0.7, 1.1], 0.05, 0.5),
    ],
    features: { bridges: 0.8, fords: 0.4, jumps: 1.8, bridgeKind: 'concrete' },
    props: { armco: 0.85, poles: 0, hay: false, spectators: 6, villages: { every: 3000, styles: ['cabin', 'shed'], dMin: 40, dMax: 120, count: [2, 3] } },
    sky: { zenith: '#4f84c0', horizon: '#c8d4dc', sun: '#fff1da', sunElev: 36, sunAz: 100, fog: '#b6c2cc', fogDensity: 0.0034, overcast: '#9ba6b0', haze: 0.9 },
    ring: { color: '#74665a', snow: 0.45, amp: 720 }, cold: false, ocean: false, wetBase: 0.05,
    weather: ['partly', 'clear', 'overcast', 'partly', 'lightRain', 'partly'],
    grade: { exposure: 1.0, sat: 1.0, contrast: 1.1 }, treeTint: [0.8, 0.95, 0.75], vergeTintA: [1, 0.95, 0.85], vergeTintB: [1, 1, 1],
  },
  {
    id: 'brasil', name: 'Interior Brasileiro', tagline: 'Terra vermelha, fazendas, pastagens, plantações, pontes e árvores tropicais.',
    seed: 79, accent: '#c8602f', art: ['#5a2a1a', '#c8602f', '#e8c48a'],
    track: { ...baseTrack, length: 6200, hw: 3.4, twist: 0.9, hairpin: 0.06, minR: 16 },
    roadA: 'redDirt', roadB: 'redMud', mixBias: -0.1, vergeA: 'dryGrass', vergeB: 'grass', rock: 'rock', centerGrass: 0.4, ditch: 0.8,
    terrain: { elev: 80, amp: 22, freq: 0.003, mtnAmp: 200, mtnStart: 280, mtnEnd: 800, corridor: [-190, 190], rough: 0.7, rockStart: 0.48 },
    veg: [
      V('mangoTree', 1.0, 6, 280, [1, 1.4], 0.007, 0.5), V('palm', 1.2, 6, 200, [0.9, 1.3], 0.01, 0.55),
      V('eucalypt', 3.6, 5, 300, [0.9, 1.3], 0.006, 0.5), V('acacia', 1.3, 6, 240, [0.9, 1.3], 0.01, 0.5),
      V('bush', 8, 2.5, 100, [0.8, 1.5], 0.03, 0.45), V('tallGrass', 45, 1.6, 70, [0.9, 1.4], 0.03, 0.3),
      V('grassTuft', 50, 1, 40, [0.8, 1.3], 0.05, 0.2), V('meadow', 18, 1.5, 50, [0.8, 1.2], 0.04, 0.45),
      V('rockSmall', 3, 2, 90, [0.5, 1.1], 0.03, 0.4), V('stump', 0.4, 4, 90, [0.9, 1.2], 0.02, 0.3),
    ],
    features: { bridges: 1.4, fords: 0.8, jumps: 1.6, bridgeKind: 'wood' },
    props: { fence: { kind: 'wire', offset: 5.5, coverage: 0.7 }, armco: 0, poles: 50, hay: true, spectators: 9, villages: { every: 1100, styles: ['brHouse', 'barn', 'brHouse', 'shed', 'silo'], dMin: 25, dMax: 130, count: [2, 5] } },
    sky: { zenith: '#4a8ad0', horizon: '#dbd8cc', sun: '#fff0d0', sunElev: 52, sunAz: 220, fog: '#c9c6ba', fogDensity: 0.0032, overcast: '#a6a49c', haze: 0.9 },
    ring: { color: '#6a7a60', snow: 0, amp: 280 }, cold: false, ocean: false, wetBase: 0.25,
    weather: ['partly', 'clear', 'lightRain', 'storm', 'partly', 'clear'],
    grade: { exposure: 1.02, sat: 1.12, contrast: 1.05 }, treeTint: [0.85, 1, 0.6], vergeTintA: [1.05, 1, 0.6], vergeTintB: [0.75, 1, 0.5],
  },
  {
    id: 'escandinava', name: 'Floresta Escandinava', tagline: 'Pinheiros altíssimos, neve, gelo, estradas congeladas e ar gelado.',
    seed: 83, accent: '#a8d0e6', art: ['#1f2f3f', '#6f8ea6', '#e4eef5'],
    track: { ...baseTrack, length: 6400, hw: 3.0, twist: 0.9, hairpin: 0.06, minR: 16 },
    roadA: 'snowPacked', roadB: 'ice', mixBias: -0.1, vergeA: 'snow', vergeB: 'snowPacked', rock: 'rock', centerGrass: 0, ditch: 0.4,
    terrain: { elev: 80, amp: 22, freq: 0.0034, mtnAmp: 180, mtnStart: 200, mtnEnd: 700, corridor: [-170, 170], rough: 0.8, snowline: 0, rockStart: 0.5 },
    veg: [
      V('giantPine', 9, 3.8, 320, [1, 1.4], 0.01, 0.34), V('spruce', 4, 4, 300, [1.1, 1.5], 0.014, 0.42),
      V('pineSnow', 4, 4, 300, [0.9, 1.3], 0.012, 0.5), V('birchBare', 2.2, 4, 220, [0.8, 1.2], 0.02, 0.5),
      V('snowBush', 14, 1.8, 90, [0.7, 1.3], 0.04, 0.4), V('rockSmall', 6, 1.5, 100, [0.6, 1.3], 0.03, 0.3),
      V('rockBig', 1.5, 3, 120, [0.9, 1.8], 0.02, 0.3), V('log', 0.7, 3, 70, [0.8, 1.2], 0.02, 0.2),
      V('stump', 0.6, 3, 70, [0.8, 1.2], 0.02, 0.2), V('grassTuft', 7, 1.4, 35, [0.7, 1.1], 0.05, 0.5),
    ],
    features: { bridges: 1.1, fords: 0.2, jumps: 1.4, bridgeKind: 'wood' },
    props: { fence: { kind: 'wood', offset: 6, coverage: 0.08 }, armco: 0, poles: 0, hay: true, spectators: 6, villages: { every: 2400, styles: ['cabin', 'cabin', 'shed'], dMin: 35, dMax: 120, count: [2, 3] } },
    sky: { zenith: '#5d7fa6', horizon: '#c7d4e0', sun: '#fff0e0', sunElev: 14, sunAz: 30, fog: '#b9c8d6', fogDensity: 0.0046, overcast: '#a2afbc', haze: 0.9 },
    ring: { color: '#566a7c', snow: 0.5, amp: 360 }, cold: true, ocean: false, wetBase: 0,
    weather: ['overcast', 'lightRain', 'fog', 'partly', 'storm', 'overcast'],
    grade: { exposure: 1.0, sat: 0.9, contrast: 1.05 }, treeTint: [0.7, 0.9, 0.78], vergeTintA: [1, 1, 1], vergeTintB: [1, 1, 1],
  },
  {
    id: 'vulcanica', name: 'Região Vulcânica', tagline: 'Solo escuro, cinzas, pedras vulcânicas e um vulcão ativo no horizonte.',
    seed: 97, accent: '#d6542a', art: ['#1a1412', '#5a3326', '#c9714a'],
    track: { ...baseTrack, length: 6000, hw: 3.4, twist: 1.1, hairpin: 0.1, minR: 14 },
    roadA: 'ash', roadB: 'gravelCoarse', mixBias: 0, vergeA: 'ash', vergeB: 'basalt', rock: 'basalt', centerGrass: 0, ditch: 0.5,
    terrain: { elev: 110, amp: 38, freq: 0.0036, mtnAmp: 420, mtnStart: 60, mtnEnd: 520, corridor: [-150, 150], rough: 1.6, rockStart: 0.4 },
    veg: [
      V('deadTree', 1.4, 4, 220, [0.9, 1.3], 0.012, 0.4), V('scrub', 4, 2, 140, [0.6, 1.1], 0.04, 0.5),
      V('rockDark', 9, 2.5, 220, [1, 2.8], 0.02, 0.2), V('rockSmall', 22, 1.2, 140, [0.5, 1.6], 0.03, 0.2),
      V('dryBush', 3, 2.5, 100, [0.6, 1], 0.04, 0.55), V('grassTuft', 3, 2, 30, [0.6, 1], 0.05, 0.6),
    ],
    features: { bridges: 0.3, fords: 0.2, jumps: 2, bridgeKind: 'concrete' },
    props: { armco: 0.2, poles: 0, hay: false, spectators: 4, villages: { every: 3200, styles: ['basaltHut', 'shed'], dMin: 40, dMax: 120, count: [2, 3] } },
    sky: { zenith: '#3f4a5c', horizon: '#9a8a82', sun: '#ffd8b0', sunElev: 20, sunAz: 250, fog: '#7e716c', fogDensity: 0.0048, overcast: '#5f5856', haze: 1 },
    ring: { color: '#2a2422', snow: 0, amp: 520, volcano: true }, cold: false, ocean: false, wetBase: 0,
    weather: ['overcast', 'fog', 'overcast', 'lightRain', 'overcast', 'partly'],
    grade: { exposure: 0.95, sat: 0.95, contrast: 1.12 }, treeTint: [0.4, 0.4, 0.4], vergeTintA: [1, 1, 1], vergeTintB: [1, 1, 1],
  },
  {
    id: 'costa', name: 'Costa Montanhosa', tagline: 'Estradas sinuosas sobre precipícios, oceano e neblina marítima.',
    seed: 101, accent: '#4aa4b8', art: ['#23475a', '#6aa5b3', '#e5efe9'],
    track: { ...baseTrack, length: 6200, hw: 3.2, twist: 1.2, hairpin: 0.14, minR: 13 },
    roadA: 'asphalt', roadB: 'gravel', mixBias: -0.15, vergeA: 'grass', vergeB: 'rock', rock: 'rock', centerGrass: 0, ditch: 0.3,
    terrain: { elev: 62, amp: 20, freq: 0.0038, mtnAmp: 360, mtnStart: 30, mtnEnd: 420, corridor: [-170, 30], coast: { x: 55, w: 170, drop: 130 }, rough: 1, rockStart: 0.36 },
    veg: [
      V('cypress', 1.7, 4.5, 200, [0.9, 1.4], 0.012, 0.45), V('pineTall', 2.4, 5, 220, [0.8, 1.2], 0.01, 0.5, { minAlt: 6 }),
      V('scrub', 10, 1.6, 140, [0.7, 1.4], 0.04, 0.3), V('agave', 1.6, 3, 90, [0.7, 1.2], 0.03, 0.45),
      V('bush', 8, 2, 100, [0.7, 1.3], 0.03, 0.4), V('grassTuft', 50, 1.2, 40, [0.8, 1.3], 0.05, 0.25),
      V('meadow', 25, 1.6, 50, [0.8, 1.3], 0.04, 0.4), V('rockBig', 4, 2.5, 200, [1, 2.4], 0.02, 0.2),
      V('rockSmall', 10, 1.4, 120, [0.6, 1.4], 0.03, 0.2),
    ],
    features: { bridges: 1.3, fords: 0.2, jumps: 1.2, bridgeKind: 'concrete' },
    props: { armco: 0.9, poles: 60, hay: false, spectators: 6, villages: { every: 1500, styles: ['coastHouse', 'coastHouse', 'shed'], dMin: 25, dMax: 90, count: [2, 5] } },
    sky: { zenith: '#5a8cc2', horizon: '#cbdbe3', sun: '#fff3e0', sunElev: 34, sunAz: 80, fog: '#b3c6d0', fogDensity: 0.0042, overcast: '#9aaab4', haze: 1 },
    ring: { color: '#5d7a86', snow: 0.1, amp: 460 }, cold: false, ocean: true, wetBase: 0.2,
    weather: ['partly', 'fog', 'overcast', 'lightRain', 'partly', 'clear'],
    grade: { exposure: 1.0, sat: 1.04, contrast: 1.05 }, treeTint: [0.85, 1, 0.7], vergeTintA: [0.8, 1.05, 0.6], vergeTintB: [1, 1, 1],
  },
];

// Área de teste (Laboratório): pequena, densa e extremamente detalhada — validação antes de expandir
export const TEST_AREA: Biome = {
  ...BIOMES[0],
  id: 'lab', name: 'Área de Teste — Lama', tagline: 'Trecho curto e ultra detalhado: lama, poças, sulcos, floresta, ponte e riacho. Ideal para validar a qualidade.',
  seed: 7, testArea: true, accent: '#c89a5a', art: ['#241c14', '#6e4f30', '#b9a58a'],
  track: { ...BIOMES[0].track, length: 1100, twist: 1.0, hairpin: 0.15 },
  roadA: 'mud', roadB: 'mud', mixBias: -1,
  features: { bridges: 1, fords: 1, jumps: 1, bridgeKind: 'wood' },
  wetBase: 0.7, weather: ['lightRain', 'lightRain', 'storm', 'overcast'],
  veg: BIOMES[0].veg.map((v) => ({ ...v, density: v.density * 1.2 })),
};

export const ALL_MAPS: Biome[] = [BIOMES[0], BIOMES[1], BIOMES[2], BIOMES[3], BIOMES[4], BIOMES[5], BIOMES[6], BIOMES[7], BIOMES[8], BIOMES[9], TEST_AREA];
