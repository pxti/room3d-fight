/* PART 36 — COLOSSEUM ARENA + RADIAL INTERACTION MENU */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const selfId = () => (typeof MP !== 'undefined' && MP.myId) ? MP.myId : 'local';
  const CS = W.__casino ? W.__casino.CS : null;
  const CX = 0, CZ = -2000; // colosseum location

  /* ---------------- build colosseum ---------------- */
  let colBuilt = false, colG = null;
  function buildColosseum() {
    if (colBuilt) return; colBuilt = true;
    const g = new THREE.Group(); g.position.set(CX, 0, CZ); g.visible = false; scene.add(g); colG = g;
    // ground arena
    const floor = new THREE.Mesh(new THREE.CircleGeometry(28, 48), new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; g.add(floor);
    // sand ring
    const sand = new THREE.Mesh(new THREE.RingGeometry(26, 30, 48), new THREE.MeshStandardMaterial({ color: 0xc9b07a, roughness: 1 }));
    sand.rotation.x = -Math.PI / 2; sand.position.y = 0.01; g.add(sand);
    // walls / tiers
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = Math.cos(a) * 34, z = Math.sin(a) * 34;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8, 2.2), new THREE.MeshStandardMaterial({ color: 0x6a5a4a, roughness: 0.85 }));
      pillar.position.set(x, 4, z); g.add(pillar);
    }
    // outer wall
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(38, 38, 10, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.9, side: THREE.DoubleSide }));
    wall.position.y = 5; g.add(wall);
    // gates
    for (const sx of [-1, 1]) {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(6, 7, 1.2), new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.7 }));
      gate.position.set(sx * 6, 3.5, -34); g.add(gate);
    }
    // lights
    const pl = new THREE.PointLight(0xffd28a, 2, 60); pl.position.set(0, 18, 0); g.add(pl);
    g.add(new THREE.HemisphereLight(0xffe9c8, 0x3a2a1a, 0.6));
    // spawn markers
    const m1 = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.1, 16), new THREE.MeshBasicMaterial({ color: 0xff4040, transparent: true, opacity: 0.6 }));
    m1.position.set(-6, 0.05, 0); g.add(m1);
    const m2 = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.1, 16), new THREE.MeshBasicMaterial({ color: 0x4080ff, transparent: true, opacity: 0.6 }));
    m2.position.set(6, 0.05, 0); g.add(m2);
  }

  /* ---------------- arena mode ---------------- */
  let arenaActive = false, arenaSaved = null, arenaOpp = null;
  function enterArena(oppId) {
    if (arenaActive) return;
    buildColosseum();
    arenaActive = true;
    arenaOpp = oppId;
    arenaSaved = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
    // teleport self and opponent
    player.x = CX - 6; player.z = CZ; player.y = 0; player.yaw = 0; player.pitch = 0;
    if (player.vx != null) { player.vx = 0; player.vz = 0; }
    try { extraSend({ t: 'arena', act: 'enter', i: selfId(), opp: oppId, x: CX + 6, z: CZ }); } catch (e) { }
    if (colG) colG.visible = true;
    worldRoot.visible = false;
    try { if (typeof showToast === 'function') showToast('ARENA MODE', true); } catch (e) { }
  }
  function exitArena() {
    if (!arenaActive) return;
    arenaActive = false;
    if (colG) colG.visible = false;
    worldRoot.visible = true;
    if (arenaSaved) { player.x = arenaSaved.x; player.z = arenaSaved.z; player.yaw = arenaSaved.yaw; player.pitch = arenaSaved.pitch; }
    if (player.vx != null) { player.vx = 0; player.vz = 0; }
    try { extraSend({ t: 'arena', act: 'exit', i: selfId() }); } catch (e) { }
    arenaSaved = null; arenaOpp = null;
  }

  /* handle arena messages */
  function handleArenaMsg(d) {
    if (!d || d.t !== 'arena') return false;
    if (d.act === 'enter') {
      if (d.opp === selfId()) {
        // we are the opponent: teleport
        buildColosseum();
        player.x = d.x; player.z = d.z; player.y = 0; player.yaw = Math.PI; player.pitch = 0;
        if (player.vx != null) { player.vx = 0; player.vz = 0; }
        if (colG) colG.visible = true;
        worldRoot.visible = false;
        arenaActive = true;
      }
      return true;
    }
    if (d.act === 'exit') {
      if (colG) colG.visible = false;
      worldRoot.visible = true;
      arenaActive = false;
      return true;
    }
    return true;
  }
  try {
    const prev = (typeof handleExtraMsg === 'function') ? handleExtraMsg : null;
    handleExtraMsg = function (d) { if (handleArenaMsg(d)) return true; return prev ? prev(d) : false; };
  } catch (e) { }

  /* ---------------- clean monochrome interaction panel ---------------- */
  try {
    const st = document.createElement('style'); st.id = 'col-style';
    st.textContent =
      '#interact-btn{position:fixed;left:50%;bottom:calc(118px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:99990;display:none;padding:8px 13px;background:rgba(0,0,0,.9);color:#fff;border:1.5px solid #fff;border-radius:2px;font-family:inherit;font-weight:900;font-size:11px;letter-spacing:.14em;text-transform:uppercase;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.55);backdrop-filter:blur(4px);white-space:nowrap}' +
      '#interact-btn:hover{background:#fff;color:#000}' +
      '#radial-menu{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:99999;display:none;pointer-events:auto;font-family:inherit;user-select:none;-webkit-user-select:none}' +
      '.rp-card{width:min(292px,78vw);background:rgba(6,6,8,.96);border:2px solid #fff;border-radius:3px;padding:12px 12px 11px;color:#fff;box-shadow:0 18px 60px rgba(0,0,0,.72),0 0 0 1px rgba(0,0,0,.8);backdrop-filter:blur(6px)}' +
      '.rp-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:9px}' +
      '.rp-kicker{font-size:9px;letter-spacing:.22em;text-transform:uppercase;opacity:.55;font-weight:800;line-height:1.2}' +
      '.rp-name{font-size:15px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;line-height:1.25;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px}' +
      '.rp-x{width:24px;height:24px;flex:none;border:1px solid rgba(255,255,255,.55);background:transparent;color:#fff;font-weight:900;font-size:12px;line-height:1;cursor:pointer;border-radius:2px;padding:0}' +
      '.rp-x:hover{background:#fff;color:#000}' +
      '.rp-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}' +
      '.rp-btn{appearance:none;border:1px solid rgba(255,255,255,.5);background:transparent;color:#fff;font-family:inherit;font-weight:900;font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;padding:9px 6px;border-radius:2px;cursor:pointer;transition:background .1s,color .1s}' +
      '.rp-btn:hover,.rp-btn:focus-visible{background:#fff;color:#000;outline:none}' +
      '.rp-btn.wide{grid-column:1/-1}' +
      '.rp-btn.primary{border-color:#fff;background:#fff;color:#000}' +
      '.rp-btn.primary:hover{background:#000;color:#fff}' +
      '.rp-foot{font-size:9px;letter-spacing:.12em;opacity:.45;text-align:center;margin-top:9px;font-weight:700;text-transform:uppercase}';
    document.head.appendChild(st);
  } catch (e) { }

  const radial = document.createElement('div');
  radial.id = 'radial-menu';
  document.body.appendChild(radial);

  let radialTarget = null, radialOpen = false;
  function openRadial(targetId) {
    if (!targetId) return;
    const r = (typeof MP !== 'undefined' && MP && MP.remotes && MP.remotes.get) ? MP.remotes.get(targetId) : null;
    const isBot = !!(r && r.isBot);
    const safeName = String((r && r.name) ? r.name : 'PLAYER').replace(/[<>&"]/g, '').slice(0, 24);
    radialTarget = targetId;
    radialOpen = true;
    radial.style.display = 'block';
    radial.innerHTML = '<div class="rp-card">' +
      '<div class="rp-head"><div><div class="rp-kicker">' + (isBot ? 'INTERACT ? BOT' : 'INTERACT ? PLAYER') + '</div><div class="rp-name">' + safeName + '</div></div><button class="rp-x" id="rp-close" type="button" aria-label="Close">?</button></div>' +
      '<div class="rp-grid">' +
      (isBot ? '' : '<button class="rp-btn primary wide" type="button" data-act="arena">CHALLENGE TO ARENA</button>') +
      '<button class="rp-btn" type="button" data-act="wave">WAVE</button>' +
      '<button class="rp-btn" type="button" data-act="laugh">LAUGH</button>' +
      '<button class="rp-btn" type="button" data-act="dance">DANCE</button>' +
      '<button class="rp-btn" type="button" data-act="point">POINT</button>' +
      '<button class="rp-btn" type="button" data-act="taunt">TAUNT</button>' +
      '<button class="rp-btn" type="button" data-act="gg">GG</button>' +
      '</div><div class="rp-foot">ESC / F TO CLOSE</div></div>';
    radial.querySelectorAll('.rp-btn').forEach(b => {
      b.onclick = (e) => { e.stopPropagation(); handleRadial(b.dataset.act); };
    });
    const xb = radial.querySelector('#rp-close'); if (xb) xb.onclick = (e) => { e.stopPropagation(); closeRadial(); };
  }
  function closeRadial() { radialOpen = false; radial.style.display = 'none'; radialTarget = null; }

  function handleRadial(act) {
    if (act === 'close') { closeRadial(); return; }
    if (act === 'arena') {
      if (radialTarget) enterArena(radialTarget);
      closeRadial(); return;
    }
    // emote
    try { if (typeof v2Emote === 'function') v2Emote(act); } catch (e) { }
    closeRadial();
  }

  /* nearest friendly target (remote player or bot) ? close proximity + roughly in view only */
  function nearestInteractTarget() {
    try {
      if (typeof playing !== 'undefined' && !playing) return null;
      if (typeof CS !== 'undefined' && CS && CS.modal) return null;
      if (typeof seated !== 'undefined' && seated) return null;
      if (window.__cutscene && window.__cutscene.active) return null;
      if (typeof MP === 'undefined' || !MP || !MP.remotes) return null;
      let bestId = null, bestD = 1.9;   // was 4 m ? only when actually next to them
      for (const [id, r] of MP.remotes) {
        if (!r) continue;
        const rx = (r.cur ? r.cur.x : r.x), rz = (r.cur ? r.cur.z : r.z);
        if (!isFinite(rx) || !isFinite(rz)) continue;
        if (r.tgt && (r.tgt.dead || r.tgt.downed)) continue;
        const dx = rx - player.x, dz = rz - player.z, d = Math.hypot(dx, dz);
        if (d > bestD || d < 0.01) continue;
        let dot = 1;
        try { if (typeof aimDotTo === 'function') dot = aimDotTo(rx, (player.y || 0) + 1.05, rz); } catch (e) { dot = 1; }
        if (d > 0.75 && dot < 0.12) continue;   // don't pop up for someone behind the camera
        bestD = d; bestId = id;
      }
      return bestId;
    } catch (e) { return null; }
  }
  function targetStillNear(id) {
    if (!id || typeof MP === 'undefined' || !MP || !MP.remotes) return false;
    const r = MP.remotes.get(id); if (!r) return false;
    const rx = (r.cur ? r.cur.x : r.x), rz = (r.cur ? r.cur.z : r.z);
    if (!isFinite(rx) || !isFinite(rz)) return false;
    if (r.tgt && (r.tgt.dead || r.tgt.downed)) return false;
    return Math.hypot(rx - player.x, rz - player.z) < 2.45;
  }

  // compact interaction button near the bottom (opens the panel for the nearest nearby target)
  const interactBtn = document.createElement('button');
  interactBtn.id = 'interact-btn';
  interactBtn.type = 'button';
  interactBtn.textContent = 'INTERACT [F]';
  document.body.appendChild(interactBtn);
  interactBtn.onclick = () => { const id = nearestInteractTarget(); if (id) openRadial(id); };

  let nearT = 0, nearShown = false, nearSig = '';
  frameHooks.push(function (dt) {
    if (radialOpen) { if (!targetStillNear(radialTarget)) closeRadial(); }
    nearT += dt;
    if (nearT < 0.08) return;
    nearT = 0;
    const id = nearestInteractTarget();
    const show = !!(id && !radialOpen);
    if (show !== nearShown) { nearShown = show; interactBtn.style.display = show ? 'block' : 'none'; }
    if (show && id) {
      const r = MP.remotes.get(id);
      const nm = String((r && r.name) ? r.name : 'PLAYER').replace(/[<>&"]/g, '').slice(0, 18);
      const sig = id + '|' + nm;
      if (sig !== nearSig) { nearSig = sig; interactBtn.innerHTML = 'INTERACT <span style="opacity:.65">? ' + nm + ' [F]</span>'; }
    } else if (!show) nearSig = '';
  });

  // keybinds: K to exit arena, F / Esc for the clean interaction panel
  W.addEventListener('keydown', (e) => {
    if (e.code === 'KeyK' && arenaActive) { e.preventDefault(); exitArena(); return; }
    if (e.code === 'Escape' && radialOpen) { e.preventDefault(); closeRadial(); return; }
    if (e.code === 'KeyF' && !e.repeat) {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (radialOpen) { e.preventDefault(); closeRadial(); return; }
      const id = nearestInteractTarget();
      if (id) { e.preventDefault(); openRadial(id); }
    }
  }, true);

  W.__colosseum = { build: buildColosseum, enter: enterArena, exit: exitArena, openRadial, closeRadial };
})();
