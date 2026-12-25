/* ================= CORE ================= */
'use strict';
/* Shared endgame-mode + typing helpers (used across many parts). */
window.__endingMode = function () {
  try { return (window.__casino && window.__casino.M && window.__casino.M.meta && window.__casino.M.meta.ending) || ''; } catch (e) { return ''; }
};
window.__antivirusMode = function () { return window.__endingMode() === 'antivirus'; };
window.__letBeMode = function () { return window.__endingMode() === 'letbe'; };
window.__uiTyping = function (e) {
  try {
    const isField = (t) => !!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable));
    const t = e && e.target;
    if (isField(t)) return true;
    if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"],.pc-os-overlay')) return true;
    if (isField(document.activeElement)) return true;
    if (document.body && document.body.classList.contains('admin-open')) return true;
    return false;
  } catch (err) { return false; }
};
/* Shared cutscene dialogue gate — use ONLY for genuine spoken dialogue (a named speaker's line
   the player must read: void conversation, SIM monologue, P4 alien dialogue, bed/letbe lines).
   Action beats, banner/name cards, narration and one-word barks must auto-advance on their
   authored timers instead (PETA/D4/Jazzy-boss/P2-end implosion were gated once, wrongly).
   Usage per cutscene tick: if (window.__dlg && window.__dlg.hold('sys-line-3', window.__dlgMin(text))) { freeze clock; }
   ready() enforces a minimum read time so the triggering click can't skip lines, and auto-releases
   after 20s so a gated line can never stall a cutscene forever. */
window.__dlg = (() => {
  // per-system gates (namespace = id prefix before the first '-'): two cutscenes can never
  // re-arm each other into a deadlock; one click releases every gate at once.
  const gates = new Map();
  let hintEl = null, vigEl = null, lastGate = null;
  function ensureEls() {
    try {
      if (!hintEl) {
        hintEl = document.createElement('div');
        hintEl.id = 'dlg-hint';
        hintEl.textContent = 'CLICK TO CONTINUE \u25B8';
        document.body.appendChild(hintEl);
      }
      if (!vigEl) {
        vigEl = document.createElement('div');
        vigEl.id = 'cine-vig';
        vigEl.setAttribute('aria-hidden', 'true');
        document.body.appendChild(vigEl);
      }
    } catch (e) { }
  }
  function setHint(on) { try { ensureEls(); if (hintEl) hintEl.classList.toggle('on', !!on); } catch (e) { } }
  function nsOf(id) { const s = String(id || ''); const i = s.indexOf('-'); return i > 0 ? s.slice(0, i) : s; }
  function gate(id) {
    const ns = nsOf(id);
    let g = gates.get(ns);
    if (!g) { g = { id: null, released: true, armedAt: 0 }; gates.set(ns, g); }
    return g;
  }
  function arm(id) {
    const g = gate(id);
    if (g.id !== id) { g.id = id; g.released = false; g.armedAt = performance.now(); }
    lastGate = g;
  }
  function ready(id, minMs) {
    arm(id);
    const g = gate(id);
    const min = Math.max(0, +minMs || 0);
    const elapsed = performance.now() - g.armedAt;
    const ok = (g.released && elapsed >= min) || elapsed >= 20000;   // 20s anti-stall auto-release
    setHint(!ok && elapsed >= min);
    return ok;
  }
  function hold(id, minMs) { return !ready(id, minMs); }
  function reset(ns) {
    try {
      if (ns) { const g = gates.get(nsOf(ns)); if (g) { g.id = null; g.released = true; } }
      else { for (const g of gates.values()) { g.id = null; g.released = true; } }
      setHint(false);
    } catch (e) { }
  }
  try {
    window.addEventListener('pointerdown', (e) => {
      try {
        if (!(e && e.button === 0 || (e && e.pointerType === 'touch'))) return;
        for (const g of gates.values()) { if (g.id && !g.released) g.released = true; }
      } catch (err) { }
    }, true);
  } catch (err) { }
  return {
    arm: arm, ready: ready, hold: hold, reset: reset,
    state: () => lastGate && lastGate.id ? { id: lastGate.id, released: lastGate.released, heldMs: Math.round(performance.now() - lastGate.armedAt) } : { id: null, released: true, heldMs: 0 }
  };
})();
window.__dlgMin = function (txt) {
  const len = txt ? String(txt).length : 0;
  return Math.min(3400, Math.max(900, 750 + len * 30));
};
const $ = s => document.querySelector(s);
const ui = $('#ui');
ui.innerHTML = `
<div id="crosshair"></div>
<div id="prompt"></div>
<canvas id="minimap" width="340" height="340"></canvas>
<div id="fps"></div>
<div id="hint"><span class="hint-title">CONTROLS</span><span><b>WASD</b> move</span><span><b>Mouse</b> look</span><span><b>LMB</b> light attack</span><span><b>RMB</b> heavy attack</span><span><b>Q</b> block</span><span><b>V</b> kick</span><span><b>X</b> dodge</span><span><b>Space</b> jump</span><span><b>Shift</b> sprint</span><span><b>T</b> third person</span><span><b>G</b> drop</span><span><b>H</b> throw</span><span><b>N</b> talk</span><span><b>B</b> emotes</span><span><b>K</b> cam lock</span><span><b>Enter</b> chat</span><span><b>E</b> use</span><span><b>4–7</b> use item</span><span><b>C</b> crouch</span><span><b>M</b> map</span><span><b>R</b> reset</span></div>
<div id="overlay">
  <div class="ui-menu" id="ui-menu">
    <div class="um-kicker"><span></span>1V1 DEATH BATTLE · BEDROOM ARENA<span></span></div>
    <div class="um-title">THE ROOM</div>
    <div class="um-sub" id="um-sub">READY TO FIGHT?</div>
    <button class="cta um-play" id="um-play" type="button">▶ ENTER THE ROOM</button>
    <div class="um-row">
      <button class="um-btn" id="um-settings" type="button"><i>⚙</i> SETTINGS</button>
      <button class="um-btn" id="um-customize" type="button"><i>🎨</i> CUSTOMIZE</button>
      <button class="um-btn" id="um-levels" type="button"><i>🏆</i> PROGRESS</button>
      <button class="um-btn" id="um-quality" type="button"><i>✦</i> QUALITY</button>
      <button class="um-btn" id="um-bots" type="button"><i>🤖</i> BOTS · OFF</button>
    </div>
    <div class="um-guide">
      <div class="um-grp"><div class="um-gh">MOVE</div>
        <div class="um-k"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>Walk</span></div>
        <div class="um-k"><kbd>Mouse</kbd><span>Look around</span></div>
        <div class="um-k"><kbd>Shift</kbd><span>Sprint</span></div>
        <div class="um-k"><kbd>Space</kbd><span>Jump</span></div>
        <div class="um-k"><kbd>C</kbd><span>Crouch</span></div></div>
      <div class="um-grp um-grp-fight"><div class="um-gh">FIGHT</div>
        <div class="um-k"><kbd class="k-l">Left click</kbd><span>Light attack</span></div>
        <div class="um-k"><kbd class="k-h">Right click</kbd><span>Heavy attack</span></div>
        <div class="um-k"><kbd class="k-b">Q</kbd><span>Block</span></div>
        <div class="um-k"><kbd class="k-k">V</kbd><span>Kick</span></div>
        <div class="um-k"><kbd class="k-r">X</kbd><span>Dodge roll</span></div></div>
      <div class="um-grp"><div class="um-gh">ROOM</div>
        <div class="um-k"><kbd>E</kbd><span>Use / pick up</span></div>
        <div class="um-k"><kbd>4</kbd>–<kbd>7</kbd><span>Use item</span></div>
        <div class="um-k"><kbd>N</kbd><span>Talk</span></div>
        <div class="um-k"><kbd>B</kbd><span>Emotes</span></div>
        <div class="um-k"><kbd>T</kbd><span>Third person</span></div>
        <div class="um-k"><kbd>G</kbd><span>Drop weapon</span><kbd>H</kbd><span>Throw weapon</span></div>
        <div class="um-k"><kbd>Tab</kbd><span>Room menu</span></div>
        <div class="um-k"><kbd>Esc</kbd><span>Pause</span><kbd>O</kbd><span>Options</span></div></div>
    </div>
    <div class="um-foot">CLICK ANYWHERE OR PRESS THE BUTTON TO START · HOST OR JOIN A FRIEND IN THE ROOM MENU AFTER YOU ENTER</div>
  </div>
</div>
<div id="toast"></div>
<div id="mobile">
  <div id="m-look"><span id="m-look-label">SWIPE TO LOOK</span></div>
  <button id="m-lobby-btn" class="m-ctl">PLAYERS</button>
  <div id="m-stick" class="m-ctl"><div id="m-knob"></div></div>
  <div id="m-actions" class="m-ctl">
    <div id="m-extra">
      <button data-act="view">VIEW</button>
      <button data-act="use">USE</button>
      <button data-act="crouch">CROUCH</button>
      <button data-act="talk">TALK</button>
      <button data-act="reset" id="m-reset">RESET</button>
    </div>
    <div id="m-grid">
      <button data-act="light">LIGHT</button>
      <button data-act="heavy">HEAVY</button>
      <button data-act="block">BLOCK</button>
      <button data-act="kick">KICK</button>
      <button data-act="roll">ROLL</button>
      <button data-act="jump">JUMP</button>
    </div>
  </div>
</div>
<div id="err"></div>`;
/* interaction prompt formatter: turns "E — pick up X" into a key chip + action text (shared by all prompt setters) */
window.__promptHTML = function (txt) {
  const s = String(txt == null ? '' : txt);
  const esc = (v) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const m = s.match(/^(.{1,34}?)\s*(?:—|–|-)\s*(.+)$/);
  if (!m) return esc(s);
  return '<span class="prompt-key">' + esc(m[1].trim()) + '</span><span class="prompt-act">' + esc(m[2].trim()) + '</span>';
};
/* admin-only corner error toasts: non-admins never see technical error text (errors still go to console);
   messages raised before part_35 defines window.__admin are queued and flushed when an admin panel/session opens */
(function () {
  const errEl = $('#err');
  try { if (errEl && errEl.parentNode && errEl.parentNode !== document.body) document.body.appendChild(errEl); } catch (e) { }
  const state = { queue: [], active: Object.create(null), lastMsg: '', lastAt: 0 };
  function isAdmin() { try { return !!(window.__admin && typeof window.__admin.isAdmin === 'function' && window.__admin.isAdmin()); } catch (e) { return false; } }
  function cleanMsg(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 300); }
  function hideErr() {
    try { if (!errEl) return; while (errEl.firstChild) errEl.removeChild(errEl.firstChild); errEl.textContent = ''; errEl.style.display = 'none'; errEl.classList.remove('show'); } catch (e) { }
  }
  function renderToast(msg) {
    if (!errEl || !isAdmin()) return;
    try {
      const d = document.createElement('div'); d.className = 'err-toast'; d.textContent = msg;
      errEl.appendChild(d); errEl.style.display = 'flex'; errEl.classList.add('show');
      state.active[msg] = true;
      requestAnimationFrame(function () { try { d.classList.add('on'); } catch (e) { } });
      setTimeout(function () {
        try {
          d.classList.remove('on');
          setTimeout(function () {
            try {
              if (d.parentNode) d.parentNode.removeChild(d);
              delete state.active[msg];
              if (errEl && !errEl.children.length) { errEl.classList.remove('show'); errEl.style.display = 'none'; }
            } catch (e) { }
          }, 240);
        } catch (e) { }
      }, 5000);
    } catch (e) { }
  }
  window.__adminErrPush = function (raw) {
    try {
      const msg = cleanMsg(raw); if (!msg) return;
      const now = Date.now();
      if (state.active[msg]) return;                              // currently visible duplicate
      if (state.lastMsg === msg && now - state.lastAt < 1800) return; // rapid identical repeat
      state.lastMsg = msg; state.lastAt = now;
      if (!isAdmin()) {
        // queue latest unique messages only (in-memory, never written into #err for non-admins)
        const i = state.queue.indexOf(msg); if (i >= 0) state.queue.splice(i, 1);
        state.queue.push(msg); if (state.queue.length > 6) state.queue.shift();
        hideErr();
        return;
      }
      renderToast(msg);
    } catch (e) { }
  };
  window.__errAdminSync = function () {
    try {
      if (!isAdmin()) { hideErr(); return; }
      const q = state.queue.splice(0, state.queue.length);
      for (const m of q) { if (!state.active[m]) renderToast(m); }
    } catch (e) { }
  };
  hideErr();
  window.addEventListener('error', function (e) {
    let msg = '';
    try { msg = (e && (e.message || (e.error && e.error.message))) || ''; } catch (er) { }
    if (!msg) { try { if (e && e.target && (e.target.src || e.target.href)) msg = 'Resource failed: ' + String(e.target.src || e.target.href).slice(0, 180); } catch (er) { } }
    if (!msg) msg = 'Script error';
    try { console.error('[error]', (e && e.error) || msg); } catch (er) { }
    window.__adminErrPush(msg);
  });
  window.addEventListener('unhandledrejection', function (e) {
    let msg = '';
    try { const r = e && e.reason; msg = (r && (r.message || r.stack)) ? (r.message || String(r)) : String(r || 'Unhandled rejection'); } catch (er) { msg = 'Unhandled rejection'; }
    try { console.error('[unhandledrejection]', e && e.reason); } catch (er) { }
    window.__adminErrPush('Promise: ' + msg);
  });
})();

if (typeof THREE === 'undefined') throw new Error('three.js failed to load');

const QS = new URLSearchParams(location.search);
const IS_MOBILE = QS.get('mobile') === '1'
  || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Silk/i.test(navigator.userAgent)
  || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
document.body.classList.toggle('mobile', IS_MOBILE);
if (IS_MOBILE) {
  const cta = $('#overlay .cta'); if (cta) cta.textContent = 'ENTER';
}
const ROOM = { hw: 1.8, hd: 1.8, h: 2.6 };            // half-width (x), half-depth (z), height
const WORLD_SCALE = 1.25;                               // arena enlargement while keeping the room design
const EYE = 1.62;
const rng = (seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)(20261215);
const rr = (a, b) => a + (b - a) * rng();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const TONE_EXPOSURE = 1.04;                             // single source of truth for exposure (the post grade pass reads this too)
let ENV_INTENSITY_SCALE = 1;                            // 1 across the closure; part_04 lowers it when the IBL cube is captured without ACES tone mapping
const ENV_METAL = 1.18, ENV_DIELECTRIC = 0.48;          // IBL reflection strengths (mat() + part_04 buildIBL share these)
// antialias: true covers the no-post (low quality) path with the canvas' own MSAA; the post path uses multisampled render targets (part_04)
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, IS_MOBILE ? 1.25 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = TONE_EXPOSURE;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const MAX_ANISO = Math.max(1, Math.min(16, renderer.capabilities.getMaxAnisotropy() || 1));
document.body.insertBefore(renderer.domElement, document.body.firstChild);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07070b);
scene.fog = new THREE.FogExp2(0x0b0a10, 0.028);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.03, 60);
camera.rotation.order = 'YXZ';
scene.add(camera);
camera.add(new THREE.PointLight(0xfff0e0, 0.05, 2.2, 2)); // subtle "you are here" fill

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ---------- helpers ---------- */
const colliders = [];
function addCol(x1, z1, x2, z2, top = 3.0) { colliders.push({ x1: Math.min(x1, x2), x2: Math.max(x1, x2), z1: Math.min(z1, z2), z2: Math.max(z1, z2), top }); }

function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding; t.anisotropy = MAX_ANISO;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return t;
}
function linearTex(t) { const c = t.clone(); c.encoding = THREE.LinearEncoding; c.needsUpdate = true; return c; }
function imgTex(name) {
  const t = new THREE.TextureLoader().load(window.TEX[name]);
  t.encoding = THREE.sRGBEncoding; t.anisotropy = MAX_ANISO; return t;
}
// bundled image texture with explicit tiling (imgTex leaves wrap/repeat at defaults): rx,ry tiles; o.linear for data maps
function imgTexR(name, rx, ry, o = {}) {
  const t = imgTex(name);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry === undefined ? rx : ry);
  if (o.linear) t.encoding = THREE.LinearEncoding;
  t.needsUpdate = true;
  return t;
}
function mat(o) {
  const q = Object.assign({}, o);                        // never mutate the caller's options (callers reuse the object)
  if (q.roughness === undefined && q.roughnessMap === undefined) q.roughness = 0.8;
  // clamp high-frequency bump strength so plaster/fabric do not sparkle at grazing angles
  if (q.bumpScale !== undefined) q.bumpScale = Math.min(q.bumpScale, 0.012);
  // bare matte surfaces without detail maps of their own get the shared tiling micro-roughness / micro-bump
  if (!q.roughnessMap && !q.metalnessMap && !q.map && !q.aoMap && !q.transparent && !q.envMap) {
    const metal = q.metalness || 0;
    if (metal < 0.5) q.roughnessMap = microRoughTex;
    if (q.bumpMap === undefined && q.bumpScale === undefined && q.roughness >= 0.8 && metal < 0.5) { q.bumpMap = microBumpTex; q.bumpScale = 0.0016; }
  }
  // matching IBL defaults for materials created after the cube capture (part_04 applies the same numbers to the room)
  if (q.envMapIntensity === undefined) q.envMapIntensity = ((q.metalness || 0) > 0.5 ? ENV_METAL : ENV_DIELECTRIC) * ENV_INTENSITY_SCALE;
  return new THREE.MeshStandardMaterial(q);
}
function mesh(geo, m, x, y, z, o = {}) {
  const ms = new THREE.Mesh(geo, m); ms.position.set(x, y, z);
  if (o.rx) ms.rotation.x = o.rx; if (o.ry) ms.rotation.y = o.ry; if (o.rz) ms.rotation.z = o.rz;
  if (o.sc) ms.scale.set(o.sc[0], o.sc[1], o.sc[2]);
  ms.castShadow = o.cast !== false; ms.receiveShadow = o.recv !== false;
  (o.parent || scene).add(ms); return ms;
}
function box(w, h, d, m, x, y, z, o = {}) { return mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, o); }
function cyl(rt, rb, h, m, x, y, z, o = {}) { return mesh(new THREE.CylinderGeometry(rt, rb, h, o.seg || 18, 1, !!o.open), m, x, y, z, o); }
function sph(r, m, x, y, z, o = {}) { return mesh(new THREE.SphereGeometry(r, o.ws || 18, o.hs || 12), m, x, y, z, o); }
function plane(w, h, m, x, y, z, o = {}) { return mesh(new THREE.PlaneGeometry(w, h, o.sx || 1, o.sy || 1), m, x, y, z, o); }
function tube(pts, r, m, o = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  return mesh(new THREE.TubeGeometry(curve, o.seg || 24, r, o.rs || 6, false), m, 0, 0, 0, o);
}

function rbox(w, h, d, r, m, x, y, z, o = {}) {
  r = Math.max(0.001, Math.min(r, w / 2 - 0.002, d / 2 - 0.002, h / 2 - 0.002));
  const b = Math.min(r * 0.55, h * 0.33);
  const sw = w - 2 * b, sd = d - 2 * b, sr = Math.max(0.002, r - b);
  const hw = sw / 2 - sr, hd = sd / 2 - sr;
  const sh = new THREE.Shape();
  sh.moveTo(-hw, -sd / 2); sh.lineTo(hw, -sd / 2);
  sh.absarc(hw, -hd, sr, -Math.PI / 2, 0, false); sh.lineTo(sw / 2, hd);
  sh.absarc(hw, hd, sr, 0, Math.PI / 2, false); sh.lineTo(-hw, sd / 2);
  sh.absarc(-hw, hd, sr, Math.PI / 2, Math.PI, false); sh.lineTo(-sw / 2, -hd);
  sh.absarc(-hw, -hd, sr, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(sh, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 5, steps: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, -(h / 2 - b), 0);
  return mesh(g, m, x, y, z, o);
}
function blob(w, d, x, z, op = 0.45, y = 0.004) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shadowBlobTex, color: 0x000000, transparent: true, opacity: op, depthWrite: false, fog: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 2; scene.add(m); return m;
}

/* ---------- shared textures ---------- */
// warm oak plank floor — pre-rendered 1024px tile (1.64 m): 8 full-length boards (20 cm wide) with
// staggered end joints, cathedral grain, knots, bevel gaps and low-frequency sheen variation.
// Bump + ORM are rendered from the same per-plank parameters so seams / grain line up 1:1.
const floorTex = imgTexR('fl_oak_floor', 2.2, 2.2);
const floorRoughTex = imgTexR('fl_oak_bump', 2.2, 2.2, { linear: true });   // plank bump map (linear)

const woodTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#8b6543'; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 130; k++) {
    const y = rr(0, h); g.strokeStyle = `rgba(${rr(48, 108)},${rr(30, 70)},${rr(16, 42)},${rr(0.08, 0.28)})`;
    g.lineWidth = rr(0.8, 3); g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 48) g.lineTo(x, y + Math.sin(x * 0.02 + k) * rr(2, 8)); g.stroke();
  }
  for (let k = 0; k < 7; k++) { g.fillStyle = 'rgba(46,28,16,.40)'; g.fillRect(0, rr(0, h), w, rr(1, 2.4)); }
}, { repeat: [1, 1] });

const creamDoorTex = canvasTex(512, 1024, (g, w, h) => {
  g.fillStyle = '#cdc3b3'; g.fillRect(0, 0, w, h);
  // horizontal ash/oak veneer bands (matching the real door in the photos)
  for (let y = 0; y < h; y += 26) {
    const tone = rr(-9, 9);
    g.fillStyle = `rgb(${205 + tone},${195 + tone},${179 + tone})`; g.fillRect(0, y, w, 26);
    g.fillStyle = 'rgba(130,118,102,.18)'; g.fillRect(0, y, w, 1.5);
  }
  for (let k = 0; k < 110; k++) {
    const y = rr(0, h); g.strokeStyle = `rgba(${rr(140, 178)},${rr(130, 165)},${rr(114, 148)},${rr(0.10, 0.28)})`;
    g.lineWidth = rr(1, 3.2); g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 40) g.lineTo(x, y + Math.sin(x * 0.013 + k * 1.7) * rr(0.8, 3.5)); g.stroke();
  }
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.11)'); gr.addColorStop(.38, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.15)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
const oakDoorTex = canvasTex(512, 1024, (g, w, h) => {
  g.fillStyle = '#a8895f'; g.fillRect(0, 0, w, h);
  // horizontal light-oak planks (matching the real bathroom door in the photos)
  for (let y = 0; y < h; y += 64) {
    const tone = rr(-10, 10);
    g.fillStyle = `rgb(${171 + tone},${139 + tone},${99 + tone})`; g.fillRect(0, y, w, 64);
    g.fillStyle = 'rgba(84,62,40,.32)'; g.fillRect(0, y, w, 2);
    g.fillStyle = 'rgba(255,236,205,.12)'; g.fillRect(0, y + 2, w, 1.5);
  }
  for (let k = 0; k < 150; k++) {
    const y = rr(0, h); g.strokeStyle = `rgba(${rr(96, 132)},${rr(72, 104)},${rr(44, 70)},${rr(0.08, 0.22)})`;
    g.lineWidth = rr(1, 3); g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 36) g.lineTo(x, y + Math.sin(x * 0.014 + k * 1.3) * rr(0.8, 3.4)); g.stroke();
  }
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,240,214,.10)'); gr.addColorStop(.4, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.20)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
const greyDoorTex = canvasTex(512, 1024, (g, w, h) => {
  g.fillStyle = '#c4beb6'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 28) {
    const tone = rr(-7, 7);
    g.fillStyle = `rgb(${194 + tone},${189 + tone},${181 + tone})`; g.fillRect(0, y, w, 28);
  }
  for (let k = 0; k < 85; k++) {
    const y = rr(0, h); g.strokeStyle = `rgba(${rr(120, 158)},${rr(116, 152)},${rr(110, 144)},${rr(0.10, 0.26)})`;
    g.lineWidth = rr(1, 3.5); g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 40) g.lineTo(x, y + Math.sin(x * 0.02 + k) * rr(1, 4)); g.stroke();
  }
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.1)'); gr.addColorStop(.4, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.14)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});

const ledTex = canvasTex(128, 8, (g, w, h) => {
  const base = g.createLinearGradient(0, 0, 0, h); base.addColorStop(0, '#ff5a2a'); base.addColorStop(0.5, '#ff7a3a'); base.addColorStop(1, '#c2200a');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) {
    const x = i * 32 + 16; const gr = g.createRadialGradient(x, 4, 0, x, 4, 9);
    gr.addColorStop(0, '#fff4dc'); gr.addColorStop(0.35, '#ffc27a'); gr.addColorStop(1, 'rgba(255,70,30,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, 4, 9, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(60,6,0,.45)'; for (let i = 0; i < 4; i++) g.fillRect(i * 32, 0, 3, h);
});
ledTex.wrapS = THREE.RepeatWrapping;

const shadowBlobTex = canvasTex(128, 128, (g, w, h) => {
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.68)'); gr.addColorStop(0.55, 'rgba(0,0,0,.34)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});

// fine-grain fabric / leather bump (grayscale, linear) — cheap surface detail for soft furniture
const fabricBump = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const img = g.createImageData(128, 128); const d = img.data;
  for (let i = 0; i < 128 * 128; i++) { const v = 120 + Math.floor(rr(-38, 38)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(40,40,40,.35)'; g.lineWidth = 1;
  for (let k = 0; k < 24; k++) { g.beginPath(); const x = rr(0, 128), y = rr(0, 128); g.moveTo(x, y); g.lineTo(x + rr(-30, 30), y + rr(-6, 6)); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = MAX_ANISO; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
})();

// woven twill fabric texture (colour-neutral, used as map + bump on sofas, armchairs, rugs, curtains)
const weaveTex = (() => {
  const S = 256, T = 4;
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, S, S);
  // 2/2 twill: each 4px cell is a warp (vertical) or weft (horizontal) yarn crossing, with soft round shading
  for (let y = 0; y < S; y += T) for (let x = 0; x < S; x += T) {
    const warpTop = (((x + y) / T) & 3) < 2;
    const tone = 196 + Math.floor(rr(-20, 22));
    let gr;
    if (warpTop) {
      gr = g.createLinearGradient(x, 0, x + T, 0);
      gr.addColorStop(0, `rgb(${tone - 34},${tone - 34},${tone - 34})`);
      gr.addColorStop(0.42, `rgb(${tone + 20},${tone + 20},${tone + 20})`);
      gr.addColorStop(1, `rgb(${tone - 28},${tone - 28},${tone - 28})`);
    } else {
      gr = g.createLinearGradient(0, y, 0, y + T);
      gr.addColorStop(0, `rgb(${tone - 30},${tone - 30},${tone - 30})`);
      gr.addColorStop(0.42, `rgb(${tone + 16},${tone + 16},${tone + 16})`);
      gr.addColorStop(1, `rgb(${tone - 26},${tone - 26},${tone - 26})`);
    }
    g.fillStyle = gr; g.fillRect(x, y, T, T);
  }
  // slub / heather flecks (yarn thickness + dye variation) so the weave is not mechanical
  for (let k = 0; k < 90; k++) {
    const vx = Math.floor(rr(0, S / T)) * T, len = rr(3, 14) * T, yy = rr(0, S);
    g.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${rr(0.04, 0.11)})` : `rgba(0,0,0,${rr(0.04, 0.11)})`;
    if (rng() > 0.5) g.fillRect(vx, yy, T, len); else g.fillRect(yy, vx, len, T);
  }
  for (let k = 0; k < 26; k++) { // faint full-length warp / weft streaks
    const vx = Math.floor(rr(0, S / T)) * T, a = rr(0.03, 0.08);
    g.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    if (rng() > 0.5) g.fillRect(vx, 0, T, S); else g.fillRect(0, vx, S, T);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); t.anisotropy = MAX_ANISO; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.encoding = THREE.sRGBEncoding; return t;
})();
const weaveBump = linearTex(weaveTex);
// neutral wood-grain map (tinted by material colour) for tables, wardrobes, cabinets
const woodGrainTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#c9b8a4'; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 170; k++) {
    const y = rr(0, h); g.strokeStyle = `rgba(${rr(60, 120)},${rr(40, 86)},${rr(24, 60)},${rr(0.06, 0.26)})`;
    g.lineWidth = rr(0.6, 2.8); g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 40) g.lineTo(x, y + Math.sin(x * 0.018 + k * 0.7) * rr(1.5, 7)); g.stroke();
  }
  for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(50,32,18,.22)'; g.beginPath(); g.ellipse(rr(40, w - 40), rr(40, h - 40), rr(8, 18), rr(3, 7), rr(0, 3), 0, 7); g.fill(); }
}, { repeat: [1, 1] });
const woodBump = linearTex(woodGrainTex);

/* ---------- channel-packed ORM textures: R = ambient occlusion, G = roughness, B = metalness ---------- */
function makeORM(size, draw, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  draw(g, size, size);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.LinearEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = MAX_ANISO; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
const floorORM = imgTexR('fl_oak_orm', 2.2, 2.2, { linear: true });   // R=AO, G=roughness (satin boards + matte gaps), B=0
const woodORM = makeORM(512, (g, w, h) => {
  g.fillStyle = 'rgb(242,150,0)'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 150; k++) {
    const y = rr(0, h); g.strokeStyle = `rgb(0,${Math.floor(rr(6, 42))},0)`; g.lineWidth = rr(0.8, 3);
    g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 40) g.lineTo(x, y + Math.sin(x * 0.018 + k * 0.7) * rr(1.5, 6)); g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 8; k++) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, rr(0, h), w, rr(1, 2.4)); }
  for (let k = 0; k < 4; k++) { const gr = g.createRadialGradient(rr(60, w - 60), rr(60, h - 60), 4, rr(60, w - 60), rr(60, h - 60), rr(40, 90)); gr.addColorStop(0, 'rgba(0,0,0,.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
}, [1, 1]);
const weaveORM = makeORM(256, (g, w, h) => {
  // per-thread AO + roughness (warp/weft slightly differ) so rugs & sofas get a real woven relief
  const T = 4;
  for (let y = 0; y < h; y += T) for (let x = 0; x < w; x += T) {
    const warpTop = (((x + y) / T) & 3) < 2;
    const ao = Math.floor(warpTop ? rr(214, 236) : rr(222, 242));
    const ro = Math.floor(warpTop ? rr(224, 244) : rr(216, 238));
    g.fillStyle = `rgb(${ao},${ro},0)`; g.fillRect(x, y, T, T);
  }
  // soft sheen / wear patches (roughness variation) — wrapped blobs keep the tile seamless
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 14; k++) {
    const cx = rr(0, w), cy = rr(0, h), r = rr(26, 78);
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      const gr = g.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, r);
      gr.addColorStop(0, `rgba(0,${Math.floor(rr(16, 36))},0,.55)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(cx + ox - r, cy + oy - r, r * 2, r * 2);
    }
  }
  g.globalCompositeOperation = 'source-over';
}, [5, 5]);
const plasterORM = imgTexR('fl_plaster_orm', 3, 2, { linear: true });   // R=AO, G=roughness (matte paint + soft sheen patches)

/* ---------- shared micro-detail maps for mat(): tiling roughness variation + fine bump (cached, never per-object) ---------- */
const mrng = (seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)(0x51f3);
const microRoughTex = makeORM(256, (g, w, h) => {
  g.fillStyle = 'rgb(255,240,0)'; g.fillRect(0, 0, w, h);          // R = AO (unused), G = roughness ~0.94, B = metal 0
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 80; k++) {                                    // soft polished / worn patches
    const cx = mrng() * w, cy = mrng() * h, r = 12 + mrng() * 44;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, `rgba(0,${Math.floor(10 + mrng() * 14)},0,.55)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  g.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(0,0,0,${0.02 + mrng() * 0.05})`; g.fillRect(mrng() * w, mrng() * h, 1 + mrng() * 2, 1 + mrng() * 2); }
}, [2, 2]);
const microBumpTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const img = g.createImageData(128, 128); const d = img.data;
  for (let i = 0; i < 128 * 128; i++) { const v = 128 + Math.floor((mrng() - 0.5) * 86); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
})();

const leafTex = (() => {
  const t = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.save(); g.translate(64, 64); g.rotate(0.5);
    const gr = g.createLinearGradient(-40, -50, 40, 50); gr.addColorStop(0, '#6ea844'); gr.addColorStop(1, '#2e5a22');
    g.fillStyle = gr; g.beginPath();
    g.moveTo(0, -54); g.bezierCurveTo(42, -34, 44, 18, 0, 54); g.bezierCurveTo(-44, 18, -42, -34, 0, -54); g.fill();
    g.strokeStyle = 'rgba(20,45,15,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -50); g.lineTo(0, 54); g.stroke();
    for (let i = -30; i < 40; i += 16) { g.beginPath(); g.moveTo(0, i); g.lineTo(26, i - 14); g.moveTo(0, i); g.lineTo(-26, i - 14); g.stroke(); }
    g.restore();
  });
  return t;
})();
const leafMats = [0x6ea844, 0x4d8434, 0x2f5f24, 0x86b957].map(c => mat({ map: leafTex, color: c, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, transparent: false }));

/* ---------- materials ---------- */
// subtle plaster roller texture so walls catch the light instead of reading flat
// (pre-rendered: trowel undulation + orange-peel roller stipple + roller lap streaks)
const plasterBump = imgTexR('fl_plaster_bump', 3, 2, { linear: true });
const wallTex = imgTexR('fl_plaster_col', 3, 2);          // paint tone variation, roller stipple, hairline cracks
const ceilTex = imgTexR('fl_ceil_col', 2.2, 2.2);         // ceiling paint + faint water / age marks
// NOTE: wallTex/ceilTex average ~0.84 linear, so the base colour is lifted ~15% vs pre-texture (0x4a4753 -> 0x5c5865)
// to keep the walls the same warm neutral plaster instead of flat dark mauve; bump kept subtle (no sandpaper grain).
const wallMat = mat({ color: 0x5c5865, map: wallTex, roughness: 1, metalness: 0, bumpMap: plasterBump, bumpScale: 0.0035, roughnessMap: plasterORM, aoMap: plasterORM, aoMapIntensity: 0.3 });
const ceilMat = mat({ color: 0x3a3643, map: ceilTex, roughness: 1, bumpMap: plasterBump, bumpScale: 0.0028, roughnessMap: plasterORM });
const floorMat = new THREE.MeshPhysicalMaterial({ map: floorTex, roughnessMap: floorORM, metalnessMap: floorORM, aoMap: floorORM, aoMapIntensity: 0.80, bumpMap: floorRoughTex, bumpScale: 0.006, color: 0xffffff, roughness: 1.0, metalness: 0.02, clearcoat: 0.34, clearcoatRoughness: 0.26 });
const whitePlastic = mat({ color: 0xe8e6e0, roughness: 0.50 });
const whiteMatte = mat({ color: 0xdcdad4, roughness: 0.85 });
const blackMat = mat({ color: 0x121214, roughness: 0.55 });
const blackSoft = mat({ color: 0x19181c, roughness: 0.92 });
const steel = mat({ color: 0x9a9da4, roughness: 0.28, metalness: 0.88 });
const darkSteel = mat({ color: 0x2c2d31, roughness: 0.42, metalness: 0.68 });
const chrome = mat({ color: 0xd8dce4, roughness: 0.14, metalness: 0.96 });
const glassM = new THREE.MeshPhysicalMaterial({ color: 0xd2dde0, roughness: 0.08, metalness: 0.1, clearcoat: 1.0, clearcoatRoughness: 0.05, transparent: true, opacity: 0.12 });
const redGlow = new THREE.MeshBasicMaterial({ color: 0xff3014 });
// HDR boost on the LED strip so only it crosses the bloom threshold (kept just above the raised post threshold)
const LED_HDR = new THREE.Color(2.15, 2.15, 2.15);
const ledStripMat = new THREE.MeshBasicMaterial({ map: ledTex, color: LED_HDR });
const ledStripMat2 = new THREE.MeshBasicMaterial({ map: ledTex, color: LED_HDR });

/* ================= SHELL ================= */
const shell = new THREE.Group(); scene.add(shell);
const R = ROOM;

// floor
const floor = mesh(new THREE.PlaneGeometry(R.hw * 2, R.hd * 2), floorMat, 0, 0, 0, { rx: -Math.PI / 2, cast: false, parent: shell });
// ceiling
mesh(new THREE.PlaneGeometry(R.hw * 2, R.hd * 2), ceilMat, 0, R.h, 0, { rx: Math.PI / 2, cast: false, parent: shell });

// walls: W (x=-1.8), E (x=+1.8), S (z=+1.8) simple boxes; N (z=-1.8) built around the window opening
const WT = 0.1;
box(WT, R.h, R.hd * 2, wallMat, -R.hw - WT / 2, R.h / 2, 0, { parent: shell });         // W
box(WT, R.h, R.hd * 2, wallMat, R.hw + WT / 2, R.h / 2, 0, { parent: shell });          // E
// S wall with the doorway opening to the living room (cream door under the AC, x:[-1.165,-0.315], h:2.04)
box(-1.165 - (-R.hw - WT), R.h, WT, wallMat, (-R.hw - WT - 1.165) / 2, R.h / 2, R.hd + WT / 2, { parent: shell });
box(R.hw + WT + 0.315, R.h, WT, wallMat, (R.hw + WT - 0.315) / 2, R.h / 2, R.hd + WT / 2, { parent: shell });
box(0.85, R.h - 2.04, WT, wallMat, -0.74, (2.04 + R.h) / 2, R.hd + WT / 2, { parent: shell });
// skirting boards (leave gaps at the door casings on the south wall)
const skirtM = mat({ color: 0x34323d, roughness: 0.62 });
box(2 * R.hw, 0.09, 0.022, skirtM, 0, 0.045, -R.hd + 0.011, { parent: shell, cast: false });
box(0.022, 0.09, 2 * R.hd, skirtM, R.hw - 0.011, 0.045, 0, { parent: shell, cast: false });
box(0.022, 0.09, 2 * R.hd, skirtM, -R.hw + 0.011, 0.045, 0, { parent: shell, cast: false });
for (const [a, b] of [[-R.hw, -1.23], [-0.24, 0.785], [1.705, R.hw]]) rbox(b - a, 0.09, 0.022, 0.004, skirtM, (a + b) / 2, 0.045, R.hd - 0.011, { parent: shell, cast: false });

/* ---------- baked-style contact occlusion: soft dark gradients where walls meet the floor and at corners (1 draw call, no lights) ---------- */
const aoGradTex = canvasTex(128, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (let y = 0; y < h; y++) { const a = Math.pow(y / (h - 1), 1.65) * 0.70; g.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`; g.fillRect(0, y, 60, 1); }      // left half: wall-base gradient (dark at floor)
  for (let x = 0; x < 64; x++) { const a = Math.pow(1 - x / 63, 2.0) * 0.64; g.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`; g.fillRect(64 + x, 0, 1, h); }     // right half: corner gradient (dark at its left edge)
});
aoGradTex.generateMipmaps = false; aoGradTex.minFilter = aoGradTex.magFilter = THREE.LinearFilter;
aoGradTex.wrapS = aoGradTex.wrapT = THREE.ClampToEdgeWrapping;
const contactAO = (() => {
  const hw = R.hw, hd = R.hd, pos = [], uv = [], idx = [];
  // p = bottom-left corner, r = right vector, u = up vector, t = [uA,vA, uB,vB, uC,vC, uD,vD]
  const quad = (p, r, u, t) => {
    const n = pos.length / 3;
    pos.push(p[0], p[1], p[2], p[0] + r[0], p[1] + r[1], p[2] + r[2], p[0] + r[0] + u[0], p[1] + r[1] + u[1], p[2] + r[2] + u[2], p[0] + u[0], p[1] + u[1], p[2] + u[2]);
    uv.push(t[0], t[1], t[2], t[3], t[4], t[5], t[6], t[7]);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const B = [0.02, 0, 0.46, 0, 0.46, 1, 0.02, 1];        // wall-base gradient (v = 0 at the floor)
  const CD = [0.52, 0.5, 0.96, 0.5, 0.96, 0.5, 0.52, 0.5]; // corner gradient, dark on the left edge
  const CM = [0.96, 0.5, 0.52, 0.5, 0.52, 0.5, 0.96, 0.5]; // corner gradient, dark on the right edge
  const up = [0, 0.5, 0], cu = [0, R.h - 0.06, 0];
  // wall bases (S wall split around the living-room doorway opening)
  quad([-hw, 0.004, -hd + 0.03], [2 * hw, 0, 0], up, B);
  quad([-hw, 0.004, hd - 0.03], [hw - 1.175, 0, 0], up, B);
  quad([-0.305, 0.004, hd - 0.03], [hw + 0.305, 0, 0], up, B);
  quad([hw - 0.03, 0.004, -hd], [0, 0, 2 * hd], up, B);
  quad([-hw + 0.03, 0.004, -hd], [0, 0, 1.4 + hd], up, B);
  // vertical corners (SW skipped: the closet fills it)
  quad([-hw + 0.005, 0.004, -hd + 0.032], [0.36, 0, 0], cu, CD);              // NW on N wall
  quad([-hw + 0.032, 0.004, -hd + 0.006], [0, 0, 0.36], cu, CD);              // NW on W wall
  quad([hw - 0.365, 0.004, -hd + 0.032], [0.36, 0, 0], cu, CM);               // NE on N wall
  quad([hw - 0.032, 0.004, -hd + 0.006], [0, 0, 0.36], cu, CD);               // NE on E wall
  quad([hw - 0.032, 0.004, hd - 0.366], [0, 0, 0.36], cu, CM);                // SE on E wall
  quad([hw - 0.365, 0.004, hd - 0.032], [0.36, 0, 0], cu, CM);                // SE on S wall
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ map: aoGradTex, color: 0x000000, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false });
  const ms = new THREE.Mesh(g, m); ms.name = 'contact-ao'; ms.renderOrder = 1; ms.matrixAutoUpdate = false; ms.frustumCulled = false;
  ms.castShadow = false; ms.receiveShadow = false; shell.add(ms); return ms;
})();
// N wall with window opening x:[-1.06,0.36] y:[0.95,2.2]
const WIN = { x1: -1.06, x2: 0.36, y1: 0.95, y2: 2.2 };
const NWZ = -R.hd - WT / 2;
box(WIN.x1 - (-R.hw), R.h, WT, wallMat, (-R.hw + WIN.x1) / 2, R.h / 2, NWZ, { parent: shell });
box(R.hw - WIN.x2, R.h, WT, wallMat, (WIN.x2 + R.hw) / 2, R.h / 2, NWZ, { parent: shell });
box(WIN.x2 - WIN.x1, WIN.y1, WT, wallMat, (WIN.x1 + WIN.x2) / 2, WIN.y1 / 2, NWZ, { parent: shell });
box(WIN.x2 - WIN.x1, R.h - WIN.y2, WT, wallMat, (WIN.x1 + WIN.x2) / 2, (WIN.y2 + R.h) / 2, NWZ, { parent: shell });

/* ---------- window ---------- */
const winG = new THREE.Group(); shell.add(winG);
const frM = mat({ color: 0xe4e2dc, roughness: 0.5 });
const zc = -R.hd - 0.045;              // window frame center depth
const wW = WIN.x2 - WIN.x1, wH = WIN.y2 - WIN.y1, wcx = (WIN.x1 + WIN.x2) / 2, wcy = (WIN.y1 + WIN.y2) / 2;
// outer frame
rbox(0.07, wH, 0.12, 0.008, frM, WIN.x1 + 0.035, wcy, zc, { parent: winG, cast: false });
rbox(0.07, wH, 0.12, 0.008, frM, WIN.x2 - 0.035, wcy, zc, { parent: winG, cast: false });
rbox(wW, 0.07, 0.12, 0.008, frM, wcx, WIN.y2 - 0.035, zc, { parent: winG, cast: false });
rbox(wW, 0.07, 0.12, 0.008, frM, wcx, WIN.y1 + 0.035, zc, { parent: winG, cast: false });
// sill
rbox(wW + 0.16, 0.035, 0.16, 0.01, frM, wcx, WIN.y1 - 0.005, -R.hd + 0.02, { parent: winG, cast: false });
// center mullion
box(0.075, wH, 0.1, frM, wcx, wcy, zc, { parent: winG, cast: false });
// sash inner frames
for (const sx of [WIN.x1 + 0.07 + (wW / 2 - 0.07) / 2, wcx + (wW / 2 - 0.07) / 2]) {
  box(0.045, wH - 0.14, 0.06, frM, sx, wcy, zc, { parent: winG, cast: false, recv: false });
}
// handle
cyl(0.012, 0.012, 0.11, whitePlastic, wcx + 0.065, 1.32, -R.hd - 0.005, { parent: winG, cast: false });
box(0.035, 0.02, 0.03, whitePlastic, wcx + 0.045, 1.37, -R.hd - 0.005, { parent: winG, cast: false });
// glass (faint)
plane(wW - 0.1, wH - 0.1, glassM, wcx, wcy, -R.hd - 0.03, { parent: winG, cast: false, recv: false });
// roller shutters (perforated dark charcoal-brown slats matching the photos) covering upper 60%
const shutTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#38332f'; g.fillRect(0, 0, w, h);
  const slat = 26;
  for (let y = 0; y < h; y += slat) {
    const gr = g.createLinearGradient(0, y, 0, y + slat);
    gr.addColorStop(0, '#5a534c'); gr.addColorStop(0.45, '#3e3934'); gr.addColorStop(0.82, '#24211e'); gr.addColorStop(1, '#686058');
    g.fillStyle = gr; g.fillRect(0, y, w, slat);
    g.fillStyle = 'rgba(18,16,14,.7)'; g.fillRect(0, y + slat - 2, w, 2);
    for (let r = 0; r < 2; r++) {
      const yy = y + 8 + r * 9;
      for (let x = 10; x < w; x += 22) {
        g.fillStyle = 'rgba(255,250,235,.95)'; g.fillRect(x, yy, 9, 4.2);
        g.fillStyle = 'rgba(255,242,215,.45)'; g.fillRect(x - 2, yy - 2, 13, 8.2);
      }
    }
  }
});
const shutB = mesh(new THREE.PlaneGeometry(wW - 0.12, wH * 0.60), mat({ map: shutTex, roughness: 0.72, emissive: 0x3b362e, emissiveMap: shutTex, emissiveIntensity: 0.24 }), wcx, WIN.y2 - wH * 0.30 - 0.02, -R.hd - 0.012, { parent: winG, cast: false, recv: false });
// shutter cassette
box(wW - 0.08, 0.07, 0.09, mat({ color: 0xd8d4c8, roughness: 0.7 }), wcx, WIN.y2 - 0.035, -R.hd + 0.01, { parent: winG, cast: false });
// soft daylight shaft through lower window opening
const beamTex = canvasTex(64, 128, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(225,238,255,.16)'); gr.addColorStop(0.55, 'rgba(220,234,255,.06)'); gr.addColorStop(1, 'rgba(220,234,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // fade both sides out so the shaft has soft edges instead of a visible quad outline
  g.globalCompositeOperation = 'destination-in';
  const hg = g.createLinearGradient(0, 0, w, 0);
  hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.3, 'rgba(0,0,0,1)'); hg.addColorStop(0.7, 'rgba(0,0,0,1)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hg; g.fillRect(0, 0, w, h);
});
const winBeam = mesh(new THREE.PlaneGeometry(wW * 0.92, 2.0), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), wcx, 0.95, -R.hd + 0.72, { parent: winG, rx: -0.92, cast: false, recv: false });

// outside view: bright hazy daytime courtyard ? long low garage block with roller shutters, dry-grass yard (image backdrop, fills the window)
const outsideTex = imgTex('fl_city_evening');
const backdrop = mesh(new THREE.PlaneGeometry(4.6, 2.9), new THREE.MeshBasicMaterial({ map: outsideTex, fog: false, toneMapped: false }), -0.45, 1.62, -4.2, { cast: false, recv: false });
backdrop.material.color.setScalar(0.82);
// hidden easter egg: pitch-black binary simulation void tucked BEHIND the normal backdrop ? only visible from an extreme side angle past its edge
const binaryVoidTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#000000'; g.fillRect(0, 0, w, h);
  const cols = 16, rows = 20, cw = w / cols, ch = h / rows;
  g.font = '700 21px Consolas, "Courier New", monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
  let seed = 0x5eed1234;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) g.fillText(rnd() < 0.5 ? '1' : '0', (c + 0.5) * cw, (r + 0.5) * ch + 1);
});
binaryVoidTex.wrapS = binaryVoidTex.wrapT = THREE.RepeatWrapping;
function binaryVoidMaterial(rx, ry) {
  const t = binaryVoidTex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 10, ry || 6); t.needsUpdate = true;
  return new THREE.MeshBasicMaterial({ map: t, color: 0xffffff, side: THREE.DoubleSide, fog: false, toneMapped: false });
}
const binaryVoidBackdrop = mesh(new THREE.PlaneGeometry(36, 22), binaryVoidMaterial(9, 5), -0.45, 1.62, -4.62, { cast: false, recv: false });
// hidden binary simulation texture normally OFF: only shown in the "let things be" ending so normal windows stay clean
function syncBinaryVoidBackdrop() {
  let on = false;
  try { on = !!(typeof window.__letBeMode === 'function' && window.__letBeMode()); } catch (e) { on = false; }
  try { binaryVoidBackdrop.visible = on; } catch (e) { }
}
syncBinaryVoidBackdrop();
window.__syncBinaryVoidBackdrop = syncBinaryVoidBackdrop;
try { setInterval(syncBinaryVoidBackdrop, 250); } catch (e) { }

/* ---------- curtain (dark olive-charcoal drape on full rod above window) ---------- */
const curtainMat = mat({ color: 0x2c302c, roughness: 0.94, bumpMap: fabricBump, bumpScale: 0.015, side: THREE.DoubleSide });
(() => {
  const g = new THREE.PlaneGeometry(0.46, 2.34, 24, 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 32) * 0.038 + Math.sin(x * 13 + y * 0.8) * 0.022); }
  g.computeVertexNormals();
  mesh(g, curtainMat, -1.16, 1.21, -1.70, { cast: true });
  const rodM = mat({ color: 0x1c1c20, roughness: 0.4, metalness: 0.7 });
  cyl(0.011, 0.011, 1.92, rodM, -0.44, 2.38, -1.70, { rz: Math.PI / 2, cast: false });
  for (const fx of [-1.42, 0.54]) sph(0.019, rodM, fx, 2.38, -1.70, { cast: false });
})();

/* ---------- ceiling LED strip (4 edges) + ceiling lamp ---------- */
const ledGroup = new THREE.Group(); scene.add(ledGroup);
function ledEdge(x1, z1, x2, z2) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.016, 0.02), new THREE.MeshBasicMaterial({ map: ledTex.clone(), color: LED_HDR, fog: false }));
  m.material.map.wrapS = THREE.RepeatWrapping; m.material.map.repeat.set(len * 5, 1); m.material.map.needsUpdate = true;
  m.position.set((x1 + x2) / 2, R.h - 0.035, (z1 + z2) / 2); m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
  ledGroup.add(m);
}
const LI = 0.035;
ledEdge(-R.hw + LI, -R.hd + LI, R.hw - LI, -R.hd + LI);
ledEdge(R.hw - LI, -R.hd + LI, R.hw - LI, R.hd - LI);
ledEdge(R.hw - LI, R.hd - LI, -R.hw + LI, R.hd - LI);
ledEdge(-R.hw + LI, R.hd - LI, -R.hw + LI, -R.hd + LI);
// soft glow strips on ceiling/walls near the strip (cheap bloom substitute)
const glowMat = new THREE.MeshBasicMaterial({ color: 0xff2a12, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
(() => {
  const gw = 2 * R.hw - 0.08, gd = 2 * R.hd - 0.08, dep = 0.36;
  const mk = (w, x, z, ry) => { const grp = new THREE.Group(); grp.position.set(x, R.h - 0.018, z); grp.rotation.y = ry || 0; scene.add(grp); ledGroup.add(grp); plane(w, dep, glowMat, 0, 0, 0, { rx: -Math.PI / 2, cast: false, recv: false, parent: grp }); };
  mk(gw, 0, -R.hd + dep / 2, 0);
  mk(gw, 0, R.hd - dep / 2, 0);
  mk(gd, -R.hw + dep / 2, 0, Math.PI / 2);
  mk(gd, R.hw - dep / 2, 0, Math.PI / 2);
})();

const lampMat = new THREE.MeshBasicMaterial({ color: 0xe8c6b6, fog: false });
const lamp = mesh(new THREE.BoxGeometry(0.44, 0.03, 0.44), lampMat, 0, R.h - 0.02, 0.1, { parent: scene, cast: false, recv: false });
box(0.5, 0.012, 0.5, mat({ color: 0xcfc9c4, roughness: 0.6 }), 0, R.h - 0.04, 0.1, { cast: false });

/* ---------- lights: cool window key + warm lamp/LED accent + fill/rim (2 shadow maps total: sun + lamp spot) ---------- */
// cool sky / warm ground hemisphere + a touch less flat ambient = deeper form shading (kept below the "pastel" threshold)
scene.add(new THREE.HemisphereLight(0x929bc4, 0x2f2723, 0.15));
scene.add(new THREE.AmbientLight(0x2a2c38, 0.055));

const sun = new THREE.DirectionalLight(0xe2edff, 0.96);
sun.position.set(-0.45, 4.4, -5.0); sun.target.position.set(-0.28, 0.05, 0.42); scene.add(sun); scene.add(sun.target);
sun.castShadow = true; { const sm = IS_MOBILE ? 1024 : 2048; sun.shadow.mapSize.set(sm, sm); } sun.shadow.radius = 3.0;
sun.shadow.camera.left = -3.6; sun.shadow.camera.right = 3.6; sun.shadow.camera.top = 9.4; sun.shadow.camera.bottom = -3.0;
sun.shadow.camera.near = 1.5; sun.shadow.camera.far = 22; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;

// warm bounce / rim from the desk + LED side so furniture fronts and characters separate from the dark walls
const bounce = new THREE.DirectionalLight(0xffcf9e, 0.15);
bounce.position.set(0.75, 2.0, 1.85); bounce.target.position.set(0, 0.85, -0.55); scene.add(bounce); scene.add(bounce.target);
// faint cool rim from the window side: grazing light that lifts silhouettes off the walls (no shadow)
const rimLight = new THREE.DirectionalLight(0xb8ccff, 0.12);
rimLight.position.set(-0.55, 2.7, -3.4); rimLight.target.position.set(0.05, 0.95, 0.75); scene.add(rimLight); scene.add(rimLight.target);

const winFill = new THREE.PointLight(0xeef1ec, 0.25, 4.2, 2); winFill.position.set(-0.35, 1.62, -1.28); scene.add(winFill);
// soft daylight shaft from the bedroom window (no shadow map of its own — the sun already casts the window/mullion shadows)
const winSpot = new THREE.SpotLight(0xf4f3ea, 0.82, 9.5, 0.86, 0.72, 1.5);
winSpot.position.set(-0.35, 1.85, -1.72); winSpot.target.position.set(-0.05, 0.15, 1.0); scene.add(winSpot); scene.add(winSpot.target);

const redLights = [];
[[-1.1, -1.5], [0.7, -1.5], [1.5, -0.8], [1.5, 0.6], [0.75, 1.5], [-0.5, 1.5], [-1.5, 1.05], [-1.5, -0.35]].forEach(([x, z]) => {
  const l = new THREE.PointLight(0xff2208, 0.62, 1.75, 2); l.position.set(x * 0.93, 2.5, z * 0.93); scene.add(l); redLights.push(l);
});
const lampLight = new THREE.PointLight(0xffe6d8, 0.08, 4.2, 2); lampLight.position.set(0, 2.2, 0.1); scene.add(lampLight);
// ceiling lamp as the warm shadow-casting accent (casts furniture + character shadows on the floor)
const LAMP_SPOT_BASE = 0.78;
const lampSpot = new THREE.SpotLight(0xffe2cc, LAMP_SPOT_BASE, 7.5, 1.0, 0.85, 1.6);
lampSpot.position.set(0, 2.52, 0.1); lampSpot.target.position.set(0, 0, 0.1); scene.add(lampSpot); scene.add(lampSpot.target);
lampSpot.castShadow = !IS_MOBILE; lampSpot.shadow.mapSize.set(1024, 1024); lampSpot.shadow.camera.near = 0.25; lampSpot.shadow.camera.far = 7.5; lampSpot.shadow.bias = -0.0004; lampSpot.shadow.normalBias = 0.03; lampSpot.shadow.radius = 3.0;
