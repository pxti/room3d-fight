/* ================= PART 40 - POST-SIM WORLD CORRUPTION + SATURATION =================
   After the SIM encounter is completed the world slowly becomes subtly "wrong":
   - whole game saturation is lowered 25% (post-process + UI tint class)
   - 4 escalation stages (post-SIM minutes + post-SIM trophies) add rare subtle anomalies:
     brief geometry micro-shifts, light flickers, screen glitches, quiet whispers, HUD stutters.
   Everything is deterministic/restoring and never blocks gameplay. Antivirus reset clears it. */
(() => {
  'use strict';
  const W = window;
  const SC = {
    stage: 0, t: 0, next: 8 + Math.random() * 8, active: false,
    props: [], pIdx: 0, shakeProp: null, shakeT: 0, shakeRestore: null,
    flick: null, flickT: 0, flickBase: 0, whisperAt: 5 + Math.random() * 7,
    tickAcc: 0, lastSim: false, cssOn: false
  };
  const TROPHY_SIDE = ['prophet', 'd4', 'jazzy', 'red'];

  function meta() { try { return (W.__casino && W.__casino.M && W.__casino.M.meta) || null; } catch (e) { return null; } }
  function isSimDone() { const m = meta(); return !!(m && m.simDone) && !(W.__antivirusMode && W.__antivirusMode()); }
  function ending() { const m = meta(); return (m && m.ending) || ''; }
  function isInWorld() {
    try {
      if (typeof playing !== 'undefined' && !playing) return false;
      if (W.__cutscene && W.__cutscene.active) return false;
      if (W.__bossStage && W.__bossStage.active) return false;
      if (W.__d4Stage && W.__d4Stage.active) return false;
      if (W.__jazzyBoss && W.__jazzyBoss.state && W.__jazzyBoss.state().active) return false;
      if (W.__peta && W.__peta.state && W.__peta.state().active) return false;
      if (W.__sim && W.__sim.S && W.__sim.S.phase && W.__sim.S.phase !== 'off') return false;
      if (W.__colosseum && typeof player !== 'undefined' && player && Math.hypot((player.x || 0), (player.z || 0) + 2000) < 90) return false;
      if (W.__theOne && typeof W.__theOne.active === 'function' && W.__theOne.active()) return false;
      if (W.__endgameBusy && W.__endgameBusy()) return false;
      const cs = W.__casino && W.__casino.CS;
      if (cs && (cs.inCasino || cs.inMine)) return false;
      return true;
    } catch (e) { return false; }
  }
  function computeStage() {
    const m = meta(); if (!m || !m.simDone || (W.__antivirusMode && W.__antivirusMode())) return 0;
    let count = 0; for (const k of TROPHY_SIDE) if (m.trophies && m.trophies[k]) count++;
    const mins = SC.t / 60;
    let s = 1;
    if (mins > 2 || count >= 1) s = 2;
    if (mins > 6 || count >= 2) s = 3;
    if (mins > 14 || count >= 4) s = 4;
    return s;
  }

  /* tiny post-SIM whisper (soft filtered noise + syllable gate) */
  let whisperBuf = null;
  function whisper(dur, vol) {
    try {
      const ctx = (typeof audioCtx === 'function') ? audioCtx() : null;
      if (!ctx || !(typeof AUDIO !== 'undefined' && AUDIO && AUDIO.ready)) return;
      const t0 = ctx.currentTime + 0.02, D = Math.max(0.2, dur || 1.1);
      if (!whisperBuf) {
        const len = Math.floor(ctx.sampleRate * 1.4), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
        let seed = 0x3b91cc, last = 0;
        for (let i = 0; i < len; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; const w = ((seed >>> 8) & 0xffffff) / 0x800000 - 1; last = last * 0.78 + w * 0.22; d[i] = last * 0.85 + w * 0.16; }
        whisperBuf = b;
      }
      const src = ctx.createBufferSource(); src.buffer = whisperBuf; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 5.2;
      const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.Q.value = 7.0;
      const g = ctx.createGain(), g2 = ctx.createGain();
      const master = ctx.createGain(); master.gain.value = 0.0001;
      master.connect((typeof AUDIO !== 'undefined' && AUDIO.master) || ctx.destination);
      master.gain.setValueAtTime(0.0001, t0); master.gain.exponentialRampToValueAtTime(0.5 * (vol == null ? 0.55 : vol), t0 + 0.05); master.gain.exponentialRampToValueAtTime(0.0001, t0 + D);
      src.connect(bp); bp.connect(g); g.connect(master); src.connect(bp2); bp2.connect(g2); g2.connect(master);
      const steps = Math.max(4, Math.round(D / 0.065));
      for (let i = 0; i < steps; i++) {
        const tt = t0 + i * (D / steps);
        g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.02 + 0.05 * Math.abs(Math.sin(i * 1.3 + 0.4)), tt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, tt + (D / steps) * 0.9);
        g2.gain.setValueAtTime(0.0001, tt); g2.gain.exponentialRampToValueAtTime(0.012 + 0.035 * Math.abs(Math.sin(i * 0.9 + 1.1)), tt + 0.018); g2.gain.exponentialRampToValueAtTime(0.0001, tt + (D / steps) * 0.85);
        bp.frequency.setValueAtTime(480 + 320 * Math.abs(Math.sin(i * 0.77 + 0.3)), tt);
        bp2.frequency.setValueAtTime(1350 + 700 * Math.abs(Math.sin(i * 1.19 + 0.7)), tt);
      }
      src.start(t0); src.stop(t0 + D + 0.12);
    } catch (e) { }
  }

  function collectProps() {
    try {
      const root = (typeof livingG !== 'undefined' && livingG) ? livingG : null;
      if (!root) return;
      const arr = [];
      for (const o of root.children) {
        if (!o || !o.isObject3D) continue;
        if (o === root) continue;
        if (o.isLight || o.isCamera) continue;
        if (o.userData && (o.userData.trophy || o.userData.noCorrupt)) continue;
        if (o.name && /^deskTrophy_|glad|trophy/i.test(o.name)) continue;
        if (typeof o.getWorldPosition === 'function') {
          const p = o.getWorldPosition(new THREE.Vector3());
          if (p.lengthSq() < 900) arr.push(o);
        }
      }
      SC.props = arr.slice(0, 80);
    } catch (e) { SC.props = []; }
  }
  function pickProp() {
    if (!SC.props.length) collectProps();
    if (!SC.props.length) return null;
    SC.pIdx = (SC.pIdx + 7 + Math.floor(Math.random() * 11)) % SC.props.length;
    return SC.props[SC.pIdx];
  }
  function startPropGlitch() {
    if (SC.shakeProp || !SC.props.length) return;
    const o = pickProp(); if (!o) return;
    SC.shakeProp = o;
    SC.shakeRestore = { px: o.position.x, py: o.position.y, pz: o.position.z, rx: o.rotation.x, ry: o.rotation.y, rz: o.rotation.z };
    SC.shakeT = 0.22 + Math.random() * 0.18;
    const k = 0.012 + SC.stage * 0.006;
    o.position.x += (Math.random() - 0.5) * k; o.position.y += (Math.random() - 0.5) * k * 0.6; o.position.z += (Math.random() - 0.5) * k;
    o.rotation.x += (Math.random() - 0.5) * k * 2.2; o.rotation.y += (Math.random() - 0.5) * k * 2.2; o.rotation.z += (Math.random() - 0.5) * k * 1.8;
  }
  function restoreProp() {
    const o = SC.shakeProp, r = SC.shakeRestore; SC.shakeProp = null; SC.shakeRestore = null;
    if (!o || !r) return;
    try { o.position.set(r.px, r.py, r.pz); o.rotation.set(r.rx, r.ry, r.rz); } catch (e) { }
  }
  function startLightFlicker() {
    if (SC.flick) return;
    try {
      const lights = [];
      scene.traverse((o) => { if (o.isPointLight && o.visible && o.intensity > 0.05) lights.push(o); });
      if (!lights.length) return;
      const L = lights[Math.floor(Math.random() * Math.min(lights.length, 8))];
      SC.flick = L; SC.flickBase = L.intensity; SC.flickT = 0.16 + Math.random() * 0.28;
    } catch (e) { }
  }
  function restoreFlick() { if (SC.flick) { try { SC.flick.intensity = SC.flickBase; } catch (e) { } } SC.flick = null; SC.flickT = 0; }

  function applySaturation() {
    // 25% lower saturation while post-SIM corruption is active (post shader multiplier + CSS class for UI)
    const sim = isSimDone();
    const ov = (typeof W.__satMulOverride === 'number') ? W.__satMulOverride : null;
    const mul = ov != null ? ov : (sim ? 0.75 : 1.0);
    try { if (typeof finalPass !== 'undefined' && finalPass && finalPass.uniforms && finalPass.uniforms.uSatMul) finalPass.uniforms.uSatMul.value = mul; } catch (e) { }
    try { if (SC.cssOn !== sim) { SC.cssOn = sim; document.body.classList.toggle('sim-low-sat', sim); } } catch (e) { }
  }
  function ensureStyle() {
    if (document.getElementById('sim-corrupt-style')) return;
    try {
      const st = document.createElement('style'); st.id = 'sim-corrupt-style';
      st.textContent = 'body.sim-low-sat #overlay .ui-menu,body.sim-low-sat .modal-card,body.sim-low-sat #cas-wallet,body.sim-low-sat #prog{filter:saturate(.78)}' +
        '@keyframes simHudJit{0%,100%{transform:none}25%{transform:translate(1px,-1px)}50%{transform:translate(-1px,1px)}75%{transform:translate(0,1px)}}' +
        'body.sim-hud-jit #ui{animation:simHudJit .12s steps(2,end) 2}';
      (document.head || document.documentElement).appendChild(st);
    } catch (e) { }
  }
  ensureStyle();

  function resetState() {
    restoreProp(); restoreFlick();
    SC.stage = 0; SC.t = 0; SC.active = false; SC.next = 8 + Math.random() * 8; SC.whisperAt = 5 + Math.random() * 7;
    try { document.body.classList.remove('sim-low-sat', 'sim-hud-jit'); SC.cssOn = false; } catch (e) { }
    applySaturation();
  }

  function tick(dt) {
    if (!(dt > 0)) dt = 0.016; if (dt > 0.1) dt = 0.1;
    const sim = isSimDone();
    applySaturation();
    if (sim && isInWorld()) {
      SC.active = true; SC.t += dt;
      const st = computeStage();
      if (st !== SC.stage) { SC.stage = st; SC.next = Math.min(SC.next, 16 - st * 3); }
      // active transient anomalies
      if (SC.shakeT > 0) { SC.shakeT -= dt; if (SC.shakeT <= 0) restoreProp(); }
      if (SC.flickT > 0) {
        SC.flickT -= dt;
        if (SC.flick) { const j = (Math.random() < 0.45) ? 0.25 + Math.random() * 0.35 : 0.85 + Math.random() * 0.25; try { SC.flick.intensity = SC.flickBase * j; } catch (e) { } }
        if (SC.flickT <= 0) restoreFlick();
      }
      // scheduled subtle anomalies
      SC.next -= dt;
      if (SC.next <= 0) {
        SC.next = Math.max(5, (22 - SC.stage * 4) * (0.65 + Math.random() * 0.75));
        const r = Math.random();
        if (r < 0.34) { startPropGlitch(); }
        else if (r < 0.68) { startLightFlicker(); }
        else if (r < 0.9) { try { screenFxPulse('glitch', 0.10 + SC.stage * 0.035); } catch (e) { } }
        else { try { document.body.classList.add('sim-hud-jit'); setTimeout(() => { try { document.body.classList.remove('sim-hud-jit'); } catch (e) { } }, 320); } catch (e) { } }
      }
      // quiet whispers (only stage 2+)
      if (SC.stage >= 2) {
        SC.whisperAt -= dt;
        if (SC.whisperAt <= 0) { SC.whisperAt = 14 + Math.random() * 22 - SC.stage * 2; whisper(0.7 + Math.random() * 0.8, 0.35 + SC.stage * 0.08); }
      }
    } else if (SC.active) {
      restoreProp(); restoreFlick(); SC.active = false;
    }
  }

  try { frameHooks.push(tick); } catch (e) { }
  // clear corruption immediately when simDone turns off / account switches
  try {
    const prevMeta = W.__metaChanged;
    W.__metaChanged = function () {
      try { if (prevMeta) prevMeta.apply(this, arguments); } catch (e) { }
      try { if (!isSimDone()) resetState(); else { collectProps(); applySaturation(); } } catch (e) { }
    };
  } catch (e) { }
  try { setTimeout(collectProps, 2500); } catch (e) { }

  W.__simCorruptReset = resetState;
  W.__simCorrupt = {
    tick, whisper, reset: resetState,
    state: () => ({ active: SC.active, stage: SC.stage, t: +SC.t.toFixed(1), next: +SC.next.toFixed(1), satMul: (typeof finalPass !== 'undefined' && finalPass && finalPass.uniforms && finalPass.uniforms.uSatMul) ? +finalPass.uniforms.uSatMul.value.toFixed(3) : null, simDone: isSimDone(), props: SC.props.length }),
    setStage: (n) => { SC.stage = Math.max(0, Math.min(4, n | 0)); SC.t = Math.max(SC.t, SC.stage * 90); return SC.stage; },
    fire: (what) => { if (what === 'prop') startPropGlitch(); else if (what === 'light') startLightFlicker(); else if (what === 'whisper') whisper(1.2, 0.5); else { try { screenFxPulse('glitch', 0.25); } catch (e) { } } return true; }
  };
})();
