/* ================= PART 44 - FINAL ENDINGS (UNPLUG / ANTIVIRUS / LET THINGS BE) =================
   - UNPLUG: CRT power-off -> pitch black forever for this account/guest (persisted; no menu).
   - ANTIVIRUS: reverse-time sequence -> white flash -> morning bedroom; all progress reset, settings + look
     preserved, white star badge kept, corruption gone.
   - LET THINGS BE: Jazzy thanks you, regains power, destroys the aliens, white flash -> morning bedroom;
     trophies + artifacts remain, Jazzy keeps glowing white eyes, star badge. */
(() => {
  'use strict';
  const W = window;
  const E = { active: false, kind: '', t: 0, el: null, lockEl: null, css: null, busy: false, done: false };
  function meta() { try { return (W.__casino && W.__casino.M && W.__casino.M.meta) || null; } catch (e) { return null; } }

  function ensureDom() {
    if (E.css) return;
    try {
      const st = document.createElement('style'); st.id = 'endings-style';
      st.textContent =
        '#end-unplug-lock{position:fixed;inset:0;z-index:2147483000;background:#000;display:none;pointer-events:auto;cursor:default}' +
        '#end-unplug-lock.on{display:block}' +
        'body.unplugged #landing,body.unplugged #loader-screen,body.unplugged #ui,body.unplugged #boot,body.unplugged canvas{display:none!important}' +
        'body.ending-cine #ui,body.ending-cine #prog,body.ending-cine #cas-wallet,body.ending-cine #hint,body.ending-cine #prompt,body.ending-cine #one-hud{opacity:0!important;pointer-events:none!important}' +
        '#end-crt{position:fixed;inset:0;z-index:2147482000;background:#000;display:none;pointer-events:none;overflow:hidden}' +
        '#end-crt.on{display:block}' +
        '#end-crt .line{position:absolute;left:50%;top:50%;width:100vw;height:4px;margin:-2px 0 0 -50vw;background:#fff;box-shadow:0 0 24px #fff,0 0 70px rgba(255,255,255,.8);transform-origin:50% 50%;animation:crtLine 1.15s cubic-bezier(.2,.8,.2,1) forwards}' +
        '#end-crt .dot{position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:#fff;box-shadow:0 0 22px #fff;opacity:0;animation:crtDot 1.15s ease forwards}' +
        '@keyframes crtLine{0%{transform:scaleX(1.1) scaleY(1);opacity:1}45%{transform:scaleX(1) scaleY(.18);opacity:1}70%{transform:scaleX(.72) scaleY(1);opacity:1}100%{transform:scaleX(0) scaleY(1);opacity:0}}' +
        '@keyframes crtDot{0%,40%{opacity:0;transform:scale(1)}55%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.2)}}' +
        '#end-rewind{position:fixed;inset:0;z-index:2147481000;display:none;align-items:center;justify-content:center;pointer-events:none;overflow:hidden;background:rgba(4,10,22,.35)}' +
        '#end-rewind.on{display:flex}' +
        '#end-rewind .rw-inner{position:relative;z-index:2;text-align:center;font-family:Consolas,"Courier New",monospace;color:#fff;text-shadow:0 0 18px #9fd8ff,0 2px 6px #000}' +
        '#end-rewind .rw-k{font:900 clamp(30px,6vw,86px)/1 Georgia,"Times New Roman",serif;letter-spacing:.16em;color:#fff}' +
        '#end-rewind .rw-s{margin-top:12px;font:700 clamp(11px,1.4vw,16px)/1.4 Consolas,monospace;letter-spacing:.34em;color:#cfeeff;animation:rwBlink .5s steps(2) infinite}' +
        '#end-rewind .rw-clock{position:absolute;left:50%;top:50%;width:min(70vw,520px);height:min(70vw,520px);margin:calc(min(70vw,520px) / -2) 0 0 calc(min(70vw,520px) / -2);border:2px solid rgba(255,255,255,.28);border-radius:50%;z-index:1;opacity:.5}' +
        '#end-rewind .rw-clock i{position:absolute;left:50%;top:50%;transform-origin:50% 100%;background:#fff;box-shadow:0 0 12px #bfe8ff}' +
        '#end-rewind .rw-clock i.h{width:6px;height:26%;margin-left:-3px;margin-top:-26%;animation:rwSpinBack 1.1s linear infinite reverse}' +
        '#end-rewind .rw-clock i.m{width:4px;height:38%;margin-left:-2px;margin-top:-38%;animation:rwSpinBack 4.5s linear infinite reverse}' +
        '#end-rewind .rw-scan{position:absolute;inset:0;z-index:3;background:repeating-linear-gradient(0deg,rgba(255,255,255,.07) 0 2px,rgba(0,0,0,0) 2px 5px);mix-blend-mode:screen;animation:rwScan .22s steps(2) infinite}' +
        '@keyframes rwSpinBack{from{transform:rotate(0)}to{transform:rotate(360deg)}}' +
        '@keyframes rwBlink{0%,100%{opacity:.45}50%{opacity:1}}' +
        '@keyframes rwScan{0%{background-position:0 0}100%{background-position:0 12px}}' +
        '#end-letbe{position:fixed;inset:0;z-index:2147481000;display:none;pointer-events:none;align-items:flex-end;justify-content:center;padding-bottom:9vh;background:radial-gradient(ellipse at 50% 40%,rgba(255,255,255,.10),rgba(0,0,0,.55) 72%)}' +
        '#end-letbe.on{display:flex}' +
        '#end-letbe .lb-txt{width:min(90vw,980px);text-align:center;font:italic 700 clamp(17px,2.1vw,29px)/1.38 Georgia,"Times New Roman",serif;color:#fff;text-shadow:0 0 20px #000,0 2px 5px #000}' +
        '#end-whiteflash{position:fixed;inset:0;z-index:2147482500;background:#fff;opacity:0;pointer-events:none;transition:opacity .45s ease}' +
        '#end-morning{position:fixed;left:50%;top:16%;transform:translateX(-50%);z-index:2147480000;pointer-events:none;opacity:0;transition:opacity .8s ease;text-align:center;font-family:"Segoe UI",Arial,sans-serif}' +
        '#end-morning .em1{font:900 clamp(22px,4vw,48px)/1.1 Georgia,"Times New Roman",serif;letter-spacing:.28em;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.6)}' +
        '#end-morning .em2{margin-top:8px;font:700 clamp(10px,1.3vw,13px)/1.4 "Segoe UI",Arial,sans-serif;letter-spacing:.28em;color:#d7e6f7;text-shadow:0 2px 8px #000}' +
        '#end-morning.on{opacity:1}';
      (document.head || document.documentElement).appendChild(st); E.css = st;
      const lock = document.createElement('div'); lock.id = 'end-unplug-lock'; document.body.appendChild(lock); E.lockEl = lock;
      const crt = document.createElement('div'); crt.id = 'end-crt'; crt.innerHTML = '<i class="line"></i><i class="dot"></i>'; document.body.appendChild(crt); E.crtEl = crt;
      const rw = document.createElement('div'); rw.id = 'end-rewind';
      rw.innerHTML = '<div class="rw-clock"><i class="h"></i><i class="m"></i></div><div class="rw-scan"></div><div class="rw-inner"><div class="rw-k">REWINDING</div><div class="rw-s">REALITY IS BEING RESTORED</div></div>';
      document.body.appendChild(rw); E.rwEl = rw;
      const lb = document.createElement('div'); lb.id = 'end-letbe'; lb.innerHTML = '<div class="lb-txt"></div>'; document.body.appendChild(lb); E.lbEl = lb;
      const wf = document.createElement('div'); wf.id = 'end-whiteflash'; document.body.appendChild(wf); E.wfEl = wf;
      const mo = document.createElement('div'); mo.id = 'end-morning'; mo.innerHTML = '<div class="em1">MORNING</div><div class="em2"></div>'; document.body.appendChild(mo); E.moEl = mo;
    } catch (e) { }
  }
  function whiteFlash(on, ms) { try { if (!E.wfEl) return; E.wfEl.style.transition = 'opacity ' + (ms || 450) + 'ms ease'; E.wfEl.style.opacity = on ? '1' : '0'; } catch (e) { } }
  function morningCard(sub) { try { if (!E.moEl) return; E.moEl.querySelector('.em2').textContent = sub || ''; E.moEl.classList.add('on'); clearTimeout(E._mt); E._mt = setTimeout(() => { try { E.moEl.classList.remove('on'); } catch (e) { } }, 5200); } catch (e) { } }

  /* ---------- permanent unplug lock ---------- */
  function applyUnplugLock() {
    ensureDom();
    const m = meta(); const locked = !!(m && m.ending === 'unplugged');
    try { document.body.classList.toggle('unplugged', locked); } catch (e) { }
    try { if (E.lockEl) E.lockEl.classList.toggle('on', locked); } catch (e) { }
    if (locked) {
      try { const c = document.querySelector('canvas'); if (c) { try { c.getContext('webgl2') || c.getContext('webgl'); } catch (e) { } } } catch (e) { }
      try { if (typeof W.__bedSleep === 'object' && W.__bedSleep) { } } catch (e) { }
    } else {
      // lifting the lock (admin unban / reset): undo the CRT collapse animations and blank title so the game is usable again
      try { const c = document.querySelector('canvas'); if (c) { if (c.getAnimations) c.getAnimations().forEach(a => { try { a.cancel(); } catch (e) { } }); c.style.transform = ''; c.style.filter = ''; c.style.opacity = ''; } } catch (e) { }
      try { const ui = document.getElementById('ui'); if (ui) { if (ui.getAnimations) ui.getAnimations().forEach(a => { try { a.cancel(); } catch (e) { } }); ui.style.opacity = ''; } } catch (e) { }
      try { if (!document.title) document.title = 'THE ROOM'; } catch (e) { }
    }
    return locked;
  }
  try {
    const prevMeta = W.__metaChanged;
    W.__metaChanged = function () {
      try { if (prevMeta) prevMeta.apply(this, arguments); } catch (e) { }
      try { applyUnplugLock(); } catch (e) { }
    };
  } catch (e) { }
  // block all interaction once unplugged (capture phase) except debug reset & the admin console (admins can lift the lock)
  function admPass(e) {
    try {
      if (W.__adminOpen && W.__adminOpen()) return true;
      const t = e && e.target;
      if (t && t.closest && t.closest('#admin-menu,#admin-toggle')) return true;
      if (e && e.type === 'keydown' && e.code === 'Backquote' && W.__admin && W.__admin.isAdmin && W.__admin.isAdmin()) return true;
    } catch (er) { }
    return false;
  }
  try {
    W.addEventListener('pointerdown', (e) => { if (admPass(e)) return; const m = meta(); if (m && m.ending === 'unplugged') { try { e.preventDefault(); e.stopImmediatePropagation(); } catch (er) { } } }, true);
    W.addEventListener('keydown', (e) => { if (admPass(e)) return; const m = meta(); if (m && m.ending === 'unplugged') { try { e.preventDefault(); e.stopImmediatePropagation(); } catch (er) { } } }, true);
    W.addEventListener('click', (e) => { if (admPass(e)) return; const m = meta(); if (m && m.ending === 'unplugged') { try { e.preventDefault(); e.stopImmediatePropagation(); } catch (er) { } } }, true);
  } catch (e) { }

  /* ---------- helpers for finishing ---------- */
  function stopBossSound() { try { if (W.__theOne && W.__theOne.stop) { /* we don't want full restore yet */ } } catch (e) { } }
  function cleanupMusic() { try { if (typeof W.__theOne === 'object' && W.__theOne && W.__theOne.stop) { } } catch (e) { } }
  function stopAllAudio() {
    try { if (typeof musicStop === 'function') { } } catch (e) { }
  }
  function restoreRoomAndWake(resetArtifacts) {
    try { if (W.__theOne && W.__theOne.restoreWorld) W.__theOne.restoreWorld(); } catch (e) { }
    try { if (W.__voidCleanup) W.__voidCleanup(false); } catch (e) { }
    try { if (typeof W.__bedSleep === 'object' && W.__bedSleep && W.__bedSleep.wakeMorning) W.__bedSleep.wakeMorning(); else if (W.__bedSleep && W.__bedSleep.restore) W.__bedSleep.restore(); } catch (e) { }
    try { if (typeof W.__simCorruptReset === 'function' && resetArtifacts) W.__simCorruptReset(); } catch (e) { }
    try { document.body.classList.remove('theone-active', 'void-active'); } catch (e) { }
    try { const w = document.querySelector('canvas'); } catch (e) { }
  }
  function cleanupBossDom() {
    try { if (W.__theOne && W.__theOne.stop) W.__theOne.stop(); } catch (e) { }
    try { const ids = ['one-choices']; for (const id of ids) { const el = document.getElementById(id); if (el && el.parentNode) el.parentNode.removeChild(el); } } catch (e) { }
    try { const hud = document.getElementById('one-hud'); if (hud) hud.classList.remove('on'); } catch (e) { }
  }

  /* ---------- UNPLUG ending ---------- */
  function endingUnplug() {
    ensureDom(); E.active = true; E.kind = 'unplug'; E.t = 0;
    try { if (typeof sfx2 === 'function') sfx2('crtOff'); } catch (e) { }
    // CRT collapse on canvas + UI, then black + permanent lock
    try {
      const cv = document.querySelector('canvas');
      if (cv && cv.animate) { try { cv.animate([{ transform: 'scale(1,1)', filter: 'brightness(1)' }, { transform: 'scale(1.02,.5)', filter: 'brightness(2.2)' }, { transform: 'scale(.98,.02)', filter: 'brightness(4)' }, { transform: 'scale(.02,1)', filter: 'brightness(4)' }, { transform: 'scale(.002,.002)', filter: 'brightness(0)' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }); } catch (e) { } }
      const ui = document.getElementById('ui'); if (ui && ui.animate) { try { ui.animate([{ opacity: 1 }, { opacity: 0.2, offset: 0.55 }, { opacity: 0 }], { duration: 900, easing: 'ease-in', fill: 'forwards' }); } catch (e) { } }
      if (E.crtEl) { E.crtEl.classList.remove('on'); void E.crtEl.offsetWidth; E.crtEl.classList.add('on'); }
    } catch (e) { }
    E._unplugTimer = setTimeout(() => {
      try { if (typeof W.__meta !== 'undefined' && W.__meta.endgame && W.__meta.endgame.unplug) W.__meta.endgame.unplug(); } catch (e) { }
      try { cleanupBossDom(); } catch (e) { }
      try { if (E.crtEl) E.crtEl.classList.remove('on'); } catch (e) { }
      applyUnplugLock();
      E.done = true; E.busy = false;
      // silence everything
      try { document.title = ''; } catch (e) { }
      try { for (const a of document.querySelectorAll('audio,video')) { try { a.pause(); a.removeAttribute('src'); } catch (e) { } } } catch (e) { }
      try { if (W.speechSynthesis) W.speechSynthesis.cancel(); } catch (e) { }
    }, 1050);
    return true;
  }

  function abortEnding() {
    try { clearTimeout(E._unplugTimer); clearInterval(E._rwTimer); } catch (e) { }
    try { if (E.rwEl) E.rwEl.classList.remove('on'); } catch (e) { }
    try { if (E.lbEl) E.lbEl.classList.remove('on'); } catch (e) { }
    try { if (E.crtEl) E.crtEl.classList.remove('on'); } catch (e) { }
    try { if (E.moEl) E.moEl.classList.remove('on'); } catch (e) { }
    try { document.body.classList.remove('ending-cine'); } catch (e) { }
    try { whiteFlash(false, 10); } catch (e) { }
    try { const cv = document.querySelector('canvas'); if (cv) { if (cv.getAnimations) cv.getAnimations().forEach(a => { try { a.cancel(); } catch (e) { } }); cv.style.transform = ''; cv.style.filter = ''; cv.style.opacity = ''; } } catch (e) { }
    try { const ui = document.getElementById('ui'); if (ui) { if (ui.getAnimations) ui.getAnimations().forEach(a => { try { a.cancel(); } catch (e) { } }); ui.style.opacity = ''; } } catch (e) { }
    try { cleanupBossDom(); } catch (e) { }
    try { if (W.__theOne && W.__theOne.restoreWorld) W.__theOne.restoreWorld(); } catch (e) { }
    try { if (!document.title) document.title = 'THE ROOM'; } catch (e) { }
    E.active = false; E.busy = false; E.done = false; E.kind = ''; E.t = 0;
    return true;
  }

  /* ---------- INSTALL ANTIVIRUS ending ---------- */
  function endingAntivirus() {
    ensureDom(); E.active = true; E.kind = 'antivirus'; E.t = 0; E.busy = true; E.done = false;
    try { document.body.classList.add('ending-cine'); } catch (e) { }
    try { if (typeof sfx2 === 'function') sfx2('rewind'); } catch (e) { }
    try { if (typeof W.__theOne === 'object' && W.__theOne && W.__theOne.debug) { } } catch (e) { }
    try { if (E.rwEl) E.rwEl.classList.add('on'); } catch (e) { }
    // hide choice buttons & boss hud
    try { if (W.__theOne && W.__theOne.stop) W.__theOne.stop(); } catch (e) { }
    E._rwTimer = setInterval(() => {
      try { if (typeof screenFxPulse === 'function') { screenFxPulse('glitch', 0.25); screenFxPulse('ca', 0.6); } } catch (e) { }
      try { if (typeof sfx2 === 'function' && E.t > 0 && Math.floor(E.t * 2) !== E._lastBeat) { E._lastBeat = Math.floor(E.t * 2); sfx2('rewind'); } } catch (e) { }
      try { if (typeof finalPass !== 'undefined' && finalPass && finalPass.uniforms) { finalPass.uniforms.uFxZoom.value = 0; } } catch (e) { }
    }, 420);
    return true;
  }
  function finishAntivirus() {
    try { clearInterval(E._rwTimer); } catch (e) { }
    try { if (E.rwEl) E.rwEl.classList.remove('on'); } catch (e) { }
    try { cleanupBossDom(); } catch (e) { }
    // reset world & meta
    try { restoreRoomAndWake(true); } catch (e) { }
    try { if (W.__meta && W.__meta.endgame && W.__meta.endgame.resetAntivirus) W.__meta.endgame.resetAntivirus(); } catch (e) { }
    try { if (typeof W.__simCorruptReset === 'function') W.__simCorruptReset(); } catch (e) { }
    try { if (typeof screenFxReset === 'function') screenFxReset(); } catch (e) { }
    try { if (typeof finalPass !== 'undefined' && finalPass && finalPass.uniforms) { finalPass.uniforms.uSatMul.value = 1; } } catch (e) { }
    // white flash -> morning
    try { whiteFlash(true, 260); } catch (e) { }
    setTimeout(() => { try { whiteFlash(false, 1400); } catch (e) { } }, 700);
    try { morningCard('EVERYTHING IS AS IT WAS · \u2605 GAME COMPLETE'); } catch (e) { }
    try { if (typeof showToast === 'function') showToast('REALITY RESTORED · WHITE STAR EARNED', true, true); } catch (e) { }
    try { document.body.classList.remove('ending-cine'); } catch (e) { }
    E.kind = 'awake'; E.busy = false; E.done = true; E.active = false;
  }

  /* ---------- LET THINGS BE ending ---------- */
  function endingLetBe() {
    ensureDom(); E.active = true; E.kind = 'letbe'; E.t = 0; E.busy = true; E.done = false;
    try { document.body.classList.add('ending-cine'); } catch (e) { }
    try { if (W.__theOne && W.__theOne.letBeScene) W.__theOne.letBeScene(); else if (W.__theOne && W.__theOne.stop) W.__theOne.stop(); } catch (e) { }
    try { if (E.lbEl) { E.lbEl.classList.add('on'); E.lbEl.querySelector('.lb-txt').textContent = ''; } } catch (e) { }
    // keep space visible behind the dialogue: O.space visibility got hidden by stop(); bring it back
    try { if (W.__theOne && W.__theOne.debug) { } } catch (e) { }
    E.lbLines = [
      [0.6, 'JAZZY', '...Thank you. I won\'t forget this. I promise.'],
      [4.6, '', ''],
      [7.4, '', ''],
      [10.4, '', 'It\'ll be our little secret.']
    ];
    return true;
  }

  /* ---------- tick sequence ---------- */
  function tick(dt) {
    if (!E.active) return;
    if (!(dt > 0)) dt = 0.016; if (dt > 0.08) dt = 0.08;
    E.t += dt;
    if (E.kind === 'antivirus') {
      if (E.t >= 6.4 && E.busy) finishAntivirus();
      return;
    }
    if (E.kind === 'letbe') {
      const lb = E.lbEl ? E.lbEl.querySelector('.lb-txt') : null;
      try {
        if (E.t < 4.6) { if (lb) lb.textContent = 'JAZZY: "...Thank you. I won\'t forget this. I promise."'; }
        else if (E.t < 7.4) { if (lb) lb.textContent = ''; if (!E._lbPower) { E._lbPower = true; if (typeof flash === 'function') flash('#fff', 0.5, 500); } try { if (typeof W.__jazzyEyeGlow === 'object' && W.__jazzyEyeGlow.set) W.__jazzyEyeGlow.set(true); } catch (e) { } }
        else if (E.t < 9.4) { if (lb) lb.textContent = ''; if (!E._lbZap) { E._lbZap = true; try { if (typeof sfx2 === 'function') sfx2('cannonFire'); } catch (e) { } try { if (typeof flash === 'function') flash('#e8f6ff', 0.95, 380); } catch (e) { } } }
        else if (E.t < 12.4) { if (lb) lb.textContent = 'JAZZY: "It\'ll be our little secret."'; }
        else if (!E._lbFlash) {
          E._lbFlash = true; if (lb) lb.textContent = '';
          try { if (typeof E.lbEl !== 'undefined' && E.lbEl) E.lbEl.classList.remove('on'); } catch (e) { }
          try { whiteFlash(true, 400); } catch (e) { }
          try { cleanupBossDom(); } catch (e) { }
          try { restoreRoomAndWake(false); } catch (e) { }
          try { if (W.__meta && W.__meta.endgame && W.__meta.endgame.letbe) W.__meta.endgame.letbe(); } catch (e) { }
          try { if (typeof W.__jazzyEyeGlow === 'object' && W.__jazzyEyeGlow.set) W.__jazzyEyeGlow.set(true); } catch (e) { }
          setTimeout(() => { try { whiteFlash(false, 1400); } catch (e) { } }, 600);
          try { morningCard('THE WORLD IS STILL A LITTLE WRONG · YOUR LITTLE SECRET \u2605'); } catch (e) { }
          try { if (typeof showToast === 'function') showToast('YOU LET THINGS BE \u2014 JAZZY WILL REMEMBER', true, true); } catch (e) { }
          try { document.body.classList.remove('ending-cine'); } catch (e) { }
          E.kind = 'awake'; E.busy = false; E.done = true; E.active = false;
        }
      } catch (e) { }
      return;
    }
  }
  try { frameHooks.push(tick); } catch (e) { }

  const prevChoice = W.__theOneChoice;
  W.__theOneChoice = function (choice) {
    if (E.busy) return false;
    if (choice === 'unplug') return endingUnplug();
    if (choice === 'antivirus') return endingAntivirus();
    if (choice === 'letbe') return endingLetBe();
    return false;
  };
  try { applyUnplugLock(); } catch (e) { }
  try { setTimeout(applyUnplugLock, 500); } catch (e) { }
  try {
    if (typeof W.__meta === 'object' && W.__meta) {
      W.__meta.endgame = W.__meta.endgame || {};
      W.__meta.endgame.choose = W.__theOneChoice;
    }
  } catch (e) { }
  W.__ending = {
    choose: W.__theOneChoice, unplug: endingUnplug, antivirus: endingAntivirus, letbe: endingLetBe, abort: abortEnding,
    state: () => ({ active: E.active, kind: E.kind, t: +E.t.toFixed(2), busy: E.busy, done: E.done, locked: !!(meta() && meta().ending === 'unplugged') }),
    applyLock: applyUnplugLock,
    debug: { finishAntivirus, finishLetBe: () => { E.t = 12.5; } }
  };
})();
