/* ================= POST-PROCESSING (bloom + grade + grain + CA + vignette) + IBL ================= */
let composer = null, bloomPass = null, finalPass = null;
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

/* --- image-based lighting: capture the finished room into a cube map once, PMREM it for PBR reflections --- */
try {
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cubeCam = new THREE.CubeCamera(0.05, 30, cubeRT);
  cubeCam.position.set(0.05, 1.30, 0.15);
  scene.add(cubeCam);
  const sunC = sun.castShadow; sun.castShadow = false;   // don't re-render the 2048 shadow map 6x
  cubeCam.update(renderer, scene);
  sun.castShadow = sunC;
  scene.remove(cubeCam);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromCubemap(cubeRT.texture);
  scene.environment = envRT.texture;
  scene.traverse(o => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach(m => { if (m && m.isMeshStandardMaterial) { m.envMapIntensity = m.metalness > 0.5 ? 1.55 : 0.72; m.needsUpdate = true; } });
  });
  pmrem.dispose();
} catch (err) { console.warn('IBL setup failed', err); }

/* --- custom final pass: radial chromatic aberration, ACES Filmic tone mapping, grade, vignette, grain --- */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uGrain: { value: 0.010 }, uVig: { value: 0.27 }, uCA: { value: 0.0007 }, uSat: { value: 1.09 }, uCon: { value: 1.10 }, uExp: { value: 1.00 }, uSharp: { value: 0.42 }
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
      col = mix(col, col * vec3(0.92, 0.99, 1.08), (1.0 - smoothstep(0.0, 0.44, l)) * 0.15);
      col = mix(col, col * vec3(1.06, 1.01, 0.92), smoothstep(0.54, 1.0, l) * 0.11);
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * uCon + 0.5;
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
      col = max(col, 0.0);
      // gentle black lift (cool) so shadows keep detail
      col = col * 0.988 + vec3(0.007, 0.009, 0.013);
      float v = smoothstep(0.96, 0.24, sqrt(r2) * 1.28);
      col *= mix(1.0 - uVig, 1.0, v);
      float g = hash(uv * uRes + fract(uTime * 7.3) * 91.7) - 0.5;
      col += g * uGrain * (0.4 + 0.6 * (1.0 - l));
      col += (hash(uv * uRes + 17.3) - 0.5) / 255.0;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`
};

if (POST.available) {
  const dbs = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(dbs.x, dbs.y, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    samples: renderer.capabilities.isWebGL2 ? (IS_MOBILE ? 2 : 4) : 0
  });
  composer = new THREE.EffectComposer(renderer, rt);
  composer.setPixelRatio(1); composer.setSize(dbs.x, dbs.y);
  composer.addPass(new THREE.RenderPass(scene, camera));
  bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(dbs.x, dbs.y), 0.46, 0.60, 0.82);
  composer.addPass(bloomPass);
  finalPass = new THREE.ShaderPass(FinalGradeShader);
  finalPass.uniforms.uRes.value.set(dbs.x, dbs.y);
  finalPass.renderToScreen = true;
  composer.addPass(finalPass);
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
  }
  sun.castShadow = high;
  const sm = high ? 4096 : 1024;
  if (sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  if (typeof dustPts !== 'undefined') dustPts.visible = high;
  if (typeof winBeam !== 'undefined') winBeam.visible = high;
  document.body.classList.toggle('lowquality', !high);
  const btn = document.getElementById('mp-quality');
  if (btn) btn.textContent = 'QUALITY · ' + (high ? 'HIGH' : 'LOW');
  if (persist) { try { localStorage.setItem('room3d-quality', high ? 'high' : 'low'); } catch (e) { } }
  if (!quiet && typeof showToast === 'function') showToast(high ? 'QUALITY · HIGH' : 'QUALITY · LOW', false);
}
if (POST.available) applyQuality(QUALITY.high, false, true);
renderFn = () => {
  if (POST.on && composer) {
    finalPass.uniforms.uTime.value = totalT;
    composer.render();
  } else renderer.render(scene, camera);
};
globalThis.__post = { get on() { return POST.on; }, get available() { return POST.available; }, get quality() { return QUALITY.high; }, get composer() { return composer; }, get bloom() { return bloomPass; }, get final() { return finalPass; }, setQuality: (h) => applyQuality(h) };
addEventListener('resize', () => {
  if (!(POST.on && composer)) return;
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  composer.setPixelRatio(1); composer.setSize(s.x, s.y);
  if (finalPass) finalPass.uniforms.uRes.value.set(s.x, s.y);
});
window.__room.setPost = v => { POST.on = !!v; };
window.__room.post = POST;
dummyNoop();
function dummyNoop() { /* keeps closure ordering explicit */ }
