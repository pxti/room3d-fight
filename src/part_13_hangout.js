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

let livingHallLight = false;    // wall switch boolean for the living-room light group (starts OFF)
let hgLivingK = 0.06;           // smoothed 0..1 multiplier applied to livingG lights (boots at the OFF level)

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
      // lampSpot may already have been zeroed by the OFF boot state before this collector runs; recover its authored base
      l: o, cat, baseI: (o === lampSpot) ? LAMP_SPOT_BASE : o.intensity, box: null, hasGround: !!o.isHemisphereLight,
      br: o.color.r, bg: o.color.g, bb: o.color.b,
      gr: 0, gg: 0, gb: 0
    };
    if (rec.hasGround) { rec.gr = o.groundColor.r; rec.gg = o.groundColor.g; rec.gb = o.groundColor.b; }
    if (wrap) rec.box = wrapIntensity(o);
    hgLightRecs.push(rec);
  });
  // apply the initial (boot) mood/off state immediately so lights are physically off before the first frame
  for (let i = 0; i < hgLightRecs.length; i++) {
    const rec = hgLightRecs[i];
    let m = hgMoodM[rec.cat];
    if (rec.cat === 7) m *= hgLivingK;
    if (rec.cat === 5 && typeof lampOn !== 'undefined' && lampOn === false) m = 0;
    if (rec.box) { rec.box.mul = m; continue; }
    rec.l.intensity = rec.baseI * m;
  }
})();

/* ---------- REAL WALL-SWITCH LIGHT CONTROLS (3D wall plates ONLY — no menu buttons, no hotkeys) ---------- */
const hgStyleEl = document.createElement('style');
hgStyleEl.textContent = 'body.lounging #crosshair{opacity:0}';
document.head.appendChild(hgStyleEl);

/* the physical switches in the rooms: bedroom ceiling lamp plate, bedroom LED strip key, bedroom lamp key, living-room wall switch */
const HG_SWITCHES = [
  { id: 'lamp', label: 'CEILING LAMP', wx: -0.22 * hgK, wy: 1.30 * hgK, wz: 1.79 * hgK - 0.008, key: null, led: null },
  { id: 'led', label: 'LED STRIP', wx: 0.80 * hgK - 0.016 * hgK, wy: 1.30 * hgK, wz: 1.79 * hgK - 0.008, key: null, led: null },
  { id: 'lamp', label: 'CEILING LAMP', wx: 0.80 * hgK + 0.016 * hgK, wy: 1.30 * hgK, wz: 1.79 * hgK - 0.008, key: null, led: null },
  { id: 'living', label: 'LIVING LIGHT', wx: 0.06 * hgK, wy: 1.20, wz: 2.04 * hgK, key: null, led: null }
];
function hgSwitchState(id) {
  if (id === 'lamp') return typeof lampOn === 'boolean' ? lampOn : false;
  if (id === 'led') return typeof redOn === 'boolean' ? redOn : false;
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
  const ledOnM = new THREE.MeshBasicMaterial({ color: 0xd8904c, toneMapped: false });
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
  // living-room wall switch plate key mirrors the hall light state too
  try {
    const lk = window.__livingSwitchKey;
    if (lk) { const rx = livingHallLight ? -0.14 : 0.14; if (Math.abs(lk.rotation.x - rx) > 0.002) lk.rotation.x = rx; }
  } catch (e) { }
  const sig = (hgSwitchState('lamp') ? 1 : 0) + '' + (hgSwitchState('led') ? 1 : 0) + '' + (hgSwitchState('living') ? 1 : 0);
  if (force || sig !== hgSwSig) { hgSwSig = sig; hgSwitchRefresh(); }
}
/* Light controls live ONLY on the physical wall-switch plates (hgDoUse / E). The old drawer buttons
   were removed on purpose; this stays as a no-op hook for the existing callers. */
function hgSwitchRefresh() { }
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
const HG_TV_CHANNELS = ['NEWS', 'OSTRICH', 'STATIC', 'SCREENSAVER'];
const hgTv = { on: false, ch: 0 };
let hgTvDirty = true, hgTvAcc = 0, hgTvI = 0;
const HGT_W = 384, HGT_H = 216;
const hgTvCanvas = document.createElement('canvas'); hgTvCanvas.width = HGT_W; hgTvCanvas.height = HGT_H;
const hgTvCtx = hgTvCanvas.getContext('2d');
const hgTvNoiseImg = hgTvCtx.createImageData(HGT_W, HGT_H);
const hgTvTex = new THREE.CanvasTexture(hgTvCanvas);
hgTvTex.encoding = THREE.sRGBEncoding;
hgTvTex.generateMipmaps = false;
hgTvTex.minFilter = THREE.LinearFilter;
hgTvTex.magFilter = THREE.LinearFilter;
const hgTvMat = new THREE.MeshBasicMaterial({ map: hgTvTex, color: 0xd4d4d4, toneMapped: false, fog: false });
const hgTvMesh = plane(1.29, 0.71, hgTvMat, 0.70, 1.48, 2.094, { parent: livingG, cast: false, recv: false });
hgTvMesh.renderOrder = 1;
const HG_TICKER = 'BREAKING — ROOM FIGHT LEAGUE · ROUND RESULTS · CHAIR TITLE ODDS · LIVING ROOM WEATHER: COSY · BOOMBOX TOP 40 · PET OF THE WEEK: DARCY · SPORTS AT 11 · ';
let hgTickerW = 0;
hgTvCtx.font = 'bold 12px Arial'; hgTickerW = hgTvCtx.measureText(HG_TICKER).width + 26;

/* shared CRT overlay: scanlines + tube vignette, drawn last on every live channel */
function hgTvScan(g) {
  g.fillStyle = 'rgba(0,0,0,.10)';
  for (let y = 0; y < HGT_H; y += 3) g.fillRect(0, y, HGT_W, 1);
  const vg = g.createRadialGradient(HGT_W / 2, HGT_H / 2, HGT_H * 0.35, HGT_W / 2, HGT_H / 2, HGT_W * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.42)');
  g.fillStyle = vg; g.fillRect(0, 0, HGT_W, HGT_H);
}
function hgTvDrawOff() {
  const g = hgTvCtx, w = HGT_W, h = HGT_H;
  g.fillStyle = '#04060a'; g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, 'rgba(92,112,154,.16)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(92,112,154,.08)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const lg = g.createRadialGradient(w - 22, h - 18, 0, w - 22, h - 18, 22);
  lg.addColorStop(0, 'rgba(255,70,45,.35)'); lg.addColorStop(1, 'rgba(255,70,45,0)');
  g.fillStyle = lg; g.fillRect(w - 48, h - 44, 48, 44);
  g.fillStyle = 'rgba(255,80,55,.9)'; g.beginPath(); g.arc(w - 22, h - 18, 3.2, 0, 6.2832); g.fill();
}
function hgTvDrawNews(t) {
  const g = hgTvCtx, w = HGT_W, h = HGT_H;
  // studio backdrop
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0b1730'); sky.addColorStop(0.5, '#17335c'); sky.addColorStop(1, '#081120');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // rotating radar / globe rings behind the anchor
  const cx = 152, cy = 96;
  for (let r = 0; r < 3; r++) {
    g.strokeStyle = 'rgba(90,160,255,' + (0.24 - r * 0.05).toFixed(2) + ')'; g.lineWidth = 2;
    g.beginPath(); g.arc(cx, cy, 44 + r * 22, 0, 6.2832); g.stroke();
  }
  const sg = g.createConicGradient ? g.createConicGradient(t * 0.9, cx, cy) : null;
  if (sg) {
    sg.addColorStop(0, 'rgba(90,180,255,.30)'); sg.addColorStop(0.14, 'rgba(90,180,255,0)'); sg.addColorStop(1, 'rgba(90,180,255,0)');
    g.save(); g.beginPath(); g.arc(cx, cy, 88, 0, 6.2832); g.clip(); g.fillStyle = sg; g.fillRect(cx - 90, cy - 90, 180, 180); g.restore();
  }
  // studio skyline with warm lit windows
  g.fillStyle = 'rgba(8,20,40,.78)';
  for (let i = 0; i < 12; i++) { const bh = 22 + ((i * 37 + 11) % 5) * 12, bx = i * 34; g.fillRect(bx, h - 58 - bh, 26, bh + 58); }
  g.fillStyle = 'rgba(255,220,120,.55)';
  for (let i = 0; i < 28; i++) {
    const bx = (i * 53 + 7) % (w - 18), by = h - 66 - ((i * 19) % 44);
    if ((i + ((t * 0.6) | 0)) % 3) g.fillRect(bx, by, 3, 4);
  }
  // top bar
  g.fillStyle = 'rgba(6,12,24,.9)'; g.fillRect(0, 0, w, 22);
  g.fillStyle = '#c81e28'; g.beginPath(); g.roundRect(8, 4, 52, 15, 3); g.fill();
  if ((t % 1.0) < 0.6) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(16, 11.5, 3, 0, 6.2832); g.fill(); }
  g.fillStyle = '#ffffff'; g.font = 'bold 10px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('LIVE', 23, 12);
  g.fillStyle = '#dfe8ff'; g.fillText('ROOM NEWS · 24', 68, 12);
  g.textAlign = 'right'; g.fillStyle = 'rgba(200,220,255,.75)';
  const mins = 47 + Math.floor(t / 60), secs = Math.floor(t % 60);
  g.fillText('LIVE  ' + String(mins % 60).padStart(2, '0') + ':' + String(secs).padStart(2, '0'), w - 8, 12);
  // anchor (breathing bob, blinking eyes, talking mouth, headset)
  const bob = Math.sin(t * 1.3) * 1.6;
  g.fillStyle = '#1b2c4a'; g.beginPath(); g.roundRect(cx - 30, 78 + bob, 60, 32, 10); g.fill();
  g.fillStyle = '#e8eef7'; g.beginPath(); g.moveTo(cx - 9, 78 + bob); g.lineTo(cx + 9, 78 + bob); g.lineTo(cx + 5, 110); g.lineTo(cx - 5, 110); g.closePath(); g.fill();
  g.fillStyle = '#b8232a'; g.beginPath(); g.moveTo(cx - 2.5, 80 + bob); g.lineTo(cx + 2.5, 80 + bob); g.lineTo(cx + 3.5, 106); g.lineTo(cx, 111); g.lineTo(cx - 3.5, 106); g.closePath(); g.fill();
  g.fillStyle = '#e9b98f'; g.beginPath(); g.arc(cx, 62 + bob, 15, 0, 6.2832); g.fill();
  g.fillStyle = '#1c1a20'; g.beginPath(); g.arc(cx, 56 + bob, 16, Math.PI * 1.02, Math.PI * 1.98); g.fill();
  g.strokeStyle = '#20242c'; g.lineWidth = 2.4; g.beginPath(); g.arc(cx, 62 + bob, 16.5, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
  g.fillStyle = '#20242c'; g.beginPath(); g.roundRect(cx - 19, 60 + bob, 5, 10, 2); g.fill();
  const blink = (t % 3.4) < 0.12;
  g.fillStyle = '#1b1614';
  if (blink) { g.fillRect(cx - 8, 60 + bob, 5, 1.6); g.fillRect(cx + 3, 60 + bob, 5, 1.6); }
  else { g.beginPath(); g.arc(cx - 5.5, 60 + bob, 1.7, 0, 6.2832); g.arc(cx + 5.5, 60 + bob, 1.7, 0, 6.2832); g.fill(); }
  const talk = 1 + Math.abs(Math.sin(t * 9)) * 2.4;
  g.fillStyle = '#7a2a26'; g.beginPath(); g.ellipse(cx, 69 + bob, 3.6, talk * 0.7, 0, 0, 6.2832); g.fill();
  // desk
  const dg = g.createLinearGradient(0, 108, 0, 134); dg.addColorStop(0, '#16233a'); dg.addColorStop(1, '#0a1220');
  g.fillStyle = dg; g.beginPath(); g.moveTo(48, 134); g.lineTo(72, 110); g.lineTo(232, 110); g.lineTo(256, 134); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(130,180,255,.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(56, 133); g.lineTo(248, 133); g.stroke();
  g.fillStyle = 'rgba(140,185,255,.5)'; g.font = 'bold 9px Arial'; g.textAlign = 'center'; g.fillText('ROOM NEWS', cx, 122);
  // markets panel
  g.fillStyle = 'rgba(6,14,28,.82)'; g.beginPath(); g.roundRect(w - 112, 30, 104, 72, 6); g.fill();
  g.strokeStyle = 'rgba(100,150,230,.35)'; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#8fb6f0'; g.font = 'bold 8px Arial'; g.textAlign = 'left'; g.fillText('MARKETS', w - 104, 40);
  for (let i = 0; i < 7; i++) {
    const bh = 10 + Math.abs(Math.sin(t * 1.4 + i * 0.9)) * 30;
    g.fillStyle = Math.sin(t * 0.8 + i) > 0 ? '#3fd07a' : '#e05050';
    g.fillRect(w - 102 + i * 13, 96 - bh, 9, bh);
  }
  // lower third (slides in for the first half second of every 6 s)
  const slide = Math.min(1, Math.max(0, ((t % 6) / 0.5)));
  const lx = -w * (1 - slide);
  g.fillStyle = 'rgba(7,11,20,.94)'; g.fillRect(lx, 150, w, 26);
  g.fillStyle = '#ffd25a'; g.fillRect(lx, 150, 5, 26);
  g.fillStyle = '#ffffff'; g.font = 'bold 12px Arial'; g.textAlign = 'left'; g.fillText('ROOM FIGHT LEAGUE — LIVE UPDATES', lx + 12, 158);
  g.fillStyle = '#9fc0ee'; g.font = '9px Arial'; g.fillText('CHAIR TITLE ODDS SHIFT AFTER LATE KNOCKOUT · FULL STORY AT 11', lx + 12, 170);
  // bottom ticker
  g.fillStyle = '#8a1210'; g.fillRect(0, 190, w, 26);
  g.fillStyle = '#ffffff'; g.fillRect(0, 190, w, 1.5);
  g.fillStyle = '#d9a41c'; g.fillRect(0, 190, 84, 26);
  g.fillStyle = '#1a0a08'; g.font = 'bold 11px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('BREAKING', 9, 203.5);
  g.fillStyle = '#ffffff'; g.font = 'bold 12px Arial';
  const span = hgTickerW;
  let x = 84 - ((t * 62) % span);
  g.save(); g.beginPath(); g.rect(84, 190, w - 84, 26); g.clip();
  g.fillText(HG_TICKER, x, 203.5); g.fillText(HG_TICKER, x + span, 203.5);
  g.restore();
  hgTvScan(g);
}
/* =====================================================================================
   CH 02 "OSTRICH": a cursed late-night broadcast — a weird, creepy, burning ostrich head
   and neck, flames/smoke/embers + VHS glitches, and the fight combo flashing on screen.
   All static layers / gradients / flame sprites are pre-rendered once (hgOstBuild); the
   per-frame draw only uses drawImage / flat fills / constant strings (allocation-free).
   ===================================================================================== */
const HG_OST_TEXT = 'LIGHT + LIGHT + HEAVY + LIGHT + JUMP';
const HG_OST_L1 = 'LIGHT + LIGHT + HEAVY';
const HG_OST_L2 = 'LIGHT + JUMP';
let hgOst = null;
function hgOstBuild() {
  const W = HGT_W, H = HGT_H;
  const layer = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
  // dark oppressive burning-hell backdrop with dead trees & scorched ground
  const bg = layer(W, H, (g) => {
    g.fillStyle = '#070303'; g.fillRect(0, 0, W, H);
    const rg = g.createRadialGradient(150, 98, 6, 150, 98, 196);
    rg.addColorStop(0, 'rgba(128,24,6,0.95)'); rg.addColorStop(0.38, 'rgba(66,11,4,0.78)');
    rg.addColorStop(0.72, 'rgba(18,4,3,0.62)'); rg.addColorStop(1, 'rgba(3,1,1,0.98)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    const lg = g.createLinearGradient(0, 116, 0, H);
    lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(0.55, 'rgba(146,32,6,0.30)'); lg.addColorStop(1, 'rgba(6,2,1,0.94)');
    g.fillStyle = lg; g.fillRect(0, 100, W, H - 100);
    // charred dead trees / poles along the horizon
    g.fillStyle = '#090403';
    for (let i = 0; i < 9; i++) {
      const bx = i * 47 + 12, bh = 24 + ((i * 13) % 23);
      g.save(); g.translate(bx, H - 38); g.rotate(((i % 3) - 1) * 0.08 + 0.05);
      g.fillRect(-2, -bh, 4, bh);
      g.fillRect(-2, -bh + 8, 12 * ((i % 2) ? 1 : -1), 3);
      g.restore();
    }
    // jagged scorched ground silhouette
    g.fillStyle = '#050202';
    g.beginPath(); g.moveTo(0, H);
    for (let i = 0; i <= 16; i++) g.lineTo(i * 24, 176 + ((i * 37) % 17) - 4);
    g.lineTo(W, H); g.closePath(); g.fill();
    // dark side columns
    const vg = g.createLinearGradient(0, 0, W, 0);
    vg.addColorStop(0, 'rgba(0,0,0,0.86)'); vg.addColorStop(0.22, 'rgba(0,0,0,0)');
    vg.addColorStop(0.78, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.86)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    // baked VHS noise specks
    for (let i = 0; i < 150; i++) {
      const x = (i * 97 + 13) % W, y = (i * 53 + 7) % H;
      g.fillStyle = (i % 4 === 0) ? 'rgba(255,180,120,0.10)' : 'rgba(0,0,0,0.30)';
      g.fillRect(x, y, 1 + (i % 3), 1);
    }
  });
  // charred ostrich head + long neck silhouette (eyes whites, beak, feather tufts baked in)
  const head = layer(W, H, (g) => {
    // ---- long S-curved neck ----
    g.beginPath();
    g.moveTo(118, 96);
    g.bezierCurveTo(94, 130, 118, 166, 72, H);
    g.lineTo(170, H);
    g.bezierCurveTo(188, 172, 168, 136, 180, 102);
    g.closePath();
    const ng = g.createLinearGradient(72, 96, 186, H);
    ng.addColorStop(0, '#2b211c'); ng.addColorStop(0.35, '#1b1310'); ng.addColorStop(0.7, '#231813'); ng.addColorStop(1, '#0d0807');
    g.fillStyle = ng; g.fill();
    // scorched sinew streaks down the neck
    g.strokeStyle = 'rgba(64,45,34,0.55)'; g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const k = i / 6, x0 = 126 + k * 42, y0 = 112 + k * 96;
      g.beginPath(); g.moveTo(x0, y0);
      g.bezierCurveTo(x0 - 10 - k * 14, y0 + 26, x0 - 6 - k * 10, y0 + 44, x0 - 16 + k * 18, y0 + 66);
      g.stroke();
    }
    // ragged charred feather tufts along both neck edges
    for (let i = 0; i < 14; i++) {
      const f = i / 13, y = 118 + f * 94;
      const lx = 114 - f * 44 + Math.sin(f * 5.2) * 12;
      const len = 14 + (i % 3) * 7;
      g.fillStyle = (i % 2) ? '#17100d' : '#281b16';
      g.beginPath(); g.moveTo(lx + 5, y); g.lineTo(lx - len, y + 4 + (i % 2) * 3); g.lineTo(lx + 4, y + 9); g.closePath(); g.fill();
      const rx = 176 - f * 8 - Math.sin(f * 4.6) * 12 + f * 14;
      g.beginPath(); g.moveTo(rx - 3, y + 2); g.lineTo(rx + len * 0.9, y + 8 - (i % 3) * 3); g.lineTo(rx - 2, y + 11); g.closePath(); g.fill();
    }
    // ember rim light on the neck
    g.strokeStyle = 'rgba(255,110,30,0.36)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(118, 98); g.bezierCurveTo(94, 130, 118, 166, 72, H); g.stroke();
    // ---- shaggy head / cranium ----
    g.save(); g.translate(148, 84);
    g.fillStyle = '#1a1210';
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.72 + i * 0.135), len = 24 + (i % 3) * 8;
      g.beginPath();
      g.moveTo(Math.cos(a) * 20, Math.sin(a) * 17);
      g.lineTo(Math.cos(a) * (26 + len), Math.sin(a) * (18 + len * 0.8));
      g.lineTo(Math.cos(a + 0.26) * 22, Math.sin(a + 0.26) * 18);
      g.closePath(); g.fill();
    }
    const hg = g.createRadialGradient(-6, -8, 4, 0, 0, 38);
    hg.addColorStop(0, '#3c2b22'); hg.addColorStop(0.55, '#221713'); hg.addColorStop(1, '#100b09');
    g.fillStyle = hg; g.beginPath(); g.ellipse(0, 0, 34, 27, -0.12, 0, 6.2832); g.fill();
    g.fillStyle = '#241a15';
    for (let i = 0; i < 6; i++) {
      const x = -24 + i * 9;
      g.beginPath(); g.moveTo(x - 4, -22); g.lineTo(x + (i % 2 ? 5 : -2), -37 - (i % 3) * 4); g.lineTo(x + 5, -21); g.closePath(); g.fill();
    }
    g.restore();
    // ---- long, paunched beak, slightly open with an ember throat glow ----
    g.save(); g.translate(176, 80);
    g.fillStyle = '#2a1c15';
    g.beginPath(); g.moveTo(-6, 10); g.quadraticCurveTo(34, 23, 62, 20); g.lineTo(55, 29); g.quadraticCurveTo(26, 33, -4, 22); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,96,24,0.88)';
    g.beginPath(); g.moveTo(-2, 8); g.quadraticCurveTo(26, 16, 50, 18); g.quadraticCurveTo(26, 21, -2, 16); g.closePath(); g.fill();
    const bg2 = g.createLinearGradient(0, -8, 58, 20);
    bg2.addColorStop(0, '#3f2d21'); bg2.addColorStop(0.6, '#251a13'); bg2.addColorStop(1, '#120c09');
    g.fillStyle = bg2;
    g.beginPath(); g.moveTo(-10, -8); g.quadraticCurveTo(30, -7, 68, 12); g.quadraticCurveTo(66, 20, 54, 18); g.quadraticCurveTo(24, 10, -6, 10); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(8,5,4,0.9)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(6, -2); g.lineTo(18, 2); g.lineTo(24, 8); g.stroke();
    g.beginPath(); g.moveTo(-2, 2); g.lineTo(10, 6); g.stroke();
    g.fillStyle = '#0a0605'; g.beginPath(); g.ellipse(8, -1, 3.2, 1.8, 0.3, 0, 6.2832); g.fill();
    const eg = g.createRadialGradient(4, 6, 1, 4, 6, 22);
    eg.addColorStop(0, 'rgba(255,150,40,0.52)'); eg.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = eg; g.fillRect(-22, -18, 48, 46);
    g.restore();
    // ---- wide unblinking bloodshot eyes (whites baked; pupils drawn per frame) ----
    const eye = (ex, ey, rx, ry, rot) => {
      g.save(); g.translate(ex, ey); g.rotate(rot);
      g.fillStyle = '#0b0706'; g.beginPath(); g.ellipse(0, 0, rx + 3.4, ry + 3.4, 0, 0, 6.2832); g.fill();
      const wg = g.createRadialGradient(-2, -3, 1, 0, 0, rx + 2);
      wg.addColorStop(0, '#fff4cf'); wg.addColorStop(0.55, '#e8d095'); wg.addColorStop(0.88, '#b98c4c'); wg.addColorStop(1, '#5a3518');
      g.fillStyle = wg; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 6.2832); g.fill();
      g.strokeStyle = 'rgba(150,28,18,0.75)'; g.lineWidth = 1.1; g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + 0.3, ca = Math.cos(a), sa = Math.sin(a);
        g.beginPath(); g.moveTo(ca * rx * 0.96, sa * ry * 0.96);
        g.quadraticCurveTo(ca * rx * 0.55 + sa * 2, sa * ry * 0.55 - ca * 2, ca * rx * 0.2, sa * ry * 0.2);
        g.stroke();
      }
      g.restore();
    };
    eye(137, 72, 11.5, 12.5, -0.16);
    eye(165, 76, 10.5, 11.5, 0.1);
    // ember cracks across skull and neck
    g.strokeStyle = 'rgba(255,122,28,0.64)'; g.lineWidth = 1.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(128, 88); g.lineTo(137, 96); g.lineTo(132, 106); g.lineTo(141, 116); g.stroke();
    g.beginPath(); g.moveTo(160, 96); g.lineTo(153, 108); g.lineTo(160, 121); g.stroke();
    g.strokeStyle = 'rgba(255,140,40,0.5)'; g.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) { const x = 122 + i * 9; g.beginPath(); g.moveTo(x, 62 + (i % 2) * 2); g.lineTo(x + (i % 2 ? 4 : -3), 51 - (i % 3) * 3); g.stroke(); }
  });
  // additive ember glow layer (pulsed each frame)
  const glow = layer(W, H, (g) => {
    g.globalCompositeOperation = 'lighter';
    const g1 = g.createRadialGradient(148, 84, 4, 148, 84, 78);
    g1.addColorStop(0, 'rgba(255,120,32,0.55)'); g1.addColorStop(0.45, 'rgba(255,70,14,0.24)'); g1.addColorStop(1, 'rgba(255,50,10,0)');
    g.fillStyle = g1; g.fillRect(40, -10, 210, 180);
    const g2 = g.createRadialGradient(120, 172, 4, 120, 172, 92);
    g2.addColorStop(0, 'rgba(255,96,22,0.34)'); g2.addColorStop(0.6, 'rgba(200,40,8,0.14)'); g2.addColorStop(1, 'rgba(160,20,0,0)');
    g.fillStyle = g2; g.fillRect(20, 90, 200, 150);
    g.strokeStyle = 'rgba(255,150,40,0.6)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(118, 98); g.bezierCurveTo(94, 130, 118, 166, 72, H); g.stroke();
    g.beginPath(); g.moveTo(120, 58); g.quadraticCurveTo(150, 40, 186, 66); g.stroke();
  });
  // flame sprites (teardrop tongue with white-hot core) — two variants
  const mkFlame = (bend) => layer(64, 96, (g) => {
    const fg = g.createRadialGradient(32, 66, 2, 32, 58, 36);
    fg.addColorStop(0, 'rgba(255,246,196,0.98)'); fg.addColorStop(0.28, 'rgba(255,188,58,0.94)');
    fg.addColorStop(0.62, 'rgba(255,96,18,0.72)'); fg.addColorStop(0.86, 'rgba(190,34,6,0.28)'); fg.addColorStop(1, 'rgba(120,10,0,0)');
    g.fillStyle = fg;
    g.beginPath(); g.moveTo(32, 94);
    g.bezierCurveTo(6, 86, 4, 62, 20, 44 + bend);
    g.bezierCurveTo(24, 30, 30, 20, 34 + bend * 0.4, 2 + bend * 0.5);
    g.bezierCurveTo(42, 24, 58, 36, 58, 58);
    g.bezierCurveTo(60, 82, 46, 94, 32, 94);
    g.closePath(); g.fill();
    const cg = g.createRadialGradient(33, 72, 1, 33, 70, 16);
    cg.addColorStop(0, 'rgba(255,255,240,0.95)'); cg.addColorStop(0.5, 'rgba(255,224,120,0.7)'); cg.addColorStop(1, 'rgba(255,170,50,0)');
    g.fillStyle = cg; g.beginPath(); g.ellipse(33, 72, 13, 17, 0, 0, 6.2832); g.fill();
  });
  // soft dark smoke puff
  const smoke = layer(64, 64, (g) => {
    const sg = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    sg.addColorStop(0, 'rgba(36,27,24,0.75)'); sg.addColorStop(0.5, 'rgba(20,14,13,0.42)'); sg.addColorStop(1, 'rgba(10,6,6,0)');
    g.fillStyle = sg; g.fillRect(0, 0, 64, 64);
  });
  // deterministic ember / flame anchor tables (no per-frame arrays/random)
  const embers = new Float32Array(28 * 5);
  for (let i = 0; i < 28; i++) {
    const j = i * 5;
    embers[j] = ((i * 73 + 19) % 101) / 101;
    embers[j + 1] = ((i * 37 + 11) % 97) / 97;
    embers[j + 2] = 0.45 + ((i * 13) % 9) * 0.11;
    embers[j + 3] = 1.3 + ((i * 7) % 5) * 0.7;
    embers[j + 4] = ((i * 29) % 43) / 43;
  }
  const backF = new Float32Array([96, 78, 1.5, 0.0, 120, 58, 1.3, 1.3, 150, 46, 1.25, 2.1, 186, 62, 1.35, 3.2, 208, 86, 1.1, 4.4, 86, 124, 1.5, 5.1, 172, 124, 1.4, 0.7, 108, 162, 1.6, 2.7, 152, 128, 1.15, 3.7, 62, 172, 1.3, 4.9, 196, 150, 1.25, 1.9]);
  const frontF = new Float32Array([112, 98, 1.15, 0.5, 142, 100, 1.0, 2.3, 176, 100, 1.1, 4.0, 92, 150, 1.25, 1.6, 132, 178, 1.4, 3.1, 166, 190, 1.3, 5.4]);
  hgOst = { bg, head, glow, flameA: mkFlame(0), flameB: mkFlame(10), smoke, embers, backF, frontF };
}
function hgTvDrawOstrich(t) {
  if (!hgOst) hgOstBuild();
  const g = hgTvCtx, w = HGT_W, h = HGT_H, O = hgOst;
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.drawImage(O.bg, 0, 0);

  // smoke plumes drifting up behind the neck/head
  for (let i = 0; i < 5; i++) {
    const ph = t * 0.42 + i * 1.37;
    const sx = 116 + i * 15 + Math.sin(ph * 1.3 + i) * 16 - ((t * 9 + i * 17) % 26);
    const sy = 96 - ((t * 24 + i * 19) % 96);
    const sc = 38 + i * 8 + Math.sin(ph) * 6;
    let sa = 0.26 * (1 - Math.max(0, -sy) / 96) * (0.6 + 0.4 * Math.sin(ph * 2.1));
    if (sa < 0) sa = 0;
    g.globalAlpha = sa;
    g.drawImage(O.smoke, sx - sc * 0.5, sy - sc * 0.5, sc, sc);
  }
  g.globalAlpha = 1;

  // back flames (additive, behind the head)
  g.globalCompositeOperation = 'lighter';
  const bf = O.backF;
  for (let i = 0; i < bf.length; i += 4) {
    const x = bf[i], y = bf[i + 1], s = bf[i + 2], ph = bf[i + 3];
    const fl = 0.78 + 0.22 * Math.sin(t * 9.7 + ph * 3.1) + 0.12 * Math.sin(t * 21.0 + ph * 5.3);
    const fw = 34 * s * (0.9 + 0.1 * fl), fh = 62 * s * fl;
    let a = 0.58 * fl; if (a < 0) a = 0;
    g.save();
    g.translate(x + Math.sin(t * 2.7 + ph) * 4, y + Math.sin(t * 6.1 + ph * 2.0) * 3 - fh * 0.22);
    g.rotate(Math.sin(t * 3.4 + ph * 1.7) * 0.28);
    g.globalAlpha = a;
    g.drawImage((i & 4) ? O.flameA : O.flameB, -fw * 0.5, -fh * 0.56, fw, fh);
    g.restore();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';

  // burning ostrich head + neck (tiny twitch/jitter)
  const sway = Math.sin(t * 1.7) * 1.2 + Math.sin(t * 5.3) * 0.5;
  const jitY = Math.sin(t * 11.0) * 0.4;
  g.drawImage(O.head, sway * 0.35, jitY * 0.4);

  // pulsing ember glow over the charred figure
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.32 + 0.16 * Math.sin(t * 9.0) + 0.08 * Math.sin(t * 23.0);
  g.drawImage(O.glow, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';

  // wide eyes: jittering, dilated pupils + wet catchlight; glitch twitch jump
  const eyeGlitch = Math.sin(t * 17.3) > 0.93;
  const px1 = 137 + Math.sin(t * 13.1) * (eyeGlitch ? 4.5 : 1.6), py1 = 72.6 + Math.cos(t * 9.7) * 1.2;
  const px2 = 165.5 + Math.cos(t * 15.7 + 1.1) * (eyeGlitch ? 4.0 : 1.5), py2 = 76.4 + Math.sin(t * 8.3) * 1.2;
  g.fillStyle = '#070403';
  g.beginPath(); g.arc(px1, py1, 3.0 + 0.7 * Math.max(0, Math.sin(t * 2.7)), 0, 6.2832); g.fill();
  g.beginPath(); g.arc(px2, py2, 2.8 + 0.6 * Math.max(0, Math.sin(t * 2.1 + 1.0)), 0, 6.2832); g.fill();
  g.fillStyle = 'rgba(255,244,210,0.85)';
  g.fillRect(px1 - 0.4, py1 - 1.3, 1.4, 1.4);
  g.fillRect(px2 - 0.4, py2 - 1.3, 1.3, 1.3);
  // bloodshot flicker veins over the whites
  if (eyeGlitch) {
    g.strokeStyle = 'rgba(190,30,20,0.8)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(128, 66); g.lineTo(136, 72); g.moveTo(174, 76); g.lineTo(166, 78); g.stroke();
  }

  // front flames licking up around the head and neck (additive, softer)
  g.globalCompositeOperation = 'lighter';
  const ff = O.frontF;
  for (let i = 0; i < ff.length; i += 4) {
    const x = ff[i], y = ff[i + 1], s = ff[i + 2], ph = ff[i + 3];
    const fl = 0.72 + 0.28 * Math.sin(t * 11.3 + ph * 2.7) + 0.1 * Math.sin(t * 24.0 + ph);
    const fw = 26 * s * (0.88 + 0.12 * fl), fh = 46 * s * fl;
    let a = 0.42 * fl; if (a < 0) a = 0;
    g.save();
    g.translate(x + Math.sin(t * 3.1 + ph) * 3, y + Math.sin(t * 7.3 + ph) * 2 - fh * 0.24);
    g.rotate(Math.sin(t * 4.2 + ph * 1.9) * 0.34);
    g.globalAlpha = a;
    g.drawImage((i & 4) ? O.flameB : O.flameA, -fw * 0.5, -fh * 0.56, fw, fh);
    g.restore();
  }
  // heat shimmer: thin horizontal flame-glow streaks drifting up
  for (let i = 0; i < 3; i++) {
    const hy = 176 - ((t * 26 + i * 31) % 110);
    const hx = 108 + i * 16 + Math.sin(t * 4.0 + i * 2.1) * 6;
    g.globalAlpha = 0.10 + 0.06 * Math.sin(t * 13 + i);
    g.fillStyle = (i === 1) ? '#ffd27a' : '#ff8a2a';
    g.fillRect(hx - 22 - i * 4, hy, 44 + i * 8, 1.5);
  }

  // embers / hot ash rising
  const em = O.embers;
  for (let i = 0; i < 28; i++) {
    const j = i * 5, ex = em[j], ph = em[j + 1], sp = em[j + 2], sz = em[j + 3], sw = em[j + 4];
    const cyc = (t * sp * 0.42 + ph) % 1;
    const ey = 204 - cyc * 210;
    const exx = 44 + ex * 250 + Math.sin(t * 2.3 + ph * 9.1) * 18 * cyc + Math.sin(cyc * 6.0 + sw * 6.0) * 8;
    let a = Math.sin(cyc * Math.PI) * (0.55 + 0.45 * Math.sin(t * 19 + i * 2.1));
    if (a <= 0.03) continue;
    g.globalAlpha = a;
    g.fillStyle = (i % 3 === 0) ? '#ffe7a0' : ((i % 3 === 1) ? '#ff9a2e' : '#ff5a1c');
    g.fillRect(exx, ey, sz, sz);
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

  // VHS tracking band + tear slices + chroma fringe (self-copy, no allocation)
  const by = ((t * 0.21) % 1) * (h + 40) - 20;
  g.fillStyle = 'rgba(255,220,190,0.06)'; g.fillRect(0, by, w, 9);
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, by + 9, w, 4);
  if (Math.sin(t * 5.9) > 0.82 || ((t * 13.0) % 1) < 0.07) {
    for (let i = 0; i < 3; i++) {
      const yy = ((t * (91 + i * 37) + i * 0.21) % 1) * h | 0;
      const hh = 3 + i * 3;
      const off = (Math.sin(t * 71 + i * 4.3) * 14) | 0;
      if (yy + hh < 150) g.drawImage(hgTvCanvas, 0, yy, w, hh, off, yy, w, hh);
    }
  }
  g.fillStyle = 'rgba(255,40,30,0.10)'; g.fillRect(0, (t * 83) % 70, w * 0.4, 1.5);
  g.fillStyle = 'rgba(40,190,255,0.10)'; g.fillRect(w * 0.6, (t * 67) % 90, w * 0.4, 1.5);

  // channel bug + blinking rec dot
  g.fillStyle = 'rgba(255,222,180,0.72)'; g.font = 'bold 10px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('CH 02', 10, 14);
  if ((t % 1.2) < 0.7) { g.fillStyle = '#ff3b24'; g.beginPath(); g.arc(w - 18, 14, 3.4, 0, 6.2832); g.fill(); }

  // flashing combo text: LIGHT + LIGHT + HEAVY + LIGHT + JUMP (two lines, exact tokens/order)
  g.fillStyle = 'rgba(6,2,2,0.70)'; g.fillRect(0, 150, w, 66);
  g.fillStyle = 'rgba(255,92,24,0.85)'; g.fillRect(0, 150, w, 2);
  g.fillStyle = 'rgba(255,92,24,0.45)'; g.fillRect(0, 214, w, 2);
  const blink = Math.abs(Math.sin(t * 6.4)) > 0.12;       // visible most of every cycle
  const inv = Math.sin(t * 3.7 + 0.4) > 0.93;             // brief inverted strobe
  const heat = 0.5 + 0.5 * Math.sin(t * 15.0 + Math.sin(t * 4.1) * 1.6);
  const gx = (Math.sin(t * 43.0) > 0.95) ? ((Math.sin(t * 117.0) * 4) | 0) : 0;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (inv) {
    g.fillStyle = '#ffd36a'; g.fillRect(6, 156, w - 12, 27);
    g.fillStyle = '#fff2cc'; g.fillRect(6, 185, w - 12, 32);
    g.fillStyle = '#140503'; g.font = 'bold 24px Arial'; g.fillText(HG_OST_L1, w / 2 + gx, 170.5);
    g.font = 'bold 29px Arial'; g.fillText(HG_OST_L2, w / 2 - gx, 201.5);
  } else if (blink) {
    g.font = 'bold 24px Arial';
    g.lineWidth = 5; g.strokeStyle = '#1a0503'; g.strokeText(HG_OST_L1, w / 2 + gx, 170.5);
    g.fillStyle = 'rgba(255,60,30,0.85)'; g.fillText(HG_OST_L1, w / 2 + gx + 2.2, 171.2);
    g.fillStyle = heat > 0.5 ? '#fff6dc' : '#ffc04a'; g.fillText(HG_OST_L1, w / 2 + gx, 170.5);
    g.font = 'bold 29px Arial';
    g.lineWidth = 6; g.strokeStyle = '#1a0503'; g.strokeText(HG_OST_L2, w / 2 - gx, 201.5);
    g.fillStyle = 'rgba(255,60,30,0.85)'; g.fillText(HG_OST_L2, w / 2 - gx + 2.4, 202.3);
    g.fillStyle = heat > 0.5 ? '#ffd257' : '#fff6dc'; g.fillText(HG_OST_L2, w / 2 - gx, 201.5);
  } else {
    // very brief dim flicker: text stays readable
    g.font = 'bold 24px Arial'; g.fillStyle = 'rgba(255,130,56,0.62)'; g.fillText(HG_OST_L1, w / 2, 170.5);
    g.font = 'bold 29px Arial'; g.fillText(HG_OST_L2, w / 2, 201.5);
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  hgTvScan(g);
}
function hgTvDrawStatic(t) {
  const g = hgTvCtx, w = HGT_W, h = HGT_H;
  const d = hgTvNoiseImg.data, len = d.length;
  const lum = 0.72 + 0.28 * Math.sin(t * 2.1);
  for (let i = 0; i < len; i += 4) {
    const v = ((Math.random() * 255) | 0) * lum | 0;
    d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
  }
  g.putImageData(hgTvNoiseImg, 0, 0);
  // rolling sync bar
  const bandY = ((t * 110) | 0) % (h + 40) - 20;
  const bg = g.createLinearGradient(0, bandY, 0, bandY + 26);
  bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(0.5, 'rgba(255,255,255,.42)'); bg.addColorStop(1, 'rgba(0,0,0,.28)');
  g.fillStyle = bg; g.fillRect(0, bandY, w, 26);
  // chroma fringe lines
  g.globalCompositeOperation = 'screen';
  g.fillStyle = 'rgba(255,40,40,.2)'; g.fillRect(0, (bandY + 58 + h) % h, w * 0.6, 2);
  g.fillStyle = 'rgba(40,160,255,.2)'; g.fillRect(w * 0.4, (bandY + 96 + h) % h, w * 0.6, 2);
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect((i * 97 + t * 400) % w, (i * 53 + 11) % h, 14 + (i * 7) % 20, 1.5); }
  // NO SIGNAL plate with RGB split
  const tx = w / 2, ty = h / 2 - 4;
  g.fillStyle = 'rgba(4,8,14,.82)'; g.beginPath(); g.roundRect(tx - 92, ty - 28, 184, 56, 8); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.stroke();
  g.font = 'bold 22px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,50,50,.75)'; g.fillText('NO SIGNAL', tx - 2, ty - 2);
  g.fillStyle = 'rgba(50,190,255,.75)'; g.fillText('NO SIGNAL', tx + 2, ty + 2);
  g.fillStyle = '#ffffff'; g.fillText('NO SIGNAL', tx, ty);
  g.fillStyle = '#ffd25a'; g.font = 'bold 10px Arial'; g.fillText('CH 03 · CHECK THE INPUT CABLE', tx, ty + 19);
  // OSD
  g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.roundRect(w - 70, h - 34, 62, 24, 5); g.fill();
  g.fillStyle = '#9dffb0'; g.font = 'bold 13px Arial'; g.fillText('AV-1', w - 39, h - 21.5);
  hgTvScan(g);
}
function hgTvDrawSaver(t) {
  const g = hgTvCtx, w = HGT_W, h = HGT_H;
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#050a18'); bg.addColorStop(0.5, '#0a1630'); bg.addColorStop(1, '#0d1c3c');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // perspective grid floor
  g.strokeStyle = 'rgba(70,130,255,.20)'; g.lineWidth = 1;
  const hz = 126;
  for (let i = 0; i < 9; i++) { const y = hz + Math.pow((i + ((t * 0.9) % 1)) / 9, 2) * (h - hz); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(w / 2 + i * 16, hz); g.lineTo(w / 2 + i * 78, h); g.stroke(); }
  const hgl = g.createRadialGradient(w / 2, hz, 4, w / 2, hz, 150);
  hgl.addColorStop(0, 'rgba(80,140,255,.35)'); hgl.addColorStop(1, 'rgba(80,140,255,0)');
  g.fillStyle = hgl; g.fillRect(0, hz - 60, w, 120);
  // twinkling stars
  for (let i = 0; i < 40; i++) {
    const sx = (i * 97.3) % w, sy = (i * 41.7) % 110, tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + i));
    g.fillStyle = 'rgba(200,220,255,' + (tw * 0.7).toFixed(2) + ')'; g.fillRect(sx, sy, 1.6, 1.6);
  }
  // bouncing logo with afterimage trail and hue cycling
  const tri = (v) => { v = v - Math.floor(v); return v < 0.5 ? v * 2 : 2 - v * 2; };
  const bw = 128, bh = 50, m = 16;
  const bx = m + tri(t * 0.17) * (w - bw - m * 2), by = 18 + tri(t * 0.23 + 0.37) * (hz - bh - 30);
  for (let k = 3; k >= 1; k--) {
    const t2 = t - k * 0.045;
    const px = m + tri(t2 * 0.17) * (w - bw - m * 2), py = 18 + tri(t2 * 0.23 + 0.37) * (hz - bh - 30);
    g.fillStyle = 'rgba(80,140,255,' + (0.10 + (3 - k) * 0.08).toFixed(2) + ')'; g.beginPath(); g.roundRect(px, py, bw, bh, 10); g.fill();
  }
  const hue = (t * 40) % 360;
  const lg = g.createLinearGradient(bx, by, bx + bw, by + bh);
  lg.addColorStop(0, 'hsl(' + hue.toFixed(0) + ',80%,58%)'); lg.addColorStop(1, 'hsl(' + ((hue + 60) % 360).toFixed(0) + ',85%,48%)');
  g.fillStyle = lg; g.beginPath(); g.roundRect(bx, by, bw, bh, 10); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#ffffff'; g.font = '900 21px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ROOM TV', bx + bw / 2, by + bh / 2 - 7);
  g.font = 'bold 8px Arial'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText('CH 04 · SCREENSAVER', bx + bw / 2, by + bh / 2 + 12);
  // clock + hint
  const mins = 47 + Math.floor(t / 60), secs = Math.floor(t % 60);
  g.fillStyle = 'rgba(190,215,255,.75)'; g.font = 'bold 11px Arial'; g.textAlign = 'left';
  g.fillText(String(mins % 60).padStart(2, '0') + ':' + String(secs).padStart(2, '0'), 12, 16);
  g.textAlign = 'right'; g.fillStyle = 'rgba(190,215,255,.55)'; g.font = '9px Arial'; g.fillText('NO INPUT · PRESS E FOR NEXT CHANNEL', w - 12, h - 10);
  hgTvScan(g);
}
function hgTvDrawNow(t) {
  if (!hgTv.on) { hgTvDrawOff(); }
  else if (hgTv.ch === 0) hgTvDrawNews(t);
  else if (hgTv.ch === 1) hgTvDrawOstrich(t);
  else if (hgTv.ch === 2) hgTvDrawStatic(t);
  else hgTvDrawSaver(t);
  hgTvTex.needsUpdate = true;
  hgTvDirty = false;
}
hgTvDrawOff(); hgTvTex.needsUpdate = true; hgTvDirty = false;
// TV light table per channel: colour (r,g,b) + target intensity (ch1 = cursed ostrich broadcast: ember orange/red flicker)
const HG_TV_LIGHT_I = [0.26, 0.23, 0.20, 0.14];
const HG_TV_COL_R = [0.74, 1.00, 0.86, 0.52];
const HG_TV_COL_G = [0.86, 0.50, 0.86, 0.62];
const HG_TV_COL_B = [1.00, 0.24, 0.92, 1.00];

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
  // table moved with the dining set (part_02b: TX 0.75, TZ 4.55, top local y 0.778) -> keep the bottle on the tabletop
  { id: 'table', g: hgMakeCan(0.42, 0.778, 4.80), wx: 0.42 * hgK, wz: 4.80 * hgK, usedSeq: -1 },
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
  if (!playing || seated || propCarrying() || (FIGHT && FIGHT.dead)) return hgChoice;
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
  if (typeof spareDoorPrompt === 'function' && spareDoorPrompt()) return true;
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

/* Register the hangout TV / wall switches / sofa / LED remote with part_03's unified focus registry:
   the registry picks ONE scored aimed target for both the prompt and E/use, so these cannot steal E from
   doors, bed, dealer, props, etc. (or show a prompt without being aimed at). */
(function registerHangoutTargets() {
  const I = (typeof window !== 'undefined') ? window.__interact : null;
  if (!I || typeof I.add !== 'function') return;
  const canUse = () => {
    if (!playing || lounge.on || seated || propCarrying()) return false;
    try {
      if (typeof document !== 'undefined' && document.body && document.body.classList.contains('modal-open')) return false;
      if (window.__cutscene && window.__cutscene.active) return false;
      const CS = window.__casino && window.__casino.CS;
      if (CS && (CS.modal || CS.stationMode || CS.inCasino || CS.inMine)) return false;
      if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.dead || FIGHT.downed)) return false;
    } catch (e) { return false; }
    return true;
  };
  // TV
  I.add({
    id: 'hg_tv', owner: 'hangout',
    pos: () => [[0.70 * hgK, 1.28, 2.10 * hgK]],
    reach: 3.35, dot: 0.60,
    can: () => canUse() && hgNearTVAt(player.x / hgK, player.z / hgK),
    prompt: () => hgTvPrompt(),
    use: () => { hgTvEKey(); return true; }
  });
  // physical wall switches (bedroom lamp / LED strip keys + living-room switch)
  for (let i = 0; i < HG_SWITCHES.length; i++) {
    const sw = HG_SWITCHES[i];
    I.add({
      id: 'hg_switch_' + i, owner: 'hangout',
      pos: () => [[sw.wx, sw.wy, sw.wz]],
      reach: sw.id === 'living' ? 1.45 : 1.20,
      dot: sw.id === 'living' ? 0.72 : 0.62,
      can: canUse,
      prompt: () => {
        const on = hgSwitchState(sw.id);
        if (IS_MOBILE) return 'TAP USE — ' + sw.label + (on ? ' OFF' : ' ON');
        return 'E — ' + sw.label.toLowerCase() + (on ? ' off' : ' on');
      },
      use: () => { hgSetLightSwitch(sw.id); return true; }
    });
  }
  // sofa lounge
  for (let i = 0; i < hgSeats.length; i++) {
    const s = hgSeats[i];
    I.add({
      id: 'hg_seat_' + i, owner: 'hangout',
      pos: () => [[s.wx, 0.85, s.wz]],
      reach: 1.45, dot: 0.70,
      can: () => canUse() && player.onGround && player.y < 0.3,
      prompt: () => {
        const sofa = s.id === 'sofa';
        if (IS_MOBILE) return sofa ? 'TAP USE — SIT ON THE SOFA' : 'TAP USE — SIT IN THE ARMCHAIR';
        return sofa ? 'E — sit on the sofa' : 'E — sit in the armchair';
      },
      use: () => hgLoungeEnter(i)
    });
  }
  // handheld LED strip remote on the desk near the bedroom wall switch (same state as the wall LED key)
  try {
    if (typeof LED_REMOTE !== 'undefined' && LED_REMOTE && LED_REMOTE.g) {
      const p = [LED_REMOTE.wx, LED_REMOTE.wy + 0.03, LED_REMOTE.wz];
      I.add({
        id: 'hg_led_remote', owner: 'hangout',
        pos: () => [p],
        reach: 1.50, dot: 0.66,
        can: canUse,
        prompt: () => {
          const on = hgSwitchState('led');
          if (IS_MOBILE) return 'TAP USE — LED STRIP ' + (on ? 'OFF' : 'ON');
          return on ? 'E — turn LED strip off (remote)' : 'E — turn LED strip on (remote)';
        },
        use: () => { if (typeof poseAct === 'function') poseAct('use', 0.45); hgSwitchSet('led'); return true; }
      });
    }
  } catch (e) { }
})();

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
  if (typeof window.__uiTyping === 'function' && window.__uiTyping(e)) return;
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
  // All other E interactions (TV / wall switches / sofa / LED remote) are handled by part_03's single focused
  // target resolution via the registry above - this capture listener never steals or pre-empts E.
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
  hgSwitchSync(false);   // wall-switch keys + pilot LEDs always mirror the real light state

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
    // ceiling lamp switched off: zero it through the multiplier — the lights stay visible (toggling light.visible changes the
    // shader light count and recompiles every material in the scene)
    if (c === 5 && typeof lampOn !== 'undefined' && lampOn === false) m = 0;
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
    else if (ch === 1) ti *= 0.82 + 0.14 * Math.sin(totalT * 21.0) + 0.08 * Math.sin(totalT * 7.7 + 1.3);
  }
  hgTvI += (ti - hgTvI) * (1 - Math.exp(-dt * 5));
  hgTvLight.intensity = hgTvI;
  hgTvLight.color.r = tcr; hgTvLight.color.g = tcg; hgTvLight.color.b = tcb;
  hgTvAcc += dt;
  if (hgTvDirty || (hgTv.on && hgTvAcc >= 0.075)) {
    // skip the 2D redraw + WebGL texture upload while the room itself is hidden (casino / boss stages / cutscenes)
    if (typeof worldRoot === 'undefined' || worldRoot.visible) { hgTvAcc = 0; hgTvDrawNow(totalT); }
    else if (hgTvAcc > 0.3) hgTvAcc = 0.076;
  }

  /* --- energy drinks: auto-consume within 0.6 m while energy < 100, reset each round --- */
  const dseq = FIGHT.round.seq;
  for (let i = 0; i < HG_DRINKS.length; i++) {
    const d = HG_DRINKS[i];
    if (d.usedSeq !== dseq) {
      d.usedSeq = -1;
      if (!d.g.visible) d.g.visible = true;
      if (typeof window.__drinkSwap22 === 'function') window.__drinkSwap22(d, true);   // part_22: refill the Crane bottle model
    }
    if (d.g.visible && d.usedSeq !== dseq && !lounge.on && playing && !FIGHT.dead && player.y < 0.5 && FIGHT.en < ENERGY.max) {
      const dx = player.x - d.wx, dz = player.z - d.wz;
      if (dx * dx + dz * dz < 0.36) {
        FIGHT.en = Math.min(ENERGY.max, FIGHT.en + 40);
        d.usedSeq = dseq;
        // part_22: leave the empty Crane bottle standing on the table until the round resets; fallback = hide as before
        if (!(typeof window.__drinkSwap22 === 'function' && window.__drinkSwap22(d, false))) d.g.visible = false;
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

  /* --- prompts are handled by part_03's unified focus registry (TV/switches/sofa/LED remote are registered there) --- */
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
