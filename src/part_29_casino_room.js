/* PART 29 — LUCKY ROOM 3D: room build, Jazzy shop NPC, pantry door entry, prompts, station interactions */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const CS = W.__casino.CS, M = W.__casino.M;
  const CX = 0, CZ = -520, HX = 10.6, HZ = 7.6;

  function cm(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.7, metalness: 0.1 }, o || {})); }
  function cb(color, o) { return new THREE.MeshBasicMaterial(Object.assign({ color: color, toneMapped: false }, o || {})); }
  function bx(g, w, h, d, m, x, y, z, ry) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); if (ry) me.rotation.y = ry; g.add(me); return me; }
  function cy(g, rt, rb, h, m, x, y, z, seg) { const me = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 20), m); me.position.set(x, y, z); g.add(me); return me; }
  function sp(g, r, m, x, y, z, sx, sy, sz) { const me = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); me.position.set(x, y, z); if (sx) me.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); g.add(me); return me; }
  function signTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }

  CS.stations = [
    { id: 'slots', lx: -6.2, lz: -5.9, r: 2.3, label: 'PLAY SLOT MACHINES', fn: () => { if (typeof casOpenSlots === 'function') casOpenSlots(); } },
    { id: 'roulette', lx: -2.4, lz: 0.3, r: 2.0, label: 'PLAY ROULETTE', fn: () => { if (typeof casOpenRoulette === 'function') casOpenRoulette(); } },
    { id: 'blackjack', lx: 3.2, lz: 0.3, r: 2.0, label: 'PLAY BLACKJACK', fn: () => { if (typeof casOpenBlackjack === 'function') casOpenBlackjack(); } },
    { id: 'plinko', lx: 8.3, lz: -5.0, r: 2.3, label: 'PLAY PLINKO', fn: () => { if (typeof casOpenPlinko === 'function') casOpenPlinko(); } },
    { id: 'shop', lx: 0, lz: 3.25, r: 2.0, label: "JAZZY'S SHOP", fn: () => { if (typeof casOpenShop === 'function') casOpenShop(); } },
    { id: 'exit', lx: 0, lz: 6.9, r: 1.6, label: 'EXIT THE LUCKY ROOM', fn: () => casExitCasino() }
  ];
  function casNearestStation() {
    if (!CS.inCasino || CS.inMine) return null;
    let best = null, bd = 1e9;
    for (const s of CS.stations) {
      const d = Math.hypot(player.x - (CX + s.lx), player.z - (CZ + s.lz));
      if (d < s.r && d < bd) { bd = d; best = s; }
    }
    return best;
  }

  /* ---------------- build the room ---------------- */
  function casBuildRoom() {
    if (CS.built) return; CS.built = true;
    const g = new THREE.Group(); g.position.set(CX, 0, CZ); g.visible = false; scene.add(g); CS.stage = g;

    // carpet floor
    const floorTex = signTex(512, 512, (x, w, h) => {
      x.fillStyle = '#40091a'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(255,196,64,.35)'; x.lineWidth = 3;
      for (let i = -h; i < w + h; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); x.beginPath(); x.moveTo(i + h, 0); x.lineTo(i, h); x.stroke(); }
      x.fillStyle = 'rgba(255,210,90,.55)';
      for (let yy = 32; yy < h; yy += 64) for (let xx = 32; xx < w; xx += 64) { x.beginPath(); x.arc(xx, yy, 4, 0, 7); x.fill(); }
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(5.5, 4);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(23, 17), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.05 }));
    fl.rotation.x = -Math.PI / 2; g.add(fl);

    const wallM = cm(0x241040, { roughness: 0.85 });
    const trimM = cm(0xd4a017, { metalness: 0.85, roughness: 0.3, emissive: 0x3a2600, emissiveIntensity: 0.5 });
    // walls
    bx(g, 23, 5.4, 0.3, wallM, 0, 2.7, -8.15);
    bx(g, 23, 5.4, 0.3, wallM, 0, 2.7, 8.15);
    bx(g, 0.3, 5.4, 17, wallM, -11.15, 2.7, 0);
    bx(g, 0.3, 5.4, 17, wallM, 11.15, 2.7, 0);
    // ceiling
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(23, 17), cm(0x120820, { roughness: 0.95 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 5.4; g.add(ceil);
    // gold trims
    bx(g, 23, 0.16, 0.1, trimM, 0, 0.3, -7.98); bx(g, 23, 0.16, 0.1, trimM, 0, 0.3, 7.98);
    bx(g, 0.1, 0.16, 17, trimM, -10.98, 0.3, 0); bx(g, 0.1, 0.16, 17, trimM, 10.98, 0.3, 0);
    bx(g, 23, 0.14, 0.12, trimM, 0, 4.2, -7.98); bx(g, 0.12, 0.14, 17, trimM, -10.98, 4.2, 0); bx(g, 0.12, 0.14, 17, trimM, 10.98, 4.2, 0);

    // neon strips
    CS.neons = [];
    const neonCols = [0xff2fd0, 0x2fe6ff, 0xffc93a, 0x8a5cff, 0x2fe6ff, 0xff2fd0];
    const stripDefs = [
      [0, 4.05, -7.9, 17, 0.09, 0.09, 0], [0, 4.05, 7.9, 17, 0.09, 0.09, 0],
      [-10.9, 4.05, 0, 0.09, 0.09, 12, 0], [10.9, 4.05, 0, 0.09, 0.09, 12, 0],
      [0, 5.28, -3.5, 14, 0.07, 0.07, 0], [0, 5.28, 3.5, 14, 0.07, 0.07, 0]
    ];
    stripDefs.forEach((d, i) => { const m = cb(neonCols[i % neonCols.length]); const me = bx(g, d[3], d[4], d[5], m, d[0], d[1], d[2]); CS.neons.push({ m: m, base: new THREE.Color(neonCols[i % neonCols.length]), ph: i * 1.3 }); });

    // big sign on the north wall
    const signT = signTex(1024, 256, (x, w, h) => {
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a0b5e'); gr.addColorStop(1, '#170630'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ffcf4a'; x.lineWidth = 12; x.strokeRect(10, 10, w - 20, h - 20);
      x.font = '900 132px Arial Black, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.shadowColor = '#ff2fd0'; x.shadowBlur = 28; x.fillStyle = '#ffe27a'; x.fillText('LUCKY ROOM', w / 2, h / 2 + 6);
      x.shadowBlur = 0; x.fillStyle = '#fff6c8'; x.fillText('LUCKY ROOM', w / 2, h / 2 + 6);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 2.1), new THREE.MeshBasicMaterial({ map: signT, toneMapped: false }));
    sign.position.set(0, 3.0, -7.94); g.add(sign);
    CS.signMat = sign.material;

    // lights
    CS.hemi = new THREE.HemisphereLight(0x9c6bff, 0x2a0a1a, 0.75); g.add(CS.hemi);
    CS.lights = [];
    [[0xff2fd0, 0, 4.6, -2.5, 1.1, 22], [0x2fe6ff, -6.5, 4.0, 1.5, 0.9, 18], [0xffc93a, 5.5, 4.0, 1.5, 1.0, 20], [0xff2fd0, 0, 3.2, 6.2, 0.7, 12]].forEach(L => { const pl = new THREE.PointLight(L[0], L[4], L[5]); pl.position.set(L[1], L[2], L[3]); g.add(pl); CS.lights.push(pl); });

    // pendant lights
    [[-5, 4.3, -1], [5, 4.3, -1], [0, 4.5, 0]].forEach(P => {
      cy(g, 0.02, 0.02, 1.1, cm(0x111111), P[0], P[1] + 0.55, P[2], 8);
      const sh = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.3, 18, 1, true), cm(0x2a1447, { side: THREE.DoubleSide })); sh.position.set(P[0], P[1], P[2]); g.add(sh);
      sp(g, 0.14, cb(0xffe27a), P[0], P[1] - 0.05, P[2]);
    });

    /* ---- slot machines (north wall, left) ---- */
    CS.slotLamps = [];
    for (let i = 0; i < 3; i++) {
      const x = -7.8 + i * 1.55, z = -7.3;
      bx(g, 1.05, 2.0, 0.7, cm(0x5a1020, { roughness: 0.45, metalness: 0.3 }), x, 1.0, z);
      bx(g, 1.12, 0.16, 0.78, trimM, x, 2.05, z);
      const scr = signTex(256, 256, (c, w, h) => {
        c.fillStyle = i === 1 ? '#1b0740' : '#3a0a2a'; c.fillRect(0, 0, w, h);
        c.font = '900 118px Arial Black, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.shadowColor = i === 1 ? '#2fe6ff' : '#ff2fd0'; c.shadowBlur = 22; c.fillStyle = '#ffe27a';
        c.fillText(i === 1 ? '777' : (i === 0 ? '$$$' : 'BAR'), w / 2, h / 2);
      });
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.62), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false }));
      s.position.set(x, 1.45, z + 0.36); g.add(s);
      cy(g, 0.035, 0.035, 0.5, cm(0xcccccc, { metalness: 0.9, roughness: 0.2 }), x + 0.58, 1.3, z + 0.1, 8);
      sp(g, 0.09, cb(0xff3b3b), x + 0.58, 1.58, z + 0.1);
      const lamp = sp(g, 0.1, cb([0xff2fd0, 0x2fe6ff, 0xffc93a][i]), x, 2.24, z + 0.1);
      CS.slotLamps.push(lamp);
      bx(g, 1.05, 0.3, 0.4, cm(0x1a1a1a, { metalness: 0.5 }), x, 0.2, z + 0.5);
    }
    const slotsSign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.8), new THREE.MeshBasicMaterial({ map: signTex(512, 96, (c, w, h) => { c.fillStyle = '#16061f'; c.fillRect(0, 0, w, h); c.font = '900 66px Arial Black'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ff2fd0'; c.shadowBlur = 18; c.fillStyle = '#ff7be8'; c.fillText('SLOTS', w / 2, h / 2 + 4); }), toneMapped: false, transparent: true }));
    slotsSign.position.set(-6.25, 3.15, -7.92); g.add(slotsSign);

    /* ---- roulette table (center-left) ---- */
    const rg = new THREE.Group(); rg.position.set(-2.4, 0, -1.2); g.add(rg);
    cy(rg, 0.95, 1.05, 0.85, cm(0x3b1c0e, { roughness: 0.45 }), 0, 0.43, 0, 28);
    cy(rg, 1.15, 1.15, 0.12, cm(0x1f6b3a, { roughness: 0.9 }), 0, 0.9, 0, 32);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.055, 10, 40), trimM); rim.rotation.x = Math.PI / 2; rim.position.y = 0.96; rg.add(rim);
    const wheelTex = signTex(512, 512, (c, w, h) => {
      const cx = w / 2, cyy = h / 2, R = 240, arc = Math.PI * 2 / 37;
      const order = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
      const red = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
      for (let i = 0; i < 37; i++) { const n = order[i]; c.beginPath(); c.moveTo(cx, cyy); c.arc(cx, cyy, R, -Math.PI / 2 + i * arc, -Math.PI / 2 + (i + 1) * arc); c.closePath(); c.fillStyle = n === 0 ? '#0a8a3e' : (red.has(n) ? '#c8102e' : '#151515'); c.fill(); c.strokeStyle = 'rgba(255,215,0,.55)'; c.lineWidth = 2; c.stroke(); }
      for (let i = 0; i < 37; i++) { const n = order[i]; const a = -Math.PI / 2 + (i + 0.5) * arc; c.save(); c.translate(cx + Math.cos(a) * (R - 34), cyy + Math.sin(a) * (R - 34)); c.rotate(a + Math.PI / 2); c.fillStyle = '#fff'; c.font = 'bold 22px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 0, 0); c.restore(); }
      c.beginPath(); c.arc(cx, cyy, R, 0, 7); c.strokeStyle = '#d4a017'; c.lineWidth = 12; c.stroke();
      c.beginPath(); c.arc(cx, cyy, 54, 0, 7); c.fillStyle = '#d4a017'; c.fill();
      c.beginPath(); c.arc(cx, cyy, 22, 0, 7); c.fillStyle = '#5a3212'; c.fill();
    });
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 40), new THREE.MeshStandardMaterial({ map: wheelTex, roughness: 0.4, metalness: 0.2, emissive: 0x1a1206, emissiveIntensity: 0.4 }));
    wheel.position.y = 0.99; rg.add(wheel); CS.wheel = wheel; CS.wheelSpeed = 0;
    const rball = sp(rg, 0.045, cb(0xffffff), 0.4, 1.06, 0); CS.rball = rball;
    CS.rouSign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.62), new THREE.MeshBasicMaterial({ map: signTex(512, 110, (c, w, h) => { c.fillStyle = '#16061f'; c.fillRect(0, 0, w, h); c.font = '900 70px Arial Black'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#20d26a'; c.shadowBlur = 18; c.fillStyle = '#7dffb0'; c.fillText('ROULETTE', w / 2, h / 2 + 4); }), toneMapped: false, transparent: true }));
    CS.rouSign.position.set(-2.4, 2.45, -3.25); g.add(CS.rouSign);

    /* ---- blackjack table (center-right) ---- */
    const bg = new THREE.Group(); bg.position.set(3.2, 0, -1.2); g.add(bg);
    const half = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.85, 28, 1, false, 0, Math.PI), cm(0x2a1208, { roughness: 0.5 })); half.position.y = 0.43; bg.add(half);
    const felt = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.1, 28, 1, false, 0, Math.PI), cm(0x0f7a3c, { roughness: 0.95 })); felt.position.y = 0.9; bg.add(felt);
    const bjRim = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.05, 10, 30, Math.PI), trimM); bjRim.rotation.x = Math.PI / 2; bjRim.position.y = 0.95; bg.add(bjRim);
    for (let i = 0; i < 3; i++) { const card = bx(bg, 0.24, 0.02, 0.34, cm(0xf5f0e0), -0.45 + i * 0.45, 0.97, -0.25 - i * 0.12, i * 0.4 - 0.4); }
    CS.bjSign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.62), new THREE.MeshBasicMaterial({ map: signTex(512, 96, (c, w, h) => { c.fillStyle = '#16061f'; c.fillRect(0, 0, w, h); c.font = '900 66px Arial Black'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ffcf4a'; c.shadowBlur = 18; c.fillStyle = '#ffe27a'; c.fillText('BLACKJACK', w / 2, h / 2 + 4); }), toneMapped: false, transparent: true }));
    CS.bjSign.position.set(3.2, 2.45, -3.25); g.add(CS.bjSign);

    /* ---- plinko board (east wall) ---- */
    const pg = new THREE.Group(); pg.position.set(10.66, 0, -5.0); pg.rotation.y = -Math.PI / 2; g.add(pg);
    bx(pg, 3.1, 3.6, 0.12, cm(0x1c0f38, { roughness: 0.5 }), 0, 2.35, 0);
    const pbg = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 3.3), new THREE.MeshBasicMaterial({ map: signTex(512, 600, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a0d6b'); gr.addColorStop(1, '#12062a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.font = '900 56px Arial Black'; c.textAlign = 'center'; c.shadowColor = '#2fe6ff'; c.shadowBlur = 20; c.fillStyle = '#9df3ff'; c.fillText('PLINKO', w / 2, 64); }), toneMapped: false, transparent: true }));
    pbg.position.set(0, 2.35, 0.075); pg.add(pbg);
    const pegM = cb(0x9df3ff);
    for (let r = 0; r < 7; r++) for (let j = 0; j <= r; j++) { const x = ((j - r / 2) / 6) * 2.2, y = 3.55 - r * 0.27; sp(pg, 0.05, pegM, x, y, 0.14); }
    const bkCols = [0xff2fd0, 0x2fe6ff, 0xffc93a, 0xff6b6b, 0x7dffb0, 0x8a5cff, 0x7dffb0, 0xff6b6b, 0xffc93a, 0x2fe6ff, 0xff2fd0];
    bkCols.forEach((c, i) => bx(pg, 0.22, 0.16, 0.2, cb(c), -1.1 + i * 0.22, 1.42, 0.14));
    bx(pg, 3.2, 0.1, 0.2, trimM, 0, 4.16, 0.05); bx(pg, 3.2, 0.1, 0.2, trimM, 0, 0.54, 0.05);

    /* ---- Jazzy's shop (south side) ---- */
    const sg = new THREE.Group(); sg.position.set(0, 0, 5.4); g.add(sg); CS.shopG = sg;
    bx(sg, 4.4, 1.05, 0.95, cm(0x3a1d12, { roughness: 0.45, metalness: 0.15 }), 0, 0.525, -0.75);
    bx(sg, 4.2, 0.8, 0.08, cm(0x7a1a4a, { roughness: 0.5 }), 0, 0.5, -1.24);
    bx(sg, 4.5, 0.09, 1.05, trimM, 0, 1.09, -0.75);
    // goods on the counter
    [[-1.6, 0xd42a3a, 0], [-1.05, 0xffc93a, 1], [-0.5, 0x8a5cff, 2], [0.15, 0x2fe6ff, 0], [0.8, 0xffc93a, 1], [1.45, 0xff2fd0, 2]].forEach((it, i) => {
      if (it[2] === 0) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 18), cm(it[1], { metalness: 0.9, roughness: 0.2, emissive: it[1], emissiveIntensity: 0.25 })); m.position.set(it[0], 1.2, -0.8); m.rotation.x = Math.PI / 2; sg.add(m); }
      else if (it[2] === 1) { const m = cy(sg, 0.1, 0.12, 0.14, cm(0x15121a), it[0], 1.21, -0.8, 16); const b = cy(sg, 0.125, 0.125, 0.03, cm(0xffc93a, { metalness: 0.9 }), it[0], 1.17, -0.8, 16); }
      else { sp(sg, 0.11, cm(0x0a0a0e, { metalness: 0.7, roughness: 0.2 }), it[0], 1.22, -0.8); }
    });
    const shopSign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.95), new THREE.MeshBasicMaterial({ map: signTex(768, 160, (c, w, h) => { c.fillStyle = '#1a0730'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffcf4a'; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); c.font = '900 64px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ff2fd0'; c.shadowBlur = 18; c.fillStyle = '#ffe27a'; c.fillText("JAZZY'S EMPORIUM", w / 2, h / 2 + 4); }), toneMapped: false, transparent: true }));
    shopSign.position.set(0, 3.05, 2.55); sg.add(shopSign);
    CS.npc = buildNpcJazzy(); CS.npc.position.set(0, 0, 1.25); sg.add(CS.npc);

    /* ---- exit door (south wall) ---- */
    bx(g, 1.5, 2.5, 0.18, cm(0x24132e, { roughness: 0.5 }), 0, 1.25, 7.98);
    bx(g, 1.8, 0.14, 0.24, trimM, 0, 2.56, 7.95);
    const knob = sp(g, 0.07, trimM, 0.52, 1.22, 7.86);
    const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.42), new THREE.MeshBasicMaterial({ map: signTex(384, 90, (c, w, h) => { c.fillStyle = '#031a0c'; c.fillRect(0, 0, w, h); c.font = '900 62px Arial Black'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#20ff7a'; c.shadowBlur = 16; c.fillStyle = '#7dffb0'; c.fillText('EXIT', w / 2, h / 2 + 4); }), toneMapped: false, transparent: true }));
    exitSign.position.set(0, 3.15, 7.9); g.add(exitSign);
  }

  function buildNpcJazzy() {
    const g = new THREE.Group();
    const fur = cm(0x8a5a33, { roughness: 0.85 }), furL = cm(0xc99a63, { roughness: 0.85 }), dark = cm(0x141014, { roughness: 0.6 });
    // two standing legs + feet
    for (const sx of [-1, 1]) {
      cy(g, 0.09, 0.11, 0.42, fur, sx * 0.17, 0.28, 0, 14);
      sp(g, 0.13, fur, sx * 0.17, 0.06, -0.06, 1.0, 0.55, 1.35);
    }
    // upright body
    sp(g, 0.34, fur, 0, 0.82, 0, 0.82, 1.28, 0.72);
    sp(g, 0.24, furL, 0, 0.78, -0.16, 0.75, 1.15, 0.42);
    // tail
    const tail = sp(g, 0.09, fur, 0, 0.65, 0.3, 0.8, 0.8, 1.6); tail.rotation.x = -0.7;
    // head
    sp(g, 0.27, fur, 0, 1.38, 0, 1.0, 0.95, 0.95);
    sp(g, 0.17, furL, 0, 1.32, -0.2, 1.0, 0.75, 1.15); // snout
    sp(g, 0.055, dark, 0, 1.37, -0.39); // nose
    for (const sx of [-1, 1]) {
      sp(g, 0.05, dark, sx * 0.11, 1.46, -0.2); // eyes
      sp(g, 0.022, cb(0xffffff), sx * 0.1, 1.48, -0.235);
      // floppy ears
      const ear = sp(g, 0.11, fur, sx * 0.24, 1.45, 0.02, 0.5, 1.3, 0.8); ear.rotation.z = sx * 0.5;
    }
    // fake moustache (two curly black tufts)
    for (const sx of [-1, 1]) {
      const m = sp(g, 0.085, dark, sx * 0.1, 1.275, -0.36, 1.25, 0.34, 0.36); m.rotation.z = sx * -0.42;
      const tip = sp(g, 0.05, dark, sx * 0.2, 1.31, -0.35, 0.7, 0.9, 0.5); tip.rotation.z = sx * -0.5;
    }
    // tiny bow tie
    for (const sx of [-1, 1]) { const b = sp(g, 0.07, cm(0xd42a3a), sx * 0.075, 1.1, -0.2, 1.0, 0.6, 0.35); b.rotation.z = sx * 0.5; }
    g.userData.parts = { tail: tail };
    return g;
  }

  /* ---------------- enter / exit ---------------- */
  function casSaveEnv() {
    CS.env = { bg: scene.background, fog: scene.fog, far: camera.far, worldVis: worldRoot.visible };
  }
  function casSetEnv(bgCol, fogCol, fogDen, far) {
    scene.background = new THREE.Color(bgCol); scene.fog = new THREE.FogExp2(fogCol, fogDen); camera.far = far; camera.updateProjectionMatrix();
  }
  function casRestoreEnv() {
    const e = CS.env; if (!e) return;
    scene.background = e.bg; scene.fog = e.fog; camera.far = e.far; camera.updateProjectionMatrix();
    worldRoot.visible = e.worldVis !== false; CS.env = null;
  }
  function casAddCols(list) { for (const c of list) { colliders.push(c); CS.cols.push(c); } }
  function casRemoveCols() { for (const c of CS.cols) { const i = colliders.indexOf(c); if (i >= 0) colliders.splice(i, 1); } CS.cols = []; }

  function enterCasino(opt) {
    if (CS.inCasino || CS.inMine) return;
    if (!CS.user && !(opt && opt.guest)) { if (typeof casOpenAccount === 'function') casOpenAccount('Create an account or sign in to enter the Lucky Room.'); return; }
    casBuildRoom();
    casSaveEnv();
    CS.saved = { x: player.x, z: player.z, y: player.y, yaw: player.yaw || 0, pitch: player.pitch || 0 };
    CS.inCasino = true;
    worldRoot.visible = false; CS.stage.visible = true; if (CS.mineStage) CS.mineStage.visible = false;
    casSetEnv(0x07030f, 0x0c0518, 0.0155, 140);
    casAddCols([
      { x1: CX - 12, x2: CX - 10.65, z1: CZ - 9, z2: CZ + 9, top: 6, off: 0 }, { x1: CX + 10.65, x2: CX + 12, z1: CZ - 9, z2: CZ + 9, top: 6, off: 0 },
      { x1: CX - 12, x2: CX + 12, z1: CZ - 9, z2: CZ - 7.65, top: 6, off: 0 }, { x1: CX - 12, x2: CX + 12, z1: CZ + 7.65, z2: CZ + 9, top: 6, off: 0 },
      { x1: CX - 2.25, x2: CX + 2.25, z1: CZ + 4.15, z2: CZ + 5.15, top: 1.1, off: 0 },
      { x1: CX - 3.45, x2: CX - 1.35, z1: CZ - 2.3, z2: CZ - 0.1, top: 1.0, off: 0 },
      { x1: CX + 2.1, x2: CX + 4.3, z1: CZ - 2.3, z2: CZ - 0.1, top: 1.0, off: 0 }
    ]);
    player.x = CX + 4.6; player.z = CZ + 5.7; player.y = 0; player.yaw = 0.55; player.pitch = -0.04;
    if (player.vx != null) { player.vx = 0; player.vz = 0; }
    try { sfx('door', 0.85); } catch (e) { }
    try { casFlash('#8a5cff'); } catch (e) { }
    try { casHud(); } catch (e) { }
  }
  function casExitCasino() {
    if (!CS.inCasino) return;
    if (CS.modal) casCloseModal();
    CS.inCasino = false;
    CS.stage.visible = false;
    casRemoveCols(); casRestoreEnv();
    const s = CS.saved;
    if (s) { player.x = s.x; player.z = s.z; player.y = s.y || 0; player.yaw = s.yaw; player.pitch = s.pitch; }
    if (player.vx != null) { player.vx = 0; player.vz = 0; }
    try { sfx('door', 0.85); } catch (e) { }
    try { casFlash('#b98cff'); } catch (e) { }
  }

  /* ---------------- pantry door hook ---------------- */
  const PX = -3.0 * WORLD_SCALE, PZ = 4.965 * WORLD_SCALE;
  function casNearPantry() {
    if (CS.inCasino || CS.inMine || !playing) return false;
    if (player.x > -0.5 || player.z < 4.6 || player.z > 7.9) return false;
    return Math.hypot(player.x - (PX + 0.62), player.z - PZ) < 1.25 && player.y < 0.8;
  }
  function casTryEnter() {
    if (!CS.user) { if (typeof casOpenAccount === 'function') casOpenAccount('Create an account or sign in to enter the Lucky Room.'); }
    else enterCasino();
  }

  /* ---------------- use / inWorld wrappers ---------------- */
  const origUse = doUse;
  doUse = function () {
    if (CS.modal) return true;
    if (CS.inMine) { if (typeof casDig === 'function') casDig(); return true; }
    if (CS.inCasino) { const s = casNearestStation(); if (s) { try { casSfx('ui'); } catch (e) { } s.fn(); } return true; }
    if (casNearPantry()) { casTryEnter(); return true; }
    return origUse();
  };
  const origInWorld = inWorld;
  inWorld = function (x, z, m) {
    if (CS.inCasino) return Math.abs(x - CX) < HX && Math.abs(z - CZ) < HZ;
    if (CS.inMine) return Math.abs(x) < 6.6 && Math.abs(z + 800) < 4.6;
    return origInWorld(x, z, m);
  };

  /* ---------------- frame hook ---------------- */
  let lastPrompt = null;
  function casSetPrompt(t) {
    promptText = t;
    const el = $c('prompt'); if (!el) return;
    if (el.textContent !== t) el.textContent = t;
    el.classList.toggle('show', !!t);
  }
  let tN = 0;
  frameHooks.push(function (dt) {
    tN += dt;
    // animations while casino visible
    if (CS.inCasino && CS.stage && CS.stage.visible) {
      try {
        for (const n of CS.neons) { const k = 0.62 + 0.38 * Math.sin(tN * 2.1 + n.ph); n.m.color.copy(n.base).multiplyScalar(0.55 + 0.45 * k + (Math.sin(tN * 17 + n.ph * 3) > 0.96 ? 0.5 : 0)); }
        if (CS.signMat) CS.signMat.opacity = 0.9 + 0.1 * Math.sin(tN * 3.1);
        for (let i = 0; i < CS.slotLamps.length; i++) { const l = CS.slotLamps[i]; const s = 0.9 + 0.35 * Math.sin(tN * 6 + i * 2.1); l.scale.setScalar(s); }
        if (CS.wheel) { CS.wheelSpeed *= Math.exp(-dt * 1.1); CS.wheel.rotation.y += CS.wheelSpeed * dt; if (CS.rball) { CS.rball.position.x = Math.cos(tN * (2 + CS.wheelSpeed * 2.5)) * (0.36 + 0.08 * Math.min(1, Math.abs(CS.wheelSpeed))); CS.rball.position.z = Math.sin(tN * (2 + CS.wheelSpeed * 2.5)) * (0.36 + 0.08 * Math.min(1, Math.abs(CS.wheelSpeed))); } }
        if (CS.npc) { CS.npc.rotation.z = Math.sin(tN * 1.6) * 0.035; CS.npc.position.y = Math.abs(Math.sin(tN * 3.2)) * 0.025; if (CS.npc.userData.parts && CS.npc.userData.parts.tail) CS.npc.userData.parts.tail.rotation.z = Math.sin(tN * 7) * 0.5; }
        for (const L of CS.lights) { if (!L.userData.base) L.userData.base = L.intensity; L.intensity = L.userData.base * (0.9 + 0.1 * Math.sin(tN * 3 + L.position.x)); }
      } catch (e) { }
    }
    // modal: freeze player input while a game window is open
    if (CS.modal) {
      for (const k in keys) keys[k] = false;
      player.vx = 0; player.vz = 0;
      if (typeof MOVE !== 'undefined' && MOVE) { MOVE.blocking = false; MOVE.rollT = 0; }
      if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.atk && FIGHT.atk.on) FIGHT.atk.on = false;
    }
    // prompts
    if (CS.inMine) { return; }
    if (CS.inCasino) {
      if (CS.modal) return;
      const s = casNearestStation();
      const pre = (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP USE — ' : 'E — ';
      casSetPrompt(s ? (pre + s.label) : '');
    } else if (casNearPantry() && !CS.modal) {
      const pre = (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP USE — ' : 'E — ';
      casSetPrompt(pre + (CS.user ? 'ENTER THE LUCKY ROOM' : 'THE LUCKY ROOM (SIGN IN FIRST)'));
    }
  });

  try { if (W.__room) W.__room.use = doUse; } catch (e) { }
  W.__casino.enter = enterCasino; W.__casino.exit = casExitCasino;
  W.__casino.nearPantry = casNearPantry; W.__casino.pantry = [PX, PZ];
})();
