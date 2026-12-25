/* ================= PART 41 - USABLE BED + MIDNIGHT AWAKENING + ANTIVIRUS DISC =================
   - Bed in the spawn room can be slept in ("E - SLEEP"). Without all 5 trophies it is a normal sleep
     (lie down, fade, wake next morning fully rested).
   - With all 5 trophies: inner monologue -> fade -> wake at 03:33 in a moonlit bedroom, all 5 desk
     trophies glowing, an "ANTIVIRUS" disc lying on the bed. Aiming at the disc and using it starts the void.
   - Prompt + E use the shared part_03 focus registry: bed/disc only activate when close, standing on/near the
     bed (disc also aimed) and never steal E from other objects. Lying body pose + cutscene camera restore cleanly. */
(() => {
  'use strict';
  const W = window;
  const WS = (typeof WORLD_SCALE !== 'undefined') ? WORLD_SCALE : 1.25;
  const BED = { x: 1.12 * WS, z: -0.92 * WS, y: 0.58 * WS, eyeY: 0.68 * WS };
  // world-space bed mattress footprint (part_02_props bed local x 0.35..1.79, z -1.75..0.27, scaled by WS)
  const BED_RECT = { x1: 0.35 * WS, x2: 1.79 * WS, z1: -1.75 * WS, z2: 0.27 * WS };
  const SHEET_Y = 0.632;                       // sheet top surface height in world metres (~0.502 local * WS + creases)
  const DISC_POS = { x: 0.86 * WS, y: SHEET_Y + 0.002, z: -1.30 * WS };   // clear fitted-sheet patch between pillow and duvet
  // lying/angled body placement on the mattress (root = feet; head falls toward the pillow side / -z)
  const LIE = { x: 1.12, y: 0.80, z: -0.02, yaw: -0.14, rx: -Math.PI / 2 + 0.035, rz: 0.05 };
  const SLEEP = {
    mode: 'awake', busy: false, t: 0, special: false, midnightActive: false, discTaken: false,
    discG: null, discBtn: null, moon: null, nightSaved: null, lastPrompt: '', fadeEl: null, lineEl: null, cardEl: null,
    restPos: null, morningFlashT: 0, bodySaved: null, camFrom: null, camLookFrom: null,
    midIntro: 0, _midFading: false, pendingTimer: 0, headShown: false, _woke: false, _woke2: false, _fade1: false, _toMid: false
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
        'body.bed-night #ui,body.bed-night #prog,body.bed-night #cas-wallet,body.bed-night #hint{opacity:0!important;pointer-events:none!important}' +
        '#antivirus-disc-btn:hover{background:#fff;color:#000}' +
        '@keyframes advDiscPulse{0%,100%{box-shadow:0 0 18px rgba(200,225,255,.25),0 6px 20px rgba(0,0,0,.55)}50%{box-shadow:0 0 34px rgba(220,238,255,.65),0 6px 20px rgba(0,0,0,.55)}}';
      (document.head || document.documentElement).appendChild(st);
      SLEEP.fadeEl = document.createElement('div'); SLEEP.fadeEl.id = 'bed-fade'; document.body.appendChild(SLEEP.fadeEl);
      SLEEP.lineEl = document.createElement('div'); SLEEP.lineEl.id = 'bed-mono'; document.body.appendChild(SLEEP.lineEl);
      SLEEP.cardEl = document.createElement('div'); SLEEP.cardEl.id = 'bed-card'; document.body.appendChild(SLEEP.cardEl);
      const btn = document.createElement('button'); btn.id = 'antivirus-disc-btn'; btn.type = 'button'; btn.textContent = 'CLICK / E — TAKE THE ANTIVIRUS DISC';
      btn.addEventListener('click', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } if (discFocusable()) takeDisc(); });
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

  /* ---------- antivirus disc mesh: metallic recovery disc with hub/ring/label canvas texture + glow ---------- */
  function buildDisc() {
    if (SLEEP.discG) return SLEEP.discG;
    try {
      const g = new THREE.Group(); g.name = 'antivirusDisc'; g.visible = false;
      const R = 0.086;                                           // local (unscaled room) radius -> ~10.7cm world DVD size
      // reflective silver-blue data surface
      const discM = new THREE.MeshStandardMaterial({ color: 0xd7e2f4, roughness: 0.13, metalness: 0.92, emissive: 0x4f6fa8, emissiveIntensity: 0.34, envMapIntensity: 1.45 });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.005, 48), discM); disc.position.y = 0.0025; disc.castShadow = true; disc.receiveShadow = true; g.add(disc);
      // thin clear/dark outer rim + record seam rings
      const rimM = new THREE.MeshStandardMaterial({ color: 0xcfe0ff, roughness: 0.16, metalness: 0.55, transparent: true, opacity: 0.72 });
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.001, 0.0018, 8, 48), rimM); rim.rotation.x = Math.PI / 2; rim.position.y = 0.0055; g.add(rim);
      const seamM = new THREE.MeshStandardMaterial({ color: 0x8fa6c8, roughness: 0.22, metalness: 0.85 });
      for (const sr of [0.062, 0.052]) { const sm = new THREE.Mesh(new THREE.TorusGeometry(sr, 0.0008, 6, 40), seamM); sm.rotation.x = Math.PI / 2; sm.position.y = 0.0052; g.add(sm); }
      // printed ring label (transparent center hole + clear centre hub)
      const labTex = canvasTex(512, 512, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        const cx = w / 2, cy = h / 2;
        const rg = c.createRadialGradient(cx, cy, 90, cx, cy, 242);
        rg.addColorStop(0, 'rgba(16,34,80,0)'); rg.addColorStop(0.20, 'rgba(24,52,112,.92)');
        rg.addColorStop(0.56, 'rgba(38,86,168,.92)'); rg.addColorStop(0.86, 'rgba(146,204,255,.88)'); rg.addColorStop(1, 'rgba(210,238,255,0)');
        c.fillStyle = rg; c.beginPath(); c.arc(cx, cy, 242, 0, Math.PI * 2); c.arc(cx, cy, 86, 0, Math.PI * 2, true); c.fill('evenodd');
        c.strokeStyle = 'rgba(224,244,255,.85)'; c.lineWidth = 8; c.beginPath(); c.arc(cx, cy, 226, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = 'rgba(10,24,60,.75)'; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy, 96, 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#eef6ff'; c.textAlign = 'center';
        c.font = '900 46px Arial'; c.fillText('ANTIVIRUS', cx + 4, cy - 22);
        c.font = '700 24px Arial'; c.fillText('REALITY RECOVERY', cx + 2, cy + 14);
        c.font = '700 19px monospace'; c.fillStyle = '#b9dcff'; c.fillText('01 / FINAL BUILD', cx + 2, cy + 48);
        // tiny optical ticks around the ring
        c.strokeStyle = 'rgba(230,245,255,.55)'; c.lineWidth = 3; for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; c.beginPath(); c.moveTo(cx + Math.cos(a) * 154, cy + Math.sin(a) * 154); c.lineTo(cx + Math.cos(a) * (i % 3 ? 164 : 174), cy + Math.sin(a) * (i % 3 ? 164 : 174)); c.stroke(); }
      });
      const labMat = new THREE.MeshStandardMaterial({ map: labTex, transparent: true, roughness: 0.22, metalness: 0.4, emissive: 0x8fc0ff, emissiveMap: labTex, emissiveIntensity: 0.62, side: THREE.DoubleSide, depthWrite: false });
      const label = new THREE.Mesh(new THREE.CircleGeometry(R - 0.006, 48), labMat);
      label.rotation.x = -Math.PI / 2; label.position.y = 0.0058; g.add(label);
      // centre hub: dark clamping ring + bright clear centre boss
      const hubM = new THREE.MeshStandardMaterial({ color: 0x9fb8dc, roughness: 0.2, metalness: 0.88 });
      const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0032, 8, 28), hubM); hubRing.rotation.x = Math.PI / 2; hubRing.position.y = 0.0062; g.add(hubRing);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.0026, 24), new THREE.MeshStandardMaterial({ color: 0x222838, roughness: 0.3, metalness: 0.5 })); hub.position.y = 0.0064; g.add(hub);
      const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.0032, 20), new THREE.MeshStandardMaterial({ color: 0xd8ecff, roughness: 0.12, metalness: 0.5, transparent: true, opacity: 0.65, emissive: 0x9fd0ff, emissiveIntensity: 0.55 })); hubCap.position.y = 0.0078; g.add(hubCap);
      // soft glow sprite
      try {
        const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d'); const gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(220,238,255,.9)'); gr.addColorStop(1, 'rgba(180,210,255,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, opacity: 0.58, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sp.scale.set(0.42, 0.42, 1); sp.position.y = 0.035; g.add(sp);
      } catch (e) { }
      // parent under livingG so it inherits the room scale; world position = DISC_POS stored in world metres
      const parent = (typeof livingG !== 'undefined' && livingG) ? livingG : scene;
      if (parent === livingG) g.position.set(DISC_POS.x / WS, DISC_POS.y / WS, DISC_POS.z / WS); else g.position.set(DISC_POS.x, DISC_POS.y, DISC_POS.z);
      g.rotation.y = -0.35; parent.add(g); SLEEP.discG = g;
    } catch (e) { SLEEP.discG = null; }
    return SLEEP.discG;
  }
  function resetDisc() {
    SLEEP.discTaken = false;
    const d = buildDisc();
    if (d) {
      d.visible = false;
      const parent = (typeof livingG !== 'undefined' && livingG) ? livingG : scene;
      if (parent === livingG) d.position.set(DISC_POS.x / WS, DISC_POS.y / WS, DISC_POS.z / WS); else d.position.set(DISC_POS.x, DISC_POS.y, DISC_POS.z);
      d.rotation.y = -0.35;
    }
    try { if (SLEEP.discBtn) SLEEP.discBtn.classList.remove('on'); } catch (e) { }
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
        try { setLamp(false); } catch (e) { }
      } catch (e) { }
      SLEEP.nightSaved = saved;
      try { if (W.__trophyGlow) W.__trophyGlow(1.0); } catch (e) { }
      const d = buildDisc(); if (d) { d.visible = !SLEEP.discTaken; if (!SLEEP.discTaken) { if (SLEEP.discG) SLEEP.discG.rotation.y = -0.35; } }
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

  /* ---------- lying body pose + cutscene camera framing ---------- */
  function saveBodyState() {
    try {
      SLEEP.bodySaved = {
        bodyVis: (typeof selfBody !== 'undefined' && selfBody) ? selfBody.visible : false,
        bodyOrder: (typeof selfBody !== 'undefined' && selfBody) ? selfBody.rotation.order : 'XYZ',
        viewVis: (typeof viewG !== 'undefined' && viewG) ? viewG.visible : true,
        kickVis: (typeof kickLeg !== 'undefined' && kickLeg) ? kickLeg.visible : false
      };
    } catch (e) { SLEEP.bodySaved = { bodyVis: false, bodyOrder: 'XYZ', viewVis: true, kickVis: false }; }
  }
  function restoreSleepBody() {
    try {
      const sb = (typeof selfBody !== 'undefined') ? selfBody : null;
      const S = SLEEP.bodySaved;
      if (sb) {
        if (S) {
          if (S.bodyOrder) sb.rotation.order = S.bodyOrder;
          sb.rotation.set(0, (typeof player !== 'undefined' ? player.yaw : 0), 0);
          sb.position.set((typeof player !== 'undefined' ? player.x : 0), (typeof player !== 'undefined' ? (player.y || 0) : 0), (typeof player !== 'undefined' ? player.z : 0));
          sb.visible = !!S.bodyVis;
        } else {
          sb.visible = !!(typeof thirdPerson !== 'undefined' && thirdPerson);
        }
        if (sb.userData && typeof sb.userData.setHeadVisible === 'function') sb.userData.setHeadVisible(!!(typeof thirdPerson !== 'undefined' && thirdPerson));
      }
      SLEEP.headShown = false;
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = S ? S.viewVis !== false : true;
      if (typeof kickLeg !== 'undefined' && kickLeg) kickLeg.visible = S ? !!S.kickVis : false;
      if (typeof selfShadow !== 'undefined' && selfShadow) selfShadow.visible = !!(sb && sb.visible);
      SLEEP.bodySaved = null;
    } catch (e) { }
  }
  function applyLyingBody() {
    try {
      const sb = (typeof selfBody !== 'undefined') ? selfBody : null;
      if (sb) {
        sb.visible = true;
        if (!SLEEP.headShown && sb.userData && typeof sb.userData.setHeadVisible === 'function') { sb.userData.setHeadVisible(true); SLEEP.headShown = true; }
        sb.position.set(LIE.x, LIE.y, LIE.z);
        if (sb.rotation.order !== 'YXZ') sb.rotation.order = 'YXZ';
        sb.rotation.set(LIE.rx, LIE.yaw, LIE.rz);
      }
      if (typeof selfShadow !== 'undefined' && selfShadow) selfShadow.visible = false;
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = false;
      if (typeof kickLeg !== 'undefined' && kickLeg) kickLeg.visible = false;
    } catch (e) { }
  }
  function captureCamFrom() {
    try {
      SLEEP.camFrom = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
      const rp = SLEEP.restPos || { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
      const cp = Math.cos(rp.pitch || 0), sp = Math.sin(rp.pitch || 0);
      SLEEP.camLookFrom = { x: camera.position.x - Math.sin(rp.yaw) * cp * 2.0, y: camera.position.y + sp * 2.0, z: camera.position.z - Math.cos(rp.yaw) * cp * 2.0 };
    } catch (e) { SLEEP.camFrom = null; SLEEP.camLookFrom = null; }
  }
  function smooth01(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }
  function applyCutsceneCam(k) {
    try {
      const e = smooth01(k);
      const endPos = { x: 0.14, y: 1.17, z: 0.27 };
      const endLook = { x: 1.26, y: 0.795, z: -0.90 };
      const p0 = SLEEP.camFrom || { x: player.x, y: 1.62, z: player.z };
      const l0 = SLEEP.camLookFrom || { x: endLook.x, y: endLook.y, z: endLook.z };
      const px = p0.x + (endPos.x - p0.x) * e, py = p0.y + (endPos.y - p0.y) * e, pz = p0.z + (endPos.z - p0.z) * e;
      const lx = l0.x + (endLook.x - l0.x) * e, ly = l0.y + (endLook.y - l0.y) * e, lz = l0.z + (endLook.z - l0.z) * e;
      camera.position.set(px, py, pz);
      camera.lookAt(lx, ly, lz);
    } catch (e) { }
  }

  /* ---------- bed proximity / aim helpers ---------- */
  function bedRectDist() {
    if (typeof player === 'undefined' || !player) return 99;
    const cx = clamp(player.x, BED_RECT.x1, BED_RECT.x2), cz = clamp(player.z, BED_RECT.z1, BED_RECT.z2);
    return Math.hypot(player.x - cx, player.z - cz);
  }
  function onOrNearBed() {
    if (typeof player === 'undefined' || !player) return false;
    if (!player.onGround) return false;
    if (player.y > 0.95) return false;                    // on floor or standing on the bed top, not flying/high
    return bedRectDist() < 0.95;                          // close proximity to the mattress footprint (~1m at most)
  }
  function nearBed() { return onOrNearBed(); }
  function bedAimPoints() {
    const nx = clamp(player.x, BED_RECT.x1 + 0.12, BED_RECT.x2 - 0.12);
    const nz = clamp(player.z, BED_RECT.z1 + 0.12, BED_RECT.z2 - 0.12);
    const y = SHEET_Y + 0.10;
    return [
      [nx, y, nz],                                                 // nearest point on the bed to the player
      [BED.x, y, BED.z],                                           // bed centre
      [1.07 * WS, y + 0.04, -1.52 * WS],                           // pillow/head side
      [BED.x, y - 0.02, 0.08 * WS]                                 // foot of the bed
    ];
  }
  function lookingAtBed() {
    try {
      if (typeof aimDotTo !== 'function') return false;
      const pts = bedAimPoints();
      for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (aimDotTo(p[0], p[1], p[2]) >= 0.58) return true; }
      return false;
    } catch (e) { return false; }
  }
  function lookingAtDisc() {
    try { return typeof aimDotTo === 'function' ? aimDotTo(DISC_POS.x, DISC_POS.y + 0.04, DISC_POS.z) >= 0.62 : false; } catch (e) { return false; }
  }
  function discFocusable() {
    if (!SLEEP.midnightActive || SLEEP.busy || SLEEP.discTaken) return false;
    if (SLEEP.midIntro > 0 || SLEEP._midFading) return false;
    if (typeof seated !== 'undefined' && seated) return false;
    if (typeof playing !== 'undefined' && !playing) return false;
    try {
      const CS = W.__casino && W.__casino.CS;
      if (CS && (CS.modal || CS.stationMode)) return false;
      if (W.__cutscene && W.__cutscene.active) return false;
    } catch (e) { }
    return onOrNearBed() && lookingAtDisc();
  }
  function onBedPrompt() { return SLEEP.mode === 'awake' && !SLEEP.busy && nearBed() && !SLEEP.midnightActive; }

  /* ---------- focus targets: prompt + E always agree through part_03's registry ---------- */
  try {
    if (W.__interact && typeof W.__interact.add === 'function') {
      W.__interact.add({
        id: 'bed_sleep', owner: 'bed',
        pos: () => bedAimPoints(),
        reach: 4.0, dot: 0.58,
        can: () => {
          if (SLEEP.mode !== 'awake' || SLEEP.busy || SLEEP.midnightActive) return false;
          if (typeof seated !== 'undefined' && seated) return false;
          if (typeof propCarrying === 'function' && propCarrying()) return false;
          if (typeof playing !== 'undefined' && !playing) return false;
          try {
            const CS = W.__casino && W.__casino.CS;
            if (CS && (CS.modal || CS.stationMode)) return false;
            if (W.__cutscene && W.__cutscene.active) return false;
          } catch (e) { }
          return onOrNearBed() && lookingAtBed();
        },
        prompt: () => {
          if (SLEEP.mode !== 'awake' || SLEEP.busy || SLEEP.midnightActive || !onOrNearBed() || !lookingAtBed()) return '';
          return (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP USE — SLEEP' : 'E — SLEEP';
        },
        use: () => startSleep()
      });
      W.__interact.add({
        id: 'bed_disc', owner: 'bed',
        pos: () => ((SLEEP.midnightActive && !SLEEP.discTaken) ? [[DISC_POS.x, DISC_POS.y + 0.04, DISC_POS.z]] : null),
        reach: 1.65, dot: 0.62,
        can: () => discFocusable(),
        prompt: () => {
          if (!discFocusable()) return '';
          return (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP — TAKE THE ANTIVIRUS DISC' : 'E — TAKE THE ANTIVIRUS DISC';
        },
        use: () => takeDisc()
      });
    }
  } catch (e) { }

  /* ---------- resolve the void sequence ---------- */
  function takeDisc() {
    if (!SLEEP.midnightActive || SLEEP.discTaken) return false;
    if (SLEEP.busy) return false;
    SLEEP.busy = true; SLEEP.mode = 'disc'; SLEEP.t = 0; SLEEP.discTaken = true;
    SLEEP.midIntro = 0; SLEEP._midFading = false;
    try { document.body.classList.remove('bed-night'); } catch (e) { }
    try { if (SLEEP.discBtn) SLEEP.discBtn.classList.remove('on'); } catch (e) { }
    try { setLine(''); setCard(''); } catch (e) { }
    try { restoreSleepBody(); } catch (e) { }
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
        else { SLEEP.midnightActive = false; applyMidnight(false); SLEEP.mode = 'awake'; restoreSleepBody(); }
      } catch (e) { SLEEP.busy = false; SLEEP.mode = 'awake'; }
    }, 420);
    return true;
  }

  /* ---------- sleep flow ---------- */
  function softBedSfx(v) {
    // part_09 has no synth case for 'bed' (that call was silent) - use the soft existing sit/creak cue instead
    try { if (typeof sfx === 'function') sfx('sit', v == null ? 0.5 : v); } catch (e) { }
  }
  function beginSleepSetup() {
    ensureDom();
    if (!SLEEP.restPos) SLEEP.restPos = { x: player.x, y: player.y || 0, z: player.z, yaw: player.yaw, pitch: player.pitch };
    if (!SLEEP.bodySaved) saveBodyState();
    try { captureCamFrom(); } catch (e) { }
    try { document.body.classList.add('bed-night'); } catch (e) { }
    try { for (const k in keys) keys[k] = false; } catch (e) { }
    try { player.vx = 0; player.vz = 0; player.vy = 0; } catch (e) { }
    try { if (typeof showToast === 'function') showToast('', false); } catch (e) { }
  }
  function startSleep() {
    if (SLEEP.busy || SLEEP.mode !== 'awake') return false;
    try {
      if (typeof playing !== 'undefined' && !playing) return false;
      if (W.__cutscene && W.__cutscene.active) return false;
      if (W.__casino && W.__casino.CS && (W.__casino.CS.inCasino || W.__casino.CS.modal || W.__casino.CS.stationMode)) return false;
      if (W.__gladTheOne && W.__gladTheOne.active && W.__gladTheOne.active()) return false;
    } catch (e) { return false; }
    if (!onOrNearBed() || !lookingAtBed()) return false;
    ensureDom();
    SLEEP.busy = true; SLEEP.t = 0; SLEEP.special = allFive() && !endingDone();
    SLEEP._woke = false; SLEEP._woke2 = false; SLEEP._fade1 = false; SLEEP._toMid = false;
    SLEEP.mode = SLEEP.special ? 'lying' : 'normal';
    beginSleepSetup();
    applyLyingBody();
    if (SLEEP.special) {
      // lie down + inner monologue
      setLine('');
      setTimeout(() => { try { if (SLEEP.mode === 'lying') setLine('I made a mistake. Something is not right here, and I feel like that cable is the key..'); } catch (e) { } }, 700);
      softBedSfx(0.5);
    } else {
      setFade(1, 900);
      setLine('RESTING...');
      softBedSfx(0.42);
    }
    return true;
  }
  function restorePlayerAfterSleep(px, pz, yaw, pitch, py) {
    py = py || 0;
    try {
      player.x = px; player.z = pz; player.y = py; player.yaw = yaw; player.pitch = pitch;
      player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
    } catch (e) { }
    try { if (typeof yVis !== 'undefined') yVis = py; } catch (e) { }
  }
  function wakeMorning() {
    try { if (window.__dlg) window.__dlg.reset(); } catch (e) { }
    // called by part_44 endings (and normal sleep): restore day room + put player back beside the bed
    ensureDom();
    SLEEP.busy = false; SLEEP.mode = 'awake'; SLEEP.midnightActive = false; SLEEP.special = false; SLEEP._woke = false; SLEEP._woke2 = false; SLEEP._fade1 = false; SLEEP._toMid = false;
    SLEEP.midIntro = 0; SLEEP._midFading = false; SLEEP.pendingTimer = 0;
    SLEEP.discTaken = false; SLEEP.t = 0; SLEEP.restPos = null; SLEEP.camFrom = null; SLEEP.camLookFrom = null;
    applyMidnight(false);
    try { document.body.classList.remove('bed-night'); } catch (e) { }
    try { setLine(''); setCard(''); setFade(0, 10); } catch (e) { }
    try { if (SLEEP.discBtn) SLEEP.discBtn.classList.remove('on'); } catch (e) { }
    try { if (SLEEP.discG) SLEEP.discG.visible = false; } catch (e) { }
    const px = 0.08 * WS, pz = -0.88 * WS;   // clear floor just west of the bed edge (not inside the bed collider)
    restorePlayerAfterSleep(px, pz, 2.95, -0.04, 0);
    restoreSleepBody();
    try { if (typeof FIGHT !== 'undefined' && FIGHT) { FIGHT.hp = (typeof maxHpVal === 'function') ? maxHpVal() : 300; FIGHT.en = 100; FIGHT.dead = false; FIGHT.downed = false; } } catch (e) { }
    try { if (typeof W.__trophyGlow === 'function') W.__trophyGlow(0); } catch (e) { }
    // restore all door/world-visible flags that the bed-night overlay touched
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
  }
  function finishNormalWake() {
    SLEEP.mode = 'awake'; SLEEP.busy = false; SLEEP._woke = false; SLEEP._woke2 = false; SLEEP.t = 0;
    try { setCard(''); setLine(''); setFade(0, 10); } catch (e) { }
    try { document.body.classList.remove('bed-night'); } catch (e) { }
    const rp = SLEEP.restPos;
    if (rp) restorePlayerAfterSleep(rp.x, rp.z, rp.yaw, rp.pitch, rp.y || 0);
    SLEEP.restPos = null; SLEEP.camFrom = null; SLEEP.camLookFrom = null;
    restoreSleepBody();
    try { if (typeof FIGHT !== 'undefined' && FIGHT) { FIGHT.hp = (typeof maxHpVal === 'function') ? maxHpVal() : 300; FIGHT.en = 100; FIGHT.dead = false; FIGHT.downed = false; } } catch (e) { }
    try { if (typeof showToast === 'function') showToast('RESTED · FULLY HEALED', false); } catch (e) { }
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
  }
  function clearMidnight() {
    SLEEP.midnightActive = false; SLEEP.busy = false; SLEEP.mode = 'awake'; SLEEP.special = false;
    SLEEP.midIntro = 0; SLEEP._midFading = false; SLEEP.discTaken = false;
    try { document.body.classList.remove('bed-night'); } catch (e) { }
    applyMidnight(false); restoreSleepBody();
    try { if (SLEEP.discG) SLEEP.discG.visible = false; } catch (e) { }
    try { if (SLEEP.discBtn) SLEEP.discBtn.classList.remove('on'); } catch (e) { }
  }
  function restoreAllDebug() {
    SLEEP.pendingTimer++;
    applyMidnight(false);
    SLEEP.midnightActive = false; SLEEP.busy = false; SLEEP.mode = 'awake'; SLEEP.special = false;
    SLEEP._woke = false; SLEEP._woke2 = false; SLEEP._fade1 = false; SLEEP._toMid = false;
    SLEEP.midIntro = 0; SLEEP._midFading = false; SLEEP.discTaken = false;
    try { document.body.classList.remove('bed-night'); setLine(''); setCard(''); setFade(0, 10); if (SLEEP.discBtn) SLEEP.discBtn.classList.remove('on'); } catch (e) { }
    const rp = SLEEP.restPos;
    if (rp) { restorePlayerAfterSleep(rp.x, rp.z, rp.yaw || player.yaw, rp.pitch || player.pitch, rp.y || 0); SLEEP.restPos = null; }
    SLEEP.camFrom = null; SLEEP.camLookFrom = null;
    restoreSleepBody();
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
    return true;
  }

  /* ---------- use hook (outer wrapper): only handles the focused bed/disc target ---------- */
  const prevUse = (typeof doUse === 'function') ? doUse : null;
  const __bedUse = function () {
    if (SLEEP.busy || SLEEP.mode === 'normal' || SLEEP.mode === 'lying' || SLEEP.mode === 'disc' || SLEEP.mode === 'void' ||
        (SLEEP.mode === 'midnight' && (SLEEP.midIntro > 0 || SLEEP._midFading))) return true;
    try { if (W.__interact && typeof W.__interact.refresh === 'function') W.__interact.refresh(); } catch (e) { }
    const fid = (W.__interact && typeof W.__interact.id === 'function') ? W.__interact.id() : '';
    if (fid === 'bed_disc' && discFocusable()) { if (takeDisc()) return true; }
    if (fid === 'bed_sleep' && SLEEP.mode === 'awake' && !SLEEP.midnightActive && onOrNearBed() && lookingAtBed()) { if (startSleep()) return true; }
    return prevUse ? prevUse.apply(this, arguments) : false;
  };
  try { doUse = __bedUse; } catch (e) { }
  try { if (W.__room) W.__room.use = __bedUse; } catch (e) { }

  /* ---------- per-frame tick ---------- */
  function tick(dt) {
    if (!(dt > 0)) dt = 0.016; if (dt > 0.08) dt = 0.08;
    // gentle disc spin whenever the midnight disc is showing (also covers debug makeMidnight in awake mode)
    if (SLEEP.midnightActive && SLEEP.discG && !SLEEP.discTaken && SLEEP.discG.visible) {
      try { SLEEP.discG.rotation.y += dt * 0.35; } catch (e) { }
    }
    // dialogue pacing: hold the bedside monologue until click/tap (special midnight line only)
    let dtB = dt;
    try {
      if ((SLEEP.mode === 'normal' || SLEEP.mode === 'lying') && SLEEP.special && window.__dlg &&
        window.__dlg.hold('bed-mistake', window.__dlgMin('I made a mistake. Something is not right here, and I feel like that cable is the key..'))) dtB = 0;
    } catch (e) { }
    if (SLEEP.mode === 'normal') {
      SLEEP.t += dtB;
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      applyLyingBody(); applyCutsceneCam(SLEEP.t / 0.8);
      if (SLEEP.t > 1.15 && SLEEP.t < 2.15) { try { setLine(''); } catch (e) { } }
      if (SLEEP.t >= 2.25 && !SLEEP._woke) {
        SLEEP._woke = true;
        try { if (typeof FIGHT !== 'undefined' && FIGHT) { FIGHT.hp = (typeof maxHpVal === 'function') ? maxHpVal() : 300; FIGHT.en = 100; } } catch (e) { }
        try { document.body.classList.remove('bed-night'); } catch (e) { }
        try { setCard('MORNING'); } catch (e) { }
      }
      if (SLEEP.t >= 2.7 && SLEEP._woke && !SLEEP._woke2) { SLEEP._woke2 = true; try { setFade(0, 900); } catch (e) { } }
      if (SLEEP.t >= 3.9) finishNormalWake();
      return;
    }
    if (SLEEP.mode === 'lying') {
      SLEEP.t += dtB;
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      // lying/angled body on the mattress + camera framing toward the pillow side
      if (!SLEEP.restPos) beginSleepSetup();
      applyLyingBody();
      applyCutsceneCam(SLEEP.t / 1.25);
      if (SLEEP.t >= 3.0 && !SLEEP._fade1) { SLEEP._fade1 = true; try { setFade(1, 850); } catch (e) { } }
      if (SLEEP.t >= 4.0 && !SLEEP._toMid) {
        SLEEP._toMid = true;
        try { if (window.__dlg) window.__dlg.reset(); } catch (e) { }
        SLEEP.mode = 'midnight'; SLEEP.busy = false; SLEEP.t = 0; SLEEP.midnightActive = true; SLEEP._fade1 = false; SLEEP._toMid = false; SLEEP.discTaken = false;
        SLEEP.midIntro = 1.7; SLEEP._midFading = false;
        try { setLine(''); } catch (e) { }
        applyMidnight(true);
        // place the controllable player sitting beside the bed; during the brief intro the body stays lying + camera shows it
        try {
          document.body.classList.add('bed-night');
          // bedside floor position clear of the bed collider (on the west side, facing the room)
          player.x = BED.x - 1.02 * WS; player.z = BED.z + 0.15 * WS; player.y = 0; player.yaw = 2.78; player.pitch = -0.10;
          player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
          if (typeof yVis !== 'undefined') yVis = 0;
        } catch (e) { }
        try { setFade(0, 1200); } catch (e) { }
        try { setCard('03:33 AM'); } catch (e) { }
        setTimeout(() => { try { if (SLEEP.mode === 'midnight') setCard(''); } catch (e) { } }, 2200);
      }
      return;
    }
    if (SLEEP.mode === 'midnight') {
      try {
        if (SLEEP.midIntro > 0 || SLEEP._midFading) {
          // 03:33 awakening beat: character lies on the bed in moonlight before the camera hands control back
          try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
          applyLyingBody();
          applyCutsceneCam(1);
          if (!SLEEP._midFading) {
            SLEEP.midIntro -= dt;
            if (SLEEP.midIntro <= 0) {
              SLEEP._midFading = true;
              try { setFade(1, 100); } catch (e) { }
              const token = ++SLEEP.pendingTimer;
              setTimeout(() => {
                try {
                  if (token !== SLEEP.pendingTimer || SLEEP.mode !== 'midnight') return;
                  restoreSleepBody();
                  SLEEP._midFading = false; SLEEP.midIntro = 0;
                  setFade(0, 260);
                } catch (e) { SLEEP._midFading = false; SLEEP.midIntro = 0; }
              }, 130);
            }
          }
          try { if (SLEEP.discBtn) SLEEP.discBtn.classList.remove('on'); } catch (e) { }
          return;
        }
      } catch (e) { }
      // toggle disc button only when the disc is actually the focused target
      try {
        const fid = (W.__interact && typeof W.__interact.id === 'function') ? W.__interact.id() : '';
        if (SLEEP.discBtn) SLEEP.discBtn.classList.toggle('on', !SLEEP.busy && !SLEEP.discTaken && fid === 'bed_disc');
      } catch (e) { }
      return;
    }
    if (SLEEP.mode === 'disc' || SLEEP.mode === 'void') return;
    // awake / debug makeMidnight: show disc button only when focused
    try {
      const fid = (W.__interact && typeof W.__interact.id === 'function') ? W.__interact.id() : '';
      if (SLEEP.discBtn) SLEEP.discBtn.classList.toggle('on', SLEEP.midnightActive && !SLEEP.busy && !SLEEP.discTaken && fid === 'bed_disc');
    } catch (e) { }
  }
  try { frameHooks.push(tick); } catch (e) { }

  ensureDom();

  W.__bedSleep = {
    state: () => ({
      mode: SLEEP.mode, busy: SLEEP.busy, special: SLEEP.special, midnight: SLEEP.midnightActive, discTaken: SLEEP.discTaken,
      nearBed: nearBed(), allFive: allFive(), onBed: onOrNearBed(), lookingAtBed: lookingAtBed(), lookingAtDisc: lookingAtDisc(),
      lyingBody: !!(SLEEP.mode === 'lying' || ((SLEEP.mode === 'midnight') && (SLEEP.midIntro > 0 || SLEEP._midFading))),
      midIntro: +SLEEP.midIntro.toFixed(2)
    }),
    start: startSleep, takeDisc, wakeMorning, clearMidnight,
    makeMidnight: () => {
      SLEEP.midnightActive = true; SLEEP.discTaken = false; SLEEP.mode = 'midnight'; SLEEP.midIntro = 0; SLEEP._midFading = false; SLEEP.busy = false;
      applyMidnight(true);
      const d = buildDisc(); if (d) { d.visible = true; d.rotation.y = -0.35; }
      return true;
    },
    restore: restoreAllDebug,
    bed: BED, discPos: DISC_POS,
    debug: {
      skipToMidnight: () => {
        ensureDom();
        if (SLEEP.mode === 'awake' && !SLEEP.restPos) beginSleepSetup();
        if (!SLEEP.bodySaved) saveBodyState();
        SLEEP.special = true;
        SLEEP.mode = 'lying'; SLEEP.busy = true; SLEEP.t = 3.95;
        SLEEP._woke = false; SLEEP._woke2 = false; SLEEP._fade1 = false; SLEEP._toMid = false;
        try { document.body.classList.add('bed-night'); setCard(''); setLine(''); setFade(0, 10); } catch (e) { }
        applyLyingBody();
        return SLEEP.mode;
      },
      finishMidnight: () => {
        SLEEP.mode = 'awake'; SLEEP.busy = false; SLEEP.midnightActive = true; SLEEP.midIntro = 0; SLEEP._midFading = false;
        SLEEP.discTaken = false; restoreSleepBody(); applyMidnight(true);
        const d = buildDisc(); if (d) { d.visible = true; d.rotation.y = -0.35; }
        try { setLine(''); setCard(''); setFade(0, 10); } catch (e) { }
        return true;
      }
    }
  };
  // pre-create the moon light at boot with 0 intensity so entering the midnight scene never changes the light count
  try { SLEEP.moon = new THREE.DirectionalLight(0x7f9cff, 0); SLEEP.moon.position.set(-2.2, 3.2, -3.6); scene.add(SLEEP.moon); } catch (e) { }
})();
