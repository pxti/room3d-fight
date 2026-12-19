/* ================= EXTRA INTERACTIONS: CHARACTER CUSTOMIZER, BOOMBOX, HEALTH BOTTLE ================= */

/* ---------- shared non-combat gesture state for part_05's pose evaluator ----------
   window.__act  = one-shot gesture for the LOCAL body { type, k, style }  (k 0..1 over dur)
   window.__carryK = continuous blend while carrying a prop (part_14)
   window.__sitK   = continuous blend while lounging in sofa/armchair (part_13) */
if (!window.__act || typeof window.__act !== 'object') window.__act = { type: '', k: 0, style: 0 };
else { if (typeof window.__act.type !== 'string') window.__act.type = ''; if (typeof window.__act.k !== 'number') window.__act.k = 0; if (typeof window.__act.style !== 'number') window.__act.style = 0; }
window.__carryK = 0;
window.__sitK = 0;
const POSE_ACT_TIMER = { t: 0, dur: 0, on: false };
function poseAct(type, dur, style) {
  const a = window.__act;
  const tt = type ? String(type) : '';
  a.type = tt;
  a.k = 0;
  a.style = style ? +style : 0;
  if (tt) {
    POSE_ACT_TIMER.t = 0;
    POSE_ACT_TIMER.dur = Math.max(0.05, +dur || 0.4);
    POSE_ACT_TIMER.on = true;
  } else {
    POSE_ACT_TIMER.t = 0; POSE_ACT_TIMER.dur = 0; POSE_ACT_TIMER.on = false;
  }
  return a;
}

/* ---------- customizer modal ---------- */
const custWrap = document.createElement('div');
custWrap.id = 'customizer'; custWrap.className = 'modal-root hidden';
const CUST_LABELS = {
  body: { slim: 'Slim', average: 'Average', athletic: 'Athletic', heavy: 'Heavy', buff: 'Buff' },
  hairStyle: { short: 'Short', buzz: 'Buzz', long: 'Long', bun: 'Bun', mohawk: 'Mohawk', quiff: 'Quiff', afro: 'Afro', ponytail: 'Ponytail', spiky: 'Spiky', braids: 'Braids', bald: 'Bald' },
  top: { tee: 'T-Shirt', hoodie: 'Hoodie', jacket: 'Jacket' },
  bottom: { jeans: 'Jeans', shorts: 'Shorts' },
  shoeStyle: { sneakers: 'Sneakers', canvas: 'Canvas' },
  pattern: { solid: 'Solid', stripes: 'Stripes', hoops: 'Hoops', plaid: 'Plaid', camo: 'Camo', graphic: 'Graphic' },
  faceShape: { oval: 'Oval', round: 'Round', square: 'Square', long: 'Long', heart: 'Heart' },
  eyeShape: { round: 'Round', almond: 'Almond', narrow: 'Narrow', wide: 'Wide' },
  browStyle: { natural: 'Natural', thick: 'Thick', thin: 'Thin', arched: 'Arched', angry: 'Angry' },
  expression: { neutral: 'Neutral', smile: 'Smile', grin: 'Grin', serious: 'Serious' },
  facialHair: { none: 'Clean', stubble: 'Stubble', goatee: 'Goatee', moustache: 'Moustache', full: 'Full Beard' },
  glassesStyle: { round: 'Round', square: 'Square', shades: 'Sunglasses', aviator: 'Aviator' },
  hatStyle: { none: 'None', cap: 'Cap', beanie: 'Beanie', bucket: 'Bucket', cowboy: 'Cowboy' }
};
function custOpts(list, labels) { return list.map(v => '<option value="' + v + '">' + (labels[v] || v) + '</option>').join(''); }
const CUST_SKIN_SWATCHES = ['#f6d6bd', '#e8b894', '#d49a6a', '#c48a61', '#b97a4f', '#8a5a3a', '#6b4429', '#4a2e1e'];
const CUST_HAIR_SWATCHES = ['#0e0c0b', '#2a1c14', '#4a3020', '#6d4b2c', '#9a6b3a', '#c89a55', '#d9c08a', '#8a8a8a', '#b03030', '#3a4fa0', '#6a3a9a', '#e8e6e0'];
const CUST_EYE_SWATCHES = ['#4a3221', '#2c5a8a', '#3a7a52', '#5a6670', '#7a5a2a', '#1d1f24', '#6b8f9c', '#8a6a3a'];
const CUST_PRESETS = {
  street: { hairStyle: 'short', top: 'hoodie', bottom: 'jeans', shoeStyle: 'sneakers', pattern: 'graphic', faceShape: 'oval', eyeShape: 'almond', browStyle: 'natural', expression: 'smile', facialHair: 'stubble', hatStyle: 'cap', chain: true, earrings: false, watch: false, bandana: false, mask: false, headphones: false, glasses: false, belt: true, body: 'average', height: 1.0, build: 1.0, skin: 0xc48a61, shirt: 0x2d3038, pants: 0x3d4656, shoes: 0xe8e6e0, hair: 0x1a1310, eye: 0x4a3221 },
  athlete: { hairStyle: 'buzz', top: 'tee', bottom: 'shorts', shoeStyle: 'sneakers', pattern: 'solid', faceShape: 'square', eyeShape: 'wide', browStyle: 'thick', expression: 'grin', facialHair: 'none', hatStyle: 'none', chain: true, earrings: false, watch: true, bandana: true, mask: false, headphones: true, glasses: false, belt: false, body: 'athletic', height: 1.03, build: 1.08, skin: 0x8a5a3a, shirt: 0xd9b23a, pants: 0x23252e, shoes: 0x14151a, hair: 0x161310, eye: 0x3a7a52 },
  goth: { hairStyle: 'long', top: 'jacket', bottom: 'jeans', shoeStyle: 'canvas', pattern: 'solid', faceShape: 'long', eyeShape: 'narrow', browStyle: 'thin', expression: 'serious', facialHair: 'none', hatStyle: 'none', chain: true, earrings: true, watch: false, bandana: false, mask: false, headphones: false, glasses: true, glassesStyle: 'shades', belt: true, body: 'slim', height: 1.0, build: 0.9, skin: 0xe8c8b0, shirt: 0x16161c, pants: 0x14151a, shoes: 0x111216, hair: 0x0e0c0b, eye: 0x6b8f9c },
  neon: { hairStyle: 'spiky', top: 'tee', bottom: 'jeans', shoeStyle: 'canvas', pattern: 'stripes', faceShape: 'heart', eyeShape: 'round', browStyle: 'arched', expression: 'grin', facialHair: 'none', hatStyle: 'bucket', chain: true, earrings: true, watch: true, bandana: false, mask: false, headphones: true, glasses: true, glassesStyle: 'square', belt: false, body: 'slim', height: 0.98, build: 0.95, skin: 0xb97a4f, shirt: 0x2a8a8a, pants: 0x2f2a38, shoes: 0xf2efe9, hair: 0xb03030, eye: 0x2c5a8a },
  cowboy: { hairStyle: 'quiff', top: 'jacket', bottom: 'jeans', shoeStyle: 'canvas', pattern: 'plaid', faceShape: 'square', eyeShape: 'almond', browStyle: 'thick', expression: 'smile', facialHair: 'full', hatStyle: 'cowboy', chain: false, earrings: false, watch: true, bandana: true, mask: false, headphones: false, glasses: false, belt: true, body: 'average', height: 1.02, build: 1.04, skin: 0xd49a6a, shirt: 0xc0504d, pants: 0x3d4656, shoes: 0x3e2b20, hair: 0x6d4b2c, eye: 0x4a3221 },
  cyber: { hairStyle: 'braids', top: 'jacket', bottom: 'jeans', shoeStyle: 'canvas', pattern: 'camo', faceShape: 'oval', eyeShape: 'wide', browStyle: 'angry', expression: 'serious', facialHair: 'goatee', hatStyle: 'beanie', chain: true, earrings: true, watch: true, bandana: false, mask: true, headphones: true, glasses: true, glassesStyle: 'aviator', belt: true, body: 'buff', height: 1.05, build: 1.12, skin: 0x6b4429, shirt: 0x1f8a9e, pants: 0x1f2a3a, shoes: 0x111216, hair: 0xd9c08a, eye: 0x8a6a3a }
};
custWrap.innerHTML = `
  <style>
    #customizer .cust-card{max-width:min(920px,96vw)}
    #customizer .cust-body{gap:16px}
    #customizer .cust-fields{max-height:min(64vh,540px);overflow-y:auto;padding-right:5px;scrollbar-width:thin}
    #customizer .cust-sec{grid-column:1/-1;display:flex;align-items:center;gap:8px;margin-top:3px;font-size:9px;letter-spacing:.18em;color:#9fb0c8;text-transform:uppercase}
    #customizer .cust-sec::after{content:"";flex:1;height:1px;background:rgba(255,255,255,.12)}
    #customizer .cust-presets{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}
    #customizer .cust-preset{padding:6px 9px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#e6e6e6;font:600 9px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.08em;cursor:pointer}
    #customizer .cust-preset:hover{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.34)}
    #customizer .cust-swatches{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:5px;align-items:center}
    #customizer .cust-swatches b{font-size:8px;letter-spacing:.12em;color:#9a9a9a;margin-right:3px;font-weight:600}
    #customizer .cust-swatch{width:20px;height:20px;border-radius:50%;border:1.5px solid rgba(255,255,255,.28);cursor:pointer;padding:0;box-shadow:0 1px 3px rgba(0,0,0,.4)}
    #customizer .cust-swatch:hover{transform:scale(1.12);border-color:#fff}
    #customizer .cust-field select{max-width:132px}
    #customizer .cust-note{grid-column:1/-1;font-size:9px;line-height:1.4;color:#8c8c8c}
  </style>
  <div class="modal-card cust-card">
    <div class="modal-head">
      <div><div class="modal-kicker">CHARACTER</div><div class="modal-title">Make it yours</div></div>
      <button class="modal-x" id="cust-close" aria-label="Close character editor">✕</button>
    </div>
    <div class="cust-body">
      <div class="cust-stage">
        <canvas id="cust-preview"></canvas>
        <div class="cust-stage-label">LIVE PREVIEW</div>
      </div>
      <div class="cust-fields">
        <div class="cust-sec">Presets</div>
        <div class="cust-presets">
          <button type="button" class="cust-preset" data-preset="street">STREET</button>
          <button type="button" class="cust-preset" data-preset="athlete">ATHLETE</button>
          <button type="button" class="cust-preset" data-preset="goth">GOTH</button>
          <button type="button" class="cust-preset" data-preset="neon">NEON</button>
          <button type="button" class="cust-preset" data-preset="cowboy">COWBOY</button>
          <button type="button" class="cust-preset" data-preset="cyber">CYBER</button>
        </div>
        <div class="cust-sec">Face</div>
        <label class="cust-field"><span>FACE SHAPE</span><select id="cust-faceshape">${custOpts(FACE_SHAPES, CUST_LABELS.faceShape)}</select></label>
        <label class="cust-field"><span>EYE SHAPE</span><select id="cust-eyeshape">${custOpts(EYE_SHAPES, CUST_LABELS.eyeShape)}</select></label>
        <label class="cust-field"><span>EYE COLOR</span><input type="color" id="cust-eye"></label>
        <label class="cust-field"><span>EYEBROWS</span><select id="cust-browstyle">${custOpts(BROW_STYLES, CUST_LABELS.browStyle)}</select></label>
        <label class="cust-field"><span>EXPRESSION</span><select id="cust-expression">${custOpts(EXPRESSIONS, CUST_LABELS.expression)}</select></label>
        <label class="cust-field"><span>FACIAL HAIR</span><select id="cust-facialhair">${custOpts(BEARD_STYLES, CUST_LABELS.facialHair)}</select></label>
        <label class="cust-field"><span>SKIN</span><input type="color" id="cust-skin"></label>
        <div class="cust-swatches"><b>SKIN TONES</b>${CUST_SKIN_SWATCHES.map(c => `<button type="button" class="cust-swatch" data-look="skin" data-color="${c}" style="background:${c}" aria-label="Skin ${c}"></button>`).join('')}</div>
        <div class="cust-sec">Hair &amp; Headwear</div>
        <label class="cust-field"><span>HAIR STYLE</span><select id="cust-hairstyle">${custOpts(HAIR_STYLES, CUST_LABELS.hairStyle)}</select></label>
        <label class="cust-field"><span>HAIR COLOR</span><input type="color" id="cust-hair"></label>
        <label class="cust-field"><span>HAT</span><select id="cust-hatstyle">${custOpts(HAT_STYLES, CUST_LABELS.hatStyle)}</select></label>
        <label class="cust-field"><span>EYEWEAR</span><select id="cust-glassesstyle">${custOpts(GLASSES_STYLES, CUST_LABELS.glassesStyle)}</select></label>
        <div class="cust-swatches"><b>HAIR COLORS</b>${CUST_HAIR_SWATCHES.map(c => `<button type="button" class="cust-swatch" data-look="hair" data-color="${c}" style="background:${c}" aria-label="Hair ${c}"></button>`).join('')}</div>
        <div class="cust-swatches"><b>EYE COLORS</b>${CUST_EYE_SWATCHES.map(c => `<button type="button" class="cust-swatch" data-look="eye" data-color="${c}" style="background:${c}" aria-label="Eye ${c}"></button>`).join('')}</div>
        <div class="cust-checks">
          <label class="cust-check"><input type="checkbox" id="cust-headphones"><span>Headphones</span></label>
          <label class="cust-check"><input type="checkbox" id="cust-glasses"><span>Glasses</span></label>
        </div>
        <div class="cust-sec">Body &amp; Outfit</div>
        <label class="cust-field"><span>BODY</span><select id="cust-body">${custOpts(['slim', 'average', 'athletic', 'heavy', 'buff'], CUST_LABELS.body)}</select></label>
        <label class="cust-field"><span>HEIGHT</span><input type="range" id="cust-height" min="0.86" max="1.14" step="0.01"></label>
        <label class="cust-field cust-range"><span>BUILD</span><input type="range" id="cust-build" min="0.85" max="1.2" step="0.01"></label>
        <label class="cust-field"><span>TOP</span><select id="cust-top">${custOpts(TOP_STYLES, CUST_LABELS.top)}</select></label>
        <label class="cust-field"><span>PATTERN</span><select id="cust-pattern">${custOpts(PATTERNS, CUST_LABELS.pattern)}</select></label>
        <label class="cust-field"><span>SHIRT COLOR</span><input type="color" id="cust-shirt"></label>
        <label class="cust-field"><span>BOTTOM</span><select id="cust-bottom">${custOpts(BOTTOM_STYLES, CUST_LABELS.bottom)}</select></label>
        <label class="cust-field"><span>PANTS COLOR</span><input type="color" id="cust-pants"></label>
        <label class="cust-field"><span>SHOES STYLE</span><select id="cust-shoestyle">${custOpts(SHOE_STYLES, CUST_LABELS.shoeStyle)}</select></label>
        <label class="cust-field"><span>SHOES COLOR</span><input type="color" id="cust-shoes"></label>
        <div class="cust-sec">Accessories</div>
        <div class="cust-checks">
          <label class="cust-check"><input type="checkbox" id="cust-belt"><span>Belt</span></label>
          <label class="cust-check"><input type="checkbox" id="cust-chain"><span>Chain</span></label>
          <label class="cust-check"><input type="checkbox" id="cust-earrings"><span>Earrings</span></label>
          <label class="cust-check"><input type="checkbox" id="cust-watch"><span>Watch</span></label>
          <label class="cust-check"><input type="checkbox" id="cust-bandana"><span>Bandana</span></label>
          <label class="cust-check"><input type="checkbox" id="cust-mask"><span>Face Mask</span></label>
        </div>
        <div class="cust-saved">Saved on this device and shared with everyone in the room.</div>
      </div>
    </div>
    <div class="modal-foot">
      <button class="ghost-btn" id="cust-random">SHUFFLE</button>
      <button class="primary-btn" id="cust-done">DONE</button>
    </div>
  </div>`;
document.body.appendChild(custWrap);

let custOpen = false, custPreviewReady = false, custPreviewFailed = false;
let custRenderer = null, custScene = null, custCam = null, custChar = null, custRAF = 0;
const custPoseState = { v: 0, phase: 0, grounded: true, block: false, combat: false, time: 0, seed: 2 };
let custSendTimer = 0;
const custColorInputs = { shirt: $('#cust-shirt'), pants: $('#cust-pants'), shoes: $('#cust-shoes'), hair: $('#cust-hair'), skin: $('#cust-skin'), eye: $('#cust-eye') };
const custChecks = { headphones: $('#cust-headphones'), glasses: $('#cust-glasses'), belt: $('#cust-belt'), chain: $('#cust-chain'), earrings: $('#cust-earrings'), watch: $('#cust-watch'), bandana: $('#cust-bandana'), mask: $('#cust-mask') };
const custSelects = {
  body: $('#cust-body'), hairStyle: $('#cust-hairstyle'), top: $('#cust-top'), bottom: $('#cust-bottom'), shoeStyle: $('#cust-shoestyle'),
  pattern: $('#cust-pattern'), faceShape: $('#cust-faceshape'), eyeShape: $('#cust-eyeshape'), browStyle: $('#cust-browstyle'),
  expression: $('#cust-expression'), facialHair: $('#cust-facialhair'), glassesStyle: $('#cust-glassesstyle'), hatStyle: $('#cust-hatstyle')
};
const custHeight = $('#cust-height'), custBuild = $('#cust-build');

function colorHex(v) { return '#' + (v >>> 0 & 0xffffff).toString(16).padStart(6, '0'); }
function syncCustInputs() {
  for (const k of LOOK_COLOR_KEYS) { const el = custColorInputs[k]; if (el) el.value = colorHex(PLAYER_LOOK[k]); }
  for (const k in custChecks) { const el = custChecks[k]; if (el) el.checked = !!PLAYER_LOOK[k]; }
  for (const k in custSelects) { const el = custSelects[k]; if (el) el.value = PLAYER_LOOK[k]; }
  if (custHeight) custHeight.value = String(PLAYER_LOOK.height);
  if (custBuild) custBuild.value = String(PLAYER_LOOK.build ?? 1);
}
function savePlayerLook() { try { localStorage.setItem('room3d-look', JSON.stringify(PLAYER_LOOK)); } catch (e) { } }
function pushCustLook() {
  const norm = sanitizeLook(PLAYER_LOOK);
  for (const k in norm) PLAYER_LOOK[k] = norm[k];
  applyCharacterLook(selfBody, PLAYER_LOOK);
  if (typeof applyPlayerLookToView === 'function') applyPlayerLookToView();
  if (custChar) applyCharacterLook(custChar, PLAYER_LOOK);
  savePlayerLook();
  clearTimeout(custSendTimer);
  custSendTimer = setTimeout(() => { if (mpNetActive()) mpSendState(); }, 80);
}
function applyLookFromInputs() {
  for (const k of LOOK_COLOR_KEYS) {
    const el = custColorInputs[k]; if (!el) continue;
    const v = parseInt(String(el.value).replace('#', ''), 16);
    if (Number.isFinite(v)) PLAYER_LOOK[k] = v & 0xffffff;
  }
  for (const k in custChecks) { const el = custChecks[k]; if (el) PLAYER_LOOK[k] = !!el.checked; }
  for (const k in custSelects) { const el = custSelects[k]; if (el) PLAYER_LOOK[k] = el.value; }
  if (custHeight) PLAYER_LOOK.height = Math.max(0.86, Math.min(1.14, parseFloat(custHeight.value) || 1));
  if (custBuild) PLAYER_LOOK.build = Math.max(0.85, Math.min(1.2, parseFloat(custBuild.value) || 1));
  // keep compatibility flags in sync for old clients / saved looks
  PLAYER_LOOK.cap = PLAYER_LOOK.hatStyle !== 'none';
  PLAYER_LOOK.beard = PLAYER_LOOK.facialHair !== 'none';
  pushCustLook();
}
for (const k in custColorInputs) custColorInputs[k].addEventListener('input', applyLookFromInputs);
for (const k in custChecks) custChecks[k].addEventListener('change', applyLookFromInputs);
for (const k in custSelects) custSelects[k].addEventListener('change', applyLookFromInputs);
if (custHeight) custHeight.addEventListener('input', applyLookFromInputs);
if (custBuild) custBuild.addEventListener('input', applyLookFromInputs);
custWrap.querySelectorAll('.cust-swatch').forEach(btn => {
  btn.addEventListener('click', () => {
    const k = btn.getAttribute('data-look'), c = btn.getAttribute('data-color');
    const v = parseInt(String(c).replace('#', ''), 16);
    if (LOOK_COLOR_KEYS.includes(k) && Number.isFinite(v)) { PLAYER_LOOK[k] = v & 0xffffff; syncCustInputs(); pushCustLook(); }
  });
});
function applyCustPreset(name) {
  const p = CUST_PRESETS[name]; if (!p) return false;
  const lk = sanitizeLook(Object.assign({}, DEFAULT_LOOK, PLAYER_LOOK, p));
  for (const k in lk) PLAYER_LOOK[k] = lk[k];
  syncCustInputs(); pushCustLook();
  return true;
}
custWrap.querySelectorAll('.cust-preset').forEach(btn => {
  btn.addEventListener('click', () => applyCustPreset(btn.getAttribute('data-preset')));
});

function initCustPreview() {
  if (custPreviewReady || custPreviewFailed) return;
  try {
    const canvas = $('#cust-preview');
    custRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    custRenderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    custRenderer.setClearColor(0x000000, 0);
    custRenderer.outputEncoding = THREE.sRGBEncoding;
    custRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    custRenderer.toneMappingExposure = 1.0;
    custScene = new THREE.Scene();
    custScene.environment = null;
    const hemi = new THREE.HemisphereLight(0xfff2e2, 0x2a2030, 0.62); custScene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff0dc, 1.2); key.position.set(2.2, 3.4, 2.7); custScene.add(key);
    const fill = new THREE.DirectionalLight(0xa8bcff, 0.24); fill.position.set(-2.4, 2.1, 1.7); custScene.add(fill);
    const rim = new THREE.DirectionalLight(0xffa06a, 0.65); rim.position.set(0.2, 2.7, -2.5); custScene.add(rim);
    // dark turntable disc + warm ring
    mesh(new THREE.CylinderGeometry(0.59, 0.59, 0.035, 40), new THREE.MeshStandardMaterial({ color: 0x17141e, roughness: 0.34, metalness: 0.48 }), 0, 0.0175, 0, { parent: custScene, cast: false });
    mesh(new THREE.TorusGeometry(0.63, 0.006, 6, 48), new THREE.MeshBasicMaterial({ color: 0xff9361 }), 0, 0.041, 0, { parent: custScene, rx: Math.PI / 2, cast: false });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshBasicMaterial({ map: shadowBlobTex, transparent: true, opacity: 0.5, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.043; custScene.add(blob);
    custChar = makeCharacter(PLAYER_LOOK);
    custChar.traverse(o => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => { if (m && m.isMeshStandardMaterial && !(m.userData && m.userData.sharedMat)) m.envMapIntensity = 0.3; });
    });
    custChar.rotation.y = Math.PI;
    custChar.position.y = 0.037;
    custScene.add(custChar);
    custCam = new THREE.PerspectiveCamera(32, 0.78, 0.1, 10);
    custCam.position.set(0, 1.15, 4.2);
    custCam.lookAt(0, 0.95, 0);
    custPreviewReady = true;
  } catch (err) {
    custPreviewFailed = true;
    console.warn('Character preview unavailable', err);
    const stage = $('#cust-preview'); if (stage) stage.style.display = 'none';
    const label = custWrap.querySelector('.cust-stage-label'); if (label) label.textContent = 'PREVIEW UNAVAILABLE';
  }
}
function resizeCustPreview() {
  if (!custPreviewReady || !custRenderer) return;
  const c = $('#cust-preview'); if (!c) return;
  const w = c.clientWidth, h = c.clientHeight;
  if (w < 2 || h < 2) return;
  custRenderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  custRenderer.setSize(w, h, false);
  custCam.aspect = w / h; custCam.updateProjectionMatrix();
}
function custLoop(now) {
  if (!custOpen) { custRAF = 0; return; }
  const t = now / 1000;
  if (custChar) {
    custChar.rotation.y = Math.PI + Math.sin(t * 0.46) * 0.42;
    custChar.position.y = 0.037 + Math.sin(t * 1.08) * 0.003;
    if (typeof poseCharacter === 'function') {
      custPoseState.time = t;
      poseCharacter(custChar, custPoseState);
    }
  }
  if (custRenderer && custScene && custCam) custRenderer.render(custScene, custCam);
  custRAF = requestAnimationFrame(custLoop);
}
function openCustomizer() {
  if (typeof poseAct === 'function') poseAct('use', 0.55);
  if (!boomWrap.classList.contains('hidden')) closeBoombox();
  custOpen = true;
  syncCustInputs();
  custWrap.classList.remove('hidden');
  updateModalClass();
  initCustPreview();
  if (custPreviewFailed) { const c = $('#cust-preview'); if (c) c.style.display = 'none'; }
  requestAnimationFrame(() => { resizeCustPreview(); if (!custRAF) custRAF = requestAnimationFrame(custLoop); });
  if (!IS_MOBILE) setTimeout(() => { const d = $('#cust-done'); if (d) d.focus(); }, 80);
}
function closeCustomizer() {
  custOpen = false;
  custWrap.classList.add('hidden');
  updateModalClass();
  if (custRAF) { cancelAnimationFrame(custRAF); custRAF = 0; }
}
function randomizeLook() {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shirt = [0x3b6ea8, 0x2e8b57, 0xc0504d, 0x8064a2, 0xe07b39, 0x1f8a9e, 0xd8b64a, 0xd16a9a, 0x2d3038, 0xf2efe9, 0x8a3a2e, 0xc94f7a];
  const pants = [0x23252e, 0x1a1c24, 0x32343e, 0x3d4656, 0x4c3b2e, 0x232c23, 0x2f2a38, 0x3a3a3a, 0x555a66, 0x2f3f5a];
  const skins = [0xf6d6bd, 0xf1c6a4, 0xe8b894, 0xd49a6a, 0xc98f68, 0xb97a4f, 0x9a6a48, 0x8a583c, 0x7a4a2d, 0x5f3c2a, 0x4a2e1e];
  const hairs = [0x1a1310, 0x2a1c14, 0x4a3020, 0x6d4b2c, 0x9a6b3a, 0xc89a55, 0x1f242a, 0x6b6b6b, 0xd9b06a, 0xb03030, 0x3a4fa0, 0x6a3a9a, 0xe8e6e0];
  const eyes = [0x4a3221, 0x2c5a8a, 0x3a7a52, 0x5a6670, 0x7a5a2a, 0x1d1f24, 0x6b8f9c, 0x8a6a3a];
  const hat = pick(['none', 'none', 'cap', 'beanie', 'bucket', 'cowboy']);
  const facialHair = pick(['none', 'none', 'none', 'stubble', 'goatee', 'moustache', 'full']);
  PLAYER_LOOK.skin = pick(skins); PLAYER_LOOK.shirt = pick(shirt); PLAYER_LOOK.pants = pick(pants);
  PLAYER_LOOK.shoes = pick([0x14151a, 0x2a2c33, 0x3e2b20, 0xdddad2, 0x5c2e2e, 0x2f4a3a, 0xcfd2d8, 0x111216]);
  PLAYER_LOOK.hair = pick(hairs); PLAYER_LOOK.eye = pick(eyes);
  PLAYER_LOOK.headphones = Math.random() < 0.42; PLAYER_LOOK.glasses = Math.random() < 0.38;
  PLAYER_LOOK.glassesStyle = pick(GLASSES_STYLES);
  PLAYER_LOOK.hatStyle = hat; PLAYER_LOOK.cap = hat !== 'none';
  PLAYER_LOOK.facialHair = facialHair; PLAYER_LOOK.beard = facialHair !== 'none';
  PLAYER_LOOK.belt = Math.random() < 0.78;
  PLAYER_LOOK.chain = Math.random() < 0.34; PLAYER_LOOK.earrings = Math.random() < 0.28;
  PLAYER_LOOK.watch = Math.random() < 0.28; PLAYER_LOOK.bandana = Math.random() < 0.18; PLAYER_LOOK.mask = Math.random() < 0.14;
  PLAYER_LOOK.body = pick(Object.keys(BODY_TYPES)); PLAYER_LOOK.build = Math.round((0.88 + Math.random() * 0.26) * 100) / 100;
  PLAYER_LOOK.hairStyle = pick(HAIR_STYLES); PLAYER_LOOK.top = pick(TOP_STYLES); PLAYER_LOOK.bottom = pick(BOTTOM_STYLES);
  PLAYER_LOOK.shoeStyle = pick(SHOE_STYLES); PLAYER_LOOK.pattern = pick(PATTERNS);
  PLAYER_LOOK.faceShape = pick(FACE_SHAPES); PLAYER_LOOK.eyeShape = pick(EYE_SHAPES);
  PLAYER_LOOK.browStyle = pick(BROW_STYLES); PLAYER_LOOK.expression = pick(EXPRESSIONS);
  PLAYER_LOOK.height = Math.round((0.90 + Math.random() * 0.19) * 100) / 100;
  syncCustInputs(); pushCustLook();
}
$('#cust-close').addEventListener('click', closeCustomizer);
$('#cust-done').addEventListener('click', closeCustomizer);
$('#cust-random').addEventListener('click', randomizeLook);
custWrap.addEventListener('pointerdown', e => { if (e.target === custWrap) closeCustomizer(); });
addEventListener('resize', () => { if (custOpen) resizeCustPreview(); });


/* ---------- boombox modal + audio ---------- */
const boomWrap = document.createElement('div');
boomWrap.id = 'boombox-modal'; boomWrap.className = 'modal-root hidden';
boomWrap.innerHTML = `
  <div class="modal-card boom-card">
    <div class="modal-head">
      <div><div class="modal-kicker">BOOMBOX</div><div class="modal-title">Sixty seconds of noise</div></div>
      <button class="modal-x" id="boom-close" aria-label="Close boombox">✕</button>
    </div>
    <div class="boom-body">
      <div class="boom-icon">♫</div>
      <label class="boom-label" for="boom-url">VIDEO / AUDIO LINK</label>
      <div class="boom-inputrow"><input id="boom-url" type="url" placeholder="YouTube, Vimeo or a direct video/audio link" autocomplete="off" spellcheck="false"><button class="primary-btn" id="boom-play">PLAY 60s</button></div>
      <div class="boom-hint">Leave the link empty and press PLAY 60s for the built-in ROOM FM beat, or press RADIO 60s. You can also paste a YouTube, Vimeo, or direct video/audio link (mp4, webm, mp3, ogg, wav, m4a). The room hears it for 60 seconds.</div>
      <div id="boom-status" class="boom-status">No music playing.</div>
    </div>
    <div class="modal-foot">
      <button class="primary-btn" id="boom-radio">♫ RADIO 60s</button>
      <button class="ghost-btn" id="boom-stop">STOP</button>
      <button class="primary-btn" id="boom-done">CLOSE</button>
    </div>
  </div>`;
document.body.appendChild(boomWrap);

const MUSIC = { audio: null, node: null, kind: '', timer: 0, playing: false, loading: false, url: '', by: '', byMe: false, endAt: 0, radio: false };
const RADIO_URL = 'radio://room-fm';
function parseMediaSource(raw) {
  const clean = sanitizeAudioUrl(raw);
  if (!clean) return null;
  let u; try { u = new URL(clean); } catch (e) { return null; }
  const host = u.hostname.replace(/^www\./i, '').toLowerCase();
  let id = '';
  if (/(^|\.)youtube\.com$/.test(host)) {
    if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
    else { const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{6,})/); if (m) id = m[1]; }
    if (/^[A-Za-z0-9_-]{6,}$/.test(id)) return { kind: 'youtube', id, embed: 'https://www.youtube.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0&modestbranding=1' };
  }
  if (host === 'youtu.be') {
    id = u.pathname.split('/').filter(Boolean)[0] || '';
    if (/^[A-Za-z0-9_-]{6,}$/.test(id)) return { kind: 'youtube', id, embed: 'https://www.youtube.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0&modestbranding=1' };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = u.pathname.match(/(\d{5,})/);
    if (m) return { kind: 'vimeo', id: m[1], embed: 'https://player.vimeo.com/video/' + m[1] + '?autoplay=1' };
  }
  return { kind: 'media', url: clean };
}
let boomNotice = '', musicUiT = 0, lastSitLabel = '';
const boomInput = $('#boom-url'), boomStatus = $('#boom-status');

function extraSend(msg) {
  if (!mpNetActive()) return false;
  if (MP.isHost) mpRelay(msg, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  return true;
}
function sanitizeAudioUrl(raw) {
  let v = String(raw || '').trim();
  if (!v || v.length > 600) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v) && v[0] !== '/') v = 'https://' + v;
  try {
    const u = new URL(v, location.href);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.href;
  } catch (e) { return ''; }
}
function trackLabel(url) {
  if (url === RADIO_URL) return 'ROOM FM';
  try {
    const u = new URL(url);
    const p = decodeURIComponent((u.pathname.split('/').filter(Boolean).pop() || '')).replace(/\.[a-z0-9]{2,5}$/i, '');
    return p || u.hostname;
  } catch (e) { return 'audio'; }
}
function setBoomNotice(text) { boomNotice = text || ''; updateBoomUI(); }
function updateBoomUI() {
  const el = boomStatus; if (!el) return;
  if (MUSIC.loading) { el.textContent = 'Starting…'; return; }
  if (MUSIC.playing) {
    const secs = Math.max(0, Math.ceil((MUSIC.endAt - performance.now()) / 1000));
    const who = MUSIC.byMe ? 'you' : (MUSIC.by || 'someone');
    el.textContent = `Now playing: ${trackLabel(MUSIC.url)} · by ${who} · ${secs}s left`;
    return;
  }
  el.textContent = boomNotice || 'No music playing.';
}
function setLedMode(playing) {
  const m = BOOMBOX.ledMat; if (!m) return;
  if (playing) { m.color.setHex(0x4a1b0b); m.emissive.setHex(0xff6b2e); }
  else { m.color.setHex(0x16354f); m.emissive.setHex(0x2b8fff); }
  m.emissiveIntensity = playing ? 1.0 : 0.12;
}
function stopMusic(announce) {
  const was = MUSIC.playing || MUSIC.loading || !!MUSIC.audio || !!MUSIC.node;
  clearTimeout(MUSIC.timer); MUSIC.timer = 0;
  const audio = MUSIC.audio, node = MUSIC.node;
  MUSIC.audio = null; MUSIC.node = null; MUSIC.kind = ''; MUSIC.playing = false; MUSIC.loading = false; MUSIC.url = ''; MUSIC.byMe = false; MUSIC.endAt = 0;
  if (typeof radioStop === 'function') radioStop(); MUSIC.radio = false;
  if (audio) {
    audio.onended = null; audio.onerror = null;
    try { audio.pause(); } catch (e) { }
    try { audio.removeAttribute('src'); audio.load(); } catch (e) { }
  }
  if (node && node.parentNode) node.parentNode.removeChild(node);
  boomNotice = ''; setLedMode(false); updateBoomUI();
  if (announce && was) extraSend({ t: 'music', act: 'stop' });
}
function playerBy() { return (($('#mp-name') && $('#mp-name').value.trim()) || MP.name || 'Player').slice(0, 12); }
function startMusicFromInput() {
  const raw = (boomInput.value || '').trim();
  boomNotice = '';
  if (!raw) { startMusicLocal(RADIO_URL, playerBy(), true); return; }
  const clean = sanitizeAudioUrl(raw);
  if (!clean) { setBoomNotice('That link was not valid. Clear the field to play the built-in ROOM FM radio.'); return; }
  try { localStorage.setItem('room3d-music-url', clean); } catch (e) { }
  boomInput.value = clean;
  startMusicLocal(clean, playerBy(), true);
}
function startRadioFromButton() { boomNotice = ''; startMusicLocal(RADIO_URL, playerBy(), true); }
async function startMusicLocal(url, by, announce) {
  if (url === RADIO_URL) {
    stopMusic(false);
    MUSIC.url = RADIO_URL; MUSIC.by = by || 'Someone'; MUSIC.byMe = !!announce; MUSIC.loading = false; MUSIC.playing = true; MUSIC.kind = 'radio'; MUSIC.radio = true; MUSIC.endAt = performance.now() + 60000;
    const rtok = MUSIC.token = (MUSIC.token || 0) + 1;
    clearTimeout(MUSIC.timer);
    MUSIC.timer = setTimeout(() => { if (MUSIC.token === rtok) stopMusic(false); }, 60000);
    if (typeof radioStart === 'function') radioStart();
    setLedMode(true); updateBoomUI();
    if (announce) extraSend({ t: 'music', act: 'play', url: RADIO_URL, by: MUSIC.by });
    return true;
  }
  const clean = sanitizeAudioUrl(url);
  const src = parseMediaSource(clean);
  if (!src) {
    if (!announce) setBoomNotice('That video link was not valid.');
    return false;
  }
  stopMusic(false);
  MUSIC.url = clean; MUSIC.by = by || 'Someone'; MUSIC.byMe = !!announce; MUSIC.loading = true; MUSIC.endAt = 0; MUSIC.kind = src.kind;
  updateBoomUI();
  let failed = false;
  const startTimer = (token) => {
    if (MUSIC.token !== token) return;
    MUSIC.loading = false; MUSIC.playing = true; MUSIC.endAt = performance.now() + 60000;
    clearTimeout(MUSIC.timer);
    MUSIC.timer = setTimeout(() => { if (MUSIC.token === token) stopMusic(false); }, 60000);
    setLedMode(true); updateBoomUI();
    if (announce) extraSend({ t: 'music', act: 'play', url: clean, by: MUSIC.by });
  };
  const token = MUSIC.token = (MUSIC.token || 0) + 1;
  if (src.kind === 'youtube' || src.kind === 'vimeo') {
    // embedded player (iframe); audio comes from the player itself
    const iframe = document.createElement('iframe');
    iframe.src = src.embed;
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    iframe.setAttribute('frameborder', '0');
    iframe.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;border:0;z-index:-1;';
    iframe.addEventListener('error', () => { if (MUSIC.token === token) { stopMusic(false); setBoomNotice('EMBED FAILED — TRY ANOTHER LINK'); } }, { once: true });
    document.body.appendChild(iframe);
    MUSIC.node = iframe;
    startTimer(token);
    return true;
  }
  // direct video or audio file: a <video> element handles both (mp4, webm, mp3, ogg, wav, m4a…)
  const media = document.createElement('video');
  media.src = clean; media.preload = 'auto'; media.volume = 0.55; media.playsInline = true; media.setAttribute('playsinline', '');
  media.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1;';
  MUSIC.audio = media; MUSIC.node = media;
  document.body.appendChild(media);
  let fl = false;
  media.addEventListener('error', () => {
    if (MUSIC.audio !== media) return;
    fl = true; failed = true;
    const msg = 'MEDIA LINK FAILED — TRY ANOTHER VIDEO OR AUDIO LINK';
    stopMusic(false); setBoomNotice(msg); showToast(msg, false);
  }, { once: true });
  media.onended = () => { if (MUSIC.audio === media && !fl) stopMusic(false); };
  try { await media.play(); }
  catch (err) {
    if (MUSIC.audio === media && !fl) {
      stopMusic(false);
      const blocked = err && (err.name === 'NotAllowedError' || err.name === 'AbortError');
      const msg = blocked ? 'MUSIC BLOCKED — TAP THE ROOM TO ALLOW AUDIO' : 'MEDIA LINK FAILED — TRY ANOTHER VIDEO OR AUDIO LINK';
      setBoomNotice(msg);
      showToast(msg, false);
    }
    return false;
  }
  if (MUSIC.audio !== media || failed) return false;
  startTimer(token);
  return true;
}
function handleMusicMsg(d) {
  if (d.act === 'play') {
    boomNotice = '';
    startMusicLocal(d.url, d.by || 'Someone', false);
  } else if (d.act === 'stop') {
    stopMusic(false);
  }
}
function openBoombox() {
  if (typeof poseAct === 'function') poseAct('use', 0.55);
  if (custOpen) closeCustomizer();
  if (!boomInput.value) { try { boomInput.value = localStorage.getItem('room3d-music-url') || ''; } catch (e) { } }
  boomWrap.classList.remove('hidden');
  updateModalClass();
  if (document.pointerLockElement) document.exitPointerLock();
  updateBoomUI();
  if (!IS_MOBILE) setTimeout(() => boomInput.focus(), 80);
}
function closeBoombox() { boomWrap.classList.add('hidden'); updateModalClass(); }
$('#boom-close').addEventListener('click', closeBoombox);
$('#boom-done').addEventListener('click', closeBoombox);
$('#boom-play').addEventListener('click', startMusicFromInput);
$('#boom-radio').addEventListener('click', startRadioFromButton);
$('#boom-stop').addEventListener('click', () => { stopMusic(true); setBoomNotice('No music playing.'); });
boomInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); startMusicFromInput(); } });
boomWrap.addEventListener('pointerdown', e => { if (e.target === boomWrap) closeBoombox(); });

let boomWorld = null;
function boomboxWorldPos() {
  if (!BOOMBOX.group) return null;
  if (!boomWorld) { boomWorld = new THREE.Vector3(); BOOMBOX.group.getWorldPosition(boomWorld); }
  return boomWorld;
}
function nearBoombox() {
  const p = boomboxWorldPos(); if (!p) return false;
  const dx = player.x - p.x, dy = (player.y + eyeH) - p.y, dz = player.z - p.z;
  return Math.hypot(dx, dy, dz) < 1.75 && lookingAt(p.x, p.y + 0.18, p.z, 0.72);
}
function boomboxPrompt() {
  if (!nearBoombox()) return '';
  return IS_MOBILE ? 'TAP MUSIC — BOOMBOX' : 'E — BOOMBOX';
}
function interactBoombox() {
  if (!nearBoombox()) return false;
  openBoombox();
  return true;
}

/* ---------- once-per-round health bottle ---------- */
const HEAL = { spawned: false, used: false, active: false, idx: -1, x: 0, y: 0, z: 0, liquid: null, liquidMat: null, visual: null, glowMat: null, glow: null, tag: null };
function bottleWorldPos(idx) {
  const g = BOTTLE_PROPS[idx]; if (!g) return null;
  const p = new THREE.Vector3(); g.getWorldPosition(p); return p;
}
function removeHealVisual() {
  if (HEAL.liquid) {
    if (HEAL.liquid.parent) HEAL.liquid.parent.remove(HEAL.liquid);
    try { HEAL.liquid.geometry.dispose(); } catch (e) { }
    HEAL.liquid = null;
  }
  if (HEAL.liquidMat) { try { HEAL.liquidMat.dispose(); } catch (e) { } HEAL.liquidMat = null; }
  if (HEAL.visual) {
    scene.remove(HEAL.visual);
    if (HEAL.glowMat) { try { HEAL.glowMat.dispose(); } catch (e) { } }
    if (HEAL.tag && HEAL.tag.material) {
      try { if (HEAL.tag.material.map) HEAL.tag.material.map.dispose(); } catch (e) { }
      try { HEAL.tag.material.dispose(); } catch (e) { }
    }
  }
  HEAL.visual = null; HEAL.glowMat = null; HEAL.glow = null; HEAL.tag = null; HEAL.active = false;
}
function resetHeal() {
  removeHealVisual();
  HEAL.spawned = false; HEAL.used = false; HEAL.idx = -1; HEAL.x = 0; HEAL.y = 0; HEAL.z = 0;
}
function hideHealBottle() { removeHealVisual(); }
function drawHealBottle(msg) {
  removeHealVisual();
  const idx = msg.idx | 0, bottle = BOTTLE_PROPS[idx]; if (!bottle) return;
  const pos = bottleWorldPos(idx); if (!pos) return;
  const lm = mat({ color: 0xff2633, roughness: 0.22, metalness: 0.04, transparent: true, opacity: 0.92, emissive: 0x7a0000, emissiveIntensity: 0.9 });
  const liquid = mesh(new THREE.CylinderGeometry(0.029, 0.031, 0.13, 14), lm, 0, 0.082, 0, { parent: bottle, cast: false });
  const vis = new THREE.Group(); vis.position.set(pos.x, pos.y + 0.26, pos.z); scene.add(vis);
  const glowMat = new THREE.SpriteMaterial({ map: dustTex, color: 0xff4958, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const glow = new THREE.Sprite(glowMat); glow.scale.set(0.55, 0.55, 1); vis.add(glow);
  const tag = weaponTag('HEALTH +100', 0xff5a5a); tag.position.set(0, 0.42, 0); tag.scale.multiplyScalar(0.84); vis.add(tag);
  HEAL.used = false; HEAL.idx = idx; HEAL.x = pos.x; HEAL.y = pos.y; HEAL.z = pos.z; HEAL.active = true;
  HEAL.liquid = liquid; HEAL.liquidMat = lm; HEAL.visual = vis; HEAL.glowMat = glowMat; HEAL.glow = glow; HEAL.tag = tag;
}
function applyHealMsg(d) {
  if (!d || d.t !== 'heal') return;
  if (d.act === 'spawn') {
    HEAL.spawned = true; HEAL.used = false;
    drawHealBottle(d);
    showToast('HEALTH BOTTLE — GRAB IT!', 'heal');
  } else if (d.act === 'take') {
    if (HEAL.used) return;
    HEAL.used = true;
    hideHealBottle();
    if (d.i === MP.myId) {
      if (!FIGHT.dead) {
        const before = FIGHT.hp;
        FIGHT.hp = Math.min(maxHpVal(), FIGHT.hp + 100);
        if (typeof sfx === 'function') sfx('heal');
        showToast(FIGHT.hp > before ? 'HEALTH BOTTLE · +100 HP' : 'HEALTH BOTTLE · ALREADY FULL', 'heal');
        if (FIGHT.hp > before && mpNetActive()) mpSendState();
      }
    } else if (d.n) {
      showToast(String(d.n).toUpperCase() + ' GRABBED THE HEALTH BOTTLE', false);
    }
  }
}
function hostHealTick() {
  if (!HEAL.spawned) {
    const lowHp = 0.1 * maxHpVal();
    let low = (!FIGHT.dead && FIGHT.hp > 0 && FIGHT.hp <= lowHp);
    if (!low) MP.remotes.forEach(r => { if (r.isBot) return; const t = r.tgt; if (t && !t.dead && t.hp > 0 && t.hp <= lowHp) low = true; });
    if (!low || !BOTTLE_PROPS.length) return;
    const idx = Math.floor(Math.random() * BOTTLE_PROPS.length);
    const p = bottleWorldPos(idx); if (!p) return;
    const msg = { t: 'heal', act: 'spawn', idx, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) };
    extraSend(msg);
    applyHealMsg(msg);
    return;
  }
  if (!HEAL.active) return;
  let winner = null, best = 0.98;
  if (!FIGHT.dead && FIGHT.hp > 0) {
    const d = Math.hypot(player.x - HEAL.x, player.z - HEAL.z);
    if (d < best) { best = d; winner = MP.myId; }
  }
  MP.remotes.forEach((r, id) => {
    if (r.isBot || !r.tgt || r.tgt.dead) return;
    const d = Math.hypot(r.cur.x - HEAL.x, r.cur.z - HEAL.z);
    if (d < best) { best = d; winner = id; }
  });
  if (!winner) return;
  const name = winner === MP.myId ? (MP.name || 'Player') : ((MP.remotes.get(winner) || {}).name || 'Player');
  const msg = { t: 'heal', act: 'take', i: winner, n: name };
  extraSend(msg);
  applyHealMsg(msg);
}
function debugSpawnHeal() {
  if (!BOTTLE_PROPS.length) return null;
  const idx = Math.floor(Math.random() * BOTTLE_PROPS.length);
  const p = bottleWorldPos(idx); if (!p) return null;
  const msg = { t: 'heal', act: 'spawn', idx, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) };
  HEAL.spawned = true; HEAL.used = false;
  applyHealMsg(msg);
  return msg;
}
function handleExtraMsg(d) {
  if (!d || typeof d !== 'object') return false;
  if (d.t === 'heal') { applyHealMsg(d); return true; }
  if (d.t === 'music') { handleMusicMsg(d); return true; }
  return false;
}

/* ---------- modal state + keyboard ---------- */
function anyModalOpen() {
  return !custWrap.classList.contains('hidden') || !boomWrap.classList.contains('hidden');
}
function updateModalClass() { document.body.classList.toggle('modal-open', anyModalOpen()); }
addEventListener('keydown', e => {
  if (!anyModalOpen()) return;
  if (e.key === 'Escape') { closeCustomizer(); closeBoombox(); }
});

/* ---------- per-frame extra tick ---------- */
frameHooks.push((dt) => {
  // shared non-combat gesture timer: advances window.__act.k 0->1 over dur, clears at end (no allocations)
  if (POSE_ACT_TIMER.on) {
    POSE_ACT_TIMER.t += dt;
    if (POSE_ACT_TIMER.t >= POSE_ACT_TIMER.dur) {
      POSE_ACT_TIMER.t = 0; POSE_ACT_TIMER.dur = 0; POSE_ACT_TIMER.on = false;
      window.__act.type = ''; window.__act.k = 0; window.__act.style = 0;
    } else {
      window.__act.k = POSE_ACT_TIMER.t / POSE_ACT_TIMER.dur;
    }
  }
  // boombox LED pulse
  if (BOOMBOX.ledMat) {
    if (MUSIC.playing || MUSIC.loading) {
      BOOMBOX.ledMat.emissiveIntensity = 0.85 + Math.abs(Math.sin(totalT * 8.2)) * 0.7;
    }
  }
  // boombox modal countdown
  if ((MUSIC.playing || MUSIC.loading) && !boomWrap.classList.contains('hidden')) {
    musicUiT -= dt;
    if (musicUiT <= 0) { musicUiT = 0.25; updateBoomUI(); }
  }
  // health bottle pulse and teardown outside live rounds
  if (HEAL.active) {
    if (HEAL.glowMat) HEAL.glowMat.opacity = 0.42 + 0.18 * Math.sin(totalT * 5.2);
    if (HEAL.visual) HEAL.visual.position.y = HEAL.y + 0.26 + Math.sin(totalT * 2.1) * 0.008;
    if (FIGHT.round.st !== 'live') hideHealBottle();
  }
  if ((MP.isHost || (typeof botHostActive === 'function' && botHostActive())) && FIGHT.round.st === 'live') hostHealTick();
});

/* ---------- debug hooks ---------- */
window.__extras = {
  openCustomizer, closeCustomizer, openBoombox, closeBoombox, PLAYER_LOOK, MUSIC, HEAL, BOTTLE_PROPS,
  startMusicLocal, stopMusic, applyHealMsg, debugSpawnHeal, hostHealTick, anyModalOpen, poseAct,
  applyPreset: applyCustPreset, PRESETS: CUST_PRESETS, randomizeLook
};
