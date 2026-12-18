/* PART 33 — TRENCH-COAT DOG DEALER: shady living-room NPC, illegal drugs, buffs/crashes, MP sync */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const CS = (W.__casino && W.__casino.CS) ? W.__casino.CS : null;
  const M = (W.__casino && W.__casino.M) ? W.__casino.M : null;

  /* ---------------- drugs ---------------- */
  const DRUGS = [
    { id: 'turbo', name: 'TURBO KIBBLE', price: 220, high: 8, crash: 4, color: 0xff6b2e, label: '2x SPEED + GIANT FISTS' },
    { id: 'moon', name: 'MOON DUST', price: 340, high: 8, crash: 3, color: 0x9df3ff, label: 'LOW GRAV MEGA JUMPS' },
    { id: 'demon', name: 'DEMON ESPRESSO', price: 280, high: 6, crash: 4, color: 0xff2b55, label: 'RAPID PUNCH + RED EYES' }
  ];
  const DRUG_BY_ID = {}; for (const d of DRUGS) DRUG_BY_ID[d.id] = d;

  /* ---------------- dealer state ---------------- */
  const DEALER = {
    g: null, built: false, visible: false,
    x: 2.6 * (typeof WORLD_SCALE !== 'undefined' ? WORLD_SCALE : 1.25),
    z: 5.6 * (typeof WORLD_SCALE !== 'undefined' ? WORLD_SCALE : 1.25),
    yaw: -1.2, t: 0, spawnCd: 40, activeT: 0, activeDur: 45,
    redGlow: null, redMat: null, promptPulse: 0
  };

  /* ---------------- drug state ---------------- */
  const DRUG = {
    self: null, // {kind, phase:'high'|'crash', t, dur, crashDur}
    remotes: new Map(), // id -> {kind, phase, t, dur, crashDur}
    highMulSpeed: 1, highMulJump: 1, highMulGrav: 1, highMulCd: 1,
    selfEye: null, selfEyeMat: null
  };

  /* ---------------- CSS ---------------- */
  try {
    const st = document.createElement('style'); st.id = 'dealer-style';
    st.textContent =
      '#drug-hud{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:55;pointer-events:none;opacity:0;transition:opacity .2s;font-family:inherit;text-align:center}' +
      'body.playing #drug-hud.show{opacity:1}' +
      '.dh-pill{display:inline-block;padding:6px 14px;border-radius:999px;font-weight:900;font-size:13px;letter-spacing:1px;text-shadow:0 0 8px rgba(0,0,0,.8);border:1px solid rgba(255,255,255,.25);backdrop-filter:blur(4px)}' +
      '.dh-high{background:linear-gradient(180deg,rgba(255,107,46,.85),rgba(120,30,10,.85));color:#ffe8d0;box-shadow:0 0 16px rgba(255,107,46,.5)}' +
      '.dh-crash{background:linear-gradient(180deg,rgba(80,0,120,.85),rgba(20,0,40,.85));color:#e8d0ff;box-shadow:0 0 16px rgba(120,0,200,.5)}' +
      '#dealer-modal .cas-item.dealer{border-color:#ff2b55;background:rgba(60,0,20,.35)}' +
      '#dealer-modal .dealer-price{color:#ff7b8a}';
    document.head.appendChild(st);
  } catch (e) { }

  /* ---------------- DOM ---------------- */
  const drugHud = document.createElement('div'); drugHud.id = 'drug-hud'; document.body.appendChild(drugHud);

  /* ---------------- audio: zipper cue ---------------- */
  function zipperSfx() {
    try {
      const a = (typeof casOut === 'function') ? casOut() : null;
      const ctx = a ? a.ctx : (typeof audioCtx === 'function' ? audioCtx() : null);
      if (!ctx) return;
      const out = a ? a.out : ctx.destination;
      const t0 = ctx.currentTime;
      // sketchy zipper: rapid rising clicks
      for (let i = 0; i < 9; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square';
        const f = 220 + i * 90;
        o.frequency.setValueAtTime(f, t0 + i * 0.045);
        o.frequency.exponentialRampToValueAtTime(f * 1.4, t0 + i * 0.045 + 0.035);
        g.gain.setValueAtTime(0.0001, t0 + i * 0.045);
        g.gain.exponentialRampToValueAtTime(0.18, t0 + i * 0.045 + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.045 + 0.04);
        o.connect(g); g.connect(out); o.start(t0 + i * 0.045); o.stop(t0 + i * 0.045 + 0.05);
      }
      // low rumble
      const o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sawtooth'; o2.frequency.value = 55;
      g2.gain.setValueAtTime(0.22, t0); g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      o2.connect(g2); g2.connect(out); o2.start(t0); o2.stop(t0 + 0.55);
    } catch (e) { }
  }

  /* ---------------- build dealer NPC ---------------- */
  function buildDealer() {
    if (DEALER.built) return;
    DEALER.built = true;
    const g = new THREE.Group();
    g.visible = false;
    // body: dog in trench coat
    const coatM = new THREE.MeshStandardMaterial({ color: 0x2a2218, roughness: 0.7, metalness: 0.05 });
    const furM = new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.85 });
    const darkM = new THREE.MeshStandardMaterial({ color: 0x141014, roughness: 0.6 });
    // legs (in coat)
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.5, 12), coatM);
      leg.position.set(sx * 0.18, 0.25, 0); g.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), darkM);
      foot.position.set(sx * 0.18, 0.02, 0.06); foot.scale.set(1.2, 0.5, 1.4); g.add(foot);
    }
    // coat body (big box)
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 0.5), coatM);
    body.position.set(0, 0.95, 0); g.add(body);
    // lapels
    for (const sx of [-1, 1]) {
      const lap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.5, 0.08), new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.8 }));
      lap.position.set(sx * 0.22, 1.05, 0.26); lap.rotation.y = sx * 0.35; g.add(lap);
    }
    // head (dog)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), furM);
    head.position.set(0, 1.62, 0.05); g.add(head);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.22), furM);
    snout.position.set(0, 1.55, 0.28); g.add(snout);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), darkM);
    nose.position.set(0, 1.58, 0.4); g.add(nose);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2b55, toneMapped: false }));
      eye.position.set(sx * 0.1, 1.68, 0.22); g.add(eye);
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.06), furM);
      ear.position.set(sx * 0.22, 1.82, 0.0); ear.rotation.z = sx * 0.4; g.add(ear);
    }
    // hat (fedora)
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.6 }));
    brim.position.set(0, 1.88, 0.05); g.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.18, 16), new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.6 }));
    crown.position.set(0, 1.99, 0.05); g.add(crown);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0x8b0000, roughness: 0.5 }));
    band.position.set(0, 1.9, 0.05); g.add(band);
    // red interact glow (pre-allocated sprite)
    const redTex = (typeof glowTex !== 'undefined') ? glowTex : null;
    let mat;
    if (redTex) mat = new THREE.SpriteMaterial({ map: redTex, color: 0xff2b55, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    else mat = new THREE.SpriteMaterial({ color: 0xff2b55, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    DEALER.redMat = mat;
    const sp = new THREE.Sprite(mat);
    sp.scale.set(1.4, 1.4, 1); sp.position.set(0, 2.35, 0); g.add(sp);
    DEALER.redGlow = sp;

    g.position.set(DEALER.x, 0, DEALER.z);
    g.rotation.y = DEALER.yaw;
    scene.add(g);
    DEALER.g = g;
  }

  /* ---------------- spawn logic ---------------- */
  function dealerNear() {
    if (!DEALER.visible || !DEALER.g) return false;
    const dx = player.x - DEALER.x, dz = player.z - DEALER.z;
    return Math.hypot(dx, dz) < 2.6 && player.y < 1.2;
  }
  function dealerPrompt() {
    if (!DEALER.visible || !playing) return '';
    if (!dealerNear()) return '';
    return IS_MOBILE ? 'TAP USE — DEAL (shady)' : 'E — DEAL (shady)';
  }
  function interactDealer() {
    if (!DEALER.visible || !dealerNear()) return false;
    openDealerModal();
    return true;
  }

  /* ---------------- dealer modal ---------------- */
  function openDealerModal() {
    if (CS && CS.modal) try { CS.casCloseModal(); } catch (e) { }
    const html = '<div class="cas-head"><h3 class="cas-title" style="color:#ff7b8a;text-shadow:0 0 12px rgba(255,60,80,.6)">SHADY DOG · DEALER</h3><button class="cas-x" id="cas-x">✕</button></div>' +
      '<div class="cas-note" style="margin-bottom:8px">"Heh heh. Don\'t tell Jazzy. Cash only, no refunds, no regrets... maybe regrets."</div>' +
      '<div class="cas-shop-list" id="dealer-list"></div>' +
      '<div class="cas-note">Effects are short. Comedowns are brutal. You have been warned.</div>';
    if (CS && typeof CS.casOpenModal === 'function') {
      CS.casOpenModal(html);
      const list = $c('dealer-list') || document.getElementById('dealer-list');
      if (list) {
        for (const d of DRUGS) {
          const card = document.createElement('div');
          card.className = 'cas-item dealer';
          card.innerHTML = '<h4>' + d.name + '</h4><p>' + d.label + '</p>' +
            '<p style="font-size:10px;opacity:.7">High ' + d.high + 's · Crash ' + d.crash + 's</p>' +
            '<div class="cas-row"><span class="cas-price dealer-price">$' + d.price + '</span>' +
            '<button class="cas-btn red sm" data-drug="' + d.id + '">BUY</button></div>';
          list.appendChild(card);
        }
        list.querySelectorAll('button[data-drug]').forEach(btn => {
          btn.onclick = () => buyDrug(btn.getAttribute('data-drug'));
        });
      }
    } else {
      // fallback: alert
      try { alert('Dealer shop unavailable'); } catch (e) { }
    }
  }

  function buyDrug(kind) {
    const d = DRUG_BY_ID[kind]; if (!d) return;
    if (M && typeof M.money === 'number' && M.money < d.price) {
      try { if (typeof casSfx === 'function') casSfx('err'); } catch (e) { }
      try { if (typeof showToast === 'function') showToast('NOT ENOUGH CASH', false); } catch (e) { }
      return;
    }
    if (M) { M.money -= d.price; try { if (typeof casPersist === 'function') casPersist(); } catch (e) { } try { if (typeof casHud === 'function') casHud(); } catch (e) { } }
    zipperSfx();
    try { if (typeof camShake !== 'undefined') camShake = Math.max(camShake || 0, 0.35); } catch (e) { }
    try { if (typeof showToast === 'function') showToast(d.name + ' · ' + d.label, true); } catch (e) { }
    // apply
    startDrug(kind, (typeof MP !== 'undefined' && MP.myId) ? MP.myId : 'local');
    // broadcast
    try {
      const msg = { t: 'drug', act: 'start', i: (typeof MP !== 'undefined' ? MP.myId : 'local'), kind: kind, ts: Date.now() };
      if (typeof extraSend === 'function') extraSend(msg);
    } catch (e) { }
    if (CS && typeof CS.casCloseModal === 'function') try { CS.casCloseModal(); } catch (e) { }
  }

  /* ---------------- drug application ---------------- */
  function startDrug(kind, playerId) {
    const d = DRUG_BY_ID[kind]; if (!d) return;
    const id = playerId || 'local';
    const isSelf = (!MP || id === MP.myId || id === 'local');
    if (isSelf) {
      DRUG.self = { kind: kind, phase: 'high', t: d.high, dur: d.high, crashDur: d.crash };
      // speed/jump/cd/gravity modifiers
      if (kind === 'turbo') { DRUG.highMulSpeed = 2.0; DRUG.highMulJump = 1; DRUG.highMulGrav = 1; DRUG.highMulCd = 1; }
      else if (kind === 'moon') { DRUG.highMulSpeed = 1; DRUG.highMulJump = 1.8; DRUG.highMulGrav = 0.35; DRUG.highMulCd = 1; }
      else if (kind === 'demon') { DRUG.highMulSpeed = 1.15; DRUG.highMulJump = 1; DRUG.highMulGrav = 1; DRUG.highMulCd = 0.35; }
      // eye glow for demon
      if (kind === 'demon') ensureSelfEye(true);
      // giant fists for turbo
      if (kind === 'turbo') setSelfFists(1.9);
      // red eye glow handled in tick
      try { if (typeof sfx === 'function') sfx('pickup'); } catch (e) { }
    } else {
      DRUG.remotes.set(id, { kind: kind, phase: 'high', t: d.high, dur: d.high, crashDur: d.crash });
      // visual flags on remote
      const r = (typeof MP !== 'undefined') ? MP.remotes.get(id) : null;
      if (r) { r.drug = DRUG.remotes.get(id); if (r.tgt) r.tgt.drug = r.drug; }
    }
  }

  function ensureSelfEye(on) {
    if (!selfBody) return;
    const P = selfBody.userData && selfBody.userData.parts;
    const head = P && P.head;
    if (!head) return;
    if (on) {
      if (!DRUG.selfEye) {
        const mat = new THREE.SpriteMaterial({ color: 0xff2b55, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(mat);
        sp.scale.set(0.18, 0.18, 1); sp.position.set(0, 0.05, -0.12);
        head.add(sp);
        DRUG.selfEye = sp; DRUG.selfEyeMat = mat;
      }
      if (DRUG.selfEye) DRUG.selfEye.visible = true;
    } else {
      if (DRUG.selfEye) DRUG.selfEye.visible = false;
    }
  }

  function setSelfFists(scale) {
    try {
      if (typeof fistR !== 'undefined' && fistR) fistR.scale.setScalar(scale);
      if (typeof fistL !== 'undefined' && fistL) fistL.scale.setScalar(scale);
    } catch (e) { }
  }

  /* ---------------- speedMul / jump / gravity wrappers ---------------- */
  try {
    const origSpeed = (typeof speedMul === 'function') ? speedMul : null;
    // chain: capture current (casino-wrapped) and re-wrap
    let baseSpeed = origSpeed;
    speedMul = function () {
      let m = baseSpeed ? baseSpeed() : 1;
      const dr = DRUG.self;
      if (dr && dr.phase === 'high') {
        if (dr.kind === 'turbo') m *= 2.0;
        else if (dr.kind === 'demon') m *= 1.15;
      } else if (dr && dr.phase === 'crash') {
        m *= 0.45;
      }
      return m;
    };
  } catch (e) { }
  // jump wrapper
  try {
    const origJump = (typeof doJump === 'function') ? doJump : null;
    if (origJump) {
      doJump = function () {
        if (DRUG.self && DRUG.self.phase === 'high' && DRUG.self.kind === 'moon') {
          // mega jump: boost vy after original
          origJump();
          try { player.vy = (player.vy || 0) * 1.8; } catch (e) { }
          return;
        }
        if (DRUG.self && DRUG.self.phase === 'crash') {
          // no jumping during crash
          return;
        }
        return origJump();
      };
    }
  } catch (e) { }
  // gravity multiplier global (used if part_03 patched); also apply in stepMovement via monkey? We'll patch window and hope part_03 reads it.
  // Since GRAV is const, we instead adjust vy in frame hook before physics? Physics already ran. Instead, for moon dust low grav,
  // we reduce gravity by adding upward vy each frame in frame hook (after physics) — approximate but OK.
  // We'll handle in tick.

  /* ---------------- drug tick ---------------- */
  function drugTick(dt) {
    // self
    const ds = DRUG.self;
    if (ds) {
      ds.t -= dt;
      if (ds.phase === 'high' && ds.t <= 0) {
        // switch to crash
        ds.phase = 'crash';
        ds.t = ds.crashDur;
        // remove high modifiers visuals
        if (ds.kind === 'turbo') setSelfFists(1.0);
        if (ds.kind === 'demon') ensureSelfEye(false);
        // broadcast crash
        try { extraSend({ t: 'drug', act: 'crash', i: (MP ? MP.myId : 'local'), kind: ds.kind }); } catch (e) { }
        try { if (typeof showToast === 'function') showToast('CRASH · ' + ds.kind.toUpperCase(), false); } catch (e) { }
        try { if (typeof camShake !== 'undefined') camShake = Math.max(camShake || 0, 0.4); } catch (e) { }
      } else if (ds.phase === 'crash' && ds.t <= 0) {
        // end
        try { extraSend({ t: 'drug', act: 'end', i: (MP ? MP.myId : 'local'), kind: ds.kind }); } catch (e) { }
        DRUG.self = null;
        DRUG.highMulSpeed = 1; DRUG.highMulJump = 1; DRUG.highMulGrav = 1; DRUG.highMulCd = 1;
        setSelfFists(1.0);
        ensureSelfEye(false);
      }
    }
    // remotes
    DRUG.remotes.forEach((dr, id) => {
      dr.t -= dt;
      if (dr.phase === 'high' && dr.t <= 0) {
        dr.phase = 'crash'; dr.t = dr.crashDur;
        try { extraSend({ t: 'drug', act: 'crash', i: id, kind: dr.kind }); } catch (e) { }
      } else if (dr.phase === 'crash' && dr.t <= 0) {
        dr.phase = 'ended';
        try { extraSend({ t: 'drug', act: 'end', i: id, kind: dr.kind }); } catch (e) { }
      }
      const r = (typeof MP !== 'undefined') ? MP.remotes.get(id) : null;
      if (r) { r.drug = dr; if (r.tgt) r.tgt.drug = dr; }
    });
    // cleanup ended
    for (const [id, dr] of DRUG.remotes.entries()) {
      if (dr.phase === 'ended') DRUG.remotes.delete(id);
    }
    // low gravity for moon dust high: apply upward vy reduction (approx)
    if (ds && ds.phase === 'high' && ds.kind === 'moon') {
      try { player.vy += 6 * dt; } catch (e) { } // reduce gravity effect
    }
    // pass-out crash: zero movement + camera drop
    if (ds && ds.phase === 'crash' && ds.kind === 'demon') {
      try { player.vx = 0; player.vz = 0; keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = false; } catch (e) { }
    }
    // moon dust crash: sideways ragdoll
    if (ds && ds.phase === 'crash' && ds.kind === 'moon') {
      try { player.vx += (Math.random() - 0.5) * 8 * dt; player.vz += (Math.random() - 0.5) * 8 * dt; } catch (e) { }
    }
    // turbo crash: dizzy slow-mo already via speed; camera wobble
  }

  /* ---------------- visual tick (camera FOV, wobble, color) ---------------- */
  function visualTick(dt) {
    const ds = DRUG.self;
    // base FOV restore
    const baseFov = (typeof BASE_FOV === 'number') ? BASE_FOV : camera.fov;
    if (ds) {
      if (ds.phase === 'high') {
        if (ds.kind === 'turbo') {
          // FOV kick
          try { camera.fov = Math.min(95, baseFov + 6); camera.updateProjectionMatrix(); } catch (e) { }
        } else if (ds.kind === 'demon') {
          try { camera.fov = Math.min(90, baseFov + 4); camera.updateProjectionMatrix(); } catch (e) { }
        }
      } else if (ds.phase === 'crash') {
        // wobble
        try {
          camera.rotation.z = Math.sin(totalT * 12) * 0.06;
          camera.fov = Math.max(55, baseFov - 8);
          camera.updateProjectionMatrix();
        } catch (e) { }
      }
    } else {
      // restore
      try { if (Math.abs(camera.fov - baseFov) > 0.1) { camera.fov += (baseFov - camera.fov) * 0.15; camera.updateProjectionMatrix(); } } catch (e) { }
      try { camera.rotation.z *= 0.85; } catch (e) { }
    }
    // color shift: adjust scene fog? lightweight: toggle a CSS filter on canvas for demon high
    try {
      const cv = renderer && renderer.domElement;
      if (cv) {
        if (ds && ds.phase === 'high' && ds.kind === 'demon') {
          cv.style.filter = 'saturate(1.6) hue-rotate(-15deg)';
        } else if (ds && ds.phase === 'crash') {
          cv.style.filter = 'saturate(0.6) brightness(0.85)';
        } else {
          cv.style.filter = '';
        }
      }
    } catch (e) { }
  }

  /* ---------------- HUD timer update ---------------- */
  function updateDrugHud() {
    const ds = DRUG.self;
    if (!ds) { drugHud.classList.remove('show'); drugHud.innerHTML = ''; return; }
    const d = DRUG_BY_ID[ds.kind];
    const high = ds.phase === 'high';
    const cls = high ? 'dh-high' : 'dh-crash';
    const label = high ? ('HIGH · ' + d.name) : ('CRASH · ' + d.name);
    drugHud.innerHTML = '<span class="dh-pill ' + cls + '">' + label + ' · ' + Math.ceil(ds.t) + 's</span>';
    drugHud.classList.add('show');
  }

  /* ---------------- remote visuals ---------------- */
  function updateRemoteVisuals() {
    if (typeof MP === 'undefined' || !MP.remotes) return;
    MP.remotes.forEach((r, id) => {
      const dr = r.drug || (r.tgt && r.tgt.drug);
      if (!dr) return;
      const char = r.avatar || r.char;
      if (!char) return;
      try {
        const P = char.userData && char.userData.parts;
        // eye glow
        if (dr.kind === 'demon' && dr.phase === 'high') {
          if (!char.userData._drugEye) {
            const mat = new THREE.SpriteMaterial({ color: 0xff2b55, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
            const sp = new THREE.Sprite(mat); sp.scale.set(0.18, 0.18, 1);
            if (P && P.head) { P.head.add(sp); sp.position.set(0, 0.05, -0.12); }
            else { char.add(sp); sp.position.set(0, 1.7, 0); }
            char.userData._drugEye = sp;
          }
          if (char.userData._drugEye) char.userData._drugEye.visible = true;
        } else {
          if (char.userData._drugEye) char.userData._drugEye.visible = false;
        }
        // giant fists for turbo high
        if (dr.kind === 'turbo' && dr.phase === 'high') {
          if (P) { if (P.armL) P.armL.scale.setScalar(1.6); if (P.armR) P.armR.scale.setScalar(1.6); }
        } else {
          if (P) { if (P.armL) P.armL.scale.setScalar(1); if (P.armR) P.armR.scale.setScalar(1); }
        }
        // collapse on crash (demon pass-out)
        if (dr.phase === 'crash' && (dr.kind === 'demon' || dr.kind === 'moon')) {
          char.rotation.x = 1.35;
          if (char.position) char.position.y = 0.05;
        } else {
          char.rotation.x = 0;
        }
      } catch (e) { }
    });
  }

  /* ---------------- handleExtraMsg wrapper ---------------- */
  function handleDrugMsg(d) {
    if (!d || d.t !== 'drug') return false;
    if (d.act === 'start') {
      if (d.i && d.i !== (MP ? MP.myId : null)) startDrug(d.kind, d.i);
      return true;
    }
    if (d.act === 'crash') {
      const dr = DRUG.remotes.get(d.i) || (DRUG.self && DRUG.self.kind === d.kind ? DRUG.self : null);
      if (dr) { dr.phase = 'crash'; dr.t = dr.crashDur; }
      // if self? shouldn't happen (self transitions locally)
      return true;
    }
    if (d.act === 'end') {
      if (d.i === (MP ? MP.myId : null)) {
        // already handled locally; ignore
      } else {
        DRUG.remotes.delete(d.i);
        const r = (typeof MP !== 'undefined') ? MP.remotes.get(d.i) : null;
        if (r) { r.drug = null; if (r.tgt) r.tgt.drug = null; }
      }
      return true;
    }
    return true;
  }
  function handleDealerMsg(d) {
    if (!d || d.t !== 'dealer') return false;
    if (d.act === 'spawn') {
      DEALER.visible = true;
      if (DEALER.g) DEALER.g.visible = true;
      if (typeof d.x === 'number') DEALER.x = d.x;
      if (typeof d.z === 'number') DEALER.z = d.z;
      if (DEALER.g) { DEALER.g.position.set(DEALER.x, 0, DEALER.z); }
      return true;
    }
    if (d.act === 'hide') {
      DEALER.visible = false;
      if (DEALER.g) DEALER.g.visible = false;
      return true;
    }
    return true;
  }

  try {
    const prev = (typeof handleExtraMsg === 'function') ? handleExtraMsg : null;
    handleExtraMsg = function (d) {
      if (handleDrugMsg(d)) return true;
      if (handleDealerMsg(d)) return true;
      return prev ? prev(d) : false;
    };
  } catch (e) { }

  /* ---------------- dealer spawn tick ---------------- */
  function dealerTick(dt) {
    DEALER.t += dt;
    if (DEALER.visible) {
      DEALER.activeT += dt;
      // red glow pulse
      if (DEALER.redMat) {
        const k = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(DEALER.t * 4.2));
        DEALER.redMat.opacity = k;
      }
      if (DEALER.activeT >= DEALER.activeDur) {
        // hide
        DEALER.visible = false;
        DEALER.activeT = 0;
        if (DEALER.g) DEALER.g.visible = false;
        // show normal Jazzy again
        try { if (typeof DOG !== 'undefined' && DOG.g) DOG.g.visible = true; } catch (e) { }
        try { extraSend({ t: 'dealer', act: 'hide' }); } catch (e) { }
        DEALER.spawnCd = 50 + Math.random() * 60;
      }
    } else {
      DEALER.spawnCd -= dt;
      if (DEALER.spawnCd <= 0) {
        // spawn
        // pick shady corner
        const ws = (typeof WORLD_SCALE !== 'undefined') ? WORLD_SCALE : 1.25;
        const corners = [[2.6 * ws, 5.6 * ws], [-2.6 * ws, 5.6 * ws], [2.4 * ws, 2.6 * ws]];
        const c = corners[Math.floor(Math.random() * corners.length)];
        DEALER.x = c[0]; DEALER.z = c[1];
        DEALER.yaw = Math.atan2(-DEALER.x, -DEALER.z + 4) || -1.2;
        if (DEALER.g) { DEALER.g.position.set(DEALER.x, 0, DEALER.z); DEALER.g.rotation.y = DEALER.yaw; DEALER.g.visible = true; }
        DEALER.visible = true;
        DEALER.activeT = 0;
        // hide normal Jazzy
        try { if (typeof DOG !== 'undefined' && DOG.g) DOG.g.visible = false; } catch (e) { }
        try { extraSend({ t: 'dealer', act: 'spawn', x: DEALER.x, z: DEALER.z }); } catch (e) { }
        DEALER.spawnCd = 1e9;
      }
    }
  }

  /* ---------------- doUse / prompt wrappers ---------------- */
  try {
    const origUse = doUse;
    doUse = function () {
      if (interactDealer()) return true;
      return origUse();
    };
  } catch (e) { }
  // prompt: add dealerPrompt into part_03 prompt chain by wrapping? part_03 calls dogPrompt etc. We'll inject via monkey: redefine a global that part_03 checks? It checks dealerPrompt? Not yet. Instead, append to promptText in frame hook.
  // We'll handle prompt in frame hook below.

  /* ---------------- frame hook ---------------- */
  frameHooks.push(function (dt) {
    // dealer spawn (host or solo)
    const net = (typeof mpNetActive === 'function') ? mpNetActive() : false;
    const isHost = (typeof MP !== 'undefined') ? MP.isHost : true;
    if (!net || isHost) dealerTick(dt);
    // drug tick
    drugTick(dt);
    // visuals
    visualTick(dt);
    updateDrugHud();
    updateRemoteVisuals();
    // prompt override
    try {
      if (playing && DEALER.visible) {
        const dp = dealerPrompt();
        if (dp) {
          promptText = dp;
          const el = $c('prompt'); if (el) { el.textContent = dp; el.classList.add('show'); }
        }
      }
    } catch (e) { }
    // eye glow pulse for self demon high
    if (DRUG.self && DRUG.self.phase === 'high' && DRUG.self.kind === 'demon' && DRUG.selfEye) {
      const k = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(totalT * 8));
      if (DRUG.selfEyeMat) DRUG.selfEyeMat.opacity = k;
      DRUG.selfEye.scale.setScalar(0.16 + 0.06 * Math.sin(totalT * 6));
    }
  });

  /* ---------------- build at boot ---------------- */
  try { buildDealer(); } catch (e) { console.warn('[dealer] build failed', e); }
  // hide initially
  if (DEALER.g) DEALER.g.visible = false;

  /* ---------------- prewarm task ---------------- */
  try {
    if (!W.__prewarm) W.__prewarm = [];
    W.__prewarm.push({ run: async () => { try { buildDealer(); } catch (e) { } }, show: () => { if (DEALER.g) { DEALER.g.visible = true; } }, hide: () => { if (DEALER.g) { DEALER.g.visible = false; } } });
  } catch (e) { }

  /* ---------------- exports ---------------- */
  W.__dealer = { DEALER, DRUG, DRUGS, startDrug, buyDrug, openDealerModal, dealerNear };
})();
