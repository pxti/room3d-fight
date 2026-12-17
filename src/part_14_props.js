/* ================= DYNAMIC PROPS: PICK UP · CARRY · THROW · TOPPLE (PEDESTAL FAN) · THROWN HITS · MP SYNC =================
   Loose props (bottles, cans, cups, plates, box, dumbbell) are registered here in SCALED world coordinates.
   E grabs / drops the nearest prop, G or left-click throws it with spin; the pedestal fan is toppleable by
   running into it or hitting it with a thrown prop. Active props sync over MP (~10 Hz) via {t:'prop'...}. */
(function initDynamicProps() {
  const K = WORLD_SCALE;
  const PROPS = [];
  const TMP = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0 };
  const CARRY = { id: -1, dropCd: 0 };
  let lastGrabPrompt = '';

  function addProp(id, kind, lx, ly, lz, opts = {}) {
    const g = new THREE.Group();
    g.scale.setScalar(K);
    const r = opts.rad || 0.085;
    const mk = (fn) => fn(g);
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
      id, kind, g, rad: r * (opts.big ? 1.25 : 1), rad2: (opts.rad || 0.085) * (opts.big ? 1.25 : 1),
      x: lx * K, y: ly * K, z: lz * K, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, rvx: 0, rvz: 0,
      held: false, heldBy: '', rest: true, hitCd: 0, ix: lx * K, iy: ly * K, iz: lz * K, floor: !!opts.floor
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
  // fan shadow blob stays on the floor; it's part of the fan's scene, no change needed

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

  /* ---------- network ---------- */
  function propNetSend(msg) {
    if (typeof mpNetActive !== 'function' || !mpNetActive()) return;
    if (MP.isHost) { if (typeof mpRelay === 'function') mpRelay(msg, null); }
    else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  }
  const REMOTE_TGT = new Map();   // id -> [x,y,z,rx,rz] targets from peer updates
  let syncT = 0, prevRoundSt = '', prevSeq = -1;

  function applyPropMsg(d) {
    if (!d || !d.t) return false;
    if (d.t === 'prop') {
      if (Array.isArray(d.u)) for (const row of d.u) {
        const id = row[0]; const p = typeof id === 'number' ? PROPS[id] : null;
        if (p) { REMOTE_TGT.set(id, row); }
        else if (id === 'fan') { /* fan has no mesh offset updates */ }
      }
      return true;
    }
    if (d.t === 'propThrow') {
      const p = PROPS[d.id | 0]; if (!p) return true;
      p.held = false; p.heldBy = ''; p.rest = false;
      p.x = d.x; p.y = d.y; p.z = d.z; p.vx = d.vx; p.vy = d.vy; p.vz = d.vz;
      p.rvx = d.rvx || 0; p.rvz = d.rvz || 0;
      REMOTE_TGT.delete(p.id);
      return true;
    }
    if (d.t === 'propGrab') {
      const p = PROPS[d.id | 0]; if (!p) return true;
      p.held = d.by && d.by !== MP.myId; p.heldBy = d.by || ''; p.rest = false;
      p.vx = p.vy = p.vz = 0;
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
      for (const p of PROPS) { p.held = false; p.heldBy = ''; }
      return prev(silent);
    };
  })();

  /* ---------- helpers ---------- */
  function propRadius() { return 0.22; }
  function nearestProp(maxDist) {
    let best = null, bd = maxDist;
    for (const p of PROPS) {
      if (p.heldBy) continue;
      const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
      if (d < bd && Math.abs(p.y - (player.y + 0.2)) < 1.2) { bd = d; best = p; }
    }
    return best;
  }
  function fanNearPlayer() {
    if (FAN.toppled) return false;
    return Math.hypot(FAN.x - player.x, FAN.z - player.z) < FAN.rad + 0.32 * K;
  }
  function propBlockedAt(x, z, p) {
    if (!inWorld(x, z, 0.16)) return true;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]; if (c.off) continue;
      if (p.y + 0.25 < c.top) {
        const cx = clamp(x, c.x1, c.x2), cz = clamp(z, c.z1, c.z2);
        if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < 0.12 * 0.12) return true;
      }
    }
    return false;
  }
  function eyeForward(out) {
    const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
    out.fx = -Math.sin(player.yaw) * cp; out.fy = sp; out.fz = -Math.cos(player.yaw) * cp;
  }
  function grab(p) {
    if (CARRY.id >= 0) return false;
    CARRY.id = p.id; window.__carryK = 1; p.held = true; p.heldBy = MP.myId || 'me'; p.rest = false; p.vx = p.vy = p.vz = 0; p.rvx = p.rvz = 0;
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
      p.vx = 0; p.vz = 0; p.vy = -0.5; p.rest = false;
      p.y = Math.max(supportAt(p.x, p.z), p.y - 0.4);
      propNetSend({ t: 'propGrab', id: p.id, by: '' });
      if (typeof sfx === 'function') sfx('step', 0.5);
    }
    return p;
  }
  function throwHeld() {
    const p = PROPS[CARRY.id]; if (!p) return false;
    eyeForward(TMP);
    const f = TMP;
    releaseCarry(false);
    if (typeof poseAct === 'function') poseAct('throw', 0.45);
    p.vx = f.fx * 8.6 + player.vx * 0.4; p.vy = f.fy * 8.6 + 0.9; p.vz = f.fz * 8.6 + player.vz * 0.4;
    p.rvx = (Math.random() - 0.5) * 12; p.rvz = (Math.random() - 0.5) * 12;
    p.rest = false; p.hitCd = 0;
    if (typeof sfx === 'function') sfx('swing_light', 0.7);
    propNetSend({ t: 'propThrow', id: p.id, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), vx: +p.vx.toFixed(2), vy: +p.vy.toFixed(2), vz: +p.vz.toFixed(2), rvx: +p.rvx.toFixed(2), rvz: +p.rvz.toFixed(2), by: MP.myId || 'me' });
    return true;
  }
  function canInteractProps() {
    if (!playing || seated || (typeof FIGHT !== 'undefined' && (FIGHT.dead || FIGHT.downed))) return false;
    if (typeof anyModalOpen === 'function' && anyModalOpen()) return false;
    if (window.__cutscene && window.__cutscene.active) return false;
    if (window.__screen && window.__screen.state && window.__screen.state().focus) return false;
    return true;
  }

  /* ---------- input: E grab/drop, G throw, click throw while carrying ---------- */
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.code === 'KeyE' && canInteractProps() && !(typeof window.__settings !== 'undefined' && window.__settings.state && window.__settings.state().open)) {
      if (CARRY.id >= 0) { releaseCarry(true); e.stopImmediatePropagation(); e.preventDefault(); return; }
      if (CARRY.dropCd > 0) { e.stopImmediatePropagation(); e.preventDefault(); return; }
      const p = nearestProp(1.05 * K * 0.85);
      if (p && grab(p)) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    }
    if (e.code === 'KeyG' && CARRY.id >= 0 && canInteractProps()) {
      throwHeld(); e.stopImmediatePropagation(); e.preventDefault();
    }
  }, true);
  addEventListener('mousedown', e => {
    if (CARRY.id >= 0 && canInteractProps() && e.target === renderer.domElement) {
      throwHeld(); e.stopImmediatePropagation(); e.preventDefault();
    }
  }, true);

  /* ---------- physics + sync per frame ---------- */
  const GRAV_P = 14.5;
  function integrateProp(p, dt) {
    if (p.held) return;
    const rt = REMOTE_TGT.get(p.id);
    if (rt && !p.held) {
      // remote-driven prop: lerp toward last network transform, skip local integration
      const k = 1 - Math.exp(-dt * 16);
      p.x += (rt[1] - p.x) * k; p.y += (rt[2] - p.y) * k; p.z += (rt[3] - p.z) * k;
      p.rx = rt[4] || 0; p.rz = rt[5] || 0;
      p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, 0, p.rz);
      return;
    }
    if (p.rest) return;
    p.vy -= GRAV_P * dt;
    const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
    if (!propBlockedAt(nx, p.z, p)) p.x = nx; else p.vx *= -0.35;
    if (!propBlockedAt(p.x, nz, p)) p.z = nz; else p.vz *= -0.35;
    p.y += p.vy * dt;
    p.rx += p.rvx * dt; p.rz += p.rvz * dt; p.rvx *= Math.exp(-dt * 1.4); p.rvz *= Math.exp(-dt * 1.4);
    const sup = supportAt(p.x, p.z);
    const floorY = sup + 0.02;
    if (p.y < floorY) {
      p.y = floorY;
      if (p.vy < -1.2) { p.vy = -p.vy * 0.32; p.vx *= 0.72; p.vz *= 0.72; if (typeof sfx === 'function' && Math.abs(p.vy) > 0.4) sfx('step', 0.4); }
      else { p.vy = 0; p.vx *= Math.exp(-dt * 9); p.vz *= Math.exp(-dt * 9); p.rvx *= 0.8; p.rvz *= 0.8; }
      // settle upright when nearly stopped
      const sp2 = Math.hypot(p.vx, p.vz);
      if (sp2 < 0.15 && Math.abs(p.vy) < 0.3) {
        p.rest = true; p.vx = p.vz = p.vy = 0;
        p.rx = Math.round(p.rx / (Math.PI / 2)) * (Math.PI / 2);
        p.rz = Math.round(p.rz / (Math.PI / 2)) * (Math.PI / 2);
        if (p.kind === 'plate' || p.kind === 'box' || p.kind === 'dumbbell') { p.rx = 0; p.rz = 0; }
      }
    }
    // thrown-hit check: fast prop striking a remote player
    const sp = Math.hypot(p.vx, p.vz);
    if (p.hitCd > 0) p.hitCd -= dt;
    if (sp > 4.5 && p.hitCd <= 0 && typeof MP !== 'undefined') {
      MP.remotes.forEach((r, id) => {
        if (p.hitCd > 0 || !r.tgt || r.tgt.dead || r.tgt.dn) return;
        if (id === p.heldBy) return;
        const d = Math.hypot(r.cur.x - p.x, r.cur.z - p.z);
        if (d > 0.55 + p.rad2 && d > 0.65) return;
        if (Math.abs(p.y - (r.cur.y + 0.9)) > 1.3) return;
        p.hitCd = 0.8; p.vx *= 0.4; p.vz *= 0.4; p.vy = 1.4;
        const msg = { t: 'hit', i: MP.myId, to: id, d: 9, w: 'prop', a: 'light', kb: 2.6 };
        try { propNetSend(msg); } catch (e) { }
        if (typeof spawnHitFx === 'function') spawnHitFx({ x: p.x, y: p.y, z: p.z }, null, { heavy: false, blocked: false, weapon: 'prop' });
        if (typeof sfx === 'function') sfx('impact', 0.6);
      });
    }
    p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(p.rx, 0, p.rz);
  }

  frameHooks.push((dt) => {
    if (CARRY.dropCd > 0) CARRY.dropCd -= dt;
    // shared carry blend for part_05 pose evaluator: 1 while a prop is carried, 0 otherwise
    { const ck = CARRY.id >= 0 ? 1 : 0; if (window.__carryK !== ck) window.__carryK = ck; }
    // carry follow
    if (CARRY.id >= 0) {
      const p = PROPS[CARRY.id];
      if (!p || !canInteractProps() || !p.held) { releaseCarry(true); }
      else {
        eyeForward(TMP);
        let dist = 0.46 * K / 1.0 * 0.8 + 0.12; // ~0.58 m
        const hx = player.x + TMP.fx * dist, hz = player.z + TMP.fz * dist, hy = player.y + 1.24 + TMP.fy * dist;
        // pull closer if wall/furniture ahead
        if (propBlockedAt(hx, hz, p)) dist *= 0.45;
        p.x = player.x + TMP.fx * dist; p.z = player.z + TMP.fz * dist; p.y = Math.max(supportAt(p.x, p.z) + 0.05, player.y + 1.18 + TMP.fy * dist);
        p.g.position.set(p.x, p.y, p.z);
        p.g.rotation.set(-0.25 + TMP.fy * 0.4, player.yaw + Math.PI, 0.1);
      }
    }
    // pick-up prompt (only if the base prompt is empty)
    if (canInteractProps()) {
      let want = '';
      if (CARRY.id >= 0) want = IS_MOBILE ? 'DROP · THROW (ATTACK)' : 'E — drop · G / CLICK — throw';
      else {
        const p = nearestProp(1.05 * K * 0.85);
        if (p) want = IS_MOBILE ? 'TAP USE — PICK UP' : 'E — pick up ' + p.kind;
        else if (fanNearPlayer()) want = '';
      }
      if (want && !promptText) {
        promptText = want; lastGrabPrompt = want;
        const el = $('#prompt'); if (el) { el.textContent = want; el.classList.add('show'); }
      }
    }
    // mobile: attack button while carrying throws instead of punching (capture the pointerdown earlier than part_03)
    // fan topple animation
    if (FAN.toppled) {
      if (FAN.g) {
        if (FAN.ang < Math.PI / 2) {
          FAN.av = FAN.av * Math.exp(-dt * 1.8) + 3 * dt;
          FAN.ang = Math.min(Math.PI / 2, FAN.ang + FAN.av * dt);
          if (FAN.ang >= Math.PI / 2) { FAN.av = 0; if (typeof sfx === 'function') sfx('land', 0.45); }
          FAN.g.rotation.x = (FAN.g.userData.baseRx || 0) + FAN.ang * FAN.dz;
          FAN.g.rotation.z = (FAN.g.userData.baseRz || 0) - FAN.ang * FAN.dx;
        }
      }
    } else if (FAN.cd <= 0 && canInteractProps()) {
      // pushed by a moving player or dodge roll
      const d = Math.hypot(FAN.x - player.x, FAN.z - player.z);
      const sp = Math.hypot(player.vx, player.vz);
      if (d < FAN.rad + 0.34 * K) {
        if (!MOVE.blocking && (sp > 1.9 || MOVE.rollT > 0)) {
          fanTopple(FAN.x - player.x, FAN.z - player.z, false);
        } else if (CARRY.id >= 0) { /* carrying a prop into it: also topples on contact */ fanTopple(FAN.x - player.x, FAN.z - player.z, false); }
      }
    }
    // prop physics
    for (let i = 0; i < PROPS.length; i++) integrateProp(PROPS[i], dt);
    // throttled network snapshot of active props (held or moving)
    syncT -= dt;
    if (syncT <= 0 && typeof mpNetActive === 'function' && mpNetActive()) {
      syncT = 0.095;
      const u = [];
      for (const p of PROPS) {
        if (!p.held && p.rest && !REMOTE_TGT.has(p.id)) continue;
        if (p.heldBy && p.heldBy !== MP.myId) continue;      // carried by someone else: they broadcast it
        u.push([p.id, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.rx.toFixed(2), +p.rz.toFixed(2)]);
      }
      if (u.length) propNetSend({ t: 'prop', u });
    }
    // round reset: props back to their initial spots, fan upright
    if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.round) {
      const R = FIGHT.round;
      const resetNow = (R.seq !== prevSeq && (R.st === 'countdown' || R.st === 'idle')) || (R.st === 'idle' && prevRoundSt !== 'idle');
      if (resetNow) {
        prevSeq = R.seq;
        if (CARRY.id >= 0) { const p = PROPS[CARRY.id]; if (p) { p.held = false; p.heldBy = ''; } CARRY.id = -1; }
        window.__carryK = 0;
        REMOTE_TGT.clear();
        for (const p of PROPS) {
          p.x = p.ix; p.y = p.iy; p.z = p.iz; p.vx = p.vy = p.vz = 0; p.rx = p.rz = p.rvx = p.rvz = 0;
          p.held = false; p.heldBy = ''; p.rest = true;
          p.g.position.set(p.x, p.y, p.z); p.g.rotation.set(0, 0, 0);
        }
        fanReset();
      }
      prevRoundSt = R.st;
    }
  });

  window.__props = {
    list: PROPS, FAN,
    grab: () => { const p = nearestProp(1.05 * K * 0.85); return p ? grab(p) : false; },
    drop: () => !!releaseCarry(true),
    throwHeld: () => throwHeld(),
    reset: () => { for (const p of PROPS) { p.x = p.ix; p.y = p.iy; p.z = p.iz; p.vx = p.vy = p.vz = 0; p.held = false; p.heldBy = ''; p.rest = true; p.g.position.set(p.x, p.y, p.z); } CARRY.id = -1; window.__carryK = 0; REMOTE_TGT.clear(); fanReset(); },
    toppleFan: () => fanTopple(0, 1, false),
    state: () => ({ count: PROPS.length, carry: CARRY.id, moving: PROPS.filter(p => !p.rest || p.held).length, fan: { toppled: FAN.toppled, ang: +FAN.ang.toFixed(2), colOff: FAN.col ? !!FAN.col.off : null }, props: PROPS.map(p => [p.id, p.kind, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), p.rest ? 1 : 0, p.held ? 1 : 0]) })
  };
})();
