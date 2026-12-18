/* ================= PLAYER / PHYSICS / SIT / UI / LOOP ================= */
const player = { x: -0.58 * WORLD_SCALE, z: 0.46 * WORLD_SCALE, y: 0, vy: 0, onGround: true, yaw: -0.24, pitch: -0.04, vx: 0, vz: 0, bob: 0, radius: 0.22, speed: 1.55, sprint: 2.55 };
const START = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
const EYE_STAND = EYE, EYE_CROUCH = 1.02, GRAV = 14.5, JUMP_V = 5.45, STEP = 0.24, CEIL = ROOM.h - 0.12;
// boss-fight arenas (part_18 easter egg, part_23 D4N1GX-48 monitorverse) supply their own camera/ceiling bounds while active
function bossCamBounds() {
  if (typeof window === 'undefined') return null;
  const a = window.__d4Stage;
  if (a && a.active && typeof a.cameraBounds === 'function') { const b = a.cameraBounds(); if (b) return b; }
  const bs = window.__bossStage;
  return (bs && bs.active && typeof bs.cameraBounds === 'function') ? bs.cameraBounds() : null;
}
let eyeH = EYE, crouchAmt = 0, yVis = 0, landSquash = 0, camShake = 0;
const keys = Object.create(null);
const TOUCH = { joyActive: false, joyId: null, joyX: 0, joyY: 0, lookId: null, lookX: 0, lookY: 0, run: false };
let playing = false, redOn = true, lampOn = true, showMap = true, hintTimer = 0, bobAmp = 0;
let thirdPerson = false, selfBodyReady = false;
const MOVE = { blocking: false, rollT: 0, rollCd: 0, invuln: 0, guardBreak: 0, rollDirX: 0, rollDirZ: 0, stunT: 0 };
let renderFn = null;   // part_04 swaps this for the post-processing composer
let skipRender = false; // test hook: simulate without drawing
const frameHooks = [];   // part_05 (character body + multiplayer) pushes per-frame callbacks here

/* --- sitting --- */
const CHAIR = { x: 0.10 * WORLD_SCALE, z: 0.80 * WORLD_SCALE, ry: 0.14, seatY: 0.56 * WORLD_SCALE };
const SIT = { x: CHAIR.x - Math.sin(CHAIR.ry) * 0.05 * WORLD_SCALE, z: CHAIR.z - Math.cos(CHAIR.ry) * 0.05 * WORLD_SCALE, eye: CHAIR.seatY + 0.78, yaw: Math.PI + CHAIR.ry };
const STAND_SPOT = { x: CHAIR.x - 0.60 * WORLD_SCALE, z: CHAIR.z + 0.02 * WORLD_SCALE };
let seated = false, sitBlend = 0, promptText = '';
const mUseBtn = (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? document.querySelector('#m-actions button[data-act="use"]') : null;
let mUseLabel = '', mUseReady = null;

// world bounds: the bedroom plus the living room / kitchen south of it (joined by the doorway),
// plus the hallway east of the living room (joined by the opening in the east wall)
function inWorld(x, z, m) {
  const bed = x > -ROOM.hw + m && x < ROOM.hw - m && z > -ROOM.hd + m && z < ROOM.hd - m;
  const liv = x > LIVING.x1 + m && x < LIVING.x2 - m && z > LIVING.z1 + m && z < LIVING.z2 - m;
  const tun = x > DOOR_WAY.x1 + m && x < DOOR_WAY.x2 - m && z > ROOM.hd - m - 0.2 && z < LIVING.z1 + m + 0.2;
  const hall = x > HALL.x1 + m && x < HALL.x2 - m && z > HALL.z1 + m && z < HALL.z2 - m;
  const hton = x > LIVING.x2 - m - 0.2 && x < HALL.x1 + m + 0.2 && z > HALL.z1 + m && z < HALL.z2 - m;
  const bath = x > BATH.x1 + m && x < BATH.x2 - m && z > BATH.z1 + m && z < BATH.z2 - m;
  // spare game room south of the hallway + its doorway bridge through the hall south wall gap (part_02c)
  const spare = x > SPARE.x1 + m && x < SPARE.x2 - m && z > SPARE.z1 + m && z < SPARE.z2 - m;
  const ston = x > SPARE_WAY.x1 + m && x < SPARE_WAY.x2 - m && z > HALL.z2 - m - 0.25 && z < SPARE.z1 + m + 0.25;
  return bed || liv || tun || hall || hton || bath || spare || ston;
}
function cameraBlockedAt(x, y, z) {
  const m = 0.12;
  if (!inWorld(x, z, m)) return true;
  if (y < 0.18 || y > ROOM.h - 0.12) return true;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.off) continue;
    if (x > c.x1 - 0.06 && x < c.x2 + 0.06 && z > c.z1 - 0.06 && z < c.z2 + 0.06 && y < c.top + 0.08) return true;
  }
  return false;
}
const tpFwd = new THREE.Vector3(), tpRight = new THREE.Vector3(), tpTarget = new THREE.Vector3(), tpWant = new THREE.Vector3(), tpSample = new THREE.Vector3(), tpDir = new THREE.Vector3();
const tpRay = new THREE.Raycaster();
const TP_SIDES = [0.30, 0.0, 0.65, -0.35, -0.85, 1.0, -1.25];
let tpSidePref = 0.30;
function tpObstacleDistance(target, want) {
  tpDir.copy(want).sub(target);
  const total = tpDir.length();
  if (total < 0.01 || typeof worldRoot === 'undefined') return total;
  tpDir.divideScalar(total);
  tpRay.set(target, tpDir); tpRay.near = 0.12; tpRay.far = total;
  const hits = tpRay.intersectObjects(worldRoot.children, true);
  for (const hit of hits) {
    const o = hit.object;
    if (!o.isMesh) continue;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    let solid = false;
    for (const m of mats) {
      const op = m && m.opacity !== undefined ? m.opacity : 1;
      if (m && (!m.transparent || op >= 0.8)) { solid = true; break; }
    }
    if (!solid) continue;
    return Math.max(0.30, hit.distance - 0.16);
  }
  return total;
}
function applyPose() {
  const rollK = MOVE.rollT > 0 ? Math.sin((1 - MOVE.rollT / 0.42) * Math.PI) : 0;
  let e = 0;
  if (thirdPerson) {
    const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
    tpFwd.set(-Math.sin(player.yaw) * cp, sp, -Math.cos(player.yaw) * cp);
    tpRight.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    const deadK = FIGHT && (FIGHT.dead || FIGHT.downed) ? Math.min(1, FIGHT.deathK || 0) : 0;
    tpTarget.set(player.x, yVis + 1.36 - crouchAmt * 0.42 - sitBlend * 0.58 - deadK * 0.92, player.z);
    tpWant.copy(tpTarget).addScaledVector(tpFwd, -2.85).addScaledVector(tpRight, tpSidePref);
    tpWant.y += 0.92;
    let camDist = tpObstacleDistance(tpTarget, tpWant);
    if (camDist < 1.8) {
      let bestDist = camDist, bestSide = tpSidePref;
      for (const side of TP_SIDES) {
        if (Math.abs(side - tpSidePref) < 0.01) continue;
        tpWant.copy(tpTarget).addScaledVector(tpFwd, -2.85).addScaledVector(tpRight, side);
        tpWant.y += 0.92;
        const d = tpObstacleDistance(tpTarget, tpWant);
        if (d > bestDist) { bestDist = d; bestSide = side; }
        if (d >= 1.8) break;
      }
      camDist = bestDist; tpSidePref = bestSide;
      tpWant.copy(tpTarget).addScaledVector(tpFwd, -2.85).addScaledVector(tpRight, bestSide);
      tpWant.y += 0.92;
    }
    tpDir.copy(tpWant).sub(tpTarget).normalize();
    camera.position.copy(tpTarget).addScaledVector(tpDir, camDist);
    const cpx = camera.position.x, cpz = camera.position.z;
    const bcb = bossCamBounds();
    if (bcb) {
      camera.position.x = clamp(cpx, bcb.x1, bcb.x2);
      camera.position.z = clamp(cpz, bcb.z1, bcb.z2);
      camera.position.y = clamp(camera.position.y, bcb.y1, bcb.y2);
    } else {
      if (cpz > SPARE.z1 - 0.14 && cpx > SPARE.x1 + 0.14 && cpx < SPARE.x2 - 0.14) {
        camera.position.x = clamp(cpx, SPARE.x1 + 0.14, SPARE.x2 - 0.14);
        camera.position.z = clamp(cpz, -ROOM.hd + 0.14, SPARE.z2 - 0.14);
      } else if (cpz > ROOM.hd - 0.14 && cpx > LIVING.x1 + 0.14 && cpx < LIVING.x2 - 0.14) {
        camera.position.x = clamp(cpx, LIVING.x1 + 0.14, LIVING.x2 - 0.14);
        camera.position.z = clamp(cpz, -ROOM.hd + 0.14, LIVING.z2 - 0.14);
      } else {
        camera.position.x = clamp(cpx, -ROOM.hw + 0.14, ROOM.hw - 0.14);
        camera.position.z = clamp(cpz, -ROOM.hd + 0.14, ROOM.hd - 0.14);
      }
      camera.position.y = clamp(camera.position.y, 0.28, ROOM.h - 0.28);
    }
    tpSample.copy(tpTarget).addScaledVector(tpFwd, 0.62).addScaledVector(tpRight, 0.10);
    camera.lookAt(tpSample);
    camera.rotateZ(rollK * 0.42);
    if (selfBodyReady) selfBody.visible = camDist > 0.58;
  } else {
    if (selfBodyReady) selfBody.visible = false;
    let px = player.x, pz = player.z;
    let py = player.y + eyeH + Math.sin(player.bob) * 0.013 * bobAmp * (1 - 0.6 * crouchAmt) - landSquash * 0.05 - rollK * 0.42;
    if (sitBlend > 0.001) {
      e = sitBlend * sitBlend * (3 - 2 * sitBlend);
      px += (SIT.x - px) * e; pz += (SIT.z - pz) * e;
      py += ((SIT.eye - 0.03 * landSquash) - py) * e;
    }
    // death camera: drop to the floor and roll sideways
    if (FIGHT && (FIGHT.dead || FIGHT.downed)) {
      const dk = Math.min(1, (totalT - (FIGHT.downed ? FIGHT.downT : FIGHT.deadAt)) / 0.5); const q = dk * dk * (3 - 2 * dk);
      py = py + (0.34 - py) * q; e = Math.max(e, 0);
      camera.position.set(px, py, pz);
      camera.rotation.set(player.pitch * (1 - q), player.yaw, 1.15 * q);
    } else {
      camera.position.set(px, py, pz);
      camera.rotation.set(player.pitch, player.yaw, rollK * 0.68);
    }
  }
  if (camShake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * camShake * 0.05;
    camera.position.y += (Math.random() - 0.5) * camShake * 0.045;
    camera.rotateZ((Math.random() - 0.5) * camShake * 0.05);
  }
  const fov = ((thirdPerson ? 68 : 72 - 4 * e) + rollK * 5) * (typeof fovMul === 'function' ? fovMul() : 1);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
}
function setThirdPerson(v) {
  thirdPerson = !!v;
  document.body.classList.toggle('thirdperson', thirdPerson);
  if (selfBodyReady) {
    if (selfBody.userData.setHeadVisible) selfBody.userData.setHeadVisible(thirdPerson);
    selfBody.visible = thirdPerson;
  }
}

/* --- collision: circle vs AABB; colliders taller than feet+STEP block, low ones are hoppable --- */
function hits(x, z, feetY = player.y) {
  const r = player.radius;
  if (!inWorld(x, z, r + 0.04)) return true;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.off) continue;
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
  if (MOVE.stunT > 0) return;
  if (!player.onGround || MOVE.rollT > 0 || MOVE.blocking) return;
  player.vy = JUMP_V; player.onGround = false;
}
function resetPlayer() {
  player.x = START.x; player.z = START.z; player.yaw = START.yaw; player.pitch = START.pitch; player.vx = player.vz = 0;
  player.y = 0; player.vy = 0; player.onGround = true; yVis = 0; seated = false; sitBlend = 0;
  MOVE.blocking = false; MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.guardBreak = 0;
}
function sitDown() {
  if (seated) return;
  seated = true; player.vx = player.vz = 0; player.vy = 0;
  if (typeof sfx === 'function') sfx('sit', 0.9);
  player.yaw = SIT.yaw; player.pitch = -0.22;
}
function standUp() {
  if (!seated) return;
  seated = false;
  if (typeof sfx === 'function') sfx('sit', 0.7);
  if (!hits(STAND_SPOT.x, STAND_SPOT.z, 0)) { player.x = STAND_SPOT.x; player.z = STAND_SPOT.z; }
  player.y = 0; player.vy = 0; player.onGround = true;
}
/* ---------- interaction aiming: a use target only counts while you are looking at it ---------- */
function aimDotTo(x, y, z) {
  const cx = player.x, cy = yVis + eyeH, cz = player.z;
  const dx = x - cx, dy = y - cy, dz = z - cz, L = Math.hypot(dx, dy, dz) || 1;
  const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
  const fx = -Math.sin(player.yaw) * cp, fz = -Math.cos(player.yaw) * cp;
  return (dx * fx + dy * sp + dz * fz) / L;
}
function lookingAt(x, y, z, minDot) { return aimDotTo(x, y, z) >= (minDot == null ? 0.74 : minDot); }
const propCarrying = () => typeof window !== 'undefined' && typeof window.__carryK === 'number' && window.__carryK > 0.5;
const canSit = () => !seated && !propCarrying() && player.onGround && player.y < 0.3 && Math.hypot(player.x - CHAIR.x, player.z - CHAIR.z) < 1.05 && lookingAt(CHAIR.x, CHAIR.seatY + 0.38, CHAIR.z, 0.72);

/* unified context action: shared by keyboard E and the mobile USE button */
function doUse() {
  if (typeof lounge !== 'undefined' && lounge && lounge.on) { if (typeof hgLoungeExit === 'function') { hgLoungeExit(false); return true; } }
  // seated at the desk: USE opens the PC focus (desktop AND mobile); standing up is done with walk/jump/✕
  if (seated) {
    if (typeof pc16EnterFocus === 'function' && pc16EnterFocus()) return true;
    standUp(); return true;
  }
  const PR = (typeof window !== 'undefined') ? window.__props : null;
  // carrying a prop: USE drops it (G / click / mobile attack buttons throw it)
  if (PR && typeof window.__carryK === 'number' && window.__carryK > 0.5) {
    if (typeof PR.drop === 'function' && PR.drop()) return true;
    if (typeof PR.throwHeld === 'function' && PR.throwHeld()) return true;
  }
  if (typeof interactBoombox === 'function' && interactBoombox()) return true;
  if (typeof interactDog === 'function' && interactDog()) return true;
  if (typeof interactBathroom === 'function' && interactBathroom()) return true;
  if (typeof interactDoor === 'function' && interactDoor()) return true;
  if (typeof interactSpareDoor === 'function' && interactSpareDoor()) return true;
  if (typeof interactSpareGame === 'function' && interactSpareGame()) return true;
  if (canSit()) { sitDown(); return true; }
  if (typeof hgDoUse === 'function' && hgDoUse()) return true;
  if (PR && typeof PR.tryUse === 'function' && PR.tryUse()) return true;
  if (PR && typeof PR.grab === 'function' && PR.grab()) return true;
  return false;
}

/* ---------- smart camera lock (soft target assist; mobile-friendly, toggle in Settings / V) ---------- */
let lockOverrideT = 0, lockBtn = null, lockSig = -1;
const LOCK_T = { id: '', x: 0, y: 0, z: 0, d: 0 };   // scratch result (no per-frame object allocation)
function lockWanted() { try { return !!(typeof SET !== 'undefined' && SET.v && SET.v.lockOn); } catch (e) { return false; } }
function lockTarget() {
  if (typeof MP === 'undefined' || !MP || !MP.remotes || !MP.remotes.size) return null;
  if (typeof FIGHT === 'undefined' || !FIGHT || !FIGHT.round || FIGHT.round.st !== 'live') return null;
  if (FIGHT.dead || FIGHT.downed) return null;
  let found = false, bid = '', bd = 7.5, bx = 0, by = 0, bz = 0;
  MP.remotes.forEach((r, id) => {
    if (!r.tgt || r.tgt.dead || r.tgt.dn) return;
    if (totalT - r.seen > 6) return;
    const d = Math.hypot(r.cur.x - player.x, r.cur.z - player.z);
    if (d < bd) { bd = d; found = true; bid = id; bx = r.cur.x; by = r.cur.y || 0; bz = r.cur.z; }
  });
  if (!found) return null;
  LOCK_T.id = bid; LOCK_T.x = bx; LOCK_T.y = by; LOCK_T.z = bz; LOCK_T.d = bd;
  return LOCK_T;
}
function lockAssistTick(dt) {
  if (lockOverrideT > 0) lockOverrideT = Math.max(0, lockOverrideT - dt);
  const want = lockWanted();
  if (lockBtn) {
    const on = want && !!lockTarget();
    const sig = (want ? 1 : 0) | (on ? 2 : 0) | (seated ? 4 : 0);
    if (sig !== lockSig) { lockSig = sig; lockBtn.classList.toggle('on', on); lockBtn.classList.toggle('off', !want); }
  }
  if (!want || seated || MOVE.rollT > 0) return;
  if (typeof window !== 'undefined' && window.__screen && window.__screen.state && window.__screen.state().focus) return;
  if (typeof lounge !== 'undefined' && lounge && lounge.on) return;
  if (typeof thirdPerson !== 'undefined' && thirdPerson) return;
  const t = lockTarget(); if (!t) return;
  if (lockOverrideT > 0.25) return;   // the player is actively dragging the camera: let them have it
  const dx = t.x - player.x, dz = t.z - player.z, hd = Math.hypot(dx, dz) || 1;
  let dyaw = Math.atan2(-dx, -dz) - player.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
  if (Math.abs(dyaw) > 0.035 && Math.abs(dyaw) < 1.6) {
    const rate = 2.4 * dt;                        // loose follow, never snaps
    player.yaw += Math.max(-rate, Math.min(rate, dyaw)) * (1 - Math.exp(-dt * 3.6));
  }
  const ty = t.y + 1.15, wantPitch = Math.atan2(ty - (yVis + eyeH), hd);
  if (Math.abs(wantPitch) < 0.55) player.pitch += (wantPitch - player.pitch) * (1 - Math.exp(-dt * 1.4));
  player.pitch = clamp(player.pitch, pitchLo(), pitchHi());
}
function toggleLockOn(v) {
  try { SET.v.lockOn = v === undefined ? !SET.v.lockOn : !!v; if (typeof set17Save === 'function') set17Save(); } catch (e) { }
  if (typeof showToast === 'function') showToast('SMART CAMERA LOCK ' + (lockWanted() ? 'ON' : 'OFF'), false);
  if (typeof haptic === 'function') haptic('tap');
  lockSig = '';
  if (typeof SET !== 'undefined' && SET.sync) SET.sync();
  return lockWanted();
}
(function initLockBtn() {
  if (!IS_MOBILE) return;
  lockBtn = document.createElement('button'); lockBtn.id = 'lock-btn'; lockBtn.textContent = '◎'; lockBtn.title = 'Smart camera lock';
  const st = document.createElement('style');
  st.textContent = '#lock-btn{position:fixed;top:calc(112px + env(safe-area-inset-top,0px));right:calc(10px + env(safe-area-inset-right,0px));z-index:16;width:40px;height:40px;border-radius:3px;border:1px solid rgba(255,255,255,.45);background:rgba(0,0,0,.88);color:#fff;font-size:17px;line-height:1;touch-action:none;user-select:none;-webkit-user-select:none;backdrop-filter:blur(6px);pointer-events:auto;opacity:.55}' +
    '#lock-btn.on{opacity:1;color:#000;border-color:#fff;background:#fff;box-shadow:0 0 14px rgba(255,255,255,.35)}' +
    'body:not(.playing) #lock-btn{display:none}';
  document.head.appendChild(st);
  lockBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); toggleLockOn(); });
  document.body.appendChild(lockBtn);
  lockSig = '';
})();

/* ---------- dynamic resolution / FPS guard (auto step-down of pixel ratio + shadows) ---------- */
const FPSG = { ema: 1 / 60, slowT: 0, fastT: 0, coolT: 0, step: 0, basePR: 1, shadowLow: false, auto: true, warm: 0, steps: [1, 1, 1, 1] };
(function initFpsGuard() {
  try {
    // base pixel ratio = what is actually drawn (renderer pixel ratio), never the raw quality cap
    FPSG.basePR = (renderer && renderer.getPixelRatio) ? renderer.getPixelRatio() : Math.min(2, window.devicePixelRatio || 1);
    if (!(FPSG.basePR > 0)) FPSG.basePR = 1;
  } catch (e) { }
  FPSG.steps = [FPSG.basePR, FPSG.basePR * 0.86, FPSG.basePR * 0.72, FPSG.basePR * 0.58];
  // SET is declared later in the closure (part_17); reading it here used to throw in the TDZ and silently
  // ignore a saved "AUTO QUALITY · OFF" setting. Read the persisted value directly instead.
  try {
    const raw = JSON.parse(localStorage.getItem('room3d-settings') || 'null');
    if (raw && typeof raw.autoQuality === 'boolean') FPSG.auto = raw.autoQuality;
  } catch (e) { }
})();
function fpsGuardSetAuto(v) {
  FPSG.auto = v === undefined ? !FPSG.auto : !!v;
  if (!FPSG.auto && FPSG.step > 0) { FPSG.step = 0; fpsGuardApply(); }
  FPSG.slowT = 0; FPSG.fastT = 0;
}
function fpsGuardApply() {
  try {
    const pr = Math.min(FPSG.basePR || 1, FPSG.steps[FPSG.step] || FPSG.basePR || 1);
    if (renderer && renderer.setPixelRatio) renderer.setPixelRatio(pr);
    // resize the post chain to the DRAWING BUFFER (not CSS px): __post.resize() → sizePost() reads getDrawingBufferSize()
    if (typeof window !== 'undefined' && window.__post && typeof window.__post.resize === 'function') window.__post.resize();
    else if (typeof composer !== 'undefined' && composer && composer.setSize) composer.setSize(innerWidth, innerHeight);
  } catch (e) { }
  // once we reach step 2 also halve shadow resolution so shadows are the next thing to give
  if (FPSG.step >= 2 && !FPSG.shadowLow) {
    FPSG.shadowLow = true;
    try {
      const sunL = typeof sun !== 'undefined' ? sun : null;
      if (sunL && sunL.shadow) {
        sunL.shadow.mapSize.set(512, 512);
        if (sunL.shadow.map) { sunL.shadow.map.dispose(); sunL.shadow.map = null; }
        sunL.shadow.radius = Math.max(1, (sunL.shadow.radius || 2) * 0.7);
      }
    } catch (e) { }
  }
}
function fpsGuardTick(rawDt) {
  if (!(rawDt > 0) || rawDt > 0.25) return;            // hidden tab / tab-switch spikes
  if (FPSG.warm < 2.5) { FPSG.warm += rawDt; return; } // don't judge while shaders still compile
  FPSG.ema += (rawDt - FPSG.ema) * 0.06;
  if (FPSG.coolT > 0) { FPSG.coolT -= rawDt; return; }
  if (!FPSG.auto) return;
  if (FPSG.ema > 0.0255) { FPSG.slowT += rawDt; FPSG.fastT = 0; }        // sustained under ~39 fps
  else if (FPSG.ema < 0.0185) { FPSG.fastT += rawDt; FPSG.slowT = 0; }   // comfortably over ~54 fps
  else { FPSG.slowT = 0; FPSG.fastT = 0; }
  if (FPSG.slowT > 1.6 && FPSG.step < FPSG.steps.length - 1) {
    FPSG.step++; FPSG.slowT = 0; FPSG.coolT = 2.5; FPSG.fastT = 0; fpsGuardApply();
  } else if (FPSG.fastT > 7 && FPSG.step > 0) {
    FPSG.step--; FPSG.fastT = 0; FPSG.coolT = 2.5; fpsGuardApply();
  }
}

function setPlaying(v) {
  playing = v; document.body.classList.toggle('playing', v);
  $('#overlay').classList.toggle('hidden', v);
  if (v) { hintTimer = 0; document.body.classList.remove('hintfade'); }
}
async function enterMobileLandscape(manual = false) {
  try { if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { }
  try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); }
  catch (e) { if (manual && typeof showToast === 'function') showToast('ROTATE YOUR PHONE TO LANDSCAPE', false); }
}
function requestPlay() {
  if (IS_MOBILE) {
    setPlaying(true);
    if (QS.get('nolandscape') !== '1') enterMobileLandscape();
    return;
  }
  if (QS.get('nolock') === '1') { setPlaying(true); return; }
  const p = renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock();
  if (p && p.catch) p.catch(() => setPlaying(true));
  setTimeout(() => { if (!document.pointerLockElement && !playing) setPlaying(true); }, 450);
}
$('#overlay').addEventListener('click', requestPlay);
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (locked) setPlaying(true);
  else if (QS.get('nolock') !== '1') { if (window.__sbxCursor) return; setPlaying(false); $('#overlay').querySelector('.cta').textContent = 'ENTER'; }
});
const pitchLo = () => thirdPerson ? -0.95 : (seated ? -0.95 : -1.25);
const pitchHi = () => thirdPerson ? 0.78 : (seated ? 0.85 : 1.25);
document.addEventListener('mousemove', e => {
  if (document.pointerLockElement === renderer.domElement) {
    const sm = typeof sensMul === 'function' ? sensMul() : 1;
    lockOverrideT = 0.55;
    player.yaw -= e.movementX * 0.0021 * sm; player.pitch = clamp(player.pitch - e.movementY * 0.0021 * sm, pitchLo(), pitchHi());
  } else if (drag.on && !window.__sbxCursor) {
    const sm = typeof sensMul === 'function' ? sensMul() : 1;
    lockOverrideT = 0.7;
    player.yaw -= (e.clientX - drag.x) * 0.004 * sm; player.pitch = clamp(player.pitch - (e.clientY - drag.y) * 0.004 * sm, pitchLo(), pitchHi());
    drag.x = e.clientX; drag.y = e.clientY;
  }
});
const drag = { on: false, x: 0, y: 0 };
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
renderer.domElement.addEventListener('mousedown', e => {
  if (window.__sbxCursor) return;
  drag.on = true; drag.x = e.clientX; drag.y = e.clientY;
  // after the auto-entry from the loader the mouse may not be captured yet: a click on the canvas grabs it (user gesture)
  if (!IS_MOBILE && playing && document.pointerLockElement !== renderer.domElement && renderer.domElement.requestPointerLock) {
    try { const pr = renderer.domElement.requestPointerLock(); if (pr && pr.catch) pr.catch(() => { }); } catch (err) { }
  }
  if (IS_MOBILE || !playing || typeof triggerAttack !== 'function') return;
  if (e.button === 0) triggerAttack('light');
  else if (e.button === 2) triggerAttack('heavy');
});
addEventListener('mouseup', () => drag.on = false);
// desktop touch-screen fallback: drag the canvas itself to look around
renderer.domElement.addEventListener('touchstart', e => {
  if (IS_MOBILE) return;
  const t = e.touches[0]; drag.on = true; drag.x = t.clientX; drag.y = t.clientY; e.preventDefault();
}, { passive: false });
renderer.domElement.addEventListener('touchmove', e => {
  if (IS_MOBILE) return;
  const t = e.touches[0]; const sm = typeof sensMul === 'function' ? sensMul() : 1; lockOverrideT = 0.7; player.yaw -= (t.clientX - drag.x) * 0.006 * sm; player.pitch = clamp(player.pitch - (t.clientY - drag.y) * 0.006 * sm, pitchLo(), pitchHi()); drag.x = t.clientX; drag.y = t.clientY; e.preventDefault();
}, { passive: false });
renderer.domElement.addEventListener('touchend', () => { if (!IS_MOBILE) drag.on = false; });

/* ---------- mobile on-screen controls ---------- */
if (IS_MOBILE) {
  const stick = $('#m-stick'), knob = $('#m-knob'), lookPad = $('#m-look'), lobbyBtn = $('#m-lobby-btn');
  const setJoyKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px,${dy}px)`; };
  const updateJoy = (e) => {
    const rect = stick.getBoundingClientRect(), cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const R = rect.width * 0.27;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const L = Math.hypot(dx, dy);
    if (L > R) { dx *= R / L; dy *= R / L; }
    TOUCH.joyX = dx / R; TOUCH.joyY = -dy / R;
    setJoyKnob(dx, dy);
  };
  stick.addEventListener('pointerdown', e => {
    if (!playing) return;
    e.preventDefault(); e.stopPropagation();
    TOUCH.joyId = e.pointerId; TOUCH.joyActive = true;
    try { stick.setPointerCapture(e.pointerId); } catch (err) { }
    updateJoy(e);
  });
  stick.addEventListener('pointermove', e => {
    if (TOUCH.joyId !== e.pointerId || !TOUCH.joyActive) return;
    e.preventDefault(); updateJoy(e);
  });
  const endJoy = e => {
    if (TOUCH.joyId !== e.pointerId) return;
    TOUCH.joyId = null; TOUCH.joyActive = false; TOUCH.joyX = 0; TOUCH.joyY = 0; setJoyKnob(0, 0);
  };
  stick.addEventListener('pointerup', endJoy); stick.addEventListener('pointercancel', endJoy); stick.addEventListener('lostpointercapture', endJoy);

  const pMin = () => pitchLo(), pMax = () => pitchHi();
  lookPad.addEventListener('pointerdown', e => {
    if (!playing || TOUCH.lookId !== null) return;
    e.preventDefault(); e.stopPropagation();
    TOUCH.lookId = e.pointerId; TOUCH.lookX = e.clientX; TOUCH.lookY = e.clientY;
    lookPad.classList.add('used');
    try { lookPad.setPointerCapture(e.pointerId); } catch (err) { }
  });
  lookPad.addEventListener('pointermove', e => {
    if (TOUCH.lookId !== e.pointerId) return;
    e.preventDefault();
    lockOverrideT = 0.7;
    player.yaw -= (e.clientX - TOUCH.lookX) * 0.0058;
    player.pitch = clamp(player.pitch - (e.clientY - TOUCH.lookY) * 0.0058, pMin(), pMax());
    TOUCH.lookX = e.clientX; TOUCH.lookY = e.clientY;
  });
  const endLook = e => { if (TOUCH.lookId !== e.pointerId) return; TOUCH.lookId = null; };
  lookPad.addEventListener('pointerup', endLook); lookPad.addEventListener('pointercancel', endLook); lookPad.addEventListener('lostpointercapture', endLook);

  document.querySelectorAll('#m-actions button').forEach(btn => {
    const act = btn.dataset.act;
    const release = () => {
      if (act === 'crouch') return;              // crouch is a sticky toggle on touch
      btn.classList.remove('active');
      if (act === 'block') keys.KeyQ = false;
      if (act === 'run') TOUCH.run = false;
      if (act === 'talk') voiceTalk(false);
    };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (!playing) return;
      if (act === 'crouch') { keys.KeyC = !keys.KeyC; btn.classList.toggle('active', keys.KeyC); if (typeof haptic === 'function') haptic('tap'); return; }
      btn.classList.add('active');
      if (typeof haptic === 'function') haptic('tap');
      try { btn.setPointerCapture(e.pointerId); } catch (err) { }
      if (act === 'light' || act === 'heavy' || act === 'kick') {
        // while carrying a prop the attack buttons throw it instead of punching
        if (typeof window !== 'undefined' && window.__carryK > 0.5 && window.__props && typeof window.__props.throwHeld === 'function') { window.__props.throwHeld(); }
        else triggerAttack(act);
      }
      else if (act === 'roll') startRoll();
      else if (act === 'jump') doJump();
      else if (act === 'view') setThirdPerson(!thirdPerson);
      else if (act === 'use') { doUse(); }
      else if (act === 'block') keys.KeyQ = true;
      else if (act === 'run') TOUCH.run = true;
      else if (act === 'talk') voiceTalk(true);
      else if (act === 'reset') { if (typeof reviveAtSpawn === 'function') reviveAtSpawn(); }
    });
    btn.addEventListener('pointerup', release); btn.addEventListener('pointercancel', release); btn.addEventListener('lostpointercapture', release);
  });
  lobbyBtn.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    if (!playing) return;
    document.body.classList.toggle('lobby');
  });
}

addEventListener('keydown', e => {
  if (document.body.classList.contains('modal-open')) return;
  if (e.code === 'Enter' && playing && !IS_MOBILE) {
    if (document.pointerLockElement) document.exitPointerLock();
    setTimeout(() => { if (typeof openChatPanel === 'function') openChatPanel(); }, 60);
    e.preventDefault(); return;
  }
  if (e.code === 'KeyN') { if (playing && !e.repeat) voiceTalk(true); return; }
  if (e.code === 'KeyM') { showMap = !showMap; mmOn = showMap; document.body.classList.toggle('nomap', !showMap); }
  if (e.code === 'KeyT' && !e.repeat) setThirdPerson(!thirdPerson);
  if (e.code === 'KeyK' && !e.repeat) toggleLockOn();
  if (e.code === 'KeyP' && document.pointerLockElement) document.exitPointerLock();
  if (e.code === 'KeyE' && playing) {
    if (doUse()) { e.preventDefault(); return; }
  }
  if (e.code === 'Space' && playing) { doJump(); e.preventDefault(); }
  if (e.code === 'KeyV' && playing && !e.repeat && typeof triggerAttack === 'function') triggerAttack('kick');
  if (e.code === 'KeyX' && playing && !e.repeat) startRoll();
  if (seated && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { standUp(); e.preventDefault(); return; }
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyN') voiceTalk(false); });

function toggleRed() { redOn = !redOn; setRed(redOn); if (typeof sfx === 'function') sfx('switch'); }
function toggleLamp() { lampOn = !lampOn; setLamp(lampOn); if (typeof sfx === 'function') sfx('switch'); }
const redSet = [ledGroup];
function setRed(on) {
  for (let i = 0; i < redSet.length; i++) redSet[i].visible = on;
  // NEVER toggle a light's .visible at runtime: that changes NUM_POINT_LIGHTS / NUM_SPOT_LIGHTS, and three.js then has to
  // recompile every lit shader material in the scene (a multi-hundred-ms freeze on F / wall-switch). The lights stay in
  // the scene graph and their intensity is driven to 0 in frame() instead.
  for (let i = 0; i < redLights.length; i++) if (!redLights[i].visible) redLights[i].visible = true;
}
function setLamp(on) {
  lamp.visible = on; lampMat.color.set(on ? 0xe8c6b6 : 0x2a2626);
  if (lampLight && !lampLight.visible) lampLight.visible = true;
  if (typeof lampSpot !== 'undefined' && lampSpot && !lampSpot.visible) lampSpot.visible = true;
}
window.__red = setRed; window.__lamp = setLamp;

/* ---------- minimap: the static map (rooms, doors, colliders, labels) is baked ONCE into an offscreen canvas and only
   re-baked when the collider list changes (fan cage toppled, boss-arena colliders added/removed, props knocked off a
   collider...). Per frame we only blit it and draw the player arrow + dynamic extras — no 340x340 redraw, no 40-path
   roundRect rebuild, no text shaping every frame. ---------- */
const mm = $('#minimap'), mctx = mm.getContext('2d');
const MM_S = 340, MM_PAD = 14;
const mmBack = document.createElement('canvas'); mmBack.width = MM_S; mmBack.height = MM_S;
const mmBackCtx = mmBack.getContext('2d');
const mmGeo = (() => {
  const wx1 = -3.2 * WORLD_SCALE, wx2 = 10.9 * WORLD_SCALE, wz1 = -ROOM.hd, wz2 = 7.25 * WORLD_SCALE;
  const sc = (MM_S - MM_PAD * 2) / Math.max(wx2 - wx1, wz2 - wz1);
  const ox = MM_PAD + ((MM_S - MM_PAD * 2) - (wx2 - wx1) * sc) / 2, oz = MM_PAD;
  return { sc: sc, X: x => ox + (x - wx1) * sc, Z: z => oz + (z - wz1) * sc };
})();
let mmHash = 0x5bd1e995, mmOn = true;
/* allocation-free change detector for the live collider list */
function mmColliderHash() {
  const cs = colliders; let h = Math.imul(cs.length + 1, 2654435761);
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    h = Math.imul(h ^ ((c.x1 * 100) | 0), 16777619);
    h = Math.imul(h ^ ((c.z1 * 100) | 0), 16777619);
    h = Math.imul(h ^ ((c.x2 * 100) | 0), 16777619);
    h = Math.imul(h ^ ((c.z2 * 100) | 0), 16777619);
    h = Math.imul(h ^ (((c.top * 100) | 0) + (c.off ? 7919 : 0)), 16777619);
  }
  return h;
}
function mmBakeStatic() {
  const m = mmBackCtx, S = MM_S, sc = mmGeo.sc, X = mmGeo.X, Z = mmGeo.Z, K = WORLD_SCALE;
  m.clearRect(0, 0, S, S);
  const drawRoom = (x1, z1, x2, z2) => { m.fillStyle = 'rgba(255,255,255,.045)'; m.beginPath(); m.roundRect(X(x1), Z(z1), (x2 - x1) * sc, (z2 - z1) * sc, 8); m.fill(); m.strokeStyle = 'rgba(255,255,255,.35)'; m.lineWidth = 3; m.stroke(); };
  drawRoom(-ROOM.hw, -ROOM.hd, ROOM.hw, ROOM.hd);
  drawRoom(LIVING.x1, LIVING.z1, LIVING.x2, LIVING.z2);
  drawRoom(HALL.x1, HALL.z1, HALL.x2, HALL.z2);
  drawRoom(BATH.x1, BATH.z1, BATH.x2, BATH.z2);
  drawRoom(SPARE.x1, SPARE.z1, SPARE.x2, SPARE.z2);
  // spare game room door gap in the hall south wall (light mark like the cream door)
  m.strokeStyle = '#e6e6e6'; m.lineWidth = 6; m.beginPath(); m.moveTo(X(SPARE_WAY.x1), Z(SPARE.z1)); m.lineTo(X(SPARE_WAY.x2), Z(SPARE.z1)); m.stroke();
  // portal doors: bedroom bathroom door + bathroom return door (grey marks)
  m.strokeStyle = '#a8a8a8'; m.lineWidth = 6; m.beginPath(); m.moveTo(X(0.84 * K), Z(ROOM.hd)); m.lineTo(X(1.68 * K), Z(ROOM.hd)); m.moveTo(X(8.66 * K), Z(BATH.z2)); m.lineTo(X(9.44 * K), Z(BATH.z2)); m.stroke();
  // doorway gap on the shared wall
  m.strokeStyle = 'rgba(255,255,255,.25)'; m.lineWidth = 3; m.beginPath(); m.moveTo(X(-ROOM.hw), Z(ROOM.hd)); m.lineTo(X(DOOR_WAY.x1), Z(ROOM.hd)); m.moveTo(X(DOOR_WAY.x2), Z(ROOM.hd)); m.lineTo(X(ROOM.hw), Z(ROOM.hd)); m.stroke();
  m.strokeStyle = '#cfcfcf'; m.lineWidth = 7; m.beginPath(); m.moveTo(X(-1.06 * K), Z(-ROOM.hd)); m.lineTo(X(0.36 * K), Z(-ROOM.hd)); m.stroke();
  m.strokeStyle = '#e6e6e6'; m.lineWidth = 6; m.beginPath(); m.moveTo(X(-1.23 * K), Z(ROOM.hd)); m.lineTo(X(-0.24 * K), Z(ROOM.hd)); m.stroke();
  const cols = ['#5a5a5a', '#4e4e4e', '#666666', '#525252', '#606060', '#484848'];
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.off) continue;
    m.fillStyle = cols[i % cols.length]; m.globalAlpha = 0.85;
    m.beginPath(); m.roundRect(X(c.x1), Z(c.z1), (c.x2 - c.x1) * sc, (c.z2 - c.z1) * sc, 5); m.fill();
  }
  m.globalAlpha = 1;
  m.fillStyle = 'rgba(255,255,255,.7)'; m.font = '600 14px "Segoe UI",Arial'; m.textAlign = 'center';
  m.fillText('ROOM', X(-0.35 * K), Z(-ROOM.hd) - 6);
  m.fillText('LIVING / KITCHEN', X(0 * K), Z(7.25 * K) + 14);
  m.fillText('HALL', X((HALL.x1 + HALL.x2) / 2), Z(HALL.z1) - 6);
  m.fillText('BATH', X(BATH.cx), Z(BATH.z1) - 6);
  m.fillText('GAME ROOM', X((SPARE.x1 + SPARE.x2) / 2), Z(SPARE.z2) + 14);
}
let mmLastDraw = 0;
function drawMinimap() {
  if (!mmOn) return;
  const nowMs = performance.now();
  if (nowMs - mmLastDraw < 45) return;      // ~22 Hz is plenty for the minimap and saves per-frame canvas work
  mmLastDraw = nowMs;
  const h = mmColliderHash();
  if (h !== mmHash) { mmHash = h; mmBakeStatic(); }
  const X = mmGeo.X, Z = mmGeo.Z, sc = mmGeo.sc;
  mctx.clearRect(0, 0, MM_S, MM_S);
  mctx.drawImage(mmBack, 0, 0);
  if (typeof drawMinimapExtras === 'function') drawMinimapExtras(mctx, X, Z, sc);
  const px = X(player.x), pz = Z(player.z);
  mctx.save(); mctx.translate(px, pz); mctx.rotate(-player.yaw);
  mctx.fillStyle = '#ffffff'; mctx.beginPath(); mctx.moveTo(0, -14); mctx.lineTo(10, 11); mctx.lineTo(0, 5); mctx.lineTo(-10, 11); mctx.closePath(); mctx.fill();
  mctx.fillStyle = 'rgba(255,255,255,.22)'; mctx.beginPath(); mctx.moveTo(0, 0); mctx.arc(0, 0, 46, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); mctx.closePath(); mctx.fill();
  mctx.restore();
}

/* cooperative boot yield: keeps the loader responsive while the player/loop layer is wired up */
if (typeof window !== 'undefined' && typeof window.__bootPause === 'function') await window.__bootPause();

/* ---------- loop ---------- */
const FIXED_DT = 1 / 120, FIXED_MAX_STEPS = 8;
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, totalT = 0, fixedAcc = 0, physLastSteps = 0;
function nudgeFree(x, z, feet) {
  // push the player out of a collider they are overlapping (stuck safety) — returns [x,z] or null
  for (let rad = 0.06; rad <= 0.42; rad += 0.06) {
    for (let a = 0; a < 12; a++) {
      const ang = a * Math.PI / 6, nx = x + Math.cos(ang) * rad, nz = z + Math.sin(ang) * rad;
      if (!hits(nx, nz, feet)) return [nx, nz];
    }
  }
  return null;
}
function stepMovement(h, tvx, tvz) {
  // momentum: ground traction vs reduced air control; dodging overrides with a fast burst
  const traction = MOVE.rollT > 0 ? 26 : (player.onGround ? 12 : 3.2);
  const k = 1 - Math.exp(-h * traction);
  player.vx += (tvx - player.vx) * k; player.vz += (tvz - player.vz) * k;
  const sp = Math.hypot(player.vx, player.vz);
  const steps = Math.max(1, Math.ceil(sp * h / 0.05));
  for (let s = 0; s < steps; s++) {
    const nx = player.x + player.vx * h / steps; if (!hits(nx, player.z)) player.x = nx; else player.vx *= 0.5;
    const nz = player.z + player.vz * h / steps; if (!hits(player.x, nz)) player.z = nz; else player.vz *= 0.5;
  }
  // slide off collider corners: if pushed into geometry, ease out to the nearest free cell
  if (hits(player.x, player.z)) {
    const free = nudgeFree(player.x, player.z, player.y);
    if (free) { player.x = free[0]; player.z = free[1]; }
  }
  // vertical: gravity, landing on furniture tops, stepping up low ledges, walking off edges
  const support = supportAt(player.x, player.z);
  if (player.onGround) {
    if (support > player.y + 0.01) { player.y += (support - player.y) * Math.min(1, h * 30); if (support - player.y < 0.004) player.y = support; }
    else if (support < player.y - 0.035) { player.onGround = false; player.vy = 0; }
  } else {
    player.vy -= GRAV * h; player.y += player.vy * h;
    if (player.vy <= 0 && player.y <= support + 0.0005) {
      landSquash = Math.min(1, Math.max(0.25, -player.vy / 5));
      player.y = support; player.vy = 0; player.onGround = true;
      if (typeof sfx === 'function' && landSquash > 0.25) { /* land sound handled by part_09 ground detector */ }
    }
  }
  if (player.y + eyeH > CEIL && !bossCamBounds()) {
    // the spare game room has a higher (world-scaled 2.4) ceiling than the bedroom: use its own clamp while inside
    const ceilNow = (player.x > SPARE.x1 && player.x < SPARE.x2 && player.z > SPARE.z1 && player.z < SPARE.z2) ? SPARE.h - 0.12 : CEIL;
    if (player.y + eyeH > ceilNow) { player.y = Math.max(0, ceilNow - eyeH); player.vy = Math.min(player.vy, 0); }
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  // while the staged loader is building the world (after PLAY), the scene is incomplete: keep the rAF alive but skip gameplay/render
  if (typeof window !== 'undefined' && window.__boot && window.__boot.started && !window.__boot.done) { last = now; return; }
  let dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  const rawDt = dt;
  if (typeof globalTimeScale === 'function') { const ts = globalTimeScale(); if (ts > 0 && ts !== 1) dt *= ts; }
  totalT += dt;

  // --- input & horizontal movement ---
  let mf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let ms = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let joyMag = 1;
  if (TOUCH.joyActive) {
    const jl = Math.hypot(TOUCH.joyX, TOUCH.joyY);
    if (jl > 0.12) { mf = TOUCH.joyY; ms = TOUCH.joyX; joyMag = Math.min(1, jl); }
    else { mf = 0; ms = 0; joyMag = 0; }
  }
  if (seated && TOUCH.joyActive && Math.hypot(TOUCH.joyX, TOUCH.joyY) > 0.35 && !(typeof PC16 !== 'undefined' && PC16.focus)) standUp();
  if (seated) { mf = 0; ms = 0; joyMag = 0; }
  if (FIGHT && (FIGHT.dead || FIGHT.downed)) { mf = 0; ms = 0; joyMag = 0; }
  camShake *= Math.exp(-dt * 8);
  MOVE.rollCd = Math.max(0, MOVE.rollCd - dt);
  MOVE.invuln = Math.max(0, MOVE.invuln - dt);
  MOVE.guardBreak = Math.max(0, MOVE.guardBreak - dt);
  MOVE.stunT = Math.max(0, MOVE.stunT - dt);
  if (MOVE.stunT > 0) { mf = 0; ms = 0; joyMag = 0; }
  if (MOVE.rollT > 0) MOVE.rollT = Math.max(0, MOVE.rollT - dt);
  MOVE.blocking = playing && !!keys.KeyQ && MOVE.stunT <= 0 && !(FIGHT && (FIGHT.dead || FIGHT.downed)) && MOVE.rollT <= 0 && MOVE.guardBreak <= 0 && !seated;
  const crouching = playing && (keys.KeyC || keys.ControlLeft || keys.ControlRight);
  crouchAmt += ((crouching ? 1 : 0) - crouchAmt) * (1 - Math.exp(-dt * 14));
  eyeH = EYE_STAND + (EYE_CROUCH - EYE_STAND) * crouchAmt;

  const blocking = MOVE.blocking;
  const sp = ((keys.ShiftLeft || keys.ShiftRight || TOUCH.run) ? player.sprint : player.speed) * (1 - 0.55 * crouchAmt) * (player.onGround ? 1 : 0.94) * (blocking ? 0.55 : 1) * joyMag * (typeof speedMul === 'function' ? speedMul() : 1);
  const len = Math.hypot(mf, ms) || 1;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  let tvx = (fx * mf + rx * ms) / len * sp * (playing ? 1 : 0), tvz = (fz * mf + rz * ms) / len * sp * (playing ? 1 : 0);
  if (MOVE.rollT > 0) { tvx = MOVE.rollDirX * 5.6; tvz = MOVE.rollDirZ * 5.6; }
  // --- fixed-timestep movement: consistent across refresh rates, with ground traction vs air control ---
  fixedAcc += dt;
  let physSteps = 0;
  while (fixedAcc >= FIXED_DT && physSteps < FIXED_MAX_STEPS) {
    stepMovement(FIXED_DT, tvx, tvz);
    fixedAcc -= FIXED_DT; physSteps++;
  }
  if (physSteps >= FIXED_MAX_STEPS) fixedAcc = 0;
  physLastSteps = physSteps;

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
  lockAssistTick(dt);
  applyPose();

  // --- prompts ---
  let wantPrompt = '';
  if (playing) {
    if (typeof boomboxPrompt === 'function') wantPrompt = boomboxPrompt();
    if (!wantPrompt && typeof dogPrompt === 'function') wantPrompt = dogPrompt();
    if (!wantPrompt && typeof bathPrompt === 'function') wantPrompt = bathPrompt();
    if (!wantPrompt && typeof doorPrompt === 'function') wantPrompt = doorPrompt();
    if (!wantPrompt && typeof spareDoorPrompt === 'function') wantPrompt = spareDoorPrompt();
    if (!wantPrompt && typeof spareGamePrompt === 'function') wantPrompt = spareGamePrompt();
    if (!wantPrompt) wantPrompt = seated ? (IS_MOBILE ? 'TAP USE — USE THE PC' : 'E — use the PC') : (canSit() ? (IS_MOBILE ? 'TAP USE — SIT IN THE CHAIR' : 'E — sit in the chair') : '');
  }
  if (wantPrompt !== promptText) {
    promptText = wantPrompt; const el = $('#prompt');
    el.textContent = wantPrompt; el.classList.toggle('show', !!wantPrompt);
  }

  if (typeof doorTick === 'function') doorTick(dt);
  if (typeof spareDoorTick === 'function') spareDoorTick(dt);
  if (typeof bathFrame === 'function') bathFrame(dt);
  for (let hi = 0; hi < frameHooks.length; hi++) frameHooks[hi](dt);
  // mobile USE button: always present, lights up only when something is targeted (or when seated)
  if (mUseBtn) {
    const lab = seated ? 'PC' : ((typeof window.__carryK === 'number' && window.__carryK > 0.5) ? 'DROP' : 'USE');
    const ready = seated || !!promptText || (typeof window.__carryK === 'number' && window.__carryK > 0.5);
    if (lab !== mUseLabel) { mUseLabel = lab; mUseBtn.textContent = lab; }
    if (ready !== mUseReady) { mUseReady = ready; mUseBtn.classList.toggle('ready', ready); }
  }

  // --- ambient animation ---
  if (fanBlades) fanBlades.rotation.z -= dt * 9;
  // LED strip flicker: plain indexed loop (no closure per frame); intensity 0 when the strip is off so the light COUNT never changes
  if (redLights.length) {
    let fl = 0.94 + 0.06 * Math.sin(totalT * 7.3) * Math.sin(totalT * 1.7);
    if (!redOn) fl = 0;
    for (let i = 0; i < redLights.length; i++) redLights[i].intensity = (0.64 + 0.05 * Math.sin(totalT * 2 + i)) * fl;
  }
  if (lampOn) { lampLight.intensity = 0.11 + 0.006 * Math.sin(totalT * 31); if (typeof lampSpot !== 'undefined' && lampSpot) lampSpot.intensity = 0.78 + 0.015 * Math.sin(totalT * 31); }
  else { lampLight.intensity = 0; }
  if (typeof updateAtmosphere === 'function') updateAtmosphere(dt, totalT);
  if (typeof updateLivingDust === 'function') updateLivingDust(totalT);

  if (playing) { const ht0 = hintTimer; hintTimer += dt; if (ht0 <= 8 && hintTimer > 8) document.body.classList.add('hintfade'); }   // touch the DOM once, not every frame
  drawMinimap();

  fpsGuardTick(rawDt);
  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT > 0.5) { $('#fps').textContent = Math.round(fpsN / fpsAcc) + ' FPS · ' + renderer.info.render.calls + ' calls'; fpsAcc = 0; fpsN = 0; fpsT = 0; }

  if (skipRender) return;
  if (renderFn) renderFn(); else renderer.render(scene, camera);
}

/* ---------- debug / test API ---------- */
window.__room = {
  setPose(x, z, yaw, pitch) { player.x = x; player.z = z; player.yaw = yaw; player.pitch = pitch; player.vx = player.vz = 0; player.y = 0; player.vy = 0; player.onGround = true; yVis = 0; seated = false; sitBlend = 0; applyPose(); },
  getPose() { return { x: +player.x.toFixed(3), z: +player.z.toFixed(3), y: +player.y.toFixed(3), eye: +eyeH.toFixed(3), ground: player.onGround, seated, yaw: +player.yaw.toFixed(3), pitch: +player.pitch.toFixed(3), thirdPerson }; },
  setRed, setLamp, scene, camera, renderer, colliders, player, resetPlayer, sit: sitDown, stand: standUp,
  jump: doJump, roll: startRoll, use: doUse, lookingAt, aimDotTo, supportAt, hits, frame, frameHooks, keys, TOUCH, MOVE, isMobile: IS_MOBILE, thirdPerson: () => thirdPerson, toggleThird: () => setThirdPerson(!thirdPerson),
  pump(seconds, dt = 1 / 60) { const prev = skipRender; skipRender = true; let t = last; const n = Math.round(seconds / dt); for (let i = 0; i < n; i++) { t += dt * 1000; frame(t); } skipRender = prev; },
  fixedDt: FIXED_DT, phys: () => ({ steps: physLastSteps, acc: +fixedAcc.toFixed(4) }), nudgeFree, lockAssistTick, toggleLockOn, lockTarget, fpsGuardTick, fpsGuardState: () => ({ step: FPSG.step, pr: +(FPSG.steps[FPSG.step] || 0).toFixed(3), basePR: +FPSG.basePR.toFixed(2), ema: +FPSG.ema.toFixed(4), auto: FPSG.auto, shadowLow: FPSG.shadowLow }),
  setSkip(v) { skipRender = !!v; }
};
if (QS.get('pose')) {
  const p = QS.get('pose').split(',').map(Number);
  player.x = p[0]; player.z = p[1]; player.yaw = p[2] || 0; player.pitch = p[3] || 0;
}
if (QS.get('hideui') === '1') { mmOn = false; $('#minimap').style.display = 'none'; $('#hint').style.display = 'none'; $('#crosshair').style.display = 'none'; if (QS.get('overlay') !== '1') document.body.classList.add('playing'); }
if (QS.get('debug') === '1') document.body.classList.add('debug');
if (QS.get('nolock') === '1' && QS.get('overlay') !== '1') { setPlaying(true); hintTimer = QS.get('hint') === '1' ? -1e9 : 0; }
applyPose();
if (typeof window !== 'undefined' && typeof window.__bootPause === 'function') await window.__bootPause();
requestAnimationFrame(frame);
