/* ================= CORE ================= */
'use strict';
const $ = s => document.querySelector(s);
const ui = $('#ui');
ui.innerHTML = `
<div id="crosshair"></div>
<div id="prompt"></div>
<canvas id="minimap" width="340" height="340"></canvas>
<div id="fps"></div>
<div id="hint"><span><b>WASD</b> move</span><span><b>Mouse</b> look</span><span><b>LMB</b> light attack</span><span><b>RMB</b> heavy attack</span><span><b>Q</b> block</span><span><b>V</b> kick</span><span><b>X</b> dodge</span><span><b>Space</b> jump</span><span><b>Shift</b> sprint</span><span><b>T</b> third person</span><span><b>N</b> talk</span><span><b>B</b> emotes</span><span><b>K</b> cam lock</span><span><b>Enter</b> chat</span><span><b>E</b> use</span><span><b>C</b> crouch</span><span><b>F</b> red LED</span><span><b>L</b> lamp</span><span><b>M</b> map</span><span><b>R</b> reset</span></div>
<div id="overlay">
  <div class="kicker">1V1 ARENA</div>
  <h1>THE ROOM<small>1v1 Death Battle...</small></h1>
  <div class="keys"><span><b>W A S D</b> — move</span><span><b>Mouse</b> — look</span><span><b>Left click</b> — light attack</span><span><b>Right click</b> — heavy attack</span><span><b>Q</b> — block</span><span><b>V</b> — kick</span><span><b>X</b> — dodge roll</span><span><b>Space</b> — jump (onto the bed & desk)</span><span><b>T</b> — third person</span><span><b>C</b> / Ctrl — crouch</span><span><b>E</b> — sit</span><span><b>Shift</b> — sprint</span><span><b>N</b> — hold to talk</span><span><b>B</b> — emote wheel</span><span><b>K</b> — smart camera lock</span><span><b>Enter</b> — chat</span><span><b>Multiplayer</b> — host / join in the top-left panel</span></div>
  <div class="cta">Click to enter</div>
  <div class="note">Q blocks · heavy attacks break guard · X dodges · N voice · B emotes · K camera lock · Enter chat · esc releases the mouse</div>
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
      <button data-act="run">RUN</button>
      <button data-act="crouch">CROUCH</button>
      <button data-act="talk">TALK</button>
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
window.addEventListener('error', e => { const el = $('#err'); el.style.display = 'block'; el.textContent += (e.message || e) + '\n'; });

if (typeof THREE === 'undefined') throw new Error('three.js failed to load');

const QS = new URLSearchParams(location.search);
const IS_MOBILE = QS.get('mobile') === '1'
  || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Silk/i.test(navigator.userAgent)
  || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
document.body.classList.toggle('mobile', IS_MOBILE);
if (IS_MOBILE) {
  const cta = $('#overlay .cta'); if (cta) cta.textContent = 'Tap to enter';
  const note = $('#overlay .note'); if (note) note.textContent = 'swipe right to look · use the on-screen controls';
}
const ROOM = { hw: 1.8, hd: 1.8, h: 2.6 };            // half-width (x), half-depth (z), height
const WORLD_SCALE = 1.25;                               // arena enlargement while keeping the room design
const EYE = 1.62;
const rng = (seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)(20261215);
const rr = (a, b) => a + (b - a) * rng();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const TONE_EXPOSURE = 1.04;                             // single source of truth for exposure (the post grade pass reads this too)
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, IS_MOBILE ? 1.25 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = TONE_EXPOSURE;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.insertBefore(renderer.domElement, document.body.firstChild);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07070b);
scene.fog = new THREE.FogExp2(0x0b0a10, 0.028);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.03, 60);
camera.rotation.order = 'YXZ';
scene.add(camera);
camera.add(new THREE.PointLight(0xfff0e0, 0.08, 2.2, 2)); // subtle "you are here" fill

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
  t.encoding = THREE.sRGBEncoding; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return t;
}
function linearTex(t) { const c = t.clone(); c.encoding = THREE.LinearEncoding; c.needsUpdate = true; return c; }
function imgTex(name) {
  const t = new THREE.TextureLoader().load(window.TEX[name]);
  t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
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
  if (q.envMapIntensity === undefined) q.envMapIntensity = (q.metalness || 0) > 0.5 ? 1.25 : 0.55;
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
const floorTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#7e7870'; g.fillRect(0, 0, w, h);
  const n = 6, pw = w / n;
  for (let i = 0; i < n; i++) {
    const x0 = i * pw; const tone = rr(-11, 11);
    g.fillStyle = `rgb(${128 + tone},${122 + tone},${114 + tone})`; g.fillRect(x0, 0, pw, h);
    for (let k = 0; k < 56; k++) { // wood grain streaks
      const gx = x0 + rr(4, pw - 4); g.strokeStyle = `rgba(${rr(55, 88)},${rr(50, 80)},${rr(44, 70)},${rr(0.07, 0.20)})`;
      g.lineWidth = rr(0.7, 2.1); g.beginPath(); g.moveTo(gx, 0);
      for (let y = 0; y <= h; y += 64) g.lineTo(gx + rr(-4.5, 4.5), y); g.stroke();
    }
    for (let k = 0; k < 2; k++) { // subtle knots
      g.fillStyle = 'rgba(54,46,38,.18)'; g.beginPath();
      g.ellipse(x0 + rr(18, pw - 18), rr(40, h - 40), rr(3, 6), rr(10, 22), rr(-0.2, 0.2), 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(26,22,19,.62)'; g.fillRect(x0 - 1.5, 0, 3, h);
    const joint = ((i * 341 + 120) % (h - 140)) + 70;
    g.fillStyle = 'rgba(26,22,19,.56)'; g.fillRect(x0, joint, pw, 2.5);
    g.fillStyle = 'rgba(255,248,238,.05)'; g.fillRect(x0 + 3, 0, 2, h);
  }
}, { repeat: [2.2, 2.2] });

const floorRoughTex = (() => {
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = 'rgb(162,162,162)'; g.fillRect(0, 0, w, h);
    const n = 6, pw = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = i * pw, v = Math.floor(rr(142, 178));
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x0, 0, pw, h);
      for (let k = 0; k < 28; k++) {
        const gx = x0 + rr(3, pw - 3), sv = Math.floor(rr(125, 200));
        g.strokeStyle = `rgba(${sv},${sv},${sv},.35)`; g.lineWidth = rr(0.8, 2);
        g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx + rr(-3, 3), h); g.stroke();
      }
      g.fillStyle = 'rgb(240,240,240)'; g.fillRect(x0 - 1, 0, 2, h);
    }
  }, { repeat: [2.2, 2.2] });
  t.encoding = THREE.LinearEncoding; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
})();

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
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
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
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
})();

// woven fabric texture (colour-neutral, used as map + bump on sofas, armchairs, rugs, curtains)
const weaveTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) {
    const on = ((x + y) / 4) % 2 === 0;
    g.fillStyle = on ? `rgba(255,255,255,${0.12 + 0.08 * rng()})` : `rgba(0,0,0,${0.10 + 0.10 * rng()})`;
    g.fillRect(x, y, 3, 3);
  }
  for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(${rng() > 0.5 ? 255 : 0},${rng() > 0.5 ? 255 : 0},${rng() > 0.5 ? 255 : 0},.05)`; g.fillRect(rr(0, 128), rr(0, 128), 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.encoding = THREE.sRGBEncoding; return t;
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
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
const floorORM = makeORM(512, (g, w, h) => {
  g.fillStyle = 'rgb(240,150,0)'; g.fillRect(0, 0, w, h);
  const n = 6, pw = w / n;
  for (let i = 0; i < n; i++) {
    const x0 = i * pw, ao = Math.floor(rr(224, 248)), ro = Math.floor(rr(130, 180));
    g.fillStyle = `rgb(${ao},${ro},0)`; g.fillRect(x0, 0, pw, h);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 40; k++) {
      const gx = x0 + rr(3, pw - 3); g.strokeStyle = `rgb(0,${Math.floor(rr(8, 36))},0)`; g.lineWidth = rr(0.8, 2.4);
      g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx + rr(-4, 4), h); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x0 - 1.5, 0, 3, h);
    const joint = ((i * 341 + 120) % (h - 140)) + 70; g.fillRect(x0, joint, pw, 2.5);
  }
}, [2.2, 2.2]);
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
  g.fillStyle = 'rgb(228,225,0)'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
    const on = ((x + y) / 4) % 2 === 0;
    g.fillStyle = on ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.07)'; g.fillRect(x, y, 3, 3);
  }
  // soft sheen / wear patches (roughness variation)
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 9; k++) {
    const cx = rr(0, w), cy = rr(0, h), r = rr(30, 80);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(0,34,0,.55)'); gr.addColorStop(1, 'rgba(0,34,0,0)');
    g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  g.globalCompositeOperation = 'source-over';
}, [5, 5]);
const plasterORM = makeORM(256, (g, w, h) => {
  g.fillStyle = 'rgb(240,225,0)'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 70; k++) {
    const cx = rr(0, w), cy = rr(0, h), r = rr(14, 52);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, `rgba(0,${Math.floor(rr(8, 26))},0,.5)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  g.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 12; k++) { g.fillStyle = 'rgba(0,0,0,.05)'; g.beginPath(); g.ellipse(rr(0, w), rr(0, h), rr(10, 40), rr(6, 22), rr(0, 3), 0, 7); g.fill(); }
}, [3, 2]);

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
const plasterBump = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const img = g.createImageData(256, 256); const d = img.data;
  for (let i = 0; i < 256 * 256; i++) { const v = 128 + Math.floor(rr(-34, 34)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  g.globalAlpha = 0.16; g.fillStyle = '#fff'; for (let k = 0; k < 120; k++) { g.beginPath(); g.arc(rr(0, 256), rr(0, 256), rr(2, 9), 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
})();
const wallMat = mat({ color: 0x4a4753, roughness: 1, metalness: 0, bumpMap: plasterBump, bumpScale: 0.008, roughnessMap: plasterORM, aoMap: plasterORM, aoMapIntensity: 0.35 });
const ceilMat = mat({ color: 0x2c2933, roughness: 1, bumpMap: plasterBump, bumpScale: 0.006, roughnessMap: plasterORM });
const floorMat = new THREE.MeshPhysicalMaterial({ map: floorTex, roughnessMap: floorORM, metalnessMap: floorORM, aoMap: floorORM, aoMapIntensity: 0.65, bumpMap: floorRoughTex, bumpScale: 0.004, color: 0xafa79c, roughness: 1.0, metalness: 0.02, clearcoat: 0.4, clearcoatRoughness: 0.24 });
const whitePlastic = mat({ color: 0xe8e6e0, roughness: 0.50 });
const whiteMatte = mat({ color: 0xdcdad4, roughness: 0.85 });
const blackMat = mat({ color: 0x121214, roughness: 0.55 });
const blackSoft = mat({ color: 0x19181c, roughness: 0.92 });
const steel = mat({ color: 0x9a9da4, roughness: 0.28, metalness: 0.88 });
const darkSteel = mat({ color: 0x2c2d31, roughness: 0.42, metalness: 0.68 });
const chrome = mat({ color: 0xd8dce4, roughness: 0.14, metalness: 0.96 });
const glassM = new THREE.MeshPhysicalMaterial({ color: 0xaac0d6, roughness: 0.08, metalness: 0.1, clearcoat: 1.0, clearcoatRoughness: 0.05, transparent: true, opacity: 0.18 });
const redGlow = new THREE.MeshBasicMaterial({ color: 0xff3014 });
// HDR boost on the LED strip so only it crosses the bloom threshold (> 1.0)
const LED_HDR = new THREE.Color(3.4, 3.4, 3.4);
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
  for (let y = 0; y < h; y++) { const a = Math.pow(y / (h - 1), 1.6) * 0.58; g.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`; g.fillRect(0, y, 60, 1); }      // left half: wall-base gradient (dark at floor)
  for (let x = 0; x < 64; x++) { const a = Math.pow(1 - x / 63, 1.8) * 0.46; g.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`; g.fillRect(64 + x, 0, 1, h); }     // right half: corner gradient (dark at its left edge)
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
const shutB = mesh(new THREE.PlaneGeometry(wW - 0.12, wH * 0.60), mat({ map: shutTex, roughness: 0.72, emissive: 0x3b362e, emissiveMap: shutTex, emissiveIntensity: 0.42 }), wcx, WIN.y2 - wH * 0.30 - 0.02, -R.hd - 0.012, { parent: winG, cast: false, recv: false });
// shutter cassette
box(wW - 0.08, 0.07, 0.09, mat({ color: 0xd8d4c8, roughness: 0.7 }), wcx, WIN.y2 - 0.035, -R.hd + 0.01, { parent: winG, cast: false });
// soft daylight shaft through lower window opening
const beamTex = canvasTex(64, 128, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(225,238,255,.16)'); gr.addColorStop(0.55, 'rgba(220,234,255,.06)'); gr.addColorStop(1, 'rgba(220,234,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
const winBeam = mesh(new THREE.PlaneGeometry(wW * 0.92, 2.0), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), wcx, 0.95, -R.hd + 0.72, { parent: winG, rx: -0.92, cast: false, recv: false });

// outside world backdrop (bright daylight) — sized to fill the window view
const outsideTex = canvasTex(1024, 640, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h * 0.42); sky.addColorStop(0, '#b9d4f2'); sky.addColorStop(1, '#f3e6cf');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // pale sunlit yard
  const gr = g.createLinearGradient(0, h * 0.5, 0, h); gr.addColorStop(0, '#dccfae'); gr.addColorStop(1, '#a8956e');
  g.fillStyle = gr; g.fillRect(0, h * 0.5, w, h * 0.5);
  // wooden building + white garage doors (right half)
  g.fillStyle = '#a9753f'; g.fillRect(w * 0.42, h * 0.12, w * 0.58, h * 0.5);
  for (let x = w * 0.42; x < w; x += 30) { g.fillStyle = `rgba(90,55,25,${0.10 + 0.08 * Math.abs(Math.sin(x * 0.07))})`; g.fillRect(x, h * 0.12, 3, h * 0.5); }
  g.fillStyle = '#e9e4d8'; g.fillRect(w * 0.5, h * 0.26, w * 0.16, h * 0.36); g.fillRect(w * 0.72, h * 0.26, w * 0.17, h * 0.36);
  g.fillStyle = '#b9b4a8'; for (const dx of [0.5, 0.72]) for (let i = 1; i < 5; i++) g.fillRect(w * dx, h * (0.26 + i * 0.072), w * 0.16, 3);
  // fence + hedge
  g.fillStyle = '#b39368'; g.fillRect(w * 0.25, h * 0.44, w * 0.2, h * 0.1);
  for (let x = w * 0.25; x < w * 0.45; x += 24) { g.fillStyle = 'rgba(85,60,30,.4)'; g.fillRect(x, h * 0.44, 3, h * 0.1); }
  // dry grass tufts
  for (let i = 0; i < 500; i++) { const x = rr(0, w), y = rr(h * 0.55, h * 0.96); g.fillStyle = `rgba(${rr(150, 205)},${rr(130, 175)},${rr(70, 105)},.6)`; g.fillRect(x, y, 2, rr(4, 14)); }
  // parked dark SUV on the left
  g.fillStyle = '#14151a'; g.beginPath(); g.roundRect(w * 0.03, h * 0.40, w * 0.30, h * 0.24, 22); g.fill();
  g.beginPath(); g.roundRect(w * 0.09, h * 0.26, w * 0.18, h * 0.2, 20); g.fill();
  g.fillStyle = '#39424f'; g.beginPath(); g.roundRect(w * 0.11, h * 0.29, w * 0.14, h * 0.12, 8); g.fill();
  g.fillStyle = '#ff3a24'; g.fillRect(w * 0.29, h * 0.46, 10, 16);
  for (const cx of [w * 0.10, w * 0.27]) { g.fillStyle = '#08080a'; g.beginPath(); g.arc(cx, h * 0.65, 40, 0, 7); g.fill(); g.fillStyle = '#9aa1ac'; g.beginPath(); g.arc(cx, h * 0.65, 20, 0, 7); g.fill(); }
  // twiggy sapling in front of the right pane
  g.strokeStyle = '#5d4a34'; g.lineWidth = 6; g.beginPath(); g.moveTo(w * 0.66, h * 0.9); g.lineTo(w * 0.65, h * 0.36); g.stroke();
  for (let i = 0; i < 12; i++) { g.lineWidth = 2.5; g.beginPath(); const y = h * (0.40 + i * 0.04); g.moveTo(w * 0.655, y); g.lineTo(w * (0.655 + rr(-0.07, 0.07)), y - rr(24, 70)); g.stroke(); }
  // foreground grass shadow line
  g.fillStyle = 'rgba(70,55,30,.28)'; g.fillRect(0, h * 0.93, w, h * 0.07);
});
const backdrop = mesh(new THREE.PlaneGeometry(4.6, 2.9), new THREE.MeshBasicMaterial({ map: outsideTex, fog: false, toneMapped: false }), -0.45, 1.62, -4.2, { cast: false, recv: false });
backdrop.material.color.setScalar(0.95);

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
const glowMat = new THREE.MeshBasicMaterial({ color: 0xff2a12, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
(() => {
  const gw = 2 * R.hw - 0.08, gd = 2 * R.hd - 0.08, dep = 0.36;
  const mk = (w, x, z, ry) => { const grp = new THREE.Group(); grp.position.set(x, R.h - 0.018, z); grp.rotation.y = ry || 0; scene.add(grp); ledGroup.add(grp); plane(w, dep, glowMat, 0, 0, 0, { rx: -Math.PI / 2, cast: false, recv: false, parent: grp }); };
  mk(gw, 0, -R.hd + dep / 2, 0);
  mk(gw, 0, R.hd - dep / 2, 0);
  mk(gd, -R.hw + dep / 2, 0, Math.PI / 2);
  mk(gd, R.hw - dep / 2, 0, Math.PI / 2);
})();

const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd8c8, fog: false });
const lamp = mesh(new THREE.BoxGeometry(0.44, 0.03, 0.44), lampMat, 0, R.h - 0.02, 0.1, { parent: scene, cast: false, recv: false });
box(0.5, 0.012, 0.5, mat({ color: 0xcfc9c4, roughness: 0.6 }), 0, R.h - 0.04, 0.1, { cast: false });

/* ---------- lights: cool window key + warm lamp/LED accent + fill/rim (2 shadow maps total: sun + lamp spot) ---------- */
scene.add(new THREE.HemisphereLight(0x8e96bd, 0x2a2421, 0.15));
scene.add(new THREE.AmbientLight(0x282a34, 0.08));

const sun = new THREE.DirectionalLight(0xe2edff, 0.95);
sun.position.set(-0.45, 4.4, -5.0); sun.target.position.set(-0.28, 0.05, 0.42); scene.add(sun); scene.add(sun.target);
sun.castShadow = true; { const sm = IS_MOBILE ? 1024 : 2048; sun.shadow.mapSize.set(sm, sm); } sun.shadow.radius = 3.0;
sun.shadow.camera.left = -3.6; sun.shadow.camera.right = 3.6; sun.shadow.camera.top = 9.4; sun.shadow.camera.bottom = -3.0;
sun.shadow.camera.near = 1.5; sun.shadow.camera.far = 22; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;

// warm bounce / rim from the desk + LED side so furniture fronts and characters separate from the dark walls
const bounce = new THREE.DirectionalLight(0xffcf9e, 0.15);
bounce.position.set(0.75, 2.0, 1.85); bounce.target.position.set(0, 0.85, -0.55); scene.add(bounce); scene.add(bounce.target);
// faint cool rim from the window side: grazing light that lifts silhouettes off the walls (no shadow)
const rimLight = new THREE.DirectionalLight(0xb8ccff, 0.13);
rimLight.position.set(-0.55, 2.7, -3.4); rimLight.target.position.set(0.05, 0.95, 0.75); scene.add(rimLight); scene.add(rimLight.target);

const winFill = new THREE.PointLight(0xcfe0ff, 0.24, 4.2, 2); winFill.position.set(-0.35, 1.62, -1.28); scene.add(winFill);
// soft daylight shaft from the bedroom window (no shadow map of its own — the sun already casts the window/mullion shadows)
const winSpot = new THREE.SpotLight(0xcfe0ff, 0.86, 9.5, 0.86, 0.72, 1.5);
winSpot.position.set(-0.35, 1.85, -1.72); winSpot.target.position.set(-0.05, 0.15, 1.0); scene.add(winSpot); scene.add(winSpot.target);

const redLights = [];
[[-1.1, -1.5], [0.7, -1.5], [1.5, -0.8], [1.5, 0.6], [0.75, 1.5], [-0.5, 1.5], [-1.5, 1.05], [-1.5, -0.35]].forEach(([x, z]) => {
  const l = new THREE.PointLight(0xff2208, 0.85, 1.75, 2); l.position.set(x * 0.93, 2.5, z * 0.93); scene.add(l); redLights.push(l);
});
const lampLight = new THREE.PointLight(0xffe6d8, 0.10, 4.2, 2); lampLight.position.set(0, 2.2, 0.1); scene.add(lampLight);
// ceiling lamp as the warm shadow-casting accent (casts furniture + character shadows on the floor)
const lampSpot = new THREE.SpotLight(0xffe2cc, 0.95, 7.5, 1.0, 0.85, 1.6);
lampSpot.position.set(0, 2.52, 0.1); lampSpot.target.position.set(0, 0, 0.1); scene.add(lampSpot); scene.add(lampSpot.target);
lampSpot.castShadow = !IS_MOBILE; lampSpot.shadow.mapSize.set(1024, 1024); lampSpot.shadow.camera.near = 0.25; lampSpot.shadow.camera.far = 7.5; lampSpot.shadow.bias = -0.0004; lampSpot.shadow.normalBias = 0.03; lampSpot.shadow.radius = 3.0;
