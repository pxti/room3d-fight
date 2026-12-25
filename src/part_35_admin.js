/* PART 35 — ADMIN CONSOLE: server-backed admin tools, story stage selector, remote user management
   (unplug unban / locks / trophies / endings / resets / money / roles), local meta + cheat tools, Haki wave, MP sync.
   Admin permission comes ONLY from the server account role (users.role = 'admin'). */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const selfId = () => (typeof MP !== 'undefined' && MP.myId) ? MP.myId : '';
  const selfName = () => { try { const CS = W.__casino && W.__casino.CS; return (CS && CS.user && CS.user.username) || ''; } catch (e) { return ''; } };
  function isAdmin(id) {
    if (id != null) return false; // remote ids are never trusted as admin
    try { const CS = W.__casino && W.__casino.CS; return !!(CS && CS.user && CS.role === 'admin'); } catch (e) { return false; }
  }
  function casApi() { try { return W.__casino && W.__casino.CS && W.__casino.CS.api; } catch (e) { return null; } }
  function serverOn() { const a = casApi(); return !!(a && a.enabled && a.enabled()); }
  function toast(txt, rare) { try { if (typeof showToast === 'function') showToast(txt, !!rare, !!rare); } catch (e) { } }

  async function grant(id) {
    id = String(id || '').trim().replace(/^@/, '');
    if (!serverOn()) { toast('ADMIN REQUIRES A SERVER ACCOUNT'); setStatus('SERVER REQUIRED', false); return false; }
    const rr = await casApi().req('POST', '/admin/grant', { username: id, role: 'admin' });
    if (!rr.ok) { toast((rr.err || 'GRANT FAILED').toUpperCase()); setStatus((rr.err || 'GRANT FAILED').toUpperCase(), false); return false; }
    toast('GRANTED ADMIN: ' + id, true); setStatus('GRANTED ADMIN: ' + id, true); refreshUsers(); return true;
  }
  async function revoke(id) {
    id = String(id || '').trim().replace(/^@/, '');
    if (!serverOn()) { setStatus('SERVER REQUIRED', false); return false; }
    const rr = await casApi().req('POST', '/admin/grant', { username: id, role: 'user' });
    if (rr.ok) { setStatus('REVOKED ADMIN: ' + id, true); toast('REVOKED ADMIN: ' + id, true); refreshUsers(); }
    else setStatus((rr.err || 'REVOKE FAILED').toUpperCase(), false);
    return !!rr.ok;
  }
  function list() { try { const CS = W.__casino && W.__casino.CS; return CS && CS.user && CS.role === 'admin' ? [CS.user] : []; } catch (e) { return []; } }

  // generic per-user server admin action (unban/lock/trophies/ending/meta/reset/xp/money/role/clearip)
  async function adminUser(username, action, payload) {
    const name = String(username || '').trim().replace(/^@/, '');
    if (!name) { setStatus('ENTER A TARGET USERNAME', false); return { ok: false, err: 'username required' }; }
    if (!serverOn()) { setStatus('REMOTE USER ACTIONS REQUIRE THE SERVER', false); return { ok: false, err: 'offline' }; }
    let rr;
    try { rr = await casApi().req('POST', '/admin/user', Object.assign({ username: name, action: action }, payload || {})); }
    catch (e) { rr = { ok: false, err: String(e && e.message || e) }; }
    if (!rr.ok) { setStatus(('FAILED ' + action + ': ' + (rr.err || 'ERROR')).toUpperCase(), false); return rr; }
    setStatus(('OK — ' + action.toUpperCase() + ' @' + ((rr.data && rr.data.username) || name)).toUpperCase(), true);
    // apply server truth locally when we changed our own account
    try {
      const me = selfName();
      if (me && me.toLowerCase() === name.toLowerCase()) {
        if (rr.data && rr.data.meta && W.__meta && W.__meta.admin) W.__meta.admin.applyServerMeta(rr.data.meta);
        if (rr.data && rr.data.wallet && casApi() && casApi().applyWallet) casApi().applyWallet(rr.data.wallet);
        if (rr.data && rr.data.unplugged === false) {
          localLockVisualClear();
          try { syncSelfLockFromServer(); } catch (e2) { }
        } else if (rr.data && rr.data.unplugged === true) {
          localLockVisualSet(me);
        } else if (action === 'clearip' || action === 'releaseip') {
          localLockVisualClear();
          try { syncSelfLockFromServer(); } catch (e2) { }
        }
      }
    } catch (e) { }
    try { refreshUsers(); } catch (e) { }
    if (action === 'unban' || action === 'clearlock' || action === 'unplugoff' || action === 'lock' || action === 'unplug' || action === 'ban' || action === 'clearip' || action === 'releaseip') {
      try { refreshIpLocks(); refreshUnplugStatus(); } catch (e) { }
    }
    return rr;
  }

  /* ---------------- handleExtraMsg wrapper ---------------- */
  function handleAdminMsg(d) {
    if (!d || d.t !== 'admin') return false;
    if (d.act === 'haki') { try { applyHakiWave(d.x, d.z, d.r || 30, d.from); } catch (e) { } return true; }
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

  /* ---------------- Haki wave ---------------- */
  let hakiFx = null;
  function buildHakiFx() {
    if (hakiFx) return hakiFx;
    const g = new THREE.Group();
    const inner = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, side: THREE.DoubleSide, blending: THREE.NormalBlending, depthWrite: false, fog: false }));
    const outer = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), new THREE.MeshBasicMaterial({ color: 0x8b0000, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    g.add(inner); g.add(outer);
    const lns = [];
    for (let i = 0; i < 18; i++) {
      const pts = []; const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI;
      for (let j = 0; j < 6; j++) { const t = j / 5, r = 0.6 + Math.random() * 0.6; pts.push(new THREE.Vector3(Math.cos(a) * Math.sin(b) * r * t, Math.cos(b) * r * t, Math.sin(a) * Math.sin(b) * r * t)); }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: Math.random() < 0.5 ? 0x000000 : 0xff2020, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
      const line = new THREE.Line(geo, mat); g.add(line); lns.push(line);
    }
    g.visible = false; scene.add(g);
    hakiFx = { g, inner, outer, lns, active: false, t: 0, dur: 1.4, r: 30, origin: new THREE.Vector3() };
    return hakiFx;
  }
  function triggerHaki() {
    if (!isAdmin()) return;
    const fx = buildHakiFx(); fx.active = true; fx.t = 0; fx.r = 30; fx.origin.set(player.x, 1.2, player.z); fx.g.position.copy(fx.origin); fx.g.scale.setScalar(0.1); fx.g.visible = true;
    fx.inner.material.opacity = 0.6; fx.outer.material.opacity = 0.35;
    try {
      const a = (typeof casOut === 'function') ? casOut() : null;
      const ctx = a ? a.ctx : (typeof audioCtx === 'function' ? audioCtx() : null);
      if (ctx) {
        const out = a ? a.out : ctx.destination, t0 = ctx.currentTime;
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(60, t0); o.frequency.exponentialRampToValueAtTime(28, t0 + 0.9);
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.9, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + 1.2);
        for (let i = 0; i < 6; i++) { const n = ctx.createOscillator(), ng = ctx.createGain(); n.type = 'sawtooth'; n.frequency.value = 200 + Math.random() * 800; ng.gain.setValueAtTime(0.25, t0 + i * 0.12); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.12 + 0.1); n.connect(ng); ng.connect(out); n.start(t0 + i * 0.12); n.stop(t0 + i * 0.12 + 0.12); }
      }
    } catch (e) { }
    try { if (typeof camShake !== 'undefined') camShake = Math.max(camShake || 0, 1.6); } catch (e) { }
    try { extraSend({ t: 'admin', act: 'haki', from: selfId(), x: player.x, z: player.z, r: 30 }); } catch (e) { }
  }
  function applyHakiWave(x, z, r, from) {
    const fx = buildHakiFx(); fx.active = true; fx.t = 0; fx.r = r; fx.origin.set(x, 1.2, z); fx.g.position.copy(fx.origin); fx.g.scale.setScalar(0.1); fx.g.visible = true;
    fx.inner.material.opacity = 0.6; fx.outer.material.opacity = 0.35;
  }

  /* =========================================================================================
     UI
     ========================================================================================= */
  const STAGES = [
    ['COLOSSEUM — GLADIATOR STORY', 'glad_ambush', 'Full intro — Loan Shark ambush → colosseum'],
    ['COLOSSEUM — GLADIATOR STORY', 'glad_r1', 'Round 1'],
    ['COLOSSEUM — GLADIATOR STORY', 'glad_r5', 'Round 5'],
    ['COLOSSEUM — GLADIATOR STORY', 'glad_r9', 'Round 9'],
    ['COLOSSEUM — GLADIATOR STORY', 'glad_boss1', 'Champion Boss — Phase 1'],
    ['COLOSSEUM — GLADIATOR STORY', 'glad_boss2', 'Champion Boss — Phase 2 (armoured bull)'],
    ['COLOSSEUM — GLADIATOR STORY', 'glad_boss3', 'Champion Boss — Phase 3 (air cuts)'],
    ['COLOSSEUM — GLADIATOR STORY', 'glad_win', 'Instant Champion victory (red trophy)'],
    ['SIDE ENCOUNTERS', 'prophet', 'The Prophet — TV boss'],
    ['SIDE ENCOUNTERS', 'd4_suck', 'D4N1GX-48 — monitor suck-in cutscene'],
    ['SIDE ENCOUNTERS', 'd4_fight', 'D4N1GX-48 — arena boss fight'],
    ['SIDE ENCOUNTERS', 'jazzy_boss', 'Jazzy secret boss'],
    ['SIDE ENCOUNTERS', 'peta', 'PETA cutscene'],
    ['SIMULATION', 'sim_enter', 'Enter the Sim (REALITY.CABLE)'],
    ['SIMULATION', 'sim_cutscene', 'Sim cinematic intro'],
    ['SIMULATION', 'sim_cable', 'REALITY.CABLE minigame'],
    ['SIMULATION', 'sim_exit', 'Exit the Sim'],
    ['BED / VOID', 'bed_midnight', 'Bed — Midnight scene (glowing trophies + disc)'],
    ['BED / VOID', 'bed_wake', 'Bed — Wake up (morning)'],
    ['BED / VOID', 'void_start', 'The Void — terminal + spotlight'],
    ['BED / VOID', 'void_jazzy', 'The Void — turn around to colossal Jazzy'],
    ['FINAL BOSS — THE ONE', 'one_p1', 'Phase 1 — Survive (???)'],
    ['FINAL BOSS — THE ONE', 'one_p2', 'Phase 2 — A-TECH BLASTER duel'],
    ['FINAL BOSS — THE ONE', 'one_p3', 'Phase 3 — THE ONE (space)'],
    ['FINAL BOSS — THE ONE', 'one_p4', 'Phase 4 — The Choice'],
    ['ENDINGS', 'end_antivirus', 'Ending — Install the Antivirus (rewind reset)'],
    ['ENDINGS', 'end_letbe', 'Ending — Let Things Be'],
    ['ENDINGS', 'end_unplug', 'Ending — Unplug the cable (permanent lock)']
  ];
  const TROPHY_KEYS = ['prophet', 'd4', 'sim', 'jazzy', 'red'];
  const TROPHY_LABEL = { prophet: 'PROPHET', d4: 'D4N1', sim: 'SIM', jazzy: 'JAZZY', red: 'RED' };
  const TELEPORTS = [
    ['Bedroom — spawn', () => { const s = (typeof START !== 'undefined') ? START : { x: -0.58 * 1.25, z: 0.46 * 1.25, yaw: -0.24, pitch: -0.04 }; return [s.x, s.z, s.yaw, s.pitch]; }],
    ['Bedroom — desk', () => [-0.25, -0.35, 3.1, -0.1]],
    ['Living room — centre', () => [0.2, 5.4, 3.14, -0.04]],
    ['Living room — glass door', () => [1.05, 8.1, 3.14, -0.05]],
    ['Kitchen', () => [-2.35, 6.4, 1.2, -0.05]],
    ['Pantry door (living)', () => [-3.0, 6.2, 1.57, -0.05]],
    ['Hallway', () => [5.3, 3.9, 3.14, -0.04]],
    ['Spare game room (PS4)', () => [6.4, 6.3, 3.6, -0.08]],
    ['Bathroom', () => [11.6, 0.4, 3.14, -0.05]],
    ['Casino — entrance (inside)', () => { try { const CS = W.__casino.CS; if (!CS.inCasino) W.__casino.enter({ guest: true }); } catch (e) { } return [null]; }]
  ];

  const menu = document.createElement('div');
  menu.id = 'admin-menu';
  const st = document.createElement('style'); st.id = 'admin-style';
  st.textContent =
    '#admin-menu{position:fixed;top:8px;right:8px;width:min(96vw,430px);max-height:calc(100vh - 68px);z-index:2147483600;display:none;flex-direction:column;background:rgba(5,7,13,.975);border:1px solid rgba(150,190,255,.55);border-radius:8px;box-shadow:0 22px 70px rgba(0,0,0,.85),inset 0 0 0 1px rgba(255,255,255,.05);font-family:Consolas,"Courier New",monospace;color:#e8f0ff;font-size:12px;overflow:hidden}' +
    '#admin-menu.on{display:flex}' +
    '#admin-menu *{box-sizing:border-box}' +
    '#admin-menu .adm-head{display:flex;align-items:center;gap:8px;padding:9px 10px;background:linear-gradient(90deg,rgba(40,70,130,.55),rgba(10,14,24,.6));border-bottom:1px solid rgba(150,190,255,.3);font-weight:900;letter-spacing:.14em;font-size:12px}' +
    '#admin-menu .adm-who{margin-left:auto;font-weight:400;font-size:10px;color:#9fc2ff;letter-spacing:.05em;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#admin-menu .adm-x{flex:0 0 auto;width:24px;height:24px;border-radius:4px;border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.06);color:#fff;cursor:pointer;font-weight:900}' +
    '#admin-menu .adm-x:hover{background:#fff;color:#000}' +
    '#admin-menu .adm-status{padding:5px 10px;font-size:10.5px;letter-spacing:.06em;background:rgba(255,255,255,.045);border-bottom:1px solid rgba(255,255,255,.08);color:#9fe6b5;min-height:24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#admin-menu .adm-status.bad{color:#ff8f8f}' +
    '#admin-menu .adm-tabs{display:flex;gap:4px;padding:7px 8px 0;flex-wrap:wrap}' +
    '#admin-menu .adm-tab{flex:1 1 auto;padding:6px 6px;border:1px solid rgba(255,255,255,.22);border-bottom:none;border-radius:5px 5px 0 0;background:rgba(255,255,255,.04);color:#b9c9e6;font:800 10px Consolas,monospace;letter-spacing:.1em;cursor:pointer}' +
    '#admin-menu .adm-tab.on{background:rgba(120,170,255,.22);color:#fff;border-color:rgba(150,190,255,.6)}' +
    '#admin-menu .adm-body{overflow:auto;padding:9px 10px 12px;flex:1 1 auto;scrollbar-width:thin}' +
    '#admin-menu .adm-pane{display:none}' +
    '#admin-menu .adm-pane.on{display:block}' +
    '#admin-menu .adm-sec{margin:10px 0 5px;font:900 10px Consolas,monospace;letter-spacing:.18em;color:#8fb6ff;text-transform:uppercase;border-bottom:1px solid rgba(120,160,255,.22);padding-bottom:3px}' +
    '#admin-menu .adm-sec:first-child{margin-top:0}' +
    '#admin-menu .adm-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px}' +
    '#admin-menu .adm-grid.g3{grid-template-columns:1fr 1fr 1fr}' +
    '#admin-menu .adm-btn{display:block;width:100%;padding:7px 8px;border:1px solid rgba(160,195,255,.32);border-radius:4px;background:rgba(20,28,46,.75);color:#e8f0ff;font:700 11px Consolas,monospace;text-align:left;cursor:pointer;letter-spacing:.02em}' +
    '#admin-menu .adm-btn:hover{background:#e8f0ff;color:#0a0e18;border-color:#fff}' +
    '#admin-menu .adm-btn.on{background:rgba(90,220,140,.25);border-color:rgba(120,255,170,.7);color:#c9ffdc}' +
    '#admin-menu .adm-btn.danger{border-color:rgba(255,110,110,.55);color:#ffb3b3}' +
    '#admin-menu .adm-btn.danger:hover{background:#ff5a5a;color:#1a0000}' +
    '#admin-menu .adm-btn.good{border-color:rgba(120,255,170,.5);color:#c1ffd6}' +
    '#admin-menu .adm-btn.sm{padding:5px 6px;font-size:10px}' +
    '#admin-menu .adm-row{display:flex;gap:5px;align-items:center;margin:5px 0}' +
    '#admin-menu .adm-row > *{min-width:0}' +
    '#admin-menu input[type=text],#admin-menu input[type=number],#admin-menu select{flex:1 1 auto;padding:6px 7px;border-radius:4px;border:1px solid rgba(160,195,255,.35);background:#070b14;color:#eaf2ff;font:600 11px Consolas,monospace;outline:none;min-width:0}' +
    '#admin-menu input:focus,#admin-menu select:focus{border-color:#8fb6ff}' +
    '#admin-menu .adm-chk{display:inline-flex;align-items:center;gap:4px;padding:4px 6px;border:1px solid rgba(160,195,255,.25);border-radius:4px;background:rgba(20,28,46,.5);font-size:10.5px;cursor:pointer;user-select:none}' +
    '#admin-menu .adm-chk input{accent-color:#6f9fff}' +
    '#admin-menu .adm-note{font-size:10px;color:#8fa3c7;line-height:1.45;margin:4px 0}' +
    '#admin-menu .adm-kv{font-size:10.5px;color:#b9c9e6;line-height:1.55;white-space:pre-wrap;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:4px;padding:6px 8px;margin:5px 0}' +
    '#admin-menu .adm-u{display:flex;align-items:center;gap:6px;padding:5px 6px;border:1px solid rgba(255,255,255,.1);border-radius:4px;margin:4px 0;cursor:pointer;background:rgba(255,255,255,.025)}' +
    '#admin-menu .adm-u:hover{border-color:#8fb6ff;background:rgba(120,170,255,.12)}' +
    '#admin-menu .adm-u b{color:#fff}' +
    '#admin-menu .adm-u small{color:#93a8c9;font-size:9.5px;margin-left:auto;text-align:right;white-space:nowrap}' +
    '#admin-menu .adm-pill{display:inline-block;padding:1px 5px;border-radius:3px;font-size:9px;font-weight:800;background:rgba(120,170,255,.25);margin-left:4px}' +
    '#admin-menu .adm-pill.lock{background:rgba(255,90,90,.3);color:#ffb8b8}' +
    '#admin-menu .adm-pill.admin{background:rgba(255,210,90,.28);color:#ffe6a8}' +
    '#admin-toggle{position:fixed;bottom:10px;right:10px;z-index:2147483500;padding:8px 12px;background:#fff;color:#000;border:1px solid #fff;border-radius:4px;font:900 12px Consolas,monospace;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.55);letter-spacing:.06em}' +
    '#admin-toggle:hover{background:#dbe8ff}' +
    /* never hide the admin entry/console under the unplug blackout (blackout is z 2147483200, end-unplug-lock is z 2147483000) */
    'body.unplugged #admin-toggle,body.re-unplug-blackout #admin-toggle{display:block}' +
    'body.unplugged #admin-menu.on,body.re-unplug-blackout #admin-menu.on{display:flex}' +
    '#admin-menu .adm-ip-row{display:flex;align-items:center;gap:6px;padding:5px 6px;border:1px solid rgba(255,255,255,.1);border-radius:4px;margin:4px 0;background:rgba(255,255,255,.025)}' +
    '#admin-menu .adm-ip-row b{color:#fff}' +
    '#admin-menu .adm-ip-row small{color:#93a8c9;font-size:9.5px;margin-left:auto;text-align:right;white-space:nowrap}' +
    'body.admin-open #hint,body.admin-open #prompt{opacity:0!important;pointer-events:none!important}';
  (document.head || document.head).appendChild(st);
  document.body.appendChild(menu);

  function chk(id, label) { return '<label class="adm-chk"><input type="checkbox" id="' + id + '" />' + label + '</label>'; }
  menu.innerHTML =
    '<div class="adm-head"><span>⚙ ADMIN CONSOLE</span><span class="adm-who" id="adm-who"></span><button class="adm-x" data-act="close">✕</button></div>' +
    '<div class="adm-status" id="adm-status">READY</div>' +
    '<div class="adm-tabs">' +
    '<button class="adm-tab on" data-tab="player">PLAYER</button><button class="adm-tab" data-tab="story">STORY</button><button class="adm-tab" data-tab="cheats">CHEATS</button><button class="adm-tab" data-tab="users">USERS</button><button class="adm-tab" data-tab="meta">META</button>' +
    '</div>' +
    '<div class="adm-body">' +
    // ---------------- PLAYER ----------------
    '<div class="adm-pane on" data-pane="player">' +
      '<div class="adm-sec">Local player</div>' +
      '<div class="adm-grid">' +
        '<button class="adm-btn" data-act="god" id="adm-b-god">🛡 GOD MODE: OFF</button>' +
        '<button class="adm-btn" data-act="fly" id="adm-b-fly">🪽 FLY: OFF</button>' +
        '<button class="adm-btn" data-act="noclip" id="adm-b-noclip">👻 NOCLIP: OFF</button>' +
        '<button class="adm-btn" data-act="heal">❤️ HEAL + REVIVE</button>' +
        '<button class="adm-btn" data-act="haki">🌊 CONQUEROR\'S HAKI</button>' +
        '<button class="adm-btn" data-act="dealer">🕶 SPAWN DEALER</button>' +
        '<button class="adm-btn" data-act="jackpot">🎰 JACKPOT FX</button>' +
        '<button class="adm-btn" data-act="textglitch">👁 TEXT GLITCH</button>' +
        '<button class="adm-btn" data-act="peta">🐾 PETA CUTSCENE</button>' +
        '<button class="adm-btn" data-act="drugs_fill">💊 FILL DRUG STASH</button>' +
      '</div>' +
      '<div class="adm-sec">Money</div>' +
      '<div class="adm-row"><input type="number" id="adm-money-amt" value="10000" step="1000" /><button class="adm-btn sm" data-act="money_apply" style="width:auto">GIVE $</button><button class="adm-btn sm" data-act="money_zero" style="width:auto">SET $0</button></div>' +
      '<div class="adm-note">Signed in: server wallet via /admin/money. Guest: local wallet.</div>' +
      '<div class="adm-sec">Teleport</div>' +
      '<div class="adm-row"><select id="adm-tp"></select><button class="adm-btn sm" data-act="tp_go" style="width:auto">GO</button></div>' +
      '<div class="adm-row"><button class="adm-btn sm" data-act="casino_enter">🎲 ENTER CASINO (as guest)</button><button class="adm-btn sm" data-act="casino_exit">🚪 EXIT CASINO</button></div>' +
    '</div>' +
    // ---------------- STORY ----------------
    '<div class="adm-pane" data-pane="story">' +
      '<div class="adm-sec">Story stage selector</div>' +
      '<div class="adm-note">Pick any stage and hit LAUNCH. Ends of the finale require a clear arena, so finale/void states are cleaned up first. Use ABORT if a stage wedges.</div>' +
      '<div class="adm-row"><select id="adm-stage"></select></div>' +
      '<div class="adm-row"><button class="adm-btn good" data-act="stage_go">▶ LAUNCH STAGE</button><button class="adm-btn danger" data-act="stage_abort">■ ABORT CURRENT</button></div>' +
      '<div class="adm-sec">Live stage status</div>' +
      '<div class="adm-kv" id="adm-stage-now">—</div>' +
    '</div>' +
    // ---------------- CHEATS ----------------
    '<div class="adm-pane" data-pane="cheats">' +
      '<div class="adm-sec">Speed / jump / time</div>' +
      '<div class="adm-row"><select id="adm-speed"><option value="1">speed ×1</option><option value="0.5">speed ×0.5</option><option value="2">speed ×2</option><option value="4">speed ×4</option><option value="8">speed ×8</option></select><span class="adm-note" style="margin:0">MOVE</span></div>' +
      '<div class="adm-row"><select id="adm-jump"><option value="1">jump ×1</option><option value="1.5">jump ×1.5</option><option value="2">jump ×2</option><option value="4">jump ×4</option></select><span class="adm-note" style="margin:0">JUMP</span></div>' +
      '<div class="adm-row"><select id="adm-time"><option value="1">time ×1</option><option value="0.1">slow-mo ×0.1</option><option value="0.25">slow-mo ×0.25</option><option value="0.5">slow-mo ×0.5</option><option value="2">fast ×2</option></select><span class="adm-note" style="margin:0">TIME</span></div>' +
      '<div class="adm-row"><button class="adm-btn sm good" data-act="cheat_apply">APPLY CHEAT SETTINGS</button><button class="adm-btn sm" data-act="cheat_reset">RESET (×1)</button></div>' +
      '<div class="adm-sec">World / corruption</div>' +
      '<div class="adm-grid g3">' +
        '<button class="adm-btn sm" data-act="corrupt_stage" data-val="0">STAGE 0</button><button class="adm-btn sm" data-act="corrupt_stage" data-val="1">STAGE 1</button><button class="adm-btn sm" data-act="corrupt_stage" data-val="2">STAGE 2</button>' +
        '<button class="adm-btn sm" data-act="corrupt_stage" data-val="3">STAGE 3</button><button class="adm-btn sm" data-act="corrupt_stage" data-val="4">STAGE 4</button><button class="adm-btn sm" data-act="corrupt_fire" data-val="prop">GLITCH PROP</button>' +
        '<button class="adm-btn sm" data-act="corrupt_fire" data-val="light">FLICKER</button><button class="adm-btn sm" data-act="corrupt_fire" data-val="whisper">WHISPER</button><button class="adm-btn sm" data-act="corrupt_reset">RESET</button>' +
      '</div>' +
      '<div class="adm-kv" id="adm-corrupt-info">—</div>' +
      '<div class="adm-sec">Quick toggles</div>' +
      '<div class="adm-grid">' +
        '<button class="adm-btn" data-act="meta_toggle" data-field="classicUI" id="adm-b-classic">CLASSIC UI</button>' +
        '<button class="adm-btn" data-act="meta_toggle" data-field="jazzyWhiteEyes" id="adm-b-eyes">WHITE EYES</button>' +
        '<button class="adm-btn" data-act="meta_toggle" data-field="star" id="adm-b-star">STAR BADGE</button>' +
        '<button class="adm-btn" data-act="meta_toggle" data-field="simDone" id="adm-b-simdone">SIM DONE (corrupt)</button>' +
      '</div>' +
    '</div>' +
    // ---------------- USERS ----------------
    '<div class="adm-pane" data-pane="users">' +
      '<div class="adm-sec">Target account (any username)</div>' +
      '<div class="adm-row"><input type="text" id="adm-user-name" placeholder="username (e.g. xeti)" autocomplete="off" spellcheck="false" /><button class="adm-btn sm" data-act="users_refresh" style="width:auto">⟳ RELOAD</button></div>' +
      '<div class="adm-row" style="flex-wrap:wrap;gap:4px">' + TROPHY_KEYS.map((k) => chk('adm-ut-' + k, TROPHY_LABEL[k])).join('') + '</div>' +
      '<div class="adm-row"><button class="adm-btn sm good" data-act="user_trophies_set">SET TROPHIES</button><button class="adm-btn sm" data-act="user_unban">🔓 UNBAN UNPLUG</button><button class="adm-btn sm danger" data-act="user_lock">🔒 LOCK UNPLUG</button></div>' +
      '<div class="adm-row"><select id="adm-user-ending"><option value="">ending: none</option><option value="letbe">ending: let things be</option><option value="antivirus">ending: antivirus</option><option value="unplugged">ending: unplugged (LOCK)</option></select><button class="adm-btn sm" data-act="user_ending_set" style="width:auto">SET ENDING</button></div>' +
      '<div class="adm-row"><input type="number" id="adm-user-amt" value="10000" step="1000" /><button class="adm-btn sm" data-act="user_money_add" style="width:auto">±$</button></div>' +
      '<div class="adm-row"><button class="adm-btn sm" data-act="user_role_admin">MAKE ADMIN</button><button class="adm-btn sm" data-act="user_role_user">DEMOTE TO USER</button></div>' +
      '<div class="adm-row"><input type="number" id="adm-user-xp" value="0" step="500" /><button class="adm-btn sm" data-act="user_xp_set" style="width:auto">SET XP</button></div>' +
      '<div class="adm-row"><button class="adm-btn sm danger" data-act="user_reset">RESET PROGRESS (keep star)</button></div>' +
      '<div class="adm-row"><button class="adm-btn sm" data-act="user_clearip">RELEASE TARGET IP LOCKS</button></div>' +
      '<div class="adm-row"><label class="adm-chk"><input type="checkbox" id="adm-user-star" />STAR</label><label class="adm-chk"><input type="checkbox" id="adm-user-classic" />CLASSIC UI</label><label class="adm-chk"><input type="checkbox" id="adm-user-eyes" />WHITE EYES</label><button class="adm-btn sm" data-act="user_meta_set" style="width:auto">SET FLAGS</button></div>' +
      '<div class="adm-note">Server changes apply immediately on the server; the target sees them on their next sync / re-login. Changes to your own account apply right away. RESET preserves an existing UNPLUG lock; UNBAN clears the account flag + meta and releases that account\'s IP locks.</div>' +
      '<div class="adm-sec">Accounts</div>' +
      '<div id="adm-user-list" class="adm-note">Press RELOAD to load accounts.</div>' +
    '</div>' +
    // ---------------- META ----------------
    '<div class="adm-pane" data-pane="meta">' +
      '<div class="adm-sec">Local account / guest meta</div>' +
      '<div class="adm-kv" id="adm-meta-info">—</div>' +
      '<div class="adm-row" style="flex-wrap:wrap;gap:4px">' + TROPHY_KEYS.map((k) => chk('adm-mt-' + k, TROPHY_LABEL[k])).join('') + '</div>' +
      '<div class="adm-row"><button class="adm-btn sm" data-act="meta_trophies_apply">APPLY TROPHIES</button><button class="adm-btn sm good" data-act="meta_all">UNLOCK ALL</button><button class="adm-btn sm danger" data-act="meta_clear">CLEAR ALL</button></div>' +
      '<div class="adm-row"><select id="adm-meta-ending"><option value="">ending: none</option><option value="letbe">ending: let things be</option><option value="antivirus">ending: antivirus</option><option value="unplugged">ending: unplugged (LOCK)</option></select><button class="adm-btn sm" data-act="meta_ending_apply" style="width:auto">SET ENDING</button></div>' +
      '<div class="adm-sec">Unplug lock</div>' +
      '<div class="adm-note">UNPLUG is a permanent lock for the account/device. Admins can lift it here or remotely for any username in the USERS tab. The admin console stays accessible above the blackout.</div>' +
      '<div class="adm-kv" id="adm-unplug-status">—</div>' +
      '<div class="adm-row"><button class="adm-btn good" data-act="meta_unplug_remove">🔓 REMOVE UNPLUG LOCK (LOCAL + SERVER)</button></div>' +
      '<div class="adm-row"><button class="adm-btn sm danger" data-act="meta_unplug_lock">🔒 APPLY UNPLUG LOCK (LOCAL)</button></div>' +
      '<div class="adm-sec">IP locks (backup)</div>' +
      '<div class="adm-row"><button class="adm-btn sm" data-act="ip_refresh">⟳ LOAD LOCK STATUS / IP LOCKS</button><button class="adm-btn sm danger" data-act="ip_clear_all">CLEAR ALL IP LOCKS</button></div>' +
      '<div id="adm-ip-list" class="adm-note">Press LOAD LOCK STATUS / IP LOCKS.</div>' +
      '<div class="adm-sec">Progress reset</div>' +
      '<div class="adm-row"><button class="adm-btn sm danger" data-act="meta_reset">RESET ALL PROGRESS (keeps star)</button><button class="adm-btn sm danger" data-act="meta_reset_unlock">RESET + CLEAR ENDING</button></div>' +
      '<div class="adm-row"><button class="adm-btn sm" data-act="meta_reset_meta">FACTORY DEFAULT META</button></div>' +
    '</div>' +
    '</div>';
  // populate teleport + stage selects
  try {
    const tpSel = $c('adm-tp');
    TELEPORTS.forEach((t, i) => { const o = document.createElement('option'); o.value = String(i); o.textContent = t[0]; tpSel.appendChild(o); });
    const stgSel = $c('adm-stage'); const groups = {};
    STAGES.forEach((s) => {
      if (!groups[s[0]]) { const g = document.createElement('optgroup'); g.label = s[0]; stgSel.appendChild(g); groups[s[0]] = g; }
      const o = document.createElement('option'); o.value = s[1]; o.textContent = s[2]; groups[s[0]].appendChild(o);
    });
    const mtSel = $c('adm-meta-ending'), utSel = $c('adm-user-ending');
    if (mtSel) mtSel.value = ''; if (utSel) utSel.value = '';
  } catch (e) { }

  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'admin-toggle'; toggleBtn.textContent = '⚙ ADMIN';
  toggleBtn.title = 'Admin console (`)';
  document.body.appendChild(toggleBtn);

  let menuOpen = false;
  function setStatus(txt, ok) {
    const el = $c('adm-status'); if (!el) return; el.textContent = String(txt || ''); el.classList.toggle('bad', ok === false);
  }
  function openMenu() {
    if (menuOpen) return;
    menuOpen = true; menu.classList.add('on');
    try { document.body.classList.add('admin-open'); } catch (e) { }
    try { if (W.__sbxApi && !(W.__sbx && W.__sbx.cursor)) W.__sbxApi.cursorOn(); } catch (e) { }
    try { if (typeof W.__errAdminSync === 'function') W.__errAdminSync(); } catch (e) { }
    refreshMetaUI(); refreshStatusLine();
    if (serverOn() && ($c('adm-user-list').textContent || '').indexOf('Press') >= 0) refreshUsers();
    if (serverOn()) { try { refreshUnplugStatus(); refreshIpLocks(); } catch (e) { } }
  }
  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false; menu.classList.remove('on');
    try { document.body.classList.remove('admin-open'); } catch (e) { }
    try { if (W.__sbxApi && W.__sbx && W.__sbx.cursor) W.__sbxApi.cursorOff(); } catch (e) { }
    try { if (typeof keys !== 'undefined') for (const k in keys) keys[k] = false; } catch (e) { }
  }
  W.__adminOpen = () => menuOpen;
  function toggleMenuAdmin() { if (menuOpen) closeMenu(); else openMenu(); }

  function updateMenuVisibility() {
    const a = isAdmin();
    toggleBtn.style.display = a ? 'block' : 'none';
    if (!a) { try { closeMenu(); } catch (e) { } }
    try { if (typeof W.__errAdminSync === 'function') W.__errAdminSync(); } catch (e) { }
    try { const w = $c('adm-who'); if (w) { const cs = W.__casino && W.__casino.CS; w.textContent = (cs && cs.user ? '@' + cs.user.username + ' · ' + (cs.role || 'user') : 'not signed in') + (serverOn() ? ' · online' : ' · offline'); } } catch (e) { }
  }
  toggleBtn.onclick = () => { if (!isAdmin()) return; toggleMenuAdmin(); };

  /* ---------------- helpers ---------------- */
  function metaState() { try { return (W.__meta && W.__meta.state) ? W.__meta.state() : null; } catch (e) { return null; } }
  function adminCleanupForTeleport() {
    // leave active story/boss/ending/casino states cleanly before moving the player
    try { if (W.__theOne && W.__theOne.active && W.__theOne.active()) { if (typeof W.__theOne.restoreWorld === 'function') W.__theOne.restoreWorld(); else if (typeof W.__theOne.stop === 'function') W.__theOne.stop(); } } catch (e) { }
    try { if (W.__void && W.__void.state && W.__void.state().active && typeof W.__voidCleanup === 'function') W.__voidCleanup(true); } catch (e) { }
    try { if (W.__ending && W.__ending.state && W.__ending.state().active) { if (typeof W.__ending.abort === 'function') W.__ending.abort(); else if (W.__ending.debug && W.__ending.debug.finishAntivirus) W.__ending.debug.finishAntivirus(); } } catch (e) { }
    try { if (W.__bedSleep && W.__bedSleep.state) { const bs = W.__bedSleep.state(); if (bs && (bs.busy || bs.midnight) && typeof W.__bedSleep.restore === 'function') W.__bedSleep.restore(); } } catch (e) { }
    try { if (W.__gladiatorStory && W.__gladiatorStory.state && W.__gladiatorStory.state().active && typeof W.__gladiatorStory.end === 'function') W.__gladiatorStory.end(); } catch (e) { }
    try { const d4 = W.__d4Stage; if (d4 && (d4.active || (typeof d4.cutActive === 'function' && d4.cutActive()))) { if (typeof d4.stop === 'function') d4.stop(); } } catch (e) { }
    try { const bs = W.__bossStage; if (bs && bs.active && typeof bs.stop === 'function') bs.stop(); } catch (e) { }
    try { const jb = W.__jazzyBoss; if (jb && jb.state && jb.state().active) { if (typeof jb.stop === 'function') jb.stop(); else if (jb.debug && typeof jb.debug.abort === 'function') jb.debug.abort(); } } catch (e) { }
    try { const pt = W.__peta; if (pt && pt.state && pt.state().active && typeof pt.abort === 'function') pt.abort(); } catch (e) { }
    try { const Sm = W.__sim, S = Sm && Sm.S; if (S && S.phase && S.phase !== 'off') { if (typeof Sm.abort === 'function') Sm.abort(); else if (typeof Sm.exit === 'function') Sm.exit(); } } catch (e) { }
    try { const CS = W.__casino && W.__casino.CS; if (CS) { if (CS.inCasino || CS.inMine) { if (W.__casino && typeof W.__casino.exit === 'function') W.__casino.exit(); } if (CS.modal && typeof CS.casCloseModal === 'function') { try { CS.casCloseModal(); } catch (e) { } } } } catch (e) { }
    try { if (W.__screen && typeof W.__screen.exit === 'function') W.__screen.exit(true); } catch (e) { }
  }
  function adminSetPose(x, z, yaw, pitch) {
    const nx = Number(x), nz = Number(z);
    if (!isFinite(nx) || !isFinite(nz)) { setStatus('TELEPORT FAILED: INVALID POSITION', false); return false; }
    let nyaw = Number(yaw), npitch = Number(pitch);
    if (yaw == null || !isFinite(nyaw)) nyaw = (typeof player !== 'undefined' && isFinite(player.yaw)) ? player.yaw : 0;
    if (pitch == null || !isFinite(npitch)) npitch = 0;
    try { adminCleanupForTeleport(); } catch (e) { }
    try {
      if (typeof seated !== 'undefined' && seated) { try { standUp(); } catch (e) { } }
      try { for (const k in keys) keys[k] = false; } catch (e) { }
      try { if (typeof TOUCH === 'object' && TOUCH) { TOUCH.joyX = 0; TOUCH.joyY = 0; TOUCH.run = false; TOUCH.joyActive = false; } } catch (e) { }
      try { if (typeof MOVE === 'object' && MOVE) { MOVE.rollT = 0; MOVE.blocking = false; MOVE.stunT = 0; } } catch (e) { }
      player.x = nx; player.z = nz; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
      player.yaw = nyaw; player.pitch = npitch;
      if (typeof yVis !== 'undefined') yVis = 0;
      if (typeof sitBlend !== 'undefined') sitBlend = 0;
      try { if (typeof tpResetCam === 'function') tpResetCam(); } catch (e) { }
      try { if (typeof retroCamReset === 'function') retroCamReset(); } catch (e) { }
      // call the real global part_03 applyPose() (takes no args; reads player fields)
      if (typeof applyPose === 'function') { try { applyPose(); } catch (e) { console.warn('[admin] applyPose', e); } }
    } catch (e) {
      setStatus('TELEPORT FAILED: ' + String((e && e.message) || e).toUpperCase().slice(0, 120), false);
      return false;
    }
    setStatus('TELEPORTED', true);
    return true;
  }
  function curMaxHp() { let mh = 300; try { if (typeof maxHp === 'function') mh = maxHp(); else if (typeof maxHpVal === 'function') mh = maxHpVal(); } catch (e) { } return mh || 300; }
  function healPlayer() {
    try {
      if (typeof FIGHT !== 'undefined' && FIGHT) {
        if (typeof resetSelf === 'function') { try { resetSelf(); } catch (e) { } }
        FIGHT.hp = curMaxHp(); FIGHT.dead = false; FIGHT.downed = false;
        if (typeof FIGHT.hp === 'number') FIGHT.hp = curMaxHp();
      }
    } catch (e) { }
    try { if (W.__theOne && W.__theOne.active && W.__theOne.active()) { W.__theOne.debug.setHp(9999); if (W.__theOne.state().mode === 'fail') W.__theOne.debug.respawn(); } } catch (e) { }
  }
  function localMoney(amt) {
    try { const M = W.__casino && W.__casino.M; if (!M) return false; M.money = Math.max(0, (Math.round(+M.money) || 0) + Math.round(amt)); if (M.money > (M.peak || 0)) M.peak = M.money; const CS = W.__casino.CS; try { if (CS.casPersist) CS.casPersist(); if (CS.casHud) CS.casHud(); } catch (e) { } return true; } catch (e) { return false; }
  }
  async function moneyApply(amt) {
    amt = Math.round(+amt || 0); if (!amt) return;
    if (serverOn() && selfName()) {
      const rr = await adminUser(selfName(), 'money', { amount: amt });
      if (rr && rr.ok) { toast((amt > 0 ? '+' : '') + '$' + Math.abs(amt).toLocaleString() + ' (SERVER)', true); return; }
    }
    if (localMoney(amt)) { setStatus((amt > 0 ? '+' : '') + '$' + Math.abs(amt).toLocaleString() + ' (LOCAL)', true); toast((amt > 0 ? '+' : '') + '$' + Math.abs(amt).toLocaleString(), true); }
  }
  function toggleFlag(field) {
    try { const m = metaState(); if (!m) return; let val; if (field === 'classicUI') val = !m.classicUI; else if (field === 'jazzyWhiteEyes') val = !m.jazzyWhiteEyes; else if (field === 'star') val = !m.star; else if (field === 'simDone') val = !m.simDone; const patch = {}; patch[field] = val; W.__meta.admin.set(patch); setStatus(field.toUpperCase() + ': ' + (val ? 'ON' : 'OFF'), true); refreshMetaUI(); } catch (e) { setStatus('TOGGLE FAILED', false); }
  }
  function localLockVisualClear() {
    try { if (typeof W.__unplugCacheClear === 'function') W.__unplugCacheClear(); else localStorage.removeItem('room3d-unplug-v1'); } catch (e) { }
    try { if (typeof W.__unplugBlackout === 'function') W.__unplugBlackout(false); } catch (e) { }
    try { if (W.__ending && typeof W.__ending.applyLock === 'function') W.__ending.applyLock(); } catch (e) { }
  }
  function localLockVisualSet(user) {
    try { if (typeof W.__unplugCacheSet === 'function') W.__unplugCacheSet(user || selfName() || '1'); else localStorage.setItem('room3d-unplug-v1', String(user || '1')); } catch (e) { }
    try { if (typeof W.__unplugBlackout === 'function') W.__unplugBlackout(true); } catch (e) { }
  }
  function escAdmin(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function renderUnplugStatusLine(st) {
    const el = $c('adm-unplug-status'); if (!el) return;
    if (!st) { el.textContent = 'account lock: (press LOAD LOCK STATUS / IP LOCKS)'; return; }
    let cacheOn = false; try { cacheOn = !!(W.__unplugCached && W.__unplugCached()); } catch (e) { }
    el.textContent = 'unplug status: ' + (st.locked ? ('LOCKED (' + (st.source || 'unknown') + ')') : 'UNLOCKED') +
      '\nrole: ' + (st.role || '—') + '   user: @' + (st.username || '—') +
      '\nlocal blackout cache: ' + (cacheOn ? 'ON' : 'off') + '   blackout: ' + ((W.__unplugBlackoutActive && W.__unplugBlackoutActive()) ? 'ACTIVE' : 'off');
  }
  async function refreshUnplugStatus() {
    if (!serverOn()) { renderUnplugStatusLine({ locked: false, source: null, role: 'offline', username: '' }); return null; }
    try {
      const rr = await casApi().req('GET', '/unplug/status');
      if (rr && rr.ok && rr.data) { renderUnplugStatusLine(rr.data); return rr.data; }
    } catch (e) { }
    return null;
  }
  async function refreshIpLocks() {
    const box = $c('adm-ip-list'); if (!box) return;
    if (!serverOn()) { box.textContent = 'Offline — server admin required for IP locks.'; return; }
    box.textContent = 'Loading…';
    try {
      const rr = await casApi().req('GET', '/admin/unplug-ips');
      if (!rr || !rr.ok) { box.textContent = 'Failed: ' + ((rr && rr.err) || 'error'); setStatus('IP LOCKS: ' + ((rr && rr.err) || 'FAILED').toUpperCase(), false); return; }
      const ips = (rr.data && rr.data.ips) || [];
      if (!ips.length) { box.textContent = 'No active IP locks.'; return; }
      box.innerHTML = '';
      for (const it of ips) {
        const dt = it.createdAt || it.created_at || 0;
        const when = dt ? new Date(dt).toLocaleString() : '—';
        const hash = it.hash || it.ipHash || it.ip_hash || '';
        const row = document.createElement('div'); row.className = 'adm-ip-row';
        row.innerHTML = '<b>' + escAdmin(it.masked || it.ipMasked || it.ip_masked || 'unknown') + '</b>' +
          '<span class="adm-pill lock">IP LOCK</span>' +
          '<small>' + (it.username ? '@' + escAdmin(it.username) + ' · ' : 'guest · ') + escAdmin(when) + '</small>' +
          '<button class="adm-btn sm danger" data-act="ip_clear" data-hash="' + escAdmin(hash) + '" style="width:auto;margin-left:5px">CLEAR</button>';
        box.appendChild(row);
      }
      setStatus('IP LOCKS: ' + ips.length + ' ACTIVE', true);
    } catch (e) { box.textContent = 'Failed: ' + String((e && e.message) || e); }
  }
  async function syncSelfLockFromServer() {
    if (!serverOn()) return null;
    try {
      const rr = await casApi().req('GET', '/unplug/status');
      if (!rr || !rr.ok || !rr.data) return null;
      renderUnplugStatusLine(rr.data);
      if (!rr.data.locked) {
        localLockVisualClear();
        try {
          const m = metaState();
          if (m && m.ending === 'unplugged' && W.__meta && W.__meta.admin) {
            const cur = (W.__casino && W.__casino.M && W.__casino.M.meta) || {};
            W.__meta.admin.applyServerMeta(Object.assign({}, cur, { ending: '' }));
            localLockVisualClear();
          }
        } catch (e) { }
      } else {
        localLockVisualSet(rr.data.username || '1');
      }
      return rr.data;
    } catch (e) { return null; }
  }
  async function adminIpClear(payload) {
    if (!serverOn()) { setStatus('SERVER REQUIRED', false); return { ok: false, err: 'offline' }; }
    let rr;
    try { rr = await casApi().req('POST', '/admin/unplug-ip', payload || {}); }
    catch (e) { rr = { ok: false, err: String((e && e.message) || e) }; }
    if (!rr.ok) { setStatus(('CLEAR IP LOCK FAILED: ' + (rr.err || 'ERROR')).toUpperCase(), false); return rr; }
    setStatus('IP LOCK(S) CLEARED: ' + (((rr.data && rr.data.cleared) || 0)).toString(), true);
    toast('IP LOCK CLEARED', true);
    try { await syncSelfLockFromServer(); } catch (e) { }
    try { refreshIpLocks(); } catch (e) { }
    return rr;
  }
  function localUnplugRemove() {
    try {
      W.__meta.admin.unban();
      localLockVisualClear();
      try { toast('UNPLUG LOCK REMOVED', true); } catch (e) { }
      setStatus('UNPLUG LOCK REMOVED (LOCAL)', true); refreshMetaUI();
      try { syncSelfLockFromServer(); } catch (e) { }
    } catch (e) { setStatus('UNBAN FAILED', false); }
  }
  async function unplugRemove() {
    // server account: lift the lock server-side first (sticky), then apply the server truth locally
    if (serverOn() && selfName()) {
      const rr = await adminUser(selfName(), 'unban', {});
      if (rr && rr.ok) {
        localLockVisualClear();
        try { await syncSelfLockFromServer(); } catch (e) { }
        try { refreshIpLocks(); } catch (e) { }
        try { toast('UNPLUG LOCK REMOVED', true); } catch (e) { }
        return true;
      }
      setStatus('SERVER UNBAN FAILED — REMOVING LOCALLY', false);
    }
    localUnplugRemove(); return true;
  }

  /* ---------------- story stages ---------------- */
  async function abortStage() {
    const done = [];
    try { if (W.__theOne && W.__theOne.active && W.__theOne.active()) { W.__theOne.restoreWorld(); done.push('finale'); } } catch (e) { }
    try { if (W.__void && W.__void.state && W.__void.state().active && W.__voidCleanup) { W.__voidCleanup(true); done.push('void'); } } catch (e) { }
    try { if (W.__ending && W.__ending.state && W.__ending.state().active) { try { if (W.__ending.abort) W.__ending.abort(); else W.__ending.debug.finishAntivirus(); } catch (e) { } done.push('ending'); } } catch (e) { }
    try { if (W.__bedSleep && W.__bedSleep.state) { const bs = W.__bedSleep.state(); if (bs && (bs.busy || bs.midnight)) { W.__bedSleep.restore(); done.push('bed'); } } } catch (e) { }
    try { if (W.__gladiatorStory && W.__gladiatorStory.state().active) { W.__gladiatorStory.end(); done.push('colosseum'); } } catch (e) { }
    try { const d4 = W.__d4Stage; if (d4 && (d4.active || (d4.cutActive && d4.cutActive()))) { try { d4.stop(); } catch (e) { } done.push('d4'); } } catch (e) { }
    try { if (W.__bossStage && W.__bossStage.active) { W.__bossStage.stop(); done.push('prophet'); } } catch (e) { }
    try { { const jb = W.__jazzyBoss; if (jb && jb.state && jb.state().active) { if (jb.stop) jb.stop(); else if (jb.debug && jb.debug.abort) jb.debug.abort(); done.push('jazzy'); } } } catch (e) { }
    try { if (W.__peta && W.__peta.state && W.__peta.state().active) { if (W.__peta.abort) W.__peta.abort(); done.push('peta'); } } catch (e) { }
    try { const Sm = W.__sim, S = Sm && Sm.S; if (S && S.phase && S.phase !== 'off') { if (Sm.abort) Sm.abort(); else if (S.phase === 'idle') Sm.exit(); done.push('sim'); for (let i = 0; i < 30 && S.phase !== 'off'; i++) { await sleep(150); if (S.phase !== 'off') { try { if (S.phase === 'exit') { S.t = Math.max(S.t, 0.96); } else Sm.abort(); } catch (e) { } } } } } catch (e) { }
    try { const CS = W.__casino && W.__casino.CS; if (CS && (CS.inCasino || CS.inMine)) { W.__casino.exit(); done.push('casino'); } } catch (e) { }
    setStatus(done.length ? 'ABORTED: ' + done.join(', ').toUpperCase() : 'NOTHING TO ABORT', true);
    refreshStatusLine();
    return done;
  }
  async function startStage(id) {
    setStatus('LAUNCHING ' + id + '…', true);
    closeMenu();
    await sleep(140);
    // clean conflicting finale / void / bed states unless the chosen stage belongs to them
    if (!/^one_|^end_/.test(id)) { try { if (W.__theOne && W.__theOne.active && W.__theOne.active()) W.__theOne.restoreWorld(); } catch (e) { } }
    if (!/^void_/.test(id)) { try { if (W.__void && W.__void.state && W.__void.state().active && W.__voidCleanup) W.__voidCleanup(true); } catch (e) { } }
    if (!/^bed_/.test(id)) { try { const bs = W.__bedSleep && W.__bedSleep.state(); if (bs && (bs.busy || bs.midnight)) W.__bedSleep.restore(); } catch (e) { } }
    try { const CS = W.__casino && W.__casino.CS; if (CS && (CS.inCasino || CS.inMine) && id !== 'sim_enter') { try { W.__casino.exit(); } catch (e) { } } } catch (e) { }
    let ok = false;
    const sOK = (v) => v !== false;
    try {
      switch (id) {
        case 'glad_ambush': if (!W.__gladiatorStory) break; if (W.__gladiatorStory.state().active) { setStatus('COLOSSEUM ALREADY RUNNING', false); return false; } ok = sOK(W.__gladiatorStory.beginAmbush ? W.__gladiatorStory.beginAmbush() : W.__gladiatorStory.start()); break;
        case 'glad_r1': ok = !!(W.__gladiatorStory && W.__gladiatorStory.startRound(1, false)); break;
        case 'glad_r5': ok = !!(W.__gladiatorStory && W.__gladiatorStory.startRound(5, false)); break;
        case 'glad_r9': ok = !!(W.__gladiatorStory && W.__gladiatorStory.startRound(9, false)); break;
        case 'glad_boss1': ok = !!(W.__gladiatorStory && (W.__gladiatorStory.state().active ? W.__gladiatorStory.setPhase(1) : W.__gladiatorStory.skipToBoss())); break;
        case 'glad_boss2': if (W.__gladiatorStory) { if (!W.__gladiatorStory.state().active) W.__gladiatorStory.skipToBoss(); await sleep(900); ok = sOK(W.__gladiatorStory.setPhase(2)); } break;
        case 'glad_boss3': if (W.__gladiatorStory) { if (!W.__gladiatorStory.state().active) W.__gladiatorStory.skipToBoss(); await sleep(900); ok = sOK(W.__gladiatorStory.setPhase(3)); } break;
        case 'glad_win': if (W.__gladiatorStory) { if (!W.__gladiatorStory.state().active) { W.__gladiatorStory.skipToBoss(); await sleep(1100); } ok = sOK(W.__gladiatorStory.win()); } break;
        case 'prophet': { if (!W.__bossStage) break; try { if (W.__bossStage.active) W.__bossStage.stop(); } catch (e) { } await sleep(180); ok = sOK(W.__bossStage.start()); break; }
        case 'd4_suck': ok = sOK(W.__d4Stage && W.__d4Stage.beginSuck(0)); break;
        case 'd4_fight': ok = sOK(W.__d4Stage && W.__d4Stage.start()); break;
        case 'jazzy_boss': ok = sOK(W.__jazzyBoss && W.__jazzyBoss.start()); break;
        case 'peta': ok = sOK(W.__peta && W.__peta.trigger()); break;
        case 'sim_enter': ok = sOK(W.__sim && W.__sim.enter(0)); break;
        case 'sim_cutscene': if (W.__sim) { const S = W.__sim.S; if (S.phase === 'off') W.__sim.enter(0); if (S.phase === 'enter') S.t = 2.06; await sleep(450); ok = sOK(W.__sim.cutscene()); } break;
        case 'sim_cable': if (W.__sim) { const S = W.__sim.S; if (S.phase === 'off') W.__sim.enter(0); if (S.phase === 'enter') S.t = 2.06; await sleep(450); S.cableUnlocked = true; S.cutDone = true; ok = sOK(W.__sim.cable()); } break;
        case 'sim_exit': if (W.__sim) { const S = W.__sim.S; if (S.phase === 'off') W.__sim.enter(0); if (S.phase === 'enter') S.t = 2.06; await sleep(450); S.cableUnlocked = true; S.cutDone = true; ok = sOK(W.__sim.exit()); } break;
        case 'bed_midnight': ok = sOK(W.__bedSleep && W.__bedSleep.debug && W.__bedSleep.debug.skipToMidnight()); break;
        case 'bed_wake': ok = sOK(W.__bedSleep && W.__bedSleep.wakeMorning()); break;
        case 'void_start': if (W.__voidBegin) { W.__voidBegin(); await sleep(400); if (W.__void && W.__void.skipDark) W.__void.skipDark(); ok = true; } break;
        case 'void_jazzy': if (W.__voidBegin) { W.__voidBegin(); await sleep(250); if (W.__void) { W.__void.skipDark(); W.__void.setPos(0, 2.6); W.__void.poof(); await sleep(300); W.__void.turnToJazzy(); if (W.__void.jazzyNow) W.__void.jazzyNow(); } ok = true; } break;
        case 'one_p1': if (W.__theOne) { try { if (W.__theOne.active && W.__theOne.active()) W.__theOne.restoreWorld(); } catch (e) { } await sleep(220); ok = sOK(W.__theOne.begin()); } break;
        case 'one_p2': if (W.__theOne) { try { if (W.__theOne.active && W.__theOne.active()) W.__theOne.restoreWorld(); } catch (e) { } await sleep(220); W.__theOne.begin(); await sleep(350); W.__theOne.debug.skipIntro(); await sleep(350); ok = sOK(W.__theOne.debug.startPhase2()); } break;
        case 'one_p3': if (W.__theOne) { try { if (W.__theOne.active && W.__theOne.active()) W.__theOne.restoreWorld(); } catch (e) { } await sleep(220); W.__theOne.begin(); await sleep(350); W.__theOne.debug.skipIntro(); await sleep(350); ok = sOK(W.__theOne.debug.startPhase3()); } break;
        case 'one_p4': if (W.__theOne) { try { if (W.__theOne.active && W.__theOne.active()) W.__theOne.restoreWorld(); } catch (e) { } await sleep(220); W.__theOne.begin(); await sleep(350); W.__theOne.debug.skipIntro(); await sleep(350); W.__theOne.debug.startPhase3(); await sleep(450); ok = sOK(W.__theOne.debug.startChoiceStage()); } break;
        case 'end_antivirus': ok = sOK(W.__ending && (W.__ending.antivirus ? W.__ending.antivirus() : W.__ending.choose('antivirus'))); break;
        case 'end_letbe': ok = sOK(W.__ending && (W.__ending.letbe ? W.__ending.letbe() : W.__ending.choose('letbe'))); break;
        case 'end_unplug': ok = sOK(W.__ending && (W.__ending.unplug ? W.__ending.unplug() : W.__ending.choose('unplug'))); break;
      }
    } catch (e) { console.warn('[admin stage]', id, e); ok = false; }
    toast((ok ? 'STAGE: ' : 'STAGE FAILED: ') + id.toUpperCase(), ok);
  }

  /* ---------------- server user list ---------------- */
  async function refreshUsers() {
    const box = $c('adm-user-list'); if (!box) return;
    if (!serverOn()) { box.textContent = 'Offline — sign in on a server account with role admin to manage users.'; return; }
    box.textContent = 'Loading…';
    try {
      const rr = await casApi().req('GET', '/admin/users');
      if (!rr.ok) { box.textContent = 'Failed: ' + (rr.err || 'error'); setStatus('USERS: ' + (rr.err || 'FAILED').toUpperCase(), false); return; }
      const users = (rr.data && rr.data.users) || [];
      if (!users.length) { box.textContent = 'No accounts.'; return; }
      box.innerHTML = '';
      for (const k in USERS) delete USERS[k];
      for (const u of users) {
        try { USERS[String(u.username).toLowerCase()] = u; } catch (e) { }
        const tr = u.trophies || {}; const tcount = TROPHY_KEYS.reduce((n, k) => n + (tr[k] ? 1 : 0), 0);
        const div = document.createElement('div'); div.className = 'adm-u'; div.dataset.act = 'user_pick'; div.dataset.user = u.username;
        const uLocked = !!(u.unplugged || u.ending === 'unplugged');
        const pills = (u.role === 'admin' ? '<span class="adm-pill admin">ADMIN</span>' : '') + (uLocked ? '<span class="adm-pill lock">UNPLUG-LOCKED</span>' : '') + (u.star ? '<span class="adm-pill">★</span>' : '');
        div.innerHTML = '<b>@' + String(u.username).replace(/[<>&]/g, '') + '</b>' + pills + '<small>🎖' + tcount + '/5 · $' + Math.round(u.money || 0).toLocaleString() + (u.ending && u.ending !== 'unplugged' ? ' · ' + u.ending : '') + '</small>';
        box.appendChild(div);
      }
    } catch (e) { box.textContent = 'Failed: ' + (e && e.message || e); }
  }
  function fillUserForm(u) {
    try {
      const nameEl = $c('adm-user-name'); if (nameEl) nameEl.value = u ? ('@' + u.username) : '';
      if (!u) return;
      const tr = u.trophies || {}; TROPHY_KEYS.forEach((k) => { const c = $c('adm-ut-' + k); if (c) c.checked = !!tr[k]; });
      const es = $c('adm-user-ending'); if (es) es.value = (u.ending === 'unplugged' || u.unplugged) ? 'unplugged' : ((u.ending === 'antivirus' || u.ending === 'letbe') ? u.ending : '');
      const st = $c('adm-user-star'); if (st) st.checked = !!u.star;
      const cl = $c('adm-user-classic'); if (cl) cl.checked = !!u.classicUI;
      const ey = $c('adm-user-eyes'); if (ey) ey.checked = !!u.jazzyWhiteEyes;
      const xp = $c('adm-user-xp'); if (xp) xp.value = String(u.xp || 0);
      const uLocked = !!(u.unplugged || u.ending === 'unplugged');
      setStatus('SELECTED @' + u.username + (uLocked ? (' (UNPLUG-LOCKED' + (u.unpluggedIp ? ' · ' + u.unpluggedIp : '') + ')') : ''), true);
    } catch (e) { }
  }
  const USERS = {};
  function targetUser() { const el = $c('adm-user-name'); return el ? String(el.value || '').trim().replace(/^@/, '') : ''; }
  function userTrophiesPayload() { const tr = {}; TROPHY_KEYS.forEach((k) => { const c = $c('adm-ut-' + k); tr[k] = !!(c && c.checked); }); return tr; }

  /* ---------------- live status / meta UI ---------------- */
  function refreshMetaUI() {
    try {
      const m = metaState(); if (!m) return;
      const t = m.trophies || {};
      TROPHY_KEYS.forEach((k) => { const c = $c('adm-mt-' + k); if (c) c.checked = !!t[k]; });
      const es = $c('adm-meta-ending'); if (es && document.activeElement !== es) es.value = (m.ending === 'unplugged' || m.ending === 'antivirus' || m.ending === 'letbe') ? m.ending : '';
      const info = $c('adm-meta-info');
      if (info) info.textContent = 'trophies: ' + TROPHY_KEYS.filter((k) => t[k]).map((k) => TROPHY_LABEL[k]).join(', ') + (TROPHY_KEYS.some((k) => t[k]) ? '' : 'none') + '\nending: ' + (m.ending || 'none') + (m.ending === 'unplugged' ? '  ← PERMANENT LOCK' : '') + '   star: ' + (m.star ? '★' : '—') + '   simDone: ' + (m.simDone ? 'yes' : 'no') + '\nUI: ' + (m.reTheme ? 'REALITY.ENGINE' : 'classic') + '   whiteEyes: ' + (m.jazzyWhiteEyes ? 'yes' : 'no') + '   resetAt: ' + (m.resetAt || 0);
      const B = (id, on, label) => { const b = $c(id); if (b) { b.classList.toggle('on', !!on); if (label) b.textContent = label; } };
      B('adm-b-god', W.__godMode, '🛡 GOD MODE: ' + (W.__godMode ? 'ON' : 'OFF'));
      B('adm-b-fly', W.__flyMode, '🪽 FLY: ' + (W.__flyMode ? 'ON' : 'OFF'));
      B('adm-b-noclip', W.__noclip, '👻 NOCLIP: ' + (W.__noclip ? 'ON' : 'OFF'));
      B('adm-b-classic', m.reTheme, 'CLASSIC UI: ' + (m.reTheme ? 'OFF' : 'ON'));
      B('adm-b-eyes', m.jazzyWhiteEyes, 'WHITE EYES: ' + (m.jazzyWhiteEyes ? 'ON' : 'OFF'));
      B('adm-b-star', m.star, 'STAR BADGE: ' + (m.star ? 'ON' : 'OFF'));
      B('adm-b-simdone', m.simDone, 'SIM DONE (corrupt): ' + (m.simDone ? 'ON' : 'OFF'));
      const sp = $c('adm-speed'), jp = $c('adm-jump'), tm = $c('adm-time');
      if (sp && document.activeElement !== sp) sp.value = String(W.__adminSpeedMul || 1);
      if (jp && document.activeElement !== jp) jp.value = String(W.__adminJumpMul || 1);
      if (tm && document.activeElement !== tm) tm.value = String(W.__adminTimeScale || 1);
      const ci = $c('adm-corrupt-info');
      if (ci) { let cs = null; try { cs = W.__simCorrupt && W.__simCorrupt.state ? W.__simCorrupt.state() : null; } catch (e) { } ci.textContent = cs ? ('corruption: ' + (cs.active ? 'ACTIVE' : 'off') + ' · stage ' + cs.stage + '/4 · satMul ' + cs.satMul + ' · simDone ' + cs.simDone + ' · props ' + cs.props) : 'corruption module not loaded'; }
    } catch (e) { }
  }
  function refreshStatusLine() {
    const el = $c('adm-stage-now'); if (!el) return;
    const lines = [];
    try { const g = W.__gladiatorStory && W.__gladiatorStory.state(); if (g && g.active) lines.push('colosseum: ' + g.mode + ' · round ' + g.round + ' · boss phase ' + g.phase); } catch (e) { }
    try { if (W.__bossStage && W.__bossStage.active) lines.push('prophet: ' + (W.__bossStage.state ? W.__bossStage.state().sub || 'active' : 'active')); } catch (e) { }
    try { if (W.__d4Stage && W.__d4Stage.active) lines.push('d4n1gx-48: ' + (W.__d4Stage.state ? W.__d4Stage.state().sub || 'active' : 'active')); } catch (e) { }
    try { const jb = W.__jazzyBoss && W.__jazzyBoss.state && W.__jazzyBoss.state(); if (jb && jb.active) lines.push('jazzy boss: ' + (jb.sub || 'active')); } catch (e) { }
    try { const S = W.__sim && W.__sim.S; if (S && S.phase && S.phase !== 'off') lines.push('sim: ' + S.phase + (S.mgActive ? ' (minigame r' + (S.mgRound + 1) + ')' : '')); } catch (e) { }
    try { const bs = W.__bedSleep && W.__bedSleep.state(); if (bs && (bs.busy || bs.midnight || bs.mode !== 'awake')) lines.push('bed: ' + bs.mode + (bs.midnight ? ' (midnight)' : '')); } catch (e) { }
    try { const v = W.__void && W.__void.state && W.__void.state(); if (v && v.active) lines.push('void: ' + v.mode); } catch (e) { }
    try { const o = W.__theOne && W.__theOne.state && W.__theOne.state(); if (o && o.active) lines.push('the one: phase ' + o.phase + ' · ' + o.mode + ' · hp ' + o.hp + '/' + o.maxHp + (o.bossMax ? ' · boss ' + o.bossHp + '/' + o.bossMax : '')); } catch (e) { }
    try { const e = W.__ending && W.__ending.state && W.__ending.state(); if (e && e.active) lines.push('ending: ' + e.kind + ' · t ' + e.t); } catch (e) { }
    try { const CS = W.__casino && W.__casino.CS; if (CS && (CS.inCasino || CS.inMine)) lines.push('casino: ' + (CS.inMine ? 'mine' : 'inside')); } catch (e) { }
    el.textContent = lines.length ? lines.join('\n') : 'idle — no story stage active';
  }

  /* ---------------- menu events ---------------- */
  menu.addEventListener('click', async (e) => {
    try {
    const tab = e.target.closest('.adm-tab');
    if (tab) {
      menu.querySelectorAll('.adm-tab').forEach((b) => b.classList.toggle('on', b === tab));
      menu.querySelectorAll('.adm-pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === tab.dataset.tab));
      if (tab.dataset.tab === 'meta' || tab.dataset.tab === 'cheats') refreshMetaUI();
      if (tab.dataset.tab === 'meta' && serverOn()) { try { refreshUnplugStatus(); refreshIpLocks(); } catch (er) { } }
      if (tab.dataset.tab === 'story') refreshStatusLine();
      return;
    }
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'close') { closeMenu(); return; }
    if (act === 'haki') { triggerHaki(); return; }
    if (act === 'god') { W.__godMode = !W.__godMode; toast('GOD MODE ' + (W.__godMode ? 'ON' : 'OFF'), true); refreshMetaUI(); return; }
    if (act === 'fly') { W.__flyMode = !W.__flyMode; if (W.__flyMode) { try { player.onGround = false; } catch (er) { } } toast('FLY ' + (W.__flyMode ? 'ON' : 'OFF'), true); refreshMetaUI(); return; }
    if (act === 'noclip') { W.__noclip = !W.__noclip; toast('NOCLIP ' + (W.__noclip ? 'ON' : 'OFF'), true); refreshMetaUI(); return; }
    if (act === 'heal') { healPlayer(); setStatus('HEALED', true); toast('HEALED', true); return; }
    if (act === 'textglitch') { try { W.__textGlitch && W.__textGlitch.fire(); } catch (er) { } return; }
    if (act === 'peta') { try { W.__peta && W.__peta.trigger(); } catch (er) { } closeMenu(); return; }
    if (act === 'dealer') { try { if (W.__dealer) { const ok = W.__dealer.spawn(); if (!ok && W.__dealer.DEALER) { W.__dealer.DEALER.spawnCd = 0; } setStatus('DEALER SPAWN ' + (ok ? 'OK' : 'REQUESTED'), true); } } catch (er) { } return; }
    if (act === 'jackpot') { try { if (W.__casino && W.__casino.CS && W.__casino.CS.casWinFx) W.__casino.CS.casWinFx(10, 9999); } catch (er) { } return; }
    if (act === 'drugs_fill') { try { const M = W.__casino && W.__casino.M; if (M) { const prevRed = Math.max(0, Math.round(+(M.drugs && M.drugs.redDrink) || 0)); M.drugs = { turbo: 9, moon: 9, demon: 9, redDrink: prevRed, order: ['turbo', 'moon', 'demon'].concat(prevRed > 0 ? ['redDrink'] : []) }; const CS = W.__casino.CS; try { CS.casPersist && CS.casPersist(); } catch (er) { } try { if (W.__consumables && W.__consumables.setRedDrinkCount) W.__consumables.setRedDrinkCount(prevRed); } catch (er) { } try { if (W.__dealer && W.__dealer.renderStash) W.__dealer.renderStash(true); } catch (er) { } toast('DRUG STASH FILLED', true); setStatus('DRUG STASH FILLED', true); } } catch (er) { } return; }
    if (act === 'money_apply') { moneyApply(+($c('adm-money-amt').value || 0)); return; }
    if (act === 'money_zero') { moneyApply(-(W.__casino && W.__casino.M ? (W.__casino.M.money || 0) : 0)); return; }
    if (act === 'tp_go') {
      const i = +($c('adm-tp').value || 0); const fn = TELEPORTS[i] && TELEPORTS[i][1];
      if (fn) {
        let c = null; try { c = fn(); } catch (er) { setStatus('TELEPORT FAILED: ' + String((er && er.message) || er).toUpperCase().slice(0, 100), false); return; }
        if (c && c[0] != null) {
          if (adminSetPose(c[0], c[1], c[2], c[3])) { toast('TELEPORTED: ' + TELEPORTS[i][0].toUpperCase(), true); closeMenu(); }
        } else { closeMenu(); }
      }
      return;
    }
    if (act === 'casino_enter') { closeMenu(); try { W.__casino.enter({ guest: true }); } catch (er) { setStatus('CASINO ENTER FAILED', false); } return; }
    if (act === 'casino_exit') { try { W.__casino.exit(); } catch (er) { } return; }
    if (act === 'stage_go') { const v = $c('adm-stage').value; if (v) startStage(v); return; }
    if (act === 'stage_abort') { abortStage(); return; }
    if (act === 'cheat_apply') {
      W.__adminSpeedMul = Math.max(0.1, +($c('adm-speed').value || 1)); W.__adminJumpMul = Math.max(0.1, +($c('adm-jump').value || 1)); W.__adminTimeScale = Math.max(0.02, +($c('adm-time').value || 1));
      setStatus('CHEATS: speed ×' + W.__adminSpeedMul + ' · jump ×' + W.__adminJumpMul + ' · time ×' + W.__adminTimeScale, true); toast('CHEATS APPLIED', true); return;
    }
    if (act === 'cheat_reset') { W.__adminSpeedMul = 1; W.__adminJumpMul = 1; W.__adminTimeScale = 1; W.__godMode = false; W.__flyMode = false; W.__noclip = false; refreshMetaUI(); setStatus('CHEATS RESET', true); return; }
    if (act === 'corrupt_stage') { try { W.__simCorrupt.setStage(+btn.dataset.val); refreshMetaUI(); setStatus('CORRUPTION STAGE ' + btn.dataset.val, true); } catch (er) { } return; }
    if (act === 'corrupt_fire') { try { W.__simCorrupt.fire(btn.dataset.val); } catch (er) { } return; }
    if (act === 'corrupt_reset') { try { W.__simCorrupt.reset(); refreshMetaUI(); setStatus('CORRUPTION RESET', true); } catch (er) { } return; }
    if (act === 'meta_toggle') { toggleFlag(btn.dataset.field); return; }
    if (act === 'users_refresh') { refreshUsers(); return; }
    if (act === 'user_pick') { const uname = btn.dataset.user || ''; $c('adm-user-name').value = '@' + uname; fillUserForm(USERS[uname.toLowerCase()] || null); setStatus('TARGET: @' + uname, true); return; }
    if (act === 'user_unban') { await adminUser(targetUser(), 'unban', {}); return; }
    if (act === 'user_lock') { await adminUser(targetUser(), 'lock', {}); return; }
    if (act === 'user_clearip') { await adminUser(targetUser(), 'clearip', {}); return; }
    if (act === 'user_trophies_set') { adminUser(targetUser(), 'trophies', { trophies: userTrophiesPayload() }); return; }
    if (act === 'user_ending_set') { adminUser(targetUser(), 'ending', { ending: $c('adm-user-ending').value || '' }); return; }
    if (act === 'user_money_add') { adminUser(targetUser(), 'money', { amount: Math.round(+($c('adm-user-amt').value || 0)) }); return; }
    if (act === 'user_role_admin') { grant(targetUser()); return; }
    if (act === 'user_role_user') { revoke(targetUser()); return; }
    if (act === 'user_xp_set') { adminUser(targetUser(), 'xp', { xp: Math.max(0, Math.round(+($c('adm-user-xp').value || 0))) }); return; }
    if (act === 'user_reset') { adminUser(targetUser(), 'reset', { keepStar: true }); return; }
    if (act === 'user_meta_set') { adminUser(targetUser(), 'meta', { star: !!$c('adm-user-star').checked, classicUI: !!$c('adm-user-classic').checked, jazzyWhiteEyes: !!$c('adm-user-eyes').checked }); return; }
    if (act === 'meta_trophies_apply') { const tr = {}; TROPHY_KEYS.forEach((k) => { const c = $c('adm-mt-' + k); tr[k] = !!(c && c.checked); }); try { W.__meta.admin.set({ trophies: tr }); setStatus('TROPHIES UPDATED', true); } catch (er) { setStatus('TROPHY UPDATE FAILED', false); } refreshMetaUI(); return; }
    if (act === 'meta_all') { try { W.__meta.admin.set({ trophies: { prophet: true, d4: true, sim: true, jazzy: true, red: true } }); setStatus('ALL TROPHIES UNLOCKED', true); toast('ALL TROPHIES UNLOCKED', true); } catch (er) { } refreshMetaUI(); return; }
    if (act === 'meta_clear') { try { W.__meta.admin.set({ trophies: { prophet: false, d4: false, sim: false, jazzy: false, red: false } }); setStatus('TROPHIES CLEARED', true); } catch (er) { } refreshMetaUI(); return; }
    if (act === 'meta_ending_apply') {
      try {
        const ev = $c('adm-meta-ending').value || '';
        W.__meta.admin.set({ ending: ev }); setStatus('ENDING SET', true);
        if (ev === 'unplugged') localLockVisualSet(selfName());
        else { localLockVisualClear(); try { await syncSelfLockFromServer(); } catch (er2) { } }
      } catch (er) { setStatus('ENDING SET FAILED: ' + String((er && er.message) || er).toUpperCase().slice(0, 100), false); }
      refreshMetaUI(); return;
    }
    if (act === 'meta_unplug_remove') { await unplugRemove(); return; }
    if (act === 'meta_unplug_lock') { try { W.__meta.admin.lock(); localLockVisualSet(selfName()); setStatus('UNPLUG LOCK APPLIED (LOCAL)', true); } catch (er) { setStatus('UNPLUG LOCK FAILED', false); } refreshMetaUI(); return; }
    if (act === 'meta_reset') { try { W.__meta.admin.resetProgress(); setStatus('PROGRESS RESET (ANTIVIRUS STYLE)', true); } catch (er) { setStatus('RESET FAILED', false); } refreshMetaUI(); return; }
    if (act === 'meta_reset_unlock') { try { W.__meta.admin.resetProgress(); W.__meta.admin.set({ ending: '', bumpReset: true }); localLockVisualClear(); setStatus('PROGRESS RESET + ENDING CLEARED', true); } catch (er) { setStatus('RESET FAILED', false); } refreshMetaUI(); return; }
    if (act === 'meta_reset_meta') { try { W.__meta.reset(); setStatus('META RESET TO FACTORY DEFAULT', true); } catch (er) { setStatus('META RESET FAILED', false); } refreshMetaUI(); return; }
    if (act === 'ip_refresh') { refreshUnplugStatus(); refreshIpLocks(); return; }
    if (act === 'ip_clear_all') { await adminIpClear({ all: true }); return; }
    if (act === 'ip_clear') { await adminIpClear({ hash: btn.dataset.hash || '' }); return; }
    } catch (er) {
      console.warn('[admin]', er);
      setStatus('ADMIN ACTION FAILED: ' + String((er && er.message) || er).toUpperCase().slice(0, 120), false);
    }
  });
  // keep keyboard events inside admin inputs from reaching game hotkeys
  menu.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]')) {
      try { e.stopPropagation(); } catch (er) { }
    }
  });
  // keyboard toggle: backtick (admin only; no self-grant shortcut); never steals keys while typing in fields/admin console inputs
  W.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]')) return;
    if (!menuOpen) { try { if (typeof W.__uiTyping === 'function' && W.__uiTyping(e)) return; } catch (er) { } }
    if (e.code === 'Backquote' && isAdmin() && !e.repeat) { e.preventDefault(); toggleMenuAdmin(); }
  });

  // periodic refresh while the menu is open + status
  setInterval(() => {
    try { if (!isAdmin()) { updateMenuVisibility(); return; } } catch (e) { }
    if (!menuOpen) return;
    refreshMetaUI(); refreshStatusLine();
    try { const w = $c('adm-who'); const cs = W.__casino && W.__casino.CS; if (w) w.textContent = (cs && cs.user ? '@' + cs.user.username + ' · ' + (cs.role || 'user') : 'not signed in') + (serverOn() ? ' · online' : ' · offline'); } catch (e) { }
  }, 700);

  /* ---------------- frame hook: stun, god, fly, cheats, haki ---------------- */
  let godT = 0;
  frameHooks.push(function (dt) {
    if (Date.now() < stunUntil) { for (const k in keys) keys[k] = false; try { player.vx = 0; player.vz = 0; } catch (e) { } }
    if (menuOpen) { try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { } }
    if (W.__godMode) {
      godT -= dt;
      if (godT <= 0) {
        godT = 0.1;
        try { if (typeof FIGHT !== 'undefined' && FIGHT) { if (FIGHT.dead || FIGHT.downed) { try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { } FIGHT.dead = false; FIGHT.downed = false; } if (typeof FIGHT.hp === 'number') FIGHT.hp = Math.max(FIGHT.hp, curMaxHp()); } } catch (e) { }
        try { if (W.__theOne && W.__theOne.active && W.__theOne.active()) { const s = W.__theOne.state(); if (s.mode === 'fail') W.__theOne.debug.respawn(); else W.__theOne.debug.setHp(9999); } } catch (e) { }
        try { if (typeof D4N !== 'undefined') { } } catch (e) { }
      }
    }
    if (W.__flyMode) {
      try {
        player.onGround = false;
        const up = keys['Space'] ? 5 : ((keys['ShiftLeft'] || keys['ControlLeft'] || keys['KeyC']) ? -5 : 0);
        player.vy = up; if (player.y <= 0 && up <= 0) { player.y = 0; }
        if (player.y > 10) { player.y = 10; player.vy = 0; }
      } catch (e) { }
    }
    if (hakiFx && hakiFx.active) {
      hakiFx.t += dt; const k = Math.min(1, hakiFx.t / 0.35);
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

  W.__admin = {
    isAdmin, grant, revoke, list, triggerHaki, stunPlayer, serverOn,
    open: openMenu, close: closeMenu, toggle: toggleMenuAdmin,
    adminUser, unban: (username) => adminUser(username, 'unban', {}), lock: (username) => adminUser(username, 'lock', {}),
    users: refreshUsers, stages: STAGES.map((s) => ({ group: s[0], id: s[1], label: s[2] })), startStage, abortStage,
    setSpeed: (n) => { W.__adminSpeedMul = +n || 1; return W.__adminSpeedMul; }, setTimeScale: (n) => { W.__adminTimeScale = +n || 1; return W.__adminTimeScale; },
    setJump: (n) => { W.__adminJumpMul = +n || 1; return W.__adminJumpMul; }
  };
})();
