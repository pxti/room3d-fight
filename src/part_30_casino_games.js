/* PART 30 — LUCKY ROOM 3D GAMES (in-world slots, roulette, blackjack, plinko) + JAZZY'S SHOP */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const CS = W.__casino.CS, M = W.__casino.M;
  const CX = 0, CZ = -520;
  const ONE = Math.PI * 2;
  const fmt = (n) => '$' + Math.round(n).toLocaleString();

  function apiOn() { try { return !!(CS.api && CS.api.enabled && CS.api.enabled()); } catch (e) { return false; } }
  function updBal() {
    try { if (CS.casHud) CS.casHud(); } catch (e) { }
    if (hudBalEl) hudBalEl.textContent = fmt(M.money);
  }
  /* Deferred-commit helpers: M.money stays at the last committed balance during animations.
     Bets reserve stake (CS._pendingStake via part_28); affordability uses available = money - pending.
     Server wallets/deltas commit only at reveal via commitPending -> CS.casCommitGameWallet. */
  function availMoney() { try { return CS.casAvailableMoney ? CS.casAvailableMoney() : M.money; } catch (e) { return M.money; } }
  function walletVersionNow() { try { return CS.casWalletVersion ? CS.casWalletVersion() : (M.walletVersion | 0); } catch (e) { return M.walletVersion | 0; } }
  function reserveStake(n) { try { if (CS.casReserveStake) CS.casReserveStake(n); } catch (e) { } }
  function releaseStake(n) { try { if (CS.casReleaseStake) CS.casReleaseStake(n); } catch (e) { } }
  function newPending(bet, guest) {
    return { bet: Math.max(0, Math.round(+bet || 0)), reservedAmount: Math.max(0, Math.round(+bet || 0)), version: walletVersionNow(), wallet: null, delta: null, pay: null, mult: null, committed: false, released: false, guest: !!guest, forceDelta: false };
  }
  function releasePending(p) {
    if (!p || p.released) return;
    p.released = true;
    if (p.reservedAmount > 0) releaseStake(p.reservedAmount);
    p.reservedAmount = 0;
  }
  function fillPending(p, data) {
    if (!p || !data) return p;
    p.wallet = data.wallet || null;
    p.delta = data.delta || null;
    p.pay = data.pay != null ? data.pay : null;
    p.mult = data.mult != null ? data.mult : null;
    return p;
  }
  function commitPending(p) {
    if (!p || p.committed) return false;
    p.committed = true;
    releasePending(p);
    if ((p.wallet || p.delta) && CS.casCommitGameWallet) CS.casCommitGameWallet(p.wallet, p.delta, p.version, { forceDelta: !!p.forceDelta });
    else if (p.wallet && CS.api && CS.api.applyWallet) CS.api.applyWallet(p.wallet);
    try { updBal(); } catch (e) { }
    return true;
  }
  function abandonGuestPending(p) {
    // forced close of a guest round: reserved stake is lost silently (matches old spend-at-launch money)
    if (!p || p.committed) return;
    p.committed = true;
    const amt = Math.max(0, Math.round(+p.reservedAmount || 0));
    releasePending(p);
    if (amt > 0) {
      M.money = Math.max(0, M.money - amt);
      try { if (CS.casWalletBump) CS.casWalletBump(); } catch (e) { }
      try { if (CS.casPersist) CS.casPersist(); } catch (e) { }
    }
    try { updBal(); } catch (e) { }
  }
  async function refreshWalletAfterFailure() {
    try {
      if (CS.casRefreshFromServer) await CS.casRefreshFromServer();
      else if (apiOn() && CS.api && CS.api.req) {
        const rr = await CS.api.req('GET', '/me');
        if (rr && rr.ok && rr.data && rr.data.wallet && CS.api.applyWallet) CS.api.applyWallet(rr.data.wallet);
      }
    } catch (e) { }
    try { updBal(); } catch (e) { }
  }

  /* ================= minimal HUD ================= */
  let hudEl = null, hudBetEl = null, hudBalEl = null, hudResEl = null, hudFeedEl = null, hudBtns = {}, hudResLast = '';
  let plHoldTimer = 0, plHoldSuppressClickUntil = 0;
  function ensureHud() {
    if (hudEl) return hudEl;
    hudEl = document.createElement('div'); hudEl.id = 'cas-station-hud'; document.body.appendChild(hudEl);
    hudEl.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      e.preventDefault(); e.stopPropagation();
      if (b.disabled) return;
      hudAct(b.getAttribute('data-act'));
    });
    // plinko hold-to-drop: pointerdown drops once, then repeats every ~180ms while held (click is suppressed)
    hudEl.addEventListener('pointerdown', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-act="plinko-drop"]') : null;
      if (!b || b.disabled) return;
      plinkoDrop();
      plHoldSuppressClickUntil = Date.now() + 400;
      if (plHoldTimer) clearInterval(plHoldTimer);
      plHoldTimer = setInterval(() => { if (CS.stationMode === 'plinko') plinkoDrop(); }, 180);
    });
    const plHoldStop = () => {
      if (plHoldTimer) { clearInterval(plHoldTimer); plHoldTimer = 0; }
      if (CS.stationMode === 'plinko') plHoldSuppressClickUntil = Date.now() + 400;
    };
    hudEl.addEventListener('pointerup', plHoldStop);
    hudEl.addEventListener('pointerleave', plHoldStop);
    hudEl.addEventListener('pointercancel', plHoldStop);
    return hudEl;
  }
  function setHudResult(txt, cls) {
    if (!hudResEl) return;
    const c = 'csh-res' + (cls ? ' ' + cls : '');
    if (hudResEl.textContent !== txt) hudResEl.textContent = txt;
    if (hudResEl.className !== c) hudResEl.className = c;
    hudResLast = txt || '';
  }
  function hudBuild(id) {
    ensureHud();
    const titles = { slots: 'SLOT MACHINES', roulette: 'ROULETTE', blackjack: 'BLACKJACK', plinko: 'PLINKO' };
    let acts = '', hint = '';
    if (id === 'slots') {
      acts = '<button class="csh-btn primary" data-act="slots-spin">SPIN</button>';
      hint = 'CLICK A 3D SLOT MACHINE LEVER / CABINET OR PRESS SPACE TO SPIN';
    } else if (id === 'roulette') {
      acts = '<button class="csh-btn b-red" data-act="rou-red">RED 2x</button><button class="csh-btn b-black" data-act="rou-black">BLACK 2x</button><button class="csh-btn b-green" data-act="rou-green">GREEN 14x</button><button class="csh-btn ghost" data-act="rou-odd">ODD</button><button class="csh-btn ghost" data-act="rou-even">EVEN</button>';
      hint = 'CLICK A BETTING SPOT ON THE 3D TABLE (OR PRESS 1–5) TO PLACE A BET & SPIN';
    } else if (id === 'blackjack') {
      acts = '<button class="csh-btn primary" data-act="bj-deal">DEAL</button><button class="csh-btn" data-act="bj-hit">HIT</button><button class="csh-btn" data-act="bj-stand">STAND</button><button class="csh-btn ghost" data-act="bj-double">DOUBLE</button>';
      hint = 'CLICK THE 3D CARDS / TABLE PADS OR HUD · H = HIT · S = STAND · D = DOUBLE';
    } else if (id === 'plinko') {
      acts = '<button class="csh-btn primary" data-act="plinko-drop">DROP BALL (0/' + PL_MAX + ')</button>';
      hint = 'CLICK / HOLD THE DROP BUTTON OR HOLD SPACE TO DROP BALLS (UP TO ' + PL_MAX + ' AT ONCE)';
    }
    const bet = getBet(id);
    hudEl.innerHTML = '<div class="csh">' +
      '<div class="csh-top"><span class="csh-name">' + titles[id] + '</span><span class="csh-bal">' + fmt(M.money) + '</span><button class="csh-x" data-act="exit" title="Step away">✕</button></div>' +
      '<div class="csh-row"><button class="csh-btn ghost" data-act="bet-">−</button><span class="csh-betv">' + fmt(bet) + '</span><button class="csh-btn ghost" data-act="bet+">+</button><button class="csh-btn ghost" data-act="betmax">MAX</button></div>' +
      '<div class="csh-row">' + acts + '</div>' +
      '<div class="csh-res"></div>' + (id === 'plinko' ? '<div class="csh-feed" style="text-align:center;font-size:10px;opacity:.75;min-height:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div>' : '') + '<div class="csh-hint">' + hint + '</div></div>';
    hudBetEl = hudEl.querySelector('.csh-betv');
    hudBalEl = hudEl.querySelector('.csh-bal');
    hudResEl = hudEl.querySelector('.csh-res');
    hudFeedEl = hudEl.querySelector('.csh-feed');
    hudBtns = {};
    hudEl.querySelectorAll('[data-act]').forEach(b => { hudBtns[b.getAttribute('data-act')] = b; });
    hudResLast = '';
    syncHudButtons();
  }
  function hudClose() {
    if (plHoldTimer) { clearInterval(plHoldTimer); plHoldTimer = 0; }
    if (!hudEl) return;
    hudEl.innerHTML = ''; hudBtns = {}; hudBetEl = hudBalEl = hudResEl = hudFeedEl = null; hudResLast = '';
  }

  const STEPS = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
  function getBet(id) { return id === 'slots' ? SL.bet : id === 'roulette' ? RO.bet : id === 'plinko' ? PL.bet : BJ.bet; }
  function setBet(id, v) {
    v = Math.max(10, Math.round(+v || 10));
    if (id === 'slots') SL.bet = v; else if (id === 'roulette') RO.bet = v; else if (id === 'plinko') PL.bet = v; else BJ.bet = v;
  }
  function adjustBet(dir) {
    const id = CS.stationMode; if (!id) return;
    if (id === 'slots' && SL.busy) return;
    if (id === 'roulette' && RO.busy) return;
    // plinko: bet stays adjustable between launches; each ball captures its own bet at drop time
    if (id === 'blackjack' && !(BJ.phase === 'bet' || BJ.phase === 'done')) return;
    let v = getBet(id);
    if (dir === 'max') v = Math.max(10, availMoney());
    else if (dir === 1) {
      let i = STEPS.findIndex(s => s > v);
      v = i < 0 ? STEPS[STEPS.length - 1] : STEPS[i];
      if (availMoney() >= 10 && v > availMoney()) v = Math.max(10, availMoney());
    } else {
      let i = -1; for (let j = STEPS.length - 1; j >= 0; j--) if (STEPS[j] < v) { i = j; break; }
      v = i < 0 ? STEPS[0] : STEPS[i];
    }
    setBet(id, v);
    try { CS.casSfx('chip', 0.7); } catch (e) { }
    if (hudBetEl) hudBetEl.textContent = fmt(v);
    if (id === 'blackjack') updateBjChips();
    syncHudButtons();
  }
  function syncHudButtons() {
    if (!hudEl || !CS.stationMode) return;
    const id = CS.stationMode;
    const busy = id === 'slots' ? SL.busy : id === 'roulette' ? RO.busy : id === 'plinko' ? plActiveCount() > 0 : (id === 'blackjack' ? !(BJ.phase === 'bet' || BJ.phase === 'done') : false);
    if (hudBtns.exit) hudBtns.exit.disabled = busy;
    const bm = hudBtns['bet-'], bp = hudBtns['bet+'], bx = hudBtns['betmax'];
    const betBusy = id === 'plinko' ? false : busy; // plinko bet adjusts between launches
    if (bm) bm.disabled = betBusy; if (bp) bp.disabled = betBusy; if (bx) bx.disabled = betBusy;
    if (id === 'slots') {
      const b = hudBtns['slots-spin']; if (b) { b.disabled = SL.busy; b.textContent = SL.busy ? 'SPINNING...' : 'SPIN'; }
      if (hudBetEl) hudBetEl.textContent = fmt(SL.bet);
    } else if (id === 'roulette') {
      for (const t of ['red', 'black', 'green', 'odd', 'even']) { const b = hudBtns['rou-' + t]; if (b) b.disabled = RO.busy; }
      if (hudBetEl) hudBetEl.textContent = fmt(RO.bet);
    } else if (id === 'plinko') {
      const n = plActiveCount();
      const b = hudBtns['plinko-drop']; if (b) { b.disabled = n >= PL_MAX; b.textContent = 'DROP BALL (' + n + '/' + PL_MAX + ')'; }
      if (hudBetEl) hudBetEl.textContent = fmt(PL.bet);
    } else if (id === 'blackjack') {
      const ph = BJ.phase;
      if (hudBtns['bj-deal']) { hudBtns['bj-deal'].disabled = !(ph === 'bet' || ph === 'done'); hudBtns['bj-deal'].textContent = ph === 'done' ? 'PLAY AGAIN' : 'DEAL'; }
      if (hudBtns['bj-hit']) hudBtns['bj-hit'].disabled = ph !== 'play';
      if (hudBtns['bj-stand']) hudBtns['bj-stand'].disabled = ph !== 'play';
      if (hudBtns['bj-double']) hudBtns['bj-double'].disabled = !(ph === 'play' && BJ.p.length === 2 && availMoney() >= BJ.stake);
      if (hudBetEl) hudBetEl.textContent = fmt(BJ.bet);
      updateBjPadsState();
      updateBjChips();
    }
  }
  function hudAct(act) {
    if (act === 'exit') { requestExitStation(); return; }
    if (act === 'bet-') { adjustBet(-1); return; }
    if (act === 'bet+') { adjustBet(1); return; }
    if (act === 'betmax') { adjustBet('max'); return; }
    if (act === 'slots-spin') { slotsSpin(); return; }
    if (act === 'plinko-drop') { if (Date.now() < plHoldSuppressClickUntil) return; plinkoDrop(); return; }
    if (act === 'bj-deal') { bjDeal(); return; }
    if (act === 'bj-hit') { bjAction('hit'); return; }
    if (act === 'bj-stand') { bjAction('stand'); return; }
    if (act === 'bj-double') { bjAction('double'); return; }
    if (act.indexOf('rou-') === 0) { rouSpin(act.slice(4)); return; }
  }

  function settle(bet, mult, prefix, serverPay, pending) {
    bet = Math.max(0, Math.round(+bet || 0));
    let pay;
    if (pending && (pending.wallet || pending.delta)) {
      // server-authoritative outcome: commit wallet/delta NOW (at reveal), never on response
      pay = Math.max(0, Math.floor(+(pending.pay != null ? pending.pay : serverPay) || 0));
      commitPending(pending);
    } else if (serverPay !== undefined && serverPay !== null) {
      pay = Math.max(0, Math.floor(+serverPay || 0));
      if (pending) commitPending(pending);
    } else {
      // guest/local: stake was only reserved at launch; deduct it now, then credit pay (same skim/stats as before)
      const amt = pending ? Math.max(0, Math.round(+(pending.reservedAmount != null ? pending.reservedAmount : bet) || 0)) : bet;
      if (pending) { pending.committed = true; releasePending(pending); }
      if (amt > 0) {
        M.money = Math.max(0, M.money - amt);
        try { if (CS.casWalletBump) CS.casWalletBump(); } catch (e) { }
      }
      const wm = (Math.abs(mult - 1) < 1e-9) ? 1 : CS.casWinMul();
      pay = Math.max(0, Math.floor(bet * mult * wm));
      if (pay > 0) CS.casAddMoney(pay);
      const net = pay - bet;
      if (net < 0) CS.casRecordLoss(-net);
      M.stats.spins = (M.stats.spins || 0) + 1; if (pay > (M.stats.best || 0)) M.stats.best = pay;
      try { if (CS.casPersist) CS.casPersist(); } catch (e) { }
    }
    const ratio = pay / Math.max(1, bet);
    try {
      if (pay > 0 && ratio > 1.0001) CS.casWinFx(ratio, pay);
      else if (pay > 0) { CS.casFlash('#8dffb8'); CS.casCoinBurst(6, false); CS.casSfx('coin'); }
      else CS.casLoseFx();
    } catch (e) { }
    updBal();
    const txt = (prefix ? prefix + ' · ' : '') + (pay > bet ? ('YOU WIN ' + fmt(pay) + '!') : (pay === bet ? ('PUSH · BET BACK ' + fmt(pay)) : (pay > 0 ? ('SMALL RETURN ' + fmt(pay)) : 'NO WIN')));
    setHudResult(txt, pay > bet ? 'win' : (pay <= 0 ? 'lose' : ''));
    return pay;
  }

  /* ================= station views / mode ================= */
  const VIEWS = {
    slots: { x: -6.25, z: -4.98, tx: -6.25, ty: 1.55, tz: -7.15 },
    roulette: { x: -2.4, z: 0.72, tx: -2.4, ty: 1.03, tz: -1.2 },
    blackjack: { x: 3.2, z: 0.8, tx: 3.2, ty: 0.99, tz: -0.92 },
    plinko: { x: 8.15, z: -2.7, tx: 10.5, ty: 2.08, tz: -2.7 }
  };
  function applyStationView(id) {
    const v = VIEWS[id]; if (!v) return;
    const dx = v.tx - v.x, dz = v.tz - v.z;
    player.x = CX + v.x; player.z = CZ + v.z; player.y = 0; if (player.vy != null) { player.vy = 0; player.onGround = true; }
    player.vx = 0; player.vz = 0;
    player.yaw = Math.atan2(-dx, -dz);
    player.pitch = Math.max(-1.1, Math.min(0.9, Math.atan2(v.ty - 1.62, Math.hypot(dx, dz))));
    if (typeof applyPose === 'function') { try { applyPose(); } catch (e) { } }
  }
  function stationBusy() {
    const id = CS.stationMode; if (!id) return false;
    if (id === 'slots') return SL.busy;
    if (id === 'roulette') return RO.busy;
    if (id === 'plinko') return plActiveCount() > 0;
    if (id === 'blackjack') return !(BJ.phase === 'bet' || BJ.phase === 'done');
    return false;
  }
  function openStation(id) {
    if (id === 'shop') return casOpenShop();
    if (!VIEWS[id]) return false;
    if (!CS.inCasino || CS.inMine) {
      if (!CS.inCasino && W.__casino && typeof W.__casino.enter === 'function') { try { W.__casino.enter({ guest: true }); } catch (e) { } }
      if (!CS.inCasino) return false;
    }
    if (CS.modal) { try { CS.casCloseModal(); } catch (e) { } }
    if (CS.stationMode) stopStation(true);
    ensureFixtures();
    CS.stationMode = id; CS.stationId = id;
    CS.stationPrevCursor = !!W.__sbxCursor;
    CS.stationWasThird = false;
    try { if (typeof thirdPerson !== 'undefined' && thirdPerson) { CS.stationWasThird = true; if (typeof setThirdPerson === 'function') setThirdPerson(false); } } catch (e) { }
    W.__sbxCursor = true;
    try { CS.casReleaseCursor(); } catch (e) { }
    document.body.classList.add('cas-station-on');
    applyStationView(id);
    hudBuild(id);
    if (id === 'slots') { initSlotsVisuals(); setHudResult(SL.lastMsg || 'Pick a bet and spin!', ''); }
    else if (id === 'roulette') { setHudResult(RO.lastMsg || 'Place a bet on the 3D table!', ''); }
    else if (id === 'plinko') { setHudResult(PL.lastMsg || 'Pick a bet and drop the ball!', ''); }
    else if (id === 'blackjack') { syncHudButtons(); if (!BJ.result) setHudResult('Place your bet and deal!', ''); else setHudResult(BJ.result, ''); }
    W.__casGameStop = function () { if (CS.stationMode) stopStation(true); };
    return true;
  }
  function stopStation(silent) {
    if (!CS.stationMode) return;
    const id = CS.stationMode;
    try {
      if (id === 'blackjack') bjStop();
      else if (id === 'slots') slotsStop();
      else if (id === 'roulette') rouStop();
      else if (id === 'plinko') plinkoStop();
    } catch (e) { }
    CS.stationMode = null; CS.stationId = null;
    hudClose();
    document.body.classList.remove('cas-station-on');
    try {
      if (CS.stationWasThird && typeof setThirdPerson === 'function') setThirdPerson(true);
      CS.stationWasThird = false;
      if (CS.wasLocked) CS.casRelockCursor();
      else { W.__sbxCursor = !!CS.stationPrevCursor; }
    } catch (e) { }
    W.__casGameStop = null;
    if (!silent) {
      try { if (!CS.modal && CS.inCasino && typeof CS.casCheckBailout === 'function') CS.casCheckBailout(); } catch (e) { }
    }
  }
  function requestExitStation() {
    if (!CS.stationMode) return;
    if (stationBusy()) {
      try { CS.casSfx('err'); } catch (e) { }
      setHudResult('FINISH THE ROUND FIRST!', 'lose');
      return;
    }
    stopStation(false);
  }
  /* click / tap raycasting on the 3D controls */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function stationPointerDown(e) {
    if (!CS.stationMode || CS.modal) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    try { camera.updateMatrixWorld(); } catch (err) { }
    ray.setFromCamera(ndc, camera);
    const id = CS.stationMode;
    try {
      if (id === 'slots') {
        const hits = ray.intersectObjects(CS.slotClick || [], false);
        if (hits.length) slotsSpin();
      } else if (id === 'roulette') {
        const hits = ray.intersectObjects(CS.rouPads || [], false);
        if (hits.length) { const b = hits[0].object.userData.casBet; if (b) rouSpin(b); }
      } else if (id === 'plinko') {
        if (CS.plinkoG) { const hits = ray.intersectObjects([CS.plinkoG], true); if (hits.length) plinkoDrop(); }
      } else if (id === 'blackjack') {
        const hits = ray.intersectObjects(CS.bjButtons || [], true);
        if (hits.length) {
          let o = hits[0].object, tag = null;
          while (o) { if (o.userData && o.userData.casBj) { tag = o.userData.casBj; break; } o = o.parent; }
          if (tag) bjClick(tag);
        }
      }
    } catch (err) { }
  }
  try { renderer.domElement.addEventListener('pointerdown', stationPointerDown, true); } catch (e) { }

  /* ================= SLOTS ================= */
  const SLOT = [
    { e: '🍒', w: 30, three: 6, pair: 2 }, { e: '🔔', w: 24, three: 10, pair: 1.5 }, { e: '⭐', w: 20, three: 12, pair: 1.2 },
    { e: '🍀', w: 8, three: 8, pair: 1.2 }, { e: '💎', w: 12, three: 25, pair: 2 }, { e: '7️⃣', w: 6, three: 50, pair: 2 }
  ];
  const SLOT_W = SLOT.reduce((s, x) => s + x.w, 0);
  const SLOT_IDX = {}; SLOT.forEach((s, i) => { SLOT_IDX[s.e] = i; });
  function slotPick() { let r = Math.random() * SLOT_W; for (const s of SLOT) { r -= s.w; if (r <= 0) return s.e; } return SLOT[0].e; }
  CS.slotSpinResult = null; // test override: array of 3 symbols
  const SL = { bet: 50, busy: false, phase: 'idle', t0: 0, result: null, resultReady: false, stopAt: [0, 0, 0], stopped: [false, false, false], srvPay: null, winCols: [false, false, false], winT: 0, lastMsg: '', pending: null, gen: 0, roundBet: 0 };
  function slotSetReelOffset(col, idx) { const t = CS.slotReelTex && CS.slotReelTex[col]; if (t) t.offset.y = (5 - Math.max(0, Math.min(5, idx))) / 6; }
  function initSlotsVisuals() {
    for (let col = 0; col < 3; col++) slotSetReelOffset(col, 0);
    for (const m of CS.slotMachines || []) { if (m.leverG) m.leverG.rotation.z = -0.24; m.reelPulse[0] = m.reelPulse[1] = m.reelPulse[2] = 0; for (const r of m.reels) r.scale.set(1, 1, 1); }
  }
  function slotsStop() {
    SL.gen++;
    if (SL.pending && !SL.pending.committed) {
      if (SL.pending.wallet || SL.pending.delta) commitPending(SL.pending);
      else if (SL.pending.guest) abandonGuestPending(SL.pending);
      // server request still in flight: its closure handler commits/releases on response
    }
    SL.pending = null;
    SL.busy = false; SL.phase = 'idle'; SL.resultReady = false; SL.winCols = [false, false, false]; SL.winT = 0; SL.srvPay = null;
  }
  function slotsSpin() {
    if (CS.stationMode !== 'slots' || SL.busy) return;
    const bet = SL.bet;
    if (availMoney() < bet) { setHudResult('NOT ENOUGH MONEY!', 'lose'); try { CS.casSfx('err'); } catch (e) { } return; }
    const useSrv = apiOn();
    reserveStake(bet);
    const pending = newPending(bet, !useSrv);
    const gen = SL.gen;
    SL.pending = pending; SL.roundBet = bet;
    SL.busy = true; SL.phase = 'spin'; SL.t0 = performance.now(); SL.result = null; SL.resultReady = false; SL.stopped = [false, false, false]; SL.winCols = [false, false, false]; SL.srvPay = null; SL.stopAt = [0, 0, 0]; SL.winT = 0;
    for (const m of CS.slotMachines || []) { m.reelPulse[0] = m.reelPulse[1] = m.reelPulse[2] = 0; for (const r of m.reels) r.scale.set(1, 1, 1); }
    try { CS.casSfx('spin'); } catch (e) { }
    SL.lastMsg = 'SPINNING...'; setHudResult('SPINNING...', '');
    syncHudButtons();
    const finishStart = (res, srvPay) => {
      SL.result = res; SL.srvPay = srvPay; SL.resultReady = true;
      const now = performance.now();
      SL.stopAt = [now + 650, now + 980, now + 1310];
    };
    if (useSrv) {
      CS.api.req('POST', '/casino/slots', { bet: bet }).then(rr => {
        if (!rr.ok) {
          releasePending(pending); pending.committed = true;
          if (SL.pending === pending) SL.pending = null;
          if (gen === SL.gen && SL.phase === 'spin') {
            SL.busy = false; SL.phase = 'idle'; syncHudButtons();
            SL.lastMsg = (rr.err || 'SERVER ERROR').toUpperCase(); setHudResult(SL.lastMsg, 'lose'); try { CS.casSfx('err'); } catch (e) { }
          }
          refreshWalletAfterFailure();
          return;
        }
        fillPending(pending, rr.data);
        if (gen !== SL.gen || SL.phase !== 'spin') { commitPending(pending); if (SL.pending === pending) SL.pending = null; return; }
        SL.pending = pending;
        finishStart(rr.data.reels || [slotPick(), slotPick(), slotPick()], rr.data.pay);
      }).catch(() => {
        releasePending(pending); pending.committed = true;
        if (SL.pending === pending) SL.pending = null;
        if (gen === SL.gen && SL.phase === 'spin') {
          SL.busy = false; SL.phase = 'idle'; syncHudButtons();
          SL.lastMsg = 'SERVER UNREACHABLE'; setHudResult(SL.lastMsg, 'lose');
        }
        refreshWalletAfterFailure();
      });
    } else {
      const res = (CS.slotSpinResult && CS.slotSpinResult.length === 3) ? CS.slotSpinResult.slice() : [slotPick(), slotPick(), slotPick()];
      finishStart(res, null);
    }
  }
  function slotsResolve() {
    const res = SL.result, bet = SL.roundBet || SL.bet;
    let mult = 0, label = '';
    const winCols = [false, false, false];
    if (res && res[0] === res[1] && res[1] === res[2]) {
      const s = SLOT.find(x => x.e === res[0]); mult = s ? s.three : 0; label = 'THREE ' + res[0] + '!'; winCols[0] = winCols[1] = winCols[2] = true;
    } else if (res) {
      for (const s of SLOT) {
        let c = 0; for (let i = 0; i < 3; i++) if (res[i] === s.e) c++;
        if (c === 2) { mult = s.pair; label = 'PAIR ' + s.e; for (let i = 0; i < 3; i++) if (res[i] === s.e) winCols[i] = true; break; }
      }
    }
    SL.winCols = winCols; SL.winT = performance.now(); SL.busy = false; SL.phase = mult > 0 ? 'win' : 'idle'; SL.resultReady = false;
    for (const m of CS.slotMachines || []) for (let col = 0; col < 3; col++) m.reelPulse[col] = winCols[col] ? 1 : 0;
    const pay = settle(bet, mult, label || 'NO MATCH', null, SL.pending);
    SL.pending = null;
    SL.lastMsg = hudResLast;
    SL.srvPay = null;
    syncHudButtons(); updBal();
  }
  function slotsTick(dt, now) {
    if (SL.phase === 'spin') {
      const el = Math.max(0, (now - SL.t0) / 1000);
      const scroll = (el * 2.4) % 1;
      for (let col = 0; col < 3; col++) {
        if (!SL.stopped[col]) { const t = CS.slotReelTex && CS.slotReelTex[col]; if (t) t.offset.y = (scroll + col * 0.17) % 1; }
      }
      const pull = Math.max(0, 1 - el * 2.4);
      for (const m of CS.slotMachines || []) { if (m.leverG) m.leverG.rotation.z = -0.24 - Math.sin(pull * Math.PI) * 1.0; }
      if (SL.resultReady) {
        for (let col = 0; col < 3; col++) {
          if (!SL.stopped[col] && now >= SL.stopAt[col]) {
            SL.stopped[col] = true;
            const sym = SL.result[col];
            slotSetReelOffset(col, SLOT_IDX[sym] != null ? SLOT_IDX[sym] : 0);
            try { CS.casSfx('reelstop', 0.8 + col * 0.12); } catch (e) { }
            for (const m of CS.slotMachines || []) m.reelPulse[col] = 1;
          }
        }
        if (SL.stopped[0] && SL.stopped[1] && SL.stopped[2]) slotsResolve();
      }
      for (let i = 0; i < (CS.slotLamps || []).length; i++) {
        const l = CS.slotLamps[i]; l.scale.setScalar(1.05 + 0.35 * Math.sin(now * 0.02 + i * 1.9));
      }
    } else {
      // win pulse + settle reels / lever back to idle
      const winAge = SL.winT ? (now - SL.winT) : 9999;
      if (SL.phase === 'win' && winAge > 1700) { SL.phase = 'idle'; SL.winCols = [false, false, false]; }
      const winPulse = SL.phase === 'win' ? 1 + 0.06 * Math.sin(now * 0.012) : 1;
      for (const m of CS.slotMachines || []) {
        if (m.leverG) m.leverG.rotation.z += (-0.24 - m.leverG.rotation.z) * Math.min(1, dt * 7);
        for (let col = 0; col < 3; col++) {
          m.reelPulse[col] = Math.max(0, m.reelPulse[col] - dt * 2.6);
          const base = (SL.phase === 'win' && SL.winCols[col]) ? winPulse : 1;
          const sc = base + m.reelPulse[col] * 0.14;
          for (const rm of m.reels) { /* each machine has 3 meshes in order */ }
          const mesh = m.reels[col]; if (mesh) mesh.scale.set(sc, sc, 1);
        }
      }
      for (let i = 0; i < (CS.slotLamps || []).length; i++) {
        const l = CS.slotLamps[i];
        if (SL.phase === 'win') l.scale.setScalar(1.0 + 0.4 * Math.abs(Math.sin(now * 0.018 + i * 0.7)));
        else l.scale.setScalar(0.9 + 0.35 * Math.sin(now * 0.006 + i * 2.1));
      }
    }
  }

  /* ================= ROULETTE ================= */
  const ROU_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const ROU_RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  function rouColor(n) { return n === 0 ? 'green' : (ROU_RED.has(n) ? 'red' : 'black'); }
  CS.rouNext = null; // test override number
  const REST_ANGLE = Math.PI / 2;         // ball settles at the south side of the wheel (facing the player)
  const RO = { bet: 50, busy: false, phase: 'idle', t0: 0, dur: 2600, n: 0, lastN: null, type: null, srvPay: null, srvMult: null, phi0: 0, phiEnd: 0, aN: 0, lastMsg: '', tickAcc: 0, pending: null, gen: 0, roundBet: 0 };
  function rouPocketLocal(n) { const idx = ROU_ORDER.indexOf(n); return -Math.PI / 2 + ((idx < 0 ? 0 : idx) + 0.5) * (ONE / 37); }
  function rouPlaceBall(angle, radius, y) {
    if (!CS.rball) return;
    CS.rball.position.x = Math.cos(angle) * radius;
    CS.rball.position.z = Math.sin(angle) * radius;
    if (y != null) CS.rball.position.y = y;
  }
  function clearRouPadHighlight() { for (const p of CS.rouPads || []) { p.userData.casOn = false; p.scale.setScalar(1); if (p.material) p.material.emissiveIntensity = 0.25; } }
  function rouSpin(type) {
    if (CS.stationMode !== 'roulette' || RO.busy) return;
    if (!['red', 'black', 'green', 'odd', 'even'].includes(type)) return;
    const bet = RO.bet;
    if (M.money < bet) { setHudResult('NOT ENOUGH MONEY!', 'lose'); try { CS.casSfx('err'); } catch (e) { } return; }
    const useSrv = apiOn();
    if (!useSrv && !CS.casSpend(bet)) { setHudResult('NOT ENOUGH MONEY!', 'lose'); return; }
    updBal();
    RO.busy = true; RO.phase = 'wait'; RO.type = type; RO.t0 = performance.now(); RO.srvPay = null; RO.srvMult = null; RO.tickAcc = 0;
    RO.lastMsg = 'NO MORE BETS...'; setHudResult('NO MORE BETS...', '');
    try { CS.casSfx('spin'); } catch (e) { }
    for (const p of CS.rouPads || []) p.userData.casOn = (p.userData.casBet === type);
    syncHudButtons();
    const begin = (n, srvPay, srvMult) => {
      if (RO.phase !== 'wait') return;
      n = ((n | 0) % 37 + 37) % 37;
      RO.n = n; RO.srvPay = srvPay; RO.srvMult = srvMult;
      RO.phase = 'spin'; RO.t0 = performance.now(); RO.dur = 2600;
      RO.phi0 = CS.wheel ? CS.wheel.rotation.y : 0;
      RO.aN = rouPocketLocal(n);
      let dphi = (RO.aN - REST_ANGLE - RO.phi0) % ONE; if (dphi < 0) dphi += ONE;
      RO.phiEnd = RO.phi0 + ONE * 6 + dphi;
      try { CS.wheelSpeed = 17; } catch (e) { }
      RO.tickAcc = 0;
    };
    if (useSrv) {
      CS.api.req('POST', '/casino/roulette', { bet: bet, pick: type }).then(rr => {
        if (RO.phase !== 'wait') return;
        if (!rr.ok) {
          RO.busy = false; RO.phase = 'idle'; RO.type = null; clearRouPadHighlight(); syncHudButtons();
          RO.lastMsg = (rr.err || 'SERVER ERROR').toUpperCase(); setHudResult(RO.lastMsg, 'lose'); try { CS.casSfx('err'); } catch (e) { }
          return;
        }
        CS.api.applyWallet(rr.data.wallet); updBal();
        begin(rr.data.n, rr.data.pay, rr.data.mult);
      }).catch(() => {
        if (RO.phase !== 'wait') return;
        RO.busy = false; RO.phase = 'idle'; RO.type = null; clearRouPadHighlight(); syncHudButtons();
        RO.lastMsg = 'SERVER UNREACHABLE'; setHudResult(RO.lastMsg, 'lose');
      });
    } else {
      const n = (typeof CS.rouNext === 'number') ? CS.rouNext : ((Math.random() * 37) | 0);
      begin(n, null, null);
    }
  }
  function rouIdle(dt, now) {
    if (CS.wheel) CS.wheel.rotation.y += dt * 0.14;
    const last = RO.lastN == null ? 0 : RO.lastN;
    if (CS.wheel) rouPlaceBall(rouPocketLocal(last) - CS.wheel.rotation.y, 0.50, 1.148);
    for (const p of CS.rouPads || []) {
      if (p.userData.casOn) { p.scale.setScalar(1.1 + 0.05 * Math.sin(now * 0.008)); if (p.material) p.material.emissiveIntensity = 0.85; }
      else { p.scale.setScalar(1); if (p.material) p.material.emissiveIntensity = 0.25; }
    }
  }
  function rouTick(dt, now) {
    if (RO.phase === 'wait') {
      if (CS.wheel) CS.wheel.rotation.y += dt * 11;
      rouPlaceBall((now * 0.004) % ONE, 0.6, 1.148);
      for (const p of CS.rouPads || []) {
        if (p.userData.casOn) { p.scale.setScalar(1.1 + 0.05 * Math.sin(now * 0.008)); if (p.material) p.material.emissiveIntensity = 0.9; }
      }
      return;
    }
    if (RO.phase === 'spin') {
      const t = Math.min(1, Math.max(0, (now - RO.t0) / RO.dur));
      const e = 1 - Math.pow(1 - t, 3);
      const phi = RO.phi0 + (RO.phiEnd - RO.phi0) * e;
      if (CS.wheel) CS.wheel.rotation.y = phi;
      const e55 = 1 - Math.pow(1 - 0.55, 3);
      const pocket55 = RO.aN - (RO.phi0 + (RO.phiEnd - RO.phi0) * e55);
      let ballAngle, rad, by;
      if (t < 0.55) {
        const u = t / 0.55, eu = 1 - Math.pow(1 - u, 2);
        ballAngle = pocket55 + ONE * 5 * (1 - eu);
        rad = 0.6 - 0.1 * u;
        by = 1.148;
      } else {
        const u = (t - 0.55) / 0.45;
        ballAngle = RO.aN - phi;
        rad = 0.5;
        by = 1.148 + Math.abs(Math.sin(u * Math.PI * 5)) * 0.022 * (1 - u);
      }
      rouPlaceBall(ballAngle, rad, by);
      RO.tickAcc += dt;
      if (t < 0.96 && RO.tickAcc > 0.085) { RO.tickAcc = 0; try { CS.casSfx('tick', 0.2); } catch (e) { } }
      for (const p of CS.rouPads || []) {
        if (p.userData.casOn) { p.scale.setScalar(1.1 + 0.05 * Math.sin(now * 0.008)); if (p.material) p.material.emissiveIntensity = 0.9; }
      }
      if (t >= 1) {
        if (CS.wheel) CS.wheel.rotation.y = RO.phiEnd;
        rouPlaceBall(REST_ANGLE, 0.5, 1.148);
        RO.lastN = RO.n;
        const n = RO.n, c = rouColor(n), pick = RO.type;
        let mult = RO.srvMult;
        if (mult == null) {
          mult = 0;
          if (pick === 'red' && c === 'red') mult = 2; else if (pick === 'black' && c === 'black') mult = 2; else if (pick === 'green' && c === 'green') mult = 14;
          else if (pick === 'odd' && n !== 0 && n % 2 === 1) mult = 2; else if (pick === 'even' && n !== 0 && n % 2 === 0) mult = 2;
        }
        RO.busy = false; RO.phase = 'idle'; RO.type = null; clearRouPadHighlight(); CS.wheelSpeed = 0;
        const pay = settle(RO.bet, mult, 'BALL ON ' + n + ' ' + c.toUpperCase(), RO.srvPay);
        RO.lastMsg = hudResLast;
        RO.srvPay = null; RO.srvMult = null;
        syncHudButtons(); updBal();
      }
      return;
    }
    rouIdle(dt, now);
  }

  /* ================= PLINKO ================= */
  const PL_MULT = [13, 3, 1.3, 0.7, 0.4, 0.2, 0.2, 0.2, 0.4, 0.7, 1.3, 3, 13];
  const PL_COL = ['#ff2fd0', '#ff6b6b', '#ffc93a', '#ffc93a', '#8a5cff', '#2fe6ff', '#7dffb0', '#2fe6ff', '#8a5cff', '#ffc93a', '#ffc93a', '#ff6b6b', '#ff2fd0'];
  const PL_ROWS = 12;
  const PL_MAX = 16;
  CS.plForcedBucket = null;
  const PL = { bet: 50, busy: false, phase: 'idle', t0: 0, dur: 1050, dirs: [], k: 0, srvPay: null, landed: -1, landT: 0, lastRow: -1, lastMsg: '', balls: [], reqQueue: [], flightBatch: null, flight: false, gen: 0, feed: [], landedMap: {}, lastDropT: 0, tickSfxT: 0 };
  const PL_PTS = []; for (let i = 0; i < 14; i++) PL_PTS.push({ x: 0, y: 0 });
  function plActiveCount() {
    let n = PL.reqQueue.length + (PL.flightBatch ? PL.flightBatch.length : 0);
    for (const b of PL.balls) { if (!b.done) n++; }
    return n;
  }
  function plPushFeed(txt) {
    try {
      PL.feed.push(txt);
      while (PL.feed.length > 5) PL.feed.shift();
      if (hudFeedEl) hudFeedEl.textContent = PL.feed.join('  ·  ');
    } catch (e) { }
  }
  function plAcquireMesh() {
    const pool = CS.plinkoBalls || [];
    for (const m of pool) { if (!m.visible) return m; }
    return pool.length ? pool[0] : null;
  }
  function plLocalDirs() {
    let dirs = [], k = 0;
    if (typeof CS.plForcedBucket === 'number') {
      k = Math.max(0, Math.min(12, CS.plForcedBucket | 0));
      for (let i = 0; i < PL_ROWS; i++) dirs.push(i < k ? 1 : 0);
      for (let i = dirs.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = dirs[i]; dirs[i] = dirs[j]; dirs[j] = t; }
    } else {
      for (let i = 0; i < PL_ROWS; i++) { const dd = Math.random() < 0.5 ? 0 : 1; dirs.push(dd); k += dd; }
    }
    return { dirs: dirs, k: k };
  }
  function plLaunchBall(dirs, k, bet, pending) {
    const mesh = plAcquireMesh();
    const pts = [];
    let cum = 0; const sp = 2.3 / 11;
    pts.push({ x: 0, y: 4.04 });
    for (let i = 0; i < PL_ROWS; i++) { cum += (dirs[i] ? 1 : 0); pts.push({ x: (cum - (i + 1) / 2) * sp, y: 3.62 - i * 0.235 }); }
    pts.push({ x: ((((k | 0) % 13) + 13) % 13 - 6) * 0.2, y: 0.9 });
    const ball = { mesh: mesh, dirs: dirs || [], k: (((k | 0) % 13) + 13) % 13, pts: pts, bet: bet, pending: pending || null, t0: performance.now(), dur: 1050, lastRow: -1, done: false, landedAt: 0 };
    PL.balls.push(ball);
    if (mesh) { mesh.visible = true; mesh.position.set(pts[0].x, pts[0].y, 0.25); }
    PL.busy = true; PL.phase = 'bounce';
    PL.lastMsg = 'DROPPING...'; setHudResult('DROPPING...', '');
    syncHudButtons();
    return ball;
  }
  function pumpPlinkoRequests() {
    if (PL.flight || !PL.reqQueue.length || CS.stationMode !== 'plinko') return;
    const first = PL.reqQueue[0];
    const batch = [];
    while (PL.reqQueue.length && batch.length < PL_MAX && PL.reqQueue[0].bet === first.bet) batch.push(PL.reqQueue.shift());
    PL.flight = true; PL.flightBatch = batch;
    const gen = PL.gen;
    const doneFlight = () => { PL.flight = false; PL.flightBatch = null; syncHudButtons(); pumpPlinkoRequests(); };
    CS.api.req('POST', '/casino/plinko', { bet: first.bet, count: batch.length }).then(rr => {
      if (!rr.ok || !rr.data) {
        for (const it of batch) { releasePending(it.pending); it.pending.committed = true; }
        if (gen === PL.gen) {
          PL.lastMsg = ((rr && rr.err) || 'SERVER ERROR').toUpperCase(); setHudResult(PL.lastMsg, 'lose'); try { CS.casSfx('err'); } catch (e) { }
          syncHudButtons();
        }
        if (gen === PL.gen) refreshWalletAfterFailure();
        doneFlight(); return;
      }
      const balls = rr.data.balls || [{ dirs: rr.data.dirs, bucket: rr.data.bucket, mult: rr.data.mult, pay: rr.data.pay, delta: rr.data.delta }];
      for (let i = 0; i < batch.length; i++) {
        const it = batch[i], bd = balls[i] || balls[0] || {};
        const p = it.pending;
        p.pay = bd.pay != null ? bd.pay : null; p.mult = bd.mult != null ? bd.mult : null;
        p.delta = bd.delta || rr.data.delta || null;
        p.forceDelta = true; // per-ball reveal commits; never snapshot-apply mid-batch (would spoil later balls)
        if (gen !== PL.gen || CS.stationMode !== 'plinko') { commitPending(p); continue; }
        plLaunchBall(bd.dirs || [], bd.bucket != null ? bd.bucket : 0, it.bet, p);
      }
      if (gen !== PL.gen) { for (const it of batch) { if (!it.pending.committed) commitPending(it.pending); } }
      doneFlight();
    }).catch(() => {
      for (const it of batch) { if (!it.pending.committed) { releasePending(it.pending); it.pending.committed = true; } }
      if (gen === PL.gen) { PL.lastMsg = 'SERVER UNREACHABLE'; setHudResult(PL.lastMsg, 'lose'); syncHudButtons(); refreshWalletAfterFailure(); }
      doneFlight();
    });
  }
  function plinkoStop() {
    PL.gen++;
    if (plHoldTimer) { clearInterval(plHoldTimer); plHoldTimer = 0; }
    // commit received server outcomes silently; abandon guest stakes; in-flight responses commit via gen mismatch
    for (const it of PL.reqQueue) {
      if (it.pending && !it.pending.committed) { if (it.pending.wallet || it.pending.delta) commitPending(it.pending); else if (it.pending.guest) abandonGuestPending(it.pending); else releasePending(it.pending); }
    }
    PL.reqQueue = [];
    if (PL.flightBatch) {
      for (const it of PL.flightBatch) {
        if (it.pending && !it.pending.committed) {
          if (it.pending.wallet || it.pending.delta) commitPending(it.pending);
          else if (it.pending.guest) abandonGuestPending(it.pending);
          else releasePending(it.pending);
        }
      }
      PL.flightBatch = null; PL.flight = false;
    }
    for (const b of PL.balls) {
      if (b.pending && !b.pending.committed) {
        if (b.pending.wallet || b.pending.delta) commitPending(b.pending);
        else if (b.pending.guest) abandonGuestPending(b.pending);
        else releasePending(b.pending);
      }
      if (b.mesh) b.mesh.visible = false;
    }
    PL.balls = []; PL.busy = false; PL.phase = 'idle'; PL.landed = -1; PL.landedMap = {};
    clearPlinkoHighlight();
  }
  function clearPlinkoHighlight() { for (const b of CS.plinkoBuckets || []) { if (b.mesh) b.mesh.scale.set(1, 1, 1); if (b.mat) b.mat.emissiveIntensity = 0.42; } }
  function plinkoDrop() {
    if (CS.stationMode !== 'plinko') return;
    const nowMs = performance.now();
    if (nowMs - PL.lastDropT < 130) return;
    if (plActiveCount() >= PL_MAX) return;
    const bet = PL.bet;
    if (availMoney() < bet) { setHudResult('NOT ENOUGH MONEY!', 'lose'); try { CS.casSfx('err'); } catch (e) { } return; }
    PL.lastDropT = nowMs;
    const useSrv = apiOn();
    reserveStake(bet);
    const pending = newPending(bet, !useSrv);
    try { CS.casSfx('spin'); } catch (e) { }
    if (useSrv) {
      PL.reqQueue.push({ bet: bet, pending: pending });
      syncHudButtons();
      pumpPlinkoRequests();
    } else {
      const ld = plLocalDirs();
      plLaunchBall(ld.dirs, ld.k, bet, pending);
    }
  }
  function plinkoLand(ball) {
    if (!ball || ball.done) return;
    ball.done = true; ball.landedAt = performance.now();
    PL.landed = ball.k; PL.landT = ball.landedAt; PL.k = ball.k; PL.dirs = ball.dirs;
    PL.landedMap[ball.k] = { until: ball.landedAt + 1500, t0: ball.landedAt };
    const bx = (ball.k - 6) * 0.2;
    if (ball.mesh) ball.mesh.position.set(bx, 0.9, 0.25);
    const mult = PL_MULT[ball.k];
    const pay = settle(ball.bet, mult, mult + 'x BUCKET!', ball.pending ? ball.pending.pay : null, ball.pending);
    PL.lastMsg = hudResLast;
    plPushFeed(mult + 'x · ' + fmt(pay));
    if (!PL.balls.some(b => !b.done) && !PL.reqQueue.length && !PL.flight) { PL.busy = false; PL.phase = 'idle'; }
    syncHudButtons(); updBal();
  }
  function plinkoTick(dt, now) {
    for (let i = PL.balls.length - 1; i >= 0; i--) {
      const ball = PL.balls[i];
      if (!ball.done) {
        const t = Math.min(1, Math.max(0, (now - ball.t0) / ball.dur));
        const fi = t * 13, i0 = Math.min(12, Math.floor(fi)), f = fi - i0;
        const a = ball.pts[i0], b2 = ball.pts[i0 + 1];
        const bx = a.x + (b2.x - a.x) * f;
        const by = a.y + (b2.y - a.y) * f + Math.sin(f * Math.PI) * 0.045;
        if (ball.mesh) { ball.mesh.visible = true; ball.mesh.position.set(bx, by, 0.25); }
        if (i0 !== ball.lastRow) {
          ball.lastRow = i0;
          if (i0 > 0 && now - PL.tickSfxT > 55) { PL.tickSfxT = now; try { CS.casSfx('tick', 0.45); } catch (e) { } }
        }
        if (t >= 1) plinkoLand(ball);
      } else if (now - ball.landedAt > 1500) {
        if (ball.mesh) ball.mesh.visible = false;
        PL.balls.splice(i, 1);
      }
    }
    // bucket highlights: pulse every bucket with a fresh landing, reset the rest
    let anyLand = false;
    for (const bk in PL.landedMap) { if (PL.landedMap[bk].until >= now) anyLand = true; else delete PL.landedMap[bk]; }
    if (anyLand) {
      for (const b of CS.plinkoBuckets || []) {
        const lm = PL.landedMap[b.k];
        if (lm) {
          const age = now - lm.t0;
          const pulse = 1 + 0.14 * Math.abs(Math.sin(age * 0.012));
          if (b.mesh) b.mesh.scale.set(pulse, pulse, pulse);
          if (b.mat) b.mat.emissiveIntensity = 0.42 + 1.1 * Math.max(0, 1 - age / 1500);
        } else { if (b.mesh) b.mesh.scale.set(1, 1, 1); if (b.mat) b.mat.emissiveIntensity = 0.42; }
      }
    } else if (PL.landed >= 0) { clearPlinkoHighlight(); }
    if (!PL.balls.some(b => !b.done) && !PL.reqQueue.length && !PL.flight) PL.busy = false;
    if (CS.plinkoDropBtn) { const k = 1 + 0.03 * Math.sin(now * 0.005); CS.plinkoDropBtn.scale.set(k, k, 1); }
    if (CS.plinkoChute) CS.plinkoChute.rotation.z = now * 0.002;
  }

  /* ================= BLACKJACK ================= */
  function bjDeck() {
    const d = []; for (const s of ['♠', '♥', '♦', '♣']) for (const r of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) d.push({ r: r, s: s });
    for (let i = d.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = d[i]; d[i] = d[j]; d[j] = t; } return d;
  }
  function bjVal(cards) {
    let v = 0, a = 0; for (const c of cards) { if (c.r === 'A') { v += 11; a++; } else if (c.r === 'J' || c.r === 'Q' || c.r === 'K') v += 10; else v += +c.r; }
    while (v > 21 && a > 0) { v -= 10; a--; } return v;
  }
  const BJ_SUIT = { '♠': 'spade', '♥': 'heart', '♦': 'diamond', '♣': 'club' };
  const BJ = { bet: 50, phase: 'bet', deck: [], p: [], d: [], stake: 0, serverRound: null, holeHidden: true, timers: [], dealInfo: null, result: '' };
  let bjActiveP = [], bjActiveD = [], bjPool = [], bjPoolUsed = 0;
  const BJ_CHIP_COL = [0xd42a3a, 0x2a6ed4, 0x2a9d5a, 0xf0f0e8, 0x1a1a22, 0xd8a22a, 0x8a5cff, 0xff2fd0];
  function bjStop() {
    for (const id of BJ.timers) clearTimeout(id);
    BJ.timers = [];
    // normal exits are only allowed in 'bet' / 'done'; a forced exit (leave casino) resets any half-played hand visually
    if (BJ.phase !== 'bet' && BJ.phase !== 'done') {
      BJ.phase = 'bet'; BJ.serverRound = null; BJ.result = ''; BJ.holeHidden = true;
      bjClearCards();
    }
  }
  function bjLater(fn, ms) {
    const id = setTimeout(() => {
      const i = BJ.timers.indexOf(id); if (i >= 0) BJ.timers.splice(i, 1);
      if (CS.stationMode !== 'blackjack') return;
      try { fn(); } catch (e) { console.warn('[blackjack]', e); }
    }, ms);
    BJ.timers.push(id); return id;
  }
  function bjClearCards() {
    for (const c of bjPool) { c.mesh.visible = false; c.mesh.scale.set(1, 1, 1); c.mesh.position.set(0, -5, 0); c.mesh.userData.casBj = 'none'; c.anim = null; c.flip = null; c.onLand = null; c.card = null; c.who = null; }
    bjActiveP = []; bjActiveD = []; bjPoolUsed = 0;
  }
  function bjDrawFaceInto(pool, card) {
    const ctx = pool.ctx; ctx.clearRect(0, 0, 128, 180);
    try { CS.drawCardFace(ctx, 128, 180, card.r, BJ_SUIT[card.s] || 'spade'); } catch (e) { }
    pool.tex.needsUpdate = true;
  }
  function bjAcquire() {
    if (!bjPool.length) return null;
    if (bjPoolUsed >= bjPool.length) return bjPool[bjPoolUsed % bjPool.length];
    return bjPool[bjPoolUsed++];
  }
  function bjTarget(who, index, count) {
    const spacing = who === 'p' ? 0.17 : 0.16;
    const z = who === 'p' ? 0.7 : 0.21;
    return { x: (index - (count - 1) / 2) * spacing, z: z };
  }
  function bjRetarget(who, skip) {
    const arr = who === 'p' ? bjActiveP : bjActiveD; const n = arr.length;
    for (let i = 0; i < n; i++) {
      const c = arr[i]; if (c === skip) continue;
      const t = bjTarget(who, i, n);
      const m = c.mesh;
      if (c.anim) { c.anim.toX = t.x; c.anim.toZ = t.z; c.anim.toY = 1.002 + (i % 4) * 0.002; }
      else if (Math.abs(m.position.x - t.x) > 0.002 || Math.abs(m.position.z - t.z) > 0.002) {
        c.anim = { t0: performance.now(), delay: 0, dur: 170, fromX: m.position.x, fromY: m.position.y, fromZ: m.position.z, toX: t.x, toY: 1.002 + (i % 4) * 0.002, toZ: t.z, arc: 0 };
      }
    }
  }
  function bjCardTo(who, index, card, faceUp, delay) {
    const count = (who === 'p' ? BJ.p.length : BJ.d.length);
    const pool = bjAcquire(); if (!pool) return null;
    const pos = bjTarget(who, index, count);
    pool.card = card; pool.who = who; pool.faceUp = !!faceUp; pool.tag = who === 'p' ? 'hit' : 'none';
    pool.mesh.visible = false; pool.mesh.scale.set(1, 1, 1);
    pool.mesh.userData.casBj = pool.tag;
    bjDrawFaceInto(pool, card);
    pool.mesh.material.map = faceUp ? pool.tex : CS.bjBackTex;
    pool.mesh.material.emissiveMap = faceUp ? pool.tex : CS.bjBackTex;
    pool.mesh.material.needsUpdate = true;
    const sx = 0.86, sy = 1.08, sz = 0.16;
    pool.mesh.position.set(sx, sy, sz);
    pool.anim = { t0: performance.now(), delay: delay || 0, dur: 270, fromX: sx, fromY: sy, fromZ: sz, toX: pos.x, toY: 1.002 + (index % 4) * 0.002, toZ: pos.z, arc: 0.32 };
    pool.flip = null;
    if (who === 'p') bjActiveP.push(pool); else bjActiveD.push(pool);
    bjRetarget(who, pool);
    return pool;
  }
  function bjFlip(pool, reveal, dur, done) {
    if (!pool) { if (done) done(); return; }
    pool.flip = { t0: performance.now(), dur: dur || 320, reveal: !!reveal, swapped: false, done: done || null };
  }
  function bjRevealHole() {
    if (!BJ.holeHidden) return;
    BJ.holeHidden = false;
    const c = bjActiveD[1];
    if (c && !c.faceUp && !c.flip) { bjFlip(c, true, 320); try { CS.casSfx('card'); } catch (e) { } }
  }
  function bjTickCards(now) {
    for (let w = 0; w < 2; w++) {
      const arr = w === 0 ? bjActiveP : bjActiveD;
      for (let i = 0; i < arr.length; i++) {
        const c = arr[i], m = c.mesh;
        if (c.anim) {
          const el = now - c.anim.t0 - c.anim.delay;
          if (el < 0) { m.visible = false; }
          else {
            m.visible = true;
            const k = c.anim.dur > 0 ? Math.min(1, el / c.anim.dur) : 1;
            const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
            m.position.x = c.anim.fromX + (c.anim.toX - c.anim.fromX) * e;
            m.position.z = c.anim.fromZ + (c.anim.toZ - c.anim.fromZ) * e;
            m.position.y = c.anim.fromY + (c.anim.toY - c.anim.fromY) * e + Math.sin(Math.PI * k) * (c.anim.arc || 0);
            if (k >= 1) {
              m.position.set(c.anim.toX, c.anim.toY, c.anim.toZ); c.anim = null;
              if (c.onLand) { const cb = c.onLand; c.onLand = null; cb(); }
            }
          }
        }
        if (c.flip) {
          const k = Math.min(1, (now - c.flip.t0) / c.flip.dur);
          const sc = Math.max(0.03, Math.abs(1 - 2 * k));
          m.scale.x = sc;
          if (!c.flip.swapped && k >= 0.5) {
            c.flip.swapped = true;
            if (c.flip.reveal) { m.material.map = c.tex; m.material.emissiveMap = c.tex; c.faceUp = true; }
            else { m.material.map = CS.bjBackTex; m.material.emissiveMap = CS.bjBackTex; c.faceUp = false; }
            m.material.needsUpdate = true;
          }
          if (k >= 1) { m.scale.x = 1; const d = c.flip.done; c.flip = null; if (d) d(); }
        }
      }
    }
  }
  function updateBjPadsState() {
    if (!CS.bjPads) return;
    const ph = BJ.phase;
    for (const p of CS.bjPads) {
      const t = p.userData.casBj;
      let on = false;
      if (t === 'deal') on = (ph === 'bet' || ph === 'done');
      else if (t === 'hit' || t === 'stand') on = (ph === 'play');
      else if (t === 'double') on = (ph === 'play' && BJ.p.length === 2 && M.money >= BJ.stake);
      p.userData.casOn = on;
      if (p.userData.baseMat) p.userData.baseMat.emissiveIntensity = on ? 0.75 : 0.22;
    }
  }
  function updateBjChips() {
    if (!CS.bjChipMeshes) return;
    const amt = (BJ.phase === 'bet' || BJ.phase === 'done') ? BJ.bet : (BJ.stake || BJ.bet);
    const n = Math.max(1, Math.min(CS.bjChipMeshes.length, Math.round(Math.log2(Math.max(16, amt) / 16)) + 1));
    for (let i = 0; i < CS.bjChipMeshes.length; i++) {
      const m = CS.bjChipMeshes[i];
      m.visible = i < n;
      if (m.visible) { m.position.y = 0.02 + i * 0.021; m.rotation.y = i * 0.35; }
    }
  }
  function pulseBjPads(now) {
    if (!CS.bjPads) return;
    for (const p of CS.bjPads) {
      if (p.userData.casOn) p.scale.setScalar(1.06 + 0.05 * Math.sin(now * 0.007 + (p.position.x || 0)));
      else p.scale.setScalar(1);
    }
  }
  function bjClick(tag) {
    if (CS.stationMode !== 'blackjack') return;
    if (tag === 'deal') { if (BJ.phase === 'bet' || BJ.phase === 'done') bjDeal(); }
    else if (tag === 'hit' || tag === 'stand' || tag === 'double') { if (BJ.phase === 'play') bjAction(tag); }
  }
  function bjRevealAndFinish(info) {
    bjRevealHole();
    bjLater(() => { if (CS.stationMode !== 'blackjack') return; BJ.serverRound = null; bjFinish(info.mult, info.label || '', info.pay); }, 360);
  }
  function bjFinish(mult, label, serverPay) {
    BJ.phase = 'done'; BJ.serverRound = null;
    bjRevealHole();
    const pay = settle(BJ.stake, mult, label, serverPay);
    BJ.result = hudResLast || label;
    syncHudButtons(); updBal();
  }
  function bjBeginDeal() {
    BJ.holeHidden = true;
    bjClearCards();
    if (BJ.p[0]) bjCardTo('p', 0, BJ.p[0], true, 0);
    if (BJ.d[0]) bjCardTo('d', 0, BJ.d[0], true, 130);
    if (BJ.p[1]) bjCardTo('p', 1, BJ.p[1], true, 260);
    if (BJ.d[1]) bjCardTo('d', 1, BJ.d[1], false, 390);
    try { CS.casSfx('card'); } catch (e) { }
    bjLater(bjAfterDeal, 760);
  }
  function bjAfterDeal() {
    if (CS.stationMode !== 'blackjack') return;
    const pv = bjVal(BJ.p), dv = bjVal(BJ.d);
    if (BJ.dealInfo) {
      const info = BJ.dealInfo; BJ.dealInfo = null;
      if (info.status === 'done') {
        setHudResult('DEALING...', '');
        bjLater(() => { bjRevealHole(); bjLater(() => { if (CS.stationMode !== 'blackjack') return; BJ.serverRound = null; bjFinish(info.mult, info.label || '', info.pay); }, 380); }, 0);
      } else {
        BJ.phase = 'play'; setHudResult('YOUR MOVE · ' + pv + ' vs ' + bjVal([BJ.d[0]]) + ' + ?', ''); syncHudButtons();
      }
      return;
    }
    if (pv === 21 || dv === 21) {
      bjRevealHole();
      bjLater(() => {
        if (CS.stationMode !== 'blackjack') return;
        let mult = 0, label = '';
        if (pv === 21 && dv === 21) { mult = 1; label = 'BOTH BLACKJACK · PUSH'; }
        else if (pv === 21) { mult = 2.5; label = 'BLACKJACK!'; }
        else { mult = 0; label = 'DEALER BLACKJACK ' + dv; }
        bjFinish(mult, label);
      }, 400);
    } else {
      BJ.phase = 'play'; setHudResult('YOUR MOVE · ' + pv, ''); syncHudButtons();
    }
  }
  function bjDeal() {
    if (CS.stationMode !== 'blackjack') return;
    if (BJ.phase !== 'bet' && BJ.phase !== 'done') return;
    const bet = BJ.bet;
    if (M.money < bet) { setHudResult('NOT ENOUGH MONEY!', 'lose'); try { CS.casSfx('err'); } catch (e) { } return; }
    for (const id of BJ.timers) clearTimeout(id); BJ.timers = [];
    bjClearCards();
    BJ.dealInfo = null; BJ.serverRound = null; BJ.holeHidden = true; BJ.result = ''; BJ.stake = 0;
    if (apiOn()) {
      BJ.phase = 'dealing'; syncHudButtons(); setHudResult('DEALING...', '');
      try { CS.casSfx('card'); } catch (e) { }
      CS.api.req('POST', '/casino/blackjack/start', { bet: bet }).then(rr => {
        if (CS.stationMode !== 'blackjack') return;
        if (!rr.ok) {
          BJ.phase = 'bet'; syncHudButtons();
          const t = (rr.err || 'SERVER ERROR').toUpperCase(); BJ.result = t; setHudResult(t, 'lose'); try { CS.casSfx('err'); } catch (e) { }
          return;
        }
        CS.api.applyWallet(rr.data.wallet); updBal();
        BJ.serverRound = rr.data.roundId || null;
        BJ.stake = rr.data.stake || bet;
        BJ.p = Array.isArray(rr.data.p) ? rr.data.p : [];
        BJ.d = Array.isArray(rr.data.d) ? rr.data.d : [];
        BJ.dealInfo = { status: rr.data.status, mult: rr.data.mult, pay: rr.data.pay, label: rr.data.label };
        bjBeginDeal();
      }).catch(() => {
        if (CS.stationMode !== 'blackjack') return;
        BJ.phase = 'bet'; syncHudButtons(); setHudResult('SERVER UNREACHABLE', 'lose');
      });
    } else {
      if (!CS.casSpend(bet)) { setHudResult('NOT ENOUGH MONEY!', 'lose'); return; }
      BJ.phase = 'dealing'; BJ.deck = bjDeck();
      BJ.p = [BJ.deck.pop(), BJ.deck.pop()]; BJ.d = [BJ.deck.pop(), BJ.deck.pop()];
      BJ.stake = bet; BJ.serverRound = null; updBal();
      syncHudButtons(); setHudResult('DEALING...', '');
      bjBeginDeal();
    }
  }
  function bjHandleServerAction(rr, action) {
    if (!rr.ok) {
      BJ.phase = 'play'; syncHudButtons();
      const t = (rr.err || 'SERVER ERROR').toUpperCase(); BJ.result = t; setHudResult(t, 'lose'); try { CS.casSfx('err'); } catch (e) { }
      return;
    }
    CS.api.applyWallet(rr.data.wallet); updBal();
    const oldP = BJ.p.length, oldD = BJ.d.length;
    BJ.p = Array.isArray(rr.data.p) ? rr.data.p : BJ.p;
    BJ.d = Array.isArray(rr.data.d) ? rr.data.d : BJ.d;
    BJ.stake = rr.data.stake || BJ.stake;
    const newP = BJ.p.length, newD = BJ.d.length;
    const done = rr.data.status === 'done';
    let delay = 0;
    for (let i = oldP; i < newP; i++) { bjCardTo('p', i, BJ.p[i], true, delay); delay += 280; }
    const reveal = done || action === 'stand' || action === 'double';
    if (reveal && BJ.holeHidden) {
      if (newP > oldP) { bjLater(() => { bjRevealHole(); }, delay); delay += 380; }
      else { bjRevealHole(); delay += 380; }
    }
    if (done) {
      for (let i = oldD; i < newD; i++) {
        const card = BJ.d[i], ii = i;
        bjLater(() => { if (CS.stationMode !== 'blackjack') return; bjCardTo('d', ii, card, true, 0); try { CS.casSfx('card'); } catch (e) { } }, delay);
        delay += 380;
      }
      const info = { mult: rr.data.mult, label: rr.data.label || '', pay: rr.data.pay };
      bjLater(() => { if (CS.stationMode !== 'blackjack') return; BJ.serverRound = null; bjFinish(info.mult, info.label, info.pay); }, Math.max(380, delay + 300));
    } else {
      bjLater(() => {
        if (CS.stationMode !== 'blackjack') return;
        BJ.phase = 'play'; const pv = bjVal(BJ.p);
        setHudResult('YOUR MOVE · ' + pv, ''); syncHudButtons();
      }, Math.max(260, newP > oldP ? 290 : 100));
    }
  }
  function bjDealerPlayLocal() {
    BJ.phase = 'dealer'; syncHudButtons(); setHudResult('DEALER PLAYS...', '');
    bjRevealHole();
    const step = () => {
      if (CS.stationMode !== 'blackjack') return;
      if (bjVal(BJ.d) < 17) {
        BJ.d.push(BJ.deck.pop());
        bjCardTo('d', BJ.d.length - 1, BJ.d[BJ.d.length - 1], true, 0);
        try { CS.casSfx('card'); } catch (e) { }
        bjLater(step, 450);
      } else {
        const pv = bjVal(BJ.p), dv = bjVal(BJ.d);
        let mult = 0, label = '';
        if (pv > 21) { mult = 0; label = 'BUST ' + pv; }
        else if (dv > 21) { mult = 2; label = 'DEALER BUST!'; }
        else if (pv > dv) { mult = 2; label = 'YOU WIN ' + pv + ' vs ' + dv; }
        else if (pv === dv) { mult = 1; label = 'PUSH ' + pv; }
        else { mult = 0; label = 'DEALER WINS ' + dv + ' vs ' + pv; }
        bjFinish(mult, label);
      }
    };
    bjLater(step, 500);
  }
  function bjAction(action) {
    if (CS.stationMode !== 'blackjack' || BJ.phase !== 'play') return;
    if (action === 'hit') {
      if (BJ.serverRound) {
        BJ.phase = 'anim'; syncHudButtons(); setHudResult('YOUR MOVE...', '');
        const rnd = BJ.serverRound;
        CS.api.req('POST', '/casino/blackjack/action', { roundId: rnd, action: 'hit' }).then(rr => {
          if (CS.stationMode !== 'blackjack') return; bjHandleServerAction(rr, 'hit');
        }).catch(() => { if (CS.stationMode === 'blackjack') { BJ.phase = 'play'; setHudResult('SERVER UNREACHABLE', 'lose'); syncHudButtons(); } });
        return;
      }
      BJ.phase = 'anim'; syncHudButtons(); setHudResult('YOUR MOVE...', '');
      BJ.p.push(BJ.deck.pop());
      try { CS.casSfx('card'); } catch (e) { }
      bjCardTo('p', BJ.p.length - 1, BJ.p[BJ.p.length - 1], true, 0);
      bjLater(() => {
        if (CS.stationMode !== 'blackjack') return;
        const v = bjVal(BJ.p);
        if (v > 21) {
          bjRevealHole();
          bjLater(() => { if (CS.stationMode === 'blackjack') bjFinish(0, 'BUST ' + v); }, 380);
        } else if (v === 21) bjDealerPlayLocal();
        else { BJ.phase = 'play'; setHudResult('YOUR MOVE · ' + v, ''); syncHudButtons(); }
      }, 310);
    } else if (action === 'stand') {
      if (BJ.serverRound) {
        BJ.phase = 'dealer'; syncHudButtons(); setHudResult('DEALER PLAYS...', '');
        const rnd = BJ.serverRound;
        CS.api.req('POST', '/casino/blackjack/action', { roundId: rnd, action: 'stand' }).then(rr => {
          if (CS.stationMode !== 'blackjack') return; bjHandleServerAction(rr, 'stand');
        }).catch(() => { if (CS.stationMode === 'blackjack') { BJ.phase = 'play'; setHudResult('SERVER UNREACHABLE', 'lose'); syncHudButtons(); } });
        return;
      }
      bjDealerPlayLocal();
    } else if (action === 'double') {
      if (BJ.serverRound) {
        BJ.phase = 'anim'; syncHudButtons(); setHudResult('YOUR MOVE...', '');
        const rnd = BJ.serverRound;
        CS.api.req('POST', '/casino/blackjack/action', { roundId: rnd, action: 'double' }).then(rr => {
          if (CS.stationMode !== 'blackjack') return; bjHandleServerAction(rr, 'double');
        }).catch(() => { if (CS.stationMode === 'blackjack') { BJ.phase = 'play'; setHudResult('SERVER UNREACHABLE', 'lose'); syncHudButtons(); } });
        return;
      }
      if (BJ.p.length !== 2 || M.money < BJ.stake) return;
      if (!CS.casSpend(BJ.stake)) return;
      BJ.stake *= 2; updBal(); try { CS.casSfx('chip'); } catch (e) { }
      BJ.phase = 'anim'; syncHudButtons();
      BJ.p.push(BJ.deck.pop());
      try { CS.casSfx('card'); } catch (e) { }
      bjCardTo('p', BJ.p.length - 1, BJ.p[BJ.p.length - 1], true, 0);
      bjLater(() => {
        if (CS.stationMode !== 'blackjack') return;
        if (bjVal(BJ.p) > 21) {
          const v = bjVal(BJ.p); bjRevealHole();
          bjLater(() => { if (CS.stationMode === 'blackjack') bjFinish(0, 'BUST ' + v); }, 380);
        } else bjDealerPlayLocal();
      }, 310);
    }
  }
  function bjTick(dt, now) {
    bjTickCards(now);
    pulseBjPads(now);
    for (const c of bjPool) {
      if (!c.mesh.visible) continue;
      // gentle idle bob only on nothing; keep cards static on felt
    }
  }

  /* ================= 3D FIXTURES (built lazily once the casino room exists) ================= */
  function makeCanvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); try { t.encoding = THREE.sRGBEncoding; } catch (e) { } t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  function buildRouPads() {
    CS.rouPads = []; CS.rou3dOwned = true;
    const defs = [
      { t: 'red', hex: '#c8102e', e: 0xc8102e, label: 'RED 2x', a: 0.55 },
      { t: 'black', hex: '#16161f', e: 0x16161f, label: 'BLACK 2x', a: 1.05 },
      { t: 'green', hex: '#0b8a3e', e: 0x0b8a3e, label: 'GREEN 14x', a: Math.PI / 2 },
      { t: 'odd', hex: '#3a2a6a', e: 0x3a2a6a, label: 'ODD 2x', a: 2.05 },
      { t: 'even', hex: '#3a2a6a', e: 0x3a2a6a, label: 'EVEN 2x', a: 2.55 }
    ];
    for (const d of defs) {
      const tex = makeCanvasTex(256, 144, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, d.hex); g.addColorStop(1, '#08040e'); c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#f2d27a'; c.lineWidth = 8; c.strokeRect(5, 5, w - 10, h - 10);
        c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 2; c.strokeRect(16, 16, w - 32, h - 32);
        c.font = '900 50px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff8e0'; c.fillText(d.label, w / 2, h / 2 + 3, w - 26);
      });
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.12, emissive: d.e, emissiveIntensity: 0.25, envMapIntensity: 0.55 });
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.20), mat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(Math.cos(d.a) * 0.9, 0.968, Math.sin(d.a) * 0.9);
      pad.userData.casBet = d.t; pad.userData.casOn = false;
      CS.rouGroup.add(pad); CS.rouPads.push(pad);
    }
    RO.lastN = null;
    if (CS.wheel) rouPlaceBall(rouPocketLocal(0) - CS.wheel.rotation.y, 0.5, 1.148);
  }
  function buildPlinko3D() {
    if (!CS.plinkoG) return;
    const ballM = new THREE.MeshStandardMaterial({ color: 0xffe27a, emissive: 0xffae00, emissiveIntensity: 1.2, roughness: 0.25, metalness: 0.35, envMapIntensity: 0.8 });
    const ballGeo = new THREE.SphereGeometry(0.075, 16, 12);
    CS.plinkoBalls = [];
    for (let i = 0; i < PL_MAX; i++) {
      const bmesh = new THREE.Mesh(ballGeo, ballM);
      bmesh.position.set(0, 4.04, 0.25); bmesh.visible = false; CS.plinkoG.add(bmesh); CS.plinkoBalls.push(bmesh);
    }
    CS.plinkoBall = CS.plinkoBalls[0] || null;
    const chute = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 22), new THREE.MeshBasicMaterial({ color: 0x7dffb0, toneMapped: false }));
    chute.position.set(0, 4.13, 0.25); CS.plinkoG.add(chute); CS.plinkoChute = chute;
    const btnTex = makeCanvasTex(512, 96, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a1470'); g.addColorStop(1, '#12062a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#2fe6ff'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8);
      c.font = '900 50px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#2fe6ff'; c.shadowBlur = 16; c.fillStyle = '#e8fbff'; c.fillText('DROP BALL', w / 2, h / 2 + 4);
    });
    const btnM = new THREE.MeshStandardMaterial({ map: btnTex, emissiveMap: btnTex, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.4, metalness: 0.2 });
    const btn = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.19, 0.06), btnM);
    btn.position.set(0, 0.56, 0.27); CS.plinkoG.add(btn); CS.plinkoDropBtn = btn;
    CS.plinkoBuckets = CS.plinkoBuckets || [];
  }
  function buildBj3D() {
    if (!CS.bjTable) return;
    const backTex = makeCanvasTex(128, 180, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#7a1028'); g.addColorStop(0.5, '#4a0a1a'); g.addColorStop(1, '#7a1028'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#e8c26a'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10);
      c.strokeStyle = 'rgba(232,194,106,.5)'; c.lineWidth = 2;
      for (let i = -h; i < w + h; i += 14) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); c.beginPath(); c.moveTo(i, h); c.lineTo(i + h, 0); c.stroke(); }
      c.fillStyle = 'rgba(232,194,106,.12)'; c.fillRect(18, 18, w - 36, h - 36);
      c.strokeStyle = '#e8c26a'; c.lineWidth = 3; c.beginPath(); c.arc(w / 2, h / 2, 22, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#e8c26a'; c.beginPath(); c.arc(w / 2, h / 2, 8, 0, Math.PI * 2); c.fill();
    });
    CS.bjBackTex = backTex;
    // card pool
    bjPool = []; bjPoolUsed = 0;
    for (let i = 0; i < 24; i++) {
      const cvs = document.createElement('canvas'); cvs.width = 128; cvs.height = 180; const ctx = cvs.getContext('2d');
      const tex = new THREE.CanvasTexture(cvs); try { tex.encoding = THREE.sRGBEncoding; } catch (e) { } tex.anisotropy = 4;
      const mat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.55, metalness: 0.02, emissiveMap: backTex, emissive: 0xffffff, emissiveIntensity: 0.1, envMapIntensity: 0.4 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.31), mat);
      mesh.rotation.x = -Math.PI / 2; mesh.position.set(0, -5, 0); mesh.visible = false; mesh.userData.casBj = 'none';
      CS.bjTable.add(mesh);
      bjPool.push({ mesh: mesh, mat: mat, tex: tex, ctx: ctx, cvs: cvs, card: null, who: null, faceUp: false, anim: null, flip: null, onLand: null });
    }
    // 3D action pads (HIT / STAND / DOUBLE / DEAL) on the felt
    CS.bjButtons = []; CS.bjPads = [];
    const pads = [
      { t: 'hit', label: 'HIT', col: 0x1f8a4c, x: -0.78, z: 0.43 },
      { t: 'stand', label: 'STAND', col: 0xc8102e, x: -0.54, z: 0.43 },
      { t: 'double', label: 'DOUBLE', col: 0xd8a22a, x: 0.54, z: 0.43 },
      { t: 'deal', label: 'DEAL', col: 0x2a6ed4, x: 0.78, z: 0.43 }
    ];
    for (const pd of pads) {
      const g = new THREE.Group(); g.position.set(pd.x, 0.995, pd.z); g.userData.casBj = pd.t; g.userData.casOn = false;
      const baseMat = new THREE.MeshStandardMaterial({ color: pd.col, roughness: 0.42, metalness: 0.25, emissive: pd.col, emissiveIntensity: 0.22, envMapIntensity: 0.7 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.1, 0.03, 18), baseMat); base.position.y = 0.016; base.userData.casBj = pd.t; g.add(base);
      const lt = makeCanvasTex(160, 64, (c, w, h) => {
        c.fillStyle = 'rgba(8,5,16,.55)'; c.fillRect(0, 0, w, h);
        c.font = '900 38px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(pd.label, w / 2, h / 2 + 2);
      });
      const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.068), new THREE.MeshBasicMaterial({ map: lt, toneMapped: false, transparent: true }));
      lbl.rotation.x = -Math.PI / 2; lbl.position.y = 0.034; lbl.userData.casBj = pd.t; g.add(lbl);
      g.userData.baseMat = baseMat;
      CS.bjTable.add(g); CS.bjPads.push(g); CS.bjButtons.push(g);
    }
    // 3D bet chip stack near the player
    const chipG = new THREE.Group(); chipG.position.set(0, 1.0, 0.97); chipG.userData.casBj = 'deal'; CS.bjTable.add(chipG);
    CS.bjChipMeshes = [];
    for (let i = 0; i < 8; i++) {
      const col = BJ_CHIP_COL[i % BJ_CHIP_COL.length];
      const cm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.08, emissive: col, emissiveIntensity: 0.08, envMapIntensity: 0.75 });
      const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.019, 16), cm);
      chip.position.set(0, 0.02 + i * 0.021, 0); chip.userData.casBj = 'deal'; chip.visible = false;
      chipG.add(chip); CS.bjChipMeshes.push(chip);
    }
    CS.bjButtons.push(chipG);
    // pool cards are clickable too: player cards act as HIT, dealer cards ignored
    for (const c of bjPool) CS.bjButtons.push(c.mesh);
    updateBjChips();
  }
  function ensureFixtures() {
    if (CS._g3dBuilt) return;
    if (!CS.stage || !CS.bjTable || !CS.rouGroup || !CS.plinkoG) return;
    CS._g3dBuilt = true;
    buildRouPads();
    buildPlinko3D();
    buildBj3D();
    initSlotsVisuals();
  }

  /* ================= JAZZY'S SHOP ================= */
  const SHOP = [
    { id: 'hat', kind: 'cos', name: '🎩 Top Hat', desc: 'A dapper black top hat with a crimson band.', price: 1500 },
    { id: 'chain', kind: 'cos', name: '📿 Gold Chain', desc: 'A shining 24k chain and medallion.', price: 900 },
    { id: 'shades', kind: 'cos', name: '🕶 Cool Shades', desc: 'Dark sunglasses. Zero glare.', price: 700 },
    { id: 'knuckles', kind: 'cos', name: '🥊 Gold Knuckles', desc: 'Solid gold bands on both fists.', price: 2500 },
    { id: 'crown', kind: 'cos', name: '👑 Royal Crown', desc: 'A gold crown set with ruby and sapphire gems.', price: 5000 },
    { id: 'halo', kind: 'cos', name: '😇 Golden Halo', desc: 'A slowly spinning halo of light above your head.', price: 3500 },
    { id: 'wings', kind: 'cos', name: '🪽 Gilded Wings', desc: 'Glowing feathered wings spread across your back.', price: 8000 },
    { id: 'cape', kind: 'cos', name: '🧣 Crimson Cape', desc: 'A royal velvet cape with gold trim and gem clasp.', price: 4500 },
    { id: 'aura', kind: 'cos', name: '✨ Neon Aura', desc: 'Pulsing energy rings and orbiting sparks around you.', price: 6000 },
    { id: 'iron', kind: 'up', name: '💪 Iron Fists', desc: '+10% melee damage per level.', max: 5, base: 600, growth: 1.7 },
    { id: 'tank', kind: 'up', name: '🛡 Thick Skin', desc: '+25 max HP per level.', max: 5, base: 500, growth: 1.7 },
    { id: 'feet', kind: 'up', name: '👟 Quick Feet', desc: '+4% move speed per level.', max: 3, base: 700, growth: 1.8 },
    { id: 'midas', kind: 'up', name: '🍀 Midas Luck', desc: '+8% casino winnings per level.', max: 5, base: 800, growth: 1.7 },
    { id: 'easy', kind: 'up', name: '💰 Easy Money', desc: '+15% coins from activities per level.', max: 5, base: 600, growth: 1.7 }
  ];
  function shopPrice(it) { if (it.kind === 'cos') return it.price; const lv = M.up[it.id] || 0; return Math.round(it.base * Math.pow(it.growth || 1.7, lv)); }
  async function shopBuy(id) {
    const it = SHOP.find(s => s.id === id); if (!it) return { ok: false, err: 'No such item' };
    if (it.kind === 'cos' && M.owned[id]) return { ok: false, err: 'Already owned' };
    if (it.kind === 'up' && (M.up[id] || 0) >= it.max) return { ok: false, err: 'Max level' };
    const price = shopPrice(it);
    if (apiOn()) {
      const rr = await CS.api.req('POST', '/shop/buy', { itemId: id });
      if (!rr.ok) return { ok: false, err: rr.err || 'Purchase failed' };
      CS.api.applyWallet(rr.data.wallet);
      CS.casApplyCosmetics();
      try { CS.casSfx('win'); CS.casCoinBurst(14, false); CS.casFlash('#ffcf4a'); } catch (e) { }
      return { ok: true, price: rr.data.price || price, server: true };
    }
    if (!CS.casSpend(price)) return { ok: false, err: 'Not enough money' };
    if (it.kind === 'cos') M.owned[id] = true; else M.up[id] = (M.up[id] || 0) + 1;
    CS.casApplyCosmetics();
    try { if (typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
    try { CS.casSfx('win'); CS.casCoinBurst(14, false); CS.casFlash('#ffcf4a'); } catch (e) { }
    return { ok: true, price: price };
  }
  const QUOTES = ['A fine choice, pal.', 'No refunds. Mostly.', 'You look richer already.', 'Cash only. I do not take bones.', 'The moustache stays on.', 'One of a kind. Trust me.', 'You drive a hard bargain.'];
  function casOpenShop() {
    const card = CS.casOpenModal(
      '<div class="cas-head"><h3 class="cas-title">JAZZY\'S SHOP</h3><button class="cas-x" id="cas-x">✕</button></div>' +
      '<div style="display:flex;align-items:center;gap:12px;margin-bottom:8px"><div style="font-size:38px">🐕</div><div><div style="font-weight:900;color:#fff">JAZZY</div><div style="font-size:12px;opacity:.85" id="cas-shop-q">"' + QUOTES[(Math.random() * QUOTES.length) | 0] + '"</div></div></div>' +
      '<div class="cas-shop-list" id="cas-shop-list"></div>' +
      '<div class="cas-msg" id="cas-msg"></div>' +
      '<div class="cas-note">Cosmetics show on your character (third-person / multiplayer) and upgrades work everywhere. Purchases stay on your account.</div>', true);
    if (!card) return;
    const msg = $c('cas-msg');
    function render() {
      const list = $c('cas-shop-list'); if (!list) return;
      list.innerHTML = SHOP.map(it => {
        const owned = it.kind === 'cos' ? !!M.owned[it.id] : false;
        const lv = it.kind === 'up' ? (M.up[it.id] || 0) : 0;
        const maxed = it.kind === 'up' && lv >= it.max;
        const price = shopPrice(it);
        const tag = it.kind === 'cos' ? (owned ? 'OWNED' : fmt(price)) : (maxed ? 'MAX LEVEL' : ('LV ' + lv + '/' + it.max + ' · ' + fmt(price)));
        return '<div class="cas-item' + (owned || maxed ? ' owned' : '') + '"><h4>' + it.name + '</h4><p>' + it.desc + '</p><div class="cas-row"><span class="cas-price">' + tag + '</span>' +
          '<button class="cas-btn sm" data-buy="' + it.id + '"' + (owned || maxed ? ' disabled' : '') + '>' + (owned || maxed ? '✓' : 'BUY') + '</button></div></div>';
      }).join('');
      list.querySelectorAll('[data-buy]').forEach(b => {
        b.onclick = async () => {
          const id = b.getAttribute('data-buy');
          b.disabled = true;
          let res; try { res = await shopBuy(id); } catch (e) { res = { ok: false, err: 'Purchase failed' }; }
          if (!res || !res.ok) { b.disabled = false; msg.className = 'cas-msg lose'; msg.textContent = ((res && res.err) || 'PURCHASE FAILED').toUpperCase(); try { CS.casSfx('err'); } catch (e) { } return; }
          msg.className = 'cas-msg win'; msg.textContent = 'BOUGHT! ' + (id.toUpperCase());
          const q = $c('cas-shop-q'); if (q) q.textContent = '"' + QUOTES[(Math.random() * QUOTES.length) | 0] + '"';
          updBal(); render();
        };
      });
    }
    render();
    updBal();
  }

  /* ================= input + frame ================= */
  W.addEventListener('keydown', (e) => {
    if (window.__uiTyping && window.__uiTyping(e)) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (!CS.stationMode) return;
    if (e.code === 'Escape' || e.code === 'KeyE') {
      e.preventDefault(); e.stopImmediatePropagation();
      requestExitStation();
      return;
    }
    e.stopImmediatePropagation();
    if (e.code === 'KeyU') { e.preventDefault(); return; }
    if (e.repeat && !(CS.stationMode === 'plinko' && (e.code === 'Space' || e.code === 'Enter'))) { e.preventDefault(); return; }
    const id = CS.stationMode;
    if (id === 'slots') {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); slotsSpin(); }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); adjustBet(1); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); adjustBet(-1); }
    } else if (id === 'roulette') {
      const map = { Digit1: 'red', Digit2: 'black', Digit3: 'green', Digit4: 'odd', Digit5: 'even', Numpad1: 'red', Numpad2: 'black', Numpad3: 'green', Numpad4: 'odd', Numpad5: 'even' };
      if (map[e.code]) { e.preventDefault(); rouSpin(map[e.code]); }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); adjustBet(1); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); adjustBet(-1); }
    } else if (id === 'plinko') {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); plinkoDrop(); }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); adjustBet(1); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); adjustBet(-1); }
    } else if (id === 'blackjack') {
      if (e.code === 'KeyH') { e.preventDefault(); bjAction('hit'); }
      else if (e.code === 'KeyS') { e.preventDefault(); bjAction('stand'); }
      else if (e.code === 'KeyD') { e.preventDefault(); bjAction('double'); }
      else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (BJ.phase === 'bet' || BJ.phase === 'done') bjDeal(); }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); adjustBet(1); }
      else if (e.code === 'ArrowDown') { e.preventDefault(); adjustBet(-1); }
    }
  }, true);
  let g3dT = 0;
  frameHooks.push(function (dt) {
    const now = performance.now();
    g3dT += dt;
    if (CS.stationMode) {
      for (const k in keys) keys[k] = false;
      player.vx = 0; player.vz = 0;
      if (typeof MOVE !== 'undefined' && MOVE) { MOVE.blocking = false; MOVE.rollT = 0; }
      if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.atk && FIGHT.atk.on) FIGHT.atk.on = false;
      const id = CS.stationMode;
      applyStationView(id);
      if (id === 'slots') slotsTick(dt, now);
      else if (id === 'roulette') rouTick(dt, now);
      else if (id === 'plinko') plinkoTick(dt, now);
      else if (id === 'blackjack') bjTick(dt, now);
    } else if (CS.inCasino && !CS.inMine && CS._g3dBuilt) {
      if (CS.rou3dOwned && !RO.busy) rouIdle(dt, now);
      if (CS.plinkoDropBtn) { const k = 1 + 0.03 * Math.sin(now * 0.005); CS.plinkoDropBtn.scale.set(k, k, 1); }
      if (CS.plinkoChute) CS.plinkoChute.rotation.z = now * 0.002;
      pulseBjPads(now);
    }
  });

  /* ================= exports / compat aliases ================= */
  function casOpenSlots() { return openStation('slots'); }
  function casOpenRoulette() { return openStation('roulette'); }
  function casOpenBlackjack() { return openStation('blackjack'); }
  function casOpenPlinko() { return openStation('plinko'); }
  Object.assign(CS, { casOpenSlots, casOpenRoulette, casOpenBlackjack, casOpenPlinko, casOpenShop, openStation: openStation, stopStation: stopStation, requestExitStation: requestExitStation });
  W.__casino.games = {
    slots: casOpenSlots, roulette: casOpenRoulette, blackjack: casOpenBlackjack, plinko: casOpenPlinko, shop: casOpenShop,
    openStation: openStation, closeStation: stopStation, requestExit: requestExitStation,
    slotsSpin: slotsSpin, rouletteSpin: rouSpin, plinkoDrop: plinkoDrop, blackjackDeal: bjDeal, blackjackAction: bjAction,
    state: () => ({
      station: CS.stationMode || null,
      slots: { bet: SL.bet, busy: SL.busy, phase: SL.phase, result: SL.result, stopped: SL.stopped.slice(), winCols: SL.winCols.slice() },
      roulette: { bet: RO.bet, busy: RO.busy, phase: RO.phase, n: RO.n, lastN: RO.lastN },
      plinko: { bet: PL.bet, busy: plActiveCount() > 0, active: plActiveCount(), max: PL_MAX, balls: PL.balls.filter(b => !b.done).length, landed: PL.landed, k: PL.k, feed: PL.feed.slice() },
      blackjack: { bet: BJ.bet, phase: BJ.phase, stake: BJ.stake, p: BJ.p.slice(), d: BJ.d.slice(), holeHidden: BJ.holeHidden }
    })
  };
  W.__casino.shop = { items: SHOP, price: shopPrice, buy: shopBuy };
})();
