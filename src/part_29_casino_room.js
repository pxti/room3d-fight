/* PART 29 — LUCKY ROOM 3D: room build, Jazzy shop NPC, pantry door entry, prompts, station interactions */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const CS = W.__casino.CS, M = W.__casino.M;
  const CX = 0, CZ = -520, HX = 10.6, HZ = 7.6;
  const PX = -3.0 * WORLD_SCALE, PZ = 4.965 * WORLD_SCALE;   // living-room pantry door (world coords)
  // the Lucky Room only unlocks once the D4N1GX-48 (blue) trophy is on the account
  function casUnlocked() {
    try { const m = W.__meta && typeof W.__meta.state === 'function' ? W.__meta.state() : null; const t = (m && m.trophies) || {}; return !!t.d4; } catch (e) { return false; }
  }
  // in the antivirus ending the pantry/casino door reads as an ordinary house door: no prompt, no toast, no E action
  function casAntivirus() { try { return !!(W.__antivirusMode && W.__antivirusMode()); } catch (e) { return false; } }

  CS.stations = [
    { id: 'slots', lx: -6.2, lz: -5.9, r: 2.3, label: 'PLAY SLOT MACHINES', fn: () => casOpenStation('slots') },
    { id: 'roulette', lx: -2.4, lz: 0.3, r: 2.0, label: 'PLAY ROULETTE', fn: () => casOpenStation('roulette') },
    { id: 'blackjack', lx: 3.2, lz: 0.35, r: 2.0, label: 'PLAY BLACKJACK', fn: () => casOpenStation('blackjack') },
    { id: 'plinko', lx: 8.7, lz: -2.7, r: 2.2, label: 'PLAY PLINKO', fn: () => casOpenStation('plinko') },
    { id: 'shop', lx: 0, lz: 3.55, r: 1.65, label: "JAZZY'S SHOP", fn: () => casOpenStation('shop') }
  ];
  function casOpenStation(id) {
    if (CS && typeof CS.openStation === 'function') {
      try { const r = CS.openStation(id); if (r !== false) return r; } catch (e) { console.warn('[casino] station open failed', e); }
    }
    const alias = { slots: 'casOpenSlots', roulette: 'casOpenRoulette', blackjack: 'casOpenBlackjack', plinko: 'casOpenPlinko', shop: 'casOpenShop' }[id];
    const fn = alias && CS && CS[alias];
    if (typeof fn === 'function') return fn();
    return false;
  }
  W.casOpenStation = casOpenStation; CS.casOpenStation = casOpenStation;
  function casNearestStation() {
    if (!CS.inCasino || CS.inMine) return null;
    let best = null, bd = 1e9;
    for (const s of CS.stations) {
      const d = Math.hypot(player.x - (CX + s.lx), player.z - (CZ + s.lz));
      if (d < s.r && d < bd) { bd = d; best = s; }
    }
    return best;
  }
  // reusable station interact target (replace-by-id via __interact.add): later parts push stations after this
  // file loads, so registration must be callable any time, not only in the one-shot loop at the bottom.
  function casRegisterStationTarget(st) {
    try {
      const I = W.__interact;
      if (!I || typeof I.add !== 'function' || !st || !st.id) return false;
      const pre = () => ((typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP USE — ' : 'E — ');
      I.add({
        id: 'casino_station_' + st.id, owner: 'casino',
        pos: () => [[CX + st.lx, 1.0, CZ + st.lz]],
        reach: st.r, dot: -1.1,
        score: (dot, hd) => 2 - Math.min(hd, 5),
        can: () => !casAntivirus() && CS.inCasino && !CS.inMine && !CS.stationMode && !CS.modal && playing && !seated && !(typeof propCarrying === 'function' && propCarrying()) && casNearestStation() === st,
        prompt: () => {
          if (casAntivirus() || !CS.inCasino || CS.modal || casNearestStation() !== st) return '';
          return pre() + st.label;
        },
        use: () => {
          if (casAntivirus() || casNearestStation() !== st) return false;
          try { CS.casSfx('chip', 0.7); } catch (e) { }
          st.fn(); return true;
        }
      });
      return true;
    } catch (e) { return false; }
  }
  CS.registerStationTarget = casRegisterStationTarget;
  function casSweepStationTargets() {
    try {
      const I = W.__interact;
      if (!I || !Array.isArray(I.targets) || !Array.isArray(CS.stations)) return 0;
      let n = 0;
      for (const st of CS.stations) {
        const id = 'casino_station_' + st.id;
        if (!I.targets.some(t => t && t.id === id)) { if (casRegisterStationTarget(st)) n++; }
      }
      return n;
    } catch (e) { return 0; }
  }
  CS.sweepStationTargets = casSweepStationTargets;

  /* ---------------- build the room ---------------- */
  function cm(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.62, metalness: 0.08, envMapIntensity: 0.65 }, o || {})); }
  function cb(color, o) { return new THREE.MeshBasicMaterial(Object.assign({ color: color, toneMapped: false }, o || {})); }
  function bx(g, w, h, d, m, x, y, z, ry) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); if (ry) me.rotation.y = ry; g.add(me); return me; }
  function cy(g, rt, rb, h, m, x, y, z, seg) { const me = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 20), m); me.position.set(x, y, z); g.add(me); return me; }
  function sp(g, r, m, x, y, z, sx, sy, sz) { const me = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), m); me.position.set(x, y, z); if (sx) me.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); g.add(me); return me; }
  function signTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = MAX_ANISO; try { t.encoding = THREE.sRGBEncoding; } catch (e) { } t.needsUpdate = true; return t; }
  function casShadowTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 6, 64, 64, 62); g.addColorStop(0, 'rgba(0,0,0,.78)'); g.addColorStop(0.55, 'rgba(0,0,0,.38)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t;
  }
  function buildNpcJazzy() {
    const g = new THREE.Group();
    if (typeof chBuildJazzyNPC === 'function') {
      const npc = chBuildJazzyNPC({ scale: 1.14, costume: 'salesman', name: 'ShopkeeperJazzy' });
      if (npc) { g.add(npc.root); g.userData.npc = npc; return g; }
    }
    const fb = buildNpcJazzyFallback(); g.add(fb); g.userData.fallback = fb; return g;
  }
  function buildNpcJazzyFallback() {
    const g = new THREE.Group();
    const fur = cm(0x8a5a33, { roughness: 0.85 }), furL = cm(0xc99a63, { roughness: 0.85 }), dark = cm(0x141014, { roughness: 0.6 });
    for (const sx of [-1, 1]) { cy(g, 0.09, 0.11, 0.42, fur, sx * 0.17, 0.28, 0, 14); sp(g, 0.13, fur, sx * 0.17, 0.06, -0.06, 1.0, 0.55, 1.35); }
    sp(g, 0.34, fur, 0, 0.82, 0, 0.82, 1.28, 0.72); sp(g, 0.24, furL, 0, 0.78, -0.16, 0.75, 1.15, 0.42);
    const tail = sp(g, 0.09, fur, 0, 0.65, 0.3, 0.8, 0.8, 1.6); tail.rotation.x = -0.7;
    sp(g, 0.27, fur, 0, 1.38, 0, 1.0, 0.95, 0.95); sp(g, 0.17, furL, 0, 1.32, -0.2, 1.0, 0.75, 1.15); sp(g, 0.055, dark, 0, 1.37, -0.39);
    for (const sx of [-1, 1]) { sp(g, 0.05, dark, sx * 0.11, 1.46, -0.2); sp(g, 0.022, cb(0xffffff), sx * 0.1, 1.48, -0.235); const ear = sp(g, 0.11, fur, sx * 0.24, 1.45, 0.02, 0.5, 1.3, 0.8); ear.rotation.z = sx * 0.5; }
    for (const sx of [-1, 1]) { const mo = sp(g, 0.085, dark, sx * 0.1, 1.275, -0.36, 1.25, 0.34, 0.36); mo.rotation.z = sx * -0.42; const tip = sp(g, 0.05, dark, sx * 0.2, 1.31, -0.35, 0.7, 0.9, 0.5); tip.rotation.z = sx * -0.5; }
    for (const sx of [-1, 1]) { const b = sp(g, 0.07, cm(0xd42a3a), sx * 0.075, 1.1, -0.2, 1.0, 0.6, 0.35); b.rotation.z = sx * 0.5; }
    g.userData.parts = { tail: tail };
    return g;
  }
  function ensureNpcJazzyModel() {
    if (!CS.npc || CS.npc.userData.npc) return;
    if (typeof chBuildJazzyNPC !== 'function') return;
    const npc = chBuildJazzyNPC({ scale: 1.14, costume: 'salesman', name: 'ShopkeeperJazzy' });
    if (!npc) return;
    if (CS.npc.userData.fallback) { CS.npc.remove(CS.npc.userData.fallback); CS.npc.userData.fallback = null; }
    CS.npc.add(npc.root); CS.npc.userData.npc = npc;
  }

  /* ---------------- procedural art-deco surface textures (built once per room build) ---------------- */
  let __cs = 0x51ed270b;
  function cr() { __cs = (Math.imul(__cs, 1664525) + 1013904223) >>> 0; return __cs / 4294967296; }
  function crr(a, b) { return a + (b - a) * cr(); }
  // canvas texture factory: sRGB for colour maps, linear for bump/roughness data maps
  function makeTex(w, h, draw, o) {
    o = o || {};
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); draw(x, w, h);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    try { t.encoding = o.linear ? THREE.LinearEncoding : THREE.sRGBEncoding; } catch (e) { }
    if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
    else if (o.wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    if (o.offset) t.offset.set(o.offset[0], o.offset[1]);
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  function shadeHex(hex, f) {
    const r = Math.min(255, Math.round(((hex >> 16) & 255) * f)), g = Math.min(255, Math.round(((hex >> 8) & 255) * f)), b = Math.min(255, Math.round((hex & 255) * f));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function speckle(c, w, h, n, maxA, tile) {
    for (let i = 0; i < n; i++) {
      const px = cr() * w, py = cr() * h, s = crr(0.6, 2.2), a = crr(maxA * 0.25, maxA);
      c.fillStyle = cr() > 0.5 ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + a.toFixed(3) + ')';
      c.fillRect(px, py, s, s);
      if (tile) { if (px < 3) c.fillRect(px + w, py, s, s); if (py < 3) c.fillRect(px, py + h, s, s); }
    }
  }

  /* ---- wallpaper: plum art-deco damask, medallions + gold lattice (color / bump / roughness) ---- */
  function drawWallMedallion(c, cx, cy, s, col, mode) {
    const gold = col ? 'rgba(240,196,104,.66)' : (mode === 'bump' ? 'rgba(212,212,212,.85)' : 'rgba(95,95,95,.75)');
    const lilac = col ? 'rgba(182,138,240,.46)' : (mode === 'bump' ? 'rgba(176,176,176,.75)' : 'rgba(125,125,125,.65)');
    c.save(); c.translate(cx, cy); c.scale(s, s);
    c.strokeStyle = gold; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(0, -110); c.lineTo(52, 0); c.lineTo(0, 110); c.lineTo(-52, 0); c.closePath(); c.stroke();
    c.strokeStyle = lilac; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(0, -96); c.lineTo(44, 0); c.lineTo(0, 96); c.lineTo(-44, 0); c.closePath(); c.stroke();
    for (let i = 0; i < 4; i++) {
      c.strokeStyle = i % 2 ? lilac : gold; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 26, 20 + i * 13, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
    }
    c.strokeStyle = gold; c.lineWidth = 1.5;
    for (let i = -5; i <= 5; i++) {
      const a = -Math.PI / 2 + i * 0.21;
      c.beginPath(); c.moveTo(Math.cos(a) * 14, 26 + Math.sin(a) * 14); c.lineTo(Math.cos(a) * 66, 26 + Math.sin(a) * 66); c.stroke();
    }
    c.strokeStyle = lilac; c.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) { const yy = 42 + i * 17; c.beginPath(); c.moveTo(-30 + i * 5, yy); c.lineTo(0, yy + 16); c.lineTo(30 - i * 5, yy); c.stroke(); }
    c.fillStyle = gold; c.beginPath(); c.moveTo(0, -12); c.lineTo(10, 0); c.lineTo(0, 12); c.lineTo(-10, 0); c.closePath(); c.fill();
    c.fillStyle = gold; for (const [dx, dy] of [[0, -92], [40, -16], [-40, -16], [0, 92]]) { c.beginPath(); c.arc(dx, dy, 2.4, 0, 7); c.fill(); }
    c.restore();
  }
  function drawWallpaper(c, w, h, mode) {
    const col = mode === 'color';
    const bg = c.createLinearGradient(0, 0, 0, h);
    if (col) { bg.addColorStop(0, '#3e185c'); bg.addColorStop(0.55, '#32134a'); bg.addColorStop(1, '#27103b'); }
    else if (mode === 'bump') { bg.addColorStop(0, '#808080'); bg.addColorStop(1, '#808080'); }
    else { bg.addColorStop(0, '#e8e8e8'); bg.addColorStop(1, '#e4e4e4'); }
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const px = cr() * w, py = cr() * h, r = crr(2, 14);
      c.fillStyle = col ? (cr() > 0.5 ? 'rgba(186,144,236,' + crr(0.015, 0.05).toFixed(3) + ')' : 'rgba(10,0,25,' + crr(0.02, 0.06).toFixed(3) + ')') : (mode === 'bump' ? (cr() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)') : (cr() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.04)'));
      c.beginPath(); c.arc(px, py, r, 0, 7); c.fill();
    }
    // damask diamond lattice (period 32 divides 512 => tiles seamlessly horizontally and vertically)
    c.strokeStyle = col ? 'rgba(205,160,245,.12)' : (mode === 'bump' ? 'rgba(70,70,70,.55)' : 'rgba(120,120,120,.6)');
    c.lineWidth = 1.5;
    for (let k = -h; k < w + h; k += 32) {
      c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke();
      c.beginPath(); c.moveTo(k, h); c.lineTo(k + h, 0); c.stroke();
    }
    // lattice intersection diamonds
    c.fillStyle = col ? 'rgba(218,176,255,.14)' : (mode === 'bump' ? 'rgba(165,165,165,.6)' : 'rgba(135,135,135,.5)');
    for (let yy = 0; yy < h; yy += 32) for (let xx = 0; xx < w; xx += 32) { c.beginPath(); c.moveTo(xx, yy - 4); c.lineTo(xx + 4, yy); c.lineTo(xx, yy + 4); c.lineTo(xx - 4, yy); c.closePath(); c.fill(); }
    // gold pinstripes
    c.lineWidth = 2;
    for (const sx of [0, 128, 256, 384]) for (const off of [-8, 8]) {
      const px = sx + off;
      c.strokeStyle = col ? 'rgba(238,192,98,.42)' : (mode === 'bump' ? 'rgba(190,190,190,.7)' : 'rgba(90,90,90,.6)');
      c.beginPath(); c.moveTo(px, 0); c.lineTo(px, h); c.stroke();
    }
    // top/bottom deco borders
    for (const yy of [9, 15, h - 9, h - 15]) {
      c.strokeStyle = col ? 'rgba(238,192,98,.34)' : (mode === 'bump' ? 'rgba(180,180,180,.6)' : 'rgba(110,110,110,.5)');
      c.beginPath(); c.moveTo(0, yy); c.lineTo(w, yy); c.stroke();
    }
    for (const cx of [64, 192, 320, 448]) drawWallMedallion(c, cx, 128, 1, col, mode);
    for (const cx of [0, 512, 256]) drawWallMedallion(c, cx, 128, 0.52, col, mode);
    if (col) speckle(c, w, h, 420, 0.06, true);
  }

  /* ---- carpet: burgundy art-deco fans with gold + teal highlights (color / bump / roughness) ---- */
  function drawCarpet(c, w, h, mode) {
    const col = mode === 'color', bump = mode === 'bump';
    if (col) {
      const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#581028'); g.addColorStop(0.5, '#430c20'); g.addColorStop(1, '#4f0e25'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let i = 0; i < h; i += 8) { c.fillStyle = (i / 8) % 2 ? 'rgba(255,210,120,.035)' : 'rgba(0,0,0,.06)'; c.fillRect(0, i, w, 4); }
    } else if (bump) { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#e0e0e0'; c.fillRect(0, 0, w, h); }
    speckle(c, w, h, 1600, col ? 0.07 : 0.06, true);
    // woven diagonal threads (period 6 divides 512? use 8)
    c.strokeStyle = col ? 'rgba(232,182,86,.05)' : (bump ? 'rgba(255,255,255,.05)' : 'rgba(90,90,90,.05)'); c.lineWidth = 1;
    for (let i = 0; i < w; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); c.beginPath(); c.moveTo(i + h, 0); c.lineTo(i, h); c.stroke(); }
    // half-drop fan medallions
    const step = 128;
    for (let gy = -step; gy <= h + step; gy += step) for (let gx = -step; gx <= w + step; gx += step) {
      const rowI = Math.round(gy / step);
      const ox = gx + ((rowI & 1) ? step / 2 : 0), oy = gy;
      const gold = col ? 'rgba(238,190,96,.72)' : (bump ? 'rgba(206,206,206,.75)' : 'rgba(108,108,108,.7)');
      const soft = col ? 'rgba(238,190,96,.30)' : (bump ? 'rgba(168,168,168,.5)' : 'rgba(150,150,150,.5)');
      const accent = col ? 'rgba(90,204,210,.36)' : (bump ? 'rgba(146,146,146,.5)' : 'rgba(168,168,168,.5)');
      c.save(); c.translate(ox, oy);
      c.strokeStyle = soft; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -56); c.lineTo(56, 0); c.lineTo(0, 56); c.lineTo(-56, 0); c.closePath(); c.stroke();
      for (let r = 14; r <= 46; r += 10) { c.strokeStyle = r > 30 ? soft : gold; c.lineWidth = r === 14 ? 3 : 2.2; c.beginPath(); c.arc(0, 8, r, Math.PI * 1.02, Math.PI * 1.98); c.stroke(); }
      c.strokeStyle = accent; c.lineWidth = 1.8;
      for (let k = -3; k <= 3; k++) { const a = -Math.PI / 2 + k * 0.34; c.beginPath(); c.moveTo(Math.cos(a) * 12, 8 + Math.sin(a) * 12); c.lineTo(Math.cos(a) * 50, 8 + Math.sin(a) * 50); c.stroke(); }
      c.strokeStyle = gold; c.lineWidth = 2.4;
      for (let k = 0; k < 2; k++) { const yy = 18 + k * 12; c.beginPath(); c.moveTo(-36 + k * 6, yy); c.lineTo(0, yy + 14); c.lineTo(36 - k * 6, yy); c.stroke(); }
      c.fillStyle = gold; c.beginPath(); c.arc(0, -14, 4, 0, 7); c.fill(); c.beginPath(); c.arc(0, 46, 3, 0, 7); c.fill();
      c.restore();
    }
    c.strokeStyle = col ? 'rgba(224,176,80,.16)' : (bump ? 'rgba(120,120,120,.3)' : 'rgba(130,130,130,.3)'); c.lineWidth = 1.5;
    for (let k = -h; k < w + h; k += 64) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke(); c.beginPath(); c.moveTo(k, h); c.lineTo(k + h, 0); c.stroke(); }
  }

  /* ---- polished chevron parquet border (color / bump / roughness) ---- */
  function drawParquet(c, w, h, mode) {
    const col = mode === 'color', bump = mode === 'bump';
    if (col) { c.fillStyle = '#1c0c0c'; c.fillRect(0, 0, w, h); }
    else if (bump) { c.fillStyle = '#606060'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#c0c0c0'; c.fillRect(0, 0, w, h); }
    const cols = 8, cw = w / cols;
    for (let ci = 0; ci < cols; ci++) {
      c.save(); c.beginPath(); c.rect(ci * cw, 0, cw, h); c.clip();
      const dir = ci % 2 ? 1 : -1, x0 = ci * cw;
      for (let j = -8; j < 16; j++) {
        const y0 = j * 24, tone = 0.78 + ((ci * 7 + j * 13) % 9) * 0.045;
        if (col) {
          const gr = c.createLinearGradient(0, y0, cw, y0 + dir * 24);
          gr.addColorStop(0, 'rgb(' + Math.round(128 * tone) + ',' + Math.round(66 * tone) + ',' + Math.round(42 * tone) + ')');
          gr.addColorStop(0.5, 'rgb(' + Math.round(92 * tone) + ',' + Math.round(44 * tone) + ',' + Math.round(28 * tone) + ')');
          gr.addColorStop(1, 'rgb(' + Math.round(56 * tone) + ',' + Math.round(26 * tone) + ',' + Math.round(18 * tone) + ')');
          c.fillStyle = gr;
        } else if (bump) c.fillStyle = 'rgba(255,255,255,' + (0.06 + (j & 1) * 0.05) + ')';
        else c.fillStyle = 'rgba(70,70,70,' + (0.22 + (j & 1) * 0.12) + ')';
        c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + cw, y0 + dir * 24); c.lineTo(x0 + cw, y0 + dir * 24 + 20); c.lineTo(x0, y0 + 20); c.closePath(); c.fill();
        c.strokeStyle = col ? 'rgba(10,4,4,.75)' : (bump ? 'rgba(30,30,30,.8)' : 'rgba(225,225,225,.5)'); c.lineWidth = 2; c.stroke();
      }
      c.strokeStyle = col ? 'rgba(8,3,3,.9)' : (bump ? 'rgba(20,20,20,.85)' : 'rgba(235,235,235,.6)'); c.lineWidth = 3;
      c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0, h); c.stroke();
      if (col) for (let k = 0; k < 16; k++) {
        c.strokeStyle = cr() > 0.5 ? 'rgba(255,210,150,.07)' : 'rgba(0,0,0,.10)'; c.lineWidth = crr(0.6, 1.5);
        const yy = cr() * h; c.beginPath(); c.moveTo(x0, yy); c.lineTo(x0 + cw, yy + dir * cw * 0.8); c.stroke();
      }
      c.restore();
    }
    if (col) { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,220,170,.07)'); g.addColorStop(1, 'rgba(0,0,0,.18)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  }

  /* ---- wood grain (color / bump / roughness) ---- */
  function drawWoodGrain(c, w, h, mode, pal) {
    const col = mode === 'color', bump = mode === 'bump';
    if (col) { c.fillStyle = pal.base; c.fillRect(0, 0, w, h); }
    else if (bump) { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#a8a8a8'; c.fillRect(0, 0, w, h); }
    for (let i = 0; i < 14; i++) {
      const y = cr() * h - h * 0.06, bh = crr(h * 0.04, h * 0.14);
      c.fillStyle = col ? (cr() > 0.5 ? 'rgba(255,200,150,.045)' : 'rgba(0,0,0,.07)') : (bump ? (cr() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)') : (cr() > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.05)'));
      c.fillRect(0, y, w, bh);
    }
    for (let i = 0; i < 220; i++) {
      const y = cr() * h, amp = crr(1, 6), freq = (1 + Math.floor(cr() * 3)) * Math.PI * 2 / w, ph = cr() * 6.283, lw = crr(0.6, 2.6), a = crr(0.08, 0.3);
      if (col) c.strokeStyle = cr() > 0.42 ? 'rgba(' + pal.dark + ',' + a.toFixed(3) + ')' : 'rgba(' + pal.light + ',' + (a * 0.8).toFixed(3) + ')';
      else if (bump) c.strokeStyle = cr() > 0.5 ? 'rgba(40,40,40,' + a.toFixed(3) + ')' : 'rgba(220,220,220,' + (a * 0.7).toFixed(3) + ')';
      else c.strokeStyle = cr() > 0.5 ? 'rgba(120,120,120,' + a.toFixed(3) + ')' : 'rgba(175,175,175,' + (a * 0.8).toFixed(3) + ')';
      c.lineWidth = lw;
      for (const dy of [-h, 0, h]) {
        c.beginPath();
        for (let x = 0; x <= w; x += 16) { const yy = y + dy + Math.sin(x * freq + ph) * amp + Math.sin(x * freq * 3 + ph * 1.7) * amp * 0.3; if (x === 0) c.moveTo(x, yy); else c.lineTo(x, yy); }
        c.stroke();
      }
    }
    for (let k = 0; k < 4; k++) {
      const kx = crr(w * 0.1, w * 0.9), ky = crr(h * 0.1, h * 0.9);
      for (let ring = 0; ring < 5; ring++) {
        c.strokeStyle = col ? 'rgba(' + pal.dark + ',.22)' : (bump ? 'rgba(50,50,50,.25)' : 'rgba(130,130,130,.25)');
        c.lineWidth = 1.5; c.beginPath(); c.ellipse(kx, ky, 8 + ring * 6, 4 + ring * 3, 0.2, 0, Math.PI * 2); c.stroke();
      }
      c.fillStyle = col ? 'rgba(' + pal.dark + ',.5)' : 'rgba(60,60,60,.4)';
      c.beginPath(); c.ellipse(kx, ky, 3.5, 2.2, 0.2, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < 420; i++) {
      c.fillStyle = col ? 'rgba(0,0,0,.16)' : (bump ? 'rgba(30,30,30,.25)' : 'rgba(120,120,120,.2)');
      c.fillRect(cr() * w, cr() * h, crr(1, 4), 1);
    }
    if (col) { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,220,190,.10)'); g.addColorStop(0.35, 'rgba(0,0,0,0)'); g.addColorStop(0.65, 'rgba(255,220,190,.05)'); g.addColorStop(1, 'rgba(0,0,0,.10)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    if (mode === 'rough') { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(0.5, 'rgba(0,0,0,.06)'); g.addColorStop(1, 'rgba(255,255,255,.08)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  }

  /* ---- fluted mahogany wainscot paneling (color / bump) ---- */
  function drawWainscot(c, w, h, mode) {
    const col = mode === 'color', bump = mode === 'bump';
    if (col) { c.fillStyle = '#3c1610'; c.fillRect(0, 0, w, h); }
    else if (bump) { c.fillStyle = '#5a5a5a'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#b8b8b8'; c.fillRect(0, 0, w, h); }
    const railH = 22, baseH = 26, flutes = 12, fw = w / flutes;
    for (let i = 0; i < flutes; i++) {
      const x0 = i * fw;
      const gr = c.createLinearGradient(x0, 0, x0 + fw, 0);
      if (col) { gr.addColorStop(0, '#1e0a08'); gr.addColorStop(0.18, '#4c1d12'); gr.addColorStop(0.48, '#9a4c2e'); gr.addColorStop(0.62, '#7c3721'); gr.addColorStop(0.85, '#3e160f'); gr.addColorStop(1, '#1a0806'); }
      else if (bump) { gr.addColorStop(0, '#1e1e1e'); gr.addColorStop(0.45, '#e0e0e0'); gr.addColorStop(0.62, '#c8c8c8'); gr.addColorStop(1, '#1e1e1e'); }
      else { gr.addColorStop(0, '#f0f0f0'); gr.addColorStop(0.5, '#8a8a8a'); gr.addColorStop(1, '#e8e8e8'); }
      c.fillStyle = gr; c.fillRect(x0 - 0.5, railH, fw + 1, h - railH - baseH);
      if (col) { c.fillStyle = 'rgba(232,184,86,.45)'; c.fillRect(x0, railH, 2, h - railH - baseH); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x0 + 2, railH, 2, h - railH - baseH); }
      if (col) for (let k = 0; k < 14; k++) {
        const xx = x0 + cr() * fw; c.strokeStyle = cr() > 0.5 ? 'rgba(255,205,160,.06)' : 'rgba(0,0,0,.12)'; c.lineWidth = crr(0.6, 1.6);
        c.beginPath(); c.moveTo(xx, railH); c.lineTo(xx + crr(-2, 2), h - baseH); c.stroke();
      }
    }
    const rail = (y0, hh, base) => {
      if (col) { const g = c.createLinearGradient(0, y0, 0, y0 + hh); g.addColorStop(0, shadeHex(base, 1.25)); g.addColorStop(0.35, shadeHex(base, 0.95)); g.addColorStop(0.75, shadeHex(base, 0.62)); g.addColorStop(1, shadeHex(base, 0.4)); c.fillStyle = g; c.fillRect(0, y0, w, hh); }
      else if (bump) { const g = c.createLinearGradient(0, y0, 0, y0 + hh); g.addColorStop(0, '#e8e8e8'); g.addColorStop(0.5, '#a0a0a0'); g.addColorStop(1, '#303030'); c.fillStyle = g; c.fillRect(0, y0, w, hh); }
      if (col) { c.fillStyle = 'rgba(236,190,98,.55)'; c.fillRect(0, y0 + 4, w, 2); c.fillRect(0, y0 + hh - 7, w, 2); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, y0 + hh - 4, w, 4); }
    };
    rail(0, railH, 0x5a2318);
    rail(h - baseH, baseH, 0x3c1610);
    if (col) for (let k = 0; k < 60; k++) {
      const yy = k < 30 ? cr() * railH : h - baseH + cr() * baseH; c.strokeStyle = cr() > 0.5 ? 'rgba(255,210,170,.06)' : 'rgba(0,0,0,.15)'; c.lineWidth = 1;
      const x0 = cr() * w; c.beginPath(); c.moveTo(x0, yy); c.lineTo(x0 + crr(20, 90), yy + crr(-1, 1)); c.stroke();
    }
    speckle(c, w, h, 260, col ? 0.05 : 0.06, true);
  }

  /* ---- brushed metal streaks (color / bump / roughness) ---- */
  function drawBrushed(c, w, h, mode) {
    if (mode === 'color') { c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, w, h); }
    else if (mode === 'bump') { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#8a8a8a'; c.fillRect(0, 0, w, h); }
    for (let i = 0; i < 520; i++) {
      const y = cr() * h, lw = crr(0.4, 2.2), a = crr(0.04, 0.22), light = cr() > 0.5;
      if (mode === 'color') c.strokeStyle = light ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(120,120,120,' + a.toFixed(3) + ')';
      else if (mode === 'bump') c.strokeStyle = light ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + a.toFixed(3) + ')';
      else c.strokeStyle = light ? 'rgba(240,240,240,' + a.toFixed(3) + ')' : 'rgba(30,30,30,' + a.toFixed(3) + ')';
      c.lineWidth = lw; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + crr(-0.5, 0.5)); c.stroke();
    }
    for (let i = 0; i < 40; i++) { c.fillStyle = mode === 'color' ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.03)'; c.fillRect(cr() * w, cr() * h, crr(10, 40), crr(4, 12)); }
  }

  /* ---- crushed velvet with embossed deco motif (color / bump / roughness) ---- */
  function drawVelvet(c, w, h, mode) {
    if (mode === 'color') { c.fillStyle = '#d9d9d9'; c.fillRect(0, 0, w, h); }
    else if (mode === 'bump') { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#cccccc'; c.fillRect(0, 0, w, h); }
    for (let i = 0; i < 220; i++) {
      const x = cr() * w, ww = crr(2, 14), a = crr(0.04, 0.16), ph = cr() * 6.28, amp = crr(2, 9), light = cr() > 0.48;
      if (mode === 'color') c.fillStyle = light ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + a.toFixed(3) + ')';
      else if (mode === 'bump') c.fillStyle = light ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + a.toFixed(3) + ')';
      else c.fillStyle = light ? 'rgba(255,255,255,' + (a * 0.6).toFixed(3) + ')' : 'rgba(60,60,60,' + (a * 0.9).toFixed(3) + ')';
      c.beginPath();
      for (let y = 0; y <= h; y += 16) { const xx = x + Math.sin(y * 0.035 + ph) * amp; if (y === 0) c.moveTo(xx, y); else c.lineTo(xx, y); }
      for (let y = h; y >= 0; y -= 16) { const xx = x + ww + Math.sin(y * 0.035 + ph) * amp; c.lineTo(xx, y); }
      c.closePath(); c.fill();
    }
    const lineA = mode === 'color' ? 'rgba(0,0,0,.10)' : (mode === 'bump' ? 'rgba(30,30,30,.28)' : 'rgba(80,80,80,.25)');
    const lineB = mode === 'color' ? 'rgba(255,255,255,.10)' : (mode === 'bump' ? 'rgba(230,230,230,.25)' : 'rgba(240,240,240,.2)');
    for (let gy = 0; gy < h; gy += 64) for (let gx = 0; gx < w; gx += 64) {
      c.save(); c.translate(gx + (((gy / 64) & 1) ? 32 : 0), gy + 32);
      c.strokeStyle = lineA; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -24); c.lineTo(24, 0); c.lineTo(0, 24); c.lineTo(-24, 0); c.closePath(); c.stroke();
      c.strokeStyle = lineB; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 2, 12, Math.PI, Math.PI * 2); c.stroke();
      c.restore();
    }
    speckle(c, w, h, 900, mode === 'color' ? 0.07 : 0.08, true);
  }

  /* ---- pebbled leather (color / bump / roughness) ---- */
  function drawLeather(c, w, h, mode) {
    if (mode === 'color') { c.fillStyle = '#3a1e1a'; c.fillRect(0, 0, w, h); }
    else if (mode === 'bump') { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#a0a0a0'; c.fillRect(0, 0, w, h); }
    for (let i = 0; i < 900; i++) {
      const x = cr() * w, y = cr() * h, r = crr(1.2, 4.2);
      if (mode === 'color') {
        const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
        g.addColorStop(0, cr() > 0.45 ? 'rgba(150,96,76,.24)' : 'rgba(0,0,0,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g;
      } else if (mode === 'bump') { c.fillStyle = cr() > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.12)'; }
      else { c.fillStyle = cr() > 0.5 ? 'rgba(60,60,60,.12)' : 'rgba(230,230,230,.12)'; }
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < 34; i++) {
      let x = cr() * w, y = cr() * h;
      c.strokeStyle = mode === 'color' ? 'rgba(0,0,0,.22)' : (mode === 'bump' ? 'rgba(25,25,25,.4)' : 'rgba(80,80,80,.35)');
      c.lineWidth = crr(0.8, 2.2); c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += crr(-26, 26); y += crr(-26, 26); c.lineTo(x, y); }
      c.stroke();
    }
    if (mode === 'color') for (let i = 0; i < 12; i++) {
      const x0 = cr() * w, y0 = cr() * h, r = crr(20, 50), g = c.createRadialGradient(x0, y0, 2, x0, y0, r);
      g.addColorStop(0, 'rgba(122,72,46,.10)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x0 - r, y0 - r, r * 2, r * 2);
    }
    speckle(c, w, h, 500, mode === 'color' ? 0.08 : 0.07, true);
  }

  /* ---- baize felt (color / bump) ---- */
  function drawFelt(c, w, h, mode) {
    if (mode === 'color') { c.fillStyle = '#0e6539'; c.fillRect(0, 0, w, h); }
    else if (mode === 'bump') { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#b0b0b0'; c.fillRect(0, 0, w, h); }
    if (mode === 'color') for (let i = 0; i < 30; i++) {
      const x = cr() * w, y = cr() * h, r = crr(20, 70), g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, cr() > 0.5 ? 'rgba(60,180,110,.08)' : 'rgba(0,30,15,.12)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 1400; i++) {
      const x = cr() * w, y = cr() * h, a = cr() * 6.28, l = crr(2, 7), al = crr(0.05, 0.2);
      if (mode === 'color') c.strokeStyle = cr() > 0.5 ? 'rgba(140,220,170,' + al.toFixed(3) + ')' : 'rgba(0,35,18,' + al.toFixed(3) + ')';
      else if (mode === 'bump') c.strokeStyle = cr() > 0.5 ? 'rgba(255,255,255,' + al.toFixed(3) + ')' : 'rgba(0,0,0,' + al.toFixed(3) + ')';
      else c.strokeStyle = cr() > 0.5 ? 'rgba(255,255,255,' + (al * 0.6).toFixed(3) + ')' : 'rgba(40,40,40,' + (al * 0.7).toFixed(3) + ')';
      c.lineWidth = crr(0.5, 1.3); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
    }
    speckle(c, w, h, 700, 0.07, true);
  }

  /* ---- veined black/gold marble (color / bump / roughness) ---- */
  function drawMarble(c, w, h, mode) {
    const col = mode === 'color', bump = mode === 'bump';
    if (col) { c.fillStyle = '#17131b'; c.fillRect(0, 0, w, h); }
    else if (bump) { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#707070'; c.fillRect(0, 0, w, h); }
    for (let i = 0; i < 36; i++) {
      const x = cr() * w, y = cr() * h, r = crr(40, 130), g = c.createRadialGradient(x, y, 0, x, y, r);
      if (col) g.addColorStop(0, cr() > 0.5 ? 'rgba(74,66,92,.16)' : 'rgba(0,0,0,.22)');
      else if (bump) g.addColorStop(0, cr() > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.06)');
      else g.addColorStop(0, cr() > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.10)');
      g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const vein = (x0, y0, ang, len, width, gold) => {
      c.lineCap = 'round';
      for (let pass = 0; pass < 3; pass++) {
        let x = x0, y = y0, a = ang;
        c.beginPath(); c.moveTo(x, y);
        const steps = pass === 0 ? 16 : 22;
        for (let s = 0; s < steps; s++) { a += crr(-0.45, 0.45); x += Math.cos(a) * (len / steps); y += Math.sin(a) * (len / steps); c.lineTo(x, y); }
        if (col) { c.strokeStyle = pass === 0 ? (gold ? 'rgba(214,170,90,.10)' : 'rgba(200,190,210,.10)') : pass === 1 ? (gold ? 'rgba(234,192,112,.44)' : 'rgba(222,214,230,.46)') : 'rgba(255,250,235,.28)'; c.lineWidth = pass === 0 ? width * 6 : pass === 1 ? width : Math.max(0.6, width * 0.5); }
        else if (bump) { c.strokeStyle = pass === 1 ? 'rgba(215,215,215,.6)' : 'rgba(160,160,160,.35)'; c.lineWidth = pass === 0 ? width * 4 : width; }
        else { c.strokeStyle = pass === 1 ? 'rgba(180,180,180,.5)' : 'rgba(130,130,130,.3)'; c.lineWidth = pass === 0 ? width * 4 : width; }
        c.stroke();
      }
    };
    for (let i = 0; i < 11; i++) vein(crr(0, w), crr(0, h), crr(-0.9, 0.9) + (cr() > 0.5 ? 0 : Math.PI), crr(260, 520), crr(1.4, 3.4), cr() > 0.45);
    for (let i = 0; i < 14; i++) vein(crr(0, w), crr(0, h), crr(0, 6.28), crr(90, 200), crr(0.7, 1.5), cr() > 0.6);
    if (col) speckle(c, w, h, 600, 0.08, false);
  }

  /* ---- coffered ceiling panels + luminous rose ---- */
  function drawCeiling(c, w, h, mode) {
    const col = mode === 'color', bump = mode === 'bump';
    if (col) { const g = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.75); g.addColorStop(0, '#241340'); g.addColorStop(1, '#130b24'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    else if (bump) { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#e0e0e0'; c.fillRect(0, 0, w, h); }
    const gold = col ? 'rgba(232,186,96,.55)' : (bump ? 'rgba(215,215,215,.9)' : 'rgba(100,100,100,.7)');
    const lilac = col ? 'rgba(170,130,230,.22)' : (bump ? 'rgba(150,150,150,.5)' : 'rgba(150,150,150,.4)');
    c.strokeStyle = gold; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4);
    c.strokeStyle = lilac; c.lineWidth = 2; c.strokeRect(16, 16, w - 32, h - 32);
    // corner stepped fans
    c.strokeStyle = gold; c.lineWidth = 2.5;
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const cx = sx > 0 ? 20 : w - 20, cy = sy > 0 ? 20 : h - 20;
      for (let r = 12; r <= 42; r += 10) { c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke(); }
    }
    c.save(); c.translate(w / 2, h / 2);
    c.strokeStyle = lilac; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -58); c.lineTo(58, 0); c.lineTo(0, 58); c.lineTo(-58, 0); c.closePath(); c.stroke();
    c.strokeStyle = gold; c.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); c.lineTo(Math.cos(a) * 44, Math.sin(a) * 44); c.stroke(); }
    c.fillStyle = gold; c.beginPath(); c.arc(0, 0, 6, 0, 7); c.fill();
    c.restore();
    c.fillStyle = gold;
    for (const [x, y] of [[w / 2, 18], [w / 2, h - 18], [18, h / 2], [w - 18, h / 2]]) { c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 7, y); c.lineTo(x, y + 7); c.lineTo(x - 7, y); c.closePath(); c.fill(); }
    speckle(c, w, h, 300, col ? 0.05 : 0.06, true);
  }
  function drawCeilingRose(c, w, h) {
    const cx = w / 2, cy = h / 2, R = w * 0.48;
    c.fillStyle = '#0e0722'; c.fillRect(0, 0, w, h);
    const bg = c.createRadialGradient(cx, cy, 10, cx, cy, R); bg.addColorStop(0, '#3c1458'); bg.addColorStop(0.55, '#1d0c38'); bg.addColorStop(1, '#0e0722');
    c.fillStyle = bg; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
    for (let i = 0; i < 36; i++) {
      const a0 = i / 36 * Math.PI * 2, a1 = (i + 0.62) / 36 * Math.PI * 2;
      const rIn = i % 3 === 0 ? 70 : 108, rOut = i % 2 === 0 ? R - 16 : R - 52;
      c.fillStyle = i % 2 === 0 ? (i % 4 === 0 ? 'rgba(255,214,110,.55)' : 'rgba(110,220,255,.35)') : 'rgba(190,140,255,.26)';
      c.beginPath(); c.moveTo(cx + Math.cos(a0) * rIn, cy + Math.sin(a0) * rIn); c.arc(cx, cy, rOut, a0, a1); c.lineTo(cx + Math.cos(a1) * rIn, cy + Math.sin(a1) * rIn); c.closePath(); c.fill();
    }
    for (const [r, lw, st] of [[R - 4, 8, '#e8b656'], [R - 22, 3, '#ffe08a'], [104, 4, '#e8b656'], [70, 5, '#ffd468'], [34, 4, '#ffe08a']]) { c.strokeStyle = st; c.lineWidth = lw; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke(); }
    c.save(); c.translate(cx, cy); c.fillStyle = '#ffcf58';
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rad = i % 2 ? 20 : 58; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a - 0.1) * (i % 2 ? 14 : 30), Math.sin(a - 0.1) * (i % 2 ? 14 : 30)); c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); c.lineTo(Math.cos(a + 0.1) * (i % 2 ? 14 : 30), Math.sin(a + 0.1) * (i % 2 ? 14 : 30)); c.closePath(); c.fill(); }
    c.fillStyle = '#6a2ad0'; c.beginPath(); c.arc(0, 0, 22, 0, 7); c.fill(); c.strokeStyle = '#ffe08a'; c.lineWidth = 4; c.stroke();
    c.restore();
    c.fillStyle = '#fff2b0';
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; c.beginPath(); c.arc(cx + Math.cos(a) * (R - 36), cy + Math.sin(a) * (R - 36), 4.5, 0, 7); c.fill(); }
  }

  /* ---- lacquer + fluted columns (color / bump) ---- */
  function drawLacquer(c, w, h, mode, base) {
    const col = mode === 'color', bump = mode === 'bump';
    if (col) { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, shadeHex(base, 1.15)); g.addColorStop(0.5, shadeHex(base, 0.82)); g.addColorStop(1, shadeHex(base, 0.6)); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    else if (bump) { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#b0b0b0'; c.fillRect(0, 0, w, h); }
    const gold = col ? 'rgba(236,190,100,.20)' : (bump ? 'rgba(200,200,200,.55)' : 'rgba(110,110,110,.5)');
    const dark = col ? 'rgba(0,0,0,.28)' : (bump ? 'rgba(70,70,70,.5)' : 'rgba(170,170,170,.4)');
    for (let gy = -1; gy <= 4; gy++) for (let gx = -1; gx <= 4; gx++) {
      const cx = gx * 64 + ((gy & 1) ? 32 : 0), cy = gy * 64;
      c.strokeStyle = gold; c.lineWidth = 2.5; c.beginPath(); c.moveTo(cx, cy - 22); c.lineTo(cx + 22, cy); c.lineTo(cx, cy + 22); c.lineTo(cx - 22, cy); c.closePath(); c.stroke();
      c.strokeStyle = dark; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, cy - 10); c.lineTo(cx + 10, cy); c.lineTo(cx, cy + 10); c.lineTo(cx - 10, cy); c.closePath(); c.stroke();
    }
    if (col) for (let i = 0; i < 8; i++) {
      const x0 = cr() * w, g = c.createLinearGradient(x0, 0, x0 + 30, h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,220,230,.07)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(x0 - 30, 0, 90, h);
    }
    speckle(c, w, h, 220, col ? 0.05 : 0.06, true);
  }
  function drawColumn(c, w, h, mode) {
    const col = mode === 'color', bump = mode === 'bump';
    if (col) { c.fillStyle = '#2a0a1c'; c.fillRect(0, 0, w, h); }
    else if (bump) { c.fillStyle = '#303030'; c.fillRect(0, 0, w, h); }
    else { c.fillStyle = '#b8b8b8'; c.fillRect(0, 0, w, h); }
    const n = 16, fw = w / n;
    for (let i = 0; i < n; i++) {
      const x0 = i * fw, gr = c.createLinearGradient(x0, 0, x0 + fw, 0);
      if (col) { gr.addColorStop(0, '#16040f'); gr.addColorStop(0.14, '#3a0d24'); gr.addColorStop(0.48, '#8a2c48'); gr.addColorStop(0.6, '#6a1c36'); gr.addColorStop(0.86, '#340b20'); gr.addColorStop(1, '#12030c'); }
      else if (bump) { gr.addColorStop(0, '#181818'); gr.addColorStop(0.25, '#707070'); gr.addColorStop(0.5, '#f0f0f0'); gr.addColorStop(0.75, '#707070'); gr.addColorStop(1, '#181818'); }
      else { gr.addColorStop(0, '#e8e8e8'); gr.addColorStop(0.5, '#909090'); gr.addColorStop(1, '#e8e8e8'); }
      c.fillStyle = gr; c.fillRect(x0 - 0.5, 0, fw + 1, h);
      if (col) { c.fillStyle = 'rgba(232,186,96,.45)'; c.fillRect(x0, 0, 2, h); c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x0 + 2, 0, 2, h); }
    }
    if (col) {
      for (const yy of [24, h - 40]) { c.fillStyle = 'rgba(232,186,96,.55)'; c.fillRect(0, yy, w, 4); c.fillStyle = 'rgba(232,186,96,.25)'; c.fillRect(0, yy + 10, w, 2); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, yy + 16, w, 3); }
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(0.12, 'rgba(0,0,0,0)'); g.addColorStop(0.88, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.4)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    speckle(c, w, h, 300, col ? 0.05 : 0.06, true);
  }

  /* ---- slot symbols / cabinet art / front panel art ---- */
  function drawSlotSymbol(c, kind, x, y, s) {
    c.save(); c.translate(x, y);
    if (kind === 'seven') {
      c.font = '900 ' + Math.round(s * 1.42) + 'px Georgia, "Times New Roman", serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      c.lineWidth = Math.max(4, s * 0.16); c.strokeStyle = '#8a4a00'; c.strokeText('7', 0, 2);
      c.lineWidth = Math.max(2, s * 0.07); c.strokeStyle = '#ffd75e'; c.strokeText('7', 0, 2);
      const gr = c.createLinearGradient(0, -s * 0.75, 0, s * 0.75); gr.addColorStop(0, '#ff5a4a'); gr.addColorStop(0.55, '#d81e34'); gr.addColorStop(1, '#8a0a1e');
      c.fillStyle = gr; c.fillText('7', 0, 2);
    } else if (kind === 'bar') {
      const bw = s * 1.7, bh = s * 0.95, r = s * 0.14;
      c.beginPath(); c.moveTo(-bw / 2 + r, -bh / 2); c.arcTo(bw / 2, -bh / 2, bw / 2, bh / 2, r); c.arcTo(bw / 2, bh / 2, -bw / 2, bh / 2, r); c.arcTo(-bw / 2, bh / 2, -bw / 2, -bh / 2, r); c.arcTo(-bw / 2, -bh / 2, bw / 2, -bh / 2, r); c.closePath();
      const gr = c.createLinearGradient(0, -bh / 2, 0, bh / 2); gr.addColorStop(0, '#ffe98a'); gr.addColorStop(0.5, '#e8b332'); gr.addColorStop(1, '#9a6a12'); c.fillStyle = gr; c.fill();
      c.lineWidth = Math.max(2, s * 0.07); c.strokeStyle = '#6a3a06'; c.stroke();
      c.font = '900 ' + Math.round(s * 0.62) + 'px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#7a1018'; c.fillText('BAR', 0, 3);
    } else if (kind === 'gem') {
      c.beginPath(); c.moveTo(0, -s * 0.9); c.lineTo(s * 0.72, -s * 0.12); c.lineTo(0, s * 0.95); c.lineTo(-s * 0.72, -s * 0.12); c.closePath();
      const gr = c.createLinearGradient(-s * 0.6, -s * 0.6, s * 0.6, s * 0.8); gr.addColorStop(0, '#d8fbff'); gr.addColorStop(0.35, '#3fe0ff'); gr.addColorStop(0.7, '#2a7cff'); gr.addColorStop(1, '#7a3cff'); c.fillStyle = gr; c.fill();
      c.lineWidth = Math.max(2, s * 0.07); c.strokeStyle = '#0a4a7a'; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.moveTo(0, -s * 0.9); c.lineTo(s * 0.42, -s * 0.24); c.lineTo(0, -s * 0.12); c.lineTo(-s * 0.42, -s * 0.24); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = Math.max(1, s * 0.035); c.beginPath(); c.moveTo(-s * 0.72, -s * 0.12); c.lineTo(0, s * 0.95); c.lineTo(s * 0.72, -s * 0.12); c.stroke();
    } else if (kind === 'cherry') {
      for (const sx of [-1, 1]) { c.strokeStyle = '#2f7a24'; c.lineWidth = Math.max(2, s * 0.07); c.beginPath(); c.moveTo(sx * s * 0.36, s * 0.55); c.quadraticCurveTo(sx * s * 0.44, -s * 0.3, 0, -s * 0.82); c.stroke(); }
      c.fillStyle = '#2f7a24'; c.beginPath(); c.ellipse(s * 0.26, -s * 0.72, s * 0.3, s * 0.13, -0.5, 0, Math.PI * 2); c.fill();
      for (const sx of [-1, 1]) {
        const cx = sx * s * 0.34, cy2 = s * 0.36, rr2 = s * 0.36;
        const gr = c.createRadialGradient(cx - rr2 * 0.35, cy2 - rr2 * 0.35, rr2 * 0.1, cx, cy2, rr2); gr.addColorStop(0, '#ff9a9a'); gr.addColorStop(0.35, '#e8202a'); gr.addColorStop(0.85, '#9a0812'); gr.addColorStop(1, '#5a040a');
        c.fillStyle = gr; c.beginPath(); c.arc(cx, cy2, rr2, 0, Math.PI * 2); c.fill();
      }
    } else if (kind === 'star') {
      c.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? s * 0.38 : s * 0.95, px = Math.cos(a) * rad, py = Math.sin(a) * rad; if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); }
      c.closePath(); const gr = c.createRadialGradient(-s * 0.2, -s * 0.2, s * 0.08, 0, 0, s * 0.9); gr.addColorStop(0, '#fff6c0'); gr.addColorStop(0.45, '#ffd54a'); gr.addColorStop(1, '#c88a10'); c.fillStyle = gr; c.fill();
      c.lineWidth = Math.max(2, s * 0.06); c.strokeStyle = '#8a5a08'; c.stroke();
    } else if (kind === 'bell') {
      const gr = c.createLinearGradient(-s * 0.5, 0, s * 0.5, 0); gr.addColorStop(0, '#f8c840'); gr.addColorStop(0.4, '#fff0a0'); gr.addColorStop(1, '#b87a14');
      c.fillStyle = gr; c.strokeStyle = '#7a4a08'; c.lineWidth = Math.max(2, s * 0.06);
      c.beginPath(); c.moveTo(-s * 0.62, s * 0.52); c.quadraticCurveTo(-s * 0.42, s * 0.18, -s * 0.32, -s * 0.12); c.quadraticCurveTo(-s * 0.26, -s * 0.58, 0, -s * 0.62); c.quadraticCurveTo(s * 0.26, -s * 0.58, s * 0.32, -s * 0.12); c.quadraticCurveTo(s * 0.42, s * 0.18, s * 0.62, s * 0.52); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.arc(0, -s * 0.68, s * 0.12, 0, Math.PI * 2); c.fillStyle = '#e8b032'; c.fill(); c.stroke();
      c.beginPath(); c.arc(0, s * 0.62, s * 0.16, 0, Math.PI * 2); c.fillStyle = '#d89a1c'; c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(-s * 0.16, -s * 0.12, s * 0.09, s * 0.34, 0.2, 0, Math.PI * 2); c.fill();
    } else if (kind === 'clover') {
      c.fillStyle = '#1f8a3a'; c.strokeStyle = '#0c4a1e'; c.lineWidth = Math.max(2, s * 0.055);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.ellipse(Math.cos(a) * s * 0.36, Math.sin(a) * s * 0.36 - s * 0.08, s * 0.34, s * 0.28, a, 0, Math.PI * 2); c.fill(); c.stroke(); }
      c.strokeStyle = '#2a7a2a'; c.lineWidth = Math.max(2, s * 0.09); c.beginPath(); c.moveTo(0, s * 0.25); c.quadraticCurveTo(s * 0.16, s * 0.6, s * 0.28, s * 0.9); c.stroke();
      c.fillStyle = '#58c86a'; c.beginPath(); c.arc(-s * 0.22, -s * 0.24, s * 0.09, 0, Math.PI * 2); c.fill();
    } else {
      c.fillStyle = '#222'; c.font = 'bold ' + Math.round(s * 0.9) + 'px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(kind), 0, 0);
    }
    c.restore();
  }
  function drawSlotCabinet(c, w, h, mode, body, glow) {
    const col = mode === 'color';
    c.fillStyle = col ? shadeHex(body, 0.72) : (mode === 'bump' ? '#808080' : '#d8d8d8'); c.fillRect(0, 0, w, h);
    if (col) { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    for (let i = 0; i < 160; i++) {
      const px = cr() * w, py = cr() * h, r = crr(1, 7);
      c.fillStyle = col ? (cr() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)') : (cr() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)');
      c.beginPath(); c.arc(px, py, r, 0, 7); c.fill();
    }
    const line = col ? 'rgba(238,194,104,.65)' : (mode === 'bump' ? 'rgba(190,190,190,.9)' : 'rgba(95,95,95,.8)');
    const line2 = col ? 'rgba(238,194,104,.22)' : (mode === 'bump' ? 'rgba(165,165,165,.7)' : 'rgba(140,140,140,.6)');
    c.strokeStyle = line; c.lineWidth = 5; c.strokeRect(10, 10, w - 20, h - 20);
    c.strokeStyle = line2; c.lineWidth = 2; c.strokeRect(22, 22, w - 44, h - 44);
    c.strokeStyle = line; c.lineWidth = 3;
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const ox = sx > 0 ? 30 : w - 30, oy = sy > 0 ? 30 : h - 30;
      c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + sx * 18, oy); c.lineTo(ox + sx * 18, oy + sy * 18); c.stroke();
    }
    c.save(); c.translate(w / 2, h * 0.92);
    for (let i = -7; i <= 7; i++) {
      const a = -Math.PI / 2 + i * 0.19;
      c.strokeStyle = col ? (i % 2 ? 'rgba(238,194,104,.20)' : 'rgba(255,255,255,.06)') : (i % 2 ? 'rgba(190,190,190,.35)' : 'rgba(90,90,90,.35)');
      c.lineWidth = i % 2 ? 3 : 1.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * h * 0.95, Math.sin(a) * h * 0.95); c.stroke();
    }
    c.restore();
    c.strokeStyle = line2; c.lineWidth = 1.5;
    for (let k = -h; k < w + h; k += 48) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke(); c.beginPath(); c.moveTo(k, h); c.lineTo(k + h, 0); c.stroke(); }
    if (col) {
      const g2 = c.createRadialGradient(w * 0.5, h * 0.38, 10, w * 0.5, h * 0.38, w * 0.55);
      g2.addColorStop(0, 'rgba(' + ((glow >> 16) & 255) + ',' + ((glow >> 8) & 255) + ',' + (glow & 255) + ',.18)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g2; c.fillRect(0, 0, w, h);
    }
    speckle(c, w, h, 250, col ? 0.06 : 0.08, false);
  }
  function drawSlotFront(c, w, h, th) {
    const g = c.createRadialGradient(w / 2, h * 0.56, 20, w / 2, h * 0.5, w * 0.8);
    g.addColorStop(0, shadeHex(th.body, 0.78)); g.addColorStop(0.6, shadeHex(th.body, 0.38)); g.addColorStop(1, '#08030c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    // sunburst
    c.save(); c.translate(w / 2, h * 0.6);
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2;
      c.strokeStyle = i % 2 ? 'rgba(238,194,104,.28)' : 'rgba(255,255,255,.06)'; c.lineWidth = i % 2 ? 3 : 1.5;
      c.beginPath(); c.moveTo(Math.cos(a) * 34, Math.sin(a) * 34); c.lineTo(Math.cos(a) * 210, Math.sin(a) * 210); c.stroke();
    }
    c.restore();
    c.strokeStyle = 'rgba(238,194,104,.85)'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16);
    c.strokeStyle = 'rgba(238,194,104,.4)'; c.lineWidth = 2; c.strokeRect(18, 18, w - 36, h - 36);
    // emblem disc
    c.fillStyle = 'rgba(8,4,16,.72)'; c.beginPath(); c.arc(w / 2, h * 0.58, 66, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(238,194,104,.9)'; c.lineWidth = 4; c.beginPath(); c.arc(w / 2, h * 0.58, 66, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(255,120,230,.45)'; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, h * 0.58, 58, 0, Math.PI * 2); c.stroke();
    drawSlotSymbol(c, th.sym[0], w / 2, h * 0.58, 46);
    // banner text
    c.fillStyle = 'rgba(238,194,104,.92)'; c.fillRect(34, h * 0.83, w - 68, 34);
    c.fillStyle = '#2a0812'; c.font = '900 24px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(th.txt, w / 2, h * 0.83 + 18);
    c.fillStyle = 'rgba(255,232,180,.85)'; c.font = '700 14px Georgia, serif'; c.fillText('★  INSERT COIN  ★', w / 2, h * 0.74);
    // corner fans
    c.strokeStyle = 'rgba(238,194,104,.55)'; c.lineWidth = 2;
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const ox = sx > 0 ? 26 : w - 26, oy = sy > 0 ? 26 : h - 26;
      for (let r = 10; r <= 30; r += 10) { c.beginPath(); c.arc(ox, oy, r, 0, Math.PI * 2); c.stroke(); }
    }
  }

  /* ---- roulette wheel, roulette felt, blackjack layout ---- */
  function drawWheel(c, w, h, bump) {
    const cx = w / 2, cy = h / 2, R = 244, arc = Math.PI * 2 / 37;
    const order = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
    const red = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
    c.fillStyle = bump ? '#909090' : '#2a120a'; c.fillRect(0, 0, w, h);
    c.fillStyle = bump ? '#909090' : '#3a1a0e'; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
    if (!bump) {
      const rimG = c.createRadialGradient(cx, cy, R * 0.72, cx, cy, R); rimG.addColorStop(0, 'rgba(0,0,0,0)'); rimG.addColorStop(0.85, 'rgba(120,60,24,.35)'); rimG.addColorStop(1, 'rgba(255,190,110,.28)');
      c.fillStyle = rimG; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < 37; i++) {
      const n = order[i];
      c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R - 12, -Math.PI / 2 + i * arc, -Math.PI / 2 + (i + 1) * arc); c.closePath();
      c.fillStyle = bump ? (n === 0 ? '#9a9a9a' : (red.has(n) ? '#b4b4b4' : '#8a8a8a')) : (n === 0 ? '#0b8a3e' : (red.has(n) ? '#c8102e' : '#161616'));
      c.fill(); c.strokeStyle = bump ? '#404040' : 'rgba(240,200,100,.62)'; c.lineWidth = bump ? 4 : 2.5; c.stroke();
    }
    for (let i = 0; i < 37; i++) {
      const n = order[i], a = -Math.PI / 2 + (i + 0.5) * arc;
      c.save(); c.translate(cx + Math.cos(a) * (R - 40), cy + Math.sin(a) * (R - 40)); c.rotate(a + Math.PI / 2);
      if (!bump) { c.fillStyle = '#fff'; c.font = 'bold 23px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 0, 0); }
      else { c.fillStyle = '#e8e8e8'; c.fillRect(-8, -5, 16, 10); }
      c.restore();
    }
    for (const [rr2, lw] of [[R - 10, 10], [R - 82, 6], [58, 8]]) {
      c.beginPath(); c.arc(cx, cy, rr2, 0, Math.PI * 2); c.strokeStyle = bump ? '#f0f0f0' : '#d4a017'; c.lineWidth = lw; c.stroke();
      if (!bump) { c.strokeStyle = 'rgba(255,236,170,.4)'; c.lineWidth = Math.max(1, lw * 0.3); c.beginPath(); c.arc(cx, cy, rr2 + lw * 0.25, 0, Math.PI * 2); c.stroke(); }
    }
    if (!bump) {
      const g = c.createRadialGradient(cx - 60, cy - 70, 10, cx, cy, R - 80); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(0.45, 'rgba(255,255,255,.03)'); g.addColorStop(1, 'rgba(0,0,0,.30)');
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R - 80, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(245,210,120,.7)'; c.lineWidth = 3;
      for (let i = 0; i < 37; i++) { const a = -Math.PI / 2 + i * arc; c.beginPath(); c.moveTo(cx + Math.cos(a) * 132, cy + Math.sin(a) * 132); c.lineTo(cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12)); c.stroke(); }
    }
    c.beginPath(); c.arc(cx, cy, 52, 0, Math.PI * 2); c.fillStyle = bump ? '#d0d0d0' : '#d4a017'; c.fill();
    if (!bump) { const cg = c.createRadialGradient(cx - 14, cy - 16, 4, cx, cy, 52); cg.addColorStop(0, '#ffe89a'); cg.addColorStop(0.5, '#c8941a'); cg.addColorStop(1, '#7a5208'); c.fillStyle = cg; c.beginPath(); c.arc(cx, cy, 50, 0, Math.PI * 2); c.fill(); }
    c.beginPath(); c.arc(cx, cy, 22, 0, Math.PI * 2); c.fillStyle = bump ? '#707070' : '#5a3212'; c.fill();
    c.strokeStyle = bump ? '#b0b0b0' : '#f4d47a'; c.lineWidth = 3; c.stroke();
    if (bump) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(cx, cy, 8, 0, Math.PI * 2); c.fill(); }
  }
  function drawRouletteFelt(c, w, h) {
    const cx = w / 2, cy = h / 2;
    const g = c.createRadialGradient(cx, cy, 20, cx, cy, 260); g.addColorStop(0, '#1a7e4a'); g.addColorStop(0.7, '#0f6539'); g.addColorStop(1, '#0a4d2b'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2400; i++) { const a = cr() * 6.28, r = Math.sqrt(cr()) * 254, px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; c.fillStyle = cr() > 0.5 ? 'rgba(160,235,190,.09)' : 'rgba(0,40,20,.12)'; c.fillRect(px, py, crr(1, 2.5), crr(1, 2.5)); }
    // rings
    c.strokeStyle = 'rgba(244,214,150,.75)'; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, 243, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(244,214,150,.42)'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, 232, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(244,214,150,.55)'; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, 172, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(244,214,150,.22)'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, 180, 0, Math.PI * 2); c.stroke();
    // radial spokes + alternating red/black diamonds
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      c.strokeStyle = i % 2 ? 'rgba(244,214,150,.38)' : 'rgba(244,214,150,.22)'; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(cx + Math.cos(a) * 174, cy + Math.sin(a) * 174); c.lineTo(cx + Math.cos(a) * 230, cy + Math.sin(a) * 230); c.stroke();
      if (i % 2 === 0) {
        const rMid = 204, a2 = a + Math.PI / 24, dx = cx + Math.cos(a2) * rMid, dy = cy + Math.sin(a2) * rMid;
        c.save(); c.translate(dx, dy); c.rotate(a2 + Math.PI / 4);
        c.fillStyle = (i % 4 === 0) ? '#c8102e' : '#16121a'; c.fillRect(-9, -9, 18, 18);
        c.strokeStyle = 'rgba(244,214,150,.65)'; c.lineWidth = 2; c.strokeRect(-9, -9, 18, 18);
        c.restore();
      }
    }
    // straight labels in the top & bottom annulus bands
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(255,238,200,.96)'; c.font = '900 28px Georgia, serif'; c.fillText('ROULETTE', cx, 62);
    c.fillStyle = 'rgba(255,232,180,.9)'; c.font = '700 16px Georgia, serif'; c.fillText('PLACE YOUR BETS', cx, 450);
    // center medallion (mostly under the wheel bowl)
    c.strokeStyle = 'rgba(244,214,150,.55)'; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, 92, 0, Math.PI * 2); c.stroke();
    c.fillStyle = 'rgba(255,228,150,.9)'; c.font = '900 22px Georgia, serif'; c.fillText('LUCKY', cx, cy - 12); c.fillText('ROOM', cx, cy + 14);
  }
  function drawBlackjackLayout(c, w, h) {
    const cx = w / 2, gold = 'rgba(246,206,128,.88)';
    c.lineCap = 'round';
    c.strokeStyle = gold; c.lineWidth = 5; c.beginPath(); c.arc(cx, h * 1.04, w * 0.52, Math.PI * 1.14, Math.PI * 1.86); c.stroke();
    c.strokeStyle = 'rgba(246,206,128,.45)'; c.lineWidth = 2.5; c.beginPath(); c.arc(cx, h * 1.04, w * 0.46, Math.PI * 1.16, Math.PI * 1.84); c.stroke();
    c.strokeStyle = gold; c.lineWidth = 3.5; c.beginPath(); c.arc(cx, h * 0.06, w * 0.40, Math.PI * 0.16, Math.PI * 0.84); c.stroke();
    for (const sx of [-1, 1]) {
      c.strokeStyle = 'rgba(246,206,128,.7)'; c.lineWidth = 3.5; c.beginPath(); c.arc(cx + sx * w * 0.31, h * 0.36, 46, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = 'rgba(246,206,128,.32)'; c.lineWidth = 2; c.beginPath(); c.arc(cx + sx * w * 0.31, h * 0.36, 38, 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(255,236,190,.86)'; c.font = '700 13px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(sx < 0 ? 'PAIR' : '21+3', cx + sx * w * 0.31, h * 0.36);
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 6;
    c.fillStyle = 'rgba(255,236,190,.97)'; c.font = '900 42px Georgia, serif'; c.fillText('BLACKJACK', cx, h * 0.30);
    c.fillStyle = 'rgba(255,224,150,.94)'; c.font = '700 18px Georgia, serif'; c.fillText('PAYS 3 TO 2', cx, h * 0.50);
    c.fillStyle = 'rgba(255,230,180,.8)'; c.font = '700 13px Georgia, serif'; c.fillText('DEALER MUST STAND ON 17  ·  INSURANCE PAYS 2 TO 1', cx, h * 0.63);
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(246,206,128,.75)';
    for (const [dx, dy] of [[cx - 210, h * 0.16], [cx + 210, h * 0.16], [cx - 140, h * 0.78], [cx + 140, h * 0.78]]) { c.beginPath(); c.moveTo(dx, dy - 8); c.lineTo(dx + 8, dy); c.lineTo(dx, dy + 8); c.lineTo(dx - 8, dy); c.closePath(); c.fill(); }
  }

  /* ---- plinko backboard, posters, cards, chips ---- */
  function drawPlinkoBoard(c, w, h) {
    const g = c.createRadialGradient(w / 2, h * 0.16, 30, w / 2, h * 0.5, h * 0.78);
    g.addColorStop(0, '#3c1474'); g.addColorStop(0.5, '#1d0a48'); g.addColorStop(1, '#090320'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const cx = w / 2, cy = 92;
    for (let i = 0; i < 24; i += 2) {
      const a = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2;
      c.fillStyle = i % 4 === 0 ? 'rgba(90,220,255,.11)' : 'rgba(255,80,220,.09)';
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * 760, cy + Math.sin(a) * 760); c.lineTo(cx + Math.cos(a1) * 760, cy + Math.sin(a1) * 760); c.closePath(); c.fill();
    }
    c.strokeStyle = 'rgba(140,220,255,.10)'; c.lineWidth = 2;
    for (let i = 0; i < 7; i++) { const yy = 260 + i * 44; c.beginPath(); c.moveTo(40, yy); c.lineTo(cx, yy + 26); c.lineTo(w - 40, yy); c.stroke(); }
    c.strokeStyle = '#2fe6ff'; c.lineWidth = 9; c.strokeRect(8, 8, w - 16, h - 16);
    c.strokeStyle = '#ff2fd0'; c.lineWidth = 3; c.strokeRect(24, 24, w - 48, h - 48);
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const ox = sx > 0 ? 46 : w - 46, oy = sy > 0 ? 46 : h - 46;
      c.save(); c.translate(ox, oy); c.rotate(Math.PI / 4);
      c.strokeStyle = 'rgba(255,207,74,.65)'; c.lineWidth = 3; c.strokeRect(-13, -13, 26, 26);
      c.fillStyle = 'rgba(47,230,255,.55)'; c.fillRect(-5, -5, 10, 10);
      c.restore();
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '900 66px Georgia, serif'; c.shadowColor = '#2fe6ff'; c.shadowBlur = 26; c.fillStyle = '#c4f8ff'; c.fillText('PLINKO', cx, 74);
    c.shadowBlur = 0; c.fillStyle = '#effdff'; c.fillText('PLINKO', cx, 74);
    c.font = '700 19px Georgia, serif'; c.fillStyle = 'rgba(210,240,255,.85)'; c.fillText('DROP · BOUNCE · WIN UP TO 13x', cx, 120);
    c.fillStyle = '#ffcf4a'; for (const [sx, sy] of [[60, 74], [w - 60, 74], [cx, 144]]) { c.beginPath(); c.arc(sx, sy, 4, 0, 7); c.fill(); }
  }
  function drawPoster(c, w, h, which) {
    const cx = w / 2;
    if (which === 0) {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d3048'); g.addColorStop(0.55, '#0a2238'); g.addColorStop(1, '#071524'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      const cy = 200;
      for (let i = 0; i < 22; i++) {
        const a = -Math.PI + i / 21 * Math.PI;
        c.strokeStyle = i % 2 ? 'rgba(238,194,104,.42)' : 'rgba(238,194,104,.16)'; c.lineWidth = i % 2 ? 4 : 2;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * 300, cy + Math.sin(a) * 300); c.stroke();
      }
      const towers = [[18, 150, 56], [70, 90, 44], [112, 60, 40], [152, 110, 52], [204, 170, 36]];
      for (const [tx, thh, tw] of towers) {
        c.fillStyle = '#05101c'; c.fillRect(tx, h - 40 - thh, tw, thh);
        c.fillStyle = 'rgba(255,214,120,.5)'; for (let yy = h - 40 - thh + 10; yy < h - 46; yy += 16) for (let xx = tx + 6; xx < tx + tw - 6; xx += 12) c.fillRect(xx, yy, 4, 8);
      }
      c.fillStyle = '#081522'; c.fillRect(0, h - 40, w, 40);
      c.strokeStyle = '#e8b656'; c.lineWidth = 5; c.strokeRect(8, 8, w - 16, h - 16);
      c.strokeStyle = 'rgba(232,182,86,.5)'; c.lineWidth = 2; c.strokeRect(17, 17, w - 34, h - 34);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffe28a'; c.font = '900 34px Georgia, serif'; c.fillText('LUCKY ROOM', cx, 52);
      c.fillStyle = '#8fe8ff'; c.font = '700 13px Georgia, serif'; c.fillText('G R A N D   C A S I N O', cx, 80);
      c.save(); c.translate(cx, 216); c.rotate(Math.PI / 4);
      c.fillStyle = 'rgba(12,8,24,.88)'; c.fillRect(-56, -56, 112, 112);
      c.strokeStyle = '#ffcf58'; c.lineWidth = 5; c.strokeRect(-56, -56, 112, 112);
      c.strokeStyle = 'rgba(255,207,88,.55)'; c.lineWidth = 2; c.strokeRect(-44, -44, 88, 88);
      c.restore();
      c.font = '900 78px Georgia, serif'; c.fillStyle = '#ff4658'; c.strokeStyle = '#ffd75e'; c.lineWidth = 4; c.fillText('7', cx, 222); c.strokeText('7', cx, 222);
      c.fillStyle = 'rgba(232,182,86,.92)'; c.fillRect(34, h - 96, w - 68, 42);
      c.fillStyle = '#1a0b18'; c.font = '900 16px Georgia, serif'; c.fillText('FORTUNE FAVORS THE BOLD', cx, h - 75);
      c.fillStyle = 'rgba(255,232,170,.85)'; c.font = '700 12px Georgia, serif'; c.fillText('SLOTS · ROULETTE · BLACKJACK · PLINKO', cx, h - 32);
    } else {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#4a0b2a'); g.addColorStop(0.55, '#32081f'); g.addColorStop(1, '#1c0514'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      const cy = 205;
      for (let i = 0; i < 9; i++) { c.strokeStyle = i % 2 ? 'rgba(238,194,104,.35)' : 'rgba(255,120,230,.3)'; c.lineWidth = 3; c.beginPath(); c.arc(cx, 300, 46 + i * 26, Math.PI, Math.PI * 2); c.stroke(); }
      c.strokeStyle = '#e8b656'; c.lineWidth = 6; c.beginPath(); c.arc(cx, cy, 76, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = 'rgba(255,207,88,.45)'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, 64, 0, Math.PI * 2); c.stroke();
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; c.strokeStyle = i % 2 ? '#1c0514' : '#c8102e'; c.lineWidth = 10; c.beginPath(); c.arc(cx, cy, 50, a, a + Math.PI / 16); c.stroke(); }
      c.fillStyle = '#ffcf58'; c.beginPath(); c.arc(cx, cy, 22, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#4a0b2a'; c.beginPath(); c.arc(cx, cy, 10, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#e8b656'; c.lineWidth = 5; c.strokeRect(8, 8, w - 16, h - 16);
      c.strokeStyle = 'rgba(232,182,86,.5)'; c.lineWidth = 2; c.strokeRect(17, 17, w - 34, h - 34);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffe28a'; c.font = '900 36px Georgia, serif'; c.fillText('ROULETTE', cx, 52);
      c.fillStyle = '#ff9be8'; c.font = '900 20px Georgia, serif'; c.fillText('N I G H T', cx, 84);
      c.fillStyle = 'rgba(255,232,180,.9)'; c.font = '700 14px Georgia, serif'; c.fillText('RED OR BLACK?', cx, 326); c.fillText('TRY YOUR LUCK TONIGHT', cx, 348);
      c.fillStyle = 'rgba(232,182,86,.92)'; c.fillRect(34, h - 86, w - 68, 38);
      c.fillStyle = '#2a0618'; c.font = '900 15px Georgia, serif'; c.fillText("JAZZY'S EMPORIUM", cx, h - 67);
      c.fillStyle = 'rgba(255,232,170,.85)'; c.font = '700 12px Georgia, serif'; c.fillText('FINE GOODS · CURIOSITIES · LUCKY CHARMS', cx, h - 28);
    }
  }
  function drawSuit(c, suit, x, y, s, color) {
    c.save(); c.translate(x, y); c.fillStyle = color;
    if (suit === 'club') {
      c.beginPath(); c.arc(0, -s * 0.22, s * 0.26, 0, 7); c.fill();
      c.beginPath(); c.arc(-s * 0.26, s * 0.1, s * 0.26, 0, 7); c.fill();
      c.beginPath(); c.arc(s * 0.26, s * 0.1, s * 0.26, 0, 7); c.fill();
      c.beginPath(); c.moveTo(-s * 0.1, s * 0.16); c.lineTo(s * 0.1, s * 0.16); c.lineTo(s * 0.24, s * 0.6); c.lineTo(-s * 0.24, s * 0.6); c.closePath(); c.fill();
    } else {
      c.beginPath();
      if (suit === 'heart') { c.moveTo(0, s * 0.42); c.bezierCurveTo(-s * 0.95, -s * 0.12, -s * 0.5, -s * 0.82, 0, -s * 0.3); c.bezierCurveTo(s * 0.5, -s * 0.82, s * 0.95, -s * 0.12, 0, s * 0.42); }
      else if (suit === 'diamond') { c.moveTo(0, -s * 0.62); c.lineTo(s * 0.44, 0); c.lineTo(0, s * 0.62); c.lineTo(-s * 0.44, 0); c.closePath(); }
      else { c.moveTo(0, -s * 0.52); c.bezierCurveTo(s * 0.9, -s * 0.02, s * 0.52, s * 0.52, s * 0.13, s * 0.28); c.lineTo(s * 0.22, s * 0.58); c.lineTo(-s * 0.22, s * 0.58); c.lineTo(-s * 0.13, s * 0.28); c.bezierCurveTo(-s * 0.52, s * 0.52, -s * 0.9, -s * 0.02, 0, -s * 0.52); }
      c.fill();
    }
    c.restore();
  }
  function drawCardFace(c, w, h, rank, suit) {
    const red = suit === 'heart' || suit === 'diamond';
    const ink = red ? '#c4182e' : '#17131c';
    c.fillStyle = '#fbf6e8'; c.fillRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(190,175,150,.25)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#b8a88a'; c.lineWidth = 3; c.strokeRect(2, 2, w - 4, h - 4);
    c.fillStyle = ink; c.font = '900 28px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(rank, 18, 23); drawSuit(c, suit, 18, 47, 15, ink);
    c.save(); c.translate(w - 18, h - 23); c.rotate(Math.PI); c.fillText(rank, 0, 0); drawSuit(c, suit, 0, 24, 15, ink); c.restore();
    if (rank === 'A') { drawSuit(c, suit, w / 2, h / 2 + 4, 46, ink); }
    else {
      c.strokeStyle = red ? 'rgba(196,24,46,.5)' : 'rgba(23,19,28,.5)'; c.lineWidth = 2; c.strokeRect(w * 0.24, h * 0.2, w * 0.52, h * 0.6);
      c.fillStyle = ink; c.font = '900 54px Georgia, serif'; c.fillText(rank, w / 2, h * 0.46);
      drawSuit(c, suit, w / 2, h * 0.66, 20, ink);
    }
  }
  function drawChip(c, w, h) {
    const cx = w / 2, cy = h / 2;
    c.fillStyle = '#a6a6a6'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      const a0 = i / 8 * Math.PI * 2, a1 = a0 + Math.PI / 8;
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(cx, cy, 62, a0, a1); c.arc(cx, cy, 46, a1, a0, true); c.closePath(); c.fill();
      c.fillStyle = '#6e6e6e'; c.beginPath(); c.arc(cx, cy, 62, a1, a0 + Math.PI / 4); c.arc(cx, cy, 46, a0 + Math.PI / 4, a1, true); c.closePath(); c.fill();
    }
    c.fillStyle = '#b4b4b4'; c.beginPath(); c.arc(cx, cy, 46, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy, 34, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#707070'; c.beginPath(); c.arc(cx, cy, 24, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.save(); c.translate(cx, cy); c.rotate(Math.PI / 4); c.fillRect(-9, -9, 18, 18); c.restore();
  }

  function casBuildRoom() {
    if (CS.built) return; CS.built = true;
    const g = new THREE.Group(); g.position.set(CX, 0, CZ); g.visible = false; scene.add(g); CS.stage = g;
    const shadowT = casShadowTex();
    const shadowM = new THREE.MeshBasicMaterial({ map: shadowT, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false });
    const decal = (w, d, x, z, op) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), op ? new THREE.MeshBasicMaterial({ map: shadowT, transparent: true, opacity: op, depthWrite: false, toneMapped: false }) : shadowM);
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); m.renderOrder = 1; g.add(m); return m;
    };

    /* ---------- procedural PBR texture sets (generated once, shared across materials) ---------- */
    const wallTex = makeTex(512, 256, (c, w, h) => drawWallpaper(c, w, h, 'color'), { repeat: [4, 1] });
    const wallBump = makeTex(512, 256, (c, w, h) => drawWallpaper(c, w, h, 'bump'), { repeat: [4, 1], linear: true });
    const wallRough = makeTex(512, 256, (c, w, h) => drawWallpaper(c, w, h, 'rough'), { repeat: [4, 1], linear: true });
    const floorTex = makeTex(512, 512, (c, w, h) => drawCarpet(c, w, h, 'color'), { repeat: [6, 4.5] });
    const floorBump = makeTex(512, 512, (c, w, h) => drawCarpet(c, w, h, 'bump'), { repeat: [6, 4.5], linear: true });
    const floorRough = makeTex(512, 512, (c, w, h) => drawCarpet(c, w, h, 'rough'), { repeat: [6, 4.5], linear: true });
    const parquetTex = makeTex(256, 128, (c, w, h) => drawParquet(c, w, h, 'color'), { repeat: [16, 1] });
    const parquetBump = makeTex(256, 128, (c, w, h) => drawParquet(c, w, h, 'bump'), { repeat: [16, 1], linear: true });
    const parquetRough = makeTex(256, 128, (c, w, h) => drawParquet(c, w, h, 'rough'), { repeat: [16, 1], linear: true });
    const woodTex = makeTex(512, 512, (c, w, h) => drawWoodGrain(c, w, h, 'color', { base: '#6c2a19', dark: '34,12,8', light: '192,112,68' }), { wrap: true });
    const woodBump = makeTex(512, 512, (c, w, h) => drawWoodGrain(c, w, h, 'bump', {}), { wrap: true, linear: true });
    const woodRough = makeTex(512, 512, (c, w, h) => drawWoodGrain(c, w, h, 'rough', {}), { wrap: true, linear: true });
    const woodDarkTex = makeTex(256, 256, (c, w, h) => drawWoodGrain(c, w, h, 'color', { base: '#3a1e18', dark: '12,5,4', light: '118,68,44' }), { wrap: true });
    const wainscotTex = makeTex(512, 256, (c, w, h) => drawWainscot(c, w, h, 'color'), { repeat: [10, 1] });
    const wainscotBump = makeTex(512, 256, (c, w, h) => drawWainscot(c, w, h, 'bump'), { repeat: [10, 1], linear: true });
    const brushedMap = makeTex(256, 256, (c, w, h) => drawBrushed(c, w, h, 'color'), { wrap: true });
    const brushedRough = makeTex(256, 256, (c, w, h) => drawBrushed(c, w, h, 'rough'), { wrap: true, linear: true });
    const brushedBump = makeTex(256, 256, (c, w, h) => drawBrushed(c, w, h, 'bump'), { wrap: true, linear: true });
    const velvetTex = makeTex(256, 256, (c, w, h) => drawVelvet(c, w, h, 'color'), { wrap: true });
    const velvetBump = makeTex(256, 256, (c, w, h) => drawVelvet(c, w, h, 'bump'), { wrap: true, linear: true });
    const velvetRough = makeTex(256, 256, (c, w, h) => drawVelvet(c, w, h, 'rough'), { wrap: true, linear: true });
    const leatherTex = makeTex(256, 256, (c, w, h) => drawLeather(c, w, h, 'color'), { wrap: true });
    const leatherBump = makeTex(256, 256, (c, w, h) => drawLeather(c, w, h, 'bump'), { wrap: true, linear: true });
    const leatherRough = makeTex(256, 256, (c, w, h) => drawLeather(c, w, h, 'rough'), { wrap: true, linear: true });
    const feltTex = makeTex(256, 256, (c, w, h) => drawFelt(c, w, h, 'color'), { repeat: [3, 3] });
    const feltBump = makeTex(256, 256, (c, w, h) => drawFelt(c, w, h, 'bump'), { repeat: [8, 8], linear: true });
    const marbleTex = makeTex(512, 512, (c, w, h) => drawMarble(c, w, h, 'color'), { repeat: [0.5, 0.5] });
    const marbleBump = makeTex(256, 256, (c, w, h) => drawMarble(c, w, h, 'bump'), { repeat: [0.5, 0.5], linear: true });
    const marbleRough = makeTex(256, 256, (c, w, h) => drawMarble(c, w, h, 'rough'), { repeat: [0.5, 0.5], linear: true });
    const ceilTex = makeTex(256, 256, (c, w, h) => drawCeiling(c, w, h, 'color'), { repeat: [7.419, 5.484], offset: [0.2905, 0.258] });
    const ceilBump = makeTex(256, 256, (c, w, h) => drawCeiling(c, w, h, 'bump'), { repeat: [7.419, 5.484], offset: [0.2905, 0.258], linear: true });
    const roseTex = makeTex(512, 512, drawCeilingRose);
    const lacquerTex = makeTex(256, 256, (c, w, h) => drawLacquer(c, w, h, 'color', 0x6a1028), { wrap: true });
    const lacquerDkTex = makeTex(256, 256, (c, w, h) => drawLacquer(c, w, h, 'color', 0x2e0a1c), { wrap: true });
    const lacquerBump = makeTex(256, 256, (c, w, h) => drawLacquer(c, w, h, 'bump', 0), { wrap: true, linear: true });
    const columnTex = makeTex(256, 512, (c, w, h) => drawColumn(c, w, h, 'color'), { wrap: true });
    const columnBump = makeTex(256, 512, (c, w, h) => drawColumn(c, w, h, 'bump'), { wrap: true, linear: true });
    const chipTex = makeTex(128, 128, drawChip, { wrap: true });

    /* ---------- palette / PBR materials ---------- */
    const goldM = cm(0xe0aa2c, { map: brushedMap, bumpMap: brushedBump, bumpScale: 0.0015, roughnessMap: brushedRough, roughness: 0.56, metalness: 0.94, emissive: 0x3a2600, emissiveIntensity: 0.38, envMapIntensity: 1.35 });
    const brassM = cm(0xbd8e30, { map: brushedMap, bumpMap: brushedBump, bumpScale: 0.0015, roughnessMap: brushedRough, roughness: 0.66, metalness: 0.88, emissive: 0x241600, emissiveIntensity: 0.28, envMapIntensity: 1.2 });
    const chromeM = cm(0xd8dce4, { map: brushedMap, bumpMap: brushedBump, bumpScale: 0.0012, roughnessMap: brushedRough, roughness: 0.4, metalness: 0.97, envMapIntensity: 1.55 });
    const woodM = cm(0xffffff, { map: woodTex, bumpMap: woodBump, bumpScale: 0.009, roughnessMap: woodRough, roughness: 0.62, metalness: 0.06, envMapIntensity: 0.85 });
    const woodDarkM = cm(0xffffff, { map: woodDarkTex, bumpMap: woodBump, bumpScale: 0.008, roughnessMap: woodRough, roughness: 0.66, metalness: 0.05, envMapIntensity: 0.8 });
    const lacquerM = cm(0xffffff, { map: lacquerTex, bumpMap: lacquerBump, bumpScale: 0.005, roughness: 0.28, metalness: 0.2, envMapIntensity: 1.05 });
    const lacquerDkM = cm(0xffffff, { map: lacquerDkTex, bumpMap: lacquerBump, bumpScale: 0.005, roughness: 0.34, metalness: 0.2, envMapIntensity: 1.0 });
    const columnM = cm(0xffffff, { map: columnTex, bumpMap: columnBump, bumpScale: 0.016, roughness: 0.3, metalness: 0.22, envMapIntensity: 1.15 });
    const velvetM = cm(0xc82242, { map: velvetTex, bumpMap: velvetBump, bumpScale: 0.004, roughnessMap: velvetRough, roughness: 1.0, metalness: 0.0, emissive: 0x2c000c, emissiveIntensity: 0.34, envMapIntensity: 0.45 });
    const velvetDkM = cm(0x7e1932, { map: velvetTex, bumpMap: velvetBump, bumpScale: 0.004, roughnessMap: velvetRough, roughness: 1.0, metalness: 0.0, emissive: 0x180008, emissiveIntensity: 0.26, envMapIntensity: 0.4 });
    const curtainAM = cm(0x931e35, { map: velvetTex, bumpMap: velvetBump, bumpScale: 0.005, roughnessMap: velvetRough, roughness: 1.0, metalness: 0.0, emissive: 0x20000a, emissiveIntensity: 0.28, envMapIntensity: 0.4 });
    const curtainBM = cm(0xb82a44, { map: velvetTex, bumpMap: velvetBump, bumpScale: 0.005, roughnessMap: velvetRough, roughness: 1.0, metalness: 0.0, emissive: 0x26000c, emissiveIntensity: 0.28, envMapIntensity: 0.4 });
    const leatherM = cm(0xffffff, { map: leatherTex, bumpMap: leatherBump, bumpScale: 0.004, roughnessMap: leatherRough, roughness: 0.78, metalness: 0.04, envMapIntensity: 0.9 });
    const feltM = cm(0xffffff, { map: feltTex, bumpMap: feltBump, bumpScale: 0.004, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.3 });
    const marbleM = cm(0xffffff, { map: marbleTex, bumpMap: marbleBump, bumpScale: 0.003, roughnessMap: marbleRough, roughness: 1.0, metalness: 0.06, envMapIntensity: 1.2 });
    const chipMatCache = new Map();
    const chipMat = (col) => { let mm = chipMatCache.get(col); if (!mm) { mm = cm(col, { map: chipTex, roughness: 0.5, metalness: 0.06, envMapIntensity: 0.75 }); chipMatCache.set(col, mm); } return mm; };

    /* ---------- floor: rich art-deco carpet with chevron parquet border ---------- */
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(23, 17), new THREE.MeshStandardMaterial({ map: floorTex, bumpMap: floorBump, bumpScale: 0.005, roughnessMap: floorRough, roughness: 1.0, metalness: 0.04, envMapIntensity: 0.45 }));
    fl.rotation.x = -Math.PI / 2; g.add(fl);
    // polished dark parquet border around the carpet (base boxes + textured top planes)
    const borderM = cm(0x1a0c0e, { roughness: 0.42, metalness: 0.16, envMapIntensity: 0.8 });
    bx(g, 23, 0.03, 0.55, borderM, 0, 0.015, -7.73); bx(g, 23, 0.03, 0.55, borderM, 0, 0.015, 7.73);
    bx(g, 0.55, 0.03, 17, borderM, -10.73, 0.015, 0); bx(g, 0.55, 0.03, 17, borderM, 10.73, 0.015, 0);
    const borderParquetM = new THREE.MeshStandardMaterial({ map: parquetTex, bumpMap: parquetBump, bumpScale: 0.008, roughnessMap: parquetRough, roughness: 0.72, metalness: 0.16, envMapIntensity: 1.0 });
    const parqGeoX = new THREE.PlaneGeometry(23, 0.55); parqGeoX.rotateX(-Math.PI / 2);
    const parqGeoZ = new THREE.PlaneGeometry(17, 0.55); parqGeoZ.rotateX(-Math.PI / 2); parqGeoZ.rotateY(Math.PI / 2);
    for (const pz of [-7.73, 7.73]) { const m = new THREE.Mesh(parqGeoX, borderParquetM); m.position.set(0, 0.0315, pz); g.add(m); }
    for (const px of [-10.73, 10.73]) { const m = new THREE.Mesh(parqGeoZ, borderParquetM); m.position.set(px, 0.0315, 0); g.add(m); }
    // gold inlay strips just inside the border
    bx(g, 21.9, 0.035, 0.06, goldM, 0, 0.02, -7.44); bx(g, 21.9, 0.035, 0.06, goldM, 0, 0.02, 7.44);
    bx(g, 0.06, 0.035, 14.9, goldM, -10.44, 0.02, 0); bx(g, 0.06, 0.035, 14.9, goldM, 10.44, 0.02, 0);

    /* ---------- walls: plum damask + fluted mahogany wainscot + gold trim ---------- */
    const wallM = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xffffff, roughness: 1.0, metalness: 0.12, bumpMap: wallBump, bumpScale: 0.012, roughnessMap: wallRough, envMapIntensity: 0.6 });
    const wallPlainM = cm(0x2b103a, { roughness: 0.88 });
    bx(g, 23, 5.4, 0.3, wallPlainM, 0, 2.7, -8.15); bx(g, 23, 5.4, 0.3, wallPlainM, 0, 2.7, 8.15);
    bx(g, 0.3, 5.4, 17, wallPlainM, -11.15, 2.7, 0); bx(g, 0.3, 5.4, 17, wallPlainM, 11.15, 2.7, 0);
    // textured wall panels above the wainscot
    const wpl = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallM); m.position.set(x, y, z); if (ry) m.rotation.y = ry; g.add(m); return m; };
    // offset a few mm inward from the wall box faces: coplanar overlays z-fought (black/purple flicker) as the camera moved
    // (height extended behind the wainscot rail and top cornice so no flat-colour band shows between panels)
    wpl(22.7, 3.48, 0, 3.04, -7.994); wpl(22.7, 3.48, 0, 3.04, 7.994, Math.PI);
    wpl(16.7, 3.48, -10.994, 3.04, 0, Math.PI / 2); wpl(16.7, 3.48, 10.994, 3.04, 0, -Math.PI / 2);
    // fluted wood wainscot panels around all four walls
    const wainscotM = new THREE.MeshStandardMaterial({ map: wainscotTex, bumpMap: wainscotBump, bumpScale: 0.014, roughness: 0.46, metalness: 0.1, envMapIntensity: 0.9 });
    const wain = (w, h, d, x, y, z) => bx(g, w, h, d, wainscotM, x, y, z);
    wain(22.8, 1.18, 0.10, 0, 0.72, -7.97); wain(22.8, 1.18, 0.10, 0, 0.72, 7.97);
    wain(0.10, 1.18, 16.8, -10.97, 0.72, 0); wain(0.10, 1.18, 16.8, 10.97, 0.72, 0);
    // wainscot panel frames + gold rails
    for (let i = -4; i <= 4; i++) {
      const x = i * 2.35;
      rbox(1.9, 0.82, 0.06, 0.02, woodDarkM, x, 0.72, -7.90, { parent: g, cast: false });
      rbox(1.9, 0.82, 0.06, 0.02, woodDarkM, x, 0.72, 7.90, { parent: g, cast: false });
    }
    for (let i = -3; i <= 3; i++) {
      const z = i * 2.25;
      rbox(0.06, 0.82, 1.85, 0.02, woodDarkM, -10.90, 0.72, z, { parent: g, cast: false });
      rbox(0.06, 0.82, 1.85, 0.02, woodDarkM, 10.90, 0.72, z, { parent: g, cast: false });
    }
    bx(g, 22.9, 0.09, 0.12, goldM, 0, 1.34, -7.93); bx(g, 22.9, 0.09, 0.12, goldM, 0, 1.34, 7.93);
    bx(g, 0.12, 0.09, 16.9, goldM, -10.93, 1.34, 0); bx(g, 0.12, 0.09, 16.9, goldM, 10.93, 1.34, 0);
    bx(g, 23, 0.14, 0.14, woodDarkM, 0, 0.12, -7.94); bx(g, 23, 0.14, 0.14, woodDarkM, 0, 0.12, 7.94);
    bx(g, 0.14, 0.14, 17, woodDarkM, -10.94, 0.12, 0); bx(g, 0.14, 0.14, 17, woodDarkM, 10.94, 0.12, 0);
    // gold trim bands top & mid
    bx(g, 23, 0.09, 0.12, goldM, 0, 4.62, -7.95); bx(g, 23, 0.09, 0.12, goldM, 0, 4.62, 7.95);
    bx(g, 0.12, 0.09, 17, goldM, -10.95, 4.62, 0); bx(g, 0.12, 0.09, 17, goldM, 10.95, 4.62, 0);
    bx(g, 23, 0.12, 0.16, woodDarkM, 0, 4.82, -7.96); bx(g, 23, 0.12, 0.16, woodDarkM, 0, 4.82, 7.96);
    bx(g, 0.16, 0.12, 17, woodDarkM, -10.96, 4.82, 0); bx(g, 0.16, 12 / 100, 17, woodDarkM, 10.96, 4.82, 0);

    /* ---------- ceiling: patterned coffers + luminous art-deco rose + gold sunburst ---------- */
    const ceilM = new THREE.MeshStandardMaterial({ map: ceilTex, bumpMap: ceilBump, bumpScale: 0.008, roughness: 0.86, metalness: 0.06, envMapIntensity: 0.5 });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(23, 17), ceilM);
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 5.4; g.add(ceil);
    // luminous backlit rose disc at the centre of the medallion
    const roseM = new THREE.MeshStandardMaterial({ map: roseTex, emissiveMap: roseTex, emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.42, metalness: 0.3, envMapIntensity: 0.8 });
    const rose = new THREE.Mesh(new THREE.CircleGeometry(2.22, 48), roseM);
    rose.rotation.x = Math.PI / 2; rose.position.set(0, 5.255, -0.6); g.add(rose);
    for (let i = -3; i <= 3; i++) { bx(g, 0.16, 0.12, 16.8, woodDarkM, i * 3.1, 5.32, 0); }
    for (let j = -2; j <= 2; j++) { bx(g, 22.8, 0.12, 0.16, woodDarkM, 0, 5.32, j * 3.1); }
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) bx(g, 0.07, 0.03, 0.07, goldM, i * 3.1, 5.25, j * 3.1, 0);
    // central art-deco ceiling medallion
    const med = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.07, 8, 48), goldM); med.rotation.x = Math.PI / 2; med.position.set(0, 5.28, -0.6); g.add(med);
    const med2 = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.05, 8, 40), brassM); med2.rotation.x = Math.PI / 2; med2.position.set(0, 5.27, -0.6); g.add(med2);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; bx(g, 0.05, 0.04, 0.78, goldM, Math.cos(a) * 1.98, 5.28, -0.6 + Math.sin(a) * 1.98, -a + Math.PI / 2); }

    /* ---------- columns / pilasters (fluted lacquer + brass bands) ---------- */
    for (const cx of [-10.55, 10.55]) for (const cz of [-5.4, 0, 5.4]) {
      cy(g, 0.3, 0.34, 4.55, columnM, cx, 2.55, cz, 18);
      for (let k = 0; k < 3; k++) cy(g, 0.33, 0.33, 0.08, goldM, cx, 0.55 + k * 1.5, cz, 18);
      rbox(0.86, 0.22, 0.86, 0.04, woodDarkM, cx, 0.12, cz, { parent: g, cast: false });
      rbox(0.9, 0.24, 0.9, 0.05, goldM, cx, 4.72, cz, { parent: g, cast: false });
    }

    /* ---------- neon strips + wall sconces ---------- */
    CS.neons = [];
    const neonCols = [0xff2fd0, 0x2fe6ff, 0xffc93a, 0x8a5cff, 0x2fe6ff, 0xff2fd0];
    const neonDefs = [
      [0, 4.72, -7.9, 20.5, 0.085, 0.085], [0, 4.72, 7.9, 20.5, 0.085, 0.085],
      [-10.9, 4.72, 0, 0.085, 0.085, 14.2], [10.9, 4.72, 0, 0.085, 0.085, 14.2],
      [0, 5.31, -4.6, 15.5, 0.065, 0.065], [0, 5.31, 4.6, 15.5, 0.065, 0.065]
    ];
    neonDefs.forEach((d, i) => {
      const col = neonCols[i % neonCols.length]; const m = cb(col);
      bx(g, d[3], d[4], d[5], m, d[0], d[1], d[2]);
      CS.neons.push({ m: m, base: new THREE.Color(col), ph: i * 1.3 });
    });
    // art-deco neon wall arcs in the corners behind the sign
    const arcs = [[-8.6, 3.2, -7.85, 0x2fe6ff], [8.6, 3.2, -7.85, 0xff2fd0], [-9.6, 2.9, 3.2, 0xffc93a], [9.6, 2.9, 3.2, 0x8a5cff]];
    for (const [ax, ay, az, col] of arcs) {
      const m = cb(col);
      for (let k = 0; k < 3; k++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.72 - k * 0.17, 0.028, 6, 22, Math.PI), m);
        t.position.set(ax, ay, az); t.rotation.z = k % 2 ? 0 : Math.PI; g.add(t);
      }
      CS.neons.push({ m: m, base: new THREE.Color(col), ph: ax + az });
    }
    // warm sconces along side walls
    for (const sx of [-1, 1]) for (const sz of [-6.8, -2.2, 2.2, 6.8]) {
      const bx0 = sx * 10.72;
      rbox(0.12, 0.34, 0.26, 0.04, brassM, bx0, 2.65, sz, { parent: g, cast: false });
      const bulb = sp(g, 0.1, cb(0xffd58a), sx * 10.58, 2.74, sz, 0.8, 1.25, 0.8);
      CS.neons.push({ m: bulb.material, base: new THREE.Color(0xffd58a), ph: sz });
    }

    /* ---------- marquee sign on the north wall ---------- */
    const signT = signTex(1280, 320, (x, w, h) => {
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a0b4a'); gr.addColorStop(0.55, '#160726'); gr.addColorStop(1, '#0b0314'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ffcf4a'; x.lineWidth = 14; x.strokeRect(14, 14, w - 28, h - 28);
      x.strokeStyle = '#ff2fd0'; x.lineWidth = 5; x.strokeRect(34, 34, w - 68, h - 68);
      // marquee bulbs
      for (let i = 0; i < 26; i++) { const bx0 = 46 + i * (w - 92) / 25; for (const by of [24, h - 24]) { x.beginPath(); x.arc(bx0, by, 7, 0, 7); x.fillStyle = i % 2 ? '#fff3b0' : '#ffd75e'; x.shadowColor = '#ffcf4a'; x.shadowBlur = 14; x.fill(); } }
      for (let j = 1; j < 7; j++) { const by = 14 + j * (h - 28) / 7; for (const bx0 of [24, w - 24]) { x.beginPath(); x.arc(bx0, by, 6, 0, 7); x.fillStyle = '#ffe27a'; x.shadowColor = '#ffcf4a'; x.shadowBlur = 12; x.fill(); } }
      x.shadowBlur = 0;
      x.font = '900 150px Georgia, "Times New Roman", serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.shadowColor = '#ff2fd0'; x.shadowBlur = 36; x.fillStyle = '#ffe27a'; x.fillText('LUCKY ROOM', w / 2, h / 2 - 22);
      x.shadowBlur = 0; x.fillStyle = '#fff7d4'; x.fillText('LUCKY ROOM', w / 2, h / 2 - 22);
      x.font = '700 34px Georgia, serif'; x.fillStyle = '#9df3ff'; x.shadowColor = '#2fe6ff'; x.shadowBlur = 14; x.fillText('★  GAMES · JAZZY\'S EMPORIUM · CASH ONLY  ★', w / 2, h - 68);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.72), new THREE.MeshBasicMaterial({ map: signT, toneMapped: false, transparent: true }));
    sign.position.set(0, 3.64, -7.87); g.add(sign);
    CS.signMat = sign.material;
    // gold frame around the sign
    bx(g, 8.95, 0.1, 0.14, goldM, 0, 4.56, -7.84); bx(g, 8.95, 0.1, 0.14, goldM, 0, 2.72, -7.84);
    bx(g, 0.12, 1.94, 0.14, goldM, -4.48, 3.64, -7.84); bx(g, 0.12, 1.94, 0.14, goldM, 4.48, 3.64, -7.84);
    // art-deco sunburst relief flanking the sign
    const fanM = cm(0x3c165e, { roughness: 0.55, metalness: 0.35, emissive: 0x1a0830, emissiveIntensity: 0.4 });
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) { const ray = bx(g, 0.12, 0.9 - i * 0.1, 0.08, fanM, sx * (5.05 + i * 0.28), 3.64, -7.86); ray.rotation.z = sx * (0.42 - i * 0.16); }

    /* ---------- lighting: warm/cool pools ---------- */
    CS.hemi = new THREE.HemisphereLight(0x8a6cff, 0x240a18, 0.5); g.add(CS.hemi);
    CS.lights = [];
    const lightDefs = [
      [0xffe2b0, 0, 4.1, -0.8, 1.24, 24], [0xff4fd8, -6.4, 3.6, -4.6, 0.98, 18],
      [0x5ce8ff, 4.0, 3.6, 0.2, 0.94, 18], [0xffc050, 0, 3.7, 4.0, 1.06, 18],
      [0x6fe8ff, 8.3, 3.0, -2.7, 0.82, 16]
    ];
    for (const L of lightDefs) { const pl = new THREE.PointLight(L[0], L[4], L[5], 1.5); pl.position.set(L[1], L[2], L[3]); g.add(pl); CS.lights.push(pl); }

    /* ---------- pendant fixtures over the tables ---------- */
    const glassM = cm(0xfff0c0, { roughness: 0.2, metalness: 0.1, emissive: 0xffd98a, emissiveIntensity: 2.4 });
    for (const P of [[-2.4, 3.85, -1.2], [3.2, 3.85, -1.2], [0, 4.0, -0.6]]) {
      cy(g, 0.022, 0.022, 1.25, brassM, P[0], P[1] + 0.62, P[2], 10);
      cy(g, 0.16, 0.2, 0.2, brassM, P[0], P[1] + 0.1, P[2], 16);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.34, 22, 1, true), cm(0x2b1447, { side: THREE.DoubleSide, metalness: 0.35, roughness: 0.4 }));
      shade.position.set(P[0], P[1], P[2]); g.add(shade);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 8, 26), goldM); rim.rotation.x = Math.PI / 2; rim.position.set(P[0], P[1] - 0.17, P[2]); g.add(rim);
      const bulb = sp(g, 0.13, glassM, P[0], P[1] - 0.07, P[2], 1, 1.15, 1);
      CS.neons.push({ m: bulb.material, base: new THREE.Color(0xffe2a8), ph: P[0] * 2.1 });
    }

    /* ---------- SLOT MACHINES (north wall, left): 3 detailed cabinets with live scrolling reel strips ---------- */
    CS.slotLamps = []; CS.slotReels = []; CS.slotMachines = []; CS.slotClick = []; CS.slotReelTex = []; CS.slotReelMats = [];
    const slotThemes = [
      { body: 0x6a1026, glow: 0xff2fd0, txt: 'LUCKY 7s', sym: ['seven', 'gem', 'cherry'] },
      { body: 0x2a1470, glow: 0x2fe6ff, txt: 'DIAMOND', sym: ['gem', 'star', 'bell'] },
      { body: 0x70400f, glow: 0xffc93a, txt: 'GOLD BAR', sym: ['bell', 'clover', 'bar'] }
    ];
    const SLOT_STRIP_KINDS = ['cherry', 'bell', 'star', 'clover', 'gem', 'seven'];
    // 3 shared scrolling reel strip textures (6 symbols stacked vertically; repeat.y = 1/6 shows one symbol)
    for (let col = 0; col < 3; col++) {
      const stripT = makeTex(128, 768, (c, w, h) => {
        for (let k = 0; k < 6; k++) {
          const gr = c.createLinearGradient(0, k * 128, 0, k * 128 + 128);
          gr.addColorStop(0, k % 2 ? '#e6d8ba' : '#fff7e6'); gr.addColorStop(0.5, '#fffdf5'); gr.addColorStop(1, k % 2 ? '#ddcfb0' : '#f0e6d0');
          c.fillStyle = gr; c.fillRect(0, k * 128, w, 128);
          drawSlotSymbol(c, SLOT_STRIP_KINDS[k], 64, k * 128 + 64, 54);
          c.fillStyle = 'rgba(120,80,20,.42)'; c.fillRect(0, k * 128, w, 3);
          c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(0, k * 128 + 3, w, 2);
        }
        const vg = c.createLinearGradient(0, 0, w, 0); vg.addColorStop(0, 'rgba(30,14,0,.5)'); vg.addColorStop(0.16, 'rgba(30,14,0,0)'); vg.addColorStop(0.84, 'rgba(30,14,0,0)'); vg.addColorStop(1, 'rgba(30,14,0,.5)'); c.fillStyle = vg; c.fillRect(0, 0, w, h);
        const vt = c.createLinearGradient(0, 0, 0, h); vt.addColorStop(0, 'rgba(20,8,0,.5)'); vt.addColorStop(0.12, 'rgba(20,8,0,0)'); vt.addColorStop(0.86, 'rgba(20,8,0,0)'); vt.addColorStop(1, 'rgba(20,8,0,.5)'); c.fillStyle = vt; c.fillRect(0, 0, w, h);
      }, { wrap: true });
      stripT.wrapS = THREE.ClampToEdgeWrapping; stripT.wrapT = THREE.RepeatWrapping;
      stripT.repeat.set(1, 1 / 6); stripT.offset.set(0, 5 / 6);
      CS.slotReelTex.push(stripT);
      CS.slotReelMats.push(new THREE.MeshBasicMaterial({ map: stripT, toneMapped: false }));
    }
    // shared cabinet bump + coin plate art
    const cabinetBump = makeTex(256, 256, (c, w, h) => drawSlotCabinet(c, w, h, 'bump', 0x000000, 0), { wrap: true, linear: true });
    const coinTex = makeTex(128, 64, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffe58a'); g.addColorStop(0.5, '#d8a22a'); g.addColorStop(1, '#8a5c10'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#6a3c06'; c.lineWidth = 5; c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#2a1004'; c.font = '900 34px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('25¢', w / 2, h / 2 + 2);
    });
    const coinPlateM = new THREE.MeshStandardMaterial({ map: coinTex, roughness: 0.32, metalness: 0.65, emissiveMap: coinTex, emissive: 0xffffff, emissiveIntensity: 0.18, envMapIntensity: 1.1 });
    const slotX = [-7.8, -6.25, -4.7], slotZ = -7.25;
    for (let i = 0; i < 3; i++) {
      const th = slotThemes[i], x = slotX[i], z = slotZ;
      const machine = { i: i, x: x, z: z, glow: th.glow, reels: [], lamps: [], leverG: null, reelPulse: [0, 0, 0] };
      const cabTex = makeTex(256, 256, (c, w, h) => drawSlotCabinet(c, w, h, 'color', th.body, th.glow), { wrap: true });
      const cabinetM = new THREE.MeshStandardMaterial({ map: cabTex, bumpMap: cabinetBump, bumpScale: 0.008, roughness: 0.34, metalness: 0.3, emissiveMap: cabTex, emissive: 0xffffff, emissiveIntensity: 0.12, envMapIntensity: 1.05 });
      // cabinet base + plinth + top housing
      rbox(1.06, 1.12, 0.72, 0.05, cabinetM, x, 0.60, z, { parent: g, cast: false });
      // illuminated art-deco front panel
      const frontT = makeTex(256, 256, (c, w, h) => drawSlotFront(c, w, h, th));
      const frontM = new THREE.MeshStandardMaterial({ map: frontT, roughness: 0.38, metalness: 0.28, emissiveMap: frontT, emissive: 0xffffff, emissiveIntensity: 0.22, envMapIntensity: 1.0 });
      const frontP = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 1.0), frontM);
      frontP.position.set(x, 0.6, z + 0.363); g.add(frontP);
      rbox(1.12, 0.1, 0.78, 0.03, goldM, x, 0.07, z, { parent: g, cast: false });
      rbox(1.02, 0.12, 0.76, 0.03, goldM, x, 1.18, z, { parent: g, cast: false });
      rbox(1.04, 0.86, 0.66, 0.05, cabinetM, x, 1.68, z - 0.01, { parent: g, cast: false });
      rbox(1.1, 0.14, 0.74, 0.04, goldM, x, 2.14, z, { parent: g, cast: false });
      // vertical chrome side trim
      for (const sx of [-1, 1]) bx(g, 0.035, 1.0, 0.04, chromeM, x + sx * 0.5, 0.66, z + 0.36);
      // coin plate
      const cp = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), coinPlateM); cp.position.set(x, 1.02, z + 0.37); g.add(cp);
      // marquee panel with glow text
      const mq = signTex(384, 160, (c, w, h) => {
        const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#240a48'); gr.addColorStop(1, '#0a0318'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
        const gcol = '#' + th.glow.toString(16).padStart(6, '0');
        for (let k = 0; k < 12; k++) { const a = Math.PI + k / 11 * Math.PI; c.strokeStyle = k % 2 ? 'rgba(255,207,74,.16)' : 'rgba(255,255,255,.07)'; c.lineWidth = k % 2 ? 4 : 2; c.beginPath(); c.moveTo(w / 2, h * 1.02); c.lineTo(w / 2 + Math.cos(a) * 280, h * 1.02 + Math.sin(a) * 280); c.stroke(); }
        c.strokeStyle = '#ffcf4a'; c.lineWidth = 8; c.strokeRect(5, 5, w - 10, h - 10);
        c.strokeStyle = gcol; c.lineWidth = 3; c.strokeRect(16, 16, w - 32, h - 32);
        c.fillStyle = '#ffd75e'; for (const [bx0, by0] of [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]]) { c.beginPath(); c.arc(bx0, by0, 4.5, 0, 7); c.fill(); }
        c.font = '900 62px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.shadowColor = gcol; c.shadowBlur = 22; c.fillStyle = '#ffe27a'; c.fillText(th.txt, w / 2, h / 2 + 2);
        c.shadowBlur = 0; c.fillStyle = '#fff6cf'; c.fillText(th.txt, w / 2, h / 2 + 2);
      });
      const mqp = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.34), new THREE.MeshBasicMaterial({ map: mq, toneMapped: false }));
      mqp.position.set(x, 2.0, z + 0.325); g.add(mqp);
      // three backlit reel strips in a recessed window (shared scrolling textures)
      bx(g, 0.88, 0.42, 0.06, cm(0x08040d, { roughness: 0.25, metalness: 0.4 }), x, 1.5, z + 0.325);
      for (let r = 0; r < 3; r++) {
        const reel = new THREE.Mesh(new THREE.PlaneGeometry(0.215, 0.40), CS.slotReelMats[r]);
        reel.position.set(x - 0.24 + r * 0.24, 1.5, z + 0.363); g.add(reel);
        CS.slotReels.push(reel);
        machine.reels.push(reel);
      }
      // brass reel dividers + glass over the reels
      for (const sx of [-1, 1]) bx(g, 0.014, 0.4, 0.012, goldM, x + sx * 0.12, 1.5, z + 0.37);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.36), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.08, depthWrite: false, toneMapped: false }));
      gl.position.set(x, 1.5, z + 0.399); g.add(gl);
      // button deck + coin tray
      rbox(0.86, 0.12, 0.18, 0.03, cm(0x120a12, { roughness: 0.4, metalness: 0.3 }), x, 1.19, z + 0.42, { parent: g, cast: false });
      for (let b = 0; b < 3; b++) sp(g, 0.035, cb([0xff4a4a, 0xffd75e, 0x5ce8ff][b]), x - 0.2 + b * 0.2, 1.2, z + 0.52, 1, 0.6, 1);
      rbox(0.7, 0.12, 0.3, 0.03, leatherM, x, 0.86, z + 0.48, { parent: g, cast: false });
      bx(g, 0.62, 0.04, 0.2, goldM, x, 0.8, z + 0.48);
      // side lever with red ball (pivots for the pull animation)
      const leverG = new THREE.Group(); leverG.position.set(x + 0.59, 1.12, z + 0.09); g.add(leverG);
      const lvShaft = cy(leverG, 0.03, 0.03, 0.62, chromeM, 0, 0.24, 0, 10);
      const lvBall = sp(leverG, 0.095, cb(0xff2a4a), 0.075, 0.57, 0);
      leverG.rotation.z = -0.24; machine.leverG = leverG; machine.leverBall = lvBall;
      // marquee bulbs row
      const lampGroup = new THREE.Group(); lampGroup.position.set(x, 2.24, z + 0.26); g.add(lampGroup);
      for (let b = -2; b <= 2; b++) { const lm = cb(b % 2 ? 0xffe27a : th.glow); const lmesh = sp(lampGroup, 0.045, lm, b * 0.2, 0, 0); CS.slotLamps.push(lmesh); machine.lamps.push(lmesh); }
      // invisible click proxy in front of the machine (used by the 3D station raycast)
      const proxy = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.45), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false, toneMapped: false }));
      proxy.position.set(x + 0.08, 1.38, z + 0.46); proxy.userData.casAction = 'slots'; proxy.userData.casIndex = i; g.add(proxy); CS.slotClick.push(proxy);
      // stool in front
      cy(g, 0.035, 0.045, 0.52, brassM, x, 0.28, z + 1.16, 10);
      cy(g, 0.24, 0.24, 0.05, goldM, x, 0.05, z + 1.16, 16);
      cy(g, 0.25, 0.22, 0.12, velvetM, x, 0.58, z + 1.16, 18);
      rbox(0.48, 0.07, 0.48, 0.1, velvetM, x, 0.65, z + 1.16, { parent: g, cast: false });
      decal(1.8, 1.6, x, z + 0.3, 0.62);
      CS.slotMachines.push(machine);
    }
    const slotsSign = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 0.78), new THREE.MeshBasicMaterial({ map: signTex(640, 112, (c, w, h) => { c.fillStyle = '#16061f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ff2fd0'; c.lineWidth = 5; c.strokeRect(4, 4, w - 8, h - 8); c.font = '900 64px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ff2fd0'; c.shadowBlur = 20; c.fillStyle = '#ff7be8'; c.fillText('SLOTS', w / 2, h / 2 + 4); }), toneMapped: false, transparent: true }));
    slotsSign.scale.set(0.86, 0.86, 1);
    slotsSign.position.set(-6.25, 2.46, -7.86); g.add(slotsSign);

    /* ---------- ROULETTE TABLE (center-left) ---------- */
    const rg = new THREE.Group(); rg.position.set(-2.4, 0, -1.2); g.add(rg);
    // turned pedestal with brass foot rail
    cy(rg, 0.55, 0.72, 0.14, woodDarkM, 0, 0.07, 0, 26);
    cy(rg, 0.42, 0.52, 0.14, woodM, 0, 0.2, 0, 26);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 0.6, 20), woodM); ped.position.y = 0.54; rg.add(ped);
    for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.055, 24, 1, true, i * Math.PI / 2, Math.PI / 2), woodM); c.scale.set(1.08, 1, 1.02); c.position.y = 0.42 + 0.02; rg.add(c); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.03, 8, 28), brassM); ring.rotation.x = Math.PI / 2; ring.position.y = 0.38; rg.add(ring);
    cy(rg, 0.98, 1.08, 0.14, woodM, 0, 0.82, 0, 32);
    cy(rg, 1.16, 1.18, 0.1, leatherM, 0, 0.9, 0, 36);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.17, 0.075, 12, 48), leatherM); rim.rotation.x = Math.PI / 2; rim.position.y = 0.96; rg.add(rim);
    const rimG = new THREE.Mesh(new THREE.TorusGeometry(1.21, 0.025, 8, 48), goldM); rimG.rotation.x = Math.PI / 2; rimG.position.y = 0.94; rg.add(rimG);
    // printed felt betting layout disc (fiber baize + gold deco rings, labels in the visible outer band)
    const roulFeltT = makeTex(512, 512, drawRouletteFelt);
    const felt = new THREE.Mesh(new THREE.CircleGeometry(1.13, 48), new THREE.MeshStandardMaterial({ map: roulFeltT, roughness: 0.92, metalness: 0, bumpMap: feltBump, bumpScale: 0.004, envMapIntensity: 0.35 }));
    felt.rotation.x = -Math.PI / 2; felt.position.y = 0.955; rg.add(felt);
    // chips around the rim (textured, shared cached materials)
    const chipCols = [0xd42a3a, 0x2a6ed4, 0xf0f0e8, 0x2a9d5a, 0x1a1a22];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.2; const x = Math.cos(a) * 0.98, z = Math.sin(a) * 0.98; for (let k = 0; k < 2 + (i % 3); k++) cy(rg, 0.048, 0.048, 0.018, chipMat(chipCols[(i + k) % chipCols.length]), x, 0.975 + k * 0.02, z, 14); }
    // wheel: polished lacquer bowl, numbered track + gold frets, turret with cross handles
    cy(rg, 0.72, 0.68, 0.09, lacquerM, 0, 0.99, 0, 36);
    const wheelTex = makeTex(512, 512, (c, w, h) => drawWheel(c, w, h, false), { wrap: true });
    const wheelBump = makeTex(512, 512, (c, w, h) => drawWheel(c, w, h, true), { wrap: true, linear: true });
    const wheelM = new THREE.MeshStandardMaterial({ map: wheelTex, bumpMap: wheelBump, bumpScale: 0.01, roughness: 0.34, metalness: 0.24, emissive: 0x1a1206, emissiveIntensity: 0.35, envMapIntensity: 0.9 });
    // wheel = group (side ring + flat numbered top disc so the 3D ball lands on the exact pocket)
    const wheel = new THREE.Group(); wheel.position.y = 1.055; rg.add(wheel);
    const wheelSide = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 48, 1, true), lacquerM); wheel.add(wheelSide);
    const wheelDisc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 48), wheelM);
    wheelDisc.rotation.x = -Math.PI / 2; wheelDisc.position.y = 0.041; wheel.add(wheelDisc);
    CS.wheel = wheel; CS.wheelDisc = wheelDisc; CS.rouGroup = rg; CS.wheelSpeed = 0;
    // golden turret + cross handles
    cy(rg, 0.1, 0.22, 0.16, goldM, 0, 1.16, 0, 20);
    sp(rg, 0.055, goldM, 0, 1.26, 0);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const h = cy(rg, 0.018, 0.018, 0.42, brassM, Math.cos(a) * 0.2, 1.22, Math.sin(a) * 0.2, 8); h.rotation.z = Math.PI / 2; h.rotation.y = -a; sp(rg, 0.038, goldM, Math.cos(a) * 0.41, 1.22, Math.sin(a) * 0.41); }
    const rball = sp(rg, 0.05, cb(0xffffff), 0.5, 1.125, 0); CS.rball = rball;
    // overhead ROULETTE sign (with gold frame)
    const rouSignT = signTex(640, 140, (c, w, h) => { c.fillStyle = '#140620'; c.fillRect(0, 0, w, h); c.strokeStyle = '#20d26a'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8); c.font = '900 74px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#20d26a'; c.shadowBlur = 22; c.fillStyle = '#8dffbe'; c.fillText('ROULETTE', w / 2, h / 2 + 4); });
    CS.rouSign = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.68), new THREE.MeshBasicMaterial({ map: rouSignT, toneMapped: false, transparent: true }));
    CS.rouSign.scale.set(0.9, 0.9, 1);
    CS.rouSign.position.set(-2.4, 2.43, -3.25); g.add(CS.rouSign);
    bx(g, 2.8, 0.055, 0.08, goldM, -2.4, 2.75, -3.27); bx(g, 2.8, 0.055, 0.08, goldM, -2.4, 2.11, -3.27);
    bx(g, 0.055, 0.7, 0.08, goldM, -3.78, 2.43, -3.27); bx(g, 0.055, 0.7, 0.08, goldM, -1.02, 2.43, -3.27);
    for (const sx of [-1, 1]) cy(g, 0.015, 0.015, 1.95, brassM, -2.4 + sx * 1.3, 3.74, -3.27, 6);
    decal(3.1, 3.1, -2.4, -1.2, 0.55);

    /* ---------- BLACKJACK TABLE (center-right): proper D-shaped semicircle, curved edge toward the player ---------- */
    const bg = new THREE.Group(); bg.position.set(3.2, 0, -1.2); g.add(bg); CS.bjTable = bg;
    const bjRot = -Math.PI / 2; // half-cylinders bulge toward +z (south / player side), flat diameter faces the dealer
    const bBase = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.32, 0.14, 36, 1, false, 0, Math.PI), woodDarkM); bBase.rotation.y = bjRot; bBase.position.y = 0.07; bg.add(bBase);
    const bCol = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.74, 0.58, 28, 1, false, 0, Math.PI), woodM); bCol.rotation.y = bjRot; bCol.position.y = 0.43; bg.add(bCol);
    const bSkirt = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.28, 0.2, 40, 1, false, 0, Math.PI), woodM); bSkirt.rotation.y = bjRot; bSkirt.position.y = 0.81; bg.add(bSkirt);
    // dealer-side flat fascia closes the open diameter of the half table
    rbox(2.46, 0.92, 0.16, 0.04, woodDarkM, 0, 0.5, -0.04, { parent: bg, cast: false });
    bx(bg, 2.52, 0.14, 0.2, woodM, 0, 0.98, -0.04);
    bx(bg, 2.52, 0.05, 0.22, goldM, 0, 1.06, -0.04);
    const bRimPad = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.08, 12, 48, Math.PI), leatherM); bRimPad.rotation.x = Math.PI / 2; bRimPad.position.y = 0.97; bg.add(bRimPad);
    const bRimG = new THREE.Mesh(new THREE.TorusGeometry(1.27, 0.026, 8, 48, Math.PI), goldM); bRimG.rotation.x = Math.PI / 2; bRimG.position.y = 0.95; bg.add(bRimG);
    const bfelt = new THREE.Mesh(new THREE.CylinderGeometry(1.19, 1.19, 0.09, 56, 1, false, 0, Math.PI), feltM); bfelt.rotation.y = bjRot; bfelt.position.y = 0.93; bg.add(bfelt);
    // printed felt layout (transparent overlay; canvas top points away from the player)
    const bjLayout = makeTex(512, 256, drawBlackjackLayout);
    const bjPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.8), new THREE.MeshBasicMaterial({ map: bjLayout, transparent: true, toneMapped: false, depthWrite: false }));
    bjPlane.rotation.x = -Math.PI / 2; bjPlane.position.set(0, 0.982, 0.48); bg.add(bjPlane);
    // decorative chip stacks along the rail, card shoe + discard tray
    const chipPos = [[-0.92, 0.34, 0xd42a3a], [-0.84, 0.42, 0x2a6ed4], [-0.76, 0.34, 0xf0f0e8], [0.92, 0.36, 0x2a9d5a], [0.84, 0.44, 0x1a1a22]];
    for (const [cxp, czp, col] of chipPos) for (let k = 0; k < 3 + (cxp > 0 ? 2 : 0); k++) cy(bg, 0.05, 0.05, 0.02, chipMat(col), cxp, 0.99 + k * 0.02, czp, 14);
    rbox(0.26, 0.12, 0.36, 0.04, leatherM, 0.9, 0.99, 0.15, { parent: bg, cast: false, ry: -0.25 });
    rbox(0.22, 0.02, 0.3, 0.01, cm(0xd8d0bc, { roughness: 0.7 }), 0.9, 1.06, 0.15, { parent: bg, cast: false, ry: -0.25 });
    // overhead BLACKJACK sign
    const bjSignT = signTex(640, 140, (c, w, h) => { c.fillStyle = '#140620'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffcf4a'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8); c.font = '900 72px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ffcf4a'; c.shadowBlur = 22; c.fillStyle = '#ffe27a'; c.fillText('BLACKJACK', w / 2, h / 2 + 4); });
    CS.bjSign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.68), new THREE.MeshBasicMaterial({ map: bjSignT, toneMapped: false, transparent: true }));
    CS.bjSign.scale.set(0.9, 0.9, 1);
    CS.bjSign.position.set(3.2, 2.43, -3.25); g.add(CS.bjSign);
    bx(g, 3.05, 0.055, 0.08, goldM, 3.2, 2.75, -3.27); bx(g, 3.05, 0.055, 0.08, goldM, 3.2, 2.11, -3.27);
    bx(g, 0.055, 0.7, 0.08, goldM, 1.66, 2.43, -3.27); bx(g, 0.055, 0.7, 0.08, goldM, 4.74, 2.43, -3.27);
    for (const sx of [-1, 1]) cy(g, 0.015, 0.015, 1.95, brassM, 3.2 + sx * 1.45, 3.74, -3.27, 6);
    decal(3.3, 2.4, 3.2, -0.8, 0.55);

    /* ---------- PLINKO BOARD (east wall, centred in the bay between the two fluted columns) ---------- */
    const pg = new THREE.Group(); pg.position.set(10.66, 0, -2.7); pg.rotation.y = -Math.PI / 2; g.add(pg); CS.plinkoG = pg;
    rbox(3.3, 3.95, 0.16, 0.05, woodDarkM, 0, 2.32, 0, { parent: pg, cast: false });
    const plinkoT = makeTex(512, 600, drawPlinkoBoard);
    const pbg = new THREE.Mesh(new THREE.PlaneGeometry(2.86, 3.42), new THREE.MeshStandardMaterial({ map: plinkoT, emissiveMap: plinkoT, emissive: 0xffffff, emissiveIntensity: 0.72, color: 0x9999aa, roughness: 0.45, metalness: 0.08, envMapIntensity: 0.6 }));
    pbg.position.set(0, 2.36, 0.09); pg.add(pbg);
    // neon border frame
    const pn1 = cb(0x2fe6ff), pn2 = cb(0xff2fd0);
    bx(pg, 2.92, 0.045, 0.05, pn1, 0, 4.13, 0.12); bx(pg, 2.92, 0.045, 0.05, pn2, 0, 0.56, 0.12);
    bx(pg, 0.045, 3.6, 0.05, pn2, -1.46, 2.36, 0.12); bx(pg, 0.045, 3.6, 0.05, pn1, 1.46, 2.36, 0.12);
    CS.neons.push({ m: pn1, base: new THREE.Color(0x2fe6ff), ph: 1.1 }, { m: pn2, base: new THREE.Color(0xff2fd0), ph: 2.3 });
    // 12 rows of glowing pegs + 13 coloured buckets (matching the game's payout colours)
    const pegM = cm(0x8fe8ff, { metalness: 0.5, roughness: 0.2, emissive: 0x1e9fbf, emissiveIntensity: 0.8 });
    for (let r = 0; r < 12; r++) for (let j = 0; j <= r; j++) { const px = ((j - r / 2) / 11) * 2.3, py = 3.62 - r * 0.235; sp(pg, 0.042, pegM, px, py, 0.16, 1, 1, 0.8); }
    const PL_COLS = [0xff2fd0, 0xff6b6b, 0xffc93a, 0xffc93a, 0x8a5cff, 0x2fe6ff, 0x7dffb0, 0x2fe6ff, 0x8a5cff, 0xffc93a, 0xffc93a, 0xff6b6b, 0xff2fd0];
    const PL_M = [13, 3, 1.3, 0.7, 0.4, 0.2, 0.2, 0.2, 0.4, 0.7, 1.3, 3, 13];
    CS.plinkoBuckets = [];
    for (let k = 0; k < 13; k++) {
      const px = -1.2 + k * 0.2;
      const bmat = cm(PL_COLS[k], { roughness: 0.35, metalness: 0.15, emissive: PL_COLS[k], emissiveIntensity: 0.42 });
      const bm = rbox(0.18, 0.26, 0.22, 0.04, bmat, px, 0.84, 0.16, { parent: pg, cast: false });
      const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.09), new THREE.MeshBasicMaterial({ map: signTex(96, 54, (c, w, h) => { c.fillStyle = 'rgba(8,4,18,.75)'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 26px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(PL_M[k] + 'x', w / 2, h / 2 + 2); }), toneMapped: false, transparent: true }));
      lbl.position.set(px, 0.85, 0.278); pg.add(lbl);
      // glowing floor line under each bucket
      bx(pg, 0.175, 0.025, 0.03, cb(PL_COLS[k]), px, 0.68, 0.24);
      CS.plinkoBuckets.push({ mesh: bm, mat: bmat, baseScale: 1, k: k });
    }
    // dark catch shelf under the buckets
    bx(pg, 2.95, 0.10, 0.32, woodDarkM, 0, 0.6, 0.06);
    bx(pg, 2.8, 0.03, 0.04, goldM, 0, 0.655, 0.24);
    // glass front sheen
    const pglass = new THREE.Mesh(new THREE.PlaneGeometry(2.86, 3.35), new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.045, depthWrite: false, toneMapped: false }));
    pglass.position.set(0, 2.36, 0.30); pg.add(pglass); CS.plinkoGlass = pglass;
    bx(pg, 3.44, 0.14, 0.24, goldM, 0, 4.34, 0.02); bx(pg, 3.44, 0.14, 0.24, goldM, 0, 0.36, 0.02);
    bx(pg, 0.12, 4.1, 0.2, goldM, -1.66, 2.35, 0.02); bx(pg, 0.12, 4.1, 0.2, goldM, 1.66, 2.35, 0.02);
    decal(3.0, 3.2, 9.8, -2.7, 0.5);

    /* ---------- JAZZY'S EMPORIUM SHOP (south side) ---------- */
    const sg = new THREE.Group(); sg.position.set(0, 0, 5.4); g.add(sg); CS.shopG = sg;
    // fluted counter with veined marble top and velvet front
    rbox(4.6, 1.04, 0.98, 0.05, woodM, 0, 0.52, -0.75, { parent: sg, cast: false });
    rbox(4.7, 0.11, 1.12, 0.04, marbleM, 0, 1.1, -0.75, { parent: sg, cast: false });
    rbox(4.62, 0.08, 1.04, 0.02, goldM, 0, 1.04, -0.75, { parent: sg, cast: false });
    // front panels + velvet insets facing the player (-z? shop front faces north = -z toward player; counter at z=-0.75, player at z<0)
    rbox(4.3, 0.72, 0.06, 0.03, velvetDkM, 0, 0.56, -1.27, { parent: sg, cast: false });
    for (let i = -2; i <= 2; i++) rbox(0.06, 0.86, 0.08, 0.02, goldM, i * 0.86, 0.55, -1.28, { parent: sg, cast: false });
    rbox(4.42, 0.06, 0.09, 0.02, goldM, 0, 0.93, -1.28, { parent: sg, cast: false });
    rbox(4.42, 0.06, 0.09, 0.02, goldM, 0, 0.19, -1.28, { parent: sg, cast: false });
    // glass display case on the counter (left)
    const caseGlassM = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.1 });
    rbox(1.25, 0.44, 0.62, 0.02, caseGlassM, -1.45, 1.37, -0.75, { parent: sg, cast: false });
    for (const cx0 of [-2.075, -0.825]) for (const cz0 of [-1.06, -0.44]) cy(sg, 0.016, 0.016, 0.44, goldM, cx0, 1.37, cz0, 8);
    for (const cz0 of [-1.06, -0.44]) bx(sg, 1.28, 0.035, 0.035, goldM, -1.45, 1.595, cz0);
    for (const cx0 of [-2.075, -0.825]) bx(sg, 0.035, 0.035, 0.64, goldM, cx0, 1.595, -0.75);
    // display items: tiny top hat, shades, chain, potion
    const hatM = cm(0x7a7078, { map: leatherTex, bumpMap: leatherBump, bumpScale: 0.004, roughnessMap: leatherRough, roughness: 0.7, metalness: 0.04, envMapIntensity: 0.85 });
    cy(sg, 0.09, 0.1, 0.07, hatM, -1.82, 1.25, -0.78, 14);
    cy(sg, 0.075, 0.07, 0.13, hatM, -1.82, 1.35, -0.78, 14);
    cy(sg, 0.078, 0.078, 0.02, cm(0xd42a3a, { roughness: 0.5 }), -1.82, 1.30, -0.78, 14);
    rbox(0.18, 0.03, 0.02, 0.01, cm(0x0a0a0e, { metalness: 0.7, roughness: 0.15 }), -1.42, 1.27, -0.66, { parent: sg, cast: false });
    for (const sx of [-1, 1]) rbox(0.075, 0.055, 0.025, 0.01, cm(0x0a0a0e, { metalness: 0.7, roughness: 0.15 }), -1.42 + sx * 0.05, 1.25, -0.66, { parent: sg, cast: false });
    const chT = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.026, 8, 20), goldM); chT.rotation.x = Math.PI / 2; chT.position.set(-1.05, 1.26, -0.78); sg.add(chT);
    sp(sg, 0.035, goldM, -1.05, 1.19, -0.78);
    const potM = cm(0x8a5cff, { roughness: 0.2, metalness: 0.1, emissive: 0x5a2aff, emissiveIntensity: 0.8 });
    cy(sg, 0.055, 0.075, 0.16, potM, -1.45, 1.32, -0.9, 14); sp(sg, 0.05, potM, -1.45, 1.42, -0.9);
    // brass cash register (right)
    rbox(0.55, 0.26, 0.45, 0.04, brassM, 1.55, 1.3, -0.78, { parent: sg, cast: false });
    rbox(0.5, 0.16, 0.22, 0.04, brassM, 1.55, 1.51, -0.9, { parent: sg, cast: false, rx: -0.25 });
    for (let r = 0; r < 2; r++) for (let cc = 0; cc < 4; cc++) sp(sg, 0.025, cb(0xfff0c0), 1.38 + cc * 0.11, 1.27 + r * 0.06, -0.55);
    // price cards + small goods on the counter top
    const priceLabels = ['$700', '$1500', '$4000', '$8000'];
    const goods = [[-0.45, 0xd42a3a], [0.05, 0xffc93a], [0.55, 0x2fe6ff], [1.0, 0xff2fd0]];
    for (let gi = 0; gi < goods.length; gi++) {
      const gx = goods[gi][0], col = goods[gi][1];
      rbox(0.28, 0.035, 0.2, 0.01, cm(0xefe6cf, { roughness: 0.75 }), gx, 1.175, -0.64, { parent: sg, cast: false });
      sp(sg, 0.058, cm(col, { roughness: 0.35, metalness: 0.2, emissive: col, emissiveIntensity: 0.15 }), gx, 1.25, -0.64, 1, 0.9, 1);
      const pT = makeTex(128, 80, (c, w, h) => {
        c.fillStyle = '#f4ecd4'; c.fillRect(0, 0, w, h);
        const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(160,130,90,.2)'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#8a1a2a'; c.lineWidth = 4; c.strokeRect(4, 4, w - 8, h - 8);
        c.fillStyle = '#3a0c14'; c.font = '900 40px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(priceLabels[gi], w / 2, h / 2 + 3);
      });
      const pCard = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.105), new THREE.MeshBasicMaterial({ map: pT, toneMapped: false }));
      pCard.position.set(gx, 1.215, -1.0); pCard.rotation.y = Math.PI; sg.add(pCard);
    }
    // neon shop sign on the south wall (faces north into the room: rotation.y = PI)
    const shopSignT = signTex(1024, 200, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#26083f'); gr.addColorStop(1, '#0d0318'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#ffcf4a'; c.lineWidth = 9; c.strokeRect(8, 8, w - 16, h - 16);
      for (let i = 0; i < 20; i++) { const bx0 = 38 + i * (w - 76) / 19; c.beginPath(); c.arc(bx0, 22, 5, 0, 7); c.fillStyle = i % 2 ? '#fff3b0' : '#ffd75e'; c.shadowColor = '#ffcf4a'; c.shadowBlur = 10; c.fill(); }
      c.shadowBlur = 0; c.font = '900 74px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ff2fd0'; c.shadowBlur = 24; c.fillStyle = '#ffe27a'; c.fillText("JAZZY'S EMPORIUM", w / 2, h / 2 + 8);
    });
    const shopSign = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 0.98), new THREE.MeshBasicMaterial({ map: shopSignT, toneMapped: false, transparent: true }));
    shopSign.position.set(0, 3.28, 2.3); shopSign.rotation.y = Math.PI; sg.add(shopSign);
    bx(sg, 5.2, 0.08, 0.1, goldM, 0, 3.8, 2.33); bx(sg, 5.2, 0.08, 0.1, goldM, 0, 2.76, 2.33);
    bx(sg, 0.08, 1.06, 0.1, goldM, -2.56, 3.28, 2.33); bx(sg, 0.08, 1.06, 0.1, goldM, 2.56, 3.28, 2.33);
    // wooden riser for the shopkeeper dog + velvet top: moved right up to the back edge of the counter
    rbox(1.15, 0.56, 0.68, 0.04, woodM, 0, 0.28, 0.18, { parent: sg, cast: false });
    rbox(1.2, 0.07, 0.74, 0.03, goldM, 0, 0.59, 0.18, { parent: sg, cast: false });
    rbox(1.08, 0.05, 0.62, 0.03, velvetM, 0, 0.635, 0.18, { parent: sg, cast: false });
    CS.npc = buildNpcJazzy(); CS.npc.position.set(0, 0.655, 0.18); sg.add(CS.npc);
    // velvet backdrop curtain closer behind the shopkeeper (compact, no longer hiding her behind a wall of cloth)
    rbox(4.4, 2.55, 0.08, 0.03, velvetDkM, 0, 1.38, 1.18, { parent: sg, cast: false });
    for (let i = -3; i <= 3; i++) rbox(0.16, 2.45, 0.11, 0.05, i % 2 ? curtainAM : curtainBM, i * 0.62, 1.38, 1.12, { parent: sg, cast: false });
    bx(sg, 4.5, 0.06, 0.14, goldM, 0, 2.66, 1.14);
    decal(4.4, 2.0, 0, 4.9, 0.5);

    /* ---------- EXIT DOOR (south wall, animated double doors, faces north) ---------- */
    const exG = new THREE.Group(); g.add(exG); CS.exitDoorG = exG;
    // dark doorway recess behind the leaves
    bx(exG, 1.44, 2.5, 0.08, cm(0x05030a, { roughness: 0.95, metalness: 0 }), 0, 1.25, 7.93);
    const exGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.35), new THREE.MeshBasicMaterial({ color: 0x8a5cff, transparent: true, opacity: 0.16, toneMapped: false }));
    exGlow.position.set(0, 1.22, 7.885); exGlow.rotation.y = Math.PI; exG.add(exGlow);
    // mahogany + gold door frame
    rbox(0.16, 2.76, 0.26, 0.04, woodDarkM, -0.78, 1.38, 7.82, { parent: exG, cast: false });
    rbox(0.16, 2.76, 0.26, 0.04, woodDarkM, 0.78, 1.38, 7.82, { parent: exG, cast: false });
    rbox(1.72, 0.16, 0.26, 0.04, woodDarkM, 0, 2.69, 7.82, { parent: exG, cast: false });
    rbox(1.84, 0.06, 0.3, 0.02, goldM, 0, 2.78, 7.82, { parent: exG, cast: false });
    rbox(1.52, 0.05, 0.2, 0.02, goldM, 0, 0.06, 7.82, { parent: exG, cast: false });
    // hinged double leaves (swing inward toward the room when open)
    const mkLeaf = (sx) => {
      const pv = new THREE.Group(); pv.position.set(sx * 0.68, 0, 7.80); exG.add(pv);
      rbox(0.64, 2.42, 0.075, 0.02, lacquerDkM, sx * -0.32, 1.25, 0, { parent: pv, cast: false });
      rbox(0.46, 0.92, 0.045, 0.01, goldM, sx * -0.32, 1.82, -0.045, { parent: pv, cast: false });
      rbox(0.46, 0.78, 0.045, 0.01, goldM, sx * -0.32, 0.68, -0.045, { parent: pv, cast: false });
      rbox(0.56, 0.055, 0.1, 0.015, goldM, sx * -0.32, 2.39, 0, { parent: pv, cast: false });
      rbox(0.56, 0.055, 0.1, 0.015, goldM, sx * -0.32, 0.12, 0, { parent: pv, cast: false });
      sp(pv, 0.045, goldM, sx * -0.54, 1.16, -0.08);
      cy(pv, 0.018, 0.018, 0.12, brassM, sx * -0.54, 1.16, -0.06, 10).rotation.x = Math.PI / 2;
      return pv;
    };
    const exL = mkLeaf(-1), exR = mkLeaf(1);
    CS.exitDoor = { open: false, k: 0, vel: 0, pL: exL, pR: exR, collider: null, cx: CX, cz: CZ + 7.82 };
    const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), new THREE.MeshBasicMaterial({ map: signTex(384, 96, (c, w, h) => { c.fillStyle = '#031a0c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#20ff7a'; c.lineWidth = 5; c.strokeRect(4, 4, w - 8, h - 8); c.font = '900 64px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#20ff7a'; c.shadowBlur = 18; c.fillStyle = '#8dffbe'; c.fillText('EXIT', w / 2, h / 2 + 4); }), toneMapped: false, transparent: true }));
    exitSign.position.set(0, 3.16, 7.84); exitSign.rotation.y = Math.PI; exG.add(exitSign);

    /* ---------- decorative velvet rope stanchions flanking the exit door (clear walkway) ---------- */
    for (const sx of [-1, 1]) {
      const bx0 = sx * 1.45, bz0 = 7.15;
      cy(g, 0.16, 0.2, 0.07, goldM, bx0, 0.04, bz0, 16);
      cy(g, 0.035, 0.045, 1.02, brassM, bx0, 0.56, bz0, 12);
      sp(g, 0.085, goldM, bx0, 1.1, bz0);
    }
    // short ropes running from the posts to the side walls (doorway stays unobstructed)
    for (const sx of [-1, 1]) {
      const pts = [new THREE.Vector3(sx * 1.45, 0.98, 7.15), new THREE.Vector3(sx * 2.2, 0.78, 7.15), new THREE.Vector3(sx * 3.0, 0.82, 7.2), new THREE.Vector3(sx * 3.6, 0.98, 7.35)];
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.028, 6, false), velvetM, 0, 0, 0, { parent: g, cast: false });
    }

    /* ---------- framed art-deco posters on the side walls ---------- */
    const postT = [
      makeTex(256, 384, (c, w, h) => drawPoster(c, w, h, 0)),
      makeTex(256, 384, (c, w, h) => drawPoster(c, w, h, 1))
    ];
    const postM = postT.map(t => new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.3, color: 0xd8d0e0, roughness: 0.5, metalness: 0.05, envMapIntensity: 0.65 }));
    for (const sx of [-1, 1]) {
      for (let pi = 0; pi < 2; pi++) {
        const pz = pi === 0 ? -4.3 : 4.3, fx = sx * 10.96;
        const pm = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.72), postM[pi]);
        pm.position.set(sx * 10.975, 2.95, pz); pm.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(pm);
        bx(g, 0.055, 0.075, 1.34, goldM, fx, 2.95 + 0.87, pz); bx(g, 0.055, 0.075, 1.34, goldM, fx, 2.95 - 0.87, pz);
        bx(g, 0.055, 1.74, 0.075, goldM, fx, 2.95, pz + 0.63); bx(g, 0.055, 1.74, 0.075, goldM, fx, 2.95, pz - 0.63);
      }
    }
  }

  /* ---------------- living-room entry door: reuse the normal cream pantry door (built in part_02b) ---------------- */
  CS.entryDoor = W.__livingPantryDoor || null;
  if (CS.entryDoor) {
    CS.entryDoor.zc = 4.965;
    CS.entryDoor.px = PX;
    CS.entryDoor.pz = PZ;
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
    if (!casUnlocked()) { try { if (typeof showToast === 'function') showToast('THE PANTRY DOOR IS LOCKED', false); if (typeof sfx === 'function') sfx('err', 0.4); } catch (e) { } return; }
    if (!CS.user && !(opt && opt.guest)) { openAccountModal('Create an account or sign in to enter the Lucky Room.'); return; }
    casBuildRoom();
    casSaveEnv();
    // exiting always returns to the living room just outside the open pantry doorway (aligned with its centre)
    CS.saved = { x: PX + 0.52, z: PZ, y: 0, yaw: -Math.PI / 2, pitch: 0 };
    // NOTE: the pantry door is NOT reset here: it stays open so the player literally walked through its doorway
    CS.inCasino = true;
    worldRoot.visible = false; CS.stage.visible = true; if (CS.mineStage) CS.mineStage.visible = false;
    casSetEnv(0x07030f, 0x0c0518, 0.0155, 140);
    if (CS.exitDoor) { CS.exitDoor.open = false; CS.exitDoor.k = 0; CS.exitDoor.vel = 0; if (CS.exitDoor.pL) { CS.exitDoor.pL.rotation.y = 0; CS.exitDoor.pR.rotation.y = 0; } }
    const exitCol = { x1: CX - 0.70, x2: CX + 0.70, z1: CZ + 7.66, z2: CZ + 8.12, top: 6, off: false };
    casAddCols([
      { x1: CX - 12, x2: CX - 10.65, z1: CZ - 9, z2: CZ + 9, top: 6, off: 0 }, { x1: CX + 10.65, x2: CX + 12, z1: CZ - 9, z2: CZ + 9, top: 6, off: 0 },
      { x1: CX - 12, x2: CX + 12, z1: CZ - 9, z2: CZ - 7.65, top: 6, off: 0 },
      { x1: CX - 12, x2: CX - 0.72, z1: CZ + 7.65, z2: CZ + 9, top: 6, off: 0 },
      { x1: CX + 0.72, x2: CX + 12, z1: CZ + 7.65, z2: CZ + 9, top: 6, off: 0 },
      exitCol,
      { x1: CX - 2.35, x2: CX + 2.35, z1: CZ + 4.1, z2: CZ + 5.25, top: 1.15, off: 0 },
      { x1: CX - 0.62, x2: CX + 0.62, z1: CZ + 5.22, z2: CZ + 5.94, top: 0.9, off: 0 },
      { x1: CX - 3.55, x2: CX - 1.25, z1: CZ - 2.35, z2: CZ - 0.05, top: 1.0, off: 0 },
      { x1: CX + 2.0, x2: CX + 4.4, z1: CZ - 1.28, z2: CZ + 0.06, top: 1.0, off: 0 },
      { x1: CX - 8.38, x2: CX - 7.22, z1: CZ - 7.66, z2: CZ - 6.84, top: 2.2, off: 0 },
      { x1: CX - 6.83, x2: CX - 5.67, z1: CZ - 7.66, z2: CZ - 6.84, top: 2.2, off: 0 },
      { x1: CX - 5.28, x2: CX - 4.12, z1: CZ - 7.66, z2: CZ - 6.84, top: 2.2, off: 0 },
      { x1: CX + 10.2, x2: CX + 11, z1: CZ - 4.45, z2: CZ - 0.95, top: 4.4, off: 0 }
    ]);
    if (CS.exitDoor) CS.exitDoor.collider = exitCol;
    // appear just inside the casino's own entrance doorway, aligned with the door axis and facing into the room.
    // A walk crossing maps the pantry-doorway offsets into the casino entrance in the same frame (no fade/teleport):
    // penetration west of PX becomes penetration north of the casino door line (CZ+7.82), lateral dz becomes x offset.
    try { casSweepStationTargets(); } catch (e) { }
    const fromWalk = !!(opt && opt.fromWalk);
    const speed = Math.min(3.4, Math.max(0.9, +(opt && opt.speed) || 1.8));
    let nvx = 0, nvz = fromWalk ? -speed : 0;
    if (fromWalk && opt.walk) {
      const w = opt.walk;
      player.x = CX + Math.max(-0.45, Math.min(0.45, +w.dz || 0));
      player.z = Math.max(CZ + 6.90, Math.min(CZ + 7.55, CZ + 7.82 + (+w.dx || 0)));
      player.yaw = 0; if (opt.pitch != null) player.pitch = opt.pitch;
      nvx = -(+w.vz || 0); nvz = +w.vx || 0;   // rotate house velocity into casino axes (westward -> northward)
      if (!nvx && !nvz) nvz = -1.2;
    } else {
      player.x = CX; player.z = CZ + 6.98; player.yaw = 0; player.pitch = -0.04;
    }
    player.y = 0;
    if (player.vx != null) { player.vx = nvx; player.vz = nvz; }
    try { if (typeof yVis !== 'undefined') yVis = 0; } catch (e) { }
    try { sfx('door', 0.75); } catch (e) { }
    try { CS.casHud(); } catch (e) { }
    try { if (typeof CS.casAmbStart === 'function') CS.casAmbStart(); } catch (e) { }
  }
  function casExitCasino(opt) {
    if (!CS.inCasino) return;
    if (CS.stationMode && typeof CS.stopStation === 'function') { try { CS.stopStation(true); } catch (e) { } }
    if (CS.modal) { try { CS.casCloseModal(); } catch (e) { } }
    CS.inCasino = false;
    CS.stage.visible = false;
    if (CS.exitDoor) { CS.exitDoor.open = false; CS.exitDoor.k = 0; CS.exitDoor.vel = 0; if (CS.exitDoor.pL) { CS.exitDoor.pL.rotation.y = 0; CS.exitDoor.pR.rotation.y = 0; } if (CS.exitDoor.collider) CS.exitDoor.collider = null; }
    casRemoveCols(); casRestoreEnv();
    // keep the pantry door open (it's the actual way back into the house) and land aligned just inside the living room.
    // A walk crossing maps the casino exit-doorway offsets back into the house doorway in the same frame (no fade):
    // penetration south of CZ+7.82 becomes east of PX, lateral dx becomes z offset.
    const fromWalk = !!(opt && opt.fromWalk);
    const speed = Math.min(3.4, Math.max(0.9, +(opt && opt.speed) || 1.8));
    let nvx = fromWalk ? speed : 0, nvz = 0;
    if (fromWalk && opt.walk) {
      const w = opt.walk;
      player.x = Math.max(PX + 0.30, Math.min(PX + 0.65, PX + 0.52 + (+w.dz || 0)));
      player.z = PZ + Math.max(-0.45, Math.min(0.45, +w.dx || 0));
      player.yaw = -Math.PI / 2; if (opt.pitch != null) player.pitch = opt.pitch;
      nvx = +w.vz || 0; nvz = -(+w.vx || 0);   // rotate casino velocity into house axes (southward -> eastward)
      if (!nvx && !nvz) nvx = 1.2;
    } else {
      player.x = PX + 0.52; player.z = PZ; player.yaw = -Math.PI / 2; player.pitch = 0;
    }
    player.y = 0;
    if (player.vx != null) { player.vx = nvx; player.vz = nvz; }
    try { if (typeof yVis !== 'undefined') yVis = 0; } catch (e) { }
    try { if (typeof CS.casAmbStop === 'function') CS.casAmbStop(); } catch (e) { }
    try { sfx('door', 0.75); } catch (e) { }
  }

  /* ---------------- entry / exit door helpers (aim-gated; no interaction at all in antivirus mode) ---------------- */
  function casNearPantry() {
    if (casAntivirus()) return false;
    if (CS.inCasino || CS.inMine || !playing) return false;
    if (player.y > 0.8) return false;
    if (Math.hypot(player.x - PX, player.z - PZ) > 1.55) return false;
    return lookingAt(PX, 1.18, PZ, 0.68);
  }
  function casToggleEntryDoor() {
    if (casAntivirus()) return false;
    const d = CS.entryDoor; if (!d) return false;
    if (!casUnlocked()) return false;
    d.open = !d.open;
    try { sfx('door', 0.85); } catch (e) { }
    return true;
  }
  function casNearExitDoor() {
    if (casAntivirus()) return false;
    if (!CS.inCasino || CS.inMine || !playing) return false;
    const d = CS.exitDoor; if (!d) return false;
    if (player.y > 0.8) return false;
    if (Math.abs(player.x - CX) > 1.35 || player.z < CZ + 6.15 || player.z > CZ + 8.15) return false;
    return lookingAt(CX, 1.25, CZ + 7.82, 0.62);
  }
  function casToggleExitDoor() {
    if (casAntivirus()) return false;
    const d = CS.exitDoor; if (!d) return false;
    d.open = !d.open;
    try { sfx('door', 0.85); } catch (e) { }
    return true;
  }
  function openAccountModal(msg) {
    try { if (typeof CS.casOpenAccount === 'function') { CS.casOpenAccount(msg); return; } } catch (e) { }
    try { if (W.__casino && typeof W.__casino.api.openAccount === 'function') W.__casino.api.openAccount(msg); } catch (e) { }
  }
  function casTryEnter() {
    if (!CS.user) { openAccountModal('Create an account or sign in to enter the Lucky Room.'); }
    else enterCasino();
  }

  /* ---------------- use / inWorld wrappers ---------------- */
  const origUse = doUse;
  doUse = function () {
    try { if (W.__interact && typeof W.__interact.refresh === 'function') W.__interact.refresh(); } catch (e) { }
    if (CS.modal) return true;
    if (CS.stationMode) {
      if (typeof CS.requestExitStation === 'function') CS.requestExitStation();
      else if (typeof CS.stopStation === 'function') CS.stopStation(true);
      return true;
    }
    if (CS.inMine) { if (typeof CS.casDig === 'function') CS.casDig(); return true; }
    const fid = (W.__interact && typeof W.__interact.id === 'function') ? W.__interact.id() : '';
    if (CS.inCasino) {
      if (fid === 'casino_exit' && !casAntivirus() && casNearExitDoor()) { casToggleExitDoor(); return true; }
      if (fid && fid.indexOf('casino_station_') === 0) {
        const sid = fid.slice('casino_station_'.length);
        const st = CS.stations.find(s => s.id === sid);
        if (st && casNearestStation() === st) { try { CS.casSfx('chip', 0.7); } catch (e) { } st.fn(); return true; }
      }
      return true;
    }
    if (fid === 'casino_pantry' && !casAntivirus() && casNearPantry()) {
      if (!casUnlocked()) {
        try { if (typeof showToast === 'function') showToast('THE PANTRY DOOR IS LOCKED', false); if (typeof sfx === 'function') sfx('err', 0.4); } catch (e) { }
        return true;
      }
      casToggleEntryDoor(); return true;
    }
    return origUse.apply(this, arguments);
  };
  const origInWorld = inWorld;
  inWorld = function (x, z, m) {
    if (CS.inCasino) {
      if (Math.abs(x - CX) < HX && Math.abs(z - CZ) < HZ) return true;
      const d = CS.exitDoor;
      if (d && d.open && d.k > 0.3 && Math.abs(x - CX) < 0.52 && z > CZ + 7.2 && z < CZ + 8.3) return true;
      return false;
    }
    if (CS.inMine) return Math.abs(x) < 6.6 && Math.abs(z + 800) < 4.6;
    // open cream pantry doorway cuts through the living-room west wall (respects the caller's body margin)
    const ed = CS.entryDoor;
    if (ed && ed.open && !casAntivirus()) {
      const half = Math.max(0.16, 0.56 - (m || 0.13));
      if (Math.abs(z - PZ) < Math.min(0.42, half) && x > PX - 0.72 && x < PX + 0.55) return true;
    }
    return origInWorld(x, z, m);
  };

  /* ---------------- quick black portal fade (hides the room swap while carried motion continues) ---------------- */
  let casFadePortal = { busy: false, el: null };
  function casPortalNode() {
    if (casFadePortal.el) return casFadePortal.el;
    try {
      const d = document.createElement('div'); d.id = 'cas-door-fade';
      d.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:96;transition:opacity .11s ease';
      document.body.appendChild(d); casFadePortal.el = d; return d;
    } catch (e) { return null; }
  }
  function casQuickFade(fn) {
    if (casFadePortal.busy) return;
    casFadePortal.busy = true;
    const el = casPortalNode();
    if (!el) { try { fn(); } catch (e) { } casFadePortal.busy = false; return; }
    el.style.transition = 'opacity 110ms ease'; el.style.opacity = '1';
    setTimeout(() => {
      try { fn(); } catch (e) { }
      setTimeout(() => {
        try { el.style.transition = 'opacity 220ms ease'; el.style.opacity = '0'; } catch (e) { }
        setTimeout(() => { casFadePortal.busy = false; }, 240);
      }, 20);
    }, 125);
  }

  /* ---------------- frame hook ---------------- */
  function casSetPrompt(t) {
    if (casAntivirus()) t = '';
    promptText = t;
    const el = $c('prompt'); if (!el) return '';
    if (el.textContent !== t) el.textContent = t;
    el.classList.toggle('show', !!t);
    return t;
  }
  function casDoorStep(door, dt, isExit) {
    if (!door) return;
    const tgt = door.open ? 1 : 0;
    door.vel += ((tgt - door.k) * 42 - door.vel * 10) * dt;
    door.k += door.vel * dt;
    if (door.k < 0) { door.k = 0; door.vel = 0; }
    else if (door.k > 1) { door.k = 1; door.vel = 0; }
    else if (Math.abs(tgt - door.k) < 0.002 && Math.abs(door.vel) < 0.03) { door.k = tgt; door.vel = 0; }
    if (isExit) {
      if (door.pL) door.pL.rotation.y = door.k * 1.34;
      if (door.pR) door.pR.rotation.y = -door.k * 1.34;
      if (door.collider) door.collider.off = door.open || door.k > 0.45;
    } else if (door.pivot) {
      door.pivot.rotation.y = door.k * (door.openAngle != null ? door.openAngle : 1.42);
    }
  }
  let tN = 0;
  frameHooks.push(function (dt) {
    tN += dt;
    try { casSweepStationTargets(); } catch (e) { }
    // doors animate every frame (entry door lives in the living room, exit door inside the casino)
    try { casDoorStep(CS.entryDoor, dt, false); } catch (e) { }
    if (CS.inCasino) { try { casDoorStep(CS.exitDoor, dt, true); } catch (e) { } }
    // walking through the open doors enters / leaves the casino (sealed until the D4N1GX-48 trophy unlocks the Lucky Room)
    if (!CS.inCasino && CS.entryDoor && (!casUnlocked() || casAntivirus())) CS.entryDoor.open = false;
    // seamless walk crossings: same-frame stage swap at the threshold (no black fade, velocity/pitch preserved).
    // Entry only once the pantry leaf is visually open (k>0.7); the player may wait inside the doorway band until then.
    if (!CS.inCasino && !CS.inMine && playing && CS.entryDoor && CS.entryDoor.open && CS.entryDoor.k > 0.7 && !casAntivirus()) {
      if (player.x < PX - 0.10 && Math.abs(player.z - PZ) < 0.42 && player.y < 0.8) {
        if (!CS.user) {
          player.x = PX + 0.8; player.z = PZ; player.vx = 0; player.vz = 0;
          openAccountModal('Create an account or sign in to enter the Lucky Room.');
        } else {
          enterCasino({ fromWalk: true, pitch: player.pitch, walk: { dx: player.x - PX, dz: player.z - PZ, vx: player.vx || 0, vz: player.vz || 0 } });
        }
      }
    } else if (CS.inCasino && !CS.inMine && !CS.stationMode && CS.exitDoor && CS.exitDoor.open && CS.exitDoor.k > 0.5) {
      if (Math.abs(player.x - CX) < 0.52 && player.z > CZ + 7.86 && player.y < 0.8) {
        casExitCasino({ fromWalk: true, pitch: player.pitch, walk: { dx: player.x - CX, dz: player.z - (CZ + 7.82), vx: player.vx || 0, vz: player.vz || 0 } });
        return;
      }
    }
    // animations while casino visible
    if (CS.inCasino && CS.stage && CS.stage.visible) {
      try {
        for (const n of CS.neons) { const k = 0.62 + 0.38 * Math.sin(tN * 2.1 + n.ph); n.m.color.copy(n.base).multiplyScalar(0.55 + 0.45 * k + (Math.sin(tN * 17 + n.ph * 3) > 0.96 ? 0.5 : 0)); }
        if (CS.signMat) CS.signMat.opacity = 0.9 + 0.1 * Math.sin(tN * 3.1);
        for (let i = 0; i < CS.slotLamps.length; i++) { const l = CS.slotLamps[i]; const s = 0.9 + 0.35 * Math.sin(tN * 6 + i * 2.1); l.scale.setScalar(s); }
        if (CS.wheel && !CS.rou3dOwned) { CS.wheelSpeed *= Math.exp(-dt * 1.1); CS.wheel.rotation.y += CS.wheelSpeed * dt; if (CS.rball) { CS.rball.position.x = Math.cos(tN * (2 + CS.wheelSpeed * 2.5)) * (0.36 + 0.08 * Math.min(1, Math.abs(CS.wheelSpeed))); CS.rball.position.z = Math.sin(tN * (2 + CS.wheelSpeed * 2.5)) * (0.36 + 0.08 * Math.min(1, Math.abs(CS.wheelSpeed))); } }
        if (CS.npc) {
          ensureNpcJazzyModel();
          const npc = CS.npc.userData.npc;
          if (npc) { try { if (typeof chJazzyNpcTick === 'function') chJazzyNpcTick(npc, tN); } catch (e) { } CS.npc.position.y = 0.655 + Math.abs(Math.sin(tN * 1.4)) * 0.012; }
          else { CS.npc.rotation.z = Math.sin(tN * 1.6) * 0.035; CS.npc.position.y = 0.655 + Math.abs(Math.sin(tN * 3.2)) * 0.02; if (CS.npc.userData.parts && CS.npc.userData.parts.tail) CS.npc.userData.parts.tail.rotation.z = Math.sin(tN * 7) * 0.5; }
        }
        for (const L of CS.lights) { if (!L.userData.base) L.userData.base = L.intensity; L.intensity = L.userData.base * (0.9 + 0.1 * Math.sin(tN * 3 + L.position.x)); }
      } catch (e) { }
    }
    // modal: freeze player input while a game / shop window is open
    if (CS.modal) {
      for (const k in keys) keys[k] = false;
      player.vx = 0; player.vz = 0;
      if (typeof MOVE !== 'undefined' && MOVE) { MOVE.blocking = false; MOVE.rollT = 0; }
      if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.atk && FIGHT.atk.on) FIGHT.atk.on = false;
    }
    // prompts: station-mode uses its own overlay text; all other casino/pantry prompts come from the shared
    // part_03 focus registry (aim gated) so they can never conflict with / flicker over another interaction.
    if (CS.inMine) { return; }
    if (CS.stationMode) {
      casSetPrompt((typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP ✕ TO STEP AWAY' : 'E / ESC — STEP AWAY');
      return;
    }
  });

  /* ---------------- register casino focus targets (pantry door, exit door, play stations) ---------------- */
  try {
    const I = W.__interact;
    if (I && typeof I.add === 'function') {
      const pre = () => ((typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP USE — ' : 'E — ');
      I.add({
        id: 'casino_pantry', owner: 'casino',
        pos: () => [[PX, 1.18, PZ]],
        reach: 1.55, dot: 0.68,
        can: () => !casAntivirus() && !CS.inCasino && !CS.inMine && playing && !seated && !(typeof propCarrying === 'function' && propCarrying()) && player.y <= 0.8,
        prompt: () => {
          if (casAntivirus() || CS.inCasino || CS.inMine || !playing || !casNearPantry()) return '';
          if (!casUnlocked()) return 'LOCKED — THE PANTRY DOOR WON\'T BUDGE';
          const d = CS.entryDoor;
          return pre() + (d && d.open ? 'CLOSE THE PANTRY DOOR' : 'OPEN THE PANTRY DOOR');
        },
        use: () => {
          if (casAntivirus() || !casNearPantry()) return false;
          if (!casUnlocked()) {
            try { if (typeof showToast === 'function') showToast('THE PANTRY DOOR IS LOCKED', false); if (typeof sfx === 'function') sfx('err', 0.4); } catch (e) { }
            return true;
          }
          casToggleEntryDoor(); return true;
        }
      });
      I.add({
        id: 'casino_exit', owner: 'casino',
        pos: () => [[CX, 1.25, CZ + 7.82]],
        reach: 1.85, dot: 0.62,
        can: () => !casAntivirus() && CS.inCasino && !CS.inMine && !CS.stationMode && !CS.modal && playing && !seated && !(typeof propCarrying === 'function' && propCarrying()),
        prompt: () => {
          if (casAntivirus() || !CS.inCasino || CS.modal || !casNearExitDoor()) return '';
          return pre() + (CS.exitDoor && CS.exitDoor.open ? 'CLOSE THE EXIT DOOR' : 'OPEN THE EXIT DOOR');
        },
        use: () => {
          if (casAntivirus() || !casNearExitDoor()) return false;
          casToggleExitDoor(); return true;
        }
      });
      for (const st of CS.stations) casRegisterStationTarget(st);
    }
  } catch (e) { }

  try { if (W.__room) W.__room.use = doUse; } catch (e) { }
  W.__casino.enter = enterCasino; W.__casino.exit = casExitCasino; W.__casino.exitCasino = casExitCasino;
  W.__casino.nearPantry = casNearPantry; W.__casino.pantry = [PX, PZ]; W.__casino.stations = CS.stations;
  W.__casino.entryDoor = () => CS.entryDoor; W.__casino.exitDoor = () => CS.exitDoor;
  W.__casino.toggleEntryDoor = casToggleEntryDoor; W.__casino.toggleExitDoor = casToggleExitDoor;
  CS.drawCardFace = drawCardFace;

  /* prewarm: build the casino room + costumed Jazzy during the loader so the first entry does not hitch compiling it */
  try {
    if (W.__prewarm) {
      const PW29 = { snapped: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 0, worldVis: true, bg: null, fog: null, far: 120 };
      W.__prewarm.push({
        lazy: true, lazyPrio: 3,
        run: async () => {
          try { if (typeof chWaitForDog === 'function') await chWaitForDog(3500); } catch (e) { }
          try { casBuildRoom(); ensureNpcJazzyModel(); } catch (e) { }
        },
        show: () => {
          if (!CS.stage || CS.inCasino || CS.inMine || PW29.snapped) return;
          PW29.snapped = true;
          PW29.pos.copy(camera.position); PW29.quat.copy(camera.quaternion); PW29.fov = camera.fov;
          PW29.worldVis = worldRoot.visible; PW29.bg = scene.background; PW29.fog = scene.fog; PW29.far = camera.far;
          worldRoot.visible = false; CS.stage.visible = true;
          scene.background = new THREE.Color(0x07030f); scene.fog = new THREE.FogExp2(0x0c0518, 0.0155); camera.far = 140; camera.updateProjectionMatrix();
          camera.position.set(CX + 4.6, 1.62, CZ + 5.7);
          camera.lookAt(CX - 2.4, 1.0, CZ - 1.2);
          camera.updateMatrixWorld(true);
        },
        hide: () => {
          if (!PW29.snapped) return;
          PW29.snapped = false;
          CS.stage.visible = false; worldRoot.visible = PW29.worldVis;
          scene.background = PW29.bg; scene.fog = PW29.fog; camera.far = PW29.far; camera.updateProjectionMatrix();
          camera.position.copy(PW29.pos); camera.quaternion.copy(PW29.quat); camera.fov = PW29.fov;
          camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
        }
      });
    }
  } catch (e) { }
})();
