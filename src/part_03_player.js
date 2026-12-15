/* ================= PLAYER / UI / LOOP ================= */
const player = { x: -0.58, z: 0.46, y: 0, vy: 0, onGround: true, yaw: -0.24, pitch: -0.04, vx: 0, vz: 0, bob: 0, radius: 0.22, speed: 1.55, sprint: 2.55 };
const EYE_STAND = EYE, EYE_CROUCH = 1.02, GRAV = 14.5, JUMP_V = 4.3;
let eyeH = EYE, crouchAmt = 0;
const START = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
const keys = Object.create(null);
let playing = false, redOn = true, lampOn = true, showMap = true, hintTimer = 0, bobAmp = 0;

function applyPose() {
  camera.position.set(player.x, player.y + eyeH + Math.sin(player.bob) * 0.013 * bobAmp * (1 - 0.6 * crouchAmt), player.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
}
function hits(x, z) {
  const r = player.radius;
  if (x < -ROOM.hw + r + 0.04 || x > ROOM.hw - r - 0.04 || z < -ROOM.hd + r + 0.04 || z > ROOM.hd - r - 0.04) return true;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const cx = clamp(x, c.x1, c.x2), cz = clamp(z, c.z1, c.z2);
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}
function resetPlayer() { player.x = START.x; player.z = START.z; player.yaw = START.yaw; player.pitch = START.pitch; player.vx = player.vz = 0; player.y = 0; player.vy = 0; player.onGround = true; }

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
    player.yaw -= e.movementX * 0.0021; player.pitch = clamp(player.pitch - e.movementY * 0.0021, -1.25, 1.25);
  } else if (drag.on) {
    player.yaw -= (e.clientX - drag.x) * 0.004; player.pitch = clamp(player.pitch - (e.clientY - drag.y) * 0.004, -1.25, 1.25);
    drag.x = e.clientX; drag.y = e.clientY;
  }
});
const drag = { on: false, x: 0, y: 0 };
renderer.domElement.addEventListener('mousedown', e => { drag.on = true; drag.x = e.clientX; drag.y = e.clientY; });
addEventListener('mouseup', () => drag.on = false);
// touch: drag to look, two-finger not needed
renderer.domElement.addEventListener('touchstart', e => { const t = e.touches[0]; drag.on = true; drag.x = t.clientX; drag.y = t.clientY; }, { passive: true });
renderer.domElement.addEventListener('touchmove', e => { const t = e.touches[0]; player.yaw -= (t.clientX - drag.x) * 0.006; player.pitch = clamp(player.pitch - (t.clientY - drag.y) * 0.006, -1.25, 1.25); drag.x = t.clientX; drag.y = t.clientY; }, { passive: true });
renderer.domElement.addEventListener('touchend', () => drag.on = false);

addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space' && player.onGround && playing) { player.vy = JUMP_V; player.onGround = false; e.preventDefault(); }
  if (e.code === 'KeyF') toggleRed();
  if (e.code === 'KeyL') toggleLamp();
  if (e.code === 'KeyM') { showMap = !showMap; document.body.classList.toggle('nomap', !showMap); }
  if (e.code === 'KeyR') resetPlayer();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });

function toggleRed() {
  redOn = !redOn;
  scene.traverse(o => { });
  if (window.__red) window.__red(redOn);
}
function toggleLamp() { lampOn = !lampOn; if (window.__lamp) window.__lamp(lampOn); }

/* ---------- collect emissive things for toggles ---------- */
const redSet = [], lampSet = [];
// red strip + glow planes were added to ledGroup; red point lights in redLights
redSet.push(ledGroup);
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
  // window + doors marks
  mctx.strokeStyle = '#8fd0ff'; mctx.lineWidth = 7; mctx.beginPath(); mctx.moveTo(X(-1.06), Z(-1.8)); mctx.lineTo(X(0.36), Z(-1.8)); mctx.stroke();
  mctx.strokeStyle = '#ffd9a0'; mctx.lineWidth = 6; mctx.beginPath(); mctx.moveTo(X(-1.67), Z(1.8)); mctx.lineTo(X(-0.82), Z(1.8)); mctx.moveTo(X(0.82), Z(1.8)); mctx.lineTo(X(1.67), Z(1.8)); mctx.stroke();
  // furniture
  const cols = ['#7e6a58', '#6a6f7e', '#585d68', '#8c7f6a', '#5e6a5a', '#6e5a48'];
  colliders.forEach((c, i) => {
    mctx.fillStyle = cols[i % cols.length]; mctx.globalAlpha = 0.8;
    mctx.beginPath(); mctx.roundRect(X(c.x1), Z(c.z1), (c.x2 - c.x1) * sc, (c.z2 - c.z1) * sc, 5); mctx.fill();
  });
  mctx.globalAlpha = 1;
  // player arrow
  const px = X(player.x), pz = Z(player.z);
  mctx.save(); mctx.translate(px, pz); mctx.rotate(-player.yaw);
  mctx.fillStyle = '#ff5a40'; mctx.beginPath(); mctx.moveTo(0, -14); mctx.lineTo(10, 11); mctx.lineTo(0, 5); mctx.lineTo(-10, 11); mctx.closePath(); mctx.fill();
  mctx.fillStyle = 'rgba(255,90,64,.25)'; mctx.beginPath(); mctx.moveTo(0, 0); mctx.arc(0, 0, 46, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); mctx.closePath(); mctx.fill();
  mctx.restore();
  // labels
  mctx.fillStyle = 'rgba(255,255,255,.5)'; mctx.font = '600 15px "Segoe UI",Arial'; mctx.textAlign = 'center';
  mctx.fillText('WINDOW', X(-0.35), Z(-1.8) - 8);
  mctx.fillText('DESK', X(0.1), Z(1.48) + 5); mctx.fillText('BED', X(1.07), Z(-0.72) + 5); mctx.fillText('GYM', X(-1.3), Z(-0.45) + 5);
}

/* ---------- loop ---------- */
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, totalT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000); last = now; totalT += dt;

  // input
  let mf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let ms = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  // touch joystick-less: if dragging, nothing; fine
  // crouch (hold C or Ctrl) + jump (Space, with gravity)
  const crouching = playing && (keys.KeyC || keys.ControlLeft || keys.ControlRight);
  crouchAmt += ((crouching ? 1 : 0) - crouchAmt) * (1 - Math.exp(-dt * 14));
  eyeH = EYE_STAND + (EYE_CROUCH - EYE_STAND) * crouchAmt;
  if (!player.onGround) {
    player.vy -= GRAV * dt; player.y += player.vy * dt;
    if (player.y <= 0) { player.y = 0; player.vy = 0; player.onGround = true; }
  }
  const sp = (keys.ShiftLeft || keys.ShiftRight) ? player.sprint : player.speed;
  const spC = sp * (1 - 0.55 * crouchAmt) * (player.onGround ? 1 : 0.92);
  const len = Math.hypot(mf, ms) || 1;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  const tvx = (fx * mf + rx * ms) / len * spC * (playing ? 1 : 0), tvz = (fz * mf + rz * ms) / len * spC * (playing ? 1 : 0);
  const k = 1 - Math.exp(-dt * 11);
  player.vx += (tvx - player.vx) * k; player.vz += (tvz - player.vz) * k;
  const steps = Math.max(1, Math.ceil(Math.hypot(player.vx, player.vz) * dt / 0.05));
  for (let s = 0; s < steps; s++) {
    const nx = player.x + player.vx * dt / steps; if (!hits(nx, player.z)) player.x = nx; else player.vx *= 0.4;
    const nz = player.z + player.vz * dt / steps; if (!hits(player.x, nz)) player.z = nz; else player.vz *= 0.4;
  }
  const moving = Math.hypot(player.vx, player.vz);
  bobAmp += (((moving > 0.15 && player.onGround) ? Math.min(1, moving / 1.4) : 0) - bobAmp) * (1 - Math.exp(-dt * 8));
  player.bob += dt * (5.2 + moving * 2.6);
  applyPose();

  // ambient animation
  if (fanBlades) fanBlades.rotation.z -= dt * 9;
  if (redOn) { const fl = 0.94 + 0.06 * Math.sin(totalT * 7.3) * Math.sin(totalT * 1.7); redLights.forEach((l, i) => l.intensity = (0.95 + 0.06 * Math.sin(totalT * 2 + i)) * fl); }
  if (lampOn) lampLight.intensity = 0.30 + 0.01 * Math.sin(totalT * 31);

  if (playing) { hintTimer += dt; if (hintTimer > 6.5) document.body.classList.add('hintfade'); }
  drawMinimap();

  // fps
  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT > 0.5) { $('#fps').textContent = Math.round(fpsN / fpsAcc) + ' FPS · ' + renderer.info.render.calls + ' calls'; fpsAcc = 0; fpsN = 0; fpsT = 0; }

  renderer.render(scene, camera);
}

/* ---------- debug / test API ---------- */
window.__room = {
  setPose(x, z, yaw, pitch) { player.x = x; player.z = z; player.yaw = yaw; player.pitch = pitch; player.vx = player.vz = 0; applyPose(); },
  getPose() { return { x: player.x, z: player.z, y: +player.y.toFixed(3), eye: +eyeH.toFixed(3), ground: player.onGround, yaw: player.yaw, pitch: player.pitch }; },
  setRed, setLamp, scene, camera, renderer, colliders, player, resetPlayer,
  set fps(v) { }
};
if (QS.get('pose')) {
  const p = QS.get('pose').split(',').map(Number);
  player.x = p[0]; player.z = p[1]; player.yaw = p[2] || 0; player.pitch = p[3] || 0;
}
if (QS.get('hideui') === '1') { $('#minimap').style.display = 'none'; $('#hint').style.display = 'none'; $('#crosshair').style.display = 'none'; if (QS.get('overlay') !== '1') document.body.classList.add('playing'); }
if (QS.get('debug') === '1') document.body.classList.add('debug');
if (QS.get('nolock') === '1' && QS.get('overlay') !== '1') setPlaying(true);
applyPose();
requestAnimationFrame(frame);
