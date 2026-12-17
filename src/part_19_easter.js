/* ================= PART 19 · EASTER EGG: TV COMBO -> HOUSE EXPLOSION -> THE PROPHET BOSS =================
   Trigger: stand at the TV (sq near-hint hgNearTVAt) while the TV is ON (hgTv.on) in free roam and chain
   LIGHT, LIGHT, HEAVY, LIGHT, JUMP.  The whole house then blows up (local ~3 s cutscene) and the lobby is
   sent to THE PROPHET boss stage (src/part_18_boss.js exposes window.__bossStage).

   Everything lives in this IIFE (like part_11) so no top-level name can collide with part_18; the only
   things it touches outside are the shared bindings it wraps (triggerAttack, doJump, handleExtraMsg),
   frameHooks.push, the DOM overlay, and the debug/audio APIs on window.

   ---------------------------------------------------------------------------------------------------
   CUSTOM AUDIO
   Put the files next to the game page (e.g. audio/boss_music.mp3, audio/explosion.mp3) and either edit
   `bossAudioCfg` below or call at runtime:
       window.__bossAudio.set({ music: 'audio/boss_music.mp3', phase2: 'audio/boss_music_p2.mp3' })
   Every slot whose url is '' falls back to the built-in WebAudio synth, so the feature works asset-free.
   Slots: explosion, roar, intro, music (loop), phase2 (loop), victory, defeat + musicVol, sfxVol.
   `window.__bossAudio.cfg` is the live config object; `state()` reports what is currently playing.
   --------------------------------------------------------------------------------------------------- */
(() => {
  'use strict';

  /* ================================================================================================
     1. CONFIG + STATE
     ================================================================================================ */
  const bossAudioCfg = {
    explosion: '',   // one-shot: the house blowing up (cutscene blast)
    roar: 'cust_audio/ostr_voice.mp3',   // one-shot: ostrich screech / roar (custom asset supplied with the repo)
    intro: '',       // one-shot: boom cutscene sting (~0.9 s into the explosion)
    music: 'cust_audio/ostr_ost.mp3',    // LOOP: boss fight phase 1 (custom boss track)
    phase2: '',      // LOOP: boss fight phase 2 (enrage; playMusic('phase2') cross-fades to it)
    victory: '',     // one-shot: boss defeated sting
    defeat: '',      // one-shot: player lost sting
    musicVol: 0.55,  // 0..1  (also applies live to running music)
    sfxVol: 0.9      // 0..1
  };

  const B19_SEQ = [1, 1, 2, 1, 3];     // LIGHT, LIGHT, HEAVY, LIGHT, JUMP
  const B19_WINDOW_MS = 6000;          // full combo must be entered within 6 s
  const B19_CUT_DUR = 3.0;             // explosion cutscene length (s)
  const B19_BLAST_T = 0.10;            // cutscene time of the main blast
  const B19_FADE_T = 2.46;             // cutscene time the screen starts fading to black

  const B19 = {
    phase: 'idle',      // 'idle' | 'cut' | 'arena'
    active: false,      // an encounter is running (cutscene or boss fight)
    cutRole: 0,         // 1 = local triggerer (broadcasts at cut end), 2 = followed a 'start' message
    cutT: 0, blastT: -1, blast2T: -1, introT: -1, fadeT: -1, frame: 0,
    shake: 0, prevCut: false, fade: 0, autoEndT: 0, pollT: 0,
    prog: 0, lastMs: 0, eligible: false, cd: 0, fights: 0,
    pendingWin: false, ending: false
  };

  /* ================================================================================================
     2. DOM OVERLAYS (namespaced b19-*, live inside #ui above the canvas, below nothing else)
     ================================================================================================ */
  const B19_FLASH = document.createElement('div');
  B19_FLASH.id = 'b19-flash';
  B19_FLASH.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:6;will-change:opacity;background-color:#ff8a2e;' +
    'background-image:radial-gradient(ellipse at 50% 60%,#ffffff 0%,#fff3c4 14%,#ffd27a 30%,#ff9a2e 48%,#ff5a12 66%,rgba(180,40,0,0.75) 86%,rgba(110,16,0,0.85) 100%)';
  const B19_FADE = document.createElement('div');
  B19_FADE.id = 'b19-fade';
  B19_FADE.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:7;background:#000;will-change:opacity';
  try { ui.appendChild(B19_FLASH); ui.appendChild(B19_FADE); } catch (e) { }

  let b19FadeAnim = null, b19FlashAnim = null;
  function b19FadeTo(to, dur) {
    const el = B19_FADE, from = B19.fade;
    B19.fade = to;
    if (!el) return;
    if (el.animate) {
      try {
        if (b19FadeAnim) b19FadeAnim.cancel();
        b19FadeAnim = el.animate([{ opacity: from }, { opacity: to }], { duration: Math.max(1, dur * 1000), fill: 'forwards', easing: 'ease-in-out' });
        return;
      } catch (e) { }
    }
    el.style.opacity = String(to);
  }
  function b19FadePulse() {
    // quick dip to black and back (victory beat)
    b19FadeTo(1, 0.16);
    setTimeout(() => { b19FadeTo(0, 0.6); }, 200);
  }
  function b19FlashPlay() {
    const el = B19_FLASH; if (!el) return;
    if (el.animate) {
      try {
        if (b19FlashAnim) b19FlashAnim.cancel();
        b19FlashAnim = el.animate([
          { opacity: 0, offset: 0 },
          { opacity: 1, offset: 0.05 },
          { opacity: 0.94, offset: 0.2 },
          { opacity: 0.58, offset: 0.45 },
          { opacity: 0.22, offset: 0.72 },
          { opacity: 0, offset: 1 }
        ], { duration: 1500, easing: 'ease-out', fill: 'none' });
        b19FlashAnim.onfinish = () => { try { el.style.opacity = '0'; } catch (e) { } };
        el.style.opacity = '0';
        return;
      } catch (e) { }
    }
    el.style.opacity = '0.9';
    setTimeout(() => { try { el.style.opacity = '0'; } catch (e) { } }, 500);
  }
  function b19OverlayReset() {
    if (B19_FLASH) {
      if (b19FlashAnim) { try { b19FlashAnim.cancel(); } catch (e) { } b19FlashAnim = null; }
      B19_FLASH.style.opacity = '0';
    }
    B19.fade = 0;
    if (B19_FADE) {
      if (b19FadeAnim) { try { b19FadeAnim.cancel(); } catch (e) { } b19FadeAnim = null; }
      B19_FADE.style.opacity = '0';
    }
  }

  /* ================================================================================================
     3. EXPLOSION VFX POOL (built lazily once, reused by every cutscene; no per-frame allocations)
     ================================================================================================ */
  const FX = { built: false, fire: [], smoke: [], lights: [], pts: null, emberMat: null, pos: null, vel: null, life: null, n: 0 };

  // world-space fireballs: [x, y, z, delay, dur, finalDiameter, opacity]  (living room spans z ~2.5 .. 9)
  const B19_FIRE = [
    [0.88, 1.70, 2.95, 0.00, 1.35, 2.7, 1.00],   // the TV itself
    [0.10, 1.55, 4.15, 0.05, 1.30, 3.1, 0.95],
    [-1.55, 1.30, 4.40, 0.12, 1.25, 2.3, 0.85],
    [2.25, 1.45, 5.10, 0.16, 1.30, 2.9, 0.92],
    [2.80, 1.05, 6.55, 0.24, 1.25, 2.4, 0.85],
    [0.25, 1.05, 6.10, 0.10, 1.35, 3.1, 0.90],
    [-1.10, 1.35, 7.50, 0.30, 1.30, 2.6, 0.85],
    [1.45, 1.80, 7.10, 0.36, 1.25, 2.5, 0.80],
    [0.88, 0.70, 3.70, 0.20, 1.15, 2.0, 0.85]
  ];
  // smoke plumes rising after each fireball: [x, y, z, delay, dur, finalDiameter, opacity]
  const B19_SMOKE = [
    [0.88, 1.95, 3.00, 0.25, 2.05, 3.4, 0.62],
    [0.10, 1.85, 4.20, 0.30, 2.05, 3.8, 0.58],
    [-1.50, 1.55, 4.50, 0.38, 2.00, 3.0, 0.52],
    [2.25, 1.75, 5.15, 0.42, 2.05, 3.5, 0.55],
    [2.75, 1.25, 6.50, 0.50, 2.00, 3.0, 0.5],
    [0.30, 1.35, 6.15, 0.36, 2.05, 3.7, 0.55],
    [-1.05, 1.60, 7.40, 0.55, 2.00, 3.2, 0.5],
    [1.40, 2.05, 7.05, 0.60, 2.00, 3.1, 0.48]
  ];

  function b19DrawFire(g, w, h) {
    g.clearRect(0, 0, w, h);
    const blob = (x, y, r, c0, c1) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, c0); gr.addColorStop(0.5, c1); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    };
    blob(64, 64, 62, 'rgba(255,255,255,0.98)', 'rgba(255,192,92,0.55)');
    blob(42, 46, 36, 'rgba(255,238,175,0.60)', 'rgba(255,142,42,0.30)');
    blob(88, 70, 40, 'rgba(255,222,142,0.55)', 'rgba(255,102,22,0.26)');
    blob(60, 94, 32, 'rgba(255,178,84,0.48)', 'rgba(212,52,0,0.22)');
    blob(86, 32, 26, 'rgba(255,204,116,0.42)', 'rgba(232,82,12,0.20)');
  }
  function b19DrawSmoke(g, w, h) {
    g.clearRect(0, 0, w, h);
    const blob = (x, y, r, a) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(62,56,53,' + a + ')');
      gr.addColorStop(0.55, 'rgba(42,37,35,' + (a * 0.55).toFixed(2) + ')');
      gr.addColorStop(1, 'rgba(28,24,22,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    };
    blob(64, 64, 60, 0.92); blob(40, 52, 36, 0.72); blob(92, 70, 38, 0.68); blob(62, 94, 34, 0.62); blob(88, 34, 26, 0.5);
  }

  function b19FxBuild() {
    if (FX.built) return;
    FX.built = true;
    const fireTex = canvasTex(128, 128, b19DrawFire); fireTex.generateMipmaps = false; fireTex.minFilter = THREE.LinearFilter;
    const smokeTex = canvasTex(128, 128, b19DrawSmoke); smokeTex.generateMipmaps = false; smokeTex.minFilter = THREE.LinearFilter;

    for (let i = 0; i < B19_FIRE.length; i++) {
      const m = new THREE.SpriteMaterial({ map: fireTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
      const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 5; scene.add(s);
      FX.fire.push({ spr: s, mat: m, x: 0, y: 0, z: 0, t0: 0, dur: 1, d: 2, rise: 0.4, op: 1, rot: 0, spin: 0 });
    }
    for (let i = 0; i < B19_SMOKE.length; i++) {
      const m = new THREE.SpriteMaterial({ map: smokeTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.NormalBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
      const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 4; scene.add(s);
      FX.smoke.push({ spr: s, mat: m, x: 0, y: 0, z: 0, t0: 0, dur: 2, d: 3, rise: 0.55, op: 0.55, rot: 0, spin: 0 });
    }
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 12, 2);
      l.position.set(B19_FIRE[i][0], B19_FIRE[i][1], B19_FIRE[i][2]); l.visible = false; scene.add(l);
      FX.lights.push(l);
    }
    // embers / debris
    const n = 150;
    FX.n = n;
    FX.pos = new Float32Array(n * 3); FX.vel = new Float32Array(n * 3); FX.life = new Float32Array(n);
    for (let i = 0; i < n; i++) FX.pos[i * 3 + 1] = -100;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(FX.pos, 3));
    FX.emberMat = new THREE.PointsMaterial({ map: fireTex, color: 0xffc27a, size: 0.12, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
    FX.pts = new THREE.Points(geo, FX.emberMat);
    FX.pts.frustumCulled = false; FX.pts.visible = false; FX.pts.renderOrder = 6; scene.add(FX.pts);
  }

  function b19FxSpawn() {
    for (let i = 0; i < FX.fire.length; i++) {
      const f = FX.fire[i], d = B19_FIRE[i];
      f.x = d[0]; f.y = d[1]; f.z = d[2]; f.t0 = d[3]; f.dur = d[4]; f.d = d[5]; f.op = d[6];
      f.rise = 0.32 + Math.random() * 0.28; f.rot = Math.random() * 6.28; f.spin = (Math.random() - 0.5) * 0.9;
      f.spr.visible = false; f.mat.opacity = 0;
    }
    for (let i = 0; i < FX.smoke.length; i++) {
      const s = FX.smoke[i], d = B19_SMOKE[i];
      s.x = d[0]; s.y = d[1]; s.z = d[2]; s.t0 = d[3]; s.dur = d[4]; s.d = d[5]; s.op = d[6];
      s.rise = 0.42 + Math.random() * 0.35; s.rot = Math.random() * 6.28; s.spin = (Math.random() - 0.5) * 0.5;
      s.spr.visible = false; s.mat.opacity = 0;
    }
    for (let i = 0; i < FX.lights.length; i++) {
      const l = FX.lights[i], d = B19_FIRE[i];
      l.position.set(d[0], d[1], d[2]); l.intensity = 0; l.visible = true;
    }
    const pos = FX.pos, vel = FX.vel, life = FX.life, n = FX.n;
    for (let i = 0; i < n; i++) {
      const src = B19_FIRE[i % 3], j = i * 3;
      const a = Math.random() * 6.2832, sp = 1.6 + Math.random() * 4.2;
      pos[j] = src[0] + (Math.random() - 0.5) * 0.5;
      pos[j + 1] = src[1] + (Math.random() - 0.5) * 0.4;
      pos[j + 2] = src[2] + (Math.random() - 0.5) * 0.5;
      vel[j] = Math.cos(a) * sp;
      vel[j + 1] = 1.0 + Math.random() * 3.4;
      vel[j + 2] = Math.sin(a) * sp;
      life[i] = 1.1 + Math.random() * 1.1;
    }
    FX.pts.visible = true; FX.emberMat.opacity = 0;
    FX.pts.geometry.attributes.position.needsUpdate = true;
  }

  function b19FxTick(dt, age) {
    if (!FX.built || age < 0) return;
    // fireballs: fast bloom, flicker, cool from white-yellow to red, drift up, fade
    for (let i = 0; i < FX.fire.length; i++) {
      const f = FX.fire[i], t = age - f.t0;
      if (t <= 0) continue;
      if (t >= f.dur) { if (f.spr.visible) { f.spr.visible = false; f.mat.opacity = 0; } continue; }
      const e = Math.min(1, t / 0.42), gk = 1 - (1 - e) * (1 - e);
      const sc = f.d * (0.16 + 0.84 * gk);
      if (!f.spr.visible) f.spr.visible = true;
      f.spr.position.set(f.x, f.y + t * f.rise, f.z);
      f.spr.scale.set(sc, sc, 1);
      f.mat.rotation = f.rot + t * f.spin;
      const k = t < 0.07 ? t / 0.07 : 1 - (t - 0.07) / (f.dur - 0.07);
      f.mat.opacity = f.op * Math.max(0, k) * (0.86 + 0.14 * Math.sin(t * 26 + f.rot));
      const c = t / f.dur;
      f.mat.color.setRGB(1, 0.92 - 0.52 * c, 0.72 - 0.68 * c);
    }
    // smoke plumes
    for (let i = 0; i < FX.smoke.length; i++) {
      const s = FX.smoke[i], t = age - s.t0;
      if (t <= 0) continue;
      if (t >= s.dur) { if (s.spr.visible) { s.spr.visible = false; s.mat.opacity = 0; } continue; }
      const e = Math.min(1, t / 1.3), gk = 1 - (1 - e) * (1 - e);
      const sc = s.d * (0.3 + 0.7 * gk);
      if (!s.spr.visible) s.spr.visible = true;
      s.spr.position.set(s.x, s.y + t * s.rise, s.z);
      s.spr.scale.set(sc, sc, 1);
      s.mat.rotation = s.rot + t * s.spin;
      const up = Math.min(1, t / 0.35), dn = 1 - Math.max(0, t - 0.85) / (s.dur - 0.85);
      s.mat.opacity = s.op * up * Math.max(0, dn);
    }
    // point flash lights
    for (let i = 0; i < FX.lights.length; i++) {
      const l = FX.lights[i];
      const k = age < 0.06 ? age / 0.06 : Math.exp(-(age - 0.06) * 2.6);
      const v = age > 1.4 ? 0 : k * (i === 0 ? 7.5 : 4.2) * (0.82 + 0.18 * Math.sin(age * 41 + i * 2.1));
      l.intensity = v;
      if (v <= 0.02 && l.visible) l.visible = false;
    }
    // debris / embers
    const pos = FX.pos, vel = FX.vel, life = FX.life, n = FX.n;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      if (pos[j + 1] < -50) continue;
      life[i] -= dt;
      if (life[i] <= 0) { pos[j + 1] = -100; continue; }
      vel[j + 1] -= 7.2 * dt;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
      if (pos[j + 1] < 0.04) { pos[j + 1] = 0.04; vel[j + 1] *= -0.35; vel[j] *= 0.62; vel[j + 2] *= 0.62; }
    }
    FX.pts.geometry.attributes.position.needsUpdate = true;
    FX.emberMat.opacity = Math.min(1, age / 0.08) * Math.max(0, 1 - Math.max(0, age - 1.5) / 1.1) * 0.95;
    if (age > 2.6 && FX.pts.visible) FX.pts.visible = false;
  }

  function b19FxReset() {
    if (!FX.built) return;
    for (let i = 0; i < FX.fire.length; i++) { FX.fire[i].spr.visible = false; FX.fire[i].mat.opacity = 0; }
    for (let i = 0; i < FX.smoke.length; i++) { FX.smoke[i].spr.visible = false; FX.smoke[i].mat.opacity = 0; }
    for (let i = 0; i < FX.lights.length; i++) { FX.lights[i].intensity = 0; FX.lights[i].visible = false; }
    if (FX.pts) { FX.pts.visible = false; FX.emberMat.opacity = 0; }
  }

  /* ================================================================================================
     4. BOSS AUDIO MANAGER — window.__bossAudio  (custom url slots + WebAudio synth fallback)
     ================================================================================================ */
  const BOSS_SFX_KEYS = { explosion: 1, roar: 1, intro: 1, victory: 1, defeat: 1 };
  // extra names the boss stage plays through window.__bossAudio.playSfx() that have no slot of their own:
  // forwarded to part_09's built-in sfx() table (a custom file can still be attached via set({ stomp: 'audio/…' }))
  const BOSS_EXTRA_SFX = { stomp: 'land', peck: 'swing_heavy', death: 'ko', hit: 'hit', hurt: 'hurt' };
  const BOSS_URL_KEYS = ['explosion', 'roar', 'intro', 'music', 'phase2', 'victory', 'defeat'];
  const BOSS_AUDIO = {
    buf: {}, bufLoading: {}, bufBad: {},          // decoded SFX buffers keyed by slot (url-tagged)
    musicKey: '',                                  // 'music' | 'phase2' | ''
    musicKind: '',                                 // 'el' | 'synth' | ''
    musicEl: null, musicUrl: '',
    sfxEls: [], sfxBufs: [],                       // live HTMLAudioElement one-shots / BufferSources
    voice: { on: false, timer: 0, el: null, url: '', token: 0 },   // looping boss voice line (roar slot)
    synth: { on: false, key: '', timer: 0, gain: null, next: 0, step: 0 }
  };

  /* ---- procedural boss loop: dark pulsing drone + minor bass arpeggio + kick/snare/hats (fallback) ---- */
  const BOSS_BPM = { music: 104, phase2: 132 };

  function bossSynthHit(key, step, t) {
    const g = BOSS_AUDIO.synth.gain; if (!g) return;
    const p2 = key === 'phase2';
    const s = step % 8, bar = Math.floor(step / 8) % 4;
    const roots = p2 ? [73.42, 73.42, 77.78, 73.42] : [73.42, 73.42, 58.27, 65.41];        // D  D  Bb  C   |  D D Eb D
    const offs = p2 ? [0, 0, 12, 0, 7, 0, 13, 12] : [0, 0, 12, 0, 3, 0, 7, 12];           // bass arpeggio (semitones)
    const r = roots[bar];
    // kick
    if (s === 0 || s === 4 || (p2 && (s === 3 || s === 6 || s === 7)) || (!p2 && s === 3 && (bar & 1))) {
      blip(g, t, 'sine', 150, 42, 0.24, 0.9, 0.002);
      burst(g, t, 0.035, 0.12, 'lowpass', 700, 160, 0.8);
    }
    // snare / clap on the backbeat
    if (s === 2 || s === 6) {
      burst(g, t, 0.15, p2 ? 0.36 : 0.3, 'bandpass', 1900, 1100, 0.9);
      blip(g, t, 'triangle', 220, 150, 0.08, 0.14, 0.002);
    }
    // hats
    if (p2 || (s & 1) === 0) burst(g, t, 0.04, (s & 1) === 0 ? 0.085 : 0.05, 'highpass', 6500, 0, 0.7);
    // bass arpeggio (saw + sine sub)
    const f = r * Math.pow(2, offs[s] / 12);
    blip(g, t, 'sawtooth', f, f, s === 0 ? 0.36 : 0.2, 0.16, 0.012, 380);
    blip(g, t, 'sine', f, f, s === 0 ? 0.38 : 0.22, 0.17, 0.012);
    // low drone + chord stab on the bar line
    if (s === 0) {
      blip(g, t, 'sawtooth', r * 0.5, r * 0.5, 1.05, 0.15, 0.06, 150);
      blip(g, t, 'sine', r * 0.5, r * 0.5, 1.1, 0.2, 0.08);
    }
    if (s === 0 || (p2 && s === 5)) {
      const semis = p2 ? [0, 3, 7, 13] : [0, 3, 7, 10];
      for (let i = 0; i < semis.length; i++) {
        const cf = r * 2 * Math.pow(2, semis[i] / 12);
        blip(g, t, 'triangle', cf, cf, s === 0 ? 0.32 : 0.16, 0.05, 0.012, 1100);
      }
    }
    // sparse high motif on bars 2 and 4 (D minor pentatonic)
    if (bar === 1 || bar === 3) {
      const motA = p2 ? [12, -1, 15, 12, -1, 19, 15, -1] : [-1, -1, 12, -1, -1, 10, -1, 7];
      const motB = p2 ? [12, 15, -1, 19, -1, 15, 12, -1] : [-1, 12, -1, -1, 7, -1, 10, -1];
      const m = (bar === 1 ? motA : motB)[s];
      if (m >= 0) {
        const lf = 293.66 * Math.pow(2, m / 12);
        blip(g, t, 'square', lf, lf, 0.18, 0.05, 0.006, 1800);
        blip(g, t + 0.09, 'triangle', lf, lf, 0.14, 0.04, 0.006, 1500);
      }
    }
  }
  function bossSynthSchedule() {
    const S = BOSS_AUDIO.synth, c = AUDIO.ctx;
    if (!S.on || !c) return;
    const len = 60 / (BOSS_BPM[S.key] || BOSS_BPM.music) / 2;
    // throttled background tab: skip missed steps instead of bursting them
    if (S.next < c.currentTime - 0.06) S.next = c.currentTime + 0.06;
    let guard = 0;
    while (S.next < c.currentTime + 0.26 && guard++ < 8) {
      try { bossSynthHit(S.key, S.step, S.next); } catch (e) { }
      S.next += len; S.step++;
    }
  }
  function bossSynthStart(key) {
    const c = audioCtx(); if (!c || !AUDIO.ready || !AUDIO.musicBus) return false;
    audioWake();
    bossSynthStop();
    const S = BOSS_AUDIO.synth;
    try {
      S.gain = c.createGain(); S.gain.gain.value = 0.0001; S.gain.connect(AUDIO.musicBus);
      S.gain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.85 * Math.max(0, bossAudioCfg.musicVol)), c.currentTime + 0.5);
    } catch (e) { S.gain = null; return false; }
    S.on = true; S.key = key; S.next = c.currentTime + 0.08; S.step = 0;
    S.timer = setInterval(bossSynthSchedule, 60);
    bossSynthSchedule();
    return true;
  }
  function bossSynthStop() {
    const S = BOSS_AUDIO.synth;
    if (S.timer) { clearInterval(S.timer); S.timer = 0; }
    const g = S.gain; S.gain = null; S.on = false; S.key = '';
    if (g && AUDIO.ctx) {
      try {
        const t = AUDIO.ctx.currentTime;
        g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        setTimeout(() => { try { g.disconnect(); } catch (e) { } }, 280);
      } catch (e) { try { g.disconnect(); } catch (e2) { } }
    }
  }

  /* ---- procedural one-shot stings (fallback for empty urls / load errors) ---- */
  function bossSynthSfx(key, vol) {
    const c = audioCtx(); if (!c || !AUDIO.ready || !AUDIO.sfxBus) return false;
    audioWake();
    const t = c.currentTime + 0.012, d = AUDIO.sfxBus, v = Math.max(0, Math.min(2, (+bossAudioCfg.sfxVol || 0) * (vol == null ? 1 : vol)));
    if (v <= 0) return true;
    try {
      if (key === 'explosion') {
        blip(d, t, 'sine', 96, 24, 0.95, 0.95 * v, 0.002);            // sub drop
        burst(d, t, 0.10, 0.70 * v, 'lowpass', 2600, 300, 0.7);       // crack
        burst(d, t, 1.25, 0.80 * v, 'lowpass', 520, 70, 0.8);         // rolling body
        blip(d, t, 'sawtooth', 62, 20, 1.1, 0.30 * v, 0.004, 180);    // growl
        blip(d, t + 0.06, 'sine', 52, 30, 0.22, 0.55 * v, 0.004);     // thump
        burst(d, t + 0.20, 0.55, 0.42 * v, 'lowpass', 240, 50, 0.9);  // debris rumble
        burst(d, t + 0.02, 0.30, 0.22 * v, 'highpass', 3200, 0, 0.7); // glass / crackle
        burst(d, t + 0.55, 0.65, 0.26 * v, 'bandpass', 1500, 400, 1.2); // collapsing whoosh
      } else if (key === 'roar') {
        // screech: filtered noise sweep + descending tone + trill + low growl
        burst(d, t, 0.55, 0.34 * v, 'bandpass', 2400, 520, 4.5);
        blip(d, t, 'sawtooth', 980, 190, 0.62, 0.26 * v, 0.01, 1500);
        blip(d, t, 'square', 1240, 260, 0.5, 0.12 * v, 0.008, 2100);
        for (let i = 0; i < 5; i++) blip(d, t + 0.06 + i * 0.085, 'sawtooth', 760 - i * 70, 420 - i * 30, 0.07, 0.16 * v, 0.004, 1300);
        blip(d, t + 0.05, 'sawtooth', 120, 68, 0.95, 0.22 * v, 0.02, 320);
        burst(d, t + 0.45, 0.5, 0.2 * v, 'bandpass', 900, 280, 2.2);
      } else if (key === 'intro') {
        // boom cutscene sting: deep hit + dissonant low cluster + cymbal wash
        blip(d, t, 'sine', 74, 22, 1.3, 0.85 * v, 0.003);
        burst(d, t, 0.9, 0.5 * v, 'lowpass', 700, 80, 0.9);
        blip(d, t, 'sawtooth', 73.42, 73.42, 1.7, 0.14 * v, 0.03, 260);
        blip(d, t, 'sawtooth', 103.83, 103.83, 1.7, 0.11 * v, 0.03, 300);
        blip(d, t, 'sawtooth', 146.83, 146.83, 1.6, 0.08 * v, 0.05, 420);
        burst(d, t + 0.02, 1.5, 0.16 * v, 'highpass', 5200, 0, 0.6);
        blip(d, t + 0.9, 'sine', 60, 30, 0.5, 0.4 * v, 0.01);
      } else if (key === 'victory') {
        const notes = [293.66, 369.99, 440.0, 587.33, 880.0];
        for (let i = 0; i < notes.length; i++) {
          blip(d, t + i * 0.13, 'triangle', notes[i], notes[i], 0.32, 0.2 * v, 0.006, 2400);
          blip(d, t + i * 0.13, 'square', notes[i] * 0.5, notes[i] * 0.5, 0.26, 0.06 * v, 0.008, 1200);
        }
        const ch = [293.66, 440.0, 587.33];
        for (let i = 0; i < ch.length; i++) blip(d, t + 0.52, 'triangle', ch[i], ch[i], 0.9, 0.15 * v, 0.01, 1800);
        burst(d, t + 0.5, 0.9, 0.1 * v, 'highpass', 5200, 0, 0.6);
      } else if (key === 'defeat') {
        const notes = [293.66, 233.08, 196.0, 146.83];
        for (let i = 0; i < notes.length; i++) {
          blip(d, t + i * 0.2, 'sawtooth', notes[i], notes[i] * 0.985, 0.5, 0.13 * v, 0.02, 700);
          blip(d, t + i * 0.2, 'triangle', notes[i], notes[i], 0.5, 0.1 * v, 0.02);
        }
        blip(d, t + 0.8, 'sine', 70, 30, 1.1, 0.55 * v, 0.01);
        burst(d, t + 0.8, 1.0, 0.25 * v, 'lowpass', 500, 60, 0.8);
      } else return false;
    } catch (e) { return false; }
    return true;
  }

  /* ---- custom-file playback helpers ---- */
  function bossElFade(el, target, dur, onDone) {
    if (!el) return;
    if (el._b19FT) { clearInterval(el._b19FT); el._b19FT = 0; }
    const v0 = el.volume || 0, tgt = Math.max(0, Math.min(1, target));
    if (!(dur > 0.01)) { try { el.volume = tgt; } catch (e) { } if (onDone) onDone(); return; }
    const steps = Math.max(1, Math.round(dur / 0.03)); let i = 0;
    el._b19FT = setInterval(() => {
      i++;
      const k = Math.min(1, i / steps);
      try { el.volume = Math.max(0, Math.min(1, v0 + (tgt - v0) * k)); } catch (e) { }
      if (k >= 1) { clearInterval(el._b19FT); el._b19FT = 0; if (onDone) onDone(); }
    }, 30);
  }
  function bossBufGet(key, url) {
    const A = BOSS_AUDIO, B = A.buf;
    const cur = B[key];
    if (cur && cur.url === url) return cur.buf;
    if (A.bufLoading[key] === url || A.bufBad[key] === url) return null;
    const c = audioCtx(); if (!c || !AUDIO.ready || typeof fetch !== 'function') return null;
    A.bufLoading[key] = url;
    try {
      fetch(url)
        .then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
        .then((ab) => new Promise((res, rej) => { try { c.decodeAudioData(ab, res, rej); } catch (e) { rej(e); } }))
        .then((b) => { B[key] = { url: url, buf: b }; A.bufLoading[key] = ''; })
        .catch(() => { A.bufBad[key] = url; A.bufLoading[key] = ''; });
    } catch (e) { A.bufBad[key] = url; A.bufLoading[key] = ''; return null; }
    return null;
  }
  function bossPlayBufSfx(key, buf, vol) {
    const c = AUDIO.ctx; if (!c || !AUDIO.ready || !AUDIO.sfxBus || !buf) return false;
    try {
      const A = BOSS_AUDIO;
      const src = c.createBufferSource(); src.buffer = buf;
      const g = c.createGain(); g.gain.value = Math.max(0, Math.min(2, (+bossAudioCfg.sfxVol || 0) * (vol == null ? 1 : vol)));
      src.connect(g); g.connect(AUDIO.sfxBus);
      src.onended = () => {
        try { src.disconnect(); g.disconnect(); } catch (e) { }
        const i = A.sfxBufs.indexOf(src); if (i >= 0) A.sfxBufs.splice(i, 1);
      };
      A.sfxBufs.push(src);
      src.start(0);
      return true;
    } catch (e) { return false; }
  }
  function bossPlayElSfx(key, url, vol) {
    const A = BOSS_AUDIO;
    let el;
    try { el = new Audio(); } catch (e) { return false; }
    el.preload = 'auto'; el.src = url; el.volume = Math.max(0, Math.min(1, (+bossAudioCfg.sfxVol || 0) * (vol == null ? 1 : vol)));
    const rec = { el: el, key: key };
    A.sfxEls.push(rec);
    if (A.sfxEls.length > 10) { const old = A.sfxEls.shift(); try { old.el.pause(); } catch (e) { } }
    const drop = () => { const i = A.sfxEls.indexOf(rec); if (i >= 0) A.sfxEls.splice(i, 1); };
    let fellBack = false;
    const fallback = () => {
      if (fellBack) return; fellBack = true; drop();
      if (BOSS_SFX_KEYS[key] === 1) bossSynthSfx(key, vol);
    };
    el.addEventListener('ended', drop);
    el.addEventListener('error', fallback);
    try {
      const p = el.play();
      if (p && p.catch) p.catch(() => { if (el.error) fallback(); });
    } catch (e) { fallback(); }
    return true;
  }
  function bossMusicTryEl(key, url) {
    const A = BOSS_AUDIO;
    let el;
    try { el = new Audio(); } catch (e) { return false; }
    try { el.setAttribute('playsinline', ''); } catch (e) { }
    el.preload = 'auto'; el.loop = true; el.volume = 0; el.src = url;
    A.musicEl = el; A.musicKind = 'el'; A.musicUrl = url;
    let fell = false;
    const fallback = () => {
      if (fell) return; fell = true;
      if (A.musicEl !== el) return;
      try { el.pause(); } catch (e) { }
      A.musicEl = null; A.musicUrl = '';
      if (A.musicKey === key) A.musicKind = bossSynthStart(key) ? 'synth' : '';
    };
    el.addEventListener('error', fallback);
    try {
      const p = el.play();
      if (p && p.catch) p.catch(() => { if (el.error) fallback(); });
    } catch (e) { fallback(); }
    bossElFade(el, Math.max(0, Math.min(1, +bossAudioCfg.musicVol || 0)), 0.45);
    return true;
  }

  /* ---- ostrich voice-line loop: plays from the moment the fight starts and repeats with a 4 s gap ---- */
  const BOSS_VOICE_GAP = 4000;                       // ms of silence between two voice lines
  const BOSS_VOICE_LEN = 2600;                       // approx synth roar length when there is no custom file
  function bossVoiceLoopStop() {
    const V = BOSS_AUDIO.voice;
    V.on = false; V.token++;
    if (V.timer) { clearTimeout(V.timer); V.timer = 0; }
    const el = V.el; V.el = null; V.url = '';
    if (el) { try { el.pause(); el.removeAttribute('src'); } catch (e) { } }
    return true;
  }
  function bossVoiceLoopNext() {
    const V = BOSS_AUDIO.voice, C = bossAudioCfg;
    if (!V.on) return;
    const token = V.token;
    const arm = (ms) => { if (V.on && V.token === token && !V.timer) V.timer = setTimeout(() => { V.timer = 0; if (V.on && V.token === token) bossVoiceLoopNext(); }, ms); };
    const url = (typeof C.roar === 'string') ? C.roar.trim() : '';
    if (url) {
      let el = null;
      try { el = new Audio(); } catch (e) { el = null; }
      if (el) {
        try { el.setAttribute('playsinline', ''); } catch (e) { }
        el.preload = 'auto'; el.src = url;
        el.volume = Math.max(0, Math.min(1, (+C.sfxVol || 0.9)));
        V.el = el; V.url = url;
        let done = false;
        const finish = (fb) => {
          if (done) return; done = true;
          if (V.el === el) V.el = null;
          if (V.on && V.token === token) arm(fb ? BOSS_VOICE_LEN + BOSS_VOICE_GAP : BOSS_VOICE_GAP);
        };
        el.addEventListener('ended', () => finish(false));
        el.addEventListener('error', () => { if (V.on && V.token === token) { try { bossSynthSfx('roar', 1); } catch (e) { } } finish(true); });
        try { const p = el.play(); if (p && p.catch) p.catch(() => { if (el.error) finish(true); }); } catch (e) { finish(true); }
        return;
      }
    }
    // no custom file (or Audio() unavailable): built-in synth roar on the same cadence
    if (V.on && V.token === token) { try { bossSynthSfx('roar', 1); } catch (e) { } }
    arm(BOSS_VOICE_LEN + BOSS_VOICE_GAP);
  }
  function bossVoiceLoopStart() {
    const V = BOSS_AUDIO.voice;
    if (V.on) return true;
    V.on = true; V.token++;
    bossVoiceLoopNext();
    return true;
  }

  /* ---- public audio API implementation ---- */
  function bossStopMusic(fade) {
    const A = BOSS_AUDIO, f = fade == null ? 0.2 : fade;
    A.musicKey = ''; A.musicKind = '';
    const el = A.musicEl; A.musicEl = null; A.musicUrl = '';
    if (el) {
      if (f > 0.01) bossElFade(el, 0, f, () => { try { el.pause(); } catch (e) { } });
      else { if (el._b19FT) { clearInterval(el._b19FT); el._b19FT = 0; } try { el.pause(); } catch (e) { } }
    }
    bossSynthStop();
    return true;
  }
  function bossPlayMusic(key, force) {
    const A = BOSS_AUDIO, C = bossAudioCfg;
    if (key === undefined || key === null || key === '' || key === false || key === 'stop' || key === 'none' || key === 'off') return bossStopMusic(0.25);
    if (key !== 'music' && key !== 'phase2') {
      if (typeof key === 'string' && BOSS_SFX_KEYS[key] === 1) return bossPlaySfx(key);
      return false;
    }
    const live = (A.musicKind === 'el' && A.musicEl && !A.musicEl.paused) || (A.musicKind === 'synth' && A.synth.on);
    if (!force && A.musicKey === key && live) return true;
    const url = (typeof C[key] === 'string') ? C[key].trim() : '';
    // phase 2 with no dedicated track: keep the fight music that is already looping instead of switching to the synth
    if (key === 'phase2' && !url) {
      const uM = (typeof C.music === 'string') ? C.music.trim() : '';
      if (uM && A.musicKey === 'music' && ((A.musicKind === 'el' && A.musicEl) || (A.musicKind === 'synth' && A.synth.on))) return true;
    }
    bossStopMusic(0.45);                      // fade out whatever was playing (music -> phase2 cross-fade)
    A.musicKey = key;
    if (url && bossMusicTryEl(key, url)) return true;
    A.musicKind = bossSynthStart(key) ? 'synth' : '';
    return A.musicKind === 'synth';
  }
  function bossPlaySfx(key, vol) {
    const A = BOSS_AUDIO, C = bossAudioCfg;
    if (!key || typeof key !== 'string') return false;
    if (key === 'roar' && A.voice.on) return true;      // the voice-line loop already owns the roar slot during a fight
    if (key === 'music' || key === 'phase2') return bossPlayMusic(key);
    if (key === 'victory' || key === 'defeat') bossNoteEndSignal(key === 'victory');
    const g = (typeof vol === 'number' && isFinite(vol) && vol >= 0) ? Math.min(2, vol) : 1;
    const known = BOSS_SFX_KEYS[key] === 1;
    const url = (typeof C[key] === 'string') ? C[key].trim() : '';
    if (!url) {
      if (known) return bossSynthSfx(key, g);
      const fb = BOSS_EXTRA_SFX[key];                        // stage sfx owned by part_18 (stomp / peck / death …)
      if (fb && typeof sfx === 'function') { try { sfx(fb, g); return true; } catch (e) { } }
      return false;
    }
    const b = bossBufGet(key, url);
    if (b && bossPlayBufSfx(key, b, g)) return true;
    if (bossPlayElSfx(key, url, g)) return true;
    return known ? bossSynthSfx(key, g) : false;
  }
  function bossStopAll() {
    const A = BOSS_AUDIO;
    bossVoiceLoopStop();
    bossStopMusic(0.05);
    for (let i = A.sfxEls.length - 1; i >= 0; i--) { const r = A.sfxEls[i]; try { r.el.pause(); r.el.removeAttribute('src'); } catch (e) { } }
    A.sfxEls.length = 0;
    for (let i = A.sfxBufs.length - 1; i >= 0; i--) { try { A.sfxBufs[i].stop(); } catch (e) { } }
    A.sfxBufs.length = 0;
    B19.ending = false;
    return true;
  }
  function bossAudioSet(cfg) {
    const C = bossAudioCfg, A = BOSS_AUDIO;
    if (!cfg || typeof cfg !== 'object') return C;
    let musicChanged = false;
    for (let i = 0; i < BOSS_URL_KEYS.length; i++) {
      const k = BOSS_URL_KEYS[i];
      if (typeof cfg[k] === 'string' && cfg[k] !== C[k]) {
        C[k] = cfg[k];
        delete A.buf[k]; delete A.bufBad[k]; delete A.bufLoading[k];
        if (k === 'music' || k === 'phase2') musicChanged = true;
      }
    }
    if (typeof cfg.musicVol === 'number' && isFinite(cfg.musicVol)) C.musicVol = Math.max(0, Math.min(1, cfg.musicVol));
    if (typeof cfg.sfxVol === 'number' && isFinite(cfg.sfxVol)) C.sfxVol = Math.max(0, Math.min(2, cfg.sfxVol));
    // live volume updates
    if (A.musicEl && !A.musicEl._b19FT) { try { A.musicEl.volume = Math.max(0, Math.min(1, C.musicVol)); } catch (e) { } }
    if (A.synth.on && A.synth.gain && AUDIO.ctx) { try { A.synth.gain.gain.setTargetAtTime(Math.max(0.0002, 0.85 * C.musicVol), AUDIO.ctx.currentTime, 0.06); } catch (e) { } }
    // a changed url for the slot that is playing right now: reload it in place
    if (musicChanged && (A.musicKey === 'music' || A.musicKey === 'phase2')) {
      const k = A.musicKey; bossStopMusic(0.05); bossPlayMusic(k, true);
    }
    return C;
  }
  function bossAudioState() {
    const A = BOSS_AUDIO, C = bossAudioCfg, urls = {};
    for (let i = 0; i < BOSS_URL_KEYS.length; i++) urls[BOSS_URL_KEYS[i]] = !!(typeof C[BOSS_URL_KEYS[i]] === 'string' && C[BOSS_URL_KEYS[i]].trim());
    const bufs = []; for (const k in A.buf) if (A.buf[k]) bufs.push(k);
    return {
      musicKey: A.musicKey || '', musicKind: A.musicKind || '', musicUrl: A.musicUrl || '',
      el: !!A.musicEl, synth: !!A.synth.on, synthKey: A.synth.key || '',
      sfxEls: A.sfxEls.length, sfxBufs: A.sfxBufs.length, buffers: bufs,
      voice: { on: A.voice.on, el: !!A.voice.el, waiting: !!A.voice.timer, url: A.voice.url || '' },
      urls: urls, musicVol: C.musicVol, sfxVol: C.sfxVol, ctx: !!(AUDIO.ctx && AUDIO.ready)
    };
  }
  window.__bossAudio = {
    cfg: bossAudioCfg,
    set: bossAudioSet,
    playSfx: bossPlaySfx,
    playMusic: bossPlayMusic,
    stopMusic: bossStopMusic,
    startVoiceLoop: bossVoiceLoopStart,
    stopVoiceLoop: bossVoiceLoopStop,
    stopAll: bossStopAll,
    state: bossAudioState,
    slots: BOSS_URL_KEYS.slice()
  };

  /* ================================================================================================
     5. STAGE ORCHESTRATION (part_18 owns window.__bossStage; every call is optional + guarded)
     ================================================================================================ */
  function bossStageCall(name, arg) {
    try {
      const bs = window.__bossStage;
      if (!bs || typeof bs[name] !== 'function') return false;
      bs[name](arg);
      return true;
    } catch (e) { return false; }
  }
  function bossAudioCall(fn, key) {
    try { const A = window.__bossAudio; if (A && typeof A[fn] === 'function') return A[fn](key); } catch (e) { }
    return false;
  }

  // part_18 may signal the fight result by playing the victory/defeat sting through us: treat that as an
  // implicit 'end' so solo play (where no relay message comes back) still cleans up + re-arms the easter egg.
  function bossNoteEndSignal(win) {
    if (B19.phase !== 'arena' || B19.ending) return;
    B19.ending = true; B19.pendingWin = !!win;
    setTimeout(function () {
      B19.ending = false;
      if (B19.phase === 'arena') bossHandleEnd({ win: B19.pendingWin, quietSting: true });
    }, 0);
  }

  function bossHandleEnd(d) {
    const win = !!(d && (d.win === true || d.win === 1 || d.win === '1' || d.w === true || d.w === 1));
    const quiet = !!(d && d.quietSting);
    if (B19.phase === 'cut') b19CutCancel();
    const A = window.__bossAudio;
    if (typeof bossVoiceLoopStop === 'function') { try { bossVoiceLoopStop(); } catch (e) { } }
    if (A && typeof A.stopMusic === 'function') { try { A.stopMusic(0.25); } catch (e) { } }
    if (win) {
      if (!quiet) bossAudioCall('playSfx', 'victory');
      try { showToast('JAZZY IS DISAPPOINTED — THE PROPHET HAS FALLEN', 'rare'); } catch (e) { }
      b19FadePulse();
    }
    bossStageCall('stop');
    B19.active = false; B19.phase = 'idle'; B19.cutRole = 0; B19.shake = 0; B19.cutT = 0;
    B19.autoEndT = 0; B19.pollT = 0; B19.prog = 0; B19.cd = 1.25; B19.fights++; B19.ending = false;
    return true;
  }

  function handleBossMsg(d) {
    const a = d && d.a;
    if (a === 'start') {
      const mine = (typeof MP !== 'undefined' && MP && MP.myId) ? (d.i === MP.myId) : false;
      if (!mine && B19.phase === 'idle' && !B19.active) bossStartCutscene(2);   // follow the lobby into the cutscene
      return true;
    }
    const bs = window.__bossStage;
    if (a === 'end') {
      // let part_18 set its own endPending / victory flags first, then run the shared end cleanup (stop is idempotent)
      if (bs && typeof bs.handleMsg === 'function') { try { bs.handleMsg(d); } catch (e) { } }
      bossHandleEnd(d);
      return true;
    }
    if (bs && typeof bs.handleMsg === 'function') { try { bs.handleMsg(d); } catch (e) { } }
    return true;
  }

  /* ================================================================================================
     6. CUTSCENE (local to every client: shake, flash, fireballs, smoke, debris, TV static, boom)
     ================================================================================================ */
  function b19CutCancel() {
    b19FxReset();
    B19.shake = 0;
    b19OverlayReset();
    if (window.__cutscene) window.__cutscene.active = B19.prevCut;
    B19.cutRole = 0;
  }

  function bossStartCutscene(role) {
    if (B19.phase !== 'idle') return false;
    B19.active = true; B19.phase = 'cut'; B19.cutT = 0; B19.cutRole = role;
    B19.blastT = -1; B19.blast2T = -1; B19.introT = -1; B19.fadeT = -1;
    B19.autoEndT = 0; B19.pollT = 0; B19.shake = 0.35; B19.frame = 0; B19.prog = 0;
    B19.prevCut = !!(window.__cutscene && window.__cutscene.active);
    if (window.__cutscene) window.__cutscene.active = true;     // keeps PETA / props interactions out of the way
    b19FxBuild();
    b19OverlayReset();
    if (role === 1) { try { showToast('…WHAT WAS THAT SOUND?', false); } catch (e) { } }
    return true;
  }

  function b19Blast() {
    B19.blastT = 0; B19.shake = 1.25;
    try { b19FxSpawn(); } catch (e) { }
    bossAudioCall('playSfx', 'explosion');
    b19FlashPlay();
  }

  function b19CutTick(dt) {
    const C = B19, t = (C.cutT += dt);
    if (C.blastT < 0 && t >= B19_BLAST_T) b19Blast();
    if (C.blast2T < 0 && t >= 0.62) { C.blast2T = 1; C.shake = Math.max(C.shake, 0.6); }   // secondary detonations
    if (C.introT < 0 && t >= 0.92) { C.introT = 1; bossAudioCall('playSfx', 'intro'); }
    // decaying camera shake (applied after part_03/part_05 positioned the camera this frame)
    C.shake *= Math.exp(-dt * 1.35);
    if (C.shake > 0.004) {
      const a = C.shake;
      camera.position.x += (Math.random() - 0.5) * 0.11 * a;
      camera.position.y += (Math.random() - 0.5) * 0.085 * a;
      camera.position.z += (Math.random() - 0.5) * 0.07 * a;
      camera.rotateZ((Math.random() - 0.5) * 0.075 * a);
    }
    // hold the player still for the length of the blast (vertical motion untouched)
    player.vx = 0; player.vz = 0;
    // TV bursts into static (drawn after part_13's own TV hook so it wins for that frame; 3 of every 4 frames)
    if ((C.frame++ & 3) !== 3 && typeof hgTvDrawStatic === 'function') {
      try { if (hgTv.on) { hgTvDrawStatic(totalT); hgTvTex.needsUpdate = true; } } catch (e) { }
    }
    b19FxTick(dt, t - B19_BLAST_T);
    if (C.fadeT < 0 && t >= B19_FADE_T) { C.fadeT = 1; b19FadeTo(1, 0.48); }
    if (t >= B19_CUT_DUR) b19CutEnd();
  }

  function b19CutEnd() {
    const role = B19.cutRole;
    B19.cutRole = 0;
    b19FxReset();
    B19.shake = 0;
    if (window.__cutscene) window.__cutscene.active = B19.prevCut;
    // triggerer tells the lobby first, then everybody (triggerer included) enters the arena
    if (role === 1) {
      try {
        if (typeof mpRelay === 'function' && typeof MP !== 'undefined' && MP) mpRelay({ t: 'boss', a: 'start', i: MP.myId || '' });
      } catch (e) { }
    }
    B19.phase = 'arena'; B19.pollT = 0;
    const started = bossStageCall('start');
    B19.autoEndT = started ? 0 : 3.0;      // no boss stage in this build: return to the room after a beat
    bossAudioCall('playMusic', 'music');
    bossVoiceLoopStart();                    // ostrich voice line repeats with 4 s gaps for the whole fight
    b19FadeTo(0, 0.8);
  }

  /* ================================================================================================
     7. COMBO DETECTION (observe only — the original attack/jump handlers still run normally)
     ================================================================================================ */
  function b19NearTV() {
    try { return typeof hgNearTVAt === 'function' ? !!hgNearTVAt(player.x / WORLD_SCALE, player.z / WORLD_SCALE) : false; }
    catch (e) { return false; }
  }
  function b19Eligible() {
    if (!playing || B19.phase !== 'idle' || B19.cd > 0) return false;
    if (typeof hgTv === 'undefined' || !hgTv.on) return false;
    if (!b19NearTV()) return false;
    const st = (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.round) ? FIGHT.round.st : '';
    if (st === 'live' || st === 'countdown') return false;                 // free roam only
    if (seated) return false;
    if (typeof lounge !== 'undefined' && lounge && lounge.on) return false;
    if (FIGHT && (FIGHT.dead || FIGHT.downed)) return false;
    if (FIGHT && FIGHT.finisher && (FIGHT.finisher.active || FIGHT.finisher.cut)) return false;
    if (window.__cutscene && window.__cutscene.active) return false;
    if (window.__bossStage && window.__bossStage.active === true) return false;
    return true;
  }
  function b19Observe(sym) {
    const C = B19;
    if (C.phase !== 'idle' || C.cd > 0 || !b19Eligible()) { if (C.prog) C.prog = 0; return; }
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (C.prog > 0 && now - C.lastMs > B19_WINDOW_MS) C.prog = 0;
    C.lastMs = now;
    if (sym === B19_SEQ[C.prog]) {
      C.prog++;
      if (C.prog >= B19_SEQ.length) { C.prog = 0; bossEasterTrigger(true); }
    } else {
      C.prog = (sym === B19_SEQ[0]) ? 1 : 0;   // wrong input: buffer resets (a fresh LIGHT starts over)
    }
  }
  function bossEasterTrigger(force) {
    if (B19.phase !== 'idle' || B19.active) return false;
    if (!force && !b19Eligible()) return false;
    B19.prog = 0; B19.cd = 0;
    return bossStartCutscene(1);
  }

  // Wrap the two global entry points every input path goes through (desktop mouse/keys + mobile buttons).
  // An input only counts once the original handler really started it (buffered attacks replay later).
  const b19OrigAttack = (typeof triggerAttack === 'function') ? triggerAttack : null;
  if (b19OrigAttack) {
    triggerAttack = function (action) {
      const ac = (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.atk) ? FIGHT.atk.ac : -1;
      const r = b19OrigAttack.apply(this, arguments);
      if (ac >= 0 && FIGHT.atk.ac !== ac) {
        b19Observe(action === 'heavy' ? 2 : (action === undefined || action === null || action === 'light' ? 1 : 0));
      }
      return r;
    };
  }
  const b19OrigJump = (typeof doJump === 'function') ? doJump : null;
  if (b19OrigJump) {
    doJump = function () {
      const was = player.onGround && !seated;
      const r = b19OrigJump.apply(this, arguments);
      if (was && !player.onGround) b19Observe(3);
      return r;
    };
  }
  // keep the debug aliases pointing at the wrappers so scripted input (__room.attack / __room.jump / __fight.attack) counts too
  try {
    if (window.__room) { if (b19OrigAttack) window.__room.attack = triggerAttack; if (b19OrigJump) window.__room.jump = doJump; }
    if (window.__fight && b19OrigAttack) window.__fight.attack = triggerAttack;
  } catch (e) { }

  /* ================================================================================================
     8. MESSAGE ROUTING — same wrap pattern as part_15
     ================================================================================================ */
  const _b19OrigExtra = handleExtraMsg;
  handleExtraMsg = function (d) {
    if (d && d.t === 'boss') { return handleBossMsg(d); }
    return _b19OrigExtra(d);
  };

  /* ================================================================================================
     9. PER-FRAME HOOK (pushed last → runs after applyPose / part_13 TV / part_05 posing)
     ================================================================================================ */
  frameHooks.push(function b19Frame(dt) {
    // combo eligibility cache + 6 s timeout while idle (no allocations)
    if (B19.phase === 'idle') {
      B19.eligible = b19Eligible();
      if (B19.prog) {
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (!B19.eligible || now - B19.lastMs > B19_WINDOW_MS) B19.prog = 0;
      }
    } else {
      B19.eligible = false;
      if (B19.prog) B19.prog = 0;
    }
    if (B19.cd > 0) B19.cd = Math.max(0, B19.cd - dt);
    if (B19.phase === 'cut') { b19CutTick(dt); return; }
    if (B19.phase === 'arena') {
      // if the stage went away on its own (authority win/loss ends part_18 locally without an 'end' packet to self),
      // finish the cleanup and read the outcome from the stage state
      B19.pollT += dt;
      if (B19.pollT >= 0.3) {
        B19.pollT = 0;
        const bs = window.__bossStage;
        if (bs && typeof bs === 'object') {
          let running = true;
          if (typeof bs.active === 'boolean') running = bs.active;
          else if (typeof bs.running === 'boolean') running = bs.running;
          else if (typeof bs.isActive === 'function') { try { running = !!bs.isActive(); } catch (e) { } }
          if (!running) {
            let win = false;
            try { if (typeof bs.state === 'function') { const s = bs.state(); win = !!(s && (s.victory === true || s.victory === 1)); } } catch (e) { }
            bossHandleEnd({ win: win, auto: true });
            return;
          }
        }
      }
      if (B19.autoEndT > 0) { B19.autoEndT -= dt; if (B19.autoEndT <= 0) bossHandleEnd({ win: false, auto: true }); }
    }
  });

  /* ================================================================================================
     10. PUBLIC TEST API
     ================================================================================================ */
  window.__bossEaster = {
    combo: 'light,light,heavy,light,jump',
    trigger: function () { return bossEasterTrigger(true); },   // forced (ignores TV / proximity); still needs phase idle
    state: function () {
      const bs = window.__bossStage;
      return {
        active: B19.active, phase: B19.phase, role: B19.cutRole, cutT: +B19.cutT.toFixed(2),
        progress: B19.prog, combo: 'light,light,heavy,light,jump', step: B19.prog,
        tvOn: !!(typeof hgTv !== 'undefined' && hgTv.on), near: b19NearTV(), eligible: b19Eligible(), playing: !!playing,
        cooldown: +B19.cd.toFixed(2), fights: B19.fights,
        stage: !!(bs && typeof bs.start === 'function'),
        audio: window.__bossAudio.state()
      };
    }
  };
})();
