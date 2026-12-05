// AGENTE 6 (Camera Specialist) + entrada + áudio
import * as THREE from 'three';
import { Vehicle, Input } from './vehicle';
import { World } from './world';
import { clamp, Noise } from './util';

const V3 = THREE.Vector3;

export class InputState {
  keys = new Set<string>();
  steer = 0; throttle = 0; brake = 0; hand = 0;
  pressed: Record<string, boolean> = {};
  constructor() {
    window.addEventListener('keydown', this.kd); window.addEventListener('keyup', this.ku);
  }
  kd = (e: KeyboardEvent) => { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault(); if (!this.keys.has(e.code)) this.pressed[e.code] = true; this.keys.add(e.code); };
  ku = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  dispose() { window.removeEventListener('keydown', this.kd); window.removeEventListener('keyup', this.ku); }
  was(code: string) { const p = this.pressed[code]; this.pressed[code] = false; return !!p; }
  poll(dt: number, speed: number): Input {
    const k = this.keys;
    const L = k.has('KeyA') || k.has('ArrowLeft'), R = k.has('KeyD') || k.has('ArrowRight');
    let tgt = (R ? 1 : 0) - (L ? 1 : 0);
    let thr = k.has('KeyW') || k.has('ArrowUp') ? 1 : 0, brk = k.has('KeyS') || k.has('ArrowDown') ? 1 : 0, hand = k.has('Space') ? 1 : 0;
    const gp = navigator.getGamepads ? navigator.getGamepads()[0] : null;
    let analog = false;
    if (gp) {
      const ax = gp.axes[0] || 0;
      if (Math.abs(ax) > 0.08) { tgt = ax; analog = true; }
      const rt = gp.buttons[7]?.value || 0, lt = gp.buttons[6]?.value || 0;
      if (rt > 0.02) thr = rt; if (lt > 0.02) brk = lt;
      if (gp.buttons[0]?.pressed || gp.buttons[2]?.pressed) hand = 1;
    }
    // suavização de teclado dependente da velocidade
    const rate = analog ? 12 : tgt !== 0 && Math.sign(tgt) === Math.sign(this.steer) || this.steer === 0 ? 3.2 / (1 + speed / 22) + 0.8 : 6;
    const limit = analog ? 1 : 1 - clamp(speed / 90, 0, 0.35);
    const target = tgt * limit;
    const d = target - this.steer;
    this.steer += clamp(d, -rate * dt, rate * dt);
    if (tgt === 0) this.steer += clamp(-this.steer, -7 * dt, 7 * dt);
    this.throttle += (thr - this.throttle) * Math.min(1, dt * 10);
    this.brake += (brk - this.brake) * Math.min(1, dt * 12);
    this.hand = hand;
    return { throttle: this.throttle, brake: this.brake, steer: this.steer, hand: this.hand };
  }
}

export class ChaseCam {
  cam: THREE.PerspectiveCamera;
  yaw = 0; dist = 5.4; height = 1.8;
  rel = new V3(0, 2, -6);
  look = new V3();
  smoothY = 0;
  kick = 0; kickV = 0; lastLanding = 0;
  fov = 62; fovBase = 62; fovBoost = 0; shake = 0; roll = 0; pitchOff = 0;
  noise = new Noise(9);
  t = 0;
  zoom = 1;
  constructor(aspect: number) { this.cam = new THREE.PerspectiveCamera(62, aspect, 0.2, 5200); }
  /** impacto de lama/água na câmera: solavanco curto + tremor que decai */
  jolt(a: number) { this.kickV -= a * 2.2; this.shake = Math.min(0.07, this.shake + a * 0.045); this.fovBoost += a * 3; }
  init(veh: Vehicle) {
    const f = veh.forward();
    this.yaw = Math.atan2(f.x, f.z); this.smoothY = veh.pos.y;
    this.rel.set(-Math.sin(this.yaw) * this.dist, this.height, -Math.cos(this.yaw) * this.dist);
    this.cam.position.copy(veh.pos).add(this.rel);
    this.look.copy(veh.pos);
  }
  update(veh: Vehicle, dt: number, world: World, surfRough: number) {
    this.t += dt;
    const f = veh.forward();
    const carYaw = Math.atan2(f.x, f.z);
    const sp = Math.hypot(veh.v.x, veh.v.z);
    let tgtYaw = carYaw;
    if (sp > 4 && veh.fwdSpeed > 0) {
      const vy = Math.atan2(veh.v.x, veh.v.z);
      const diff = Math.atan2(Math.sin(vy - carYaw), Math.cos(vy - carYaw));
      tgtYaw = carYaw + clamp(diff, -0.6, 0.6) * 0.4 * clamp((sp - 4) / 8, 0, 1);
    } else if (veh.fwdSpeed < -2) tgtYaw = carYaw + Math.PI;
    const dy = Math.atan2(Math.sin(tgtYaw - this.yaw), Math.cos(tgtYaw - this.yaw));
    this.yaw += dy * (1 - Math.exp(-dt * 3.4)); // atraso físico suave
    // pouso: compressão da câmera
    if (veh.landing > this.lastLanding + 0.05) this.kickV -= veh.landing * 3.2;
    this.lastLanding = veh.landing;
    this.kickV += (-this.kick * 90 - this.kickV * 11) * dt; this.kick += this.kickV * dt;
    // altura estabilizada (não acompanha trepidação do chassi)
    this.smoothY += (veh.pos.y - this.smoothY) * (1 - Math.exp(-dt * (veh.airborne > 0.1 ? 4 : 9)));
    const carP = new V3(veh.pos.x, this.smoothY, veh.pos.z);
    const spd = veh.speed;
    const d = this.dist * this.zoom * (1 + clamp(spd / 120, 0, 0.12));
    const h = this.height * (0.75 + 0.25 * this.zoom) + this.kick * 0.6;
    const lat = clamp(-veh.acc.x * 0.012, -0.35, 0.35);
    const tgtRel = new V3(-Math.sin(this.yaw) * d + Math.cos(this.yaw) * lat, h, -Math.cos(this.yaw) * d - Math.sin(this.yaw) * lat);
    const kx = 1 - Math.exp(-dt * 16), ky = 1 - Math.exp(-dt * 8);
    this.rel.x += (tgtRel.x - this.rel.x) * kx; this.rel.z += (tgtRel.z - this.rel.z) * kx; this.rel.y += (tgtRel.y - this.rel.y) * ky;
    const pos = carP.clone().add(this.rel).addScaledVector(veh.v, 0.012);
    // vibração (pedras, buracos, terreno irregular, derrapagem)
    this.shake *= Math.exp(-dt * 4.5);
    const amp = clamp(veh.bump * 0.9 + spd * 0.0003 * surfRough + veh.scrape * 0.000012 + veh.crash * 0.25 + this.shake, 0, 0.1);
    const nx = this.noise.perlin(this.t * 22, 1.3), ny = this.noise.perlin(this.t * 25, 7.7), nz = this.noise.perlin(this.t * 19, 3.1);
    pos.x += nx * amp * 0.5; pos.y += ny * amp; pos.z += nz * amp * 0.5;
    const g = world.ground(pos.x, pos.z) + 0.55;
    if (pos.y < g) pos.y = g;
    this.cam.position.copy(pos);
    // olhar à frente do carro
    const dir = new V3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const tgtLook = carP.clone().addScaledVector(dir, 7).add(new V3(0, 1.0 - clamp(veh.acc.z * 0.01, -0.35, 0.35) + this.kick * 0.3, 0));
    this.look.lerp(tgtLook, 1 - Math.exp(-dt * 10));
    this.cam.up.set(0, 1, 0);
    const rollT = clamp(veh.acc.x * 0.0026, -0.035, 0.035) + clamp(veh.w.y * 0.01, -0.02, 0.02);
    this.roll += (rollT - this.roll) * (1 - Math.exp(-dt * 4));
    this.cam.lookAt(this.look);
    this.cam.rotateZ(this.roll + nx * amp * 0.12);
    // campo de visão
    // FOV cinematográfico: abre com a velocidade e com a aceleração, fecha levemente ao frear, abre no ar
    this.fovBoost *= Math.exp(-dt * 3);
    const accK = clamp(veh.acc.z * 0.075, -2.2, 3.4);
    const fovT = this.fovBase - 2 + clamp(spd * 0.115, 0, 15) + accK + (veh.airborne > 0.2 ? 1.8 : 0) + this.fovBoost;
    this.fov += (fovT - this.fov) * (1 - Math.exp(-dt * (accK > 0 ? 2.6 : 1.6)));
    if (Math.abs(this.cam.fov - this.fov) > 0.02) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
}

export class AudioSys {
  ctx: AudioContext | null = null;
  osc1?: OscillatorNode; osc2?: OscillatorNode; engGain?: GainNode; engFilt?: BiquadFilterNode;
  tire?: GainNode; wind?: GainNode; rain?: GainNode; gravel?: GainNode; lastCrash = 0;
  muted = false;
  master?: GainNode;
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    try {
      const ctx = new AudioContext(); this.ctx = ctx;
      const master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); this.master = master;
      const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; const o2 = ctx.createOscillator(); o2.type = 'square';
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
      const g = ctx.createGain(); g.gain.value = 0;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(master); o1.start(); o2.start();
      this.osc1 = o1; this.osc2 = o2; this.engGain = g; this.engFilt = f;
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const mk = (freq: number, q: number, type: BiquadFilterType) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const bf = ctx.createBiquadFilter(); bf.type = type; bf.frequency.value = freq; bf.Q.value = q; const gg = ctx.createGain(); gg.gain.value = 0; s.connect(bf); bf.connect(gg); gg.connect(master); s.start(); return gg; };
      this.tire = mk(900, 0.8, 'bandpass'); this.wind = mk(400, 0.5, 'lowpass'); this.rain = mk(5000, 0.4, 'highpass'); this.gravel = mk(2200, 1.2, 'bandpass');
    } catch { /* sem áudio */ }
  }
  update(veh: Vehicle, rain: number, thr: number, surf: string) {
    const c = this.ctx; if (!c || !this.osc1) return;
    this.master!.gain.value = this.muted ? 0 : 0.5;
    const t = c.currentTime;
    const f = 24 + veh.rpm * 0.034;
    this.osc1.frequency.setTargetAtTime(f, t, 0.04); this.osc2!.frequency.setTargetAtTime(f * 0.5, t, 0.04);
    this.engFilt!.frequency.setTargetAtTime(380 + veh.rpm * 0.2 + thr * 700, t, 0.06);
    this.engGain!.gain.setTargetAtTime(0.1 + thr * 0.1, t, 0.05);
    let slip = 0, contact = 0; for (const w of veh.wheels) { if (w.contact) { contact++; slip += Math.min(w.slip, 3); } }
    slip = contact ? slip / contact : 0;
    const sp = Math.hypot(veh.v.x, veh.v.z);
    this.tire!.gain.setTargetAtTime(clamp(slip * 0.05, 0, 0.16) * (sp > 3 ? 1 : 0), t, 0.08);
    const loose = surf === 'gravel' || surf === 'dust' || surf === 'mud' || surf === 'snow';
    this.gravel!.gain.setTargetAtTime(loose ? clamp(sp * 0.004 + slip * 0.02, 0, 0.14) : 0, t, 0.1);
    this.wind!.gain.setTargetAtTime(clamp(sp * sp * 0.00005, 0, 0.14), t, 0.1);
    this.rain!.gain.setTargetAtTime(rain * 0.07, t, 0.5);
    if (veh.crash > 0.1 && t - this.lastCrash > 0.2) {
      this.lastCrash = t;
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 70; const g = c.createGain(); g.gain.value = 0.3 * Math.min(1, veh.crash * 2);
      o.frequency.exponentialRampToValueAtTime(30, t + 0.3); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g); g.connect(this.master!); o.start(); o.stop(t + 0.4);
    }
  }
  stop() { this.ctx?.close(); this.ctx = null; }
}
