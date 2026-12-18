/* PART 35 — ADMIN MODE: admin menu, Conqueror's Haki wave, admin tools, MP sync */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);

  /* Admin permission comes ONLY from the server account role (users.role = 'admin').
     No localStorage self-bootstrap, no 'local' wildcard, no keyboard self-grant, and peers cannot overwrite the list. */
  const selfId = () => (typeof MP !== 'undefined' && MP.myId) ? MP.myId : '';
  const selfName = () => (typeof MP !== 'undefined' && MP.name) ? MP.name : '';
  function isAdmin(id) {
    // id argument kept for API compatibility: remote ids are never trusted as admin
    if (id != null) return false;
    try { const CS = W.__casino && W.__casino.CS; return !!(CS && CS.user && CS.role === 'admin'); } catch (e) { return false; }
  }
  function casApi() { try { return W.__casino && W.__casino.CS && W.__casino.CS.api; } catch (e) { return null; } }
  function serverOn() { const a = casApi(); return !!(a && a.enabled && a.enabled()); }
  async function grant(id) {
    id = String(id || '').trim().replace(/^@/, '');
    if (!serverOn()) { if (typeof showToast === 'function') showToast('ADMIN REQUIRES A SERVER ACCOUNT', false); return false; }
    const rr = await casApi().req('POST', '/admin/grant', { username: id, role: 'admin' });
    if (!rr.ok) { if (typeof showToast === 'function') showToast((rr.err || 'GRANT FAILED').toUpperCase(), false); return false; }
    if (typeof showToast === 'function') showToast('GRANTED: ' + id, true);
    return true;
  }
  async function revoke(id) {
    id = String(id || '').trim().replace(/^@/, '');
    if (!serverOn()) return false;
    const rr = await casApi().req('POST', '/admin/grant', { username: id, role: 'user' });
    if (!rr.ok) { if (typeof showToast === 'function') showToast((rr.err || 'REVOKE FAILED').toUpperCase(), false); return false; }
    return true;
  }
  function list() { try { const CS = W.__casino && W.__casino.CS; return CS && CS.user && CS.role === 'admin' ? [CS.user] : []; } catch (e) { return []; } }

  /* ---------------- handleExtraMsg wrapper ---------------- */
  function handleAdminMsg(d) {
    if (!d || d.t !== 'admin') return false;
    // admin list sync / stun / kick packets from peers are ignored — they were spoofable
    if (d.act === 'haki') {
      try { applyHakiWave(d.x, d.z, d.r || 30, d.from); } catch (e) { }
      return true;
    }
    if (d.act === 'admins' || d.act === 'stun' || d.act === 'kick') return true;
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
    // broadcast visual wave only (no remote stun/kick packets — peers cannot verify sender permissions)
    try { extraSend({ t: 'admin', act: 'haki', from: selfId(), x: player.x, z: player.z, r: 30 }); } catch (e) { }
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
    // visual wave only: no automatic stun from untrusted peer packets
  }

  /* ---------------- admin menu UI ---------------- */
  const menu = document.createElement('div');
  menu.id = 'admin-menu';
  menu.style.cssText = 'position:fixed;top:10px;right:10px;z-index:99999;display:none;flex-direction:column;gap:6px;padding:10px;background:rgba(0,0,0,0.94);border:1px solid rgba(255,255,255,0.75);border-radius:4px;box-shadow:0 12px 34px rgba(0,0,0,0.65);max-width:260px;max-height:80vh;overflow:auto;font-family:monospace;color:#fff;';
  menu.innerHTML = '<div style="font-weight:bold;color:#fff;margin-bottom:6px;letter-spacing:.12em;">ADMIN MENU</div>' +
    '<button class="adm-btn" data-act="haki">🌊 CONQUEROR\'S HAKI</button>' +
    '<button class="adm-btn" data-act="god">🛡 GOD MODE TOGGLE</button>' +
    '<button class="adm-btn" data-act="fly">🪽 FLY TOGGLE</button>' +
    '<button class="adm-btn" data-act="money">💰 GIVE $10000</button>' +
    '<button class="adm-btn" data-act="heal">❤️ HEAL TO FULL</button>' +
    '<button class="adm-btn" data-act="dealer">🕶 DEALER SPAWN</button>' +
    '<button class="adm-btn" data-act="jackpot">🎰 TRIGGER JACKPOT FX</button>' +
    '<button class="adm-btn" data-act="teleport">📍 TELEPORT TO 0,0</button>' +
    '<div style="margin-top:8px;font-size:11px;color:#bdbdbd;">Grant admin (server account):</div>' +
    '<input id="adm-grant" placeholder="player name/id" style="width:100%;padding:4px;background:#000;color:#fff;border:1px solid rgba(255,255,255,.45);border-radius:2px;" />' +
    '<button class="adm-btn" data-act="grant">GRANT ADMIN</button>' +
    '<button class="adm-btn" data-act="close">CLOSE</button>';
  document.body.appendChild(menu);
  // styles
  const st = document.createElement('style');
  st.textContent = '.adm-btn{background:rgba(0,0,0,.5);color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:2px;padding:6px 8px;cursor:pointer;text-align:left;font-size:12px;} .adm-btn:hover{background:#fff;color:#000;border-color:#fff;}';
  document.head.appendChild(st);

  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'admin-toggle';
  toggleBtn.textContent = '⚙ ADMIN';
  toggleBtn.style.cssText = 'position:fixed;bottom:10px;right:10px;z-index:99998;display:none;padding:8px 12px;background:#fff;color:#000;border:1px solid #fff;border-radius:3px;font-weight:bold;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,0.5);';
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
    if (act === 'money') {
      if (!isAdmin()) return;
      (async () => {
        if (serverOn()) {
          const rr = await casApi().req('POST', '/admin/money', { amount: 10000 });
          if (rr.ok && rr.data && rr.data.wallet) { casApi().applyWallet(rr.data.wallet); try { if (typeof showToast === 'function') showToast('+$10,000 (SERVER)', true); } catch (e) { } }
          else { try { if (typeof showToast === 'function') showToast((rr.err || 'ADMIN MONEY FAILED').toUpperCase(), false); } catch (e) { } }
        } else { try { if (typeof showToast === 'function') showToast('ADMIN MONEY REQUIRES A SERVER ACCOUNT', false); } catch (e) { } }
      })();
      return;
    }
    if (act === 'heal') { try { if (typeof FIGHT !== 'undefined' && FIGHT) FIGHT.hp = (typeof maxHpVal === 'function' ? maxHpVal() : FIGHT.hp); } catch (e) { } return; }
    if (act === 'dealer') { try { if (W.__dealer && typeof W.__dealer.spawn === 'function') W.__dealer.spawn(); else if (W.__dealer && W.__dealer.DEALER) { W.__dealer.DEALER.spawnCd = 0; } } catch (e) { } return; }
    if (act === 'jackpot') { try { if (W.__casino && W.__casino.CS && W.__casino.CS.casWinFx) W.__casino.CS.casWinFx(10, 9999); } catch (e) { } return; }
    if (act === 'teleport') { try { player.x = 0; player.z = 0; player.y = 0; } catch (e) { } return; }
    if (act === 'grant') {
      const v = ($c('adm-grant').value || '').trim();
      if (v) { (async () => { const ok = await grant(v); if (ok) $c('adm-grant').value = ''; })(); }
      return;
    }
  });

  // keyboard toggle: backtick (admin only; no self-grant shortcut)
  W.addEventListener('keydown', (e) => {
    if (e.code === 'Backquote' && isAdmin()) { e.preventDefault(); menu.style.display = (menu.style.display === 'flex') ? 'none' : 'flex'; }
  }, true);

  // god mode / fly application in frame hook
  frameHooks.push(function (dt) {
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

  // refresh admin visibility whenever the signed-in account changes (part_28 calls __adminRefresh)
  W.__adminRefresh = function () { try { updateMenuVisibility(); } catch (e) { } };
  updateMenuVisibility();

  W.__admin = { isAdmin, grant, revoke, list, triggerHaki, stunPlayer, serverOn };
})();
