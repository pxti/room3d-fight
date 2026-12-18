/* PART 35 — ADMIN MODE: admin menu, Conqueror's Haki wave, admin tools, MP sync */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const ADMIN_KEY = 'adminList_v1';
  let adminList = [];
  try { adminList = JSON.parse(localStorage.getItem(ADMIN_KEY) || '[]'); } catch (e) { adminList = []; }
  if (!Array.isArray(adminList)) adminList = [];

  const selfId = () => (typeof MP !== 'undefined' && MP.myId) ? MP.myId : 'local';
  const selfName = () => (typeof MP !== 'undefined' && MP.myName) ? MP.myName : (W.__playerName || 'Player');
  function selfIds() { const ids = ['local', selfId(), selfName()]; return ids.filter(Boolean); }
  function isAdmin(id) {
    if (id == null) return selfIds().some(x => adminList.indexOf(String(x)) >= 0);
    return adminList.indexOf(String(id)) >= 0;
  }


  function grant(id) { id = String(id); if (adminList.indexOf(id) < 0) { adminList.push(id); save(); } broadcastAdmins(); }
  function revoke(id) { id = String(id); adminList = adminList.filter(x => x !== id); save(); broadcastAdmins(); }
  function save() { try { localStorage.setItem(ADMIN_KEY, JSON.stringify(adminList)); } catch (e) { } }
  function list() { return adminList.slice(); }

  // bootstrap: if empty, make self admin
  if (adminList.length === 0) { adminList.push(String(selfId())); save(); }

  function broadcastAdmins() {
    try { extraSend({ t: 'admin', act: 'admins', list: adminList }); } catch (e) { }
  }

  /* ---------------- handleExtraMsg wrapper ---------------- */
  function handleAdminMsg(d) {
    if (!d || d.t !== 'admin') return false;
    if (d.act === 'admins') { adminList = Array.isArray(d.list) ? d.list.slice() : adminList; save(); updateMenuVisibility(); return true; }
    if (d.act === 'haki') {
      // receive wave
      try { applyHakiWave(d.x, d.z, d.r || 30, d.from); } catch (e) { }
      return true;
    }
    if (d.act === 'stun') {
      if (d.target === selfId()) { stunPlayer(d.dur || 3); }
      return true;
    }
    if (d.act === 'kick') {
      if (d.target === selfId()) { try { if (typeof showToast === 'function') showToast('KICKED BY ADMIN', true, true); } catch (e) { } }
      return true;
    }
    return true;
  }
  try {
    const prev = (typeof handleExtraMsg === 'function') ? handleExtraMsg : null;
    handleExtraMsg = function (d) { if (handleAdminMsg(d)) return true; return prev ? prev(d) : false; };
  } catch (e) { }

  /* ---------------- stun ---------------- */
  let stunUntil = 0;
  function stunPlayer(dur) { stunUntil = Date.now() + (dur || 3) * 1000; }
  // frame hook zeroes input during stun
  // (registered below)

  /* ---------------- Haki wave ---------------- */
  let hakiFx = null;
  function buildHakiFx() {
    if (hakiFx) return hakiFx;
    const g = new THREE.Group();
    // sphere shells
    const inner = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, side: THREE.DoubleSide, blending: THREE.NormalBlending, depthWrite: false, fog: false }));
    const outer = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), new THREE.MeshBasicMaterial({ color: 0x8b0000, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    g.add(inner); g.add(outer);
    // lightning lines
    const lns = [];
    for (let i = 0; i < 18; i++) {
      const pts = [];
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI;
      for (let j = 0; j < 6; j++) {
        const t = j / 5;
        const r = 0.6 + Math.random() * 0.6;
        pts.push(new THREE.Vector3(Math.cos(a) * Math.sin(b) * r * t, Math.cos(b) * r * t, Math.sin(a) * Math.sin(b) * r * t));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: Math.random() < 0.5 ? 0x000000 : 0xff2020, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
      const line = new THREE.Line(geo, mat);
      g.add(line); lns.push(line);
    }
    g.visible = false;
    scene.add(g);
    hakiFx = { g, inner, outer, lns, active: false, t: 0, dur: 1.4, r: 30, origin: new THREE.Vector3() };
    return hakiFx;
  }

  function triggerHaki() {
    if (!isAdmin()) return;
    const fx = buildHakiFx();
    fx.active = true; fx.t = 0; fx.r = 30;
    fx.origin.set(player.x, 1.2, player.z);
    fx.g.position.copy(fx.origin);
    fx.g.scale.setScalar(0.1);
    fx.g.visible = true;
    fx.inner.material.opacity = 0.6;
    fx.outer.material.opacity = 0.35;
    // audio: deep boom + crackle
    try {
      const a = (typeof casOut === 'function') ? casOut() : null;
      const ctx = a ? a.ctx : (typeof audioCtx === 'function' ? audioCtx() : null);
      if (ctx) {
        const out = a ? a.out : ctx.destination;
        const t0 = ctx.currentTime;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(60, t0); o.frequency.exponentialRampToValueAtTime(28, t0 + 0.9);
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.9, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
        o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + 1.2);
        // crackle
        for (let i = 0; i < 6; i++) {
          const n = ctx.createOscillator(), ng = ctx.createGain();
          n.type = 'sawtooth'; n.frequency.value = 200 + Math.random() * 800;
          ng.gain.setValueAtTime(0.25, t0 + i * 0.12); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.12 + 0.1);
          n.connect(ng); ng.connect(out); n.start(t0 + i * 0.12); n.stop(t0 + i * 0.12 + 0.12);
        }
      }
    } catch (e) { }
    // camera shake
    try { if (typeof camShake !== 'undefined') camShake = Math.max(camShake || 0, 1.6); } catch (e) { }
    // broadcast
    try { extraSend({ t: 'admin', act: 'haki', from: selfId(), x: player.x, z: player.z, r: 30 }); } catch (e) { }
    // local knockouts: apply to remotes in radius by sending stun
    try {
      if (typeof MP !== 'undefined' && MP.remotes) {
        for (const [id, r] of MP.remotes) {
          const dx = (r.x || 0) - player.x, dz = (r.z || 0) - player.z;
          if (Math.hypot(dx, dz) <= 30) {
            extraSend({ t: 'admin', act: 'stun', target: id, dur: 4 });
          }
        }
      }
    } catch (e) { }
    // also stun npcs? no
  }

  function applyHakiWave(x, z, r, from) {
    const fx = buildHakiFx();
    fx.active = true; fx.t = 0; fx.r = r;
    fx.origin.set(x, 1.2, z);
    fx.g.position.copy(fx.origin);
    fx.g.scale.setScalar(0.1);
    fx.g.visible = true;
    fx.inner.material.opacity = 0.6;
    fx.outer.material.opacity = 0.35;
    // if self in radius and not the caster, stun
    if (from !== selfId()) {
      const dx = player.x - x, dz = player.z - z;
      if (Math.hypot(dx, dz) <= r) stunPlayer(4);
    }
  }

  /* ---------------- admin menu UI ---------------- */
  const menu = document.createElement('div');
  menu.id = 'admin-menu';
  menu.style.cssText = 'position:fixed;top:10px;right:10px;z-index:99999;display:none;flex-direction:column;gap:6px;padding:10px;background:rgba(10,8,18,0.92);border:1px solid #ff2fd0;border-radius:10px;box-shadow:0 0 24px rgba(255,47,208,0.4);max-width:260px;max-height:80vh;overflow:auto;font-family:monospace;color:#fff;';
  menu.innerHTML = '<div style="font-weight:bold;color:#ff2fd0;margin-bottom:6px;">ADMIN MENU</div>' +
    '<button class="adm-btn" data-act="haki">🌊 CONQUEROR\'S HAKI</button>' +
    '<button class="adm-btn" data-act="god">🛡 GOD MODE TOGGLE</button>' +
    '<button class="adm-btn" data-act="fly">🪽 FLY TOGGLE</button>' +
    '<button class="adm-btn" data-act="money">💰 GIVE $10000</button>' +
    '<button class="adm-btn" data-act="heal">❤️ HEAL TO FULL</button>' +
    '<button class="adm-btn" data-act="dealer"> cynic DEALER SPAWN</button>' +
    '<button class="adm-btn" data-act="jackpot">🎰 TRIGGER JACKPOT FX</button>' +
    '<button class="adm-btn" data-act="teleport">📍 TELEPORT TO 0,0</button>' +
    '<div style="margin-top:8px;font-size:11px;color:#aaa;">Grant admin: /grant name</div>' +
    '<input id="adm-grant" placeholder="player name/id" style="width:100%;padding:4px;background:#111;color:#fff;border:1px solid #444;border-radius:4px;" />' +
    '<button class="adm-btn" data-act="grant">GRANT ADMIN</button>' +
    '<button class="adm-btn" data-act="close">CLOSE</button>';
  document.body.appendChild(menu);
  // styles
  const st = document.createElement('style');
  st.textContent = '.adm-btn{background:#1a1428;color:#fff;border:1px solid #555;border-radius:6px;padding:6px 8px;cursor:pointer;text-align:left;font-size:12px;} .adm-btn:hover{background:#2a1f40;border-color:#ff2fd0;}';
  document.head.appendChild(st);

  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'admin-toggle';
  toggleBtn.textContent = '⚙ ADMIN';
  toggleBtn.style.cssText = 'position:fixed;bottom:10px;right:10px;z-index:99998;display:none;padding:8px 12px;background:#ff2fd0;color:#fff;border:none;border-radius:8px;font-weight:bold;cursor:pointer;box-shadow:0 0 12px rgba(255,47,208,0.6);';
  document.body.appendChild(toggleBtn);

  function updateMenuVisibility() {
    const a = isAdmin();
    toggleBtn.style.display = a ? 'block' : 'none';
    if (!a) menu.style.display = 'none';
  }
  updateMenuVisibility();

  toggleBtn.onclick = () => { menu.style.display = (menu.style.display === 'flex') ? 'none' : 'flex'; };
  menu.addEventListener('click', (e) => {
    const btn = e.target.closest('.adm-btn'); if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'close') { menu.style.display = 'none'; return; }
    if (act === 'haki') { triggerHaki(); menu.style.display = 'none'; return; }
    if (act === 'god') { W.__godMode = !W.__godMode; try { if (typeof showToast === 'function') showToast('GOD MODE ' + (W.__godMode ? 'ON' : 'OFF'), true); } catch (e) { } return; }
    if (act === 'fly') { W.__flyMode = !W.__flyMode; try { if (typeof showToast === 'function') showToast('FLY ' + (W.__flyMode ? 'ON' : 'OFF'), true); } catch (e) { } return; }
    if (act === 'money') { try { if (typeof casAddMoney === 'function') casAddMoney(10000); else if (W.__casino && W.__casino.CS) W.__casino.CS.casAddMoney(10000); } catch (e) { } return; }
    if (act === 'heal') { try { player.hp = player.maxHp || 100; } catch (e) { } return; }
    if (act === 'dealer') { try { if (W.__dealer && W.__dealer.DEALER) { W.__dealer.DEALER.spawnCd = 0; } } catch (e) { } return; }
    if (act === 'jackpot') { try { if (W.__casino && W.__casino.CS && W.__casino.CS.casWinFx) W.__casino.CS.casWinFx(10, 9999); } catch (e) { } return; }
    if (act === 'teleport') { try { player.x = 0; player.z = 0; player.y = 0; } catch (e) { } return; }
    if (act === 'grant') {
      const v = ($c('adm-grant').value || '').trim();
      if (v) { grant(v); $c('adm-grant').value = ''; try { if (typeof showToast === 'function') showToast('GRANTED: ' + v, true); } catch (e) { } }
      return;
    }
  });

  // keyboard toggle: backtick
  W.addEventListener('keydown', (e) => {
    if (e.code === 'Backquote' && isAdmin()) { e.preventDefault(); menu.style.display = (menu.style.display === 'flex') ? 'none' : 'flex'; }
    // bootstrap admin with Ctrl+Shift+A
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyA') { e.preventDefault(); grant(selfId()); grant(selfName()); updateMenuVisibility(); try { if (typeof showToast === 'function') showToast('ADMIN BOOTSTRAPPED', true); } catch (e) { } }
  }, true);

  // god mode / fly application in frame hook
  // upgrade admin id once MP connects
  let upgraded = false;
  function upgradeAdmin() {
    if (upgraded) return;
    if (typeof MP === 'undefined' || !MP.myId) return;
    if (adminList.indexOf('local') >= 0) {
      grant(MP.myId); grant(MP.myName); upgraded = true;
    }
  }
  frameHooks.push(function (dt) {
    try { upgradeAdmin(); } catch (e) { }
    // stun
    if (Date.now() < stunUntil) {
      for (const k in keys) keys[k] = false;
      try { player.vx = 0; player.vz = 0; } catch (e) { }
    }
    // god mode
    if (W.__godMode) { try { player.hp = player.maxHp || 100; } catch (e) { } }
    // fly
    if (W.__flyMode) { try { player.vy = (keys['Space'] ? 6 : (keys['ShiftLeft'] ? -6 : 0)); } catch (e) { } }
    // haki fx update
    if (hakiFx && hakiFx.active) {
      hakiFx.t += dt;
      const k = Math.min(1, hakiFx.t / 0.35);
      hakiFx.g.scale.setScalar(0.1 + (hakiFx.r / 10) * k);
      hakiFx.inner.material.opacity = Math.max(0, 0.6 * (1 - hakiFx.t / hakiFx.dur));
      hakiFx.outer.material.opacity = Math.max(0, 0.35 * (1 - hakiFx.t / hakiFx.dur));
      hakiFx.lns.forEach(ln => { ln.material.opacity = Math.max(0, 0.9 * (1 - hakiFx.t / hakiFx.dur)); ln.rotation.y += dt * 4; ln.rotation.x += dt * 2; });
      if (hakiFx.t >= hakiFx.dur) { hakiFx.active = false; hakiFx.g.visible = false; }
    }
  });

  // broadcast admins on load
  setTimeout(broadcastAdmins, 1500);

  W.__admin = { isAdmin, grant, revoke, list, triggerHaki, stunPlayer };
})();
