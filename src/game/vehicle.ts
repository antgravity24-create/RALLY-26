// AGENTE 5 (Vehicle Physics Engineer): corpo rígido 6-DOF, suspensão independente, pneus com círculo de atrito, trem de força AWD
import * as THREE from 'three';
import { World, SurfInfo } from './world';
import { SURF } from './biomes';
import { Colliders, Collider } from './field';
import { clamp, lerp, smoothstep } from './util';

const V3 = THREE.Vector3;
const G = 9.81;

export interface Input { throttle: number; brake: number; steer: number; hand: number }
export interface WheelState {
  local: THREE.Vector3; front: boolean; L: number; omega: number; spin: number; contact: boolean; N: number; slip: number; kappa: number;
  pc: THREE.Vector3; center: THREE.Vector3; surf: SurfInfo; steerAngle: number; vf: number; vl: number; comp: number;
}
export interface Impact { local: THREE.Vector3; dir: THREE.Vector3; mag: number }

const mkSurf = (): SurfInfo => ({ p: SURF.dirt, grip: 1, rr: 0.03, sink: 0, marks: 0, wetSens: 0, onRoad: true, bridge: false, water: false, rut: 0, puddle: 0 });

const TORQUE: [number, number][] = [[0, 0.4], [1000, 0.55], [2000, 0.78], [3500, 0.95], [4800, 1], [6000, 0.97], [7000, 0.86], [7600, 0.6]];
const torqueCurve = (rpm: number) => {
  if (rpm <= 0) return 0.4;
  for (let i = 1; i < TORQUE.length; i++) if (rpm < TORQUE[i][0]) { const a = TORQUE[i - 1], b = TORQUE[i]; return lerp(a[1], b[1], (rpm - a[0]) / (b[0] - a[0])); }
  return 0.5;
};

export class Vehicle {
  pos = new V3(); q = new THREE.Quaternion(); v = new V3(); w = new V3();
  mass = 1250;
  I = new V3(1900, 2100, 720); // pitch(x) yaw(y) roll(z)
  R = 0.33; Lmax = 0.46; Lmin = 0.2;
  k = 31000; cBump = 3100; cReb = 4900; arb = 14000;
  Iw = 3.0;
  wheels: WheelState[] = [];
  steer = 0;
  rpm = 1000; gear = 1; reverse = false; shiftT = 0;
  ratios = [0, 3.45, 2.45, 1.85, 1.45, 1.15, 0.92];
  final = 4.1; peakT = 400;
  airborne = 0; lastAirVy = 0;
  landing = 0;
  wet = 0;
  assist = 0.6; abs = true;
  speed = 0; fwdSpeed = 0;
  acc = new V3(); // aceleração no referencial do carro (x esq, y cima, z frente)
  damage = { front: 0, rear: 0, left: 0, right: 0, top: 0, total: 0 };
  impacts: Impact[] = [];
  crash = 0; scrape = 0; inWater = 0; bump = 0;
  private tmp = { n: { x: 0, y: 1, z: 0 } };
  private cols: Collider[] = [];
  private pts: THREE.Vector3[];
  private frame = 0;
  drive = { throttle: 0 };

  constructor(public world: World, public colliders: Colliders) {
    const xs = 0.8;
    const defs: [number, number, boolean][] = [[xs, 1.3, true], [-xs, 1.3, true], [xs, -1.28, false], [-xs, -1.28, false]];
    for (const [x, z, f] of defs)
      this.wheels.push({ local: new V3(x, 0.06, z), front: f, L: 0.36, omega: 0, spin: 0, contact: false, N: 0, slip: 0, kappa: 0, pc: new V3(), center: new V3(), surf: mkSurf(), steerAngle: 0, vf: 0, vl: 0, comp: 0 });
    this.pts = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { this.pts.push(new V3(sx * 0.9, -0.4, sz * 2.05)); this.pts.push(new V3(sx * 0.88, 0.76, sz * 1.0)); }
    this.pts.push(new V3(0, -0.4, 0.6), new V3(0, -0.4, -0.6));
  }

  place(x: number, z: number, th: number, y?: number) {
    const g = y ?? this.world.ground(x, z);
    this.pos.set(x, g + 0.75, z);
    this.q.setFromAxisAngle(new V3(0, 1, 0), th);
    this.v.set(0, 0, 0); this.w.set(0, 0, 0);
    this.steer = 0; this.rpm = 1000; this.gear = 1;
    for (const wl of this.wheels) { wl.omega = 0; wl.L = 0.36; }
  }

  private invI(vec: THREE.Vector3, out: THREE.Vector3) {
    const qi = this.q.clone().invert();
    out.copy(vec).applyQuaternion(qi);
    out.x /= this.I.x; out.y /= this.I.y; out.z /= this.I.z;
    return out.applyQuaternion(this.q);
  }

  forward() { return new V3(0, 0, 1).applyQuaternion(this.q); }
  up() { return new V3(0, 1, 0).applyQuaternion(this.q); }

  step(dtFrame: number, inp: Input) {
    const SUB = 4, dt = dtFrame / SUB;
    this.impacts.length = 0; this.crash = 0; this.scrape = 0; this.inWater = 0;
    const fwd0 = this.forward();
    this.fwdSpeed = this.v.dot(fwd0); this.speed = Math.hypot(this.v.x, this.v.z);
    // direção e marcha ré
    if (inp.brake > 0.1 && this.fwdSpeed < 1.2 && inp.throttle < 0.05) this.reverse = true;
    if (inp.throttle > 0.1 && this.fwdSpeed > -1.5) this.reverse = false;
    const thr = this.reverse ? inp.brake : inp.throttle;
    const brk = this.reverse ? inp.throttle : inp.brake;
    // direção com sensibilidade à velocidade + contra-esterço assistido
    const left = new V3(1, 0, 0).applyQuaternion(this.q);
    const vLat = this.v.dot(left);
    const maxD = 0.6 / (1 + Math.pow(Math.abs(this.fwdSpeed) / 19, 2)) + 0.055;
    let target = -inp.steer * maxD;
    if (Math.abs(this.fwdSpeed) > 4 && !this.reverse) target += clamp(this.assist * 0.9 * Math.atan2(vLat, Math.max(3, Math.abs(this.fwdSpeed))), -0.22, 0.22);
    const rate = 3.2 * dtFrame;
    this.steer += clamp(target - this.steer, -rate, rate);
    // caixa automática
    this.shiftT = Math.max(0, this.shiftT - dtFrame);
    if (!this.reverse) {
      if (this.rpm > 6900 && this.gear < 6 && this.shiftT <= 0 && thr > 0.2) { this.gear++; this.shiftT = 0.2; }
      else if (this.rpm < 2500 && this.gear > 1 && this.shiftT <= 0) { this.gear--; this.shiftT = 0.12; }
    } else this.gear = 1;
    const ratio = (this.reverse ? -3.3 : this.ratios[this.gear]) * this.final;
    // rpm a partir das rodas
    let wAvg = 0; for (const wl of this.wheels) wAvg += wl.omega; wAvg /= 4;
    let vgAvg = 0; for (const wl of this.wheels) vgAvg += Math.abs(wl.vf); vgAvg /= 4;
    const rpmGround = (vgAvg / this.R) * Math.abs(ratio) * 9.5493;
    let rpmW = Math.abs(wAvg * ratio) * 9.5493;
    rpmW = Math.min(rpmW, rpmGround * 1.5 + 1800);
    const launch = thr > 0.05 && rpmW < 3000 ? lerp(3600, rpmW, rpmW / 3000) : rpmW;
    const targetRpm = Math.max(950, thr > 0.05 ? Math.max(launch, rpmW) : rpmW);
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dtFrame * 14);
    const dmgPower = 1 - this.damage.front * 0.25;
    let T = torqueCurve(this.rpm) * this.peakT * thr * dmgPower * (this.rpm > 7500 ? 0 : 1);
    if (thr < 0.05) T = -0.1 * this.peakT * (this.rpm / 7000) * (this.reverse ? 0 : 1);
    if (this.shiftT > 0.02) T *= 0.1;
    const Tw = T * ratio * 0.9; // torque total nas rodas
    const sign = this.reverse ? -1 : 1;
    void sign;
    const fAxle = 0.4, rAxle = 0.6;
    const bias = 60;
    const drive = [0, 0, 0, 0];
    {
      const Tf = Tw * fAxle, Tr = Tw * rAxle;
      const w = this.wheels;
      drive[0] = Tf / 2 + clamp((w[1].omega - w[0].omega) * bias, -Math.abs(Tf) * 0.4, Math.abs(Tf) * 0.4);
      drive[1] = Tf - drive[0];
      drive[2] = Tr / 2 + clamp((w[3].omega - w[2].omega) * bias, -Math.abs(Tr) * 0.4, Math.abs(Tr) * 0.4);
      drive[3] = Tr - drive[2];
    }
    this.frame++;
    const wasAir = this.airborne;
    let anyContact = false;
    const accSum = new V3();
    const Lprev = this.wheels.map((w) => w.L);

    for (let sub = 0; sub < SUB; sub++) {
      const q = this.q;
      const up = new V3(0, 1, 0).applyQuaternion(q);
      const F = new V3(0, -G * this.mass, 0);
      const Tq = new V3();
      const vel = this.v;
      // 1) geometria da suspensão
      const nS: THREE.Vector3[] = [], tS: number[] = [], pcS: THREE.Vector3[] = [], mountS: THREE.Vector3[] = [], contactS: boolean[] = [];
      for (let i = 0; i < 4; i++) {
        const wl = this.wheels[i];
        const mount = wl.local.clone().applyQuaternion(q).add(this.pos);
        mountS.push(mount);
        let gy = this.world.ground(mount.x, mount.z);
        const n = this.tmp.n; this.world.normal(mount.x, mount.z, n, 0.45);
        const nv = new V3(n.x, n.y, n.z);
        if (sub === 0) this.world.surfaceAt(mount.x, mount.z, nv.y, wl.surf);
        gy -= wl.surf.sink * (0.4 + 0.6 * clamp(wl.N / 3000, 0, 1.2));
        const P = new V3(mount.x, gy, mount.z);
        const dd = up.dot(nv);
        let t = 1e9, contact = false;
        if (dd > 0.25) { t = P.clone().sub(mount).dot(nv) / -dd; contact = t - this.R < this.Lmax; }
        nS.push(nv); tS.push(t); contactS.push(contact);
        pcS.push(mount.clone().addScaledVector(up, -t));
      }
      // 2) forças verticais (mola, amortecedor, barra estabilizadora)
      const Ls = tS.map((t, i) => (contactS[i] ? Math.max(t - this.R, this.Lmin - 0.08) : this.Lmax));
      for (let i = 0; i < 4; i++) {
        const wl = this.wheels[i];
        const L = Ls[i];
        wl.contact = contactS[i];
        wl.comp = this.Lmax - L;
        if (!wl.contact) { wl.N = 0; wl.slip = 0; wl.L += (this.Lmax - wl.L) * Math.min(1, dt * 12); continue; }
        anyContact = true;
        const n = nS[i];
        const mount = mountS[i];
        const rp = mount.clone().sub(this.pos);
        const vp = vel.clone().add(new V3().crossVectors(this.w, rp));
        const compVel = -vp.dot(n);
        const other = Ls[i ^ 1];
        let N = this.k * (this.Lmax - L) + (compVel > 0 ? this.cBump : this.cReb) * compVel + this.arb * (other - L) * (wl.contact && contactS[i ^ 1] ? 1 : 0);
        if (L < this.Lmin + 0.04) N += 220000 * (this.Lmin + 0.04 - L);
        N = clamp(N, 0, 60000);
        wl.N = N; wl.L = L;
        const pc = pcS[i];
        wl.pc.copy(pc);
        const Fn = n.clone().multiplyScalar(N);
        F.add(Fn);
        Tq.add(new V3().crossVectors(pc.clone().sub(this.pos), Fn));
      }
      // 3) forças dos pneus
      for (let i = 0; i < 4; i++) {
        const wl = this.wheels[i];
        const driven = true;
        // dinâmica da roda: tração e freio
        // controle de tração: corta torque quando a roda patina demais
        const tc = 1 - smoothstep(1.0, 2.2, wl.kappa / 0.2) * 0.95 * Math.min(1, this.assist * 1.5);
        let om = wl.omega + (driven ? (drive[i] > 0 ? drive[i] * tc : drive[i]) * dt / this.Iw : 0);
        let tb = 0;
        if (wl.front) tb = brk * 1750; else tb = brk * 1050 + inp.hand * 2600;
        if (this.abs && brk > 0.05 && !wl.front === false) tb *= 1 - smoothstep(0.16, 0.3, -wl.kappa) * 0.85;
        const dwb = (tb * dt) / this.Iw;
        if (Math.abs(om) <= dwb) om = 0; else om -= Math.sign(om) * dwb;
        if (!wl.contact) { wl.omega = om * (1 - 0.1 * dt); wl.spin += wl.omega * dt; wl.steerAngle = wl.front ? this.steer : 0; continue; }
        const n = nS[i], pc = pcS[i];
        wl.steerAngle = wl.front ? this.steer : 0;
        const dirL = new V3(Math.sin(wl.steerAngle), 0, Math.cos(wl.steerAngle)).applyQuaternion(q);
        const f = dirL.sub(n.clone().multiplyScalar(dirL.dot(n))).normalize();
        const l = new V3().crossVectors(n, f);
        const rp = pc.clone().sub(this.pos);
        const vc = vel.clone().add(new V3().crossVectors(this.w, rp));
        const vf = vc.dot(f), vl = vc.dot(l);
        wl.vf = vf; wl.vl = vl;
        const S = wl.surf;
        const hard = clamp((S.grip - 0.4) / 0.65, 0, 1);
        let grip = S.grip * (1 - S.wetSens * this.wet * 0.38);
        if (S.puddle > 0.25) grip *= 1 - 0.28 * S.puddle * this.wet;
        if (S.water) grip *= 0.9;
        const N = wl.N;
        const mu = grip * clamp(1.12 - 0.00005 * (N - 3000), 0.8, 1.15);
        const Fmax = mu * N;
        const kPk = 0.1 + 0.11 * (1 - hard), aPk = 0.13 + 0.12 * (1 - hard);
        const kappa = (om * this.R - vf) / Math.max(Math.abs(vf), 1.0);
        const sA = vl / Math.max(Math.abs(vf), 1.6);
        const sx = kappa / kPk, sy = sA / aPk;
        const s = Math.hypot(sx, sy);
        let Fx = 0, Fl = 0;
        if (s > 1e-5) {
          const fr = Math.sin(1.6 * Math.atan(1.5 * s));
          Fx = Fmax * fr * (sx / s); Fl = -Fmax * fr * (sy / s);
        }
        wl.kappa = kappa;
        wl.slip = clamp(s, 0, 4);
        // limitar para não inverter a velocidade em um passo
        const mEff = this.mass / 4;
        const lim = (mEff * Math.abs(vl)) / dt;
        Fl = clamp(Fl, -lim, lim);
        // resistência ao rolamento / lama / areia
        const rr = S.rr * (1 + 0.8 * S.puddle * this.wet) * N * Math.tanh(vf / 0.6);
        Fx -= rr;
        // roda: reação do solo
        const dOm = (-Fx * this.R * dt) / this.Iw;
        let om2 = om + dOm;
        const og = vf / this.R;
        if ((om - og) * (om2 - og) < 0) { const frac = Math.abs(om - og) / Math.max(1e-6, Math.abs(dOm)); om2 = og; Fx *= clamp(frac, 0, 1); }
        wl.omega = om2; wl.spin += om2 * dt;
        const limX = (mEff * Math.abs(vf)) / dt + Math.abs(rr);
        Fx = clamp(Fx, -Math.max(limX, Fmax * 0.0), Math.max(limX, 0)) ;
        if (Fx > Fmax * 1.5) Fx = Fmax * 1.5;
        const Ft = f.multiplyScalar(Fx).addScaledVector(l, Fl);
        if (S.water) { const vh = new V3(vel.x, 0, vel.z); Ft.addScaledVector(vh, -(20 + 2 * vh.length())); this.inWater = 1; }
        F.add(Ft);
        Tq.add(new V3().crossVectors(rp, Ft));
        void Fx;
      }
      // 4) carroceria contra o solo (capotagem, fundo do carro)
      for (let i = 0; i < this.pts.length; i++) {
        const lp = this.pts[i];
        const p = lp.clone().applyQuaternion(q).add(this.pos);
        const gh = this.world.ground(p.x, p.z);
        if (p.y < gh) {
          const d = gh - p.y;
          const n = this.tmp.n; this.world.normal(p.x, p.z, n, 0.5);
          const nv = new V3(n.x, n.y, n.z);
          const rp = p.clone().sub(this.pos);
          const vp = vel.clone().add(new V3().crossVectors(this.w, rp));
          const vn = vp.dot(nv);
          let Fn = 60000 * d - 3500 * Math.min(vn, 0);
          Fn = clamp(Fn, 0, 90000);
          const vt = vp.clone().sub(nv.clone().multiplyScalar(vn));
          const Ff = vt.clone().multiplyScalar(-0.55 * Fn / (vt.length() + 0.6));
          const Ftot = nv.multiplyScalar(Fn).add(Ff);
          F.add(Ftot);
          Tq.add(new V3().crossVectors(rp, Ftot));
          this.scrape = Math.max(this.scrape, Fn * Math.min(1, vt.length() / 8));
          if (Fn > 14000 && vn < -1.5) { this.impacts.push({ local: lp.clone(), dir: new V3(0, -1, 0), mag: Fn / 30000 }); this.crash = Math.max(this.crash, Fn / 60000); }
        }
      }
      // 5) arrasto aerodinâmico
      const sp = vel.length();
      F.addScaledVector(vel, -0.5 * 1.2 * 0.78 * sp);
      Tq.addScaledVector(this.w, -90);
      accSum.add(F.clone().add(new V3(0, G * this.mass, 0)).multiplyScalar(1 / this.mass));
      // 6) integração
      vel.addScaledVector(F, dt / this.mass);
      this.pos.addScaledVector(vel, dt);
      const qi = q.clone().invert();
      const wl = this.w.clone().applyQuaternion(qi), Tl = Tq.clone().applyQuaternion(qi);
      const Iw = new V3(this.I.x * wl.x, this.I.y * wl.y, this.I.z * wl.z);
      const gyro = new V3().crossVectors(wl, Iw);
      wl.x += ((Tl.x - gyro.x) / this.I.x) * dt; wl.y += ((Tl.y - gyro.y) / this.I.y) * dt; wl.z += ((Tl.z - gyro.z) / this.I.z) * dt;
      this.w.copy(wl).applyQuaternion(q);
      const wq = new THREE.Quaternion(this.w.x * dt * 0.5, this.w.y * dt * 0.5, this.w.z * dt * 0.5, 0).multiply(q);
      q.set(q.x + wq.x, q.y + wq.y, q.z + wq.z, q.w + wq.w).normalize();
      // 7) colisões com árvores, pedras, casas, cercas
      this.collide(dt);
    }
    // vibração do terreno
    let vib = 0;
    this.wheels.forEach((w, i) => { vib += Math.abs(w.L - Lprev[i]); });
    this.bump += (vib / dtFrame * 0.05 - this.bump) * Math.min(1, dtFrame * 8);
    // aceleração no referencial do carro (suavizada)
    accSum.multiplyScalar(1 / SUB);
    const ql = this.q.clone().invert();
    const aL = accSum.applyQuaternion(ql);
    this.acc.lerp(aL, Math.min(1, dtFrame * 6));
    // contato/ar
    if (!anyContact) this.airborne += dtFrame; else {
      if (wasAir > 0.25) this.landing = clamp(-this.lastAirVy / 12, 0, 1.5);
      this.airborne = 0;
    }
    if (!anyContact) this.lastAirVy = this.v.y;
    this.landing = Math.max(0, this.landing - dtFrame * 2);
    const ang = this.w.length();
    if (ang > 25) this.w.multiplyScalar(25 / ang);
  }

  private collide(dt: number) {
    const q = this.q;
    const sample = this.pts.length;
    void sample;
    const probes = [[0.88, 0, 2.1], [-0.88, 0, 2.1], [0.88, 0, -2.1], [-0.88, 0, -2.1], [0.95, 0, 0], [-0.95, 0, 0], [0, 0, 2.2], [0, 0, -2.2], [0.9, 0, 1.1], [-0.9, 0, 1.1], [0.9, 0, -1.1], [-0.9, 0, -1.1]];
    this.colliders.near(this.pos.x, this.pos.z, this.cols);
    if (!this.cols.length) return;
    for (const pr of probes) {
      const lp = new V3(pr[0], pr[1], pr[2]);
      const p = lp.clone().applyQuaternion(q).add(this.pos);
      for (const c of this.cols) {
        if (p.y < c.y0 - 0.6 || p.y > c.y1) continue;
        const dx = p.x - c.x, dz = p.z - c.z;
        const rr = c.r + 0.08;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 0.001;
        const n = new V3(dx / d, 0, dz / d);
        const pen = rr - d;
        const rp = p.clone().sub(this.pos);
        const vp = this.v.clone().add(new V3().crossVectors(this.w, rp));
        const vn = vp.dot(n);
        this.pos.addScaledVector(n, pen * 0.6);
        if (vn < 0) {
          const rxn = new V3().crossVectors(rp, n);
          const tmp = new V3();
          this.invI(rxn, tmp);
          const denom = 1 / this.mass + rxn.dot(tmp);
          let j = (-(1 + 0.22) * vn) / denom;
          j = Math.min(j, this.mass * 18);
          const imp = n.clone().multiplyScalar(j);
          this.v.addScaledVector(imp, 1 / this.mass);
          this.invI(new V3().crossVectors(rp, imp), tmp);
          this.w.add(tmp);
          // atrito tangencial
          const vt = vp.clone().sub(n.clone().multiplyScalar(vn));
          const vtl = vt.length();
          if (vtl > 0.1) this.v.addScaledVector(vt, -Math.min(0.3 * j / this.mass / vtl, 1) * 1.0);
          const mag = j / (this.mass * 8);
          if (mag > 0.05) {
            const ql = q.clone().invert();
            this.impacts.push({ local: lp.clone(), dir: n.clone().applyQuaternion(ql).negate(), mag });
            this.crash = Math.max(this.crash, mag);
            this.addDamage(lp, mag);
          }
        }
      }
    }
    void dt;
  }

  private addDamage(lp: THREE.Vector3, mag: number) {
    const d = this.damage, m = Math.min(mag, 1) * 0.35;
    if (lp.z > 1.5) d.front += m; else if (lp.z < -1.5) d.rear += m;
    if (lp.x > 0.5) d.left += m * 0.8; else if (lp.x < -0.5) d.right += m * 0.8;
    d.front = Math.min(1, d.front); d.rear = Math.min(1, d.rear); d.left = Math.min(1, d.left); d.right = Math.min(1, d.right);
    d.total = Math.min(1, (d.front + d.rear + d.left + d.right) / 2.2);
  }
}
