/* ================= PART 44 - FINAL ENDINGS (UNPLUG / ANTIVIRUS / LET THINGS BE) =================
   - UNPLUG: server commit + CRT power-off collapse -> abrupt hard audio blackout -> pitch black forever (cached local lock).
   - ANTIVIRUS: reverse-time sequence -> white flash -> morning bedroom; all progress reset, settings + look
     preserved, white star badge kept, corruption gone. Ordinary house sim (no anomalies / normal song).
   - LET THINGS BE: restores the living room with 2x white-eyed Jazzy; pet him or press F / UNLEASH to fly
     together through space; speak to Jazzy there (E/F/USE) to return to the living room; ending stays letbe. */
(() => {
  'use strict';
  const W = window;
  const E = {
    active: false, kind: '', t: 0, el: null, lockEl: null, css: null, busy: false, done: false,
    lbIntroDur: 3.4, _letBeIntroDone: false, _letBeBusy: false, _letBeExitBusy: false
  };
  function meta() { try { return (W.__casino && W.__casino.M && W.__casino.M.meta) || null; } catch (e) { return null; } }
  function letBeMode() { try { return !!(typeof W.__endingMode === 'function' ? W.__endingMode() === 'letbe' : (meta() && meta().ending === 'letbe')); } catch (e) { return false; } }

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
        '#end-morning{position:fixed;left:50%;top:6.5vh;transform:translateX(-50%);z-index:2147480000;pointer-events:none;opacity:0;transition:opacity .8s ease;text-align:center;font-family:"Segoe UI",Arial,sans-serif}' +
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

  /* ---------- local unplug cache + blackout helpers (template/server own the early-blackout side) ---------- */
  const UNPLUG_KEY = 'room3d-unplug-v1';
  function unplugCache(on) {
    try {
      if (on) {
        if (typeof W.__unplugCacheSet === 'function') W.__unplugCacheSet();
        try { localStorage.setItem(UNPLUG_KEY, '1'); } catch (e) { }
      } else {
        if (typeof W.__unplugCacheClear === 'function') W.__unplugCacheClear();
        try { localStorage.removeItem(UNPLUG_KEY); } catch (e) { }
      }
    } catch (e) { }
  }
  function unplugBlackout(on) {
    try { if (typeof W.__unplugBlackout === 'function') W.__unplugBlackout(!!on); } catch (e) { }
  }

  /* ---------- permanent unplug lock ---------- */
  function applyUnplugLock() {
    ensureDom();
    const m = meta(); const locked = !!(m && m.ending === 'unplugged');
    try { document.body.classList.toggle('unplugged', locked); } catch (e) { }
    try { if (E.lockEl) E.lockEl.classList.toggle('on', locked); } catch (e) { }
    if (locked) {
      try { unplugCache(true); } catch (e) { }
      try { unplugBlackout(true); } catch (e) { }
      try { document.title = ''; } catch (e) { }
      try { const c = document.querySelector('canvas'); if (c) { try { c.getContext('webgl2') || c.getContext('webgl'); } catch (e) { } } } catch (e) { }
      try { if (typeof W.__bedSleep === 'object' && W.__bedSleep) { } } catch (e) { }
    } else {
      // lifting the lock (admin unban / reset): clear local blackout cache, undo the CRT collapse animations and restore the title
      try { unplugCache(false); } catch (e) { }
      try { unplugBlackout(false); } catch (e) { }
      try { const c = document.querySelector('canvas'); if (c) { if (c.getAnimations) c.getAnimations().forEach(a => { try { a.cancel(); } catch (e) { } }); c.style.transform = ''; c.style.filter = ''; c.style.opacity = ''; } } catch (e) { }
      try { const ui = document.getElementById('ui'); if (ui) { if (ui.getAnimations) ui.getAnimations().forEach(a => { try { a.cancel(); } catch (e) { } }); ui.style.opacity = ''; } } catch (e) { }
      try { if (E.crtEl) E.crtEl.classList.remove('on'); } catch (e) { }
      try { const orig = 'THE ROOM'; if (!document.title || document.title === '') document.title = orig; } catch (e) { }
      try { if (W.__mainSong && typeof W.__mainSong.resume === 'function') W.__mainSong.resume(); } catch (e) { }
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
  function stopAllAudioHard() {
    try { if (W.__mainSong && typeof W.__mainSong.stopNow === 'function') W.__mainSong.stopNow(); } catch (e) { }
    try { if (W.__theOne && typeof W.__theOne.killAudio === 'function') W.__theOne.killAudio(); } catch (e) { }
    try { if (typeof radioStop === 'function') radioStop(); } catch (e) { }
    try { if (W.__bossAudio && typeof W.__bossAudio.stopAll === 'function') W.__bossAudio.stopAll(); } catch (e) { }
    try { if (W.__d4Audio && typeof W.__d4Audio.stopAll === 'function') W.__d4Audio.stopAll(); } catch (e) { }
    try { for (const a of document.querySelectorAll('audio,video')) { try { a.pause(); a.currentTime = 0; a.removeAttribute('src'); if (typeof a.load === 'function') a.load(); } catch (e) { } } } catch (e) { }
    try { if (W.speechSynthesis) W.speechSynthesis.cancel(); } catch (e) { }
  }
  function restoreRoomAndWake(resetArtifacts) {
    try { if (W.__theOne && W.__theOne.restoreWorld) W.__theOne.restoreWorld(); } catch (e) { }
    try { if (W.__voidCleanup) W.__voidCleanup(false); } catch (e) { }
    try { if (typeof W.__bedSleep === 'object' && W.__bedSleep && W.__bedSleep.wakeMorning) W.__bedSleep.wakeMorning(); else if (W.__bedSleep && W.__bedSleep.restore) W.__bedSleep.restore(); } catch (e) { }
    try { if (typeof W.__simCorruptReset === 'function' && resetArtifacts) W.__simCorruptReset(); } catch (e) { }
    try { document.body.classList.remove('theone-active', 'void-active', 'one-letbe-space'); } catch (e) { }
    try {
      if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = true;
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = true;
      if (typeof camera !== 'undefined' && camera) { camera.fov = 72; camera.updateProjectionMatrix(); }
    } catch (e) { }
    try { const oh = document.getElementById('one-letbe-hud'); if (oh) oh.classList.remove('on'); } catch (e) { }
  }
  function cleanupBossDom() {
    try { if (W.__theOne && W.__theOne.stop) W.__theOne.stop(); } catch (e) { }
    try { const ids = ['one-choices']; for (const id of ids) { const el = document.getElementById(id); if (el && el.parentNode) el.parentNode.removeChild(el); } } catch (e) { }
    try { const cs = document.getElementById('one-choices-style'); if (cs && cs.parentNode) cs.parentNode.removeChild(cs); } catch (e) { }
    try { const hud = document.getElementById('one-hud'); if (hud) hud.classList.remove('on'); } catch (e) { }
    try { const oh = document.getElementById('one-letbe-hud'); if (oh) oh.classList.remove('on'); } catch (e) { }
    try { document.body.classList.remove('one-letbe-space'); } catch (e) { }
  }

  /* ---------- UNPLUG ending ---------- */
  function serverUnplugCommit() {
    let sent = false;
    try {
      const CS = W.__casino && W.__casino.CS;
      if (CS && CS.user && CS.api && typeof CS.api.req === 'function') {
        const p = CS.api.req('POST', '/unplug/commit', {}); sent = true;
        if (p && p.catch) p.catch(() => { });
      }
    } catch (e) { }
    if (!sent) {
      try {
        const c = W.__casino; const api = c && (c.api || (c.CS && c.CS.api));
        if (api && typeof api.req === 'function') {
          const p = api.req('POST', '/unplug/commit', {}); if (p && p.catch) p.catch(() => { });
        }
      } catch (e) { }
    }
  }
  function endingUnplug() {
    ensureDom(); E.active = true; E.kind = 'unplug'; E.t = 0; E.busy = true; E.done = false;
    try { clearTimeout(E._letBeT1); clearTimeout(E._letBeT2); } catch (e) { }
    try { serverUnplugCommit(); } catch (e) { }
    // local cache immediately so a refresh is pitch black with no landing; blackout is applied at the hard cut
    try { unplugCache(true); } catch (e) { }
    try { if (typeof W.sfx2 === 'function') W.sfx2('shutdown'); else if (typeof sfx2 === 'function') sfx2('shutdown'); } catch (e) { }
    // CRT collapse on canvas + UI, then black + permanent lock
    try {
      const cv = document.querySelector('canvas');
      if (cv && cv.animate) { try { cv.animate([{ transform: 'scale(1,1)', filter: 'brightness(1)' }, { transform: 'scale(1.02,.5)', filter: 'brightness(2.2)' }, { transform: 'scale(.98,.02)', filter: 'brightness(4)' }, { transform: 'scale(.02,1)', filter: 'brightness(4)' }, { transform: 'scale(.002,.002)', filter: 'brightness(0)' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }); } catch (e) { } }
      const ui = document.getElementById('ui'); if (ui && ui.animate) { try { ui.animate([{ opacity: 1 }, { opacity: 0.2, offset: 0.55 }, { opacity: 0 }], { duration: 900, easing: 'ease-in', fill: 'forwards' }); } catch (e) { } }
      if (E.crtEl) { E.crtEl.classList.remove('on'); void E.crtEl.offsetWidth; E.crtEl.classList.add('on'); }
    } catch (e) { }
    E._unplugTimer = setTimeout(() => {
      // hard black cut: abrupt instant silence of all music/ambience/voice/media + shutdown SFX gate
      try { stopAllAudioHard(); } catch (e) { }
      try { if (typeof W.__meta !== 'undefined' && W.__meta.endgame && W.__meta.endgame.unplug) W.__meta.endgame.unplug(); } catch (e) { }
      try { cleanupBossDom(); } catch (e) { }
      try { if (E.crtEl) E.crtEl.classList.remove('on'); } catch (e) { }
      applyUnplugLock();
      E.done = true; E.busy = false;
      try { document.title = ''; } catch (e) { }
    }, 1050);
    return true;
  }

  function abortEnding() {
    try { clearTimeout(E._unplugTimer); clearInterval(E._rwTimer); clearTimeout(E._letBeT1); clearTimeout(E._letBeT2); } catch (e) { }
    try { if (E.rwEl) E.rwEl.classList.remove('on'); } catch (e) { }
    try { if (E.lbEl) E.lbEl.classList.remove('on'); } catch (e) { }
    try { if (E.crtEl) E.crtEl.classList.remove('on'); } catch (e) { }
    try { if (E.moEl) E.moEl.classList.remove('on'); } catch (e) { }
    try { document.body.classList.remove('ending-cine', 'one-letbe-space'); } catch (e) { }
    try { whiteFlash(false, 10); } catch (e) { }
    try { if (W.__jazzyEyeGlow && typeof W.__jazzyEyeGlow.boost === 'function') W.__jazzyEyeGlow.boost(false); } catch (e) { }
    try { if (W.__theOne && W.__theOne.letBeSpaceActive && W.__theOne.letBeSpaceActive()) W.__theOne.letBeSpaceExit(); } catch (e) { }
    try { const cv = document.querySelector('canvas'); if (cv) { if (cv.getAnimations) cv.getAnimations().forEach(a => { try { a.cancel(); } catch (e) { } }); cv.style.transform = ''; cv.style.filter = ''; cv.style.opacity = ''; } } catch (e) { }
    try { const ui = document.getElementById('ui'); if (ui) { if (ui.getAnimations) ui.getAnimations().forEach(a => { try { a.cancel(); } catch (e) { } }); ui.style.opacity = ''; } } catch (e) { }
    try { cleanupBossDom(); } catch (e) { }
    try { if (W.__theOne && W.__theOne.restoreWorld) W.__theOne.restoreWorld(); } catch (e) { }
    try { if (!document.title || document.title === '') document.title = 'THE ROOM'; } catch (e) { }
    E.active = false; E.busy = false; E.done = false; E.kind = ''; E.t = 0; E._letBeBusy = false; E._letBeExitBusy = false; E._letBeIntroDone = false;
    try { applyUnplugLock(); } catch (e) { }
    try { if (W.__mainSong && typeof W.__mainSong.resume === 'function') W.__mainSong.resume(); } catch (e) { }
    return true;
  }

  /* ---------- INSTALL ANTIVIRUS ending ---------- */
  function endingAntivirus() {
    ensureDom(); E.active = true; E.kind = 'antivirus'; E.t = 0; E.busy = true; E.done = false;
    try { document.body.classList.add('ending-cine'); } catch (e) { }
    try { if (typeof W.sfx2 === 'function') W.sfx2('rewind'); else if (typeof sfx2 === 'function') sfx2('rewind'); } catch (e) { }
    try { if (E.rwEl) E.rwEl.classList.add('on'); } catch (e) { }
    // hide choice buttons & boss hud
    try { if (W.__theOne && W.__theOne.stop) { /* keep visuals collapsing; stop audio via cleanup on finish */ } } catch (e) { }
    E._rwTimer = setInterval(() => {
      try { if (typeof screenFxPulse === 'function') { screenFxPulse('glitch', 0.25); screenFxPulse('ca', 0.6); } } catch (e) { }
      try { if (E.t > 0 && Math.floor(E.t * 2) !== E._lastBeat) { E._lastBeat = Math.floor(E.t * 2); (W.sfx2 || (typeof sfx2 === 'function' ? sfx2 : null)) && (W.sfx2 || sfx2)('rewind'); } } catch (e) { }
      try { if (typeof finalPass !== 'undefined' && finalPass && finalPass.uniforms) { finalPass.uniforms.uFxZoom.value = 0; } } catch (e) { }
    }, 420);
    return true;
  }
  function finishAntivirus() {
    try { clearInterval(E._rwTimer); } catch (e) { }
    try { if (E.rwEl) E.rwEl.classList.remove('on'); } catch (e) { }
    try { cleanupBossDom(); } catch (e) { }
    // reset world & meta (ordinary house sim: normal song, no corruption)
    try { restoreRoomAndWake(true); } catch (e) { }
    try { if (W.__meta && W.__meta.endgame && W.__meta.endgame.resetAntivirus) W.__meta.endgame.resetAntivirus(); } catch (e) { }
    try { if (typeof W.__simCorruptReset === 'function') W.__simCorruptReset(); } catch (e) { }
    try { if (typeof screenFxReset === 'function') screenFxReset(); } catch (e) { }
    try { if (typeof finalPass !== 'undefined' && finalPass && finalPass.uniforms) { finalPass.uniforms.uSatMul.value = 1; } } catch (e) { }
    try { if (typeof W.__metaChanged === 'function') W.__metaChanged(); } catch (e) { }
    // white flash -> morning
    try { whiteFlash(true, 260); } catch (e) { }
    setTimeout(() => { try { whiteFlash(false, 1400); } catch (e) { } }, 700);
    try { morningCard('EVERYTHING IS AS IT WAS · \u2605 GAME COMPLETE'); } catch (e) { }
    try { if (typeof showToast === 'function') showToast('REALITY RESTORED · WHITE STAR EARNED', true, true); } catch (e) { }
    try { document.body.classList.remove('ending-cine'); } catch (e) { }
    try { if (W.__mainSong && typeof W.__mainSong.refresh === 'function') W.__mainSong.refresh(); } catch (e) { }
    E.kind = 'awake'; E.busy = false; E.done = true; E.active = false;
  }

  /* ---------- LET THINGS BE ending (living room + space flight with 2x white-eyed Jazzy) ---------- */
  function placePlayerByJazzy() {
    try {
      const ws = (typeof WORLD_SCALE !== 'undefined') ? WORLD_SCALE : 1.25;
      const wp = (W.__dog && W.__dog.wp && W.__dog.wp.length >= 6) ? W.__dog.wp : [[-1.70 * ws, 2.95 * ws], [-1.25 * ws, 3.65 * ws], [-0.85 * ws, 4.70 * ws], [-0.35 * ws, 5.85 * ws], [0.85 * ws, 6.15 * ws], [1.95 * ws, 6.10 * ws], [2.00 * ws, 4.75 * ws], [1.95 * ws, 3.65 * ws]];
      const dogSpot = wp[4] || [1.1, 7.7], pSpot = wp[2] || [-1.06, 5.88];
      if (typeof player !== 'undefined' && player) {
        player.x = pSpot[0]; player.z = pSpot[1]; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
        try { yVis = 0; } catch (e) { }
        player.yaw = (typeof DOG !== 'undefined' && DOG) ? Math.atan2(-(DOG.x - player.x), -(DOG.z - player.z)) : 0;
        player.pitch = -0.06;
      }
      const D = W.__dog && W.__dog.DOG;
      if (D) { D.x = dogSpot[0]; D.z = dogSpot[1]; D.v = 0; D.stuckT = 0; D.pauseT = 0.6; D.happyT = 0; D.wp = 4; D.wpDir = 1; D.yaw = Math.atan2(-(pSpot[0] - D.x), -(pSpot[1] - D.z)); }
      if (typeof player !== 'undefined' && typeof DOG !== 'undefined' && DOG) player.yaw = Math.atan2(-(DOG.x - player.x), -(DOG.z - player.z));
    } catch (e) { }
  }
  function endingLetBe() {
    ensureDom(); E.active = true; E.kind = 'letbe'; E.t = 0; E.busy = true; E.done = false; E._letBeIntroDone = false; E._letBeBusy = false; E._letBeExitBusy = false;
    try { clearTimeout(E._letBeT1); clearTimeout(E._letBeT2); } catch (e) { }
    try { cleanupBossDom(); } catch (e) { }
    try { restoreRoomAndWake(false); } catch (e) { }
    try { if (W.__meta && W.__meta.endgame && W.__meta.endgame.letbe) W.__meta.endgame.letbe(); } catch (e) { }
    try { if (W.__jazzyEyeGlow && typeof W.__jazzyEyeGlow.set === 'function') W.__jazzyEyeGlow.set(true); } catch (e) { }
    try { if (W.__dog && typeof W.__dog.applyEndingState === 'function') W.__dog.applyEndingState(); } catch (e) { }
    try { document.body.classList.add('ending-cine'); } catch (e) { }
    placePlayerByJazzy();
    try { whiteFlash(true, 320); } catch (e) { }
    E._letBeT1 = setTimeout(() => { try { whiteFlash(false, 1200); } catch (e) { } }, 420);
    // short intro beat over the restored living room; tick removes the ending-cine overlay afterwards
    try {
      if (E.lbEl) { E.lbEl.classList.add('on'); const tx = E.lbEl.querySelector('.lb-txt'); if (tx) tx.textContent = 'JAZZY: "...Thank you. I won\'t forget this. I promise."'; }
    } catch (e) { }
    try { if (W.__mainSong && typeof W.__mainSong.refresh === 'function') W.__mainSong.refresh(); } catch (e) { }
    return true;
  }
  function finishLetBeIntro() {
    if (E._letBeIntroDone) return;
    try { if (window.__dlg) window.__dlg.reset(); } catch (e) { }
    E._letBeIntroDone = true;
    try { if (E.lbEl) E.lbEl.classList.remove('on'); } catch (e) { }
    try { document.body.classList.remove('ending-cine'); } catch (e) { }
    try { morningCard('THE WORLD IS STILL A LITTLE WRONG · YOUR LITTLE SECRET \u2605'); } catch (e) { }
    try { if (typeof showToast === 'function') showToast('YOU LET THINGS BE — JAZZY WILL REMEMBER', true, true); } catch (e) { }
    try { if (W.__mainSong && typeof W.__mainSong.refresh === 'function') W.__mainSong.refresh(); } catch (e) { }
    E.kind = 'awake'; E.busy = false; E.done = true; E.active = false;
  }
  // space hooks called from part_10 (F / UNLEASH button) and part_43 (E/F/USE aboard)
  function letBeEnterSpace() {
    if (!letBeMode()) return false;
    try { if (W.__theOne && W.__theOne.letBeSpaceActive && W.__theOne.letBeSpaceActive()) return false; } catch (e) { }
    if (E._letBeBusy || E._letBeExitBusy) return false;
    E._letBeBusy = true;
    try { clearTimeout(E._letBeT1); } catch (e) { }
    try { if (W.__jazzyEyeGlow && typeof W.__jazzyEyeGlow.boost === 'function') W.__jazzyEyeGlow.boost(true); } catch (e) { }
    try { whiteFlash(true, 260); } catch (e) { }
    E._letBeT1 = setTimeout(() => {
      try { if (W.__theOne && typeof W.__theOne.letBeSpaceEnter === 'function') W.__theOne.letBeSpaceEnter(); } catch (e) { }
      try { if (W.__jazzyEyeGlow && typeof W.__jazzyEyeGlow.boost === 'function') W.__jazzyEyeGlow.boost(false); } catch (e) { }
      try { whiteFlash(false, 1100); } catch (e) { }
      E._letBeBusy = false;
    }, 380);
    return true;
  }
  function letBeReturnRoom() {
    try { document.body.classList.remove('ending-cine', 'one-letbe-space'); } catch (e) { }
    try { if (W.__theOne && W.__theOne.letBeSpaceActive && W.__theOne.letBeSpaceActive()) W.__theOne.letBeSpaceExit(); } catch (e) { }
    try { if (W.__meta && W.__meta.endgame && (!meta() || meta().ending !== 'letbe')) W.__meta.endgame.letbe(); } catch (e) { }
    try { if (W.__jazzyEyeGlow && typeof W.__jazzyEyeGlow.set === 'function') W.__jazzyEyeGlow.set(true); } catch (e) { }
    try { if (W.__dog && typeof W.__dog.applyEndingState === 'function') W.__dog.applyEndingState(); } catch (e) { }
    try { restoreRoomAndWake(false); } catch (e) { }
    placePlayerByJazzy();
    try { if (E.lbEl) E.lbEl.classList.remove('on'); } catch (e) { }
    try { if (W.__mainSong && typeof W.__mainSong.refresh === 'function') W.__mainSong.refresh(); } catch (e) { }
    return true;
  }
  function letBeExitSpace() {
    if (E._letBeExitBusy) return true;
    E._letBeExitBusy = true;
    try { clearTimeout(E._letBeT2); } catch (e) { }
    try { whiteFlash(true, 240); } catch (e) { }
    E._letBeT2 = setTimeout(() => {
      try { if (W.__theOne && typeof W.__theOne.letBeSpaceExit === 'function') W.__theOne.letBeSpaceExit(); } catch (e) { }
      try { letBeReturnRoom(); } catch (e) { }
      try { whiteFlash(false, 1150); } catch (e) { }
      E._letBeExitBusy = false;
    }, 340);
    return true;
  }
  try {
    W.__letBe = { enterSpace: letBeEnterSpace, exitSpace: letBeExitSpace, returnRoom: letBeReturnRoom, state: () => ({ space: !!(E._letBeBusy || E._letBeExitBusy || (W.__theOne && W.__theOne.letBeSpaceActive && W.__theOne.letBeSpaceActive())), busy: E._letBeBusy, exitBusy: E._letBeExitBusy }) };
    W.__letBeReturnRoom = letBeReturnRoom;
  } catch (e) { }

  /* ---------- tick sequence ---------- */
  function tick(dt) {
    if (!E.active) return;
    if (!(dt > 0)) dt = 0.016; if (dt > 0.08) dt = 0.08;
    // dialogue pacing: hold the Let Things Be intro line until click/tap
    let holdE = false;
    try {
      if (E.kind === 'letbe' && !E._letBeIntroDone && window.__dlg) {
        holdE = window.__dlg.hold('letbe-intro', window.__dlgMin('...Thank you. I won\'t forget this. I promise.'));
      }
    } catch (e) { }
    if (!holdE) E.t += dt;
    if (E.kind === 'antivirus') {
      if (E.t >= 6.4 && E.busy) finishAntivirus();
      return;
    }
    if (E.kind === 'letbe') {
      if (!E._letBeIntroDone && E.t >= (E.lbIntroDur || 3.4)) finishLetBeIntro();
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
    letBe: { enterSpace: letBeEnterSpace, exitSpace: letBeExitSpace, returnRoom: letBeReturnRoom },
    state: () => ({ active: E.active, kind: E.kind, t: +E.t.toFixed(2), busy: E.busy, done: E.done, locked: !!(meta() && meta().ending === 'unplugged'), letBeSpace: !!(W.__theOne && W.__theOne.letBeSpaceActive && W.__theOne.letBeSpaceActive()) }),
    applyLock: applyUnplugLock,
    debug: { finishAntivirus, finishLetBe: () => { if (E.kind === 'letbe') E.t = 99; } }
  };
})();
