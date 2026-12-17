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
const HG_TV_CHANNELS = ['NEWS', 'CARTOON', 'STATIC', 'SCREENSAVER'];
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
const hgTvMat = new THREE.MeshBasicMaterial({ map: hgTvTex, toneMapped: false, fog: false });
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
function hgTvDrawCartoon(t) {
  const g = hgTvCtx, w = HGT_W, h = HGT_H;
  // sky
  const sky = g.createLinearGradient(0, 0, 0, h * 0.78);
  sky.addColorStop(0, '#2f9de8'); sky.addColorStop(0.55, '#7fd0f7'); sky.addColorStop(1, '#d9f4ff');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // sun with rotating rays
  const sx = w - 58, sy = 46;
  g.save(); g.translate(sx, sy); g.rotate(t * 0.35);
  g.fillStyle = 'rgba(255,232,120,.35)';
  for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, -10); g.lineTo(-5, -46); g.lineTo(5, -46); g.closePath(); g.fill(); }
  g.restore();
  g.fillStyle = 'rgba(255,240,150,.45)'; g.beginPath(); g.arc(sx, sy, 30, 0, 6.2832); g.fill();
  g.fillStyle = '#ffe45c'; g.beginPath(); g.arc(sx, sy, 21, 0, 6.2832); g.fill();
  g.fillStyle = '#fff3a8'; g.beginPath(); g.arc(sx - 6, sy - 7, 7, 0, 6.2832); g.fill();
  // drifting clouds
  const cloud = (cx, cy, s) => { g.beginPath(); g.arc(cx, cy, 12 * s, 0, 6.2832); g.arc(cx + 15 * s, cy - 5 * s, 15 * s, 0, 6.2832); g.arc(cx + 32 * s, cy, 11 * s, 0, 6.2832); g.arc(cx + 16 * s, cy + 5 * s, 13 * s, 0, 6.2832); g.fill(); };
  g.fillStyle = 'rgba(255,255,255,.95)';
  for (let i = 0; i < 4; i++) { const cx = ((i * 118 + t * 16) % (w + 100)) - 50, cy = 26 + (i % 2) * 28 + i * 4; cloud(cx, cy, 0.8 + (i % 3) * 0.15); }
  // flapping birds
  g.strokeStyle = 'rgba(40,60,80,.6)'; g.lineWidth = 2; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const bx = ((t * 20 + i * 70) % (w + 40)) - 20, by = 58 + i * 11 + Math.sin(t * 2 + i) * 4, f = Math.sin(t * 8 + i * 1.7) * 4;
    g.beginPath(); g.moveTo(bx - 7, by - f * 0.5); g.quadraticCurveTo(bx - 3, by - 3 - f, bx, by); g.quadraticCurveTo(bx + 3, by - 3 - f, bx + 7, by - f * 0.5); g.stroke();
  }
  // hills
  g.fillStyle = '#57b85c'; g.beginPath(); g.moveTo(0, 168); g.quadraticCurveTo(70, 122, 150, 158); g.quadraticCurveTo(230, 128, 310, 160); g.quadraticCurveTo(350, 148, w, 164); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
  g.fillStyle = '#72d072'; g.beginPath(); g.moveTo(0, 186); g.quadraticCurveTo(100, 158, 200, 184); g.quadraticCurveTo(290, 168, w, 188); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
  // path + flowers
  g.fillStyle = '#e7d29a'; g.beginPath(); g.moveTo(150, h); g.quadraticCurveTo(196, 186, 244, h); g.closePath(); g.fill();
  for (let i = 0; i < 6; i++) {
    const fx = 20 + i * 62 + (i % 2) * 18, fy = 190 + (i % 3) * 5;
    g.fillStyle = ['#ff6b8a', '#ffd23f', '#ffffff'][i % 3];
    for (let p = 0; p < 5; p++) { const a = p * 1.2566 + i; g.beginPath(); g.arc(fx + Math.cos(a) * 3, fy + Math.sin(a) * 3, 2.2, 0, 6.2832); g.fill(); }
    g.fillStyle = '#ffb300'; g.beginPath(); g.arc(fx, fy, 1.8, 0, 6.2832); g.fill();
  }
  // bouncing buddy (squash & stretch, sparkle eyes)
  const hop = Math.abs(Math.sin(t * 3.2));
  const bx = w * 0.42 + Math.sin(t * 1.35) * 58, by = 160 - hop * 46;
  const sq = 1 + (1 - hop) * 0.16, st = 1 - (1 - hop) * 0.12;
  g.fillStyle = 'rgba(0,0,0,.20)'; g.beginPath(); g.ellipse(bx, 180, 22 * (1 - hop * 0.45), 6 * (1 - hop * 0.4), 0, 0, 6.2832); g.fill();
  g.save(); g.translate(bx, by); g.scale(st, sq);
  g.fillStyle = '#ff8a3c'; g.strokeStyle = '#8a3c12'; g.lineWidth = 3;
  g.beginPath(); g.arc(0, 0, 22, 0, 6.2832); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,220,170,.55)'; g.beginPath(); g.ellipse(-5, 6, 11, 9, -0.3, 0, 6.2832); g.fill();
  g.fillStyle = '#ff8a3c'; g.strokeStyle = '#8a3c12'; g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(-15, -16); g.lineTo(-19, -28); g.lineTo(-6, -20); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(15, -16); g.lineTo(19, -28); g.lineTo(6, -20); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(-8, -5, 6.5, 0, 6.2832); g.arc(8, -5, 6.5, 0, 6.2832); g.fill();
  const look = Math.sin(t * 0.9) * 1.5;
  g.fillStyle = '#1b1b22'; g.beginPath(); g.arc(-7 + look, -4, 3, 0, 6.2832); g.arc(9 + look, -4, 3, 0, 6.2832); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(-8 + look, -5.2, 1.1, 0, 6.2832); g.arc(8 + look, -5.2, 1.1, 0, 6.2832); g.fill();
  g.fillStyle = 'rgba(255,120,110,.45)'; g.beginPath(); g.arc(-15, 3, 4, 0, 6.2832); g.arc(15, 3, 4, 0, 6.2832); g.fill();
  g.strokeStyle = '#8a3c12'; g.lineWidth = 2.4; g.beginPath(); g.arc(0, 4, 8, 0.12, Math.PI - 0.12); g.stroke();
  g.restore();
  // butterflies
  for (let i = 0; i < 2; i++) {
    const fx = w * 0.25 + Math.sin(t * 1.7 + i * 2.1) * 40 + i * 190, fy = 92 + Math.cos(t * 2.3 + i * 1.3) * 18, fl = Math.abs(Math.sin(t * 14 + i)) * 4 + 1.5;
    g.fillStyle = i ? '#ffd34d' : '#ff7ab5';
    g.beginPath(); g.ellipse(fx - fl, fy, fl + 1, 4, -0.3, 0, 6.2832); g.ellipse(fx + fl, fy, fl + 1, 4, 0.3, 0, 6.2832); g.fill();
  }
  // title bug + episode chip
  g.fillStyle = '#ffde59'; g.strokeStyle = '#1b1b22'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(8, 8, 94, 24, 8); g.fill(); g.stroke();
  g.fillStyle = '#1b1b22'; g.font = 'bold 13px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('CARTOON', 17, 21);
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(w - 58, 8, 50, 20, 8); g.fill(); g.stroke();
  g.fillStyle = '#1b1b22'; g.font = 'bold 10px Arial'; g.textAlign = 'center'; g.fillText('EP 07', w - 33, 19);
  // bottom strip
  g.fillStyle = 'rgba(20,26,44,.85)'; g.fillRect(0, 200, w, 16);
  g.fillStyle = '#ffe98a'; g.font = 'bold 10px Arial'; g.textAlign = 'left'; g.fillText('★ TODAY: BUDDY GOES TO THE PARK — NEXT: THE BIG NAP ★', 10, 208.5);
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
