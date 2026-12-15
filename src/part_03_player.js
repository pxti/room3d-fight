/* ================= PLAYER / PHYSICS / SIT / UI / LOOP ================= */
const player = { x: -0.58, z: 0.46, y: 0, vy: 0, onGround: true, yaw: -0.24, pitch: -0.04, vx: 0, vz: 0, bob: 0, radius: 0.22, speed: 1.55, sprint: 2.55 };
const START = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
const EYE_STAND = EYE, EYE_CROUCH = 1.02, GRAV = 14.5, JUMP_V = 4.45, STEP = 0.24, CEIL = 2.5;
let eyeH = EYE, crouchAmt = 0, yVis = 0, landSquash = 0, camShake = 0;
const keys = Object.create(null);
let playing = false, redOn = true, lampOn = true, showMap = true, hintTimer = 0, bobAmp = 0;
let renderFn = null;   // part_04 swaps this for the post-processing composer
let skipRender = false; // test hook: simulate without drawing
const frameHooks = [];   // part_05 (character body + multiplayer) pushes per-frame callbacks here

/* --- sitting --- */
const CHAIR = { x: 0.10, z: 0.80, ry: 0.12, seatY: 0.56 };
const SIT = { x: CHAIR.x - Math.sin(CHAIR.ry) * 0.05, z: CHAIR.z - Math.cos(CHAIR.ry) * 0.05, eye: CHAIR.seatY + 0.78, yaw: Math.PI + CHAIR.ry };
const STAND_SPOT = { x: CHAIR.x - 0.60, z: CHAIR.z + 0.02 };
let seated = false, sitBlend = 0, promptText = '';

function applyPose() {
  let px = player.x, py = player.y + eyeH + Math.sin(player.bob) * 0.013 * bobAmp * (1 - 0.6 * crouchAmt) - landSquash * 0.05, pz = player.z;
  let e = 0;
  if (sitBlend > 0.001) {
    e = sitBlend * sitBlend * (3 - 2 * sitBlend);
    px += (SIT.x - px) * e; pz += (SIT.z - pz) * e;
    py += ((SIT.eye - 0.03 * landSquash) - py) * e;
  }
  // death camera: drop to the floor and roll sideways
  if (FIGHT && FIGHT.dead) {
    const dk = Math.min(1, (totalT - FIGHT.deadAt) / 0.5); const q = dk * dk * (3 - 2 * dk);
    py = py + (0.34 - py) * q; e = Math.max(e, 0);
    camera.position.set(px, py, pz);
    camera.rotation.set(player.pitch * (1 - q), player.yaw, 1.15 * q);
  } else {
    camera.position.set(px, py, pz);
    camera.rotation.set(player.pitch, player.yaw, 0);
  }
  if (camShake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * camShake * 0.05;
    camera.position.y += (Math.random() - 0.5) * camShake * 0.045;
    camera.rotation.z += (Math.random() - 0.5) * camShake * 0.05;
  }
  const fov = 72 - 4 * e;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

/* --- collision: circle vs AABB; colliders taller than feet+STEP block, low ones are hoppable --- */
function hits(x, z, feetY = player.y) {
  const r = player.radius;
  if (x < -ROOM.hw + r + 0.04 || x > ROOM.hw - r - 0.04 || z < -ROOM.hd + r + 0.04 || z > ROOM.hd - r - 0.04) return true;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.top <= feetY + STEP + 0.001) continue;
    const cx = clamp(x, c.x1, c.x2), cz = clamp(z, c.z1, c.z2);
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}
// height of the surface under (x,z): 0 for the floor, or the top of a low collider the player is over
function supportAt(x, z) {
  let s = 0;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.top > 1.2) continue;
    if (x > c.x1 - 0.03 && x < c.x2 + 0.03 && z > c.z1 - 0.03 && z < c.z2 + 0.03 && c.top > s) s = c.top;
  }
  return s;
}
function doJump() {
  if (seated) { standUp(); return; }
  if (!player.onGround) return;
  player.vy = JUMP_V; player.onGround = false;
}
function resetPlayer() {
  player.x = START.x; player.z = START.z; player.yaw = START.yaw; player.pitch = START.pitch; player.vx = player.vz = 0;
  player.y = 0; player.vy = 0; player.onGround = true; yVis = 0; seated = false; sitBlend = 0;
}
function sitDown() {
  if (seated) return;
  seated = true; player.vx = player.vz = 0; player.vy = 0;
  player.yaw = SIT.yaw; player.pitch = -0.22;
}
function standUp() {
  if (!seated) return;
  seated = false;
  if (!hits(STAND_SPOT.x, STAND_SPOT.z, 0)) { player.x = STAND_SPOT.x; player.z = STAND_SPOT.z; }
  player.y = 0; player.vy = 0; player.onGround = true;
}
const canSit = () => !seated && player.onGround && player.y < 0.3 && Math.hypot(player.x - CHAIR.x, player.z - CHAIR.z) < 0.95;

function setPlaying(v) {
  playing = v; document.body.classList.toggle('playing', v);
  $('#overlay').classList.toggle('hidden', v);
  if (v) { hintTimer = 0; document.body.classList.remove('hintfade'); }
}
function requestPlay() {
  if (QS.get('nolock') === '1') { setPlaying(true); return; }
  const p = renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock();
  if (p && p.catch) p.catch(() => setPlaying(true));
  setTimeout(() => { if (!document.pointerLockElement && !playing) setPlaying(true); }, 450);
}
$('#overlay').addEventListener('click', requestPlay);
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (locked) setPlaying(true);
  else if (QS.get('nolock') !== '1') { setPlaying(false); $('#overlay').querySelector('.cta').textContent = 'Click to resume'; }
});
document.addEventListener('mousemove', e => {
  if (document.pointerLockElement === renderer.domElement) {
    player.yaw -= e.movementX * 0.0021; player.pitch = clamp(player.pitch - e.movementY * 0.0021, seated ? -0.95 : -1.25, seated ? 0.85 : 1.25);
  } else if (drag.on) {
    player.yaw -= (e.clientX - drag.x) * 0.004; player.pitch = clamp(player.pitch - (e.clientY - drag.y) * 0.004, -1.25, 1.25);
    drag.x = e.clientX; drag.y = e.clientY;
  }
});
const drag = { on: false, x: 0, y: 0 };
renderer.domElement.addEventListener('mousedown', e => { drag.on = true; drag.x = e.clientX; drag.y = e.clientY; if (e.button === 0 && playing && typeof triggerAttack === 'function') triggerAttack(); });
addEventListener('mouseup', () => drag.on = false);
renderer.domElement.addEventListener('touchstart', e => { const t = e.touches[0]; drag.on = true; drag.x = t.clientX; drag.y = t.clientY; }, { passive: true });
renderer.domElement.addEventListener('touchmove', e => { const t = e.touches[0]; player.yaw -= (t.clientX - drag.x) * 0.006; player.pitch = clamp(player.pitch - (t.clientY - drag.y) * 0.006, -1.25, 1.25); drag.x = t.clientX; drag.y = t.clientY; }, { passive: true });
renderer.domElement.addEventListener('touchend', () => drag.on = false);

addEventListener('keydown', e => {
  if (e.code === 'KeyF') toggleRed();
  if (e.code === 'KeyL') toggleLamp();
  if (e.code === 'KeyM') { showMap = !showMap; document.body.classList.toggle('nomap', !showMap); }
  if (e.code === 'KeyR') resetPlayer();
  if (e.code === 'KeyP' && document.pointerLockElement) document.exitPointerLock();
  if (e.code === 'KeyE' && playing) { if (seated) standUp(); else if (canSit()) sitDown(); }
  if (e.code === 'Space' && playing) { doJump(); e.preventDefault(); }
  if (seated && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { standUp(); e.preventDefault(); return; }
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });

function toggleRed() { redOn = !redOn; setRed(redOn); }
function toggleLamp() { lampOn = !lampOn; setLamp(lampOn); }
const redSet = [ledGroup];
function setRed(on) { redSet.forEach(o => o.visible = on); redLights.forEach(l => l.visible = on); }
function setLamp(on) { lamp.visible = on; lampMat.color.set(on ? 0xffe6d8 : 0x2a2626); lampLight.visible = on; }
window.__red = setRed; window.__lamp = setLamp;

/* ---------- minimap ---------- */
const mm = $('#minimap'), mctx = mm.getContext('2d');
function drawMinimap() {
  const S = 340, pad = 22, sc = (S - pad * 2) / 3.6;
  const X = x => pad + (x + 1.8) * sc, Z = z => pad + (z + 1.8) * sc;
  mctx.clearRect(0, 0, S, S);
  mctx.fillStyle = 'rgba(255,255,255,.045)'; mctx.beginPath(); mctx.roundRect(X(-1.8), Z(-1.8), 3.6 * sc, 3.6 * sc, 12); mctx.fill();
  mctx.strokeStyle = 'rgba(255,255,255,.35)'; mctx.lineWidth = 3; mctx.stroke();
  mctx.strokeStyle = '#8fd0ff'; mctx.lineWidth = 7; mctx.beginPath(); mctx.moveTo(X(-1.06), Z(-1.8)); mctx.lineTo(X(0.36), Z(-1.8)); mctx.stroke();
  mctx.strokeStyle = '#ffd9a0'; mctx.lineWidth = 6; mctx.beginPath(); mctx.moveTo(X(-1.23), Z(1.8)); mctx.lineTo(X(-0.24), Z(1.8)); mctx.moveTo(X(0.785), Z(1.8)); mctx.lineTo(X(1.705), Z(1.8)); mctx.stroke();
  const cols = ['#7e6a58', '#6a6f7e', '#585d68', '#8c7f6a', '#5e6a5a', '#6e5a48'];
  colliders.forEach((c, i) => {
    mctx.fillStyle = cols[i % cols.length]; mctx.globalAlpha = 0.8;
    mctx.beginPath(); mctx.roundRect(X(c.x1), Z(c.z1), (c.x2 - c.x1) * sc, (c.z2 - c.z1) * sc, 5); mctx.fill();
  });
  mctx.globalAlpha = 1;
  const px = X(player.x), pz = Z(player.z);
  mctx.save(); mctx.translate(px, pz); mctx.rotate(-player.yaw);
  mctx.fillStyle = '#ff5a40'; mctx.beginPath(); mctx.moveTo(0, -14); mctx.lineTo(10, 11); mctx.lineTo(0, 5); mctx.lineTo(-10, 11); mctx.closePath(); mctx.fill();
  mctx.fillStyle = 'rgba(255,90,64,.25)'; mctx.beginPath(); mctx.moveTo(0, 0); mctx.arc(0, 0, 46, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); mctx.closePath(); mctx.fill();
  mctx.restore();
  mctx.fillStyle = 'rgba(255,255,255,.5)'; mctx.font = '600 15px "Segoe UI",Arial'; mctx.textAlign = 'center';
  mctx.fillText('WINDOW', X(-0.35), Z(-1.8) - 8);
  mctx.fillText('DESK', X(0.15), Z(1.48) + 5); mctx.fillText('BED', X(1.07), Z(-0.72) + 5); mctx.fillText('GYM', X(-1.3), Z(-0.45) + 5);
}

/* ---------- loop ---------- */
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, totalT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; totalT += dt;

  // --- input & horizontal movement ---
  let mf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let ms = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (seated) { mf = 0; ms = 0; }
  if (FIGHT && FIGHT.dead) { mf = 0; ms = 0; }
  camShake *= Math.exp(-dt * 8);
  const crouching = playing && (keys.KeyC || keys.ControlLeft || keys.ControlRight);
  crouchAmt += ((crouching ? 1 : 0) - crouchAmt) * (1 - Math.exp(-dt * 14));
  eyeH = EYE_STAND + (EYE_CROUCH - EYE_STAND) * crouchAmt;

  const sp = ((keys.ShiftLeft || keys.ShiftRight) ? player.sprint : player.speed) * (1 - 0.55 * crouchAmt) * (player.onGround ? 1 : 0.94);
  const len = Math.hypot(mf, ms) || 1;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  const tvx = (fx * mf + rx * ms) / len * sp * (playing ? 1 : 0), tvz = (fz * mf + rz * ms) / len * sp * (playing ? 1 : 0);
  const k = 1 - Math.exp(-dt * 11);
  player.vx += (tvx - player.vx) * k; player.vz += (tvz - player.vz) * k;
  const steps = Math.max(1, Math.ceil(Math.hypot(player.vx, player.vz) * dt / 0.05));
  for (let s = 0; s < steps; s++) {
    const nx = player.x + player.vx * dt / steps; if (!hits(nx, player.z)) player.x = nx; else player.vx *= 0.4;
    const nz = player.z + player.vz * dt / steps; if (!hits(player.x, nz)) player.z = nz; else player.vz *= 0.4;
  }

  // --- vertical: gravity, landing on furniture tops, stepping up low ledges, walking off edges ---
  const support = supportAt(player.x, player.z);
  if (player.onGround) {
    if (support > player.y + 0.01) { player.y = support; }            // stepped up (hits() only allows this when top <= feet + STEP)
    else if (support < player.y - 0.035) { player.onGround = false; player.vy = 0; }   // walked off an edge
  } else {
    player.vy -= GRAV * dt; player.y += player.vy * dt;
    if (player.vy <= 0 && player.y <= support + 0.0005) {
      landSquash = Math.min(1, Math.max(0.25, -player.vy / 5));       // landing squash amount
      player.y = support; player.vy = 0; player.onGround = true;
    }
  }
  if (player.y + eyeH > CEIL) { player.y = CEIL - eyeH; player.vy = Math.min(player.vy, 0); }

  // --- sitting blend ---
  sitBlend += ((seated ? 1 : 0) - sitBlend) * (1 - Math.exp(-dt * 11));
  if (seated) { player.x = SIT.x; player.z = SIT.z; player.y = 0; player.vx = player.vz = 0; }

  // --- camera smoothing (step-ups + landing) ---
  yVis += (player.y - yVis) * (1 - Math.exp(-dt * (player.onGround ? 16 : 40)));
  if (!player.onGround) yVis = player.y;
  landSquash += (0 - landSquash) * (1 - Math.exp(-dt * 9));
  const moving = Math.hypot(player.vx, player.vz);
  bobAmp += (((moving > 0.15 && player.onGround && !seated) ? Math.min(1, moving / 1.4) : 0) - bobAmp) * (1 - Math.exp(-dt * 8));
  player.bob += dt * (5.2 + moving * 2.6);
  applyPose();

  // --- prompts ---
  const wantPrompt = !playing ? '' : seated ? 'E — stand up' : (canSit() ? 'E — sit in the chair' : '');
  if (wantPrompt !== promptText) {
    promptText = wantPrompt; const el = $('#prompt');
    el.textContent = wantPrompt; el.classList.toggle('show', !!wantPrompt);
  }

  for (let hi = 0; hi < frameHooks.length; hi++) frameHooks[hi](dt);

  // --- ambient animation ---
  if (fanBlades) fanBlades.rotation.z -= dt * 9;
  if (redOn) { const fl = 0.94 + 0.06 * Math.sin(totalT * 7.3) * Math.sin(totalT * 1.7); redLights.forEach((l, i) => l.intensity = (0.95 + 0.07 * Math.sin(totalT * 2 + i)) * fl); }
  if (lampOn) lampLight.intensity = 0.30 + 0.01 * Math.sin(totalT * 31);

  if (playing) { hintTimer += dt; if (hintTimer > 8) document.body.classList.add('hintfade'); }
  drawMinimap();

  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT > 0.5) { $('#fps').textContent = Math.round(fpsN / fpsAcc) + ' FPS · ' + renderer.info.render.calls + ' calls'; fpsAcc = 0; fpsN = 0; fpsT = 0; }

  if (skipRender) return;
  if (renderFn) renderFn(); else renderer.render(scene, camera);
}

/* ---------- debug / test API ---------- */
window.__room = {
  setPose(x, z, yaw, pitch) { player.x = x; player.z = z; player.yaw = yaw; player.pitch = pitch; player.vx = player.vz = 0; player.y = 0; player.vy = 0; player.onGround = true; yVis = 0; seated = false; sitBlend = 0; applyPose(); },
  getPose() { return { x: +player.x.toFixed(3), z: +player.z.toFixed(3), y: +player.y.toFixed(3), eye: +eyeH.toFixed(3), ground: player.onGround, seated, yaw: +player.yaw.toFixed(3), pitch: +player.pitch.toFixed(3) }; },
  setRed, setLamp, scene, camera, renderer, colliders, player, resetPlayer, sit: sitDown, stand: standUp,
  jump: doJump, supportAt, hits, frame, frameHooks,
  pump(seconds, dt = 1 / 60) { const prev = skipRender; skipRender = true; let t = last; const n = Math.round(seconds / dt); for (let i = 0; i < n; i++) { t += dt * 1000; frame(t); } skipRender = prev; },
  setSkip(v) { skipRender = !!v; }
};
if (QS.get('pose')) {
  const p = QS.get('pose').split(',').map(Number);
  player.x = p[0]; player.z = p[1]; player.yaw = p[2] || 0; player.pitch = p[3] || 0;
}
if (QS.get('hideui') === '1') { $('#minimap').style.display = 'none'; $('#hint').style.display = 'none'; $('#crosshair').style.display = 'none'; if (QS.get('overlay') !== '1') document.body.classList.add('playing'); }
if (QS.get('debug') === '1') document.body.classList.add('debug');
if (QS.get('nolock') === '1' && QS.get('overlay') !== '1') { setPlaying(true); hintTimer = QS.get('hint') === '1' ? -1e9 : 0; }
applyPose();
requestAnimationFrame(frame);
