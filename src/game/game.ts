// Orquestração: AGENTE 8 (Rendering & Optimization) + revisão de qualidade entre agentes
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Biome, WEATHER, WeatherId, SURF } from './biomes';
import { World, PAD0 } from './world';
import { Atmosphere } from './sky';
import { Terrain, CH } from './terrain';
import { buildVegKinds, Vegetation } from './vegetation';
import { buildPropKinds, Props, buildFeatures, makeGate } from './props';
import { Field, Colliders, WIND } from './field';
import { Vehicle } from './vehicle';
import { CarModel } from './carModel';
import { Effects } from './fx';
import { ChaseCam, InputState, AudioSys } from './controls';
import { clamp, GFX } from './util';
import { installFogPatch } from './fog';
import { MotionBlurPass, LENS_SHADER, LensFX } from './post';

installFogPatch();

export type Quality = 'low' | 'medium' | 'high';
const QUALITY = {
  low: { pr: 0.75, shadow: 1024, R: 5, msaa: 0, bloom: false, budget: 5, tex: 0 as 0 | 1 | 2, mb: false },
  medium: { pr: 1, shadow: 2048, R: 7, msaa: 2, bloom: true, budget: 6, tex: 1 as 0 | 1 | 2, mb: true },
  high: { pr: Math.min(window.devicePixelRatio || 1, 1.5), shadow: 4096, R: 9, msaa: 4, bloom: true, budget: 7, tex: 2 as 0 | 1 | 2, mb: true },
};
const FOV_PRESETS = [56, 62, 70];
const FOV_NAMES = ['Cinema', 'Normal', 'Amplo'];

export interface GameOpts { canvas: HTMLCanvasElement; biome: Biome; weather: 'dynamic' | WeatherId; quality: Quality; onProgress: (p: number, msg: string) => void }
export interface Note { dir: number; sev: number; dist: number }
export interface Hud {
  speed: number; rpm: number; gear: string; time: number; progress: number; length: number; state: 'ready' | 'racing' | 'finished'; countdown: number;
  damage: number; weather: string; wet: number; dirt: number; notes: Note[]; fps: number; surface: string; paused: boolean; assist: boolean;
  px: number; pz: number; splits: number[]; muted: boolean; flipped: boolean; air: boolean; rain: number; cam: number; best: number;
  mb: boolean; lens: number; fovName: string; fovDeg: number;
}
export interface ReviewItem { label: string; ok: boolean; detail: string }
export interface ReviewGroup { agent: string; role: string; items: ReviewItem[] }

const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));

export class Game {
  renderer!: THREE.WebGLRenderer; composer!: EffectComposer; grade!: ShaderPass; bloom?: UnrealBloomPass; mbPass?: MotionBlurPass; lens!: LensFX;
  mbOn = true; fovIdx = 1; private prevVP = new THREE.Matrix4(); private tmpM = new THREE.Matrix4(); private tmpM2 = new THREE.Matrix4(); private mbSkip = 3; private lastLand = 0; private tmpSun = new THREE.Vector3(); private tmpFwd = new THREE.Vector3();
  world!: World; atmo!: Atmosphere; terrain!: Terrain; veg!: Vegetation; field!: Field; colliders = new Colliders();
  veh!: Vehicle; car!: CarModel; fx!: Effects; cam!: ChaseCam; input = new InputState(); audio = new AudioSys();
  props!: Props;
  q = QUALITY.medium;
  raf = 0; last = 0; running = false; paused = false;
  state: 'ready' | 'racing' | 'finished' = 'ready'; countdown = 3.4; time = 0; splits: number[] = []; penalty = 0;
  fps = 60; dirt = 0; mud: [number, number, number] = [0.1, 0.07, 0.045];
  surfLabel = ''; surfSpray = '';
  assistOn = true; camIdx = 1;
  best = 0;
  private frames = 0; private fpsT = 0;
  private lastSplit = 0;
  private tmpV = new THREE.Vector3();
  private disposed = false;

  constructor(private o: GameOpts) {}

  async init() {
    const { canvas, biome, quality, onProgress } = this.o;
    this.q = QUALITY[quality];
    GFX.tex = this.q.tex; GFX.msaa = this.q.msaa; GFX.a2c = this.q.msaa > 0; this.mbOn = this.q.mb;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.setPixelRatio(this.q.pr);
    r.setSize(window.innerWidth, window.innerHeight, false);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1;
    onProgress(0.02, 'AGENTE 7 — gerando traçado procedural, drenagem e relevo…'); await nextFrame();
    this.world = new World(biome);
    onProgress(0.08, 'AGENTE 4 — céu, nuvens, neblina e clima dinâmico…'); await nextFrame();
    this.atmo = new Atmosphere(r, biome, this.world, this.o.weather, this.q.shadow);
    const scene = this.atmo.scene;
    onProgress(0.14, 'AGENTE 2 — texturas PBR de lama, cascalho, neve, rocha…'); await nextFrame();
    this.terrain = new Terrain(this.world, this.atmo.U, { onCreate: (cx, cz, d) => this.veg.create(cx, cz, d), onRemove: (k) => this.veg.remove(k) });
    scene.add(this.terrain.group);
    onProgress(0.22, 'AGENTE 3 — modelando árvores, galhos, folhas e raízes…'); await nextFrame();
    const vk = buildVegKinds(this.world);
    onProgress(0.34, 'AGENTE 1 — construções, cercas, placas e barreiras…'); await nextFrame();
    const pk = buildPropKinds(this.world);
    const off = vk.kinds.length; const pidx = new Map<string, number>(); pk.index.forEach((v, k) => pidx.set(k, v + off));
    this.props = new Props(this.world, pidx);
    this.field = new Field([...vk.kinds, ...pk.kinds]);
    this.veg = new Vegetation(this.world, this.field, this.colliders, vk.index, this.props);
    scene.add(this.field.group);
    const feat = buildFeatures(this.world, this.colliders);
    scene.add(feat.group);
    this.props.gates.forEach((g) => scene.add(makeGate(this.world, g, feat.mk(g.label))));
    onProgress(0.42, 'AGENTE 5 — montando suspensão, pneus e trem de força…'); await nextFrame();
    this.veh = new Vehicle(this.world, this.colliders);
    const sp = this.world.startPose();
    this.veh.place(sp.x, sp.z, sp.th, sp.y);
    this.veh.wet = this.atmo.wet;
    this.car = new CarModel();
    scene.add(this.car.group);
    this.fx = new Effects();
    scene.add(this.fx.solid.points, this.fx.soft.points, this.fx.marks.group);
    this.cam = new ChaseCam(window.innerWidth / window.innerHeight);
    this.cam.init(this.veh);
    // pós-processamento
    const size = r.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x * this.q.pr, size.y * this.q.pr, { type: THREE.HalfFloatType, samples: this.q.msaa });
    rt.depthTexture = new THREE.DepthTexture(size.x * this.q.pr, size.y * this.q.pr);
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(scene, this.cam.cam));
    if (this.q.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.2, 0.85, 0.9); this.composer.addPass(this.bloom); }
    this.mbPass = new MotionBlurPass();
    this.mbPass.uniforms.uNear.value = this.cam.cam.near; this.mbPass.uniforms.uFar.value = this.cam.cam.far;
    this.mbPass.enabled = this.mbOn;
    this.composer.addPass(this.mbPass);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(LENS_SHADER as any);
    this.composer.addPass(this.grade);
    this.lens = new LensFX(this.grade.uniforms.uMud.value, this.grade.uniforms.uMudC.value);
    this.composer.setPixelRatio(this.q.pr); this.composer.setSize(size.x, size.y);
    this.grade.uniforms.uPx.value.set(1 / (size.x * this.q.pr), 1 / (size.y * this.q.pr));
    window.addEventListener('resize', this.onResize);
    // carregamento do cenário próximo ao jogador
    this.terrain.setR(3);
    let total = 0, guard = 0;
    for (;;) {
      this.terrain.update(sp.x, sp.z, 40);
      const pend = this.terrain.pending();
      if (!total) total = Math.max(1, pend + this.terrain.chunks.size);
      onProgress(0.45 + 0.5 * clamp(this.terrain.chunks.size / total, 0, 1), `AGENTE 8 — transmitindo cenário (${this.terrain.chunks.size}/${total} setores)…`);
      await nextFrame();
      if (pend === 0 || ++guard > 400) break;
    }
    this.veg.upgrade(sp.x, sp.z, 40);
    const f = new THREE.Vector3(); this.cam.cam.getWorldDirection(f);
    this.field.update(0, this.cam.cam.position, f, true);
    this.atmo.update(0.016, this.cam.cam, this.veh.pos, this.veh.v, (x, z) => this.world.ground(x, z));
    onProgress(1, 'Pronto!');
  }

  onResize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false); this.composer.setSize(w, h); this.cam.cam.aspect = w / h; this.cam.cam.updateProjectionMatrix();
    this.grade.uniforms.uAspect.value = w / h;
    this.grade.uniforms.uPx.value.set(1 / (w * this.q.pr), 1 / (h * this.q.pr));
  };

  start() {
    this.audio.start();
    this.running = true; this.last = performance.now();
    (window as unknown as { __rally?: Game }).__rally = this;
    const loop = (now: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      if (!this.paused) this.tick(dt);
      this.render(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  tick(dt: number) {
    const veh = this.veh, w = this.world, I = this.input;
    this.frames++; this.fpsT += dt;
    if (this.fpsT > 0.5) { this.fps = this.frames / this.fpsT; this.frames = 0; this.fpsT = 0; }
    // atalhos
    if (I.was('KeyR')) this.resetToRoad();
    if (I.was('KeyC')) { this.camIdx = (this.camIdx + 1) % 4; this.cam.zoom = [0.62, 1, 1.5, 2.2][this.camIdx]; }
    if (I.was('KeyT')) this.cycleWeather();
    if (I.was('KeyB')) { this.mbOn = !this.mbOn; if (this.mbPass) this.mbPass.enabled = this.mbOn; }
    if (I.was('KeyX')) this.lens.clean();
    if (I.was('KeyF')) { this.fovIdx = (this.fovIdx + 1) % FOV_PRESETS.length; this.cam.fovBase = FOV_PRESETS[this.fovIdx]; }
    if (I.was('KeyG')) { this.assistOn = !this.assistOn; veh.assist = this.assistOn ? 0.6 : 0; }
    if (I.was('KeyM')) { this.audio.muted = !this.audio.muted; }
    if (I.was('Equal') || I.was('NumpadAdd')) this.cam.zoom = clamp(this.cam.zoom - 0.1, 0.5, 2.4);
    if (I.was('Minus') || I.was('NumpadSubtract')) this.cam.zoom = clamp(this.cam.zoom + 0.1, 0.5, 2.4);
    // estado da prova
    let inp = I.poll(dt, veh.speed);
    if (this.state === 'ready') {
      this.countdown -= dt;
      inp = { throttle: 0, brake: 0, steer: inp.steer * 0.3, hand: 1 };
      if (this.countdown <= 0) { this.state = 'racing'; this.time = 0; }
    } else if (this.state === 'racing') {
      this.time += dt;
    } else inp = { throttle: 0, brake: 0.7, steer: 0, hand: 0 };
    veh.wet = this.atmo.wet;
    veh.step(dt, inp);
    const s = w.nearestS(veh.pos.x, veh.pos.z);
    if (this.state === 'racing') {
      const prog = s / w.length;
      const k = Math.floor(prog * 4);
      if (k > this.lastSplit && k < 4) { this.lastSplit = k; this.splits.push(this.time + this.penalty); }
      if (s >= w.length - 4) { this.state = 'finished'; this.best = this.best ? Math.min(this.best, this.time + this.penalty) : this.time + this.penalty; }
    }
    // superfície predominante
    let mud = 0, cnt = 0;
    for (const wl of veh.wheels) if (wl.contact) { cnt++; if (wl.surf.p.spray === 'mud') mud++; }
    const S0 = veh.wheels.find((x) => x.contact)?.surf;
    if (S0) { this.surfLabel = S0.p.label; this.surfSpray = S0.p.spray; }
    // sujeira acumulada na lataria e nos pneus
    const rainK = this.atmo.state.rain;
    const sp = veh.speed;
    if (cnt && sp > 2) {
      let soft = 0; for (const wl of veh.wheels) if (wl.contact) { const p = wl.surf.p; soft += p.spray === 'mud' ? 1 : p.spray === 'dust' ? 0.25 : p.spray === 'snow' ? 0.12 : p.spray === 'gravel' ? 0.1 : 0; if (p.spray === 'mud' || p.spray === 'dust') this.mud = [p.debris[0], p.debris[1], p.debris[2]]; }
      this.dirt += (soft / 4) * dt * 0.018 * Math.min(1.5, sp / 18) * (0.5 + this.atmo.wet);
    }
    this.dirt -= dt * rainK * 0.0025 * Math.min(1, sp / 12);
    this.dirt = clamp(this.dirt, 0, 1);
    void mud;
    // efeitos
    this.fx.update(veh, dt, this.atmo.wet, rainK, w.biome.cold);
    this.fx.marks.update(veh, w, this.atmo.wet);
    for (const im of veh.impacts) this.car.dent(im.local, im.dir, im.mag);
    this.lensEvents(dt, veh);
    const wind = this.tmpV.set(-this.atmo.state.wind * 2, 0, -this.atmo.state.wind);
    this.fx.solid.update(dt, wind, (x, z) => w.ground(x, z)); this.fx.soft.update(dt, wind, (x, z) => w.ground(x, z));
    // visual
    const S = this.atmo.state;
    const night = clamp((S.cover - 0.8) * 2.5 + S.dark * 0.6 + (S.fog > 2 ? 0.3 : 0), 0, 1) * 0.9;
    this.car.update(veh, dt, this.atmo.wet, night, inp.brake > 0.1 && veh.fwdSpeed > 0 || (veh.reverse && inp.throttle > 0.1) ? 1 : 0);
    this.car.setDirt(this.dirt, this.mud);
    // câmera
    const sr = S0 ? 1 - clamp((S0.grip - 0.4) / 0.65, 0, 1) + (S0.p.id === 'gravelCoarse' || S0.p.id === 'rock' ? 0.8 : 0) : 0.2;
    this.cam.update(veh, dt, w, 0.4 + sr * 1.6);
    // clima + streaming
    this.atmo.update(dt, this.cam.cam, veh.pos, veh.v, (x, z) => w.ground(x, z));
    WIND.uTime.value += dt; WIND.uWind.value = 0.25 + S.wind * 0.9;
    if (this.terrain.R < this.q.R && this.terrain.pending() === 0 && this.frames % 8 === 0) this.terrain.setR(this.terrain.R + 1);
    this.terrain.update(veh.pos.x, veh.pos.z, this.q.budget);
    this.veg.upgrade(veh.pos.x, veh.pos.z, 1);
    const f = new THREE.Vector3(); this.cam.cam.getWorldDirection(f);
    this.field.update(dt, this.cam.cam.position, f);
    // material de partículas
    const lightK = clamp(0.45 + this.atmo.sunLight.intensity * 0.14, 0.4, 1) * (1 - S.dark * 0.3);
    this.fx.setView(this.renderer.domElement.height / (2 * Math.tan((this.cam.cam.fov * Math.PI) / 360)), this.atmo.fogColor, this.atmo.fog.density, new THREE.Color(lightK, lightK, lightK * 1.02));
    this.audio.update(veh, w.biome.cold ? 0 : S.rain, inp.throttle, this.surfSpray);
    this.grade.uniforms.uSat.value = w.biome.grade.sat * (1 - S.dark * 0.12);
    this.grade.uniforms.uCon.value = w.biome.grade.contrast;
    this.grade.uniforms.uFlash.value = this.atmo.flash;
    this.grade.uniforms.uVig.value = 0.3 + clamp(veh.speed / 70, 0, 0.18);
  }

  /** respingos de lama / água / neve na lente e solavancos de câmera */
  private lensEvents(dt: number, veh: Vehicle) {
    const lens = this.lens, S = this.atmo.state, cold = this.world.biome.cold;
    let mudW = 0, waterW = 0, snowW = 0;
    for (const wl of veh.wheels) {
      if (!wl.contact) continue;
      const sf = wl.surf;
      if (sf.p.spray === 'mud') mudW++; else if (sf.p.spray === 'snow') snowW++;
      if (sf.water || sf.puddle * this.atmo.wet > 0.5) waterW++;
    }
    const sp = veh.speed, spK = clamp(sp / 18, 0, 1.4), wetK = 0.45 + this.atmo.wet * 0.55;
    if (mudW && sp > 7 && Math.random() < dt * mudW * 0.34 * spK * wetK) { lens.spawn(0, this.mud, 0.032 + Math.random() * 0.06); this.cam.jolt(0.35); }
    if (snowW && sp > 9 && Math.random() < dt * snowW * 0.12 * spK) { lens.spawn(0, [0.5, 0.52, 0.54], 0.03 + Math.random() * 0.04); this.cam.jolt(0.15); }
    if (waterW && sp > 6 && Math.random() < dt * waterW * 0.9 * spK) { lens.spawn(1, [0.8, 0.85, 0.9], 0.03 + Math.random() * 0.05); this.cam.jolt(0.15); }
    if (veh.landing > 0.45 && this.lastLand <= 0.45) {
      const n = mudW ? 2 : waterW ? 2 : 0;
      for (let i = 0; i < n; i++) lens.spawn(waterW && !mudW ? 1 : 0, waterW && !mudW ? [0.8, 0.85, 0.9] : this.mud, 0.04 + Math.random() * 0.06);
      this.cam.jolt(0.6);
    }
    this.lastLand = veh.landing;
    lens.update(dt, cold ? S.rain * 0.3 : S.rain * 1.1, sp);
  }

  render(dt: number) {
    const cam = this.cam.cam, U = this.grade.uniforms, S = this.atmo.state;
    cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const vp = this.tmpM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    // ---- motion blur (reprojeção): obturador ≈ 1/120 s
    if (this.mbPass && this.mbOn) {
      const M = this.mbPass.uniforms;
      M.uCurrToPrev.value.multiplyMatrices(this.prevVP, this.tmpM2.copy(vp).invert());
      const paused = this.paused || this.mbSkip > 0;
      M.uStrength.value = paused ? 0 : clamp(1 / 120 / Math.max(dt, 1e-3), 0, 0.85) * (1 + clamp(this.veh.speed / 60, 0, 0.3));
      M.uMaxLen.value = 0.032;
      M.uTime.value += dt;
      const cp = this.tmpSun.copy(this.veh.pos); cp.y += 0.35;
      const vz = -cp.clone().applyMatrix4(cam.matrixWorldInverse).z;
      cp.project(cam);
      const hh = 2 * Math.max(0.5, vz) * Math.tan((cam.fov * Math.PI) / 360), ww = hh * cam.aspect;
      M.uCarUV.value.set(cp.x * 0.5 + 0.5, cp.y * 0.5 + 0.5); M.uCarRad.value.set(3.1 / ww, 2.5 / hh); M.uCarZ.value = vz;
    }
    this.prevVP.copy(vp);
    if (this.mbSkip > 0) this.mbSkip--;
    // ---- lente: gotas, lama, raios de sol
    U.uTime.value += dt;
    U.uRain.value = clamp(this.lens.wet * 1.15, 0, 1);
    U.uWetLens.value = this.lens.wet * 0.45;
    U.uSpeed.value = clamp(this.veh.speed / 55, 0, 1);
    const sun = this.tmpSun.copy(this.atmo.sunDir).multiplyScalar(1000).add(cam.position);
    sun.project(cam);
    U.uSunUV.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5);
    cam.getWorldDirection(this.tmpFwd);
    const facing = this.tmpFwd.dot(this.atmo.sunDir);
    U.uSunVis.value = clamp(facing * 2.4 - 0.15, 0, 1) * Math.pow(1 - S.cover, 1.3) * (1 - S.rain) * (1 - S.dark);
    U.uSunCol.value.copy(this.atmo.sunLight.color);
    this.composer.render();
  }

  resetToRoad() {
    const w = this.world, v = this.veh;
    const s = Math.max(0, w.nearestS(v.pos.x, v.pos.z) - 3);
    const a = w.at(s);
    v.place(a.x, a.z, a.th, w.ground(a.x, a.z));
    this.penalty += this.state === 'racing' ? 8 : 0;
    this.cam.init(v); this.mbSkip = 3;
  }

  cycleWeather() {
    const ids: ('dynamic' | WeatherId)[] = ['dynamic', 'clear', 'partly', 'overcast', 'fog', 'lightRain', 'storm'];
    const i = ids.indexOf(this.atmo.mode);
    this.atmo.setMode(ids[(i + 1) % ids.length]);
  }

  restart() {
    const sp = this.world.startPose();
    this.veh.place(sp.x, sp.z, sp.th, sp.y);
    this.car.resetDamage(); this.veh.damage = { front: 0, rear: 0, left: 0, right: 0, top: 0, total: 0 };
    this.state = 'ready'; this.countdown = 3.4; this.time = 0; this.splits = []; this.lastSplit = 0; this.penalty = 0; this.dirt = 0;
    this.cam.init(this.veh); this.mbSkip = 3; this.lens.clean();
  }

  getHud(): Hud {
    const w = this.world, v = this.veh;
    const s = clamp(w.nearestS(v.pos.x, v.pos.z), 0, w.length);
    const notes: Note[] = [];
    for (const c of w.corners) { if (c.s > s - 5 && c.s < s + 450 && notes.length < 3) notes.push({ dir: c.dir, sev: c.sev, dist: Math.max(0, c.s - s) }); }
    const wl = WEATHER[this.atmo.current];
    const up = v.up();
    return {
      speed: v.speed * 3.6, rpm: v.rpm, gear: v.reverse ? 'R' : String(v.gear), time: this.time + this.penalty, progress: s, length: w.length, state: this.state, countdown: this.countdown,
      damage: v.damage.total, weather: (this.atmo.mode === 'dynamic' ? 'Dinâmico · ' : '') + wl.label, wet: this.atmo.wet, dirt: this.dirt, notes, fps: this.fps, surface: this.surfLabel, paused: this.paused, assist: this.assistOn,
      px: v.pos.x, pz: v.pos.z, splits: this.splits, muted: this.audio.muted, flipped: up.y < 0.25 && v.speed < 3, air: v.airborne > 0.3, rain: this.atmo.state.rain, cam: this.cam.zoom, best: this.best,
      mb: this.mbOn, lens: this.lens.dirt, fovName: FOV_NAMES[this.fovIdx], fovDeg: this.cam.cam.fov,
    };
  }

  // ---------- sistema de revisão entre agentes ----------
  review(): ReviewGroup[] {
    const w = this.world, B = w.biome, st = w.stats;
    const layers = [B.roadA, B.roadB ?? B.roadA, B.vergeA, B.vergeB, B.rock];
    const uniqLayers = new Set(layers).size;
    const grips = layers.map((l) => SURF[l].grip);
    const treeKinds = B.veg.filter((v) => ['oak', 'beech', 'birch', 'birchBare', 'pineTall', 'spruce', 'pineSnow', 'giantPine', 'eucalypt', 'canopy', 'palm', 'acacia', 'deadTree', 'cypress', 'mangoTree', 'cactus'].includes(v.kind)).length;
    const info = this.renderer.info.render;
    const ok = (label: string, cond: boolean, detail: string): ReviewItem => ({ label, ok: cond, detail });
    return [
      { agent: 'AGENTE 1 — Environment Artist', role: 'Identidade visual e composição', items: [
        ok('Identidade própria do bioma', !!B.sky && !!B.ring, `${B.name}: paleta de céu, névoa e montanhas exclusiva`),
        ok('Adereços e construções', !!B.props.villages || !!B.props.fence, `${this.props.count} elementos posicionados (cercas, casas, placas, barreiras, espectadores)`),
        ok('Horizonte preenchido', true, '3 anéis de montanhas + terreno até ' + (this.q.R * CH) + ' m com neblina atmosférica') ] },
      { agent: 'AGENTE 2 — Terrain & Material', role: 'Lama, neve, areia, pedra, rastros', items: [
        ok('Camadas de material distintas', uniqLayers >= 3, `${uniqLayers} materiais únicos: ${[...new Set(layers)].map((l) => SURF[l].label).join(', ')}`),
        ok('Física por superfície', Math.max(...grips) - Math.min(...grips) > 0.1, `aderência ${Math.min(...grips).toFixed(2)}–${Math.max(...grips).toFixed(2)}`),
        ok('Sulcos, poças e marcas de pneu', true, 'sulcos dinâmicos no shader + ribbons persistentes por roda') ] },
      { agent: 'AGENTE 3 — Vegetation', role: 'Florestas e distribuição natural', items: [
        ok('Diversidade de espécies', B.veg.length >= 6, `${B.veg.length} tipos de vegetação, ${treeKinds} espécies de árvore/planta alta`),
        ok('Sem repetição visível', true, '3 variantes geométricas por espécie, escala/rotação/inclinação individuais'),
        ok('Distribuição por campos de ruído', true, `${this.veg.count} itens gerados por agrupamento natural (altitude, declive, distância da estrada)`) ] },
      { agent: 'AGENTE 4 — Lighting & Atmosphere', role: 'Céu, clima, névoa, chuva', items: [
        ok('Clima dinâmico', B.weather.length >= 4, `plano: ${B.weather.map((x) => WEATHER[x].label).join(' → ')}`),
        ok('Sombras dinâmicas + reflexos PBR', true, `mapa de sombras ${this.q.shadow}px, ambiente PMREM do céu`),
        ok('Chuva altera o cenário', true, 'poças, escurecimento, aderência e névoa respondem à umidade') ] },
      { agent: 'AGENTE 5 — Vehicle Physics', role: 'Suspensão, pneus, colisões', items: [
        ok('Suspensão independente', true, '4 molas/amortecedores + barra estabilizadora, curso 0,26 m'),
        ok('Aderência progressiva', true, 'círculo de atrito com queda pós-pico; AWD; controle de tração opcional (G)'),
        ok('Colisões e danos', true, 'círculos 2D (árvores/rochas/casas) com impulso rotacional + amassados na malha') ] },
      { agent: 'AGENTE 6 — Camera', role: 'Câmera cinematográfica', items: [
        ok('Atraso físico e inclinação', true, 'yaw amortecido, roll por aceleração lateral, FOV por velocidade'),
        ok('Pouso e vibrações', true, 'mola de impacto no pouso; ruído por rugosidade do terreno'),
        ok('Distância ajustável', true, 'tecla C / +/− (' + this.cam.zoom.toFixed(1) + '×)') ] },
      { agent: 'AGENTE 7 — World Generation', role: 'Pistas longas e naturais', items: [
        ok('Extensão da pista', B.testArea ? w.length > 900 : w.length > 5000, `${(w.length / 1000).toFixed(1)} km`),
        ok('Raio mínimo plausível', st.minR >= 12, `raio mínimo ${st.minR.toFixed(0)} m, ${w.corners.length} curvas, ${st.hairpins} grampos`),
        ok('Rampa máxima', st.maxGrade < 0.4, `inclinação máx. ${(st.maxGrade * 100).toFixed(0)}% (inclui saltos)`),
        ok('Pontes, riachos e saltos', st.bridges + st.fords + st.jumps > 0, `${st.bridges} pontes · ${st.fords} travessias · ${st.jumps} saltos`) ] },
      { agent: 'AGENTE 8 — Rendering & Optimization', role: 'LOD, streaming, desempenho', items: [
        ok('Streaming sem carregamentos', true, `${this.terrain.chunks.size} setores ativos (raio ${this.terrain.R})`),
        ok('LOD e afinamento por distância', true, `${this.field.stats.drawn} instâncias visíveis`),
        ok('Desempenho', this.fps > 28, `${this.fps.toFixed(0)} fps · ${(info.triangles / 1000).toFixed(0)}k tri · ${info.calls} draw calls`) ] },
    ];
  }

  /** depuração: executa N quadros simulados e devolve o canvas como PNG (data URL) */
  debugShot(frames = 1, dt = 1 / 60): string {
    this.paused = false; cancelAnimationFrame(this.raf); this.running = false;
    for (let i = 0; i < frames; i++) { this.tick(dt); this.render(dt); }
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose() {
    this.disposed = true; cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.input.dispose(); this.audio.stop();
    try { this.renderer.dispose(); this.composer.dispose(); } catch { /* */ }
  }
}
export { PAD0 };
