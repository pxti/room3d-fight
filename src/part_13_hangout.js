/* ================= HANGOUT EXTENSION: MOOD PRESETS, TV CHANNELS, LIGHT SWITCH, SOFA LOUNGE, ENERGY DRINKS, WAVE EMOTE =================
   Self-contained part loaded last. Everything hangs off existing globals; interactive bits are exposed on
   window.__mood / window.__hangout. Coordinates inside livingG are UNSCALED local room units (x -3..3,
   z 2.0..7.2, y 0..2.6); player.x/z are SCALED world coordinates (local * WORLD_SCALE = 1.25).
   Hotkeys: E = context interaction (TV / wall switch / sit / stand), Z = quick wave emote. */

const hgK = WORLD_SCALE;
const hgPromptEl = document.getElementById('prompt');

/* =====================================================================================
   1. MOOD PRESETS (smooth per-frame lerp of existing light multipliers / tints + exposure)
   ===================================================================================== */
// multiplier slots: 0 hemi, 1 amb, 2 directional (sun+bounce), 3 fill point lights, 4 window spot,
//                   5 lamp (lampLight+lampSpot), 6 red LED lights, 7 living-room lights (in livingG), 8 other
const HG_PRESET_DEFS = [
  { key: 'chill', name: 'CHILL HANGOUT', mul: [0.90, 1.00, 0.40, 0.80, 0.55, 1.15, 0.60, 0.95, 0.85], tint: [1.10, 1.00, 0.85], exp: 0.99 },
  { key: 'fight', name: 'FIGHT MODE', mul: [1.25, 1.10, 1.00, 1.15, 1.25, 0.95, 2.00, 1.05, 1.10], tint: [0.86, 0.95, 1.15], exp: 1.07 },
  { key: 'night', name: 'LATE NIGHT DIM', mul: [0.25, 0.40, 0.10, 0.25, 0.15, 0.30, 0.40, 0.35, 0.30], tint: [0.78, 0.90, 1.12], exp: 0.72 },
  { key: 'party', name: 'PARTY · BOOMBOX PULSE', mul: [0.55, 0.75, 0.20, 0.45, 0.35, 0.70, 0.90, 1.05, 0.80], tint: [0.95, 0.90, 1.12], exp: 0.98 }
];
let hgMoodIdx = 0;
const hgMoodM = new Float64Array(9), hgMoodTgtM = new Float64Array(9);
const hgMoodT = new Float64Array(3), hgMoodTgtT = new Float64Array(3);
let hgMoodExp = 1, hgMoodTgtExp = 1;
for (let i = 0; i < 9; i++) { hgMoodM[i] = HG_PRESET_DEFS[0].mul[i]; hgMoodTgtM[i] = hgMoodM[i]; }
for (let i = 0; i < 3; i++) { hgMoodT[i] = HG_PRESET_DEFS[0].tint[i]; hgMoodTgtT[i] = hgMoodT[i]; }
hgMoodExp = hgMoodTgtExp = HG_PRESET_DEFS[0].exp;

let livingHallLight = true;     // wall switch boolean for the living-room light group
let hgLivingK = 1;              // smoothed 0..1 multiplier applied to livingG lights

// TV point light (created here so the light collector can skip it)
const hgTvLight = new THREE.PointLight(0xbfd8ff, 0, 4.6, 2);
hgTvLight.position.set(0.70, 1.46, 2.36);
livingG.add(hgTvLight);

const hgLightRecs = [];
(function hgCollectLights() {
  const isLiving = (o) => { let p = o.parent; while (p) { if (p === livingG) return true; p = p.parent; } return false; };
  const wrapIntensity = (light) => {
    const box = { raw: light.intensity, mul: 1 };
    Object.defineProperty(light, 'intensity', {
      configurable: true, enumerable: true,
      get() { return box.raw * box.mul; },
      set(v) { box.raw = v; }
    });
    return box;
  };
  scene.traverse((o) => {
    if (!o.isLight || o === hgTvLight) return;
    let cat = -1;
    let wrap = false;
    if (o.isHemisphereLight) cat = 0;
    else if (o.isAmbientLight) cat = 1;
    else if (o.isDirectionalLight) cat = 2;
    else if (o.isSpotLight) {
      if (o === lampSpot) cat = 5;
      else if (isLiving(o)) cat = 7;
      else cat = 4;
    } else if (o.isPointLight) {
      if (typeof redLights !== 'undefined' && redLights.indexOf(o) >= 0) { cat = 6; wrap = true; }
      else if (o === lampLight) { cat = 5; wrap = true; }
      else if (isLiving(o)) cat = 7;
      else cat = 3;
    } else return;
    if (cat < 0) return;
    const rec = {
      l: o, cat, baseI: o.intensity, box: null, hasGround: !!o.isHemisphereLight,
      br: o.color.r, bg: o.color.g, bb: o.color.b,
      gr: 0, gg: 0, gb: 0
    };
    if (rec.hasGround) { rec.gr = o.groundColor.r; rec.gg = o.groundColor.g; rec.gb = o.groundColor.b; }
    if (wrap) rec.box = wrapIntensity(o);
    hgLightRecs.push(rec);
  });
})();

/* ---------- REAL WALL-SWITCH LIGHT CONTROLS (drawer buttons ARE the in-game wall switches) ---------- */
const hgStyleEl = document.createElement('style');
hgStyleEl.textContent =
  '#mp button.mp-switch{flex:1;min-width:0;padding:6px 2px;font-size:8.5px;letter-spacing:.02em}' +
  '#mp button.mp-switch.on{border-color:rgba(255,196,110,.95);background:linear-gradient(180deg,rgba(255,170,100,.5),rgba(255,120,60,.25));color:#fff;box-shadow:0 0 12px rgba(255,140,80,.25)}' +
  'body.lounging #crosshair{opacity:0}';
document.head.appendChild(hgStyleEl);

/* the physical switches in the rooms: bedroom ceiling lamp plate, bedroom LED strip key, bedroom lamp key, living-room wall switch */
const HG_SWITCHES = [
  { id: 'lamp', label: 'CEILING LAMP', wx: -0.22 * hgK, wy: 1.30 * hgK, wz: 1.79 * hgK - 0.008, key: null, led: null },
  { id: 'led', label: 'LED STRIP', wx: 0.80 * hgK - 0.016 * hgK, wy: 1.30 * hgK, wz: 1.79 * hgK - 0.008, key: null, led: null },
  { id: 'lamp', label: 'CEILING LAMP', wx: 0.80 * hgK + 0.016 * hgK, wy: 1.30 * hgK, wz: 1.79 * hgK - 0.008, key: null, led: null },
  { id: 'living', label: 'LIVING LIGHT', wx: 0.06 * hgK, wy: 1.20, wz: 2.04 * hgK, key: null, led: null }
];
function hgSwitchState(id) {
  if (id === 'lamp') return typeof lampOn === 'boolean' ? lampOn : true;
  if (id === 'led') return typeof redOn === 'boolean' ? redOn : true;
  return livingHallLight;
}
function hgSwitchSet(id, on) {
  const want = on === undefined ? !hgSwitchState(id) : !!on;
  if (id === 'lamp') { lampOn = want; if (typeof setLamp === 'function') setLamp(want); }
  else if (id === 'led') { redOn = want; if (typeof setRed === 'function') setRed(want); }
  else livingHallLight = want;
  if (typeof sfx === 'function') sfx('switch', 0.75);
  hgSwitchSync(true);
  return want;
}
(function hgBuildSwitchKeys() {
  const keyM = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.45 });
  const ledOnM = new THREE.MeshBasicMaterial({ color: 0xffb060, toneMapped: false });
  const ledOffM = new THREE.MeshBasicMaterial({ color: 0x2b2824, toneMapped: false });
  const keyGeo = new THREE.BoxGeometry(0.032, 0.048, 0.012);
  const ledGeo = new THREE.SphereGeometry(0.0042, 8, 6);
  for (let i = 0; i < 3; i++) {
    const s = HG_SWITCHES[i];
    const k = new THREE.Mesh(keyGeo, keyM); k.position.set(s.wx, s.wy, s.wz); k.castShadow = false; scene.add(k); s.key = k;
    const l = new THREE.Mesh(ledGeo, ledOffM); l.position.set(s.wx, s.wy + 0.033, s.wz - 0.003); scene.add(l); s.led = l; s.ledOnM = ledOnM; s.ledOffM = ledOffM;
  }
})();
let hgSwSig = '';
function hgSwitchSync(force) {
  for (let i = 0; i < HG_SWITCHES.length; i++) {
    const s = HG_SWITCHES[i]; if (!s.key) continue;
    const on = hgSwitchState(s.id);
    const rx = on ? -0.14 : 0.14;
    if (Math.abs(s.key.rotation.x - rx) > 0.002) s.key.rotation.x = rx;
    const m = on ? s.ledOnM : s.ledOffM;
    if (s.led && s.led.material !== m) s.led.material = m;
  }
  const sig = (hgSwitchState('lamp') ? 1 : 0) + '' + (hgSwitchState('led') ? 1 : 0) + '' + (hgSwitchState('living') ? 1 : 0);
  if (force || sig !== hgSwSig) { hgSwSig = sig; hgSwitchRefresh(); }
}
const hgSwBtns = {};
(function hgInitSwitchPanel() {
  const mp = document.getElementById('mp');
  if (!mp) return;
  const row = document.createElement('div');
  row.className = 'mp-row'; row.id = 'mp-switch-row';
  const defs = [['lamp', 'LAMP', 'Bedroom ceiling lamp switch'], ['led', 'LED STRIP', 'Bedroom LED strip switch'], ['living', 'LIVING', 'Living-room wall switch by the door']];
  for (let i = 0; i < defs.length; i++) {
    const b = document.createElement('button');
    b.className = 'mp-switch'; b.id = 'mp-switch-' + defs[i][0];
    b.textContent = defs[i][1]; b.title = defs[i][2];
    b.addEventListener('click', (e) => { e.stopPropagation(); hgSwitchSet(defs[i][0]); });
    row.appendChild(b);
    hgSwBtns[defs[i][0]] = b;
  }
  const anchor = document.getElementById('mp-levels');
  const anchorRow = anchor ? anchor.closest('.mp-row') : (document.getElementById('mp-customize') || {}).closest ? document.getElementById('mp-customize').closest('.mp-row') : null;
  if (anchorRow && anchorRow.parentNode) anchorRow.parentNode.insertBefore(row, anchorRow.nextSibling);
  else mp.appendChild(row);
})();
function hgSwitchRefresh() {
  for (const id in hgSwBtns) { const b = hgSwBtns[id]; if (b) b.classList.toggle('on', hgSwitchState(id)); }
}
function hgMoodRefreshButtons() { hgSwitchRefresh(); }
function hgMoodSet(x) {
  let idx = -1;
  if (typeof x === 'number' && isFinite(x)) idx = Math.floor(x);
  else {
    const s = String(x == null ? '' : x).trim().toLowerCase();
    for (let i = 0; i < HG_PRESET_DEFS.length; i++) {
      if (HG_PRESET_DEFS[i].name.toLowerCase() === s || HG_PRESET_DEFS[i].key === s) { idx = i; break; }
    }
    if (idx < 0 && /^\d+$/.test(s)) idx = +s;
  }
  if (idx < 0 || idx >= HG_PRESET_DEFS.length) return false;
  hgMoodIdx = idx;
  const def = HG_PRESET_DEFS[idx];
  for (let i = 0; i < 9; i++) hgMoodTgtM[i] = def.mul[i];
  hgMoodTgtT[0] = def.tint[0]; hgMoodTgtT[1] = def.tint[1]; hgMoodTgtT[2] = def.tint[2];
  hgMoodTgtExp = def.exp;
  hgMoodRefreshButtons();
  if (typeof sfx === 'function') sfx('ui', 0.7);
  return true;
}
hgSwitchSync(true);

/* =====================================================================================
   2. LIVING-ROOM TV: animated canvas channel just in front of the existing dark screen
   ===================================================================================== */
const HG_TV_CHANNELS = ['NEWS', 'CARTOON', 'STATIC', 'SCREENSAVER'];
const hgTv = { on: false, ch: 0 };
let hgTvDirty = true, hgTvAcc = 0, hgTvI = 0;
const hgTvCanvas = document.createElement('canvas'); hgTvCanvas.width = 256; hgTvCanvas.height = 144;
const hgTvCtx = hgTvCanvas.getContext('2d');
const hgTvNoiseImg = hgTvCtx.createImageData(256, 144);
const hgTvTex = new THREE.CanvasTexture(hgTvCanvas);
hgTvTex.encoding = THREE.sRGBEncoding;
hgTvTex.generateMipmaps = false;
hgTvTex.minFilter = THREE.LinearFilter;
hgTvTex.magFilter = THREE.LinearFilter;
const hgTvMat = new THREE.MeshBasicMaterial({ map: hgTvTex, toneMapped: false, fog: false });
const hgTvMesh = plane(1.29, 0.71, hgTvMat, 0.70, 1.48, 2.094, { parent: livingG, cast: false, recv: false });
hgTvMesh.renderOrder = 1;
const HG_TICKER = 'BREAKING — ROOM FIGHT LEAGUE · ROUND RESULTS · CHAIR TITLE ODDS · LIVING ROOM WEATHER: COSY · BOOMBOX TOP 40 · PET OF THE WEEK: DARCY · SPORTS AT 11 · ';
let hgTickerW = 0;
hgTvCtx.font = 'bold 9px Arial'; hgTickerW = hgTvCtx.measureText(HG_TICKER).width + 20;

function hgTvDrawOff() {
  const g = hgTvCtx, w = 256, h = 144;
  g.fillStyle = '#04060a'; g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, 'rgba(92,112,154,.14)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(92,112,154,.07)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,70,45,.6)'; g.beginPath(); g.arc(w - 14, h - 12, 2.2, 0, 6.2832); g.fill();
}
function hgTvDrawNews(t) {
  const g = hgTvCtx, w = 256, h = 144;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#16243c'); sky.addColorStop(0.55, '#213a5e'); sky.addColorStop(1, '#0d1728');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(70,120,190,.20)'; g.fillRect(16, 18, 100, 70);
  g.fillStyle = 'rgba(255,255,255,.055)';
  for (let i = 0; i < 6; i++) g.fillRect(120 + i * 22, 14, 8, 76);
  // anchor + desk
  g.fillStyle = '#0b1322'; g.beginPath(); g.roundRect(34, 98, 188, 26, 8); g.fill();
  g.fillStyle = 'rgba(90,140,210,.35)'; g.fillRect(34, 98, 188, 3);
  g.fillStyle = '#e8c19c'; g.beginPath(); g.arc(128, 68, 13, 0, 6.2832); g.fill();
  g.fillStyle = '#20222b'; g.beginPath(); g.roundRect(111, 80, 34, 22, 8); g.fill();
  g.fillStyle = '#e8c19c'; g.fillRect(124, 77, 8, 9);
  // LIVE badge
  g.fillStyle = '#d42a2a'; g.beginPath(); g.roundRect(8, 8, 40, 16, 4); g.fill();
  g.fillStyle = '#ffffff'; g.font = 'bold 10px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('LIVE', 14, 16.5);
  g.fillStyle = 'rgba(255,255,255,.85)'; g.font = 'bold 9px Arial'; g.fillText('ROOM NEWS', 54, 16.5);
  // lower third
  g.fillStyle = 'rgba(8,12,22,.92)'; g.fillRect(0, 108, w, 18);
  g.fillStyle = '#ffd25a'; g.fillRect(0, 108, 4, 18);
  g.fillStyle = '#ffffff'; g.font = 'bold 10px Arial'; g.fillText('ROOM FIGHT LEAGUE — LIVE UPDATES', 10, 117.5);
  // scrolling ticker
  g.fillStyle = '#7a1210'; g.fillRect(0, 126, w, 18);
  g.fillStyle = '#ffffff'; g.font = 'bold 9px Arial';
  const span = hgTickerW;
  let x = -((t * 46) % span);
  g.fillText(HG_TICKER, x + 4, 135.5);
  g.fillText(HG_TICKER, x + span + 4, 135.5);
  if ((t % 1) < 0.55) { g.fillStyle = '#ff4030'; g.beginPath(); g.arc(w - 12, 16, 3.2, 0, 6.2832); g.fill(); }
}
function hgTvDrawCartoon(t) {
  const g = hgTvCtx, w = 256, h = 144;
  const sky = g.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, '#4fb6f0'); sky.addColorStop(1, '#bfe9ff');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,240,150,.35)'; g.beginPath(); g.arc(214, 30, 25, 0, 6.2832); g.fill();
  g.fillStyle = '#ffe066'; g.beginPath(); g.arc(214, 30, 17, 0, 6.2832); g.fill();
  // drifting clouds
  g.fillStyle = 'rgba(255,255,255,.92)';
  for (let i = 0; i < 3; i++) {
    const cx = ((i * 110 + t * 14) % (w + 70)) - 35, cy = 24 + i * 13;
    g.beginPath(); g.arc(cx, cy, 11, 0, 6.2832); g.arc(cx + 13, cy - 4, 14, 0, 6.2832); g.arc(cx + 28, cy, 10, 0, 6.2832); g.fill();
  }
  // hills
  g.fillStyle = '#4caf50'; g.beginPath(); g.moveTo(0, 112); g.quadraticCurveTo(64, 82, 128, 108); g.quadraticCurveTo(190, 88, 256, 110); g.lineTo(256, 144); g.lineTo(0, 144); g.closePath(); g.fill();
  g.fillStyle = '#67c96b'; g.beginPath(); g.moveTo(0, 124); g.quadraticCurveTo(90, 104, 180, 126); g.quadraticCurveTo(220, 118, 256, 128); g.lineTo(256, 144); g.lineTo(0, 144); g.closePath(); g.fill();
  // bouncing buddy
  const bx = 128 + Math.sin(t * 1.4) * 46, by = 92 - Math.abs(Math.sin(t * 3.4)) * 26;
  g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(bx, 123, 18, 5, 0, 0, 6.2832); g.fill();
  g.strokeStyle = '#7a3410'; g.lineWidth = 2.5;
  g.fillStyle = '#ff8a3c'; g.beginPath(); g.arc(bx, by, 17, 0, 6.2832); g.fill(); g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(bx - 6, by - 4, 5, 0, 6.2832); g.arc(bx + 6, by - 4, 5, 0, 6.2832); g.fill();
  g.fillStyle = '#1b1b22'; g.beginPath(); g.arc(bx - 5, by - 3.5, 2.2, 0, 6.2832); g.arc(bx + 5, by - 3.5, 2.2, 0, 6.2832); g.fill();
  g.strokeStyle = '#7a3410'; g.lineWidth = 2; g.beginPath(); g.arc(bx, by + 3, 6, 0.15, Math.PI - 0.15); g.stroke();
  // title bug
  g.fillStyle = '#ffde59'; g.strokeStyle = '#1b1b22'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(8, 8, 72, 18, 6); g.fill(); g.stroke();
  g.fillStyle = '#1b1b22'; g.font = 'bold 11px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('CARTOON', 14, 17.5);
}
function hgTvDrawStatic(t) {
  const g = hgTvCtx, w = 256, h = 144;
  const d = hgTvNoiseImg.data, len = d.length;
  for (let i = 0; i < len; i += 4) {
    const v = (Math.random() * 255) | 0;
    d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
  }
  g.putImageData(hgTvNoiseImg, 0, 0);
  const bandY = ((t * 70) | 0) % h;
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, bandY, w, 3);
  g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(0, (bandY + 52) % h, w, 2);
  g.fillStyle = 'rgba(255,40,40,.22)'; g.fillRect(0, (bandY + 18) % h, 90, 2);
  g.fillStyle = 'rgba(40,255,255,.22)'; g.fillRect(140, (bandY + 34) % h, 116, 2);
  g.fillStyle = 'rgba(255,255,255,.92)'; g.font = 'bold 10px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('NO SIGNAL', 128, 72);
}
function hgTvDrawSaver(t) {
  const g = hgTvCtx, w = 256, h = 144;
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#050a18'); bg.addColorStop(1, '#0c1830');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(80,120,220,.13)'; g.lineWidth = 1;
  const off = (t * 6) % 18;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(0, i * 18 + off); g.lineTo(w, i * 18 + off); g.stroke(); }
  const tri = (v) => { v = v - Math.floor(v); return v < 0.5 ? v * 2 : 2 - v * 2; };
  const bx = 30 + tri(t * 0.17) * (w - 60 - 52), by = 20 + tri(t * 0.21 + 0.37) * (h - 40 - 24);
  g.fillStyle = 'rgba(40,85,170,.55)'; g.strokeStyle = '#7fb6ff'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(bx, by, 52, 24, 6); g.fill(); g.stroke();
  g.fillStyle = '#dce9ff'; g.font = 'bold 10px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ROOM TV', bx + 26, by + 12.5);
  g.fillStyle = 'rgba(180,205,255,.55)'; g.font = '9px Arial'; g.fillText('SCREENSAVER', 128, 136);
}
function hgTvDrawNow(t) {
  if (!hgTv.on) { hgTvDrawOff(); }
  else if (hgTv.ch === 0) hgTvDrawNews(t);
  else if (hgTv.ch === 1) hgTvDrawCartoon(t);
  else if (hgTv.ch === 2) hgTvDrawStatic(t);
  else hgTvDrawSaver(t);
  hgTvTex.needsUpdate = true;
  hgTvDirty = false;
}
hgTvDrawOff(); hgTvTex.needsUpdate = true; hgTvDirty = false;

// TV light table per channel: colour (r,g,b) + target intensity
const HG_TV_LIGHT_I = [0.40, 0.42, 0.30, 0.22];
const HG_TV_COL_R = [0.74, 1.00, 0.86, 0.52];
const HG_TV_COL_G = [0.86, 0.84, 0.86, 0.62];
const HG_TV_COL_B = [1.00, 0.62, 0.92, 1.00];

function hgTvPrompt() {
  if (!hgTv.on) return IS_MOBILE ? 'TAP USE — TV ON' : 'E — TV ON';
  if (hgTv.ch >= 3) return IS_MOBILE ? 'TAP USE — TV OFF' : 'E — TV OFF';
  return IS_MOBILE ? 'TAP USE — NEXT CHANNEL' : 'E — NEXT CHANNEL';
}
function hgTvEKey() {
  if (typeof poseAct === 'function') poseAct('use', 0.5);
  if (!hgTv.on) { hgTv.on = true; hgTv.ch = 0; if (typeof sfx === 'function') sfx('switch', 0.8); }
  else if (hgTv.ch >= 3) { hgTv.on = false; if (typeof sfx === 'function') sfx('switch', 0.7); }
  else { hgTv.ch = (hgTv.ch + 1) & 3; if (typeof sfx === 'function') sfx('ui', 0.8); }
  hgTvDirty = true; hgTvAcc = 1;
}
function hgTvToggle() {
  if (typeof poseAct === 'function') poseAct('use', 0.5);
  hgTv.on = !hgTv.on; hgTvDirty = true; hgTvAcc = 1;
  if (typeof sfx === 'function') sfx(hgTv.on ? 'ui' : 'switch', 0.8);
  return hgTv.on;
}
function hgTvChannel() {
  if (!hgTv.on) { hgTv.on = true; hgTv.ch = 0; }
  else hgTv.ch = (hgTv.ch + 1) & 3;
  hgTvDirty = true; hgTvAcc = 1;
  if (typeof sfx === 'function') sfx('ui', 0.8);
  return HG_TV_CHANNELS[hgTv.ch];
}

/* =====================================================================================
   3. LIVING-ROOM WALL LIGHT SWITCH (dims/restores the livingG lights via the mood system)
   ===================================================================================== */
function hgSetLightSwitch(id) { if (typeof poseAct === 'function') poseAct('use', 0.45); return hgSwitchSet(id); }
function hgSetLight(v) {
  if (typeof poseAct === 'function') poseAct('use', 0.5);
  return hgSwitchSet('living', v);
}

/* =====================================================================================
   4. HANGOUT LOUNGE: sit on the grey sofa / tan armchairs (own state, camera override)
   ===================================================================================== */
const lounge = { on: false, idx: -1, k: 0, fx: 0, fy: 0, fz: 0, fyaw: 0, fpitch: 0, px: 0, pz: 0 };
let hgSitK = 0;   // shared with part_05 pose evaluator via window.__sitK
const hgSeats = [
  { id: 'sofa', label: 'the sofa', wx: 2.62 * hgK, wz: 4.75 * hgK,
    ex: 2.46 * hgK, ey: 1.41, ez: 4.73 * hgK, yaw: Math.PI / 2, pitch: -0.10,
    stand: [[2.08 * hgK, 4.75 * hgK, -Math.PI / 2, -0.05], [2.08 * hgK, 4.20 * hgK, -Math.PI / 2, -0.05], [2.08 * hgK, 5.30 * hgK, -Math.PI / 2, -0.05]] }
  // NOTE: the two tan armchairs in front of the TV were removed (they blocked movement in front of the TV)
];
function hgSeatSafeStand(s) {
  for (let i = 0; i < s.stand.length; i++) {
    const c = s.stand[i];
    if (!hits(c[0], c[1], 0)) return c;
  }
  return s.stand[0];
}
function hgLoungeEnter(idx) {
  if (lounge.on || seated || (FIGHT && FIGHT.dead)) return false;
  const s = hgSeats[idx];
  if (!s) return false;
  // if the player is not standing nearby (API call from elsewhere), relocate to a safe standing spot by the seat
  const near = Math.hypot(player.x - s.wx, player.z - s.wz) < 1.05 && !hits(player.x, player.z, 0) && player.y < 0.3;
  if (!near) {
    const c = hgSeatSafeStand(s);
    player.x = c[0]; player.z = c[1]; player.yaw = c[2]; player.pitch = c[3];
  }
  player.y = 0; player.vx = player.vz = 0; player.vy = 0; player.onGround = true;
  if (thirdPerson) setThirdPerson(false);
  if (typeof viewG !== 'undefined') viewG.visible = false;
  if (typeof kickLeg !== 'undefined') kickLeg.visible = false;
  lounge.on = true; lounge.idx = idx; lounge.k = 0;
  hgSitK = 0; window.__sitK = 0;
  lounge.fx = camera.position.x; lounge.fy = camera.position.y; lounge.fz = camera.position.z;
  lounge.fyaw = camera.rotation.y; lounge.fpitch = camera.rotation.x;
  lounge.px = player.x; lounge.pz = player.z;
  document.body.classList.add('lounging');
  if (typeof sfx === 'function') sfx('sit', 0.8);
  return true;
}
function hgLoungeExit(keepPos) {
  if (!lounge.on) return false;
  const s = hgSeats[lounge.idx];
  lounge.on = false; lounge.k = 0;
  document.body.classList.remove('lounging');
  if (typeof viewG !== 'undefined') viewG.visible = true;
  if (!keepPos) {
    const c = hgSeatSafeStand(s);
    if (!hits(c[0], c[1], 0)) { player.x = c[0]; player.z = c[1]; }
    player.yaw = c[2]; player.pitch = c[3];
    player.y = 0; player.vx = player.vz = 0; player.vy = 0; player.onGround = true;
  }
  if (typeof sfx === 'function') sfx('sit', 0.65);
  return true;
}
function hgLoungeToggle(idx) {
  if (lounge.on) { hgLoungeExit(false); return false; }
  let i = (typeof idx === 'number' && hgSeats[idx]) ? idx : -1;
  if (i < 0) {
    let best = 1e9;
    for (let k = 0; k < hgSeats.length; k++) {
      const d = Math.hypot(player.x - hgSeats[k].wx, player.z - hgSeats[k].wz);
      if (d < best) { best = d; i = k; }
    }
    if (best > 2.2) i = 0;
  }
  hgLoungeEnter(i);
  return lounge.on;
}

/* =====================================================================================
   5. CONSUMABLE ENERGY DRINKS (3 cans on living-room surfaces, +40 energy, per-round)
   ===================================================================================== */
const hgCanRed = mat({ color: 0xc9382a, roughness: 0.34, metalness: 0.5, emissive: 0x360a05, emissiveIntensity: 0.35 });
const hgCanBand = mat({ color: 0xe9c85a, roughness: 0.42, metalness: 0.25 });
const hgCanTop = mat({ color: 0xc8ccd4, roughness: 0.3, metalness: 0.85 });
function hgMakeCan(lx, baseY, lz) {
  const g = new THREE.Group(); g.position.set(lx, baseY, lz); livingG.add(g);
  cyl(0.031, 0.030, 0.125, hgCanRed, 0, 0.0625, 0, { parent: g, seg: 16, cast: false });
  cyl(0.0316, 0.0316, 0.032, hgCanBand, 0, 0.072, 0, { parent: g, seg: 16, cast: false });
  cyl(0.032, 0.032, 0.009, hgCanTop, 0, 0.1295, 0, { parent: g, seg: 16, cast: false });
  cyl(0.028, 0.030, 0.010, hgCanTop, 0, 0.006, 0, { parent: g, seg: 16, cast: false });
  return g;
}
const HG_DRINKS = [
  { id: 'table', g: hgMakeCan(-0.01, 0.777, 4.25), wx: -0.01 * hgK, wz: 4.25 * hgK, usedSeq: -1 },
  { id: 'sofa', g: hgMakeCan(2.45, 0.690, 5.55), wx: 2.45 * hgK, wz: 5.55 * hgK, usedSeq: -1 },
  { id: 'kitchen', g: hgMakeCan(-0.75, 0.930, 6.64), wx: -0.75 * hgK, wz: 6.64 * hgK, usedSeq: -1 }
];

/* =====================================================================================
   INTERACTION CHOICE + PROMPT PRIORITY
   ===================================================================================== */
const hgChoice = { code: 0, idx: -1, d: 0 };
function hgNearTVAt(lx, lz) { return lx > -0.45 && lx < 2.10 && lz > 2.06 && lz < 3.95; }
function hgNearSwitchAt(lx, lz) { return lx > -2.9 && lx < 2.95 && lz > 2.06 && lz < 3.7; }
function hgComputeChoice() {
  hgChoice.code = 0; hgChoice.idx = -1; hgChoice.d = 1e9;
  if (lounge.on) { hgChoice.code = 1; return hgChoice; }
  if (typeof window !== 'undefined' && window.__cutscene && window.__cutscene.active) return hgChoice;
  if (!playing || seated || (FIGHT && FIGHT.dead)) return hgChoice;
  const px = player.x, pz = player.z;
  const lx = px / hgK, lz = pz / hgK;
  let best = 1e9, code = 0, idx = -1;
  // TV (mood: reachable living-room seating zone in front of the wall-mounted screen)
  const look = typeof lookingAt === 'function' ? lookingAt : (() => true);
  if (hgNearTVAt(lx, lz)) {
    const d = Math.hypot(px - 0.70 * hgK, pz - 2.06 * hgK);
    if (d < best && look(0.70 * hgK, 1.28, 2.10 * hgK, 0.6)) { best = d; code = 2; idx = 0; }
  }
  // real wall light switches: bedroom ceiling lamp / LED strip plates + living-room switch by the door
  for (let i = 0; i < HG_SWITCHES.length; i++) {
    const sw = HG_SWITCHES[i];
    const d = Math.hypot(px - sw.wx, pz - sw.wz);
    const reach = sw.id === 'living' ? 1.45 : 1.20;
    if (d < reach && d < best && look(sw.wx, sw.wy, sw.wz, sw.id === 'living' ? 0.72 : 0.62)) { best = d; code = 3; idx = i; }
  }
  // sofa / armchairs
  if (player.onGround && player.y < 0.3) {
    for (let i = 0; i < hgSeats.length; i++) {
      const s = hgSeats[i];
      const d = Math.hypot(px - s.wx, pz - s.wz);
      if (d < 1.45 && d < best && look(s.wx, 0.85, s.wz, 0.7)) { best = d; code = 4; idx = i; }
    }
  }
  hgChoice.code = code; hgChoice.idx = idx; hgChoice.d = best;
  return hgChoice;
}
function hgChoicePrompt() {
  switch (hgChoice.code) {
    case 1: return IS_MOBILE ? 'TAP STAND — STAND UP' : 'E — stand up';
    case 2: return hgTvPrompt();
    case 3: {
      const sw = HG_SWITCHES[hgChoice.idx] || HG_SWITCHES[3];
      const on = hgSwitchState(sw.id);
      if (IS_MOBILE) return 'TAP USE — ' + sw.label + (on ? ' OFF' : ' ON');
      return 'E — ' + sw.label.toLowerCase() + (on ? ' off' : ' on');
    }
    case 4: {
      const sofa = hgSeats[hgChoice.idx].id === 'sofa';
      if (IS_MOBILE) return sofa ? 'TAP USE — SIT ON THE SOFA' : 'TAP USE — SIT IN THE ARMCHAIR';
      return sofa ? 'E — sit on the sofa' : 'E — sit in the armchair';
    }
    default: return '';
  }
}
function hgExistingPromptActive() {
  if (typeof doorPrompt === 'function' && doorPrompt()) return true;
  if (typeof dogPrompt === 'function' && dogPrompt()) return true;
  if (typeof bathPrompt === 'function' && bathPrompt()) return true;
  if (typeof boomboxPrompt === 'function' && boomboxPrompt()) return true;
  if (seated) return true;
  if (typeof canSit === 'function' && canSit()) return true;
  return false;
}
function hgDoUse() {
  hgComputeChoice();
  switch (hgChoice.code) {
    case 1: hgLoungeExit(false); return true;
    case 2: hgTvEKey(); return true;
    case 3: {
      const sw = HG_SWITCHES[hgChoice.idx] || HG_SWITCHES[3];
      hgSetLightSwitch(sw.id);
      return true;
    }
    case 4: hgLoungeEnter(hgChoice.idx); return true;
    default: return false;
  }
}

/* =====================================================================================
   6. HOTKEYS: E (capture phase) + Z wave emote
   ===================================================================================== */
let hgWaveCd = 0;
function hgWave() {
  if (hgWaveCd > 0) return false;
  hgWaveCd = 0.45;
  const text = '👋';
  if (typeof mpNetActive === 'function' && mpNetActive() && typeof mpSendChat === 'function') {
    try { mpSendChat(text); } catch (e) { }
  } else if (typeof mpShowChat === 'function') {
    mpShowChat({ t: 'chat', i: typeof MP !== 'undefined' ? MP.myId : '', n: (typeof MP !== 'undefined' && MP.name) || 'You', text });
  }
  if (typeof sfx === 'function') sfx('ui', 0.6);
  return true;
}
function hgOnKeyDown(e) {
  if (document.body.classList.contains('modal-open')) return;
  if (e.code === 'KeyZ') {
    if (!playing || e.repeat) return;
    hgWave();
    e.preventDefault();
    return;
  }
  if (!playing) return;
  if (lounge.on) {
    if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' ||
        e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'Space') {
      if (e.repeat) return;
      hgLoungeExit(false);
      return; // let the movement key pass through so the player walks/jumps away from the seat
    }
    if (e.code === 'KeyR') { hgLoungeExit(false); return; }
    if (e.code === 'KeyE' && !e.repeat) {
      hgLoungeExit(false);
      e.preventDefault(); e.stopImmediatePropagation();
      return;
    }
  }
  if (e.code !== 'KeyE' || e.repeat) return;
  if (lounge.on) return;
  if (hgExistingPromptActive()) return;   // door / dog / bathroom / boombox / bedroom chair keep priority
  if (hgDoUse()) { e.preventDefault(); e.stopImmediatePropagation(); }
}
window.addEventListener('keydown', hgOnKeyDown, true);

/* =====================================================================================
   7. PER-FRAME TICK (runs after applyPose since frameHooks run after it in part_03)
   ===================================================================================== */
frameHooks.push((dt) => {
  if (hgWaveCd > 0) { hgWaveCd = Math.max(0, hgWaveCd - dt); }

  /* --- mood preset lerp --- */
  const km = 1 - Math.exp(-dt * 3.4);
  for (let i = 0; i < 9; i++) hgMoodM[i] += (hgMoodTgtM[i] - hgMoodM[i]) * km;
  for (let i = 0; i < 3; i++) hgMoodT[i] += (hgMoodTgtT[i] - hgMoodT[i]) * km;
  hgMoodExp += (hgMoodTgtExp - hgMoodExp) * km;
  hgLivingK += ((livingHallLight ? 1 : 0.06) - hgLivingK) * (1 - Math.exp(-dt * 9));
  hgSwitchSync(false);   // switch keys + pilot LEDs + drawer buttons always mirror the real switch state

  /* --- apply to collected lights (multipliers + tint, no per-frame allocations) --- */
  const partyOn = hgMoodIdx === 3 && typeof MUSIC !== 'undefined' && !!MUSIC && MUSIC.playing;
  let pulse = 1, pr = 1, pg = 1, pb = 1;
  if (partyOn) {
    const tt = totalT;
    pulse = 0.82 + 0.30 * Math.sin(tt * 5.4);
    pr = 1 + 0.45 * Math.sin(tt * 2.1);
    pg = 1 + 0.45 * Math.sin(tt * 2.1 + 2.0944);
    pb = 1 + 0.45 * Math.sin(tt * 2.1 + 4.1888);
  }
  const tr = hgMoodT[0], tg = hgMoodT[1], tb = hgMoodT[2];
  const livK = hgLivingK;
  for (let i = 0; i < hgLightRecs.length; i++) {
    const rec = hgLightRecs[i];
    const c = rec.cat;
    let m = hgMoodM[c];
    let cr = tr, cg = tg, cb = tb;
    if (c === 7) { // living-room lights: preset * wall-switch dimmer * party pulse/tint
      m *= livK;
      if (partyOn) { m *= pulse; cr *= pr; cg *= pg; cb *= pb; }
    }
    if (rec.box) { rec.box.mul = m; continue; } // red LEDs / lampLight: multiplier only (their own code drives raw value)
    const l = rec.l;
    l.intensity = rec.baseI * m;
    l.color.r = rec.br * cr; l.color.g = rec.bg * cg; l.color.b = rec.bb * cb;
    if (rec.hasGround) { l.groundColor.r = rec.gr * cr; l.groundColor.g = rec.gg * cg; l.groundColor.b = rec.gb * cb; }
  }
  // exposure (post-processing final pass when on, renderer tone mapping otherwise)
  if (typeof renderer !== 'undefined' && renderer) renderer.toneMappingExposure = hgMoodExp;
  if (typeof finalPass !== 'undefined' && finalPass && finalPass.uniforms && finalPass.uniforms.uExp) finalPass.uniforms.uExp.value = hgMoodExp;

  /* --- TV light + canvas channel redraw throttle --- */
  let ti = 0, tcr = 1, tcg = 1, tcb = 1;
  if (hgTv.on) {
    const ch = hgTv.ch & 3;
    ti = HG_TV_LIGHT_I[ch]; tcr = HG_TV_COL_R[ch]; tcg = HG_TV_COL_G[ch]; tcb = HG_TV_COL_B[ch];
    if (ch === 2) ti *= 0.70 + 0.55 * Math.random();
  }
  hgTvI += (ti - hgTvI) * (1 - Math.exp(-dt * 5));
  hgTvLight.intensity = hgTvI;
  hgTvLight.color.r = tcr; hgTvLight.color.g = tcg; hgTvLight.color.b = tcb;
  hgTvAcc += dt;
  if (hgTvDirty || (hgTv.on && hgTvAcc >= 0.075)) { hgTvAcc = 0; hgTvDrawNow(totalT); }

  /* --- energy drinks: auto-consume within 0.6 m while energy < 100, reset each round --- */
  const dseq = FIGHT.round.seq;
  for (let i = 0; i < HG_DRINKS.length; i++) {
    const d = HG_DRINKS[i];
    if (d.usedSeq !== dseq) {
      d.usedSeq = -1;
      if (!d.g.visible) d.g.visible = true;
    }
    if (d.g.visible && !lounge.on && playing && !FIGHT.dead && player.y < 0.5 && FIGHT.en < ENERGY.max) {
      const dx = player.x - d.wx, dz = player.z - d.wz;
      if (dx * dx + dz * dz < 0.36) {
        FIGHT.en = Math.min(ENERGY.max, FIGHT.en + 40);
        d.usedSeq = dseq;
        d.g.visible = false;
        if (typeof poseAct === 'function') poseAct('use', 0.45);
        if (typeof showToast === 'function') showToast('+40 ENERGY', 'heal');
        if (typeof sfx === 'function') sfx('pickup', 0.9);
        if (typeof mpSendState === 'function') mpSendState();
      }
    }
  }

  /* --- lounge: own seated state + camera override (after applyPose) --- */
  if (lounge.on) {
    if (FIGHT && FIGHT.dead) { hgLoungeExit(true); }
    else if (Math.abs(player.x - lounge.px) + Math.abs(player.z - lounge.pz) > 0.4) { hgLoungeExit(true); } // teleported / reset externally
    else {
      player.x = lounge.px; player.z = lounge.pz; player.y = 0;
      player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
      if (thirdPerson) setThirdPerson(false);
      if (typeof viewG !== 'undefined' && viewG.visible) viewG.visible = false;
      if (typeof kickLeg !== 'undefined' && kickLeg.visible) kickLeg.visible = false;
      lounge.k = Math.min(1, lounge.k + dt * 5);
      const e = lounge.k * lounge.k * (3 - 2 * lounge.k);
      const s = hgSeats[lounge.idx];
      camera.position.set(
        lounge.fx + (s.ex - lounge.fx) * e,
        lounge.fy + (s.ey - lounge.fy) * e,
        lounge.fz + (s.ez - lounge.fz) * e
      );
      let dy = s.yaw - lounge.fyaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      camera.rotation.set(lounge.fpitch + (s.pitch - lounge.fpitch) * e, lounge.fyaw + dy * e, 0);
    }
  }

  /* --- lounge sit blend for the shared pose evaluator (window.__sitK: 0->1 while lounge.on, decays to 0 on exit) --- */
  if (lounge.on) {
    hgSitK += (1 - hgSitK) * (1 - Math.exp(-dt * 5));
    if (hgSitK > 0.999) hgSitK = 1;
  } else if (hgSitK > 0) {
    hgSitK += (0 - hgSitK) * (1 - Math.exp(-dt * 9));
    if (hgSitK < 0.002) hgSitK = 0;
  }
  window.__sitK = hgSitK;

  /* --- prompt override (part_03 set its own prompt just before hooks) --- */
  if (playing) {
    hgComputeChoice();
    const code = hgChoice.code;
    if (code && (promptText === '' || (lounge.on && code === 1))) {
      const mine = hgChoicePrompt();
      if (mine) {
        promptText = mine;
        if (hgPromptEl) { hgPromptEl.textContent = mine; hgPromptEl.classList.add('show'); }
      }
    }
  }
});

/* =====================================================================================
   8. PUBLIC API
   ===================================================================================== */
function hgMoodState() {
  const def = HG_PRESET_DEFS[hgMoodIdx];
  return {
    current: def.name, key: def.key, index: hgMoodIdx,
    mul: {
      hemi: +hgMoodM[0].toFixed(2), amb: +hgMoodM[1].toFixed(2), sun: +hgMoodM[2].toFixed(2), fill: +hgMoodM[3].toFixed(2),
      winSpot: +hgMoodM[4].toFixed(2), lamp: +hgMoodM[5].toFixed(2), red: +hgMoodM[6].toFixed(2),
      living: +hgMoodM[7].toFixed(2), other: +hgMoodM[8].toFixed(2)
    },
    tint: [+hgMoodT[0].toFixed(2), +hgMoodT[1].toFixed(2), +hgMoodT[2].toFixed(2)],
    exposure: +hgMoodExp.toFixed(3),
    lights: hgLightRecs.length,
    livingHallLight, livingK: +hgLivingK.toFixed(3),
    partyActive: hgMoodIdx === 3 && typeof MUSIC !== 'undefined' && !!MUSIC && MUSIC.playing
  };
}
function hgHangoutState() {
  hgComputeChoice();
  const lx = player.x / hgK, lz = player.z / hgK;
  const drinks = [];
  for (let i = 0; i < HG_DRINKS.length; i++) {
    const d = HG_DRINKS[i];
    drinks.push({ id: d.id, visible: d.g.visible, usedSeq: d.usedSeq, available: d.usedSeq !== FIGHT.round.seq });
  }
  return {
    mood: HG_PRESET_DEFS[hgMoodIdx].name,
    livingHallLight, lightNear: hgNearSwitchAt(lx, lz),
    tv: { on: hgTv.on, channel: hgTv.ch, name: HG_TV_CHANNELS[hgTv.ch], near: hgNearTVAt(lx, lz), light: +hgTvI.toFixed(3) },
    lounge: { on: lounge.on, seat: lounge.on ? hgSeats[lounge.idx].id : '', k: +lounge.k.toFixed(3) },
    drinks, energy: +FIGHT.en.toFixed(1), roundSeq: FIGHT.round.seq,
    prompt: promptText, choice: hgChoice.code, waveCd: +hgWaveCd.toFixed(2)
  };
}
window.__mood = {
  presets: HG_PRESET_DEFS.map(d => d.name),
  set: hgMoodSet,
  current: () => HG_PRESET_DEFS[hgMoodIdx].name,
  state: hgMoodState
};
window.__hangout = {
  state: hgHangoutState,
  setLight: hgSetLight,
  tvToggle: hgTvToggle,
  tvChannel: hgTvChannel,
  lounge: hgLoungeToggle,
  wave: hgWave,
  seats: hgSeats.map(s => s.id),
  channels: HG_TV_CHANNELS.slice()
};
