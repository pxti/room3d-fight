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

  /* ---------------- radial interaction menu ---------------- */
  const radial = document.createElement('div');
  radial.id = 'radial-menu';
  radial.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:99999;display:none;pointer-events:auto;';
  document.body.appendChild(radial);

  let radialTarget = null, radialOpen = false;
  const radialItems = [
    { id: 'arena', icon: '⚔️', label: 'CHALLENGE' },
    { id: 'wave',  icon: '👋', label: 'WAVE' },
    { id: 'laugh', icon: '😂', label: 'LAUGH' },
    { id: 'dance', icon: '💃', label: 'DANCE' },
    { id: 'point', icon: '👉', label: 'POINT' },
    { id: 'taunt', icon: '😤', label: 'TAUNT' },
    { id: 'gg',    icon: '🤝', label: 'GG' },
    { id: 'close', icon: '✕',  label: 'CLOSE' }
  ];

  function openRadial(targetId) {
    radialTarget = targetId;
    radialOpen = true;
    radial.style.display = 'block';
    // build wedges
    const n = radialItems.length;
    let html = '<div style="position:relative;width:260px;height:260px;">';
    radialItems.forEach((it, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * 95, y = Math.sin(a) * 95;
      html += '<button class="radial-btn" data-act="' + it.id + '" style="position:absolute;left:50%;top:50%;transform:translate(calc(-50% + ' + x + 'px),calc(-50% + ' + y + 'px));width:62px;height:62px;border-radius:50%;background:rgba(20,16,30,0.9);border:1px solid #ff2fd0;color:#fff;cursor:pointer;font-size:20px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;">' +
        '<span style="font-size:22px;">' + it.icon + '</span><span style="font-size:9px;">' + it.label + '</span></button>';
    });
    html += '</div>';
    radial.innerHTML = html;
    radial.querySelectorAll('.radial-btn').forEach(b => {
      b.onclick = (e) => { e.stopPropagation(); handleRadial(b.dataset.act); };
    });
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

  // nearby player detection -> show interact button
  const interactBtn = document.createElement('button');
  interactBtn.id = 'interact-btn';
  interactBtn.textContent = 'INTERACT';
  interactBtn.style.cssText = 'position:fixed;left:50%;top:60%;transform:translate(-50%,-50%);z-index:99990;display:none;padding:10px 16px;background:#ff2fd0;color:#fff;border:none;border-radius:8px;font-weight:bold;cursor:pointer;';
  document.body.appendChild(interactBtn);
  interactBtn.onclick = () => {
    // find nearest remote
    let near = null, best = 4;
    if (typeof MP !== 'undefined' && MP.remotes) {
      for (const [id, r] of MP.remotes) {
        const dx = (r.cur ? r.cur.x : r.x) - player.x;
        const dz = (r.cur ? r.cur.z : r.z) - player.z;
        const d = Math.hypot(dx, dz);
        if (d < best) { best = d; near = id; }
      }
    }
    if (near) openRadial(near);
  };

  let nearT = 0;
  frameHooks.push(function (dt) {
    // exit arena with R? manual
    // show interact button when near a player
    nearT += dt;
    let near = false;
    if (typeof MP !== 'undefined' && MP.remotes) {
      for (const [id, r] of MP.remotes) {
        const dx = (r.cur ? r.cur.x : r.x) - player.x;
        const dz = (r.cur ? r.cur.z : r.z) - player.z;
        if (Math.hypot(dx, dz) < 4) { near = true; break; }
      }
    }
    interactBtn.style.display = near && !radialOpen ? 'block' : 'none';
    // arena: if active and opponent dead? exit on K? manual via admin? Let's allow exit when far? no.
  });

  // keybind: K to exit arena? Use 'KeyK'
  W.addEventListener('keydown', (e) => {
    if (e.code === 'KeyK' && arenaActive) { e.preventDefault(); exitArena(); }
  }, true);

  W.__colosseum = { build: buildColosseum, enter: enterArena, exit: exitArena, openRadial, closeRadial };
})();
