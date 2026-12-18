/* ================= POST-PROCESSING (HDR SSAO + viewmodel pass + selective bloom + light rays + FXAA + grade) + IBL ================= */
let composer = null, bloomPass = null, finalPass = null, ssaoPass = null, beautyPass = null, godPass = null, fxaaPass = null, vmPass = null, ultraPass = null;
let ssaoBeautyRT = null, ssaoBlurMat = null;
const postSizeV = new THREE.Vector2();
const POST = { available: QS.get('nopost') !== '1' && typeof THREE.EffectComposer === 'function', on: false };
const QUALITY = { high: true };
(() => {
  let pref = '';
  try { pref = localStorage.getItem('room3d-quality') || ''; } catch (e) { }
  if (QS.get('low') === '1') QUALITY.high = false;
  else if (QS.get('high') === '1') QUALITY.high = true;
  else if (pref === 'low' || pref === 'high') QUALITY.high = pref === 'high';
  else QUALITY.high = !IS_MOBILE;
  POST.on = POST.available && QUALITY.high;
})();

/* --- screen-space light rays (god rays): radial blur of the bright areas toward a light source on screen --- */
const GodRaysShader = {
  uniforms: {
    tDiffuse: { value: null }, uLight: { value: new THREE.Vector2(0.5, 0.5) }, uIntensity: { value: 0 },
    uDecay: { value: 0.94 }, uDensity: { value: 0.88 }, uThreshold: { value: 0.90 }, uTint: { value: new THREE.Color(1.0, 0.95, 0.86) }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uLight; uniform float uIntensity, uDecay, uDensity, uThreshold; uniform vec3 uTint;
    varying vec2 vUv;
    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      if (uIntensity <= 0.001) { gl_FragColor = vec4(base.rgb, 1.0); return; }
      vec2 delta = (vUv - uLight) * uDensity / 44.0;
      vec2 uv = vUv; float illum = 1.0; vec3 acc = vec3(0.0);
      for (int i = 0; i < 44; i++) {
        uv -= delta;
        vec3 s = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb;
        float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
        float m = smoothstep(uThreshold, uThreshold + 0.42, l);
        acc += s * m * illum;
        illum *= uDecay;
      }
      acc /= 44.0;
      gl_FragColor = vec4(base.rgb + acc * uTint * uIntensity, 1.0);
    }`
};

/* --- FXAA 3.11 (compact) to clean up thin geometry edges --- */
const FXAAShader = {
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; varying vec2 vUv;
    void main(){
      vec2 px = 1.0 / uRes;
      vec3 rgbNW = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * px).rgb;
      vec3 rgbNE = texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * px).rgb;
      vec3 rgbSW = texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * px).rgb;
      vec3 rgbSE = texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * px).rgb;
      vec3 rgbM = texture2D(tDiffuse, vUv).rgb;
      vec3 luma = vec3(0.299, 0.587, 0.114);
      float lNW = dot(rgbNW, luma), lNE = dot(rgbNE, luma), lSW = dot(rgbSW, luma), lSE = dot(rgbSE, luma), lM = dot(rgbM, luma);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
      float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
      float dirReduce = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
      float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
      dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * px;
      vec3 rgbA = 0.5 * (texture2D(tDiffuse, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tDiffuse, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
      vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tDiffuse, vUv + dir * -0.5).rgb + texture2D(tDiffuse, vUv + dir * 0.5).rgb);
      float lB = dot(rgbB, luma);
      gl_FragColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
    }`
};

/* --- gameplay screen FX pulses (combat hits, damage/low-health, landings, pickups, level-ups): driven by hooks in
   part_10/20/21/26 and applied as extra uniforms in the final pass (or a cheap DOM vignette/glow fallback when post is off).
   All pulses decay and default to 0 — the base colour grade / bloom / vignette above are untouched. --- */
const SCREENFX = {
  hit: 0, hurt: 0, low: 0, pickup: 0, level: 0, land: 0, glitch: 0, ca: 0, vig: 0, zoom: 0, flash: 0,
  prevHf: 0, lastMs: 0, elVig: null, elGlow: null, opV: -1, opG: -1
};
function screenFxPulse(kind, amt) {
  const a = (amt === undefined ? 1 : Math.max(0, Math.min(2, +amt || 0)));
  if (!(a > 0)) return 0;
  if (kind === 'hit') {
    SCREENFX.hit = Math.max(SCREENFX.hit, a);
    SCREENFX.ca = Math.max(SCREENFX.ca, 0.0014 * a);
    SCREENFX.zoom = Math.min(0.035, Math.max(SCREENFX.zoom, 0.009 * a));
    SCREENFX.vig = Math.max(SCREENFX.vig, 0.10 * a);
  } else if (kind === 'heavy') {
    SCREENFX.hit = Math.max(SCREENFX.hit, a);
    SCREENFX.ca = Math.max(SCREENFX.ca, 0.0034 * a);
    SCREENFX.zoom = Math.min(0.05, Math.max(SCREENFX.zoom, 0.017 * a));
    SCREENFX.vig = Math.max(SCREENFX.vig, 0.18 * a);
    SCREENFX.glitch = Math.max(SCREENFX.glitch, 0.85 * a);
  } else if (kind === 'hurt') {
    SCREENFX.hurt = Math.max(SCREENFX.hurt, 0.8 * a);
    SCREENFX.vig = Math.max(SCREENFX.vig, 0.14 * a);
    SCREENFX.glitch = Math.max(SCREENFX.glitch, 0.35 * a);
    SCREENFX.ca = Math.max(SCREENFX.ca, 0.0018 * a);
  } else if (kind === 'land') {
    SCREENFX.land = Math.max(SCREENFX.land, 0.55 * a);
    SCREENFX.zoom = Math.min(0.04, Math.max(SCREENFX.zoom, 0.006 * a));
    SCREENFX.vig = Math.max(SCREENFX.vig, 0.10 * a);
  } else if (kind === 'pickup') {
    SCREENFX.pickup = Math.max(SCREENFX.pickup, 0.85 * a);
    SCREENFX.flash = Math.max(SCREENFX.flash, 0.34 * a);
    SCREENFX.zoom = Math.min(0.03, Math.max(SCREENFX.zoom, 0.004 * a));
  } else if (kind === 'level') {
    SCREENFX.level = Math.max(SCREENFX.level, a);
    SCREENFX.flash = Math.max(SCREENFX.flash, 0.52 * a);
    SCREENFX.ca = Math.max(SCREENFX.ca, 0.0014 * a);
    SCREENFX.zoom = Math.min(0.04, Math.max(SCREENFX.zoom, 0.010 * a));
  } else if (kind === 'glitch') {
    SCREENFX.glitch = Math.max(SCREENFX.glitch, 0.8 * a);
  } else if (kind === 'ca') {
    SCREENFX.ca = Math.max(SCREENFX.ca, 0.002 * a);
  } else if (kind === 'flash') {
    SCREENFX.flash = Math.max(SCREENFX.flash, 0.4 * a);
  }
  return a;
}
function screenFxState() {
  return {
    hit: +SCREENFX.hit.toFixed(3), hurt: +SCREENFX.hurt.toFixed(3), low: +SCREENFX.low.toFixed(3),
    pickup: +SCREENFX.pickup.toFixed(3), level: +SCREENFX.level.toFixed(3), land: +SCREENFX.land.toFixed(3),
    glitch: +SCREENFX.glitch.toFixed(3), ca: +SCREENFX.ca.toFixed(5), vig: +SCREENFX.vig.toFixed(3),
    zoom: +SCREENFX.zoom.toFixed(4), flash: +SCREENFX.flash.toFixed(3)
  };
}
function screenFxReset() {
  SCREENFX.hit = SCREENFX.hurt = SCREENFX.low = SCREENFX.pickup = SCREENFX.level = SCREENFX.land = 0;
  SCREENFX.glitch = SCREENFX.ca = SCREENFX.vig = SCREENFX.zoom = SCREENFX.flash = 0;
  SCREENFX.prevHf = 0;
  return screenFxState();
}
const screenFxExp = Math.exp;
function screenFxTick() {
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  let dt = (now - (SCREENFX.lastMs || now)) / 1000;
  SCREENFX.lastMs = now;
  if (!(dt > 0)) dt = 0; else if (dt > 0.08) dt = 0.08;
  let lowT = 0;
  try {
    if (typeof FIGHT !== 'undefined' && FIGHT && (typeof playing === 'undefined' || playing)) {
      const hf = FIGHT.hitFlash || 0;
      if (hf > SCREENFX.prevHf + 0.35) screenFxPulse('hurt', hf > 0.8 ? 0.85 : 0.45);
      SCREENFX.prevHf = hf;
      const SS = (typeof window !== 'undefined' && window.__sim && window.__sim.S) ? window.__sim.S : null;
      const simOn = !!(SS && SS.phase && SS.phase !== 'off');
      if (!simOn && !FIGHT.dead && FIGHT.hp > 0 && typeof maxHpVal === 'function') {
        const mhp = maxHpVal() || 1, frac = FIGHT.hp / mhp;
        if (frac < 0.3) {
          const sev = Math.min(1, (0.3 - frac) / 0.24);
          lowT = sev * (0.55 + 0.45 * Math.sin((typeof totalT === 'number' ? totalT : now * 0.001) * 4.2));
          if (lowT < 0) lowT = 0;
        }
      }
    } else { SCREENFX.prevHf = 0; }
  } catch (e) { }
  // exponential decays
  SCREENFX.hit *= screenFxExp(-dt * 9.0); if (SCREENFX.hit < 0.003) SCREENFX.hit = 0;
  SCREENFX.ca *= screenFxExp(-dt * 8.5); if (SCREENFX.ca < 0.00002) SCREENFX.ca = 0;
  SCREENFX.zoom *= screenFxExp(-dt * 11.0); if (SCREENFX.zoom < 0.0001) SCREENFX.zoom = 0;
  SCREENFX.vig *= screenFxExp(-dt * 6.5); if (SCREENFX.vig < 0.002) SCREENFX.vig = 0;
  SCREENFX.hurt *= screenFxExp(-dt * 4.0); if (SCREENFX.hurt < 0.004) SCREENFX.hurt = 0;
  SCREENFX.land *= screenFxExp(-dt * 7.0); if (SCREENFX.land < 0.004) SCREENFX.land = 0;
  SCREENFX.pickup *= screenFxExp(-dt * 5.0); if (SCREENFX.pickup < 0.004) SCREENFX.pickup = 0;
  SCREENFX.level *= screenFxExp(-dt * 3.0); if (SCREENFX.level < 0.004) SCREENFX.level = 0;
  SCREENFX.flash *= screenFxExp(-dt * 5.5); if (SCREENFX.flash < 0.003) SCREENFX.flash = 0;
  SCREENFX.glitch *= screenFxExp(-dt * 10.0); if (SCREENFX.glitch < 0.004) SCREENFX.glitch = 0;
  if (lowT > SCREENFX.low) SCREENFX.low += (lowT - SCREENFX.low) * (1 - screenFxExp(-dt * 9.0));
  else SCREENFX.low += (lowT - SCREENFX.low) * (1 - screenFxExp(-dt * 4.0));
  if (SCREENFX.low < 0.002 && lowT === 0) SCREENFX.low = 0;
  // final pass uniforms (only touch when the pass exists; defaults stay untouched otherwise)
  if (finalPass && finalPass.uniforms && finalPass.uniforms.uFxCA) {
    const u = finalPass.uniforms;
    u.uFxCA.value = SCREENFX.ca;
    u.uFxZoom.value = SCREENFX.zoom;
    u.uFxVig.value = SCREENFX.vig + SCREENFX.land * 0.30;
    u.uFxHurt.value = Math.max(SCREENFX.hurt, SCREENFX.low * 0.85);
    u.uFxFlash.value = SCREENFX.flash + SCREENFX.pickup * 0.20 + SCREENFX.level * 0.28;
    u.uFxGlitch.value = SCREENFX.glitch;
    u.uFxPulse.value = SCREENFX.hit;
  }
  // cheap DOM vignette/glow fallback when the post chain is off (low quality / mobile / unsupported)
  const postOn = POST.on && !!composer;
  if (!postOn && typeof document !== 'undefined' && document.body) {
    let ev = SCREENFX.elVig, eg = SCREENFX.elGlow;
    if (!ev) {
      try {
        ev = document.createElement('div'); ev.id = 'fxvig';
        ev.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:61;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(150,12,6,0) 40%,rgba(160,16,8,.62) 100%)';
        document.body.appendChild(ev);
        eg = document.createElement('div'); eg.id = 'fxglow';
        eg.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:60;opacity:0;background:radial-gradient(ellipse at 50% 55%,rgba(255,222,150,.36) 0%,rgba(255,190,90,.10) 46%,rgba(255,190,90,0) 78%)';
        document.body.appendChild(eg);
        SCREENFX.elVig = ev; SCREENFX.elGlow = eg;
      } catch (e) { ev = null; eg = null; }
    }
    if (ev && eg) {
      const vo = Math.min(0.85, Math.max(SCREENFX.hurt, SCREENFX.low * 0.8) * 0.52 + SCREENFX.land * 0.32 + SCREENFX.vig * 0.5);
      const go = Math.min(0.7, SCREENFX.flash * 0.5 + SCREENFX.level * 0.22 + SCREENFX.pickup * 0.20);
      if (Math.abs(vo - SCREENFX.opV) > 0.004) { SCREENFX.opV = vo; ev.style.opacity = vo.toFixed(3); }
      if (Math.abs(go - SCREENFX.opG) > 0.004) { SCREENFX.opG = go; eg.style.opacity = go.toFixed(3); }
    }
  } else if (SCREENFX.opV > 0 || SCREENFX.opG > 0) {
    if (SCREENFX.elVig) SCREENFX.elVig.style.opacity = '0';
    if (SCREENFX.elGlow) SCREENFX.elGlow.style.opacity = '0';
    SCREENFX.opV = 0; SCREENFX.opG = 0;
  }
}

/* --- custom final pass: radial chromatic aberration, ACES Filmic tone mapping (single pass), grade, vignette, fine grain --- */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uGrain: { value: 0.0026 }, uVig: { value: 0.24 }, uCA: { value: 0.00045 }, uSat: { value: 1.08 }, uVib: { value: 0.12 }, uCon: { value: 1.10 }, uExp: { value: 1.0 }, uSharp: { value: 0.22 },
    uFxCA: { value: 0 }, uFxZoom: { value: 0 }, uFxVig: { value: 0 }, uFxHurt: { value: 0 }, uFxFlash: { value: 0 }, uFxGlitch: { value: 0 }, uFxPulse: { value: 0 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVig, uCA, uSat, uVib, uCon, uExp, uSharp;
    uniform float uFxCA, uFxZoom, uFxVig, uFxHurt, uFxFlash, uFxGlitch, uFxPulse;
    uniform vec2 uRes;
    varying vec2 vUv;
    vec3 acesFilmic(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 lin2srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      if (uFxZoom != 0.0) uv = (uv - 0.5) / (1.0 + uFxZoom) + 0.5;
      float gseed = floor(uTime * 22.0);
      if (uFxGlitch > 0.001) {
        float band = floor(uv.y * 54.0);
        float gr = hash(vec2(band, gseed));
        float tear = step(0.90, gr) * (gr - 0.90) * 10.0;
        uv.x += (tear * 0.032 + (hash(vec2(band + 7.0, gseed + 3.0)) - 0.5) * 0.010) * uFxGlitch;
      }
      vec2 d = uv - 0.5; float r2 = dot(d, d);
      float ca = (uCA + uFxCA) * (0.35 + r2 * 2.5);
      vec2 px = 1.0 / uRes;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + d * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - d * ca).b;
      // subtle unsharp mask before tone mapping (low strength so bright edges never halo/glow)
      vec3 nb = (texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb) * 0.25;
      col = max(col, 0.0); col += (col - nb) * uSharp;
      col = acesFilmic(max(col, 0.0) * uExp);
      col = lin2srgb(col);
      col = clamp(col, 0.0, 1.0);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // split tone: slate-blue shadows lifted cool, warm-amber highlights
      float sh = 1.0 - smoothstep(0.0, 0.42, l);
      float hi = smoothstep(0.56, 1.0, l);
      col = mix(col, col * vec3(0.86, 0.95, 1.13), sh * 0.24);
      col += vec3(0.004, 0.007, 0.014) * sh;
      col = mix(col, col * vec3(1.09, 1.02, 0.89), hi * 0.16);
      col = clamp(col, 0.0, 1.0);
      // vibrance: lifts muted colours more than already-saturated ones (keeps skin/wood rich, walls neutral)
      float mx = max(col.r, max(col.g, col.b));
      float mn = min(col.r, min(col.g, col.b));
      float sat = uSat + uVib * (1.0 - smoothstep(0.0, 0.55, mx - mn));
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l2), col, sat);
      // filmic S-curve contrast around mid-grey
      col = clamp((col - 0.5) * uCon + 0.5, 0.0, 1.0);
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.20);
      // gentle cool black lift so deeper contrast keeps shadow detail
      col = col * 0.985 + vec3(0.005, 0.007, 0.012);
      float v = smoothstep(0.96, 0.24, sqrt(r2) * 1.28);
      col *= mix(1.0 - uVig, 1.0, v);
      // --- gameplay FX pulses (zero by default, transient only) ---
      if (uFxVig > 0.0001) col *= mix(clamp(1.0 - uFxVig, 0.0, 1.0), 1.0, v);
      if (uFxHurt > 0.0001) {
        float edge = smoothstep(0.18, 0.72, sqrt(r2) * 1.32);
        col = mix(col, col * vec3(0.62, 0.20, 0.16) + vec3(0.05, 0.0, 0.0), edge * uFxHurt * 0.85);
      }
      if (uFxFlash > 0.0001) {
        float fc = pow(1.0 - clamp(sqrt(r2) * 1.22, 0.0, 1.0), 2.0);
        col += vec3(1.0, 0.86, 0.56) * uFxFlash * (0.05 + 0.30 * fc);
      }
      if (uFxGlitch > 0.001) {
        float sl = step(0.92, hash(vec2(floor(uv.y * uRes.y * 0.25), gseed)));
        col *= 1.0 - 0.10 * uFxGlitch * sl;
        col.r += 0.05 * uFxGlitch * (0.5 + 0.5 * sin(uTime * 90.0 + uv.y * 40.0));
      }
      if (uFxPulse > 0.0001) {
        float pe = smoothstep(0.34, 0.78, sqrt(r2) * 1.35);
        col += vec3(0.55, 0.50, 0.42) * uFxPulse * pe * 0.20;
      }
      float g = hash(uv * uRes + fract(uTime * 7.3) * 91.7) - 0.5;
      col += g * uGrain * (0.4 + 0.6 * (1.0 - l));
      col += (hash(uv * uRes + 17.3) - 0.5) / 255.0;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`
};
if (typeof window !== 'undefined') {
  window.__screenFx = { pulse: screenFxPulse, state: screenFxState, reset: screenFxReset, S: SCREENFX };
}

/* --- viewmodel pass: draws the first-person arms/weapon cleanly AFTER SSAO so they never sample background depth --- */
const vmScene = new THREE.Scene();
vmScene.matrixAutoUpdate = false;
vmScene.add(new THREE.HemisphereLight(0xfff2e6, 0x2a2630, 0.45));
{ const k = new THREE.DirectionalLight(0xfff0e0, 0.68); k.position.set(0.5, 1.2, 0.9); vmScene.add(k); }
{ const f = new THREE.DirectionalLight(0xbcd0ff, 0.18); f.position.set(-0.8, 0.4, 0.6); vmScene.add(f); }
let vmReady = false;
class ViewmodelPass extends THREE.Pass {
  constructor() { super(); this.needsSwap = false; }
  render(renderer, writeBuffer, readBuffer) {
    if (!vmReady) return;
    const oldAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clearDepth();
    vmScene.matrix.copy(camera.matrixWorld); vmScene.matrixWorldNeedsUpdate = true;
    renderer.render(vmScene, camera);
    renderer.autoClear = oldAuto;
  }
}

/* ================= MSAA + SSAO PLANS =================
   WebGL2 multisampled render targets (three r147 `samples` option) scale with the quality level:
   desktop 7+ = 4x, desktop 5-6 = 2x, mobile = 2x max, post-off levels = 0 (the canvas itself is antialias:true).
   The scene renders into a multisampled target (SSAO beauty RT when AO is on, the composer buffers when it is off);
   three resolves it at the end of render(). FXAA stays as the cheap final pass for residual specular/shader aliasing. */
const MSAA = { samples: 0, max: 0, cap: 4 };
(function msaaInit() {
  try {
    if (!renderer.capabilities.isWebGL2) { MSAA.max = 0; return; }
    const gl = renderer.getContext();
    const hw = Number(gl.getParameter(gl.MAX_SAMPLES) || renderer.capabilities.maxSamples || 0);
    MSAA.max = Math.min(MSAA.cap, hw | 0);
  } catch (e) { MSAA.max = 0; }
})();
function qlevelSamples(level) {
  if (!POST.available || MSAA.max <= 0) return 0;
  const on = level >= (IS_MOBILE ? 7 : 5);
  if (!on) return 0;
  return Math.min(IS_MOBILE ? 2 : (level >= 7 ? 4 : 2), MSAA.max);
}
/* bloom tiers: subtle default for every post-on quality level (5..9); ULTRA+ showcase pushes it a bit harder.
   Tone-down pass 2: strength/radius reduced further and threshold raised well above 1.0 so only true HDR emissives
   (LED strip, lamp bulb, PC ring fans, muzzle flash, tracers) bloom — lit walls, skin and white/basic surfaces stay clean. */
const BLOOM_PLAN = {
  base: { strength: 0.14, radius: 0.42, threshold: 1.35 },
  ultra: { strength: 0.34, radius: 0.58, threshold: 1.15 }
};
/* SSAO tiers: cheap half-res AO at desktop 6-7 (default auto), full-res stronger AO at 8+, ULTRA tier at 10 */
/* SSAO_PLAN units: radius / minD (bias) / maxD (range cutoff) are in METRES (view space), strength is linear occlusion gain */
const SSAO_PLAN = {
  cheap: { res: 0.5, radius: 0.16, minD: 0.026, maxD: 0.25, strength: 0.84, blur: 0.82 },
  high: { res: 1.0, radius: 0.18, minD: 0.026, maxD: 0.29, strength: 0.90, blur: 0.86 },
  ultra: { res: 1.0, radius: 0.22, minD: 0.028, maxD: 0.35, strength: 0.98, blur: 0.9 }
};
function ssaoPlan(level) {
  if (IS_MOBILE || !ssaoPass) return null;
  if (level >= 10) return SSAO_PLAN.ultra;
  if (level >= 8) return SSAO_PLAN.high;
  if (level >= 6) return SSAO_PLAN.cheap;
  return null;
}
function applySSAOPlan(p) {
  if (!ssaoPass || !p) return;
  ssaoPass.kernelRadius = p.radius;
  ssaoPass.minDistance = p.minD;
  ssaoPass.maxDistance = p.maxD;
  if (ssaoBlurMat) {
    ssaoBlurMat.uniforms.uAOStrength.value = p.strength;
    ssaoBlurMat.uniforms.uAORadius.value = p.blur;
  }
  const changed = ssaoPass._aoScale !== p.res;
  ssaoPass._aoScale = p.res;
  if (changed) {
    const s = renderer.getDrawingBufferSize(postSizeV);
    ssaoPass.setSize(Math.max(1, Math.floor(s.x)), Math.max(1, Math.floor(s.y)));
  }
}
/* samples live on the target that actually receives the 3D scene: SSAO beauty RT when AO is on, composer buffers when off */
function applyMSAA(level, on, ssaoOn) {
  const want = on ? qlevelSamples(level) : 0;
  MSAA.samples = want;
  const cs = (on && !ssaoOn) ? want : 0;
  if (composer) {
    const r1 = composer.renderTarget1, r2 = composer.renderTarget2;
    if (r1 && r1.samples !== cs) { r1.samples = cs; r1.dispose(); }
    if (r2 && r2.samples !== cs) { r2.samples = cs; r2.dispose(); }
  }
  if (ssaoBeautyRT) {
    const bs = ssaoOn ? want : 0;
    if (ssaoBeautyRT.samples !== bs) { ssaoBeautyRT.samples = bs; ssaoBeautyRT.dispose(); }
  }
}
function applyPostPlan(level, on, forceNoSSAO) {
  const ao = (on && !forceNoSSAO && ssaoPass) ? ssaoPlan(level) : null;
  const ssaoOn = !!ao;
  if (ssaoPass) ssaoPass.enabled = ssaoOn;
  if (beautyPass) beautyPass.enabled = on && !ssaoOn;
  if (bloomPass) bloomPass.enabled = on;
  if (godPass) godPass.enabled = on && level >= 7 && !IS_MOBILE;
  // FXAA only when the scene target has NO MSAA samples (FXAA on top of 4x MSAA just blurs the image)
  const msaaWant = on ? qlevelSamples(level) : 0;
  if (fxaaPass) fxaaPass.enabled = on && msaaWant === 0;
  if (vmPass) vmPass.enabled = on;
  if (ssaoOn) applySSAOPlan(ao);
  applyMSAA(level, on, ssaoOn);
}

/* ================= 10-STEP QUALITY LEVELS (1..10): hardware-estimated default, user-overridable via the Settings slider ================= */
const QLEVEL = { level: 7, auto: 7, cap: 1.75 };
const QLEVEL_CAP_D = [0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.25, 1.65, 1.85, 2.0];
const QLEVEL_CAP_M = [0.55, 0.62, 0.7, 0.8, 0.9, 1.0, 1.1, 1.18, 1.25, 1.25];
function qlevelCaps() { return IS_MOBILE ? QLEVEL_CAP_M : QLEVEL_CAP_D; }
function qlevelEstimate() {
  // conservative auto default: strong desktop ~8 (SSAO full-res + MSAA 4x), normal desktop ~7 (half-res SSAO + MSAA 4x), mobile <= 6
  let score = 6, gpu = '';
  try {
    const gl = renderer.getContext(), dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) gpu = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
  } catch (e) { }
  const g = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) score = 1;
  else if (/rtx\s?[345]\d{3}|rx\s?(9\d{3}|[78]\d{3})|apple m[2-9]|arc a[5-7]|radeon\s?pro/.test(g)) score = 9;
  else if (/rtx\s?20|rx\s?5[67]|gtx\s?16[56]|apple m1|arc a3|adreno\s?7[3456]|apple a1[5-9]|mali-g7/.test(g)) score = 7;
  else if (/gtx\s?1[07]|gtx\s?9\d\d|rx\s?5[0-4]|iris xe|iris|vega|uhd\s?7[356]|apple a1[2-4]|adreno\s?6\d\d|mali-g[67]/.test(g)) score = 6;
  else if (/uhd\s?6|hd graphics|adreno\s?5|mali-g[345]|powervr/.test(g)) score = 3;
  else if (/adreno|mali|powervr|apple a\d|apple gpu/.test(g)) score = 4;
  const cores = navigator.hardwareConcurrency || 4;
  if (cores <= 2) score -= 2; else if (cores <= 4) score -= 1;
  if (navigator.deviceMemory && navigator.deviceMemory <= 2) score -= 1;
  if (IS_MOBILE) return Math.max(1, Math.min(6, score));
  return Math.max(1, Math.min(8, score));
}
function applyQualityLevel(level, quiet) {
  level = Math.max(1, Math.min(10, Math.round(+level || 7)));
  QLEVEL.level = level;
  const high = level >= (IS_MOBILE ? 7 : 5);
  QUALITY.high = high;
  if (POST.available) POST.on = high;
  const cap = qlevelCaps()[level - 1]; QLEVEL.cap = cap;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap));
  renderer.setSize(innerWidth, innerHeight);
  const on = POST.on && !!composer;
  applyPostPlan(level, on);        // pass enables + SSAO tier + MSAA sample counts (disposes/recreates targets on change)
  sizePost();                      // resize all composer/SSAO targets to the new drawing buffer
  // Use the FINAL tone-mapping mode even before the composer exists: the IBL capture below renders the room with
  // these programs, so compiling with ACES here and then switching to NoToneMapping for the post chain used to
  // compile the entire room's shaders twice during boot.
  const finalOn = POST.on && POST.available;
  renderer.toneMapping = finalOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TONE_EXPOSURE;
  // 2 shadow maps max: sun key (size by level) + desk lamp spot on mid/high desktop levels
  const sunSize = IS_MOBILE ? (level >= 4 ? 1024 : 512) : (level >= 9 ? 2048 : level >= 4 ? 1024 : 512);
  setShadowCaster(sun, true, sunSize);
  setShadowCaster(typeof lampSpot !== 'undefined' ? lampSpot : null, level >= 6 && !IS_MOBILE, 1024);
  const fx = level >= (IS_MOBILE ? 8 : 6);
  if (typeof dustPts !== 'undefined') dustPts.visible = fx && on;
  if (typeof winBeam !== 'undefined') winBeam.visible = fx && on;
  if (typeof livingBeams !== 'undefined') livingBeams.visible = fx && on;
  if (typeof livingDust !== 'undefined') livingDust.visible = fx && on;
  document.body.classList.toggle('lowquality', !high);
  const btn = document.getElementById('mp-quality');
  if (btn) btn.textContent = 'QUALITY · ' + level + '/10';
  // dynamic-resolution guard (part_03): steps must start from the pixel ratio ACTUALLY rendered
  // (min(devicePixelRatio, cap)), not the raw quality cap — using the cap made the guard supersample
  // 1.65x on a 1.0-DPR monitor whenever it tried to "step down".
  if (typeof FPSG !== 'undefined' && FPSG && FPSG.steps) {
    const appliedPR = Math.max(0.45, Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, cap));
    FPSG.basePR = appliedPR;
    FPSG.steps = [appliedPR, appliedPR * 0.86, appliedPR * 0.72, appliedPR * 0.58];
    FPSG.step = 0;
    FPSG.shadowLow = false;
  }
  if (typeof window !== 'undefined' && typeof window.__settingsRefresh === 'function') { try { window.__settingsRefresh(); } catch (e) { } }
  if (!quiet && typeof showToast === 'function') showToast('QUALITY ' + level + '/10', false);
  return level;
}
(function qlevelInit() {
  QLEVEL.auto = qlevelEstimate();
  let lvl = 0;
  try {
    const raw = JSON.parse(localStorage.getItem('room3d-settings') || 'null');
    if (raw && raw.qualityOverride && typeof raw.qualityLevel === 'number' && isFinite(raw.qualityLevel)) lvl = Math.max(1, Math.min(10, Math.round(raw.qualityLevel)));
  } catch (e) { }
  if (!lvl) {
    if (QS.get('low') === '1') lvl = 3;
    else if (QS.get('high') === '1') lvl = Math.max(QLEVEL.auto, 9);
  }
  applyQualityLevel(lvl || QLEVEL.auto, true);
})();
/* legacy callers of applyQuality(high) now route through the 10-step level (high ~ auto up to 8, low ~ level 3) */
applyQuality = function (high, persist, quiet) {
  applyQualityLevel(high ? Math.min(8, Math.max(QLEVEL.auto, 6)) : 3, quiet);
  if (persist) { try { localStorage.setItem('room3d-quality', high ? 'high' : 'low'); } catch (e) { } }
};
globalThis.__qlevel = {
  get level() { return QLEVEL.level; }, get auto() { return QLEVEL.auto; }, get cap() { return QLEVEL.cap; },
  estimate: qlevelEstimate, set: (l) => applyQualityLevel(l), caps: qlevelCaps
};


/* --- image-based lighting: capture the finished room into a cube map once, PMREM it for PBR reflections + soft bounce --- */
let envRT = null;
function buildIBL() {
  try {
    const prevTM = renderer.toneMapping, prevTarget = renderer.getRenderTarget();
    // capture with the SAME tone mapping the final frame uses (applyQualityLevel now sets that before the composer exists)
    const acesCapture = prevTM === THREE.ACESFilmicToneMapping;
    ENV_INTENSITY_SCALE = acesCapture ? 1 : 0.67;               // compensate the tone-map compression that the linear capture skips
    // Install a tiny PMREM environment before the capture so the room's standard materials already compile their
    // env-mapped program variant. Swapping in the real PMREM afterwards keeps the same program (no second compile).
    let placeholderRT = null;
    try {
      const pm0 = new THREE.PMREMGenerator(renderer);
      const tinyScene = new THREE.Scene(); tinyScene.background = new THREE.Color(0x30343c);
      placeholderRT = pm0.fromScene(tinyScene, 0.04);
      pm0.dispose();
      scene.environment = placeholderRT.texture;
    } catch (e) { placeholderRT = null; }
    const cs = IS_MOBILE ? 64 : 128;                             // small cube: PMREM blurs it anyway, and it keeps the 6-face capture + compile cost down
    const cubeRT = new THREE.WebGLCubeRenderTarget(cs, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cubeCam = new THREE.CubeCamera(0.05, 24, cubeRT);
    cubeCam.position.set(0.10, 1.42, 0.22);                      // eye level near the middle of the bedroom
    scene.add(cubeCam);
    const lit = [];                                              // freeze shadow maps for the 6-face capture (no shadow re-render, no baked shadow blobs)
    scene.traverse(o => { if (o.isLight && o.castShadow) { lit.push(o); o.castShadow = false; } });
    cubeCam.update(renderer, scene);
    for (let i = 0; i < lit.length; i++) lit[i].castShadow = true;
    scene.remove(cubeCam);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const next = pmrem.fromCubemap(cubeRT.texture);
    pmrem.dispose(); cubeRT.dispose();
    renderer.setRenderTarget(prevTarget); renderer.toneMapping = prevTM;
    if (envRT && envRT !== next) envRT.dispose();
    if (placeholderRT && placeholderRT !== next) { try { placeholderRT.dispose(); } catch (e) { } }
    envRT = next;
    scene.environment = next.texture;
    if (vmReady) vmScene.environment = next.texture;
    // reflection defaults: stronger on metals, gentle on dielectrics (mat() uses the same numbers for late-created materials)
    const envK = ENV_INTENSITY_SCALE;
    scene.traverse(o => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < ms.length; i++) { const m = ms[i]; if (m && m.isMeshStandardMaterial) m.envMapIntensity = (m.metalness > 0.5 ? ENV_METAL : ENV_DIELECTRIC) * envK; }
    });
  } catch (err) { console.warn('IBL setup failed', err); }
}
if (typeof window !== 'undefined' && window.__boot && typeof window.__boot.step === 'function') { try { await window.__boot.step('CAPTURING IMAGE-BASED LIGHTING', 42); } catch (e) { } }
buildIBL();

if (typeof window !== 'undefined' && window.__boot && typeof window.__boot.step === 'function') { try { await window.__boot.step('BUILDING POST-PROCESSING CHAIN', 45); } catch (e) { } }
if (POST.available) {
  const dbs = renderer.getDrawingBufferSize(new THREE.Vector2());
  const dw = Math.max(1, Math.floor(dbs.x)), dh = Math.max(1, Math.floor(dbs.y));
  const rt = new THREE.WebGLRenderTarget(dw, dh, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    samples: 0   // sample count is set per quality level by applyMSAA() once the chain exists
  });
  composer = new THREE.EffectComposer(renderer, rt);
  composer.setPixelRatio(1); composer.setSize(dw, dh);
  // plain beauty pass: takes over whenever SSAO is off (mobile / unsupported) so the chain always has a scene pass
  beautyPass = new THREE.RenderPass(scene, camera);
  // SSAO pass renders the scene itself (beauty + normals/depth + AO); fall back to the plain beauty pass if unavailable
  if (typeof THREE.SSAOPass === 'function') {
    try {
      ssaoPass = new THREE.SSAOPass(scene, camera, dw, dh);
      // per-level values are applied by applySSAOPlan(); these are the cheap desktop-tier defaults
      ssaoPass.kernelRadius = SSAO_PLAN.cheap.radius; ssaoPass.kernelSize = 32;
      ssaoPass.minDistance = SSAO_PLAN.cheap.minD; ssaoPass.maxDistance = SSAO_PLAN.cheap.maxD;
      ssaoPass._aoScale = 1;
      ssaoPass.output = THREE.SSAOPass.OUTPUT.Default;
      ssaoPass.kernelRadius = SSAO_PLAN.cheap.radius;
      // HDR beauty target so bright sunlight survives into bloom + tone mapping; gets MSAA samples per level
      const hdrBeauty = new THREE.WebGLRenderTarget(dw, dh, {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: 0
      });
      ssaoPass.beautyRenderTarget.dispose();
      ssaoPass.beautyRenderTarget = hdrBeauty;
      ssaoBeautyRT = hdrBeauty;

      // ---- AO pass (replaces the stock r147 SSAOShader) ----
      // Root causes fixed vs stock: the r147 noise read used only .r (degenerate tangent rotation), depth test was a
      // hard binary min/max cutoff with no distance weighting, and no background-depth guard.
      // Here: proper orthonormal TBN rotated by a random angle, view-space hemisphere kernel (z>0 toward camera),
      // per-sample range falloff smoothstep(0..maxD), bias in metres, background pixels output 1.0, AO in [0,1] (1=open).
      const aoMat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: hdrBeauty.texture },
          tNormal: { value: ssaoPass.normalRenderTarget.texture },
          tDepth: { value: ssaoPass.normalRenderTarget.depthTexture },
          tNoise: { value: ssaoPass.noiseTexture },
          kernel: { value: ssaoPass.kernel },
          resolution: { value: new THREE.Vector2(dw, dh) },
          cameraNear: { value: camera.near }, cameraFar: { value: camera.far },
          cameraProjectionMatrix: { value: new THREE.Matrix4().copy(camera.projectionMatrix) },
          cameraInverseProjectionMatrix: { value: new THREE.Matrix4().copy(camera.projectionMatrixInverse) },
          kernelRadius: { value: SSAO_PLAN.cheap.radius },
          minDistance: { value: SSAO_PLAN.cheap.minD },
          maxDistance: { value: SSAO_PLAN.cheap.maxD }
        },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform sampler2D tNormal;
          uniform sampler2D tDepth;
          uniform sampler2D tNoise;
          uniform vec3 kernel[ 32 ];
          uniform vec2 resolution;
          uniform float cameraNear, cameraFar;
          uniform mat4 cameraProjectionMatrix;
          uniform mat4 cameraInverseProjectionMatrix;
          uniform float kernelRadius, minDistance, maxDistance;
          varying vec2 vUv;
          #include <packing>
          vec3 viewPosFromDepth(vec2 uv, float depth){
            vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
            vec4 v = cameraInverseProjectionMatrix * clip;
            return v.xyz / v.w;
          }
          void main(){
            float depth = texture2D(tDepth, vUv).x;
            if (depth >= 0.99999) { gl_FragColor = vec4(1.0); return; }   // sky / background: never occluded
            vec3 viewPos = viewPosFromDepth(vUv, depth);
            vec3 normal = normalize(unpackRGBToNormal(texture2D(tNormal, vUv).xyz));
            // per-pixel interleaved gradient noise rotation: no repeating 4x4 tile (the old noise texture
            // showed up as a dotted grid on flat walls/ceilings)
            float rnd = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            float ang = rnd * 6.28318530718;
            vec3 up = abs(normal.z) < 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
            vec3 t0 = normalize(cross(up, normal));
            vec3 b0 = cross(normal, t0);
            vec3 tangent = t0 * cos(ang) + b0 * sin(ang);
            vec3 bitangent = cross(normal, tangent);
            mat3 TBN = mat3(tangent, bitangent, normal);

            float bias = minDistance;
            float occ = 0.0;
            // 16 of the 32 kernel samples, evenly spread over the full radius (the tiling noise rotation hides the pattern)
            for (int i = 0; i < 32; i += 2) {
              vec3 sp = viewPos + (TBN * kernel[i]) * kernelRadius;
              vec4 clip = cameraProjectionMatrix * vec4(sp, 1.0);
              if (clip.w <= 0.0) continue;
              vec2 suv = clip.xy / clip.w * 0.5 + 0.5;
              if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
              float sd = texture2D(tDepth, suv).x;
              if (sd >= 0.99999) continue;
              float occZ = perspectiveDepthToViewZ(sd, cameraNear, cameraFar);
              float dz = occZ - sp.z;                       // > 0: occluder is in front of the sample point
              if (dz <= bias) continue;
              float range = abs(viewPos.z - occZ);          // bilinear range check relative to the receiver
              occ += 1.0 - smoothstep(maxDistance * 0.35, maxDistance, range);
            }
            float occlusion = clamp(occ / 16.0, 0.0, 1.0);
            gl_FragColor = vec4(vec3(1.0 - occlusion), 1.0);
          }`,
        blending: THREE.NoBlending, depthTest: false, depthWrite: false
      });
      const oldAoMat = ssaoPass.ssaoMaterial;
      ssaoPass.ssaoMaterial = aoMat;
      if (oldAoMat && oldAoMat.dispose) { try { oldAoMat.dispose(); } catch (e) { } }

      // ---- DEPTH-AWARE BILATERAL BLUR + composite gain ----
      // Samples full-res scene depth + view normals at each tap and rejects taps whose view-Z or normal differs from the
      // centre (slope-compensated sigma so grazing floors still blur, but object silhouettes / floor-wall seams never
      // bleed AO across each other -> no dark halos beside objects). Output = final occlusion multiplier, clamped [0.35,1].
      try {
        ssaoBlurMat = new THREE.ShaderMaterial({
          uniforms: {
            tDiffuse: { value: ssaoPass.ssaoRenderTarget.texture },
            tDepth: { value: ssaoPass.normalRenderTarget.depthTexture },
            tNormal: { value: ssaoPass.normalRenderTarget.texture },
            resolution: { value: new THREE.Vector2(dw, dh) },
            uDepthRes: { value: new THREE.Vector2(dw, dh) },
            cameraNear: { value: camera.near }, cameraFar: { value: camera.far },
            uProjScale: { value: camera.projectionMatrix.elements[5] },
            uAOStrength: { value: SSAO_PLAN.cheap.strength },
            uAORadius: { value: SSAO_PLAN.cheap.blur }
          },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform sampler2D tDiffuse;
            uniform sampler2D tDepth;
            uniform sampler2D tNormal;
            uniform vec2 resolution;
            uniform vec2 uDepthRes;
            uniform float cameraNear, cameraFar, uProjScale, uAOStrength, uAORadius;
            varying vec2 vUv;
            #include <packing>
            float viewZAt(vec2 uv){ return perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar); }
            void main(){
              float centerZ = viewZAt(vUv);
              vec3 N = normalize(unpackRGBToNormal(texture2D(tNormal, vUv).xyz));
              vec2 texel = (1.0 / resolution) * uAORadius;
              // local screen-space depth gradient on the SAME surface (min of one-sided diffs -> ignores silhouette jumps)
              float gx = min(abs(centerZ - viewZAt(vUv - vec2(texel.x, 0.0))), abs(viewZAt(vUv + vec2(texel.x, 0.0)) - centerZ));
              float gy = min(abs(centerZ - viewZAt(vUv - vec2(0.0, texel.y))), abs(viewZAt(vUv + vec2(0.0, texel.y)) - centerZ));
              float pxWorld = 2.0 * abs(centerZ) / (uProjScale * uDepthRes.y);
              float sigma = max(pxWorld * 1.6, max(gx, gy) * 1.15);
              float sum = 0.0, wsum = 0.0;
              // 5x5 depth/normal-aware bilateral blur: removes the per-pixel kernel rotation grain while keeping
              // creases crisp and never bleeding AO across object silhouettes
              for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
                vec2 uv = vUv + vec2(float(i), float(j)) * texel;
                float dz = viewZAt(uv) - centerZ;
                float w = exp(-0.5 * dz * dz / (sigma * sigma)) * exp(-0.22 * float(i * i + j * j));
                vec3 n2 = normalize(unpackRGBToNormal(texture2D(tNormal, uv).xyz));
                w *= smoothstep(0.55, 0.88, dot(N, n2));
                if (abs(dz) > sigma * 3.0) w = 0.0;
                float aoTap = texture2D(tDiffuse, uv).r;
                sum += aoTap * w; wsum += w;
              }
              float ao = wsum > 1e-5 ? sum / wsum : texture2D(tDiffuse, vUv).r;
              ao = clamp(ao, 0.0, 1.0);
              // linear occlusion gain (no pow curve that amplifies edge rings); hard floor keeps light in deep creases
              ao = 1.0 - (1.0 - ao) * uAOStrength;
              ao = clamp(ao, 0.68, 1.0);
              gl_FragColor = vec4(vec3(ao), 1.0);
            }`,
          depthTest: false, depthWrite: false
        });
        const oldBlur = ssaoPass.blurMaterial;
        ssaoPass.blurMaterial = ssaoBlurMat;
        if (oldBlur && oldBlur.dispose) { try { oldBlur.dispose(); } catch (e) { } }
      } catch (err) { console.warn('custom SSAO blur unavailable', err); ssaoBlurMat = null; }
      // override setSize: beauty + normals stay full-res, AO + blur render at _aoScale (0.5 on the cheap tiers)
      ssaoPass.setSize = function (w, h) {
        this.width = w; this.height = h;
        const sc = this._aoScale || 1;
        const aw = Math.max(1, Math.floor(w * sc)), ah = Math.max(1, Math.floor(h * sc));
        this.beautyRenderTarget.setSize(w, h);
        this.normalRenderTarget.setSize(w, h);
        this.ssaoRenderTarget.setSize(aw, ah);
        this.blurRenderTarget.setSize(aw, ah);
        this.ssaoMaterial.uniforms['resolution'].value.set(aw, ah);
        this.ssaoMaterial.uniforms['cameraProjectionMatrix'].value.copy(this.camera.projectionMatrix);
        this.ssaoMaterial.uniforms['cameraInverseProjectionMatrix'].value.copy(this.camera.projectionMatrixInverse);
        this.blurMaterial.uniforms['resolution'].value.set(aw, ah);
        this.blurMaterial.uniforms['uDepthRes'].value.set(w, h);
        this.blurMaterial.uniforms['uProjScale'].value = this.camera.projectionMatrix.elements[5];
      };
      // keep camera-dependent uniforms (FOV / near / far can change at runtime in settings) in sync every frame
      const origSsaoRender = ssaoPass.render.bind(ssaoPass);
      ssaoPass.render = function (renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
        const u = this.ssaoMaterial.uniforms, b = this.blurMaterial && this.blurMaterial.uniforms;
        const near = this.camera.near, far = this.camera.far;
        u['cameraNear'].value = near; u['cameraFar'].value = far;
        u['cameraProjectionMatrix'].value.copy(this.camera.projectionMatrix);
        u['cameraInverseProjectionMatrix'].value.copy(this.camera.projectionMatrixInverse);
        if (b) { b['cameraNear'].value = near; b['cameraFar'].value = far; b['uProjScale'].value = this.camera.projectionMatrix.elements[5]; }
        origSsaoRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
      };
      // keep transparent / additive helpers out of the normal+depth pass.
      // Iterative traversal that skips invisible subtrees (the scene holds hundreds of hidden pool/FX objects) and
      // checks materials with plain loops instead of allocating a closure + .some() callback for every mesh.
      const origOverride = ssaoPass.overrideVisibility.bind(ssaoPass);
      ssaoPass._ovStack = [];
      const ssaoHideMat = (m) => !!(m && (m.transparent || m.alphaTest > 0 || m.blending === THREE.AdditiveBlending || m.depthWrite === false || (m.isMeshBasicMaterial && m.toneMapped === false)));
      ssaoPass.overrideVisibility = function () {
        origOverride();
        const stack = this._ovStack, cache = this._visibilityCache;
        stack.length = 0; stack.push(scene);
        while (stack.length) {
          const o = stack.pop();
          if (!o.visible) continue;
          if (o.isMesh || o.isSprite) {
            const m = o.material;
            let hide = false;
            if (Array.isArray(m)) { for (let i = 0; i < m.length; i++) if (ssaoHideMat(m[i])) { hide = true; break; } }
            else hide = ssaoHideMat(m);
            if (hide) { cache.set(o, o.visible); o.visible = false; }
          }
          const ch = o.children;
          for (let i = ch.length - 1; i >= 0; i--) stack.push(ch[i]);
        }
      };
      composer.addPass(ssaoPass);
      composer.addPass(beautyPass);
      beautyPass.enabled = false;
    } catch (err) { console.warn('SSAO unavailable', err); ssaoPass = null; ssaoBeautyRT = null; ssaoBlurMat = null; }
  }
  if (!ssaoPass) composer.addPass(beautyPass);
  vmPass = new ViewmodelPass();
  composer.addPass(vmPass);
  // selective bloom: threshold just above 1.0 so only real HDR highlights (LED strip, lamp, muzzle flash, specular glints) glow
  bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(dw, dh), BLOOM_PLAN.base.strength, BLOOM_PLAN.base.radius, BLOOM_PLAN.base.threshold);
  composer.addPass(bloomPass);
  godPass = new THREE.ShaderPass(GodRaysShader);
  godPass.uniforms.uIntensity.value = 0;
  composer.addPass(godPass);
  fxaaPass = new THREE.ShaderPass(FXAAShader);
  fxaaPass.uniforms.uRes.value.set(dw, dh);
  composer.addPass(fxaaPass);
  finalPass = new THREE.ShaderPass(FinalGradeShader);
  finalPass.uniforms.uRes.value.set(dw, dh);
  finalPass.uniforms.uExp.value = TONE_EXPOSURE;   // same exposure as the renderer's ACES path (single tone map)
  finalPass.renderToScreen = true;
  composer.addPass(finalPass);
  // passes now exist: re-apply the initial quality level so pass enables (SSAO/bloom/god/fxaa) match the level chosen before the IBL capture
  try { applyQualityLevel(QLEVEL.level, true); } catch (e) { }
}

/* --- light ray sources: project the windows to screen space each frame --- */
const RAY_SRC = [
  { p: new THREE.Vector3(-0.44, 1.95, -2.20), col: new THREE.Color(0.86, 0.93, 1.0), power: 1.0 },   // bedroom window
  { p: new THREE.Vector3(2.56, 1.60, 8.95), col: new THREE.Color(1.0, 0.95, 0.84), power: 1.15 }    // living room window
];
const rayV = new THREE.Vector3();
function updateGodRays() {
  if (!godPass || !godPass.enabled) return;
  let best = 0, bx = 0.5, by = 0.5, bc = null;
  for (const s of RAY_SRC) {
    rayV.copy(s.p).project(camera);
    if (rayV.z > 1 || rayV.z < -1) continue;
    const dist = camera.position.distanceTo(s.p);
    if (dist > 9.5) continue;
    const edge = Math.max(0, 1 - Math.max(Math.abs(rayV.x), Math.abs(rayV.y)) * 0.62);
    const fall = Math.max(0, 1 - dist / 9.5);
    const k = s.power * edge * edge * (0.35 + 0.65 * fall);
    if (k > best) { best = k; bx = rayV.x * 0.5 + 0.5; by = rayV.y * 0.5 + 0.5; bc = s.col; }
  }
  godPass.uniforms.uLight.value.set(bx, by);
  godPass.uniforms.uIntensity.value = best * 0.55;
  if (bc) godPass.uniforms.uTint.value.copy(bc);
}

/* --- shadow map budget: resize / dispose a single light's shadow target without leaking the old one --- */
function setShadowCaster(light, on, size) {
  if (!light) return;
  light.castShadow = !!on;
  if (!on || light.shadow.mapSize.x !== size) {
    if (light.shadow.map) { light.shadow.map.dispose(); light.shadow.map = null; }
    if (on) light.shadow.mapSize.set(size, size);
  }
}

/* --- resize every composer target to the current drawing buffer (integer sizes; targets are resized in place, not re-created) --- */
function sizePost() {
  if (!composer) return;
  const s = renderer.getDrawingBufferSize(postSizeV);
  const w = Math.max(1, Math.floor(s.x)), h = Math.max(1, Math.floor(s.y));
  composer.setPixelRatio(1); composer.setSize(w, h);
  if (finalPass) finalPass.uniforms.uRes.value.set(w, h);
  if (fxaaPass) fxaaPass.uniforms.uRes.value.set(w, h);
  if (ultraPass) ultraPass.uniforms.uRes.value.set(w, h);
}

/* --- keep pass enables + SSAO tier + MSAA samples + tone mapping consistent with POST.on / current level / IS_MOBILE --- */
function syncPostFlags() {
  const on = POST.on && !!composer;
  applyPostPlan(QLEVEL.level, on);
  // single tone mapping: the final pass does ACES (uExp = TONE_EXPOSURE) when post is on, the renderer does the same when post is off
  renderer.toneMapping = on ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TONE_EXPOSURE;
}

function applyQuality(high, persist = true, quiet = false) {
  high = !!high;
  QUALITY.high = high;
  if (POST.available) POST.on = high;
  const cap = high ? (IS_MOBILE ? 1.25 : 1.75) : 1;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap));
  renderer.setSize(innerWidth, innerHeight);
  sizePost();
  syncPostFlags();
  // 2 shadow maps max: the sun key always (1024 mobile / 2048 desktop high / 1024 low), the lamp spot only on desktop high
  setShadowCaster(sun, true, high ? (IS_MOBILE ? 1024 : 2048) : 1024);
  setShadowCaster(typeof lampSpot !== 'undefined' ? lampSpot : null, high && !IS_MOBILE, 1024);
  if (typeof dustPts !== 'undefined') dustPts.visible = high;
  if (typeof winBeam !== 'undefined') winBeam.visible = high;
  if (typeof livingBeams !== 'undefined') livingBeams.visible = high;
  if (typeof livingDust !== 'undefined') livingDust.visible = high;
  document.body.classList.toggle('lowquality', !high);
  const btn = document.getElementById('mp-quality');
  if (btn) btn.textContent = 'QUALITY · ' + (high ? 'HIGH' : 'LOW');
  if (persist) { try { localStorage.setItem('room3d-quality', high ? 'high' : 'low'); } catch (e) { } }
  if (!quiet && typeof showToast === 'function') showToast(high ? 'QUALITY · HIGH' : 'QUALITY · LOW', false);
}
/* quality applied above (10-step init) before the IBL capture */
// shadows are rendered once per frame (reused by the SSAO beauty + normal passes)
renderer.shadowMap.autoUpdate = false;
function adoptViewmodel() {
  if (vmReady) return;
  if (typeof viewG === 'undefined' || typeof kickLeg === 'undefined') return;
  vmScene.add(viewG); vmScene.add(kickLeg);
  vmScene.environment = scene.environment;
  vmReady = true;
}
let shadowTick = 0;
renderFn = () => {
  adoptViewmodel();
  ultraTick();
  if (typeof screenFxTick === 'function') screenFxTick();
  // shadow maps are re-rendered at ~30 Hz (every other frame) on the post path instead of every frame
  shadowTick++;
  renderer.shadowMap.needsUpdate = !(POST.on && composer) || (shadowTick & 1) === 0;
  if (POST.on && composer) {
    finalPass.uniforms.uTime.value = totalT;
    updateGodRays();
    composer.render();
  } else {
    renderer.render(scene, camera);
    if (vmReady) {
      renderer.autoClear = false; renderer.clearDepth();
      vmScene.matrix.copy(camera.matrixWorld); vmScene.matrixWorldNeedsUpdate = true;
      renderer.render(vmScene, camera);
      renderer.autoClear = true;
    }
  }
};
/* lightweight warm-up frame used by the staged loader for variant show/hide passes: renders main + viewmodel scene
   directly without the full post chain / SSAO / bloom multi-pass stack (only the one base warm frame runs composer) */
window.__warmLite = () => {
  adoptViewmodel();
  renderer.shadowMap.needsUpdate = true;
  // Match the real render path's output encoding: with post on the scene draws into linear render targets
  // (encoding 3000); with post off it draws straight to the sRGB canvas (encoding 3001). Rendering the warm
  // frames into the same context avoids compiling a second, unused set of shader programs.
  let prevTarget = null, target = null, usingTarget = false;
  if (POST.on && ssaoPass) {
    try { prevTarget = renderer.getRenderTarget ? renderer.getRenderTarget() : null; } catch (e) { prevTarget = null; }
    try { target = ssaoPass.beautyRenderTarget || ssaoPass.normalRenderTarget || null; } catch (e) { target = null; }
    if (target && renderer.setRenderTarget) { try { renderer.setRenderTarget(target); usingTarget = true; } catch (e) { usingTarget = false; } }
  }
  try {
    renderer.render(scene, camera);
    if (vmReady) {
      renderer.autoClear = false; renderer.clearDepth();
      vmScene.matrix.copy(camera.matrixWorld); vmScene.matrixWorldNeedsUpdate = true;
      renderer.render(vmScene, camera);
      renderer.autoClear = true;
    }
  } finally {
    if (usingTarget) { try { renderer.setRenderTarget(prevTarget); } catch (e) { } }
  }
};
/* Exhaustive warm-up helpers: force every renderable belonging to the active context visible (including hidden
   effect/attack pools and hidden non-stage groups with no lights), run renderer.compile so EVERY material program
   variant for the current light context is compiled during the loader, render one frame to upload textures, then
   restore the original visibility. This eliminates the multi-second first-look / Prophet-start shader compiles. */
window.__warmCompile = () => {
  try {
    if (!(renderer && scene && camera && renderer.compile)) return;
    // The live game renders the 3D scene into post-processing render targets (linear output encoding = 3000),
    // whereas a bare compile()/render-to-screen uses the canvas encoding (sRGB = 3001) and would compile the
    // WRONG program variants – the real linear-context programs then compile lazily on the first camera turn.
    // Bind an offscreen render target for the compile so every material program is precompiled in the exact
    // output-encoding context gameplay uses.
    let prevTarget = null, target = null;
    try { prevTarget = renderer.getRenderTarget ? renderer.getRenderTarget() : null; } catch (e) { prevTarget = null; }
    try { if (POST.on && ssaoPass) target = ssaoPass.normalRenderTarget || ssaoBeautyRT || null; } catch (e) { target = null; }
    try { if (target && renderer.setRenderTarget) renderer.setRenderTarget(target); } catch (e) { }
    try { renderer.compile(scene, camera); } finally { try { if (renderer.setRenderTarget) renderer.setRenderTarget(prevTarget); } catch (e) { } }
  } catch (e) { }
};
/* Warm the SSAO normal/depth override pass: SSAOPass renders the whole scene with scene.overrideMaterial =
   MeshNormalMaterial, whose per-geometry variants (skinning/instancing/morph/fog/...) are NOT touched by
   renderer.compile(scene,camera) (that only compiles each object's own material). Rendering it once with every
   visible mesh non-culled compiles every MeshNormalMaterial variant up front instead of stalling on the first
   camera turn / stage start. */
window.__warmOverridePass = () => {
  try {
    if (!ssaoPass || !ssaoPass.normalMaterial || !renderer || !scene || !camera) return;
    if (!POST.on) return;   // SSAO normal pass is not used when post processing is off
    const savedFrustum = [];
    scene.traverse(o => { if (o.isMesh && o.frustumCulled) { savedFrustum.push(o); o.frustumCulled = false; } });
    let prevTarget = null;
    try { prevTarget = renderer.getRenderTarget ? renderer.getRenderTarget() : null; } catch (e) { prevTarget = null; }
    const prevAuto = renderer.autoClear;
    const prevOverride = scene.overrideMaterial;
    let prevClear = null, prevAlpha = 1;
    try { prevClear = new THREE.Color(); renderer.getClearColor(prevClear); prevAlpha = renderer.getClearAlpha(); } catch (e) { prevClear = null; }
    try {
      scene.overrideMaterial = ssaoPass.normalMaterial;
      renderer.autoClear = true;
      let target = null;
      try { target = ssaoPass.normalRenderTarget || ssaoBeautyRT || null; } catch (e) { target = null; }
      try { renderer.setRenderTarget(target); } catch (e) { }
      try { renderer.setClearColor(0x7777ff, 1); } catch (e) { }
      renderer.render(scene, camera);
    } catch (e) { }
    scene.overrideMaterial = prevOverride;
    renderer.autoClear = prevAuto;
    try { renderer.setRenderTarget(prevTarget); } catch (e) { }
    try { if (prevClear) { renderer.setClearColor(prevClear, prevAlpha); } } catch (e) { }
    for (let i = 0; i < savedFrustum.length; i++) savedFrustum[i].frustumCulled = true;
  } catch (e) { }
};
window.__warmForceAll = () => {
  const saved = [];
  const forceDesc = (o) => {
    const ch = o.children;
    for (let i = 0; i < ch.length; i++) {
      const c = ch[i];
      if (!c || c.isLight || c.isCamera) continue;
      if (c.visible === false) { saved.push(c); c.visible = true; }
      forceDesc(c);
    }
  };
  const hasLight = (o) => { let found = false; try { o.traverse(x => { if (x && x.isLight) found = true; }); } catch (e) { } return found; };
  const roots = scene.children;
  for (let i = 0; i < roots.length; i++) {
    const c = roots[i];
    if (!c || c.isLight || c.isCamera) continue;
    if (c.visible === true) {
      forceDesc(c);
    } else {
      const renderable = c.isMesh || c.isSprite || c.isPoints || c.isLine;
      if (renderable) { saved.push(c); c.visible = true; }
      else if (!hasLight(c)) { saved.push(c); c.visible = true; forceDesc(c); }
    }
  }
  return saved;
};
window.__warmRestoreAll = (saved) => {
  if (!saved) return;
  for (let i = saved.length - 1; i >= 0; i--) { try { saved[i].visible = false; } catch (e) { } }
};
globalThis.__post = {
  get on() { return POST.on; }, get available() { return POST.available; }, get quality() { return QUALITY.high; },
  get composer() { return composer; }, get bloom() { return bloomPass; }, get final() { return finalPass; }, get ssao() { return ssaoPass; },
  get beauty() { return beautyPass; }, get god() { return godPass; }, get fxaa() { return fxaaPass; }, get vmReady() { return vmReady; },
  get env() { return envRT && envRT.texture; }, get exposure() { return TONE_EXPOSURE; },
  get msaa() { return MSAA.samples; }, get msaaMax() { return MSAA.max; }, get ssaoScale() { return (ssaoPass && ssaoPass._aoScale) || 1; },
  rebuildIBL: () => buildIBL(), setQuality: (h) => applyQuality(h), resize: () => sizePost()
};
/* expose the FPS guard toggle hooks that part_17/settings expect (auto-quality button was a no-op without this) */
try {
  if (typeof window !== 'undefined') {
    window.__fpsguard = {
      get auto() { return typeof FPSG !== 'undefined' ? FPSG.auto : true; },
      setAuto: (v) => { if (typeof fpsGuardSetAuto === 'function') fpsGuardSetAuto(v); },
      state: () => ({ step: FPSG.step, pr: +(FPSG.steps[FPSG.step] || 0).toFixed(3), basePR: +FPSG.basePR.toFixed(2), ema: +FPSG.ema.toFixed(4), auto: FPSG.auto, shadowLow: FPSG.shadowLow })
    };
  }
} catch (e) { }
addEventListener('resize', () => {
  const cap = (typeof QLEVEL !== 'undefined' && QLEVEL.cap) ? QLEVEL.cap : (QUALITY.high ? (IS_MOBILE ? 1.25 : 1.75) : 1);
  const basePR = Math.max(0.45, Math.min(devicePixelRatio || 1, cap));
  let pr = basePR;
  // keep the FPS guard's current step-down across window resizes instead of resetting to full resolution
  if (typeof FPSG !== 'undefined' && FPSG && FPSG.steps) {
    FPSG.basePR = basePR;
    FPSG.steps = [basePR, basePR * 0.86, basePR * 0.72, basePR * 0.58];
    pr = Math.min(basePR, FPSG.steps[FPSG.step] || basePR);
  }
  if (renderer.getPixelRatio() !== pr) { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); }
  sizePost();
});
window.__room.setPost = v => {
  if (!POST.available) return;
  POST.on = !!v;
  if (POST.on) sizePost();
  syncPostFlags();
};
window.__room.post = POST;



/* ================= ULTRA+ SHOWCASE MODE (opt-in, OFF by default): path-traced-style lighting + over-the-top post ================= */
const ULTRA = { on: false, supported: false, fallback: false, prevLevel: 0, reason: '' };
let ultraPulse = 0, ultraSlowT = 0, ultraLastMs = 0;
const UltraShader = {
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uPulse: { value: 0 }, uTime: { value: 0 }, uOn: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uPulse, uTime, uOn;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec2 uv = vUv; vec2 d = uv - 0.5; float r2 = dot(d, d); float r = sqrt(r2);
      vec2 off = d * uOn * (0.0020 + 0.0050 * r2 + uPulse * 0.040) * (0.4 + r * 2.2);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + off).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - off).b;
      // lens glow halo: 5-tap bloom spill around bright highlights
      if (uOn > 0.001) {
        vec3 halo = vec3(0.0);
        vec2 px = 1.0 / uRes;
        for (int i = 0; i < 5; i++) {
          float a = float(i) * 1.2566;
          vec2 o = vec2(cos(a), sin(a)) * px * (3.0 + 6.0 * r);
          halo += max(texture2D(tDiffuse, uv + o).rgb - 0.62, 0.0);
        }
        col += halo * 0.042 * uOn;
      }
      // cinematic scope vignette + warm radial impact pulse
      float vig = smoothstep(0.92, 0.30, r * 1.35);
      col *= mix(1.0, 0.55 + 0.45 * vig, uOn);
      col += vec3(0.95, 0.82, 0.66) * uPulse * 0.10 * pow(1.0 - clamp(r * 1.3, 0.0, 1.0), 3.0);
      col += (hash(uv * uRes + fract(uTime * 9.1) * 73.3) - 0.5) * 0.018 * uOn;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`
};
function ultraCapability() {
  let ok = false, why = '';
  try {
    const caps = renderer.capabilities;
    if (!caps || !caps.isWebGL2) return { ok: false, why: 'WebGL2 required' };
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return { ok: false, why: 'software renderer' };
    if (!gl.getExtension('EXT_color_buffer_half_float') && !gl.getExtension('EXT_color_buffer_float')) return { ok: false, why: 'no float render targets' };
    if ((caps.maxTextureSize || 0) < 4096) return { ok: false, why: 'texture limit' };
    if (!(POST.available && composer)) return { ok: false, why: 'post chain unavailable' };
    ok = true;
  } catch (e) { ok = false; why = 'probe failed'; }
  return { ok, why };
}
function ultraBuildPass() {
  if (ultraPass || !POST.available || !composer) return;
  try {
    ultraPass = new THREE.ShaderPass(UltraShader);
    composer.addPass(ultraPass);          // after FinalGrade: works on the display-ready image
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    ultraPass.uniforms.uRes.value.set(Math.max(1, Math.floor(s.x)), Math.max(1, Math.floor(s.y)));
    ultraPass.enabled = false;
  } catch (err) { console.warn('ULTRA pass unavailable', err); ultraPass = null; }
}
function ultraEnvIntensity(mult) {
  const base = mult || 1;
  scene.traverse(o => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (let i = 0; i < ms.length; i++) { const m = ms[i]; if (m && m.isMeshStandardMaterial) m.envMapIntensity = (m.metalness > 0.5 ? ENV_METAL : ENV_DIELECTRIC) * ENV_INTENSITY_SCALE * base; }
  });
}
function ultraBakeGI(iter) {
  // bounced captures: each pass re-lights the room with its own bounce map -> fake multi-bounce GI
  try { for (let i = 0; i < iter; i++) buildIBL(); if (vmReady && envRT) vmScene.environment = envRT.texture; } catch (e) { }
}
function ultraImpact(s) {
  if (!ULTRA.on) return;
  ultraPulse = Math.min(1.6, Math.max(ultraPulse, s || 1));
}
function ultraTick() {
  const now = performance.now();
  const rdt = Math.min(0.1, Math.max(0, (now - ultraLastMs) / 1000)); ultraLastMs = now;
  if (ultraPass) {
    ultraPass.uniforms.uTime.value = totalT;
    if (ultraPulse > 0) { ultraPulse = Math.max(0, ultraPulse - rdt * 2.6); ultraPass.uniforms.uPulse.value = ultraPulse; }
  }
  if (!ULTRA.on) return;
  if (rdt > 0.031) ultraSlowT += rdt; else ultraSlowT = Math.max(0, ultraSlowT - rdt * 0.5);
  if (ultraSlowT > 3.0 && !ULTRA.fallback) {
    // the device can't hold it: fall back to maxed-out raster/post instead of stuttering
    ULTRA.fallback = true; ULTRA.reason = 'slow device';
    applyQualityLevel(IS_MOBILE ? 7 : 8, true);
    applyPostPlan(QLEVEL.level, POST.on && !!composer, true);   // SSAO off + MSAA moved back onto the composer buffers
    if (godPass) godPass.enabled = false;
    if (typeof showToast === 'function') showToast('ULTRA+ AUTO-FALLBACK · SHOWCASE LITE', false);
  }
}
function setUltra(on, quiet) {
  on = !!on;
  const probe = ultraCapability();
  ULTRA.supported = probe.ok;
  if (on && !probe.ok) { ULTRA.fallback = true; ULTRA.reason = probe.why; }
  else ULTRA.fallback = false;
  const was = ULTRA.on;
  ULTRA.on = on;
  if (on) {
    if (!was) ULTRA.prevLevel = QLEVEL.level;
    applyQualityLevel(10, true);
    if (!ultraPass) ultraBuildPass();
    if (ultraPass) { ultraPass.enabled = true; ultraPass.uniforms.uOn.value = 1; }
    if (bloomPass) { bloomPass.enabled = true; try { bloomPass.strength = BLOOM_PLAN.ultra.strength; bloomPass.threshold = BLOOM_PLAN.ultra.threshold; bloomPass.radius = BLOOM_PLAN.ultra.radius; } catch (e) { } }
    if (godPass) godPass.enabled = !IS_MOBILE || false;
    if (fxaaPass) fxaaPass.enabled = true;
    if (ssaoPass && !IS_MOBILE && !ULTRA.fallback) { try { applySSAOPlan(SSAO_PLAN.ultra); } catch (e) { } }
    if (typeof dustPts !== 'undefined') dustPts.visible = true;
    if (typeof winBeam !== 'undefined') winBeam.visible = !IS_MOBILE;
    if (typeof livingBeams !== 'undefined') livingBeams.visible = true;
    if (typeof livingDust !== 'undefined') livingDust.visible = true;
    ultraEnvIntensity(1.55);
    if (!ULTRA.fallback) { ultraBakeGI(IS_MOBILE ? 2 : 3); try { if (sun && sun.shadow && !IS_MOBILE && sun.shadow.mapSize.x < 2048) setShadowCaster(sun, true, 2048); if (sun && sun.shadow) sun.shadow.radius = 4.2; } catch (e) { } }
    ultraSlowT = 0; ultraLastMs = performance.now();
    document.body.classList.add('ultra');
    if (!quiet && typeof showToast === 'function') showToast(ULTRA.fallback ? 'ULTRA+ UNAVAILABLE (' + String(ULTRA.reason).toUpperCase() + ') · MAX RASTER SHOWCASE' : 'ULTRA+ SHOWCASE ON', true);
  } else {
    if (ultraPass) { ultraPass.enabled = false; ultraPass.uniforms.uOn.value = 0; ultraPass.uniforms.uPulse.value = 0; }
    ultraPulse = 0;
    if (bloomPass) { try { bloomPass.strength = BLOOM_PLAN.base.strength; bloomPass.threshold = BLOOM_PLAN.base.threshold; bloomPass.radius = BLOOM_PLAN.base.radius; } catch (e) { } }
    if (typeof dustPts !== 'undefined') dustPts.visible = false;
    if (typeof winBeam !== 'undefined') winBeam.visible = false;
    if (typeof livingBeams !== 'undefined') livingBeams.visible = false;
    if (typeof livingDust !== 'undefined') livingDust.visible = false;
    ultraEnvIntensity(1);
    applyQualityLevel(ULTRA.prevLevel || QLEVEL.auto, true);
    if (was) buildIBL();            // back to the single-bounce environment
    document.body.classList.remove('ultra');
    if (!quiet && typeof showToast === 'function') showToast('ULTRA+ OFF', false);
  }
  if (typeof window !== 'undefined' && typeof window.__settingsRefresh === 'function') { try { window.__settingsRefresh(); } catch (e) { } }
  return ULTRA.on;
}
globalThis.__ultra = {
  get on() { return ULTRA.on; }, get fallback() { return ULTRA.fallback; }, get supported() { return ULTRA.supported; },
  get reason() { return ULTRA.reason; }, get pass() { return ultraPass; },
  probe: ultraCapability, set: setUltra, impact: ultraImpact,
  state: () => ({ on: ULTRA.on, fallback: ULTRA.fallback, supported: ULTRA.supported, reason: ULTRA.reason, level: QLEVEL.level, pulse: +ultraPulse.toFixed(2), pass: !!ultraPass, bloom: bloomPass ? +bloomPass.strength.toFixed(2) : null })
};

dummyNoop();
function dummyNoop() { /* keeps closure ordering explicit */ }
