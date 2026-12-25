/* ================= PART 23 · D4N1GX-48 — THE MONITORVERSE BOSS (spare-room PS4 easter egg) =================
   Trigger (src/part_02c_spareroom.js + src/part_03_player.js):
     1. USE the PlayStation on the spare-room desk wing  -> PS4 powers on (blue LED wakes + blinks, fan/boot cue,
        monitor screen lights up).
     2. PUNCH the monitor (melee hit landing on the screen) -> cracks light up, the screen becomes a vortex and
        SUCKS the local player (and relays the lobby) into the MONITORVERSE stage at world (0, 0, 520).

   Everything lives in this IIFE (like part_18 / part_19). It wraps the shared bindings `inWorld`, `doHit`,
   `handleExtraMsg`, pushes one `frameHooks` callback, and exposes:
       window.__d4Stage  = { active, start(), stop(), state(), cameraBounds(), handleMsg(d), beginSuck() }
       window.__d4Fight  = debug helpers (state, setHp, atk, hurt, skip, sword, kill, damageBoss ...)
       window.__d4Audio  = custom audio slots + WebAudio synth fallback (docs below)

   ---------------------------------------------------------------------------------------------------
   CUSTOM AUDIO — drop files in `cust_audio/` and call at runtime:
       window.__d4Audio.set({ music: 'cust_audio/d4_p1.mp3', phase2: 'cust_audio/d4_p2.mp3', phase3: 'cust_audio/d4_p3.mp3',
                              voice: 'cust_audio/d4_voice.mp3', laser: 'cust_audio/d4_laser.mp3', swatter: 'cust_audio/d4_swatter.mp3',
                              controllers: 'cust_audio/d4_controllers.mp3', printer: 'cust_audio/d4_printer.mp3',
                              explosion: 'cust_audio/d4_explosion.mp3', sword: 'cust_audio/d4_sword.mp3' })
   Slots (URLs relative to the page, empty = built-in synth fallback):
       music (phase-1 loop) · phase2 (printer loop) · phase3 (rage loop) · voice (screech / taunt)
       laser · swatter · controllers · printer (whirr) · explosion · sword (holy chime) + musicVol, sfxVol
   Extra synth-only cues routed through the same player: ps4 (boot chime + fan), crack, suck, land, hurt, pickup.
   API: cfg · set(cfg) · playMusic('music'|'phase2'|'phase3'|false) · stopMusic(fade) · playSfx(key, vol) ·
        stopAll() · state() · slots
   ---------------------------------------------------------------------------------------------------
   PHASES (BOSS_HP_MAX = 6150, HP_P2 = 5000, HP_P3 = 1230, HP_FLOOR = 615). The boss monitor hangs from a ceiling robot arm that
   sweeps/weaves around the arena, spring-tracks the player like a turret, banks into the swing, twitches and recoils;
   hit tests (sphere r 4.0) follow the moving head. The arena has NO visible floor (invisible ground collider only).
   Reveal cutscene (11.2 s): arm unfolds, monitor boots black → static/flicker → brightness ramp → photo glitch-in.
       SUMMON PHASE (PHASE 1)  boss 6150 → 5000 (1150 dmg). 12 summons: 6 Roblox-style 'Guest' avatars + 6 Tung Tung Tung Sahur
                (wooden-log creature with a baseball bat) — both HP 60, melee 6. Boss randomly cycles (1.5–2.5 s gaps):
                ATK1 LASERS (4 corner guns, 4 random lanes/axes with jitter & 3.4 m spacing, 1.15–1.35 s telegraph, 0.8 s
                              beam, 90 dmg = 30 % max HP; at most one lane loosely biased 3–8.5 m off the player, never on them)
                ATK2 FLY SWATTER (red plastic frame + long handle, steel wire mesh, 11×11 wires at 2.6 m pitch → 2.26 m
                              safe squares; floor telegraph lines match the mesh; 1.35 s telegraph, smash, 240 dmg = 80 %)
                ATK3 CONTROLLERS (16 spots, 1.15 s markers, spikes up 0.45 s, 84 dmg = 28 %)
                Player is GIVEN the golden revolver (replenishing ammo) on fight start.
       PHASE 2  cutscene (5 s, camera push to the printer, white/gold flash): a 3D PRINTER descends, powers on and prints
                flag-textured soldiers every 2.7 s (max 12 alive). Kill 12 soldiers → REPAIR MODE: printer takes 400
                damage (no boss attacks) → printer EXPLODES, boss HP drops to 240 (20 %).
       PHASE 3  cutscene (6.2 s, camera orbit): boss throws the wreck away, a tall robot body slams down and the monitor
                remounts + reboots (black → red static → tinted glitch-in). Boss chases + slam-attacks (75 dmg); HP drains
                240 → 120 (10 %) over ~28 s of kiting, never below 10 %. At 10 % the holy sword 'EPSTINIAN ANNIHILATOR'
                spawns; pick it up, one swing kills him. Final: white flash, explosion, fade to WHITE, back to the room.
   VISUALS / JUICE: scrolling binary-rain walls + ceiling (fast), drifting 0/1 data-bit + spark particles, wind streaks,
   CRT grade overlay (#d4-grade: scanlines + cool vignette) + fight-only post tweak through __post (bloom / sat / con /
   vig / CA saved + restored), quake + camera kick + light-flash bursts on laser fire, swatter smash, controller stabs,
   printer explosion, summon deaths, boss hits.

   MULTIPLAYER (compact relay, `t:'d4'`):
       triggerer → all: {a:'start', i:myId}  peers replay the suck cutscene + enter the same stage
       authority (MP.isHost || solo) runs boss AI / minions / printer / HP and broadcasts:
         'atk' {k, l:[[ax,off*10]..], s:[x*10,z*10..]} · 'phase' {p:2|3} · 'hp' {hp} · 'slam' {ph,x,z}
         'mnk' {i} · 'mns' {p:[i,x*10,z*10...]} · 'rep' · 'prt' {hp} · 'solsp' {i,x,z} · 'sls' {p:[i,x*10,z*10...]}
         'solk' {i,k} · 'sw' {x,z} · 'swk' · 'final' {i} · 'end'
       clients → host: 'hitb' {n} (boss dmg) · 'pdm' {n} (printer dmg) · 'hitm' {i,n} (minion dmg) · 'hsol' {i,n} · 'swk'
       Every client tests its OWN player against replayed attacks (same params), so dodging is local & fair.
   ================================================================================================================ */
(() => {
  'use strict';

  const W = window;
  const X = 0, Z = 520;                        // MONITORVERSE stage centre
  const ARENA = 20;                            // walkable half-size
  const BOSS_NAME = 'D4N1GX-48';
  // phase split: 6150 total → phase 1 deals 1150 (down to the phase-2 threshold at 5000), phase-2 pool = 5000,
  // phase 3 starts at 20 % (1230) and drains to the 10 % sword floor (615) over KITE_TIME
  const BOSS_HP_MAX = 6150, HP_P2 = 5000, HP_P3 = 1230, HP_FLOOR = 615;
  const KITE_TIME = 28;                        // seconds to drain the last phase HP down to the sword floor while kiting
  const DMG = { laser: 68, swatter: 180, ctrl: 63, guest: 5, soldier: 5, slam: 56, track: 23, arm: 8 };   // ~25% easier: damage only (timers/mechanics unchanged); applyArmPunch reads DMG.arm directly
  const GUEST_N = 12, GUEST_HP = 60, GUEST_SPD = 0.96;   // phase-1 summons (Guests + Tung Tung Tung Sahur) chase ~20% faster than 0.8
  const SOLDIER_N = 12, SOLDIER_HP = 40, SOLDIER_SPD = 3.15, SOLDIER_CAP = 12, PRINT_EVERY = 0.9, P2_TIME = 30;
  const TRACK_DUR = 8, TRACK_SPD = 2.05, TRACK_R = 1.25;  // phase-1 tracking laser: 8 s, absolute 2.05 m/s (just above walk 2.015, well below sprint 3.315 → sprint/juke outruns it)
  const LASER_WSCHED = [{ tele: 0.65, fire: 0.5, move: 0.3 }, { tele: 0.28, fire: 0.45, move: 0.28 }, { tele: 0.24, fire: 0.48, move: 0 }];
  const ARM_PUNCH_TELE = 0.95, ARM_PUNCH_KNOCK = 0.42;
  const PRINTER_HP = 400;
  const CTRL_N = 16, SW_STEP = 2.6, SW_LINES = 11, SW_HALF = 13, SW_WIRE_HALF = 0.36, SW_EXT = 13.3, LASER_N = 4;
  const PRX = 10, PRZ = -8, PRYAW = -0.9;      // printer local position / yaw
  const PRINTER_SCALE = 2.35;                  // giant 3D printer (≈2.35× the original model)
  const SW_TARGET_MAX = 19.6;                  // swatter target clamp (local arena coords): always reaches the player's cast spot
  const SWX = 0, SWZ = 9;                      // EPSTINIAN ANNIHILATOR spawn spot (local)
  const SPAWN = { x: X, z: Z + 12 };

  const rnd = (a, b) => a + (b - a) * Math.random();
  const smooth = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
  const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;
  const nowMs = () => (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

  /* ================================================================================================
     1. STATE
     ================================================================================================ */
  const D = {
    state: 'idle',        // 'idle' | 'suck' (room cutscene) | 'arena'
    active: false,
    sub: '',              // reveal | p1 | p2cut | p2 | repair | p3cut | rage | sword | duel | final
    t: 0, cutT: 0, cf: 0, phase: 1, hp: BOSS_HP_MAX,
    shake: 0, flashT: 0, saved: null, roomSpot: null,
    atkCd: 3, lastAtk: 0,
    // moving monitor head (world coords, follows the arm tracking)
    hx: X, hy: 5.6, hz: Z - 11.4, armRX: 0, armRZ: 0, armTRX: 0, armTRZ: 0, armVX: 0, armVZ: 0, weaveA: 0.3, orbitA: 0.6, twitchT: 0, glitchT: 0, glitchN: 0, kick: 0, kickR: 0, rumbleT: 0,
    // phase-2 giant arm punch + knock-to-edge + final collapse timers
    armAtk: { ph: 0, t: 0, x: X, z: Z, hit: false, cd: 5.5 },
    knock: null, collapse: 0, cap: -1,
    // ambient particle field
    bitsT: 0,
    // guests
    minions: [],
    // printer / soldiers
    prt: { hp: PRINTER_HP, powered: false, repair: false, spawnCd: 0, killed: 0, alive: 0, panel: 0, sparkT: 0, printK: 0, p2T: 0 },
    soldiers: [],
    // rage boss
    bx: X, bz: Z - 10, byaw: 0, kiteT: 0, slamPh: 0, slamT: 0, slamCd: 1.5, slamX: 0, slamZ: 0, slamHit: false,
    sword: { spawned: false, held: false, t: 0 },
    respawnT: 0,
    // reveal
    pw: 0, armY: 0, bodyY: 0, tint: 0,
    hudSig: '', netT: 0, done: false, dmgFxT: 0,
    suck: { t: 0, prog: -1, snd: false, fadeStarted: false, role: 0 }
  };

  /* ================================================================================================
     2. AUDIO MANAGER — window.__d4Audio (custom url slots + procedural synth fallback)
     ================================================================================================ */
  /* built-in tracks are inlined by build.py as base64 data URLs (window.__D4_AUDIO_B64); fall back to the relative path */
  const d4AudioAsset = (b64key, relPath) => {
    const m = (typeof window !== 'undefined' && window.__D4_AUDIO_B64) || null;
    return (m && typeof m[b64key] === 'string' && m[b64key]) ? m[b64key] : relPath;
  };
  const d4ACfg = {
    music: d4AudioAsset('d4_p1', 'cust_audio/d4_audio/PHASE1_MUSIC.mp3'),
    phase2: d4AudioAsset('d4_p2', 'cust_audio/d4_audio/PHASE2_MUSIC.mp3'),
    phase3: d4AudioAsset('d4_p3', 'cust_audio/d4_audio/PHASE3_MUSIC.mp3'),
    voice: '', laser: '', swatter: '', controllers: '', printer: '', explosion: '', sword: '',
    musicVol: 0.55, sfxVol: 0.9
  };
  // per-track gain: phase 1 & 2 tracks are mastered hotter -> dial them down a little vs phase 3
  const D4_TRACK_GAIN = { music: 0.62, phase2: 0.72, phase3: 1.0 };
  const d4TrackGain = (kind) => (D4_TRACK_GAIN[kind] != null ? D4_TRACK_GAIN[kind] : 1);
  const A4_KEYS = ['music', 'phase2', 'phase3', 'voice', 'laser', 'swatter', 'controllers', 'printer', 'explosion', 'sword'];
  const A4_SYNTH = { voice: 1, laser: 1, swatter: 1, controllers: 1, printer: 1, explosion: 1, sword: 1, ps4: 1, crack: 1, suck: 1 };
  const A4_FB = { land: 'land', hurt: 'hurt', pickup: 'pickup', impact: 'impact', hit: 'hit', shot: 'shot' };
  const D4A = {
    buf: {}, loading: {}, bad: {},
    el: null, elUrl: '', elKey: '', kind: '',
    synth: { on: false, key: '', timer: 0, gain: null, next: 0, step: 0 },
    els: [], bufs: [],
    sfxLast: {}, sfxActive: {}   // per-key rate limiter + tracked-voice counts (see d4SfxAllow)
  };
  /* Per-key SFX rate/concurrency limiter: central gate in d4PlaySfx (covers d4Sfx) plus a gate in
     d4SynthSfx for direct calls. Laser gets a 60 ms floor; tracked buf/el/synth voices cap at 4/key. */
  const D4_SFX_MIN = { laser: 60, explosion: 60, swatter: 50, controllers: 45, voice: 45 };
  const D4_SFX_DUR = { laser: 900, explosion: 1300, swatter: 1600 };
  function d4SfxAllow(key) {
    if (!key) return true;
    const now = nowMs(), min = D4_SFX_MIN[key] != null ? D4_SFX_MIN[key] : 35;
    if (now - (D4A.sfxLast[key] || -1e9) < min) return false;
    if ((D4A.sfxActive[key] || 0) >= 4) return false;
    D4A.sfxLast[key] = now;
    return true;
  }
  function d4SfxTrackStart(key) { if (key) D4A.sfxActive[key] = (D4A.sfxActive[key] || 0) + 1; }
  function d4SfxTrackEnd(key) { if (key) D4A.sfxActive[key] = Math.max(0, (D4A.sfxActive[key] || 1) - 1); }
  const D4_BPM = { music: 128, phase2: 112, phase3: 150 };

  function d4SynthStep(key, step, t) {
    const g = D4A.synth.gain; if (!g) return;
    const s = step % 16, bar = Math.floor(step / 16) % 4;
    if (key === 'music') {
      if (s % 4 === 0) { blip(g, t, 'sine', 150, 42, 0.2, 0.85, 0.002); burst(g, t, 0.03, 0.1, 'lowpass', 800, 180, 0.8); }
      if (s % 4 === 2) burst(g, t, 0.035, 0.085, 'highpass', 7000, 0, 0.7);
      if (s === 4 || s === 12) { burst(g, t, 0.12, 0.26, 'bandpass', 1900, 1300, 0.9); blip(g, t, 'triangle', 220, 150, 0.07, 0.1, 0.002); }
      const r = [55, 55, 65.41, 49][bar];
      if (s & 1) { blip(g, t, 'sawtooth', r * 2, r * 2, 0.12, 0.15, 0.006, 700); blip(g, t, 'square', r * 2, r * 2, 0.1, 0.045, 0.005, 1200); }
      const arp = [0, 7, 12, 15, 12, 7, 3, 7];
      const f2 = r * 4 * Math.pow(2, arp[(s >> 1) % 8] / 12);
      blip(g, t, 'square', f2, f2, 0.09, 0.05, 0.004, 2400);
      if (s === 0) { blip(g, t, 'sawtooth', r, r, 1.2, 0.13, 0.05, 180); blip(g, t, 'sine', r, r, 1.3, 0.17, 0.06); }
    } else if (key === 'phase2') {
      if (s === 0 || s === 3 || s === 8 || s === 11) { burst(g, t, 0.09, 0.28, 'bandpass', 620, 380, 5); blip(g, t, 'triangle', 180, 90, 0.09, 0.15, 0.003); }
      if ((s & 1) === 0) { const f = (bar === 1 ? 58.27 : 49) * ((s & 3) === 0 ? 1 : 1.5); blip(g, t, 'square', f, f, 0.16, 0.12, 0.006, 420); }
      if (s % 4 === 1) burst(g, t, 0.03, 0.065, 'highpass', 6200, 0, 0.8);
      if (s === 8) burst(g, t, 0.25, 0.18, 'bandpass', 1500, 700, 1.0);
      const mel = [0, -1, 7, -1, 10, -1, 12, -1, -1, 7, -1, 5, -1, 3, -1, -1];
      const m = mel[s];
      if (m >= 0) { const f = 220 * Math.pow(2, m / 12); blip(g, t, 'triangle', f, f, 0.2, 0.07, 0.01, 1600); }
    } else {
      if (s % 4 === 0 || s === 7 || s === 15 || ((bar & 1) && s === 10)) { blip(g, t, 'sine', 170, 40, 0.18, 0.9, 0.002); burst(g, t, 0.04, 0.15, 'lowpass', 1400, 200, 0.8); }
      if (s === 4 || s === 12) { burst(g, t, 0.14, 0.32, 'bandpass', 2100, 1200, 0.9); }
      burst(g, t, 0.028, (s & 1) ? 0.05 : 0.08, 'highpass', 7200, 0, 0.7);
      const r = [41.2, 41.2, 43.65, 38.9][bar];
      const oct = [0, 0, 12, 0, 6, 0, 13, 0, 0, 0, 12, 3, 0, 1, 13, 0][s];
      const f = r * Math.pow(2, oct / 12);
      blip(g, t, 'sawtooth', f, f, 0.11, 0.19, 0.006, 520);
      if (s === 0) { blip(g, t, 'sawtooth', r * 2, r * 2, 0.6, 0.06, 0.02, 1400); blip(g, t, 'sawtooth', r * 2.83, r * 2.83, 0.6, 0.045, 0.02, 1400); }
    }
  }
  function d4SynthSchedule() {
    const S = D4A.synth, c = AUDIO.ctx;
    if (!S.on || !c) return;
    const len = 60 / (D4_BPM[S.key] || 128) / 4;
    const now = c.currentTime;
    // Late wake (tab throttling): carry S.next forward by whole steps on its grid (advancing step in sync)
    // instead of resetting it and dropping the beat position; never schedule in the past. The 2 s lookahead
    // absorbs hidden-tab interval throttling (~1 s) — the synth is deliberately NOT stopped on document.hidden.
    if (S.next < now) {
      const missed = Math.floor((now - S.next) / len) + 1;
      S.next += missed * len; S.step += missed;
      if (S.next < now) S.next = now + 0.05;
    }
    let guard = 0;
    while (S.next < now + 2.0 && guard++ < 64) {
      try { d4SynthStep(S.key, S.step, S.next); } catch (e) { }
      S.next += len; S.step++;
    }
  }
  function d4SynthStop() {
    const S = D4A.synth;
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
  function d4SynthStart(key) {
    const c = audioCtx(); if (!c || !AUDIO.ready || !AUDIO.musicBus) return false;
    audioWake(); d4SynthStop();
    const S = D4A.synth;
    try {
      S.gain = c.createGain(); S.gain.gain.value = 0.0001; S.gain.connect(AUDIO.musicBus);
      S.gain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.8 * Math.max(0, d4ACfg.musicVol) * d4TrackGain(S.key)), c.currentTime + 0.4);
    } catch (e) { S.gain = null; return false; }
    S.on = true; S.key = key; S.next = c.currentTime + 0.08; S.step = 0;
    S.timer = setInterval(d4SynthSchedule, 60);
    d4SynthSchedule();
    return true;
  }

  function d4SynthSfx(key, vol, skipGate) {
    const c = audioCtx(); if (!c || !AUDIO.ready || !AUDIO.sfxBus) return false;
    audioWake();
    const t = c.currentTime + 0.012, d = AUDIO.sfxBus, v = Math.max(0, Math.min(2, (+d4ACfg.sfxVol || 0) * (vol == null ? 1 : vol)));
    if (v <= 0) return true;
    if (!skipGate && !d4SfxAllow(key)) return false;
    try {
      if (key === 'voice') {
        burst(d, t, 0.5, 0.32 * v, 'bandpass', 2600, 500, 5);
        blip(d, t, 'sawtooth', 1080, 170, 0.6, 0.24 * v, 0.01, 1500);
        blip(d, t, 'square', 1320, 240, 0.48, 0.11 * v, 0.008, 2100);
        for (let i = 0; i < 5; i++) blip(d, t + 0.06 + i * 0.08, 'sawtooth', 820 - i * 78, 430 - i * 32, 0.065, 0.15 * v, 0.004, 1300);
        blip(d, t + 0.04, 'sawtooth', 118, 62, 0.95, 0.2 * v, 0.02, 300);
        burst(d, t + 0.42, 0.5, 0.18 * v, 'bandpass', 900, 260, 2.4);
      } else if (key === 'laser') {
        // gains clamped (~60% of former) so one volley is strong but not clipping now it plays exactly once
        blip(d, t, 'sawtooth', 180, 920, 0.26, 0.12 * v, 0.01, 2400);
        blip(d, t, 'sine', 240, 1400, 0.26, 0.08 * v, 0.02);
        blip(d, t + 0.26, 'sawtooth', 1900, 160, 0.42, 0.18 * v, 0.004, 3200);
        blip(d, t + 0.26, 'sine', 1100, 70, 0.45, 0.19 * v, 0.004);
        blip(d, t + 0.26, 'square', 2400, 300, 0.3, 0.06 * v, 0.004, 4000);
        burst(d, t + 0.26, 0.55, 0.18 * v, 'highpass', 4200, 1200, 0.8);
        burst(d, t + 0.26, 0.6, 0.12 * v, 'bandpass', 2800, 900, 2.2);
      } else if (key === 'swatter') {
        // low electric hum + crackle buzz (wind-up), layered zap when smashed
        blip(d, t, 'sawtooth', 104, 92, 1.1, 0.16 * v, 0.05, 480);
        blip(d, t, 'square', 52, 46, 1.15, 0.14 * v, 0.08, 300);
        for (let i = 0; i < 9; i++) burst(d, t + i * 0.12, 0.05, 0.1 * v, 'highpass', 5200, 2600, 1.4);
        burst(d, t + 1.08, 0.4, 0.55 * v, 'bandpass', 3600, 700, 1.2);
        blip(d, t + 1.08, 'sine', 130, 34, 0.5, 0.85 * v, 0.002);
        burst(d, t + 1.08, 0.5, 0.45 * v, 'lowpass', 1800, 140, 0.8);
        for (let i = 0; i < 4; i++) blip(d, t + 1.12 + i * 0.05, 'sawtooth', 1900 - i * 260, 300, 0.06, 0.18 * v, 0.003, 2600);
      } else if (key === 'controllers') {
        burst(d, t, 0.34, 0.26 * v, 'bandpass', 280, 2600, 1.6);
        blip(d, t, 'sawtooth', 140, 620, 0.3, 0.18 * v, 0.02, 1400);
        blip(d, t + 0.34, 'square', 420, 130, 0.2, 0.2 * v, 0.003, 1800);
        burst(d, t + 0.34, 0.16, 0.28 * v, 'highpass', 3600, 1800, 1.6);
        blip(d, t + 0.36, 'triangle', 880, 220, 0.16, 0.14 * v, 0.003);
      } else if (key === 'printer') {
        for (let i = 0; i < 4; i++) {
          const tt = t + i * 0.52;
          blip(d, tt, 'sawtooth', 128 + i * 9, 168, 0.48, 0.1 * v, 0.04, 520);
          burst(d, tt, 0.46, 0.12 * v, 'bandpass', 900, 1250, 3.2);
          blip(d, tt, 'triangle', 440 + i * 40, 440 + i * 40, 0.05, 0.06 * v, 0.004, 1600);
        }
        blip(d, t, 'sine', 880, 880, 0.14, 0.1 * v, 0.004); blip(d, t + 0.16, 'sine', 1174.7, 1174.7, 0.2, 0.1 * v, 0.004);
      } else if (key === 'explosion') {
        blip(d, t, 'sine', 96, 24, 0.95, 0.95 * v, 0.002);
        burst(d, t, 0.1, 0.7 * v, 'lowpass', 2600, 300, 0.7);
        burst(d, t, 1.25, 0.8 * v, 'lowpass', 520, 70, 0.8);
        blip(d, t, 'sawtooth', 62, 20, 1.1, 0.3 * v, 0.004, 180);
        blip(d, t + 0.06, 'sine', 52, 30, 0.22, 0.55 * v, 0.004);
        burst(d, t + 0.2, 0.55, 0.42 * v, 'lowpass', 240, 50, 0.9);
        burst(d, t + 0.02, 0.3, 0.22 * v, 'highpass', 3200, 0, 0.7);
        burst(d, t + 0.55, 0.65, 0.26 * v, 'bandpass', 1500, 400, 1.2);
      } else if (key === 'sword') {
        const notes = [587.33, 739.99, 880.0, 1108.73, 1174.66, 1479.98, 1760.0];
        for (let i = 0; i < notes.length; i++) {
          const tt = t + i * 0.085;
          blip(d, tt, 'triangle', notes[i], notes[i], 0.5, 0.16 * v, 0.004, 5200);
          blip(d, tt, 'sine', notes[i] * 2, notes[i] * 2, 0.34, 0.065 * v, 0.004);
          blip(d, tt + 0.02, 'sine', notes[i], notes[i], 0.62, 0.06 * v, 0.01);
        }
        blip(d, t, 'sine', 146.83, 146.83, 1.2, 0.15 * v, 0.05);
        for (let i = 0; i < 5; i++) { const f = 2349.32 + i * 196; blip(d, t + 0.52 + i * 0.055, 'sine', f, f, 0.36, 0.04 * v, 0.002); }
        burst(d, t + 0.6, 0.75, 0.12 * v, 'highpass', 6200, 0, 0.6);
      } else if (key === 'ps4') {
        blip(d, t, 'sine', 587.33, 587.33, 0.16, 0.12 * v, 0.004); blip(d, t + 0.14, 'sine', 880, 880, 0.34, 0.12 * v, 0.004);
        blip(d, t, 'triangle', 293.66, 293.66, 0.5, 0.08 * v, 0.02);
        burst(d, t + 0.1, 1.3, 0.1 * v, 'lowpass', 420, 260, 0.7);
        blip(d, t + 0.1, 'sawtooth', 92, 108, 1.2, 0.035 * v, 0.2, 300);
      } else if (key === 'crack') {
        burst(d, t, 0.05, 0.5 * v, 'highpass', 5200, 2600, 1.2);
        burst(d, t + 0.05, 0.07, 0.4 * v, 'highpass', 4200, 1800, 1.4);
        blip(d, t, 'triangle', 2600, 1400, 0.2, 0.1 * v, 0.002);
        blip(d, t + 0.02, 'sine', 70, 40, 0.3, 0.5 * v, 0.002);
      } else if (key === 'suck') {
        burst(d, t, 1.25, 0.36 * v, 'bandpass', 280, 3200, 2.4);
        blip(d, t, 'sine', 880, 60, 1.3, 0.3 * v, 0.02);
        blip(d, t, 'sawtooth', 440, 40, 1.2, 0.14 * v, 0.05, 900);
        for (let i = 0; i < 6; i++) burst(d, t + i * 0.16, 0.1, 0.12 * v, 'highpass', 3000, 6000, 1.2);
      } else return false;
    } catch (e) { return false; }
    d4SfxTrackStart(key);
    setTimeout(() => { d4SfxTrackEnd(key); }, D4_SFX_DUR[key] || 800);
    return true;
  }

  function d4ElFade(el, target, dur, done) {
    if (!el) return;
    if (el._d4ft) { clearInterval(el._d4ft); el._d4ft = 0; }
    const v0 = el.volume || 0, tgt = Math.max(0, Math.min(1, target));
    if (!(dur > 0.01)) { try { el.volume = tgt; } catch (e) { } if (done) done(); return; }
    const steps = Math.max(1, Math.round(dur / 0.03)); let i = 0;
    el._d4ft = setInterval(() => {
      i++; const k = Math.min(1, i / steps);
      try { el.volume = Math.max(0, Math.min(1, v0 + (tgt - v0) * k)); } catch (e) { }
      if (k >= 1) { clearInterval(el._d4ft); el._d4ft = 0; if (done) done(); }
    }, 30);
  }
  function d4BufGet(key, url) {
    const B = D4A.buf, cur = B[key];
    if (cur && cur.url === url) return cur.buf;
    if (D4A.loading[key] === url || D4A.bad[key] === url) return null;
    const c = audioCtx(); if (!c || !AUDIO.ready || typeof fetch !== 'function') return null;
    D4A.loading[key] = url;
    try {
      fetch(url).then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
        .then((ab) => new Promise((res, rej) => { try { c.decodeAudioData(ab, res, rej); } catch (e) { rej(e); } }))
        .then((b) => { B[key] = { url: url, buf: b }; D4A.loading[key] = ''; })
        .catch(() => { D4A.bad[key] = url; D4A.loading[key] = ''; });
    } catch (e) { D4A.bad[key] = url; D4A.loading[key] = ''; return null; }
    return null;
  }
  function d4PlayBuf(key, buf, vol) {
    const c = AUDIO.ctx; if (!c || !AUDIO.ready || !AUDIO.sfxBus || !buf) return false;
    try {
      const src = c.createBufferSource(); src.buffer = buf;
      const g = c.createGain(); g.gain.value = Math.max(0, Math.min(2, (+d4ACfg.sfxVol || 0) * (vol == null ? 1 : vol)));
      src.connect(g); g.connect(AUDIO.sfxBus);
      src.onended = () => { try { src.disconnect(); g.disconnect(); } catch (e) { } const i = D4A.bufs.indexOf(src); if (i >= 0) D4A.bufs.splice(i, 1); d4SfxTrackEnd(key); };
      D4A.bufs.push(src); src.start(0); d4SfxTrackStart(key); return true;
    } catch (e) { return false; }
  }
  function d4PlayEl(key, url, vol) {
    let el; try { el = new Audio(); } catch (e) { return false; }
    el.preload = 'auto'; el.src = url; el.volume = Math.max(0, Math.min(1, (+d4ACfg.sfxVol || 0) * (vol == null ? 1 : vol)));
    const rec = { el: el, key: key }; D4A.els.push(rec); d4SfxTrackStart(key);
    if (D4A.els.length > 8) { const old = D4A.els.shift(); if (old && !old._d4rel) { old._d4rel = true; d4SfxTrackEnd(old.key); } try { old.el.pause(); } catch (e) { } }
    const drop = () => { const i = D4A.els.indexOf(rec); if (i >= 0) D4A.els.splice(i, 1); if (!rec._d4rel) { rec._d4rel = true; d4SfxTrackEnd(rec.key); } };
    let fell = false;
    const fb = () => { if (fell) return; fell = true; drop(); if (A4_SYNTH[key] === 1) d4SynthSfx(key, vol, true); };
    el.addEventListener('ended', drop); el.addEventListener('error', fb);
    try { const p = el.play(); if (p && p.catch) p.catch(() => { if (el.error) fb(); }); } catch (e) { fb(); }
    return true;
  }
  function d4StopMusic(fade) {
    const f = fade == null ? 0.2 : fade;
    D4A.elKey = ''; D4A.kind = '';
    const el = D4A.el; D4A.el = null; D4A.elUrl = '';
    if (el) {
      if (f > 0.01) d4ElFade(el, 0, f, () => { try { el.pause(); } catch (e) { } });
      else { if (el._d4ft) { clearInterval(el._d4ft); el._d4ft = 0; } try { el.pause(); } catch (e) { } }
    }
    d4SynthStop();
    return true;
  }
  function d4PlayMusic(kind, force) {
    if (kind === undefined || kind === null || kind === '' || kind === false || kind === 'stop' || kind === 'off') return d4StopMusic(0.25);
    if (kind !== 'music' && kind !== 'phase2' && kind !== 'phase3') return false;
    const url = (typeof d4ACfg[kind] === 'string') ? d4ACfg[kind].trim() : '';
    if (!url) {
      if (!force && D4A.kind === 'synth' && D4A.synth.on && D4A.synth.key === kind) { D4A.elKey = kind; return true; }
      d4StopMusic(0.35);
      D4A.elKey = kind;
      D4A.kind = d4SynthStart(kind) ? 'synth' : '';
      return D4A.kind === 'synth';
    }
    if (!force && D4A.kind === 'el' && D4A.el && !D4A.el._dead && D4A.elUrl === url) {
      D4A.elKey = kind; if (D4A.synth.on) d4SynthStop();
      if (D4A.el.paused) { try { const p = D4A.el.play(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
      return true;
    }
    d4StopMusic(0.35);
    D4A.elKey = kind;
    let el; try { el = new Audio(); } catch (e) { el = null; }
    if (!el) { D4A.kind = d4SynthStart(kind) ? 'synth' : ''; return D4A.kind === 'synth'; }
    try { el.setAttribute('playsinline', ''); } catch (e) { }
    el.preload = 'auto'; el.loop = true; el.volume = 0;
    let fell = false;
    const fb = () => {
      if (fell) return; fell = true; el._dead = true;
      if (D4A.el !== el) return;
      try { el.pause(); } catch (e) { }
      D4A.el = null; D4A.elUrl = '';
      if (D4A.elKey === kind) D4A.kind = d4SynthStart(kind) ? 'synth' : '';
    };
    el._err = fb; el.addEventListener('error', fb); el.src = url;
    D4A.el = el; D4A.kind = 'el'; D4A.elUrl = url;
    try { const p = el.play(); if (p && p.catch) p.catch(() => { if (el.error) fb(); }); } catch (e) { fb(); }
    d4ElFade(el, Math.max(0, Math.min(1, (+d4ACfg.musicVol || 0) * d4TrackGain(kind))), 0.4);
    return true;
  }
  function d4PlaySfx(key, vol) {
    if (!key || typeof key !== 'string') return false;
    if (key === 'music' || key === 'phase2' || key === 'phase3') return d4PlayMusic(key);
    if (!d4SfxAllow(key)) return false;   // central per-key limiter (also covers the d4Sfx wrapper)
    const g = (typeof vol === 'number' && isFinite(vol) && vol >= 0) ? Math.min(2, vol) : 1;
    const known = A4_SYNTH[key] === 1;
    const url = (typeof d4ACfg[key] === 'string') ? d4ACfg[key].trim() : '';
    if (!url) {
      if (known) return d4SynthSfx(key, g, true);
      const fb = A4_FB[key];
      if (fb && typeof sfx === 'function') { try { sfx(fb, g); return true; } catch (e) { } }
      return false;
    }
    const b = d4BufGet(key, url);
    if (b && d4PlayBuf(key, b, g)) return true;
    if (d4PlayEl(key, url, g)) return true;
    return known ? d4SynthSfx(key, g, true) : false;
  }
  function d4StopAll() {
    d4StopMusic(0.05);
    for (let i = D4A.els.length - 1; i >= 0; i--) { try { D4A.els[i].el.pause(); D4A.els[i].el.removeAttribute('src'); } catch (e) { } }
    D4A.els.length = 0;
    for (let i = D4A.bufs.length - 1; i >= 0; i--) { try { D4A.bufs[i].stop(); } catch (e) { } }
    D4A.bufs.length = 0;
    D4A.sfxActive = {};
    return true;
  }
  function d4AudioSet(cfg) {
    if (!cfg || typeof cfg !== 'object') return d4ACfg;
    let mus = false;
    for (let i = 0; i < A4_KEYS.length; i++) {
      const k = A4_KEYS[i];
      if (typeof cfg[k] === 'string' && cfg[k] !== d4ACfg[k]) {
        d4ACfg[k] = cfg[k]; delete D4A.buf[k]; delete D4A.bad[k]; delete D4A.loading[k];
        if (k === 'music' || k === 'phase2' || k === 'phase3') mus = true;
      }
    }
    if (typeof cfg.musicVol === 'number' && isFinite(cfg.musicVol)) d4ACfg.musicVol = Math.max(0, Math.min(1, cfg.musicVol));
    if (typeof cfg.sfxVol === 'number' && isFinite(cfg.sfxVol)) d4ACfg.sfxVol = Math.max(0, Math.min(2, cfg.sfxVol));
    if (D4A.el && !D4A.el._d4ft) { try { D4A.el.volume = Math.max(0, Math.min(1, d4ACfg.musicVol * d4TrackGain(D4A.elKey))); } catch (e) { } }
    if (D4A.synth.on && D4A.synth.gain && AUDIO.ctx) { try { D4A.synth.gain.gain.setTargetAtTime(Math.max(0.0002, 0.8 * d4ACfg.musicVol * d4TrackGain(D4A.synth.key)), AUDIO.ctx.currentTime, 0.06); } catch (e) { } }
    if (mus && (D4A.elKey === 'music' || D4A.elKey === 'phase2' || D4A.elKey === 'phase3')) { const k = D4A.elKey; d4StopMusic(0.05); d4PlayMusic(k, true); }
    return d4ACfg;
  }
  function d4AudioState() {
    const urls = {};
    for (let i = 0; i < A4_KEYS.length; i++) urls[A4_KEYS[i]] = !!(typeof d4ACfg[A4_KEYS[i]] === 'string' && d4ACfg[A4_KEYS[i]].trim());
    return {
      musicKey: D4A.elKey || '', musicKind: D4A.kind || '', musicUrl: D4A.elUrl || '', el: !!D4A.el, synth: !!D4A.synth.on,
      synthKey: D4A.synth.key || '', sfxEls: D4A.els.length, sfxBufs: D4A.bufs.length, urls: urls, musicVol: d4ACfg.musicVol, sfxVol: d4ACfg.sfxVol,
      ctx: !!(AUDIO.ctx && AUDIO.ready)
    };
  }
  W.__d4Audio = { cfg: d4ACfg, set: d4AudioSet, playMusic: d4PlayMusic, stopMusic: d4StopMusic, playSfx: d4PlaySfx, stopAll: d4StopAll, state: d4AudioState, slots: A4_KEYS.slice() };

  function d4Sfx(key, vol) { try { if (typeof audioWake === 'function') audioWake(); if (typeof audioCtx === 'function') audioCtx(); return W.__d4Audio.playSfx(key, vol); } catch (e) { return false; } }
  function d4Music(kind) { try { if (typeof audioWake === 'function') audioWake(); if (typeof audioCtx === 'function') audioCtx(); return W.__d4Audio.playMusic(kind); } catch (e) { return false; } }
  function d4Toast(txt, rare, crit) { try { if (typeof showToast === 'function') showToast(txt, rare, crit); } catch (e) { } }
  function isAuth() {
    if (typeof MP === 'undefined' || !MP) return true;
    if (MP.isHost) return true;
    try { if (typeof mpNetActive === 'function' && !mpNetActive()) return true; } catch (e) { }
    return false;
  }
  function bcast(msg) { try { if (typeof mpRelay === 'function' && typeof mpNetActive === 'function' && mpNetActive()) mpRelay(msg, null); } catch (e) { } }
  function toHost(msg) { try { if (typeof MP !== 'undefined' && MP && MP.hostConn && MP.hostConn.open) MP.hostConn.send(msg); } catch (e) { } }

  /* ================================================================================================
     3. DOM — overlays (flash / fade) + boss HUD
     ================================================================================================ */
  const D4_FLASH = document.createElement('div'); D4_FLASH.id = 'd4-flash';
  D4_FLASH.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:8;will-change:opacity;background:radial-gradient(ellipse at 50% 50%,#ffffff 0%,#dff4ff 42%,#8fd4ff 100%)';
  const D4_FADE = document.createElement('div'); D4_FADE.id = 'd4-fade';
  D4_FADE.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:9;background:#000;will-change:opacity';
  try { ui.appendChild(D4_FLASH); ui.appendChild(D4_FADE); } catch (e) { }
  /* cinematic letterbox bars + caption line (shown only during D4N1GX cutscenes) */
  const D4_CINE = document.createElement('div'); D4_CINE.id = 'd4-cine';
  D4_CINE.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:24;opacity:0;visibility:hidden;transition:opacity .4s ease,visibility .4s ease';
  D4_CINE.innerHTML = '<div class="d4-bar d4-bar-t" style="position:absolute;left:0;right:0;top:0;height:9vh;background:#000;transform:translateY(-101%);transition:transform .55s cubic-bezier(.2,.8,.2,1)"></div>' +
    '<div class="d4-bar d4-bar-b" style="position:absolute;left:0;right:0;bottom:0;height:9vh;background:#000;transform:translateY(101%);transition:transform .55s cubic-bezier(.2,.8,.2,1)"></div>' +
    '<div id="d4-cap" style="position:absolute;left:50%;bottom:11.5vh;transform:translateX(-50%);width:86vw;text-align:center;font:700 clamp(12px,1.55vw,20px)/1.4 Consolas,\'Segoe UI\',monospace;letter-spacing:.18em;color:#dff4ff;text-shadow:0 0 18px rgba(80,180,255,.95),0 2px 8px #000;opacity:0;transition:opacity .35s ease"></div>';
  try { document.body.appendChild(D4_CINE); } catch (e) { }
  function cineShow(on) {
    if (!D4_CINE) return;
    D4_CINE.style.opacity = on ? '1' : '0';
    D4_CINE.style.visibility = on ? 'visible' : 'hidden';
    const ts = D4_CINE.querySelectorAll('.d4-bar');
    for (let i = 0; i < ts.length; i++) ts[i].style.transform = on ? 'translateY(0)' : (i === 0 ? 'translateY(-101%)' : 'translateY(101%)');
    if (!on) { const c = D4_CINE.querySelector('#d4-cap'); if (c) c.style.opacity = '0'; }
  }
  function cineCap(idx, txt, col) {
    if (D.cap === idx) return; D.cap = idx;
    const c = D4_CINE && D4_CINE.querySelector('#d4-cap'); if (!c) return;
    if (!txt) { c.style.opacity = '0'; return; }
    c.textContent = txt; c.style.color = col || '#dff4ff';
    c.style.opacity = '0'; void c.offsetWidth; c.style.opacity = '1';
  }
  function cineReset() { D.cap = -1; const c = D4_CINE && D4_CINE.querySelector('#d4-cap'); if (c) { c.style.opacity = '0'; c.textContent = ''; } }
  /* fight-only fullscreen grade overlay (cool teal/blue vignette + CRT scanlines) — independent of the post chain so it also works in ?low=1 */
  const D4_GRADE = document.createElement('div'); D4_GRADE.id = 'd4-grade';
  D4_GRADE.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:0;transition:opacity .5s ease;will-change:opacity;' +
    'background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 40%,rgba(2,10,26,0.62) 100%),repeating-linear-gradient(0deg,rgba(0,0,0,0.20) 0px,rgba(0,0,0,0.20) 1px,rgba(0,0,0,0) 1px,rgba(0,0,0,0) 3px),linear-gradient(180deg,rgba(50,140,255,0.10),rgba(8,36,86,0.08))';
  try { ui.insertBefore(D4_GRADE, D4_FLASH); } catch (e) { }
  /* punchier fight-only post grade via the existing __post chain (saved + restored around the stage) */
  const D4_POST = { saved: false, bloom: 0, radius: 0, thresh: 0, u: {} };
  function stagePost(on) {
    try {
      const P = W.__post; if (!P) return;
      const fp = P.final && P.final.uniforms, bp = P.bloom;
      if (on) {
        if (!D4_POST.saved) {
          D4_POST.saved = true;
          if (bp) { D4_POST.bloom = bp.strength; D4_POST.radius = bp.radius; D4_POST.thresh = bp.threshold; }
          if (fp && fp.uSat) D4_POST.u = { uSat: fp.uSat.value, uCon: fp.uCon.value, uVig: fp.uVig.value, uCA: fp.uCA.value, uExp: fp.uExp.value };
        }
        // lower bloom than the room so the neon screens, beams and particles stay readable instead of washing out
        if (bp) { bp.strength = Math.min(bp.strength, 0.34); bp.threshold = Math.max(bp.threshold, 0.86); bp.radius = Math.min(bp.radius, 0.52); }
        if (fp && fp.uSat) { fp.uSat.value = 1.18; fp.uCon.value = 1.16; fp.uVig.value = 0.46; fp.uCA.value = 0.0012; fp.uExp.value = 1.0; }
      } else if (D4_POST.saved) {
        D4_POST.saved = false;
        if (bp) { bp.strength = D4_POST.bloom; bp.radius = D4_POST.radius; bp.threshold = D4_POST.thresh; }
        if (fp && fp.uSat && D4_POST.u.uSat !== undefined) { fp.uSat.value = D4_POST.u.uSat; fp.uCon.value = D4_POST.u.uCon; fp.uVig.value = D4_POST.u.uVig; fp.uCA.value = D4_POST.u.uCA; fp.uExp.value = D4_POST.u.uExp; }
      }
    } catch (e) { }
  }
  let d4FadeAnim = null, d4FlashAnim = null, d4FadeVal = 0;
  function d4FadeTo(to, dur, color) {
    const el = D4_FADE; if (!el) return;
    if (color) el.style.background = color;
    const from = d4FadeVal; d4FadeVal = to;
    if (el.animate) {
      try {
        if (d4FadeAnim) d4FadeAnim.cancel();
        d4FadeAnim = el.animate([{ opacity: from }, { opacity: to }], { duration: Math.max(1, dur * 1000), fill: 'forwards', easing: 'ease-in-out' });
        return;
      } catch (e) { }
    }
    el.style.opacity = String(to);
  }
  function d4FadeReset() { d4FadeVal = 0; if (D4_FADE) { if (d4FadeAnim) { try { d4FadeAnim.cancel(); } catch (e) { } d4FadeAnim = null; } D4_FADE.style.opacity = '0'; } }
  function d4FlashPlay(col, dur) {
    const el = D4_FLASH; if (!el) return;
    if (col) el.style.background = col;
    if (el.animate) {
      try {
        if (d4FlashAnim) d4FlashAnim.cancel();
        d4FlashAnim = el.animate([{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 0.72, offset: 0.22 }, { opacity: 0.3, offset: 0.55 }, { opacity: 0, offset: 1 }], { duration: dur || 700, easing: 'ease-out', fill: 'none' });
        el.style.opacity = '0';
        return;
      } catch (e) { }
    }
    el.style.opacity = '0.85'; setTimeout(() => { try { el.style.opacity = '0'; } catch (e) { } }, 350);
  }

  let hudEls = null, hudStyle = null, hudPrtShow = false;
  function buildHud() {
    if (hudEls) return;
    if (!hudStyle) {
      hudStyle = document.createElement('style'); hudStyle.id = 'd4-style';
      hudStyle.textContent =
        '#d4-hud{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top,0px));transform:translate(-50%,-14px);width:min(700px,88vw);z-index:25;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .3s ease,transform .3s ease;font-family:"Segoe UI",Arial,sans-serif}' +
        '#d4-hud.show{opacity:1;visibility:visible;transform:translate(-50%,0)}' +
        '#d4-hud .dh-head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6px;padding:0 4px}' +
        '#d4-hud .dh-name{font-size:clamp(18px,3.2vw,30px);font-weight:900;line-height:1;letter-spacing:.16em;color:#dff4ff;text-shadow:0 0 16px rgba(80,180,255,.95),0 2px 6px rgba(0,0,0,.9)}' +
        '#d4-hud .dh-phase{font-size:11px;font-weight:800;line-height:1;letter-spacing:.16em;padding:5px 10px;border-radius:99px;background:rgba(40,140,255,.22);border:1px solid rgba(111,203,255,.65);color:#a9dcff}' +
        '#d4-hud.phase2 .dh-phase{background:rgba(255,180,60,.22);border-color:#ffc860;color:#ffe1a0}' +
        '#d4-hud.phase3 .dh-phase{background:rgba(255,50,40,.4);border-color:#ff6a55;color:#fff;box-shadow:0 0 16px rgba(255,70,50,.9);animation:d4pulse .45s ease-in-out infinite alternate}' +
        '#d4-hud .dh-bar{position:relative;height:20px;border-radius:6px;background:rgba(4,10,20,.82);border:1px solid rgba(111,203,255,.55);box-shadow:0 0 0 1px rgba(0,0,0,.6),0 6px 22px rgba(0,0,0,.55),inset 0 0 12px rgba(0,0,0,.85);overflow:hidden}' +
        '#d4-hud .dh-bar i{display:block;height:100%;width:100%;background:linear-gradient(180deg,#a9e6ff 0%,#3f9dff 45%,#1446b8 100%);box-shadow:inset 0 0 18px rgba(110,200,255,.8);transition:width .22s cubic-bezier(.2,.8,.2,1)}' +
        '#d4-hud.phase2 .dh-bar i{background:linear-gradient(180deg,#ffe7a0 0%,#ffb340 45%,#b8640a 100%)}' +
        '#d4-hud.phase3 .dh-bar i{background:linear-gradient(180deg,#ffb0a0 0%,#ff4a35 45%,#9c1108 100%)}' +
        '#d4-hud .dh-mid{position:absolute;left:50%;top:0;bottom:0;width:2px;background:rgba(255,255,255,.4)}' +
        '#d4-hud .dh-low{position:absolute;left:10%;top:0;bottom:0;width:2px;background:rgba(255,220,120,.65)}' +
        '#d4-hud .dh-foot{display:flex;justify-content:space-between;margin-top:6px;padding:0 4px;font-size:11px;font-weight:700;line-height:1;letter-spacing:.14em}' +
        '#d4-hud .dh-info{color:#9fd6ff}' +
        '#d4-hud.phase2 .dh-info{color:#ffe1a0}' +
        '#d4-hud.phase3 .dh-info{color:#ffb0a0}' +
        '#d4-hud .dh-num{color:#dff1ff;opacity:.9;font-variant-numeric:tabular-nums}' +
        '#d4-hud .dh-prt{display:none;margin-top:8px;padding:0 4px}' +
        '#d4-hud .dh-prt.show{display:block}' +
        '#d4-hud .dh-prt-l{font-size:10px;font-weight:800;letter-spacing:.16em;color:#ffcf6a;margin-bottom:3px;text-shadow:0 1px 4px #000}' +
        '#d4-hud .dh-prt-b{position:relative;height:12px;border-radius:4px;background:rgba(20,10,4,.82);border:1px solid rgba(255,180,80,.6);overflow:hidden}' +
        '#d4-hud .dh-prt-b i{display:block;height:100%;width:100%;background:linear-gradient(180deg,#ffe08a,#ff9a2e 55%,#b8460a);transition:width .2s}' +
        '@keyframes d4pulse{from{transform:scale(1)}to{transform:scale(1.08)}}' +
        'body.d4-active #minimap{display:none!important}';
      document.head.appendChild(hudStyle);
    }
    const el = document.createElement('div'); el.id = 'd4-hud';
    el.innerHTML = '<div class="dh-head"><span class="dh-name">D4N1GX-48</span><span class="dh-phase" id="d4-phase">PHASE I · SUMMON PHASE</span></div>' +
      '<div class="dh-bar"><i id="d4-hp-fill"></i><b class="dh-mid"></b><b class="dh-low"></b></div>' +
      '<div class="dh-foot"><span class="dh-info" id="d4-info">SUMMONS LEFT: 12</span><span class="dh-num" id="d4-hp-num">' + BOSS_HP_MAX + ' / ' + BOSS_HP_MAX + '</span></div>' +
      '<div class="dh-prt" id="d4-prt"><div class="dh-prt-l" id="d4-prt-l">3D PRINTER · RESUPPLY MODE</div><div class="dh-prt-b"><i id="d4-prt-fill"></i></div></div>';
    (typeof ui !== 'undefined' && ui ? ui : document.body).appendChild(el);
    const midEl = el.querySelector('.dh-mid'); if (midEl) midEl.style.left = (HP_P2 / BOSS_HP_MAX * 100).toFixed(1) + '%';
    hudEls = { root: el, fill: el.querySelector('#d4-hp-fill'), num: el.querySelector('#d4-hp-num'), phase: el.querySelector('#d4-phase'), info: el.querySelector('#d4-info'), prt: el.querySelector('#d4-prt'), prtFill: el.querySelector('#d4-prt-fill'), prtL: el.querySelector('#d4-prt-l') };
    D.hudSig = '';
  }
  function hudDirty() { D.hudSig = ''; }
  function showHud(on) { if (hudEls && hudEls.root) hudEls.root.classList.toggle('show', !!on); }
  function infoText(k) {
    const s = D.sub;
    if (s === 'p2' || s === 'p2cut') return 'RESUPPLY IN ' + Math.max(0, Math.ceil(P2_TIME - D.prt.p2T)) + 's';
    if (s === 'repair') return 'PRINTER IN RESUPPLY MODE — DESTROY IT';
    if (s === 'p3cut') return 'PHASE III';
    if (s === 'rage' || s === 'sword') return 'SURVIVE — HE IS CRACKING (' + Math.floor(D.kiteT) + 's)';
    if (s === 'duel') return 'EPSTINIAN ANNIHILATOR — ONE SWING';
    if (s === 'final') return 'D4N1GX-48 DELETED';
    if (s === 'reveal') return 'MONITORVERSE';
    let n = 0; for (let i = 0; i < D.minions.length; i++) if (D.minions[i].on) n++;
    return 'SUMMONS LEFT: ' + n;
  }
  function syncHud() {
    if (!hudEls) return;
    const prtHp = Math.max(0, Math.round(D.prt.hp));
    const sig = Math.round(D.hp) + '|' + D.phase + '|' + D.sub + '|' + infoText(1) + '|' + (D.prt.repair ? prtHp : -1);
    if (sig === D.hudSig) return;
    D.hudSig = sig;
    const pc = Math.max(0, Math.min(100, D.hp / BOSS_HP_MAX * 100));
    hudEls.fill.style.width = pc.toFixed(1) + '%';
    hudEls.num.textContent = Math.max(0, Math.round(D.hp)) + ' / ' + BOSS_HP_MAX;
    hudEls.phase.textContent = D.phase === 3 ? 'PHASE III · RAGE' : (D.phase === 2 ? 'PHASE II · THE PRINTER' : 'PHASE I · SUMMON PHASE');
    hudEls.info.textContent = infoText();
    hudEls.root.classList.toggle('phase2', D.phase === 2);
    hudEls.root.classList.toggle('phase3', D.phase === 3);
    const ps = !!D.prt.repair && D.sub === 'repair';
    if (ps !== hudPrtShow) { hudPrtShow = ps; if (hudEls.prt) hudEls.prt.classList.toggle('show', ps); }
    if (ps) { hudEls.prtFill.style.width = Math.max(0, Math.min(100, D.prt.hp / PRINTER_HP * 100)).toFixed(1) + '%'; hudEls.prtL.textContent = '3D PRINTER · RESUPPLY MODE — ' + prtHp + ' / ' + PRINTER_HP; }
  }

  /* ================================================================================================
     4. SCENE ASSETS (built once in prewarm; hidden until the stage is active)
     ================================================================================================ */
  let stageG = null, armG = null, head1 = null, bodyRig = null, head2 = null, lights = null;
  let screenMat = null, scanMat = null, staticMat = null, scanTex = null, staticTex = null, binMats = [], gridMat = null;
  let faceTex = null, faceReady = null, faceFallback = false, _cableG = null, _lookV = null, _aimQ = null;
  let printerG = null, printerRefs = null;
  let swordG = null, swordRefs = null, swordLight = null, fxLight = null, bossLight = null;
  let turrets = [], beams = [], laneTele = [], swatterG = null, swatterRefs = null, hazardG = null, hazardMat = null, trackRefs = null;
  let ctrlPool = [], ctrlMarkPool = [], ctrlMarkMat = null, slamRing = null;
  let punchArmG = null, punchRefs = null, debrisPool = [];
  let stageCols = [], built = false, actorsBuilt = false, fxBuilt = false;

  // shared FX pool (additive sprites + points)
  const FXS = [];
  const PTS = { n: 64, pos: null, vel: null, life: null, pts: null, mat: null };
  let glowTex = null;

  const D4_STYLE = {
    dark: null, darker: null, metal: null, cyan: null, red: null, white: null, gold: null, glowCyan: null, glowRed: null, glowGold: null, glowWhite: null
  };

  function tagMat(text, color, size) {
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 112; const g = cv.getContext('2d');
    g.clearRect(0, 0, 640, 112);
    g.fillStyle = 'rgba(4,8,16,0.72)'; g.beginPath(); g.roundRect(8, 18, 624, 76, 24); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 3; g.stroke();
    g.font = '800 ' + (size || 52) + 'px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = color || '#ffffff'; g.fillText(text, 320, 58);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding;
    return new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  }

  /* ---- textures ---- */
  function makeBinTex() {
    const t = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#02060f'; g.fillRect(0, 0, w, h);
      const cols = 10, rows = 18, cw = w / cols, rh = h / rows;
      for (let c = 0; c < cols; c++) {
        // faint column glow
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, 'rgba(60,150,230,0.16)'); gr.addColorStop(1, 'rgba(20,70,140,0.05)');
        g.fillStyle = gr; g.fillRect(c * cw + 2, 0, cw - 4, h);
        for (let r = 0; r < rows; r++) {
          const ch = Math.random() < 0.5 ? '0' : '1';
          const a = 0.22 + Math.random() * 0.78;
          const isHead = r === 0 || Math.random() < 0.12;
          g.fillStyle = isHead ? 'rgba(225,246,255,' + a.toFixed(2) + ')' : 'rgba(111,203,255,' + (a * 0.85).toFixed(2) + ')';
          if (isHead) { g.shadowColor = '#6fcbff'; g.shadowBlur = 10; } else { g.shadowBlur = 0; }
          g.font = '700 ' + Math.floor(rh * 0.82) + 'px Consolas,"Courier New",monospace';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(ch, c * cw + cw / 2, r * rh + rh / 2);
        }
      }
      g.shadowBlur = 0;
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }
  function makeGridTex() {
    const t = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#04080f'; g.fillRect(0, 0, w, h);
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, 'rgba(20,60,110,0.35)'); bg.addColorStop(0.5, 'rgba(6,16,30,0.1)'); bg.addColorStop(1, 'rgba(30,90,160,0.25)');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      const cell = 64;
      for (let i = 0; i <= 8; i++) {
        const p = i * cell;
        g.strokeStyle = i % 2 === 0 ? 'rgba(90,180,255,0.95)' : 'rgba(60,130,220,0.45)';
        g.lineWidth = i % 2 === 0 ? 3 : 1.5;
        g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke();
        g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke();
      }
      // bright node glints at major intersections
      for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
        g.fillStyle = 'rgba(170,225,255,0.9)';
        g.beginPath(); g.arc(i * cell * 2, j * cell * 2, 3.2, 0, Math.PI * 2); g.fill();
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9);
    return t;
  }
  function makeScanTex() {
    const t = canvasTex(64, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) {
        g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(0, y, w, 2);
        g.fillStyle = 'rgba(160,220,255,0.10)'; g.fillRect(0, y + 2, w, 1);
      }
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.12, 'rgba(0,0,0,0)'); gr.addColorStop(0.88, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  function makeStaticTex() {
    const t = canvasTex(128, 128, (g, w, h) => {
      const im = g.createImageData(w, h); const d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.random() < 0.5 ? 0 : Math.floor(Math.random() * 255);
        d[i] = v * 0.75; d[i + 1] = v * 0.9; d[i + 2] = v; d[i + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      for (let y = 0; y < h; y += 6) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, w, 2); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  function makeFaceTexFallback() {
    return canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#0b1a2a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f2c53d'; g.beginPath(); g.arc(256, 256, 170, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(196, 220, 20, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(316, 220, 20, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#111'; g.lineWidth = 16; g.beginPath(); g.arc(256, 290, 84, 0.2, Math.PI - 0.2); g.stroke();
      g.fillStyle = 'rgba(111,203,255,0.35)'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
    });
  }
  function flagCanvas(g, w, h) {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0038b8';
    const sw = Math.round(h * 0.13);
    g.fillRect(0, Math.round(h * 0.11), w, sw);
    g.fillRect(0, Math.round(h * 0.76), w, sw);
    const cx = w / 2, cy = h / 2, R = h * 0.26, r = R * 0.40;
    g.strokeStyle = '#0038b8'; g.lineWidth = Math.max(4, h * 0.035); g.lineJoin = 'miter';
    for (let tri = 0; tri < 2; tri++) {
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + tri * Math.PI + i * (Math.PI * 2 / 3);
        const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath(); g.stroke();
    }
    g.lineWidth = 2; g.strokeStyle = 'rgba(0,56,184,0.5)';
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  }
  function makeGuestFaceTex() {
    const t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#f2c53d'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(120,88,10,0.35)'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#141414';
      g.beginPath(); g.ellipse(88, 104, 17, 26, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(168, 104, 17, 26, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#141414'; g.lineWidth = 15; g.lineCap = 'round';
      g.beginPath(); g.arc(128, 132, 62, 0.28, Math.PI - 0.28); g.stroke();
    });
    return t;
  }
  function makeGuestShirtTex(col, dark) {
    const t = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = col; g.fillRect(0, 0, w, h);
      g.fillStyle = dark; g.fillRect(0, 0, w, 34);
      g.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 6; i++) g.fillRect(0, 60 + i * 32, w, 6);
      g.fillStyle = 'rgba(255,255,255,0.92)'; g.font = '900 64px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 8; g.strokeText('Guest', 128, 138); g.fillText('Guest', 128, 138);
    });
    return t;
  }

  /* ---- stage ---- */
  function md4(hex, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: 0.55, metalness: 0.55 }, o || {})); }
  function stageEnv(on) {
    if (typeof scene === 'undefined') return;
    if (on) {
      if (!D.envSet) {
        D.savedFogD = scene.fog ? scene.fog.density : 0; D.savedFogC = scene.fog ? scene.fog.color.getHex() : 0;
        D.savedBgC = (scene.background && scene.background.isColor) ? scene.background.getHex() : 0;
        D.savedFar = camera.far; D.envSet = true;
      }
      if (scene.fog) { scene.fog.density = 0.0075; if (scene.fog.color) scene.fog.color.setHex(0x020711); }
      if (scene.background && scene.background.isColor) scene.background.setHex(0x01030a);
      camera.far = Math.max(340, camera.far); camera.updateProjectionMatrix();
      if (typeof worldRoot !== 'undefined' && worldRoot) { D.savedWorldVis = worldRoot.visible; worldRoot.visible = false; }
    } else if (D.envSet) {
      if (scene.fog) { scene.fog.density = D.savedFogD; if (scene.fog.color) scene.fog.color.setHex(D.savedFogC); }
      if (scene.background && scene.background.isColor) scene.background.setHex(D.savedBgC);
      camera.far = D.savedFar || 60; camera.updateProjectionMatrix();
      if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = D.savedWorldVis !== false;
      D.envSet = false;
    }
  }

  function buildStage() {
    if (built) return; built = true;
    stageG = new THREE.Group(); stageG.position.set(X, 0, Z); stageG.visible = false; scene.add(stageG);

    const dark = D4_STYLE.dark = md4(0x0b0e14, { roughness: 0.45, metalness: 0.7 });
    const metal = D4_STYLE.metal = md4(0x161b25, { roughness: 0.32, metalness: 0.9 });
    const cyanE = D4_STYLE.cyan = new THREE.MeshBasicMaterial({ color: 0x6fcbff, toneMapped: false, fog: false });
    const redE = D4_STYLE.red = new THREE.MeshBasicMaterial({ color: 0xff3a2a, toneMapped: false, fog: false });

    // NO visible floor: the arena floats in a robot pocket dimension (invisible collider/inWorld ground only).
    // binary-rain walls & ceiling, scrolling fast
    const binW = makeBinTex(), binC = makeBinTex();
    const mkWall = (tex, rx, ry, x, y, z, w, h, rot) => {
      tex.repeat.set(rx, ry);
      const m = new THREE.MeshBasicMaterial({ map: tex, color: 0xbfe4ff, fog: false, toneMapped: false, side: THREE.DoubleSide });
      binMats.push({ tex: tex, spd: 2.6 + Math.random() * 1.6 });
      return plane(w, h, m, x, y, z, { ry: rot, parent: stageG, cast: false, recv: false });
    };
    mkWall(binW, 6, 2, 0, 30, -38, 150, 90, 0);          // north (behind boss)
    mkWall(binW, 6, 2, 0, 30, 38, 150, 90, Math.PI);      // south
    mkWall(binC, 6, 2, -38, 30, 0, 150, 90, Math.PI / 2); // west
    mkWall(binC, 6, 2, 38, 30, 0, 150, 90, -Math.PI / 2);// east
    binC.repeat.set(6, 6);
    binMats.push({ tex: binC, spd: 4.6 });
    plane(150, 150, new THREE.MeshBasicMaterial({ map: binC, color: 0x9fd0ff, fog: false, toneMapped: false, side: THREE.DoubleSide }), 0, 64, 0, { rx: Math.PI / 2, parent: stageG, cast: false, recv: false });
    // second faint far layer behind each wall for depth (parallax-ish rain)
    for (const [wx, wz, rot] of [[0, -35, 0], [0, 35, Math.PI], [-35, 0, Math.PI / 2], [35, 0, -Math.PI / 2]]) {
      const ft = binW.clone(); ft.needsUpdate = true; ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(7, 2);
      binMats.push({ tex: ft, spd: 1.4 + Math.random() * 0.8 });
      plane(170, 100, new THREE.MeshBasicMaterial({ map: ft, color: 0x3f7fd0, transparent: true, opacity: 0.42, fog: false, toneMapped: false, side: THREE.DoubleSide }), wx, 16, wz, { ry: rot, parent: stageG, cast: false, recv: false });
    }

    // corner towers (laser gun mount anchors + silhouette framing)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(2.6, 30, 2.6, dark, sx * 22.5, 15, sz * 22.5, { parent: stageG, cast: false });
      box(3.2, 0.5, 3.2, metal, sx * 22.5, 30, sz * 22.5, { parent: stageG, cast: false });
      box(0.16, 12, 0.16, cyanE, sx * 22.5, 16, sz * 22.5 - sz * 1.34, { parent: stageG, cast: false, recv: false });
    }

    // lights (inside stageG so hiding the stage also hides its lights → no shader churn)
    const hemi = new THREE.HemisphereLight(0xa8d8ff, 0x03060f, 0.95); stageG.add(hemi);
    const key = new THREE.DirectionalLight(0x9fdcff, 1.05); key.position.set(-12, 26, 14); key.target.position.set(0, 4, 0); stageG.add(key); stageG.add(key.target);
    const rim = new THREE.DirectionalLight(0x3f7dff, 0.95); rim.position.set(16, 14, -20); rim.target.position.set(0, 5, 0); stageG.add(rim); stageG.add(rim.target);
    bossLight = new THREE.PointLight(0x8fd0ff, 0, 46, 2); bossLight.position.set(0, 8, -11); stageG.add(bossLight);
    fxLight = new THREE.PointLight(0xa8e2ff, 0, 70, 2); fxLight.position.set(0, 5, 0); stageG.add(fxLight);
    swordLight = new THREE.PointLight(0xffe9a0, 0, 26, 2); swordLight.position.set(SWX, 2.2, SWZ); stageG.add(swordLight);
    lights = { hemi: hemi, key: key, rim: rim };

    // wall colliders
    stageCols = [
      { x1: X - ARENA - 4, x2: X - ARENA, z1: Z - ARENA - 4, z2: Z + ARENA + 4, top: 30, off: false },
      { x1: X + ARENA, x2: X + ARENA + 4, z1: Z - ARENA - 4, z2: Z + ARENA + 4, top: 30, off: false },
      { x1: X - ARENA - 4, x2: X + ARENA + 4, z1: Z - ARENA - 4, z2: Z - ARENA, top: 30, off: false },
      { x1: X - ARENA - 4, x2: X + ARENA + 4, z1: Z + ARENA, z2: Z + ARENA + 4, top: 30, off: false }
    ];

    buildTurrets(); buildSwatter(); buildSlamRing(); buildPunchArm(); buildDebris();
  }

  /* ---- phase-2 giant robotic arm (huge fist that punches the player to the arena edge) ---- */
  function buildPunchArm() {
    punchArmG = new THREE.Group(); punchArmG.visible = false; punchArmG.scale.setScalar(0.82); stageG.add(punchArmG);
    const G = punchArmG;
    const red = new THREE.MeshBasicMaterial({ color: 0xff3a2a, toneMapped: false, fog: false });
    // origin = fist centre; forearm goes up (+y) to the shoulder block
    rbox(2.9, 2.5, 2.9, 0.32, D4_STYLE.metal, 0, 0, 0, { parent: G, cast: false });                 // giant fist
    rbox(3.1, 0.6, 3.1, 0.2, D4_STYLE.dark, 0, 0.95, 0, { parent: G, cast: false });
    rbox(2.7, 0.7, 2.7, 0.22, D4_STYLE.dark, 0, -0.75, 0, { parent: G, cast: false });               // knuckle plate
    for (let i = -1; i <= 1; i++) box(0.55, 0.5, 0.4, red, i * 0.85, -1.15, 0, { parent: G, cast: false, recv: false });
    box(2.2, 0.16, 0.2, red, 0, 0.15, 1.5, { parent: G, cast: false, recv: false });               // glowing seam
    rbox(2.3, 5.6, 2.3, 0.3, D4_STYLE.dark, 0, 4.1, 0, { parent: G, cast: false });                // forearm
    for (let i = 0; i < 4; i++) box(2.5, 0.26, 2.5, D4_STYLE.metal, 0, 1.9 + i * 1.35, 0, { parent: G, cast: false });
    box(0.18, 4.6, 0.18, D4_STYLE.cyan, 1.18, 4.0, 0, { parent: G, cast: false, recv: false });
    box(0.18, 4.6, 0.18, D4_STYLE.cyan, -1.18, 4.0, 0, { parent: G, cast: false, recv: false });
    cyl(1.9, 1.9, 2.8, D4_STYLE.metal, 0, 7.3, 0, { rz: Math.PI / 2, parent: G, cast: false, seg: 16 }); // elbow
    rbox(3.4, 2.4, 3.4, 0.36, D4_STYLE.dark, 0, 9.3, 0, { parent: G, cast: false });                // shoulder block
    box(2.4, 0.22, 0.24, red, 0, 9.3, 1.75, { parent: G, cast: false, recv: false });
    // warning ring on the ground under the target (separate, world-positioned)
    const rm = new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 44), rm); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.visible = false; ring.renderOrder = 4; stageG.add(ring);
    const inner = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.3, 24), rm); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.055; inner.visible = false; inner.renderOrder = 4; stageG.add(inner);
    punchRefs = { ring: ring, inner: inner, ringM: rm };
  }

  /* ---- final-cutscene debris chunks (hidden until the pocket dimension explodes) ---- */
  function buildDebris() {
    const cols = [0x1a2130, 0x2a3346, 0xff3a2a, 0x6fcbff, 0xffd166, 0x0b0e14];
    const mats = cols.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.6, emissive: c === 0xff3a2a || c === 0x6fcbff || c === 0xffd166 ? c : 0x000000, emissiveIntensity: 0.8 }));
    for (let i = 0; i < 26; i++) {
      const s = rnd(0.35, 1.5), geo = Math.random() < 0.5 ? new THREE.BoxGeometry(s, s * rnd(0.4, 1.6), s * rnd(0.5, 1.2)) : new THREE.TetrahedronGeometry(s * 0.85, 0);
      const m = new THREE.Mesh(geo, mats[i % mats.length]); m.visible = false; m.castShadow = false; m.receiveShadow = false; stageG.add(m);
      debrisPool.push({ m: m, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0 });
    }
  }
  function spawnDebris(cx, cy, cz, n, power) {
    let c = 0;
    for (let i = 0; i < debrisPool.length && c < n; i++) {
      const d = debrisPool[i]; if (d.on) continue;
      d.on = true; d.x = cx - X + rnd(-1.6, 1.6); d.y = cy + rnd(-1.5, 2.2); d.z = cz - Z + rnd(-1.6, 1.6);
      const a = Math.random() * 6.283, e = rnd(0.05, 1.1), sp = power * rnd(0.45, 1.35);
      d.vx = Math.cos(a) * Math.cos(e) * sp; d.vy = Math.sin(e) * sp + rnd(2.5, 6.5); d.vz = Math.sin(a) * Math.cos(e) * sp;
      d.rx = rnd(-5, 5); d.ry = rnd(-5, 5); d.rz = rnd(-5, 5);
      d.m.visible = true; d.m.position.set(d.x, d.y, d.z); d.m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      d.m.scale.setScalar(rnd(0.6, 1.45));
      c++;
    }
  }

  function buildTurrets() {
    // 2 lane gun turrets + beam meshes + floor telegraph strips (pooled, hidden)
    for (let i = 0; i < LASER_N; i++) {
      const g = new THREE.Group(); g.visible = false; stageG.add(g);
      const base = box(1.1, 1.6, 1.1, D4_STYLE.dark, 0, 0.8, 0, { parent: g, cast: false });
      const barrelG = new THREE.Group(); barrelG.position.set(0, 1.5, 0); g.add(barrelG);
      box(0.55, 0.55, 2.6, D4_STYLE.metal, 0, 0, 1.2, { parent: barrelG, cast: false });
      box(0.28, 0.12, 2.0, D4_STYLE.cyan, 0, 0.16, 1.3, { parent: barrelG, cast: false, recv: false });
      box(0.5, 0.5, 0.3, D4_STYLE.red, 0, 0, 2.55, { parent: barrelG, cast: false, recv: false });
      turrets.push({ g: g, barrelG: barrelG, base: base });

      const core = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false }));
      const glow = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x2f8fff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      core.visible = false; glow.visible = false; core.renderOrder = 6; glow.renderOrder = 5;
      stageG.add(core); stageG.add(glow);
      beams.push({ core: core, glow: glow });

      const tm = new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
      const tp = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tm); tp.rotation.x = -Math.PI / 2; tp.position.y = 0.03; tp.renderOrder = 3; tp.visible = false; stageG.add(tp);
      laneTele.push({ m: tp, mat: tm });
    }
  }

  function buildSwatter() {
    /* floor hazard grid: 11×11 thick red wire lines at 2.6 m spacing (±13 m) — the dark 2.26 m squares between them are safe */
    hazardMat = new THREE.MeshBasicMaterial({ color: 0xff2a1e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    hazardG = new THREE.Group(); hazardG.visible = false; stageG.add(hazardG);
    const fieldLen = SW_HALF * 2;
    for (let k = 0; k < SW_LINES; k++) {
      const p = -SW_HALF + k * SW_STEP;                     // -13 .. 13
      const a = new THREE.Mesh(new THREE.PlaneGeometry(0.34, fieldLen), hazardMat); a.rotation.x = -Math.PI / 2; a.position.set(p, 0.035, 0); hazardG.add(a);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(fieldLen, 0.34), hazardMat); b.rotation.x = -Math.PI / 2; b.position.set(0, 0.035, p); hazardG.add(b);
    }

    /* the giant plastic electric fly swatter: red plastic frame + long handle, perforated steel-blue wire mesh with
       BIG square holes (2.6 m pitch, matching the floor grid), thin half-step cross ribs + electric arcs */
    swatterG = new THREE.Group(); swatterG.visible = false; stageG.add(swatterG);
    const tot = fieldLen + SW_STEP;                          // 28.6 m (wire field + one step margin)
    const wireTex = canvasTex(1024, 1024, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const pad = (SW_STEP / 2) / tot * w, stp = SW_STEP / tot * w, lw = (0.36 / tot) * w;
      // --- main wires (thick, steel blue with a bright highlight core) ---
      const drawWire = (p, horiz, widthPx, col, glow, blur) => {
        g.shadowColor = glow || 'rgba(0,0,0,0)'; g.shadowBlur = blur || 0;
        g.strokeStyle = col; g.lineWidth = widthPx; g.lineCap = 'butt';
        g.beginPath(); if (horiz) { g.moveTo(pad - stp * 0.5, p); g.lineTo(pad + SW_LINES * stp - stp * 0.5, p); } else { g.moveTo(p, pad - stp * 0.5); g.lineTo(p, pad + SW_LINES * stp - stp * 0.5); }
        g.stroke();
      };
      for (let k = 0; k < SW_LINES; k++) {
        const p = pad + k * stp;
        drawWire(p, true, lw, 'rgba(46,66,100,0.98)', '', 0); drawWire(p, false, lw, 'rgba(46,66,100,0.98)', '', 0);
      }
      // highlight core so the wires read as round metal rods
      for (let k = 0; k < SW_LINES; k++) {
        const p = pad + k * stp;
        drawWire(p, true, lw * 0.3, 'rgba(150,190,235,0.85)', '', 0); drawWire(p, false, lw * 0.3, 'rgba(150,190,235,0.85)', '', 0);
      }
      // --- secondary ribs (dual-sided perforated pattern): thin cross wires half a cell offset ---
      for (let k = 0; k < SW_LINES; k++) {
        const p = pad + k * stp + stp * 0.5;
        if (p > pad + SW_LINES * stp) continue;
        drawWire(p, true, lw * 0.24, 'rgba(80,120,175,0.5)', '', 0); drawWire(p, false, lw * 0.24, 'rgba(80,120,175,0.5)', '', 0);
      }
      // --- electric arcs hugging the wires ---
      g.shadowColor = '#57c8ff'; g.shadowBlur = 10;
      for (let i = 0; i < 26; i++) {
        const onH = Math.random() < 0.5, k = Math.floor(Math.random() * SW_LINES), p = pad + k * stp;
        let a = pad + Math.random() * (SW_LINES - 1) * stp, b = p;
        g.strokeStyle = 'rgba(170,225,255,' + (0.5 + Math.random() * 0.4).toFixed(2) + ')'; g.lineWidth = 1.8 + Math.random() * 1.8;
        g.beginPath(); g.moveTo(onH ? a : b, onH ? b : a);
        for (let j = 0; j < 7; j++) { if (onH) { a += stp * 0.09; b += (Math.random() - 0.5) * lw * 1.6; } else { b += stp * 0.09; a += (Math.random() - 0.5) * lw * 1.6; } g.lineTo(onH ? a : b, onH ? b : a); }
        g.stroke();
      }
      g.shadowBlur = 0;
    });
    wireTex.wrapS = wireTex.wrapT = THREE.ClampToEdgeWrapping;
    wireTex.anisotropy = MAX_ANISO;
    const wireMat = new THREE.MeshBasicMaterial({ map: wireTex, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false, color: 0x9db4d8 });
    const plastic = md4(0xd23a32, { roughness: 0.32, metalness: 0.12 });
    const plasticDk = md4(0x9c231e, { roughness: 0.42, metalness: 0.1 });
    const headW = tot + 0.9;
    const head = new THREE.Group(); swatterG.add(head);
    // rounded-square plastic frame: 4 bars + 4 chunky corner blocks
    const fw = 0.62;
    box(headW, 0.26, fw, plastic, 0, 0, -headW / 2, { parent: head, cast: false });
    box(headW, 0.26, fw, plastic, 0, 0, headW / 2, { parent: head, cast: false });
    box(fw, 0.26, headW, plastic, -headW / 2, 0, 0, { parent: head, cast: false });
    box(fw, 0.26, headW, plastic, headW / 2, 0, 0, { parent: head, cast: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rbox(fw * 1.5, 0.3, fw * 1.5, 0.22, plasticDk, sx * (headW / 2 - 0.1), 0, sz * (headW / 2 - 0.1), { parent: head, cast: false });
    const wireMesh = new THREE.Mesh(new THREE.PlaneGeometry(tot, tot), wireMat); wireMesh.rotation.x = -Math.PI / 2; wireMesh.position.y = -0.05; wireMesh.renderOrder = 4; head.add(wireMesh);
    // long plastic handle with grip + collar, from one corner out past the arena edge
    const handle = new THREE.Group(); handle.position.set(headW / 2 - 0.6, 0.02, headW / 2 - 0.6); handle.rotation.y = -Math.PI / 4; head.add(handle);
    rbox(1.1, 0.34, 1.3, 0.14, plasticDk, 0, 0, 0.45, { parent: handle, cast: false });                 // neck collar
    rbox(0.42, 0.3, 9.6, 0.12, plastic, 0, 0, 5.7, { parent: handle, cast: false });                     // shaft
    rbox(0.34, 0.12, 8.2, 0.06, plasticDk, 0, 0.19, 5.7, { parent: handle, cast: false });               // top rib
    rbox(0.72, 0.52, 3.6, 0.2, plasticDk, 0, -0.02, 12.2, { parent: handle, cast: false });              // rubber grip
    rbox(0.82, 0.2, 0.9, 0.08, plastic, 0, 0, 14.2, { parent: handle, cast: false });                    // pommel
    box(0.3, 0.3, 0.7, D4_STYLE.metal, 0, 0, 14.2, { parent: handle, cast: false });                     // hanging hole plug
    swatterRefs = { group: swatterG, head: head, wireMat: wireMat, handle: handle };
    swatterG.position.set(0, 26, 0);
  }

  function buildSlamRing() {
    const geo = new THREE.RingGeometry(0.86, 1.0, 40);
    const m = new THREE.MeshBasicMaterial({ color: 0xff4a35, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    slamRing = new THREE.Mesh(geo, m); slamRing.rotation.x = -Math.PI / 2; slamRing.position.y = 0.04; slamRing.visible = false; slamRing.renderOrder = 3; stageG.add(slamRing);
  }

  /* ---- boss: ceiling robot arm + monitor head, phase-3 robot body + monitor head ---- */
  function loadFace() {
    if (faceReady) return faceReady;
    faceReady = new Promise((res) => {
      let done = false;
      const fin = (t) => { if (done) return; done = true; faceTex = t; res(t); };
      try {
        const url = W.TEX && W.TEX['d4n1gx_face'];
        if (!url) { faceFallback = true; fin(makeFaceTexFallback()); return; }
        const im = new Image();
        im.onload = () => {
          try {
            const t = new THREE.Texture(im); t.encoding = THREE.sRGBEncoding; t.anisotropy = MAX_ANISO; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
            fin(t);
          } catch (e) { faceFallback = true; fin(makeFaceTexFallback()); }
        };
        im.onerror = () => { faceFallback = true; fin(makeFaceTexFallback()); };
        im.src = url;
      } catch (e) { faceFallback = true; fin(makeFaceTexFallback()); }
    });
    return faceReady;
  }

  function makeScreenMaterials() {
    if (screenMat) return;
    scanTex = makeScanTex();
    staticTex = makeStaticTex();
    const ft = faceTex || makeFaceTexFallback();
    screenMat = new THREE.MeshStandardMaterial({ map: ft, emissive: 0xffffff, emissiveMap: ft, emissiveIntensity: 0.03, color: 0x080808, roughness: 0.35, metalness: 0.05 });
    scanMat = new THREE.MeshBasicMaterial({ map: scanTex, transparent: true, opacity: 0.55, depthWrite: false, color: 0xffffff, toneMapped: false, fog: false });
    staticMat = new THREE.MeshBasicMaterial({ map: staticTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x9fd8ff, toneMapped: false, fog: false });
    scanTex.repeat.set(1, 1.0);
  }
  function makeMonitorHead(scale) {
    const g = new THREE.Group();
    const S = scale || 1;
    rbox(6.6 * S, 4.3 * S, 0.62 * S, 0.18 * S, D4_STYLE.dark, 0, 0, 0, { parent: g, cast: false });
    rbox(5.3 * S, 3.1 * S, 0.5 * S, 0.2 * S, D4_STYLE.dark, 0, 0, -0.48 * S, { parent: g, cast: false });
    rbox(6.9 * S, 0.34 * S, 0.8 * S, 0.1 * S, D4_STYLE.metal, 0, 2.12 * S, -0.05 * S, { parent: g, cast: false });
    rbox(6.9 * S, 0.26 * S, 0.8 * S, 0.1 * S, D4_STYLE.metal, 0, -2.12 * S, -0.05 * S, { parent: g, cast: false });
    const scr = plane(5.95 * S, 3.6 * S, screenMat, 0, 0, 0.316 * S, { parent: g, cast: false, recv: false });
    const scan = plane(5.95 * S, 3.6 * S, scanMat, 0, 0, 0.322 * S, { parent: g, cast: false, recv: false });
    const stat = plane(5.95 * S, 3.6 * S, staticMat, 0, 0, 0.328 * S, { parent: g, cast: false, recv: false });
    stat.visible = true;      // always in the graph; visibility is driven purely by staticMat.opacity (never toggled)
    // side bolts / vents / status leds
    for (const sx of [-1, 1]) {
      rbox(0.22 * S, 3.6 * S, 0.74 * S, 0.08 * S, D4_STYLE.metal, sx * 3.34 * S, 0, 0, { parent: g, cast: false });
      for (let i = -2; i <= 2; i++) rbox(0.08 * S, 0.34 * S, 0.5 * S, 0.03 * S, md4(0x070a10, { roughness: 0.7, metalness: 0.4 }), sx * 3.46 * S, i * 0.62 * S, 0, { parent: g, cast: false });
    }
    for (let i = 0; i < 5; i++) sph(0.05 * S, i < 3 ? D4_STYLE.cyan : D4_STYLE.red, (2.9 - i * 0.28) * S, -2.26 * S, 0.33 * S, { parent: g, cast: false, recv: false, ws: 8, hs: 6 });
    return { g: g, scr: scr, scan: scan, stat: stat, scale: S };
  }

  function buildBoss() {
    if (actorsBuilt) return; actorsBuilt = true;
    makeScreenMaterials();

    /* --- arm rig (hangs from the ceiling high above the arena at local (0, 22.5, -12)) --- */
    // Scale stays 1: the tracking math (L=14.4, mz=Z-12) and all cinematic camera angles assume it.
    // A 2x scale wrote the monitor to ~14 m wide and hung it below eye level, right on top of the player.
    armG = new THREE.Group(); armG.position.set(0, 22.5, -12); armG.scale.set(1, 1, 1); stageG.add(armG);
    // ceiling mount
    rbox(4.0, 0.7, 4.0, 0.12, D4_STYLE.metal, 0, 0.25, 0, { parent: armG, cast: false });
    rbox(2.6, 0.9, 2.6, 0.12, D4_STYLE.dark, 0, -0.4, 0, { parent: armG, cast: false });
    // upper arm
    rbox(1.7, 7.2, 1.7, 0.16, D4_STYLE.dark, 0, -4.3, 0, { parent: armG, cast: false });
    for (let i = 0; i < 4; i++) box(1.86, 0.24, 1.86, D4_STYLE.metal, 0, -1.6 - i * 1.7, 0, { parent: armG, cast: false });
    box(0.12, 5.6, 0.12, D4_STYLE.cyan, 0.9, -4.3, 0, { parent: armG, cast: false, recv: false });
    box(0.12, 5.6, 0.12, D4_STYLE.cyan, -0.9, -4.3, 0, { parent: armG, cast: false, recv: false });
    // elbow
    cyl(1.15, 1.15, 2.3, D4_STYLE.metal, 0, -8.0, 0, { rz: Math.PI / 2, parent: armG, cast: false, seg: 14 });
    // forearm
    rbox(1.35, 5.0, 1.35, 0.16, D4_STYLE.dark, 0, -10.5, 0.35, { rx: 0.08, parent: armG, cast: false });
    for (let i = 0; i < 3; i++) box(1.5, 0.22, 1.5, D4_STYLE.metal, 0, -9.0 - i * 1.5, 0.22 + i * 0.06, { parent: armG, cast: false });
    // wrist claw
    cyl(0.8, 0.95, 0.9, D4_STYLE.metal, 0, -12.35, 0.52, { parent: armG, cast: false, seg: 12 });
    for (const sx of [-1, 1]) rbox(0.34, 1.4, 0.5, 0.1, D4_STYLE.metal, sx * 0.55, -12.4, 0.5, { rz: sx * 0.35, parent: armG, cast: false });
    // cables hanging from the ceiling mount to the wrist
    _cableG = new THREE.Group(); armG.add(_cableG);
    const cableM = md4(0x05070c, { roughness: 0.7, metalness: 0.2 });
    tube([[1.3, 0.2, 1.0], [2.6, -3.0, 1.8], [2.2, -7.0, 1.4], [1.0, -10.0, 1.2], [0.5, -12.0, 0.8]], 0.16, cableM, { parent: _cableG, cast: false, seg: 22, rs: 5 });
    tube([[-1.4, 0.2, 0.9], [-2.7, -2.6, 1.6], [-2.3, -6.4, 1.7], [-1.2, -9.6, 1.5], [-0.5, -12.0, 0.9]], 0.14, cableM, { parent: _cableG, cast: false, seg: 22, rs: 5 });
    tube([[0.2, 0.2, -1.2], [1.0, -4.0, -1.6], [0.4, -8.2, -1.0], [0.1, -11.6, 0.2]], 0.12, cableM, { parent: _cableG, cast: false, seg: 20, rs: 5 });
    tube([[-0.9, 0.2, -0.8], [-1.9, -3.4, -1.5], [-1.3, -7.2, -0.8], [-0.4, -10.8, 0.4], [-0.1, -12.2, 0.6]], 0.1, cableM, { parent: _cableG, cast: false, seg: 20, rs: 5 });
    // battery / power packs on the upper arm
    rbox(2.2, 1.0, 1.2, 0.12, D4_STYLE.metal, 0, -2.2, 1.15, { parent: armG, cast: false });
    box(0.9, 0.12, 0.08, D4_STYLE.cyan, 0, -2.2, 1.78, { parent: armG, cast: false, recv: false });

    // monitor head #1 (arm)
    head1 = makeMonitorHead(1); head1.g.position.set(0, -14.4, 0.62); armG.add(head1.g);

    /* --- phase-3 robot body (hidden until phase 3) --- */
    bodyRig = new THREE.Group(); bodyRig.position.set(0, 0, -10); bodyRig.visible = false; stageG.add(bodyRig);
    const B = bodyRig;
    rbox(2.4, 1.0, 1.6, 0.18, D4_STYLE.dark, 0, 3.2, 0, { parent: B, cast: false });
    rbox(3.0, 2.4, 1.9, 0.28, D4_STYLE.metal, 0, 4.9, 0, { parent: B, cast: false });
    rbox(2.2, 1.5, 0.3, 0.12, D4_STYLE.dark, 0, 4.9, 0.92, { parent: B, cast: false });
    for (let i = 0; i < 3; i++) box(1.5 - i * 0.25, 0.12, 0.1, D4_STYLE.red, 0, 5.35 - i * 0.36, 1.1, { parent: B, cast: false, recv: false });
    const core = sph(0.46, D4_STYLE.cyan, 0, 4.9, 0.95, { parent: B, cast: false, recv: false, ws: 14, hs: 10 });
    sph(0.8, D4_STYLE.metal, 1.95, 5.85, 0, { parent: B, cast: false, ws: 12, hs: 9 });
    sph(0.8, D4_STYLE.metal, -1.95, 5.85, 0, { parent: B, cast: false, ws: 12, hs: 9 });
    // arms (pivot at shoulders)
    const armL = new THREE.Group(); armL.position.set(-1.95, 5.85, 0); B.add(armL);
    rbox(0.8, 2.8, 0.8, 0.14, D4_STYLE.dark, 0, -1.5, 0, { parent: armL, cast: false });
    rbox(0.68, 2.6, 0.68, 0.14, D4_STYLE.metal, 0, -3.9, 0, { parent: armL, cast: false });
    rbox(0.95, 0.85, 0.95, 0.2, D4_STYLE.dark, 0, -5.5, 0, { parent: armL, cast: false });
    const armR = new THREE.Group(); armR.position.set(1.95, 5.85, 0); B.add(armR);
    rbox(0.8, 2.8, 0.8, 0.14, D4_STYLE.dark, 0, -1.5, 0, { parent: armR, cast: false });
    rbox(0.68, 2.6, 0.68, 0.14, D4_STYLE.metal, 0, -3.9, 0, { parent: armR, cast: false });
    rbox(1.05, 0.95, 1.05, 0.2, D4_STYLE.dark, 0, -5.6, 0, { parent: armR, cast: false });
    box(0.16, 2.0, 0.16, D4_STYLE.red, 0, -3.9, 0.38, { parent: armR, cast: false, recv: false });
    // legs
    for (const sx of [-1, 1]) {
      const lg = new THREE.Group(); lg.position.set(sx * 0.85, 3.0, 0); B.add(lg);
      rbox(0.85, 1.6, 0.95, 0.16, D4_STYLE.dark, 0, -0.75, 0, { parent: lg, cast: false });
      rbox(0.72, 1.55, 0.82, 0.14, D4_STYLE.metal, 0, -2.15, 0.02, { parent: lg, cast: false });
      rbox(0.95, 0.34, 1.3, 0.12, D4_STYLE.dark, 0, -2.95, 0.16, { parent: lg, cast: false });
    }
    // neck + monitor head #2
    cyl(0.42, 0.55, 0.9, D4_STYLE.metal, 0, 6.35, 0, { parent: B, cast: false, seg: 12 });
    head2 = makeMonitorHead(0.82); head2.g.position.set(0, 8.0, 0.35); B.add(head2.g);
    bodyRig.userData = { armL: armL, armR: armR, core: core };
    D4_STYLE.core = core;

    buildPrinter(); buildSword(); buildPools();
    buildTrackLaser();
  }

  /* ---- phase-1 attack 4: red dot on top of the monitor + homing laser beam + ground tip marker ---- */
  function buildTrackLaser() {
    if (trackRefs || !head1 || !glowTex) return;
    const dotM = new THREE.MeshBasicMaterial({ color: 0x2a0505, toneMapped: false, fog: false });
    sph(0.17, dotM, 0, 2.42, 0.18, { parent: head1.g, cast: false, recv: false, ws: 12, hs: 8 });
    const dotGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff2a1a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    dotGlow.position.set(0, 2.42, 0.18); dotGlow.scale.set(1.8, 1.8, 1); head1.g.add(dotGlow);
    const core = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false }));
    const glow = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    core.visible = false; glow.visible = false; core.renderOrder = 6; glow.renderOrder = 5; stageG.add(core); stageG.add(glow);
    const ringM = new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.05, 32), ringM); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.visible = false; ring.renderOrder = 4; stageG.add(ring);
    trackRefs = { dotM: dotM, dotGlow: dotGlow, core: core, glow: glow, ring: ring, ringM: ringM };
  }

  /* ---- 3D printer (giant, highly readable: frame + gantry, heated bed, print head/nozzle, filament spool, printed piece, sign/panel) ---- */
  function buildPrinter() {
    printerG = new THREE.Group(); printerG.position.set(PRX, 0, PRZ); printerG.rotation.y = PRYAW; printerG.scale.setScalar(PRINTER_SCALE); printerG.visible = false; stageG.add(printerG);
    const G = printerG;
    const bodyM = D4_STYLE.dark, frameM = D4_STYLE.metal;
    const plasticM = md4(0x1a2230, { roughness: 0.5, metalness: 0.35 });
    const spoolM = md4(0x2c3442, { roughness: 0.45, metalness: 0.55 });
    const filM = md4(0x38b6ff, { roughness: 0.35, metalness: 0.15, emissive: 0x0b3a66, emissiveIntensity: 0.55 });
    // plinth + feet + lower cabinet
    rbox(4.6, 0.28, 4.1, 0.10, frameM, 0, 0.14, 0, { parent: G, cast: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.55, 0.14, 0.55, bodyM, sx * 1.85, 0.07, sz * 1.6, { parent: G, cast: false });
    rbox(4.0, 1.35, 3.6, 0.15, bodyM, 0, 0.95, 0, { parent: G, cast: false });
    rbox(3.7, 0.95, 0.16, 0.06, plasticM, 0, 0.92, 1.84, { parent: G, cast: false });
    for (let i = 0; i < 5; i++) box(2.2, 0.07, 0.06, frameM, 0, 0.62 + i * 0.14, 1.93, { parent: G, cast: false });
    // side vent slats
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) box(0.06, 0.09, 1.6, frameM, sx * 2.01, 0.62 + i * 0.16, -0.35, { parent: G, cast: false });
    // print bed (bobs) + glowing build plate + corner leveling knobs
    const bedG = new THREE.Group(); bedG.position.set(0, 1.62, 0); G.add(bedG);
    rbox(3.2, 0.18, 2.7, 0.06, frameM, 0, 0, 0, { parent: bedG, cast: false });
    box(2.95, 0.025, 2.45, D4_STYLE.cyan, 0, 0.105, 0, { parent: bedG, cast: false, recv: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.12, 0.12, 0.16, frameM, sx * 1.48, -0.15, sz * 1.18, { parent: bedG, cast: false, seg: 10 });
    const piece = rbox(0.9, 0.95, 0.65, 0.12, md4(0xdfe6f0, { roughness: 0.7, metalness: 0.05 }), 0, 0.6, 0, { parent: bedG, cast: false });
    piece.visible = false;
    // gantry frame: side columns, Z lead screws, back rails, top crossbar + X rail
    for (const sx of [-1, 1]) {
      rbox(0.34, 3.5, 0.34, 0.06, frameM, sx * 1.72, 3.05, 0, { parent: G, cast: false });
      rbox(0.64, 0.32, 1.3, 0.05, bodyM, sx * 1.72, 1.42, 0, { parent: G, cast: false });
      cyl(0.06, 0.06, 3.15, frameM, sx * 1.98, 3.05, 0.85, { parent: G, cast: false, seg: 8 });
      cyl(0.11, 0.11, 0.15, plasticM, sx * 1.98, 4.62, 0.85, { parent: G, cast: false, seg: 10 });
      box(0.06, 2.7, 0.06, D4_STYLE.cyan, sx * 1.53, 3.0, 0.2, { parent: G, cast: false, recv: false });
      rbox(0.22, 3.2, 0.22, 0.04, frameM, sx * 1.72, 3.0, -1.55, { parent: G, cast: false });
    }
    rbox(4.0, 0.34, 0.46, 0.07, bodyM, 0, 4.72, 0, { parent: G, cast: false });
    rbox(3.25, 0.2, 0.3, 0.05, frameM, 0, 4.64, 0, { parent: G, cast: false });
    rbox(3.7, 0.22, 0.26, 0.04, bodyM, 0, 4.7, -1.55, { parent: G, cast: false });
    // carriage + gantry beam + print head / cooling fans / nozzle
    const carG = new THREE.Group(); carG.position.set(0, 3.55, 0); G.add(carG);
    rbox(0.95, 0.82, 0.9, 0.12, frameM, 0, 0, 0, { parent: carG, cast: false });
    box(1.06, 0.12, 1.0, D4_STYLE.red, 0, 0.41, 0, { parent: carG, cast: false, recv: false });
    rbox(3.3, 0.16, 0.22, 0.04, bodyM, 0, 0.34, -0.34, { parent: carG, cast: false });     // X gantry beam sliding with the head
    cyl(0.2, 0.2, 0.1, plasticM, -0.22, -0.06, 0.5, { parent: carG, rx: Math.PI / 2, cast: false, seg: 14 });  // cooling fan
    cyl(0.2, 0.2, 0.1, plasticM, 0.22, -0.06, 0.5, { parent: carG, rx: Math.PI / 2, cast: false, seg: 14 });
    rbox(0.46, 0.36, 0.46, 0.08, plasticM, 0, -0.55, 0, { parent: carG, cast: false });     // heater block
    const nozzleM = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, toneMapped: false, fog: false });
    const nozzle = cyl(0.17, 0.055, 0.58, nozzleM, 0, -0.98, 0, { parent: carG, cast: false, seg: 10 });
    // filament spool on a side arm + filament strand into the extruder
    const spoolG = new THREE.Group(); spoolG.position.set(-2.25, 3.65, -0.15); G.add(spoolG);
    rbox(0.72, 0.24, 0.3, 0.05, bodyM, -1.93, 3.67, -0.15, { parent: G, cast: false });
    rbox(0.26, 0.6, 0.28, 0.05, frameM, -2.28, 3.35, -0.15, { parent: G, cast: false });
    for (const dx of [-0.22, 0.22]) cyl(0.84, 0.84, 0.07, spoolM, dx, 0, 0, { parent: spoolG, rz: Math.PI / 2, cast: false, seg: 20 });
    cyl(0.64, 0.64, 0.4, filM, 0, 0, 0, { parent: spoolG, rz: Math.PI / 2, cast: false, seg: 20 });
    cyl(0.16, 0.16, 0.56, frameM, 0, 0, 0, { parent: spoolG, rz: Math.PI / 2, cast: false, seg: 10 });
    box(0.07, 0.34, 0.08, D4_STYLE.cyan, 0.28, 0.4, 0, { parent: spoolG, cast: false, recv: false });   // flange marker so the spin reads
    tube([[-2.25, 4.32, -0.15], [-1.6, 4.95, -0.05], [-0.7, 4.9, 0.05], [0, 4.32, 0.28]], 0.04, filM, { parent: G, cast: false, recv: false, seg: 18, rs: 5 });
    // status light bar, control panel + readable sign, warning beacon
    const statusM = [new THREE.MeshBasicMaterial({ color: 0x0a1a10, toneMapped: false, fog: false }), new THREE.MeshBasicMaterial({ color: 0x1a1206, toneMapped: false, fog: false }), new THREE.MeshBasicMaterial({ color: 0x1a0606, toneMapped: false, fog: false })];
    for (let i = 0; i < 3; i++) box(0.46, 0.13, 0.08, statusM[i], -0.9 + i * 0.9, 1.48, 1.94, { parent: G, cast: false, recv: false });
    const panelTex = canvasTex(512, 128, (g, w, h) => {
      g.fillStyle = '#07111c'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffb340'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#ffd080'; g.font = '900 62px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('3D PRINTER · MK-IV', w / 2, h / 2 + 2);
      g.fillStyle = '#38b6ff'; g.font = '900 34px "Segoe UI",Arial'; g.textAlign = 'left'; g.fillText('EXTRUDE', 26, 28);
      g.textAlign = 'right'; g.fillText('READY', w - 26, h - 24);
    });
    const panelMat = new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false, fog: false });
    rbox(2.95, 0.66, 0.1, 0.05, plasticM, 0, 4.72, 0.27, { parent: G, cast: false });
    plane(2.75, 0.56, panelMat, 0, 4.72, 0.33, { parent: G, cast: false, recv: false });
    const beaconM = new THREE.MeshBasicMaterial({ color: 0x2a0606, toneMapped: false, fog: false });
    cyl(0.2, 0.26, 0.42, beaconM, 0, 5.12, 0, { parent: G, cast: false, seg: 12 });
    // repair hatch (opens in repair mode)
    const hatch = new THREE.Group(); hatch.position.set(-2.04, 1.0, 0.55); G.add(hatch);
    rbox(0.1, 1.0, 1.5, 0.04, frameM, 0, 0, 0, { parent: hatch, cast: false });
    box(0.06, 0.5, 0.5, D4_STYLE.red, -0.07, 0, 0, { parent: hatch, cast: false, recv: false });
    // floating label above the (scaled) printer
    const lbl = new THREE.Sprite(tagMat('3D PRINTER · MK-IV', '#ffd080', 40)); lbl.position.set(0, 5.72, 0); lbl.scale.set(2.9, 0.51, 1); G.add(lbl);

    printerRefs = { bedG: bedG, carG: carG, nozzle: nozzle, nozzleM: nozzleM, statusM: statusM, beaconM: beaconM, hatch: hatch, piece: piece, lbl: lbl, spoolG: spoolG, wireBase: 0x0a0a0a };
  }

  /* ---- EPSTINIAN ANNIHILATOR sword pickup ---- */
  function buildSword() {
    swordG = new THREE.Group(); swordG.position.set(SWX, 0, SWZ); swordG.visible = false; stageG.add(swordG);
    const goldM = new THREE.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffc850, emissiveIntensity: 1.05, roughness: 0.25, metalness: 0.85 });
    const glowM = new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    const holder = new THREE.Group(); holder.position.y = 0.25; swordG.add(holder);
    // blade (planted tip-down like a holy relic)
    const blade = new THREE.Group(); holder.add(blade);
    box(0.16, 1.55, 0.035, goldM, 0, 1.15, 0, { parent: blade, cast: false });
    box(0.05, 1.45, 0.06, glowM, 0, 1.15, 0, { parent: blade, cast: false, recv: false });
    box(0.42, 0.1, 0.12, goldM, 0, 1.98, 0, { parent: blade, cast: false });
    sph(0.09, goldM, 0, 2.2, 0, { parent: blade, cast: false, ws: 10, hs: 8 });
    cyl(0.055, 0.055, 0.42, md4(0x3a2a12, { roughness: 0.5, metalness: 0.6 }), 0, 2.32, 0, { parent: blade, cast: false, seg: 10 });
    // ground ring + beam + halo
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 8, 40), glowM); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; swordG.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.95, 28), new THREE.MeshBasicMaterial({ map: null, color: 0xffd76a, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; swordG.add(disc);
    const beamM = new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.5, 18, 14, 1, true), beamM); beam.position.y = 9; swordG.add(beam);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: null, color: 0xffe9a8, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })); halo.position.set(0, 2.4, 0); halo.scale.set(1.8, 1.8, 1); swordG.add(halo);
    const tag = new THREE.Sprite(tagMat('EPSTINIAN ANNIHILATOR', '#ffe9a8', 40)); tag.position.set(0, 3.9, 0); tag.scale.set(4.6, 0.8, 1); swordG.add(tag);
    swordRefs = { holder: holder, blade: blade, halo: halo, ring: ring, disc: disc, beamM: beamM, tag: tag };
  }

  /* ---- FX pool ---- */
  function buildPools() {
    if (fxBuilt) return; fxBuilt = true;
    glowTex = canvasTex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    glowTex.generateMipmaps = false; glowTex.minFilter = THREE.LinearFilter;
    for (let i = 0; i < 32; i++) {
      const m = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
      const sp = new THREE.Sprite(m); sp.visible = false; sp.renderOrder = 7; stageG.add(sp);
      FXS.push({ on: false, sp: sp, mat: m, t: 0, dur: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, op: 1, g: 0 });
    }
    // fragments (points)
    PTS.pos = new Float32Array(PTS.n * 3); PTS.vel = new Float32Array(PTS.n * 3); PTS.life = new Float32Array(PTS.n);
    for (let i = 0; i < PTS.n; i++) PTS.pos[i * 3 + 1] = -100;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(PTS.pos, 3));
    PTS.mat = new THREE.PointsMaterial({ map: glowTex, color: 0xfff0c0, size: 0.26, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
    PTS.pts = new THREE.Points(geo, PTS.mat); PTS.pts.frustumCulled = false; PTS.pts.visible = false; PTS.pts.renderOrder = 8; stageG.add(PTS.pts);

    /* ---- ambient pocket-dimension particle field: drifting 0/1 data bits, floating sparks, wind streaks ---- */
    const mkBitTex = (ch) => {
      const t = canvasTex(64, 64, (g) => {
        g.clearRect(0, 0, 64, 64); g.fillStyle = '#e8f8ff'; g.font = '900 54px Consolas,"Courier New",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = '#6fcbff'; g.shadowBlur = 10; g.fillText(ch, 32, 35);
      });
      t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
    };
    const mkField = (n, tex, col, size, op, yMin, yMax) => {
      const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = rnd(-20, 20); pos[i * 3 + 1] = rnd(yMin, yMax); pos[i * 3 + 2] = rnd(-20, 20);
        vel[i * 3] = rnd(-0.35, 0.35); vel[i * 3 + 1] = rnd(-0.7, -0.15); vel[i * 3 + 2] = rnd(-0.35, 0.35);
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ map: tex, color: col, size: size, sizeAttenuation: true, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
      const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 6; stageG.add(pts);
      return { pts: pts, pos: pos, vel: vel, n: n, mat: mat, yMin: yMin, yMax: yMax };
    };
    AMB.b0 = mkField(70, mkBitTex('0'), 0x6fcbff, 0.36, 0.9, 0.3, 15);
    AMB.b1 = mkField(70, mkBitTex('1'), 0xa9e4ff, 0.36, 0.9, 0.3, 15);
    AMB.sp = mkField(60, glowTex, 0x9fe0ff, 0.17, 0.8, 0.2, 14);
    for (let i = 0; i < AMB.sp.n; i++) AMB.sp.vel[i * 3 + 1] = rnd(0.2, 0.9);
    AMB.streaks.length = 0;
    const stMat = new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 0.06), stMat); m.visible = false; m.renderOrder = 5; stageG.add(m);
      AMB.streaks.push({ m: m, x: -40, y: 0, z: 0, v: 22, on: false });
    }
  }
  const AMB = { b0: null, b1: null, sp: null, streaks: [], t: 0 };
  function ambTick(dt) {
    for (let f = 0; f < 3; f++) {
      const F = f === 0 ? AMB.b0 : (f === 1 ? AMB.b1 : AMB.sp); if (!F) continue;
      const pos = F.pos, vel = F.vel, n = F.n, yMin = F.yMin, yMax = F.yMax;
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        if (pos[j + 1] < yMin) { pos[j + 1] = yMax; pos[j] = rnd(-20, 20); pos[j + 2] = rnd(-20, 20); }
        else if (pos[j + 1] > yMax + 1) pos[j + 1] = yMin;
        if (pos[j] > 20) pos[j] = -20; else if (pos[j] < -20) pos[j] = 20;
        if (pos[j + 2] > 20) pos[j + 2] = -20; else if (pos[j + 2] < -20) pos[j + 2] = 20;
      }
      F.pts.geometry.attributes.position.needsUpdate = true;
    }
    AMB.t -= dt;
    if (AMB.t <= 0) {
      AMB.t = rnd(0.08, 0.2);
      for (let i = 0; i < AMB.streaks.length; i++) {
        const s = AMB.streaks[i]; if (s.on) continue;
        s.on = true; s.x = -26; s.y = rnd(1.0, 12); s.z = rnd(-17, 17); s.v = rnd(20, 34); s.m.visible = true;
        s.m.position.set(s.x, s.y, s.z); s.m.rotation.set(0, 0, 0);
        break;
      }
    }
    for (let i = 0; i < AMB.streaks.length; i++) {
      const s = AMB.streaks[i]; if (!s.on) continue;
      s.x += s.v * dt; s.m.position.x = s.x;
      if (s.x > 26) { s.on = false; s.m.visible = false; }
    }
  }
  let fxsIdx = 0;
  function glow(x, y, z, col, s0, s1, dur, op, vx, vy, vz, g) {
    const f = FXS[fxsIdx++ % FXS.length]; if (!f) return;
    f.on = true; f.t = 0; f.dur = dur; f.x = x - X; f.y = y; f.z = z - Z; f.vx = vx || 0; f.vy = vy || 0; f.vz = vz || 0; f.s0 = s0; f.s1 = s1; f.op = op == null ? 1 : op; f.g = g || 0;
    f.mat.color.setHex(col); f.mat.opacity = op == null ? 1 : op; f.sp.position.set(f.x, f.y, f.z); f.sp.scale.set(s0, s0, 1); f.sp.visible = true;
  }
  function fxTick(dt) {
    for (let i = 0; i < FXS.length; i++) {
      const f = FXS[i]; if (!f.on) continue;
      f.t += dt; if (f.t >= f.dur) { f.on = false; f.sp.visible = false; f.mat.opacity = 0; continue; }
      const k = f.t / f.dur;
      f.vy -= f.g * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const s = f.s0 + (f.s1 - f.s0) * k;
      f.sp.position.set(f.x, f.y, f.z); f.sp.scale.set(s, s, 1);
      f.mat.opacity = f.op * (1 - k) * (0.75 + 0.25 * Math.sin(f.t * 34 + i));
    }
    if (PTS.pts && PTS.pts.visible) {
      let any = false; const pos = PTS.pos, vel = PTS.vel, life = PTS.life;
      for (let i = 0; i < PTS.n; i++) {
        const j = i * 3; if (life[i] <= 0) { if (pos[j + 1] > -50) { pos[j + 1] = -100; } continue; }
        any = true; life[i] -= dt; vel[j + 1] -= 8.5 * dt;
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        if (pos[j + 1] < 0.06) { pos[j + 1] = 0.06; vel[j + 1] *= -0.38; vel[j] *= 0.6; vel[j + 2] *= 0.6; }
      }
      PTS.pts.geometry.attributes.position.needsUpdate = true;
      if (!any) { PTS.pts.visible = false; PTS.mat.opacity = 0; }
    }
  }
  function frags(cx, cy, cz, n, spd, col) {
    if (!PTS.pts) return;
    PTS.mat.color.setHex(col || 0xfff0c0); PTS.mat.opacity = 1; PTS.pts.visible = true;
    const pos = PTS.pos, vel = PTS.vel, life = PTS.life;
    let c = 0;
    for (let i = 0; i < PTS.n && c < n; i++) {
      if (life[i] > 0) continue;
      const j = i * 3, a = Math.random() * 6.2832, e = rnd(-0.2, 1.1), sp = spd * rnd(0.35, 1);
      pos[j] = cx - X + rnd(-0.5, 0.5); pos[j + 1] = cy + rnd(-0.4, 0.4); pos[j + 2] = cz - Z + rnd(-0.5, 0.5);
      vel[j] = Math.cos(a) * Math.cos(e) * sp; vel[j + 1] = Math.sin(e) * sp + 2.5; vel[j + 2] = Math.sin(a) * Math.cos(e) * sp;
      life[i] = rnd(0.7, 1.5); c++;
    }
    PTS.pts.geometry.attributes.position.needsUpdate = true;
  }
  function explosionFx(x, z, size) {
    const y = 2.2 * size;
    glow(x, y, z, 0xffffff, 1.0 * size, 9 * size, 0.55, 1, 0, 0.6, 0);
    glow(x, y, z, 0x9fd8ff, 2.0 * size, 13 * size, 0.85, 0.85, 0, 0.5, 0);
    glow(x - 1.2 * size, y + 0.8, z, 0xffc070, 0.8 * size, 7 * size, 0.7, 0.8, -1.2, 1.2, 0, 2);
    glow(x + 1.4 * size, y + 1.0, z + 0.5, 0xff8a40, 0.7 * size, 6 * size, 0.75, 0.75, 1.2, 1.4, 0, 2);
    glow(x, y + 1.5, z - 0.8, 0x6a7a90, 2.2 * size, 8 * size, 1.6, 0.45, 0, 0.9, 0);
    glow(x, 1.0, z, 0xbfe6ff, 1.4 * size, 11 * size, 0.4, 0.9, 0, 0, 0);
    frags(x, y + 0.5, z, 34, 9 * size, 0xffe6b0);
    D.shake = Math.max(D.shake, 1.8 * size); D.kick = Math.max(D.kick, 0.6 * size);
    glow(x, 0.6, z, 0xcfeaff, 1.6 * size, 15 * size, 0.7, 0.6, 0, 0, 0);
    fxLight.position.set(x - X, 3.5, z - Z); D.flashT = Math.max(D.flashT, 1);
  }

  /* ---- blocky humanoids: guests (phase 1) + flag soldiers (phase 2) ---- */
  function buildBlockHumanoid(M) {
    const g = new THREE.Group();
    const parts = {};
    const mkLeg = (sx) => {
      const p = new THREE.Group(); p.position.set(sx * 0.19, 0.82, 0); g.add(p);
      rbox(0.31, 0.82, 0.33, 0.05, M.legs, 0, -0.41, 0, { parent: p, cast: false });
      return p;
    };
    parts.legL = mkLeg(-1); parts.legR = mkLeg(1);
    rbox(0.74, 0.82, 0.40, 0.07, M.torso, 0, 1.24, 0, { parent: g, cast: false });
    if (M.torsoFront) { const fp = plane(0.62, 0.5, M.torsoFront, 0, 1.26, 0.206, { parent: g, cast: false, recv: false }); parts.front = fp; }
    const mkArm = (sx) => {
      const p = new THREE.Group(); p.position.set(sx * 0.53, 1.6, 0); g.add(p);
      rbox(0.27, 0.82, 0.30, 0.06, M.arms, 0, -0.41, 0, { parent: p, cast: false });
      if (M.sleeve) rbox(0.29, 0.26, 0.32, 0.06, M.sleeve, 0, -0.13, 0, { parent: p, cast: false });
      return p;
    };
    parts.armL = mkArm(-1); parts.armR = mkArm(1);
    const hm = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), [M.headSide, M.headSide, M.headSide, M.headSide, M.headFront, M.headSide]);
    hm.position.set(0, 1.92, 0); hm.castShadow = false; hm.receiveShadow = false; g.add(hm);
    parts.head = hm;
    parts.g = g;
    return parts;
  }

  function buildActors() {
    if (D.minions.length) return;
    // --- guests ---
    const faceTexG = makeGuestFaceTex();
    const headSide = md4(0xf2c53d, { roughness: 0.62, metalness: 0.05 });
    const headFront = new THREE.MeshStandardMaterial({ map: faceTexG, roughness: 0.62, metalness: 0.05 });
    const shirtCols = ['#2a7f8f', '#6b7078', '#243a66', '#3f6e4a', '#7a3a3a', '#4a4a52'];
    const shirtDark = ['#1d5a66', '#4b4f56', '#182846', '#2c4f35', '#582929', '#34343a'];
    const pantsCols = [0x262b36, 0x1e2a44, 0x30343c, 0x2a2f3a, 0x3a2f44, 0x22262e];
    const guestTag = tagMat('Guest', '#ffffff', 54);
    const sahurTag = tagMat('Tung Tung Tung Sahur', '#ffe2b0', 40);
    // wood-grain + carved-face textures for Tung Tung Tung Sahur (3 of the 6 summons): tall kentongan/drum log,
    // warm natural brown wood with strong vertical grain, big uncanny eyes, carved brows/nose and a wide toothy grin
    const woodTex = canvasTex(512, 512, (g, w, h) => {
      const bg = g.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, '#8f5d33'); bg.addColorStop(0.45, '#aa7443'); bg.addColorStop(0.72, '#966336'); bg.addColorStop(1, '#7d4e29');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 110; i++) {
        const x = Math.random() * w, ww = 2 + Math.random() * 8;
        const dark = Math.random() < 0.72;
        g.fillStyle = dark ? 'rgba(' + (54 + Math.random() * 34 | 0) + ',' + (31 + Math.random() * 22 | 0) + ',13,' + (0.10 + Math.random() * 0.28).toFixed(2) + ')'
          : 'rgba(225,175,115,' + (0.05 + Math.random() * 0.12).toFixed(2) + ')';
        const ph = Math.random() * 6.3, amp = 3 + Math.random() * 9;
        g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= h; y += 20) g.lineTo(x + Math.sin(y * 0.035 + ph) * amp + (Math.random() - 0.5) * 3, y); g.lineTo(x + ww, h);
        for (let y = h; y >= 0; y -= 20) g.lineTo(x + ww + Math.sin(y * 0.035 + ph) * amp, y); g.closePath(); g.fill();
      }
      for (let i = 0; i < 7; i++) {
        const kx = Math.random() * w, ky = Math.random() * h, rx = 12 + Math.random() * 12, ry = 20 + Math.random() * 24;
        g.strokeStyle = 'rgba(48,27,11,0.62)'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(kx, ky, rx, ry, 0.15, 0, 6.3); g.stroke();
        g.strokeStyle = 'rgba(48,27,11,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(kx, ky, rx * 0.48, ry * 0.48, 0.15, 0, 6.3); g.stroke();
      }
      for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(60,34,15,0.20)'; g.lineWidth = 1.5; const yy = Math.random() * h; g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy + (Math.random() - 0.5) * 10); g.stroke(); }
    });
    woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(1.25, 1.55);
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xffffff, roughness: 0.82, metalness: 0.02 });
    const woodDarkM = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x8f6a45, roughness: 0.86, metalness: 0.02 });
    const leafM = md4(0x4f8f3a, { roughness: 0.7, metalness: 0.05 });
    const carveM = md4(0x1a1008, { roughness: 0.9, metalness: 0.0 });
    const sahurEyeM = new THREE.MeshStandardMaterial({ color: 0xf3e8cc, roughness: 0.48, metalness: 0.0, emissive: 0x2b2114, emissiveIntensity: 0.42 });
    const sahurTapeM = md4(0x26180d, { roughness: 0.88, metalness: 0.02 });
    const sahurFaceTex = canvasTex(256, 168, (g, w, h) => {
      g.fillStyle = '#8a5a31'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { g.fillStyle = i % 3 ? 'rgba(52,29,12,0.24)' : 'rgba(220,172,112,0.11)'; g.fillRect(Math.random() * w, 0, 2 + Math.random() * 6, h); }
      // sanded lighter face patch
      const fg = g.createRadialGradient(128, 80, 10, 128, 84, 108);
      fg.addColorStop(0, 'rgba(210,154,94,0.34)'); fg.addColorStop(0.62, 'rgba(190,132,76,0.16)'); fg.addColorStop(1, 'rgba(120,74,38,0)');
      g.fillStyle = fg; g.beginPath(); g.ellipse(128, 84, 116, 76, 0, 0, 6.3); g.fill();
      // deep carved eye sockets behind the 3D eyeballs
      const eyeAt = (ex) => {
        g.fillStyle = 'rgba(16,8,3,0.92)'; g.beginPath(); g.arc(ex, 57, 31, 0, 6.3); g.fill();
        g.strokeStyle = 'rgba(46,24,10,0.95)'; g.lineWidth = 6; g.beginPath(); g.arc(ex, 57, 33, 0, 6.3); g.stroke();
        g.strokeStyle = 'rgba(235,190,128,0.25)'; g.lineWidth = 2; g.beginPath(); g.arc(ex, 57, 35, 3.4, 5.5); g.stroke();
      };
      eyeAt(66); eyeAt(190);
      // heavy carved angry brows (inner ends lower)
      g.strokeStyle = '#1a0d06'; g.lineWidth = 12; g.lineCap = 'round';
      g.beginPath(); g.moveTo(27, 18); g.lineTo(96, 40); g.stroke();
      g.beginPath(); g.moveTo(229, 18); g.lineTo(160, 40); g.stroke();
      g.strokeStyle = 'rgba(232,186,126,0.22)'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(29, 12); g.lineTo(94, 34); g.stroke();
      g.beginPath(); g.moveTo(227, 12); g.lineTo(162, 34); g.stroke();
      // carved nose root / shadow (3D wooden wedge sits in front)
      g.fillStyle = 'rgba(30,15,6,0.72)'; g.beginPath(); g.moveTo(113, 62); g.lineTo(143, 62); g.lineTo(137, 110); g.lineTo(128, 118); g.lineTo(119, 110); g.closePath(); g.fill();
      // wide uncanny toothy grin
      g.fillStyle = '#170b05'; g.beginPath(); g.ellipse(128, 139, 69, 23, 0, 0, 6.3); g.fill();
      g.strokeStyle = '#241208'; g.lineWidth = 5; g.beginPath(); g.ellipse(128, 139, 71, 25, 0, 0, 6.3); g.stroke();
      g.fillStyle = '#ead7ae';
      for (let i = 0; i < 6; i++) {
        const tx = 78 + i * 15, th = 10 + ((i * 5) % 4);
        g.fillRect(tx, 122, 11, th); g.fillRect(tx, 156 - th + 2, 11, th - 2);
      }
      g.fillStyle = 'rgba(40,20,8,0.55)';
      for (let i = 0; i < 6; i++) g.fillRect(88 + i * 15, 122, 3, 34);
      // cheek creases + chin grain
      g.strokeStyle = 'rgba(38,20,8,0.6)'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(52, 124); g.lineTo(38, 138); g.stroke();
      g.beginPath(); g.moveTo(204, 124); g.lineTo(218, 138); g.stroke();
    });
    const sahurFaceM = new THREE.MeshStandardMaterial({ map: sahurFaceTex, roughness: 0.85, metalness: 0.02 });
    for (let i = 0; i < GUEST_N; i++) {
      if (i < GUEST_N / 2) {
        // --- Roblox-style Guest (half of the summons) ---
        const pants = md4(pantsCols[i % pantsCols.length], { roughness: 0.7, metalness: 0.05 });
        const shirt = md4(new THREE.Color(shirtCols[i % shirtCols.length]).getHex(), { roughness: 0.72, metalness: 0.05 });
        const shirtT = makeGuestShirtTex(shirtCols[i % shirtCols.length], shirtDark[i % shirtDark.length]);
        const frontMat = new THREE.MeshStandardMaterial({ map: shirtT, roughness: 0.72, metalness: 0.05 });
        const skin = md4(0xf2c53d, { roughness: 0.62, metalness: 0.05 });
        const rig = buildBlockHumanoid({ headSide: headSide, headFront: headFront, torso: shirt, torsoFront: frontMat, arms: skin, sleeve: shirt, legs: pants });
        rig.g.visible = false; stageG.add(rig.g);
        const tag = new THREE.Sprite(guestTag); tag.position.set(0, 2.52, 0); tag.scale.set(0.86, 0.15, 1); rig.g.add(tag);
        rig.tag = tag;
        D.minions.push({ on: false, idx: i, kind: 'guest', hp: GUEST_HP, x: 0, z: Z, tx: 0, tz: Z, yaw: 0, g: rig.g, rig: rig, atkT: 0, cd: rnd(0.3, 1.0), mv: 0, ph: i * 1.7, spawnT: 0, hitT: 0, dead: false });
      } else {
        // --- Tung Tung Tung Sahur (tall wooden-log creature with a baseball bat) ---
        const rig = makeSahurRig(woodMat, woodDarkM, sahurFaceM, leafM, carveM, sahurEyeM, sahurTapeM);
        rig.g.visible = false; stageG.add(rig.g);
        const tag = new THREE.Sprite(sahurTag); tag.position.set(0, 3.2, 0); tag.scale.set(1.9, 0.27, 1); rig.g.add(tag);
        rig.tag = tag;
        D.minions.push({ on: false, idx: i, kind: 'sahur', hp: GUEST_HP, x: 0, z: Z, tx: 0, tz: Z, yaw: 0, g: rig.g, rig: rig, atkT: 0, cd: rnd(0.3, 1.0), mv: 0, ph: i * 1.7, spawnT: 0, hitT: 0, dead: false });
      }
    }
    // --- flag soldiers ---
    const flagTex = canvasTex(256, 192, flagCanvas);
    flagTex.wrapS = flagTex.wrapT = THREE.ClampToEdgeWrapping;
    const flagM = new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.78, metalness: 0.02, emissive: 0x0b1a3a, emissiveIntensity: 0.25 });
    if (printerRefs && printerRefs.piece) printerRefs.piece.material = flagM;   // the half-printed piece on the bed is flag-textured too
    const flagTag = tagMat('SOLDIER', '#a9d8ff', 46);
    for (let i = 0; i < SOLDIER_CAP; i++) {
      const rig = buildBlockHumanoid({ headSide: flagM, headFront: flagM, torso: flagM, arms: flagM, legs: flagM });
      rig.g.visible = false; stageG.add(rig.g);
      const tag = new THREE.Sprite(flagTag); tag.position.set(0, 2.46, 0); tag.scale.set(0.8, 0.14, 1); rig.g.add(tag); rig.tag = tag;
      D.soldiers.push({ on: false, idx: i, hp: SOLDIER_HP, x: 0, z: Z, tx: 0, tz: Z, yaw: 0, g: rig.g, rig: rig, atkT: 0, cd: rnd(0.4, 1.2), mv: 0, ph: i * 2.1, spawnT: 0, hitT: 0 });
    }
    // --- controllers pool ---
    ctrlMarkMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const markGeo = new THREE.RingGeometry(0.62, 0.82, 22);
    const markInner = new THREE.RingGeometry(0.12, 0.24, 14);
    for (let i = 0; i < CTRL_N; i++) {
      const cg = makeController(); cg.visible = false; stageG.add(cg); ctrlPool.push(cg);
      const mk = new THREE.Group(); mk.visible = false; stageG.add(mk);
      const r1 = new THREE.Mesh(markGeo, ctrlMarkMat); r1.rotation.x = -Math.PI / 2; r1.position.y = 0.04; mk.add(r1);
      const r2 = new THREE.Mesh(markInner, ctrlMarkMat); r2.rotation.x = -Math.PI / 2; r2.position.y = 0.045; mk.add(r2);
      ctrlMarkPool.push(mk);
    }
  }
  /* Tung Tung Tung Sahur (Indonesian brainrot wooden-log/drum guardian):
     tall kentongan wooden column body with strong vertical wood grain and binding bands, carved drum head with big
     bulging uncanny eyes, heavy angry carved brows, protruding carved nose wedge and a wide toothy carved grin,
     gnarled twig + leaf crown, branch arms with elbows, sturdy legs/feet, and a clearly tapered wooden baseball bat
     (knob, taped handle, flared barrel, rounded fat cap) gripped in the right hand. Rig additions: body (lean/twist
     pivot), head, foreL/foreR (elbow pivots), bat. legL/legR/armL/armR keep the original guest interface. */
  function makeSahurRig(woodMat, woodDark, faceMat, leafM, carveM, eyeM, tapeM) {
    const g = new THREE.Group(); const parts = { g: g };
    const mkLeg = (sx) => {
      const p = new THREE.Group(); p.position.set(sx * 0.19, 0.76, 0); g.add(p);
      cyl(0.155, 0.195, 0.72, woodDark, 0, -0.37, 0, { parent: p, cast: false, seg: 8 });
      box(0.27, 0.12, 0.38, woodDark, 0, -0.70, 0.07, { parent: p, cast: false });
      return p;
    };
    parts.legL = mkLeg(-1); parts.legR = mkLeg(1);
    // upper-body pivot at hip height: leaning/twisting/torso lunge without moving the root hitbox
    const body = new THREE.Group(); body.position.set(0, 0.75, 0); g.add(body); parts.body = body;
    // trunk: tall vertical log, slightly narrower at the top, with two dark binding/rope bands + knots
    cyl(0.44, 0.53, 1.55, woodMat, 0, 0.67, 0, { parent: body, cast: false, seg: 12 });
    cyl(0.520, 0.522, 0.075, woodDark, 0, 0.30, 0, { parent: body, cast: false, seg: 12 });
    cyl(0.474, 0.478, 0.07, woodDark, 0, 1.08, 0, { parent: body, cast: false, seg: 12 });
    sph(0.075, woodDark, 0.24, 0.78, 0.44, { parent: body, cast: false, ws: 8, hs: 6, sc: [1.0, 1.35, 0.35] });
    sph(0.055, woodDark, -0.29, 0.27, 0.39, { parent: body, cast: false, ws: 8, hs: 6, sc: [1.0, 1.2, 0.35] });
    // broken branch stub on the trunk
    cyl(0.075, 0.11, 0.32, woodDark, -0.50, 0.55, -0.08, { parent: body, rz: 1.15, rx: 0.25, cast: false, seg: 6 });
    // head log/drum with carved face plane + 3D eyes/nose/mouth + twig leaf crown
    const head = new THREE.Group(); head.position.set(0, 1.67, 0); body.add(head); parts.head = head;
    cyl(0.43, 0.47, 0.68, woodMat, 0, 0, 0, { parent: head, cast: false, seg: 12 });
    cyl(0.445, 0.445, 0.045, woodDark, 0, 0.345, 0, { parent: head, cast: false, seg: 12 });
    cyl(0.475, 0.475, 0.05, woodDark, 0, -0.34, 0, { parent: head, cast: false, seg: 12 });
    plane(0.68, 0.50, faceMat, 0, 0.02, 0.468, { parent: head, cast: false, recv: false });
    for (let e = -1; e <= 1; e += 2) {
      sph(0.088, eyeM, e * 0.165, 0.10, 0.452, { parent: head, cast: false, ws: 12, hs: 8, sc: [1.0, 1.05, 0.62] });
      sph(0.040, carveM, e * 0.165, 0.092, 0.515, { parent: head, cast: false, ws: 8, hs: 6 });
    }
    mesh(new THREE.ConeGeometry(0.10, 0.26, 4), woodDark, 0, -0.01, 0.54, { parent: head, rx: Math.PI / 2, ry: Math.PI / 4, cast: false, recv: false });
    box(0.35, 0.032, 0.055, woodDark, 0, -0.228, 0.472, { parent: head, cast: false });   // carved lower-lip / chin ledge under the painted grin
    cyl(0.022, 0.035, 0.22, woodDark, 0.02, 0.44, 0, { parent: head, rz: 0.18, cast: false, seg: 6 });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.35;
      mesh(new THREE.ConeGeometry(0.085, 0.36, 5), leafM, Math.cos(a) * 0.12, 0.54 + (i % 2) * 0.03, Math.sin(a) * 0.12, { parent: head, rx: Math.sin(a) * 0.95, rz: -Math.cos(a) * 0.95, cast: false, recv: false, sc: [1, 1, 0.55] });
    }
    // branch arms with elbow pivots + knotted wooden hands
    const mkArm = (sx) => {
      const sh = new THREE.Group(); sh.position.set(sx * 0.54, 1.20, 0); body.add(sh);
      cyl(0.09, 0.125, 0.62, woodMat, 0, -0.31, 0, { parent: sh, cast: false, seg: 8 });
      const fore = new THREE.Group(); fore.position.set(0, -0.62, 0); sh.add(fore);
      cyl(0.075, 0.10, 0.58, woodMat, 0, -0.29, 0, { parent: fore, cast: false, seg: 8 });
      sph(0.13, woodDark, 0, -0.60, 0, { parent: fore, cast: false, ws: 8, hs: 6 });
      return { sh: sh, fore: fore };
    };
    const armL = mkArm(-1), armR = mkArm(1);
    parts.armL = armL.sh; parts.foreL = armL.fore; parts.armR = armR.sh; parts.foreR = armR.fore;
    // wooden baseball bat: knob at the hand, dark taped grip, flared barrel, fat rounded barrel cap
    const bat = new THREE.Group(); bat.position.set(0, -0.61, 0.03); armR.fore.add(bat); parts.bat = bat;
    cyl(0.082, 0.070, 0.055, woodDark, 0, 0.025, 0, { parent: bat, cast: false, seg: 10 });
    cyl(0.050, 0.062, 0.34, tapeM, 0, -0.165, 0, { parent: bat, cast: false, seg: 10 });
    cyl(0.064, 0.064, 0.028, carveM, 0, -0.11, 0, { parent: bat, cast: false, seg: 10 });
    cyl(0.064, 0.064, 0.028, carveM, 0, -0.23, 0, { parent: bat, cast: false, seg: 10 });
    cyl(0.068, 0.150, 0.80, woodMat, 0, -0.73, 0, { parent: bat, cast: false, seg: 12 });
    sph(0.150, woodMat, 0, -1.13, 0, { parent: bat, cast: false, ws: 12, hs: 8, sc: [1, 0.55, 1] });
    // initial over-the-shoulder carry pose so prewarm/idle frames already show the bat raised, not dangling
    parts.armR.rotation.x = 0.45; parts.foreR.rotation.x = -2.15; parts.bat.rotation.x = 2.52 - (0.45 - 2.15);
    parts.armL.rotation.x = -0.22; parts.foreL.rotation.x = -0.28;
    return parts;
  }
  const CTRL_COLS = [null];
  function makeController() {
    // root (rises out of the floor); holder is rotated upright so the pad face shows to the arena
    const root = new THREE.Group();
    const holder = new THREE.Group(); holder.rotation.x = -1.12; holder.rotation.z = 0.1; holder.position.y = 0.2; root.add(holder);
    const body = md4(0x15171d, { roughness: 0.38, metalness: 0.35 });
    const grip = md4(0x1d2028, { roughness: 0.45, metalness: 0.3 });
    const stick = md4(0x0b0c10, { roughness: 0.5, metalness: 0.2 });
    rbox(0.64, 0.15, 0.32, 0.07, body, 0, 0, 0, { parent: holder, cast: false });
    for (const sx of [-1, 1]) rbox(0.17, 0.16, 0.34, 0.08, grip, sx * 0.31, -0.055, 0.03, { parent: holder, rz: sx * 0.38, ry: sx * 0.28, cast: false });
    // sticks
    for (const sx of [-1, 1]) { cyl(0.05, 0.05, 0.07, stick, sx * 0.135, 0.1, 0.035, { parent: holder, cast: false, seg: 10 }); cyl(0.075, 0.075, 0.025, md4(0x2a2e38, { roughness: 0.6 }), sx * 0.135, 0.145, 0.035, { parent: holder, cast: false, seg: 12 }); }
    // d-pad
    box(0.12, 0.035, 0.04, stick, -0.19, 0.09, -0.06, { parent: holder, cast: false });
    box(0.04, 0.035, 0.12, stick, -0.19, 0.09, -0.06, { parent: holder, cast: false });
    // face buttons
    const bc = [0x53e06a, 0xe05a4a, 0x5a9ae8, 0xe8c85a];
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      cyl(0.036, 0.036, 0.035, new THREE.MeshBasicMaterial({ color: bc[i], toneMapped: false, fog: false }), 0.2 + Math.cos(a) * 0.07, 0.095, -0.075 + Math.sin(a) * 0.07, { parent: holder, cast: false, recv: false, seg: 8 });
    }
    // touchpad
    box(0.18, 0.03, 0.13, md4(0x2a3040, { roughness: 0.25, metalness: 0.5 }), 0, 0.085, -0.005, { parent: holder, cast: false });
    // glowing underside edge (makes the stab read in the dark)
    box(0.5, 0.02, 0.02, D4_STYLE.red, 0, -0.085, -0.155, { parent: holder, cast: false, recv: false });
    root.userData.holder = holder;
    return root;
  }

  /* ================================================================================================
     5. PLAYER HELPERS (hurt, down/respawn, strike routing)
     ================================================================================================ */
  function hurt(dmg, sx, sz, big) {
    if (!D.active) return;
    if (typeof FIGHT === 'undefined' || FIGHT.dead || FIGHT.downed || D.respawnT > 0 || D.dying) return;
    if (MOVE.invuln > 0) return;
    let d = Math.max(1, Math.round(+dmg || 10)), blocked = false;
    if (MOVE.blocking && MOVE.guardBreak <= 0) { blocked = true; d = Math.max(1, Math.round(d * 0.5)); }
    FIGHT.hp = Math.max(0, FIGHT.hp - d); FIGHT.hitCount = (FIGHT.hitCount || 0) + 1;
    FIGHT.hitFlash = blocked ? 0.55 : 1;
    camShake = Math.max(camShake, blocked ? 0.9 : 1.35);
    if (typeof sfx === 'function') sfx(blocked ? 'block' : 'hurt');
    if (typeof vmPlay === 'function') vmPlay(blocked ? 'guardhit' : 'flinch', 0.32, blocked ? 0.85 : 1);
    const ax = player.x - sx, az = player.z - sz, L = Math.hypot(ax, az) || 1;
    const kb = big ? 5.2 : 2.3;
    player.vx += ax / L * kb; player.vz += az / L * kb;
    if (!blocked && big && player.onGround) { player.vy = Math.max(player.vy, 2.4); player.onGround = false; }
    D.kick = Math.max(D.kick, big ? 0.75 : 0.4); D.flashT = Math.max(D.flashT, big ? 0.9 : 0.45);
    if (typeof spawnHitFx === 'function') { try { spawnHitFx({ x: player.x - Math.sin(player.yaw) * 0.2, y: player.y + 1.3, z: player.z - Math.cos(player.yaw) * 0.2 }, { x: -ax, z: -az }, { heavy: !!big, blocked: blocked, weapon: 'boss' }); } catch (e) { } }
    if (FIGHT.hp <= 0) downLocal();
    const sf = document.getElementById('selfbar');
    if (sf) { const pc = Math.max(0, Math.min(100, FIGHT.hp / maxHpVal() * 100)); sf.style.width = pc + '%'; }
    try { if (typeof mpSendState === 'function') mpSendState(); } catch (e) { }
  }
  function downLocal() {
    // Dying inside the MONITORVERSE ejects the player back to the spare room (no respawn inside the verse).
    if (D.dying) return;
    D.dying = true;
    D.respawnT = 0;
    FIGHT.hp = 0; FIGHT.downed = true; FIGHT.downT = (typeof totalT === 'number' ? totalT : 0); FIGHT.atk.on = false; FIGHT.buffer = null; FIGHT.killedBy = 'd4n1gx';
    if (MOVE.rollT > 0) MOVE.rollT = 0;
    if (typeof sfx === 'function') sfx('ko', 0.9);
    d4Toast('D4N1GX-48 GOT YOU — EJECTED FROM THE MONITORVERSE', false);
    try { d4FadeTo(1, 0.22, '#dff4ff'); } catch (e) { }
    setTimeout(function () {
      try { if (D.active) stop(true); } catch (e) { }
    }, 260);
  }
  function respawnLocal() {
    D.respawnT = 0;
    if (!D.active) return;
    if (typeof resetSelf === 'function') resetSelf();
    else { FIGHT.hp = maxHpVal(); FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; }
    let px = SPAWN.x, pz = SPAWN.z;
    if (D.sub === 'rage' || D.sub === 'sword' || D.sub === 'duel') {
      // respawn opposite the boss
      px = X + (D.bx >= X ? -1 : 1) * 12; pz = Z + (D.bz < Z ? 10 : -10);
      px = clamp(px, X - 16, X + 16); pz = clamp(pz, Z - 16, Z + 16);
      if (Math.hypot(px - D.bx, pz - D.bz) < 8) { px = X + 12; pz = Z + 12; }
    }
    player.x = px; player.y = 0; player.z = pz; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
    const tx = (D.sub === 'reveal' || D.sub === 'p1' || D.sub === 'p2cut' || D.sub === 'p2' || D.sub === 'repair' || D.sub === 'p3cut') ? X : (D.sub === 'final' ? X : D.bx);
    const tz = (D.sub === 'rage' || D.sub === 'sword' || D.sub === 'duel') ? D.bz : Z - 11;
    player.yaw = Math.atan2(-(tx - px), -(tz - pz)); player.pitch = 0.04;
    yVis = 0; seated = false; sitBlend = 0;
    if (D.sub === 'p1' || D.sub === 'p2' || D.sub === 'p2cut' || D.sub === 'p3cut') giveGun();
    if (D.sword.held) { FIGHT.wpn = 'holy'; FIGHT.ammo = 0; try { refreshViewWeapon(); } catch (e) { } }
    d4Toast('BACK ONLINE!', true);
  }
  function giveGun() {
    if (typeof FIGHT === 'undefined' || FIGHT.dead || FIGHT.downed) return;
    if (FIGHT.wpn && FIGHT.wpn !== 'gun') { FIGHT.wpn = ''; }
    FIGHT.wpn = 'gun'; FIGHT.ammo = (typeof GUN_MAG === 'number' ? GUN_MAG : 6); if ('reloadT' in FIGHT) FIGHT.reloadT = 0; if (FIGHT.en < 45) FIGHT.en = 100;
    try { refreshViewWeapon(); } catch (e) { }
    try { if (typeof mpSendState === 'function') mpSendState(); } catch (e) { }
  }
  function clearFightWeapon() {
    if (typeof FIGHT === 'undefined' || !FIGHT) return;
    if (FIGHT.wpn === 'gun' || FIGHT.wpn === 'holy') { FIGHT.wpn = ''; FIGHT.ammo = 0; try { refreshViewWeapon(); } catch (e) { } }
  }

  // boss / printer hit spheres (stage-local → world)
  const HIT = { x: X, y: 8.6, z: Z - 11.4, r: 3.0 };
  function bossSphere() {
    if (D.sub === 'rage' || D.sub === 'sword' || D.sub === 'duel' || D.sub === 'final') { HIT.x = D.bx; HIT.y = 4.4; HIT.z = D.bz; HIT.r = 3.0; }
    else { HIT.x = D.hx; HIT.y = D.hy; HIT.z = D.hz; HIT.r = 2.5; }   // follows the weaving monitor head
    return HIT;
  }
  const _rO = new THREE.Vector3(), _rD = new THREE.Vector3();
  /* Optional shot origin/dir (from fireGun's returned shot, plain {x,y,z} or Vector3) overrides the
     live camera ray so D4 tests use the exact ray that was fired; meleeArc is untouched. */
  function raySetOriginDir(origin, dir) {
    if (origin && isFinite(origin.x) && isFinite(origin.y) && isFinite(origin.z)) _rO.set(origin.x, origin.y, origin.z);
    else _rO.set(player.x, player.y + eyeH, player.z);
    if (dir && isFinite(dir.x) && isFinite(dir.y) && isFinite(dir.z)) {
      _rD.set(dir.x, dir.y, dir.z);
      const L = Math.hypot(_rD.x, _rD.y, _rD.z);
      if (L > 1e-6) _rD.multiplyScalar(1 / L); else camera.getWorldDirection(_rD);
    } else camera.getWorldDirection(_rD);
  }
  function raySphere(cx, cy, cz, r, maxD, origin, dir) {
    raySetOriginDir(origin, dir);
    const ox = cx - _rO.x, oy = cy - _rO.y, oz = cz - _rO.z;
    const tca = ox * _rD.x + oy * _rD.y + oz * _rD.z;
    if (tca < 0.5 || tca > maxD) return false;
    const d2 = ox * ox + oy * oy + oz * oz - tca * tca;
    return d2 <= r * r;
  }
  function rayPoint(px, py, pz, r, maxD, origin, dir) {
    raySetOriginDir(origin, dir);
    const ox = px - _rO.x, oy = py - _rO.y, oz = pz - _rO.z;
    const tca = ox * _rD.x + oy * _rD.y + oz * _rD.z;
    if (tca < 0.6 || tca > maxD) return false;
    const d2 = ox * ox + oy * oy + oz * oz - tca * tca;
    return d2 <= r * r;
  }
  function meleeArc(cx, cz, reach, arcCos) {
    const dx = cx - player.x, dz = cz - player.z, d = Math.hypot(dx, dz) || 1e-3;
    if (d > reach) return false;
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const dot = (dx * fx + dz * fz) / d;
    return dot > (arcCos == null ? 0.1 : arcCos) || d < 1.2;
  }

  function applyBossDamage(n, fromPeer) {
    if (!D.active) return;
    n = Math.max(0, Math.round(+n || 0)); if (n <= 0) return;
    if (D.sub === 'p1') {
      D.hp = Math.max(0, D.hp - n); hudDirty();
      D.dmgFxT = 1;
      if (isAuth()) bcast({ t: 'd4', a: 'hp', hp: D.hp });
      if (D.hp <= HP_P2) startP2Cut(isAuth());
      return;
    }
    if (D.sub === 'rage' || D.sub === 'sword' || D.sub === 'duel') {
      D.hp = Math.max(HP_FLOOR, D.hp - Math.min(n, 40)); hudDirty(); D.dmgFxT = 1;
      if (isAuth()) bcast({ t: 'd4', a: 'hp', hp: D.hp });
      if (D.hp <= HP_FLOOR && !D.sword.spawned) spawnSword(isAuth());
      return;
    }
  }
  function applyPrinterDamage(n) {
    if (!D.active || D.sub !== 'repair') return;
    D.prt.hp = Math.max(0, D.prt.hp - Math.max(0, Math.round(n || 0))); hudDirty();
    if (isAuth()) bcast({ t: 'd4', a: 'prt', hp: D.prt.hp });
    if (D.prt.hp <= 0) startP3Cut(isAuth());
  }

  /* ================================================================================================
     6. MINIONS (GUESTS) — phase 1
     ================================================================================================ */
  function minionCount() { let n = 0; for (let i = 0; i < D.minions.length; i++) if (D.minions[i].on) n++; return n; }
  function spawnGuests(auth) {
    for (let i = 0; i < D.minions.length; i++) {
      const m = D.minions[i];
      const a = i / GUEST_N * Math.PI * 2 + 0.5;
      const rad = 8.5 + (i % 2) * 2.2;
      m.x = X + Math.cos(a) * rad; m.z = Z + 4 + Math.sin(a) * rad * 0.8;
      m.x = clamp(m.x, X - 16, X + 16); m.z = clamp(m.z, Z - 14, Z + 16);
      m.tx = m.x; m.tz = m.z;
      m.on = true; m.hp = GUEST_HP; m.atkT = 0; m.cd = rnd(1.2, 2.2); m.spawnT = 0; m.hitT = 0; m.yaw = Math.atan2(player.x - m.x, player.z - m.z);
      m.g.visible = true; m.g.position.set(m.x - X, 0, m.z - Z); m.g.scale.setScalar(0.05);
      glow(m.x, 1.0, m.z, 0x6fcbff, 0.4, 2.6, 0.45, 0.9, 0, 0.6, 0);
      glow(m.x, 1.0, m.z, 0xffffff, 0.2, 1.4, 0.3, 0.9, 0, 0, 0);
    }
    hudDirty();
  }
  function killGuest(i, byPlayer) {
    const m = D.minions[i]; if (!m || !m.on) return;
    m.on = false; m.g.visible = false;
    if (m.kind === 'sahur') {
      // wood clatter pop: splinters + two staggered wooden knocks
      glow(m.x, 1.35, m.z, 0xffe0b0, 0.5, 3.2, 0.4, 1, 0, 0.5, 0);
      glow(m.x, 1.3, m.z, 0xc98a4a, 0.9, 4.6, 0.6, 0.85, 0, 0.7, 0);
      frags(m.x, 1.35, m.z, 16, 6.8, 0xe0a868);
      try { sfx('clat_wood', 1.15); setTimeout(() => { try { sfx('clat_wood', 0.8, 0.78); } catch (e) { } }, 70); } catch (e) { }
      D.shake = Math.max(D.shake, 0.4); D.kick = Math.max(D.kick, 0.25);
    } else {
      glow(m.x, 1.1, m.z, 0xffffff, 0.5, 3.4, 0.4, 1, 0, 0.5, 0);
      glow(m.x, 1.1, m.z, 0x6fcbff, 0.8, 4.2, 0.55, 0.9, 0, 0.8, 0);
      frags(m.x, 1.2, m.z, 10, 5.5, 0xfff2c8);
      try { sfx('ko', 0.55); } catch (e) { }
      D.shake = Math.max(D.shake, 0.25);
    }
    hudDirty();
    if (isAuth()) bcast({ t: 'd4', a: 'mnk', i: i });
    if (minionCount() === 0 && D.sub === 'p1') d4Toast('ALL SUMMONS DELETED — SHOOT THE MONITOR!', true);
  }
  function damageGuest(i, n) {
    const m = D.minions[i]; if (!m || !m.on) return;
    m.hp -= n; m.hitT = 0.14;
    glow(m.x, 1.35, m.z, 0xffe27a, 0.3, 1.1, 0.22, 0.95, 0, 1.2, 0, 3);
    if (m.hp <= 0) killGuest(i, true);
  }
  /* Tung Tung Tung Sahur bat-swing animation (allocation-free, updates existing rig pivots only):
     · carry: bat rests up/back over the right shoulder (shoulder + bent elbow + bat total angle composed)
     · chasing: stride-synced shoulder/bat sway, left arm counter-swing, forward lean
     · idle: breathing sway + slow shoulder/bat bob + an impatient practice chop every ~2.7 s
     · attack: driven by the existing 0.42 s m.atkT timer — windup 0..38%, overhead chop 38..72%,
       follow-through/recover 72..100% (damage lands at atkT <= 0 as before); peers get a deterministic
       visual swing while stationary near the player since the compact 'mns' packet has no attack flag */
  function sahurPose(m, r, auth, d) {
    const idx = m.idx, t = D.t;
    let shR = 0.45, elR = -2.15, batT = 2.52;       // right shoulder, right elbow, bat world-angle (all around X)
    let shL = -0.22, elL = -0.28;                  // left arm counter-balance
    let leanX = -0.03, twistY = 0, leanZ = 0, lungeZ = 0, bodyY = 0;
    if (m.mv > 0.5) {
      const mp = m.ph * 0.9 + idx * 0.7;
      const s1 = Math.sin(mp), s2 = Math.sin(mp * 0.5 + 0.4);
      shR = 0.45 + s1 * 0.22;
      elR = -2.15 + s2 * 0.16;
      batT = 2.52 + s1 * 0.26;
      shL = -0.22 - s1 * 0.48;
      elL = -0.28 - Math.max(0, -s1) * 0.35;
      leanX = 0.06 + Math.abs(s1) * 0.03;
      twistY = s1 * 0.10;
      bodyY = Math.abs(s1) * 0.02;
    } else {
      const b1 = Math.sin(t * 1.55 + idx * 1.7), b2 = Math.sin(t * 1.55 + idx * 1.7 + 0.9);
      shR = 0.45 + b1 * 0.10; elR = -2.15 + b2 * 0.09; batT = 2.52 + b2 * 0.16;
      shL = -0.22 + b1 * 0.10; elL = -0.28 + b2 * 0.05;
      leanX = -0.03 + b1 * 0.025; twistY = b1 * 0.05; leanZ = b1 * 0.015; bodyY = b2 * 0.012;
      const cyc = (t * 0.37 + idx * 0.31) % 1;
      if (cyc > 0.80) {                            // impatient idle practice swing
        const p = (cyc - 0.80) / 0.20, sw = Math.sin(p * Math.PI);
        shR -= sw * 0.55; elR += sw * 0.65; batT += sw * 1.65;
        shL += sw * 0.35; twistY += sw * 0.16; leanX += sw * 0.08;
      }
    }
    if (m.spawnT < 1) {                            // arriving from summon gate: bat raised high then settling
      const sp = 1 - smooth(m.spawnT);
      shR += sp * 0.40; elR -= sp * 0.25; batT += sp * 0.55; leanX -= sp * 0.06;
    }
    let atkU = -1;
    if (m.atkT > 0) atkU = 1 - Math.max(0, Math.min(1, m.atkT / 0.42));
    else if (!auth && m.spawnT >= 1 && m.mv < 0.5 && d < 2.8) {
      const cp = (t * 0.75 + idx * 0.41) % 1;
      if (cp < 0.42) atkU = cp / 0.42;
    }
    if (atkU >= 0) {
      if (atkU < 0.38) {                           // windup: coil back, bat straight up/back, lean away
        const w = smooth(atkU / 0.38);
        shR = 0.45 + w * 0.55; elR = -2.15 - w * 0.38; batT = 2.52 + w * 0.55;
        shL = -0.22 - w * 0.55; elL = -0.28 - w * 0.25;
        leanX = -0.03 - w * 0.13; twistY = -w * 0.30; leanZ = w * 0.03;
      } else if (atkU < 0.72) {                    // strike: fast overhead chop down in front, body lunges/twists
        const s = smooth((atkU - 0.38) / 0.34);
        shR = 1.00 + (-0.85 - 1.00) * s;
        elR = -2.53 + (-0.28 + 2.53) * s;
        batT = 3.07 + (5.28 - 3.07) * s;
        shL = -0.77 + 1.12 * s;
        elL = -0.53 + 0.43 * s;
        leanX = -0.16 + 0.40 * s;
        twistY = -0.30 + 0.52 * s;
        leanZ = 0.03 - 0.07 * s;
        lungeZ = s * 0.12; bodyY = -s * 0.035;
      } else {                                     // follow-through / recover back to carry
        const q = smooth((atkU - 0.72) / 0.28);
        shR = -0.85 + 1.30 * q;
        elR = -0.28 - 1.87 * q;
        batT = 5.28 - 2.76 * q;
        shL = 0.35 - 0.57 * q;
        elL = -0.10 - 0.18 * q;
        leanX = 0.24 - 0.27 * q;
        twistY = 0.22 - 0.22 * q;
        leanZ = -0.04 * (1 - q);
        lungeZ = 0.12 * (1 - q); bodyY = -0.035 * (1 - q);
      }
    }
    r.armR.rotation.x = shR; r.foreR.rotation.x = elR;
    r.bat.rotation.x = batT - (shR + elR);          // local wrist rotation so the bat hits the exact target arc
    r.armL.rotation.x = shL; r.foreL.rotation.x = elL;
    if (r.body) {
      r.body.rotation.x = leanX; r.body.rotation.y = twistY; r.body.rotation.z = leanZ;
      r.body.position.y = 0.75 + bodyY; r.body.position.z = lungeZ;
    }
    if (r.head) {
      r.head.rotation.x = -leanX * 0.55 + Math.sin(t * 2.0 + idx * 0.8) * 0.04;
      r.head.rotation.y = -twistY * 0.45;
      r.head.rotation.z = -leanZ * 0.5;
    }
  }
  function guestsTick(dt, auth) {
    const alive = [];
    for (let i = 0; i < D.minions.length; i++) {
      const m = D.minions[i]; if (!m.on) continue;
      alive.push(m);
      if (m.spawnT < 1) { m.spawnT = Math.min(1, m.spawnT + dt * 3.2); const s = 0.05 + 0.95 * smooth(m.spawnT); m.g.scale.setScalar(s); }
      if (m.hitT > 0) m.hitT -= dt;
      const dx = player.x - m.x, dz = player.z - m.z, d = Math.hypot(dx, dz) || 1e-3;
      m.yaw = Math.atan2(dx, dz);
      if (auth) {
        if (FIGHT.dead || FIGHT.downed) { m.mv = 0; }
        else if (m.atkT > 0) {
          m.atkT -= dt; m.mv = 0;
          if (m.atkT <= 0) {
            if (d < 2.5) hurt(DMG.guest, m.x, m.z, false);
            m.cd = rnd(1.5, 2.2);
          }
        } else if (d > 1.8) {
          // separation from other guests
          let sx = 0, sz = 0;
          for (let j = 0; j < alive.length; j++) { const o = alive[j]; if (o === m) continue; const ox = m.x - o.x, oz = m.z - o.z, od = Math.hypot(ox, oz); if (od > 0.001 && od < 1.3) { sx += ox / od * (1.3 - od); sz += oz / od * (1.3 - od); } }
          const sp = GUEST_SPD * (1 + Math.max(0, 3 - minionCount()) * 0.12);
          m.x += (dx / d * sp + sx * 1.6) * dt; m.z += (dz / d * sp + sz * 1.6) * dt;
          m.x = clamp(m.x, X - 18.4, X + 18.4); m.z = clamp(m.z, Z - 18.4, Z + 18.4);
          m.mv = 1; m.ph += dt * 9;
          if (m.cd > 0) m.cd -= dt;
          if (d <= 1.95 && m.cd <= 0) { m.atkT = 0.42; m.cd = 0.3; try { sfx('swing_light', 0.4); } catch (e) { } }
        } else { m.mv = 0; if (m.cd > 0) m.cd -= dt; if (m.cd <= 0) { m.atkT = 0.42; m.cd = 0.3; } }
        m.tx = m.x; m.tz = m.z;
      } else {
        // peer: positions come from 'mns'
        const ox = m.tx - m.x, oz = m.tz - m.z, od = Math.hypot(ox, oz);
        if (od > 0.02) { m.x += ox * Math.min(1, dt * 8); m.z += oz * Math.min(1, dt * 8); m.mv = 1; m.ph += dt * 8; } else m.mv = 0;
      }
      m.g.position.set(m.x - X, 0, m.z - Z);
      m.g.rotation.y = m.yaw;
      // walk + attack animation (rig pivots)
      const r = m.rig, sah = m.kind === 'sahur', sw = Math.sin(m.ph) * (sah ? 0.4 : 0.6) * m.mv;
      r.legL.rotation.x = sw * 0.9; r.legR.rotation.x = -sw * 0.9;
      if (sah) {
        sahurPose(m, r, auth, d);
      } else {
        let aL = sw, aR = -sw;
        if (m.atkT > 0) {
          const k = 1 - m.atkT / 0.42, lift = k < 0.55 ? k / 0.55 : 1 - (k - 0.55) / 0.45;
          aL = aR = -0.3 - lift * 2.1;
        }
        r.armL.rotation.x = aL; r.armR.rotation.x = aR;
      }
      m.g.position.y = (sah ? Math.abs(Math.sin(m.ph * 0.9)) * 0.09 : Math.abs(Math.sin(m.ph)) * 0.05) * (m.mv || 0.3);
      m.g.rotation.z = m.hitT > 0 ? Math.sin(m.hitT * 90) * 0.12 : (sah ? Math.sin(D.t * 2.7 + m.idx * 1.3) * 0.05 : 0);
    }
  }

  /* ================================================================================================
     7. BOSS ATTACKS — phase 1 (authority schedules; every client replays from the same params)
     ================================================================================================ */
  const ATK = { on: false, k: 0, t: 0, tele: 0, laneAx: [0, 0, 0, 0], laneOff: [0, 0, 0, 0], laneAng: [0, 0, 0, 0], hit: false, fired: false, volleyFired: false, endT: 0, tx: 0, tz: 0, sx: 0, sz: 0, dmgT: 0, waves: null, wave: 0, hitMask: 0, gx: [0, 0, 0, 0], gz: [0, 0, 0, 0], gry: [0, 0, 0, 0] };
  function laserGunPose(ax, off, ang, side) {
    const edge = side * 18.6 / Math.cos(ang || 0);
    if (ax === 0) return { x: off + Math.sin(ang) * edge, z: side * 18.6, ry: (side > 0 ? Math.PI : 0) + ang };
    return { x: side * 18.6, z: off + Math.sin(ang) * edge, ry: side > 0 ? (-Math.PI / 2 - ang) : (Math.PI / 2 - ang) };
  }
  function setLaserWave(w) {
    const W = ATK.waves && ATK.waves[w]; if (!W) return;
    for (let i = 0; i < LASER_N; i++) {
      const pair = W[i] || [0, 0];
      const ax = pair[0] | 0, off = clamp(num(pair[1], 0) / 10, -14, 14), ang = clamp(num(pair[2], 0) / 100, -0.5, 0.5), side = (i & 1) ? 1 : -1;
      ATK.laneAx[i] = ax; ATK.laneOff[i] = off; ATK.laneAng[i] = ang;
      const tp = laneTele[i], tm = turrets[i], bm = beams[i];
      tp.m.visible = true; tp.mat.opacity = 0.55; tp.m.scale.set(1, 1, 1);
      if (ax === 0) { tp.m.rotation.z = ang; tp.m.scale.set(1.25, 46, 1); tp.m.position.set(off, 0.03, 0); }
      else { tp.m.rotation.z = Math.PI / 2 - ang; tp.m.scale.set(1.25, 46, 1); tp.m.position.set(0, 0.03, off); }
      const gp = laserGunPose(ax, off, ang, side);
      ATK.gx[i] = gp.x; ATK.gz[i] = gp.z; ATK.gry[i] = gp.ry;
      tm.g.visible = true;
      bm.core.visible = false; bm.glow.visible = false; bm.core.material.opacity = 0; bm.glow.material.opacity = 0;
      if (ax === 0) { bm.core.scale.set(1.0, 2.6, 46); bm.glow.scale.set(2.4, 3.4, 47); bm.core.position.set(off, 1.3, 0); bm.glow.position.set(off, 1.4, 0); bm.core.rotation.y = ang; bm.glow.rotation.y = ang; }
      else { bm.core.scale.set(46, 2.6, 1.0); bm.glow.scale.set(47, 3.4, 2.4); bm.core.position.set(0, 1.3, off); bm.glow.position.set(0, 1.4, off); bm.core.rotation.y = -ang; bm.glow.rotation.y = -ang; }
    }
  }
  function clearAtk() {
    ATK.on = false; ATK.k = 0; ATK.hit = false; ATK.fired = false; ATK.volleyFired = false;
    if (trackRefs) {
      trackRefs.dotM.color.setHex(0x2a0505); trackRefs.dotGlow.material.opacity = 0;
      trackRefs.core.visible = false; trackRefs.glow.visible = false; trackRefs.core.material.opacity = 0; trackRefs.glow.material.opacity = 0;
      trackRefs.ring.visible = false; trackRefs.ringM.opacity = 0;
    }
    for (let i = 0; i < LASER_N; i++) {
      if (turrets[i]) turrets[i].g.visible = false;
      if (beams[i]) { beams[i].core.visible = false; beams[i].glow.visible = false; beams[i].core.material.opacity = 0; beams[i].glow.material.opacity = 0; }
      if (laneTele[i]) { laneTele[i].m.visible = false; laneTele[i].mat.opacity = 0; }
    }
    if (swatterG) { swatterG.visible = false; swatterG.position.set(0, 26, 0); swatterG.rotation.set(0, 0, 0); }
    if (hazardG) { hazardG.visible = false; hazardG.position.set(0, 0, 0); hazardMat.opacity = 0; }
    if (punchArmG) { punchArmG.visible = false; punchArmG.position.set(0, 30, 0); }
    if (punchRefs) { punchRefs.ring.visible = false; punchRefs.inner.visible = false; punchRefs.ringM.opacity = 0; }
    D.armAtk.ph = 0; D.armAtk.t = 0; D.armAtk.hit = false;
    for (let i = 0; i < CTRL_N; i++) { if (ctrlPool[i]) { ctrlPool[i].visible = false; ctrlPool[i].position.y = -3; } if (ctrlMarkPool[i]) ctrlMarkPool[i].visible = false; }
  }
  function swatterHazard(lx, lz) {
    if (Math.abs(lx) > SW_EXT || Math.abs(lz) > SW_EXT) return false;
    // wire lines sit at -SW_HALF + k*SW_STEP ; distance to nearest wire on each axis
    let rx = (lx + SW_HALF) % SW_STEP; if (rx < 0) rx += SW_STEP; rx = Math.min(rx, SW_STEP - rx);
    let rz = (lz + SW_HALF) % SW_STEP; if (rz < 0) rz += SW_STEP; rz = Math.min(rz, SW_STEP - rz);
    return rx < SW_WIRE_HALF || rz < SW_WIRE_HALF;
  }
  function pickAtk(k) {
    const msg = { t: 'd4', a: 'atk', k: k };
    if (k === 1) {
      // 3 quick volleys in ~3 s: each corner blaster fires once, repositions, fires again, repositions, fires a third time.
      // Every volley keeps one lane close to the player (1.9..4.8 m off) and lanes stay 2.8 m apart so a gap always exists.
      const PL = player.x - X, PZ = player.z - Z, waves = [];
      for (let w = 0; w < 3; w++) {
        const l = [], bias = Math.floor(Math.random() * LASER_N);
        for (let i = 0; i < LASER_N; i++) {
          let ax = 0, off = 0, ang = 0, ok = false;
          for (let tries = 0; tries < 40 && !ok; tries++) {
            ax = Math.random() < 0.5 ? 0 : 1;
            ang = (Math.random() < 0.5 ? -1 : 1) * rnd(0.08, 0.30);
            const pl = ax === 0 ? PZ : PL, tan = Math.tan(ang);
            if (i === bias) {
              const delta = (Math.random() < 0.5 ? -1 : 1) * rnd(1.9, 4.8) + rnd(-0.5, 0.5);
              off = pl + delta - tan * pl;
            } else off = rnd(-13.5, 13.5);
            off = clamp(off, -13.6, 13.6);
            ok = true;
            for (let j = 0; j < l.length; j++) {
              if (l[j][0] !== ax) continue;
              const c1 = off + tan * pl, c2 = l[j][1] / 10 + Math.tan(l[j][2] / 100) * pl;
              if (Math.abs(c1 - c2) < 2.8) { ok = false; break; }
            }
          }
          l.push([ax, Math.round(off * 10), Math.round(ang * 100)]);
        }
        waves.push(l);
      }
      msg.w = waves; msg.l = waves[0];
      beginAtk(1, msg, true);
    } else if (k === 2) {
      // fly swatter locks onto the player's current position (clamped into the arena); peers replay the same centre
      const sx = clamp(player.x - X, -SW_TARGET_MAX, SW_TARGET_MAX), sz = clamp(player.z - Z, -SW_TARGET_MAX, SW_TARGET_MAX);
      msg.cx = Math.round(sx * 10); msg.cz = Math.round(sz * 10);
      beginAtk(2, msg, true);
    } else if (k === 4) {
      beginAtk(4, msg, true);
    } else {
      const s = []; let tries = 0;
      while (s.length < CTRL_N * 2 && tries++ < 400) {
        const px = rnd(-16, 16), pz = rnd(-16, 16);
        let ok = true;
        for (let i = 0; i < s.length; i += 2) { if (Math.hypot(s[i] - px, s[i + 1] - pz) < 2.3) { ok = false; break; } }
        if (ok && Math.hypot(px - (player.x - X), pz - (player.z - Z)) < 1.1) ok = false;
        if (ok) { s.push(Math.round(px * 10), Math.round(pz * 10)); }
      }
      msg.s = s;
      beginAtk(3, msg, true);
    }
  }
  function beginAtk(k, msg, auth) {
    clearAtk();
    ATK.on = true; ATK.k = k; ATK.t = 0; ATK.hit = false; ATK.fired = false; ATK.volleyFired = false;
    ATK.tele = k === 1 ? rnd(1.15, 1.35) : (k === 2 ? 1.35 : (k === 4 ? 1.15 : 1.15));
    if (k === 1) {
      ATK.waves = (msg.w && msg.w.length ? msg.w : [msg.l || []]);
      ATK.wave = 0; ATK.hitMask = 0;
      setLaserWave(0);
      for (let i = 0; i < LASER_N; i++) {
        const tm = turrets[i]; if (!tm) continue;
        tm.g.position.set(ATK.gx[i], 0, ATK.gz[i]); tm.g.rotation.y = ATK.gry[i]; tm.g.scale.set(0.4, 0.05, 0.4);
        tm.base.scale.y = 0.6; tm.barrelG.scale.z = 0.3;
      }
      d4Sfx('laser', 0.55);
      d4Toast('LASER GRID — 3 VOLLEYS! KEEP MOVING!', false);
    } else if (k === 4) {
      // tracking laser: red dot on top of the monitor charges, then a homing beam chases the player for 8 s
      ATK.tx = clamp(D.hx - X, -18, 18); ATK.tz = clamp(D.hz - Z, -18, 18); ATK.dmgT = 0;
      if (trackRefs) { trackRefs.dotM.color.setHex(0xff2a1a); trackRefs.dotGlow.material.opacity = 0.35; trackRefs.ring.visible = false; trackRefs.ringM.opacity = 0; }
      d4Sfx('laser', 0.7);
      d4Toast('TRACKING LASER — OUTRUN IT!', false);
    } else if (k === 2) {
      // swatter centre (stage-local): host broadcasts it via msg.cx/cz; fall back to the local player's clamped position
      const fbx = clamp(player.x - X, -SW_TARGET_MAX, SW_TARGET_MAX), fbz = clamp(player.z - Z, -SW_TARGET_MAX, SW_TARGET_MAX);
      ATK.sx = clamp(num(msg.cx, fbx * 10) / 10, -SW_TARGET_MAX, SW_TARGET_MAX);
      ATK.sz = clamp(num(msg.cz, fbz * 10) / 10, -SW_TARGET_MAX, SW_TARGET_MAX);
      hazardG.visible = true; hazardMat.opacity = 0.25; hazardG.position.set(ATK.sx, 0, ATK.sz);
      swatterG.visible = true; swatterG.position.set(ATK.sx, 24, ATK.sz); swatterG.rotation.set(0.1, 0, 0.06);
      swatterRefs.wireMat.opacity = 0.7;
      d4Sfx('swatter', 0.8);
      d4Toast('GRID LOCK — STAND IN THE DARK CELLS!', false);
    } else {
      const count = Math.min(CTRL_N, Math.floor((msg.s ? msg.s.length : 0) / 2));
      ATK.n = count;
      for (let i = 0; i < count; i++) {
        const lx = clamp(num(msg.s[i * 2], 0) / 10, -16.5, 16.5), lz = clamp(num(msg.s[i * 2 + 1], 0) / 10, -16.5, 16.5);
        const cg = ctrlPool[i]; cg.userData.lx = lx; cg.userData.lz = lz;
        cg.position.set(lx, -2.6, lz); cg.rotation.y = rnd(-0.5, 0.5); cg.visible = true;
        const mk = ctrlMarkPool[i]; mk.position.set(lx, 0, lz); mk.visible = true; mk.scale.setScalar(0.4);
      }
      d4Sfx('controllers', 0.7);
    }
    if (auth) bcast(msg);
  }
  function atkTick(dt) {
    const A = ATK; if (!A.on) return;
    A.t += dt; const t = A.t;
    if (A.k === 1) {
      // 3 volleys in ~3 s: fire → guns slide to the next lane and fire again → slide and fire a third time
      const SCH = LASER_WSCHED;
      let w = 0, lt = t;
      while (w < SCH.length && lt >= SCH[w].tele + SCH[w].fire + SCH[w].move) { lt -= SCH[w].tele + SCH[w].fire + SCH[w].move; w++; }
      if (w >= SCH.length) {
        ATK.on = false; ATK.volleyFired = false; ATK.fired = false;
        for (let i = 0; i < LASER_N; i++) { if (turrets[i]) turrets[i].g.visible = false; if (beams[i]) { beams[i].core.visible = false; beams[i].glow.visible = false; } if (laneTele[i]) laneTele[i].m.visible = false; }
        if (isAuth()) D.atkCd = D.sub === 'p2' ? rnd(9, 14) : rnd(0.45, 0.85);
        return;
      }
      if (w !== A.wave) {
        A.wave = w; setLaserWave(w);
        A.volleyFired = false; A.fired = false;   // new volley: re-arm the one-shot latch (wave-change laser cue removed as a duplicate)
        for (let i = 0; i < LASER_N; i++) { const tm = turrets[i]; if (tm) tm.g.scale.set(0.72, 0.72, 0.72); }
      }
      const s = SCH[w], tele = s.tele, fireT = tele, fireDur = s.fire;
      const tk = Math.min(1, lt / tele);
      for (let i = 0; i < LASER_N; i++) {
        const tp = laneTele[i], tm = turrets[i], bm = beams[i];
        if (lt > tele + fireDur && w + 1 < SCH.length && A.waves[w + 1]) {
          // reposition: guns slide across to the next volley's lane while the next telegraph begins
          const np = A.waves[w + 1][i] || [0, 0];
          const gp = laserGunPose(np[0] | 0, clamp(num(np[1], 0) / 10, -14, 14), clamp(num(np[2], 0) / 100, -0.5, 0.5), (i & 1) ? 1 : -1);
          const mk = smooth((lt - tele - fireDur) / Math.max(0.01, s.move));
          tm.g.position.x = A.gx[i] + (gp.x - A.gx[i]) * mk;
          tm.g.position.z = A.gz[i] + (gp.z - A.gz[i]) * mk;
          tm.g.rotation.y = A.gry[i] + (gp.ry - A.gry[i]) * mk;
        } else {
          tm.g.position.x += (A.gx[i] - tm.g.position.x) * Math.min(1, dt * 16);
          tm.g.position.z += (A.gz[i] - tm.g.position.z) * Math.min(1, dt * 16);
          tm.g.rotation.y += (A.gry[i] - tm.g.rotation.y) * Math.min(1, dt * 12);
        }
        const pulse = 0.35 + 0.35 * Math.abs(Math.sin(t * 9 + i));
        if (lt < tele) {
          tp.m.visible = true;
          const wv = 0.25 + 1.0 * tk;
          tp.m.scale.set(wv, 46, 1);
          tp.mat.opacity = pulse * (0.5 + 0.5 * tk);
          const ts = 0.42 + 0.58 * smooth(tk);
          tm.g.scale.set(ts, ts, ts); tm.base.scale.y = 0.6 + 1.8 * smooth(tk);
          tm.barrelG.scale.z = 0.3 + 0.7 * smooth(tk);
        } else if (lt < tele + fireDur) {
          const fk = (lt - fireT) / fireDur;
          const on = 1 - Math.max(0, (fk - 0.8) / 0.2);
          bm.core.visible = true; bm.glow.visible = true;
          bm.core.material.opacity = 0.62 * on * (0.8 + 0.2 * Math.sin(t * 70 + i));
          bm.glow.material.opacity = 0.28 * on;
          tp.mat.opacity = 0.25 * on;
          const bw = (0.85 + 0.25 * Math.abs(Math.sin(t * 48 + i))) * on;
          if (A.laneAx[i] === 0) { bm.core.scale.set(bw, 2.6, 46); bm.glow.scale.set(bw * 2.4, 3.4, 47); } else { bm.core.scale.set(46, 2.6, bw); bm.glow.scale.set(47, 3.4, bw * 2.4); }
          if (!A.volleyFired) {
            A.volleyFired = true; A.fired = true;   // latch first: exactly one laser voice/glow/fxLight pulse per volley (beams stay per-blaster)
            d4Sfx('laser', 1.0); D.shake = Math.max(D.shake, 0.8); D.kick = Math.max(D.kick, 0.45);
            fxLight.position.set(A.laneAx[0] === 0 ? A.laneOff[0] : 0, 3, A.laneAx[0] === 0 ? 0 : A.laneOff[0]); D.flashT = Math.max(D.flashT, 0.5);
            glow(X + (A.laneAx[i] === 0 ? A.laneOff[i] : 0), 1.6, Z + (A.laneAx[i] === 0 ? 0 : A.laneOff[i]), 0xbfe8ff, 0.7, 4.0, 0.32, 0.6, 0, 0, 0);
          }
        } else {
          bm.core.visible = false; bm.glow.visible = false; tp.m.visible = false;
        }
      }
      if (lt < fireT - 0.02) { A.fired = false; A.volleyFired = false; }
      if (!(A.hitMask & (1 << w)) && lt >= tele + 0.04) {
        A.hitMask |= (1 << w);
        const px = player.x - X, pz = player.z - Z;
        for (let i = 0; i < LASER_N; i++) {
          const ax = A.laneAx[i], off = A.laneOff[i], ang = A.laneAng[i] || 0;
          let dl;
          if (ax === 0) { const dx = Math.sin(ang), dz = Math.cos(ang); dl = Math.abs((px - off) * dz - pz * dx); }
          else { const dx = Math.cos(ang), dz = Math.sin(ang); dl = Math.abs(px * dz - (pz - off) * dx); }
          if (dl < 0.74) { hurt(DMG.laser, X + px, Z + pz, true); D.shake = Math.max(D.shake, 1.5); break; }
        }
      }
    } else if (A.k === 2) {
      const tele = A.tele, sx = A.sx, sz = A.sz;
      if (t < tele) {
        const k = t / tele;
        const sg = swatterG;
        sg.position.set(sx, 24 - 3.5 * smooth(k), sz);
        sg.rotation.set(0.1 * (1 - k), 0, 0.06 * (1 - k));
        swatterRefs.wireMat.opacity = 0.72 + 0.2 * Math.abs(Math.sin(t * 14));
        hazardMat.opacity = (0.32 + 0.4 * Math.abs(Math.sin(t * 8))) * (0.4 + 0.6 * k);
        hazardG.visible = true; hazardG.position.set(sx, 0, sz);
      } else if (t < tele + 0.14) {
        // smash down at the locked target
        const k = (t - tele) / 0.14;
        swatterG.position.set(sx, 20.5 - 19.95 * (k * k), sz);
        swatterG.rotation.set(0, 0, 0);
        swatterRefs.wireMat.opacity = 0.95;
        hazardMat.opacity = 0.9;
        if (k > 0.5 && !A.hit) {
          A.hit = true;
          D.shake = Math.max(D.shake, 2.3); D.kick = Math.max(D.kick, 0.95);
          fxLight.position.set(sx, 2.0, sz); D.flashT = Math.max(D.flashT, 1.15);
          d4Sfx('swatter', 1.0);
          frags(X + sx, 0.4, Z + sz, 22, 9, 0xbfe8ff);
          for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; glow(X + sx + Math.cos(a) * 10, 0.6, Z + sz + Math.sin(a) * 10, 0x9fe0ff, 0.6, 5.0, 0.45, 0.85, 0, 0.4, 0); }
          glow(X + sx, 0.4, Z + sz, 0xffffff, 0.8, 12.0, 0.35, 0.8, 0, 0, 0);
          d4FlashPlay('radial-gradient(ellipse at 50% 50%,rgba(190,235,255,0.55) 0%,rgba(120,200,255,0.22) 45%,rgba(0,20,60,0) 80%)', 260);
          if (swatterHazard(player.x - X - sx, player.z - Z - sz)) hurt(DMG.swatter, player.x, player.z, true);
        }
      } else if (t < tele + 0.5) {
        swatterG.position.set(sx, 0.55, sz);
        hazardMat.opacity = 0.85;
        swatterRefs.wireMat.opacity = 0.75 + 0.25 * Math.sin(t * 40);
      } else if (t < tele + 1.5) {
        const k = Math.min(1, (t - tele - 0.5) / 1.0);
        swatterG.position.set(sx, 0.55 + 2.4 * smooth(k), sz);
        swatterRefs.wireMat.opacity = 0.7 * (1 - k);
        hazardMat.opacity = 0.8 * (1 - k);
      } else if (t < tele + 2.0) {
        const k = (t - tele - 1.5) / 0.5;
        swatterG.position.set(sx, 2.95 + 22 * k * k, sz);
        swatterRefs.wireMat.opacity = 0;
        hazardG.visible = false;
      } else {
        swatterG.visible = false; ATK.on = false; if (isAuth()) D.atkCd = rnd(1.2, 2.0);
      }
    } else if (A.k === 3) {
      const tele = A.tele, n = ATK.n || 0;
      const pulse = 0.4 + 0.45 * Math.abs(Math.sin(t * 10));
      for (let i = 0; i < n; i++) {
        const cg = ctrlPool[i], mk = ctrlMarkPool[i];
        const lx = cg.userData.lx, lz = cg.userData.lz;
        if (t < tele) {
          const k = t / tele;
          mk.scale.setScalar(0.35 + 0.75 * smooth(k) + 0.06 * Math.sin(t * 16 + i));
          ctrlMarkMat.opacity = pulse;
          cg.position.y = -2.6;
        } else if (t < tele + 0.12) {
          const k = (t - tele) / 0.12;
          cg.position.y = -2.6 + 4.5 * (1 - (1 - k) * (1 - k));
          mk.scale.setScalar(1.1 - 0.4 * k); ctrlMarkMat.opacity = 0.8;
        } else if (t < tele + 0.45) {
          cg.position.y = 1.9 + 0.06 * Math.sin(t * 60 + i);
          mk.visible = false;
        } else if (t < tele + 0.85) {
          const k = Math.min(1, (t - tele - 0.45) / 0.35);
          cg.position.y = 1.9 - 5.2 * k * k;
          if (k >= 1) cg.visible = false;
        }
      }
      if (!A.fired && t >= tele + 0.08) {
        A.fired = true; d4Sfx('controllers', 0.35);
        D.shake = Math.max(D.shake, 0.6); D.kick = Math.max(D.kick, 0.32); D.flashT = Math.max(D.flashT, 0.65); fxLight.position.set(0, 1.5, 0);
        for (let i = 0; i < n; i += 2) { const cg = ctrlPool[i]; if (cg.visible) glow(X + cg.userData.lx, 1.4, Z + cg.userData.lz, 0x9fd8ff, 0.25, 1.8, 0.28, 0.9, 0, 0.8, 0, 5); }
      }
      if (!A.hit && t >= tele + 0.08 && t < tele + 0.45) {
        const px = player.x - X, pz = player.z - Z;
        for (let i = 0; i < n; i++) {
          const cg = ctrlPool[i]; if (!cg.visible) continue;
          if (Math.hypot(px - cg.userData.lx, pz - cg.userData.lz) < 0.92) {
            A.hit = true; hurt(DMG.ctrl, X + cg.userData.lx, Z + cg.userData.lz, true);
            break;
          }
        }
      }
      if (t >= tele + 0.9) {
        for (let i = 0; i < n; i++) { ctrlPool[i].visible = false; ctrlPool[i].position.y = -3; ctrlMarkPool[i].visible = false; }
        ATK.on = false; if (isAuth()) D.atkCd = rnd(1.3, 2.3);
      }
    } else {
      // k === 4: tracking laser — dot charges, then a homing beam chases the player for 8 s
      const tele = A.tele, fireEnd = tele + TRACK_DUR;
      const px = player.x - X, pz = player.z - Z;
      if (t < tele) {
        const k = t / tele;
        if (trackRefs) {
          trackRefs.dotM.color.setRGB(0.35 + 0.65 * k, 0.05 + 0.1 * k, 0.04);
          trackRefs.dotGlow.material.opacity = (0.25 + 0.65 * k) * (0.55 + 0.45 * Math.abs(Math.sin(t * 18)));
          trackRefs.dotGlow.scale.setScalar(1.4 + 1.6 * k + 0.3 * Math.sin(t * 22));
        }
        if (isAuth()) { ATK.tx = clamp(D.hx - X, -18, 18); ATK.tz = clamp(D.hz - Z, -18, 18); }
      } else if (t < fireEnd) {
        // beam tip homes at absolute TRACK_SPD (2.05 m/s, below sprint 3.315) with a small velocity lead, so sprinting/juking outruns it
        const spd = TRACK_SPD;
        const leadX = clamp(px + (player.vx || 0) * 0.15, -19, 19), leadZ = clamp(pz + (player.vz || 0) * 0.15, -19, 19);
        const dx = leadX - ATK.tx, dz = leadZ - ATK.tz, d = Math.hypot(dx, dz) || 1e-3;
        const step = spd * dt;
        if (d > step) { ATK.tx += dx / d * step; ATK.tz += dz / d * step; } else { ATK.tx = leadX; ATK.tz = leadZ; }
        ATK.tx = clamp(ATK.tx, -19, 19); ATK.tz = clamp(ATK.tz, -19, 19);
        const sx = D.hx, sy = D.hy + 2.42, sz = D.hz;
        const ex = X + ATK.tx, ey = 0.15, ez = Z + ATK.tz;
        const vx = ex - sx, vy = ey - sy, vz = ez - sz, len = Math.hypot(vx, vy, vz) || 1e-3;
        if (trackRefs) {
          const flick = 0.82 + 0.18 * Math.abs(Math.sin(t * 46));
          const R = trackRefs;
          R.dotM.color.setHex(0xff2a1a); R.dotGlow.material.opacity = 0.85 * flick; R.dotGlow.scale.setScalar(2.6 + 0.4 * Math.sin(t * 30));
          R.core.visible = true; R.glow.visible = true;
          R.core.material.opacity = 0.85 * flick; R.glow.material.opacity = 0.32 * flick;
          const w = 0.16 + 0.05 * Math.abs(Math.sin(t * 40));
          R.core.scale.set(w, w, len); R.glow.scale.set(w * 4.5, w * 4.5, len);
          R.core.position.set((sx + ex) * 0.5 - X, (sy + ey) * 0.5, (sz + ez) * 0.5 - Z);
          R.glow.position.copy(R.core.position);
          R.core.lookAt(ex, ey, ez); R.glow.lookAt(ex, ey, ez);
          R.ring.visible = true; R.ring.position.set(ATK.tx, 0.05, ATK.tz);
          R.ring.scale.setScalar(1.0 + 0.08 * Math.sin(t * 20)); R.ringM.opacity = 0.75 * flick;
        }
        // damage tick while the player stands in the beam tip
        ATK.dmgT -= dt;
        if (Math.hypot(px - ATK.tx, pz - ATK.tz) < TRACK_R && ATK.dmgT <= 0) {
          ATK.dmgT = 0.5;
          hurt(DMG.track, X + ATK.tx, Z + ATK.tz, false);
          D.shake = Math.max(D.shake, 0.5);
        }
      } else {
        if (trackRefs) {
          trackRefs.dotM.color.setHex(0x2a0505); trackRefs.dotGlow.material.opacity = 0;
          trackRefs.core.visible = false; trackRefs.glow.visible = false; trackRefs.core.material.opacity = 0; trackRefs.glow.material.opacity = 0;
          trackRefs.ring.visible = false; trackRefs.ringM.opacity = 0;
        }
        ATK.on = false; if (isAuth()) D.atkCd = rnd(1.2, 2.0);
      }
    }
  }

  /* ================================================================================================
     8. PHASE FLOW
     ================================================================================================ */
  function startReveal() {
    D.sub = 'reveal'; D.cutT = 0; D.cf = 0; D.phase = 1; D.hp = BOSS_HP_MAX; D.pw = 0; D.tint = 0; D.glitchT = 0; D.sparkT = 0; D.dmgFxT = 0;
    D.armRX = 0; D.armRZ = 0; D.weaveA = 0.3; D.twT = 0; D.twNext = 0.6;
    if (armG) { armG.visible = true; armG.position.set(0, 38, -12); armG.rotation.set(-0.32, 0, 0.5); }
    if (_cableG) { _cableG.rotation.set(0, 0, 0); _cableG.scale.y = 1; }
    if (head1) { head1.g.visible = true; }
    if (bodyRig) bodyRig.visible = false;
    if (printerG) printerG.visible = false;
    if (swordG) swordG.visible = false;
    if (swordLight) swordLight.intensity = 0;
    D.sword.spawned = false; D.sword.held = false;
    // monitor starts OFF (truly black — the photo is not visible yet); revealTick runs the power-on sequence
    if (screenMat) screenMat.emissive.setRGB(1, 1, 1);
    if (scanMat) scanMat.color.setRGB(1, 1, 1);
    screenPower(0);
    if (staticMat) { staticMat.opacity = 0; staticMat.color.setHex(0x9fd8ff); }
    if (bossLight) { bossLight.color.setRGB(1, 1, 1); bossLight.intensity = 0.1; }
    if (fxLight) fxLight.intensity = 0;
    clearAtk(); for (let i = 0; i < D.minions.length; i++) { D.minions[i].on = false; D.minions[i].g.visible = false; }
    for (let i = 0; i < D.soldiers.length; i++) { D.soldiers[i].on = false; D.soldiers[i].g.visible = false; }
    D.prt = { hp: PRINTER_HP, powered: false, repair: false, spawnCd: 0, killed: 0, alive: 0, panel: 0, sparkT: 0, printK: 0, p2T: 0 };
    D.atkCd = 2.2; D.lastAtk = 0; D.bx = X; D.bz = Z - 10; D.kiteT = 0; D.slamPh = 0; D.respawnT = 0;
    D.armAtk = { ph: 0, t: 0, x: X, z: Z, hit: false, cd: 5.5 }; D.knock = null; D.collapse = 0; cineReset();
    hudDirty(); syncHud();
  }

  function cleanupStageState() {
    D.knock = null; D.armAtk.ph = 0; D.armAtk.t = 0; D.armAtk.hit = false; D.collapse = 0;
    clearAtk();
    for (let i = 0; i < D.minions.length; i++) { D.minions[i].on = false; if (D.minions[i].g) D.minions[i].g.visible = false; }
    for (let i = 0; i < D.soldiers.length; i++) { D.soldiers[i].on = false; if (D.soldiers[i].g) D.soldiers[i].g.visible = false; }
    for (let i = 0; i < FXS.length; i++) { FXS[i].on = false; FXS[i].sp.visible = false; FXS[i].mat.opacity = 0; }
    if (PTS.pts) { PTS.pts.visible = false; for (let i = 0; i < PTS.n; i++) PTS.life[i] = 0; }
    if (slamRing) slamRing.visible = false;
    if (D4_STYLE.core) D4_STYLE.core.material.color.setHex(0x6fcbff);
  }

  /* monitor power state: k = 0 → truly OFF (black, photo invisible) … k = 1 → full photo.
     the static / scanline / glitch overlays are SEPARATE additive planes, so the power-on reads as
     black → noise/flicker → brightness ramp → photo glitch-in without ever hiding the image behind a black curtain. */
  function screenPower(k) {
    if (!screenMat) return;
    k = clamp(k, 0, 1);
    screenMat.color.setScalar(0.02 + 0.98 * k);
    screenMat.emissiveIntensity = 0.92 * k;
    if (scanMat) scanMat.opacity = 0.55 * (0.15 + 0.85 * k);
  }
  function screenPowerTint(k, tint) {
    if (!screenMat) return;
    k = clamp(k, 0, 1);
    screenMat.color.setRGB(0.02 + 0.98 * k, (0.02 + 0.98 * k) * (1 - 0.42 * tint), (0.02 + 0.98 * k) * (1 - 0.48 * tint));
    screenMat.emissive.setRGB(1, 1 - 0.6 * tint, 1 - 0.68 * tint);
    screenMat.emissiveIntensity = 0.95 * k;
    if (scanMat) { scanMat.opacity = 0.55 * (0.15 + 0.85 * k); scanMat.color.setRGB(1, 1 - 0.5 * tint, 1 - 0.56 * tint); }
  }
  const _camT = new THREE.Vector3();
  /* cinematic camera on an arc around (cx, cz); blend=1 → full cinematic, 0 → normal first-person pose */
  function orbitCam(cx, cy, cz, radius, ang, height, lookY, blend) {
    if (!(blend > 0.001)) return;
    const px = cx + Math.sin(ang) * radius, pz = cz + Math.cos(ang) * radius;
    const ex = player.x, ey = player.y + eyeH, ez = player.z;
    camera.position.set(ex + (px - ex) * blend, ey + (height - ey) * blend, ez + (pz - ez) * blend);
    _camT.set(cx + (ex - cx) * (1 - blend), lookY + (ey - lookY) * (1 - blend), cz + (ez - cz) * (1 - blend));
    camera.lookAt(_camT);
  }

  /* ---------- reveal cutscene (11 s): arm unfolds, arena lights brown out, monitor boots, red eye lock, summon gate ---------- */
  const REV_END = 11.2;
  function revealTick(dt) {
    const t = (D.cutT += dt);
    cineShow(true);
    if (t < 2.6) cineCap(1, 'SPARE ROOM · 03:17 AM');
    else if (t < 4.2) cineCap(2, 'SIGNAL DETECTED… DECODING');
    else if (t < 5.2) cineCap(3, 'D4N1GX-48 // MONITORVERSE WARDEN', '#a9dcff');
    else if (t < 8.3) cineCap(4, '"WELCOME BACK, PLAYER."', '#ffd6c8');
    else cineCap(5, 'SUMMONING GATE OPEN', '#ffe0a8');
    // arm unfolds from the ceiling: 0.3 → 2.9 s
    if (armG) {
      const k = smooth((t - 0.3) / 2.6);
      armG.position.y = 22.5 + 17.5 * (1 - k);
      armG.rotation.z = 0.5 * (1 - k) * Math.cos(t * 4.6) + 0.06 * (1 - k) * Math.sin(t * 13);
      armG.rotation.x = -0.32 * (1 - k) - 0.05 * (1 - k) * Math.sin(t * 9);
      armG.rotation.y = 0.25 * (1 - k) * Math.sin(t * 2.2);
    }
    if (_cableG) { _cableG.rotation.z = Math.sin(t * 3.1) * 0.08 * (1 - smooth((t - 2.2) / 0.8)); _cableG.rotation.x = Math.cos(t * 2.4) * 0.06 * (1 - smooth((t - 2.2) / 0.8)); }
    // sparks while the arm drops
    if (t >= 0.9 && t < 2.95) {
      if ((D.sparkT || 0) <= 0) {
        D.sparkT = rnd(0.10, 0.24);
        const ay = Math.max(1.2, armG.position.y - rnd(4, 11));
        glow(X + rnd(-1.6, 1.6), ay, Z - 12 + rnd(-1.6, 1.6), 0xbfe8ff, 0.25, 1.6, 0.3, 0.9, rnd(-1.5, 1.5), rnd(-1, 1), rnd(-1.5, 1.5), 5);
        glow(X + rnd(-1.4, 1.4), ay, Z - 12 + rnd(-1.4, 1.4), 0xfff2d0, 0.15, 0.8, 0.22, 1, rnd(-1, 1), rnd(-0.4, 1.2), rnd(-1, 1), 4);
        if (Math.random() < 0.35) d4Sfx('crack', 0.25);
      }
    }
    if (D.sparkT > 0) D.sparkT -= dt;
    // 2.9 → 4.1: the arena lights brown out and flicker as the signal arrives
    if (lights) {
      if (t > 2.9 && t < 4.1) {
        const fl = Math.abs(Math.sin(t * 23.7)) * Math.abs(Math.sin(t * 7.3 + 1.2));
        lights.hemi.intensity = 0.95 * (0.28 + 0.72 * fl);
        lights.key.intensity = 1.05 * (0.2 + 0.8 * fl);
        lights.rim.intensity = 0.95 * (0.3 + 0.7 * fl);
        if (Math.random() < dt * 5) glow(X + rnd(-10, 10), rnd(1.5, 12), Z + rnd(-10, 4), 0x9fd8ff, 0.2, 1.4, 0.28, 0.8, 0, -0.4, 0);
      } else { lights.hemi.intensity = 0.95; lights.key.intensity = 1.05; lights.rim.intensity = 0.95; }
    }
    // arm settles into its hover once it is down
    if (t >= 2.95 && armG) {
      armG.rotation.x += (0 - armG.rotation.x) * Math.min(1, dt * 4);
      armG.rotation.y += (0 - armG.rotation.y) * Math.min(1, dt * 4);
      armG.rotation.z += (0.05 - armG.rotation.z) * Math.min(1, dt * 4);
      armG.position.y = 22.5 + (t > 8.2 ? Math.sin(t * 0.9) * 0.5 : 0);
    }
    armSyncHead(t >= 2.95);
    if (bossLight) bossLight.intensity = 0.1 + 1.25 * smooth((t - 4.3) / 1.4) + (t >= 5.6 ? 0.15 * Math.sin(t * 9) : 0);

    // camera: wide slow orbit for the arm drop, push in to the monitor for the boot, pull back for the summon gate
    const ob = smooth((t - 0.15) / 0.7) * (1 - smooth((t - (REV_END - 1.5)) / 1.2));
    const closeK = smooth((t - 4.6) / 1.0) * (1 - smooth((t - 8.3) / 1.0));
    orbitCam(X, 6.4 - 1.0 * closeK, (Z - 6) - 3.4 * closeK, 14 - 5.4 * closeK, -0.55 + t * 0.16, 4.2 + 1.5 * Math.sin(Math.min(1, t / REV_END) * Math.PI) - 0.5 * closeK, 6.8 - 0.8 * closeK, ob);

    // ---- monitor boot: 3.6–4.4 black · 4.4–5.3 static / flicker · 5.3–6.4 brightness ramp + glitch-in · 6.4+ photo on ----
    if (t < 3.6) {
      screenPower(0);
      if (staticMat) staticMat.opacity = 0;
    } else if (t < 4.4) {
      screenPower(0);
      const s = (t - 3.6) / 0.8;
      const noise = Math.random() < 0.22 ? 0.25 : (0.35 + 0.4 * Math.random());
      staticMat.opacity = noise * (0.5 + 0.5 * s) * (Math.random() < 0.15 ? 0.3 : 1);
      staticTex.offset.x = Math.random(); staticTex.offset.y = Math.random();
      scanMat.opacity = 0.18 + 0.14 * Math.random();
      if (D.cf < 1) { D.cf = 1; d4Sfx('crack', 0.7); glow(D.hx, D.hy, D.hz + 0.6, 0x9fd8ff, 0.6, 3.4, 0.3, 0.7, 0, 0, 0); }
    } else if (t < 5.4) {
      const p = (t - 4.4) / 1.0;
      let pw = smooth(p) * (0.7 + 0.3 * Math.abs(Math.sin(t * 43)));
      if (Math.random() < 0.13) pw *= 0.25;
      if (p > 0.82) pw = 1;
      screenPower(pw);
      staticMat.opacity = 0.5 * (1 - p) * (Math.random() < 0.3 ? 0.4 : 1) + (Math.random() < 0.08 ? 0.2 : 0);
      staticTex.offset.x = Math.random(); staticTex.offset.y = Math.random();
      scanTex.offset.y = (scanTex.offset.y + dt * (0.4 + Math.random() * 0.9)) % 1;
      if (D.cf < 2 && p > 0.35) { D.cf = 2; d4Sfx('voice', 0.45); }
    } else {
      screenPower(1);
      if (Math.random() < dt * 2.2) { D.glitchT = rnd(0.04, 0.12); if (staticMat) { staticMat.opacity = rnd(0.15, 0.4); staticTex.offset.x = Math.random(); staticTex.offset.y = Math.random(); } }
      if (staticMat) staticMat.opacity = Math.max(0, staticMat.opacity - dt * 3.2);
      screenMat.emissiveIntensity = 0.95 + 0.1 * Math.sin(t * 24) + (D.glitchT > 0 ? 0.5 : 0);
    }
    if (t >= 5.4 && D.cf < 10) { D.cf = 10; d4Music('music'); d4Sfx('voice', 0.95); D.shake = Math.max(D.shake, 0.6); D.flashT = Math.max(D.flashT, 0.9); D.kick = Math.max(D.kick, 0.35); }
    // 6.6 → 7.8: red eye lock — screen tint flips to red while he stares at the player
    if (t >= 6.6 && D.cf < 12) {
      D.cf = 12;
      if (screenMat) screenMat.emissive.setRGB(1, 0.55, 0.5);
      if (bossLight) bossLight.color.setHex(0xff7a6a);
      D.shake = Math.max(D.shake, 0.9); D.kick = Math.max(D.kick, 0.45);
      d4Sfx('crack', 0.5);
    }
    if (t >= 7.8 && D.cf < 13) {
      D.cf = 13;
      if (screenMat) screenMat.emissive.setRGB(1, 1, 1);
      if (bossLight) bossLight.color.setHex(0x8fd0ff);
    }
    // 8.4: summoning gate — data pillars erupt around the arena, then the 12 summons drop in
    if (t >= 8.4 && D.cf < 14) {
      D.cf = 14;
      d4Sfx('controllers', 0.75); d4Sfx('voice', 0.7);
      D.shake = Math.max(D.shake, 1.0); D.flashT = Math.max(D.flashT, 0.9);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * 6.283, r = 11.5;
        glow(X + Math.cos(a) * r, 1.2, Z + Math.sin(a) * r * 0.8, 0x9fd8ff, 0.5, 5.5, 0.8, 0.75, 0, 2.2, 0);
        glow(X + Math.cos(a) * r, 0.6, Z + Math.sin(a) * r * 0.8, 0xffffff, 0.4, 3.2, 0.6, 0.8, 0, 0.8, 0);
      }
      frags(X, 1.5, Z + 4, 20, 8, 0xbfe8ff);
    }
    if (t >= 9.2 && D.cf < 15) {
      D.cf = 15;
      giveGun();
      spawnGuests(isAuth());
      d4Toast('D4N1GX-48 // SUMMON PHASE — GUESTS & SAHUR REMAIN', true);
      d4FlashPlay('radial-gradient(ellipse at 50% 50%,#ffffff 0%,#cfeaff 45%,#5aa8ff 100%)', 520);
      D.shake = Math.max(D.shake, 0.8);
      try { sfx('levelup', 0.7); } catch (e) { }
      for (let i = 0; i < 6; i++) glow(X + rnd(-9, 9), 1.2, Z + 4 + rnd(-8, 8), 0x9fd8ff, 0.6, 4.0, 0.5, 0.7, 0, 0.4, 0);
    }
    // animate the freshly summoned enemies in during the rest of the reveal (AI takes over in phase 1)
    if (D.cf >= 15) {
      for (let i = 0; i < D.minions.length; i++) {
        const m = D.minions[i]; if (!m.on) continue;
        if (m.spawnT < 1) { m.spawnT = Math.min(1, m.spawnT + dt * 3.2); m.g.scale.setScalar(0.05 + 0.95 * smooth(m.spawnT)); }
        m.yaw = Math.atan2(player.x - m.x, player.z - m.z);
        m.g.position.set(m.x - X, 0, m.z - Z);
        m.g.rotation.y = m.yaw;
        m.g.rotation.z = m.kind === 'sahur' ? Math.sin(D.t * 2.7 + m.idx * 1.3) * 0.05 : 0;
      }
    }
    if (t >= REV_END) {
      D.sub = 'p1'; D.atkCd = 1.8; D.lastAtk = 0; D.t = 0; hudDirty(); D.cf = 0; cineShow(false);
    }
  }

  /* ---------- phase 1 tick ---------- */
  let netMnT = 0;
  function p1Tick(dt, auth) {
    guestsTick(dt, auth);
    if (auth) {
      if (D.atkCd > 0) D.atkCd -= dt;
      if (!ATK.on && D.atkCd <= 0 && !FIGHT.dead && !FIGHT.downed) {
        // 4 attacks; the laser grid (1) has triple weight in phase 1 (can repeat, so blasters appear ~50 % of the time)
        const pool = [1, 1, 1, 2, 3, 4].filter(x => x !== D.lastAtk || x === 1);
        const k = pool[Math.floor(Math.random() * pool.length)];
        D.lastAtk = k;
        pickAtk(k);
      }
      // sync minion positions to peers
      if (minionCount() > 0) {
        netMnT -= dt;
        if (netMnT <= 0) {
          netMnT = 0.2; const p = [];
          for (let i = 0; i < D.minions.length; i++) { const m = D.minions[i]; if (m.on) p.push(i, Math.round(m.x * 10), Math.round(m.z * 10)); }
          if (p.length) bcast({ t: 'd4', a: 'mns', p: p });
        }
      }
    }
    if (ATK.on) atkTick(dt);
    // guests alive → if all minions dead, keep pressure: boss still attacks; phase ends on boss HP <= 50 %
  }

  /* ---------- phase 2 cutscene ---------- */
  function startP2Cut(auth) {
    if (!D.active) return;
    if (D.sub === 'p2cut' || D.sub === 'p2' || D.sub === 'repair' || D.sub === 'p3cut' || D.sub === 'final') return;
    D.phase = 2; D.sub = 'p2cut'; D.cutT = 0; D.cf = 0; D.hp = HP_P2; hudDirty();
    clearAtk();
    // remaining guests are deleted in the cutscene
    for (let i = 0; i < D.minions.length; i++) { const m = D.minions[i]; if (m.on) { glow(m.x, 1.1, m.z, 0x6fcbff, 0.5, 3.5, 0.5, 0.9, 0, 0.6, 0); frags(m.x, 1.2, m.z, 8, 5, 0xfff2c8); m.on = false; m.g.visible = false; } }
    if (printerG) { printerG.visible = true; printerG.position.set(PRX, 18, PRZ); printerG.rotation.set(0.25, PRYAW + 0.5, 0.12); }
    if (printerRefs) {
      printerRefs.statusM[0].color.setHex(0x0a1a10); printerRefs.statusM[1].color.setHex(0x1a1206); printerRefs.statusM[2].color.setHex(0x1a0606);
      printerRefs.beaconM.color.setHex(0x2a0606); printerRefs.nozzleM.color.setHex(0x0a0a0a);
      printerRefs.hatch.rotation.y = 0; printerRefs.piece.visible = false; printerRefs.lbl.material.opacity = 0.25;
    }
    D.prt = { hp: PRINTER_HP, powered: false, repair: false, spawnCd: 0, killed: 0, alive: 0, panel: 0, sparkT: 0, printK: 0, p2T: 0 };
    D.atkCd = rnd(5.5, 8.5);   // phase-2 laser blasters come less often than in phase 1
    D.armAtk = { ph: 0, t: 0, x: X, z: Z, hit: false, cd: 4.5 }; D.knock = null;
    hudPrtShow = false; hudDirty(); showHud(true); syncHud();
    d4Sfx('voice', 1.0);
    d4Toast('D4N1GX-48: "PRINT. DEPLOY. ERASE."', false);
    cineShow(true); cineReset(); cineCap(1, 'PHASE II // RESUPPLY PROTOCOL', '#ffe1a0');
    if (auth) bcast({ t: 'd4', a: 'phase', p: 2 });
  }
  function p2CutTick(dt) {
    const t = (D.cutT += dt), P2E = 5.0;
    cineShow(true);
    if (t < 2.2) cineCap(1, 'PHASE II // RESUPPLY PROTOCOL', '#ffe1a0');
    else if (t < 3.6) cineCap(2, '3D PRINTER MK-IV · DEPLOYING');
    else cineCap(3, '"PRINT. DEPLOY. ERASE."', '#ffd6c8');
    if (printerG) {
      // descend from the ceiling 0.3 → 2.0
      const k = smooth((t - 0.3) / 1.7);
      printerG.position.y = 18 * (1 - k);
      printerG.rotation.x = 0.25 * (1 - k); printerG.rotation.z = 0.12 * (1 - k);
      printerG.rotation.y = PRYAW + 0.5 * (1 - k);
      if (t >= 0.5 && t < 2.0 && Math.random() < dt * 14) {
        glow(X + PRX + rnd(-3.6, 3.6), rnd(1, 12), Z + PRZ + rnd(-3.2, 3.2), 0x9fd8ff, 0.3, 2.2, 0.3, 0.85, 0, rnd(-1, 1), 0, 5);
      }
      if (t >= 1.9 && D.cf < 1) {
        D.cf = 1; D.shake = Math.max(D.shake, 1.6); D.kick = Math.max(D.kick, 0.6); D.flashT = Math.max(D.flashT, 1.0);
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; glow(X + PRX + Math.cos(a) * 5.8, 0.6, Z + PRZ + Math.sin(a) * 5.8, 0x9fd8ff, 0.8, 5.2, 0.5, 0.7, 0, 0.3, 0); }
        frags(X + PRX, 0.6, Z + PRZ, 20, 8, 0xdfeeff);
        try { sfx('land', 1); } catch (e) { }
      }
    }
    // camera: close, angled orbit framed directly on the (giant) printer, then back behind the player
    const cb = smooth((t - 0.15) / 0.75) * (1 - smooth((t - (P2E - 1.5)) / 1.2));
    orbitCam(X + PRX, 6.2, Z + PRZ, 16.5, -2.5 + t * 0.22, 6.4 + 1.3 * Math.sin(t * 0.8), 5.8, cb);
    if (t >= 2.15 && D.cf < 2) {
      D.cf = 2; D.prt.powered = true;
      d4Sfx('printer', 1.0); d4Music('phase2'); D.shake = Math.max(D.shake, 0.5);
      if (printerRefs) { printerRefs.lbl.material.opacity = 1; printerRefs.nozzleM.color.setHex(0xa8f0ff); printerRefs.statusM[0].color.setHex(0x35ff7a); printerRefs.statusM[1].color.setHex(0xffb340); printerRefs.piece.visible = true; printerRefs.piece.scale.y = 0.8; printerRefs.piece.position.y = 0.485 * 0.8 + 0.12; }
    }
    // the boss monitor stays on; it just glitches angrily while the printer spins up
    if (t >= 2.5 && t < 3.5) {
      if (staticMat) { staticMat.opacity = 0.45 * Math.abs(Math.sin(t * 30)) + 0.15; staticTex.offset.x = Math.random(); staticTex.offset.y = Math.random(); }
      if (screenMat) screenMat.emissiveIntensity = 1.1 + 0.7 * Math.abs(Math.sin(t * 44));
    } else if (t >= 3.5) {
      if (staticMat) staticMat.opacity = Math.max(0, staticMat.opacity - dt * 2.5);
      if (screenMat) screenMat.emissiveIntensity = 1.1;
    }
    if (t >= 2.9 && D.cf < 3) { D.cf = 3; d4Sfx('voice', 0.6); }
    if (t >= 3.4 && D.cf < 4) {
      D.cf = 4; d4Toast('PHASE II — SURVIVE 30 SECONDS UNTIL THE PRINTER RESUPPLIES', true);
      d4FlashPlay('radial-gradient(ellipse at 50% 50%,#ffffff 0%,#ffe9b0 45%,#ff9a3a 100%)', 480);
      if (printerRefs) printerRefs.hatch.rotation.y = -0.9;
    }
    if (t >= 4.4) {
      D.sub = 'p2'; D.prt.spawnCd = 0.7; D.prt.killed = 0; D.prt.alive = 0; D.prt.p2T = 0; D.cf = 0; hudDirty(); cineShow(false);
    }
  }

  /* ---------- phase 2: printer spawns flag soldiers ---------- */
  const SOL_OFF = 2.9 * PRINTER_SCALE + 0.6;
  const SOL_SPAWN = { x: PRX + Math.sin(PRYAW) * SOL_OFF, z: PRZ + Math.cos(PRYAW) * SOL_OFF };
  function spawnSoldier(slot, auth, lx, lz, sp) {
    const s = D.soldiers[slot]; if (!s || s.on) return;
    const fx = Math.sin(PRYAW), fz = Math.cos(PRYAW);
    let sx = num(lx, PRX + fx * SOL_OFF + rnd(-1.0, 1.0)), sz = num(lz, PRZ + fz * SOL_OFF + rnd(-1.0, 1.0));
    s.on = true; s.hp = SOLDIER_HP; s.x = sx; s.z = sz; s.tx = sx; s.tz = sz; s.spawnT = 0; s.atkT = 0; s.cd = rnd(0.4, 1.2); s.hitT = 0; s.mv = 0; s.ph = Math.random() * 6;
    s.g.visible = true; s.g.position.set(sx, 0, sz); s.g.scale.set(0.05, 0.05, 0.05);
    s.yaw = Math.atan2(player.x - (X + sx), player.z - (Z + sz));
    glow(X + sx, 1.0, Z + sz, 0xdff2ff, 0.4, 2.6, 0.45, 0.9, 0, 0.6, 0);
    glow(X + sx, 1.0, Z + sz, 0x6fcbff, 0.6, 3.0, 0.5, 0.6, 0, 0.4, 0);
    D.prt.alive++; hudDirty();
    if (auth) bcast({ t: 'd4', a: 'solsp', i: slot, x: Math.round(sx * 10), z: Math.round(sz * 10) });
  }
  function killSoldier(i, auth, byKill) {
    const s = D.soldiers[i]; if (!s || !s.on) return;
    const wx = X + s.x, wz = Z + s.z;
    s.on = false; s.g.visible = false; D.prt.alive = Math.max(0, D.prt.alive - 1);
    glow(wx, 1.1, wz, 0xffffff, 0.5, 3.2, 0.4, 1, 0, 0.5, 0);
    glow(wx, 1.1, wz, 0x6fb8ff, 0.8, 4.0, 0.55, 0.85, 0, 0.8, 0);
    frags(wx, 1.2, wz, 10, 5.5, 0xdfeeff);
    try { sfx('ko', 0.5); } catch (e) { }
    if (byKill) {
      D.prt.killed++; hudDirty();
      if (auth) bcast({ t: 'd4', a: 'solk', i: i, k: D.prt.killed });
      if (D.prt.killed % 4 === 0) d4Toast('SOLDIERS DELETED: ' + D.prt.killed, false);
    }
  }
  function damageSoldier(i, n, auth) {
    const s = D.soldiers[i]; if (!s || !s.on) return;
    if (!auth) {
      if (isAuth()) damageSoldier(i, n, true);
      else toHost({ t: 'd4', a: 'hsol', i: i, n: n });
      return;
    }
    s.hp -= n; s.hitT = 0.14;
    glow(X + s.x, 1.35, Z + s.z, 0xffe27a, 0.3, 1.1, 0.22, 0.95, 0, 1.2, 0, 3);
    if (s.hp <= 0) killSoldier(i, true, true);
  }
  function soldiersTick(dt, auth) {
    for (let i = 0; i < D.soldiers.length; i++) {
      const s = D.soldiers[i]; if (!s.on) continue;
      if (s.spawnT < 1) { s.spawnT = Math.min(1, s.spawnT + dt * 3.4); const sc = 0.05 + 0.95 * smooth(s.spawnT); s.g.scale.setScalar(sc); }
      if (s.hitT > 0) s.hitT -= dt;
      if (auth) {
        const dx = player.x - (X + s.x), dz = player.z - (Z + s.z), d = Math.hypot(dx, dz) || 1e-3;
        s.yaw = Math.atan2(dx, dz);
        if (FIGHT.dead || FIGHT.downed) s.atkT = 0;
        else if (s.atkT > 0) {
          s.atkT -= dt; s.mv = 0;
          if (s.atkT <= 0) { if (d < 2.15) hurt(DMG.soldier, X + s.x, Z + s.z, false); s.cd = rnd(1.1, 1.6); }
        } else if (d > 1.6) {
          const sp = SOLDIER_SPD;
          s.x += dx / d * sp * dt; s.z += dz / d * sp * dt;
          s.x = clamp(s.x, -18.4, 18.4); s.z = clamp(s.z, -18.4, 18.4);
          s.mv = 1; s.ph += dt * 8.5;
          if (s.cd > 0) s.cd -= dt;
          if (d <= 1.75 && s.cd <= 0) { s.atkT = 0.4; s.cd = 0.35; }
        } else { s.mv = 0; if (s.cd > 0) s.cd -= dt; if (s.cd <= 0) { s.atkT = 0.4; s.cd = 0.35; } }
        s.tx = s.x; s.tz = s.z;
      } else {
        const ox = s.tx - s.x, oz = s.tz - s.z, od = Math.hypot(ox, oz);
        if (od > 0.02) { s.x += ox * Math.min(1, dt * 9); s.z += oz * Math.min(1, dt * 9); s.mv = 1; s.ph += dt * 8; } else s.mv = 0;
        s.yaw = Math.atan2(player.x - (X + s.x), player.z - (Z + s.z));
      }
      s.g.position.set(s.x, Math.abs(Math.sin(s.ph)) * 0.05 * s.mv, s.z);
      s.g.rotation.y = s.yaw;
      const r = s.rig, sw = Math.sin(s.ph) * 0.62 * s.mv;
      let aL = sw, aR = -sw;
      if (s.atkT > 0) { const k = 1 - s.atkT / 0.4; const lift = k < 0.5 ? k * 2 : 1 - (k - 0.5) * 2; aL = aR = -0.3 - lift * 2.1; }
      r.legL.rotation.x = sw * 0.95; r.legR.rotation.x = -sw * 0.95; r.armL.rotation.x = aL; r.armR.rotation.x = aR;
      s.g.rotation.z = s.hitT > 0 ? Math.sin(s.hitT * 90) * 0.12 : 0;
    }
  }
  function printerTick(dt, mode) {
    const R = printerRefs; if (!R || !printerG || !printerG.visible) return;
    if (mode === 'print') {
      D.prt.printK += dt;
      const ph = D.prt.printK;
      R.carG.position.x = Math.sin(ph * 2.4) * 1.05;
      R.carG.position.z = Math.sin(ph * 1.7 + 1.3) * 0.85;
      R.carG.position.y = 3.85 + 0.25 * Math.sin(ph * 3.1);
      R.bedG.position.y = 1.62 + 0.05 * Math.sin(ph * 2.2);
      R.disc = null;
      R.piece.visible = true; R.piece.scale.y = 0.25 + 0.75 * Math.abs(Math.sin(ph * 0.7));
      R.piece.position.y = 0.485 * R.piece.scale.y + 0.12;
      if (R.spoolG) R.spoolG.rotation.x -= dt * 2.6;
      // bright nozzle glow
      R.nozzleM.color.setHex(Math.sin(ph * 30) > 0 ? 0xdff8ff : 0x9fe6ff);
      R.statusM[1].color.setHex(Math.sin(ph * 9) > 0 ? 0xffb340 : 0x4a3008);
      // print sparks at the (rotated + scaled) nozzle world position
      if (Math.sin(ph * 40) > 0.6) {
        const cwx = (R.carG.position.x * Math.cos(PRYAW) + R.carG.position.z * Math.sin(PRYAW)) * PRINTER_SCALE;
        const cwz = (-R.carG.position.x * Math.sin(PRYAW) + R.carG.position.z * Math.cos(PRYAW)) * PRINTER_SCALE;
        glow(X + PRX + cwx, (R.carG.position.y - 1.35) * PRINTER_SCALE, Z + PRZ + cwz, 0xfff2c0, 0.24, 1.1, 0.25, 0.9, 0, -1.2, 0, 4);
      }
    } else if (mode === 'repair') {
      D.prt.printK += dt;
      const ph = D.prt.printK;
      // open hatch, flicker warning lights, sparks
      R.hatch.rotation.y = -1.25 + 0.08 * Math.sin(ph * 22);
      R.beaconM.color.setHex(Math.sin(ph * 11) > 0 ? 0xff2a1a : 0x3a0808);
      R.statusM[2].color.setHex(Math.sin(ph * 17) > 0 ? 0xff3020 : 0x400808);
      R.statusM[0].color.setHex(0x1a2a1a); R.statusM[1].color.setHex(Math.sin(ph * 23) > 0 ? 0xffb340 : 0x3a2a08);
      R.nozzleM.color.setHex(0x1a1a1a);
      R.carG.position.x = Math.sin(ph * 41) * 0.12; R.carG.position.z = Math.cos(ph * 33) * 0.1; R.carG.position.y = 3.5;
      R.piece.visible = false;
      D.prt.sparkT -= dt;
      if (D.prt.sparkT <= 0) {
        D.prt.sparkT = rnd(0.08, 0.22);
        const fx = Math.sin(PRYAW), fz = Math.cos(PRYAW);
        const bx = X + PRX + (Math.random() - 0.5) * 3.2 * PRINTER_SCALE, bz = Z + PRZ + (Math.random() - 0.5) * 2.6 * PRINTER_SCALE;
        glow(bx, rnd(0.8, 2.8) * PRINTER_SCALE, bz, 0xffd27a, 0.15, 0.8, 0.35, 1, rnd(-1.4, 1.4), rnd(-0.4, 1.8), rnd(-1.4, 1.4), 5);
        glow(bx + fx * 1.6 * PRINTER_SCALE, rnd(1.0, 2.2) * PRINTER_SCALE, bz + fz * 1.6 * PRINTER_SCALE, 0x9fe0ff, 0.2, 1.1, 0.3, 0.9, rnd(-1, 1), rnd(0, 1.4), rnd(-1, 1), 4);
        try { burst(AUDIO.sfxBus, AUDIO.ctx.currentTime + 0.01, 0.05, 0.12, 'highpass', 5200, 2400, 1.4); } catch (e) { }
      }
    }
  }
  function applyArmPunch(hx, hz) {
    if (typeof FIGHT === 'undefined' || !FIGHT || FIGHT.dead || FIGHT.downed || D.respawnT > 0 || D.dying) return;
    // unavoidable: fixed 10 damage, ignores invulnerability and block; then knocks the player to the arena edge
    FIGHT.hp = Math.max(0, FIGHT.hp - DMG.arm); FIGHT.hitCount = (FIGHT.hitCount || 0) + 1; FIGHT.hitFlash = 1;
    camShake = Math.max(camShake, 1.7); D.kick = Math.max(D.kick, 0.9); D.flashT = Math.max(D.flashT, 1.0);
    if (typeof sfx === 'function') sfx('hurt');
    if (typeof vmPlay === 'function') vmPlay('flinch', 0.4, 1);
    let dx = player.x - X, dz = player.z - Z, L = Math.hypot(dx, dz);
    if (L < 0.9) { dx = player.x - hx; dz = player.z - hz; L = Math.hypot(dx, dz); }
    if (L < 0.01) { dx = 0; dz = 1; L = 1; }
    dx /= L; dz /= L;
    const ex = clamp(X + dx * 18.4, X - 18.4, X + 18.4), ez = clamp(Z + dz * 18.4, Z - 18.4, Z + 18.4);
    D.knock = { t: 0, dur: ARM_PUNCH_KNOCK, sx: player.x, sz: player.z, ex: ex, ez: ez };
    player.vx = 0; player.vz = 0; if (player.onGround) { player.vy = Math.max(player.vy, 2.0); player.onGround = false; }
    if (typeof spawnHitFx === 'function') { try { spawnHitFx({ x: player.x, y: player.y + 1.2, z: player.z }, { x: dx, z: dz }, { heavy: true, blocked: false, weapon: 'boss' }); } catch (e) { } }
    if (FIGHT.hp <= 0) downLocal();
    const sf = document.getElementById('selfbar');
    if (sf) { const pc = Math.max(0, Math.min(100, FIGHT.hp / maxHpVal() * 100)); sf.style.width = pc + '%'; }
    try { if (typeof mpSendState === 'function') mpSendState(); } catch (e) { }
  }
  function armPunchTick(dt) {
    const P = D.armAtk; if (!P || P.ph === 0 || !punchArmG || !stageG) return;
    P.t += dt;
    const R = punchRefs;
    if (P.ph === 1) {
      // wind-up: the giant fist hovers high above the target while red target rings pulse on the floor
      const k = Math.min(1, P.t / ARM_PUNCH_TELE);
      punchArmG.visible = true;
      punchArmG.position.set(P.x - X + Math.sin(P.t * 47) * 0.12 * k, 24 - 17 * smooth(k) + Math.sin(P.t * 33) * 0.1, P.z - Z + Math.cos(P.t * 41) * 0.12 * k);
      punchArmG.rotation.set(Math.sin(P.t * 21) * 0.04 * k, 0.3, Math.cos(P.t * 17) * 0.04 * k);
      if (R) {
        R.ring.visible = true; R.inner.visible = true;
        R.ring.position.set(P.x - X, 0.05, P.z - Z); R.inner.position.set(P.x - X, 0.055, P.z - Z);
        const s = 2.8 * (0.3 + 0.7 * smooth(k));
        R.ring.scale.set(s, s, 1); R.inner.scale.setScalar(0.7 + 0.5 * Math.sin(P.t * 14)); R.ringM.opacity = 0.5 + 0.4 * Math.abs(Math.sin(P.t * 12));
      }
      if (k >= 1) { P.ph = 2; P.t = 0; }
    } else if (P.ph === 2) {
      const k = Math.min(1, P.t / 0.16);
      punchArmG.visible = true;
      punchArmG.position.set(P.x - X, 8.3 - 7.05 * (k * k), P.z - Z);
      punchArmG.rotation.set(0, 0.3, 0);
      if (R) R.ringM.opacity = 0.9 * (1 - k);
      if (!P.hit && k >= 0.85) {
        P.hit = true;
        D.shake = Math.max(D.shake, 2.0); D.kick = Math.max(D.kick, 0.9); D.flashT = Math.max(D.flashT, 1.1);
        fxLight.position.set(P.x - X, 2.2, P.z - Z);
        glow(P.x, 1.3, P.z, 0xffffff, 1.0, 8.0, 0.35, 0.95, 0, 0.3, 0);
        glow(P.x, 1.2, P.z, 0xff6a4a, 1.6, 11.0, 0.5, 0.85, 0, 0.4, 0);
        glow(P.x, 1.2, P.z, 0x9fd8ff, 2.0, 13.0, 0.6, 0.6, 0, 0.2, 0);
        frags(P.x, 1.2, P.z, 20, 9, 0xffd8b0);
        for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; glow(P.x + Math.cos(a) * 2.2, 0.6, P.z + Math.sin(a) * 2.2, 0xffb090, 0.5, 4.2, 0.42, 0.8, 0, 0.3, 0); }
        d4Sfx('land', 0.9); d4Sfx('explosion', 0.55);
        d4FlashPlay('radial-gradient(ellipse at 50% 50%,rgba(255,235,210,0.6) 0%,rgba(255,120,70,0.22) 42%,rgba(0,0,0,0) 78%)', 260);
        applyArmPunch(P.x, P.z);
      }
      if (P.t >= 0.45) { P.ph = 3; P.t = 0; }
    } else {
      const k = Math.min(1, P.t / 0.6);
      punchArmG.position.y = 1.25 + 24 * smooth(k);
      if (R) { R.ringM.opacity = Math.max(0, R.ringM.opacity - dt * 4); if (k >= 1) { R.ring.visible = false; R.inner.visible = false; R.ringM.opacity = 0; } }
      if (k >= 1) { P.ph = 0; P.t = 0; punchArmG.visible = false; }
    }
  }
  function p2Tick(dt, auth) {
    printerTick(dt, 'print');
    if (auth) {
      D.prt.p2T += dt;
      if (D.prt.p2T >= P2_TIME) { enterRepair(true); return; }
      // phase-2 occasional laser grid: same telegraphed corner-blaster attack as phase 1, but much less frequent
      if (D.atkCd > 0) D.atkCd -= dt;
      if (!ATK.on && D.atkCd <= 0 && D.armAtk.ph === 0 && !FIGHT.dead && !FIGHT.downed) {
        D.atkCd = rnd(9, 14);
        pickAtk(1);
      }
      // phase-2 special: the giant robotic arm punches the player and knocks them to the arena edge
      D.armAtk.cd -= dt;
      if (D.armAtk.ph === 0 && D.armAtk.cd <= 0 && !FIGHT.dead && !FIGHT.downed && !D.knock) {
        const tx = clamp(player.x, X - 16, X + 16), tz = clamp(player.z, Z - 16, Z + 16);
        D.armAtk.ph = 1; D.armAtk.t = 0; D.armAtk.x = tx; D.armAtk.z = tz; D.armAtk.hit = false; D.armAtk.cd = rnd(5.0, 7.0);
        d4Toast('D4N1GX-48: ARM SMASH INBOUND!', false);
        d4Sfx('voice', 0.45);
        bcast({ t: 'd4', a: 'arm', ph: 1, x: Math.round(tx * 10), z: Math.round(tz * 10) });
      }
      if (D.prt.alive < SOLDIER_CAP) {
        D.prt.spawnCd -= dt;
        if (D.prt.spawnCd <= 0) {
          let slot = -1; for (let i = 0; i < D.soldiers.length; i++) if (!D.soldiers[i].on) { slot = i; break; }
          if (slot >= 0) { spawnSoldier(slot, true); D.prt.spawnCd = PRINT_EVERY; }
          else D.prt.spawnCd = 0.25;
        }
      }
      // peer sync: soldier positions
      netMnT -= dt;
      if (netMnT <= 0) {
        netMnT = 0.2; const p = [];
        for (let i = 0; i < D.soldiers.length; i++) { const s = D.soldiers[i]; if (s.on) p.push(i, Math.round(s.x * 10), Math.round(s.z * 10)); }
        if (p.length) bcast({ t: 'd4', a: 'sls', p: p });
      }
    }
    if (ATK.on) atkTick(dt);
    soldiersTick(dt, auth);
  }
  function enterRepair(auth) {
    if (D.sub === 'repair' || D.sub === 'p3cut' || D.sub === 'final') return;
    // clear remaining soldiers
    for (let i = 0; i < D.soldiers.length; i++) { const s = D.soldiers[i]; if (s.on) { s.on = false; s.g.visible = false; glow(X + s.x, 1.1, Z + s.z, 0x9fd8ff, 0.4, 2.8, 0.4, 0.8, 0, 0.5, 0); } }
    D.prt.alive = 0; D.prt.repair = true; D.prt.hp = PRINTER_HP; D.prt.printK = 0; D.prt.sparkT = 0;
    D.sub = 'repair'; clearAtk(); hudDirty();
    if (printerRefs) { printerRefs.piece.visible = false; }
    d4Sfx('voice', 0.7); d4Sfx('printer', 0.5);
    d4Toast('PRINTER IN RESUPPLY MODE — DEAL 400 DAMAGE!', true);
    try { sfx('alarm', 0.8); } catch (e) { }
    if (auth) bcast({ t: 'd4', a: 'rep' });
  }
  function repairTick(dt, auth) {
    if (auth) {
      // rumbling warning: fx light pulse
      if (fxLight && D.flashT <= 0) fxLight.intensity = 0.6 + 0.5 * Math.sin(D.t * 9);
    }
    printerTick(dt, 'repair');
  }

  /* ---------- phase 3 cutscene ---------- */
  function startP3Cut(auth) {
    if (!D.active) return;
    if (D.sub === 'p3cut' || D.sub === 'rage' || D.sub === 'sword' || D.sub === 'duel' || D.sub === 'final') return;
    D.phase = 3; D.sub = 'p3cut'; D.cutT = 0; D.cf = 0; D.hp = HP_P3; hudDirty();
    D.prt.repair = false; D.prt.hp = 0;
    clearAtk();
    for (let i = 0; i < D.soldiers.length; i++) { if (D.soldiers[i].on) { D.soldiers[i].on = false; D.soldiers[i].g.visible = false; } }
    D.sword.spawned = false; D.sword.held = false;
    if (slamRing) slamRing.visible = false;
    cineShow(true); cineReset(); cineCap(1, 'PHASE III // THE WARDEN UNCHAINS', '#ffb0a0');
    hudDirty(); syncHud();
    d4Sfx('explosion', 1.2);
    explosionFx(X + PRX, Z + PRZ, 1.5);
    d4FlashPlay('radial-gradient(ellipse at 50% 50%,#ffffff 0%,#bfe6ff 45%,#3f8dff 100%)', 900);
    if (printerG) printerG.visible = false;
    if (bodyRig) { bodyRig.visible = false; bodyRig.position.set(0, 14, -10); bodyRig.rotation.set(0, 0, 0); }
    // the old monitor dies with the throw: screen goes black until the new head mounts and boots
    D.tint = 0; D.glitchT = 0;
    if (screenMat) screenMat.emissive.setRGB(1, 1, 1);
    if (scanMat) scanMat.color.setRGB(1, 1, 1);
    if (staticMat) staticMat.opacity = 0;
    screenPower(0);
    if (armG) { armG.position.y = 22.5; armG.rotation.x = 0; armG.rotation.y = 0; armG.rotation.z = 0; }
    if (typeof d4Toast === 'function') d4Toast('PRINTER DESTROYED', false);
    if (auth) bcast({ t: 'd4', a: 'phase', p: 3 });
  }
  const P3E = 6.2;
  function p3CutTick(dt) {
    const t = (D.cutT += dt);
    // 0.3 → 2.4: the arm hurls the wrecked printer into the abyss
    if (t >= 0.3 && t < 2.4) {
      const k = (t - 0.3) / 2.1;
      if (printerG) {
        printerG.visible = k < 0.95;
        printerG.position.set(PRX - 46 * k * k, 0.5 + 30 * k - 14 * k * k, PRZ - 40 * k * k);
        printerG.rotation.set(k * 7, PRYAW + k * 9, k * 5);
        if (k < 0.7 && Math.random() < dt * 18) glow(X + printerG.position.x + rnd(-1.5, 1.5), printerG.position.y + rnd(-1, 1), Z + printerG.position.z + rnd(-1.5, 1.5), 0xffb060, 0.3, 1.5, 0.3, 0.9, 0, 0.2, 0, 6);
      }
      if (armG) { armG.rotation.x = -0.5 * Math.sin(Math.min(1, k * 1.6) * Math.PI); armG.rotation.z = 0.2 * Math.sin(k * 5.2) * (1 - k); }
    } else if (armG && t >= 2.4) {
      armG.rotation.x = 0; armG.rotation.z = 0;
      // arm retracts into the ceiling
      const k = smooth((t - 2.2) / 1.1);
      armG.position.y = 22.5 + 16 * k;
      if (k >= 1 && head1) head1.g.visible = false;
    }
    // 2.0 → 3.4: the robot body unfolds down from the ceiling, slams onto the arena at 3.3
    if (bodyRig) {
      bodyRig.visible = true;
      const k = smooth((t - 2.0) / 1.4);
      bodyRig.position.set(0, 14 * (1 - k), -10);
      bodyRig.rotation.z = 0.12 * (1 - k) * Math.cos(t * 5);
      bodyRig.rotation.y = 0.4 * (1 - k);
      if (t >= 3.3 && D.cf < 1) {
        D.cf = 1; D.shake = Math.max(D.shake, 1.8); D.kick = Math.max(D.kick, 0.7); D.flashT = Math.max(D.flashT, 1.0);
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; glow(X + Math.cos(a) * 3.2, 0.5, Z - 10 + Math.sin(a) * 3.2, 0x9fd8ff, 0.6, 3.8, 0.5, 0.7, 0, 0.3, 0); }
        frags(X, 0.6, Z - 10, 16, 7, 0xbfe0ff);
        try { sfx('land', 1); } catch (e) { }
      }
    }
    // the new monitor head boots: 3.5–4.15 static on a black screen · 4.15–5.15 red-tinted ramp + glitch-in · 5.15+ rage image
    if (t >= 3.5 && t < 4.15) {
      screenPowerTint(0, 0.7);
      const s = (t - 3.5) / 0.65;
      staticMat.opacity = (Math.random() < 0.2 ? 0.2 : 0.35 + 0.4 * Math.random()) * (0.5 + 0.5 * s);
      staticMat.color.setHex(0xff9a88);
      staticTex.offset.x = Math.random(); staticTex.offset.y = Math.random();
      scanMat.opacity = 0.2 + 0.14 * Math.random();
    } else if (t >= 4.15 && t < 5.15) {
      const p = (t - 4.15) / 1.0;
      let pw = smooth(p) * (0.7 + 0.3 * Math.abs(Math.sin(t * 41)));
      if (Math.random() < 0.14) pw *= 0.25;
      if (p > 0.85) pw = 1;
      screenPowerTint(pw, 0.6 + 0.4 * p);
      staticMat.opacity = 0.45 * (1 - p) * (Math.random() < 0.3 ? 0.4 : 1);
      staticMat.color.setHex(0xff9a88);
      staticTex.offset.x = Math.random(); staticTex.offset.y = Math.random();
      scanTex.offset.y = (scanTex.offset.y + dt * (0.5 + Math.random())) % 1;
    } else     if (t < 2.4) cineCap(1, 'PHASE III // THE WARDEN UNCHAINS', '#ffb0a0');
    else if (t < 3.6) cineCap(2, 'MONITOR RIG · REBUILDING');
    else if (t < 5.15) cineCap(3, 'D4N1GX-48 · RAGE KERNEL ONLINE', '#ff8a7a');
    else cineCap(4, '"YOU CANNOT DELETE ME."', '#ffd6c8');
    if (t >= 5.15) {
      screenPowerTint(1, 1);
      staticMat.opacity = Math.random() < dt * 3 ? rnd(0.15, 0.4) : Math.max(0, staticMat.opacity - dt * 4);
      if (staticMat.opacity > 0.1) { staticTex.offset.x = Math.random(); staticTex.offset.y = Math.random(); }
      screenMat.emissiveIntensity = 1.15 + 0.18 * Math.sin(t * 31) + (staticMat.opacity > 0.1 ? 0.5 : 0);
      if (bossLight) { bossLight.color.setRGB(1, 0.5, 0.45); }
    }
    if (t >= 3.5 && D.cf < 2) { D.cf = 2; d4Sfx('crack', 0.75); glow(X, 9.5, Z - 10 + 0.8, 0xff9f90, 0.7, 4.2, 0.35, 0.8, 0, 0, 0); }
    if (t >= 4.6 && D.cf < 3) { D.cf = 3; d4Music('phase3'); d4Sfx('voice', 1.15); D.shake = Math.max(D.shake, 0.8); D.kick = Math.max(D.kick, 0.4); D.flashT = Math.max(D.flashT, 0.7); }
    if (t >= 5.3 && D.cf < 4) { D.cf = 4; d4Toast('D4N1GX-48 RAGE MODE — SURVIVE UNTIL THE BLADE DESCENDS', true); d4FlashPlay('radial-gradient(ellipse at 50% 50%,#ffffff 0%,#ffb0a0 45%,#c0301a 100%)', 520); }
    // camera: slow orbit round the unfolding body, then back behind the player
    const cb = smooth((t - 1.2) / 0.8) * (1 - smooth((t - (P3E - 1.35)) / 1.15));
    orbitCam(X, 5.2, Z - 9, 17.5, 0.95 + (t - 1.2) * 0.26, 4.4 + 1.1 * Math.sin(Math.min(1, t / P3E) * Math.PI), 4.9, cb);
    if (t >= P3E) {
      D.sub = 'rage'; D.bx = X; D.bz = Z - 10; D.byaw = 0; D.kiteT = 0; D.slamPh = 0; D.slamCd = 1.6; D.slamT = 0; D.slamHit = false; D.t = 0; D.cf = 0;
      cineShow(false);
      if (staticMat) staticMat.opacity = 0;
      if (bossLight) bossLight.intensity = 1.5;
      hudDirty();
    }
  }

  /* ---------- phase 3: kiting rage boss + sword + final ---------- */
  /* crazy golden sword effects: cross slash arcs, sparks, light pillars and screen flash on every swing */
  function swordSlashFx(tx, ty, tz, heavy) {
    const S = heavy ? 1.5 : 1.0;
    glow(tx, ty, tz, 0xffffff, 0.9 * S, 7.5 * S, 0.22, 1, 0, 0, 0);
    glow(tx, ty, tz, 0xfff0b0, 1.6 * S, 10.5 * S, 0.38, 0.9, 0, 0.25, 0);
    glow(tx, ty, tz, 0xffc850, 2.6 * S, 14.0 * S, 0.55, 0.6, 0, 0.15, 0);
    // crossed slash arcs: two fast rotating golden streak glows
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.283 + D.t * 2.5;
      glow(tx + Math.cos(a) * 1.4 * S, ty + rnd(-0.8, 1.2), tz + Math.sin(a) * 1.4 * S, 0xffe9a0, 0.55 * S, 3.6 * S, 0.34, 1, Math.cos(a + 1.6) * 2.2, rnd(0.4, 1.2), Math.sin(a + 1.6) * 2.2);
    }
    // vertical light pillar
    for (let i = 0; i < 5; i++) glow(tx + rnd(-0.7, 0.7), ty + i * 1.1, tz + rnd(-0.7, 0.7), i < 2 ? 0xffffff : 0xffe08a, 0.7 * S, 2.6 * S, 0.5 + i * 0.06, 0.75 - i * 0.1, 0, 1.4, 0);
    frags(tx, ty, tz, heavy ? 22 : 12, heavy ? 11 : 8, 0xffe9a0);
    D.shake = Math.max(D.shake, heavy ? 1.0 : 0.55); D.kick = Math.max(D.kick, heavy ? 0.5 : 0.32); D.flashT = Math.max(D.flashT, heavy ? 1.0 : 0.7);
    fxLight.position.set(tx - X, 2.4, tz - Z);
    d4Sfx('sword', heavy ? 0.75 : 0.4);
    d4FlashPlay('radial-gradient(ellipse at 50% 50%,rgba(255,248,215,0.62) 0%,rgba(255,205,100,0.22) 40%,rgba(0,0,0,0) 76%)', heavy ? 360 : 220);
  }
  function spawnSword(auth) {
    if (D.sword.spawned) return;
    D.sword.spawned = true; D.sword.held = false; D.sword.t = 0;
    if (swordG) { swordG.visible = true; swordG.position.set(SWX, 0, SWZ); }
    if (swordLight) swordLight.intensity = 0.85;
    if (D.sub === 'rage') D.sub = 'sword';
    d4Sfx('sword', 1.0); d4Sfx('voice', 0.8);
    d4Toast('THE HOLY SWORD — EPSTINIAN ANNIHILATOR', true);
    hudDirty();
    if (auth) bcast({ t: 'd4', a: 'sw', x: SWX, z: SWZ });
  }
  function pickSword(auth) {
    if (!D.sword.spawned || D.sword.held) return;
    D.sword.held = true;
    if (swordG) swordG.visible = false;
    if (swordLight) swordLight.intensity = 0;
    if (D.sub === 'sword' || D.sub === 'rage') D.sub = 'duel';
    if (typeof FIGHT !== 'undefined' && FIGHT && !FIGHT.dead && !FIGHT.downed) {
      FIGHT.wpn = 'holy'; FIGHT.ammo = 0; try { refreshViewWeapon(); } catch (e) { }
      try { if (FIGHT.en < 40) FIGHT.en = 100; } catch (e) { }
    }
    try { sfx('pickup', 1); } catch (e) { }
    swordSlashFx(X + SWX, 1.6, Z + SWZ, true);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; glow(X + SWX + Math.cos(a) * 1.6, 1.4, Z + SWZ + Math.sin(a) * 1.6, 0xffe9a0, 0.7, 4.5, 0.55, 0.85, Math.cos(a) * 2.4, 0.6, Math.sin(a) * 2.4); }
    D.flashT = Math.max(D.flashT, 1.2); D.shake = Math.max(D.shake, 1.1);
    d4FlashPlay('radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fff0c0 38%,#e0a030 100%)', 520);
    d4Toast('EPSTINIAN ANNIHILATOR — ONE SWING ENDS HIM', true);
    hudDirty();
    if (auth) bcast({ t: 'd4', a: 'swk' });
  }
  function rageTick(dt, auth) {
    const R = bodyRig; if (!R) return;
    const px = player.x - X, pz = player.z - Z;
    let dx = px - (D.bx - X), dz = pz - (D.bz - Z), dist = Math.hypot(dx, dz) || 1e-3;
    if (auth) {
      if (!FIGHT.dead && !FIGHT.downed) {
        // chase: clearly slower than the player's sprint so kiting him is fair
        const spd = dist > 12 ? 1.85 : 1.72;
        if (D.slamPh !== 1 && dist > 2.9) {
          const nx = dx / dist * spd * dt, nz = dz / dist * spd * dt;
          D.bx += nx; D.bz += nz;
          D.bx = clamp(D.bx, X - 16.5, X + 16.5); D.bz = clamp(D.bz, Z - 16.5, Z + 16.5);
        }
        // slam wind-up
        if (D.slamPh === 0) {
          D.slamCd -= dt;
          if (dist < 4.2 && D.slamCd <= 0) {
            D.slamPh = 1; D.slamT = 0; D.slamCd = 1.9; D.slamHit = false;
            D.slamX = clamp(player.x, X - 16, X + 16); D.slamZ = clamp(player.z, Z - 16, Z + 16);
            try { sfx('swing_heavy', 0.9); } catch (e) { }
            bcast({ t: 'd4', a: 'slam', ph: 1, x: Math.round(D.slamX * 10), z: Math.round(D.slamZ * 10) });
          }
        }
      }
      // HP drain while kiting (never below 10 %)
      if (D.hp > HP_FLOOR) {
        const rate = (dist > 5 ? 1.12 : 0.5) * (HP_P3 - HP_FLOOR) / KITE_TIME;
        D.hp = Math.max(HP_FLOOR, D.hp - rate * dt);
        D.kiteT += dt;
        const ih = Math.round(D.hp); if (ih !== D.lastHpInt) { D.lastHpInt = ih; hudDirty(); if ((ih % 30) === 0 && D.hp > HP_FLOOR) bcast({ t: 'd4', a: 'hp', hp: Math.round(D.hp) }); }
        if (D.hp <= HP_FLOOR) spawnSword(true);
      } else D.kiteT += dt;
    } else {
      D.kiteT += dt;
      // smooth toward host position
      const tx = D.tx != null ? D.tx : D.bx, tz = D.tz != null ? D.tz : D.bz;
      D.bx += (tx - D.bx) * Math.min(1, dt * 9); D.bz += (tz - D.bz) * Math.min(1, dt * 9);
    }
    // face the player
    const wantYaw = Math.atan2(px - (D.bx - X), pz - (D.bz - Z));
    let dy = wantYaw - D.byaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    D.byaw += dy * Math.min(1, dt * 7);
    R.position.set(D.bx - X, Math.abs(Math.sin(D.t * 7.5)) * 0.12, D.bz - Z); R.rotation.y = D.byaw;
    // slam timeline (data + anim); driven locally on every client from D.slamPh
    const ud = R.userData;
    if (D.slamPh === 1) {
      D.slamT += dt;
      const k = Math.min(1, D.slamT / 0.62);
      ud.armR.rotation.x = 0.95 * smooth(k);
      if (slamRing) {
        slamRing.visible = true;
        slamRing.position.set(D.slamX - X, 0.04, D.slamZ - Z);
        const r = 3.4 * (0.35 + 0.65 * k);
        slamRing.scale.set(r, r, 1);
        slamRing.material.opacity = 0.35 + 0.45 * Math.abs(Math.sin(D.slamT * 16));
      }
      if (D.slamT >= 0.62) {
        D.slamPh = 2; D.slamT = 0; D.slamHit = true;
        if (slamRing) slamRing.visible = false;
        ud.armR.rotation.x = -1.7;
        if (auth) {
          D.shake = Math.max(D.shake, 1.2);
          fxLight.position.set(D.slamX - X, 2.5, D.slamZ - Z); D.flashT = Math.max(D.flashT, 0.9);
          glow(D.slamX, 0.8, D.slamZ, 0xcfe8ff, 1.0, 7.5, 0.4, 0.9, 0, 0.3, 0);
          glow(D.slamX, 3.0, D.slamZ, 0xff8a60, 0.8, 5.0, 0.45, 0.8, 0, 0.8, 0);
          frags(D.slamX, 0.6, D.slamZ, 16, 7, 0xdfeeff);
          try { sfx('land', 1); } catch (e) { }
          bcast({ t: 'd4', a: 'slam', ph: 2, x: Math.round(D.slamX * 10), z: Math.round(D.slamZ * 10) });
          if (Math.hypot(player.x - D.slamX, player.z - D.slamZ) < 3.5 && player.y < 1.5) hurt(DMG.slam, D.slamX, D.slamZ, true);
        }
      }
    } else if (D.slamPh === 2) {
      D.slamT += dt;
      const k = Math.min(1, D.slamT / 0.5);
      ud.armR.rotation.x = -1.7 + 1.7 * smooth(k);
      if (D.slamT >= 0.78) { D.slamPh = 0; D.slamT = 0; ud.armR.rotation.x = 0; }
    } else {
      ud.armR.rotation.x += (Math.sin(D.t * 3.1) * 0.18 - ud.armR.rotation.x) * Math.min(1, dt * 5);
      ud.armL.rotation.x = -Math.sin(D.t * 3.1) * 0.22;
    }
    // sword pickup
    if (D.sword.spawned && !D.sword.held) {
      D.sword.t += dt;
      if (swordRefs) {
        const bobY = 0.18 + 0.12 * Math.sin(D.sword.t * 2.6);
        swordRefs.holder.position.y = 0.3 + bobY;
        swordRefs.holder.rotation.y += dt * 1.1;
        swordRefs.halo.scale.setScalar(1.8 + 0.25 * Math.sin(D.sword.t * 4.2));
        swordRefs.tag.position.y = 4.0 + 0.12 * Math.sin(D.sword.t * 2.2);
        swordRefs.beamM.opacity = 0.12 + 0.06 * Math.sin(D.sword.t * 3.3);
      }
      if (swordLight) swordLight.intensity = 0.8 + 0.25 * Math.sin(D.sword.t * 5);
      if (Math.hypot(player.x - (X + SWX), player.z - (Z + SWZ)) < 1.3 && !FIGHT.dead && !FIGHT.downed) pickSword(auth);
    }
    // duel: auto-swing + keep the blade in hand, with a constant storm of golden aura sparks around the blade
    if (D.sword.held) {
      if (typeof FIGHT !== 'undefined' && FIGHT && !FIGHT.dead && !FIGHT.downed) {
        if (FIGHT.wpn !== 'holy' && !FIGHT.atk.on) { FIGHT.wpn = 'holy'; FIGHT.ammo = 0; try { refreshViewWeapon(); } catch (e) { } }
        D.sword.fxT = (D.sword.fxT || 0) - dt;
        if (D.sword.fxT <= 0) {
          D.sword.fxT = 0.055;
          const a = D.t * 8.5, br = 0.55 + 0.25 * Math.sin(D.t * 13);
          glow(player.x + Math.cos(a) * br, player.y + 1.05 + Math.sin(D.t * 11) * 0.45, player.z + Math.sin(a) * br, Math.random() < 0.3 ? 0xffffff : 0xffe9a0, 0.14, 0.55, 0.36, 0.95, Math.cos(a + 2) * 0.9, 0.5, Math.sin(a + 2) * 0.9, 0);
          if (Math.random() < 0.4) glow(D.bx + rnd(-2.2, 2.2), rnd(1.0, 4.5), D.bz + rnd(-2.2, 2.2), 0xffd76a, 0.18, 0.9, 0.45, 0.8, 0, 0.6, 0);
        }
        if (swordLight) swordLight.intensity = 1.6 + 0.6 * Math.sin(D.t * 9);
        if (dist < 3.4) {
          // face the boss & auto-swing
          const wy = Math.atan2(-(D.bx - player.x), -(D.bz - player.z));
          let d2 = wy - player.yaw; while (d2 > Math.PI) d2 -= Math.PI * 2; while (d2 < -Math.PI) d2 += Math.PI * 2;
          player.yaw += d2 * Math.min(1, dt * 8);
          if (!FIGHT.atk.on && FIGHT.cd <= 0.06) {
            try { triggerAttack('light'); } catch (e) { }
            swordSlashFx(D.bx, 4.0, D.bz, false);
            // extra swirling golden slash burst on every swing
            for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + D.t * 4; glow(player.x + Math.cos(a) * 1.5, player.y + 1.2 + Math.sin(a) * 0.6, player.z + Math.sin(a) * 1.5, 0xfff0b0, 0.4, 2.4, 0.3, 0.9, Math.cos(a) * 3.5, 0.6, Math.sin(a) * 3.5); }
          }
        }
      }
    }
  }
  let netT = 0;

  /* ---------- final cutscene ---------- */
  function startFinal(auth) {
    if (!D.active) return;
    if (D.sub === 'final' || D.sub === 'p3cut') return;
    D.sub = 'final'; D.cutT = 0; D.cf = 0; D.cfT = 0; D.collapse = 0; D.hp = Math.min(D.hp, HP_FLOOR); hudDirty();
    if (slamRing) slamRing.visible = false;
    D.knock = null; D.armAtk.ph = 0;
    for (let i = 0; i < debrisPool.length; i++) { const d = debrisPool[i]; d.on = false; d.m.visible = false; }
    cineShow(true); cineReset(); cineCap(1, 'ANNIHILATOR STRIKE', '#ffe9a8');
    if (typeof impactFrame === 'function') { try { impactFrame(1); } catch (e) { } }
    d4Sfx('voice', 1.2);
    if (auth) bcast({ t: 'd4', a: 'final', i: (typeof MP !== 'undefined' && MP && MP.myId) || '' });
  }
  const FINAL_END = 10.4;
  function finalTick(dt, auth) {
    const t = (D.cutT += dt);
    cineShow(true);
    const bx = D.bx, bz = D.bz;
    if (bodyRig && bodyRig.visible) {
      if (t < 1.1) {
        // white-hot overload + violent jitter
        if (screenMat) { screenMat.color.setRGB(1, 1, 1); screenMat.emissive.setHex(0xffffff); screenMat.emissiveIntensity = 2 + 4 * t; }
        if (D4_STYLE.core) D4_STYLE.core.material.color.setHex(0xffffff);
        if (bossLight) { bossLight.color.setHex(0xffffff); bossLight.intensity = 3 + 6 * t; }
        bodyRig.position.x = (bx - X) + (Math.random() - 0.5) * 0.5 * t;
        bodyRig.position.z = (bz - Z) + (Math.random() - 0.5) * 0.5 * t;
        bodyRig.rotation.z = (Math.random() - 0.5) * 0.12 * t;
        D.shake = Math.max(D.shake, 0.8 + t);
        if (D.cf < 1) { D.cf = 1; d4Toast('EPSTINIAN ANNIHILATOR!!', true, true); }
      } else if (D.cf < 2) {
        D.cf = 2;
        cineCap(2, 'CORE BREACH', '#ffffff');
        explosionFx(bx, bz, 2.2);
        d4FlashPlay('radial-gradient(ellipse at 50% 50%,#ffffff 0%,#eaf8ff 55%,#9fd8ff 100%)', 1400);
        d4Sfx('explosion', 1.3);
        bodyRig.visible = false;
        if (bossLight) bossLight.intensity = 0;
        if (D4_STYLE.core) D4_STYLE.core.material.color.setHex(0x6fcbff);
        glow(bx, 6, bz, 0xffffff, 4, 22, 0.9, 1, 0, 0, 0);
        glow(bx, 4, bz, 0x9fd8ff, 6, 26, 1.2, 0.8, 0, 0, 0);
        glow(bx, 3, bz, 0xffd76a, 2, 20, 0.8, 0.9, 0, 0, 0);
        frags(bx, 5, bz, 46, 13, 0xffffff);
        frags(bx, 4, bz, 24, 9, 0x9fd8ff);
        frags(bx, 4, bz, 20, 10, 0xffe9a0);
        spawnDebris(bx, 5, bz, 22, 15);
      }
    }
    // 1.1 → 8.6: the pocket dimension tears itself apart around the arena
    if (t >= 1.1 && t < 8.6) {
      for (let i = 0; i < debrisPool.length; i++) {
        const d = debrisPool[i]; if (!d.on) continue;
        d.vy -= 7.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        d.m.position.set(d.x, d.y, d.z);
        d.m.rotation.x += d.rx * dt; d.m.rotation.y += d.ry * dt; d.m.rotation.z += d.rz * dt;
        if (d.y < 0.25 && d.vy < 0) { d.y = 0.25; d.vy *= -0.42; d.vx *= 0.7; d.vz *= 0.7; }
        if (Math.random() < dt * 2.0) glow(X + d.x, d.y, Z + d.z, Math.random() < 0.5 ? 0xffd76a : 0x9fd8ff, 0.12, 0.7, 0.35, 0.7, 0, 0.4, 0);
      }
      D.cfT = (D.cfT || 0) - dt;
      if (D.cfT <= 0) {
        // chain explosions across the arena, getting faster as the collapse grows
        D.cfT = rnd(0.16, 0.34) * (1 - 0.4 * smooth((t - 1.1) / 6.0));
        const ex = X + rnd(-19, 19), ez = Z + rnd(-19, 19), ey = rnd(0.8, 9.5), sz = rnd(0.6, 1.5);
        glow(ex, ey, ez, 0xffffff, 0.5 * sz, 7.5 * sz, 0.32, 1, 0, 0.4, 0);
        glow(ex, ey, ez, Math.random() < 0.35 ? 0xffd76a : 0x9fd8ff, 1.1 * sz, 11 * sz, 0.5, 0.8, 0, 0.3, 0);
        glow(ex, ey, ez, 0xff7a4a, 0.9 * sz, 8.5 * sz, 0.42, 0.7, 0, 0.6, 0);
        frags(ex, ey, ez, sz > 1.1 ? 12 : 6, 8 * sz, Math.random() < 0.4 ? 0xffe9a0 : 0xbfe8ff);
        fxLight.position.set(ex - X, Math.max(1.5, ey), ez - Z); D.flashT = Math.max(D.flashT, 0.75 * sz);
        D.shake = Math.max(D.shake, 0.55 * sz); D.kick = Math.max(D.kick, 0.25 * sz);
        if (Math.random() < 0.45) d4Sfx('explosion', rnd(0.25, 0.55));
      }
      D.collapse = smooth((t - 1.1) / 5.0);
      if (Math.random() < dt * (1.2 + 2.2 * D.collapse)) {
        // ceiling / wall crack glows racing along the dimension shell
        const onWall = Math.random() < 0.6;
        glow(X + rnd(-20, 20), onWall ? rnd(2, 26) : rnd(28, 46), Z + rnd(-20, 20), 0xeaffff, 0.5, rnd(5, 11), 0.25, 0.9, rnd(-3, 3), rnd(-1, 1), rnd(-3, 3));
      }
      // big cinematic beats
      if (t >= 2.4 && D.cf < 3) { D.cf = 3; cineCap(3, 'POCKET DIMENSION · STRUCTURAL FAILURE', '#bfe6ff'); d4FlashPlay('radial-gradient(ellipse at 50% 50%,rgba(190,230,255,0.5) 0%,rgba(60,120,255,0.2) 45%,rgba(0,0,0,0) 80%)', 480); D.shake = Math.max(D.shake, 1.4); d4Sfx('explosion', 0.85); fxLight.position.set(rnd(-10, 10), 6, rnd(-10, 10)); D.flashT = 1.5; }
      if (t >= 4.0 && D.cf < 4) { D.cf = 4; cineCap(4, 'THE MONITORVERSE IS FALLING APART', '#ffd6a0'); d4FlashPlay('radial-gradient(ellipse at 50% 50%,rgba(255,200,120,0.45) 0%,rgba(255,90,40,0.18) 45%,rgba(0,0,0,0) 80%)', 480); D.shake = Math.max(D.shake, 1.6); D.kick = Math.max(D.kick, 0.7); spawnDebris(X + rnd(-6, 6), 5, Z + rnd(-6, 6), 10, 18); d4Sfx('explosion', 0.95); }
      if (t >= 5.6 && D.cf < 5) { D.cf = 5; cineCap(5, 'BINARY RAIN · DATA LOSS 78%', '#a9dcff'); D.shake = Math.max(D.shake, 1.8); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; glow(X + Math.cos(a) * 16, rnd(1.5, 12), Z + Math.sin(a) * 16, 0x9fd8ff, 0.7, 6.5, 0.75, 0.8, -Math.cos(a) * 3, 0.8, -Math.sin(a) * 3); } }
      if (t >= 7.0 && D.cf < 6) { D.cf = 6; cineCap(6, 'SIGNAL LOST', '#ffffff'); d4FlashPlay('radial-gradient(ellipse at 50% 50%,#ffffff 0%,#eaf8ff 45%,#5f9fff 100%)', 900); D.shake = Math.max(D.shake, 2.4); D.kick = Math.max(D.kick, 0.9); spawnDebris(X + rnd(-5, 5), 6, Z + rnd(-5, 5), 12, 20); d4Sfx('explosion', 1.1); }
    }
    // camera: wide pull-back orbit with roll as the dimension breaks up
    if (t >= 1.1) {
      const grow = smooth((t - 1.1) / 5.5);
      orbitCam(X, 4.5 - 1.0 * grow, Z - 3, 13 + 9 * grow, 0.55 + (t - 1.1) * 0.24, 5.0 + 3.2 * Math.sin(Math.min(1, (t - 1.1) / 7) * Math.PI), 4.2, 1);
      camera.rotateZ(Math.sin(t * 1.7) * 0.045 * grow);
    }
    // 8.6: final white implosion / total collapse
    if (t >= 8.6 && D.cf < 7) {
      D.cf = 7;
      explosionFx(X, Z - 4, 3.0);
      glow(X, 7, Z - 4, 0xffffff, 6, 34, 1.2, 1, 0, 0, 0);
      glow(X, 5, Z - 4, 0x9fd8ff, 10, 40, 1.6, 0.85, 0, 0, 0);
      glow(X, 3, Z - 4, 0xffd76a, 4, 26, 1.1, 0.9, 0, 0, 0);
      frags(X, 4, Z - 4, 48, 16, 0xffffff);
      d4Sfx('explosion', 1.4);
      d4FlashPlay('radial-gradient(ellipse at 50% 50%,#ffffff 0%,#eaf8ff 50%,#9fd8ff 100%)', 1800);
      D.shake = Math.max(D.shake, 3.2); D.kick = Math.max(D.kick, 1.1);
    }
    if (t >= 9.6 && D.cf < 8) { D.cf = 8; d4FadeTo(1, 0.9, '#ffffff'); }
    if (t >= FINAL_END && D.cf < 9) {
      D.cf = 9;
      // beaten: leave a little blue trophy on the spare-room desk next to the PS4 for the rest of the session
      try { const sg = W.__spareGame; if (sg && sg.awardTrophy) sg.awardTrophy(); } catch (e) { }
      stop(true); cineShow(false);
    }
  }

  /* ================================================================================================
     9. STAGE ENTER / LEAVE
     ================================================================================================ */
  function arenaStart() {
    buildHud(); buildStage(); buildBoss(); buildActors(); buildPools();
    if (!stageG) return false;
    // remember the room spot for stop()
    const sg = W.__spareGame;
    if (!D.saved) {
      if (sg && sg.roomSpot) D.saved = { x: sg.roomSpot.x, y: 0, z: sg.roomSpot.z, yaw: sg.roomSpot.yaw, pitch: sg.roomSpot.pitch };
      else D.saved = { x: player.x, y: 0, z: player.z, yaw: player.yaw, pitch: player.pitch };
    }
    for (let i = 0; i < stageCols.length; i++) if (colliders.indexOf(stageCols[i]) < 0) colliders.push(stageCols[i]);
    stageG.visible = true;
    D.state = 'arena'; D.active = true; API.active = true;
    stageEnv(true);
    if (typeof document !== 'undefined') document.body.classList.add('d4-active');
    D.cutT = 0; D.shake = 0; D.flashT = 0; D.t = 0; D.kiteT = 0; D.respawnT = 0;
    if (D.suck) { D.suck.t = 0; D.suck.prog = -1; D.suck.snd = false; D.suck.fadeStarted = false; }
    // reset player
    if (typeof FIGHT !== 'undefined' && FIGHT) {
      if (FIGHT.dead || FIGHT.downed) { try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { } }
      FIGHT.hp = typeof maxHpVal === 'function' ? maxHpVal() : 300;
      FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.buffer = null; if (FIGHT.atk) FIGHT.atk.on = false;
      if (FIGHT.wpn && FIGHT.wpn !== 'gun' && FIGHT.wpn !== 'holy') { FIGHT.wpn = ''; FIGHT.ammo = 0; try { refreshViewWeapon(); } catch (e) { } }
    }
    MOVE.invuln = 0; MOVE.rollT = 0; MOVE.blocking = false; MOVE.rollCd = 0;
    player.x = SPAWN.x; player.y = 0; player.z = SPAWN.z; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
    player.yaw = 0; player.pitch = 0.16; yVis = 0; seated = false; sitBlend = 0;
    startReveal();
    try { if (typeof applyPose === 'function') applyPose(); } catch (e) { }
    camera.position.set(player.x, player.y + eyeH, player.z); camera.rotation.set(player.pitch, player.yaw, 0);
    showHud(true); hudDirty(); syncHud();
    D4_GRADE.style.opacity = '1'; stagePost(true);
    d4FadeVal = 1; d4FadeTo(0, 1.15, '#dff4ff');
    try { if (typeof mpSendState === 'function') mpSendState(); } catch (e) { }
    return true;
  }

  function stop(keepFade) {
    const wasSuck = D.state === 'suck';
    const wasActive = D.active || wasSuck;
    D.active = false; API.active = false; D.state = 'idle'; D.sub = ''; D.phase = 1; D.dying = false;
    for (let i = 0; i < stageCols.length; i++) { const idx = colliders.indexOf(stageCols[i]); if (idx >= 0) colliders.splice(idx, 1); }
    cleanupStageState();
    if (stageG) stageG.visible = false;
    if (wasActive) {
      stageEnv(false);
      if (typeof document !== 'undefined') document.body.classList.remove('d4-active');
      if (typeof FIGHT !== 'undefined' && FIGHT) {
        if (FIGHT.downed || FIGHT.dead || FIGHT.hp <= 0) { try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { } }
        FIGHT.hp = typeof maxHpVal === 'function' ? maxHpVal() : 300; FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.hitFlash = 0;
        FIGHT.buffer = null; if (FIGHT.atk) FIGHT.atk.on = false;
      }
      clearFightWeapon();
      const s = D.saved; D.saved = null;
      if (s) { player.x = s.x; player.y = s.y || 0; player.z = s.z; player.yaw = s.yaw; player.pitch = s.pitch; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; yVis = 0; }
      else if (wasSuck) { try { const hs = (typeof START !== 'undefined' && START) ? START : { x: -0.58 * WORLD_SCALE, z: 0.46 * WORLD_SCALE, yaw: -0.24, pitch: -0.04 }; player.x = hs.x; player.y = 0; player.z = hs.z; player.yaw = hs.yaw; player.pitch = hs.pitch; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; yVis = 0; } catch (e) { } }
      MOVE.invuln = 0; MOVE.rollT = 0; MOVE.blocking = false;
      D.respawnT = 0; D.sword.spawned = false; D.sword.held = false; D.prt.repair = false; D.prt.hp = PRINTER_HP;
      try { if (typeof applyPose === 'function') applyPose(); } catch (e) { }
      try { if (typeof mpSendState === 'function') mpSendState(); } catch (e) { }
      showHud(false); hudDirty();
      try { W.__d4Audio.stopAll(); } catch (e) { }
      const sg = W.__spareGame;
      if (sg) {
        if (sg.setBusy) sg.setBusy(false);
        if (sg.redrawScreen) sg.redrawScreen(0.42);
        if (sg.screenM) { sg.screenM.color.setRGB(1, 1, 1); sg.screenM.emissiveIntensity = 0.88; }
        if (sg.monL) sg.monL.intensity = 0.55;
        if (sg.onReturn) sg.onReturn();
      }
      // reset screen tint defaults for the next run
      if (screenMat) { screenMat.color.setRGB(1, 1, 1); screenMat.emissive.setHex(0xffffff); screenMat.emissiveIntensity = 0.03; }
      if (scanMat) { scanMat.color.setHex(0xffffff); scanMat.opacity = 0.55; }
      if (staticMat) staticMat.opacity = 0;
      try { D4_GRADE.style.opacity = '0'; } catch (e) { }
      stagePost(false);
      if (bossLight) { bossLight.color.setHex(0x8fd0ff); bossLight.intensity = 0; }
      if (fxLight) fxLight.intensity = 0; if (swordLight) swordLight.intensity = 0;
      if (armG) { armG.visible = true; armG.position.set(0, 22.5, -12); armG.rotation.set(0, 0, 0); }
      if (head1) head1.g.visible = true;
      if (bodyRig) { bodyRig.visible = false; bodyRig.position.set(0, 0, -10); bodyRig.rotation.set(0, 0, 0); }
      if (printerG) { printerG.visible = false; printerG.position.set(PRX, 0, PRZ); printerG.rotation.set(0, PRYAW, 0); }
      if (swordG) swordG.visible = false;
      cineShow(false); cineReset();
      if (punchArmG) punchArmG.visible = false;
      if (punchRefs) { punchRefs.ring.visible = false; punchRefs.inner.visible = false; punchRefs.ringM.opacity = 0; }
      for (let i = 0; i < debrisPool.length; i++) { const d = debrisPool[i]; d.on = false; d.m.visible = false; }
      if (lights) { lights.hemi.intensity = 0.95; lights.key.intensity = 1.05; lights.rim.intensity = 0.95; }
      if (!keepFade) d4FadeReset();
      else setTimeout(() => { try { d4FadeTo(0, 1.25, '#ffffff'); } catch (e) { } }, 280);
      D.done = true;
    }
    return wasActive;
  }

  /* ================================================================================================
     10. TRIGGER CUTSCENE (in the spare room): cracks → vortex → suck → enter MONITORVERSE
     ================================================================================================ */
  function beginSuck(role) {
    if (typeof window !== 'undefined' && window.__antivirusMode && window.__antivirusMode()) return false;
    if (D.state !== 'idle' || D.active) return false;
    const sg = W.__spareGame;
    if (role === 1) { if (sg && sg.setBusy) sg.setBusy(true); bcast({ t: 'd4', a: 'start', i: (typeof MP !== 'undefined' && MP && MP.myId) || '' }); }
    D.state = 'suck'; D.suck.t = 0; D.suck.prog = -1; D.suck.snd = false; D.suck.fadeStarted = false; D.suck.role = role || 1;
    D.suck.mw = (sg && sg.monitorWorld) ? sg.monitorWorld : { x: 6.08 * WORLD_SCALE, y: (0.7575 + 0.17 + 0.185) * WORLD_SCALE, z: 6.73 * WORLD_SCALE };
    try { d4Sfx('crack', 1); } catch (e) { }
    D.shake = 0.4;
    try { if (typeof haptic === 'function') haptic('impact'); } catch (e) { }
    d4Toast('…WHAT IS ON THIS SCREEN?', false);
    return true;
  }
  function suckTick(dt) {
    const S = D.suck; S.t += dt; const t = S.t, mw = S.mw;
    if (t < 1.9) {
      const ex = player.x, ey = player.y + eyeH, ez = player.z;
      const dx = mw.x - ex, dy = mw.y - ey, dz = mw.z - ez;
      const hor = Math.hypot(dx, dz) || 1e-3;
      const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, hor);
      player.vx = 0; player.vz = 0; player.vy = 0;
      const k = smooth((t - 0.55) / 1.15);
      // pull the body toward the screen while the camera swings into a vortex roll
      if (k > 0) {
        player.x += (mw.x - player.x) * Math.min(1, dt * 5.5 * k);
        player.z += (mw.z - 0.56 - player.z) * Math.min(1, dt * 5.5 * k);
        player.y += ((1.18 - 0.28 * k) - player.y) * Math.min(1, dt * 5 * k);
      }
      player.yaw = yaw; player.pitch = clamp(pitch, -1.1, 1.1);
      camera.position.set(player.x, player.y + eyeH, player.z);
      camera.rotation.set(player.pitch + 0.1 * k, player.yaw, 3.4 * k * k + 0.25 * k);
      D.shake = 0.35 + 1.2 * k;
    }
    try {
      const sg = W.__spareGame;
      if (sg && sg.redrawScreen) {
        const p = Math.min(1, Math.max(0, (t - 0.05) / 1.0));
        if (p !== S.prog) { S.prog = p; sg.redrawScreen(p); }
        if (sg.screenM) { sg.screenM.color.setRGB(1, 1, 1); sg.screenM.emissiveIntensity = 0.9 + 2.6 * p + 0.5 * Math.sin(t * 64) * p; }
        if (sg.monL) sg.monL.intensity = 0.55 + 5.2 * p;
      }
    } catch (e) { }
    if (t >= 0.85 && !S.snd) { S.snd = true; d4Sfx('suck', 1.0); D.shake = Math.max(D.shake, 0.7); }
    if (t >= 1.15 && !S.fadeStarted) { S.fadeStarted = true; d4FadeTo(1, 0.62, '#dff4ff'); }
    if (t >= 1.9) { arenaStart(); }
  }

  /* ================================================================================================
     11. PLAYER STRIKE ROUTING (doHit wrap → guests / soldiers / printer / boss / sword-kill)
     ================================================================================================ */
  function playerStrike(def, shot) {
    if (!D.active || !def) return;
    if (typeof FIGHT === 'undefined' || FIGHT.dead || FIGHT.downed) return;
    const key = def.key || 'punch';
    const ranged = !!def.ranged || key === 'gun';
    const hv = !!def.heavy;
    const isHoly = key === 'holy' || (FIGHT.wpn === 'holy');
    /* exact fired ray (fireGun shot) when available; falls back to the live camera inside rayPoint/raySphere */
    const fired = shot || def._shot || null;
    const shotO = (fired && fired.origin) || null, shotD = (fired && fired.dir) || null;
    let gunCrit = false;
    if (ranged) {
      if (fired && fired.target && typeof fired.crit === 'boolean') gunCrit = fired.crit;
      else if (typeof rollCrit === 'function') { try { gunCrit = rollCrit(3, false, hv); } catch (e) { console.warn('[d4] gun crit roll', e); } }
    }
    const gunDmg = (mul, min, max) => Math.round(clamp((+def.dmg || 30) * mul * (hv ? 1.35 : 1) * (gunCrit ? 1.5 : 1), min, max));
    function strikeHitFx(x, y, z, mark, sfxKey, vol) {
      FIGHT.hitMark = (ranged && gunCrit) ? 0.34 : (mark || 0.28);
      camShake = Math.max(camShake, (ranged && gunCrit) ? 0.5 : 0.24);
      if (ranged && gunCrit) {
        if (typeof playCritSfx === 'function') { try { playCritSfx(); } catch (e) { console.warn('[d4] crit sfx', e); } }
        else if (typeof sfx === 'function') sfx('impact', 1.1);
      } else if (typeof sfx === 'function') sfx(sfxKey || 'hit', vol == null ? 0.95 : vol);
      if (ranged) glow(x, y, z, gunCrit ? 0xffe27a : 0xffd27a, 0.4, gunCrit ? 3.2 : 2.2, 0.3, 1, 0, 0.8, 0, 3);
    }

    /* --- guests (phase 1) --- */
    if ((D.sub === 'p1' || D.sub === 'reveal') && minionCount() > 0) {
      let best = -1, bestD = 1e9;
      for (let i = 0; i < D.minions.length; i++) {
        const m = D.minions[i]; if (!m.on) continue;
        if (ranged) {
          if (!rayPoint(m.x, 1.1, m.z, 0.78, 30, shotO, shotD)) continue;
          const dd = Math.hypot(m.x - player.x, m.z - player.z); if (dd < bestD) { bestD = dd; best = i; }
        } else {
          if (meleeArc(m.x, m.z, (def.range || 0.86) + 0.85, 0.2)) { const dd = Math.hypot(m.x - player.x, m.z - player.z); if (dd < bestD) { bestD = dd; best = i; } }
        }
      }
      if (best >= 0) {
        const dmg = ranged ? gunDmg(1.0, 20, 64) : (hv ? 26 : 15);
        const m = D.minions[best];
        strikeHitFx(m.x, 1.1, m.z, 0.26, 'hit', 0.9);
        if (isAuth()) damageGuest(best, dmg); else toHost({ t: 'd4', a: 'hitm', i: best, n: dmg });
      }
    }
    /* --- soldiers (phase 2) --- */
    if (D.sub === 'p2' || D.sub === 'p2cut') {
      let best = -1, bestD = 1e9;
      for (let i = 0; i < D.soldiers.length; i++) {
        const s = D.soldiers[i]; if (!s.on) continue;
        const sx = X + s.x, sz = Z + s.z;
        if (ranged) { if (!rayPoint(sx, 1.1, sz, 0.78, 30, shotO, shotD)) continue; }
        else if (!meleeArc(sx, sz, (def.range || 0.86) + 0.85, 0.2)) continue;
        const dd = Math.hypot(sx - player.x, sz - player.z); if (dd < bestD) { bestD = dd; best = i; }
      }
      if (best >= 0) {
        const dmg = ranged ? gunDmg(1.0, 20, 64) : (isHoly ? 60 : (hv ? 26 : 15));
        const s = D.soldiers[best];
        strikeHitFx(X + s.x, 1.1, Z + s.z, 0.26, 'hit', 0.9);
        damageSoldier(best, dmg, isAuth());
      }
    }
    /* --- printer (repair mode) --- */
    if (D.sub === 'repair') {
      const px = X + PRX, pz = Z + PRZ;
      let hit = false;
      if (ranged) hit = raySphere(px, 4.6, pz, 6.2, 40, shotO, shotD);
      else hit = meleeArc(px, pz, (def.range || 0.86) + 6.0, 0.05);
      if (hit) {
        const dmg = isHoly ? 120 : (ranged ? gunDmg(1.6, 28, 120) : (hv ? 26 : 14));
        strikeHitFx(px, 4.6, pz, 0.28, (hv || ranged) ? 'impact' : 'hit', 0.95);
        glow(px + rnd(-3.0, 3.0), rnd(2.4, 7.0), pz + rnd(-3.0, 3.0), 0xffe27a, 0.34, 1.8, 0.28, 1, 0, 1.2, 0, 3);
        if (isAuth()) applyPrinterDamage(dmg); else { toHost({ t: 'd4', a: 'pdm', n: dmg }); D.prt.hp = Math.max(0, D.prt.hp - dmg); hudDirty(); }
      }
    }
    /* --- boss (phases 1 & 3) --- */
    if (D.sub === 'p1' || D.sub === 'rage' || D.sub === 'sword' || D.sub === 'duel') {
      const S = bossSphere();
      let hit = false;
      if (ranged) hit = raySphere(S.x, S.y, S.z, S.r, 40, shotO, shotD);
      else hit = meleeArc(S.x, S.z, (def.range || 0.86) + S.r + 1.2, -0.25);
      if (hit) {
        if (D.sub === 'duel' && isHoly) { // ONE SWING = DEATH
          FIGHT.hitMark = 0.34; camShake = Math.max(camShake, 1.0);
          if (typeof sfx === 'function') sfx('impact', 1.15);
          glow(S.x, S.y, S.z, 0xfff2c0, 1.5, 12, 0.5, 1, 0, 0.4, 0);
          startFinal(isAuth());
          return;
        }
        let n = 0;
        if (ranged) n = gunDmg(1.6, 28, 120);
        else if (isHoly) n = hv ? 120 : 95;
        else if (key === 'punch') n = hv ? 20 : 12;
        else if (key === 'kick') n = hv ? 26 : 16;
        else n = Math.round(clamp((def.dmg || 20) * 1.6, 28, hv ? 110 : 72));
        n = Math.max(1, Math.min(200, n));
        strikeHitFx(S.x, S.y, S.z, 0.28, hv ? 'impact' : 'hit', 0.95);
        glow(S.x + rnd(-2.5, 2.5), S.y + rnd(-2, 2), S.z + 1.2, 0xffe27a, 0.5, 2.2, 0.3, 1, 0, 1.2, 0, 3);
        if (isAuth()) applyBossDamage(n); else { toHost({ t: 'd4', a: 'hitb', n: n }); }
      }
    }
  }

  /* ================================================================================================
     12. MESSAGE ROUTING (t:'d4')
     ================================================================================================ */
  function handleMsg(d) {
    if (!d || d.t !== 'd4') return false;
    const a = d.a;
    try {
      if (a === 'start') {
        const mine = (typeof MP !== 'undefined' && MP && MP.myId) ? (d.i === MP.myId) : false;
        if (!mine && D.state === 'idle') {
          const sg = W.__spareGame;
          if (sg && sg.powerPS4) { try { sg.powerPS4(true, true); } catch (e) { } }
          beginSuck(2);
        }
        return true;
      }
      if (!D.active && D.state !== 'suck') {
        return true; // late/duplicate messages after the stage ended
      }
      if (a === 'atk') {
        if (D.active && (D.sub === 'p1' || D.sub === 'p2') && !ATK.on) beginAtk(d.k | 0, d, false);
        return true;
      }
      if (a === 'hp') { if (!isAuth()) { D.hp = Math.max(0, Math.min(BOSS_HP_MAX, num(d.hp, D.hp))); hudDirty(); } return true; }
      if (a === 'phase') {
        if (d.p === 2) { if (D.sub === 'p1' || D.sub === 'reveal') { D.hp = Math.min(D.hp, HP_P2); startP2Cut(false); } }
        else if (d.p === 3) { D.hp = Math.min(D.hp, HP_P3); startP3Cut(false); }
        return true;
      }
      if (a === 'dmg' || a === 'hitb') { if (isAuth()) applyBossDamage(num(d.n, 0)); return true; }
      if (a === 'pdm') { if (isAuth()) applyPrinterDamage(num(d.n, 0)); return true; }
      if (a === 'prt') { D.prt.hp = Math.max(0, Math.min(PRINTER_HP, num(d.hp, D.prt.hp))); hudDirty(); return true; }
      if (a === 'mnk') { const m = D.minions[d.i | 0]; if (m && m.on) { m.on = false; m.g.visible = false; glow(m.x, 1.1, m.z, 0x6fcbff, 0.8, 4.2, 0.55, 0.9, 0, 0.8, 0); hudDirty(); } return true; }
      if (a === 'hitm') { if (isAuth()) damageGuest(d.i | 0, Math.round(num(d.n, 15))); return true; }
      if (a === 'mns') {
        if (!isAuth() && d.p) { for (let k = 0; k + 2 < d.p.length; k += 3) { const m = D.minions[d.p[k] | 0]; if (m && m.on) { m.tx = d.p[k + 1] / 10; m.tz = d.p[k + 2] / 10; } } }
        return true;
      }
      if (a === 'rep') { if (D.sub === 'p2' || D.sub === 'p2cut') { D.sub = 'p2'; enterRepair(false); } return true; }
      if (a === 'solsp') {
        if (!isAuth()) { D.prt.alive++; spawnSoldier(d.i | 0, false, num(d.x, 0) / 10, num(d.z, 0) / 10); D.prt.alive = Math.max(0, D.prt.alive - 1); }
        return true;
      }
      if (a === 'sls') { if (!isAuth() && d.p) { for (let k = 0; k + 2 < d.p.length; k += 3) { const s = D.soldiers[d.p[k] | 0]; if (s && s.on) { s.tx = d.p[k + 1] / 10; s.tz = d.p[k + 2] / 10; } } } return true; }
      if (a === 'solk') { if (!isAuth()) { D.prt.killed = Math.max(D.prt.killed, num(d.k, D.prt.killed + 1)); const s = D.soldiers[d.i | 0]; if (s && s.on) { s.on = false; s.g.visible = false; D.prt.alive = Math.max(0, D.prt.alive - 1); glow(X + s.x, 1.1, Z + s.z, 0x9fd8ff, 0.8, 4, 0.55, 0.85, 0, 0.8, 0); } hudDirty(); } return true; }
      if (a === 'hsol') { if (isAuth()) damageSoldier(d.i | 0, Math.round(num(d.n, 15)), true); return true; }
      if (a === 'arm') {
        const P = D.armAtk;
        P.x = num(d.x, P.x * 10) / 10; P.z = num(d.z, P.z * 10) / 10;
        if (d.ph === 1) { P.ph = 1; P.t = 0; P.hit = false; d4Toast('D4N1GX-48: ARM SMASH INBOUND!', false); }
        return true;
      }
      if (a === 'slam') {
        D.slamX = num(d.x, D.slamX) / 10; D.slamZ = num(d.z, D.slamZ) / 10; D.slamPh = d.ph === 1 ? 1 : 2; D.slamT = 0;
        if (d.ph !== 1) {
          // impact frame on peers: visual + test own player
          D.shake = Math.max(D.shake, 1.2); fxLight.position.set(D.slamX - X, 2.5, D.slamZ - Z); D.flashT = Math.max(D.flashT, 0.9);
          glow(D.slamX, 0.8, D.slamZ, 0xcfe8ff, 1.0, 7.5, 0.4, 0.9, 0, 0.3, 0); frags(D.slamX, 0.6, D.slamZ, 14, 7, 0xdfeeff);
          D.cfSlam = true;
          if (Math.hypot(player.x - D.slamX, player.z - D.slamZ) < 3.5 && player.y < 1.5) hurt(DMG.slam, D.slamX, D.slamZ, true);
          setTimeout(() => { if (D.slamPh === 2 && D.slamT === 0) D.slamPh = 0; }, 700);
        }
        return true;
      }
      if (a === 'sw') { if (!D.sword.spawned) { SW_TMP.x = num(d.x, SWX); SW_TMP.z = num(d.z, SWZ); spawnSword(false); } return true; }
      if (a === 'swk') { if (!D.sword.held) { D.sword.spawned = true; D.sword.held = true; if (swordG) swordG.visible = false; if (swordLight) swordLight.intensity = 0; if (D.sub === 'sword' || D.sub === 'rage') D.sub = 'duel'; hudDirty(); } return true; }
      if (a === 'final') { startFinal(false); return true; }
      if (a === 'end') { stop(); d4FadeTo(0, 0.8, '#ffffff'); return true; }
    } catch (e) { try { W.console.error('d4 msg error', e, d); } catch (e2) { } }
    return true;
  }
  const SW_TMP = { x: SWX, z: SWZ };

  /* ================================================================================================
     13. FRAME HOOK
     ================================================================================================ */
  /* the ceiling arm swings the monitor around the arena at head height, weaving and spring-tracking the player;
     the head look-ats the player (turret yaw/pitch), banks into the swing, twitches like a servo and recoils on hits */
  const _armV = new THREE.Vector3();
  function armSyncHead(aim) {
    if (!armG || !head1) return;
    if (aim) { _armV.set(player.x, player.y + 1.2, player.z); head1.g.lookAt(_armV); }
    armG.updateWorldMatrix(true, true);
    head1.g.getWorldPosition(_armV);
    D.hx = _armV.x; D.hy = _armV.y; D.hz = _armV.z;
    if (bossLight) bossLight.position.set(D.hx - X, D.hy, D.hz - Z);
  }
  function armTrack(dt, mode) {
    if (!armG) return;
    const L = 14.4, mz = Z - 12;
    let tx, tz;
    if (mode === 'fight') {
      // orbit high above the arena: the monitor sweeps left/right and in/out at height (~9 m),
      // changing radius + speed so it is always moving and much harder to hit
      D.orbitA += dt * (0.46 + 0.09 * Math.sin(D.t * 0.33));
      D.weaveA += dt * 0.95;
      const px = player.x + player.vx * 0.4, pz = player.z + player.vz * 0.4;
      const rx = 7.6 + 1.4 * Math.sin(D.t * 0.41 + 0.5), rz = 5.2 + 1.6 * Math.cos(D.t * 0.29 + 1.2);
      tx = X + Math.cos(D.orbitA) * rx + (px - X) * 0.07 + Math.sin(D.weaveA * 2.1) * 0.5;
      tz = (Z - 11) + Math.sin(D.orbitA) * rz + (pz - Z) * 0.04;
      armG.position.y = 23.0 + 1.5 * Math.sin(D.t * 0.92) + 0.45 * Math.sin(D.t * 2.1);
    } else {
      tx = X + Math.sin(D.t * 0.45) * 4.6;
      tz = (Z - 9) + Math.sin(D.t * 0.66) * 2.6 + Math.cos(D.t * 0.31) * 1.2;
      armG.position.y = 23.0;
    }
    tx = clamp(tx, X - 16.5, X + 16.5); tz = clamp(tz, Z - 19.0, Z - 3.0);
    const dx = tx - X, dz = tz - mz;
    const tRZ = Math.asin(clamp(dx / L, -0.62, 0.62));
    const cr = Math.cos(tRZ);
    const tRX = Math.asin(clamp(-(dz - 0.62) / (L * cr), -0.62, 0.62));
    const sf = 1 - Math.exp(-dt * (mode === 'fight' ? 5.5 : 1.9));
    D.armRZ += (tRZ - D.armRZ) * sf; D.armRX += (tRX - D.armRX) * sf;
    // servo twitch: short decaying impulses every 0.5–1.4 s
    D.twNext -= dt;
    if (D.twNext <= 0) { D.twNext = rnd(0.5, 1.4); D.twT = rnd(0.18, 0.4); D.twAX = rnd(-0.035, 0.035); D.twAZ = rnd(-0.045, 0.045); }
    let twx = 0, twz = 0;
    if (D.twT > 0) { D.twT -= dt; const q = Math.max(0, D.twT / 0.4); twx = D.twAX * q; twz = D.twAZ * q; }
    armG.rotation.z = D.armRZ + twz + (D.dmgFxT > 0 ? Math.sin(D.t * 55) * 0.03 * D.dmgFxT : 0);
    armG.rotation.x = D.armRX + twx + (D.dmgFxT > 0 ? Math.cos(D.t * 47) * 0.025 * D.dmgFxT : 0);
    armG.rotation.y = Math.sin(D.t * 0.9) * 0.04;
    if (_cableG) { _cableG.rotation.z = clamp(-D.armRZ * 0.16 + Math.sin(D.t * 2.3) * 0.035, -0.22, 0.22); _cableG.rotation.x = clamp(-D.armRX * 0.16 + Math.cos(D.t * 1.9) * 0.035, -0.22, 0.22); _cableG.scale.y = 1 + 0.025 * Math.sin(D.t * 3.1); }
    armSyncHead(true);
    if (head1) {
      head1.g.rotateZ(Math.sin(D.t * 1.6) * 0.07 + clamp(-D.armRZ * 0.55, -0.3, 0.3) + twz * 2.0);          // bank into the swing
      head1.g.rotateX(-0.05 + Math.sin(D.t * 2.2) * 0.045 + twx * 1.6);
      head1.g.rotateY(Math.sin(D.t * 1.1) * 0.05);
    }
  }
  function ambientTick(dt) {
    // scrolling binary rain (walls fast, ceiling faster)
    const rainK = 1 + 3.2 * (D.sub === 'final' ? D.collapse : 0);
    for (let i = 0; i < binMats.length; i++) { const b = binMats[i]; b.tex.offset.y -= dt * b.spd * rainK; b.tex.offset.x = (b.tex.offset.x + dt * 0.03 * rainK) % 1; }
    // screen scanlines roll
    if (scanTex) scanTex.offset.y = (scanTex.offset.y + dt * 0.22) % 1;
    // moving boss arm / monitor head
    if (armG && (D.sub === 'p1' || D.sub === 'p2' || D.sub === 'p2cut' || D.sub === 'repair')) {
      armTrack(dt, D.sub === 'p1' ? 'fight' : 'lazy');
      if (bossLight) bossLight.intensity = 1.4 + 0.25 * Math.sin(D.t * 5.4) + D.dmgFxT * 1.6 + (D.sub === 'repair' ? 0.3 * Math.sin(D.t * 9) : 0);
    }
    // ambient particle field + wind streaks
    ambTick(dt);
    // screen glitch flicker (phases 1/2 subtle; phase 3 stronger) — the photo is always underneath, overlays only
    if (screenMat && (D.sub === 'p1' || D.sub === 'p2' || D.sub === 'repair')) {
      const g = (D.sub === 'p1') ? 0.95 + 0.09 * Math.sin(D.t * 23) + 0.05 * Math.sin(D.t * 71) : 0.95 + 0.05 * Math.sin(D.t * 17);
      screenMat.emissiveIntensity = g + (D.dmgFxT > 0 ? D.dmgFxT * 1.1 : 0);
      if (staticMat) staticMat.opacity = Math.max(0, (staticMat.opacity || 0) - dt * 2.2);
    } else if (screenMat && (D.sub === 'rage' || D.sub === 'sword' || D.sub === 'duel')) {
      if (D.glitchT > 0) { D.glitchT -= dt; if (D.glitchT <= 0) { staticMat.opacity = 0; screenMat.emissiveIntensity = 1.32; } }
      else if (Math.random() < dt * 1.6) { D.glitchT = rnd(0.05, 0.16); if (staticMat) { staticMat.opacity = rnd(0.2, 0.5); staticTex.offset.x = Math.random(); staticTex.offset.y = Math.random(); } }
      if (!(D.glitchT > 0)) screenMat.emissiveIntensity = 1.3 + 0.14 * Math.sin(D.t * 29);
      if (scanTex) scanTex.offset.y = (scanTex.offset.y + dt * 0.32) % 1;
    }
    if (D.flashT > 0) { D.flashT = Math.max(0, D.flashT - dt * 3.4); }
    if (fxLight) fxLight.intensity = D.flashT > 0 ? D.flashT * D.flashT * 6 : (D.sub === 'repair' ? 0.5 + 0.4 * Math.sin(D.t * 9) : 0);
    if (D.dmgFxT > 0) D.dmgFxT = Math.max(0, D.dmgFxT - dt * 5);
    // low continuous pocket-dimension rumble
    D.rumbleT += dt;
    if (D.sub !== 'reveal' && D.sub !== 'final') {
      if (Math.sin(D.rumbleT * 1.3) > 0.72) D.shake = Math.max(D.shake, 0.14 + 0.06 * Math.sin(D.rumbleT * 9.1));
    }
    fxTick(dt);
  }

  frameHooks.push(function d4Frame(dt) {
    // spare-room PS4 LED / monitor flicker hook (owned by part_02c, ticked here because frameHooks only exists from part_03 on)
    try { const sg = W.__spareGame; if (sg && sg.frameTick) sg.frameTick(dt > 0 && dt < 0.1 ? dt : 0.016); } catch (e) { }
    if (D.state === 'suck') { if (!(dt > 0)) dt = 0.016; if (dt > 0.05) dt = 0.05; suckTick(dt); applyShake(dt); return; }
    if (!D.active) return;
    if (!(dt > 0)) dt = 0; else if (dt > 0.05) dt = 0.05;
    D.t += dt;
    const auth = isAuth();
    // dying in the verse ejects the player back to the spare room (downLocal → stop); no in-verse respawn
    // weapon upkeep: the revolver has unlimited bullets (reloads itself every 6 shots) during the fight
    if (typeof FIGHT !== 'undefined' && FIGHT && !FIGHT.dead && !FIGHT.downed) {
      if ((D.sub === 'p1' || D.sub === 'p2') && FIGHT.wpn === '' && D.t > 0.5) giveGun();
    }
    // phase-2 giant arm punch timeline + full-screen edge knock
    armPunchTick(dt);
    if (D.knock) {
      const K = D.knock; K.t += dt;
      const k = Math.min(1, K.t / K.dur), ks = k * k * (3 - 2 * k);
      player.x = K.sx + (K.ex - K.sx) * ks; player.z = K.sz + (K.ez - K.sz) * ks; player.vx = 0; player.vz = 0;
      if (k >= 1 || D.respawnT > 0) D.knock = null;
    }
    ambientTick(dt);
    // dialogue pacing: freeze cutscene clocks while a caption is up until click/tap
    let ddt = dt;
    try {
      if ((D.sub === 'reveal' || D.sub === 'p2cut' || D.sub === 'p3cut' || D.sub === 'final') && window.__dlg) {
        const el = document.getElementById('d4-cap');
        const tx = el ? el.textContent : '';
        if (tx && tx.trim()) {
          if (window.__dlg.hold('d4-' + D.sub + '-' + (D.cf || 0), window.__dlgMin(tx))) ddt = 0;
        } else window.__dlg.reset();
      }
    } catch (e) { }
    switch (D.sub) {
      case 'reveal': revealTick(ddt); break;
      case 'p1': p1Tick(dt, auth); break;
      case 'p2cut': p2CutTick(ddt); break;
      case 'p2': p2Tick(dt, auth); break;
      case 'repair': repairTick(dt, auth); break;
      case 'p3cut': p3CutTick(ddt); break;
      case 'rage': case 'sword': case 'duel': rageTick(dt, auth); break;
      case 'final': finalTick(ddt, auth); break;
    }
    if (auth && D.active && (D.sub === 'rage' || D.sub === 'sword' || D.sub === 'duel')) {
      netT -= dt;
      if (netT <= 0) { netT = 0.12; bcast({ t: 'd4', a: 'pos', x: Math.round(D.bx * 10), z: Math.round(D.bz * 10), hp: Math.round(D.hp) }); }
    }
    applyShake(dt);
    syncHud();
  });
  function applyShake(dt) {
    if (D.kick > 0.004) {
      const kq = D.kick;
      camera.rotateZ((Math.random() - 0.5) * 0.06 * kq);
      camera.rotateX((Math.random() - 0.5) * 0.03 * kq);
      D.kick *= Math.exp(-dt * 6.5);
    } else D.kick = 0;
    if (D.shake > 0.004) {
      const a = D.shake;
      camera.position.x += (Math.random() - 0.5) * 0.12 * a;
      camera.position.y += (Math.random() - 0.5) * 0.09 * a;
      camera.position.z += (Math.random() - 0.5) * 0.08 * a;
      camera.rotateZ((Math.random() - 0.5) * 0.08 * a);
      D.shake *= Math.exp(-dt * 3.0);
    } else D.shake = 0;
  }

  /* ================================================================================================
     14. WRAPPERS (inWorld / doHit / handleExtraMsg)
     ================================================================================================ */
  if (typeof inWorld === 'function') {
    const _origInWorld = inWorld;
    inWorld = function (x, z, m) {
      if (D.active) {
        const lx = x - X, lz = z - Z;
        if (lx > -ARENA + m && lx < ARENA - m && lz > -ARENA + m && lz < ARENA - m) return true;
      }
      return _origInWorld(x, z, m);
    };
  }
  const _d4OrigDoHit = (typeof doHit === 'function') ? doHit : null;
  if (_d4OrigDoHit) {
    doHit = function (def) {
      let r;
      try { r = _d4OrigDoHit(def); } catch (e) { console.warn('[d4] doHit', e); }
      if (D.state === 'arena' && D.active) {
        try { playerStrike(def, (typeof FIGHT !== 'undefined' && FIGHT) ? FIGHT._lastShot : null); }
        catch (e) { console.warn('[d4] playerStrike', e); }
      }
      return r;
    };
  }
  const _d4OrigExtra = handleExtraMsg;
  handleExtraMsg = function (d) {
    if (d && d.t === 'd4') { return handleMsg(d); }
    return _d4OrigExtra(d);
  };

  /* ================================================================================================
     15. PREWARM — build stage, boss, actors & FX pools hidden, render one warm frame, restore
     ================================================================================================ */
  if (W && typeof camera !== 'undefined' && typeof scene !== 'undefined') {
    const PW = { snapped: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 0 };
    (W.__prewarm = W.__prewarm || []).push({
      lazy: true, lazyPrio: 10,
      run: async function () {
        try { buildHud(); } catch (e) { }
        try { buildStage(); } catch (e) { }
        try { await loadFace(); } catch (e) { }
        if (typeof W.__bootPause === 'function') await W.__bootPause();
        try { buildBoss(); } catch (e) { }
        if (typeof W.__bootPause === 'function') await W.__bootPause();
        try { buildActors(); } catch (e) { }
        try { buildPools(); } catch (e) { }
      },
      show: function () {
        if (!stageG || D.active || PW.snapped) return;
        PW.snapped = true;
        PW.pos.copy(camera.position); PW.quat.copy(camera.quaternion); PW.fov = camera.fov;
        stageEnv(true);
        stageG.visible = true;
        // present everything the fight will use (hidden pools on, screen powered, arm lowered, printer up)
        if (armG) { armG.visible = true; armG.position.set(0, 22.5, -12); armG.rotation.set(0, 0, 0); }
        if (loadFaceDone()) { if (screenMat) { screenMat.color.setRGB(1, 1, 1); screenMat.emissiveIntensity = 1.1; } }
        if (staticMat) staticMat.opacity = 0.3; if (head1) head1.stat.visible = true;
        if (head2) head2.stat.visible = true;
        if (printerG) { printerG.visible = true; printerG.position.set(PRX, 0, PRZ); printerG.rotation.set(0, PRYAW, 0); }
        if (printerRefs) { printerRefs.nozzleM.color.setHex(0xa8f0ff); printerRefs.statusM[0].color.setHex(0x35ff7a); printerRefs.statusM[1].color.setHex(0xffb340); printerRefs.statusM[2].color.setHex(0xff3020); printerRefs.beaconM.color.setHex(0xff2a1a); printerRefs.lbl.material.opacity = 1; printerRefs.piece.visible = true; printerRefs.hatch.rotation.y = -0.9; }
        if (swordG) swordG.visible = true;
        for (let i = 0; i < D.minions.length; i++) { const m = D.minions[i]; m.g.visible = true; m.g.position.set((i - (GUEST_N - 1) / 2) * 1.6, 0, 8); m.g.scale.setScalar(1); }
        for (let i = 0; i < D.soldiers.length; i++) { const s = D.soldiers[i]; s.g.visible = true; s.g.position.set(-6 + (i % 6) * 2.2, 0, -2 + Math.floor(i / 6) * 1.8); s.g.scale.setScalar(1); }
        for (let i = 0; i < CTRL_N; i++) { ctrlPool[i].visible = true; ctrlPool[i].position.set(-7.5 + (i % 8) * 2.0, 1.4, 3 + Math.floor(i / 8) * 2.2); ctrlMarkPool[i].visible = true; ctrlMarkPool[i].position.set(-7.5 + (i % 8) * 2.0, 0, 3 + Math.floor(i / 8) * 2.2); }
        if (swatterG) { swatterG.visible = true; swatterG.position.set(0, 3, 0); }
        if (hazardG) { hazardG.visible = true; hazardMat.opacity = 0.3; }
        if (turrets[0]) { turrets[0].g.visible = true; turrets[0].g.position.set(-6, 0, -18.6); turrets[0].g.scale.setScalar(1); }
        if (beams[0]) { beams[0].core.visible = true; beams[0].core.material.opacity = 0.5; beams[0].core.position.set(-9, 1.3, 0); beams[0].core.scale.set(1, 2.6, 40.2); }
        // pools: warm one glow sprite + fragments
        for (let i = 0; i < 6; i++) glow(X - 4 + i * 1.6, 2.0, Z + 6, 0x9fd8ff, 0.5, 1.5, 0.5, 0.6, 0, 0, 0);
        frags(X, 2, Z + 6, 12, 2, 0xfff0c0);
        for (let i = 0; i < FXS.length; i++) { if (FXS[i].on) { FXS[i].sp.position.set(X - 6 + i * 0.5, 2.5, Z + 7); } }
        // camera: wide shot of the whole arena from the player spawn side
        camera.position.set(X, 4.2, Z + 17);
        camera.lookAt(X, 6.0, Z - 9);
        camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
      },
      hide: function () {
        if (!PW.snapped) return;
        PW.snapped = false;
        stageG.visible = false;
        for (let i = 0; i < FXS.length; i++) { FXS[i].on = false; FXS[i].sp.visible = false; FXS[i].mat.opacity = 0; }
        if (PTS.pts) { PTS.pts.visible = false; for (let i = 0; i < PTS.n; i++) PTS.life[i] = 0; }
        if (D.minions.length) { for (let i = 0; i < D.minions.length; i++) { D.minions[i].g.visible = false; } }
        for (let i = 0; i < D.soldiers.length; i++) D.soldiers[i].g.visible = false;
        for (let i = 0; i < CTRL_N; i++) { if (ctrlPool[i]) { ctrlPool[i].visible = false; ctrlPool[i].position.y = -3; } if (ctrlMarkPool[i]) ctrlMarkPool[i].visible = false; }
        if (swatterG) { swatterG.visible = false; swatterG.position.set(0, 26, 0); }
        if (hazardG) { hazardG.visible = false; hazardMat.opacity = 0; }
        if (turrets[0]) turrets[0].g.visible = false;
        if (beams[0]) { beams[0].core.visible = false; beams[0].core.material.opacity = 0; }
        if (printerG) { printerG.visible = false; printerG.position.set(PRX, 0, PRZ); printerG.rotation.set(0, PRYAW, 0); }
        if (printerRefs) { printerRefs.piece.visible = false; printerRefs.hatch.rotation.y = 0; printerRefs.nozzleM.color.setHex(0x0a0a0a); printerRefs.statusM[0].color.setHex(0x0a1a10); printerRefs.statusM[1].color.setHex(0x1a1206); printerRefs.statusM[2].color.setHex(0x1a0606); printerRefs.beaconM.color.setHex(0x2a0606); printerRefs.lbl.material.opacity = 0.25; }
        if (swordG) swordG.visible = false;
        if (staticMat) staticMat.opacity = 0;
        screenPower(0);
        stageEnv(false);
        camera.position.copy(PW.pos); camera.quaternion.copy(PW.quat); camera.fov = PW.fov;
        camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
      }
    });
  }
  function loadFaceDone() { return !!faceTex; }

  /* ================================================================================================
     16. PUBLIC API + DEBUG
     ================================================================================================ */
  function state() {
    const mAlive = minionCount();
    let sAlive = 0; for (let i = 0; i < D.soldiers.length; i++) if (D.soldiers[i].on) sAlive++;
    return {
      active: D.active, state: D.state, sub: D.sub, phase: D.phase, hp: Math.round(D.hp), hpMax: BOSS_HP_MAX, name: BOSS_NAME,
      authority: isAuth(), t: +D.t.toFixed(2), cutT: +D.cutT.toFixed(2),
      minions: mAlive, guestsLeft: mAlive, summonsLeft: mAlive, sahurs: (function () { let n = 0; for (let i = 0; i < D.minions.length; i++) if (D.minions[i].on && D.minions[i].kind === 'sahur') n++; return n; })(),
      head: { x: +D.hx.toFixed(2), y: +D.hy.toFixed(2), z: +D.hz.toFixed(2), armRX: +D.armRX.toFixed(3), armRZ: +D.armRZ.toFixed(3) },
      shake: +D.shake.toFixed(2), kick: +D.kick.toFixed(2), grade: D4_GRADE ? D4_GRADE.style.opacity : '',
      atk: { on: ATK.on, k: ATK.k, t: +ATK.t.toFixed(2), tele: +ATK.tele.toFixed(2), lanes: (function () { const o = []; for (let i = 0; i < LASER_N; i++) o.push([ATK.laneAx[i], ATK.laneOff[i], ATK.laneAng[i] || 0]); return o; })(), track: { x: +ATK.tx.toFixed(2), z: +ATK.tz.toFixed(2) } },
      atkCd: +D.atkCd.toFixed(2), lastAtk: D.lastAtk,
      printer: { visible: !!(printerG && printerG.visible), powered: D.prt.powered, repair: D.prt.repair, hp: Math.round(D.prt.hp), hpMax: PRINTER_HP, killed: D.prt.killed, alive: sAlive, need: P2_TIME, p2T: +D.prt.p2T.toFixed(1), p2Need: P2_TIME, pos: { x: X + PRX, z: Z + PRZ } },
      soldiers: sAlive, soldiersKilled: D.prt.killed, soldiersNeed: P2_TIME,
      boss: { x: +D.bx.toFixed(2), z: +D.bz.toFixed(2), yaw: +D.byaw.toFixed(2), slamPh: D.slamPh, slamCd: +D.slamCd.toFixed(2), slamX: +D.slamX.toFixed(1), slamZ: +D.slamZ.toFixed(1) },
      kiteT: +D.kiteT.toFixed(2), kiteNeed: KITE_TIME, floorHp: HP_FLOOR,
      sword: { spawned: D.sword.spawned, held: D.sword.held, x: X + SWX, z: Z + SWZ },
      player: { x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2), hp: (typeof FIGHT !== 'undefined' && FIGHT) ? Math.round(FIGHT.hp) : 0, wpn: (typeof FIGHT !== 'undefined' && FIGHT) ? FIGHT.wpn : '', ammo: (typeof FIGHT !== 'undefined' && FIGHT) ? FIGHT.ammo : 0, downed: !!(FIGHT && FIGHT.downed), respawnT: +D.respawnT.toFixed(2) },
      saved: D.saved, stageVisible: !!(stageG && stageG.visible), worldVisible: (typeof worldRoot !== 'undefined' && worldRoot) ? worldRoot.visible : null,
      audio: d4AudioState(), faceTex: !!faceTex, faceFallback: faceFallback, built: built && actorsBuilt && fxBuilt,
      screen: { col: screenMat ? +screenMat.color.r.toFixed(2) : -1, int: screenMat ? +screenMat.emissiveIntensity.toFixed(2) : -1, staticOp: staticMat ? +(staticMat.opacity || 0).toFixed(2) : -1, scanOp: scanMat ? +(scanMat.opacity || 0).toFixed(2) : -1 },
      floor: 'none', parts: AMB.b0 ? AMB.b0.n + AMB.b1.n + AMB.sp.n : 0
    };
  }
  const API = {
    active: false,
    cutActive: function () { return D.state === 'suck' || (D.active && (D.sub === 'reveal' || D.sub === 'p2cut' || D.sub === 'p3cut' || D.sub === 'final')); },
    start: function () {
      if (D.state !== 'idle' && D.state !== 'suck') return false;
      D.saved = null;
      const sg = W.__spareGame; if (sg && sg.setBusy) sg.setBusy(true);
      if (D.state === 'suck') { D.state = 'idle'; }
      D.suck.t = 0; D.state = 'arena';
      d4FadeTo(1, 0.05, '#dff4ff');
      return arenaStart();
    },
    stop: function () { return stop(); },
    beginSuck: function (role) { return beginSuck(role == null ? 1 : role); },
    cameraBounds: function () {
      if (!D.active) return null;
      return { x1: X - 19.2, x2: X + 19.2, z1: Z - 19.2, z2: Z + 19.2, y1: 0.22, y2: 21 };
    },
    state: state,
    handleMsg: handleMsg
  };
  W.__d4Stage = API;
  W.__d4Fight = {
    state: state,
    start: API.start,
    setHp: function (v) { D.hp = clamp(Math.round(+v || 0), 0, BOSS_HP_MAX); hudDirty(); return D.hp; },
    dmg: function (n) { if (D.sub === 'p1') applyBossDamage(n); else if (D.sub === 'repair') applyPrinterDamage(n); else if (D.sub === 'rage' || D.sub === 'sword' || D.sub === 'duel') { D.hp = Math.max(HP_FLOOR, D.hp - Math.abs(n)); if (D.hp <= HP_FLOOR && !D.sword.spawned) spawnSword(isAuth()); } return D.hp; },
    hurt: function (n) { hurt(n || 30, player.x, player.z, false); return FIGHT.hp; },
    atk: function (k) { if (D.active && D.sub === 'p1') pickAtk(k || 1); return true; },
    skip: function (to) {
      if (!D.active) return false;
      if (to === 'p1') { D.sub = 'p1'; D.atkCd = 2.0; if (!D.minions[0].on) { giveGun(); spawnGuests(isAuth()); } screenPower(1); if (staticMat) staticMat.opacity = 0; if (armG) { armG.position.y = 22.5; armG.rotation.set(0, 0, 0); } D.armRX = 0; D.armRZ = 0; d4Music('music'); D.cutT = 0; D.cf = 0; }
      else if (to === 'p2') { D.sub = 'p1'; startP2Cut(isAuth()); }
      else if (to === 'repair') { if (D.sub === 'p1') { D.sub = 'p1'; startP2Cut(isAuth()); } D.sub = 'p2'; D.cutT = 9; p2CutTick(0); enterRepair(isAuth()); }
      else if (to === 'p3') { if (D.sub === 'p1') { D.sub = 'p1'; startP2Cut(isAuth()); } D.sub = 'p2'; startP3Cut(isAuth()); }
      else if (to === 'rage') { if (D.sub === 'p1') { D.sub = 'p1'; startP2Cut(isAuth()); } D.sub = 'p2'; startP3Cut(isAuth()); D.cutT = 9; p3CutTick(0); }
      else if (to === 'sword') { API.__skip('rage'); D.hp = HP_FLOOR; spawnSword(isAuth()); }
      return D.sub;
    },
    __skip: null,
    sword: function () { D.hp = HP_FLOOR; spawnSword(isAuth()); return true; },
    pick: function () { pickSword(isAuth()); return true; },
    kill: function () { startFinal(isAuth()); return true; },
    guestKill: function () { for (let i = 0; i < D.minions.length; i++) if (D.minions[i].on) { killGuest(i, true); break; } return minionCount(); },
    guestKillAll: function () { for (let i = 0; i < D.minions.length; i++) if (D.minions[i].on) killGuest(i, true); return minionCount(); },
    solSpawn: function (n) { let c = 0; for (let k = 0; k < (n || 1); k++) { for (let i = 0; i < D.soldiers.length; i++) if (!D.soldiers[i].on) { spawnSoldier(i, isAuth()); c++; break; } } return c; },
    solKill: function (n) { for (let k = 0; k < (n || 1); k++) { for (let i = 0; i < D.soldiers.length; i++) if (D.soldiers[i].on) { killSoldier(i, isAuth(), true); break; } } return D.prt.killed; },
    arm: function () { if (!D.active) return false; const tx = clamp(player.x, X - 16, X + 16), tz = clamp(player.z, Z - 16, Z + 16); D.armAtk.ph = 1; D.armAtk.t = 0; D.armAtk.x = tx; D.armAtk.z = tz; D.armAtk.hit = false; D.armAtk.cd = rnd(5, 7); return true; },
    face: function () { return 'd4n1gx_face'; }
  };
  // internal helper used by skip()
  W.__d4Fight.__skip = function (to) { return W.__d4Fight.skip(to); };

  // handle peer 'pos' (rage boss position sync) inside handleMsg via a tiny extension
  const _d4HandleMsgBase = handleMsg;
  function handleMsg2(d) {
    if (d && d.t === 'd4' && d.a === 'pos') { if (!isAuth()) { D.tx = num(d.x, D.bx * 10) / 10; D.tz = num(d.z, D.bz * 10) / 10; } return true; }
    return _d4HandleMsgBase(d);
  }
  handleExtraMsg = function (d) {
    if (d && d.t === 'd4') { return handleMsg2(d); }
    return _d4OrigExtra(d);
  };
  API.handleMsg = handleMsg2;
})();
