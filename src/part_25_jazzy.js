/* ================= PART 25 · JAZZY THE IRISH SETTER — SECRET BOSS FIGHT =================
   Trigger: hit Jazzy (the living-room dog) for the 5th time within 2 minutes of the first hit.
   Jazzy says "I guess I'm taking matters into my own hands." and sucks the player into a grass-field
   pocket stage where he is 10x bigger, has glowing eyes and long sharp teeth, 10 phases and 99999 HP.
   He cannot be hurt. Attacks:
     1. NUKE BARRAGE — summons giant bones and doghouses that arc at the player and explode like nukes.
     2. WHITE BEAM  — huge white laser from his mouth, avoidable, instant death on hit with a
        disintegration-into-black-ash cutscene.
   The fight spams attacks so the player dies in roughly 15-25 seconds.
   When he wins he says "good boy lmao" and sends you back to the room (no respawn in his dimension).
   After losing once, for the rest of this page load you cannot hit Jazzy and a badge says you are scared of him.
   Exposes window.__jazzyBoss = { noteHit(), cutActive(), start(), state(), debug helpers... }
   ================================================================================================================ */
(() => {
  'use strict';
  const W = window;
  const X = 0, Z = -260, ARENA = 22;
  const HP_MAX = 99999, PHASES_SHOWN = 10;
  const BIG = 10.92;                 // ~10x the normal dog size (glb scale 1.045 * 10.45)
  const NUKE_R1 = 6.5, NUKE_R2 = 10.5, NUKE_D1 = 14, NUKE_D2 = 7;
  const rnd = (a, b) => a + (b - a) * Math.random();
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

  const J = {
    state: 'idle', active: false, sub: 'idle', t: 0, cutT: 0, cf: 0,
    hitTimes: [], scared: false, lastScareMsg: -99,
    saved: null, envSet: false, savedEnv: null,
    stageG: null, built: false, cols: [],
    bossG: null, rigRoot: null, wrap: null, bossYaw: 0, bx: X, bz: Z - 4, mx: X, my: 9.4, mz: Z + 1,
    hp: HP_MAX, phase: 1, shake: 0, flashT: 0,
    atk: { nukeCd: 1.2, laserCd: 8.6, laserOn: false, laserPh: '', laserT: 0, ldx: 0, ldz: 1, ltx: X, ltz: Z, hit: false, immuneT: 0, hpHitT: 0, windCue: false, fireCue: false },
    proj: [], fx: [], rings: [], ash: [], beams: null, lights: null, mouthL: null, mouthOrb: null,
    bossParts: null, jaw: null, headFx: null, mouthAnchor: null, eyeOrbs: null, eyeGlowMats: null, eyeMat: null,
    deathSrc: '', deathT: 0, deathAsh: 0, deathCamA: 0,
    anim: {
      t: 0, headYaw: 0, headPitch: 0, headRoll: 0, jaw: 0,
      roarT: 0, roarDur: 1, flinchT: 0, flinchDur: 0.45, slamT: 0, slamDur: 0.4,
      lungeT: 0, lungeDur: 0.5, phaseT: 0, phaseDur: 1.1,
      teleK: 0, fireK: 0, windK: 0, lossK: 0, winK: 0, eyeFlash: 0, eyeCol: -1
    }
  };

  /* ================================================================================================
     DOM — cinematic bars/captions, boss HUD, white flash, scared badge
     ================================================================================================ */
  const JD = {};
  try {
    const st = document.createElement('style'); st.id = 'jz-style';
    st.textContent =
      '#jz-hud{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top,0px));transform:translate(-50%,-14px);width:min(720px,88vw);z-index:25;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .3s ease,transform .3s ease;font-family:"Segoe UI",Arial,sans-serif}' +
      '#jz-hud.show{opacity:1;visibility:visible;transform:translate(-50%,0)}' +
      '#jz-hud .jh-head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6px;padding:0 4px}' +
      '#jz-hud .jh-name{font-size:clamp(18px,3.2vw,30px);font-weight:900;line-height:1;letter-spacing:.14em;color:#fff;text-shadow:0 0 16px rgba(255,255,255,.55),0 2px 6px rgba(0,0,0,.9)}' +
      '#jz-hud .jh-phase{font-size:11px;font-weight:800;line-height:1;letter-spacing:.16em;padding:5px 10px;border-radius:3px;background:rgba(0,0,0,.88);border:1px solid rgba(255,255,255,.6);color:#fff}' +
      '#jz-hud .jh-bar{position:relative;height:22px;border-radius:3px;background:rgba(0,0,0,.9);border:1px solid rgba(255,255,255,.75);box-shadow:0 0 0 1px rgba(0,0,0,.6),0 6px 22px rgba(0,0,0,.55);overflow:hidden}' +
      '#jz-hud .jh-bar i{display:block;height:100%;width:100%;background:linear-gradient(180deg,#fff 0%,#d8d8d8 45%,#8a8a8a 100%);box-shadow:inset 0 0 14px rgba(255,255,255,.35);transition:width .18s ease}' +
      '#jz-hud .jh-foot{display:flex;justify-content:space-between;margin-top:6px;padding:0 4px;font-size:11px;font-weight:700;line-height:1;letter-spacing:.14em;color:#d8d8d8}' +
      '#jz-hud .jh-num{color:#fff;font-variant-numeric:tabular-nums}' +
      '#jz-cine{position:fixed;inset:0;pointer-events:none;z-index:24;opacity:0;visibility:hidden;transition:opacity .4s ease,visibility .4s ease}' +
      '#jz-cine .jz-bar{position:absolute;left:0;right:0;height:9vh;background:#000;transition:transform .55s cubic-bezier(.2,.8,.2,1)}' +
      '#jz-cine .jz-bar-t{top:0;transform:translateY(-101%)}#jz-cine .jz-bar-b{bottom:0;transform:translateY(101%)}' +
      '#jz-cine.show{opacity:1;visibility:visible}#jz-cine.show .jz-bar-t,#jz-cine.show .jz-bar-b{transform:translateY(0)}' +
      '#jz-cap{position:absolute;left:50%;bottom:12vh;transform:translateX(-50%);width:86vw;text-align:center;font:800 clamp(13px,1.7vw,22px)/1.4 "Segoe UI",Arial,sans-serif;letter-spacing:.08em;color:#fff !important;text-shadow:0 0 16px rgba(255,255,255,.45),0 2px 8px #000 !important;opacity:0;transition:opacity .3s ease}' +
      '#jz-flash{position:fixed;inset:0;pointer-events:none;opacity:0;z-index:23;background:radial-gradient(ellipse at 50% 50%,#ffffff 0%,#f2f2f2 45%,#cfcfcf 100%) !important;will-change:opacity}' +
      '#jz-scared{position:fixed;left:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:22;pointer-events:none;display:none;font:800 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.14em;color:#fff;background:rgba(0,0,0,.92);border:1px solid rgba(255,255,255,.65);border-radius:3px;padding:8px 14px;text-shadow:0 1px 4px #000;box-shadow:0 8px 22px rgba(0,0,0,.5)}' +
      '#jz-scared.show{display:block}';
    document.head.appendChild(st);
  } catch (e) { }
  try {
    const cine = document.createElement('div'); cine.id = 'jz-cine';
    cine.innerHTML = '<div class="jz-bar jz-bar-t"></div><div class="jz-bar jz-bar-b"></div><div id="jz-cap"></div>';
    document.body.appendChild(cine); JD.cine = cine; JD.cap = cine.querySelector('#jz-cap');
    const hud = document.createElement('div'); hud.id = 'jz-hud';
    hud.innerHTML = '<div class="jh-head"><span class="jh-name">JAZZY THE IRISH SETTER</span><span class="jh-phase" id="jz-phase">PHASE 1 / 10</span></div>' +
      '<div class="jh-bar"><i id="jz-hp-fill"></i></div>' +
      '<div class="jh-foot"><span id="jz-info">UNBEATABLE · 99999 HP</span><span class="jh-num" id="jz-hp-num">99999 / 99999</span></div>';
    (document.getElementById('ui') || document.body).appendChild(hud);
    JD.hud = hud; JD.fill = hud.querySelector('#jz-hp-fill'); JD.num = hud.querySelector('#jz-hp-num'); JD.phase = hud.querySelector('#jz-phase'); JD.info = hud.querySelector('#jz-info');
    const fl = document.createElement('div'); fl.id = 'jz-flash'; document.body.appendChild(fl); JD.flash = fl;
    const sc = document.createElement('div'); sc.id = 'jz-scared'; sc.textContent = 'YOU ARE SCARED OF JAZZY'; document.body.appendChild(sc); JD.scared = sc;
  } catch (e) { }

  function jzCap(txt, col) {
    if (!JD.cap) return;
    if (!txt) { JD.cap.style.opacity = '0'; return; }
    JD.cap.textContent = txt; JD.cap.style.color = '#fff';
    JD.cap.style.opacity = '0'; void JD.cap.offsetWidth; JD.cap.style.opacity = '1';
  }
  function jzCine(on) { if (JD.cine) JD.cine.classList.toggle('show', !!on); if (!on) jzCap(''); }
  let jzFlashAnim = null;
  function jzFlash(dur, col) {
    const el = JD.flash; if (!el) return;
    if (col) el.style.background = col;
    if (el.animate) {
      try {
        if (jzFlashAnim) jzFlashAnim.cancel();
        jzFlashAnim = el.animate([{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 0.6, offset: 0.3 }, { opacity: 0, offset: 1 }], { duration: dur || 500, easing: 'ease-out', fill: 'none' });
        el.style.opacity = '0'; return;
      } catch (e) { }
    }
    el.style.opacity = '0.9'; setTimeout(() => { try { el.style.opacity = '0'; } catch (e) { } }, dur || 300);
  }
  function jzHud(on) { if (JD.hud) JD.hud.classList.toggle('show', !!on); try { document.body.classList.toggle('jz-active', !!on); } catch (e) { } }
  function jzToast(t, rare) { try { if (typeof showToast === 'function') showToast(t, rare); } catch (e) { } }
  /* ================================================================================================
     AUDIO — procedural boss music loop + bespoke Jazzy SFX (all routed through AUDIO buses)
     The music graph (gain -> lowpass -> AUDIO.musicBus) and the SFX graph (gain -> lowpass ->
     AUDIO.sfxBus) are built ONCE and reused; stopping just clears the scheduler and fades the gain.
     Every entry point is guarded so headless / no-AudioContext environments never throw.
     ================================================================================================ */
  const JZ_M = { ctx: null, gain: null, lp: null, on: false, timer: 0, next: 0, step: 0 };
  const JZ_SFX = { ctx: null, gain: null, lp: null };
  const JZ_BPM = 132, JZ_STEP = 60 / JZ_BPM / 4, JZ_MUSIC_VOL = 0.42;
  const JZ_BASS = [73.42, 58.27, 87.31, 65.41];          // D2 Bb1 F2 C2
  const JZ_CHORDS = [
    [146.83, 174.61, 220.0], [116.54, 146.83, 174.61],
    [130.81, 174.61, 220.0], [130.81, 164.81, 196.0]
  ];
  const JZ_LEAD = [
    587.33, 0, 587.33, 0, 698.46, 0, 659.25, 0, 587.33, 0, 440.0, 0, 523.25, 0, 587.33, 0,
    587.33, 0, 587.33, 0, 698.46, 0, 783.99, 0, 880.0, 0, 783.99, 0, 698.46, 0, 659.25, 0,
    523.25, 0, 523.25, 0, 659.25, 0, 698.46, 0, 659.25, 0, 523.25, 0, 587.33, 0, 659.25, 0,
    659.25, 0, 659.25, 0, 783.99, 0, 659.25, 0, 587.33, 0, 523.25, 0, 440.0, 0, 0, 0
  ];
  function jzMusicHit(step, t, g) {
    const s = step % 16, bar = Math.floor(step / 16) % 4;
    // kick (16th grid): driving metal-ish pattern
    if (s === 0 || s === 3 || s === 8 || s === 10 || (s === 14 && bar === 3)) {
      blip(g, t, 'sine', 128, 42, 0.20, 0.72, 0.002);
      burst(g, t, 0.04, 0.10, 'lowpass', 700, 160, 0.8);
    }
    // snare / clap backbeat
    if (s === 4 || s === 12) {
      burst(g, t, 0.17, 0.30, 'bandpass', 1900, 1050, 0.9);
      blip(g, t, 'triangle', 190, 128, 0.09, 0.11, 0.002);
      burst(g, t, 0.06, 0.11, 'highpass', 3400, 0, 0.7);
    }
    // hats
    if (s % 2 === 0) burst(g, t, 0.035, 0.055, 'highpass', 6200, 0, 0.7);
    else if (s % 4 === 3) burst(g, t, 0.022, 0.03, 'highpass', 7200, 0, 0.7);
    // bass line
    if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14) {
      const root = JZ_BASS[bar];
      const f = (s === 14 && (bar & 1)) ? root * 2 : root;
      blip(g, t, 'sawtooth', f, f, s === 0 ? 0.32 : 0.16, 0.19, 0.008, 240);
      blip(g, t, 'sine', f, f, s === 0 ? 0.34 : 0.18, 0.17, 0.008);
    }
    // sustained pad chord on each bar downbeat
    if (s === 0) {
      const ch = JZ_CHORDS[bar];
      for (let i = 0; i < 3; i++) blip(g, t, 'triangle', ch[i], ch[i], 0.85, 0.045, 0.06, 900);
    }
    // lead motif (4-bar loop, 16th-step table)
    const lf = JZ_LEAD[(bar * 16 + s) % 64];
    if (lf > 0) {
      blip(g, t, 'triangle', lf, lf, 0.17, 0.085, 0.004, 2100);
      blip(g, t, 'square', lf, lf, 0.12, 0.022, 0.004, 1500);
    }
    // loop-start accent
    if (step % 64 === 0) {
      burst(g, t, 0.65, 0.10, 'highpass', 4200, 0, 0.6);
      blip(g, t, 'sine', 73.42, 48, 0.4, 0.28, 0.004, 300);
    }
  }
  function jzMusicSchedule() {
    const c = (typeof AUDIO !== 'undefined') ? AUDIO.ctx : null, M = JZ_M;
    if (!M.on || !c || !M.gain) return;
    const now = c.currentTime;
    // >=2s lookahead (timer stays 60ms): tab-out timer throttling cannot starve/drop beats.
    // Late wake: accumulate missed step durations (step counter + next time advance together, phase kept,
    // no burst replay); >2s behind resyncs to now+0.06 via the same accumulation.
    if (M.next < now + 0.06) {
      const missed = Math.ceil((now + 0.06 - M.next) / JZ_STEP);
      if (missed > 0 && isFinite(missed)) { M.step += missed; M.next += missed * JZ_STEP; if (M.next < now + 0.06) M.next = now + 0.06; }
    }
    let guard = 0;
    while (M.next < now + 2.0 && guard++ < 48) {
      try { jzMusicHit(M.step, M.next, M.gain); } catch (e) { }
      M.next += JZ_STEP; M.step++;
    }
  }
  function jzMusicEnsure() {
    if (typeof audioCtx !== 'function' || typeof AUDIO === 'undefined' || typeof blip !== 'function' || typeof burst !== 'function') return false;
    const c = audioCtx();
    if (!c || !AUDIO.ready || !AUDIO.musicBus) return false;
    if (JZ_M.gain && JZ_M.ctx === c) return true;
    try {
      const g = c.createGain(); g.gain.value = 0.0001;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.6;
      g.connect(lp); lp.connect(AUDIO.musicBus);
      JZ_M.ctx = c; JZ_M.gain = g; JZ_M.lp = lp;
    } catch (e) { JZ_M.gain = null; JZ_M.lp = null; return false; }
    return true;
  }
  function jzMusicStart() {
    try {
      if (typeof audioWake === 'function') audioWake();
      if (!jzMusicEnsure()) return false;
      const c = AUDIO.ctx, M = JZ_M;
      if (M.on) return true;
      M.on = true; M.next = c.currentTime + 0.08; M.step = 0;
      try {
        const t = c.currentTime;
        if (M.lp) M.lp.frequency.setValueAtTime(2400 + Math.min(10, J.phase) * 110, t);
        M.gain.gain.cancelScheduledValues(t);
        M.gain.gain.setValueAtTime(Math.max(0.0001, M.gain.gain.value), t);
        M.gain.gain.linearRampToValueAtTime(JZ_MUSIC_VOL, t + 0.6);
      } catch (e) { }
      if (M.timer) clearInterval(M.timer);
      M.timer = setInterval(jzMusicSchedule, 60);
      jzMusicSchedule();
      return true;
    } catch (e) { return false; }
  }
  function jzMusicStop(fade) {
    try {
      const M = JZ_M;
      if (M.timer) { clearInterval(M.timer); M.timer = 0; }
      M.on = false;
      const c = (typeof AUDIO !== 'undefined') ? AUDIO.ctx : null;
      if (M.gain && c) {
        const t = c.currentTime, f = Math.max(0.05, fade == null ? 0.35 : fade);
        M.gain.gain.cancelScheduledValues(t);
        M.gain.gain.setValueAtTime(Math.max(0.0001, M.gain.gain.value), t);
        M.gain.gain.exponentialRampToValueAtTime(0.0001, t + f);
      }
    } catch (e) { }
    return true;
  }
  function jzMusicSetPhase(ph) {
    try {
      if (JZ_M.lp && JZ_M.ctx) JZ_M.lp.frequency.setTargetAtTime(2400 + Math.min(10, ph) * 110, JZ_M.ctx.currentTime, 0.25);
    } catch (e) { }
  }
  function jzSfxOut() {
    if (typeof audioCtx !== 'function' || typeof AUDIO === 'undefined' || typeof blip !== 'function' || typeof burst !== 'function') return null;
    const c = audioCtx();
    if (!c || !AUDIO.ready || !AUDIO.sfxBus) return null;
    if (typeof audioWake === 'function') audioWake();
    if (!JZ_SFX.gain || JZ_SFX.ctx !== c) {
      try {
        const g = c.createGain(); g.gain.value = 0.9;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; lp.Q.value = 0.5;
        g.connect(lp); lp.connect(AUDIO.sfxBus);
        JZ_SFX.ctx = c; JZ_SFX.gain = g; JZ_SFX.lp = lp;
      } catch (e) { return null; }
    }
    return JZ_SFX.gain;
  }
  function jzSfx(k, v, p) {
    try {
      const d = jzSfxOut(); if (!d) return false;
      const c = AUDIO.ctx, t = c.currentTime + 0.012;
      const vol = Math.max(0, Math.min(2, v == null ? 1 : v));
      const pm = (p > 0) ? p : 1;
      if (vol <= 0) return true;
      if (k === 'voice') {
        // Jazzy's speech: low, gravelly dog growl-bark syllables
        burst(d, t, 0.42 * pm, 0.22 * vol, 'bandpass', 1500, 380, 4.2);
        blip(d, t, 'sawtooth', 190 * pm, 85 * pm, 0.42 * pm, 0.25 * vol, 0.012, 720);
        blip(d, t, 'square', 250 * pm, 120 * pm, 0.34 * pm, 0.09 * vol, 0.01, 900);
        for (let i = 0; i < 4; i++) blip(d, t + (0.07 + i * 0.075) * pm, 'sawtooth', (170 - i * 18) * pm, (95 - i * 10) * pm, 0.06 * pm, 0.15 * vol, 0.005, 800);
        blip(d, t + 0.02, 'sawtooth', 72 * pm, 46 * pm, 0.72 * pm, 0.17 * vol, 0.02, 280);
        burst(d, t + 0.34 * pm, 0.4 * pm, 0.12 * vol, 'bandpass', 700, 240, 2.2);
      } else if (k === 'roar') {
        burst(d, t, 0.9, 0.36 * vol, 'bandpass', 1600, 240, 3.0);
        burst(d, t + 0.05, 1.0, 0.28 * vol, 'lowpass', 900, 120, 1.0);
        blip(d, t, 'sawtooth', 92, 44, 1.05, 0.32 * vol, 0.03, 520);
        blip(d, t, 'square', 68, 36, 1.1, 0.18 * vol, 0.04, 340);
        blip(d, t + 0.08, 'sawtooth', 180, 78, 0.75, 0.15 * vol, 0.03, 760);
        for (let i = 0; i < 6; i++) burst(d, t + 0.1 + i * 0.12, 0.08, 0.09 * vol, 'bandpass', 1200 - i * 120, 600, 3);
        blip(d, t + 0.9, 'sine', 62, 28, 0.5, 0.30 * vol, 0.01);
      } else if (k === 'phase') {
        blip(d, t, 'sawtooth', 140, 560, 0.5, 0.15 * vol, 0.05, 1400);
        burst(d, t + 0.5, 0.8, 0.30 * vol, 'lowpass', 1400, 160, 0.9);
        blip(d, t + 0.5, 'sine', 84, 26, 0.9, 0.55 * vol, 0.004);
        blip(d, t + 0.5, 'sawtooth', 90, 42, 1.0, 0.22 * vol, 0.03, 500);
        burst(d, t + 0.52, 0.9, 0.20 * vol, 'bandpass', 1300, 260, 2.5);
      } else if (k === 'banner') {
        blip(d, t, 'sine', 70, 34, 0.75, 0.45 * vol, 0.006);
        burst(d, t, 0.5, 0.14 * vol, 'highpass', 4200, 0, 0.6);
        blip(d, t + 0.04, 'triangle', 293.66, 293.66, 0.55, 0.13 * vol, 0.01, 2200);
        blip(d, t + 0.14, 'triangle', 440.0, 440.0, 0.65, 0.12 * vol, 0.01, 2400);
        blip(d, t + 0.24, 'triangle', 587.33, 587.33, 0.8, 0.11 * vol, 0.01, 2600);
      } else if (k === 'alarm') {
        for (let i = 0; i < 3; i++) {
          blip(d, t + i * 0.16, 'sawtooth', 520, 760, 0.12, 0.11 * vol, 0.006, 1500);
          blip(d, t + i * 0.16 + 0.1, 'square', 760, 520, 0.08, 0.055 * vol, 0.004, 1500);
        }
        blip(d, t, 'sine', 64, 38, 0.6, 0.30 * vol, 0.01);
      } else if (k === 'explosion') {
        blip(d, t, 'sine', 100, 24, 0.95, 0.82 * vol, 0.002);
        burst(d, t, 0.12, 0.52 * vol, 'lowpass', 2600, 300, 0.7);
        burst(d, t, 1.25, 0.58 * vol, 'lowpass', 520, 70, 0.8);
        blip(d, t, 'sawtooth', 64, 20, 1.1, 0.22 * vol, 0.004, 180);
        blip(d, t + 0.05, 'sine', 52, 30, 0.25, 0.42 * vol, 0.004);
        burst(d, t + 0.22, 0.6, 0.30 * vol, 'lowpass', 240, 50, 0.9);
        burst(d, t + 0.55, 0.65, 0.18 * vol, 'bandpass', 1400, 380, 1.2);
      } else if (k === 'swing_heavy' || k === 'nuke_launch') {
        burst(d, t, 0.3, 0.20 * vol, 'bandpass', 360, 1300, 1.3);
        blip(d, t, 'sawtooth', 130, 64, 0.26, 0.13 * vol, 0.02, 420);
        if (k === 'nuke_launch') {
          blip(d, t, 'sine', 90, 42, 0.3, 0.32 * vol, 0.004);
          burst(d, t + 0.02, 0.2, 0.18 * vol, 'lowpass', 900, 180, 0.8);
        }
      } else if (k === 'nuke_charge') {
        blip(d, t, 'sawtooth', 90, 170, 0.36, 0.13 * vol, 0.05, 520);
        blip(d, t, 'square', 180, 340, 0.34, 0.055 * vol, 0.05, 900);
        burst(d, t, 0.4, 0.11 * vol, 'bandpass', 300, 1100, 2.2);
      } else if (k === 'laser' || k === 'laser_charge') {
        blip(d, t, 'sawtooth', 220, 1100, 0.95, 0.14 * vol, 0.05, 2200);
        blip(d, t, 'sine', 440, 1760, 0.9, 0.09 * vol, 0.08);
        blip(d, t, 'square', 110, 240, 1.0, 0.065 * vol, 0.05, 600);
        for (let i = 0; i < 8; i++) blip(d, t + 0.08 + i * 0.11, 'sine', 880 + i * 160, 880 + i * 160, 0.06, 0.05 * vol, 0.004);
        burst(d, t, 1.0, 0.075 * vol, 'bandpass', 900, 3200, 2.5);
      } else if (k === 'warn') {
        blip(d, t, 'square', 880, 880, 0.1, 0.09 * vol, 0.004, 1800);
        blip(d, t + 0.13, 'square', 660, 660, 0.1, 0.08 * vol, 0.004, 1800);
      } else if (k === 'laser_fire') {
        blip(d, t, 'sawtooth', 2200, 150, 0.55, 0.26 * vol, 0.004, 3200);
        blip(d, t, 'sine', 1400, 70, 0.6, 0.28 * vol, 0.004);
        blip(d, t, 'square', 2800, 320, 0.38, 0.08 * vol, 0.004, 4200);
        burst(d, t, 0.65, 0.26 * vol, 'highpass', 4200, 1100, 0.8);
        burst(d, t, 1.25, 0.22 * vol, 'lowpass', 900, 180, 0.8);
        blip(d, t, 'sawtooth', 96, 56, 1.2, 0.15 * vol, 0.02, 500);
        burst(d, t + 0.1, 1.1, 0.12 * vol, 'bandpass', 1600, 2600, 1.8);
      } else if (k === 'slam') {
        blip(d, t, 'sine', 105, 32, 0.45, 0.68 * vol, 0.002);
        burst(d, t, 0.25, 0.32 * vol, 'lowpass', 1100, 160, 0.9);
        burst(d, t + 0.03, 0.35, 0.13 * vol, 'bandpass', 700, 260, 1.6);
      } else if (k === 'lunge') {
        burst(d, t, 0.22, 0.18 * vol, 'bandpass', 500, 1600, 1.4);
        burst(d, t + 0.08, 0.08, 0.18 * vol, 'highpass', 2600, 900, 1.2);
        blip(d, t, 'sawtooth', 210, 82, 0.24, 0.18 * vol, 0.01, 900);
      } else if (k === 'boss_hit') {
        blip(d, t, 'triangle', 880, 620, 0.14, 0.13 * vol, 0.002, 3200);
        blip(d, t, 'sine', 1320, 1320, 0.22, 0.075 * vol, 0.002);
        burst(d, t, 0.08, 0.20 * vol, 'bandpass', 2400, 900, 1.4);
        blip(d, t, 'sine', 90, 46, 0.16, 0.28 * vol, 0.002);
      } else if (k === 'hurt') {
        blip(d, t, 'sine', 172, 40, 0.24, 0.52 * vol, 0.002);
        burst(d, t, 0.14, 0.28 * vol, 'lowpass', 1400, 220, 0.8);
        blip(d, t, 'square', 95, 58, 0.12, 0.075 * vol, 0.002, 500);
      } else if (k === 'ko') {
        blip(d, t, 'sawtooth', 300, 55, 0.65, 0.19 * vol, 0.004, 900);
        blip(d, t + 0.02, 'sine', 180, 40, 0.55, 0.32 * vol, 0.003);
      } else if (k === 'disintegrate') {
        burst(d, t, 1.1, 0.26 * vol, 'highpass', 4800, 1200, 0.8);
        burst(d, t, 0.8, 0.20 * vol, 'bandpass', 1400, 320, 2.0);
        blip(d, t, 'sine', 900, 80, 0.9, 0.18 * vol, 0.02);
        for (let i = 0; i < 6; i++) burst(d, t + 0.15 + i * 0.16, 0.12, 0.075 * vol, 'highpass', 3600, 6000, 1.2);
      } else if (k === 'victory') {
        const notes = [293.66, 369.99, 440.0, 587.33, 880.0];
        for (let i = 0; i < notes.length; i++) {
          blip(d, t + i * 0.13, 'triangle', notes[i], notes[i], 0.32, 0.19 * vol, 0.006, 2400);
          blip(d, t + i * 0.13, 'square', notes[i] * 0.5, notes[i] * 0.5, 0.26, 0.055 * vol, 0.008, 1200);
        }
        const ch = [293.66, 440.0, 587.33];
        for (let i = 0; i < ch.length; i++) blip(d, t + 0.52, 'triangle', ch[i], ch[i], 0.9, 0.14 * vol, 0.01, 1800);
        burst(d, t + 0.5, 0.9, 0.09 * vol, 'highpass', 5200, 0, 0.6);
      } else if (k === 'defeat') {
        const notes = [293.66, 233.08, 196.0, 146.83];
        for (let i = 0; i < notes.length; i++) {
          blip(d, t + i * 0.2, 'sawtooth', notes[i], notes[i] * 0.985, 0.5, 0.12 * vol, 0.02, 700);
          blip(d, t + i * 0.2, 'triangle', notes[i], notes[i], 0.5, 0.085 * vol, 0.02);
        }
        blip(d, t + 0.8, 'sine', 70, 30, 1.1, 0.48 * vol, 0.01);
        burst(d, t + 0.8, 1.0, 0.20 * vol, 'lowpass', 500, 60, 0.8);
      } else {
        if (typeof sfx === 'function') sfx(k, vol * 0.9);
      }
      return true;
    } catch (e) { return false; }
  }
  function jzScaredBadge(on) { if (JD.scared) JD.scared.classList.toggle('show', !!on); }

  /* ================================================================================================
     TEXTURES / SHARED FX POOL
     ================================================================================================ */
  let glowTex = null, ashTex = null, grassTex = null;
  const FXS = [];
  let fxIdx = 0;
  function makeGlowTex() {
    if (glowTex) return glowTex;
    glowTex = canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    glowTex.generateMipmaps = false; glowTex.minFilter = THREE.LinearFilter;
    return glowTex;
  }
  function makeAshTex() {
    if (ashTex) return ashTex;
    ashTex = canvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    ashTex.generateMipmaps = false; ashTex.minFilter = THREE.LinearFilter;
    return ashTex;
  }
  function jGlow(x, y, z, col, s0, s1, dur, op) {
    if (!J.stageG) return;
    if (!FXS.length) {
      const t = makeGlowTex();
      for (let i = 0; i < 40; i++) {
        const m = new THREE.SpriteMaterial({ map: t, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(m); sp.visible = false; sp.renderOrder = 8; J.stageG.add(sp);
        FXS.push({ sp, mat: m, on: false, t: 0, dur: 1, x: 0, y: 0, z: 0, s0: 1, s1: 2, op: 1 });
      }
    }
    const f = FXS[fxIdx++ % FXS.length];
    f.on = true; f.t = 0; f.dur = dur; f.x = x - X; f.y = y; f.z = z - Z; f.s0 = s0; f.s1 = s1; f.op = op;
    f.mat.color.setHex(col); f.mat.opacity = op; f.sp.position.set(f.x, f.y, f.z); f.sp.scale.set(s0, s0, 1); f.sp.visible = true;
  }
  function jfxTick(dt) {
    for (let i = 0; i < FXS.length; i++) {
      const f = FXS[i]; if (!f.on) continue;
      f.t += dt; if (f.t >= f.dur) { f.on = false; f.sp.visible = false; f.mat.opacity = 0; continue; }
      const k = f.t / f.dur, s = f.s0 + (f.s1 - f.s0) * k;
      f.sp.scale.set(s, s, 1); f.mat.opacity = f.op * (1 - k) * (0.85 + 0.15 * Math.sin(f.t * 40 + i));
    }
  }

  /* ================================================================================================
     STAGE — grass field, sky, fence, barn, giant Jazzy
     ================================================================================================ */
  function makeGrassTex() {
    if (grassTex) return grassTex;
    grassTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#4d8f36'; g.fillRect(0, 0, w, h);
      // soft patch variation
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 14 + Math.random() * 46;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        const c = Math.random() < 0.5 ? '90,160,60' : '52,110,40';
        gr.addColorStop(0, 'rgba(' + c + ',0.35)'); gr.addColorStop(1, 'rgba(' + c + ',0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
      }
      // mowed lawn stripes (alternating light / dark bands, like a real pitch)
      for (let i = 0; i < 6; i++) {
        if (i % 2) continue;
        const gr2 = g.createLinearGradient(i * w / 6, 0, (i + 1) * w / 6, 0);
        gr2.addColorStop(0, 'rgba(170,220,90,0.10)'); gr2.addColorStop(0.5, 'rgba(170,220,90,0.16)'); gr2.addColorStop(1, 'rgba(170,220,90,0.10)');
        g.fillStyle = gr2; g.fillRect(i * w / 6, 0, w / 6, h);
      }
      // darker lush clover patches
      for (let i = 0; i < 14; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 40;
        const gr3 = g.createRadialGradient(x, y, 0, x, y, r);
        gr3.addColorStop(0, 'rgba(38,92,30,0.34)'); gr3.addColorStop(1, 'rgba(38,92,30,0)');
        g.fillStyle = gr3; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
      }
      // grass blades
      for (let i = 0; i < 2600; i++) {
        const x = Math.random() * w, y = Math.random() * h, len = 3 + Math.random() * 7, lean = (Math.random() - 0.5) * 5;
        g.strokeStyle = Math.random() < 0.5 ? 'rgba(125,196,78,0.65)' : 'rgba(42,92,34,0.55)';
        g.lineWidth = 1 + Math.random();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - len); g.stroke();
      }
      // little flowers / clover dots
      for (let i = 0; i < 60; i++) {
        g.fillStyle = Math.random() < 0.6 ? 'rgba(255,246,180,0.85)' : 'rgba(255,255,255,0.75)';
        g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1.3 + Math.random() * 1.6, 0, 6.283); g.fill();
      }
    });
    grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set(14, 14); grassTex.anisotropy = MAX_ANISO;
    return grassTex;
  }

  function buildStage() {
    if (J.built) return; J.built = true;
    const G = J.stageG = new THREE.Group(); G.position.set(X, 0, Z); G.visible = false; scene.add(G);
    makeGlowTex();
    // grass ground
    const gmat = new THREE.MeshStandardMaterial({ map: makeGrassTex(), roughness: 0.94, metalness: 0 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), gmat);
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = false; ground.position.y = 0; G.add(ground);
    // gentle rolling hills in the distance (green cones/spheres)
    const hillM = new THREE.MeshStandardMaterial({ color: 0x3f7c33, roughness: 0.95 });
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * 6.283 + 0.2, r = 52 + (i % 3) * 8, s = 10 + (i % 4) * 5;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), hillM);
      hill.position.set(Math.cos(a) * r, -s * 0.62, Math.sin(a) * r); hill.scale.set(s * 1.5, s * 0.8, s * 1.4); G.add(hill);
    }
    // grass tufts (cross planes) around the arena edge
    const tuftM = new THREE.MeshBasicMaterial({ color: 0x3f8a2e, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
    J.tufts = [];
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * 6.283, r = 21 + Math.random() * 16, h = 0.55 + Math.random() * 1.0, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const tf = new THREE.Group(); tf.position.set(x, 0, z); tf.rotation.y = a; G.add(tf);
      for (let k = 0; k < 2; k++) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(h * 0.9, h), tuftM);
        p.position.set(0, h * 0.5, 0); p.rotation.y = k * Math.PI / 2; p.geometry.translate(0, h * 0.5, 0); p.position.y = 0; tf.add(p);
      }
      J.tufts.push({ g: tf, ph: Math.random() * 6.28, a: 0.12 + Math.random() * 0.16 });
    }
    // sky dome (smooth blue-to-horizon gradient) + sun disc
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x3e86dd) }, mid: { value: new THREE.Color(0x8ec9ff) }, bot: { value: new THREE.Color(0xe4f4ff) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top, mid, bot; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h * 1.35, 0.0, 1.0), 0.7)) : mix(mid, bot, clamp(-h * 5.0, 0.0, 1.0)); gl_FragColor = vec4(c, 1.0); }'
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(140, 24, 14), skyMat); dome.renderOrder = -2; G.add(dome);
    const sunM = new THREE.SpriteMaterial({ map: glowTex, color: 0xfff6d8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const sunSp = new THREE.Sprite(sunM); sunSp.position.set(-58, 62, 34); sunSp.scale.set(34, 34, 1); sunSp.renderOrder = -1; G.add(sunSp);
    // distant tree line around the field
    const trunkM = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.95 });
    const leafM = new THREE.MeshStandardMaterial({ color: 0x2f6f2b, roughness: 0.92 });
    const leafM2 = new THREE.MeshStandardMaterial({ color: 0x3d8434, roughness: 0.92 });
    for (let i = 0; i < 22; i++) {
      const a = i / 22 * 6.283 + 0.11, r = 34 + (i % 4) * 2.4 + Math.random() * 2, hh = 5.5 + (i % 3) * 1.6, tx = Math.cos(a) * r, tz = Math.sin(a) * r;
      const tr = new THREE.Group(); tr.position.set(tx, 0, tz); G.add(tr);
      cyl(0.35, 0.5, hh * 0.55, trunkM, 0, hh * 0.28, 0, { parent: tr, seg: 7, cast: false });
      const c1 = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), i % 2 ? leafM : leafM2); c1.position.set(0, hh * 0.78, 0); c1.scale.set(hh * 0.42, hh * 0.40, hh * 0.42); tr.add(c1);
      const c2 = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 7), i % 2 ? leafM2 : leafM); c2.position.set(hh * 0.22, hh * 0.62, hh * 0.1); c2.scale.set(hh * 0.3, hh * 0.28, hh * 0.3); tr.add(c2);
      const c3 = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 7), leafM); c3.position.set(-hh * 0.2, hh * 0.66, -hh * 0.08); c3.scale.set(hh * 0.28, hh * 0.25, hh * 0.3); tr.add(c3);
    }
    // white fence ring (posts) at the arena border
    const woodM = new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.8 });
    for (let i = 0; i < 34; i++) {
      const a = i / 34 * 6.283, r = ARENA + 0.9, x = Math.cos(a) * r, z = Math.sin(a) * r;
      rbox(0.22, 1.3, 0.22, 0.05, woodM, x, 0.65, z, { parent: G, cast: false });
      rbox(0.16, 0.16, 2.2, 0.04, woodM, x, 0.8, z, { parent: G, cast: false, ry: -a });
    }
    // a red barn + doghouse in the distance for scenery
    const barnM = new THREE.MeshStandardMaterial({ color: 0xa8302a, roughness: 0.85 });
    const roofM = new THREE.MeshStandardMaterial({ color: 0x6a3a2a, roughness: 0.8 });
    const barn = new THREE.Group(); barn.position.set(-24, 0, 12); barn.rotation.y = 0.5; G.add(barn);
    rbox(12, 7, 9, 0.2, barnM, 0, 3.5, 0, { parent: barn, cast: false });
    rbox(12.8, 0.5, 5.5, 0.1, roofM, 0, 7.8, -2.3, { parent: barn, rx: 0.55, cast: false });
    rbox(12.8, 0.5, 5.5, 0.1, roofM, 0, 7.8, 2.3, { parent: barn, rx: -0.55, cast: false });
    rbox(3.2, 4.4, 0.3, 0.1, new THREE.MeshStandardMaterial({ color: 0x5a1a16, roughness: 0.9 }), 0, 2.2, 4.6, { parent: barn, cast: false });
    // clouds (flat white blobs high up)
    const cloudM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
    J.clouds = [];
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Group(); c.position.set(rnd(-70, 70), rnd(34, 54), rnd(-80, -20)); c.userData.v = rnd(0.35, 0.8); G.add(c); J.clouds.push(c);
      for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), cloudM); s.position.set(k * 6 - 9 + rnd(-2, 2), rnd(-1, 1), rnd(-2, 2)); s.scale.set(rnd(6, 10), rnd(2.2, 3.4), rnd(4, 6)); c.add(s); }
    }
    // lights
    const hemi = new THREE.HemisphereLight(0xd6efff, 0x3f7a2a, 1.15); G.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d0, 1.25); sun.position.set(-22, 38, 18); sun.target.position.set(0, 2, -6); G.add(sun); G.add(sun.target);
    const rim = new THREE.DirectionalLight(0xbfe8ff, 0.55); rim.position.set(22, 18, -30); rim.target.position.set(0, 3, -6); G.add(rim); G.add(rim.target);
    J.lights = { hemi, sun, rim };
    // wall colliders to keep the player in the arena
    J.cols = [
      { x1: X - ARENA - 4, x2: X - ARENA, z1: Z - ARENA - 4, z2: Z + ARENA + 4, top: 30, off: false },
      { x1: X + ARENA, x2: X + ARENA + 4, z1: Z - ARENA - 4, z2: Z + ARENA + 4, top: 30, off: false },
      { x1: X - ARENA - 4, x2: X + ARENA + 4, z1: Z - ARENA - 4, z2: Z - ARENA, top: 30, off: false },
      { x1: X - ARENA - 4, x2: X + ARENA + 4, z1: Z + ARENA, z2: Z + ARENA + 4, top: 30, off: false }
    ];
    // boss ground shadow (soft dark blob under the giant dog so he does not look floaty)
    const shTex = canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(0,0,0,0.72)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shTex, color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(0, 0.05, J.bz - Z); sh.scale.set(16, 22, 1); sh.renderOrder = 1; G.add(sh); J.bossShadow = sh;
    // drifting fireflies / pollen over the field
    makeGlowTex(); J.flies = [];
    for (let i = 0; i < 22; i++) {
      const m = new THREE.SpriteMaterial({ map: glowTex, color: i % 3 ? 0xfff2a0 : 0xd8ff9a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const sp = new THREE.Sprite(m); sp.scale.setScalar(rnd(0.10, 0.22)); G.add(sp);
      J.flies.push({ sp, m, x: rnd(-24, 24), y: rnd(0.5, 4.5), z: rnd(-24, 14), ph: rnd(0, 6.28), spd: rnd(0.25, 0.7), base: 0.55 + Math.random() * 0.35 });
    }
    // pooled landing-warning rings for incoming nukes
    J.warnRings = [];
    const wrGeo = new THREE.RingGeometry(0.86, 1.0, 36);
    for (let i = 0; i < 10; i++) {
      const wm = new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      const rm = new THREE.Mesh(wrGeo, wm); rm.rotation.x = -Math.PI / 2; rm.position.y = 0.07; rm.visible = false; G.add(rm);
      J.warnRings.push({ m: rm, mat: wm, on: false, x: 0, z: 0, k: 0 });
    }
    buildBoss(G);
    buildAttacks(G);
    J.t = 0;
  }

  /* head fx: glowing eyes + long sharp teeth, placed in the dog glb/model space (x forward, y up, z side).
     If a head node is supplied the whole fx group (eyes, teeth, jaw, mouth anchor) is parented to it and offset
     by -head.position so it rotates with the head while keeping the original model-space coordinates. */
  function addHeadFx(root, eyeY, eyeX, halfW, headNode) {
    const fx = new THREE.Group();
    if (headNode) {
      fx.position.set(-headNode.position.x, -headNode.position.y, -headNode.position.z);
      headNode.add(fx);
    } else root.add(fx);
    J.headFx = fx;
    J.eyeOrbs = []; J.eyeGlowMats = [];
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
    J.eyeMat = eyeM;
    const eyeGlowM = new THREE.SpriteMaterial({ map: glowTex, color: 0xff3a20, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    for (const sz of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), eyeM);
      e.position.set(eyeX, eyeY, sz * halfW); fx.add(e);
      const gmat = eyeGlowM.clone();
      const gl = new THREE.Sprite(gmat); gl.position.set(eyeX, eyeY, sz * halfW); gl.scale.set(0.34, 0.34, 1); fx.add(gl);
      J.eyeOrbs.push(gl); J.eyeGlowMats.push(gmat);
    }
    // mouth socket: the old untextured dark-red BoxGeometry showed as a stray red cube on Jazzy's head.
    // Keep an invisible Object3D at the same spot so existing jaw scale.y animations / state resets still work,
    // while the visible mouth reads from the teeth rows + hinged lower jaw alone.
    const mouth = new THREE.Group(); mouth.name = 'JazzyMouthSocket';
    mouth.position.set(eyeX + 0.05, eyeY - 0.075, 0); fx.add(mouth);
    J.jawMesh = mouth;
    // long sharp teeth: upper row pointing down (head fx) + lower row on a hinged jaw + two huge upper fangs
    const toothM = new THREE.MeshStandardMaterial({ color: 0xfffbe8, roughness: 0.28, metalness: 0.05, emissive: 0x554422, emissiveIntensity: 0.35 });
    const upGeo = new THREE.ConeGeometry(0.019, 0.095, 7), loGeo = new THREE.ConeGeometry(0.016, 0.075, 7);
    const jawPx = eyeX - 0.11, jawPy = eyeY - 0.072;
    const jaw = new THREE.Group(); jaw.position.set(jawPx, jawPy, 0); fx.add(jaw); J.jaw = jaw;
    for (let i = 0; i < 4; i++) {
      const z = -0.082 + i * 0.055;
      const t = new THREE.Mesh(upGeo, toothM); t.position.set(eyeX + 0.065, eyeY - 0.105, z); t.rotation.z = Math.PI; fx.add(t);
      const b = new THREE.Mesh(loGeo, toothM); b.position.set(eyeX + 0.045 - jawPx, eyeY - 0.115 - jawPy, z); jaw.add(b);
    }
    for (const sz of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.15, 8), toothM);
      f.position.set(eyeX + 0.085, eyeY - 0.13, sz * 0.07); f.rotation.z = Math.PI; f.rotation.x = sz * 0.12; fx.add(f);
      // matching lower fang on the jaw
      const lf = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.10, 7), toothM);
      lf.position.set(eyeX + 0.07 - jawPx, eyeY - 0.142 - jawPy, sz * 0.06); lf.rotation.x = sz * 0.08; jaw.add(lf);
    }
    // mouth anchor for beam / projectile spawning (follows head + jaw motion in world space)
    const mo = new THREE.Object3D(); mo.position.set(eyeX + 0.06, eyeY - 0.082, 0); fx.add(mo);
    J.mouthAnchor = mo;
  }

  /* wrap a rig node with its rest transform so animations can be layered relative to the bind pose */
  function partRef(o) {
    if (!o) return null;
    return { o: o, rx: o.rotation.x, ry: o.rotation.y, rz: o.rotation.z, px: o.position.x, py: o.position.y, pz: o.position.z };
  }

  function buildPrimitiveDog() {
    const g = new THREE.Group();
    const coat = new THREE.MeshStandardMaterial({ color: 0x7a2f0c, roughness: 0.82 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x5a1e07, roughness: 0.86 });
    sph(0.26, coat, 0.02, 0.52, 0, { parent: g, sc: [1.6, 0.85, 0.72] });
    sph(0.20, coat, 0.28, 0.66, 0, { parent: g, sc: [1.0, 1.1, 0.86] });
    // head pivot at the neck base: local coords = model coords - pivot (0.28, 0.66, 0)
    const hx = 0.28, hy = 0.66;
    const head = new THREE.Group(); head.position.set(hx, hy, 0); g.add(head);
    sph(0.185, coat, 0.40 - hx, 0.88 - hy, 0, { parent: head, sc: [1.05, 1.0, 0.92] });
    rbox(0.28, 0.13, 0.15, 0.05, coat, 0.50 - hx, 0.84 - hy, 0, { parent: head });
    sph(0.035, dark, 0.64 - hx, 0.865 - hy, 0, { parent: head });
    for (const sz of [-1, 1]) sph(0.085, dark, 0.36 - hx, 1.0 - hy, sz * 0.135, { parent: head, sc: [0.55, 1.15, 0.5] });
    // legs: each pivots at its shoulder / hip
    const legParts = {};
    const mkLeg = (key, x, z) => {
      const L = new THREE.Group(); L.position.set(x, 0.48, z); g.add(L);
      cyl(0.07, 0.055, 0.48, coat, 0, -0.24, 0, { parent: L, seg: 10 });
      sph(0.085, dark, 0.04, -0.435, 0, { parent: L, sc: [1.25, 0.6, 0.9] });
      legParts[key] = L;
    };
    mkLeg('fl', 0.26, -0.15); mkLeg('fr', 0.26, 0.15); mkLeg('bl', -0.28, -0.15); mkLeg('br', -0.28, 0.15);
    // tail pivot at the rump
    const tail = new THREE.Group(); tail.position.set(-0.42, 0.62, 0); g.add(tail);
    cyl(0.045, 0.025, 0.55, dark, 0, 0.08, 0, { parent: tail, rz: 0.8, seg: 8 });
    J.bossParts = {
      head: partRef(head), tail: partRef(tail),
      fl: partRef(legParts.fl), fr: partRef(legParts.fr), bl: partRef(legParts.bl), br: partRef(legParts.br),
      headFeathers: null, tailFeathers: null, body: null, bodyFeathers: null, headDetails: null
    };
    addHeadFx(g, 0.93, 0.405, 0.088, head);
    return g;
  }

  function buildBoss(G) {
    const bossG = J.bossG = new THREE.Group(); bossG.position.set(0, 0, J.bz - Z); G.add(bossG);
    // rigRoot carries local body animation (bob / lean / lunge / tilt) so wrap keeps its fixed glb orientation
    const rigRoot = J.rigRoot = new THREE.Group(); bossG.add(rigRoot);
    const wrap = J.wrap = new THREE.Group();
    wrap.rotation.y = Math.PI / 2;
    wrap.scale.setScalar(BIG);
    rigRoot.add(wrap);
    let ok = false;
    try {
      if (typeof DOG !== 'undefined' && DOG && DOG.glb && DOG.rig && DOG.rig.glb) {
        const clone = DOG.rig.glb.clone(true);
        clone.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
        wrap.add(clone);
        // animated rig nodes (segmented glb): neck/head, tail, all four legs, feathers and body
        const by = (n) => clone.getObjectByName(n) || null;
        const hd = by('Jazzy_NeckHead'), tl = by('Jazzy_Tail');
        const fl = by('Jazzy_LegFL'), fr = by('Jazzy_LegFR'), bl = by('Jazzy_LegBL'), br = by('Jazzy_LegBR');
        J.bossParts = {
          head: partRef(hd), tail: partRef(tl),
          fl: partRef(fl), fr: partRef(fr), bl: partRef(bl), br: partRef(br),
          headFeathers: partRef(by('Jazzy_NeckHead_Feathers')), tailFeathers: partRef(by('Jazzy_TailFeathers')),
          body: partRef(by('Jazzy_Body')), bodyFeathers: partRef(by('Jazzy_BodyFeathers')),
          headDetails: partRef(by('Jazzy_HeadDetails'))
        };
        addHeadFx(clone, 0.93, 0.405, 0.088, hd);
        ok = true;
      }
    } catch (e) { ok = false; }
    if (!ok) {
      const dog = buildPrimitiveDog(); wrap.add(dog);
      J.bossParts = J.bossParts || null;
    }
    // mouth glow light (also lights the arena during the beam)
    const ml = J.mouthL = new THREE.PointLight(0xff6a4a, 0, 60, 2); G.add(ml);
    const orb = J.mouthOrb = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    orb.scale.set(4, 4, 1); G.add(orb);
  }

  /* giant bone + doghouse projectile pools, rings, and the white beam meshes */
  function makeBone() {
    const g = new THREE.Group();
    const bm = new THREE.MeshStandardMaterial({ color: 0xf2ead6, roughness: 0.6, metalness: 0.02 });
    const shaft = cyl(0.28, 0.28, 2.6, bm, 0, 0, 0, { parent: g, seg: 10 }); shaft.rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) sph(0.42, bm, sx * 1.45, sy * 0.28, 0, { parent: g, ws: 12, hs: 8 });
    return g;
  }
  function makeDoghouse() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0xb03a2a, roughness: 0.78 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x7a2a1a, roughness: 0.72 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a0d08, roughness: 0.9 });
    rbox(2.2, 1.7, 2.0, 0.12, wood, 0, 0, 0, { parent: g });
    rbox(2.7, 0.26, 2.3, 0.08, roof, 0, 0.96, -0.55, { parent: g, rx: 0.72 });
    rbox(2.7, 0.26, 2.3, 0.08, roof, 0, 0.96, 0.55, { parent: g, rx: -0.72 });
    rbox(0.9, 1.05, 0.16, 0.05, dark, 0, -0.2, 1.0, { parent: g });
    rbox(0.72, 0.72, 0.06, 0.05, dark, 0, -0.28, 1.07, { parent: g });
    return g;
  }
  function buildAttacks(G) {
    // projectile pools: 8 bones + 8 doghouses
    for (let i = 0; i < 8; i++) { const m = makeBone(); m.visible = false; G.add(m); J.proj.push({ m, on: false, kind: 'bone', t: 0, dur: 1, sx: 0, sy: 0, sz: 0, ex: 0, ez: 0, h: 6, sp: 0 }); }
    for (let i = 0; i < 8; i++) { const m = makeDoghouse(); m.visible = false; m.scale.setScalar(1.15); G.add(m); J.proj.push({ m, on: false, kind: 'house', t: 0, dur: 1, sx: 0, sy: 0, sz: 0, ex: 0, ez: 0, h: 6, sp: 0 }); }
    // nuke rings (expanding ground rings)
    const ringGeo = new THREE.RingGeometry(0.82, 1.0, 44);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      const r = new THREE.Mesh(ringGeo, m); r.rotation.x = -Math.PI / 2; r.position.y = 0.06; r.visible = false; r.renderOrder = 5; G.add(r);
      J.rings.push({ m: r, mat: m, on: false, t: 0, dur: 0.6, x: 0, z: 0, r0: 1, r1: 12, col: 0xffe2a0, op: 0.9 });
    }
    // white beam: core + glow + outer + thin telegraph guide + ground marker
    const mkCyl = (col, op, rad, add) => {
      const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      const geo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
      const mesh = new THREE.Mesh(geo, m); mesh.visible = false; mesh.renderOrder = 7; G.add(mesh);
      return { mesh, mat: m, rad };
    };
    J.beams = {
      core: mkCyl(0xffffff, 0, 1.15, false), glow: mkCyl(0xfff4d0, 0, 2.6, true), outer: mkCyl(0xffffff, 0, 4.2, true),
      guide: mkCyl(0xff5a3a, 0, 0.09, true), mark: null
    };
    // nuke debris chunks (planks, roof tiles, bone shards) thrown out by each blast
    for (let i = 0; i < 26; i++) {
      const dm = new THREE.MeshStandardMaterial({ color: i % 3 === 0 ? 0xf2ead6 : (i % 3 === 1 ? 0xb03a2a : 0x7a2a1a), roughness: 0.8 });
      const geo = i % 2 ? new THREE.BoxGeometry(0.5, 0.22, 0.34) : new THREE.ConeGeometry(0.18, 0.6, 5);
      const m = new THREE.Mesh(geo, dm); m.visible = false; m.castShadow = false; G.add(m);
      J.debris = J.debris || []; J.debris.push({ m, on: false, t: 0, dur: 1.6, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, sp: 0 });
    }
    // ash particles for the disintegration cutscene
    const at = makeAshTex();
    for (let i = 0; i < 54; i++) {
      const m = new THREE.SpriteMaterial({ map: at, color: 0x0b0b0d, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
      const sp = new THREE.Sprite(m); sp.visible = false; G.add(sp);
      J.ash.push({ sp, mat: m, on: false, t: 0, dur: 2, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.25, s1: 1.2, op: 0.9 });
    }
  }

  /* ================================================================================================
     STAGE ENV / SAVE / RESTORE
     ================================================================================================ */
  function stageEnv(on) {
    if (on) {
      if (!J.envSet) {
        J.savedEnv = {
          fogD: scene.fog ? scene.fog.density : 0, fogC: scene.fog ? scene.fog.color.getHex() : 0,
          bg: (scene.background && scene.background.isColor) ? scene.background.getHex() : 0,
          far: camera.far, worldVis: (typeof worldRoot !== 'undefined' && worldRoot) ? worldRoot.visible : true
        };
        J.envSet = true;
      }
      if (scene.fog) { scene.fog.density = 0.0038; if (scene.fog.color) scene.fog.color.setHex(0xcfe8ff); }
      if (scene.background && scene.background.isColor) scene.background.setHex(0x8ec9ff);
      camera.far = Math.max(360, camera.far); camera.updateProjectionMatrix();
      if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = false;
    } else if (J.envSet) {
      const E = J.savedEnv;
      if (scene.fog) { scene.fog.density = E.fogD; if (scene.fog.color) scene.fog.color.setHex(E.fogC); }
      if (scene.background && scene.background.isColor) scene.background.setHex(E.bg);
      camera.far = E.far || 60; camera.updateProjectionMatrix();
      if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = E.worldVis !== false;
      J.envSet = false;
    }
  }
  function addCols() { for (let i = 0; i < J.cols.length; i++) if (colliders.indexOf(J.cols[i]) < 0) colliders.push(J.cols[i]); }
  function remCols() { for (let i = 0; i < J.cols.length; i++) { const k = colliders.indexOf(J.cols[i]); if (k >= 0) colliders.splice(k, 1); } }

  /* ================================================================================================
     TRIGGER + INTRO CUTSCENE
     ================================================================================================ */
  function noteHit() {
    // called by PETA hurt detection for every landed hit on Jazzy. returns true to swallow the hit.
    if (window.__antivirusMode && window.__antivirusMode()) return false;
    if (J.active) return true;
    if (J.scared) {
      const now = typeof totalT === 'number' ? totalT : 0;
      if (now - J.lastScareMsg > 1.4) {
        J.lastScareMsg = now;
        jzToast('YOU ARE TOO SCARED OF JAZZY TO HIT HIM', true);
      }
      return true;
    }
    const now = typeof totalT === 'number' ? totalT : 0;
    if (J.hitTimes.length && now - J.hitTimes[0] > 120) J.hitTimes = [];
    J.hitTimes.push(now);
    if (J.hitTimes.length >= 5) { J.hitTimes = []; startBoss(); return true; }
    return false;
  }

  function startBoss() {
    if (window.__antivirusMode && window.__antivirusMode()) return false;
    if (J.active || J.state !== 'idle') return false;
    try { const d4 = W.__d4Stage; if (d4 && (d4.active || (d4.state && d4.state() && d4.state().active))) return false; } catch (e) { }
    try { const pt = W.__peta; if (pt && pt.state && pt.state().active) return false; } catch (e) { }
    try { if (FIGHT && (FIGHT.finisher && (FIGHT.finisher.cut || FIGHT.finisher.active))) return false; } catch (e) { }
    buildStage();
    J.active = true; J.state = 'arena'; J.sub = 'intro'; J.cutT = 0; J.cf = 0; J.t = 0;
    J.hp = HP_MAX; J.phase = 1;
    J.saved = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
    try { window.__cutscene = window.__cutscene || { active: false }; window.__cutscene.active = true; } catch (e) { }
    addCols(); stageEnv(true); J.stageG.visible = true;
    // clear any active attack + projectiles from an old run
    for (let i = 0; i < J.proj.length; i++) { J.proj[i].on = false; J.proj[i].m.visible = false; }
    for (let i = 0; i < J.rings.length; i++) { J.rings[i].on = false; J.rings[i].m.visible = false; }
    if (J.warnRings) for (let i = 0; i < J.warnRings.length; i++) { J.warnRings[i].on = false; J.warnRings[i].m.visible = false; }
    if (J.debris) for (let i = 0; i < J.debris.length; i++) { J.debris[i].on = false; J.debris[i].m.visible = false; }
    for (let i = 0; i < J.ash.length; i++) { J.ash[i].on = false; J.ash[i].sp.visible = false; }
    hideBeams();
    J.atk.nukeCd = 1.1; J.atk.laserCd = 8.6; J.atk.laserOn = false; J.atk.laserPh = ''; J.atk.laserT = 0; J.atk.hit = false; J.atk.immuneT = 0; J.atk.windCue = false; J.atk.fireCue = false;
    J.shake = 0; J.flashT = 0; J.deathSrc = ''; J.deathT = 0;
    resetBossAnim();
    // place the player at the south end of the field facing the boss
    player.x = X; player.z = Z + 16; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
    player.yaw = 0; player.pitch = -0.12;
    try { if (J.jaw) J.jaw.rotation.z = 0; } catch (e) { }
    try { if (FIGHT) { if (FIGHT.dead || FIGHT.downed) { if (typeof resetSelf === 'function') resetSelf(); } FIGHT.hp = typeof maxHpVal === 'function' ? maxHpVal() : 300; FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.buffer = null; if (FIGHT.atk) FIGHT.atk.on = false; } } catch (e) { }
    try { if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.blocking = false; MOVE.invuln = 0; } } catch (e) { }
    jzCine(true); jzHud(false); jzScaredBadge(false);
    jzCap('JAZZY: "I GUESS I\'M TAKING MATTERS INTO MY OWN HANDS."', '#fff7e0');
    jzFlash(650, 'radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fff2d0 45%,#ffb040 100%)');
    jzSfx('alarm', 0.8); jzSfx('voice', 0.9);
    jzMusicStart();
    try { W.__jazzyLastHit = totalT; } catch (e) { }
    return true;
  }

  const _camT = new THREE.Vector3();
  function orbitCam(cx, cy, cz, radius, ang, height, lookY, blend) {
    if (!(blend > 0.001)) return;
    const px = cx + Math.sin(ang) * radius, pz = cz + Math.cos(ang) * radius;
    const ex = player.x, ey = player.y + 1.6, ez = player.z;
    camera.position.set(ex + (px - ex) * blend, ey + (height - ey) * blend, ez + (pz - ez) * blend);
    _camT.set(cx + (ex - cx) * (1 - blend), lookY + (ey - lookY) * (1 - blend), cz + (ez - cz) * (1 - blend));
    camera.lookAt(_camT);
  }

  function introTick(dt) {
    const t = (J.cutT += dt);
    // lock the player still
    lockPlayer();
    updateBossPose(dt);
    // camera: sweeping orbit around the giant dog, ending behind the player
    const ob = smooth((t - 0.15) / 0.6) * (1 - smooth((t - 4.5) / 0.9));
    const closeK = smooth((t - 1.4) / 0.9) * (1 - smooth((t - 3.0) / 0.9));
    const rad = 19 - 9 * closeK, ang = 0.5 + t * 0.28;
    orbitCam(X, 5.5, Z - 2, rad, ang, 3.8 + 2.4 * Math.sin(Math.min(1, t / 5.4) * Math.PI), 6.4 + 1.2 * closeK, ob);
    if (t >= 0.6 && J.cf < 1) { J.cf = 1; jzCap('JAZZY: "I GUESS I\'M TAKING MATTERS INTO MY OWN HANDS."', '#fff7e0'); jzSfx('voice', 0.85); }
    if (t >= 1.9 && J.cf < 2) {
      J.cf = 2; jzCap('JAZZY THE IRISH SETTER', '#ffd76a'); jzSfx('voice', 1.0);
      jzSfx('roar', 0.95); jzSfx('banner', 0.7);
      J.anim.roarDur = 1.25; J.anim.roarT = 1.25;
      J.shake = Math.max(J.shake, 1.3);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; jGlow(X + Math.cos(a) * 7, 0.6, J.bz + 3 + Math.sin(a) * 7, 0xffe2a0, 0.8, 6.5, 0.6, 0.85); }
      jGlow(X, 6, J.bz + 3, 0xffffff, 2, 18, 0.6, 0.8);
    }
    if (t >= 3.2 && J.cf < 3) {
      J.cf = 3; jzCap('10 PHASES  ·  99999 HP  ·  UNBEATABLE', '#fff7e0');
      jzSfx('explosion', 0.8); jzSfx('slam', 0.85); J.shake = Math.max(J.shake, 1.8);
      J.anim.slamDur = 0.55; J.anim.slamT = 0.55;
      jzFlash(420, 'radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fff0c0 45%,#ffb040 100%)');
    }
    if (t >= 4.6 && J.cf < 4) {
      J.cf = 4; jzCap('RUN.', '#ff9a7a'); jzSfx('voice', 0.9); jzSfx('lunge', 0.85);
      J.anim.lungeDur = 0.6; J.anim.lungeT = 0.6;
    }
    if (t >= 5.4) {
      J.sub = 'fight'; J.t = 0; J.cutT = 0; J.cf = 0;
      jzCine(false); jzHud(true);
      try { if (window.__cutscene) window.__cutscene.active = false; } catch (e) { }
      jzCap('');
      if (typeof camera !== 'undefined') { camera.rotation.set(player.pitch, player.yaw, 0); }
    }
  }

  function lockPlayer() {
    try {
      if (typeof keys !== 'undefined' && keys) { for (const k in keys) keys[k] = false; }
      if (typeof TOUCH !== 'undefined' && TOUCH) { TOUCH.joyX = 0; TOUCH.joyY = 0; TOUCH.run = false; }
      player.vx = 0; player.vz = 0;
      if (!player.onGround && player.vy > 0) player.vy = 0;
      if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.blocking = false; }
      if (typeof FIGHT !== 'undefined' && FIGHT) { if (FIGHT.atk) FIGHT.atk.on = false; }
    } catch (e) { }
  }

  /* ================================================================================================
     FIGHT LOGIC
     ================================================================================================ */
  const envSin = (rem, dur) => { if (!(dur > 0) || !(rem > 0)) return 0; let k = 1 - rem / dur; if (k < 0) k = 0; else if (k > 1) k = 1; return Math.sin(k * Math.PI); };
  const dampV = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
  const wrapA = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  const _mouthV = new THREE.Vector3();
  function mouthWorld() {
    // prefer the live mouth anchor (follows head / jaw / lunge animation); fallback to the rig transform formula
    if (J.mouthAnchor) {
      try {
        J.mouthAnchor.getWorldPosition(_mouthV);
        if (isFinite(_mouthV.x) && isFinite(_mouthV.y) && isFinite(_mouthV.z)) { J.mx = _mouthV.x; J.my = _mouthV.y; J.mz = _mouthV.z; return; }
      } catch (e) { }
    }
    const yaw = J.bossYaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    J.mx = J.bx + fx * (0.46 * BIG);
    J.mz = J.bz + fz * (0.46 * BIG);
    J.my = 0.86 * BIG;
  }
  function applyPartRot(r, dx, dy, dz) { if (r && r.o) r.o.rotation.set(r.rx + dx, r.ry + dy, r.rz + dz); }
  function resetBossAnim() {
    const AN = J.anim;
    AN.t = 0; AN.headYaw = 0; AN.headPitch = 0; AN.headRoll = 0; AN.jaw = 0;
    AN.roarT = 0; AN.roarDur = 1; AN.flinchT = 0; AN.flinchDur = 0.45; AN.slamT = 0; AN.slamDur = 0.4;
    AN.lungeT = 0; AN.lungeDur = 0.5; AN.phaseT = 0; AN.phaseDur = 1.1;
    AN.teleK = 0; AN.fireK = 0; AN.windK = 0; AN.lossK = 0; AN.winK = 0; AN.eyeFlash = 0; AN.eyeCol = -1;
    J.bx = X; J.bz = Z - 4; J.bossYaw = Math.PI;
    if (J.bossG) { J.bossG.position.set(J.bx - X, 0, J.bz - Z); J.bossG.rotation.set(0, J.bossYaw, 0); }
    if (J.rigRoot) { J.rigRoot.position.set(0, 0, 0); J.rigRoot.rotation.set(0, 0, 0); J.rigRoot.scale.set(1, 1, 1); }
    if (J.bossShadow) { J.bossShadow.position.set(J.bx - X, 0.05, J.bz - Z); J.bossShadow.scale.set(16, 22, 1); }
    const BP = J.bossParts;
    if (BP) for (const k in BP) { const r = BP[k]; if (r && r.o) { r.o.rotation.set(r.rx, r.ry, r.rz); r.o.position.set(r.px, r.py, r.pz); } }
    if (J.jaw) J.jaw.rotation.set(0, 0, 0);
    if (J.jawMesh) J.jawMesh.scale.y = 1;
    if (J.eyeMat) J.eyeMat.color.setHex(0xffffff);
    if (J.eyeGlowMats) for (let i = 0; i < J.eyeGlowMats.length; i++) { J.eyeGlowMats[i].color.setHex(0xff3a20); J.eyeGlowMats[i].opacity = 0.95; }
    if (J.eyeOrbs) for (let i = 0; i < J.eyeOrbs.length; i++) J.eyeOrbs[i].scale.set(0.34, 0.34, 1);
    if (J.mouthOrb) { J.mouthOrb.material.opacity = 0; J.mouthOrb.material.color.setHex(0xffffff); J.mouthOrb.scale.set(4, 4, 1); }
    if (J.mouthL) { J.mouthL.intensity = 0; J.mouthL.color.setHex(0xff6a4a); }
    mouthWorld();
    if (J.mouthL) J.mouthL.position.set(J.mx - X, J.my, J.mz - Z);
    if (J.mouthOrb) J.mouthOrb.position.set(J.mx - X, J.my, J.mz - Z);
  }
  function jzBossFlinch() {
    const AN = J.anim;
    AN.flinchDur = 0.46; AN.flinchT = AN.flinchDur; AN.eyeFlash = 1;
    jzSfx('boss_hit', 0.85);
  }
  function jzPhaseUp() {
    if (J.sub !== 'fight' || J.phase >= PHASES_SHOWN) return;
    if (J.atk.laserOn || J.anim.phaseT > 0.5) return;
    if (J.t < J.phase * 5.5) return;
    J.phase++;
    J.anim.roarDur = 1.0; J.anim.roarT = 1.0;
    J.anim.phaseT = 1.2; J.anim.phaseDur = 1.2;
    J.shake = Math.max(J.shake, 1.25);
    jzSfx('phase', 0.82); jzSfx('roar', 0.78, 0.95);
    jzMusicSetPhase(J.phase);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; jGlow(X + Math.cos(a) * 6, 0.5, J.bz + 3 + Math.sin(a) * 6, 0xff7a4a, 0.8, 5.5, 0.55, 0.75); }
    jGlow(X, 7.5, J.bz + 1.5, 0xffffff, 1.5, 15, 0.5, 0.7);
  }
  function updateBossPose(dt) {
    if (!(dt > 0)) dt = 0.016;
    const AN = J.anim, t = (AN.t += dt);
    if (AN.roarT > 0) AN.roarT = Math.max(0, AN.roarT - dt);
    if (AN.flinchT > 0) AN.flinchT = Math.max(0, AN.flinchT - dt);
    if (AN.slamT > 0) AN.slamT = Math.max(0, AN.slamT - dt);
    if (AN.lungeT > 0) AN.lungeT = Math.max(0, AN.lungeT - dt);
    if (AN.phaseT > 0) AN.phaseT = Math.max(0, AN.phaseT - dt);
    if (AN.eyeFlash > 0) AN.eyeFlash = Math.max(0, AN.eyeFlash - dt * 3.2);

    const roarK = envSin(AN.roarT, AN.roarDur), phaseK = envSin(AN.phaseT, AN.phaseDur);
    const rr = Math.min(1, Math.max(roarK, phaseK));
    const flinchK = envSin(AN.flinchT, AN.flinchDur), slamK = envSin(AN.slamT, AN.slamDur), lungeK = envSin(AN.lungeT, AN.lungeDur);
    const teleT = (J.atk.laserOn && J.atk.laserPh === 'tele') ? 1 : 0;
    const fireT = (J.atk.laserOn && J.atk.laserPh === 'fire') ? 1 : 0;
    AN.teleK = dampV(AN.teleK, teleT, 8.5, dt);
    AN.fireK = dampV(AN.fireK, fireT, 14, dt);
    const windT = (J.sub === 'fight' && !J.atk.laserOn && J.atk.nukeCd > 0 && J.atk.nukeCd < 0.42) ? 1 : 0;
    AN.windK = dampV(AN.windK, windT, 12, dt);
    const winT = (J.sub === 'lose' || J.sub === 'laserdeath') ? 1 : 0;
    AN.winK = dampV(AN.winK, winT, 5.5, dt);
    AN.lossK = dampV(AN.lossK, J.sub === 'win' ? 1 : 0, 3.2, dt);
    const windK = AN.windK, teleK = AN.teleK, fireK = AN.fireK;

    // slow body turn toward the player
    const dx = player.x - J.bx, dz = player.z - J.bz;
    const want = Math.atan2(-dx, -dz);
    let dy = wrapA(want - J.bossYaw);
    const yawRate = J.sub === 'intro' ? 2.8 : (J.sub === 'win' ? 0.8 : 2.1);
    J.bossYaw += dy * Math.min(1, dt * yawRate);
    dy = wrapA(want - J.bossYaw);

    // ---- base idle: breathing, weight shift, sway, tail wag ----
    const breathe = Math.sin(t * 1.9), breathe2 = Math.sin(t * 2.45 + 0.7);
    let bodyY = breathe * 0.09 + 0.03;
    let bodyPitch = Math.sin(t * 1.3) * 0.018;
    let bodyRoll = Math.sin(t * 1.05) * 0.026;
    let bodyYaw = Math.sin(t * 0.66) * 0.018;
    let bodyZ = 0, scaleY = 1 + breathe * 0.018, scaleXZ = 1 - breathe * 0.008;
    let legLiftL = Math.sin(t * 1.9 + 0.2) * 0.04, legLiftR = Math.sin(t * 1.9 + 1.3) * 0.04;
    let legFold = 0, legSplay = 0;
    let tailWagAmp = 0.26, tailWagRate = J.sub === 'fight' ? 5.2 : 3.4, tailLift = -0.12 + Math.sin(t * 1.5) * 0.04;
    let earAmp = 0.04 + 0.02 * breathe2;
    let eyeScale = 0.34 * (0.9 + 0.14 * Math.sin(t * 5.2));
    let eyeCol = 0xff3a20, eyeOp = 0.95, mouthGlow = 0;

    // head tracking target toward the player
    const phd = Math.hypot(dx, dz) || 1;
    let headYawT = clamp(dy, -0.68, 0.68) + Math.sin(t * 0.55) * 0.05;
    let headPitchT = clamp(Math.atan2((player.y + 1.2) - 9.2, phd) * 0.75, -0.55, 0.22) + breathe2 * 0.025;
    let headRollT = Math.sin(t * 0.8) * 0.045;
    let jawT = 0.05 + 0.035 * (0.5 + 0.5 * breathe2);

    // ---- intro pose: starts crouched low, rises into the title roar ----
    if (J.sub === 'intro') {
      const low = 1 - smooth(J.cutT / 1.5);
      bodyY -= 0.55 * low; bodyPitch -= 0.10 * low; headPitchT -= 0.12 * low;
      jawT = Math.max(jawT, 0.12 + 0.15 * low);
      eyeScale *= 1 + 0.25 * low;
    }

    // ---- laser telegraphed aim: head swivels to lock onto the marked spot ----
    if (teleK > 0.01 || fireK > 0.01) {
      const tdx = J.atk.ltx - J.bx, tdz = J.atk.ltz - J.bz;
      const ty = clamp(wrapA(Math.atan2(-tdx, -tdz) - J.bossYaw), -0.55, 0.55);
      const aimK = Math.min(1, teleK + fireK);
      headYawT = headYawT * (1 - 0.82 * aimK) + ty * 0.82 * aimK;
      headPitchT = headPitchT * (1 - 0.8 * aimK) + (-0.42) * 0.8 * aimK;
      headRollT *= (1 - 0.6 * aimK);
    }

    // ---- stage-specific character modifiers ----
    if (J.sub === 'intro' && J.cutT > 0.2 && J.cutT < 1.5) {
      // head raises slowly from the low stare
      headPitchT += 0.25 * smooth((J.cutT - 0.4) / 1.1);
    }
    if (J.sub === 'lose' || J.sub === 'laserdeath') {
      if (J.deathSrc === 'laser') {
        // panting, head tilted down at the ash pile
        const wk2 = AN.winK * 0.45;
        headPitchT = headPitchT * (1 - 0.7 * wk2) + (-0.34 + Math.sin(t * 8.5) * 0.05) * 0.7 * wk2;
        headRollT += 0.16 * wk2;
        jawT = Math.max(jawT, (0.32 + 0.16 * Math.abs(Math.sin(t * 4.2))) * wk2);
        tailWagAmp *= Math.max(0.15, 1 - wk2); tailWagRate = 2.6;
      } else {
        const wk = AN.winK;
        bodyY += Math.abs(Math.sin(t * 6.2)) * 0.34 * wk;
        bodyPitch += 0.16 * wk;
        bodyRoll += Math.sin(t * 3.1) * 0.04 * wk;
        headPitchT = headPitchT * (1 - 0.65 * wk) + (0.36 + Math.sin(t * 12) * 0.12) * 0.65 * wk;
        headRollT += Math.sin(t * 8.5) * 0.08 * wk;
        jawT = Math.max(jawT, (0.5 + 0.35 * Math.abs(Math.sin(t * 9.5))) * wk);
        legLiftL += (0.20 + 0.20 * Math.sin(t * 6.2)) * wk;
        legLiftR += (0.20 + 0.20 * Math.sin(t * 6.2 + Math.PI)) * wk;
        tailWagAmp = 0.26 + 0.55 * wk; tailWagRate = 5.2 + 9.0 * wk; tailLift -= 0.25 * wk;
        eyeScale *= 1 + 0.3 * wk;
        mouthGlow = Math.max(mouthGlow, 0.3 * wk);
      }
    }
    if (J.sub === 'win') {
      // defeated: collapse sideways
      const dk = AN.lossK;
      bodyY -= 2.3 * dk; bodyPitch -= 0.30 * dk; bodyRoll += 0.55 * dk;
      headPitchT -= 0.55 * dk; headRollT += 0.30 * dk;
      jawT = Math.max(jawT, 0.38 * dk);
      legFold = 0.75 * dk; legSplay = 0.4 * dk;
      tailLift += 0.55 * dk; tailWagAmp *= Math.max(0.05, 1 - dk);
      eyeScale *= Math.max(0.35, 1 - 0.5 * dk); eyeOp *= Math.max(0.15, 1 - 0.7 * dk);
    }

    // ---- roar / phase-change transform ----
    if (rr > 0.001) {
      bodyPitch += 0.30 * rr; bodyY += 0.32 * rr; bodyZ += 0.12 * rr;
      bodyRoll += Math.sin(t * 31) * 0.018 * rr;
      scaleY += 0.035 * rr; scaleXZ += 0.022 * rr;
      headPitchT += 0.62 * rr; headYawT *= (1 - 0.7 * rr); headRollT += Math.sin(t * 24) * 0.05 * rr;
      jawT = Math.max(jawT, rr * 1.05);
      legLiftL += 0.32 * rr; legLiftR += 0.32 * rr;
      tailWagAmp += 0.22 * rr; tailWagRate = Math.max(tailWagRate, 9.5); tailLift -= 0.26 * rr;
      earAmp += 0.08 * rr;
      eyeScale *= 1 + 0.62 * rr; eyeCol = 0xff1508; eyeOp = 1;
      mouthGlow = Math.max(mouthGlow, rr * 0.9);
    }
    // ---- nuke wind-up (rear paw raised, body coiled back) ----
    if (windK > 0.001) {
      bodyPitch -= 0.16 * windK; bodyY -= 0.28 * windK; bodyZ += 0.34 * windK;
      bodyRoll += Math.sin(t * 18) * 0.018 * windK;
      headPitchT -= 0.10 * windK;
      jawT = Math.max(jawT, 0.26 * windK);
      legLiftL += 0.92 * windK; legLiftR += 0.22 * windK;
      tailLift -= 0.34 * windK; tailWagAmp += 0.16 * windK; tailWagRate = Math.max(tailWagRate, 11);
      eyeScale *= 1 + 0.32 * windK; eyeCol = 0xff5a20;
    }
    // ---- nuke launch: front-paw slam / bite snap ----
    if (slamK > 0.001) {
      bodyY -= 0.44 * slamK; bodyPitch -= 0.20 * slamK; bodyZ -= 0.32 * slamK;
      scaleY -= 0.038 * slamK; scaleXZ += 0.026 * slamK;
      headPitchT -= 0.24 * slamK; jawT = Math.max(jawT, 0.48 * slamK);
      legLiftL += 0.10 * slamK; legLiftR += 0.10 * slamK;
      tailWagAmp += 0.22 * slamK; tailWagRate = Math.max(tailWagRate, 12);
    }
    if (lungeK > 0.001) {
      const lk = lungeK;
      bodyZ -= 1.65 * lk; bodyPitch -= 0.16 * lk; bodyY -= 0.08 * lk;
      headPitchT -= 0.28 * lk; jawT = Math.max(jawT, Math.sqrt(lk) * 1.0);
      legLiftL += 0.50 * lk; legLiftR += 0.50 * lk;
      tailWagAmp += 0.20 * lk; tailLift -= 0.18 * lk;
      eyeScale *= 1 + 0.25 * lk;
    }
    // ---- hit flinch / recoil ----
    if (flinchK > 0.001) {
      bodyZ += 0.55 * flinchK; bodyPitch += 0.09 * flinchK; bodyY += 0.08 * flinchK;
      bodyRoll += Math.sin(t * 44) * 0.032 * flinchK;
      headPitchT += 0.38 * flinchK; headRollT += 0.22 * flinchK; headYawT += Math.sin(t * 51) * 0.06 * flinchK;
      jawT = Math.max(jawT, 0.42 * flinchK);
      tailLift -= 0.14 * flinchK;
      eyeScale *= 1 + 0.35 * flinchK; eyeCol = 0xffffff; eyeOp = 1;
    }
    // ---- white beam charge ----
    if (teleK > 0.001) {
      bodyY -= 0.15 * teleK; bodyPitch -= 0.10 * teleK; bodyZ += 0.22 * teleK;
      bodyRoll += Math.sin(t * 35) * 0.022 * teleK;
      jawT = Math.max(jawT, (0.28 + 0.58 * clamp(J.atk.laserT / 1.05, 0, 1)) * teleK);
      legLiftL += 0.24 * teleK; legLiftR += 0.18 * teleK;
      tailLift -= 0.20 * teleK; tailWagRate = Math.max(tailWagRate, 8);
      earAmp += 0.06 * teleK;
      eyeScale *= 1 + 0.5 * teleK; eyeCol = 0xffd2a0; eyeOp = 1;
      mouthGlow = Math.max(mouthGlow, 0.4 * teleK);
    }
    // ---- white beam firing ----
    if (fireK > 0.001) {
      bodyZ -= 0.55 * fireK; bodyPitch -= 0.05 * fireK; bodyY -= 0.07 * fireK;
      bodyRoll += Math.sin(t * 52) * 0.032 * fireK;
      jawT = Math.max(jawT, 1.05 * fireK);
      scaleY += 0.02 * fireK;
      legLiftL += 0.18 * fireK; legLiftR += 0.18 * fireK;
      tailLift -= 0.25 * fireK; tailWagAmp += 0.15 * fireK; tailWagRate = Math.max(tailWagRate, 13);
      earAmp += 0.09 * fireK;
      eyeScale *= 1 + 0.9 * fireK; eyeCol = 0xffffff; eyeOp = 1;
      mouthGlow = Math.max(mouthGlow, fireK);
    }

    // ---- smooth head / jaw ----
    const hk = 1 - Math.exp(-dt * 8.5);
    AN.headYaw += (headYawT - AN.headYaw) * hk;
    AN.headPitch += (headPitchT - AN.headPitch) * (1 - Math.exp(-dt * (7.5 + teleK * 5 + fireK * 4)));
    AN.headRoll += (headRollT - AN.headRoll) * hk;
    AN.jaw += (clamp(jawT, 0, 1.1) - AN.jaw) * (1 - Math.exp(-dt * (9 + fireK * 10 + flinchK * 6)));

    // ---- apply boss transforms ----
    if (J.bossG) {
      J.bossG.position.set(J.bx - X, 0, J.bz - Z);
      J.bossG.rotation.set(0, J.bossYaw, 0);
    }
    if (J.rigRoot) {
      J.rigRoot.position.set(0, bodyY, bodyZ);
      J.rigRoot.rotation.set(bodyPitch, bodyYaw, bodyRoll);
      J.rigRoot.scale.set(scaleXZ, scaleY, scaleXZ);
    }
    if (J.bossShadow) {
      const fx = -Math.sin(J.bossYaw), fz = -Math.cos(J.bossYaw);
      J.bossShadow.position.set(J.bx - X - fx * bodyZ, 0.05, J.bz - Z - fz * bodyZ);
      const ss = 1 + clamp(0.3 - bodyY * 0.10, -0.15, 0.3);
      J.bossShadow.scale.set(16 * ss, 22 * ss, 1);
    }

    // ---- apply rig node animation ----
    const BP = J.bossParts;
    if (BP) {
      const hy = AN.headYaw, hp = AN.headPitch, hr = AN.headRoll;
      applyPartRot(BP.head, hr, hy, hp + Math.sin(t * 1.9 + 0.4) * 0.025);
      applyPartRot(BP.headFeathers, Math.sin(t * 2.3) * earAmp + hr * 0.15, 0, Math.sin(t * 1.7 + 0.5) * earAmp - hp * 0.08 - rr * 0.08);
      const wag = Math.sin(t * tailWagRate) * tailWagAmp + Math.sin(t * 0.9) * 0.04;
      applyPartRot(BP.tail, Math.sin(t * 1.8) * 0.03, wag, tailLift + Math.sin(t * 2.4) * 0.03);
      applyPartRot(BP.tailFeathers, 0, Math.sin(t * tailWagRate - 0.6) * tailWagAmp * 0.25, Math.sin(t * 2.0 + 0.8) * 0.04 + tailLift * 0.15);
      applyPartRot(BP.fl, legSplay + Math.sin(t * 1.2) * 0.02, 0, legLiftL + Math.sin(t * 1.9 + 0.2) * 0.03 - legFold);
      applyPartRot(BP.fr, -legSplay + Math.sin(t * 1.2 + 1.1) * 0.02, 0, legLiftR + Math.sin(t * 1.9 + 1.3) * 0.03 - legFold);
      applyPartRot(BP.bl, -legSplay, 0, -legLiftL * 0.4 + Math.sin(t * 1.9 + 2.2) * 0.03 + legFold);
      applyPartRot(BP.br, legSplay, 0, -legLiftR * 0.4 + Math.sin(t * 1.9 + 3.1) * 0.03 + legFold);
      applyPartRot(BP.bodyFeathers, Math.sin(t * 2.0) * 0.015 + rr * 0.02, 0, Math.sin(t * 1.4 + 0.3) * 0.02);
      applyPartRot(BP.headDetails, 0, 0, 0);
    }
    if (J.jaw) J.jaw.rotation.z = -AN.jaw * 0.62;
    if (J.jawMesh) J.jawMesh.scale.y = 1 + AN.jaw * 1.6;

    // ---- eyes ----
    if (AN.eyeCol !== eyeCol) {
      AN.eyeCol = eyeCol;
      if (J.eyeGlowMats) for (let i = 0; i < J.eyeGlowMats.length; i++) J.eyeGlowMats[i].color.setHex(eyeCol);
    }
    if (J.eyeOrbs) {
      const ep = eyeScale * (1 + 0.25 * AN.eyeFlash), pe = 0.84 + 0.16 * Math.sin(t * 7.3);
      for (let i = 0; i < J.eyeOrbs.length; i++) J.eyeOrbs[i].scale.set(ep, ep, 1);
      if (J.eyeGlowMats) for (let i = 0; i < J.eyeGlowMats.length; i++) J.eyeGlowMats[i].opacity = clamp(eyeOp * pe, 0, 1);
    }

    // ---- mouth position / glow (laser phases manage their own orb + light in updateLaser) ----
    mouthWorld();
    if (J.mouthL) {
      J.mouthL.position.set(J.mx - X, J.my, J.mz - Z);
      if (!J.atk.laserOn) {
        J.mouthL.color.setHex(0xff6a4a);
        J.mouthL.intensity = mouthGlow * 5.5;
      }
    }
    if (J.mouthOrb) {
      J.mouthOrb.position.set(J.mx - X, J.my, J.mz - Z);
      if (!J.atk.laserOn) {
        J.mouthOrb.material.color.setHex(0xffd8b0);
        J.mouthOrb.material.opacity = mouthGlow * 0.5;
        const os = 2.0 + 3.5 * mouthGlow;
        J.mouthOrb.scale.set(os, os, 1);
      }
    }
  }

  function spawnNuke() {
    // pick a free projectile, alternate bones and doghouses
    let slot = null, alt = null;
    for (let i = 0; i < J.proj.length; i++) { const p = J.proj[i]; if (p.on) continue; if (!alt) alt = p; if ((J.t * 7 | 0) % 2 === 0 ? p.kind === 'bone' : p.kind === 'house') { slot = p; break; } }
    slot = slot || alt; if (!slot) return;
    // target: player position + a bit of lead + small spread, clamped to arena
    const lead = 0.42;
    const tx = clamp(player.x + (player.vx || 0) * lead + rnd(-1.5, 1.5), X - 19, X + 19);
    const tz = clamp(player.z + (player.vz || 0) * lead + rnd(-1.5, 1.5), Z - 19, Z + 19);
    slot.warn = null;
    if (J.warnRings) { for (let i = 0; i < J.warnRings.length; i++) { const w = J.warnRings[i]; if (!w.on) { slot.warn = w; w.on = true; w.k = 0.06; w.x = tx; w.z = tz; w.r0 = 1; w.r1 = (slot.kind === 'house' ? 7.4 : 6.8); w.m.position.set(tx - X, 0.07, tz - Z); w.m.scale.set(1, 1, 1); w.m.visible = true; break; } } }
    slot.on = true; slot.t = 0; slot.dur = rnd(0.95, 1.15);
    slot.sx = J.mx; slot.sy = J.my; slot.sz = J.mz; slot.ex = tx; slot.ez = tz; slot.h = rnd(5, 8);
    slot.sp = rnd(2.5, 5.5);
    slot.m.visible = true; slot.m.scale.setScalar(slot.kind === 'house' ? 1.3 : 1.25);
    slot.m.position.set(slot.sx - X, slot.sy, slot.sz - Z);
  }
  function updateWarnRings(dt) {
    const W = J.warnRings; if (!W) return;
    for (let i = 0; i < W.length; i++) {
      const w = W[i]; if (w.on) {
        w.k += dt * 4.5;
        if (w.k > 1) { w.on = false; w.m.visible = false; continue; }
        const r = w.r0 + (w.r1 - w.r0) * w.k;
        w.m.position.set(w.x - X, 0.07, w.z - Z); w.m.scale.set(r, r, 1);
        w.mat.opacity = 0.35 + 0.55 * Math.abs(Math.sin(J.t * 18));
      }
      for (let j = 0; j < J.proj.length; j++) {
        const p = J.proj[j]; if (!p.on || p.warn !== w) continue;
        w.on = true; w.x = p.ex; w.z = p.ez; w.r1 = (p.kind === 'house' ? 7.4 : 6.8); w.k = Math.min(0.92, Math.max(0.06, p.t / p.dur));
        w.r0 = w.r1 * 0.25; w.m.visible = true;
      }
    }
  }
  function updateProjectiles(dt) {
    for (let i = 0; i < J.proj.length; i++) {
      const p = J.proj[i]; if (!p.on) continue;
      p.t += dt;
      const k = Math.min(1, p.t / p.dur);
      const x = p.sx + (p.ex - p.sx) * k, z = p.sz + (p.ez - p.sz) * k;
      const y = (1 - k) * p.sy + Math.sin(k * Math.PI) * p.h;
      p.m.position.set(x - X, Math.max(0.2, y), z - Z);
      p.m.rotation.x += p.sp * dt; p.m.rotation.y += p.sp * 0.7 * dt; p.m.rotation.z += p.sp * 0.4 * dt;
      // fire trail behind the flying bone/doghouse
      if (Math.random() < dt * 22) jGlow(x + rnd(-0.6, 0.6), Math.max(0.4, y), z + rnd(-0.6, 0.6), p.kind === 'house' ? 0xff8a3a : 0xffe2a0, 0.9, 3.2, 0.28, 0.75);
      if (k >= 1) {
        p.on = false; p.m.visible = false; p.warn = null;
        nukeBlast(p.ex, p.ez, p.kind === 'house' ? 1.15 : 1.0);
      }
    }
  }
  function nukeBlast(wx, wz, sz) {
    const gy = 0.2;
    // huge nuke visuals
    jGlow(wx, 2.2 * sz, wz, 0xffffff, 1.2 * sz, 26 * sz, 0.45, 1);
    jGlow(wx, 3.2 * sz, wz, 0xffe2a0, 2.4 * sz, 34 * sz, 0.65, 0.9);
    jGlow(wx, 4.5 * sz, wz, 0xff8a3a, 2.0 * sz, 26 * sz, 0.8, 0.8);
    jGlow(wx, 6.5 * sz, wz, 0x8a8a8a, 3.0 * sz, 22 * sz, 1.4, 0.45);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.283;
      jGlow(wx + Math.cos(a) * 2.2 * sz, 1.4, wz + Math.sin(a) * 2.2 * sz, i % 2 ? 0xffd27a : 0xff7a3a, 1.0 * sz, 12 * sz, 0.5, 0.85);
    }
    // expanding shock rings
    for (let r = 0; r < 3; r++) spawnRing(wx, wz, 1.2, 15 * sz, 0.55 + r * 0.12, r === 0 ? 0xffffff : (r === 1 ? 0xffd27a : 0xff8a3a), 0.9);
    // debris chunks fly up and out
    if (J.debris) {
      let n = 10 + (sz > 1 ? 4 : 0);
      for (let i = 0; i < J.debris.length && n > 0; i++) {
        const d = J.debris[i]; if (d.on) continue; n--;
        d.on = true; d.t = 0; d.dur = rnd(1.2, 2.1);
        const a = rnd(0, 6.283), sp = rnd(3, 10) * sz, up = rnd(6, 13);
        d.x = wx + Math.cos(a) * rnd(0.5, 2.2); d.y = 0.6; d.z = wz + Math.sin(a) * rnd(0.5, 2.2);
        d.vx = Math.cos(a) * sp; d.vy = up; d.vz = Math.sin(a) * sp; d.sp = rnd(4, 12); d.rx = rnd(0, 6.28); d.ry = rnd(0, 6.28);
        d.m.visible = true; d.m.scale.setScalar(rnd(0.7, 1.5) * sz); d.m.position.set(d.x - X, d.y, d.z - Z);
      }
    }
    J.shake = Math.max(J.shake, 2.2 * sz); J.flashT = Math.max(J.flashT, 1.2);
    jzFlash(260 * sz, 'radial-gradient(ellipse at 50% 50%,rgba(255,250,235,0.85) 0%,rgba(255,200,110,0.4) 40%,rgba(0,0,0,0) 78%)');
    jzSfx('explosion', 0.75);
    // player damage (falloff) + knockback
    if (J.sub === 'fight' && FIGHT && !FIGHT.dead && !FIGHT.downed) {
      const d = Math.hypot(player.x - wx, player.z - wz);
      if (d <= NUKE_R2) {
        const dmg = d <= NUKE_R1 ? NUKE_D1 : NUKE_D2;
        const ax = (player.x - wx) / (d || 1), az = (player.z - wz) / (d || 1);
        player.vx += ax * (d <= NUKE_R1 ? 6.5 : 3.2); player.vz += az * (d <= NUKE_R1 ? 6.5 : 3.2);
        damagePlayer(dmg, wx, wz, d <= NUKE_R1);
      }
    }
  }
  function updateDebris(dt) {
    const D = J.debris; if (!D) return;
    for (let i = 0; i < D.length; i++) {
      const d = D[i]; if (!d.on) continue;
      d.t += dt; const k = d.t / d.dur;
      if (k >= 1) { d.on = false; d.m.visible = false; continue; }
      d.vy -= 24 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0.15) { d.y = 0.15; d.vy = Math.abs(d.vy) * 0.35; d.vx *= 0.6; d.vz *= 0.6; }
      d.rx += d.sp * dt; d.ry += d.sp * 0.7 * dt;
      d.m.position.set(d.x - X, d.y, d.z - Z);
      d.m.rotation.set(d.rx, d.ry, d.rx * 0.5);
      if (k > 0.8) d.m.scale.setScalar(Math.max(0.05, d.m.scale.x * (1 - dt * 6)));
    }
  }
  function stageAmbient(dt) {
    // grass tufts sway in the wind
    const T = J.tufts;
    if (T) for (let i = 0; i < T.length; i++) { const t = T[i]; t.g.rotation.z = Math.sin(totalT * 1.7 + t.ph) * t.a; t.g.rotation.x = Math.sin(totalT * 1.1 + t.ph * 1.7) * t.a * 0.4; }
    // clouds drift slowly across the sky and wrap around
    const C = J.clouds;
    if (C) for (let i = 0; i < C.length; i++) { const c = C[i]; c.position.x += (c.userData.v || 0.5) * dt; if (c.position.x > 90) c.position.x = -90; }
    // fireflies wander and pulse
    const F = J.flies;
    if (F) for (let i = 0; i < F.length; i++) {
      const f = F[i]; f.ph += dt * f.spd;
      const fx = f.x + Math.sin(f.ph * 0.9) * 2.2 + Math.sin(f.ph * 0.37 + i) * 1.4;
      const fy = f.y + Math.sin(f.ph * 1.3 + i) * 0.6;
      const fz = f.z + Math.cos(f.ph * 0.8) * 2.0;
      f.sp.position.set(fx, Math.max(0.25, fy), fz);
      f.m.opacity = (0.35 + 0.55 * (0.5 + 0.5 * Math.sin(f.ph * 3.1 + i))) * (0.6 + 0.4 * f.base);
    }
  }
  function spawnRing(wx, wz, r0, r1, dur, col, op) {
    for (let i = 0; i < J.rings.length; i++) {
      const R = J.rings[i]; if (R.on) continue;
      R.on = true; R.t = 0; R.dur = dur; R.x = wx; R.z = wz; R.r0 = r0; R.r1 = r1;
      R.mat.color.setHex(col); R.mat.opacity = op; R.m.visible = true;
      R.m.position.set(wx - X, 0.06, wz - Z);
      return;
    }
  }
  function updateRings(dt) {
    for (let i = 0; i < J.rings.length; i++) {
      const R = J.rings[i]; if (!R.on) continue;
      R.t += dt; const k = Math.min(1, R.t / R.dur);
      const rad = R.r0 + (R.r1 - R.r0) * k;
      R.m.scale.set(rad, rad, 1); R.mat.opacity = 0.9 * (1 - k);
      if (k >= 1) { R.on = false; R.m.visible = false; }
    }
  }
  function damagePlayer(dmg, sx, sz, big) {
    if (!J.active || J.sub !== 'fight' || !FIGHT || FIGHT.dead || FIGHT.downed) return;
    FIGHT.hp = Math.max(0, FIGHT.hp - dmg); FIGHT.hitFlash = 1; FIGHT.hitCount = (FIGHT.hitCount || 0) + 1;
    try { camShake = Math.max(camShake, big ? 1.4 : 0.8); } catch (e) { }
    try { if (typeof vmPlay === 'function') vmPlay('flinch', 0.34, 1); } catch (e) { }
    jzSfx('hurt');
    try { if (typeof spawnHitFx === 'function') spawnHitFx({ x: player.x, y: player.y + 1.3, z: player.z }, { x: player.x - sx, z: player.z - sz }, { heavy: !!big, blocked: false, weapon: 'boss' }); } catch (e) { }
    const sf = document.getElementById('selfbar'); if (sf) { const pc = Math.max(0, Math.min(100, FIGHT.hp / (typeof maxHpVal === 'function' ? maxHpVal() : 300) * 100)); sf.style.width = pc + '%'; }
    if (FIGHT.hp <= 0) startLose('nuke');
  }

  /* ---- white beam ---- */
  function hideBeams() {
    if (!J.beams) return;
    const B = J.beams;
    for (const k of ['core', 'glow', 'outer', 'guide']) { B[k].mesh.visible = false; B[k].mat.opacity = 0; }
  }
  const _beamDir = new THREE.Vector3(), _beamUp = new THREE.Vector3(0, 1, 0), _beamQ = new THREE.Quaternion();
  function placeBeam(o, len, rad, ox, oy, oz) {
    const dir = _beamDir;
    o.mesh.position.set(ox + dir.x * len * 0.5 - X, oy + dir.y * len * 0.5, oz + dir.z * len * 0.5 - Z);
    o.mesh.quaternion.copy(_beamQ); o.mesh.scale.set(rad, len, rad);
  }
  function startLaser() {
    J.atk.laserOn = true; J.atk.laserPh = 'tele'; J.atk.laserT = 0; J.atk.hit = false; J.atk.fireCue = false;
    J.atk.ltx = clamp(player.x, X - 20, X + 20); J.atk.ltz = clamp(player.z, Z - 20, Z + 20);
    mouthWorld();
    const dx = J.atk.ltx - J.mx, dz = J.atk.ltz - J.mz, d = Math.hypot(dx, dz) || 1;
    J.atk.ldx = dx / d; J.atk.ldz = dz / d;
    J.atk.laserCd = rnd(7.4, 9.0);
    jzToast('WHITE BEAM CHARGING — MOVE SIDEWAYS!', true);
    jzSfx('alarm', 0.9); jzSfx('warn', 0.7); jzSfx('laser', 0.65);
  }
  function updateLaser(dt) {
    const A = J.atk, B = J.beams; if (!B) return;
    if (!A.laserOn) { hideBeams(); return; }
    A.laserT += dt; mouthWorld();
    const ox = J.mx, oy = J.my, oz = J.mz;
    const dir = _beamDir.set(A.ldx, -0.10, A.ldz).normalize();
    _beamQ.setFromUnitVectors(_beamUp, dir);
    if (A.laserPh === 'tele') {
      const TELE = 1.05, k = Math.min(1, A.laserT / TELE);
      // thin red-white guide line to the locked target + growing mouth orb
      B.guide.mesh.visible = true; B.guide.mat.opacity = 0.55 + 0.35 * Math.abs(Math.sin(A.laserT * 16));
      placeBeam(B.guide, 60, 0.05 + 0.08 * k, ox, oy, oz);
      for (const kk of ['core', 'glow', 'outer']) { B[kk].mesh.visible = false; B[kk].mat.opacity = 0; }
      if (J.mouthOrb) { J.mouthOrb.position.set(ox - X, oy, oz - Z); J.mouthOrb.material.opacity = 0.5 + 0.5 * k; J.mouthOrb.scale.setScalar(2 + 7 * k); }
      if (J.mouthL) { J.mouthL.color.setHex(0xffffff); J.mouthL.intensity = 2 + 14 * k; }
      spawnRing(A.ltx, A.ltz, 0.6, 2.4, TELE, 0xff5a3a, 0.7);
      if (A.laserT >= TELE) {
        // lock the final direction at the moment of firing (beam is avoidable: it does not track)
        const dx = A.ltx - ox, dz = A.ltz - oz, d = Math.hypot(dx, dz) || 1;
        A.ldx = dx / d; A.ldz = dz / d;
        A.laserPh = 'fire'; A.laserT = 0; A.hit = false;
        J.shake = Math.max(J.shake, 1.6); JzBeamSound();
        jGlow(ox, oy, oz, 0xffffff, 2, 16, 0.4, 1);
      }
    } else if (A.laserPh === 'fire') {
      const FIRE = 1.45, k = Math.min(1, A.laserT / FIRE);
      const on = k < 0.86 ? 1 : Math.max(0, (1 - k) / 0.14);
      const flick = 0.86 + 0.14 * Math.abs(Math.sin(A.laserT * 47));
      B.core.mesh.visible = true; B.glow.mesh.visible = true; B.outer.mesh.visible = true; B.guide.mesh.visible = false;
      B.core.mat.opacity = 0.95 * on * flick; B.glow.mat.opacity = 0.5 * on * flick; B.outer.mat.opacity = 0.2 * on * flick;
      placeBeam(B.core, 70, 1.15 * (0.75 + 0.25 * on) * flick, ox, oy, oz);
      placeBeam(B.glow, 70, 2.7 * (0.75 + 0.25 * on) * flick, ox, oy, oz);
      placeBeam(B.outer, 72, 4.3 * (0.75 + 0.25 * on), ox, oy, oz);
      if (J.mouthOrb) { J.mouthOrb.position.set(ox - X, oy, oz - Z); J.mouthOrb.material.opacity = 0.9 * on; J.mouthOrb.scale.setScalar(7 + 5 * Math.abs(Math.sin(A.laserT * 33))); }
      if (J.mouthL) { J.mouthL.color.setHex(0xffffff); J.mouthL.intensity = 12 * on; }
      J.shake = Math.max(J.shake, 1.0 + 0.5 * Math.sin(A.laserT * 31));
      J.flashT = Math.max(J.flashT, 0.5 * on);
      if (Math.random() < dt * 30) { const px = ox + A.ldx * rnd(4, 50), pz = oz + A.ldz * rnd(4, 50); jGlow(px, rnd(1, 8), pz, 0xffffff, 0.6, 2.4, 0.3, 0.8); }
      // death test: player inside the huge beam (perpendicular distance to the locked line)
      if (!A.hit && on > 0.4 && J.sub === 'fight') {
        const rx = player.x - ox, rz = player.z - oz;
        const proj = rx * A.ldx + rz * A.ldz;
        const perp = Math.abs(rx * A.ldz - rz * A.ldx);
        if (proj > 0 && proj < 68 && perp < 2.35) {
          A.hit = true;
          startLose('laser');
        }
      }
      if (A.laserT >= FIRE) {
        A.laserOn = false; A.laserPh = ''; hideBeams();
        if (J.mouthOrb) J.mouthOrb.material.opacity = 0;
        if (J.mouthL) J.mouthL.intensity = 0;
      }
    }
  }
  function JzBeamSound() { jzSfx('explosion', 0.7); jzSfx('laser_fire', 1.05); jzFlash(520, 'radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fffbe8 55%,#ffe2a0 100%)'); }
  // pad name helper to avoid accidental global lookups
  const Jz = { beamSound: JzBeamSound };
  function fireBeamSfx() { Jz.beamSound(); }

  function fightTick(dt) {
    J.t += dt;
    updateBossPose(dt);
    if (J.sub !== 'fight') return;
    // attack scheduler: heavy nuke spam + periodic huge white beam
    const A = J.atk;
    A.nukeCd -= dt;
    if (A.nukeCd <= 0.42 && A.nukeCd > 0 && !A.windCue && !A.laserOn) {
      A.windCue = true; jzSfx('nuke_charge', 0.8);
    }
    if (A.nukeCd <= 0) {
      A.nukeCd = J.t < 9 ? rnd(1.4, 1.65) : rnd(1.1, 1.3);
      A.windCue = false;
      const n = J.t < 8 ? 2 : 3;
      mouthWorld();
      for (let i = 0; i < n; i++) spawnNuke();
      J.anim.slamDur = 0.42; J.anim.slamT = 0.42;
      J.anim.lungeDur = 0.46; J.anim.lungeT = 0.46;
      J.shake = Math.max(J.shake, 0.65);
      jzSfx('nuke_launch', 0.85);
      jzSfx('swing_heavy', 0.5);
    }
    A.laserCd -= dt;
    if (A.laserCd <= 0 && !A.laserOn) startLaser();
    updateLaser(dt);
    updateProjectiles(dt);
    jzPhaseUp();
  }

  /* ================================================================================================
     LOSE / DEATH CUTSCENES (no respawn: back to the room + scared flag)
     ================================================================================================ */
  function startLose(src) {
    if (J.sub === 'laserdeath' || J.sub === 'lose') return;
    J.deathSrc = src || 'nuke';
    J.sub = src === 'laser' ? 'laserdeath' : 'lose';
    J.deathT = 0; J.cf = 0; J.deathAsh = 0; J.deathCamA = 0;
    J.scared = true; jzScaredBadge(true);
    jzMusicStop(0.9);
    try { window.__cutscene = window.__cutscene || { active: false }; window.__cutscene.active = true; } catch (e) { }
    try { if (FIGHT) { FIGHT.atk.on = false; FIGHT.buffer = null; } } catch (e) { }
    A_clearAttacks();
    jzHud(false); jzCine(true);
    if (src === 'laser') {
      jzCap('DISINTEGRATED BY THE HOLY BEAM', '#ffffff');
      jzFlash(1200, 'radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fffbe8 60%,#ffe8b0 100%)');
      jzSfx('explosion', 1.1); jzSfx('hurt', 1.0); jzSfx('disintegrate', 1.0);
      // spawn the black ash cloud where the player stood
      spawnAsh();
      try { if (typeof selfBody !== 'undefined' && selfBody) selfBody.visible = false; } catch (e) { }
    } else {
      jzCap('JAZZY WINS', '#ffd76a');
      J.shake = Math.max(J.shake, 2.0);
      jzFlash(500, 'radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fff0c0 45%,#ffb040 100%)');
      jzSfx('ko', 0.9); jzSfx('defeat', 0.75); jzSfx('roar', 0.9, 0.92);
      J.anim.roarDur = 1.3; J.anim.roarT = 1.3;
      J.anim.slamDur = 0.5; J.anim.slamT = 0.5;
    }
  }
  function A_clearAttacks() {
    J.atk.laserOn = false; J.atk.laserPh = ''; hideBeams();
    if (J.mouthOrb) J.mouthOrb.material.opacity = 0;
    if (J.mouthL) J.mouthL.intensity = 0;
    for (let i = 0; i < J.proj.length; i++) { J.proj[i].on = false; J.proj[i].m.visible = false; }
  }
  function spawnAsh() {
    const n = 54, cx = player.x, cy = player.y + 1.1, cz = player.z;
    for (let i = 0; i < J.ash.length && i < n; i++) {
      const a = J.ash[i]; if (!a) continue;
      a.on = true; a.t = 0; a.dur = rnd(1.3, 2.6);
      a.x = cx + rnd(-0.55, 0.55); a.y = cy + rnd(-0.9, 0.9); a.z = cz + rnd(-0.55, 0.55);
      a.vx = rnd(-0.9, 0.9); a.vy = rnd(0.5, 2.1); a.vz = rnd(-0.9, 0.9);
      a.s0 = rnd(0.12, 0.34); a.s1 = rnd(0.8, 1.9); a.op = rnd(0.65, 0.95);
      a.mat.opacity = 0; a.sp.visible = true; a.sp.scale.set(a.s0, a.s0, 1);
      a.sp.position.set(a.x - X, a.y, a.z - Z);
    }
  }
  function updateAsh(dt) {
    for (let i = 0; i < J.ash.length; i++) {
      const a = J.ash[i]; if (!a.on) continue;
      a.t += dt; const k = a.t / a.dur;
      if (k >= 1) { a.on = false; a.sp.visible = false; continue; }
      a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; a.vy += 0.35 * dt;
      const s = a.s0 + (a.s1 - a.s0) * k;
      a.sp.position.set(a.x - X, a.y, a.z - Z); a.sp.scale.set(s, s, 1);
      a.mat.opacity = a.op * Math.min(1, k * 4) * (1 - k * k) * (0.8 + 0.2 * Math.sin(a.t * 20 + i));
    }
  }

  /* ---- main-room respawn helpers: every Jazzy exit returns the player to the bedroom START spot ---- */
  function mainRoomStart() {
    try {
      if (typeof START !== 'undefined' && START && typeof START.x === 'number' && typeof START.z === 'number') {
        return {
          x: START.x, z: START.z,
          yaw: (typeof START.yaw === 'number' && isFinite(START.yaw)) ? START.yaw : -0.24,
          pitch: (typeof START.pitch === 'number' && isFinite(START.pitch)) ? START.pitch : -0.04
        };
      }
    } catch (e) { }
    return { x: -0.725, z: 0.575, yaw: -0.24, pitch: -0.04 };
  }
  function respawnInMainRoom() {
    const S = mainRoomStart();
    try {
      player.x = S.x; player.z = S.z; player.y = 0;
      player.vx = 0; player.vy = 0; player.vz = 0; player.onGround = true;
      player.yaw = S.yaw; player.pitch = S.pitch;
    } catch (e) { }
    try { if (typeof yVis !== 'undefined') yVis = 0; } catch (e) { }
    try { if (typeof seated !== 'undefined') seated = false; } catch (e) { }
    try { if (typeof sitBlend !== 'undefined') sitBlend = 0; } catch (e) { }
    try { if (typeof crouchAmt !== 'undefined') crouchAmt = 0; } catch (e) { }
    try { if (typeof camera !== 'undefined' && camera) camera.rotation.set(player.pitch, player.yaw, 0); } catch (e) { }
    try { if (typeof applyPose === 'function') applyPose(); } catch (e) { }
  }

  function deathTick(dt) {
    J.deathT += dt;
    lockPlayer();
    updateBossPose(dt);
    updateProjectiles(dt);
    updateLaser(dt);
    const t = J.deathT;
    if (J.deathSrc === 'laser') {
      // white light floods the field; the player turns to black ash and blows away
      const ob = smooth((t - 0.1) / 0.5) * (1 - smooth((t - 4.3) / 0.7));
      J.deathCamA += dt * 0.5;
      orbitCam(player.x, 2.0, player.z, 6.2, J.deathCamA, 2.2, 1.4, ob);
      if (J.mouthL) { J.mouthL.intensity = Math.max(0, 12 * (1 - t / 2.2)); }
      if (t >= 2.3 && J.cf < 2) {
        J.cf = 2; jzCap('JAZZY: "GOOD BOY LMAO"', '#ffd76a'); jzSfx('voice', 0.9);
      }
      if (t >= 4.1 && J.cf < 3) { J.cf = 3; jzFlash(600, '#ffffff'); jzSfx('banner', 0.5); }
      if (t >= 4.5 && J.cf < 4) { J.cf = 4; finishLose(); }
    } else {
      const ob = smooth((t - 0.1) / 0.5) * (1 - smooth((t - 2.4) / 0.5));
      orbitCam(X, 4.5, Z - 2, 16, 0.7 + t * 0.3, 4.2, 5.0, ob);
      if (t >= 0.9 && J.cf < 2) { J.cf = 2; jzCap('JAZZY: "GOOD BOY LMAO"', '#ffd76a'); jzSfx('voice', 0.9); }
      if (t >= 2.6 && J.cf < 3) { J.cf = 3; jzFlash(500, '#ffffff'); jzSfx('banner', 0.5); }
      if (t >= 3.0 && J.cf < 4) { J.cf = 4; finishLose(); }
    }
  }

  function finishEncounter(victory) {
    J.saved = null;
    J.active = false; J.state = 'idle'; J.sub = 'idle'; J.deathSrc = '';
    jzMusicStop(victory ? 0.8 : 0.6);
    remCols(); stageEnv(false);
    if (J.stageG) J.stageG.visible = false;
    for (let i = 0; i < J.proj.length; i++) { J.proj[i].on = false; J.proj[i].m.visible = false; }
    for (let i = 0; i < J.rings.length; i++) { J.rings[i].on = false; J.rings[i].m.visible = false; }
    for (let i = 0; i < J.proj.length; i++) J.proj[i].warn = null;
    if (J.warnRings) for (let i = 0; i < J.warnRings.length; i++) { J.warnRings[i].on = false; J.warnRings[i].m.visible = false; }
    if (J.debris) for (let i = 0; i < J.debris.length; i++) { J.debris[i].on = false; J.debris[i].m.visible = false; }
    for (let i = 0; i < FXS.length; i++) { const f = FXS[i]; f.on = false; f.sp.visible = false; f.mat.opacity = 0; }
    for (let i = 0; i < J.ash.length; i++) { J.ash[i].on = false; J.ash[i].sp.visible = false; }
    hideBeams();
    if (J.mouthOrb) J.mouthOrb.material.opacity = 0;
    if (J.mouthL) J.mouthL.intensity = 0;
    try { if (typeof selfBody !== 'undefined' && selfBody) selfBody.visible = true; } catch (e) { }
    try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { }
    try { if (FIGHT) { FIGHT.hp = typeof maxHpVal === 'function' ? maxHpVal() : 300; FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.hitFlash = 0; FIGHT.atk.on = false; FIGHT.buffer = null; } } catch (e) { }
    try { if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.invuln = 0; MOVE.blocking = false; } } catch (e) { }
    resetBossAnim();
    // ALWAYS return to the main-room starting spot (never the old pre-fight / death location)
    respawnInMainRoom();
    try { if (window.__cutscene) window.__cutscene.active = false; } catch (e) { }
    jzCine(false); jzHud(false);
    // Encounter completion: both winning (debug win path) and losing to Jazzy award the green JAZZY trophy.
    try { if (window.__meta && typeof window.__meta.unlock === 'function') window.__meta.unlock('jazzy'); } catch (e) { }
    if (victory) {
      jzScaredBadge(false);
      jzSfx('victory', 0.9);
      jzToast('JAZZY DEFEATED!', true);
    } else {
      jzScaredBadge(true);
      jzToast('YOU ARE SCARED OF JAZZY NOW', true);
    }
  }
  function finishLose() { finishEncounter(false); }
  function finishWin() { finishEncounter(true); }

  /* debug/victory cutscene (the boss is unbeatable in normal play) */
  function startWin() {
    if (!J.active || J.sub !== 'fight') return false;
    J.sub = 'win'; J.deathT = 0; J.cf = 0; J.deathSrc = 'win';
    jzMusicStop(0.6);
    try { window.__cutscene = window.__cutscene || { active: false }; window.__cutscene.active = true; } catch (e) { }
    try { if (FIGHT) { FIGHT.atk.on = false; FIGHT.buffer = null; } } catch (e) { }
    A_clearAttacks(); jzHud(false); jzCine(true);
    jzCap('JAZZY IS DEFEATED', '#ffd76a');
    jzSfx('roar', 0.7, 0.7); jzSfx('slam', 0.8);
    J.shake = Math.max(J.shake, 1.4);
    return true;
  }
  function winTick(dt) {
    J.deathT += dt; lockPlayer(); updateBossPose(dt);
    const t = J.deathT;
    if (t >= 0.9 && J.cf < 2) { J.cf = 2; jzSfx('banner', 0.6); }
    if (t >= 1.9 && J.cf < 3) { J.cf = 3; finishWin(); }
  }

  /* ================================================================================================
     FRAME HOOK
     ================================================================================================ */
  frameHooks.push(function jzFrame(dt) {
    if (!(dt > 0)) dt = 0.016; if (dt > 0.05) dt = 0.05;
    if (J.active) {
      // dialogue pacing: freeze intro/death/win clocks while a caption is up until click/tap
      let jdt = dt;
      try {
        if ((J.sub === 'intro' || J.sub === 'lose' || J.sub === 'laserdeath' || J.sub === 'win') && window.__dlg) {
          const el = document.getElementById('jz-cap');
          const tx = el ? el.textContent : '';
          if (tx && tx.trim()) {
            if (window.__dlg.hold('jz-' + J.sub + '-' + (J.cf || 0), window.__dlgMin(tx))) jdt = 0;
          } else window.__dlg.reset();
        }
      } catch (e) { }
      if (J.sub === 'intro') introTick(jdt);
      else if (J.sub === 'fight') fightTick(dt);
      else if (J.sub === 'lose' || J.sub === 'laserdeath') deathTick(jdt);
      else if (J.sub === 'win') winTick(jdt);
      // shared timers / fx
      if (J.flashT > 0) J.flashT = Math.max(0, J.flashT - dt * 3.5);
      if (J.shake > 0.004) {
        const a = J.shake;
        camera.position.x += (Math.random() - 0.5) * 0.1 * a;
        camera.position.y += (Math.random() - 0.5) * 0.08 * a;
        camera.rotateZ((Math.random() - 0.5) * 0.045 * a);
        J.shake *= Math.exp(-dt * 3.2);
      } else J.shake = 0;
      jfxTick(dt); updateRings(dt); updateAsh(dt); updateDebris(dt); updateWarnRings(dt); stageAmbient(dt);
      if (J.mouthOrb && J.mouthL) { J.mouthOrb.position.set(J.mx - X, J.my, J.mz - Z); }
      // HUD refresh
      if (J.sub === 'fight' && JD.fill) {
        JD.num.textContent = HP_MAX + ' / ' + HP_MAX;
        JD.phase.textContent = 'PHASE ' + J.phase + ' / ' + PHASES_SHOWN;
        JD.fill.style.width = '100%';
        JD.info.textContent = 'UNBEATABLE · 99999 HP';
      }
    } else {
      // keep fx timers going even after a hard return
      for (let i = 0; i < FXS.length; i++) { const f = FXS[i]; if (!f.on) continue; f.t += dt; if (f.t >= f.dur) { f.on = false; f.sp.visible = false; f.mat.opacity = 0; } }
    }
  });

  /* ================================================================================================
     WRAPPERS
     ================================================================================================ */
  if (typeof inWorld === 'function') {
    const _origInWorld = inWorld;
    inWorld = function (x, z, m) {
      if (J.active) {
        const lx = x - X, lz = z - Z;
        if (lx > -ARENA + m && lx < ARENA - m && lz > -ARENA + m && lz < ARENA - m) return true;
      }
      return _origInWorld(x, z, m);
    };
  }
  const _jzOrigDoHit = (typeof doHit === 'function') ? doHit : null;
  if (_jzOrigDoHit) {
    doHit = function (def) {
      const r = _jzOrigDoHit(def);
      if (J.active && J.sub === 'fight' && def) {
        // Jazzy is unbeatable: sparks only, no damage, no phase change
        const now = typeof totalT === 'number' ? totalT : 0;
        jGlow(J.mx, J.my, J.mz, 0xffe2a0, 0.6, 3.0, 0.32, 1);
        jGlow(J.mx + rnd(-2, 2), J.my + rnd(-2, 2), J.mz + rnd(-2, 2), 0xffffff, 0.4, 2.0, 0.25, 0.9);
        jzBossFlinch();
        if (now - J.atk.immuneT > 2.2) { J.atk.immuneT = now; jzToast('JAZZY CANNOT BE HURT — 10 PHASES REMAIN', true); }
        try { if (typeof FIGHT !== 'undefined' && FIGHT) FIGHT.hitMark = 0.2; } catch (e) { }
      }
      return r;
    };
  }

  /* ================================================================================================
     PUBLIC API / DEBUG
     ================================================================================================ */
  function state() {
    return {
      active: J.active, sub: J.sub, state: J.state, t: +J.t.toFixed(2), cutT: +J.deathT ? +J.deathT.toFixed(2) : +J.cutT.toFixed(2),
      scared: J.scared, hits: J.hitTimes.length, phase: J.phase, phases: PHASES_SHOWN, hp: J.hp,
      player: { x: +player.x.toFixed(1), z: +player.z.toFixed(1), hp: (typeof FIGHT !== 'undefined' && FIGHT) ? Math.round(FIGHT.hp) : 0 },
      boss: { x: J.bx, z: J.bz, yaw: +J.bossYaw.toFixed(2), mouthY: +J.my.toFixed(2) },
      atk: { laserOn: J.atk.laserOn, laserPh: J.atk.laserPh, laserCd: +J.atk.laserCd.toFixed(2), nukeCd: +J.atk.nukeCd.toFixed(2) },
      projectiles: (() => { let n = 0; for (let i = 0; i < J.proj.length; i++) if (J.proj[i].on) n++; return n; })(),
      ash: (() => { let n = 0; for (let i = 0; i < J.ash.length; i++) if (J.ash[i].on) n++; return n; })()
    };
  }
  W.__jazzyBoss = {
    noteHit: noteHit,
    cutActive: function () { return J.active && J.sub !== 'fight'; },
    start: startBoss,
    state: state,
    scared: function () { return J.scared; },
    // debug helpers
    hit: function (n) { for (let i = 0; i < (n || 1); i++) { const now = typeof totalT === 'number' ? totalT : 0; if (J.hitTimes.length && now - J.hitTimes[0] > 120) J.hitTimes = []; J.hitTimes.push(now); if (J.hitTimes.length >= 5) { J.hitTimes = []; return startBoss(); } } return J.hitTimes.length; },
    nuke: function () { if (J.active && J.sub === 'fight') { spawnNuke(); return true; } return false; },
    laser: function () { if (J.active && J.sub === 'fight') { startLaser(); return true; } return false; },
    kill: function (src) { if (J.active && J.sub === 'fight') { startLose(src || 'laser'); return true; } return false; },
    win: function () { return startWin(); },
    stop: function () { if (!J.active) return false; finishEncounter(false); return true; },
    abort: function () { if (!J.active) return false; finishEncounter(false); return true; },
    music: function () { return JZ_M.on; },
    clear: function () { J.hitTimes = []; J.scared = false; jzScaredBadge(false); return true; }
  };
})();
