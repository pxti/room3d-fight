/* ================= PART 41 - USABLE BED + MIDNIGHT AWAKENING + ANTIVIRUS DISC =================
   - Bed in the spawn room can be slept in ("E - SLEEP"). Without all 5 trophies it is a normal sleep
     (lie down, fade, wake next morning fully rested).
   - With all 5 trophies: inner monologue -> fade -> wake at 03:33 in a moonlit bedroom, all 5 desk
     trophies glowing, an "ANTIVIRUS" disc lying on the bed. Clicking/using the disc starts the void. */
(() => {
  'use strict';
  const W = window;
  const WS = (typeof WORLD_SCALE !== 'undefined') ? WORLD_SCALE : 1.25;
  const BED = { x: 1.12 * WS, z: -0.92 * WS, y: 0.58 * WS, eyeY: 0.68 * WS };
  const DISC_POS = { x: 1.02 * WS, y: 0.80, z: -1.30 * WS };
  const SLEEP = {
    mode: 'awake', busy: false, t: 0, special: false, midnightActive: false, discTaken: false,
    discG: null, discBtn: null, moon: null, nightSaved: null, lastPrompt: '', fadeEl: null, lineEl: null, cardEl: null,
    restPos: null, morningFlashT: 0
  };

  /* ---------- DOM overlays ---------- */
  function ensureDom() {
    if (SLEEP.fadeEl) return;
    try {
      const st = document.createElement('style'); st.id = 'bed-sleep-style';
      st.textContent =
        '#bed-fade{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:97;transition:opacity .8s ease}' +
        '#bed-mono{position:fixed;left:50%;bottom:16%;transform:translateX(-50%);width:min(86vw,880px);text-align:center;z-index:98;pointer-events:none;opacity:0;transition:opacity .6s ease;' +
        'font:italic 700 clamp(16px,2.1vw,27px)/1.4 Georgia,"Times New Roman",serif;color:#ffe9be;text-shadow:0 2px 12px #000,0 0 26px rgba(0,0,0,.9)}' +
        '#bed-mono.on{opacity:1}' +
        '#bed-card{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:98;pointer-events:none;opacity:0;transition:opacity .5s ease;' +
        'font:900 clamp(22px,4vw,46px)/1.1 Georgia,"Times New Roman",serif;letter-spacing:.22em;color:#fff;text-shadow:0 0 26px rgba(255,255,255,.55),0 4px 18px #000;text-align:center}' +
        '#bed-card.on{opacity:1}' +
        '#antivirus-disc-btn{position:fixed;left:50%;bottom:17%;transform:translate(-50%,0);z-index:96;display:none;padding:11px 22px;border-radius:999px;' +
        'border:1px solid rgba(255,255,255,.85);background:rgba(8,8,12,.82);color:#fff;font:800 12px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.22em;cursor:pointer;' +
        'box-shadow:0 0 22px rgba(200,225,255,.3),0 6px 20px rgba(0,0,0,.55);animation:advDiscPulse 1.8s ease-in-out infinite}' +
        '#antivirus-disc-btn.on{display:block}' +
        'body.bed-night #ui,body.bed-night #prog,body.bed-night #cas-wallet,body.bed-night #hint,body.bed-night #prompt{opacity:0!important;pointer-events:none!important}' +
        '#antivirus-disc-btn:hover{background:#fff;color:#000}' +
        '@keyframes advDiscPulse{0%,100%{box-shadow:0 0 18px rgba(200,225,255,.25),0 6px 20px rgba(0,0,0,.55)}50%{box-shadow:0 0 34px rgba(220,238,255,.65),0 6px 20px rgba(0,0,0,.55)}}';
      (document.head || document.documentElement).appendChild(st);
      SLEEP.fadeEl = document.createElement('div'); SLEEP.fadeEl.id = 'bed-fade'; document.body.appendChild(SLEEP.fadeEl);
      SLEEP.lineEl = document.createElement('div'); SLEEP.lineEl.id = 'bed-mono'; document.body.appendChild(SLEEP.lineEl);
      SLEEP.cardEl = document.createElement('div'); SLEEP.cardEl.id = 'bed-card'; document.body.appendChild(SLEEP.cardEl);
      const btn = document.createElement('button'); btn.id = 'antivirus-disc-btn'; btn.type = 'button'; btn.textContent = 'CLICK / E — TAKE THE ANTIVIRUS DISC';
      btn.addEventListener('click', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } takeDisc(); });
      btn.addEventListener('pointerdown', (e) => { try { e.stopPropagation(); } catch (er) { } });
      document.body.appendChild(btn); SLEEP.discBtn = btn;
    } catch (e) { }
  }
  function setFade(v, ms) { try { if (!SLEEP.fadeEl) return; SLEEP.fadeEl.style.transition = 'opacity ' + (ms == null ? 800 : ms) + 'ms ease'; SLEEP.fadeEl.style.opacity = String(v); } catch (e) { } }
  function setLine(txt) { try { if (!SLEEP.lineEl) return; SLEEP.lineEl.textContent = txt || ''; SLEEP.lineEl.classList.toggle('on', !!txt); } catch (e) { } }
  function setCard(txt) { try { if (!SLEEP.cardEl) return; SLEEP.cardEl.textContent = txt || ''; SLEEP.cardEl.classList.toggle('on', !!txt); } catch (e) { } }

  /* ---------- meta helpers ---------- */
  function meta() { try { return (W.__casino && W.__casino.M && W.__casino.M.meta) || null; } catch (e) { return null; } }
  function allFive() {
    const m = meta(); if (!m || !m.trophies) return false;
    return !!(m.trophies.d4 && m.trophies.prophet && m.trophies.sim && m.trophies.jazzy && m.trophies.red);
  }
  function endingDone() { const m = meta(); return !!(m && (m.ending === 'letbe' || m.ending === 'unplugged')); }

  /* ---------- antivirus disc mesh ---------- */
  function buildDisc() {
    if (SLEEP.discG) return SLEEP.discG;
    try {
      const g = new THREE.Group(); g.name = 'antivirusDisc'; g.visible = false;
      const discM = new THREE.MeshStandardMaterial({ color: 0xeef3fb, roughness: 0.16, metalness: 0.72, emissive: 0x9fb6d8, emissiveIntensity: 0.55, envMapIntensity: 1.2 });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.009, 32), discM); disc.rotation.x = 0.1; g.add(disc);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 8, 22), new THREE.MeshBasicMaterial({ color: 0x9fdcff, toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.007; g.add(ring);
      // paper sleeve underneath + "ANTIVIRUS" label card
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const c = cv.getContext('2d');
      c.fillStyle = '#eef2f8'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#111'; c.lineWidth = 6; c.strokeRect(8, 8, 240, 240);
      c.fillStyle = '#111'; c.font = '900 40px Arial'; c.textAlign = 'center'; c.fillText('ANTIVIRUS', 128, 100);
      c.font = '700 20px Arial'; c.fillText('REALITY RECOVERY DISC', 128, 140); c.font = '700 16px monospace'; c.fillText('01 / FINAL BUILD', 128, 176);
      c.beginPath(); c.arc(128, 206, 20, 0, Math.PI * 2); c.stroke();
      const tex = new THREE.CanvasTexture(cv); try { tex.encoding = THREE.sRGBEncoding; } catch (e) { }
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      label.rotation.x = -Math.PI / 2; label.rotation.z = 0.25; label.position.set(0, 0.001, 0); g.add(label);
      // soft glow sprite
      try {
        const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d'); const gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(220,238,255,.9)'); gr.addColorStop(1, 'rgba(180,210,255,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sp.scale.set(0.5, 0.5, 1); sp.position.y = 0.05; g.add(sp);
      } catch (e) { }
      // parent under livingG so it scales with the room; coordinates divided by WS if parent exists
      const parent = (typeof livingG !== 'undefined' && livingG) ? livingG : scene;
      if (parent === livingG) g.position.set(DISC_POS.x / WS, DISC_POS.y / WS, DISC_POS.z / WS); else g.position.set(DISC_POS.x, DISC_POS.y, DISC_POS.z);
      g.rotation.y = -0.35; parent.add(g); SLEEP.discG = g;
    } catch (e) { SLEEP.discG = null; }
    return SLEEP.discG;
  }

  /* ---------- midnight atmosphere ---------- */
  function applyMidnight(on) {
    if (on) {
      if (SLEEP.nightSaved) return;
      const saved = { lights: [], bg: null, fog: null, far: camera.far, fov: camera.fov };
      try {
        saved.bg = scene.background; saved.fog = scene.fog;
        scene.background = new THREE.Color(0x050814);
        if (scene.fog) { scene.fog = scene.fog.clone ? scene.fog.clone() : scene.fog; try { scene.fog.color.setHex(0x060a18); } catch (e) { } }
        scene.traverse((o) => {
          if (!o.isLight) return;
          if (o.isHemisphereLight || o.isAmbientLight || o.isDirectionalLight || o.isPointLight || o.isSpotLight) {
            saved.lights.push([o, o.intensity]);
            o.intensity *= (o.isHemisphereLight || o.isAmbientLight) ? 0.22 : 0.16;
          }
        });
        if (!SLEEP.moon) { SLEEP.moon = new THREE.DirectionalLight(0x7f9cff, 0); SLEEP.moon.position.set(-2.2, 3.2, -3.6); scene.add(SLEEP.moon); }
        SLEEP.moon.intensity = 0.55;
        try { if (typeof redOn !== 'undefined') { /* keep LEDs but dim via lights already saved */ } } catch (e) { }
        try { setLamp(false); } catch (e) { }
      } catch (e) { }
      SLEEP.nightSaved = saved;
      try { if (W.__trophyGlow) W.__trophyGlow(1.0); } catch (e) { }
      const d = buildDisc(); if (d) d.visible = !SLEEP.discTaken;
    } else {
      if (!SLEEP.nightSaved) return;
      try {
        for (const [o, v] of SLEEP.nightSaved.lights) { try { o.intensity = v; } catch (e) { } }
        scene.background = SLEEP.nightSaved.bg; scene.fog = SLEEP.nightSaved.fog; try { camera.far = SLEEP.nightSaved.far || camera.far; camera.fov = SLEEP.nightSaved.fov || 72; camera.updateProjectionMatrix(); } catch (e) { }
        if (SLEEP.moon) { SLEEP.moon.intensity = 0; }
      } catch (e) { }
      SLEEP.nightSaved = null;
      try { if (W.__trophyGlow) W.__trophyGlow(0); } catch (e) { }
      const d = SLEEP.discG; if (d) d.visible = false;
      try { if (SLEEP.discBtn) SLEEP.discBtn.classList.remove('on'); } catch (e) { }
    }
  }

  /* ---------- resolve the void sequence ---------- */
  function takeDisc() {
    if (!SLEEP.midnightActive || SLEEP.discTaken) return false;
    if (SLEEP.busy) return false;
    SLEEP.busy = true; SLEEP.mode = 'disc'; SLEEP.t = 0; SLEEP.discTaken = true;
    try { document.body.classList.remove('bed-night'); } catch (e) { }
    try { if (SLEEP.discBtn) SLEEP.discBtn.classList.remove('on'); } catch (e) { }
    try { setLine(''); setCard(''); } catch (e) { }
    try { if (typeof sfx === 'function') sfx('pickup', 0.8); } catch (e) { }
    // white flash, then hand off to part_42 (void)
    try {
      const fl = document.createElement('div'); fl.id = 'bed-whiteflash';
      fl.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:130;pointer-events:none;opacity:1;transition:opacity .65s ease';
      document.body.appendChild(fl); requestAnimationFrame(() => { try { fl.style.opacity = '0'; } catch (e) { } }); setTimeout(() => { try { fl.remove(); } catch (e) { } }, 900);
    } catch (e) { }
    try { if (typeof screenFxPulse === 'function') screenFxPulse('flash', 1.5); } catch (e) { }
    try { setFade(0, 10); } catch (e) { }
    setTimeout(() => {
      try {
        SLEEP.busy = false; SLEEP.mode = 'void';
        const d = SLEEP.discG; if (d) d.visible = false;
        if (typeof W.__voidBegin === 'function') W.__voidBegin();
        else { SLEEP.midnightActive = false; applyMidnight(false); SLEEP.mode = 'awake'; }
      } catch (e) { SLEEP.busy = false; SLEEP.mode = 'awake'; }
    }, 420);
    return true;
  }

  /* ---------- sleep flow ---------- */
  function startSleep() {
    if (SLEEP.busy || SLEEP.mode !== 'awake') return false;
    try {
      if (typeof playing !== 'undefined' && !playing) return false;
      if (W.__cutscene && W.__cutscene.active) return false;
      if (W.__casino && W.__casino.CS && (W.__casino.CS.inCasino || W.__casino.CS.modal)) return false;
      if (W.__gladTheOne && W.__gladTheOne.active && W.__gladTheOne.active()) return false;
    } catch (e) { return false; }
    ensureDom();
    SLEEP.busy = true; SLEEP.t = 0; SLEEP.special = allFive() && !endingDone();
    SLEEP.mode = SLEEP.special ? 'lying' : 'normal';
    try { document.body.classList.add('bed-night'); } catch (e) { }
    SLEEP.restPos = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
    try { for (const k in keys) keys[k] = false; } catch (e) { }
    try { player.vx = 0; player.vz = 0; player.vy = 0; } catch (e) { }
    try { if (typeof showToast === 'function') showToast('', false); } catch (e) { }
    if (SLEEP.special) {
      // lie down + inner monologue
      setLine('');
      setTimeout(() => { try { if (SLEEP.mode === 'lying') setLine('I made a mistake. Something is not right here, and I feel like that cable is the key..'); } catch (e) { } }, 700);
      try { if (typeof sfx === 'function') sfx('bed', 0.5); } catch (e) { }
    } else {
      setFade(1, 900);
      setLine('RESTING...');
    }
    return true;
  }
  function wakeMorning() {
    // called by part_44 endings (and normal sleep): restore day room + put player back beside the bed
    ensureDom();
    SLEEP.busy = false; SLEEP.mode = 'awake'; SLEEP.midnightActive = false; SLEEP.special = false; SLEEP.discTaken = false; SLEEP.t = 0;
    applyMidnight(false);
    try { document.body.classList.remove('bed-night'); } catch (e) { }
    try { setLine(''); setCard(''); setFade(0, 10); } catch (e) { }
    try { if (SLEEP.discBtn) SLEEP.discBtn.classList.remove('on'); } catch (e) { }
    const px = 0.18 * WS, pz = -0.88 * WS;
    try { player.x = px; player.z = pz; player.y = 0; player.yaw = 2.95; player.pitch = -0.04; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; } catch (e) { }
    try { if (typeof FIGHT !== 'undefined' && FIGHT) { FIGHT.hp = (typeof maxHpVal === 'function') ? maxHpVal() : 300; FIGHT.en = 100; FIGHT.dead = false; FIGHT.downed = false; } } catch (e) { }
    try { if (typeof W.__trophyGlow === 'function') W.__trophyGlow(0); } catch (e) { }
  }
  function clearMidnight() { SLEEP.midnightActive = false; SLEEP.busy = false; SLEEP.mode = 'awake'; SLEEP.special = false; try { document.body.classList.remove('bed-night'); } catch (e) { } applyMidnight(false); }

  /* bed proximity helpers */
  function nearBed() {
    if (typeof player === 'undefined' || !player) return false;
    if (player.y > 0.9) return false;
    return Math.hypot(player.x - BED.x, player.z - BED.z) < 1.75;
  }
  function lookingAtBed() {
    try { return (typeof lookingAt === 'function') ? lookingAt(BED.x, 0.55 * WS, BED.z, 0.15) : true; } catch (e) { return true; }
  }
  function onBedPrompt() { return SLEEP.mode === 'awake' && !SLEEP.busy && nearBed() && !SLEEP.midnightActive && (!(typeof promptText !== 'undefined' && promptText) || SLEEP.lastPrompt); }

  /* ---------- use hook ---------- */
  const prevUse = (typeof doUse === 'function') ? doUse : null;
  const __bedUse = function () {
    if (SLEEP.busy) return true;
    if (SLEEP.midnightActive) {
      if (nearBed()) { if (takeDisc()) return true; }
    }
    if (SLEEP.mode === 'awake' && nearBed() && !(W.__cutscene && W.__cutscene.active)) {
      if (startSleep()) return true;
    }
    return prevUse ? prevUse.apply(this, arguments) : false;
  };
  try { doUse = __bedUse; } catch (e) { }
  try { if (W.__room) W.__room.use = __bedUse; } catch (e) { }

  /* ---------- per-frame tick + prompt override ---------- */
  function tick(dt) {
    if (!(dt > 0)) dt = 0.016; if (dt > 0.08) dt = 0.08;
    if (SLEEP.mode === 'normal') {
      SLEEP.t += dt;
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      if (SLEEP.t > 1.15 && SLEEP.t < 2.15) { try { setLine(''); } catch (e) { } }
      if (SLEEP.t >= 2.25 && !SLEEP._woke) {
        SLEEP._woke = true;
        try { if (typeof FIGHT !== 'undefined' && FIGHT) { FIGHT.hp = (typeof maxHpVal === 'function') ? maxHpVal() : 300; FIGHT.en = 100; } } catch (e) { }
        try { document.body.classList.remove('bed-night'); } catch (e) { }
        try { setCard('MORNING'); } catch (e) { }
      }
      if (SLEEP.t >= 2.7 && SLEEP._woke && !SLEEP._woke2) { SLEEP._woke2 = true; try { setFade(0, 900); } catch (e) { } }
      if (SLEEP.t >= 3.9) {
        SLEEP.mode = 'awake'; SLEEP.busy = false; SLEEP._woke = false; SLEEP._woke2 = false; SLEEP.t = 0;
        try { setCard(''); setLine(''); setFade(0, 10); } catch (e) { }
        try { if (typeof showToast === 'function') showToast('RESTED · FULLY HEALED', false); } catch (e) { }
      }
      return;
    }
    if (SLEEP.mode === 'lying') {
      SLEEP.t += dt;
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      // lower camera onto the pillow and look at the ceiling
      const k = Math.min(1, SLEEP.t / 1.25), e = k * k * (3 - 2 * k);
      try {
        const px = player.x + (BED.x - player.x) * e * 0.45, pz = player.z + (BED.z - 0.35 - player.z) * e * 0.45;
        const py = 1.62 + (BED.eyeY - 0.18 - 1.62) * e;
        camera.position.set(px, py, pz);
        camera.rotation.set(player.pitch * (1 - e) + 0.55 * e, player.yaw * (1 - e) + (-Math.PI * 0.5) * e, 0.28 * e, 'YXZ');
      } catch (e2) { }
      if (SLEEP.t >= 3.0 && !SLEEP._fade1) { SLEEP._fade1 = true; try { setFade(1, 850); } catch (e) { } }
      if (SLEEP.t >= 4.0 && !SLEEP._toMid) {
        SLEEP._toMid = true;
        SLEEP.mode = 'midnight'; SLEEP.busy = false; SLEEP.t = 0; SLEEP.midnightActive = true; SLEEP._fade1 = false; SLEEP._toMid = false; SLEEP.discTaken = false;
        try { setLine(''); } catch (e) { }
        applyMidnight(true);
        // put the player sitting up on the edge of the bed facing the room
        try { document.body.classList.add('bed-night'); player.x = BED.x - 0.62 * WS; player.z = BED.z + 0.15 * WS; player.y = 0; player.yaw = 2.78; player.pitch = -0.10; player.vx = 0; player.vz = 0; } catch (e) { }
        try { setFade(0, 1200); } catch (e) { }
        try { setCard('03:33 AM'); } catch (e) { }
        setTimeout(() => { try { if (SLEEP.mode === 'midnight') setCard(''); } catch (e) { } }, 2200);
      }
      return;
    }
    if (SLEEP.mode === 'midnight') {
      try {
        if (SLEEP.discG && !SLEEP.discTaken) { SLEEP.discG.rotation.y += dt * 0.35; }
      } catch (e) { }
      // toggle disc button when near bed
      try { if (SLEEP.discBtn) SLEEP.discBtn.classList.toggle('on', !SLEEP.busy && !SLEEP.discTaken && nearBed()); } catch (e) { }
      return;
    }
    if (SLEEP.mode === 'disc' || SLEEP.mode === 'void') return;

    // awake: prompt override for bed / disc
    try {
      if (typeof playing !== 'undefined' && playing) {
        if (SLEEP.midnightActive) {
          if (nearBed() && !SLEEP.discTaken) {
            const txt = (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP — TAKE THE ANTIVIRUS DISC' : 'E — TAKE THE ANTIVIRUS DISC';
            if (promptText !== txt) { promptText = txt; const el = document.getElementById('prompt'); if (el) { el.textContent = txt; el.classList.add('show'); } }
            SLEEP.lastPrompt = txt;
          } else if (SLEEP.lastPrompt && promptText === SLEEP.lastPrompt) {
            promptText = ''; const el = document.getElementById('prompt'); if (el) el.classList.remove('show'); SLEEP.lastPrompt = '';
          }
        } else if (nearBed() && lookingAtBed() && !(typeof promptText !== 'undefined' && promptText && promptText !== SLEEP.lastPrompt)) {
          const txt = (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP USE — SLEEP' : 'E — SLEEP';
          if (promptText !== txt) { promptText = txt; const el = document.getElementById('prompt'); if (el) { el.textContent = txt; el.classList.add('show'); } }
          SLEEP.lastPrompt = txt;
        } else if (SLEEP.lastPrompt && promptText === SLEEP.lastPrompt) {
          promptText = ''; const el = document.getElementById('prompt'); if (el) el.classList.remove('show'); SLEEP.lastPrompt = '';
        }
      }
    } catch (e) { }
  }
  try { frameHooks.push(tick); } catch (e) { }

  // synth 'bed' sound if missing via part_09 sfx case? use generic door/heal fallback handled by sfx ignoring unknown
  ensureDom();

  W.__bedSleep = {
    state: () => ({ mode: SLEEP.mode, busy: SLEEP.busy, special: SLEEP.special, midnight: SLEEP.midnightActive, discTaken: SLEEP.discTaken, nearBed: nearBed(), allFive: allFive() }),
    start: startSleep, takeDisc, wakeMorning, clearMidnight,
    makeMidnight: () => { SLEEP.midnightActive = true; applyMidnight(true); return true; },
    restore: () => { applyMidnight(false); SLEEP.midnightActive = false; SLEEP.busy = false; SLEEP.mode = 'awake'; SLEEP.special = false; SLEEP._woke = false; SLEEP._woke2 = false; SLEEP._fade1 = false; SLEEP._toMid = false; try { document.body.classList.remove('bed-night'); setLine(''); setCard(''); setFade(0, 10); } catch (e) { } },
    bed: BED, discPos: DISC_POS,
    debug: {
      skipToMidnight: () => {
        if (SLEEP.mode !== 'lying') { ensureDom(); if (!startSleep()) { SLEEP.busy = true; SLEEP.mode = 'lying'; SLEEP.special = true; SLEEP.t = 0; } }
        if (SLEEP.mode === 'normal' || (SLEEP.mode === 'lying' && !SLEEP.special)) {
          SLEEP.special = true; SLEEP.mode = 'lying'; SLEEP._woke = false; SLEEP._woke2 = false; SLEEP._fade1 = false; SLEEP._toMid = false;
          try { document.body.classList.add('bed-night'); setCard(''); setLine(''); setFade(0, 10); } catch (e) { }
        }
        SLEEP.t = 3.95; return SLEEP.mode;
      },
      finishMidnight: () => { SLEEP.mode = 'awake'; SLEEP.busy = false; SLEEP.midnightActive = true; applyMidnight(true); try { setLine(''); setCard(''); setFade(0, 10); } catch (e) { } return true; }
    }
  };
  // pre-create the moon light at boot with 0 intensity so entering the midnight scene never changes the light count
  try { SLEEP.moon = new THREE.DirectionalLight(0x7f9cff, 0); SLEEP.moon.position.set(-2.2, 3.2, -3.6); scene.add(SLEEP.moon); } catch (e) { }
})();
