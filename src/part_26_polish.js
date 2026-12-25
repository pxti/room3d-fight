/* ================= PART 26 · POLISH: DUST PUFFS + POOLED SPARK / SPARKLE PARTICLES =================
   Small pooled world-space dust puffs for the local player so movement reads with weight:
   - light puff each footstep while walking / sprinting on a floor (not while crouched)
   - a wider ring of puffs + a faint floor ring on hard landings
   - a trail of puffs while rolling
   Plus one pooled additive GPU point cloud (single draw call, 160 preallocated particles, zero per-frame
   allocations) used by the combat / juice hooks for hit sparks, blocked-hit sparks, kill bursts, dust debris,
   healing sparkles and pickup/level-up glints. Exposed via window.__polish26 (dust / sparks / sparkle / burst / state).
   Landing also triggers the subtle screen dip pulse (screenFxPulse('land')). */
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

  /* ---------- pooled additive spark / sparkle points (single draw call, preallocated) ---------- */
  const SPARK_N = 160;
  const SP = [];
  let sparkBuilt = false, sparkPts = null, sparkGeo = null, sparkPos = null, sparkColA = null, sparkSizeA = null, sparkU = null;
  let sparkHead = 0, sparkActive = 0, sparkDirty = false;
  const sparkV2 = (typeof THREE !== 'undefined') ? new THREE.Vector2() : null;
  function buildSparks() {
    if (sparkBuilt) return; sparkBuilt = true;
    try {
      const stex = canvasTex(64, 64, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        const core = g.createRadialGradient(32, 32, 0, 32, 32, 30);
        core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.22, 'rgba(255,250,235,0.86)');
        core.addColorStop(0.52, 'rgba(255,235,200,0.28)'); core.addColorStop(1, 'rgba(255,220,180,0)');
        g.fillStyle = core; g.fillRect(0, 0, w, h);
        const star = (rot) => {
          g.save(); g.translate(32, 32); g.rotate(rot);
          const gr = g.createLinearGradient(0, 0, 30, 0);
          gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(255,248,230,0.5)'); gr.addColorStop(1, 'rgba(255,240,210,0)');
          g.fillStyle = gr;
          g.beginPath(); g.moveTo(0, -2.8); g.lineTo(30, 0); g.lineTo(0, 2.8); g.closePath(); g.fill();
          g.beginPath(); g.moveTo(0, -2.8); g.lineTo(-12, 0); g.lineTo(0, 2.8); g.closePath(); g.fill();
          g.restore();
        };
        star(0); star(Math.PI / 2); star(Math.PI / 4); star(-Math.PI / 4);
      });
      sparkPos = new Float32Array(SPARK_N * 3);
      sparkColA = new Float32Array(SPARK_N * 4);
      sparkSizeA = new Float32Array(SPARK_N);
      sparkGeo = new THREE.BufferGeometry();
      sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
      sparkGeo.setAttribute('aColor', new THREE.BufferAttribute(sparkColA, 4));
      sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(sparkSizeA, 1));
      sparkU = { tMap: { value: stex }, uScale: { value: 600 } };
      const sm = new THREE.ShaderMaterial({
        uniforms: sparkU,
        vertexShader: 'attribute vec4 aColor; attribute float aSize; varying vec4 vColor; uniform float uScale; void main(){ vColor = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aSize * uScale / max(0.22, -mv.z), 0.0, 44.0); }',
        fragmentShader: 'uniform sampler2D tMap; varying vec4 vColor; void main(){ vec4 t = texture2D(tMap, gl_PointCoord); gl_FragColor = vec4(vColor.rgb * t.rgb, vColor.a * t.a); }',
        transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false
      });
      sparkPts = new THREE.Points(sparkGeo, sm);
      sparkPts.frustumCulled = false; sparkPts.renderOrder = 4; sparkPts.visible = false;
      scene.add(sparkPts);
      for (let i = 0; i < SPARK_N; i++) SP.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.04, r: 1, g: 0.8, b: 0.4, grav: 3, drag: 1.6 });
    } catch (e) { sparkBuilt = true; sparkPts = null; }
  }
  function emitSpark(x, y, z, vx, vy, vz, life, size, r, g, b, grav, drag) {
    if (!sparkBuilt) buildSparks();
    if (!sparkPts) return;
    const i = sparkHead; sparkHead = (sparkHead + 1) % SPARK_N;
    const p = SP[i];
    if (!p.on) sparkActive++;
    p.on = true; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = life; p.max = life; p.size = size; p.r = r; p.g = g; p.b = b; p.grav = grav; p.drag = drag;
  }
  function updateSparks(dt) {
    if (!sparkPts) return;
    if (sparkActive <= 0 && !sparkDirty) return;
    let any = false;
    for (let i = 0; i < SPARK_N; i++) {
      const p = SP[i], j = i * 3, c = i * 4;
      if (!p.on) { sparkSizeA[i] = 0; sparkColA[c + 3] = 0; continue; }
      p.life -= dt;
      if (p.life <= 0) { p.on = false; sparkActive--; sparkSizeA[i] = 0; sparkColA[c + 3] = 0; continue; }
      any = true;
      p.vy -= p.grav * dt;
      const dr = 1 - p.drag * dt; if (dr < 0) dr = 0;
      p.vx *= dr; p.vz *= dr; if (p.grav >= 0) p.vy *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = p.life / p.max;
      const tw = 0.78 + 0.22 * Math.sin((p.max - p.life) * 34 + i * 1.7);
      const sz = p.size * (0.42 + 0.58 * (k < 0.45 ? k * 2.2 : 1)) * (0.85 + 0.15 * k);
      sparkPos[j] = p.x; sparkPos[j + 1] = p.y; sparkPos[j + 2] = p.z;
      sparkColA[c] = p.r; sparkColA[c + 1] = p.g; sparkColA[c + 2] = p.b;
      sparkColA[c + 3] = Math.min(1, k * 1.9) * tw;
      sparkSizeA[i] = sz;
    }
    sparkDirty = any;
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.aColor.needsUpdate = true;
    sparkGeo.attributes.aSize.needsUpdate = true;
    const worldVis = (typeof worldRoot === 'undefined' || !worldRoot || worldRoot.visible);
    sparkPts.visible = any && worldVis;
    if (any && sparkU && typeof renderer !== 'undefined' && renderer && typeof camera !== 'undefined' && camera) {
      try {
        renderer.getDrawingBufferSize(sparkV2);
        sparkU.uScale.value = Math.max(240, (sparkV2.y || 600) * 0.5 / Math.tan((camera.fov || 72) * 0.008726646));
      } catch (e) { }
    }
  }

  /* ---------- public pooled emitters (allocation-light, called per event) ---------- */
  function dustBurst(x, y, z, n, spd, s0, s1, dur, op, col) {
    if (!pool.length) build();
    const cc = col || floorCol();
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(1, n)) * 6.2832 + Math.random() * 0.7;
      const v = spd * (0.45 + Math.random() * 0.75);
      puff(x + Math.cos(a) * 0.08, y, z + Math.sin(a) * 0.08, Math.cos(a) * v, 0.22 + Math.random() * 0.5, Math.sin(a) * v,
        s0, s1 * (0.8 + Math.random() * 0.45), dur * (0.8 + Math.random() * 0.35), op * (0.75 + Math.random() * 0.35), cc);
    }
  }
  function sparkBurst(x, y, z, dx, dz, n, spd, col, heavy) {
    const L = Math.hypot(dx, dz);
    if (L > 0.001) { dx /= L; dz /= L; } else { dx = 0; dz = -1; }
    const rx = -dz, rz = dx;
    const hex = (col === undefined ? 0xffc070 : col) | 0;
    const r0 = ((hex >> 16) & 255) / 255, g0 = ((hex >> 8) & 255) / 255, b0 = (hex & 255) / 255;
    const hs = heavy ? 1.3 : 1;
    for (let i = 0; i < n; i++) {
      const side = (Math.random() * 2 - 1) * 1.9, up = 0.55 + Math.random() * 2.5, fwd = 0.4 + Math.random() * 1.3;
      const sp = spd * (0.55 + Math.random() * 0.7) * hs;
      const hot = Math.random();
      let r, g, b;
      if (hot < 0.34) { r = 1.0; g = 0.95; b = 0.80; }
      else { const k = 0.72 + hot * 0.4; r = r0; g = Math.min(1, g0 * k); b = Math.min(1, b0 * k * 0.85); }
      emitSpark(x + (Math.random() - 0.5) * 0.12, y + (Math.random() - 0.5) * 0.14, z + (Math.random() - 0.5) * 0.12,
        (dx * fwd + rx * side) * sp, up * sp * 0.62, (dz * fwd + rz * side) * sp,
        0.22 + Math.random() * (heavy ? 0.34 : 0.2), 0.018 + Math.random() * (heavy ? 0.026 : 0.015), r, g, b, 5.2, 2.2);
    }
  }
  function sparkleBurst(x, y, z, n, spread, rise, col) {
    const hex = (col === undefined ? 0xffe0a0 : col) | 0;
    const r0 = ((hex >> 16) & 255) / 255, g0 = ((hex >> 8) & 255) / 255, b0 = (hex & 255) / 255;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, rad = Math.random() * spread, y0 = (Math.random() - 0.5) * rise * 0.8;
      const out = 0.15 + Math.random() * 0.28;
      const white = Math.random() < 0.42;
      emitSpark(x + Math.cos(a) * rad, y + y0, z + Math.sin(a) * rad,
        Math.cos(a) * out, 0.35 + Math.random() * rise, Math.sin(a) * out,
        0.55 + Math.random() * 0.55, 0.018 + Math.random() * 0.022,
        white ? 1 : r0, white ? 1 : g0, white ? 0.94 : b0, -0.25, 1.2);
    }
  }

  function frame(dt) {
    if (!(dt > 0)) return; if (dt > 0.05) dt = 0.05;
    // update active puffs + sparks (runs even in menus so they always finish)
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i]; if (!p.on) continue;
      p.t += dt; const k = p.t / p.dur;
      if (k >= 1) { p.on = false; p.sp.visible = false; p.mat.opacity = 0; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= dt * 0.5; p.vx *= (1 - dt * 2.2); p.vz *= (1 - dt * 2.2);
      const s = p.s0 + (p.s1 - p.s0) * Math.sqrt(k);
      p.sp.position.set(p.x, p.y, p.z); p.sp.scale.set(s, s, 1);
      p.mat.opacity = p.op * Math.sin(Math.min(1, k * 1.15) * Math.PI) * (1 - k * 0.25);
    }
    updateSparks(dt);
    try {
      if (typeof playing === 'undefined' || !playing) { S.prevOnGround = true; return; }
      if (typeof window !== 'undefined' && window.__cutscene && window.__cutscene.active) { S.prevOnGround = player.onGround; return; }
      if (typeof window !== 'undefined' && ((window.__d4Stage && window.__d4Stage.active) || (window.__jazzyBoss && window.__jazzyBoss.state && window.__jazzyBoss.state().active))) {
        // still allow step dust inside the Jazzy field; skip only D4 cutscenes handled by __cutscene
      }
      const sp = Math.hypot(player.vx || 0, player.vz || 0);
      const grounded = !!player.onGround;
      // hard landing: puffs when we touch down with downward speed + screen dip pulse
      if (grounded && !S.prevOnGround) {
        const vy = S.prevVy || 0;
        if (vy < -2.4) {
          landing(vy);
          try {
            if (typeof sfx === 'function') {
              const lf = Math.min(1, Math.abs(vy) / 5.5);
              const lsurf = (typeof surfaceAt === 'function') ? surfaceAt(player.x, player.z) : 'wood';
              // dedicated landing: scaled 'land' thud + quiet surface foley tick layer (no pitched-down step)
              sfx('land', Math.min(0.95, 0.45 + 0.5 * lf));
              sfx('foot_' + lsurf, 0.18 + 0.30 * lf, 0.85, 0, { pan: 0, speed: 0.6 });
            }
          } catch (e) { }
          if (typeof screenFxPulse === 'function') screenFxPulse('land', Math.min(1, Math.abs(vy) / 6.0));
        }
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

  /* prewarm: build both pools during the loader; show() makes the point cloud visible for one warm frame so the
     spark shader + texture compile/upload up front (hide() restores the hidden state) */
  (window.__prewarm = window.__prewarm || []).push({
    run: function () {
      try { build(); } catch (e) { }
      try { buildSparks(); } catch (e) { }
    },
    show: function () { try { if (sparkPts) sparkPts.visible = true; } catch (e) { } },
    hide: function () { try { if (sparkPts && sparkActive <= 0) sparkPts.visible = false; } catch (e) { } }
  });

  window.__polish26 = {
    burst: function () { landing(5); return true; },
    dust: dustBurst,
    sparks: sparkBurst,
    sparkle: sparkleBurst,
    state: function () {
      let n = 0; for (let i = 0; i < pool.length; i++) if (pool[i].on) n++;
      return { puffs: n, pool: pool.length, sparks: sparkActive, sparkPool: SPARK_N };
    }
  };
})();
