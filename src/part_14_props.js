/* ================= DYNAMIC PROPS: FIXED-STEP PHYSICS · GRAB/CARRY/THROW · TOPPLE · THROWN HITS · MP SYNC =================
   Loose props (bottles, cans, cups, plates, box, dumbbell) live in SCALED world coordinates and run through a
   clamped fixed-timestep accumulator (FIXED_DT = 1/120, FIXED_MAX_STEPS = 8, same pattern as part_03's movement
   loop) so physics is frame-rate independent. Each prop has velocity, yaw spin, tilt spring + topple state,
   ground/surface contact via supportAt, friction/restitution, sleeping, prop-prop and prop-wall (slider)
   collisions, player/remote-avatar push knockback. The pedestal fan FAN is toppleable by running into it,
   carrying a prop into it, throwing props at it, and combat strikes. Grab/carry/throw: E / G / click on desktop,
   window.__props.tryUse() for the mobile USE button. MP protocol stays compatible: {t:'prop'|'propGrab'|
   'propThrow'|'propTopple'} (prop rows append yaw/toppled/ay; propThrow carries spin/tilt state). */
(function initDynamicProps() {
  const K = WORLD_SCALE;
  const HALF_PI = Math.PI / 2;
  const GRAB_REACH = 1.35;
  const GRAV_P = 14.5;
  const PROPS = [];
  const CARRY = { id: -1, dropCd: 0 };
  const TMP = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0 };
  const REMOTE_TGT = new Map();       // prop id -> [x,y,z,rx,rz,yaw,toppled,ay] rows from peers
  let lastGrabPrompt = '';
  let propAcc = 0, lastPropSteps = 0, syncT = 0, prevRoundSt = '', prevSeq = -1;

  /* ---------- per-kind physical profile (mesh heights in local/unscaled room units) ---------- */
  const KIND = {
    bottle: { h: 0.26, rad: 0.036, lift: 0.036, rest: 0.26, mu: 3.4, rollMu: 0.55, round: true, canTopple: true, mass: 0.85 },
    can: { h: 0.13, rad: 0.036, lift: 0.036, rest: 0.30, mu: 3.0, rollMu: 0.50, round: true, canTopple: true, mass: 0.55 },
    cup: { h: 0.11, rad: 0.048, lift: 0.044, rest: 0.16, mu: 3.6, rollMu: 0.75, round: true, canTopple: true, mass: 0.5 },
    plate: { h: 0.028, rad: 0.105, lift: 0.0, rest: 0.12, mu: 4.5, rollMu: 4.5, round: false, canTopple: false, mass: 0.6 },
    box: { h: 0.14, rad: 0.08, lift: 0.08, rest: 0.05, mu: 4.2, rollMu: 4.2, round: false, canTopple: true, mass: 1.5 },
    dumbbell: { h: 0.17, rad: 0.06, lift: 0.06, rest: 0.03, mu: 5.5, rollMu: 5.5, round: false, canTopple: true, mass: 3.2 }
  };

  function addProp(id, kind, lx, ly, lz, opts = {}) {
    const g = new THREE.Group();
    g.scale.setScalar(K);
    const cfg = KIND[kind] || KIND.bottle;
    const r = (opts.rad || 0.085) * (opts.big ? 1.25 : 1);
    if (kind === 'bottle') {
      const bm = mat({ color: 0xdfe9ee, roughness: 0.15, transparent: true, opacity: 0.66 });
      cyl(0.036, 0.038, 0.18, bm, 0, 0.09, 0, { parent: g });
      cyl(0.017, 0.032, 0.04, bm, 0, 0.2, 0, { parent: g });
      cyl(0.018, 0.018, 0.03, mat({ color: 0xd5281e, roughness: 0.45 }), 0, 0.235, 0, { parent: g });
    } else if (kind === 'can') {
      cyl(0.036, 0.036, 0.12, mat({ color: opts.color || 0xc0392b, roughness: 0.35, metalness: 0.5 }), 0, 0.06, 0, { parent: g });
      cyl(0.031, 0.031, 0.008, mat({ color: 0xc9ccd2, roughness: 0.25, metalness: 0.85 }), 0, 0.124, 0, { parent: g });
    } else if (kind === 'cup') {
      cyl(0.048, 0.034, 0.11, mat({ color: opts.color || 0xf2efe8, roughness: 0.5 }), 0, 0.055, 0, { parent: g });
    } else if (kind === 'plate') {
      cyl(0.115, 0.1, 0.014, mat({ color: 0xf2efe8, roughness: 0.7 }), 0, 0.01, 0, { parent: g });
    } else if (kind === 'box') {
      rbox(0.2, 0.14, 0.16, 0.02, mat({ color: opts.color || 0xb89a6a, roughness: 0.9 }), 0, 0.07, 0, { parent: g });
    } else if (kind === 'dumbbell') {
      cyl(0.016, 0.016, 0.3, mat({ color: 0xcfd4de, roughness: 0.2, metalness: 0.94 }), 0, 0.085, 0, { rz: Math.PI / 2, parent: g });
      for (const sx of [-0.14, 0.14]) cyl(0.06, 0.06, 0.05, mat({ color: 0x17181c, roughness: 0.6 }), sx, 0.085, 0, { rz: Math.PI / 2, parent: g });
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    scene.add(g);
    const p = {
      id, kind, g, cfg, big: !!opts.big, rad: r, rad2: r,
      x: lx * K, y: ly * K, z: lz * K, vx: 0, vy: 0, vz: 0,
      yaw: 0, ay: 0, rx: 0, rz: 0, rvx: 0, rvz: 0,
      toppled: false, tdx: 0, tdz: 1, tx: 0, tz: 0,
      held: false, heldBy: '', owner: '', thrower: '', rest: true, needFinal: false, hitCd: 0, age: 0,
      onGround: true, ix: lx * K, iy: ly * K, iz: lz * K,
      h: cfg.h * K, hy: cfg.h * K * 0.5, lift: cfg.lift * K, mass: cfg.mass * (opts.big ? 1.35 : 1), floor: !!opts.floor
    };
    g.position.set(p.x, p.y, p.z);
    PROPS.push(p);
    return p;
  }

  /* ---------- prop layout (unscaled local room coords; y is height above the support surface) ---------- */
  // bedroom
  addProp(0, 'bottle', -0.42, 0.0, -1.03, { rad: 0.075 });
  addProp(1, 'bottle', 0.15, 0.0, 0.10, { rad: 0.075 });
  addProp(2, 'can', 0.52, 0.0, 0.72, { rad: 0.07 });
  addProp(3, 'cup', -1.08, 0.0, 0.24, { rad: 0.07 });
  addProp(4, 'plate', 0.78, 0.0, 0.76, { rad: 0.1, big: true });
  addProp(5, 'box', -0.62, 0.0, 1.32, { rad: 0.11, big: true });
  addProp(6, 'dumbbell', 0.02, 0.0, -0.82, { rad: 0.12, big: true });
  addProp(7, 'can', -0.55, 0.0, -0.52, { color: 0x2a6fb0, rad: 0.07 });
  // living / dining / kitchen
  addProp(8, 'cup', 0.42, 0.78, 4.42, { rad: 0.07, color: 0x35406b });
  addProp(9, 'can', 0.92, 0.78, 4.62, { rad: 0.07, color: 0xd9a441 });
  addProp(10, 'plate', 1.16, 0.78, 4.36, { rad: 0.1, big: true });
  addProp(11, 'box', 2.46, 0.0, 6.05, { rad: 0.11, big: true, color: 0x9a6a3f });
  addProp(12, 'bottle', 0.62, 0.0, 5.72, { rad: 0.075 });
  addProp(13, 'can', -0.86, 0.0, 4.42, { rad: 0.07, color: 0x2f8f4a });
  addProp(14, 'cup', -2.02, 0.0, 4.52, { rad: 0.07, color: 0xe0c040 });
  // hall doormat area
  addProp(15, 'can', 5.0, 0.0, 3.1, { rad: 0.07, color: 0xc0504d });

  /* ---------- pedestal fan: toppleable ---------- */
  const FAN = { g: null, x: -0.84 * K, z: -1.24 * K, rad: 0.5 * K, ang: 0, av: 0, dx: 0, dz: 1, toppled: false, col: null, cd: 0, rvx: 0, rvz: 0 };
  try {
    if (typeof fanBlades !== 'undefined' && fanBlades && fanBlades.parent && fanBlades.parent.parent) FAN.g = fanBlades.parent.parent;
  } catch (e) { }
  FAN.col = (colliders || []).find(c => !c.off && Math.abs(c.top - 1.30 * K) < 0.05 && c.x1 > -1.2 * K && c.x2 < -0.5 * K && c.z1 > -1.6 * K && c.z2 < -0.9 * K) || null;
  if (FAN.g) { FAN.g.userData.baseRx = FAN.g.rotation.x; FAN.g.userData.baseRz = FAN.g.rotation.z; }

  function fanTopple(dx, dz, silent) {
    if (FAN.toppled) return;
    const L = Math.hypot(dx, dz) || 1;
    FAN.dx = dx / L; FAN.dz = dz / L; FAN.toppled = true; FAN.av = 2.6;
    if (FAN.col) FAN.col.off = true;
    if (!silent) {
      if (typeof sfx === 'function') sfx('impact', 0.55);
      if (typeof showToast === 'function') showToast('FAN TOPPLED!', false);
      propNetSend({ t: 'propTopple', id: 'fan', dx: FAN.dx, dz: FAN.dz });
    }
  }
  function fanReset() {
    FAN.toppled = false; FAN.ang = 0; FAN.av = 0; FAN.dx = 0; FAN.dz = 1;
    if (FAN.col) FAN.col.off = false;
    if (FAN.g) { FAN.g.rotation.x = FAN.g.userData.baseRx || 0; FAN.g.rotation.z = FAN.g.userData.baseRz || 0; }
  }

  /* ---------- network (protocol compatible; rows append yaw/toppled/ay) ---------- */
  function myTag() { return (MP && MP.myId) ? MP.myId : 'me'; }
  function propNetSend(msg) {
    if (typeof mpNetActive !== 'function' || !mpNetActive()) return;
    if (MP.isHost) { if (typeof mpRelay === 'function') mpRelay(msg, null); }
    else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  }
  function applyPropMsg(d) {
    if (!d || !d.t) return false;
    const me = myTag();
    if (d.t === 'prop') {
      if (Array.isArray(d.u) && (!d.i || d.i !== me)) {
        for (let k = 0; k < d.u.length; k++) {
          const row = d.u[k]; if (!row) continue;
          const id = row[0];
          if (typeof id === 'number') {
            const p = PROPS[id];
            if (p && !p.held && !(p.heldBy && p.heldBy === me)) {
              p.owner = d.i || ''; p.rest = false; REMOTE_TGT.set(id, row);
            }
          }
        }
      }
      return true;
    }
    if (d.t === 'propThrow') {
      const p = PROPS[d.id | 0]; if (!p) return true;
      if (d.by && d.by === me) return true;
      REMOTE_TGT.delete(p.id);
      p.held = false; p.heldBy = ''; p.rest = false; p.owner = d.by || ''; p.thrower = d.by || '';
      p.x = +d.x || 0; p.y = +d.y || 0; p.z = +d.z || 0;
      p.vx = +d.vx || 0; p.vy = +d.vy || 0; p.vz = +d.vz || 0;
      p.yaw = +d.yaw || 0; p.ay = +d.ay || 0;
      p.rx = +d.rx || 0; p.rz = +d.rz || 0; p.rvx = +d.rvx || 0; p.rvz = +d.rvz || 0;
      p.toppled = !!d.tp;
      p.tdx = d.tdx === undefined ? 0 : +d.tdx; p.tdz = d.tdz === undefined ? 1 : +d.tdz;
      if (p.toppled) {
        if (d.tx !== undefined) p.tx = +d.tx || 0;
        else p.tx = p.cfg.canTopple ? HALF_PI * p.tdz : 0;
        if (d.tz !== undefined) p.tz = +d.tz || 0;
        else p.tz = p.cfg.canTopple ? -HALF_PI * p.tdx : 0;
      } else { p.tx = 0; p.tz = 0; }
      p.hitCd = 0.15; p.age = 0.12; p.needFinal = true; p.onGround = false;
      p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
      return true;
    }
    if (d.t === 'propGrab') {
      const p = PROPS[d.id | 0]; if (!p) return true;
      if (d.by && d.by === me) return true;
      if (d.by) {
        p.held = false; p.heldBy = d.by; p.rest = false; p.owner = d.by; p.vx = p.vy = p.vz = 0;
      } else {
        p.heldBy = ''; p.held = false; p.rest = false; p.owner = ''; p.thrower = '';
        p.vx = p.vy = p.vz = 0;
      }
      return true;
    }
    if (d.t === 'propTopple') { fanTopple(d.dx || 0, d.dz || 1, true); return true; }
    return false;
  }
  (function wrapExtra() {
    const prev = (typeof handleExtraMsg === 'function') ? handleExtraMsg : null;
    handleExtraMsg = function (d) { if (applyPropMsg(d)) return true; return prev ? prev(d) : false; };
  })();
  // also wrap mpLeave to drop carried state cleanly
  (function wrapLeave() {
    if (typeof mpLeave !== 'function') return;
    const prev = mpLeave;
    mpLeave = function (silent) {
      CARRY.id = -1; window.__carryK = 0; REMOTE_TGT.clear();
      for (let i = 0; i < PROPS.length; i++) { PROPS[i].held = false; PROPS[i].heldBy = ''; }
      return prev(silent);
    };
  })();

  /* ---------- helpers ---------- */
  function wake(p) { p.rest = false; p.needFinal = true; }
  function topple(p, dx, dz, spin) {
    const L = Math.hypot(dx, dz) || 1;
    const nx = dx / L, nz = dz / L;
    const was = p.toppled;
    p.tdx = nx; p.tdz = nz;
    if (p.cfg.canTopple) { p.toppled = true; p.tx = HALF_PI * nz; p.tz = -HALF_PI * nx; }
    else { p.toppled = false; p.tx = 0; p.tz = 0; }
    const s = (spin == null ? 8.5 : spin) * (was ? 0.3 : 1);
    p.rvx += nz * s; p.rvz += -nx * s;
    if (!was) p.ay += (Math.random() - 0.5) * 7;
    p.rest = false; p.needFinal = true;
  }
  function fanNearPlayer() {
    if (FAN.toppled) return false;
    return Math.hypot(FAN.x - player.x, FAN.z - player.z) < FAN.rad + 0.32 * K;
  }
  function nearestProp(maxDist, face) {
    let best = null, bd = maxDist * maxDist;
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.held || p.heldBy) continue;
      const dx = p.x - player.x, dz = p.z - player.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > bd) continue;
      if (Math.abs(p.y - player.y) > 1.9) continue;
      if (face && typeof lookingAt === 'function' && !lookingAt(p.x, p.y + p.hy, p.z, 0.4)) continue;
      bd = d2; best = p;
    }
    return best;
  }
  function propBlocked(x, z, y, rad) {
    if (!inWorld(x, z, rad * 0.55 + 0.03)) return true;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]; if (c.off) continue;
      if (c.top <= y + 0.06) continue;
      const cx = x < c.x1 ? c.x1 : x > c.x2 ? c.x2 : x;
      const cz = z < c.z1 ? c.z1 : z > c.z2 ? c.z2 : z;
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < rad * rad) return true;
    }
    return false;
  }
  function eyeForward(out) {
    const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
    out.fx = -Math.sin(player.yaw) * cp; out.fy = sp; out.fz = -Math.cos(player.yaw) * cp;
  }
  function settingsOpen() { return typeof window.__settings !== 'undefined' && window.__settings.state && window.__settings.state().open; }
  function canInteractProps() {
    if (!playing || seated || (typeof FIGHT !== 'undefined' && (FIGHT.dead || FIGHT.downed))) return false;
    if (typeof anyModalOpen === 'function' && anyModalOpen()) return false;
    if (window.__cutscene && window.__cutscene.active) return false;
    if (window.__screen && window.__screen.state && window.__screen.state().focus) return false;
    return true;
  }

  /* ---------- grab / carry / throw ---------- */
  function grab(p) {
    if (CARRY.id >= 0 || !p || p.held || p.heldBy) return false;
    CARRY.id = p.id; window.__carryK = 1;
    p.held = true; p.heldBy = myTag(); p.owner = myTag(); p.thrower = '';
    p.rest = false; p.needFinal = true;
    p.vx = p.vy = p.vz = 0; p.ay = 0; p.rvx = p.rvz = 0;
    p.toppled = false; p.tx = 0; p.tz = 0; p.rx = 0; p.rz = 0;
    p.hitCd = 0; p.age = 0;
    REMOTE_TGT.delete(p.id);
    if (typeof sfx === 'function') sfx('pickup', 0.85);
    propNetSend({ t: 'propGrab', id: p.id, by: p.heldBy });
    return true;
  }
  function releaseCarry(drop) {
    if (CARRY.id < 0) return null;
    const p = PROPS[CARRY.id]; CARRY.id = -1; window.__carryK = 0;
    if (!p) return null;
    p.held = false; p.heldBy = '';
    if (drop) {
      p.owner = myTag(); p.thrower = ''; p.rest = false; p.needFinal = true;
      p.toppled = false; p.tx = 0; p.tz = 0; p.rx = 0; p.rz = 0; p.rvx = p.rvz = 0; p.ay = 0;
      p.y = supportAt(p.x, p.z) + 0.03;
      p.vx = 0; p.vz = 0; p.vy = 0;
      p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(0, p.yaw, 0);
      propNetSend({ t: 'propGrab', id: p.id, by: '' });
      if (typeof sfx === 'function') sfx('step', 0.5);
    }
    return p;
  }
  function throwHeld() {
    if (CARRY.id < 0) return false;
    const p = PROPS[CARRY.id]; if (!p) return false;
    eyeForward(TMP);
    const fx = TMP.fx, fy = TMP.fy, fz = TMP.fz;
    releaseCarry(false);
    const me = myTag();
    const hs = Math.hypot(fx, fz) || 1;
    const nx = fx / hs, nz = fz / hs;
    p.owner = me; p.thrower = me; p.rest = false; p.needFinal = true; p.hitCd = 0; p.age = 0;
    p.vx = fx * 8.6 + player.vx * 0.4; p.vy = fy * 8.6 + 0.9; p.vz = fz * 8.6 + player.vz * 0.4;
    p.yaw = player.yaw + Math.PI; p.ay = (Math.random() - 0.5) * 16 + (p.cfg.round ? -9 : 0);
    p.toppled = !!p.cfg.canTopple;
    p.tdx = nx; p.tdz = nz;
    if (p.toppled) { p.tx = HALF_PI * nz; p.tz = -HALF_PI * nx; } else { p.tx = 0; p.tz = 0; }
    p.rvx = nz * 7 + (Math.random() - 0.5) * 9;
    p.rvz = -nx * 7 + (Math.random() - 0.5) * 9;
    p.onGround = false;
    p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
    if (typeof poseAct === 'function') poseAct('throw', 0.45);
    if (typeof sfx === 'function') sfx('swing_light', 0.7);
    propNetSend({
      t: 'propThrow', id: p.id, i: me, by: me,
      x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2),
      vx: +p.vx.toFixed(2), vy: +p.vy.toFixed(2), vz: +p.vz.toFixed(2),
      rx: +p.rx.toFixed(2), rz: +p.rz.toFixed(2), rvx: +p.rvx.toFixed(2), rvz: +p.rvz.toFixed(2),
      yaw: +p.yaw.toFixed(2), ay: +p.ay.toFixed(2), tp: p.toppled ? 1 : 0,
      tdx: +p.tdx.toFixed(2), tdz: +p.tdz.toFixed(2), tx: +p.tx.toFixed(2), tz: +p.tz.toFixed(2)
    });
    return true;
  }
  function tryUse() {
    if (!canInteractProps()) return false;
    if (CARRY.id >= 0) return throwHeld();
    const p = nearestProp(GRAB_REACH, true);
    return p ? grab(p) : false;
  }

  /* ---------- input: E grab/drop, G throw, click throw while carrying ---------- */
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'KeyE') {
      if (!canInteractProps() || settingsOpen()) return;
      if (CARRY.id >= 0) { if (releaseCarry(true)) { e.stopImmediatePropagation(); e.preventDefault(); } return; }
      if (CARRY.dropCd > 0) { return; }
      const p = nearestProp(GRAB_REACH, true);
      if (p && grab(p)) { e.stopImmediatePropagation(); e.preventDefault(); }
    } else if (e.code === 'KeyG' && CARRY.id >= 0 && canInteractProps()) {
      if (throwHeld()) { e.stopImmediatePropagation(); e.preventDefault(); }
    }
  }, true);
  addEventListener('mousedown', e => {
    if (CARRY.id >= 0 && canInteractProps() && e.target === renderer.domElement) {
      if (throwHeld()) { e.stopImmediatePropagation(); e.preventDefault(); }
    }
  }, true);

  /* ---------- collision response ---------- */
  function resolveColliders(p) {
    const rad = p.rad2;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]; if (c.off) continue;
      if (c.top <= p.y + 0.06) continue;
      const cx = p.x < c.x1 ? c.x1 : p.x > c.x2 ? c.x2 : p.x;
      const cz = p.z < c.z1 ? c.z1 : p.z > c.z2 ? c.z2 : p.z;
      const dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rad * rad) continue;
      let nx, nz, push;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; push = rad - d;
      } else {
        const dl = p.x - c.x1, dr = c.x2 - p.x, dn = p.z - c.z1, df = c.z2 - p.z;
        const mn = Math.min(dl, dr, dn, df);
        if (mn === dl) { nx = -1; nz = 0; push = dl + rad; }
        else if (mn === dr) { nx = 1; nz = 0; push = dr + rad; }
        else if (mn === dn) { nx = 0; nz = -1; push = dn + rad; }
        else { nx = 0; nz = 1; push = df + rad; }
      }
      p.x += nx * push; p.z += nz * push;
      const vn = p.vx * nx + p.vz * nz;
      if (vn < 0) {
        const e = 0.28;
        p.vx -= (1 + e) * vn * nx; p.vz -= (1 + e) * vn * nz;
        p.ay *= 0.8;
        if (-vn > 2.4 && p.onGround !== undefined) {
          if (typeof sfx === 'function') sfx('impact', clamp(-vn / 18, 0.15, 0.4));
        }
      }
    }
  }

  function hardLandTopple(p, hSp) {
    if (hSp > 0.5) topple(p, p.vx, p.vz, 6.5);
    else {
      let dx = p.rvx, dz = -p.rvz;
      if (Math.abs(dx) + Math.abs(dz) < 0.1) { dx = 0.01; dz = 1; }
      topple(p, dx, dz, 6.5);
    }
  }

  function stepProp(p, dt) {
    const cfg = p.cfg;
    p.vy -= GRAV_P * dt;
    // horizontal integration: world bounds slide + collider penetration resolve (keeps tangential velocity)
    const px0 = p.x, pz0 = p.z;
    p.x += p.vx * dt; p.z += p.vz * dt;
    const m = p.rad2 * 0.55 + 0.03;
    if (!inWorld(p.x, p.z, m)) {
      if (inWorld(px0, p.z, m)) { p.x = px0; p.vx = -p.vx * 0.3; }
      else if (inWorld(p.x, pz0, m)) { p.z = pz0; p.vz = -p.vz * 0.3; }
      else { p.x = px0; p.z = pz0; p.vx = -p.vx * 0.3; p.vz = -p.vz * 0.3; }
    }
    resolveColliders(p);
    // vertical integration + surface contact
    p.y += p.vy * dt;
    const sup = supportAt(p.x, p.z);
    const floorY = sup + (p.toppled ? p.lift : 0) + 0.002;
    let onGround = false;
    if (p.y <= floorY) {
      const iv = -p.vy;
      p.y = floorY;
      if (p.vy < 0) {
        const hSp = Math.hypot(p.vx, p.vz);
        if (iv > 2.2 && iv * cfg.rest > 0.85) {
          p.vy = iv * cfg.rest;
          p.vx *= 0.82; p.vz *= 0.82; p.rvx *= 0.85; p.rvz *= 0.85;
          if (typeof sfx === 'function') sfx(iv > 4.2 ? 'impact' : 'step', clamp(iv / 8, 0.3, 0.8));
          if (cfg.canTopple && !p.toppled && (iv > 3.0 || hSp > 1.3)) hardLandTopple(p, hSp);
        } else {
          if (iv > 1.0) {
            p.vx *= 0.86; p.vz *= 0.86;
            if (typeof sfx === 'function') sfx(iv > 2.6 ? 'impact' : 'step', clamp(iv / 6, 0.25, 0.65));
            if (cfg.canTopple && !p.toppled && (iv > 2.6 || hSp > 1.6)) hardLandTopple(p, hSp);
          }
          p.vy = 0;
          onGround = true;
        }
      } else { p.vy = 0; onGround = true; }
    }
    p.onGround = onGround;
    // tilt spring (topple target or upright settle) + yaw spin
    const tRx = p.toppled ? p.tx : 0, tRz = p.toppled ? p.tz : 0;
    if (onGround) {
      const stiff = p.toppled ? 42 : 90, damp = p.toppled ? 7.5 : 12;
      p.rvx += ((tRx - p.rx) * stiff - p.rvx * damp) * dt;
      p.rvz += ((tRz - p.rz) * stiff - p.rvz * damp) * dt;
    } else {
      const ad = Math.exp(-dt * 0.3);
      p.rvx *= ad; p.rvz *= ad;
    }
    p.rx += p.rvx * dt; p.rz += p.rvz * dt;
    p.yaw += p.ay * dt;
    // friction / rolling
    if (onGround) {
      if (p.toppled && cfg.round) {
        const f = Math.exp(-dt * cfg.rollMu);
        p.vx *= f; p.vz *= f;
        const perpX = -p.tdz, perpZ = p.tdx;
        const along = p.vx * perpX + p.vz * perpZ;
        const tAy = -along / (cfg.rad * K);
        p.ay += (tAy - p.ay) * Math.min(1, dt * 14);
      } else {
        const f = Math.exp(-dt * cfg.mu);
        p.vx *= f; p.vz *= f;
        p.ay *= Math.exp(-dt * 5);
      }
    } else {
      p.ay *= Math.exp(-dt * 0.35);
    }
    // sleep when slow and settled
    if (onGround) {
      const sp2 = p.vx * p.vx + p.vz * p.vz;
      const near = p.toppled ? (Math.abs(p.rx - tRx) < 0.14 && Math.abs(p.rz - tRz) < 0.14)
        : (Math.abs(p.rx) < 0.1 && Math.abs(p.rz) < 0.1);
      if (sp2 < 0.0036 && Math.abs(p.vy) < 0.2 && near && Math.abs(p.rvx) + Math.abs(p.rvz) < 1.5 && Math.abs(p.ay) < 0.8) {
        p.rest = true; p.needFinal = true;
        p.vx = p.vy = p.vz = 0; p.rvx = p.rvz = 0; p.ay = 0;
        p.rx = tRx; p.rz = tRz;
        p.y = sup + (p.toppled ? p.lift : 0) + 0.002;
        p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
        return;
      }
    }
    p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
  }

  function collidePropPairs() {
    const n = PROPS.length;
    for (let i = 0; i < n; i++) {
      const a = PROPS[i];
      if (a.held || a.heldBy) continue;
      for (let j = i + 1; j < n; j++) {
        const b = PROPS[j];
        if (b.held || b.heldBy) continue;
        if (a.rest && b.rest) continue;
        const dyy = a.y - b.y;
        if (dyy > 0.34 || dyy < -0.34) continue;
        let dx = b.x - a.x, dz = b.z - a.z;
        const minD = a.rad2 + b.rad2;
        const d2 = dx * dx + dz * dz;
        if (d2 >= minD * minD) continue;
        let d = Math.sqrt(d2);
        const aRt = REMOTE_TGT.has(a.id), bRt = REMOTE_TGT.has(b.id);
        if (aRt && bRt) continue;
        if (aRt) {
          if (b.rest || b.vx * b.vx + b.vz * b.vz < 0.16) continue;
          REMOTE_TGT.delete(a.id); a.rest = false; a.needFinal = true; a.owner = b.owner || a.owner;
        } else if (bRt) {
          if (a.rest || a.vx * a.vx + a.vz * a.vz < 0.16) continue;
          REMOTE_TGT.delete(b.id); b.rest = false; b.needFinal = true; b.owner = a.owner || b.owner;
        }
        if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
        const nx = dx / d, nz = dz / d;
        const overlap = minD - d;
        const ia = 1 / a.mass, ib = 1 / b.mass, isum = ia + ib;
        if (overlap > 0) {
          const sep = overlap * 0.82 / isum;
          a.x -= nx * sep * ia; a.z -= nz * sep * ia;
          b.x += nx * sep * ib; b.z += nz * sep * ib;
        }
        const rvx = b.vx - a.vx, rvz = b.vz - a.vz;
        const vn = rvx * nx + rvz * nz;
        if (vn < -0.05) {
          const imp = -(1 + 0.32) * vn / isum;
          a.vx -= nx * imp * ia; a.vz -= nz * imp * ia;
          b.vx += nx * imp * ib; b.vz += nz * imp * ib;
          const rel = -vn;
          a.ay += (nz * rvx - nx * rvz) * 0.5 / (a.rad2 + 0.06);
          b.ay -= (nz * rvx - nx * rvz) * 0.6 / (b.rad2 + 0.06);
          if (a.ay > 20) a.ay = 20; else if (a.ay < -20) a.ay = -20;
          if (b.ay > 20) b.ay = 20; else if (b.ay < -20) b.ay = -20;
          if (rel > 2.1) {
            if (b.cfg.canTopple && !b.toppled) topple(b, nx, nz, 5 + Math.min(7, rel));
            if (a.cfg.canTopple && !a.toppled && rel > 2.8) topple(a, -nx, -nz, 5 + Math.min(6, rel));
            if (rel > 2.5) b.vy += Math.min(1.5, rel * 0.12);
            if (typeof sfx === 'function' && rel > 3.2) sfx('impact', clamp(rel / 12, 0.18, 0.45));
          }
        }
        if (a.rest) { a.rest = false; a.needFinal = true; }
        if (b.rest) { b.rest = false; b.needFinal = true; }
      }
    }
  }

  /* ---------- player / remote-avatar bumps ---------- */
  function bumpLocal() {
    if (seated) return;
    const sp = Math.hypot(player.vx, player.vz);
    if (sp < 0.35) return;
    const pr = player.radius || 0.22;
    const fast = sp > 1.6 || MOVE.rollT > 0;
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.held || p.heldBy) continue;
      if (p.y < player.y - 0.25 || p.y > player.y + 0.65) continue;
      let dx = p.x - player.x, dz = p.z - player.z;
      let d = Math.hypot(dx, dz);
      const minD = pr + p.rad2 + 0.02;
      if (d >= minD) continue;
      if (d < 1e-4) { dx = -Math.sin(player.yaw); dz = -Math.cos(player.yaw); d = 1; }
      const nx = dx / d, nz = dz / d;
      if (player.vx * nx + player.vz * nz < 0.05) continue;
      if (REMOTE_TGT.has(p.id)) REMOTE_TGT.delete(p.id);
      p.rest = false; p.needFinal = true; p.owner = myTag();
      p.x = player.x + nx * minD; p.z = player.z + nz * minD;
      if (fast) {
        p.vx = player.vx * 1.25 + nx * 0.9; p.vz = player.vz * 1.25 + nz * 0.9;
        p.vy = Math.max(p.vy, 0.8 + sp * 0.25);
        if (p.cfg.canTopple) topple(p, nx, nz, 6 + sp * 1.5);
        else p.ay += (Math.random() - 0.5) * 8;
        if (typeof sfx === 'function' && p.hitCd <= 0) { p.hitCd = 0.35; sfx('impact', 0.35); }
      } else {
        p.vx += (player.vx * 0.9 - p.vx) * 0.6 + nx * 0.25;
        p.vz += (player.vz * 0.9 - p.vz) * 0.6 + nz * 0.25;
        p.ay += (Math.random() - 0.5) * 2;
      }
    }
  }

  function remoteBumpVisit(r, id) {
    if (!r || !r.cur) return;
    const c = r.cur;
    if (r.__pbx === undefined) { r.__pbx = c.x; r.__pbz = c.z; r.__pbt = 0; }
    r.__pbt = (r.__pbt || 0) + FIXED_DT;
    let pvx = (c.x - r.__pbx) / r.__pbt, pvz = (c.z - r.__pbz) / r.__pbt;
    r.__pbx = c.x; r.__pbz = c.z; r.__pbt = 0;
    if (pvx > 8) pvx = 8; else if (pvx < -8) pvx = -8;
    if (pvz > 8) pvz = 8; else if (pvz < -8) pvz = -8;
    const sp = Math.hypot(pvx, pvz);
    r.__sp = sp;
    if (sp < 0.45) return;
    const feet = c.y || 0;
    const fast = sp > 1.6 || (r.tgt && r.tgt.rl);
    if (fast && !FAN.toppled && !(r.tgt && r.tgt.bl) && Math.hypot(FAN.x - c.x, FAN.z - c.z) < FAN.rad + 0.34 * K) {
      fanTopple(FAN.x - c.x, FAN.z - c.z, false);
    }
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.held || p.heldBy) continue;
      if (p.y < feet - 0.25 || p.y > feet + 0.65) continue;
      let dx = p.x - c.x, dz = p.z - c.z;
      let d = Math.hypot(dx, dz);
      const minD = 0.24 + p.rad2 + 0.02;
      if (d >= minD) continue;
      if (d < 1e-4) { dx = pvx / sp; dz = pvz / sp; d = 1; }
      const nx = dx / d, nz = dz / d;
      if (pvx * nx + pvz * nz < 0.05) continue;
      if (REMOTE_TGT.has(p.id)) REMOTE_TGT.delete(p.id);
      p.rest = false; p.needFinal = true;
      p.x = c.x + nx * minD; p.z = c.z + nz * minD;
      p.vx += pvx * 0.85 + nx * 0.5; p.vz += pvz * 0.85 + nz * 0.5;
      if (fast) {
        if (p.cfg.canTopple && !p.toppled) topple(p, nx, nz, 5.5 + sp);
        p.vy = Math.max(p.vy, 0.5);
      }
    }
  }
  function bumpRemotes() {
    if (MP.remotes.size) MP.remotes.forEach(remoteBumpVisit);
  }

  /* ---------- fan interactions (fixed step) ---------- */
  function fanLocal() {
    if (FAN.toppled) return;
    const d = Math.hypot(FAN.x - player.x, FAN.z - player.z);
    if (d >= FAN.rad + 0.34 * K) return;
    if (CARRY.id >= 0 && canInteractProps()) { fanTopple(FAN.x - player.x, FAN.z - player.z, false); return; }
    const sp = Math.hypot(player.vx, player.vz);
    if (!MOVE.blocking && (sp > 1.6 || MOVE.rollT > 0)) fanTopple(FAN.x - player.x, FAN.z - player.z, false);
  }
  function fanPropHits() {
    if (FAN.toppled) return;
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.held || p.heldBy || p.age < 0.05) continue;
      if (p.vx * p.vx + p.vz * p.vz < 4.84) continue;
      const dx = p.x - FAN.x, dz = p.z - FAN.z;
      const rr = FAN.rad * 0.78;
      if (dx * dx + dz * dz > rr * rr) continue;
      if (p.y > 1.7 * K) continue;
      fanTopple(p.vx, p.vz, false);
      p.vx = -p.vx * 0.32; p.vz = -p.vz * 0.32; p.vy = Math.max(p.vy, 1.0);
      p.rest = false; p.needFinal = true;
      break;
    }
  }

  /* ---------- fast thrown props hitting players / remotes / bots ---------- */
  let HP_P = null;
  function remoteHitVisit(r, id) {
    const p = HP_P;
    if (!p || p.hitCd > 0 || !r || !r.cur) return;
    if (id === p.owner || id === p.thrower) return;
    if (r.tgt && (r.tgt.dead || r.tgt.dn)) return;
    const c = r.cur;
    const dx = c.x - p.x, dz = c.z - p.z;
    const rr = 0.32 + p.rad2;
    if (dx * dx + dz * dz > rr * rr) return;
    const py = p.y + p.hy;
    const feet = c.y || 0;
    if (py < feet + 0.1 - p.rad2 || py > feet + 1.72 + p.rad2) return;
    p.hitCd = 0.8;
    const vx0 = p.vx, vz0 = p.vz;
    p.vx *= 0.35; p.vz *= 0.35; p.vy = Math.max(p.vy, 1.15); p.rest = false; p.needFinal = true;
    if (typeof spawnHitFx === 'function') spawnHitFx({ x: p.x, y: py, z: p.z }, { x: vx0, z: vz0 }, { heavy: false, blocked: false, weapon: 'prop' });
    if (typeof sfx === 'function') sfx('impact', 0.65);
    const msg = { t: 'hit', i: myTag(), to: id, d: 9, w: 'prop', a: 'light', kb: 3.6 };
    const isBot = !!r.isBot || (typeof id === 'string' && id.indexOf('bot') === 0);
    if (isBot) {
      if (MP.isHost || (typeof mpNetActive !== 'function' || !mpNetActive())) {
        if (typeof botRecvFight === 'function') botRecvFight(msg);
        if (typeof BOT !== 'undefined' && BOT && BOT.list) {
          for (let k = 0; k < BOT.list.length; k++) {
            const b = BOT.list[k];
            if (b && b.id === id) {
              const L = Math.hypot(vx0, vz0) || 1;
              b.vx = (b.vx || 0) + vx0 / L * 3.4; b.vz = (b.vz || 0) + vz0 / L * 3.4;
              break;
            }
          }
        }
      }
    }
    try { propNetSend(msg); } catch (e) { }
  }
  function propHits() {
    const me = myTag();
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.held || p.heldBy || p.rest || p.hitCd > 0) continue;
      if (p.vx * p.vx + p.vy * p.vy + p.vz * p.vz < 20.25) continue;
      const py = p.y + p.hy;
      const own = p.thrower || p.owner || '';
      if (own !== me) {
        if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.dead || FIGHT.downed)) continue;
        const dx = player.x - p.x, dz = player.z - p.z;
        const rr = 0.34 + p.rad2;
        if (dx * dx + dz * dz > rr * rr) continue;
        if (py < player.y + 0.1 - p.rad2 || py > player.y + 1.78 + p.rad2) continue;
        p.hitCd = 0.8;
        const vx0 = p.vx, vz0 = p.vz;
        p.vx *= 0.35; p.vz *= 0.35; p.vy = Math.max(p.vy, 1.3); p.rest = false; p.needFinal = true;
        if (typeof spawnHitFx === 'function') spawnHitFx({ x: p.x, y: py, z: p.z }, { x: vx0, z: vz0 }, { heavy: false, blocked: false, weapon: 'prop' });
        if (typeof sfx === 'function') sfx('impact', 0.65);
        const atk = MP.remotes.get(own);
        if (typeof applyHit === 'function') applyHit({ i: own || 'prop', to: MP.myId, d: 9, w: 'prop', a: 'light', kb: 3.6 });
        if (!atk) {
          const L = Math.hypot(vx0, vz0) || 1;
          player.vx += vx0 / L * 2.8; player.vz += vz0 / L * 2.8;
        }
        continue;
      }
      if (MP.remotes.size) { HP_P = p; MP.remotes.forEach(remoteHitVisit); HP_P = null; }
    }
  }

  /* ---------- combat strike hook: knock/tumble props (and the fan) in a ~100° arc ---------- */
  function strikeSweep(x, y, z, yaw, range, power) {
    if (range == null) range = 1.6;
    if (power == null) power = 1;
    if (y == null) y = player.y + 1.0;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const cosArc = Math.cos(Math.PI * 50 / 180);      // half of a ~100° forward arc
    const impBase = 3.2 + 3.4 * power;
    const doTopple = power >= 0.3;
    let hits = 0;
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.held || p.heldBy) continue;
      if (p.y > y + 1.0 || p.y < y - 1.7) continue;
      const dx = p.x - x, dz = p.z - z;
      const d = Math.hypot(dx, dz);
      const reach = range + p.rad2 + 0.15;
      if (d > reach) continue;
      if (d > 0.35 && (dx * fx + dz * fz) / d < cosArc) continue;
      if (REMOTE_TGT.has(p.id)) REMOTE_TGT.delete(p.id);
      p.rest = false; p.needFinal = true; p.owner = myTag();
      let nx = fx * 0.8 + (dx / (d || 1)) * 0.2, nz = fz * 0.8 + (dz / (d || 1)) * 0.2;
      const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
      const ms = 1.5 / (p.mass + 0.5);
      p.vx += nx * impBase * ms; p.vz += nz * impBase * ms;
      p.vy += (0.8 + power * 0.7) * Math.min(1.4, ms);
      p.ay += (Math.random() - 0.5) * 10 * power;
      if (doTopple && p.cfg.canTopple) topple(p, nx, nz, 5 + power * 5);
      else { p.rvx += nz * 5 * power; p.rvz -= nx * 5 * power; }
      hits++;
    }
    if (!FAN.toppled) {
      const dx = FAN.x - x, dz = FAN.z - z, d = Math.hypot(dx, dz);
      if (d <= range + FAN.rad * 0.5 && (d < 0.35 || (dx * fx + dz * fz) / d > cosArc)) {
        fanTopple(FAN.x - x, FAN.z - z, false);
        hits++;
      }
    }
    return hits;
  }

  /* ---------- fixed-step driver (called from the frame hook accumulator) ---------- */
  function remoteLerp(p, rt, dt) {
    const k = 1 - Math.exp(-dt * 16);
    p.x += (rt[1] - p.x) * k; p.y += (rt[2] - p.y) * k; p.z += (rt[3] - p.z) * k;
    p.rx += ((rt[4] || 0) - p.rx) * k; p.rz += ((rt[5] || 0) - p.rz) * k;
    if (rt.length > 6) {
      let dy = (rt[6] || 0) - p.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      p.yaw += dy * k;
    }
    if (rt.length > 7) p.toppled = !!rt[7];
    if (rt.length > 8) p.ay = +rt[8] || 0;
    if (p.toppled) {
      const len = Math.hypot(p.rx, p.rz);
      if (len > 0.05) { p.tx = p.rx / len * HALF_PI; p.tz = p.rz / len * HALF_PI; }
    } else { p.tx = 0; p.tz = 0; }
    p.vx = p.vy = p.vz = 0; p.rvx = p.rvz = 0;
    p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
    if (!p.heldBy) {
      const ex = rt[1] - p.x, ey = rt[2] - p.y, ez = rt[3] - p.z;
      if (ex * ex + ey * ey + ez * ez < 0.0009) {
        p.x = rt[1]; p.y = rt[2]; p.z = rt[3];
        p.rx = rt[4] || 0; p.rz = rt[5] || 0; if (rt.length > 6) p.yaw = rt[6] || 0;
        if (rt.length > 7) p.toppled = !!rt[7];
        if (p.toppled) { const len = Math.hypot(p.rx, p.rz); if (len > 0.05) { p.tx = p.rx / len * HALF_PI; p.tz = p.rz / len * HALF_PI; } }
        p.rest = true; p.needFinal = false; REMOTE_TGT.delete(p.id);
        p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
      }
    }
  }

  function stepProps(dt) {
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      if (p.hitCd > 0) p.hitCd -= dt;
      if (p.age < 1000) p.age += dt;
      if (p.held) continue;
      const rt = REMOTE_TGT.get(p.id);
      if (p.heldBy) { if (rt) remoteLerp(p, rt, dt); continue; }
      if (rt) { remoteLerp(p, rt, dt); continue; }
      if (p.rest) continue;
      stepProp(p, dt);
    }
    collidePropPairs();
    bumpLocal();
    bumpRemotes();
    fanLocal();
    fanPropHits();
    propHits();
  }

  function resetAll() {
    CARRY.id = -1; window.__carryK = 0; REMOTE_TGT.clear(); propAcc = 0;
    for (let i = 0; i < PROPS.length; i++) {
      const p = PROPS[i];
      p.x = p.ix; p.y = p.iy; p.z = p.iz;
      p.vx = p.vy = p.vz = 0; p.yaw = 0; p.ay = 0; p.rx = 0; p.rz = 0; p.rvx = 0; p.rvz = 0;
      p.toppled = false; p.tx = 0; p.tz = 0; p.tdx = 0; p.tdz = 1;
      p.held = false; p.heldBy = ''; p.owner = ''; p.thrower = '';
      p.rest = true; p.needFinal = false; p.hitCd = 0; p.age = 0; p.onGround = true;
      p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(0, 0, 0);
    }
    fanReset();
  }

  /* ---------- per-frame hook: fixed-step physics, carry follow, fan anim, prompts, sync, round reset ---------- */
  frameHooks.push((dt) => {
    if (CARRY.dropCd > 0) CARRY.dropCd -= dt;
    // shared carry blend for part_05 pose evaluator: 1 while a prop is carried, 0 otherwise
    { const ck = CARRY.id >= 0 ? 1 : 0; if (window.__carryK !== ck) window.__carryK = ck; }

    // --- fixed-timestep prop simulation ---
    propAcc += dt;
    let steps = 0;
    while (propAcc >= FIXED_DT && steps < FIXED_MAX_STEPS) {
      stepProps(FIXED_DT);
      propAcc -= FIXED_DT; steps++;
    }
    if (steps >= FIXED_MAX_STEPS) propAcc = 0;
    lastPropSteps = steps;

    // --- carry follow (per-frame, smoothed, collision pull-in) ---
    if (CARRY.id >= 0) {
      const p = PROPS[CARRY.id];
      if (!p || !canInteractProps() || !p.held) releaseCarry(true);
      else {
        eyeForward(TMP);
        let dist = 0.62;
        for (let k = 0; k < 4 && dist > 0.24; k++) {
          const hx = player.x + TMP.fx * dist, hz = player.z + TMP.fz * dist;
          if (!propBlocked(hx, hz, player.y + 0.8, 0.1)) break;
          dist *= 0.72;
        }
        const tx = player.x + TMP.fx * dist, tz = player.z + TMP.fz * dist;
        const ty = Math.max(supportAt(tx, tz) + 0.09, player.y + 1.16 + TMP.fy * dist);
        const fk = 1 - Math.exp(-dt * 20);
        p.x += (tx - p.x) * fk; p.y += (ty - p.y) * fk; p.z += (tz - p.z) * fk;
        p.yaw = player.yaw + Math.PI;
        p.rx = -0.22 + TMP.fy * 0.3; p.rz = 0.08;
        p.ay = 0; p.rvx = 0; p.rvz = 0;
        p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, p.yaw, p.rz);
      }
    }

    // --- fan topple animation ---
    if (FAN.toppled) {
      if (FAN.g && FAN.ang < HALF_PI) {
        FAN.av = FAN.av * Math.exp(-dt * 1.8) + 3 * dt;
        FAN.ang = Math.min(HALF_PI, FAN.ang + FAN.av * dt);
        if (FAN.ang >= HALF_PI) { FAN.av = 0; if (typeof sfx === 'function') sfx('land', 0.45); }
        FAN.g.rotation.x = (FAN.g.userData.baseRx || 0) + FAN.ang * FAN.dz;
        FAN.g.rotation.z = (FAN.g.userData.baseRz || 0) - FAN.ang * FAN.dx;
      }
    }

    // --- round reset: props back to their initial spots, fan upright ---
    if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.round) {
      const R = FIGHT.round;
      const resetNow = (R.seq !== prevSeq && (R.st === 'countdown' || R.st === 'idle')) || (R.st === 'idle' && prevRoundSt !== 'idle');
      if (resetNow) { prevSeq = R.seq; resetAll(); }
      prevRoundSt = R.st;
    }

    // --- pick-up / drop / throw prompt (only overrides when a prop is usable or carried) ---
    if (canInteractProps()) {
      let want = '';
      if (CARRY.id >= 0) want = IS_MOBILE ? 'TAP USE — THROW' : 'E — drop · G / CLICK — throw';
      else if (!promptText) {
        const p = nearestProp(GRAB_REACH, true);
        if (p) want = IS_MOBILE ? 'TAP USE — PICK UP' : 'E — pick up ' + p.kind;
        else if (fanNearPlayer()) want = '';
      }
      if (want && promptText !== want) {
        promptText = want; lastGrabPrompt = want;
        const el = $('#prompt');
        if (el) { el.textContent = want; el.classList.add('show'); }
      }
    }

    // --- throttled network snapshot of props we own (held / awake / final rest frame) ---
    syncT -= dt;
    if (syncT <= 0 && typeof mpNetActive === 'function' && mpNetActive()) {
      syncT = 0.095;
      const me = myTag();
      let u = null;
      for (let i = 0; i < PROPS.length; i++) {
        const p = PROPS[i];
        if (p.owner !== me) continue;
        if (p.heldBy && p.heldBy !== me) continue;
        if (p.rest && !p.held && !p.needFinal) continue;
        if (!u) u = [];
        u.push([p.id, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.rx.toFixed(2), +p.rz.toFixed(2), +p.yaw.toFixed(2), p.toppled ? 1 : 0, +p.ay.toFixed(2)]);
        p.needFinal = false;
      }
      if (u && u.length) propNetSend({ t: 'prop', i: me, u });
    }
  });

  /* ---------- debug / test API ---------- */
  window.__props = {
    list: PROPS, FAN,
    grab: (what) => {
      if (what && typeof what === 'object') return grab(what);
      if (typeof what === 'number' && PROPS[what]) return grab(PROPS[what]);
      const p = nearestProp(GRAB_REACH, true);
      return p ? grab(p) : false;
    },
    drop: () => !!releaseCarry(true),
    throwHeld: () => throwHeld(),
    tryUse: () => tryUse(),
    strikeSweep: (x, y, z, yaw, range, power) => strikeSweep(x, y, z, yaw, range, power),
    wake: (id) => {
      const p = (typeof id === 'number') ? PROPS[id] : PROPS.find(q => q.id === id);
      if (!p) return false;
      wake(p); p.owner = myTag();
      return true;
    },
    reset: () => resetAll(),
    toppleFan: () => fanTopple(0, 1, false),
    state: () => ({
      count: PROPS.length, carry: CARRY.id, moving: PROPS.filter(p => !p.rest || p.held).length,
      acc: +propAcc.toFixed(4), steps: lastPropSteps,
      fan: { toppled: FAN.toppled, ang: +FAN.ang.toFixed(2), colOff: FAN.col ? !!FAN.col.off : null },
      props: PROPS.map(p => [p.id, p.kind, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.vx.toFixed(2), +p.vy.toFixed(2), +p.vz.toFixed(2), +p.rx.toFixed(2), +p.rz.toFixed(2), p.rest ? 1 : 0, p.held ? 1 : 0, p.toppled ? 1 : 0])
    })
  };
})();
