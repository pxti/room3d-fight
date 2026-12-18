/* ================= PART 26 · POLISH: FOOTSTEP DUST, LANDING DUST, ROLL DUST =================
   Small pooled world-space dust puffs for the local player so movement reads with weight:
   - light puff each footstep while walking / sprinting on a floor (not while crouched)
   - a wider ring of puffs + a faint floor ring on hard landings
   - a trail of puffs while rolling
   One frame hook, zero per-frame allocations. Exposes window.__polish26 for tests. */
(function initPolish26() {
  const N = 30;
  const pool = [];
  let head = 0, built = false, tex = null;
  const S = { prevOnGround: true, prevVy: 0, stepT: 0, stepSide: 1, prevRoll: false, moving: 0 };

  function build() {
    if (built) return; built = true;
    try {
      tex = canvasTex(64, 64, (g) => {
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.42)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      });
      for (let i = 0; i < N; i++) {
        const m = new THREE.SpriteMaterial({ map: tex, color: 0xd9cdb8, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(m); sp.visible = false; sp.renderOrder = 3; scene.add(sp);
        pool.push({ sp, mat: m, on: false, t: 0, dur: 0.5, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.12, s1: 0.55, op: 0.4 });
      }
    } catch (e) { built = true; }
  }
  function puff(x, y, z, vx, vy, vz, s0, s1, dur, op, col) {
    if (!pool.length) build();
    if (!pool.length) return;
    const p = pool[head++ % pool.length];
    p.on = true; p.t = 0; p.dur = dur; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.s0 = s0; p.s1 = s1; p.op = op;
    p.mat.color.setHex(col || 0xd9cdb8); p.mat.opacity = op;
    p.sp.position.set(x, y, z); p.sp.scale.set(s0, s0, 1); p.sp.visible = true;
  }
  function floorCol() {
    let c = 0xd8ccb4;
    try { if (typeof surfaceAt === 'function') { const s = surfaceAt(player.x, player.z); if (s === 'carpet') c = 0xcfc8bc; else if (s === 'tile') c = 0xe6e6e2; else if (s === 'out') c = 0xbfc7b4; } } catch (e) { }
    return c;
  }
  function step() {
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    const side = S.stepSide; S.stepSide = -S.stepSide;
    const col = floorCol();
    const bx = player.x + rx * 0.12 * side - fx * 0.05, bz = player.z + rz * 0.12 * side - fz * 0.05;
    puff(bx, player.y + 0.06, bz, -fx * 0.5 + rx * 0.35 * side, 0.45, -fz * 0.5 + rz * 0.35 * side, 0.10, 0.42, 0.42, 0.26, col);
    puff(bx - fx * 0.09, player.y + 0.05, bz - fz * 0.09, -fx * 0.8, 0.3, -fz * 0.8, 0.06, 0.26, 0.3, 0.18, col);
  }
  function landing(vy) {
    const col = floorCol(), f = Math.min(1, Math.abs(vy) / 5.5);
    const n = 4 + Math.round(4 * f);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + 0.3, sp = 1.4 + Math.random() * 1.2 * f;
      puff(player.x + Math.cos(a) * 0.22, player.y + 0.06, player.z + Math.sin(a) * 0.22, Math.cos(a) * sp, 0.5, Math.sin(a) * sp, 0.16, 0.75 + 0.5 * f, 0.6, 0.32 + 0.12 * f, col);
    }
  }
  function frame(dt) {
    if (!(dt > 0)) return; if (dt > 0.05) dt = 0.05;
    // update active puffs (runs even in menus so they always finish)
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i]; if (!p.on) continue;
      p.t += dt; const k = p.t / p.dur;
      if (k >= 1) { p.on = false; p.sp.visible = false; p.mat.opacity = 0; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= dt * 0.5; p.vx *= (1 - dt * 2.2); p.vz *= (1 - dt * 2.2);
      const s = p.s0 + (p.s1 - p.s0) * Math.sqrt(k);
      p.sp.position.set(p.x, p.y, p.z); p.sp.scale.set(s, s, 1);
      p.mat.opacity = p.op * Math.sin(Math.min(1, k * 1.15) * Math.PI) * (1 - k * 0.25);
    }
    try {
      if (typeof playing === 'undefined' || !playing) { S.prevOnGround = true; return; }
      if (typeof window !== 'undefined' && window.__cutscene && window.__cutscene.active) { S.prevOnGround = player.onGround; return; }
      if (typeof window !== 'undefined' && ((window.__d4Stage && window.__d4Stage.active) || (window.__jazzyBoss && window.__jazzyBoss.state && window.__jazzyBoss.state().active))) {
        // still allow step dust inside the Jazzy field; skip only D4 cutscenes handled by __cutscene
      }
      const sp = Math.hypot(player.vx || 0, player.vz || 0);
      const grounded = !!player.onGround;
      // hard landing: puffs when we touch down with downward speed
      if (grounded && !S.prevOnGround) {
        const vy = S.prevVy || 0;
        if (vy < -2.4) { landing(vy); try { if (typeof sfx === 'function') sfx('step_' + (typeof surfaceAt === 'function' ? surfaceAt(player.x, player.z) : 'wood'), Math.min(0.9, 0.45 + Math.abs(vy) * 0.06), 0.8); } catch (e) { } }
      }
      // roll: short dust trail
      const rolling = (typeof MOVE !== 'undefined' && MOVE && MOVE.rollT > 0);
      if (rolling && !S.prevRoll) {
        const col = floorCol(), fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
        for (let i = 0; i < 4; i++) puff(player.x - fx * 0.2 + (Math.random() - 0.5) * 0.3, player.y + 0.07, player.z - fz * 0.2 + (Math.random() - 0.5) * 0.3, -fx * (1.1 + i * 0.2), 0.6, -fz * (1.1 + i * 0.2), 0.12, 0.55, 0.55, 0.26, col);
      }
      S.prevRoll = rolling;
      // footsteps
      if (grounded && !rolling && sp > 1.4) {
        S.stepT -= dt * (sp * 1.09 + 0.35);
        if (S.stepT <= 0) { S.stepT = 1; if (!(typeof MOVE !== 'undefined' && MOVE && MOVE.crouch > 0.5)) step(); }
      } else if (!grounded || sp < 0.3) S.stepT = Math.min(S.stepT, 0.3);
      S.prevOnGround = grounded; S.prevVy = player.vy || 0;
    } catch (e) { }
  }
  frameHooks.push(frame);
  window.__polish26 = {
    burst: function () { landing(5); return true; },
    state: function () { let n = 0; for (let i = 0; i < pool.length; i++) if (pool[i].on) n++; return { puffs: n, pool: pool.length }; }
  };
})();
