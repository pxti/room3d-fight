/* ================= POST-PROCESSING (HDR SSAO + viewmodel pass + selective bloom + light rays + FXAA + grade) + IBL ================= */
let composer = null, bloomPass = null, finalPass = null, ssaoPass = null, godPass = null, fxaaPass = null, vmPass = null;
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

/* --- image-based lighting: capture the finished room into a cube map once, PMREM it for PBR reflections + soft bounce --- */
try {
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cubeCam = new THREE.CubeCamera(0.05, 30, cubeRT);
  cubeCam.position.set(0.05, 1.30, 0.15);
  scene.add(cubeCam);
  const sunC = sun.castShadow; sun.castShadow = false;   // don't re-render the shadow map 6x
  cubeCam.update(renderer, scene);
  sun.castShadow = sunC;
  scene.remove(cubeCam);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromCubemap(cubeRT.texture);
  scene.environment = envRT.texture;
  scene.traverse(o => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach(m => { if (m && m.isMeshStandardMaterial) { m.envMapIntensity = m.metalness > 0.5 ? 1.3 : 0.5; m.needsUpdate = true; } });
  });
  pmrem.dispose();
} catch (err) { console.warn('IBL setup failed', err); }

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
    uGrain: { value: 0.0035 }, uVig: { value: 0.28 }, uCA: { value: 0.0006 }, uSat: { value: 1.10 }, uCon: { value: 1.10 }, uExp: { value: 1.0 }, uSharp: { value: 0.35 }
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
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
      col = max(col, 0.0);
      // gentle black lift (cool) so shadows keep detail
      col = col * 0.988 + vec3(0.004, 0.006, 0.010);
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

if (POST.available) {
  const dbs = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(dbs.x, dbs.y, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    samples: renderer.capabilities.isWebGL2 ? (IS_MOBILE ? 2 : 4) : 0
  });
  composer = new THREE.EffectComposer(renderer, rt);
  composer.setPixelRatio(1); composer.setSize(dbs.x, dbs.y);
  // SSAO pass renders the scene itself (beauty + normals/depth + AO); fall back to a plain RenderPass if unavailable
  if (typeof THREE.SSAOPass === 'function') {
    try {
      ssaoPass = new THREE.SSAOPass(scene, camera, dbs.x, dbs.y);
      // tight radius + depth falloff: soft contact shadows at furniture/floor/wall junctions, no halos
      ssaoPass.kernelRadius = 0.22; ssaoPass.kernelSize = 32; ssaoPass.minDistance = 0.0012; ssaoPass.maxDistance = 0.012;
      ssaoPass.output = THREE.SSAOPass.OUTPUT.Default;
      // HDR beauty target so bright sunlight survives into bloom + tone mapping
      const hdrBeauty = new THREE.WebGLRenderTarget(dbs.x, dbs.y, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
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
    } catch (err) { console.warn('SSAO unavailable', err); ssaoPass = null; }
  }
  if (!ssaoPass) composer.addPass(new THREE.RenderPass(scene, camera));
  vmPass = new ViewmodelPass();
  composer.addPass(vmPass);
  // selective bloom: threshold > 1.0 so only the HDR LED strip glows
  bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(dbs.x, dbs.y), 0.22, 0.55, 1.0);
  composer.addPass(bloomPass);
  godPass = new THREE.ShaderPass(GodRaysShader);
  godPass.uniforms.uIntensity.value = 0;
  composer.addPass(godPass);
  fxaaPass = new THREE.ShaderPass(FXAAShader);
  fxaaPass.uniforms.uRes.value.set(dbs.x, dbs.y);
  composer.addPass(fxaaPass);
  finalPass = new THREE.ShaderPass(FinalGradeShader);
  finalPass.uniforms.uRes.value.set(dbs.x, dbs.y);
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

function applyQuality(high, persist = true, quiet = false) {
  high = !!high;
  QUALITY.high = high;
  if (POST.available) POST.on = high;
  const cap = high ? (IS_MOBILE ? 1.5 : 2) : 1;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap));
  renderer.setSize(innerWidth, innerHeight);
  if (composer) {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    composer.setPixelRatio(1); composer.setSize(s.x, s.y);
    if (finalPass) finalPass.uniforms.uRes.value.set(s.x, s.y);
    if (fxaaPass) fxaaPass.uniforms.uRes.value.set(s.x, s.y);
  }
  if (ssaoPass) ssaoPass.enabled = high;
  if (godPass) godPass.enabled = high;
  if (fxaaPass) fxaaPass.enabled = high;
  // single tone mapping: the final pass does ACES when post is on, the renderer does it when post is off
  renderer.toneMapping = (POST.on && composer) ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  sun.castShadow = high;
  const sm = high ? 4096 : 1024;
  if (sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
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
globalThis.__post = { get on() { return POST.on; }, get available() { return POST.available; }, get quality() { return QUALITY.high; }, get composer() { return composer; }, get bloom() { return bloomPass; }, get final() { return finalPass; }, get ssao() { return ssaoPass; }, get god() { return godPass; }, get fxaa() { return fxaaPass; }, get vmReady() { return vmReady; }, setQuality: (h) => applyQuality(h) };
addEventListener('resize', () => {
  if (!(POST.on && composer)) return;
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  composer.setPixelRatio(1); composer.setSize(s.x, s.y);
  if (finalPass) finalPass.uniforms.uRes.value.set(s.x, s.y);
  if (fxaaPass) fxaaPass.uniforms.uRes.value.set(s.x, s.y);
});
window.__room.setPost = v => { POST.on = !!v; renderer.toneMapping = (POST.on && composer) ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; };
window.__room.post = POST;
dummyNoop();
function dummyNoop() { /* keeps closure ordering explicit */ }
