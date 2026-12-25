/* PART 34 — JACKPOT FX + LOAN SHARK: over-the-top win FX, debt loans, penalties, MP sync */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const CS = W.__casino.CS, M = W.__casino.M;

  /* ---------------- loan state helpers ---------------- */
  let _loanPersistDebt = NaN, _loanPersistDue = NaN;
  function loanUpdate() {
    // persist immediately whenever debt/due changed (take-loan sets debt after casAddMoney's own persist)
    try {
      if (M && (M.debt !== _loanPersistDebt || M.loanDue !== _loanPersistDue)) {
        _loanPersistDebt = M.debt; _loanPersistDue = M.loanDue;
        if (CS && typeof CS.casPersist === 'function') CS.casPersist();
      }
    } catch (e) { }
    try { if (CS && typeof CS.casHud === 'function') CS.casHud(); } catch (e) { }
    try { if (CS && CS.api && CS.api.syncState) CS.api.syncState(); } catch (e) { }
    // broadcast penalty status
    try { extraSend({ t: 'loan', act: 'sync', i: (MP ? MP.myId : 'local'), debt: M.debt, defaulted: M.defaulted, penalty: M.penalty }); } catch (e) { }
  }
  W.__loanUpdate = loanUpdate;
  W.__loanClearPenalty = function () { M.penalty = ''; M.defaulted = false; loanUpdate(); };

  function isBroke() { return M.money <= 0; }

  /* ================================================================================================
     GLADIATOR STORY — LOAN SHARK EXIT LOCK + FORCED CONFESSION + 20 s AMBUSH TIMER
     - While M.debt > 0 and the player has neither paid nor told the Shark off, the casino exit is sealed:
       exported exit functions are wrapped, E/USE near the exit door is swallowed, and a physical gate
       clamps the player short of the doorway every frame (catches the closure-local door path in part_29).
     - Refusing ("I'M NOT PAYING YOU BACK") plays the Shark's reply "yeah okay buddy we'll see", unlocks the
       exit and arms the story flag. Once the player is back in the normal house, a 20 s timer ticks down
       (paused in every encounter / casino / menu); when it fires it hands over to window.__gladiatorStory
       (first-person knockout + colosseum gauntlet).
     - Story progress is persisted per account in localStorage (the casino state sync only carries the loan
       fields). Paying the debt, or winning the gauntlet, clears the flags.
     ================================================================================================ */
  const LS_STORY = 'room3d_loanStory_v1';
  const AMBUSH_DELAY_MS = 20000;
  let STORY_ALL = {};
  try { STORY_ALL = JSON.parse(localStorage.getItem(LS_STORY) || '{}') || {}; } catch (e) { STORY_ALL = {}; }
  let STORY_ACCT = null;
  let STORY = { refused: false, completed: false, ambushAt: 0 };
  let ambushRemainMs = -1;          // -1 = no ambush ticking; >= 0 = ms left while in the normal world
  let ambushBusyRetry = 0;          // retry delay when beginAmbush() is temporarily unavailable
  let ambushPersistT = 0, ambushPausedPrev = null, ambushFired = false, lastAmbushFail = null;
  function ambushFailSnapshot(gs) {
    try {
      let av = false;
      try { av = !!((typeof W.__antivirusMode === 'function' && W.__antivirusMode()) || (typeof W.__endingMode === 'function' && W.__endingMode() === 'antivirus')); } catch (e) { }
      let reason = 'beginAmbush returned false';
      try { if (gs) reason = (typeof gs.lastAmbushFail === 'function' ? gs.lastAmbushFail() : gs.lastAmbushFail) || reason; } catch (e) { }
      let gsActive = null, gsBusy = null, ambOn = null, noArena = null;
      try { if (gs && typeof gs.state === 'function') { const s = gs.state(); gsActive = !!(s && s.active); ambOn = reason.indexOf('ambOn') >= 0; noArena = !(s && s.arenaReady); } } catch (e) { }
      try { if (gs && typeof gs.isBusy === 'function') gsBusy = !!gs.isBusy(); } catch (e) { }
      try { if (gs && typeof gs.arenaGroup === 'function') noArena = !gs.arenaGroup(); } catch (e) { }
      return {
        reason: reason, antivirus: av, gsActive: gsActive, gsBusy: gsBusy, ambOn: ambOn,
        playing: (typeof playing !== 'undefined') ? !!playing : null,
        hidden: (typeof document !== 'undefined') ? !!document.hidden : null,
        noArena: noArena
      };
    } catch (e) { return { reason: 'snapshot failed' }; }
  }
  let prevInCasino = false, gateToastAt = -99, gateZoneWas = false;

  function storyAcctKey() { try { return (CS && CS.user) ? ('u:' + CS.user) : 'guest'; } catch (e) { return 'guest'; } }
  function loadStory() {
    STORY_ACCT = storyAcctKey();
    const s = (STORY_ALL && STORY_ALL[STORY_ACCT]) || {};
    STORY = { refused: !!s.refused, completed: !!s.completed, ambushAt: Math.max(0, Math.round(+s.ambushAt || 0)) };
    ambushRemainMs = -1; ambushPausedPrev = null; ambushBusyRetry = 0; ambushFired = false;
    if (STORY.refused && !STORY.completed && M && M.debt > 0 && STORY.ambushAt > 0) {
      // page was reloaded while the ambush was ticking: resume whatever was left (fires soon if it already elapsed)
      ambushRemainMs = Math.max(0, STORY.ambushAt - Date.now());
    }
  }
  function saveStory() {
    try {
      const k = STORY_ACCT || storyAcctKey();
      STORY_ALL[k] = { refused: !!STORY.refused, completed: !!STORY.completed, ambushAt: Math.max(0, Math.round(+STORY.ambushAt || 0)) };
      localStorage.setItem(LS_STORY, JSON.stringify(STORY_ALL));
    } catch (e) { }
  }
  function persistAmbushClock() { if (ambushRemainMs >= 0) STORY.ambushAt = Date.now() + Math.max(0, Math.round(ambushRemainMs)); else STORY.ambushAt = 0; saveStory(); }

  /* ---------------- exit gate ---------------- */
  function exitGateLocked() { return !!(CS && CS.inCasino && !CS.inMine && M && M.debt > 0 && !STORY.refused); }
  function exitDoorPoint() {
    try {
      const d = CS.exitDoor || (W.__casino && typeof W.__casino.exitDoor === 'function' ? W.__casino.exitDoor() : null);
      if (!d) return null;
      const x = (typeof d.cx === 'number') ? d.cx : ((typeof d.x === 'number') ? d.x : ((typeof d.px === 'number') ? d.px : NaN));
      const z = (typeof d.cz === 'number') ? d.cz : ((typeof d.z === 'number') ? d.z : ((typeof d.pz === 'number') ? d.pz : NaN));
      if (isFinite(x) && isFinite(z)) return { x: x, z: z, d: d };
      // fall back to the live door group position when a rewrite only keeps the mesh/group
      const g = d.pL || d.pivot || d.g;
      if (g && typeof g.getWorldPosition === 'function') {
        const v = g.getWorldPosition(new THREE.Vector3());
        if (isFinite(v.x) && isFinite(v.z)) return { x: v.x, z: v.z + 0.55, d: d };
      }
    } catch (e) { }
    return null;
  }
  function denyExit(msg) {
    const now = (typeof totalT === 'number') ? totalT : (Date.now() / 1000);
    try { CS.casSfx('err'); } catch (e) { }
    try { if (typeof CS.casShake === 'function') CS.casShake(false); } catch (e) { }
    if (now - gateToastAt > 1.2) {
      gateToastAt = now;
      try { if (typeof showToast === 'function') showToast(msg || 'THE LOAN SHARK BLOCKS THE EXIT — PAY YOUR DEBT OR TELL HIM OFF', true); } catch (e) { }
    }
  }
  function gatePromptText() {
    const pre = (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP USE — ' : 'E — ';
    return pre + 'EXIT SEALED · PAY THE LOAN SHARK OR TELL HIM OFF';
  }
  function gateSetPrompt(t) {
    try {
      if (typeof promptText !== 'undefined') promptText = t;
      const el = document.getElementById('prompt'); if (!el) return;
      if (el.textContent !== t) el.textContent = t;
      el.classList.toggle('show', !!t);
    } catch (e) { }
  }
  // wrapper registry: re-run every tick so a rewritten casino part that reassigns these gets wrapped too
  function wrapExitFn(host, key) {
    try {
      const f = host && host[key];
      if (typeof f !== 'function' || f.__loanGate) return;
      const wrapped = function () {
        if (exitGateLocked()) { denyExit(); return false; }
        return f.apply(this, arguments);
      };
      wrapped.__loanGate = true;
      wrapped.__orig = f;
      host[key] = wrapped;
    } catch (e) { }
  }
  function ensureExitWrappers() {
    const c = W.__casino;
    if (c) { wrapExitFn(c, 'exit'); wrapExitFn(c, 'exitCasino'); wrapExitFn(c, 'leave'); }
    if (typeof W.exitCasino === 'function') wrapExitFn(W, 'exitCasino');
    if (typeof W.casExitCasino === 'function') wrapExitFn(W, 'casExitCasino');
  }
  // E / USE near the exit door is swallowed while the gate is locked (so the door never swings open)
  try {
    const origDoUseLoan = (typeof doUse === 'function') ? doUse : null;
    if (origDoUseLoan) {
      doUse = function () {
        try {
          if (exitGateLocked() && CS && CS.inCasino && !CS.inMine && !CS.stationMode) {
            const p = exitDoorPoint();
            if (p && Math.abs(player.x - p.x) < 1.5 && player.z > p.z - 2.0) { denyExit(); return true; }
          }
        } catch (e) { }
        return origDoUseLoan.apply(this, arguments);
      };
      try { if (W.__room) W.__room.use = doUse; } catch (e) { }
    }
  } catch (e) { }

  /* ---------------- story flag helpers ---------------- */
  function clearDebtAndStory() {
    M.debt = 0; M.defaulted = false; M.penalty = ''; M.loanDue = 0;
    STORY.refused = false; STORY.completed = false; STORY.ambushAt = 0; ambushRemainMs = -1; ambushBusyRetry = 0; ambushFired = false; ambushPausedPrev = null;
    saveStory();
    try { W.__loanClearPenalty(); } catch (e) { }
    try { if (CS && typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
    try { if (CS && CS.api && CS.api.syncState) CS.api.syncState(); } catch (e) { }
  }
  function finishStory() {
    // called by the gladiator story on victory: the Shark got his money, the debt + refusal flags are cleared
    STORY.completed = true; STORY.refused = false; STORY.ambushAt = 0; ambushRemainMs = -1; ambushBusyRetry = 0; ambushFired = false; ambushPausedPrev = null;
    saveStory();
    try { if (M) { M.debt = 0; M.defaulted = false; M.penalty = ''; M.loanDue = 0; } } catch (e) { }
    try { W.__loanClearPenalty(); } catch (e) { }
    try { if (CS && typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
    try { if (CS && CS.api && CS.api.syncState) CS.api.syncState(); } catch (e) { }
    try { if (CS && typeof CS.casHud === 'function') CS.casHud(); } catch (e) { }
    return true;
  }
  function ambushWorldOk() {
    try {
      if (typeof playing === 'undefined' || !playing) return false;
      if (typeof document !== 'undefined' && document.hidden) return false;
      if (!CS || CS.inCasino || CS.inMine) return false;
      const gs = W.__gladiatorStory;
      if (gs && typeof gs.isBusy === 'function' && gs.isBusy()) return false;
      if (W.__bossStage && W.__bossStage.active) return false;
      const d4 = W.__d4Stage; if (d4 && (d4.active || (typeof d4.cutActive === 'function' && d4.cutActive()))) return false;
      const jb = W.__jazzyBoss;
      if (jb) {
        if (typeof jb.cutActive === 'function' && jb.cutActive()) return false;
        const js = (typeof jb.state === 'function') ? jb.state() : null; if (js && js.active) return false;
      }
      const pt = W.__peta; if (pt && typeof pt.state === 'function') { const ps = pt.state(); if (ps && ps.active) return false; }
      const sm = W.__sim; if (sm && sm.S && sm.S.phase && sm.S.phase !== 'off') return false;
      if (W.__cutscene && W.__cutscene.active) return false;
      const cs = W.__colosseum; if (cs && typeof cs.active === 'function' && cs.active()) return false;
      if (W.__screen && typeof W.__screen.state === 'function') { const ss = W.__screen.state(); if (ss && ss.focus) return false; }
      const one = W.__theOne; if (one && typeof one.active === 'function' && one.active()) return false;
      const en = W.__ending; if (en && typeof en.state === 'function') { const es = en.state(); if (es && (es.active || es.locked)) return false; }
      const bs = W.__bedSleep; if (bs && typeof bs.state === 'function') { const bss = bs.state(); if (bss && (bss.busy || bss.midnight)) return false; }
      if (CS.modal || CS.stationMode) return false;
      return true;
    } catch (e) { return false; }
  }
  function storyTick(dt) {
    // account switch: reload this account's story record
    const acct = storyAcctKey();
    if (acct !== STORY_ACCT) { loadStory(); }
    // storage cleared under us (e.g. part_37 endgameResetAntivirus removes the key): resync in-memory STORY
    // to fresh so the arc is replayable instead of a stale permanent completed/refused record.
    try {
      if (STORY_ACCT && localStorage.getItem(LS_STORY) == null && (STORY.refused || STORY.completed || STORY.ambushAt > 0 || ambushRemainMs >= 0)) {
        STORY = { refused: false, completed: false, ambushAt: 0 };
        ambushRemainMs = -1; ambushBusyRetry = 0; ambushFired = false; ambushPausedPrev = null; lastAmbushFail = null;
        saveStory();
      }
    } catch (e) { }
    if (!(dt > 0)) return;
    // debt cleared elsewhere (skimmed off winnings / paid in the modal): drop refusal + pending ambush
    if (M.debt <= 0 && (STORY.refused || ambushRemainMs >= 0 || STORY.ambushAt > 0)) {
      STORY.refused = false; ambushRemainMs = -1; ambushBusyRetry = 0; STORY.ambushAt = 0; ambushFired = false; saveStory();
    }
    const inCas = !!(CS && CS.inCasino && !CS.inMine);
    // leaving the casino while refused: arm the ambush if it is not already ticking.
    // ambushFired alone no longer blocks re-arm: after an aborted/finished-without-victory ambush (gs idle
    // again, debt still owed) the arc re-arms instead of staying stuck until reload.
    if (STORY.refused && !STORY.completed && M.debt > 0 && !inCas && ambushRemainMs < 0) {
      const gs = W.__gladiatorStory;
      if (!(gs && typeof gs.isBusy === 'function' && gs.isBusy())) armAmbush(AMBUSH_DELAY_MS, true);
    }
    if (ambushBusyRetry > 0) {
      ambushBusyRetry -= dt;
      if (ambushBusyRetry <= 0) {
        ambushBusyRetry = 0;
        if (STORY.refused && !STORY.completed && M.debt > 0 && ambushRemainMs < 0) ambushRemainMs = 0;
      }
    }
    if (ambushRemainMs >= 0 && ambushBusyRetry <= 0) {
      const ok = ambushWorldOk();
      const paused = inCas || !ok;
      if (paused) {
        if (ambushPausedPrev !== true) { ambushPausedPrev = true; persistAmbushClock(); }
      } else {
        ambushPausedPrev = false;
        ambushPersistT += dt;
        if (ambushPersistT > 2) { ambushPersistT = 0; persistAmbushClock(); }
        ambushRemainMs -= dt * 1000;
        if (ambushRemainMs <= 0) {
          const gs = W.__gladiatorStory;
          if (gs && typeof gs.beginAmbush === 'function') {
            let started = false;
            try { started = !!gs.beginAmbush('loan'); } catch (e) { started = false; }
            if (started) {
              ambushRemainMs = -1; STORY.ambushAt = 0; ambushFired = true; lastAmbushFail = null; saveStory();
            } else {
              ambushRemainMs = 0; ambushBusyRetry = 2.5; lastAmbushFail = ambushFailSnapshot(gs); persistAmbushClock();
            }
          } else {
            ambushRemainMs = 0; ambushBusyRetry = 2.5; lastAmbushFail = { reason: 'no __gladiatorStory.beginAmbush' }; persistAmbushClock();
          }
        }
      }
    }
    prevInCasino = inCas;
  }
  function armAmbush(ms, fromRefusal) {
    if (STORY.completed) return false;
    if (fromRefusal && !(STORY.refused && M.debt > 0)) return false;
    ambushRemainMs = Math.max(0, (ms == null ? AMBUSH_DELAY_MS : +ms) || 0);
    ambushFired = false; ambushBusyRetry = 0; ambushPausedPrev = null; ambushPersistT = 0;
    STORY.ambushAt = Date.now() + Math.round(ambushRemainMs);
    saveStory();
    return true;
  }

  /* ---------------- loan modal ---------------- */
  let lsStyleDone = false;
  function lsInjectStyle() {
    if (lsStyleDone) return; lsStyleDone = true;
    try {
      const st = document.createElement('style'); st.id = 'ls-style';
      st.textContent =
        '.ls-say{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:26px 12px 22px;min-height:190px;cursor:pointer;user-select:none;animation:lsSayIn .35s cubic-bezier(.2,1.2,.3,1) both}' +
        '@keyframes lsSayIn{0%{opacity:.15;transform:scale(.96) translateY(8px)}100%{opacity:1;transform:none}}' +
        '.ls-say-k{font:800 10.5px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.32em;color:rgba(255,255,255,.6);margin-bottom:14px}' +
        '.ls-quote{font:italic 700 clamp(22px,4.2vw,34px)/1.2 Georgia,"Times New Roman",serif;letter-spacing:.02em;color:#fff;animation:lsQuotePop .5s .08s cubic-bezier(.2,1.3,.3,1) both}' +
        '@keyframes lsQuotePop{0%{opacity:0;transform:translateY(8px)}100%{opacity:1;transform:none}}' +
        '.ls-say-sub{margin-top:16px;font:600 10.5px/1.5 "Segoe UI",Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:rgba(255,255,255,.55)}' +
        '.ls-say::after{content:"";display:block;margin-top:14px;width:44px;height:1px;background:rgba(255,255,255,.5)}' +
        '.ls-blurb{font:600 13px/1.55 "Segoe UI",Arial,sans-serif;color:rgba(255,255,255,.86);text-align:center;padding:4px 6px 8px;letter-spacing:.02em}' +
        '.ls-blurb b{color:#fff}' +
        '.ls-refuse{display:block;width:100%;margin-top:10px;font-weight:900;letter-spacing:.06em}' +
        '.ls-warn{margin-top:9px;text-align:center;font:600 9.5px/1.5 "Segoe UI",Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:rgba(255,255,255,.52)}' +
        '.cas-btn[disabled]{opacity:.42;cursor:not-allowed;filter:grayscale(.55);pointer-events:none}' +
        'body.re-theme .ls-quote{color:#fff!important;text-shadow:none!important;font-family:Consolas,"Courier New",monospace!important;font-weight:700!important;letter-spacing:.06em}' +
        'body.re-theme .ls-say-k,body.re-theme .ls-say-sub,body.re-theme .ls-blurb,body.re-theme .ls-warn{color:#bdbdbd!important;text-shadow:none!important}' +
        'body.re-theme .ls-say::after{background:#fff!important}';
      (document.head || document.documentElement).appendChild(st);
    } catch (e) { }
  }
  function sharkVoice(kind, vol) {
    try {
      const ctx = (typeof audioCtx === 'function') ? audioCtx() : null; if (!ctx) return;
      if (typeof audioWake === 'function') audioWake();
      const out = (typeof AUDIO !== 'undefined' && AUDIO.sfxBus) ? AUDIO.sfxBus : (typeof AUDIO !== 'undefined' && AUDIO.master) ? AUDIO.master : ctx.destination;
      const t0 = ctx.currentTime + 0.03, v = vol == null ? 1 : vol;
      // pitched sawtooth "mumbles" through moving band-pass formants: reads as a gravelly voice under the caption line
      const seq = kind === 'refuse'
        ? [[0.00, 0.15, 112, 86, 560], [0.19, 0.11, 102, 94, 470], [0.33, 0.16, 124, 92, 610], [0.53, 0.11, 104, 96, 520], [0.67, 0.11, 108, 94, 500], [0.84, 0.12, 98, 112, 540], [0.99, 0.30, 116, 72, 430]]
        : (kind === 'done'
          ? [[0.00, 0.11, 120, 104, 560], [0.13, 0.10, 112, 110, 500], [0.26, 0.12, 122, 100, 580], [0.41, 0.10, 104, 102, 520], [0.54, 0.10, 108, 98, 480], [0.67, 0.13, 122, 102, 600], [0.83, 0.11, 104, 100, 520], [0.96, 0.13, 110, 96, 500], [1.11, 0.12, 108, 104, 540], [1.25, 0.22, 118, 84, 520]]
          : [[0.00, 0.14, 108, 90, 540], [0.18, 0.20, 100, 112, 490], [0.42, 0.16, 112, 92, 560]]);
      for (let i = 0; i < seq.length; i++) {
        const s = seq[i], st = s[0], d = s[1], f0 = s[2], f1 = s[3], fm = s[4];
        const o = ctx.createOscillator(), g = ctx.createGain(), bp = ctx.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t0 + st); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + st + d * 0.9);
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 26 + (i % 3) * 5; lg.gain.value = 3.2; lfo.connect(lg); lg.connect(o.frequency);
        bp.type = 'bandpass'; bp.frequency.setValueAtTime(fm, t0 + st); bp.frequency.linearRampToValueAtTime(fm * 0.82, t0 + st + d); bp.Q.value = 1.7;
        g.gain.setValueAtTime(0.0001, t0 + st); g.gain.exponentialRampToValueAtTime(0.17 * v, t0 + st + 0.025); g.gain.exponentialRampToValueAtTime(0.0001, t0 + st + d);
        o.connect(bp); bp.connect(g); g.connect(out);
        o.start(t0 + st); o.stop(t0 + st + d + 0.06); lfo.start(t0 + st); lfo.stop(t0 + st + d + 0.06);
      }
    } catch (e) { }
  }

  /* ---------------- Loan Shark NPC station ---------------- */
  try {
    if (CS && Array.isArray(CS.stations)) {
      let st = CS.stations.find(s => s.id === 'loan');
      if (!st) {
        st = { id: 'loan', lx: -8.6, lz: 4.6, r: 2.2, label: 'LOAN SHARK (SKETCHY)', fn: () => { openLoanModal(); } };
        CS.stations.push(st);
        CS.openLoanModal = openLoanModal;
      }
      // part_29 registered targets for its own stations at load; this one arrived later, so register explicitly
      try { if (typeof CS.registerStationTarget === 'function') CS.registerStationTarget(st); } catch (e) { }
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
  function refuseBeatDone() {
    if (refuseBeatTimer) { clearTimeout(refuseBeatTimer); refuseBeatTimer = 0; }
    try { if (CS.modal) CS.casCloseModal(); } catch (e) { }
  }
  let refuseBeatTimer = 0;
  function refuseLoanShark() {
    if (!(M.debt > 0)) { try { CS.casCloseModal(); } catch (e) { } return false; }
    STORY.refused = true; STORY.ambushAt = 0; ambushRemainMs = -1; ambushFired = false;
    saveStory();
    try { CS.casSfx('lose', 0.55); } catch (e) { }
    sharkVoice('refuse', 1);
    const card = $c('cas-card');
    if (!card) { try { CS.casCloseModal(); } catch (e) { } return true; }
    card.classList.add('ls-card-cine');
    card.innerHTML = '<div class="ls-say" title="click to continue">' +
      '<div class="ls-say-k">LOAN SHARK</div>' +
      '<div class="ls-quote">“yeah okay buddy<br>we\'ll see”</div>' +
      '<div class="ls-say-sub">He leans back, smiling. The exit door clicks unlocked.</div></div>';
    let closed = false;
    const done = () => { if (closed) return; closed = true; refuseBeatDone(); };
    // bind on the freshly-created .ls-say node (not on #cas-card, which is still in the bubbling path of THIS click)
    const say = card.querySelector('.ls-say'); if (say) say.onclick = (e) => { try { e.stopPropagation(); } catch (er) { } done(); };
    setTimeout(() => { try { if (card && card.isConnected) card.onclick = done; } catch (e) { } }, 120);
    if (refuseBeatTimer) clearTimeout(refuseBeatTimer);
    refuseBeatTimer = setTimeout(done, 2300);
    return true;
  }
  function openLoanModal() {
    if (CS.modal) CS.casCloseModal();
    lsInjectStyle();
    if (M.debt > 0) {
      const canPay = M.money >= M.debt;
      const short = Math.max(0, M.debt - Math.round(M.money || 0));
      const shaken = STORY.refused ? 'YOU TOLD HIM OFF — HE\'S WAITING FOR YOU OUTSIDE' : (M.defaulted ? 'DEFAULTED — PENALTY ACTIVE' : 'ACTIVE · 30% SKIMMED FROM WINNINGS');
      CS.casOpenModal(
        '<div class="cas-head"><h3 class="cas-title" style="color:#fff">LOAN SHARK · DEBT</h3><button class="cas-x" id="cas-x">✕</button></div>' +
        '<div class="ls-blurb">"You owe me <b>$' + M.debt.toLocaleString() + '</b>, buddy. The door stays shut till we settle this."</div>' +
        '<div class="cas-bal"><span>YOU OWE</span><b style="color:#fff">$' + M.debt.toLocaleString() + '</b></div>' +
        '<div class="cas-bal"><span>YOUR WALLET</span><b>$' + Math.round(M.money || 0).toLocaleString() + '</b></div>' +
        '<div class="cas-bal"><span>STATUS</span><b>' + shaken + '</b></div>' +
        '<div class="cas-row center" style="margin-top:12px">' +
        '<button class="cas-btn green" id="cas-loan-pay"' + (canPay ? '' : ' disabled') + '>' + (canPay ? 'PAY BACK $' + M.debt.toLocaleString() : 'PAY BACK $' + M.debt.toLocaleString() + ' · NEED $' + short.toLocaleString() + ' MORE') + '</button>' +
        '<button class="cas-btn ghost" id="cas-loan-close">CLOSE</button></div>' +
        '<button class="cas-btn red ls-refuse" id="cas-loan-refuse">I\'M NOT PAYING YOU BACK</button>' +
        '<div class="ls-warn">' + (STORY.completed ? 'He already made his money off you once. Refusing him now is just rude.' : 'Refuse to his face to unseal the exit — he will remember it.') + '</div>' +
        '<div class="cas-note">Pay in full to walk out clean, or keep gambling and let the Shark skim 30% of every win.</div>');
      const payBtn = $c('cas-loan-pay');
      if (payBtn) payBtn.onclick = async () => {
        const owed = M.debt;
        if (M.money < owed) { CS.casSfx('err'); return; }
        if (CS.api && CS.api.enabled && CS.api.enabled()) {
          const rr = await CS.api.req('POST', '/wallet/debit', { amount: owed, reason: 'loan_repay' });
          if (!rr.ok) { CS.casSfx('err'); return; }
          CS.api.applyWallet(rr.data.wallet);
          clearDebtAndStory(); CS.casSfx('win'); CS.casCoinBurst(12, false); loanUpdate(); CS.casCloseModal();
          try { if (typeof showToast === 'function') showToast('DEBT PAID — THE SHARK TIPS HIS HAT', true); } catch (e) { }
          return;
        }
        if (CS.casSpend(owed)) {
          M.debt = 0; M.defaulted = false; M.penalty = ''; M.loanDue = 0;
          clearDebtAndStory(); CS.casSfx('win'); CS.casCoinBurst(12, false); loanUpdate(); CS.casCloseModal();
          try { if (typeof showToast === 'function') showToast('DEBT PAID — THE SHARK TIPS HIS HAT', true); } catch (e) { }
        } else { CS.casSfx('err'); }
      };
      const closeBtn = $c('cas-loan-close'); if (closeBtn) closeBtn.onclick = () => CS.casCloseModal();
      const refBtn = $c('cas-loan-refuse'); if (refBtn) refBtn.onclick = () => refuseLoanShark();
    } else {
      const amt = 500;
      const card = CS.casOpenModal(
        '<div class="cas-head"><h3 class="cas-title" style="color:#fff">LOAN SHARK · SKETCHY CASH</h3><button class="cas-x" id="cas-x">✕</button></div>' +
        '<div style="text-align:center;font-size:14px;line-height:1.5;padding:6px 4px">"Heh. I can spot you <b style="color:#fff">$' + amt + '</b>. No paperwork. No questions. Just... interest."</div>' +
        '<div class="cas-bal"><span>LOAN AMOUNT</span><b style="color:#fff">$' + amt + '</b></div>' +
        '<div class="cas-bal"><span>REPAYMENT</span><b style="color:#fff">30% SKIMMED FROM WINNINGS</b></div>' +
        '<div class="cas-bal"><span>DEFAULT PENALTY</span><b style="color:#fff">DUNCE CAP</b></div>' +
        '<div class="cas-row center" style="margin-top:12px">' +
        '<button class="cas-btn red" id="cas-loan-take">TAKE THE MONEY</button>' +
        '<button class="cas-btn ghost" id="cas-loan-no">NO THANKS</button></div>' +
        '<div class="cas-note">Default and the Shark slaps a dunce cap on you. The exit stays sealed while you owe him - pay up or tell him off to his face.</div>');
      $c('cas-loan-take').onclick = () => {
        CS.casAddMoney(amt, { silent: true, loan: true });
        M.debt = amt; M.loanDue = Date.now() + 300000;
        // taking a fresh loan resets any previous refusal / pending ambush
        STORY.refused = false; STORY.ambushAt = 0; ambushRemainMs = -1; ambushFired = false; saveStory();
        try { if (typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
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
        '<div style="text-align:center;font-size:15px;line-height:1.5;padding:6px 4px">You are flat broke.<br>Ask the Shark for a loan?</div>' +
        '<div class="cas-row center" style="margin-top:12px;gap:10px">' +
        '<button class="cas-btn red" id="cas-broke-loan">🦈 LOAN SHARK</button></div>');
      try { CS.casSfx('lose'); } catch (e) { }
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
        try { CS.casSfx('lose'); CS.casBanner('DEFAULTED!', 'DUNCE CAP — PAY THE SHARK TO CLEAR IT', 'lose'); } catch (e) { }
        try { extraSend({ t: 'loan', act: 'default', i: (MP ? MP.myId : 'local') }); } catch (e) { }
        try { if (typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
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
    // loan story: exit gate, refusal timer, ambush hand-off (runs before the prompt overrides below)
    try { ensureExitWrappers(); storyTick(dt); } catch (e) { }
    // physical exit gate: shut the door and hold the player short of the doorway while the debt is unpaid
    try {
      if (exitGateLocked()) {
        const p = exitDoorPoint();
        if (p) {
          const d = p.d;
          if (d && d.open) d.open = false;
          const near = Math.abs(player.x - p.x) < 1.42 && player.z > p.z - 1.85;
          if (Math.abs(player.x - p.x) < 1.42 && player.z > p.z - 0.72) { player.z = p.z - 0.86; if (player.vz > 0) player.vz = 0; }
          if (near) {
            if (!gateZoneWas) denyExit();
            gateZoneWas = true;
            gateSetPrompt(gatePromptText());
          } else gateZoneWas = false;
        }
      } else gateZoneWas = false;
    } catch (e) { }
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
    W.__prewarm.push({ lazy: true, lazyPrio: 9, run: async () => { try { if (typeof chWaitForDog === 'function') await chWaitForDog(3500); } catch (e) { } try { buildJpPool(); if (CS.stage) ensureLoanNpc(); } catch (e) { } }, show: () => { }, hide: () => { } });
  } catch (e) { }

  /* ---------------- story debug / persistence hooks ---------------- */
  function storyState() {
    let av = false, ending = null, arenaReady = false, gsBusy = null;
    try { av = !!((typeof W.__antivirusMode === 'function' && W.__antivirusMode()) || (typeof W.__endingMode === 'function' && W.__endingMode() === 'antivirus')); } catch (e) { }
    try { const en = W.__ending; if (en && typeof en.state === 'function') ending = en.state(); } catch (e) { }
    try { const gs = W.__gladiatorStory; if (gs) { if (typeof gs.arenaGroup === 'function') arenaReady = !!gs.arenaGroup(); else if (typeof gs.state === 'function') arenaReady = !!(gs.state() && gs.state().arenaReady); if (typeof gs.isBusy === 'function') gsBusy = !!gs.isBusy(); } } catch (e) { }
    return {
      refused: !!STORY.refused, completed: !!STORY.completed, armed: ambushRemainMs >= 0, remainMs: Math.max(0, Math.round(ambushRemainMs)),
      debt: M.debt, gateLocked: exitGateLocked(), inCasino: !!CS.inCasino, inMine: !!CS.inMine, normalWorld: ambushWorldOk(), acct: STORY_ACCT,
      busyRetry: +Math.max(0, ambushBusyRetry).toFixed(2), ambushFired: !!ambushFired,
      antivirus: av, ending: ending, arenaReady: arenaReady, gsBusy: gsBusy,
      playing: (typeof playing !== 'undefined') ? !!playing : null, lastAmbushFail: lastAmbushFail
    };
  }
  function debugSetDebt(n) {
    const v = Math.max(0, Math.round(+n || 0));
    M.debt = v;
    if (v > 0) {
      M.loanDue = Date.now() + 300000; M.defaulted = false; M.penalty = '';
      STORY.refused = false; STORY.completed = false; STORY.ambushAt = 0; ambushRemainMs = -1; ambushFired = false; ambushBusyRetry = 0; ambushPausedPrev = null; lastAmbushFail = null;
      saveStory();
    } else clearDebtAndStory();
    try { loanUpdate(); } catch (e) { }
    return M.debt;
  }
  try {
    W.addEventListener('beforeunload', () => { try { if (ambushRemainMs >= 0) persistAmbushClock(); } catch (e) { } });
    document.addEventListener('visibilitychange', () => { try { if (ambushRemainMs >= 0) persistAmbushClock(); } catch (e) { } });
  } catch (e) { }

  /* ---------------- exports ---------------- */
  W.__jackpotLoan = {
    openLoanModal, jackpotFX, applyPenaltyVisual, loanUpdate, isBroke, refuseLoanShark,
    story: storyState, exitGateLocked, exitDoorPoint, finishStory, setDebt: debugSetDebt,
    armAmbush: (ms) => armAmbush(ms == null ? AMBUSH_DELAY_MS : ms, false),
    cancelAmbush: () => { ambushRemainMs = -1; ambushBusyRetry = 0; ambushFired = false; ambushPausedPrev = null; STORY.ambushAt = 0; saveStory(); return true; },
    beginAmbushNow: () => { try { const gs = W.__gladiatorStory; return !!(gs && gs.beginAmbush && gs.beginAmbush('loan')); } catch (e) { return false; } },
    clearStory: () => { STORY.refused = false; STORY.completed = false; STORY.ambushAt = 0; ambushRemainMs = -1; ambushFired = false; ambushBusyRetry = 0; ambushPausedPrev = null; lastAmbushFail = null; saveStory(); return true },
    sharkVoice
  };
})();
