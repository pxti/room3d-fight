/* ================= PART 45 · THE LETTER, THE SKETCHING DOG, THE HUMMING GLASS =================
   - 30 s after spawning in, a letter appears on the spawn-room (bedroom) door (both faces of the cream door).
   - Its text evolves with the trophies on the account:
       0 trophies          : mom's note (inspect the tv, feed jazzy)
       prophet trophy      : "John Fbi" note (little brother's illegal roblox hacks -> smash his monitor)
       d4 trophy           : koteltancos note (the casino that just opened in.. your pantry) [casino gate lives in part_29]
       jazzy trophy        : no letter at all (the SIM encounter is on its own; glass hums when close with the other 4)
       red trophy          : "you need to-" (cut off)
   - With the red trophy (and no jazzy trophy) the first time you are back in the living room, Jazzy is standing on
     two legs at the spawn-room door scribbling on paper; he notices you and drops back to being a normal dog.
   - With all 4 other trophies (sim not yet earned), the sliding glass door hums quietly when you are right next to it.
*/
(() => {
  'use strict';
  const W = window, WS = (typeof WORLD_SCALE !== 'undefined') ? WORLD_SCALE : 1.25;
  const $ = (s) => document.querySelector(s);

  function metaNow() {
    try { if (W.__meta && typeof W.__meta.state === 'function') return W.__meta.state(); } catch (e) { }
    return null;
  }
  function avMode() { try { return !!(typeof W.__antivirusMode === 'function' && W.__antivirusMode()); } catch (e) { return false; } }
  function trophiesNow() {
    const m = metaNow(); return (m && m.trophies) || { prophet: false, d4: false, sim: false, jazzy: false, red: false };
  }
  function anyTrophies(t) { return !!(t && (t.prophet || t.d4 || t.sim || t.jazzy || t.red)); }
  function otherStagesBusy() {
    try { const CS = W.__casino && W.__casino.CS; if (CS && (CS.inCasino || CS.inMine || CS.modal || CS.stationMode)) return true; } catch (e) { }
    try { if (W.__bossStage && W.__bossStage.active) return true; } catch (e) { }
    try { const d4 = W.__d4Stage; if (d4 && (d4.active || (d4.cutActive && d4.cutActive()))) return true; } catch (e) { }
    try { if (W.__cutscene && W.__cutscene.active) return true; } catch (e) { }
    try { const st = W.__gladiatorStory && W.__gladiatorStory.state && W.__gladiatorStory.state(); if (st && st.active) return true; } catch (e) { }
    try { const jb = W.__jazzyBoss; if (jb && jb.state && jb.state().active) return true; } catch (e) { }
    try { const ss = W.__sim && W.__sim.S; if (ss && ss.phase && ss.phase !== 'off') return true; } catch (e) { }
    try { const vt = W.__void; if (vt && vt.state) { const v = vt.state(); if (v && v.active) return true; } } catch (e) { }
    try { if (W.__theOne && W.__theOne.active && W.__theOne.active()) return true; } catch (e) { }
    try { const bs = W.__bedSleep && W.__bedSleep.state && W.__bedSleep.state(); if (bs && (bs.busy || bs.midnight || bs.mode !== 'awake')) return true; } catch (e) { }
    try { if (W.__ending && W.__ending.state && W.__ending.state().active) return true; } catch (e) { }
    try { if (typeof document !== 'undefined' && document.body.classList.contains('ending-cine')) return true; } catch (e) { }
    return false;
  }
  function gameLive() { try { return typeof playing !== 'undefined' && playing && W.__boot && W.__boot.done; } catch (e) { return false; } }
  function metaAudio() {
    try {
      const c = (typeof audioCtx === 'function') ? audioCtx() : null;
      if (c && typeof AUDIO !== 'undefined' && AUDIO && AUDIO.ready) return { c, out: AUDIO.master || c.destination };
    } catch (e) { }
    return null;
  }
  function paperNoise(vol, dur, f0, f1, delay, q) {
    try {
      const A = metaAudio(); if (!A) return; const c = A.c, t = c.currentTime + (delay || 0);
      if (!paperNoise._buf) { const len = Math.floor(c.sampleRate * 1.0), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; paperNoise._buf = b; }
      const s = c.createBufferSource(); s.buffer = paperNoise._buf; s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(f0 || 2400, t); f.frequency.exponentialRampToValueAtTime(f1 || 1200, t + dur); f.Q.value = q || 1.2;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0004, vol || 0.08), t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(A.out); s.start(t); s.stop(t + dur + 0.05);
    } catch (e) { }
  }

  /* =========================================================================================
     A. THE LETTER ON THE SPAWN-ROOM DOOR
     ========================================================================================= */
  const LETTER = { started: false, t: 0, spawned: false, open: false, variant: '', t0: (typeof performance !== 'undefined' ? performance.now() : Date.now()), trophyT: 0, trophies: null };
  const DELAY_SEC = 30;
  const NOTE = {
    mom: { body: 'you should totally inspect the tv! i just saw a crazy program earlier! oh dont forget to give jazzy a truck load of food!', sig: '- mom', cls: '' },
    fbi: { body: 'heallo saar this is fbi. we caught wind of your little brother using illegal roblox hacks and for that we demand you go in his room and smash his monitor at once!', sig: '- John Fbi', cls: '' },
    casino: { body: "yo have you heard of this new casino that just opened in.. your pantry? anyways.. i'll be in here this is sick!", sig: '- koteltancos', cls: '' },
    red: { body: 'you need to-', sig: '', cls: 'cut' }
  };
  function letterVariant(t) {
    if (!t) return 'mom';
    if (t.jazzy) return '';
    if (t.red) return 'red';
    if (t.d4) return 'casino';
    if (t.prophet) return 'fbi';
    return 'mom';
  }

  /* ---------- DOM: note modal ---------- */
  let modalEl = null, paperEl = null, bodyEl = null, sigEl = null, hintEl = null;
  function ensureLetterDom() {
    if (modalEl) return;
    try {
      const st = document.createElement('style'); st.id = 'letter-style';
      st.textContent =
        'body.letter-open #prompt,body.letter-open #hint,body.letter-open #crosshair,body.letter-open #interact-btn,body.letter-open #emote-btn{opacity:0!important;pointer-events:none!important}' +
        '#letter-modal{position:fixed;inset:0;z-index:2147480100;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 45%,rgba(15,12,10,.55) 0%,rgba(0,0,0,.82) 75%);cursor:pointer;font-family:"Segoe Print","Bradley Hand","Comic Sans MS","Chalkboard SE",cursive,sans-serif}' +
        '#letter-modal.on{display:flex}' +
        '#letter-paper{position:relative;width:min(88vw,580px);padding:46px 46px 30px;box-sizing:border-box;background:linear-gradient(172deg,#fdf6e4 0%,#f4e7c9 55%,#e9d7b1 100%);color:#2b2318;box-shadow:0 26px 80px rgba(0,0,0,.75),inset 0 0 70px rgba(150,110,60,.22);border-radius:2px;border:1px solid rgba(120,90,50,.4);transform:rotate(-1.3deg);animation:ltIn .28s cubic-bezier(.2,1.2,.3,1) both}' +
        '@keyframes ltIn{from{opacity:0;transform:rotate(-4deg) translateY(28px) scale(.92)}to{opacity:1;transform:rotate(-1.3deg) translateY(0) scale(1)}}' +
        '#letter-paper::before{content:"";position:absolute;inset:11px;border:1px dashed rgba(120,90,50,.30);pointer-events:none;border-radius:1px}' +
        '#letter-paper::after{content:"";position:absolute;left:0;right:0;bottom:0;height:34px;background:repeating-linear-gradient(-45deg,rgba(90,66,36,.07) 0 6px,transparent 6px 12px);pointer-events:none;border-radius:0 0 2px 2px}' +
        '#letter-paper .lt-pin{position:absolute;top:-13px;left:50%;width:26px;height:26px;margin-left:-13px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ff9a9a,#c21f2a 58%,#6b0a11 100%);box-shadow:0 4px 8px rgba(0,0,0,.55),inset -2px -3px 4px rgba(0,0,0,.35);z-index:2}' +
        '#letter-paper .lt-body{position:relative;z-index:1;font-size:clamp(18px,2.15vw,25px);line-height:1.62;letter-spacing:.01em;white-space:pre-wrap;word-break:break-word;text-shadow:0 1px 0 rgba(255,255,255,.5)}' +
        '#letter-paper .lt-sig{position:relative;z-index:1;display:block;text-align:right;margin-top:16px;font-size:clamp(19px,2.2vw,26px);font-weight:700;transform:rotate(-2deg)}' +
        '#letter-paper.cut .lt-body{display:inline-block;position:relative;padding-right:46px}' +
        '#letter-paper.cut .lt-body::after{content:"";position:absolute;right:0;top:50%;width:38px;height:4px;margin-top:-2px;background:linear-gradient(90deg,#2b2318 0%,rgba(43,35,24,.55) 55%,transparent 100%);transform:rotate(-7deg);border-radius:2px;box-shadow:6px 7px 0 -1px rgba(43,35,24,.45)}' +
        '#letter-paper .lt-hint{position:relative;z-index:1;display:block;margin-top:24px;text-align:center;font:700 10px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.34em;color:#8b7754;text-transform:uppercase}';
      (document.head || document.documentElement).appendChild(st);
      modalEl = document.createElement('div'); modalEl.id = 'letter-modal';
      modalEl.innerHTML = '<div id="letter-paper"><i class="lt-pin"></i><div class="lt-body"></div><span class="lt-sig"></span><span class="lt-hint">click / E — put it back</span></div>';
      document.body.appendChild(modalEl);
      paperEl = modalEl.querySelector('#letter-paper'); bodyEl = modalEl.querySelector('.lt-body'); sigEl = modalEl.querySelector('.lt-sig'); hintEl = modalEl.querySelector('.lt-hint');
      modalEl.addEventListener('mousedown', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } closeLetter(); });
    } catch (e) { }
  }

  /* ---------- 3D letter (both sides of the cream door, rides on the hinged pivot) ---------- */
  let letterA = null, letterB = null, letterMat = null, letterSpriteA = null, letterSpriteB = null;
  function letterTexture() {
    try {
      const c = document.createElement('canvas'); c.width = 256; c.height = 176; const x = c.getContext('2d');
      x.fillStyle = '#f6eedb'; x.fillRect(0, 0, 256, 176);
      const g = x.createLinearGradient(0, 0, 0, 176); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(140,110,70,.22)'); x.fillStyle = g; x.fillRect(0, 0, 256, 176);
      x.strokeStyle = 'rgba(120,95,60,.18)'; x.lineWidth = 1; for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(18, 46 + i * 17); x.lineTo(238, 46 + i * 17); x.stroke(); }
      x.strokeStyle = 'rgba(50,40,30,.72)'; x.lineWidth = 2.4; x.lineCap = 'round';
      const rows = [[28, 40, 200], [28, 56, 224], [28, 72, 170], [28, 88, 212], [28, 104, 190], [28, 120, 140], [132, 148, 96]];
      for (let r = 0; r < rows.length; r++) {
        const [x0, y, x1] = rows[r]; x.beginPath(); let px = x0; x.moveTo(px, y + (r % 2 ? 1 : -1));
        while (px < x1) { px += 4 + Math.random() * 9; x.lineTo(px, y + (Math.random() - 0.5) * 4.5); }
        x.stroke();
      }
      // red wax seal + tiny heart
      x.fillStyle = '#b81f2b'; x.beginPath(); x.arc(214, 148, 15, 0, 6.3); x.fill(); x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(209, 143, 5, 0, 6.3); x.fill();
      const t = new THREE.CanvasTexture(c); try { t.colorSpace = THREE.SRGBColorSpace; } catch (e) { } return t;
    } catch (e) { return null; }
  }
  function buildLetterMesh() {
    try {
      if (!DOOR || !DOOR.pivot) return;
      const tex = letterTexture();
      letterMat = new THREE.MeshStandardMaterial({ map: tex, color: 0xe8dcc2, roughness: 0.9, metalness: 0.0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.07, side: THREE.DoubleSide });
      const geo = new THREE.PlaneGeometry(0.215, 0.148);
      letterA = new THREE.Mesh(geo, letterMat); // bedroom (spawn room) side of the door
      letterA.position.set(0.44, 1.17, -0.034); letterA.rotation.set(0, Math.PI, 0.055); letterA.visible = false; DOOR.pivot.add(letterA);
      letterB = new THREE.Mesh(geo, letterMat); // living room side
      letterB.position.set(0.44, 1.17, 0.034); letterB.rotation.set(0, 0, -0.055); letterB.visible = false; DOOR.pivot.add(letterB);
      // tiny highlight halo so the paper catches the eye across the room
      try {
        const sc = document.createElement('canvas'); sc.width = sc.height = 64; const sx = sc.getContext('2d'); const sg = sx.createRadialGradient(32, 32, 0, 32, 32, 32); sg.addColorStop(0, 'rgba(255,240,190,.55)'); sg.addColorStop(0.5, 'rgba(255,225,160,.16)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = sg; sx.fillRect(0, 0, 64, 64);
        const ht = new THREE.CanvasTexture(sc);
        const mk = () => new THREE.Sprite(new THREE.SpriteMaterial({ map: ht, color: 0xffe9b0, transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        letterSpriteA = mk(); letterSpriteA.position.set(0.44, 1.17, -0.045); letterSpriteA.scale.set(0.42, 0.34, 1); letterSpriteA.visible = false; DOOR.pivot.add(letterSpriteA);
        letterSpriteB = mk(); letterSpriteB.position.set(0.44, 1.17, 0.045); letterSpriteB.scale.set(0.42, 0.34, 1); letterSpriteB.visible = false; DOOR.pivot.add(letterSpriteB);
      } catch (e) { }
    } catch (e) { console.warn('[letter] build', e); }
  }
  function setLetterVisible(on) {
    try { if (letterA) letterA.visible = on; if (letterB) letterB.visible = on; if (letterSpriteA) letterSpriteA.visible = on; if (letterSpriteB) letterSpriteB.visible = on; } catch (e) { }
  }
  const _lv = new THREE.Vector3();
  function letterWorldPositions() {
    const out = [];
    try {
      if (letterA && letterA.visible) { letterA.getWorldPosition(_lv); out.push({ x: _lv.x, y: _lv.y, z: _lv.z }); }
      if (letterB && letterB.visible) { letterB.getWorldPosition(_lv); out.push({ x: _lv.x, y: _lv.y, z: _lv.z }); }
    } catch (e) { }
    return out;
  }
  function nearLetter() {
    if (!LETTER.spawned || LETTER.open) return null;
    try {
      if (typeof seated !== 'undefined' && seated) return null;
      const pos = letterWorldPositions();
      let best = null, bd = 1e9;
      const ex = player.x, ey = (typeof yVis !== 'undefined' ? yVis : 0) + (typeof eyeH !== 'undefined' ? eyeH : 1.62), ez = player.z;
      for (const p of pos) {
        const d = Math.hypot(p.x - ex, p.z - ez);
        if (d > 2.6) continue;
        const dot = (typeof aimDotTo === 'function') ? aimDotTo(p.x, p.y, p.z) : 0;
        if (dot < 0.80) continue;
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    } catch (e) { return null; }
  }
  function letterClickable() { return !!(LETTER.spawned && !LETTER.open && gameLive() && !otherStagesBusy() && nearLetter()); }

  function openLetter() {
    if (avMode()) return false;
    if (!LETTER.spawned || LETTER.open) return false;
    const v = letterVariant(trophiesNow()); if (!v) return false;
    ensureLetterDom(); if (!modalEl) return false;
    const note = NOTE[v] || NOTE.mom;
    try {
      bodyEl.textContent = note.body; sigEl.textContent = note.sig || ''; sigEl.style.display = note.sig ? 'block' : 'none';
      paperEl.className = note.cls || '';
      O_LETTER.variant = v;
      modalEl.classList.add('on'); document.body.classList.add('letter-open');
      try { paperEl.style.animation = 'none'; void paperEl.offsetWidth; paperEl.style.animation = ''; } catch (e) { }
      LETTER.open = true; LETTER.readVariant = v;
      try { if (typeof AUDIO !== 'undefined' && AUDIO && AUDIO.ctx && AUDIO.ctx.state === 'suspended') { } } catch (e) { }
      paperNoise(0.10, 0.16, 2800, 900, 0, 1.1); paperNoise(0.07, 0.14, 1900, 700, 0.11, 1.0);
      try { if (typeof keys !== 'undefined') for (const k in keys) keys[k] = false; } catch (e) { }
    } catch (e) { }
    return true;
  }
  function closeLetter() {
    if (!LETTER.open) return false;
    LETTER.open = false;
    try { modalEl.classList.remove('on'); document.body.classList.remove('letter-open'); } catch (e) { }
    try { paperNoise(0.07, 0.13, 1700, 3100, 0, 1.1); } catch (e) { }
    try { if (window.__sbx && (window.__sbx.open || window.__sbx.cursor)) { window.__sbxApi.setMenu(false); window.__sbxApi.cursorOff(); } } catch (e) { }
    try { if (typeof keys !== 'undefined') for (const k in keys) keys[k] = false; } catch (e) { }
    return true;
  }
  // marker so openLetter can record its variant without touching the outer const
  const O_LETTER = { variant: '' };

  // prompt + use hooks called from part_03
  window.letterPrompt = function () {
    try {
      if (avMode()) return '';
      if (LETTER.open) return '';
      const p = nearLetter();
      if (!p) return '';
      if (otherStagesBusy() || !gameLive()) return '';
      return (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP USE — READ THE LETTER' : 'E / CLICK — read the letter';
    } catch (e) { return ''; }
  };
  window.letterUse = function () {
    try {
      if (avMode()) return false;
      if (LETTER.open) { closeLetter(); return true; }
      if (letterClickable()) { openLetter(); return true; }
    } catch (e) { }
    return false;
  };

  // click interception: clicking the letter (mouse button 0 on the canvas) reads it instead of punching; any click closes the note
  try {
    const prevTA = (typeof triggerAttack === 'function') ? triggerAttack : null;
    if (prevTA) {
      const ltAttack = function (action) {
        if (LETTER.open) { closeLetter(); return; }
        if (action !== 'heavy' && action !== 'kick' && letterClickable()) { openLetter(); return; }
        return prevTA.apply(this, arguments);
      };
      triggerAttack = ltAttack; try { if (W.__room) W.__room.attack = triggerAttack; } catch (e) { }
    }
  } catch (e) { }
  try {
    W.addEventListener('mousedown', (e) => {
      try {
        if (LETTER.open) { e.preventDefault(); e.stopImmediatePropagation(); closeLetter(); return; }
        if (e.button !== 0) return;
        const cs = W.__casino && W.__casino.CS; if (cs && (cs.inCasino || cs.inMine || cs.modal || cs.stationMode)) return;
        if (e.target !== renderer.domElement) return;
        if (letterClickable()) { e.preventDefault(); e.stopImmediatePropagation(); openLetter(); }
      } catch (er) { }
    }, true);
    W.addEventListener('keydown', (e) => {
      try {
        if (!LETTER.open) return;
        if (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); closeLetter(); }
        else if (!e.repeat) { e.stopImmediatePropagation(); }
      } catch (er) { }
    }, true);
  } catch (e) { }

  /* =========================================================================================
     B. JAZZY ON TWO LEGS, SCRIBBLING AT THE SPAWN-ROOM DOOR (RED TROPHY BEAT)
     ========================================================================================= */
  const SK = { phase: 'idle', t: 0, pending: false, pendingT: 0, done: false, lastRed: false, yawG: null, leanG: null, npc: null, jaw: null, paperG: null, pen: null, x: 0, z: 0, yaw: 0.12, baseY: 0, seenT: 0, parts: null, sfxT: 0, paperV: null, everSeen: false };
  function skState() { return { phase: SK.phase, t: +SK.t.toFixed(2), pending: SK.pending, done: SK.done, x: +SK.x.toFixed(2), z: +SK.z.toFixed(2) }; }
  function skPickSpot() {
    const ws = WS;
    const base = { x: DOOR ? DOOR.cx : -0.74 * ws, z: 2.0 * ws + 0.34 };
    const cands = [base, { x: base.x + 0.44, z: base.z + 0.06 }, { x: base.x - 0.44, z: base.z + 0.06 }, { x: base.x + 0.30, z: base.z + 0.50 }, { x: base.x - 0.30, z: base.z + 0.50 }, { x: base.x, z: base.z + 0.85 }];
    for (const c of cands) {
      try {
        if (typeof LIVING !== 'undefined') { if (c.x < LIVING.x1 + 0.3 || c.x > LIVING.x2 - 0.3 || c.z < LIVING.z1 + 0.22 || c.z > LIVING.z2 - 0.3) continue; }
        if (typeof hits === 'function' && hits(c.x, c.z, 0.22)) continue;
        if (Math.hypot(c.x - player.x, c.z - player.z) < 0.9) continue;
        return c;
      } catch (e) { }
    }
    return base;
  }
  function skFindPart(clone, name) { try { return clone.getObjectByName(name); } catch (e) { return null; } }
  function skDropLiveDogForScene() { try { if (typeof chSetDogHidden === 'function') chSetDogHidden(true); else if (typeof DOG !== 'undefined' && DOG && DOG.g) { DOG.hidden = true; DOG.g.visible = false; } } catch (e) { } }
  function skRestoreLiveDog(faceYaw) {
    try {
      if (typeof DOG !== 'undefined' && DOG) {
        DOG.x = SK.x; DOG.z = SK.z; DOG.yaw = (faceYaw == null ? SK.yaw + Math.PI : faceYaw); DOG.v = 0; DOG.stuckT = 0; DOG.pauseT = 1.6; DOG.happyT = 2.4;
        try { if (DOG.g) { DOG.g.position.set(DOG.x, 0, DOG.z); DOG.g.rotation.y = DOG.yaw; } } catch (e) { }
      }
      if (typeof chSetDogHidden === 'function') chSetDogHidden(false);
      else if (typeof DOG !== 'undefined' && DOG) { DOG.hidden = false; if (DOG.g) DOG.g.visible = true; if (DOG.shadow) DOG.shadow.visible = true; }
    } catch (e) { }
  }
  function skBuildPaper() {
    try {
      const g = new THREE.Group(); SK.paperG = g;
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.34), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.7, metalness: 0.1 })); g.add(board);
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.29), new THREE.MeshStandardMaterial({ color: 0xf4eede, roughness: 0.85 })); sheet.position.y = 0.004; g.add(sheet);
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.04), new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.35, metalness: 0.8 })); clip.position.set(0, 0.012, -0.15); g.add(clip);
      scene.add(g);
      const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.012, 0.20, 8), new THREE.MeshStandardMaterial({ color: 0x1d2a6a, roughness: 0.4, metalness: 0.3 }));
      pen.rotation.z = 1.05; pen.rotation.y = 0.5; SK.pen = pen; scene.add(pen);
      SK.paperV = g.position;
    } catch (e) { }
  }
  function skPlacePaper() {
    try {
      const fwdX = -Math.sin(SK.yaw), fwdZ = -Math.cos(SK.yaw);
      const px = SK.x + fwdX * 0.40, pz = SK.z + fwdZ * 0.40, py = 0.96;
      if (SK.paperG) { SK.paperG.position.set(px, py, pz); SK.paperG.rotation.set(-0.55, SK.yaw + Math.PI, 0.06); }
      if (SK.pen) { SK.pen.position.set(px + fwdZ * 0.04, py + 0.05, pz - fwdX * 0.04); }
      SK.paperBase = { x: px, y: py, z: pz, yaw: SK.yaw };
    } catch (e) { }
  }
  function skStart() {
    if (avMode()) return false;
    if (SK.phase !== 'idle') return false;
    try {
      if (typeof chJazzyReady === 'function' && !chJazzyReady()) return false;
      const spot = skPickSpot();
      SK.x = spot.x; SK.z = spot.z; SK.yaw = 0.10; SK.t = 0; SK.seenT = 0; SK.everSeen = false; SK.sfxT = 0.2;
      const yawG = new THREE.Group(); yawG.position.set(SK.x, 0, SK.z); yawG.rotation.y = SK.yaw; scene.add(yawG); SK.yawG = yawG;
      const leanG = new THREE.Group(); yawG.add(leanG); SK.leanG = leanG;
      const npc = (typeof chBuildJazzyNPC === 'function') ? chBuildJazzyNPC({ scale: 1.02, name: 'SketchJazzy', cast: true }) : null;
      if (npc && npc.root) {
        leanG.add(npc.root); SK.npc = npc;
        // faces -Z at rotation 0; we stand him up by tipping him back about X
        npc.root.rotation.set(0, 0, 0); npc.root.position.set(0, 0, 0);
        leanG.rotation.x = 1.36;
        // pose: hind legs planted, front paws raised (right paw holds the pen), head bowed toward the clipboard
        try {
          const c = npc.clone; SK.parts = {
            fl: skFindPart(c, 'Jazzy_LegFL'), fr: skFindPart(c, 'Jazzy_LegFR'), bl: skFindPart(c, 'Jazzy_LegBL'), br: skFindPart(c, 'Jazzy_LegBR'),
            head: npc.head || skFindPart(c, 'Jazzy_NeckHead'), tail: npc.tail || skFindPart(c, 'Jazzy_Tail'), body: npc.body || skFindPart(c, 'Jazzy_Body')
          };
          const P = SK.parts;
          if (P.bl) { P.bl.rotation.z = 0.20; P.bl.rotation.x = 0.06; }
          if (P.br) { P.br.rotation.z = -0.10; P.br.rotation.x = -0.06; }
          if (P.fl) { P.fl.rotation.z = 1.10; P.fl.rotation.x = 0.22; }
          if (P.fr) { P.fr.rotation.z = 1.25; P.fr.rotation.x = -0.20; }
          if (P.head) { P.head.rotation.z = -0.44; P.head.rotation.x = 0.05; }
          if (P.tail) { P.tail.rotation.z = -0.35; }
        } catch (e) { }
        // rest the standing dog on the floor: measure the tilted bounding box and lift the rig
        yawG.updateMatrixWorld(true);
        let minY = 0;
        try { const bb = new THREE.Box3().setFromObject(npc.root); minY = bb.min.y; } catch (e) { minY = -0.62; }
        yawG.position.y = Math.max(0, -minY) - 0.02; SK.baseY = yawG.position.y;
      } else {
        // fallback: simple two-legged silhouette if the GLB is not available
        const bodyM = new THREE.MeshStandardMaterial({ color: 0x5a2410, roughness: 0.85 });
        const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.55, 6, 10), bodyM); b.position.y = 0.72; leanG.add(b); SK.fallbackBody = b;
        yawG.position.y = 0;
      }
      skDropLiveDogForScene();
      skBuildPaper(); skPlacePaper();
      SK.phase = 'scribble'; SK.t = 0;
      try { if (SK.paperG) SK.paperG.visible = true; if (SK.pen) SK.pen.visible = true; } catch (e) { }
      return true;
    } catch (e) { console.warn('[sketch] start', e); try { skCleanupScene(); } catch (er) { } SK.phase = 'idle'; return false; }
  }
  function skCleanupScene() {
    try { if (SK.yawG && SK.yawG.parent) SK.yawG.parent.remove(SK.yawG); } catch (e) { }
    try { if (SK.paperG && SK.paperG.parent) SK.paperG.parent.remove(SK.paperG); } catch (e) { }
    try { if (SK.pen && SK.pen.parent) SK.pen.parent.remove(SK.pen); } catch (e) { }
    SK.yawG = null; SK.leanG = null; SK.npc = null; SK.paperG = null; SK.pen = null; SK.parts = null;
  }
  function skFinishToDog(instant) {
    try {
      if (SK.phase === 'idle' || SK.phase === 'done') return;
      const dx = player.x - SK.x, dz = player.z - SK.z, L = Math.hypot(dx, dz) || 1;
      const faceYaw = Math.atan2(-dx, -dz);
      skCleanupScene();
      skRestoreLiveDog(faceYaw);
      SK.phase = 'done'; SK.done = true; SK.t = 0;
    } catch (e) { SK.phase = 'done'; SK.done = true; }
  }
  function skTick(dt) {
    try {
      if (avMode()) {
        SK.pending = false; SK.pendingT = 0; SK.lastRed = false;
        if (SK.phase !== 'idle' && SK.phase !== 'done') { skCleanupScene(); try { skRestoreLiveDog(); } catch (e) { } SK.phase = 'idle'; }
        return;
      }
      const t = trophiesNow();
      const red = !!t.red, jazzy = !!t.jazzy;
      if (red && !SK.lastRed) { SK.pending = true; SK.pendingT = 0; }
      if (!red) { SK.pending = false; SK.done = false; if (SK.phase !== 'idle') { skCleanupScene(); try { skRestoreLiveDog(); } catch (e) { } SK.phase = 'idle'; } }
      SK.lastRed = red;
      if (SK.phase === 'idle') {
        if (SK.pending && !SK.done && red && !jazzy && gameLive() && !otherStagesBusy()) {
          SK.pendingT += dt;
          let inLiving = false;
          try { inLiving = (typeof LIVING !== 'undefined') && player.x > LIVING.x1 + 0.25 && player.x < LIVING.x2 - 0.25 && player.z > LIVING.z1 - 0.35 && player.z < LIVING.z2 - 0.2 && (player.y || 0) < 1.0; } catch (e) { }
          if (inLiving && SK.pendingT > 0.55) { SK.pending = false; skStart(); }
        } else if (!red) SK.pendingT = 0;
        return;
      }
      if (SK.phase === 'done') { SK.t += dt; return; }
      // an external cutscene / casino entry aborts the bit cleanly
      if (otherStagesBusy()) { skFinishToDog(true); return; }
      SK.t += dt;
      const P = SK.parts || {};
      const yawG = SK.yawG, leanG = SK.leanG;
      if (!yawG || !leanG) { SK.phase = 'done'; return; }
      const dx = player.x - SK.x, dz = player.z - SK.z, dist = Math.hypot(dx, dz) || 1;
      const pdot = (typeof aimDotTo === 'function') ? aimDotTo(SK.x, SK.baseY + 0.95, SK.z) : 0.5;
      if (SK.phase === 'scribble') {
        // while he hasn't noticed you yet, gently steer the view toward him so the beat is seen
        if (SK.t < 0.75 && pdot < 0.45) {
          try { const wantYaw = Math.atan2(-dx, -dz); let dy = wantYaw - player.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; player.yaw += dy * Math.min(1, dt * 4.5); } catch (e) { }
        }
        // scribbling: right front paw + pen jitter, paper nudges, head bobs, tail swishes
        const sc = Math.sin(SK.t * 23) * 0.5 + Math.sin(SK.t * 37 + 1.3) * 0.5;
        if (P.fr) { P.fr.rotation.z = 1.22 + sc * 0.14; P.fr.rotation.x = -0.20 + Math.cos(SK.t * 19) * 0.08; }
        if (P.head) { P.head.rotation.z = -0.44 + Math.sin(SK.t * 5.5) * 0.045; P.head.rotation.y = Math.sin(SK.t * 3.1) * 0.06; }
        if (P.tail) { P.tail.rotation.y = Math.sin(SK.t * 3.6) * 0.28; }
        if (P.body) { P.body.position.y = (P.body.userData._by == null ? (P.body.userData._by = P.body.position.y) : P.body.userData._by) + Math.sin(SK.t * 2.6) * 0.006; }
        if (SK.pen && SK.paperBase) {
          const b = SK.paperBase, fwdX = -Math.sin(SK.yaw), fwdZ = -Math.cos(SK.yaw);
          SK.pen.position.set(b.x + fwdZ * 0.03 + sc * 0.045, b.y + 0.10 + Math.sin(SK.t * 19) * 0.016, b.z - fwdX * 0.03 + Math.cos(SK.t * 17) * 0.03);
          SK.pen.rotation.set(0.35 + Math.sin(SK.t * 21) * 0.10, 0.55, 1.05 + Math.sin(SK.t * 23) * 0.12);
        }
        if (SK.paperG) { SK.paperG.position.y = SK.paperBase.y + Math.sin(SK.t * 2.8) * 0.008; SK.paperG.rotation.z = 0.06 + Math.sin(SK.t * 4.2) * 0.025; }
        // quiet pencil scratches
        SK.sfxT -= dt;
        if (SK.sfxT <= 0) { SK.sfxT = 0.16 + Math.random() * 0.16; paperNoise(0.045, 0.09 + Math.random() * 0.05, 2300 + Math.random() * 900, 1100, 0, 1.4); }
        // notice the player: looking at him from nearby, or after a short moment standing there
        const looking = pdot > 0.42 && dist < 7.5;
        if (SK.t > 0.4 && looking) SK.seenT += dt; else if (SK.t > 1.75) SK.seenT += dt * 2;
        if (SK.seenT > 0.38) { SK.phase = 'notice'; SK.t = 0; SK.seenT = 0; try { if (typeof sfx === 'function') sfx('woof', 0.35); } catch (e) { } }
      } else if (SK.phase === 'notice') {
        // "!" — he freezes, then drops forward onto all fours and the clipboard clatters down
        const dur = 0.62, u = Math.max(0, Math.min(1, SK.t / dur)), e = u * u;
        leanG.rotation.x = 1.36 * (1 - e) + Math.sin(u * Math.PI) * 0.10;
        if (P.fr) P.fr.rotation.z = 1.22 * (1 - e); if (P.fl) P.fl.rotation.z = 1.10 * (1 - e);
        if (P.bl) P.bl.rotation.z = 0.20 * (1 - e); if (P.br) P.br.rotation.z = -0.10 * (1 - e);
        if (P.head) { P.head.rotation.z = -0.44 * (1 - e) + 0.25 * Math.sin(u * Math.PI); }
        yawG.position.y = SK.baseY * (1 - e) + Math.sin(u * Math.PI) * 0.10;
        // clipboard + pen fall
        if (SK.paperG && SK.paperBase) { const b = SK.paperBase; SK.paperG.position.set(b.x, Math.max(0.03, (b.y + 0.10) * (1 - e) + 0.025), b.z + u * 0.22); SK.paperG.rotation.set(-0.55 * (1 - e), b.yaw + Math.PI + u * 0.9, 0.06 + u * 1.6); }
        if (SK.pen && SK.paperBase) { const b = SK.paperBase; SK.pen.position.set(b.x + 0.10 * u, Math.max(0.02, (b.y + 0.16) * (1 - e) + 0.02), b.z + 0.16 * u); SK.pen.rotation.set(0.35 + u * 2.4, 0.55, 1.05 + u * 1.2); }
        if (u >= 1) {
          SK.phase = 'drop'; SK.t = 0; SK.dropStart = { px: SK.paperG ? SK.paperG.position.x : SK.x, py: SK.paperG ? SK.paperG.position.y : 0.03, pz: SK.paperG ? SK.paperG.position.z : SK.z, yaw: SK.paperG ? SK.paperG.rotation.y : 0 };
          try { paperNoise(0.10, 0.18, 900, 300, 0, 0.9); if (typeof sfx === 'function') sfx('clat_cardboard', 0.35); } catch (e) { }
          skFinishToDog(false);
        }
      }
    } catch (e) { try { SK.phase = 'done'; SK.done = true; } catch (er) { } }
  }
  // simple fade for the fallen clipboard after the swap
  let dropFx = null;
  function dropFxTick(dt) {
    if (!dropFx) return;
    dropFx.t += dt; const k = Math.min(1, dropFx.t / dropFx.dur);
    try { for (const m of dropFx.items) { if (m.material) { m.material.transparent = true; m.material.opacity = 1 - k; } m.position.y -= dt * 0.14 * (1 - k); } } catch (e) { }
    if (k >= 1) { try { for (const m of dropFx.items) if (m.parent) m.parent.remove(m); } catch (e) { } dropFx = null; }
  }

  /* =========================================================================================
     C. QUIET HUMMING AT THE SIM GLASS DOOR (ALL OTHER 4 TROPHIES, SIM NOT YET EARNED)
     ========================================================================================= */
  const HUM = { gain: null, oscs: null, lfo: null, level: 0, target: 0 };
  function humEnsure() {
    if (HUM.gain) return true;
    const A = metaAudio(); if (!A) return false;
    try {
      const c = A.c; const g = c.createGain(); g.gain.value = 0.0001; g.connect(A.out);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340; lp.Q.value = 0.7; lp.connect(g);
      const oscs = [];
      const mk = (type, freq, gain) => { const o = c.createOscillator(); o.type = type; o.frequency.value = freq; const gg = c.createGain(); gg.gain.value = gain; o.connect(gg); gg.connect(lp); o.start(); oscs.push(o); return o; };
      mk('sine', 55, 0.55); mk('sine', 82.6, 0.26); mk('triangle', 110.4, 0.14); mk('sine', 164.9, 0.05);
      // slow eerie wobble + faint filtered air shimmer
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.type = 'sine'; lfo.frequency.value = 0.37; lg.gain.value = 0.010; lfo.connect(lg); lg.connect(g.gain); lfo.start();
      try {
        const len = Math.floor(c.sampleRate * 1.2), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource(); src.buffer = b; src.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 2.4; const ng = c.createGain(); ng.gain.value = 0.055; src.connect(bp); bp.connect(ng); ng.connect(lp); src.start(); oscs.push(src);
      } catch (e) { }
      HUM.gain = g; HUM.oscs = oscs; HUM.lfo = lfo;
      return true;
    } catch (e) { return false; }
  }
  function humTick(dt) {
    try {
      let target = 0;
      const t = trophiesNow();
      if (!avMode() && !t.sim && t.prophet && t.d4 && t.jazzy && t.red && gameLive() && !LETTER.open && !otherStagesBusy()) {
        const S = W.__sim; let phase = 'off'; try { phase = (S && S.S && S.S.phase) || 'off'; } catch (e) { }
        if (phase === 'off') {
          const wx = 0.85 * WS, wz = 7.14 * WS;
          const d = Math.hypot(player.x - wx, player.z - wz);
          if (d < 1.75) target = Math.max(0, Math.min(1, (1.75 - d) / 0.95));
        }
      }
      HUM.target = target;
      if (target > 0 || HUM.level > 0.002) {
        if (!humEnsure()) return;
        const c = (typeof audioCtx === 'function') ? audioCtx() : null; if (!c || !HUM.gain) return;
        HUM.level += (target - HUM.level) * Math.min(1, dt * 4.5);
        const gv = Math.max(0.0001, 0.060 * HUM.level * (0.9 + 0.1 * Math.sin((typeof totalT === 'number' ? totalT : 0) * 2.1)));
        try { HUM.gain.gain.setTargetAtTime(gv, c.currentTime, 0.12); } catch (e) { HUM.gain.gain.value = gv; }
      }
    } catch (e) { }
  }

  /* =========================================================================================
     D. MAIN FRAME HOOK
     ========================================================================================= */
  try {
    frameHooks.push(function letterFrame(dt) {
      if (!(dt > 0)) dt = 0.016; if (dt > 0.08) dt = 0.08;
      try {
        if (!LETTER.started) {
          if (gameLive() && document.body.classList.contains('playing')) { LETTER.started = true; LETTER.t = 0; }
        }
        if (LETTER.started) LETTER.t += dt;
        LETTER.trophyT = (LETTER.trophyT || 0) - dt;
        if (!LETTER.trophies || LETTER.trophyT <= 0) { LETTER.trophies = trophiesNow(); LETTER.trophyT = 0.35; }
        const t = LETTER.trophies;
        const av = avMode();
        const want = !av && LETTER.t >= DELAY_SEC && !t.jazzy;
        const v = av ? '' : letterVariant(t);
        if (want !== LETTER.spawned || (want && v !== LETTER.variant)) {
          const was = LETTER.spawned;
          LETTER.spawned = want; LETTER.variant = v || 'mom';
          setLetterVisible(want);
          if (want && !was) {
            try { if (typeof showToast === 'function') showToast('A LETTER APPEARS ON YOUR DOOR', false); } catch (e) { }
            try { if (typeof sfx === 'function') sfx('pickup', 0.45); } catch (e) { }
          }
          if (!want && LETTER.open) closeLetter();
        }
        if (LETTER.open) {
          try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
          if (!LETTER.spawned) closeLetter();
        }
      } catch (e) { }
      try { skTick(dt); } catch (e) { }
      try { dropFxTick(dt); } catch (e) { }
      try { humTick(dt); } catch (e) { }
    });
  } catch (e) { }

  // start the clipboard fade when the sketch scene finishes (hooked via a small poll in skFinishToDog replacement)
  const _skFinish = skFinishToDog;
  skFinishToDog = function (instant) {
    let keep = null;
    try { if (SK.paperG && SK.pen) { keep = { p: SK.paperG, n: SK.pen }; SK.paperG = null; SK.pen = null; } } catch (e) { }
    _skFinish(instant);
    if (keep) { try { dropFx = { items: [keep.p, keep.n], t: 0, dur: 1.1 }; } catch (e) { } }
  };

  /* ---------------- boot ---------------- */
  try { buildLetterMesh(); } catch (e) { }
  try { ensureLetterDom(); if (modalEl) modalEl.classList.remove('on'); } catch (e) { }
  try { if (W.__prewarm) W.__prewarm.push({ label: 'LETTERS', run: async () => { try { buildLetterMesh(); ensureLetterDom(); } catch (e) { } } }); } catch (e) { }

  /* ---------------- debug API ---------------- */
  W.__letters = {
    state: () => ({ started: LETTER.started, t: +LETTER.t.toFixed(2), spawned: LETTER.spawned, open: LETTER.open, variant: LETTER.variant, readVariant: LETTER.readVariant || '', delay: DELAY_SEC, sk: skState(), hum: { target: +HUM.target.toFixed(2), level: +HUM.level.toFixed(2) } }),
    resetTimer: () => { LETTER.started = false; LETTER.t = 0; LETTER.spawned = false; setLetterVisible(false); return true; },
    spawn: () => { LETTER.started = true; LETTER.t = DELAY_SEC + 1; return true; },
    open: openLetter, close: closeLetter, near: () => !!nearLetter(), clickable: letterClickable, variant: () => letterVariant(trophiesNow()),
    skStart, skState, skFinish: () => { skFinishToDog(true); return true; },
    text: (id) => (NOTE[id] ? (NOTE[id].body + (NOTE[id].sig ? ' ' + NOTE[id].sig : '')) : '')
  };
})();
