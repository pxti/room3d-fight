/* ================= DEBUG TOOLS: F7 DIAGNOSTIC OVERLAY, ANTI-SOFTLOCK (U), KO SPECTATE, HOST UTILITIES ================= */
(function initDebugTools() {
  /* ---- static config (allocated once) ---- */
  const ROOM_LABEL = { bedroom: 'BEDROOM', living: 'LIVING ROOM', hall: 'HALLWAY', bath: 'BATHROOM', spare: 'GAME ROOM' };
  const ROOM_KEYS = ['bedroom', 'living', 'hall', 'bath', 'spare'];
  const FALLBACK_SAFE = {
    bedroom: [[-0.725, 0.575, -0.24], [-0.6875, -0.3125, -2.18], [1.0625, 0.9, 0.965], [-1.1875, 0.9375, -1.124], [0.0625, -0.875, 2.678]],
    living: [[-2.6875, 5.6875, -1.6], [3.0625, 3.6875, 1.1], [0.6875, 7.3125, 0.2], [3.1875, 7.5625, 2.2], [-1.0625, 5.6875, 1.6]],
    hall: [[5.125, 3.875, -Math.PI / 2], [6.75, 3.875, -Math.PI / 2], [7.775, 3.875, -Math.PI / 2], [5.9375, 3.875, Math.PI / 2]],
    bath: [[12.025, 0.3125, -0.5], [12.6875, 0.0625, 0.2], [11.3125, -0.15, 0.8], [12.225, -0.4, 0.4]],
    spare: [[6.625, 5.375, -0.5], [7.9375, 5.5, 0.7], [7.4375, 6.3125, 2.4]]
  };
  // Prefer the game's own validated spawn spots (already in world units) for each room.
  const SAFE = (typeof SPAWN_ROOMS !== 'undefined' && SPAWN_ROOMS && SPAWN_ROOMS.living) ? {
    bedroom: SPAWN_ROOMS.bedroom.map(s => [s[0], s[1], s[2] || 0]),
    living: SPAWN_ROOMS.living.map(s => [s[0], s[1], s[2] || 0]),
    hall: SPAWN_ROOMS.hall.map(s => [s[0], s[1], s[2] || 0]),
    bath: SPAWN_ROOMS.bath.map(s => [s[0], s[1], s[2] || 0]),
    spare: (SPAWN_ROOMS.spare || []).map(s => [s[0], s[1], s[2] || 0])
  } : FALLBACK_SAFE;
  if (typeof START !== 'undefined' && START && SAFE.bedroom) SAFE.bedroom.push([START.x, START.z, START.yaw || 0]);
  if (typeof BATH_SPAWN !== 'undefined' && BATH_SPAWN && BATH_SPAWN.bathIn && SAFE.bath) SAFE.bath.push([BATH_SPAWN.bathIn.x, BATH_SPAWN.bathIn.z, 0]);

  window.__rules = window.__rules || { friendlyFire: false };

  /* ---- DOM: style + panel + spectate hint (hidden by default; ONLY F7 reveals the panel) ---- */
  const styleEl = document.createElement('style');
  styleEl.id = 'dbg-style';
  styleEl.textContent = `
#dbgpanel{display:none;position:fixed;right:12px;top:12px;width:252px;max-height:calc(100vh - 24px);overflow-y:auto;box-sizing:border-box;pointer-events:auto;z-index:60;padding:9px 10px 10px;border-radius:12px;background:rgba(8,10,16,.84);border:1px solid rgba(140,190,255,.28);box-shadow:0 10px 34px rgba(0,0,0,.45);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#d8e4f5;font:600 10px/1.45 Consolas,"Courier New",monospace;letter-spacing:.02em;user-select:none;-webkit-user-select:none;text-align:left}
#dbgpanel .dbg-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
#dbgpanel .dbg-title{font-size:10px;letter-spacing:.22em;color:#9fc4ff}
#dbgpanel .dbg-x{width:20px;height:20px;border-radius:6px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#cfe0f8;font:700 12px/1 monospace;cursor:pointer;padding:0}
#dbgpanel .dbg-x:hover{background:rgba(255,120,120,.22);border-color:rgba(255,140,140,.5)}
#dbgpanel #dbg-info{margin:0 0 6px;white-space:pre-wrap;word-break:break-word;font:inherit;color:#c9d8ee;line-height:1.5}
#dbgpanel #dbg-btns{display:grid;grid-template-columns:1fr 1fr;gap:4px}
#dbgpanel .dbg-sec{grid-column:1 / -1;margin:5px 0 1px;font-size:8px;letter-spacing:.22em;color:#7f93ad;text-transform:uppercase}
#dbgpanel .dbg-btn{pointer-events:auto;cursor:pointer;padding:5px 4px;border-radius:7px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.055);color:#e3ecfa;font:700 9px/1.2 "Segoe UI",Arial,sans-serif;letter-spacing:.06em;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#dbgpanel .dbg-btn:hover{background:rgba(120,170,255,.2);border-color:rgba(150,200,255,.5)}
#dbgpanel .dbg-btn:active{background:rgba(120,170,255,.34)}
#dbgpanel .dbg-btn.dbg-warn{border-color:rgba(255,160,90,.45);color:#ffd9a8}
#dbgpanel .dbg-btn.dbg-wide{grid-column:1 / -1}
#dbg-ghost{display:none;position:fixed;left:50%;bottom:96px;transform:translateX(-50%);pointer-events:none;z-index:41;padding:7px 16px;border-radius:999px;background:rgba(12,10,17,.7);border:1px solid rgba(255,190,120,.45);color:#ffd9a0;font:700 10px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.22em;white-space:nowrap;text-shadow:0 0 12px rgba(255,170,80,.35)}`;
  document.head.appendChild(styleEl);

  const panel = document.createElement('div');
  panel.id = 'dbgpanel';
  panel.style.display = 'none';
  const hd = document.createElement('div'); hd.className = 'dbg-hd';
  const titleEl = document.createElement('span'); titleEl.className = 'dbg-title'; titleEl.textContent = 'DEBUG · F7';
  const closeBtn = document.createElement('button'); closeBtn.type = 'button'; closeBtn.className = 'dbg-x'; closeBtn.textContent = '×'; closeBtn.title = 'Close (F7)';
  hd.appendChild(titleEl); hd.appendChild(closeBtn);
  const infoEl = document.createElement('pre'); infoEl.id = 'dbg-info';
  const btnGrid = document.createElement('div'); btnGrid.id = 'dbg-btns';
  panel.appendChild(hd); panel.appendChild(infoEl); panel.appendChild(btnGrid);

  const specHint = document.createElement('div');
  specHint.id = 'dbg-ghost';
  specHint.textContent = 'SPECTATING';
  ui.appendChild(panel);
  ui.appendChild(specHint);

  /* ---- mutable state ---- */
  let open = false;
  let dbgLast = 0, dbgAcc = 0, dbgN = 0, dbgUiT = 0, dbgFps = 0;
  let dbgMuted = false;
  let dbgStuckT = 0, dbgStuckFlag = false, dbgStuckToastAt = -99;
  let dbgSpecOn = false, dbgSpecAng = 0, dbgSpecX = 0, dbgSpecZ = 0, dbgSpecY = 0;
  const ORBIT_R = [2.6, 2.1, 1.65, 1.2, 0.85, 0.5];

  const toast = (t) => { if (typeof showToast === 'function') { try { showToast(String(t).slice(0, 60), false); } catch (e) { } } };
  const refresh = () => {
    const rd = dbgAcc, n = dbgN; dbgAcc = 0; dbgN = 0;
    if (rd > 0.08 && n > 0) dbgFps = Math.min(999, Math.round(n / rd));
    if (!open) return;
    let openC = 0; MP.conns.forEach(c => { if (c && c.open) openC++; });
    const rk = roomAt(player.x, player.z);
    const R = FIGHT.round;
    const rules = window.__rules || { friendlyFire: false };
    let s = '';
    s += 'FPS ' + dbgFps + '  CALLS ' + renderer.info.render.calls + '\n';
    s += 'T ' + totalT.toFixed(1) + 's  Q ' + (QUALITY.high ? 'HIGH' : 'LOW') + '  POST ' + (POST.on ? 'ON' : 'OFF') + '\n';
    s += 'NET ' + String(MP.status || '—') + '\n';
    s += 'HOST ' + (MP.isHost ? 'YES' : 'no') + '  conns ' + openC + '/' + MP.conns.size + '  remotes ' + MP.remotes.size + '\n';
    s += 'ROUND ' + R.st + '  t ' + (+R.t).toFixed(1) + '  seq ' + R.seq + '  room ' + (R.room || '—') + (R.winner ? '  win ' + String(R.winner.n || R.winner.i).slice(0, 10) : '') + '\n';
    s += 'ROOM ' + (ROOM_LABEL[rk] || 'OUT OF BOUNDS') + '\n';
    s += 'POS ' + player.x.toFixed(2) + ' ' + player.z.toFixed(2) + '  y ' + player.y.toFixed(2) + '  yaw ' + player.yaw.toFixed(2) + '\n';
    s += 'HP ' + Math.round(FIGHT.hp) + '  dead ' + (FIGHT.dead ? 'YES' : 'no') + '  bots ' + ((typeof BOT !== 'undefined' && BOT && BOT.list) ? BOT.list.length : 0) + (dbgSpecOn ? '  SPECTATING' : '') + '\n';
    s += 'FF ' + (rules.friendlyFire ? 'ON' : 'off') + '  sound ' + (isMuted() ? 'MUTED' : 'on') + (dbgStuckFlag ? '  STUCK!' : '');
    infoEl.textContent = s;
  };

  /* ---- room helpers ---- */
  const roomAt = (x, z) => {
    if (x > -ROOM.hw && x < ROOM.hw && z > -ROOM.hd && z < ROOM.hd) return 'bedroom';
    if (x > LIVING.x1 && x < LIVING.x2 && z > LIVING.z1 && z < LIVING.z2) return 'living';
    if (x > HALL.x1 && x < HALL.x2 && z > HALL.z1 && z < HALL.z2) return 'hall';
    if (x > BATH.x1 && x < BATH.x2 && z > BATH.z1 && z < BATH.z2) return 'bath';
    if (x > SPARE.x1 && x < SPARE.x2 && z > SPARE.z1 && z < SPARE.z2) return 'spare';
    if (z >= ROOM.hd && z <= LIVING.z1 && x > DOOR_WAY.x1 - 0.2 && x < DOOR_WAY.x2 + 0.2) return z < (ROOM.hd + LIVING.z1) / 2 ? 'bedroom' : 'living';
    if (x >= LIVING.x2 - 0.2 && x <= HALL.x1 + 0.2 && z > HALL.z1 && z < HALL.z2) return 'hall';
    return 'outside';
  };
  const isSafe = (x, z) => !hits(x, z, 0) && inWorld(x, z, 0.25);
  const pickSafeIn = (key, px, pz) => {
    const list = SAFE[key]; if (!list) return null;
    let best = null, bd = Infinity;
    for (let i = 0; i < list.length; i++) {
      const sp = list[i];
      if (!isSafe(sp[0], sp[1])) continue;
      const dx = sp[0] - px, dz = sp[1] - pz, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = sp; }
    }
    return best;
  };
  const pickAnySafe = (px, pz) => {
    let best = null, bd = Infinity;
    for (let k = 0; k < ROOM_KEYS.length; k++) {
      const list = SAFE[ROOM_KEYS[k]]; if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const sp = list[i];
        if (!isSafe(sp[0], sp[1])) continue;
        const dx = sp[0] - px, dz = sp[1] - pz, d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = sp; }
      }
    }
    return best;
  };
  const applySpot = (sp) => {
    const x = sp[0], z = sp[1], yaw = sp[2] || 0;
    const R = window.__room;
    if (R && typeof R.setPose === 'function') {
      R.setPose(x, z, yaw, -0.02);                       // resets yVis / seated / sitBlend / velocities
    } else {
      player.x = x; player.z = z; player.yaw = yaw; player.pitch = -0.02;
      player.vx = player.vz = 0; player.y = 0; player.vy = 0; player.onGround = true;
      seated = false; sitBlend = 0; yVis = 0;
      if (typeof applyPose === 'function') applyPose();
    }
    // clear dodge / roll / guard / attack state + held movement keys
    MOVE.blocking = false; MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.guardBreak = 0;
    FIGHT.atk.on = false; FIGHT.atk.t = 0; FIGHT.atk.hitDone = false;
    keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = false;
    keys.ArrowUp = keys.ArrowDown = keys.ArrowLeft = keys.ArrowRight = false;
    keys.KeyQ = false; keys.ShiftLeft = keys.ShiftRight = false; keys.Space = false; keys.KeyX = false;
  };

  /* ---- actions ---- */
  const actTeleport = (name) => {
    let key = String(name == null ? '' : name).toLowerCase().replace(/[\s_-]+/g, '');
    if (key === 'bed' || key === 'room') key = 'bedroom';
    if (key === 'livingroom' || key === 'liv') key = 'living';
    if (key === 'hallway' || key === 'hall') key = 'hall';
    if (key === 'bathroom' || key === 'bath') key = 'bath';
    if (key === 'gameroom' || key === 'spareroom' || key === 'spare') key = 'spare';
    if (!SAFE[key]) { toast('UNKNOWN ROOM · ' + String(name)); return null; }
    const sp = pickSafeIn(key, player.x, player.z) || pickAnySafe(player.x, player.z);
    if (!sp) { toast('NO SAFE SPOT IN ' + ROOM_LABEL[key]); return null; }
    applySpot(sp);
    toast('TELEPORT · ' + ROOM_LABEL[key] + ' ' + sp[0].toFixed(1) + ',' + sp[1].toFixed(1));
    refresh();
    return { room: key, x: sp[0], z: sp[1], yaw: sp[2] || 0, label: ROOM_LABEL[key] };
  };
  const actUnstuck = () => {
    const cur = roomAt(player.x, player.z);
    let sp = SAFE[cur] ? pickSafeIn(cur, player.x, player.z) : null;
    if (!sp) sp = pickAnySafe(player.x, player.z);
    if (!sp) { toast('NO SAFE SPOT'); return null; }
    applySpot(sp);
    dbgStuckT = 0; dbgStuckFlag = false; dbgStuckToastAt = totalT;
    const room = roomAt(sp[0], sp[1]);
    toast('UNSTUCK · ' + (ROOM_LABEL[room] || 'SAFE SPOT'));
    refresh();
    return { x: sp[0], z: sp[1], yaw: sp[2] || 0, room, from: cur };
  };
  const actRespawn = () => {
    if (typeof resetSelf === 'function') { try { resetSelf(); } catch (e) { } }
    const r = actUnstuck();
    toast('RESPAWNED' + (r ? ' · ' + (ROOM_LABEL[r.room] || r.room) : ''));
    refresh();
    return r;
  };
  const actResetRound = () => {
    const host = MP.isHost || (typeof botHostActive === 'function' && botHostActive());
    if (host && typeof hostSetRound === 'function') {
      hostSetRound('idle'); toast('ROUND → IDLE · HOST'); refresh(); return 'host';
    }
    if (typeof applyRound === 'function') {
      applyRound({ st: 'idle', seq: (FIGHT.round.seq || 0) + 1 });
      toast('ROUND → IDLE · LOCAL'); refresh(); return 'local';
    }
    const R = FIGHT.round; R.st = 'idle'; R.t = 0; R.winner = null; R.order = []; R.wpnSpawned = false;
    toast('ROUND → IDLE'); refresh(); return 'direct';
  };
  const actResetProps = () => {
    let did = 0;
    if (typeof window.__resetProps === 'function') { try { window.__resetProps(); did++; } catch (e) { } }
    if (typeof resetProps === 'function') { try { resetProps(); did++; } catch (e) { } }
    if (typeof resetHeal === 'function') { try { resetHeal(); did++; } catch (e) { } }
    else if (window.__extras && typeof window.__extras.resetHeal === 'function') { try { window.__extras.resetHeal(); did++; } catch (e) { } }
    if (typeof clearWeapons === 'function') { try { clearWeapons(); FIGHT.round.wpnSpawned = false; did++; } catch (e) { } }
    toast(did ? 'PROPS RESET' : 'NO PROPS HOOK'); refresh(); return did;
  };
  const actAddBot = () => {
    if (typeof mpNetActive === 'function' && mpNetActive() && !MP.isHost) { toast('ONLY THE HOST CAN ADD BOTS'); return null; }
    const B = window.__bots;
    if (B && typeof B.add === 'function') { const n = B.add(); toast('BOT ADDED · ' + (typeof n === 'number' ? n : '')); refresh(); return n; }
    if (typeof addBot === 'function') { const n = addBot(); toast('BOT ADDED'); refresh(); return n; }
    toast('BOTS API MISSING'); return null;
  };
  const actClearBots = () => {
    const B = window.__bots;
    if (B && typeof B.clear === 'function') { B.clear(); toast('BOTS CLEARED'); refresh(); return true; }
    if (typeof clearBots === 'function') { clearBots(); toast('BOTS CLEARED'); refresh(); return true; }
    toast('BOTS API MISSING'); return false;
  };
  const actSpawnHeal = () => {
    let r = null;
    if (typeof debugSpawnHeal === 'function') r = debugSpawnHeal();
    else if (window.__extras && typeof window.__extras.debugSpawnHeal === 'function') r = window.__extras.debugSpawnHeal();
    toast(r ? 'HEAL BOTTLE SPAWNED' : 'HEAL SPAWN FAILED');
    refresh();
    return r;
  };
  const actSimHit = () => {
    if (typeof applyHit !== 'function') { toast('applyHit MISSING'); return false; }
    const hp0 = FIGHT.hp;
    try { applyHit({ d: 25, i: 'dbg' }); } catch (e) { toast('HIT ERR ' + ((e && e.message) || e)); return false; }
    const d = FIGHT.hp - hp0;
    toast(d ? 'SIM HIT · ' + Math.round(d) + ' HP → ' + Math.round(FIGHT.hp) : 'HIT IGNORED (ROUND NOT LIVE)');
    refresh();
    return d !== 0;
  };
  const isMuted = () => { try { const s = window.__settings; if (s && s.SET && s.SET.v) return !!s.SET.v.muted; } catch (e) { } return dbgMuted; };
  const actToggleSound = () => {
    // prefer the shared settings mute flag when that module exists; otherwise fall back to the audio master gain
    let st = null; try { st = window.__settings; } catch (e) { }
    if (st && st.SET && st.SET.v) {
      const m = !st.SET.v.muted;
      if (typeof st.set === 'function') { try { st.set({ muted: m }); } catch (e) { } }
      else { st.SET.v.muted = m; if (typeof set17ApplyAudio === 'function') { try { set17ApplyAudio(); } catch (e) { } } }
      dbgMuted = m;
      toast(m ? 'SOUND MUTED' : 'SOUND ON');
      refresh();
      return dbgMuted;
    }
    const A = (typeof AUDIO !== 'undefined') ? AUDIO : window.__audio;
    if (!A || !A.master || !A.master.gain) { toast('NO AUDIO BUS'); return null; }
    dbgMuted = !dbgMuted;
    try { A.master.gain.value = dbgMuted ? 0 : 0.9; } catch (e) { }
    toast(dbgMuted ? 'SOUND MUTED' : 'SOUND ON');
    refresh();
    return dbgMuted;
  };
  const actForceEnd = () => {
    const host = MP.isHost || (typeof botHostActive === 'function' && botHostActive());
    if (!host) { toast('NEED HOST OR BOT-HOST'); refresh(); return false; }
    if (typeof hostSetRound !== 'function') { toast('hostSetRound MISSING'); return false; }
    hostSetRound('ended', { winner: null });
    toast('ROUND FORCE-ENDED'); refresh(); return true;
  };
  const actToggleFF = () => {
    window.__rules = window.__rules || { friendlyFire: false };
    window.__rules.friendlyFire = !window.__rules.friendlyFire;
    toast('FRIENDLY FIRE ' + (window.__rules.friendlyFire ? 'ON' : 'OFF'));
    refresh();
    return window.__rules.friendlyFire;
  };

  /* ---- overlay buttons ---- */
  const mkBtn = (label, fn, cls) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dbg-btn' + (cls ? ' ' + cls : '');
    b.textContent = label;
    b.title = label;
    b.addEventListener('click', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      try { b.blur(); } catch (e) { }
      try { fn(); } catch (err) { toast('DBG ERR: ' + ((err && err.message) || err)); }
      refresh();
    });
    return b;
  };
  const addSec = (label) => { const d = document.createElement('div'); d.className = 'dbg-sec'; d.textContent = label; btnGrid.appendChild(d); };
  const addBtnRow = (items) => { for (let i = 0; i < items.length; i++) btnGrid.appendChild(items[i]); };

  addSec('Teleport');
  addBtnRow([
    mkBtn('BEDROOM', () => actTeleport('bedroom')),
    mkBtn('LIVING ROOM', () => actTeleport('living')),
    mkBtn('HALLWAY', () => actTeleport('hall')),
    mkBtn('BATHROOM', () => actTeleport('bath')),
    mkBtn('GAME ROOM', () => actTeleport('spare'))
  ]);
  addSec('Player');
  addBtnRow([
    mkBtn('UNSTUCK', () => actUnstuck(), 'dbg-warn'),
    mkBtn('RESPAWN', () => actRespawn(), 'dbg-warn'),
    mkBtn('RESET ROUND', () => actResetRound()),
    mkBtn('RESET PROPS', () => actResetProps()),
    mkBtn('SPAWN HEALTH BOTTLE', () => actSpawnHeal(), 'dbg-wide'),
    mkBtn('SIMULATE HIT', () => actSimHit())
  ]);
  addSec('Bots / host');
  addBtnRow([
    mkBtn('ADD BOT', () => actAddBot()),
    mkBtn('CLEAR BOTS', () => actClearBots()),
    mkBtn('FORCE END', () => actForceEnd()),
    mkBtn('FRIENDLY FIRE', () => actToggleFF()),
    mkBtn('TOGGLE SOUND', () => actToggleSound())
  ]);

  /* ---- open / close (F7 only) + capture-phase key blocking ---- */
  const setOpen = (v) => {
    open = !!v;
    panel.style.display = open ? 'block' : 'none';
    if (open) {
      for (const k in keys) keys[k] = false;                 // drop held movement keys
      if (document.pointerLockElement && document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) { } }
      dbgAcc = 0; dbgN = 0; dbgUiT = 0;
      refresh();
    }
  };
  closeBtn.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); try { closeBtn.blur(); } catch (e) { } setOpen(false); });

  const onKeyDown = (e) => {
    if (e.code === 'F7') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) setOpen(!open);
      return;
    }
    const t = e.target;
    const typing = !!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable));
    if (e.code === 'KeyU' && !e.repeat && !typing) {
      e.preventDefault(); e.stopImmediatePropagation();
      try { actUnstuck(); } catch (err) { toast('UNSTUCK ERR: ' + ((err && err.message) || err)); }
      return;
    }
    if (open) {
      if (!typing) {
        e.stopImmediatePropagation();                      // block all game hotkeys while the panel is open
        if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      }
      return;
    }
    if (typing) return;
  };
  window.addEventListener('keydown', onKeyDown, true);

  /* ---- per-frame hook (runs after applyPose; last hook in the chain) ---- */
  frameHooks.push((dt) => {
    const now = performance.now();
    let rd = 0;
    if (dbgLast > 0) {
      rd = (now - dbgLast) / 1000;
      if (rd > 0 && rd < 0.5) { dbgAcc += rd; dbgN++; } else rd = 0;
    }
    dbgLast = now;
    const step = dt > 0.05 ? 0.05 : (dt > 0 ? dt : 0);

    // --- KO spectate / orbit fallback: only while dead during an active round (free-roam / live / ended) ---
    const R = FIGHT.round;
    const cut = !!(window.__cutscene && window.__cutscene.active);
    const spec = !!FIGHT.dead && !cut && (R.st === 'live' || R.st === 'ended' || R.st === 'free');
    if (spec !== dbgSpecOn) {
      dbgSpecOn = spec;
      if (spec) {
        dbgSpecAng = player.yaw + 0.6;
        dbgSpecX = player.x; dbgSpecZ = player.z; dbgSpecY = Math.max(0, player.y);
        if (typeof selfBody !== 'undefined' && selfBody && selfBody.userData && selfBody.userData.setHeadVisible) selfBody.userData.setHeadVisible(true);
        specHint.style.display = 'block';
      } else {
        if (typeof selfBody !== 'undefined' && selfBody) {
          if (selfBody.userData && selfBody.userData.setHeadVisible) selfBody.userData.setHeadVisible(!!thirdPerson);
          if (!thirdPerson) selfBody.visible = false;
        }
        if (typeof applyPose === 'function') applyPose();   // snap the camera back to the normal view immediately
        specHint.style.display = 'none';
      }
    }
    if (spec) {
      dbgSpecAng += step * 0.42;
      const cy = Math.min(ROOM.h - 0.25, Math.max(0.45, dbgSpecY + 1.7));
      const sa = Math.sin(dbgSpecAng), ca = Math.cos(dbgSpecAng);
      let cx = dbgSpecX, cz = dbgSpecZ;
      for (let i = 0; i < ORBIT_R.length; i++) {
        const r = ORBIT_R[i];
        const tx = dbgSpecX + sa * r, tz = dbgSpecZ + ca * r;
        if (!cameraBlockedAt(tx, cy, tz)) { cx = tx; cz = tz; break; }
      }
      camera.position.set(cx, cy, cz);
      camera.lookAt(dbgSpecX, Math.max(0.35, dbgSpecY + 0.55), dbgSpecZ);
      if (typeof selfBody !== 'undefined' && selfBody) {
        selfBody.visible = true;                          // reveal the downed body to the orbit camera
        if (!thirdPerson) { selfBody.position.set(player.x, yVis, player.z); selfBody.rotation.y = player.yaw; }
      }
    }

    // --- anti-softlock detection: prompt only, never teleport silently ---
    if (playing && !FIGHT.dead && !seated && hits(player.x, player.z, player.y)) {
      dbgStuckT += step;
      if (dbgStuckT > 2 && !dbgStuckFlag) { dbgStuckFlag = true; refresh(); }
      if (dbgStuckFlag && totalT - dbgStuckToastAt > 6) {
        dbgStuckToastAt = totalT;
        if (typeof showToast === 'function') showToast('STUCK? PRESS U', false);
      }
    } else {
      if (dbgStuckFlag) refresh();
      dbgStuckT = 0; dbgStuckFlag = false;
    }

    // --- overlay text refresh at ~4 Hz, only while open ---
    if (open) {
      dbgUiT += rd;
      if (dbgUiT >= 0.25) { dbgUiT = 0; refresh(); }
    }
  });

  /* ---- debug API ---- */
  window.__dbg = {
    overlay: panel,
    toggle: () => setOpen(!open),
    isOpen: () => open,
    teleport: actTeleport,
    unstuck: actUnstuck,
    respawn: actRespawn,
    resetRound: actResetRound,
    resetProps: actResetProps,
    addBot: actAddBot,
    clearBots: actClearBots,
    spawnHeal: actSpawnHeal,
    simHit: actSimHit,
    toggleSound: actToggleSound,
    forceEnd: actForceEnd,
    toggleFF: actToggleFF,
    room: roomAt,
    safeSpots: (key) => (SAFE[key] || []).filter(sp => isSafe(sp[0], sp[1])).map(sp => ({ x: +sp[0].toFixed(3), z: +sp[1].toFixed(3), yaw: +(sp[2] || 0).toFixed(3) })),
    state: () => ({
      open, muted: isMuted(), stuck: dbgStuckFlag, stuckT: +dbgStuckT.toFixed(2), spectating: dbgSpecOn,
      room: roomAt(player.x, player.z), fps: dbgFps,
      rules: { friendlyFire: !!(window.__rules && window.__rules.friendlyFire) }
    })
  };
})();
