// AGENTE 4 (Lighting & Atmosphere): neblina volumétrica falsa — densidade por altura + espalhamento do sol (inscattering)
// Patch global dos chunks de neblina do three: todos os materiais padrão herdam o efeito automaticamente.
import * as THREE from 'three';

export const FOGU = {
  uFogSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uFogSunCol: { value: new THREE.Color(0, 0, 0) },
  /** x = altura-base da névoa (m), y = decaimento por metro de altura */
  uFogH: { value: new THREE.Vector2(0, 0.03) },
};

let installed = false;
export function installFogPatch() {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk as Record<string, string>;
  C.fog_pars_vertex = `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogRay;
#endif`;
  C.fog_vertex = `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;
#endif`;
  C.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogRay;
  uniform vec3 uFogSunDir;
  uniform vec3 uFogSunCol;
  uniform vec2 uFogH;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
  C.fog_fragment = `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogDens = fogDensity;
    if (uFogH.y > 0.0) {
      float hc = max(cameraPosition.y - uFogH.x, 0.0);
      float hp = max(cameraPosition.y + vFogRay.y - uFogH.x, 0.0);
      float dh = hp - hc;
      float avgD = abs(dh) > 0.05 ? (exp(-uFogH.y * hc) - exp(-uFogH.y * hp)) / (uFogH.y * dh) : exp(-uFogH.y * hc);
      fogDens *= 0.55 + 0.85 * avgD;
    }
    float fogFactor = 1.0 - exp( - fogDens * fogDens * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  float fogSd = max(dot(normalize(vFogRay), uFogSunDir), 0.0);
  vec3 fogCol = fogColor + uFogSunCol * (pow(fogSd, 5.0) * 0.5 + pow(fogSd, 36.0) * 1.1) * fogFactor;
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogCol, fogFactor );
#endif`;

  // injeta uniformes em todo material (inclusive os que definem onBeforeCompile próprio)
  const proto = THREE.Material.prototype as unknown as Record<string, unknown>;
  const inject = (shader: { uniforms: Record<string, unknown> }) => {
    shader.uniforms.uFogSunDir = FOGU.uFogSunDir;
    shader.uniforms.uFogSunCol = FOGU.uFogSunCol;
    shader.uniforms.uFogH = FOGU.uFogH;
  };
  Object.defineProperty(proto, 'onBeforeCompile', {
    configurable: true,
    get(this: { __obc?: (s: never, r: never) => void }) {
      return this.__obc ?? ((s: { uniforms: Record<string, unknown> }) => inject(s));
    },
    set(this: { __obc?: unknown }, fn: (s: { uniforms: Record<string, unknown> }, r: unknown) => void) {
      const w = function (this: unknown, s: { uniforms: Record<string, unknown> }, r: unknown) { inject(s); fn.call(this, s, r); };
      w.toString = () => fn.toString();
      this.__obc = w;
    },
  });
}
