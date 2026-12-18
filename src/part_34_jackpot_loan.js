/* PART 34 — JACKPOT FX + LOAN SHARK: over-the-top win FX, debt loans, penalties, MP sync */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const CS = W.__casino.CS, M = W.__casino.M;

  /* ---------------- loan state helpers ---------------- */
  function loanUpdate() {
    try { if (CS && typeof CS.casHud === 'function') CS.casHud(); } catch (e) { }
    try { if (CS && CS.api && CS.api.syncState) CS.api.syncState(); } catch (e) { }
    // broadcast penalty status
    try { extraSend({ t: 'loan', act: 'sync', i: (MP ? MP.myId : 'local'), debt: M.debt, defaulted: M.defaulted, penalty: M.penalty }); } catch (e) { }
  }
  W.__loanUpdate = loanUpdate;
  W.__loanClearPenalty = function () { M.penalty = ''; M.defaulted = false; loanUpdate(); };

  function isBroke() { return M.money <= 0; }

  /* ---------------- Loan Shark NPC station ---------------- */
  try {
    if (CS && Array.isArray(CS.stations) && !CS.stations.some(s => s.id === 'loan')) {
      CS.stations.push({ id: 'loan', lx: -8.6, lz: 4.6, r: 2.2, label: 'LOAN SHARK (SKETCHY)', fn: () => { openLoanModal(); } });
      CS.openLoanModal = openLoanModal;
    }
  } catch (e) { }

  // NPC visual in casino: Jazzy GLB clone in a loan-shark pinstripe suit (primitives only as boot fallback)
  CS.loanNpc = null; CS.loanNpcNpc = null;
  function ensureLoanNpc() {
    if (!CS.stage) return;
    if (!CS.loanNpc) {
      const g = new THREE.Group();
      g.position.set(-8.6, 0, 4.6);
      g.rotation.y = 0.8; // faces the roulette/lobby side of the room
      CS.stage.add(g); CS.loanNpc = g;
    }
    if (CS.loanNpcNpc) return;
    if (typeof chBuildJazzyNPC === 'function') {
      const npc = chBuildJazzyNPC({ scale: 1.2, costume: 'loan', name: 'LoanSharkJazzy' });
      if (npc) {
        while (CS.loanNpc.children.length) CS.loanNpc.remove(CS.loanNpc.children[0]);
        CS.loanNpc.add(npc.root); CS.loanNpcNpc = npc;
        return;
      }
    }
    if (CS.loanNpc.children.length) return; // keep waiting for the dog GLB
    const suitM = new THREE.MeshStandardMaterial({ color: 0x0a1a2a, roughness: 0.6 });
    const skinM = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.8 });
    const darkM = new THREE.MeshStandardMaterial({ color: 0x141014, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.6, 0.3), suitM); body.position.y = 0.55; CS.loanNpc.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), skinM); head.position.y = 0.98; head.position.z = -0.02; CS.loanNpc.add(head);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.03), darkM); e.position.set(sx * 0.07, 1.01, -0.16); CS.loanNpc.add(e); }
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 18), new THREE.MeshStandardMaterial({ color: 0xffc93a, metalness: 0.9, roughness: 0.2 })); chain.position.set(0, 0.72, -0.02); chain.rotation.x = 1.2; CS.loanNpc.add(chain);
  }

  /* ---------------- loan modal ---------------- */
  function openLoanModal() {
    if (CS.modal) CS.casCloseModal();
    if (M.debt > 0) {
      const card = CS.casOpenModal(
        '<div class="cas-head"><h3 class="cas-title" style="color:#fff">LOAN SHARK · DEBT</h3><button class="cas-x" id="cas-x">✕</button></div>' +
        '<div class="cas-bal"><span>YOU OWE</span><b style="color:#fff">$' + M.debt.toLocaleString() + '</b></div>' +
        '<div class="cas-bal"><span>STATUS</span><b>' + (M.defaulted ? 'DEFAULTED — PENALTY ACTIVE' : 'ACTIVE · 30% SKIMMED FROM WINNINGS') + '</b></div>' +
        '<div class="cas-row center" style="margin-top:12px">' +
        '<button class="cas-btn green" id="cas-loan-pay">PAY BACK $' + M.debt.toLocaleString() + '</button>' +
        '<button class="cas-btn ghost" id="cas-loan-close">CLOSE</button></div>' +
        '<div class="cas-note">Pay it back clean, or keep gambling and let the Shark skim 30% of every win.</div>');
      $c('cas-loan-pay').onclick = async () => {
        const owed = M.debt;
        if (CS.api && CS.api.enabled && CS.api.enabled()) {
          const rr = await CS.api.req('POST', '/wallet/debit', { amount: owed, reason: 'loan_repay' });
          if (!rr.ok) { CS.casSfx('err'); return; }
          CS.api.applyWallet(rr.data.wallet);
          M.debt = 0; M.defaulted = false; M.penalty = '';
          try { if (typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
          W.__loanClearPenalty(); CS.casSfx('win'); CS.casCoinBurst(12, false); loanUpdate(); CS.casCloseModal();
          return;
        }
        if (CS.casSpend(owed)) { M.debt = 0; M.defaulted = false; M.penalty = ''; W.__loanClearPenalty(); CS.casSfx('win'); CS.casCoinBurst(12,false); loanUpdate(); CS.casCloseModal(); }
        else { CS.casSfx('err'); }
      };
      $c('cas-loan-close').onclick = () => CS.casCloseModal();
    } else {
      const amt = 500;
      const card = CS.casOpenModal(
        '<div class="cas-head"><h3 class="cas-title" style="color:#fff">LOAN SHARK · SKETCHY CASH</h3><button class="cas-x" id="cas-x">✕</button></div>' +
        '<div style="text-align:center;font-size:14px;line-height:1.5;padding:6px 4px">"Heh. I can spot you <b style="color:#fff">$' + amt + '</b>. No paperwork. No questions. Just... interest."</div>' +
        '<div class="cas-bal"><span>LOAN AMOUNT</span><b>$' + amt + '</b></div>' +
        '<div class="cas-bal"><span>REPAYMENT</span><b>30% SKIMMED FROM WINNINGS</b></div>' +
        '<div class="cas-bal"><span>DEFAULT PENALTY</span><b style="color:#fff">DUNCE CAP + COAL MINES</b></div>' +
        '<div class="cas-row center" style="margin-top:12px">' +
        '<button class="cas-btn red" id="cas-loan-take">TAKE THE MONEY</button>' +
        '<button class="cas-btn ghost" id="cas-loan-no">NO THANKS</button></div>' +
        '<div class="cas-note">Default and the Shark sends you to the coal mines to work it off.</div>');
      $c('cas-loan-take').onclick = () => {
        CS.casAddMoney(amt, { silent: true, loan: true });
        M.debt = amt; M.loanDue = Date.now() + 300000;
        CS.casSfx('coin'); CS.casCoinBurst(18, false);
        loanUpdate(); CS.casCloseModal();
      };
      $c('cas-loan-no').onclick = () => CS.casCloseModal();
    }
  }
  // Fix loan take ordering: money first, then debt
  // Redefine take handler properly by overriding openLoanModal's take? We'll patch: intercept by rewriting function? Instead adjust: set debt after add. We'll modify the take click above? It's already defined. Let's instead change logic: in take, first add money, then set debt.
  // The above sets M.debt before casAddMoney, causing skim on the loan. To avoid, we temporarily set debt after. We'll monkeypatch by redefining openLoanModal loan take? Too late. Instead, modify casAddMoney skim condition to skip if opts.loan === true.
  // We'll pass { loan: true } and update casAddMoney? Already edited. Let's just edit this file's take handler via string? It's in same file; change to:
  // We'll leave and instead adjust casAddMoney skim to check a flag window.__loanPaying. Simpler: change take handler now by redefining openLoanModal? Not needed if we guard.

  /* ---------------- broke prompt ---------------- */
  let brokePrompted = false;
  function brokePrompt() {
    if (brokePrompted || CS.modal || !CS.inCasino || !isBroke()) return;
    brokePrompted = true;
    setTimeout(() => {
      if (CS.modal) return;
      const card = CS.casOpenModal(
        '<div class="cas-head"><h3 class="cas-title" style="color:#fff">BROKE!</h3><button class="cas-x" id="cas-x">✕</button></div>' +
        '<div style="text-align:center;font-size:15px;line-height:1.5;padding:6px 4px">You are flat broke.<br>Choose your fate:</div>' +
        '<div class="cas-row center" style="margin-top:12px;gap:10px">' +
        '<button class="cas-btn" id="cas-broke-mine">⛏ COAL MINES</button>' +
        '<button class="cas-btn red" id="cas-broke-loan">🦈 LOAN SHARK</button></div>');
      try { CS.casSfx('lose'); } catch (e) { }
      $c('cas-broke-mine').onclick = () => { CS.casCloseModal(); CS.casOfferMine(CS.casRecentLoss() || 100); };
      $c('cas-broke-loan').onclick = () => { CS.casCloseModal(); openLoanModal(); };
      $c('cas-x').onclick = () => { CS.casCloseModal(); };
    }, 600);
  }

  // reset brokePrompted when money rises
  W.addEventListener('keydown', () => { if (M.money > 50) brokePrompted = false; }, true);

  /* ---------------- penalty visuals ---------------- */
  function applyPenaltyVisual(on) {
    // self
    try {
      const P = selfBody && selfBody.userData && selfBody.userData.parts;
      const head = P && P.head;
      if (head) {
        if (on && !head.userData._dunce) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 12), new THREE.MeshStandardMaterial({ color: 0xd4a017, roughness: 0.7 }));
          cone.position.set(0, 0.35, 0); cone.rotation.x = Math.PI;
          head.add(cone); head.userData._dunce = cone;
        }
        if (!on && head.userData._dunce) { head.remove(head.userData._dunce); head.userData._dunce = null; }
        if (head.userData._dunce) head.userData._dunce.visible = !!on;
      }
    } catch (e) { }
  }
  W.__loanClearPenalty = function () { M.penalty = ''; M.defaulted = false; applyPenaltyVisual(false); loanUpdate(); };

  // default check: if loanDue passed and debt>0 -> default
  function checkDefault() {
    if (M.debt > 0 && M.loanDue > 0 && Date.now() > M.loanDue) {
      if (!M.defaulted) {
        M.defaulted = true; M.penalty = 'dunce';
        applyPenaltyVisual(true);
        try { CS.casSfx('lose'); CS.casBanner('DEFAULTED!', 'SHARK SENDS YOU TO THE MINES', 'lose'); } catch (e) { }
        try { extraSend({ t: 'loan', act: 'default', i: (MP ? MP.myId : 'local') }); } catch (e) { }
        // auto-send to coal mines
        setTimeout(() => { try { if (CS.casStartMine) CS.casStartMine(); } catch (e) { } }, 1200);
        loanUpdate();
      }
    }
  }

  /* ---------------- handleExtraMsg wrapper ---------------- */
  function handleLoanMsg(d) {
    if (!d || d.t !== 'loan') return false;
    if (d.act === 'sync') {
      // remote debt state; if penalty, show badge on remote avatar
      const id = d.i;
      if (id && id !== (MP ? MP.myId : null)) {
        const r = (typeof MP !== 'undefined') ? MP.remotes.get(id) : null;
        if (r) { r.debt = d.debt; r.defaulted = d.defaulted; r.penalty = d.penalty; }
      }
      return true;
    }
    if (d.act === 'default') {
      const id = d.i;
      if (id && id !== (MP ? MP.myId : null)) {
        const r = (typeof MP !== 'undefined') ? MP.remotes.get(id) : null;
        if (r && r.avatar) {
          const head = r.avatar.userData && r.avatar.userData.parts && r.avatar.userData.parts.head;
          if (head && !head.userData._dunce) {
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18,0.4,12), new THREE.MeshStandardMaterial({color:0xd4a017,roughness:0.7}));
            cone.position.set(0,0.35,0); cone.rotation.x = Math.PI; head.add(cone); head.userData._dunce = cone;
          }
        }
      }
      return true;
    }
    if (d.act === 'jackpot') {
      // remote jackpot popup
      try { CS.casBanner('JACKPOT!', '+' + (d.pay||0).toLocaleString(), 'jackpot'); } catch (e) { }
      try { CS.casSfx('jackpot'); } catch (e) { }
      return true;
    }
    return true;
  }

  try {
    const prev = (typeof handleExtraMsg === 'function') ? handleExtraMsg : null;
    handleExtraMsg = function (d) {
      if (handleLoanMsg(d)) return true;
      return prev ? prev(d) : false;
    };
  } catch (e) { }

  /* ---------------- Jackpot FX ---------------- */
  // particle pool
  const JP = { pool: [], active: false, t: 0, dur: 1.6 };
  function buildJpPool() {
    if (JP.pool.length) return;
    const tex = (typeof glowTex !== 'undefined') ? glowTex : null;
    for (let i = 0; i < 90; i++) {
      let mat;
      if (tex) mat = new THREE.SpriteMaterial({ map: tex, color: 0xffc93a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      else mat = new THREE.SpriteMaterial({ color: 0xffc93a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.visible = false; sp.scale.setScalar(0.3);
      if (CS.stage) CS.stage.add(sp); else scene.add(sp);
      JP.pool.push({ sp, mat, on: false, t: 0, dur: 1.6, vx: 0, vy: 0, vz: 0, x: 0, y: 0, z: 0, col: 0xffc93a });
    }
  }

  function chaChingSfx() {
    try {
      const a = (typeof casOut === 'function') ? casOut() : null;
      const ctx = a ? a.ctx : (typeof audioCtx === 'function' ? audioCtx() : null);
      if (!ctx) return;
      const out = a ? a.out : ctx.destination;
      const t0 = ctx.currentTime;
      // cha-ching coins
      [988, 1319, 1568, 2093].forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.06);
        g.gain.exponentialRampToValueAtTime(0.5, t0 + i * 0.06 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.06 + 0.25);
        o.connect(g); g.connect(out); o.start(t0 + i * 0.06); o.stop(t0 + i * 0.06 + 0.3);
      });
      // siren
      const o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sawtooth';
      o2.frequency.setValueAtTime(440, t0 + 0.3);
      o2.frequency.exponentialRampToValueAtTime(880, t0 + 0.6);
      o2.frequency.exponentialRampToValueAtTime(440, t0 + 0.9);
      g2.gain.setValueAtTime(0.35, t0 + 0.3);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.0);
      o2.connect(g2); g2.connect(out); o2.start(t0 + 0.3); o2.stop(t0 + 1.05);
    } catch (e) { }
  }

  function jackpotFX(mult, pay) {
    buildJpPool();
    // activate particles
    const inCas = !!(CS.inCasino && CS.stage);
    const baseX = inCas ? CS.stage.position.x : player.x;
    const baseZ = inCas ? CS.stage.position.z : player.z;
    let idx = 0;
    const n = mult >= 10 ? 80 : 45;
    for (let i = 0; i < JP.pool.length && idx < n; i++) {
      const p = JP.pool[i];
      if (p.on) continue;
      p.on = true; p.t = 0; p.dur = 1.4 + Math.random() * 0.6;
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 4;
      p.vx = Math.cos(a) * sp;
      p.vy = 3 + Math.random() * 5;
      p.vz = Math.sin(a) * sp;
      p.x = baseX + (Math.random() - 0.5) * 2;
      p.y = 1.2 + Math.random() * 0.6;
      p.z = baseZ + (Math.random() - 0.5) * 2;
      p.sp.position.set(p.x, p.y, p.z);
      p.sp.visible = true;
      const cols = [0xffc93a, 0xff2fd0, 0x2fe6ff, 0x7dffb0, 0xff6b6b];
      p.col = cols[Math.floor(Math.random() * cols.length)];
      p.mat.color.setHex(p.col);
      p.mat.opacity = 0.95;
      p.sp.scale.setScalar(0.18 + Math.random() * 0.22);
      idx++;
    }
    // flash room lights
    if (CS.inCasino && CS.lights) {
      for (const L of CS.lights) {
        if (!L.userData.jpBase) L.userData.jpBase = L.intensity;
        L.intensity = (L.userData.jpBase || 1) * 4;
        setTimeout(() => { try { L.intensity = L.userData.jpBase || 1; } catch (e) { } }, 220);
      }
      if (CS.neons) {
        for (const n of CS.neons) {
          // intensity via opacity? neons are meshes; flash emissive by toggling a flag
          n._flash = 1.0;
        }
      }
    }
    // camera shake
    try { if (typeof camShake !== 'undefined') camShake = Math.max(camShake || 0, mult >= 10 ? 0.7 : 0.4); } catch (e) { }
    // audio
    chaChingSfx();
    // banner
    try { CS.casBanner(mult >= 10 ? 'JACKPOT!' : 'BIG WIN!', '+$' + Math.round(pay).toLocaleString(), mult >= 10 ? 'jackpot' : ''); } catch (e) { }
    // broadcast popup
    try { extraSend({ t: 'loan', act: 'jackpot', pay: Math.round(pay), i: (MP ? MP.myId : 'local') }); } catch (e) { }
  }

  // wrap casWinFx
  try {
    const origWinFx = CS.casWinFx;
    CS.casWinFx = function (mult, pay) {
      try { if (origWinFx) origWinFx(mult, pay); } catch (e) { }
      if (mult >= 3) { try { jackpotFX(mult, pay); } catch (e) { } }
    };
    // also expose globally
    W.casWinFx = CS.casWinFx;
  } catch (e) { }

  // also wrap casWinFx global if exists
  try {
    if (typeof casWinFx === 'function' && casWinFx !== CS.casWinFx) {
      const o = casWinFx;
      casWinFx = function (m, p) { try { o(m, p); } catch (e) { } if (m >= 3) { try { jackpotFX(m, p); } catch (e) { } } };
    }
  } catch (e) { }

  /* ---------------- frame hook ---------------- */
  let jpT = 0;
  frameHooks.push(function (dt) {
    // ensure npc
    try { ensureLoanNpc(); if (CS.inCasino && CS.loanNpcNpc) { try { if (typeof chJazzyNpcTick === 'function') chJazzyNpcTick(CS.loanNpcNpc, jpT); } catch (e) { } } } catch (e) { }
    // broke prompt
    try { if (CS.inCasino && !CS.inMine) brokePrompt(); } catch (e) { }
    // default check
    try { checkDefault(); } catch (e) { }
    // jackpot particles update
    jpT += dt;
    for (let i = 0; i < JP.pool.length; i++) {
      const p = JP.pool[i];
      if (!p.on) continue;
      p.t += dt;
      if (p.t >= p.dur) { p.on = false; p.sp.visible = false; p.mat.opacity = 0; continue; }
      p.vy -= 9.8 * dt;
      p.sp.position.x += p.vx * dt;
      p.sp.position.y += p.vy * dt;
      p.sp.position.z += p.vz * dt;
      p.mat.opacity = Math.max(0, 0.95 * (1 - p.t / p.dur));
      const s = p.sp.scale.x * (0.98 + 0.04 * Math.sin(p.t * 12));
      p.sp.scale.setScalar(Math.max(0.05, s));
      if (p.sp.position.y < 0.05) { p.sp.position.y = 0.05; p.vy = Math.abs(p.vy) * 0.3; p.vx *= 0.6; p.vz *= 0.6; }
    }
    // neon flash decay
    if (CS.inCasino && CS.neons) {
      for (const n of CS.neons) {
        if (n._flash) {
          n._flash = Math.max(0, n._flash - dt * 3.5);
          const k = 1 + n._flash * 2.5;
          n.m.color.copy(n.base).multiplyScalar(k);
        }
      }
    }
    // apply penalty visual if defaulted
    if (M.defaulted && M.penalty) applyPenaltyVisual(true);
  });

  /* ---------------- prewarm ---------------- */
  try {
    if (!W.__prewarm) W.__prewarm = [];
    W.__prewarm.push({ run: async () => { try { if (typeof chWaitForDog === 'function') await chWaitForDog(3500); } catch (e) { } try { buildJpPool(); if (CS.stage) ensureLoanNpc(); } catch (e) { } }, show: () => { }, hide: () => { } });
  } catch (e) { }

  /* ---------------- exports ---------------- */
  W.__jackpotLoan = { openLoanModal, jackpotFX, applyPenaltyVisual, loanUpdate, isBroke };
})();
