// AGENTE 4 (Lighting & Atmosphere): céu, nuvens, neblina, chuva/neve, clima dinâmico, montanhas distantes, oceano
import * as THREE from 'three';
import { Biome, WEATHER, WeatherId } from './biomes';
import { clamp, lerp, smoothstep, mulberry32, Noise } from './util';
import { softTexture, beamTexture, waterNormal } from './foliage';
import { TerrainUniforms } from './terrain';
import { World } from './world';
import { FOGU } from './fog';
import { LEAFU } from './field';

const NOISE_GLSL = `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(7.1,3.7); a*=.5; } return s; }
`;

export interface WState { cover: number; rain: number; fog: number; dark: number; wind: number }

export class Atmosphere {
  scene: THREE.Scene;
  sunLight: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  fill: THREE.DirectionalLight;
  fog: THREE.FogExp2;
  state: WState;
  target: WState;
  wet: number;
  flash = 0;
  mode: 'dynamic' | WeatherId = 'dynamic';
  current: WeatherId;
  planIdx = 0;
  planTimer = 0;
  U: TerrainUniforms = { uTime: { value: 0 }, uWet: { value: 0 }, uPud: { value: 0 }, uRain: { value: 0 } };
  sunDir = new THREE.Vector3();
  fogColor = new THREE.Color();
  private skyMat: THREE.ShaderMaterial;
  private skyMesh: THREE.Mesh;
  private envScene = new THREE.Scene();
  private envMesh: THREE.Mesh;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private lastEnv = { cover: -9, dark: -9, t: -99 };
  private mountains: THREE.Mesh[] = [];
  private mtnMats: THREE.ShaderMaterial[] = [];
  private mtnR: number[] = [];
  ocean: THREE.Mesh | null = null;
  private oceanMat: THREE.MeshStandardMaterial | null = null;
  precip: THREE.LineSegments;
  snow: THREE.Points;
  private rainMat: THREE.ShaderMaterial;
  private snowMat: THREE.ShaderMaterial;
  private mist: THREE.Sprite[] = [];
  private mistMat: THREE.SpriteMaterial;
  private beams: THREE.Mesh[] = [];
  private beamMat: THREE.MeshBasicMaterial;
  private time = 0;
  private rng = mulberry32(5);
  private colors: Record<string, THREE.Color>;
  volcano?: THREE.Group;

  constructor(private renderer: THREE.WebGLRenderer, public biome: Biome, private world: World, initial: 'dynamic' | WeatherId, shadowSize: number) {
    this.scene = new THREE.Scene();
    const B = biome;
    this.colors = { zenith: new THREE.Color(B.sky.zenith), horizon: new THREE.Color(B.sky.horizon), sun: new THREE.Color(B.sky.sun), fog: new THREE.Color(B.sky.fog), over: new THREE.Color(B.sky.overcast) };
    const el = (B.sky.sunElev * Math.PI) / 180, az = (B.sky.sunAz * Math.PI) / 180;
    this.sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));

    this.mode = initial;
    this.planIdx = 0;
    this.current = initial === 'dynamic' ? B.weather[0] : initial;
    const w = WEATHER[this.current];
    this.state = { cover: w.cover, rain: w.rain, fog: w.fog, dark: w.dark, wind: w.wind };
    this.target = { ...this.state };
    this.wet = clamp(B.wetBase + (w.rain > 0 ? 0.55 : 0), 0, 1);

    this.fog = new THREE.FogExp2(0x999999, 0.005);
    this.scene.fog = this.fog;

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uSunDir: { value: this.sunDir }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: this.colors.sun }, uFogC: { value: this.fogColor }, uOver: { value: new THREE.Color() }, uCover: { value: 0 }, uDark: { value: 0 }, uTime: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w*0.9999; }',
      fragmentShader: `varying vec3 vDir; uniform vec3 uSunDir,uTop,uHor,uSun,uFogC,uOver; uniform float uCover,uDark,uTime;
${NOISE_GLSL}
void main(){
  vec3 d = normalize(vDir); float h = clamp(d.y,0.,1.);
  vec3 sky = mix(uHor, uTop, pow(h,0.42));
  float ov = smoothstep(0.25,0.95,uCover);
  vec3 ovc = mix(uOver, uOver*0.4, uDark) * (0.8+0.35*pow(h,0.5));
  sky = mix(sky, ovc, ov*0.9);
  float sd = max(dot(d,uSunDir),0.);
  float hz = pow(1.-h, 5.);
  vec3 col = sky + uSun*(pow(sd,1500.)*55. + pow(sd,120.)*1.1 + pow(sd,12.)*0.3 + pow(sd,3.)*0.07 + pow(sd,2.)*hz*0.22)*(1.-ov*0.95);
  col = mix(col, uFogC*1.08, hz*0.35*(1.-ov));
  if(d.y>0.){
    vec2 uv = d.xz/(d.y+0.12)*0.8 + vec2(uTime*0.006, uTime*0.002);
    float n = fbm(uv*1.4) , n2 = fbm(uv*3.7+3.);
    float thr = 1.02 - uCover*0.95;
    float c = smoothstep(thr, thr+0.26, n*0.8+n2*0.25);
    vec3 lit = mix(vec3(1.0,0.99,0.96), uOver*0.75, uDark);
    vec3 shade = mix(vec3(0.55,0.6,0.68), uOver*0.35, uDark);
    vec3 cc = mix(shade, lit, smoothstep(0.35,0.7,n2)) * (0.8 + 0.8*pow(sd,2.)*(1.-uDark));
    col = mix(col, cc, c*smoothstep(0.,0.16,d.y)*0.96);
  }
  col = mix(uFogC, col, smoothstep(-0.02, 0.22, d.y));
  gl_FragColor = vec4(col,1.);
}`,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), this.skyMat);
    this.skyMesh.frustumCulled = false; this.skyMesh.renderOrder = -10;
    this.scene.add(this.skyMesh);
    this.envMesh = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), this.skyMat);
    this.envScene.add(this.envMesh);
    this.pmrem = new THREE.PMREMGenerator(renderer);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 0.6);
    this.scene.add(this.hemi);
    this.sunLight = new THREE.DirectionalLight(0xffffff, 3);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    const sc = this.sunLight.shadow.camera;
    const sh = shadowSize >= 4096 ? 78 : shadowSize >= 2048 ? 68 : 56;
    sc.left = -sh; sc.right = sh; sc.top = sh; sc.bottom = -sh; sc.near = 1; sc.far = 340;
    this.sunLight.shadow.bias = -0.00035; this.sunLight.shadow.normalBias = 0.05;
    this.sunLight.shadow.radius = shadowSize >= 2048 ? 3.2 : 2.2; this.sunLight.shadow.blurSamples = 10;
    this.scene.add(this.sunLight, this.sunLight.target);
    // luz de preenchimento fria (céu) do lado oposto ao sol — suaviza sombras sem escurecê-las demais
    this.fill = new THREE.DirectionalLight(0x9fb6d8, 0.4);
    this.scene.add(this.fill, this.fill.target);

    this.buildMountains();
    if (B.ocean) {
      const nt = waterNormal().clone(); nt.needsUpdate = true; nt.repeat.set(500, 500);
      this.oceanMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.04, 0.12, 0.15), roughness: 0.1, metalness: 0.05, normalMap: nt, normalScale: new THREE.Vector2(0.5, 0.5), envMapIntensity: 1.4 });
      this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), this.oceanMat);
      this.ocean.position.y = 0; this.ocean.frustumCulled = false;
      this.scene.add(this.ocean);
    }

    // precipitação
    const N = 5500;
    const pos = new Float32Array(N * 6), end = new Float32Array(N * 2), rnd = new Float32Array(N * 2);
    const r = this.rng;
    for (let i = 0; i < N; i++) {
      const x = r() * 60, y = r() * 30, z = r() * 60, q = r();
      for (let k = 0; k < 2; k++) { pos[i * 6 + k * 3] = x; pos[i * 6 + k * 3 + 1] = y; pos[i * 6 + k * 3 + 2] = z; end[i * 2 + k] = k; rnd[i * 2 + k] = q; }
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('aEnd', new THREE.BufferAttribute(end, 1)); pg.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uI: { value: 0 }, uSlant: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() } },
      vertexShader: `attribute float aEnd; attribute float aRnd; uniform float uTime,uI; uniform vec3 uCam,uSlant; varying float vA;
void main(){ vec3 box = vec3(60.,30.,60.); float spd = 20.+aRnd*9.; vec3 p = position; p.y -= uTime*spd; p.xz += uSlant.xz*uTime;
 p = mod(p - uCam + box*0.5, box) - box*0.5 + uCam; p.y += 6.;
 vec3 v = vec3(uSlant.x, -spd, uSlant.z); p -= normalize(v)*aEnd*0.9;
 vec4 mv = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
 vA = (1.-aEnd*0.8) * step(aRnd, uI) * (0.28 + 0.2*aRnd) * smoothstep(80.,5.,length(mv.xyz)); }`,
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA); }',
    });
    this.precip = new THREE.LineSegments(pg, this.rainMat); this.precip.frustumCulled = false; this.precip.renderOrder = 20;
    this.scene.add(this.precip);
    const SN = 3500;
    const sp = new Float32Array(SN * 3), sr = new Float32Array(SN);
    for (let i = 0; i < SN; i++) { sp[i * 3] = r() * 50; sp[i * 3 + 1] = r() * 25; sp[i * 3 + 2] = r() * 50; sr[i] = r(); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aRnd', new THREE.BufferAttribute(sr, 1));
    this.snowMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uI: { value: 0 }, uPx: { value: 600 } },
      vertexShader: `attribute float aRnd; uniform float uTime,uI,uPx; uniform vec3 uCam; varying float vA;
void main(){ vec3 box = vec3(50.,25.,50.); vec3 p = position; p.y -= uTime*(1.6+aRnd*1.4); p.x += sin(uTime*0.7+aRnd*20.)*1.2 + uTime*1.5; p.z += cos(uTime*0.5+aRnd*30.)*1.2;
 p = mod(p - uCam + box*0.5, box) - box*0.5 + uCam; p.y += 5.;
 vec4 mv = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; gl_PointSize = (0.05+aRnd*0.05)*uPx/(-mv.z);
 vA = step(aRnd, uI)*0.85*smoothstep(60.,4.,length(mv.xyz)); }`,
      fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor = vec4(1.,1.,1.,vA*smoothstep(.5,.15,d)); }',
    });
    this.snow = new THREE.Points(sg, this.snowMat); this.snow.frustumCulled = false; this.snow.renderOrder = 20;
    this.scene.add(this.snow);

    // névoa volumétrica entre troncos + feixes de luz
    this.mistMat = new THREE.SpriteMaterial({ map: softTexture(), transparent: true, depthWrite: false, opacity: 0.1, fog: false });
    for (let i = 0; i < 46; i++) { const s = new THREE.Sprite(this.mistMat); s.scale.setScalar(30 + this.rng() * 40); s.position.set(1e5, 0, 0); this.scene.add(s); this.mist.push(s); }
    this.beamMat = new THREE.MeshBasicMaterial({ map: beamTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.1, side: THREE.DoubleSide, fog: false });
    const bg = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(bg, this.beamMat); m.matrixAutoUpdate = false; m.visible = false; m.userData = { w: 3 + this.rng() * 5, h: 22 + this.rng() * 14, p: new THREE.Vector3(1e5, 0, 0) }; this.scene.add(m); this.beams.push(m); }
    this.apply(0, new THREE.Vector3(), true);
  }

  private buildMountains() {
    const B = this.biome;
    const n = new Noise(B.seed + 5);
    const base = new THREE.Color(B.ring.color);
    const radii = [1500, 2100, 2800];
    radii.forEach((R, li) => {
      const SEG = 360;
      const pos = new Float32Array((SEG + 1) * 2 * 3), t = new Float32Array((SEG + 1) * 2), hh = new Float32Array((SEG + 1) * 2), u = new Float32Array((SEG + 1) * 2);
      for (let i = 0; i <= SEG; i++) {
        const a = (i / SEG) * Math.PI * 2;
        const ridge = n.ridged(Math.cos(a) * 1.6 + li * 7, Math.sin(a) * 1.6 + li * 3, 4);
        const bump = n.fbm(Math.cos(a) * 9 + li, Math.sin(a) * 9, 3) * 0.5 + 0.5;
        const H = B.ring.amp * (0.25 + 0.75 * ridge * (0.6 + 0.6 * bump)) * (1 - li * 0.1);
        pos.set([Math.cos(a) * R, H, Math.sin(a) * R, Math.cos(a) * R, -150, Math.sin(a) * R], i * 6);
        t[i * 2] = 1; t[i * 2 + 1] = 0; hh[i * 2] = H; hh[i * 2 + 1] = -150; u[i * 2] = u[i * 2 + 1] = i / SEG;
      }
      const idx: number[] = [];
      for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.BufferAttribute(t, 1)); g.setAttribute('aH', new THREE.BufferAttribute(hh, 1)); g.setAttribute('aU', new THREE.BufferAttribute(u, 1));
      g.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        side: THREE.DoubleSide, fog: false, depthWrite: true,
        uniforms: { uBase: { value: base.clone().multiplyScalar(1 - li * 0.08) }, uFogC: { value: this.fogColor }, uFogK: { value: 0.5 }, uSnow: { value: B.ring.snow }, uLight: { value: 1 } },
        vertexShader: 'attribute float aT; attribute float aH; attribute float aU; varying float vT; varying float vH; varying float vU; void main(){ vT=aT; vH=aH; vU=aU; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying float vT; varying float vH; varying float vU; uniform vec3 uBase,uFogC; uniform float uFogK,uSnow,uLight; ${NOISE_GLSL}
void main(){ float n = fbm(vec2(vU*140., vH*0.012)); float n2 = fbm(vec2(vU*400., vH*0.05));
 float shade = (0.55+0.7*n)*(0.85+0.3*n2)*uLight; vec3 c = uBase*shade;
 float sn = uSnow*smoothstep(0.5,0.85, vT*0.7+n*0.55); c = mix(c, vec3(.8,.85,.92)*uLight, sn);
 float fa = clamp(uFogK + (1.-vT)*0.55, 0., 1.); c = mix(c, uFogC, fa);
 gl_FragColor = vec4(c,1.); }`,
      });
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = -5;
      this.scene.add(m); this.mountains.push(m); this.mtnMats.push(mat); this.mtnR.push(R);
    });
    if (B.ring.volcano) {
      const v = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(700, 900, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x241e1c, fog: false }));
      cone.position.y = 300; v.add(cone);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(95, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5a1a, fog: false }));
      glow.position.y = 745; v.add(glow);
      const smoke = new THREE.SpriteMaterial({ map: softTexture(), color: 0x3a3330, transparent: true, opacity: 0.7, depthWrite: false, fog: false });
      for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(smoke); s.scale.setScalar(260 + i * 90); s.position.set(i * 40, 800 + i * 160, 0); v.add(s); }
      const az = (this.biome.sky.sunAz + 150) * Math.PI / 180;
      v.position.set(Math.sin(az) * 3300, -20, Math.cos(az) * 3300);
      this.scene.add(v); this.volcano = v;
    }
  }

  setMode(m: 'dynamic' | WeatherId) {
    this.mode = m;
    if (m !== 'dynamic') this.setTarget(m);
    else { this.planTimer = 0; }
  }
  setTarget(id: WeatherId) { this.current = id; const w = WEATHER[id]; this.target = { cover: w.cover, rain: w.rain, fog: w.fog, dark: w.dark, wind: w.wind }; }

  update(dt: number, cam: THREE.Camera, carPos: THREE.Vector3, carVel: THREE.Vector3, ground: (x: number, z: number) => number) {
    this.time += dt;
    // clima dinâmico
    if (this.mode === 'dynamic') {
      this.planTimer -= dt;
      if (this.planTimer <= 0) {
        this.planTimer = 70 + this.rng() * 50;
        const plan = this.biome.weather;
        this.planIdx = (this.planIdx + 1) % plan.length;
        this.setTarget(plan[this.planIdx]);
      }
    }
    const k = 1 - Math.exp(-dt / 12);
    const S = this.state, T = this.target;
    S.cover += (T.cover - S.cover) * k; S.rain += (T.rain - S.rain) * k * 1.3; S.fog += (T.fog - S.fog) * k; S.dark += (T.dark - S.dark) * k; S.wind += (T.wind - S.wind) * k;
    const wmin = this.biome.wetBase;
    this.wet = clamp(this.wet + dt * (S.rain * 0.014 - (S.rain < 0.05 ? 0.0035 : 0)), wmin, 1);
    if (S.rain > 0.7 && this.rng() < dt * 0.12) this.flash = 1;
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.apply(dt, carPos, false);
    this.updateFx(dt, cam, carPos, carVel, ground);
  }

  private apply(_dt: number, carPos: THREE.Vector3, init: boolean) {
    const S = this.state, B = this.biome, C = this.colors;
    const cover = S.cover, dark = S.dark;
    (this.skyMat.uniforms.uTop.value as THREE.Color).copy(C.zenith).multiplyScalar(1 - dark * 0.35);
    (this.skyMat.uniforms.uHor.value as THREE.Color).copy(C.horizon).multiplyScalar(1 - dark * 0.25);
    const over = (this.skyMat.uniforms.uOver.value as THREE.Color).copy(C.over);
    this.skyMat.uniforms.uCover.value = cover; this.skyMat.uniforms.uDark.value = dark; this.skyMat.uniforms.uTime.value = this.time;
    // neblina
    const dens = B.sky.fogDensity * S.fog * (1 + this.wet * 0.15);
    this.fog.density = dens;
    const fogC = this.fogColor.copy(C.fog).lerp(over, smoothstep(0.3, 1, cover) * 0.6).multiplyScalar(1 - dark * 0.45 + this.flash * 0.6);
    this.fog.color.copy(fogC);
    // luz do sol
    const sunI = lerp(3.4, 0.15, Math.pow(cover, 1.3)) * (1 - dark * 0.4);
    this.sunLight.intensity = sunI;
    this.sunLight.color.copy(C.sun).lerp(new THREE.Color(0.8, 0.85, 0.95), cover * 0.6);
    this.sunLight.position.copy(carPos).addScaledVector(this.sunDir, 140);
    this.sunLight.target.position.set(Math.round(carPos.x), carPos.y, Math.round(carPos.z));
    this.hemi.color.copy(C.zenith).lerp(over, cover * 0.7).multiplyScalar(1.1);
    this.hemi.groundColor.set(B.cold ? 0x9aa6b4 : 0x4a4a38);
    this.hemi.intensity = lerp(0.5, 0.9, cover) * (1 - dark * 0.45) + this.flash * 2.5;
    this.fill.color.copy(C.zenith).lerp(new THREE.Color(0.7, 0.78, 0.92), 0.5);
    this.fill.intensity = lerp(0.55, 0.15, cover) * (1 - dark * 0.5);
    this.fill.position.copy(carPos).addScaledVector(new THREE.Vector3(-this.sunDir.x, 0, -this.sunDir.z).normalize(), 60).add(new THREE.Vector3(0, 35, 0));
    this.fill.target.position.copy(carPos);
    // neblina volumétrica: espalhamento do sol na bruma + camada baixa mais densa
    const haze = clamp(S.fog / 1.4, 0.35, 1.8) * B.sky.haze;
    FOGU.uFogSunDir.value.copy(this.sunDir);
    FOGU.uFogSunCol.value.copy(C.sun).multiplyScalar(Math.pow(1 - cover, 1.4) * 0.5 * haze * (1 - dark));
    FOGU.uFogH.value.y = lerp(0.045, 0.016, clamp(S.fog / 3.5, 0, 1));
    this.scene.environmentIntensity = lerp(0.75, 0.9, cover) * (1 - dark * 0.4) + this.flash * 1.2;
    this.renderer.toneMappingExposure = B.grade.exposure;
    // montanhas
    this.mtnMats.forEach((m, i) => {
      m.uniforms.uFogK.value = clamp(1 - Math.exp(-this.mtnR[i] * dens * 0.55), 0.22, 0.97);
      m.uniforms.uLight.value = lerp(1.0, 0.65, cover) * (1 - dark * 0.35) + this.flash * 0.8;
    });
    // chuva
    const cold = B.cold;
    this.rainMat.uniforms.uI.value = cold ? 0 : S.rain;
    this.rainMat.uniforms.uCol.value.copy(fogC).lerp(new THREE.Color(1, 1, 1), 0.5);
    this.snowMat.uniforms.uI.value = cold ? clamp(S.rain * 1.2, 0, 1) : 0;
    this.precip.visible = !cold && S.rain > 0.02; this.snow.visible = cold && S.rain > 0.02;
    // uniformes do terreno
    this.U.uTime.value = this.time;
    this.U.uWet.value = cold ? this.wet * 0.25 : this.wet;
    this.U.uPud.value = cold ? 0 : clamp(this.wet * 1.05, 0, 1);
    this.U.uRain.value = cold ? 0 : S.rain;
    // ambiente PBR (reflexos)
    if (init || this.time - this.lastEnv.t > 7 || Math.abs(cover - this.lastEnv.cover) > 0.07 || Math.abs(dark - this.lastEnv.dark) > 0.07) {
      if (init || this.time - this.lastEnv.t > 2.5) this.regenEnv();
    }
  }

  private regenEnv() {
    this.lastEnv = { cover: this.state.cover, dark: this.state.dark, t: this.time };
    const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 5000);
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
    this.scene.environment = rt.texture;
  }

  private updateFx(dt: number, cam: THREE.Camera, car: THREE.Vector3, vel: THREE.Vector3, ground: (x: number, z: number) => number) {
    const cp = cam.position;
    this.skyMesh.position.copy(cp);
    // base da camada de névoa acompanha o relevo sob a câmera (suavizado)
    const gb = ground(cp.x, cp.z) - 2.5;
    FOGU.uFogH.value.x += (gb - FOGU.uFogH.value.x) * Math.min(1, dt * 1.5);
    LEAFU.uSunV.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
    LEAFU.uSunC.value.copy(this.sunLight.color).multiplyScalar(Math.max(0, this.sunLight.intensity) * 0.22 * (1 - this.state.cover * 0.8));
    this.mountains.forEach((m) => m.position.set(cp.x, 0, cp.z));
    this.skyMat.uniforms.uTime.value = this.time;
    if (this.ocean) { this.ocean.position.set(cp.x, 0, cp.z); const nm = this.oceanMat!.normalMap!; nm.offset.set(this.time * 0.004, this.time * 0.003); }
    const wind = this.state.wind;
    this.rainMat.uniforms.uTime.value = this.time; (this.rainMat.uniforms.uCam.value as THREE.Vector3).copy(cp);
    (this.rainMat.uniforms.uSlant.value as THREE.Vector3).set(-3 * wind - vel.x * 0.5, 0, -1.5 * wind - vel.z * 0.5);
    this.snowMat.uniforms.uTime.value = this.time; (this.snowMat.uniforms.uCam.value as THREE.Vector3).copy(cp);
    const canvas = this.renderer.domElement;
    this.snowMat.uniforms.uPx.value = canvas.height / (2 * Math.tan(((cam as THREE.PerspectiveCamera).fov * Math.PI) / 360));
    // névoa baixa
    const fogAmt = clamp((this.state.fog - 0.5) / 3, 0, 1) + this.wet * 0.15;
    this.mistMat.opacity = (0.035 + 0.16 * fogAmt) * (this.biome.id === 'deserto' ? 0.3 : 1);
    this.mistMat.color.copy(this.fogColor).multiplyScalar(1.05);
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    for (const s of this.mist) {
      const dx = s.position.x - car.x, dz = s.position.z - car.z;
      if (dx * dx + dz * dz > 150 * 150) {
        const a = Math.atan2(fwd.x, fwd.z) + (this.rng() - 0.5) * 2.4, d = 20 + this.rng() * 120;
        const x = car.x + Math.sin(a) * d, z = car.z + Math.cos(a) * d;
        s.position.set(x, ground(x, z) + 1 + this.rng() * 5, z);
      }
      s.position.x += Math.sin(this.time * 0.05 + s.scale.x) * dt * 0.4 + wind * dt * 0.8;
    }
    // feixes de luz
    const beamOn = this.biome.id !== 'deserto' && this.state.cover < 0.8 && this.state.rain < 0.3;
    const beamI = beamOn ? Math.pow(1 - this.state.cover, 1.5) * (0.04 + 0.05 * clamp(this.state.fog / 2, 0, 1)) * (this.world.canopy(car.x, car.z) > 0.3 ? 1.6 : 0.5) : 0;
    this.beamMat.opacity = beamI; this.beamMat.color.copy(this.colors.sun);
    const m4 = new THREE.Matrix4(), xa = new THREE.Vector3(), za = new THREE.Vector3(), cv = new THREE.Vector3();
    for (const b of this.beams) {
      const ud = b.userData as { w: number; h: number; p: THREE.Vector3 };
      const dx = ud.p.x - car.x, dz = ud.p.z - car.z;
      if (dx * dx + dz * dz > 110 * 110 || ud.p.x > 9e4) {
        const a = Math.atan2(fwd.x, fwd.z) + (this.rng() - 0.5) * 1.5, d = 15 + this.rng() * 85;
        ud.p.set(car.x + Math.sin(a) * d, 0, car.z + Math.cos(a) * d); ud.p.y = ground(ud.p.x, ud.p.z) - 1;
      }
      b.visible = beamI > 0.002;
      if (!b.visible) continue;
      cv.subVectors(cp, ud.p).normalize();
      xa.crossVectors(this.sunDir, cv).normalize(); za.crossVectors(xa, this.sunDir);
      m4.makeBasis(xa.multiplyScalar(ud.w), this.sunDir.clone().multiplyScalar(ud.h), za); m4.setPosition(ud.p);
      b.matrix.copy(m4); b.matrixWorldNeedsUpdate = true; b.matrixWorld.copy(m4);
    }
  }

  dispose() { this.envRT?.dispose(); this.pmrem.dispose(); }
}
