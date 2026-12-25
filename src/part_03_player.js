/* ================= PLAYER / PHYSICS / SIT / UI / LOOP ================= */
const player = { x: -0.58 * WORLD_SCALE, z: 0.46 * WORLD_SCALE, y: 0, vy: 0, onGround: true, yaw: -0.24, pitch: -0.04, vx: 0, vz: 0, bob: 0, radius: 0.22, speed: 2.015, sprint: 3.315 };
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
const TOUCH = { joyActive: false, joyId: null, joyX: 0, joyY: 0, lookId: null, lookX: 0, lookY: 0, run: false, sprint: false };
// mobile auto-run hysteresis: full stick deflection sprints (0.86 on / 0.80 off) so partial tilt walks and never flickers
const TOUCH_SPRINT_ON = 0.86, TOUCH_SPRINT_OFF = 0.80;
let playing = false, redOn = false, lampOn = false, showMap = true, hintTimer = 0, bobAmp = 0;
let thirdPerson = false, selfBodyReady = false;
const MOVE = { blocking: false, rollT: 0, rollCd: 0, invuln: 0, guardBreak: 0, rollDirX: 0, rollDirZ: 0, stunT: 0 };
/* camera feel state shared with the post-processing final pass (part_04 reads window.__retroCam each frame; no allocations) */
const RETRO_CAM = (typeof window !== 'undefined') ? (window.__retroCam = window.__retroCam || {}) : {};
(function retroCamInit() {
  const d = { move: 0, bobAmp: 0, bob: 0, fwd: 0, sprint: 0, turn: 0, strafe: 0, kick: 0, roll: 0, crouch: 0, prevYaw: player.yaw, fov: 72 };
  for (const k in d) if (typeof RETRO_CAM[k] !== 'number') RETRO_CAM[k] = d[k];
})();
function retroCamReset() {
  RETRO_CAM.move = 0; RETRO_CAM.fwd = 0; RETRO_CAM.sprint = 0; RETRO_CAM.turn = 0; RETRO_CAM.strafe = 0;
  RETRO_CAM.kick = 0; RETRO_CAM.roll = 0; RETRO_CAM.crouch = 0; RETRO_CAM.bob = 0; RETRO_CAM.bobAmp = 0; RETRO_CAM.prevYaw = player.yaw;
}
function retroFovCfg() {
  try { const R = (typeof window !== 'undefined') ? window.__retro : null; if (R && typeof R.fovKick === 'number') return R.fovKick; } catch (e) { }
  return 1;
}
/* dodge roll timing/easing helpers (shared by camera, view-model + movement) */
const ROLL_DUR = 0.42, ROLL_SPIN = Math.PI * 2;
function rollProgress() { return MOVE.rollT > 0 ? clamp(1 - MOVE.rollT / ROLL_DUR, 0, 1) : 0; }
function rollEase(p) { p = clamp(p, 0, 1); return p * p * p * (p * (p * 6 - 15) + 10); }   // smootherstep: eased in/out
function rollBell(p) { return Math.sin(clamp(p, 0, 1) * Math.PI); }
function rollSpeedAt(p) { const q = 1 - clamp(p, 0, 1); return 10.2 * (0.20 + 0.80 * q * q); }  // strong launch burst -> settle
let renderFn = null;   // part_04 swaps this for the post-processing composer
let skipRender = false; // test hook: simulate without drawing
const frameHooks = [];   // part_05 (character body + multiplayer) pushes per-frame callbacks here

/* --- sitting --- */
const CHAIR = { x: 0.10 * WORLD_SCALE, z: 0.80 * WORLD_SCALE, ry: 0.14, seatY: 0.56 * WORLD_SCALE };
const SIT = { x: CHAIR.x - Math.sin(CHAIR.ry) * 0.05 * WORLD_SCALE, z: CHAIR.z - Math.cos(CHAIR.ry) * 0.05 * WORLD_SCALE, eye: CHAIR.seatY + 0.78, yaw: Math.PI + CHAIR.ry };
const STAND_SPOT = { x: CHAIR.x - 0.60 * WORLD_SCALE, z: CHAIR.z + 0.02 * WORLD_SCALE };
let seated = false, sitBlend = 0, promptText = '', lookTargetOn = false;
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
const TP_MAX_DIST = 2.85, TP_BASE_SIDE = 0.30, TP_BASE_RAISE = 0.92;
const TP_SIDES = [0.30, 0.0, 0.65, -0.35, -0.85, 1.0, -1.25];
const TP_RAISES = [0.92, 1.30, 1.68];
let tpSidePref = TP_BASE_SIDE, tpRaisePref = TP_BASE_RAISE, tpGoalSide = TP_BASE_SIDE, tpGoalRaise = TP_BASE_RAISE;
let tpCurDist = TP_MAX_DIST, tpCamInit = false, tpLastPoseT = 0;
function tpResetCam() { tpSidePref = TP_BASE_SIDE; tpRaisePref = TP_BASE_RAISE; tpGoalSide = TP_BASE_SIDE; tpGoalRaise = TP_BASE_RAISE; tpCurDist = TP_MAX_DIST; tpCamInit = false; tpLastPoseT = 0; }
function tpWantFor(side, raise) {
  tpWant.copy(tpTarget).addScaledVector(tpFwd, -TP_MAX_DIST).addScaledVector(tpRight, side);
  tpWant.y += raise;
  return tpWant;
}
function tpScore(dist, side, raise) {
  const sd = Math.abs(side - TP_BASE_SIDE) * 0.10;
  const rd = raise > TP_BASE_RAISE ? (raise - TP_BASE_RAISE) * 0.24 : (TP_BASE_RAISE - raise) * 0.06;
  return dist - sd - rd;
}
/* first obstacle distance along target->want: analytic collider sweep + room/ceiling bounds.
   (No per-frame mesh raycast here: merged world meshes have tens of thousands of triangles and ray-testing them every
   frame was a major CPU/GC stutter source. Colliders cover furniture/props and the inWorld sweep below clamps walls.) */
function tpObstacleDistance(target, want) {
  tpDir.copy(want).sub(target);
  const total = tpDir.length();
  if (total < 1e-4) return Math.max(0, total);
  tpDir.divideScalar(total);
  const ox = target.x, oy = target.y, oz = target.z;
  const dx = tpDir.x, dy = tpDir.y, dz = tpDir.z;
  let limit = total;
  // 1) analytic camera-radius sweep against every active collider (furniture / tall props)
  if (typeof colliders !== 'undefined' && colliders && limit > 0.01) {
    const CR = 0.14, PAD = 0.04;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]; if (!c || c.off) continue;
      const x1 = c.x1 - CR, x2 = c.x2 + CR, z1 = c.z1 - CR, z2 = c.z2 + CR, top = c.top + 0.10;
      let tmin = 0, tmax = limit;
      if (Math.abs(dx) < 1e-7) { if (ox < x1 || ox > x2) continue; }
      else { let t1 = (x1 - ox) / dx, t2 = (x2 - ox) / dx; if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) continue; }
      if (Math.abs(dy) < 1e-7) { if (oy > top || oy < -0.5) continue; }
      else { let t1 = (top - oy) / dy, t2 = (-0.5 - oy) / dy; if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) continue; }
      if (Math.abs(dz) < 1e-7) { if (oz < z1 || oz > z2) continue; }
      else { let t1 = (z1 - oz) / dz, t2 = (z2 - oz) / dz; if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) continue; }
      if (tmin <= tmax && tmin < limit) {
        const d = tmin - PAD;
        limit = d > 0.01 ? d : 0.01;
      }
    }
  }
  // 2) room bounds / wall openings / ceiling / floor: stop tightly before leaving walkable space
  const bcb = (typeof bossCamBounds === 'function') ? bossCamBounds() : null;
  if (limit > 0.05) {
    const STEP_S = 0.09;
    let prev = 0;
    for (let t = STEP_S; t < limit; t += STEP_S) {
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      let bad = false;
      if (bcb) {
        if (x < bcb.x1 + 0.05 || x > bcb.x2 - 0.05 || z < bcb.z1 + 0.05 || z > bcb.z2 - 0.05 || y < bcb.y1 + 0.04 || y > bcb.y2 - 0.04) bad = true;
      } else if (y < 0.16 || y > ROOM.h - 0.16 || !inWorld(x, z, 0.13)) bad = true;
      if (bad) { limit = prev > 0.01 ? prev : 0.01; break; }
      prev = t;
    }
  }
  return Math.max(0.01, limit);
}
/* hide/fade dynamic props that sit right on the camera sightline or clip inside the camera */
const tpPropHidden = [];
function tpRestoreHiddenProps() {
  if (!tpPropHidden.length) return;
  for (let i = 0; i < tpPropHidden.length; i++) { const g = tpPropHidden[i]; if (g) g.visible = true; }
  tpPropHidden.length = 0;
}
function tpUpdateOccluders(camX, camY, camZ, ax, ay, az, bx, by, bz, hasB, active) {
  tpRestoreHiddenProps();
  if (!active || typeof window === 'undefined' || !window.__props || !window.__props.list) return;
  const list = window.__props.list;
  for (let i = 0; i < list.length; i++) {
    const p = list[i]; if (!p || !p.g || p.g.visible === false || p.held || p.heldBy) continue;
    const px = p.x, py = p.y + (p.hy || 0.08), pz = p.z;
    const rad = (p.rad2 || p.rad || 0.1) * 1.15;
    let hide = false;
    if (Math.hypot(px - camX, py - camY, pz - camZ) < 0.42 + rad) hide = true;
    if (!hide) {
      let ddx = ax - camX, ddy = ay - camY, ddz = az - camZ;
      let L2 = ddx * ddx + ddy * ddy + ddz * ddz;
      if (L2 > 1e-4) {
        const t = ((px - camX) * ddx + (py - camY) * ddy + (pz - camZ) * ddz) / L2;
        if (t > 0.01 && t < 0.92) {
          const qx = camX + ddx * t, qy = camY + ddy * t, qz = camZ + ddz * t;
          const lim = 0.16 + rad;
          if ((px - qx) * (px - qx) + (py - qy) * (py - qy) + (pz - qz) * (pz - qz) < lim * lim) hide = true;
        }
      }
    }
    if (!hide && hasB) {
      let ddx = bx - camX, ddy = by - camY, ddz = bz - camZ;
      let L2 = ddx * ddx + ddy * ddy + ddz * ddz;
      if (L2 > 1e-4) {
        const t = ((px - camX) * ddx + (py - camY) * ddy + (pz - camZ) * ddz) / L2;
        if (t > 0.01 && t < 0.92) {
          const qx = camX + ddx * t, qy = camY + ddy * t, qz = camZ + ddz * t;
          const lim = 0.16 + rad;
          if ((px - qx) * (px - qx) + (py - qy) * (py - qy) + (pz - qz) * (pz - qz) < lim * lim) hide = true;
        }
      }
    }
    if (hide) { p.g.visible = false; tpPropHidden.push(p.g); }
  }
}
/* subtle first-person roll screen FX: motion streaks + shockwave ring + dip vignette */
let rollFxRoot = null, rollFxVig = null, rollFxStreaks = null, rollFxRing = null, rollFxOn = false;
function ensureRollFx() {
  if (rollFxRoot || typeof document === 'undefined' || !document.body) return;
  if (!document.getElementById('rollfx-style')) {
    const st = document.createElement('style'); st.id = 'rollfx-style';
    st.textContent =
      '#rollfx{position:fixed;inset:0;pointer-events:none;z-index:3;overflow:hidden;opacity:0;will-change:opacity}' +
      '#rollfx .rf-vig{position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at 50% 54%,rgba(0,0,0,0) 37%,rgba(0,0,0,.42) 100%)}' +
      '#rollfx .rf-streaks{position:absolute;left:50%;top:50%;width:170vmax;height:170vmax;opacity:0;background:repeating-conic-gradient(from 0deg at 50% 50%,rgba(255,255,255,0) 0deg,rgba(255,255,255,.34) 1.1deg,rgba(255,255,255,0) 2.3deg,rgba(255,255,255,0) 8.5deg);-webkit-mask-image:radial-gradient(circle at 50% 50%,transparent 30%,#000 64%,transparent 94%);mask-image:radial-gradient(circle at 50% 50%,transparent 30%,#000 64%,transparent 94%);mix-blend-mode:screen}' +
      '#rollfx .rf-ring{position:absolute;left:50%;top:50%;width:42vmin;height:42vmin;margin:-21vmin 0 0 -21vmin;border-radius:50%;border:2px solid rgba(255,255,255,.5);box-shadow:0 0 18px rgba(210,230,255,.34),inset 0 0 18px rgba(210,230,255,.22);opacity:0}';
    document.head.appendChild(st);
  }
  const root = document.createElement('div'); root.id = 'rollfx';
  root.innerHTML = '<div class="rf-vig"></div><div class="rf-streaks"></div><div class="rf-ring"></div>';
  document.body.appendChild(root);
  rollFxRoot = root; rollFxVig = root.querySelector('.rf-vig'); rollFxStreaks = root.querySelector('.rf-streaks'); rollFxRing = root.querySelector('.rf-ring');
}
function updateRollFx(p, active) {
  if (typeof document === 'undefined') return;
  if (!active || p <= 0 || p >= 1) {
    if (rollFxOn && rollFxRoot) {
      rollFxRoot.style.opacity = '0';
      if (rollFxVig) rollFxVig.style.opacity = '0';
      if (rollFxStreaks) rollFxStreaks.style.opacity = '0';
      if (rollFxRing) rollFxRing.style.opacity = '0';
      rollFxOn = false;
    }
    return;
  }
  ensureRollFx(); if (!rollFxRoot) return;
  rollFxOn = true;
  const arc = Math.sin(p * Math.PI);
  const env = Math.min(1, p * 10) * Math.min(1, (1 - p) * 7);
  rollFxRoot.style.opacity = (0.88 * env).toFixed(3);
  rollFxVig.style.opacity = Math.min(1, 0.42 + arc * 0.58).toFixed(3);
  rollFxStreaks.style.opacity = (0.26 * arc * arc).toFixed(3);
  rollFxStreaks.style.transform = 'translate(-50%,-50%) rotate(' + (p * 80).toFixed(1) + 'deg) scale(' + (0.78 + 0.42 * arc).toFixed(3) + ')';
  if (p < 0.66) {
    const s = p / 0.66;
    rollFxRing.style.opacity = ((1 - s) * Math.min(1, p * 12) * 0.48).toFixed(3);
    rollFxRing.style.transform = 'scale(' + (0.38 + 1.85 * s).toFixed(3) + ')';
  } else rollFxRing.style.opacity = '0';
}
function applyPose() {
  const rollP = rollProgress();
  const rollK = MOVE.rollT > 0 ? rollBell(rollP) : 0;
  const rollSpin = MOVE.rollT > 0 ? rollEase(rollP) * ROLL_SPIN : 0;
  // subtle movement/look-turn camera lean (first-person + half strength third-person; cutscene/finisher cameras called from
  // frameHooks later overwrite the camera pose, so those overrides are unaffected)
  const leanRoll = MOVE.rollT > 0 ? 0 : clamp(RETRO_CAM.strafe * 0.018 - RETRO_CAM.turn * 0.012 + Math.sin(player.bob * 0.5) * 0.003 * bobAmp, -0.045, 0.045);
  RETRO_CAM.roll = leanRoll;
  let e = 0;
  if (thirdPerson) {
    const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
    tpFwd.set(-Math.sin(player.yaw) * cp, sp, -Math.cos(player.yaw) * cp);
    tpRight.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    const deadK = FIGHT && (FIGHT.dead || FIGHT.downed) ? Math.min(1, FIGHT.deathK || 0) : 0;
    tpTarget.set(player.x, yVis + 1.36 - crouchAmt * 0.42 - sitBlend * 0.58 - deadK * 0.92 - rollK * 0.16, player.z);
    let tpDt = totalT - tpLastPoseT;
    if (!(tpDt > 0) || tpDt > 0.05) tpDt = 0;
    tpLastPoseT = totalT;
    tpWantFor(tpSidePref, tpRaisePref);
    let safe = tpObstacleDistance(tpTarget, tpWant);
    if (safe < 2.15) {
      let bestSide = tpSidePref, bestRaise = tpRaisePref, bestDist = safe;
      let bestScore = tpScore(safe, tpSidePref, tpRaisePref);
      for (let i = 0; i < TP_SIDES.length; i++) {
        const side = TP_SIDES[i];
        if (Math.abs(side - tpSidePref) < 0.08) continue;
        tpWantFor(side, tpRaisePref);
        const d = tpObstacleDistance(tpTarget, tpWant);
        const sc = tpScore(d, side, tpRaisePref);
        if (sc > bestScore + 0.02) { bestScore = sc; bestDist = d; bestSide = side; bestRaise = tpRaisePref; }
      }
      if (bestDist < 1.9) {
        for (let r = 0; r < TP_RAISES.length; r++) {
          const raise = TP_RAISES[r];
          if (Math.abs(raise - bestRaise) < 0.06) continue;
          tpWantFor(bestSide, raise);
          const d = tpObstacleDistance(tpTarget, tpWant);
          const sc = tpScore(d, bestSide, raise);
          if (sc > bestScore + 0.02) { bestScore = sc; bestDist = d; bestRaise = raise; }
        }
        if (Math.abs(bestSide - TP_BASE_SIDE) > 0.08) {
          for (let r = 0; r < TP_RAISES.length; r++) {
            const raise = TP_RAISES[r];
            if (Math.abs(raise - tpRaisePref) < 0.06) continue;
            tpWantFor(TP_BASE_SIDE, raise);
            const d = tpObstacleDistance(tpTarget, tpWant);
            const sc = tpScore(d, TP_BASE_SIDE, raise);
            if (sc > bestScore + 0.02) { bestScore = sc; bestDist = d; bestSide = TP_BASE_SIDE; bestRaise = raise; }
          }
        }
      }
      tpGoalSide = bestSide; tpGoalRaise = bestRaise;
    } else { tpGoalSide = TP_BASE_SIDE; tpGoalRaise = TP_BASE_RAISE; }
    const prevSide = tpSidePref, prevRaise = tpRaisePref;
    if (tpDt > 0) {
      const k = 1 - Math.exp(-tpDt * 10);
      tpSidePref += (tpGoalSide - tpSidePref) * k; tpRaisePref += (tpGoalRaise - tpRaisePref) * k;
    }
    if (Math.abs(tpSidePref - prevSide) > 1e-4 || Math.abs(tpRaisePref - prevRaise) > 1e-4) {
      tpWantFor(tpSidePref, tpRaisePref);
      safe = tpObstacleDistance(tpTarget, tpWant);
    }
    if (!tpCamInit) { tpCurDist = safe; tpCamInit = true; }
    else if (safe < tpCurDist) tpCurDist = safe;
    else tpCurDist += (safe - tpCurDist) * (1 - Math.exp(-Math.max(0, tpDt) * 7));
    if (tpCurDist > safe) tpCurDist = safe;
    tpWantFor(tpSidePref, tpRaisePref);
    tpDir.copy(tpWant).sub(tpTarget).normalize();
    camera.position.copy(tpTarget).addScaledVector(tpDir, tpCurDist);
    const bcb = bossCamBounds();
    if (bcb) {
      camera.position.x = clamp(camera.position.x, bcb.x1, bcb.x2);
      camera.position.z = clamp(camera.position.z, bcb.z1, bcb.z2);
      camera.position.y = clamp(camera.position.y, bcb.y1, bcb.y2);
    } else {
      camera.position.y = clamp(camera.position.y, 0.18, ROOM.h - 0.18);
    }
    tpSample.copy(tpTarget).addScaledVector(tpFwd, 0.62).addScaledVector(tpRight, 0.10);
    camera.lookAt(tpSample);
    camera.rotateZ(rollK * 0.36 + leanRoll * 0.5);
    if (selfBodyReady) selfBody.visible = tpCurDist > 0.58;
    tpUpdateOccluders(camera.position.x, camera.position.y, camera.position.z, tpTarget.x, tpTarget.y, tpTarget.z, 0, 0, 0, false, true);
  } else {
    if (selfBodyReady) selfBody.visible = false;
    tpUpdateOccluders(0, 0, 0, 0, 0, 0, 0, 0, 0, false, false);
    let px = player.x, pz = player.z;
    let py = player.y + eyeH + Math.sin(player.bob) * 0.013 * bobAmp * (1 - 0.6 * crouchAmt) - landSquash * 0.05 - rollK * 0.72;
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
      const ceilNow = (player.x > SPARE.x1 && player.x < SPARE.x2 && player.z > SPARE.z1 && player.z < SPARE.z2) ? SPARE.h : ROOM.h;
      py = clamp(py, Math.max(0.12, player.y + 0.26), Math.max(0.34, ceilNow - 0.20));
      camera.position.set(px, py, pz);
      camera.rotation.set(player.pitch, player.yaw, rollSpin + leanRoll);
    }
  }
  if (camShake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * camShake * 0.05;
    camera.position.y += (Math.random() - 0.5) * camShake * 0.045;
    camera.rotateZ((Math.random() - 0.5) * camShake * 0.05);
  }
  const fovCfg = Math.max(0, Math.min(2.5, retroFovCfg()));
  // existing roll/dive FOV is kept (slightly boosted by fovKick); movement-driven kick is smoothed in frame()
  const rollFov = MOVE.rollT > 0 ? rollK * (5.5 + 1.2 * Math.min(2, fovCfg)) : 0;
  const fov = ((thirdPerson ? 68 : 72 - 4 * e) + rollFov + (RETRO_CAM.kick || 0)) * (typeof fovMul === 'function' ? fovMul() : 1);
  // part_33's legacy drug visualTick hook (runs after applyPose in frameHooks) eases camera.fov 15% back toward BASE_FOV 72
  // every frame when no drug is active. Pre-compensate so the rendered FOV matches the intended value exactly (third-person 68,
  // settings FOV, movement kick, roll/dive, crouch/block/aim). Skipped while a drug effect is driving the camera itself.
  let fovSet = fov;
  let drugDriven = false;
  try { drugDriven = !!(typeof DRUG !== 'undefined' && DRUG && DRUG.self); } catch (err) { drugDriven = false; }
  if (!drugDriven && Math.abs(fov - 72) > 0.1) fovSet = 72 + (fov - 72) / 0.85;
  if (Math.abs(camera.fov - fovSet) > 0.01) { camera.fov = fovSet; camera.updateProjectionMatrix(); }
  RETRO_CAM.fov = fov;
  updateRollFx(MOVE.rollT > 0 ? rollP : 0, MOVE.rollT > 0 && playing && !seated && !(FIGHT && (FIGHT.dead || FIGHT.downed)));
}
function setThirdPerson(v) {
  thirdPerson = !!v;
  tpResetCam();
  document.body.classList.toggle('thirdperson', thirdPerson);
  if (selfBodyReady) {
    if (selfBody.userData.setHeadVisible) selfBody.userData.setHeadVisible(thirdPerson);
    selfBody.visible = thirdPerson;
  }
}

/* --- collision: circle vs AABB; colliders taller than feet+STEP block, low ones are hoppable --- */
function hits(x, z, feetY = player.y) {
  if (window.__noclip) return false;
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
  player.vy = JUMP_V * (window.__adminJumpMul || 1); player.onGround = false;
}
function resetPlayer() {
  player.x = START.x; player.z = START.z; player.yaw = START.yaw; player.pitch = START.pitch; player.vx = player.vz = 0;
  player.y = 0; player.vy = 0; player.onGround = true; yVis = 0; seated = false; sitBlend = 0;
  MOVE.blocking = false; MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.guardBreak = 0;
  tpResetCam();
  retroCamReset();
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

/* ---------- unified focus registry: ONE scored target resolution drives BOTH the prompt and E/use ----------
   Every interactable registers { id, owner, pos(), reach, dot, can(), prompt(), use() }. pos() returns [x,y,z] or
   an array of sample points (large objects like the bed provide several; the best aim dot wins). The highest score
   (aim dot first, distance tiebreak) is the single focused target; its prompt is shown and its use() is executed,
   so pressing E can never trigger a different / behind interaction than the one named on screen. */
const INTERACT_TARGETS = [];
const FOCUS = { def: null, id: '', owner: '', prompt: '', x: 0, y: 0, z: 0, dot: 0, dist: 0 };
function registerInteractTarget(def) {
  if (!def || !def.id) return null;
  const i = INTERACT_TARGETS.findIndex(t => t && t.id === def.id);
  if (i >= 0) INTERACT_TARGETS[i] = def; else INTERACT_TARGETS.push(def);
  return def;
}
function removeInteractTarget(id) {
  const i = INTERACT_TARGETS.findIndex(t => t && t.id === id);
  if (i >= 0) INTERACT_TARGETS.splice(i, 1);
}
function focusBlocked() {
  if (!playing || seated) return true;
  try {
    if (document.body.classList.contains('modal-open')) return true;
    if (document.body.classList.contains('letter-open')) return true;
    if (window.__cutscene && window.__cutscene.active) return true;
    const bs = window.__bedSleep;
    if (bs && typeof bs.state === 'function') {
      const st = bs.state();
      if (st.busy || st.lyingBody || st.mode === 'normal' || st.mode === 'lying' || st.mode === 'disc' || st.mode === 'void') return true;
    }
    const CS = window.__casino && window.__casino.CS;
    if (CS && (CS.modal || CS.stationMode)) return true;
    if (typeof propCarrying === 'function' && propCarrying()) return true;
    if (typeof lounge !== 'undefined' && lounge && lounge.on) return true;
  } catch (e) { }
  return false;
}
function refreshFocus() {
  let bestDef = null, bestPrompt = '', bestScore = -1e9, bDot = 0, bDist = 0, bx = 0, by = 0, bz = 0;
  if (!focusBlocked()) {
    for (let i = 0; i < INTERACT_TARGETS.length; i++) {
      const def = INTERACT_TARGETS[i];
      if (!def) continue;
      try {
        if (typeof def.enabled === 'function' && !def.enabled()) continue;
        const raw = (typeof def.pos === 'function') ? def.pos() : def.pos;
        if (!raw) continue;
        const pts = Array.isArray(raw[0]) ? raw : [raw];
        const reach = (def.reach == null) ? 1.5 : def.reach;
        const minDot = (def.dot == null) ? 0.72 : def.dot;
        let maxDot = -2, ptX = 0, ptY = 0, ptZ = 0, ptDist = 0;
        for (let k = 0; k < pts.length; k++) {
          const pt = pts[k]; if (!pt) continue;
          const dx = pt[0] - player.x, dz = pt[2] - player.z, hd = Math.hypot(dx, dz);
          if (reach >= 0 && hd > reach) continue;
          const dot = aimDotTo(pt[0], pt[1], pt[2]);
          if (dot < minDot) continue;
          if (dot > maxDot) { maxDot = dot; ptX = pt[0]; ptY = pt[1]; ptZ = pt[2]; ptDist = hd; }
        }
        if (maxDot < -1.5) continue;
        if (typeof def.can === 'function' && !def.can()) continue;
        const prompt = (typeof def.prompt === 'function') ? def.prompt() : (def.prompt || '');
        if (!prompt) continue;
        const sc = (typeof def.score === 'function' ? def.score(maxDot, ptDist) : maxDot * 10 - Math.min(ptDist, 4) * 0.35) + (def.priority || 0);
        if (sc > bestScore) { bestScore = sc; bestDef = def; bestPrompt = prompt; bDot = maxDot; bDist = ptDist; bx = ptX; by = ptY; bz = ptZ; }
      } catch (e) { }
    }
    // letter (part_45 owns its own tight aim gate): only considered when no geometric target is focused
    if (!bestDef && typeof window.letterPrompt === 'function' && !document.body.classList.contains('letter-open')) {
      try {
        const lp = window.letterPrompt();
        if (lp) {
          bestDef = { id: 'letter', owner: 'letter', prompt: () => lp, use: () => (typeof window.letterUse === 'function' ? window.letterUse() : false) };
          bestPrompt = lp; bDot = 0.8; bDist = 1; bestScore = 1;
        }
      } catch (e) { }
    }
  }
  FOCUS.def = bestDef; FOCUS.id = bestDef ? bestDef.id : ''; FOCUS.owner = bestDef ? (bestDef.owner || '') : '';
  FOCUS.prompt = bestPrompt; FOCUS.x = bx; FOCUS.y = by; FOCUS.z = bz; FOCUS.dot = bDot; FOCUS.dist = bDist;
  return FOCUS;
}
function useFocusedTarget() {
  refreshFocus();
  if (!FOCUS.def) return false;
  if (typeof FOCUS.def.use !== 'function') return true;      // prompt-only hint target (e.g. punch prompt): consume E
  try {
    const r = FOCUS.def.use();
    return r !== false;
  } catch (e) { return false; }
}
window.__interact = {
  add: registerInteractTarget,
  remove: removeInteractTarget,
  refresh: refreshFocus,
  focus: () => FOCUS,
  id: () => FOCUS.id,
  owner: () => FOCUS.owner,
  prompt: () => FOCUS.prompt,
  targets: INTERACT_TARGETS
};

/* core adapters for early parts (doors, spare room game, chair) + part_07/10 globals (boombox, Jazzy) */
(function registerCoreInteractTargets() {
  const mob = (desk, tap) => (IS_MOBILE ? tap : desk);
  try {
    if (typeof CHAIR !== 'undefined') registerInteractTarget({
      id: 'chair', owner: 'core',
      pos: () => [[CHAIR.x, CHAIR.seatY + 0.38, CHAIR.z]],
      reach: 1.05, dot: 0.72,
      can: () => !seated && !propCarrying() && player.onGround && player.y < 0.3,
      prompt: () => mob('E — sit in the chair', 'TAP USE — SIT IN THE CHAIR'),
      use: () => { if (!canSit()) return false; sitDown(); return true; }
    });
  } catch (e) { }
  try {
    if (typeof DOOR !== 'undefined') registerInteractTarget({
      id: 'living_door', owner: 'core',
      pos: () => [[DOOR.cx, 1.15, DOOR.cz]],
      reach: 1.35, dot: 0.66,
      can: () => !seated && !propCarrying(),
      prompt: () => (typeof doorPrompt === 'function' ? doorPrompt() : ''),
      use: () => (typeof interactDoor === 'function' ? interactDoor() : false)
    });
  } catch (e) { }
  try {
    if (typeof BATH_DOOR !== 'undefined') {
      registerInteractTarget({
        id: 'bath_enter', owner: 'core',
        pos: () => [[BATH_DOOR.bed.cx, 1.2, BATH_DOOR.bed.cz]],
        reach: 1.05 * WORLD_SCALE + 0.05, dot: 0.66,
        can: () => !seated && !propCarrying(),
        prompt: () => (typeof bathPrompt === 'function' ? bathPrompt() : ''),
        use: () => (typeof interactBathroom === 'function' ? interactBathroom() : false)
      });
      registerInteractTarget({
        id: 'bath_exit', owner: 'core',
        pos: () => [[BATH_DOOR.bath.cx, 1.2, BATH_DOOR.bath.cz]],
        reach: 1.15, dot: 0.60,
        can: () => !seated && !propCarrying(),
        prompt: () => (typeof bathPrompt === 'function' ? bathPrompt() : ''),
        use: () => (typeof interactBathroom === 'function' ? interactBathroom() : false)
      });
    }
  } catch (e) { }
  try {
    if (typeof SPARE_DOOR !== 'undefined') registerInteractTarget({
      id: 'spare_door', owner: 'core',
      pos: () => [[SPARE_DOOR.cx, 1.22, SPARE_DOOR.cz]],
      reach: 1.5, dot: 0.55,
      can: () => !seated && !propCarrying(),
      prompt: () => (typeof spareDoorPrompt === 'function' ? spareDoorPrompt() : ''),
      use: () => (typeof interactSpareDoor === 'function' ? interactSpareDoor() : false)
    });
  } catch (e) { }
  try {
    if (typeof SG !== 'undefined' && SG.ps4World) {
      registerInteractTarget({
        id: 'spare_ps4', owner: 'core',
        pos: () => [[SG.ps4World.x, SG.ps4World.y, SG.ps4World.z]],
        reach: 1.55, dot: 0.72,
        can: () => !seated && !propCarrying() && !SG.busy,
        prompt: () => (typeof spareGamePrompt === 'function' ? spareGamePrompt() : ''),
        use: () => (typeof interactSpareGame === 'function' ? interactSpareGame() : false)
      });
      if (SG.monitorWorld) registerInteractTarget({
        id: 'spare_monitor', owner: 'core',
        pos: () => [[SG.monitorWorld.x, SG.monitorWorld.y, SG.monitorWorld.z]],
        reach: 1.75, dot: 0.55,
        can: () => !seated && !propCarrying() && !SG.busy && SG.ps4On,
        prompt: () => { if (!(typeof window.__spareGame === 'object' && window.__spareGame && window.__spareGame.nearMonitor && window.__spareGame.nearMonitor())) return ''; return IS_MOBILE ? 'PUNCH THE MONITOR' : 'PUNCH the monitor'; },
        use: null
      });
    }
  } catch (e) { }
  try {
    if (typeof BOOMBOX !== 'undefined' && BOOMBOX && BOOMBOX.group) {
      const _bv = new THREE.Vector3();
      registerInteractTarget({
        id: 'boombox', owner: 'extras',
        pos: () => { try { BOOMBOX.group.getWorldPosition(_bv); return [[_bv.x, _bv.y + 0.18, _bv.z]]; } catch (e) { return null; } },
        reach: 1.75, dot: 0.72,
        can: () => !seated && !propCarrying() && !(typeof window.__casino === 'object' && window.__casino && window.__casino.CS && (window.__casino.CS.inCasino || window.__casino.CS.inMine)),
        prompt: () => (typeof nearBoombox === 'function' && nearBoombox() && typeof boomboxPrompt === 'function' ? boomboxPrompt() : ''),
        use: () => (typeof interactBoombox === 'function' ? interactBoombox() : false)
      });
    }
  } catch (e) { }
  try {
    registerInteractTarget({
      id: 'dog', owner: 'extras',
      pos: () => { try { const sc = (typeof DOG !== 'undefined' && DOG && DOG.g && DOG.g.scale) ? DOG.g.scale.x : 1; return (typeof DOG !== 'undefined' && typeof DOG_PET !== 'undefined') ? [[DOG.x, DOG_PET.aimY * (sc > 1.2 ? 1.42 : 1), DOG.z]] : null; } catch (e) { return null; } },
      reach: 3.1, dot: 0.58,
      can: () => typeof DOG !== 'undefined' && !seated && !propCarrying() && typeof dogNearPlayer === 'function' && dogNearPlayer(),
      prompt: () => (typeof dogPrompt === 'function' ? dogPrompt() : ''),
      use: () => (typeof interactDog === 'function' ? interactDog() : false)
    });
  } catch (e) { }
})();

/* unified context action: shared by keyboard E and the mobile USE button */
function doUse() {
  // letter modal close works regardless of focus; otherwise the focused letter is executed below
  if (typeof window.letterUse === 'function' && document.body.classList.contains('letter-open')) return window.letterUse();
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
  // exactly the focused target (same resolution that produced the on-screen prompt)
  if (useFocusedTarget()) return true;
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
const FPSG = { ema: 1 / 60, slowT: 0, fastT: 0, coolT: 0, step: 0, basePR: 1, shadowLow: false, auto: true, warm: 0, steps: [1, 1, 1, 1], postLevel: -1, transGrace: 0, _transSig: 0 };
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
    // On stepped-down quality also shed expensive post features (SSAO -> MSAA -> bloom/god) instead of only lowering DPR
    try {
      if (typeof applyPostPlan === 'function' && typeof POST !== 'undefined' && POST && POST.on && typeof QLEVEL !== 'undefined') {
        const eff = FPSG.step > 0 ? Math.max(3, QLEVEL.level - Math.min(3, FPSG.step)) : QLEVEL.level;
        if (FPSG.postLevel !== eff) { FPSG.postLevel = eff; applyPostPlan(eff, true); }
      }
    } catch (ePost) { }
    const pr = Math.min(FPSG.basePR || 1, FPSG.steps[FPSG.step] || FPSG.basePR || 1);
    if (renderer && renderer.setPixelRatio) renderer.setPixelRatio(pr);
    if (renderer && renderer.setSize) renderer.setSize(innerWidth, innerHeight, false);
    // resize the post chain to the DRAWING BUFFER (not CSS px): __post.resize() calls sizePost() -> getDrawingBufferSize()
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
  if (FPSG.warm < 2.5) { FPSG.warm += rawDt; FPSG.slowT = 0; return; } // ~2.5s post-load grace: shaders compile / first frames hitch
  // stage-transition grace (~1.5s): poll body-class flags cheaply; a newly-appearing flag restarts the grace
  // so cutscene/arena entry hitches never trigger a quality step-down right at the transition.
  try {
    const cl = document.body && document.body.classList;
    let sig = 0;
    if (cl) {
      if (cl.contains('theone-active')) sig |= 1;
      if (cl.contains('glad-active')) sig |= 2;
      if (cl.contains('d4-active')) sig |= 4;
      if (cl.contains('cas-mine-on')) sig |= 8;
    }
    if (typeof window !== 'undefined' && window.__cutscene && window.__cutscene.active) sig |= 16;
    if (sig !== FPSG._transSig) { if (sig !== 0) FPSG.transGrace = 1.5; FPSG._transSig = sig; }
  } catch (e) { }
  if (FPSG.transGrace > 0) { FPSG.transGrace -= rawDt; FPSG.slowT = 0; return; }
  FPSG.ema += (rawDt - FPSG.ema) * 0.06;
  if (FPSG.coolT > 0) { FPSG.coolT -= rawDt; return; }
  if (!FPSG.auto) return;
  if (FPSG.ema > 0.024) FPSG.slowT += rawDt;           // sustained under ~42 fps
  else FPSG.slowT = Math.max(0, FPSG.slowT - rawDt * 1.5);
  // step down only (no automatic up-scaling -> avoids the periodic down/up resolution stutter loop)
  if (FPSG.slowT > 1.0 && FPSG.step < FPSG.steps.length - 1) {
    FPSG.step++; FPSG.slowT = 0; FPSG.coolT = 1.8; FPSG.fastT = 0; fpsGuardApply();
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
  // tab switch / hidden tab drops pointer lock but must NOT pause: keep playing state so background
  // audio (main song, radio, boss loops) keeps running seamlessly. Genuine unlock while visible still pauses.
  else if (document.hidden || document.visibilityState === 'hidden') { /* hidden: keep playing for audio continuity */ }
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
    // auto-sprint when the stick is pushed to the rim (hysteresis prevents flicker around the threshold)
    const jl = Math.hypot(TOUCH.joyX, TOUCH.joyY);
    const wasSprint = TOUCH.sprint;
    if (jl >= TOUCH_SPRINT_ON) TOUCH.sprint = true;
    else if (jl <= TOUCH_SPRINT_OFF) TOUCH.sprint = false;
    if (TOUCH.sprint !== wasSprint) {
      if (knob) knob.classList.toggle('sprint', TOUCH.sprint);
      if (TOUCH.sprint && typeof haptic === 'function') { try { haptic('tap'); } catch (err) { } }
    }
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
    TOUCH.joyId = null; TOUCH.joyActive = false; TOUCH.joyX = 0; TOUCH.joyY = 0; TOUCH.sprint = false;
    if (knob) knob.classList.remove('sprint');
    setJoyKnob(0, 0);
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
  if (typeof window.__uiTyping === 'function' && window.__uiTyping(e)) return;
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
  on = !!on;
  for (let i = 0; i < redSet.length; i++) redSet[i].visible = on;
  // NEVER toggle a light's .visible at runtime: that changes NUM_POINT_LIGHTS / NUM_SPOT_LIGHTS, and three.js then has to
  // recompile every lit shader material in the scene (a multi-hundred-ms freeze on F / wall-switch). The lights stay in
  // the scene graph and their intensity is driven to 0 in frame() instead.
  for (let i = 0; i < redLights.length; i++) {
    if (!redLights[i].visible) redLights[i].visible = true;
    if (!on) redLights[i].intensity = 0;
  }
}
function setLamp(on) {
  on = !!on;
  lamp.visible = on; lampMat.color.set(on ? 0xe8c6b6 : 0x2a2626);
  if (lampLight && !lampLight.visible) lampLight.visible = true;
  if (typeof lampSpot !== 'undefined' && lampSpot && !lampSpot.visible) lampSpot.visible = true;
  if (!on) {
    if (lampLight) lampLight.intensity = 0;
    if (typeof lampSpot !== 'undefined' && lampSpot) lampSpot.intensity = 0;
  }
}
window.__red = setRed; window.__lamp = setLamp;
// room switches start OFF at boot (physically + visually)
setRed(false); setLamp(false);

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
  const traction = MOVE.rollT > 0 ? 32 : (player.onGround ? 12 : 3.2);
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
  try { const ats = window.__adminTimeScale; if (ats && ats > 0 && ats !== 1) dt *= ats; } catch (e) { }
  totalT += dt;

  // --- input & horizontal movement ---
  let mf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let ms = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let joyMag = 1;
  if (TOUCH.joyActive) {
    const jl = Math.hypot(TOUCH.joyX, TOUCH.joyY);
    if (jl > 0.12) {
      mf = TOUCH.joyY; ms = TOUCH.joyX; joyMag = Math.min(1, jl);
      if (jl >= TOUCH_SPRINT_ON) TOUCH.sprint = true;
      else if (jl <= TOUCH_SPRINT_OFF) TOUCH.sprint = false;
    } else { mf = 0; ms = 0; joyMag = 0; TOUCH.sprint = false; }
  } else TOUCH.sprint = false;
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
  // desktop Shift + mobile full-deflection auto-sprint (TOUCH.run is intentionally unused; the RUN button is gone)
  const sprintHeld = !!(keys.ShiftLeft || keys.ShiftRight || (TOUCH.joyActive && TOUCH.sprint));
  const sp = (sprintHeld ? player.sprint : player.speed) * (1 - 0.55 * crouchAmt) * (player.onGround ? 1 : 0.94) * (blocking ? 0.55 : 1) * joyMag * (typeof speedMul === 'function' ? speedMul() : 1) * (window.__adminSpeedMul || 1);
  const len = Math.hypot(mf, ms) || 1;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  let tvx = (fx * mf + rx * ms) / len * sp * (playing ? 1 : 0), tvz = (fz * mf + rz * ms) / len * sp * (playing ? 1 : 0);
  if (MOVE.rollT > 0) {
    const rs = rollSpeedAt(rollProgress());
    let rvx = MOVE.rollDirX * rs, rvz = MOVE.rollDirZ * rs;
    // stop pushing into walls/furniture: the roll clamps at the obstacle but keeps its tumble/i-frames
    if (rvx !== 0 && hits(player.x + (rvx > 0 ? 0.07 : -0.07), player.z)) rvx = 0;
    if (rvz !== 0 && hits(player.x, player.z + (rvz > 0 ? 0.07 : -0.07))) rvz = 0;
    tvx = rvx; tvz = rvz;
  }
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
  // --- retro camera feel: turn/strafe/bob signals + smooth movement-driven FOV kick (no allocations) ---
  {
    let ryaw = player.yaw - RETRO_CAM.prevYaw;
    while (ryaw > Math.PI) ryaw -= Math.PI * 2; while (ryaw < -Math.PI) ryaw += Math.PI * 2;
    RETRO_CAM.prevYaw = player.yaw;
    const turnT = dt > 0.0001 ? clamp(ryaw / dt * 0.50, -1, 1) : 0;
    RETRO_CAM.turn += (turnT - RETRO_CAM.turn) * (1 - Math.exp(-dt * 7));
    const fwdSpd = fx * player.vx + fz * player.vz;
    const latSpd = rx * player.vx + rz * player.vz;
    const fwdFrac = fwdSpd / Math.max(0.1, player.speed);
    RETRO_CAM.move += (clamp(moving / Math.max(0.1, player.sprint), 0, 1) - RETRO_CAM.move) * (1 - Math.exp(-dt * 6));
    RETRO_CAM.fwd = fwdFrac;
    RETRO_CAM.strafe += (clamp(latSpd / Math.max(0.1, player.speed), -1.2, 1.2) - RETRO_CAM.strafe) * (1 - Math.exp(-dt * 8));
    RETRO_CAM.bob = Math.sin(player.bob); RETRO_CAM.bobAmp = bobAmp; RETRO_CAM.crouch = crouchAmt;
    const deadNow = !!(FIGHT && (FIGHT.dead || FIGHT.downed));
    const sprintingFwd = (playing && player.onGround && !seated && !deadNow && fwdFrac > 0.25 && sprintHeld) ? 1 : 0;
    RETRO_CAM.sprint += (sprintingFwd - RETRO_CAM.sprint) * (1 - Math.exp(-dt * 5));
    let fovT = 0;
    if (playing && !deadNow) {
      // walk ~+2 deg, sprint ~+5.3 deg forward, crouch/block/PC-focus narrow slightly; cfg fovKick scales the kick
      if (!seated) {
        fovT = Math.max(0, fwdFrac) * 2.0 + RETRO_CAM.sprint * Math.max(0, fwdFrac - 0.85) * 2.6;
        fovT *= (1 - 0.55 * crouchAmt);
        fovT -= crouchAmt * 2.2 + (blocking ? 1.2 : 0);
      }
      if (typeof PC16 !== 'undefined' && PC16 && PC16.focus) fovT -= 3.0;   // aiming at the desk PC narrows the view
    }
    fovT *= retroFovCfg();
    RETRO_CAM.kick += (fovT - RETRO_CAM.kick) * (1 - Math.exp(-dt * (fovT > RETRO_CAM.kick ? 5.0 : 6.5)));
    if (Math.abs(RETRO_CAM.kick) < 0.002 && fovT === 0) RETRO_CAM.kick = 0;
  }
  applyPose();

  // --- prompts + crosshair target state (single focused target drives both cue and E) ---
  let wantPrompt = '';
  if (playing) {
    if (typeof lounge !== 'undefined' && lounge && lounge.on) {
      wantPrompt = IS_MOBILE ? 'TAP STAND — STAND UP' : 'E — stand up';
    } else if (typeof window.__carryK === 'number' && window.__carryK > 0.5) {
      wantPrompt = IS_MOBILE ? 'TAP USE — DROP' : 'E — drop · G / CLICK — throw';
    } else if (window.__casino && window.__casino.CS && window.__casino.CS.stationMode) {
      wantPrompt = IS_MOBILE ? 'TAP ✕ TO STEP AWAY' : 'E / ESC — STEP AWAY';
    } else if (seated) {
      wantPrompt = IS_MOBILE ? 'TAP USE — USE THE PC' : 'E — use the PC';
    } else {
      const f = refreshFocus();
      if (f.def) wantPrompt = f.prompt;
    }
  } else refreshFocus();
  if (wantPrompt !== promptText) {
    promptText = wantPrompt; const el = $('#prompt');
    el.innerHTML = window.__promptHTML ? window.__promptHTML(wantPrompt) : wantPrompt; el.classList.toggle('show', !!wantPrompt);
  }
  // crosshair highlight: CSS reacts to body.look-target (never write inline transforms on #crosshair)
  const lookTarget = playing && !seated && !focusBlocked() && !!FOCUS.def;
  if (lookTarget !== lookTargetOn) { lookTargetOn = lookTarget; document.body.classList.toggle('look-target', lookTarget); }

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
  if (lampOn) { lampLight.intensity = 0.11 + 0.006 * Math.sin(totalT * 31); if (typeof lampSpot !== 'undefined' && lampSpot) lampSpot.intensity = LAMP_SPOT_BASE + 0.015 * Math.sin(totalT * 31); }
  else { lampLight.intensity = 0; if (typeof lampSpot !== 'undefined' && lampSpot) lampSpot.intensity = 0; }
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
  setPose(x, z, yaw, pitch) { player.x = x; player.z = z; player.yaw = yaw; player.pitch = pitch; player.vx = player.vz = 0; player.y = 0; player.vy = 0; player.onGround = true; yVis = 0; seated = false; sitBlend = 0; tpResetCam(); retroCamReset(); applyPose(); },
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
