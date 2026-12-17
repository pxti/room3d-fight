/* ================= POST-PROCESSING (HDR SSAO + viewmodel pass + selective bloom + light rays + FXAA + grade) + IBL ================= */
let composer = null, bloomPass = null, finalPass = null, ssaoPass = null, beautyPass = null, godPass = null, fxaaPass = null, vmPass = null, ultraPass = null;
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
    uDecay: { value: 0.955 }, uDensity: { value: 0.92 }, uThreshold: { value: 0.58 }, uTint: { value: new THREE.Color(1.0, 0.95, 0.86) }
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

/* --- custom final pass: radial chromatic aberration, ACES Filmic tone mapping (single pass), grade, vignette, fine grain --- */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uGrain: { value: 0.0035 }, uVig: { value: 0.27 }, uCA: { value: 0.0006 }, uSat: { value: 1.10 }, uCon: { value: 1.12 }, uExp: { value: 1.0 }, uSharp: { value: 0.38 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVig, uCA, uSat, uCon, uExp, uSharp; uniform vec2 uRes;
    varying vec2 vUv;
    vec3 acesFilmic(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 lin2srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec2 uv = vUv; vec2 d = uv - 0.5; float r2 = dot(d, d);
      float ca = uCA * (0.35 + r2 * 2.5);
      vec2 px = 1.0 / uRes;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + d * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - d * ca).b;
      // unsharp mask before tone mapping for crisper detail
      vec3 nb = (texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb) * 0.25;
      col = max(col, 0.0); col += (col - nb) * uSharp * 1.4;
      col = acesFilmic(max(col, 0.0) * uExp);
      col = lin2srgb(col);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // cool-slate shadows / warm-amber highlights
      col = mix(col, col * vec3(0.91, 0.98, 1.09), (1.0 - smoothstep(0.0, 0.44, l)) * 0.16);
      col = mix(col, col * vec3(1.06, 1.01, 0.92), smoothstep(0.54, 1.0, l) * 0.11);
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * uCon + 0.5;
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.20);
      col = max(col, 0.0);
      // gentle black lift (cool) so the deeper contrast keeps shadow detail
      col = col * 0.985 + vec3(0.005, 0.007, 0.012);
      float v = smoothstep(0.96, 0.24, sqrt(r2) * 1.28);
      col *= mix(1.0 - uVig, 1.0, v);
      float g = hash(uv * uRes + fract(uTime * 7.3) * 91.7) - 0.5;
      col += g * uGrain * (0.4 + 0.6 * (1.0 - l));
      col += (hash(uv * uRes + 17.3) - 0.5) / 255.0;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`
};

/* --- viewmodel pass: draws the first-person arms/weapon cleanly AFTER SSAO so they never sample background depth --- */
const vmScene = new THREE.Scene();
vmScene.matrixAutoUpdate = false;
vmScene.add(new THREE.HemisphereLight(0xfff2e6, 0x2a2630, 0.75));
{ const k = new THREE.DirectionalLight(0xfff0e0, 1.05); k.position.set(0.5, 1.2, 0.9); vmScene.add(k); }
{ const f = new THREE.DirectionalLight(0xbcd0ff, 0.32); f.position.set(-0.8, 0.4, 0.6); vmScene.add(f); }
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

/* --- image-based lighting: capture the finished room into a cube map once, PMREM it for PBR reflections + soft bounce --- */
let envRT = null;
function buildIBL() {
  try {
    const prevTM = renderer.toneMapping, prevTarget = renderer.getRenderTarget();
    renderer.toneMapping = THREE.ACESFilmicToneMapping;          // capture the tone-mapped room (same look the player sees)
    const cubeRT = new THREE.WebGLCubeRenderTarget(256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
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
    envRT = next;
    scene.environment = next.texture;
    if (vmReady) vmScene.environment = next.texture;
    // reflection defaults: stronger on metals, gentle on dielectrics (mat() uses the same numbers for late-created materials)
    scene.traverse(o => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < ms.length; i++) { const m = ms[i]; if (m && m.isMeshStandardMaterial) m.envMapIntensity = m.metalness > 0.5 ? 1.25 : 0.55; }
    });
  } catch (err) { console.warn('IBL setup failed', err); }
}
buildIBL();

if (POST.available) {
  const dbs = renderer.getDrawingBufferSize(new THREE.Vector2());
  const dw = Math.max(1, Math.floor(dbs.x)), dh = Math.max(1, Math.floor(dbs.y));
  const rt = new THREE.WebGLRenderTarget(dw, dh, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    samples: renderer.capabilities.isWebGL2 ? (IS_MOBILE ? 2 : 4) : 0
  });
  composer = new THREE.EffectComposer(renderer, rt);
  composer.setPixelRatio(1); composer.setSize(dw, dh);
  // plain beauty pass: takes over whenever SSAO is off (mobile / unsupported) so the chain always has a scene pass
  beautyPass = new THREE.RenderPass(scene, camera);
  // SSAO pass renders the scene itself (beauty + normals/depth + AO); fall back to the plain beauty pass if unavailable
  if (typeof THREE.SSAOPass === 'function') {
    try {
      ssaoPass = new THREE.SSAOPass(scene, camera, dw, dh);
      // tight radius + depth falloff: soft contact shadows at furniture/floor/wall junctions, no halos
      ssaoPass.kernelRadius = 0.22; ssaoPass.kernelSize = 32; ssaoPass.minDistance = 0.001; ssaoPass.maxDistance = 0.0105;
      ssaoPass.output = THREE.SSAOPass.OUTPUT.Default;
      // HDR beauty target so bright sunlight survives into bloom + tone mapping
      const hdrBeauty = new THREE.WebGLRenderTarget(dw, dh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      ssaoPass.beautyRenderTarget.dispose();
      ssaoPass.beautyRenderTarget = hdrBeauty;
      ssaoPass.ssaoMaterial.uniforms['tDiffuse'].value = hdrBeauty.texture;
      // keep transparent / additive helpers out of the normal+depth pass
      const origOverride = ssaoPass.overrideVisibility.bind(ssaoPass);
      ssaoPass.overrideVisibility = function () {
        origOverride();
        const hide = (o) => { if (o.visible) { ssaoPass._visibilityCache.set(o, o.visible); o.visible = false; } };
        scene.traverse(o => {
          if (!o.visible) return;
          if (o.isMesh || o.isSprite) {
            const ms = Array.isArray(o.material) ? o.material : [o.material];
            if (ms.some(m => m && (m.transparent || m.blending === THREE.AdditiveBlending || m.depthWrite === false || (m.isMeshBasicMaterial && m.toneMapped === false)))) hide(o);
          }
        });
      };
      composer.addPass(ssaoPass);
      composer.addPass(beautyPass);
      beautyPass.enabled = false;
    } catch (err) { console.warn('SSAO unavailable', err); ssaoPass = null; }
  }
  if (!ssaoPass) composer.addPass(beautyPass);
  vmPass = new ViewmodelPass();
  composer.addPass(vmPass);
  // selective bloom: threshold just above 1.0 so only real HDR highlights (LED strip, lamp, muzzle flash, specular glints) glow
  bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(dw, dh), 0.25, 0.6, 1.05);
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
  godPass.uniforms.uIntensity.value = best * 0.95;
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
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  const w = Math.max(1, Math.floor(s.x)), h = Math.max(1, Math.floor(s.y));
  composer.setPixelRatio(1); composer.setSize(w, h);
  if (finalPass) finalPass.uniforms.uRes.value.set(w, h);
  if (fxaaPass) fxaaPass.uniforms.uRes.value.set(w, h);
  if (ultraPass) ultraPass.uniforms.uRes.value.set(w, h);
}

/* --- keep pass enables + tone mapping consistent with POST.on / QUALITY.high / IS_MOBILE --- */
function syncPostFlags() {
  const on = POST.on && !!composer;
  const ssaoOn = on && QUALITY.high && !IS_MOBILE && !!ssaoPass;   // SSAO is the heaviest pass: desktop high only
  if (ssaoPass) ssaoPass.enabled = ssaoOn;
  if (beautyPass) beautyPass.enabled = on && !ssaoOn;
  if (bloomPass) bloomPass.enabled = on && QUALITY.high;
  if (godPass) godPass.enabled = on && QUALITY.high && !IS_MOBILE;
  if (fxaaPass) fxaaPass.enabled = on && QUALITY.high;
  if (vmPass) vmPass.enabled = on;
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
if (POST.available) applyQuality(QUALITY.high, false, true);
// shadows are rendered once per frame (reused by the SSAO beauty + normal passes)
renderer.shadowMap.autoUpdate = false;
function adoptViewmodel() {
  if (vmReady) return;
  if (typeof viewG === 'undefined' || typeof kickLeg === 'undefined') return;
  vmScene.add(viewG); vmScene.add(kickLeg);
  vmScene.environment = scene.environment;
  vmReady = true;
}
renderFn = () => {
  adoptViewmodel();
  ultraTick();
  renderer.shadowMap.needsUpdate = true;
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
globalThis.__post = {
  get on() { return POST.on; }, get available() { return POST.available; }, get quality() { return QUALITY.high; },
  get composer() { return composer; }, get bloom() { return bloomPass; }, get final() { return finalPass; }, get ssao() { return ssaoPass; },
  get beauty() { return beautyPass; }, get god() { return godPass; }, get fxaa() { return fxaaPass; }, get vmReady() { return vmReady; },
  get env() { return envRT && envRT.texture; }, get exposure() { return TONE_EXPOSURE; },
  rebuildIBL: () => buildIBL(), setQuality: (h) => applyQuality(h)
};
addEventListener('resize', () => {
  const cap = (typeof QLEVEL !== 'undefined' && QLEVEL.cap) ? QLEVEL.cap : (QUALITY.high ? (IS_MOBILE ? 1.25 : 1.75) : 1);
  const pr = Math.min(devicePixelRatio || 1, cap);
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

/* ================= 10-STEP QUALITY LEVELS (1..10): hardware-estimated default, user-overridable via the Settings slider ================= */
const QLEVEL = { level: 7, auto: 7, cap: 1.75 };
const QLEVEL_CAP_D = [0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.25, 1.45, 1.65, 1.85];
const QLEVEL_CAP_M = [0.55, 0.62, 0.7, 0.8, 0.9, 1.0, 1.1, 1.18, 1.25, 1.25];
function qlevelCaps() { return IS_MOBILE ? QLEVEL_CAP_M : QLEVEL_CAP_D; }
function qlevelEstimate() {
  let score = 6, gpu = '';
  try {
    const gl = renderer.getContext(), dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) gpu = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
  } catch (e) { }
  const g = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) score = 1;
  else if (/rtx\s?[34-5]\d{3}|rx\s?(9\d{3}|7[689]\d\d|6[89]\d\d)|apple m[2-9]|arc a[5-7]|radeon\s?pro/.test(g)) score = 10;
  else if (/rtx\s?20|rx\s?5[67]|gtx\s?16[56]|apple m1|iris xe|arc a3|adreno\s?7[3456]|apple a1[5-9]|mali-g7/.test(g)) score = 8;
  else if (/gtx\s?1[07]|gtx\s?9\d\d|rx\s?5[0-4]|iris|vega|uhd\s?7[356]|apple a1[2-4]|adreno\s?6\d\d|mali-g[67]/.test(g)) score = 6;
  else if (/uhd\s?6|hd graphics|adreno\s?5|mali-g[345]|powervr/.test(g)) score = 3;
  else if (/adreno|mali|powervr|apple a\d|apple gpu/.test(g)) score = 4;
  const cores = navigator.hardwareConcurrency || 4;
  if (cores <= 2) score -= 2; else if (cores <= 4) score -= 1;
  if (navigator.deviceMemory && navigator.deviceMemory <= 2) score -= 1;
  if (IS_MOBILE) score = Math.min(score, 8);
  return Math.max(1, Math.min(10, score));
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
  sizePost();
  const on = POST.on && !!composer;
  const ssaoOn = on && level >= 8 && !IS_MOBILE && !!ssaoPass;
  if (ssaoPass) ssaoPass.enabled = ssaoOn;
  if (beautyPass) beautyPass.enabled = on && !ssaoOn;
  if (bloomPass) bloomPass.enabled = on && level >= (IS_MOBILE ? 7 : 5);
  if (godPass) godPass.enabled = on && level >= 7 && !IS_MOBILE;
  if (fxaaPass) fxaaPass.enabled = on && level >= 4;
  if (vmPass) vmPass.enabled = on;
  renderer.toneMapping = on ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TONE_EXPOSURE;
  // 2 shadow maps max: sun key (size by level) + desk lamp spot on mid/high desktop levels
  const sunSize = IS_MOBILE ? (level >= 8 ? 1024 : level >= 4 ? 1024 : 512) : (level >= 9 ? 2048 : level >= 4 ? 1024 : 512);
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
  // dynamic-resolution guard (part_03) starts stepping down from the level's cap
  if (typeof FPSG !== 'undefined' && FPSG && FPSG.steps) {
    FPSG.basePR = Math.max(0.45, cap);
    FPSG.steps = [FPSG.basePR, FPSG.basePR * 0.86, FPSG.basePR * 0.72, FPSG.basePR * 0.58];
    FPSG.step = 0;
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
  applyQualityLevel(lvl || QLEVEL.auto, true);
})();
/* legacy callers of applyQuality(high) now route through the 10-step level (high ~ level 8+, low ~ level 3) */
applyQuality = function (high, persist, quiet) {
  applyQualityLevel(high ? Math.max(QLEVEL.auto, 8) : 3, quiet);
  if (persist) { try { localStorage.setItem('room3d-quality', high ? 'high' : 'low'); } catch (e) { } }
};
globalThis.__qlevel = {
  get level() { return QLEVEL.level; }, get auto() { return QLEVEL.auto; }, get cap() { return QLEVEL.cap; },
  estimate: qlevelEstimate, set: (l) => applyQualityLevel(l), caps: qlevelCaps
};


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
        col += halo * 0.060 * uOn;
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
    for (let i = 0; i < ms.length; i++) { const m = ms[i]; if (m && m.isMeshStandardMaterial) m.envMapIntensity = (m.metalness > 0.5 ? 1.25 : 0.55) * base; }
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
    if (ssaoPass) ssaoPass.enabled = false;
    if (beautyPass) beautyPass.enabled = !!(POST.on && composer);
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
    if (bloomPass) { bloomPass.enabled = true; try { bloomPass.strength = 0.78; bloomPass.threshold = 0.72; bloomPass.radius = 0.85; } catch (e) { } }
    if (godPass) godPass.enabled = !IS_MOBILE || false;
    if (fxaaPass) fxaaPass.enabled = true;
    if (ssaoPass && !IS_MOBILE && !ULTRA.fallback) { ssaoPass.enabled = true; try { ssaoPass.kernelRadius = 0.30; ssaoPass.kernelSize = 48; } catch (e) { } if (beautyPass) beautyPass.enabled = false; }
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
    if (bloomPass) { try { bloomPass.strength = 0.25; bloomPass.threshold = 1.05; bloomPass.radius = 0.6; } catch (e) { } }
    if (ssaoPass) { try { ssaoPass.kernelRadius = 0.22; ssaoPass.kernelSize = 32; } catch (e) { } }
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
