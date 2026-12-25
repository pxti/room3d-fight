/* ================= BOSS STAGE: THE PROPHET (tv-combo easter egg, part 18) =================
   A far-away volcanic graveyard plateau (origin 260, 0, 0) with its own lighting, colliders, HUD and a
   ~7 m procedural ostrich-bodied boss ("THE PROPHET") that attacks with telegraphed explosions, a
   phase-2 sky-beam + expanding ground ring wave (up to 3 uses) and a golden HOLY BLADE pickup.
   Multiplayer: the host/solo client runs the AI + HP and relays small `{t:'boss', a:...}` packets; every
   client replays VFX and tests blast/wave damage on its own local player. part_19 owns the trigger
   cutscene, audio and end flow, and routes every `t:'boss'` packet into window.__bossStage.handleMsg(d).

   Sky-beam special packets: { t:'boss', a:'atk', k:'wave', x, z (ring centre), dmg, r (max radius), dur
   (expansion seconds), bx, bz (boss pos) } — every client replays the same roar → leap → beak beam →
   ground ring wave timeline locally and tests its OWN player jump at the wavefront crossing.

   PHASE 2 (ENRAGED) — everything below is replayed locally by every client, authority decides:
     · cadence ≈ half the old phase 2: stomp cd 1.35 → 0.68, boom cd 2.1 → 1.05, barrage gap 0.56 → 0.28 s,
       boom fuse 1.55–1.7 → 1.28–1.42 s (still dodgeable), stomp fuse 1.05 → 0.8 s;
     · TRIPLE EXPLOSION: every phase-2 boom cast telegraphs the main blast on the player and 3 SUB-blasts at
       random angles 3–4 m around them (clamped to the arena, sub fuses main ±0.18 s clamped 1.16–1.55 s). Each
       sub is its own telegraph slot (pool of 20) with its own mushroom cloud, dust, shake and damage; all are
       mirrored with the normal `tele` / `atk` packets (x/z/r/dur + extra `sub`, `nv` fields) so every client
       tests its own local player and detonates them at the same visual scale;
     · blasts read as nukes: VISUAL scale NUKE_VIS 1.55 (main) / 1.4 (sub) on the mushroom stem/cap/flash/shock
       ring + particles; the damage radius stays BOMB_R2 2.25 m so it remains dodgeable;
     · earthquake: camShake kick up to 3.4 + a rolling quadratic-decay rumble tail (0.86 s nukes / 0.68 s big /
       0.5 s small) accumulated additively into camShake (hard cap SHAKE_CAP 4.0);
     · dust: pooled sprites (80) — ground clouds rolling out from the blast, debris falling from the air, and a
       1.15–1.5 s low haze near the crater;
     · the HOLY BLADE (100 / 128 dmg) staggers on every landed hit (stagT 0.7 s recoil, attack delay, cast
       wind-up cancelled), breaks a running sky-beam special (once per cast, latched by SPEC.broke, broadcast as
       {t:'boss', a:'break'} and replayed by peers) and reaches the boss while airborne up to HOLY_AIR_MAX 14.5 m
       (the old 2 m limit still applies to every other weapon).
     · CLOSE-RANGE KICK PUNISH (both phases): hugging the target inside KICK_RANGE 2.5 m for KICK_BUILD 2.0 s
       continuously (timer collapses when they back off, paused while blade-staggered) makes the Prophet
       plant his feet and wind up a heavy KICK for KICK_TELE 0.62 s ('kick' pose + kickTele sfx), then
       strike. Anyone still inside KICK_HIT_R 2.4 m in front of him takes 30% of max HP (breaks guard, not
       halved), is launched by a short kinematic flight to the far side of the arena and briefly stunned on
       landing; running out of range/arc or roll i-frames make it whiff. Mirrored as
       { t:'boss', a:'kick', ph:'tele'|'hit', x, z, yaw, r, dmg } — every client replays the pose + sound
       and runs the hit test on its OWN player. Cooldown 4.5–6 s.
     · BEAK SPIKES (ground eruption): pooled curved ostrich-beak spikes erupt from telegraph rings in a
       formation — phase 1 a 6-point fan/row biased to the cast position (occasional replacement for a
       boom), phase 2 a 7-spike crown ring around the player with a safe gap, alternating with the sky
       beam as a shared special (both spend specialLeft). Telegraph 0.95 s (shrinking rings), staggered
       eruption by order/distance, 16-22 dmg (P1) / 20-26 (P2), one hit per spike, jump-dodge above
       BEAK_JUMP_Y, roll i-frames respected. Mirrored as {t:'boss', a:'beak', spikes:[{x,z,t}], dmg, dur}
       — every client replays the visuals and tests its OWN player at each eruption (no double damage).
     · WORLD THEATRE (phase 2, continuous until death/stop): blood-red sky/lighting lerped over 1.2 s (red
       sky glow dome, enlarged crimson blood moon + halo, fog #3a0a08, red hemi/ambient/key/rim, flaring
       braziers), earthquakes every 4–7 s (addQuake + camShake + `quake` rumble + rising dust puffs) and
       huge distant horizon mushroom-cloud bursts every 5–9 s (~170–260 m out, pooled sprites + one
       directional sky-flash light + delayed `distant` boom), plus three transition flashes.
     · `blade` audio slot cue when the golden blade spawns (part_19 synth: golden chime arpeggio + shimmer).

   Public API (window.__bossStage):
     { active, HPMax, start(opts), stop(), handleMsg(d), state(), cameraBounds() }

   Hooks wrapped (kept intact otherwise):
     inWorld      -> lets the arena rect act as walkable world while the stage is active (hits() depends on it)
     doHit        -> observes local melee/gun strikes at hitT and forwards them to the boss
     teleportPlayer -> a room round/login teleport out of the arena ends the encounter (defeat) instead of trapping
     resetPlayer  -> R during the boss ends the encounter (defeat) and performs the normal main-room reset (no respawn)

   This file runs inside the shared async game closure (strict mode), so outer helpers (scene, camera,
   player, colliders, frameHooks, MP, FIGHT, BOT, mpRelay, doHit, ...) are used directly. */
(function () {
  const W = typeof window !== 'undefined' ? window : globalThis;

  /* ---------- layout constants ---------- */
  const STAGE_X = 260, STAGE_Z = 0;
  const ARENA = 19.6;          // walkable half-size (inWorld)
  const WALL_IN = 19.3;        // inner face of the collider ring
  const WALL_OUT = 21.6;
  const ARENA_CLAMP = 17.4;    // teleport/telegraph clamp so blasts stay inside
  const TARGET_MIN = 4.2, TARGET_MAX = 8.6;
  const BOSS_HP_MAX = 1200;
  const PHASE2_AT = 0.5;
  const BODY_R = 1.7;          // boss body hit radius for melee reach
  const BOSS_NAME = 'THE PROPHET';
  /* escape windows: long fuse + compact radius so a running/sprinting player can clear the ring */
  const BOMB_R1 = 2.3, BOMB_R2 = 2.25;      // telegraphed explosion radius (phase 1 / phase 2)
  const BOMB_DUR1_MIN = 1.9, BOMB_DUR1_MAX = 2.1;
  /* phase 2 is enraged: fuses drop from 1.55–1.7 s to 1.28–1.42 s (still jumpable/dodgeable, not instant) */
  const BOMB_DUR2_MIN = 1.28, BOMB_DUR2_MAX = 1.42;
  /* phase-2 TRIPLE EXPLOSION: the main telegraph sits on the player; 3 subs land 3–4 m around them */
  const SUB_COUNT = 3, SUB_DIST_MIN = 3.0, SUB_DIST_MAX = 4.0, SUB_DUR_VAR = 0.18;
  const BOMB_DUR2_SUB_MIN = 1.16, BOMB_DUR2_SUB_MAX = 1.55;
  /* phase-2 blasts read as nukes: VISUAL scale only (mushroom/ring/shake/dust), damage radius stays BOMB_R2 */
  const NUKE_VIS = 1.55, NUKE_VIS_SUB = 1.4;
  /* phase-2 cadence — roughly half the old phase-2 timers (was stomp cd 1.35 / boom cd 2.1 / combo gap 0.56) */
  const P2_STOMP_CD = 0.68, P2_STOMP_LOCK = 0.28, P2_STOMP_DUR = 0.8;
  const P2_BOOM_CD = 1.05, P2_BOOM_LOCK = 0.45, P2_COMBO_GAP = 0.28, P2_COMBO_LOCK = 0.26;
  const P2_COMBO2_CHANCE = 0.45;
  const STOMP_R = 2.7, STOMP_DUR = 1.05;
  /* golden HOLY BLADE pickup (spawned at the phase-2 transition) */
  const HOLY_X = STAGE_X, HOLY_Z = STAGE_Z - 5.0;
  const HOLY_DMG = 100, HOLY_DMG_HEAVY = 128;
  /* holy-blade dominance: every landed hit staggers + breaks a running special, and it reaches a higher boss.
     HOLY_AIR_MAX covers the whole sky-beam leap (apex 14 m) so the blade can always cut a running cast short;
     every other weapon stays capped at the original 2 m airborne limit. */
  const HOLY_STAG_T = 0.7, HOLY_AIR_MAX = 14.5;
  /* earthquake: hard cap on camShake + rolling, decaying rumble tail that is fed additively into camShake */
  const SHAKE_CAP = 4.0, QUAKE_CAP = 3.4, QUAKE_FEED = 8.5;
  /* phase-2 SKY BEAM special timeline (seconds from the wave packet / local start) */
  const SPECIAL_USES = 3;
  const SKY_H = 14;                                   // leap height (m)
  const SKY_ROAR = 1.0;                               // scream telegraph before the leap
  const SKY_LEAP_T0 = 1.0, SKY_HANG_T0 = 2.1;         // 1.1 s up, then 0.6 s hang
  const SKY_BEAM_T0 = 2.7, SKY_BEAM_T1 = 3.2;         // 0.5 s beak beam
  const SKY_WAVE_T0 = 2.85;                           // impact → ring wave starts
  const SKY_FALL_T0 = 3.2, SKY_LAND_T0 = 4.05;        // boss drops back down while the wave rolls out
  const WAVE_R = 27.5;                                // covers arena corners; 0→27.5 m in 2.15 s ≈ 12.8 m/s
  const WAVE_DUR = 2.15;
  const WAVE_BAND = 1.3;                              // band thickness (m)
  const WAVE_HIT_Y = 0.48;                            // feet above floor must be ≥ this when the front arrives
  const SKY_END = SKY_WAVE_T0 + WAVE_DUR + 0.15;
  const NECK_LEN = 0.32;
  const NECK_REST = [0.60, -1.00, -0.50, 0.50, 0.45, 0.15];
  const NECK_CURL = [-0.45, -0.55, -0.25, 0.35, 0.55, 0.60];
  const HIP_Y = 3.0, THIGH_LEN = 1.45, SHIN_LEN = 1.45;
  const FINAL_END = 3.3;
  const FINAL_BOOMS = [
    { t: 0.45, dx: -1.2, dz: 0.6, r: 3.2 }, { t: 1.00, dx: 1.5, dz: -0.8, r: 3.6 },
    { t: 1.55, dx: -0.4, dz: 1.6, r: 4.0 }, { t: 2.10, dx: 1.0, dz: 0.9, r: 4.4 },
    { t: 2.65, dx: 0.0, dz: 0.0, r: 5.6 }
  ];
  /* phase-2 world theatre: red sky lerp time, continuous earthquake cadence, distant horizon nuke cadence */
  const RED_LERP_T = 1.2;
  const TREMOR_MIN = 4.0, TREMOR_MAX = 7.0;
  const DIST_MIN = 5.0, DIST_MAX = 9.0;
  /* close-range KICK punish (both phases): 2 s proximity build-up → telegraphed heavy kick → launch across the arena */
  const KICK_RANGE = 2.5;              // player must stay within this of the boss for KICK_BUILD seconds
  const KICK_BUILD = 2.0;
  const KICK_TELE = 0.62;              // wind-up telegraph (dodge window)
  const KICK_HIT_R = 2.4;              // kick reach measured from the boss
  const KICK_ARC_COS = 0.25;           // must be in the front arc (~±75°) of the boss to be hit
  const KICK_JUMP_DODGE = 1.5;         // feet above this clear the kick
  const KICK_DMG_FRAC = 0.30;          // 30% of max HP (300 → 90)
  const KICK_CD_MIN = 4.5, KICK_CD_MAX = 6.0;
  const KICK_RECOVER = 0.35;
  const KICK_FLY_T = 0.55;             // launch flight duration (s)
  const KICK_FLY_H = 1.6;              // flight arc height (m)
  const KICK_STUN = 0.35;              // landing stun (s) where player velocity is zeroed
  const KICK_LAND_MAX = ARENA - 2.9;   // landing target stays inside the arena rim (16.7 m from centre)
  /* beak-spike eruption attack: 0.95 s telegraph (shrinking rings), staggered rise, hold, retract */
  const BEAK_TELE = 0.95, BEAK_RISE = 0.16, BEAK_HOLD = 0.55, BEAK_RETRACT = 0.42;
  const BEAK_R = 1.05, BEAK_JUMP_Y = 0.55, BEAK_BURY_Y = -2.3;
  const SFX_FB = { roar: 'ko', explosion: 'impact', stomp: 'land', peck: 'swing_heavy', death: 'ko', hit: 'hit', hurt: 'hurt', blade: 'levelup', quake: 'impact', distant: 'explosion', kick: 'hit', kickTele: 'swing_heavy', beak: 'swing_heavy', spike: 'impact' };

  /* ---------- runtime state (single object, no per-frame allocations) ---------- */
  const B = {
    active: false, built: false, hp: BOSS_HP_MAX, phase: 1,
    t: 0, over: false, overT: 0, finStep: 0, endSent: false, endPending: false, victory: false, dead: false,
    anim: 'idle', animT: 0, animDur: 1e9, animLock: 0, animLockT: 0, flinchT: 0, hitFlashT: 0,
    x: STAGE_X, z: STAGE_Z - 12, yaw: Math.PI, netX: STAGE_X, netZ: STAGE_Z - 12, walkPhase: 0,
    atkCd: 2.6, lockMove: 0, comboLeft: 0, comboT: 0,
    specialLeft: 0, specialCd: 0, beakAlt: false, holySpawned: false, holyHeld: false,
    stagT: 0, subCount: 0,
    /* close-range kick state + phase-2 world theatre (redK 0→1 lerp, randomized event timers) */
    closeT: 0, kickCd: 0, kickT: 0, kickYaw: 0,
    redK: 0, redTarget: 0, quakeNext: 4, distNext: 5, distN: 0,
    respawnT: 0, respawnN: 0, defeatT: 0,
    saved: null, savedFar: 0, savedFogD: 0, savedFogC: 0, savedBgC: 0, savedWorldVis: true, envSet: false,
    botSaved: null, hudSig: '', colRefs: []
  };
  const TGT = { has: false, x: STAGE_X, z: 12, d: 0 };
  /* phase-2 sky beam + ground ring wave event (replayed identically on every client).
     broke = the golden blade already cancelled this cast (one interrupt per cast). */
  const SPEC = {
    on: false, t: 0, x: STAGE_X, z: STAGE_Z, dmg: 0, r: WAVE_R, dur: WAVE_DUR,
    tested: false, impacted: false, landed: false, jumpY: 0, aimAng: 0, broke: false
  };
  /* beak-spike cast (one at a time; pool entries in BEAKS, hitAt = last fair-hit boss-time) */
  const BEAK_CAST = { active: false, t: 0, dur: BEAK_TELE, dmg: 0, auth: false, shook: false, sfx2: false, hitAt: -9, n: 0 };
  /* earthquake rumble tail: remaining time, its total duration and the (capped, additive) amplitude */
  const QUAKE = { t: 0, dur: 0.8, amp: 0 };
  /* kick launch flight (client-side replay of the knockback): from (x0,z0) over dur to (tx,tz) with an arc */
  const KFLY = { on: false, t: 0, dur: KICK_FLY_T, x0: 0, z0: 0, tx: 0, tz: 0, stun: 0 };
  /* pooled distant horizon mushroom-cloud explosions (phase-2 world theatre) */
  const DISTANT = [];
  let distLight = null, distLightT = 0;

  let stageG = null, bossRig = null, explLight = null, explLightT = 0, hudEls = null, hudStyle = null;
  let glowTex = null, teleTex = null, fireTex = null, smokeTex = null, beamTexV = null, ringBandTex = null;
  const SLOTS = [];    // telegraph decals (authority & visual-only)
  const BOOMS = [];    // pooled explosion sparks/rings
  const CLOUDS = [];   // pooled mushroom-cloud explosions (fire + smoke + flash + shock ring)
  const DUST = [];     // pooled dust: rolling ground clouds, falling debris, lingering low haze
  let dustIdx = 0;
  const GOLDS = [];    // pooled golden holy-blade hit bursts
  const FLOATS = [];   // pooled floating damage numbers
  let floatIdx = 0;
  let beacon = null;   // golden holy-blade pickup beacon
  let skyFx = null;    // pooled sky beam + ring wave visuals
  const BEAKS = [];    // pooled ground-erupting beak spikes (own pool: never starves the 20 boom slots)
  let beakGroup = null;
  const stageAnim = { flames: [], lights: [], embers: [], floorMat: null, pal: null };

  /* ---------- tiny helpers ---------- */
  let _seed = 0x51f15e;
  function sr() { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; }
  function srr(a, b) { return a + (b - a) * sr(); }
  function sm(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function animEnv(t, dur, inT, outT) { const a = sm(t / inT), b = sm((dur - t) / outT); return a < b ? a : b; }
  function num(v, def) { return (typeof v === 'number' && isFinite(v)) ? v : def; }
  function isAuth() {
    if (typeof MP === 'undefined' || !MP) return true;
    if (MP.isHost) return true;
    if (typeof mpNetActive === 'function') { try { if (!mpNetActive()) return true; } catch (e) { } }
    return false;
  }
  function bossSfx(name, vol) {
    try { if (typeof audioWake === 'function') audioWake(); } catch (e) { }
    try { if (typeof audioCtx === 'function') audioCtx(); } catch (e) { }
    const v = vol === undefined ? 1 : vol;
    const ba = W.__bossAudio;
    /* Only stop here when part_19 actually played something: playSfx() returns false for unknown keys
       (no slot, no synth branch, no fallback), and returning unconditionally used to swallow those
       calls silently instead of reaching the SFX_FB table below. */
    if (ba && typeof ba.playSfx === 'function') { try { if (ba.playSfx(name, v) !== false) return; } catch (e) { } }
    if (typeof sfx === 'function') { try { sfx(SFX_FB[name] || 'hit', v); } catch (e) { } }
  }
  function bossPlayMusic(track) {
    try { if (typeof audioWake === 'function') audioWake(); } catch (e) { }
    try { if (typeof audioCtx === 'function') audioCtx(); } catch (e) { }
    const ba = W.__bossAudio;
    if (ba && typeof ba.playMusic === 'function') { try { ba.playMusic(track); } catch (e) { } }
  }
  function bossBroadcast(msg) {
    if (typeof mpRelay === 'function' && typeof mpNetActive === 'function') {
      try { if (mpNetActive()) mpRelay(msg, null); } catch (e) { }
    }
  }
  function bossSendToHost(msg) {
    if (typeof MP !== 'undefined' && MP && MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  }
  function fxTextures() {
    if (glowTex) return;
    glowTex = canvasTex(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,255,255,.88)');
      gr.addColorStop(0.55, 'rgba(255,255,255,.26)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    teleTex = canvasTex(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const cx = 128, cy = 128;
      const gr = g.createRadialGradient(cx, cy, 8, cx, cy, 124);
      gr.addColorStop(0, 'rgba(255,255,255,.10)'); gr.addColorStop(0.66, 'rgba(255,255,255,.24)');
      gr.addColorStop(0.88, 'rgba(255,255,255,.62)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 124, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.98)'; g.lineWidth = 15; g.beginPath(); g.arc(cx, cy, 108, 0, 6.3); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.62)'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, 93, 0, 6.3); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 8;
      g.beginPath(); g.moveTo(cx, 6); g.lineTo(cx, 44); g.moveTo(cx, 212); g.lineTo(cx, 250);
      g.moveTo(6, cy); g.lineTo(44, cy); g.moveTo(212, cy); g.lineTo(250, cy); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.94)'; g.beginPath(); g.arc(cx, cy, 9, 0, 6.3); g.fill();
    });
    /* --- explosion / special textures (generated once) --- */
    fireTex = canvasTex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const c = 64;
      const gr = g.createRadialGradient(c, c, 0, c, c, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,250,214,1)');
      gr.addColorStop(0.4, 'rgba(255,214,120,.96)'); gr.addColorStop(0.62, 'rgba(255,140,40,.82)');
      gr.addColorStop(0.82, 'rgba(190,55,10,.42)'); gr.addColorStop(1, 'rgba(60,12,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(c, c, 64, 0, 6.3); g.fill();
      for (let i = 0; i < 26; i++) {
        const a = i * 2.399, rr = 8 + (i % 5) * 9;
        const x = c + Math.cos(a) * rr, y = c + Math.sin(a) * rr, r = 6 + (i % 4) * 5;
        const b = g.createRadialGradient(x, y, 0, x, y, r);
        b.addColorStop(0, i % 2 ? 'rgba(255,240,190,.5)' : 'rgba(255,120,30,.45)'); b.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = b; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
      }
    });
    smokeTex = canvasTex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const c = 64;
      const gr = g.createRadialGradient(c, c, 4, c, c, 64);
      gr.addColorStop(0, 'rgba(255,255,255,.92)'); gr.addColorStop(0.45, 'rgba(230,224,216,.72)');
      gr.addColorStop(0.78, 'rgba(160,152,144,.32)'); gr.addColorStop(1, 'rgba(90,84,78,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(c, c, 64, 0, 6.3); g.fill();
      for (let i = 0; i < 22; i++) {
        const a = i * 2.399 + 0.7, rr = 6 + (i % 6) * 7;
        const x = c + Math.cos(a) * rr, y = c + Math.sin(a) * rr, r = 9 + (i % 4) * 6;
        const b = g.createRadialGradient(x, y, 0, x, y, r);
        b.addColorStop(0, i % 3 === 0 ? 'rgba(120,110,100,.42)' : 'rgba(255,250,244,.34)'); b.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = b; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
      }
    });
    // vertical fade for cylinder beams / beacon column: opaque at the bottom (uv v=0) → transparent at the top
    beamTexV = canvasTex(32, 128, (g, w, h) => {
      const gr = g.createLinearGradient(0, h, 0, 0);
      gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.30, 'rgba(255,226,150,.62)');
      gr.addColorStop(0.72, 'rgba(255,186,86,.18)'); gr.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    // soft profile across the ring-wave band width (u = 0 inner edge → 1 outer edge)
    ringBandTex = canvasTex(32, 8, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.26, 'rgba(255,255,255,.82)');
      gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(0.74, 'rgba(255,255,255,.82)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }

  /* ================= STAGE GEOMETRY (built once, reused on re-entry) ================= */
  function addStageCol(lx1, lz1, lx2, lz2, top) {
    const c = { x1: STAGE_X + Math.min(lx1, lx2), x2: STAGE_X + Math.max(lx1, lx2), z1: Math.min(lz1, lz2), z2: Math.max(lz1, lz2), top: top };
    B.colRefs.push(c);
    return c;
  }
  /* materials created after boot normalization must share the boot programs: normalize each new
     subtree at creation (part_04's __warmNormalizeMats fills neutral tex slots + uv2 on Standard mats) */
  function bossNorm(root) { try { if (root && W.__warmNormalizeMats) W.__warmNormalizeMats(root); } catch (e) { } }
  function buildStage() {
    if (B.built) return;
    B.built = true;
    fxTextures();
    const S = new THREE.Group();
    S.position.set(STAGE_X, 0, 0);
    S.visible = false;
    scene.add(S);
    stageG = S;

    /* --- textures: basalt floor + emissive lava cracks --- */
    const rockTex = canvasTex(1024, 1024, (g, w, h) => {
      g.fillStyle = '#17141a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        const x = sr() * w, y = sr() * h, r = 6 + sr() * 34, v = 16 + Math.floor(sr() * 26);
        g.fillStyle = 'rgba(' + v + ',' + (v - 2) + ',' + (v + 5) + ',' + (0.25 + sr() * 0.4).toFixed(2) + ')';
        g.beginPath(); g.ellipse(x, y, r, r * (0.5 + sr() * 0.6), sr() * 3.14, 0, 6.3); g.fill();
      }
      for (let i = 0; i < 2600; i++) {
        const v = 40 + Math.floor(sr() * 50);
        g.fillStyle = 'rgba(' + v + ',' + (v - 6) + ',' + (v + 6) + ',0.18)';
        g.fillRect(sr() * w, sr() * h, 2, 2);
      }
    }, { repeat: [5, 5] });
    const crackTex = canvasTex(1024, 1024, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) {
        const x = sr() * w, y = sr() * h, r = 30 + sr() * 70;
        const gr = g.createRadialGradient(x, y, 2, x, y, r);
        gr.addColorStop(0, 'rgba(255,214,130,.95)'); gr.addColorStop(0.35, 'rgba(255,110,30,.8)'); gr.addColorStop(1, 'rgba(120,20,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
      }
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (let i = 0; i < 34; i++) {
        let x = sr() * w, y = sr() * h, a = sr() * 6.3;
        for (let pass = 0; pass < 2; pass++) {
          g.beginPath(); g.moveTo(x, y);
          const steps = 6 + Math.floor(sr() * 10);
          for (let s = 0; s < steps; s++) { a += (sr() - 0.5) * 1.1; const len = 12 + sr() * 28; x += Math.cos(a) * len; y += Math.sin(a) * len; g.lineTo(x, y); }
          g.strokeStyle = pass ? 'rgba(255,228,156,.85)' : 'rgba(255,90,20,.75)';
          g.lineWidth = pass ? 1.6 : 5; g.stroke();
        }
      }
    }, { repeat: [5, 5] });
    const floorMat = mat({ color: 0x8f858c, map: rockTex, emissive: 0xff6a22, emissiveMap: crackTex, emissiveIntensity: 1.2, roughness: 0.93, metalness: 0.04, envMapIntensity: 0.15 });
    stageAnim.floorMat = floorMat;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(48, 1.4, 48), floorMat);
    floor.position.set(0, -0.7, 0); floor.castShadow = false; floor.receiveShadow = false; S.add(floor);

    /* --- sky dome + blood moon --- */
    const skyTex = canvasTex(64, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#040208'); gr.addColorStop(0.40, '#14060e'); gr.addColorStop(0.60, '#3a0f12');
      gr.addColorStop(0.74, '#7a2412'); gr.addColorStop(0.86, '#2a0c0a'); gr.addColorStop(1, '#070304');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 20, 12), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.position.set(0, -8, 0); S.add(sky);
    const moonTex = canvasTex(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128);
      const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
      gr.addColorStop(0, 'rgba(255,214,180,.95)'); gr.addColorStop(0.62, 'rgba(255,150,100,.55)'); gr.addColorStop(1, 'rgba(255,90,40,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 62, 0, 6.3); g.fill();
      g.fillStyle = 'rgba(150,50,30,.35)';
      for (let i = 0; i < 9; i++) { const a = i * 2.1, r = 8 + (i % 3) * 9; g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 4 + (i % 3) * 2.5, 0, 6.3); g.fill(); }
    });
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, color: 0xffd0b0, transparent: true, opacity: 0.92, fog: false, depthWrite: false }));
    moon.scale.set(36, 36, 1); moon.position.set(-56, 64, -112); moon.renderOrder = 1; S.add(moon);
    /* --- phase-2 world theatre sky extras (driven by applyRed / B.redK): additive blood-red horizon dome
       + a crimson halo behind the blood moon. Both live in the stage group and stay in the render graph
       from build time (opacity 0 in phase 1) so nothing is created mid-fight. --- */
    const redSkyTex = canvasTex(64, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(110,8,6,0.04)'); gr.addColorStop(0.42, 'rgba(150,16,8,0.20)');
      gr.addColorStop(0.66, 'rgba(226,38,16,0.52)'); gr.addColorStop(0.84, 'rgba(255,70,26,0.66)');
      gr.addColorStop(1, 'rgba(50,6,4,0.08)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const redSkyMat = new THREE.MeshBasicMaterial({ map: redSkyTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false });
    const redSky = new THREE.Mesh(new THREE.SphereGeometry(146, 20, 12), redSkyMat);
    redSky.position.set(0, -8, 0); redSky.renderOrder = 1; S.add(redSky);
    const moonGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff3a1c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const moonGlow = new THREE.Sprite(moonGlowMat); moonGlow.position.set(-56, 64, -112); moonGlow.scale.set(36, 36, 1); moonGlow.renderOrder = 0; S.add(moonGlow);

    /* --- stone materials --- */
    const rockA = new THREE.MeshStandardMaterial({ color: 0x201c22, roughness: 0.95, metalness: 0.02, flatShading: true, envMapIntensity: 0.15 });
    const rockB = new THREE.MeshStandardMaterial({ color: 0x2e2732, roughness: 0.9, metalness: 0.03, flatShading: true, envMapIntensity: 0.15 });
    const rockC = new THREE.MeshStandardMaterial({ color: 0x15121a, roughness: 0.98, metalness: 0.0, flatShading: true, envMapIntensity: 0.1 });
    const ironM = new THREE.MeshStandardMaterial({ color: 0x2a2422, roughness: 0.55, metalness: 0.6, envMapIntensity: 0.6 });

    /* --- jagged boulder ring along the square boundary (matches the wall colliders) ---
       kerbs/spires/ridge share unit cone geometries by segment bucket (scaled per mesh) instead of
       allocating ~64 unique ConeGeometries + GPU buffers for the backdrop */
    const _coneGeos = {};
    function coneGeo(seg) { let g = _coneGeos[seg]; if (!g) { g = new THREE.ConeGeometry(1, 1, seg, 1); _coneGeos[seg] = g; } return g; }
    function kerbRock(x, z, h, w, mat) {
      const m = new THREE.Mesh(coneGeo(5 + (Math.floor(sr() * 3))), mat);
      m.scale.set(w, h, w);
      m.position.set(x, h * 0.5 - 0.45, z); m.rotation.y = sr() * 6.3; m.rotation.z = (sr() - 0.5) * 0.28;
      m.castShadow = false; m.receiveShadow = false; S.add(m);
    }
    for (let side = 0; side < 4; side++) {
      for (let k = 0; k < 8; k++) {
        const u = -18.4 + k * 5.26 + (sr() - 0.5) * 1.6;
        const off = 20.9 + sr() * 1.3;
        const h = 2.6 + sr() * 2.6, w = 1.9 + sr() * 1.4;
        if (side === 0) kerbRock(u, -off, h, w, k % 3 ? rockA : rockB);
        else if (side === 1) kerbRock(off, u, h, w, k % 3 ? rockA : rockB);
        else if (side === 2) kerbRock(u, off, h, w, k % 3 ? rockA : rockB);
        else kerbRock(-off, u, h, w, k % 3 ? rockA : rockB);
      }
    }
    /* --- tall spires + far ridge silhouette (pure backdrop, outside the arena) --- */
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + sr() * 0.2, rad = 26 + sr() * 7;
      const h = 8 + sr() * 11, w = 2.4 + sr() * 2.6;
      const m = new THREE.Mesh(coneGeo(5 + (i % 3)), i % 2 ? rockC : rockA);
      m.scale.set(w, h, w);
      m.position.set(Math.cos(a) * rad, h * 0.5 - 0.6, Math.sin(a) * rad);
      m.rotation.y = sr() * 6.3; m.rotation.z = (sr() - 0.5) * 0.32; m.castShadow = false; m.receiveShadow = false; S.add(m);
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.3 + sr() * 0.15, rad = 40 + sr() * 9;
      const h = 15 + sr() * 14, w = 6 + sr() * 5;
      const m = new THREE.Mesh(coneGeo(4), rockC);
      m.scale.set(w, h, w);
      m.position.set(Math.cos(a) * rad, h * 0.5 - 1.5, Math.sin(a) * rad); m.rotation.y = sr() * 6.3; S.add(m);
    }

    /* --- graveyard props inside the arena rim (with colliders) --- */
    function tombstone(x, z, ry, h, tilt) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.set(tilt || 0, ry || 0, (tilt || 0) * 0.7);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.86, h, 0.2), rockB); slab.position.y = h / 2 + 0.16; g.add(slab);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.43, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), rockB);
      dome.scale.set(1, 1, 0.235); dome.position.y = h + 0.16; g.add(dome);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.18, 0.46), rockC); base.position.y = 0.09; g.add(base);
      S.add(g);
      addStageCol(x - 0.55, z - 0.35, x + 0.55, z + 0.35, 1.9);
    }
    tombstone(-9.5, -11.5, 0.35, 1.35, 0.06);
    tombstone(8.8, -13.6, -0.25, 1.6, -0.05);
    tombstone(-14.2, 5.2, 1.0, 1.25, 0.09);
    tombstone(12.6, 7.6, -0.6, 1.5, -0.04);
    tombstone(-4.0, -15.8, 0.1, 1.45, 0.03);

    function deadTree(x, z, leanX, leanZ, h) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.set(leanX, sr() * 6.3, leanZ);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, h, 7), rockC); trunk.position.y = h / 2; g.add(trunk);
      for (let i = 0; i < 4; i++) {
        const bl = 1.3 + sr() * 1.2;
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, bl, 6), rockC);
        br.position.set(0, h * (0.62 + i * 0.09), 0); br.rotation.z = (i % 2 ? 1 : -1) * (0.7 + sr() * 0.5); br.rotation.y = i * 1.6;
        br.translateY(bl * 0.42); g.add(br);
      }
      S.add(g);
      addStageCol(x - 0.45, z - 0.45, x + 0.45, z + 0.45, 3.4);
    }
    deadTree(-15.6, -6.6, 0.06, 0.1, 4.6);
    deadTree(15.2, 3.8, -0.05, -0.09, 4.2);
    deadTree(4.2, 15.6, 0.08, 0.04, 3.8);

    /* --- fire braziers (two carry real point lights) --- */
    const flameMatA = () => new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    function brazier(x, z, lit) {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 1.25, 9), rockB); ped.position.y = 0.62; g.add(ped);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.5, 0.46, 12), ironM); bowl.position.y = 1.42; g.add(bowl);
      for (let i = 0; i < 2; i++) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.56 - i * 0.2, 1.35 - i * 0.35, 6), flameMatA());
        if (i === 1) f.material.color.setHex(0xffd070);
        f.position.set((i ? 0.1 : -0.06), 2.2 + i * 0.12, (i ? -0.08 : 0.05)); f.renderOrder = 5; g.add(f);
        stageAnim.flames.push({ m: f, ph: sr() * 6.3 });
      }
      S.add(g);
      addStageCol(x - 0.8, z - 0.8, x + 0.8, z + 0.8, 2.2);
      if (lit) {
        const l = new THREE.PointLight(0xff7a2a, 1.25, 17, 2); l.position.set(x, 2.5, z); S.add(l);
        stageAnim.lights.push({ l: l, base: 1.25 });
      }
    }
    brazier(-13.2, -13.2, true);
    brazier(13.2, 13.2, true);
    brazier(13.2, -13.2, false);
    brazier(-13.2, 13.2, false);

    /* --- drifting embers --- */
    const embMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a30, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    for (let i = 0; i < 22; i++) {
      const sp = new THREE.Sprite(embMat); const s = 0.07 + Math.random() * 0.12; sp.scale.set(s, s, 1);
      const e = { m: sp, x: -18 + Math.random() * 36, y: 0.2 + Math.random() * 8, z: -18 + Math.random() * 36, spd: 0.5 + Math.random() * 0.9, ph: Math.random() * 6.3 };
      sp.position.set(e.x, e.y, e.z); S.add(sp); stageAnim.embers.push(e);
    }

    /* --- stage lighting (no shadows: cheap, dramatic) --- */
    const hemiL = new THREE.HemisphereLight(0x6a4a80, 0x2a120a, 0.62); S.add(hemiL);
    const ambL = new THREE.AmbientLight(0x221a20, 0.10); S.add(ambL);
    const key = new THREE.DirectionalLight(0xffb27a, 1.25); key.position.set(-14, 24, 14); key.target.position.set(0, 3, 0); S.add(key); S.add(key.target);
    const rim = new THREE.DirectionalLight(0x6f80ff, 0.4); rim.position.set(14, 12, -20); rim.target.position.set(0, 3, 0); S.add(rim); S.add(rim.target);
    /* palette refs for the phase-2 red-sky lerp (applyRed): base = phase 1 look, red = enraged look */
    stageAnim.pal = {
      skyMat: sky.material, redSkyMat: redSkyMat, moonMat: moon.material, moon: moon, moonGlowMat: moonGlowMat, moonGlow: moonGlow,
      hemi: hemiL, amb: ambL, key: key, rim: rim, floorMat: floorMat,
      moonBase: new THREE.Color(0xffd0b0), moonRed: new THREE.Color(0xff2a18),
      base: { hemiSky: new THREE.Color(0x6a4a80), hemiGround: new THREE.Color(0x2a120a), amb: new THREE.Color(0x221a20), key: new THREE.Color(0xffb27a), rim: new THREE.Color(0x6f80ff), fog: new THREE.Color(0x1c0b0c), bg: new THREE.Color(0x080406), floorE: new THREE.Color(0xff6a22) },
      red: { hemiSky: new THREE.Color(0xb22a1c), hemiGround: new THREE.Color(0x4e0e08), amb: new THREE.Color(0x6a1a12), key: new THREE.Color(0xff7756), rim: new THREE.Color(0xff3a22), fog: new THREE.Color(0x3a0a08), bg: new THREE.Color(0x1e0504), floorE: new THREE.Color(0xff3010) }
    };

    /* --- colliders: floor slab + square wall ring (world coords, live in `colliders` while active) --- */
    addStageCol(-24, -24, 24, 24, 0);
    addStageCol(-WALL_OUT, -WALL_OUT, WALL_OUT, -WALL_IN, 6);
    addStageCol(-WALL_OUT, WALL_IN, WALL_OUT, WALL_OUT, 6);
    addStageCol(-WALL_OUT, -WALL_OUT, -WALL_IN, WALL_OUT, 6);
    addStageCol(WALL_IN, -WALL_OUT, WALL_OUT, WALL_OUT, 6);
    bossNorm(S);
  }

  /* ================= OSTRICH MODEL (built once into a Group, reused on re-entry) ================= */
  function buildBoss() {
    if (bossRig) return;
    fxTextures();
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.visible = false;
    scene.add(root);

    /* ----- materials: near-black shaggy feather coat (vertex-coloured cards), bare blue-black neck,
       pale horn bill, pale blue-grey legs ----- */
    const mkStd = (o) => new THREE.MeshStandardMaterial(Object.assign({ envMapIntensity: 0.2 }, o));
    const featMat = mkStd({ color: 0xffffff, vertexColors: true, roughness: 0.8, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.55 });
    const coatMat = mkStd({ color: 0x0b0c10, roughness: 0.82, metalness: 0.0, envMapIntensity: 0.45 });
    const neckMat = mkStd({ color: 0x14161d, roughness: 0.6, metalness: 0.0, envMapIntensity: 0.4 });
    const skinMat = mkStd({ color: 0x7b8794, roughness: 0.62, metalness: 0.0, envMapIntensity: 0.3 });
    const thighMat = mkStd({ color: 0x4a515c, roughness: 0.72, metalness: 0.0, envMapIntensity: 0.3 });
    const beakMat = mkStd({ color: 0xd8cfc0, roughness: 0.52, metalness: 0.02, envMapIntensity: 0.45 });
    const beakDark = mkStd({ color: 0x9a8f7f, roughness: 0.58, metalness: 0.02, envMapIntensity: 0.35 });
    const beakLowMat = mkStd({ color: 0xbdb3a2, roughness: 0.56, metalness: 0.02, envMapIntensity: 0.35 });
    const clawMat = mkStd({ color: 0x2a2622, roughness: 0.5, metalness: 0.15, envMapIntensity: 0.4 });
    const darkMat = mkStd({ color: 0x1a1614, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.2 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });

    /* feather palette: near-black roots -> cool blue-grey tips */
    const _lin = (h) => new THREE.Color(h).convertSRGBToLinear();   // palette hexes are sRGB (Blender-style) -> linear vertex colours
    const F_ROOT = _lin(0x0b0c10);
    const F_ROOT_ALT = [_lin(0x10131a), _lin(0x14171f)];
    const F_TIPS = [_lin(0x232b3e), _lin(0x2e3850), _lin(0x1a2130)];

    /* small deterministic rng local to the model builder (keeps the stage layout stream untouched) */
    let _fs = 0x1b0bb1;
    function fr() { _fs = (_fs * 1664525 + 1013904223) >>> 0; return _fs / 4294967296; }
    function frr(a, b) { return a + (b - a) * fr(); }

    /* ----- feather card: tapered curved blade (root at y=0, tip at -y, bulge +z), merged per group into
       one vertex-coloured geometry so the coat costs a handful of draw calls ----- */
    const BR = 7;
    const bladeV = [], bladeT = [], bladeI = [];
    for (let r = 0; r < BR; r++) {
      const t = r / (BR - 1);
      const hw = 0.5 * (0.42 + 0.58 * Math.sin(Math.min(1, t * 3) * Math.PI * 0.5)) * Math.pow(1 - t, 0.82);
      const bend = 0.14 * t * t, ridge = 0.075 * (1 - t) * (hw * 2);
      bladeV.push(-hw, -t, bend - hw * 0.22, 0, -t, bend + ridge, hw, -t, bend - hw * 0.22);
      bladeT.push(t, t, t);
      if (r < BR - 1) {
        const a = r * 3, b = a + 3;
        bladeI.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b, a + 2, a + 2, b, b + 1);
      }
    }
    const _bGeo = new THREE.BufferGeometry();
    _bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladeV, 3));
    _bGeo.setIndex(bladeI);
    _bGeo.computeVertexNormals();
    const bladeN = _bGeo.getAttribute('normal').array;

    function featherBatch() { return { p: [], n: [], c: [], i: [], nv: 0 }; }
    const _fm = new THREE.Matrix4(), _fq = new THREE.Quaternion(), _fe = new THREE.Euler(0, 0, 0, 'YXZ');
    const _fp = new THREE.Vector3(), _fsv = new THREE.Vector3(), _fnm = new THREE.Matrix3(), _fv = new THREE.Vector3();
    function addFeather(batch, x, y, z, yaw, pitch, roll, w, len, tone) {
      // tone: 0 = coat, 1 = blue-grey sheen tip, 2 = darker emarginated card
      const rt = fr(), rs = 0.8 + 0.4 * fr();
      const tip = tone === 2 ? F_TIPS[2] : tone === 1 ? (rt < 0.6 ? F_TIPS[1] : F_TIPS[0]) : (rt < 0.5 ? F_TIPS[0] : rt < 0.78 ? F_TIPS[2] : F_TIPS[1]);
      const rootC = fr() < 0.3 ? F_ROOT_ALT[fr() < 0.5 ? 0 : 1] : F_ROOT;
      _fe.set(pitch, yaw, roll);
      _fq.setFromEuler(_fe);
      _fp.set(x, y, z); _fsv.set(w, len, len);
      _fm.compose(_fp, _fq, _fsv);
      _fnm.getNormalMatrix(_fm);
      const base = batch.nv, P = batch.p, N = batch.n, C = batch.c, I = batch.i;
      for (let v = 0; v < bladeV.length; v += 3) {
        _fv.set(bladeV[v], bladeV[v + 1], bladeV[v + 2]).applyMatrix4(_fm);
        P.push(_fv.x, _fv.y, _fv.z);
        _fv.set(bladeN[v], bladeN[v + 1], bladeN[v + 2]).applyMatrix3(_fnm).normalize();
        N.push(_fv.x, _fv.y, _fv.z);
        const t = bladeT[v / 3], m = t * t * (3 - 2 * t);
        C.push(rootC.r + (tip.r * rs - rootC.r) * m, rootC.g + (tip.g * rs - rootC.g) * m, rootC.b + (tip.b * rs - rootC.b) * m);
      }
      for (let k = 0; k < bladeI.length; k++) I.push(base + bladeI[k]);
      batch.nv = base + bladeV.length / 3;
    }
    function finishFeathers(batch, parent) {
      if (!batch.nv) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(batch.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(batch.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(batch.c, 3));
      g.setIndex(batch.i);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, featMat);
      m.castShadow = false; m.receiveShadow = false;
      parent.add(m);
      return m;
    }

    /* ----- body solids: compact egg torso, slightly humped back, bulky lower chest ----- */
    const BODY_Y = 4.15;
    const body = new THREE.Group(); body.position.set(0, BODY_Y, 0.25); root.add(body);
    const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), coatMat);
    torso.scale.set(1.24, 1.30, 1.55); body.add(torso);
    const hump = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), coatMat);
    hump.scale.set(0.95, 0.82, 1.15); hump.position.set(0, 0.55, 0.45); body.add(hump);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), coatMat);
    chest.scale.set(1.08, 1.14, 1.08); chest.position.set(0, -0.18, -0.58); body.add(chest);

    /* radial root point on the outer shell (torso + hump + chest) at height y; a=0 back, a=PI front */
    const _rp = { x: 0, z: 0 };
    function rayEll(sn, cs, ax, az, cz) {
      const A = sn * sn / (ax * ax) + cs * cs / (az * az);
      if (A < 1e-9) return 0;
      const Bq = -2 * cs * cz / (az * az), C = cz * cz / (az * az) - 1, D = Bq * Bq - 4 * A * C;
      return D < 0 ? 0 : (-Bq + Math.sqrt(D)) / (2 * A);
    }
    function shellPoint(a, y) {
      const sn = Math.sin(a), cs = Math.cos(a);
      let t = 0, ky, k, v;
      ky = 1 - (y / 1.30) * (y / 1.30);
      if (ky > 0.0004) { k = Math.sqrt(ky); v = rayEll(sn, cs, 1.24 * k, 1.55 * k, 0); if (v > t) t = v; }
      ky = 1 - ((y - 0.55) / 0.82) * ((y - 0.55) / 0.82);
      if (ky > 0.0004) { k = Math.sqrt(ky); v = rayEll(sn, cs, 0.95 * k, 1.15 * k, 0.45); if (v > t) t = v; }
      ky = 1 - ((y + 0.18) / 1.14) * ((y + 0.18) / 1.14);
      if (ky > 0.0004) { k = Math.sqrt(ky); v = rayEll(sn, cs, 1.08 * k, 1.08 * k, -0.58); if (v > t) t = v; }
      _rp.x = sn * t * 0.97; _rp.z = cs * t * 0.97;
      return t;
    }

    /* ----- thick shaggy feather coat: overlapping rings of drooping cards, ragged tips down the flanks/hips ----- */
    const coat = featherBatch();
    function coatRing(y, count, a0, a1, lenA, lenB, wA, wB, pA, pB) {
      for (let i = 0; i < count; i++) {
        const a = a0 + (a1 - a0) * ((i + 0.5 + (fr() - 0.5) * 0.6) / count);
        const yy = y + (fr() - 0.5) * 0.12;
        shellPoint(a, yy);
        addFeather(coat, _rp.x, yy, _rp.z, a + frr(-0.22, 0.22), frr(pA, pB), frr(-0.13, 0.13), frr(wA, wB), frr(lenA, lenB), fr() < 0.24 ? 1 : fr() < 0.14 ? 2 : 0);
      }
    }
    coatRing(1.08, 12, -1.5, 1.5, 0.95, 1.35, 0.36, 0.48, -0.66, -0.34);              // cape over the humped back
    coatRing(1.02, 8, Math.PI - 0.8, Math.PI + 0.8, 0.85, 1.15, 0.32, 0.42, -0.55, -0.28); // saddle around the neck root
    coatRing(0.72, 24, -Math.PI, Math.PI, 1.20, 1.60, 0.36, 0.50, -0.34, -0.10);       // upper coat
    coatRing(0.22, 26, -Math.PI, Math.PI, 1.50, 1.95, 0.38, 0.52, -0.28, -0.08);       // mid coat
    coatRing(-0.34, 28, -Math.PI, Math.PI, 1.75, 2.25, 0.38, 0.54, -0.24, -0.06);      // long shaggy skirt over flanks/hips
    coatRing(-0.82, 20, -Math.PI, Math.PI, 1.05, 1.50, 0.34, 0.46, -0.16, 0.04);       // lower belly fringe
    // short drooping shaggy tail plume
    for (let i = 0; i < 16; i++) {
      const a = frr(-0.72, 0.72), yy = frr(0.08, 0.64);
      shellPoint(a, yy);
      addFeather(coat, _rp.x, yy, _rp.z + 0.01, a + frr(-0.16, 0.16), frr(-0.66, -0.28), frr(-0.16, 0.16), frr(0.34, 0.5), frr(1.0, 1.55), fr() < 0.4 ? 1 : 0);
    }
    // ragged dark feather collar at the base of the neck / top of the chest
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.26;
      addFeather(coat, Math.sin(a) * 0.155, 0.885 + Math.cos(a) * 0.07, -1.175 + Math.cos(a) * 0.115, a + frr(-0.25, 0.25), frr(-0.9, -0.45), frr(-0.2, 0.2), frr(0.22, 0.3), frr(0.45, 0.75), fr() < 0.35 ? 1 : 0);
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.7;
      addFeather(coat, Math.sin(a) * 0.125, 0.97 + Math.cos(a) * 0.05, -1.14 + Math.cos(a) * 0.095, a + frr(-0.25, 0.25), frr(-0.8, -0.4), frr(-0.2, 0.2), frr(0.18, 0.25), frr(0.3, 0.48), 2);
    }

    finishFeathers(coat, body);

    /* ----- long drooping wing-plume bundles hanging down each flank (pivot groups match the wing sway code) ----- */
    function makeWing(side) {
      const w = new THREE.Group(); w.position.set(side * 1.1, 0.44, 0.1); body.add(w);
      const b = featherBatch();
      const yawC = side * 1.26;
      for (let i = 0; i < 4; i++) {   // shoulder coverts
        addFeather(b, side * (0.02 + fr() * 0.12), 0.1 - i * 0.02 + frr(-0.03, 0.03), -0.42 + i * 0.34 + frr(-0.06, 0.06), yawC + frr(-0.45, 0.45), frr(-0.84, -0.64), frr(-0.2, 0.2), frr(0.3, 0.4), frr(1.15, 1.5), 0);
      }
      for (let i = 0; i < 4; i++) {   // secondaries
        addFeather(b, side * (0.04 + fr() * 0.14), 0.02 - fr() * 0.06, -0.36 + i * 0.3 + frr(-0.08, 0.08), yawC + frr(-0.42, 0.42), frr(-0.82, -0.62), frr(-0.18, 0.18), frr(0.36, 0.46), frr(1.85, 2.25), 1);
      }
      for (let i = 0; i < 3; i++) {   // long primaries hanging almost to the knees
        addFeather(b, side * (0.02 + fr() * 0.1), -0.05 - fr() * 0.05, -0.14 + i * 0.28 + frr(-0.06, 0.06), yawC + frr(-0.35, 0.35), frr(-0.84, -0.66), frr(-0.16, 0.16), frr(0.38, 0.5), frr(2.7, 3.15), 1);
      }
      finishFeathers(b, w);
      return w;
    }
    const wingL = makeWing(-1), wingR = makeWing(1);

    /* ----- long slender S-curved neck: bare dark blue-black skin on the same 6 animated joints ----- */
    const neck = [];
    const neckBase = new THREE.Group(); neckBase.position.set(0, 0.85, -1.2); body.add(neckBase);
    const neckR = [0.16, 0.125, 0.103, 0.088, 0.079, 0.073, 0.068];
    let prev = null;
    for (let i = 0; i < 6; i++) {
      const j = i === 0 ? neckBase : new THREE.Group();
      if (i > 0) { j.position.y = NECK_LEN; prev.add(j); }
      j.rotation.x = NECK_REST[i];
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(neckR[i + 1], neckR[i], NECK_LEN, 10), neckMat);
      seg.position.y = NECK_LEN / 2; j.add(seg);
      if (i > 0) j.add(new THREE.Mesh(new THREE.SphereGeometry(neckR[i] * 1.04, 10, 8), neckMat));
      neck.push(j); prev = j;
    }

    /* ----- small tapered head with a big pale horn bill ----- */
    const head = new THREE.Group(); head.position.y = NECK_LEN; prev.add(head);
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), coatMat);
    cranium.scale.set(0.105, 0.098, 0.125); cranium.position.set(0, 0.08, 0.025); head.add(cranium);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), coatMat);
    muzzle.scale.set(0.082, 0.068, 0.105); muzzle.position.set(0, 0.062, -0.075); head.add(muzzle);

    // broad flat spatula bill plate: shape in XZ, thickness in Y, tapered + drooped toward the tip
    function billGeo(len, wBase, wMid, wTip, thick, bevel, droop) {
      const s = new THREE.Shape();
      s.moveTo(-wBase, 0);
      s.quadraticCurveTo(-wMid * 1.05, -len * 0.5, -wTip, -len * 0.8);
      s.quadraticCurveTo(-wTip * 1.07, -len, 0, -len);
      s.quadraticCurveTo(wTip * 1.07, -len, wTip, -len * 0.8);
      s.quadraticCurveTo(wMid * 1.05, -len * 0.5, wBase, 0);
      s.quadraticCurveTo(0, -len * 0.05, -wBase, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2, curveSegments: 7, steps: 1 });
      g.rotateX(Math.PI / 2);                // forward (-y) -> -z, plate thickness -> y
      g.translate(0, thick * 0.5, 0);        // mid-plane at y = 0
      const pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const t = Math.min(1, Math.max(0, -pa.getZ(i) / len));
        pa.setY(i, pa.getY(i) * (1.28 - 0.86 * t) - droop * t * t);
      }
      pa.needsUpdate = true;
      g.computeVertexNormals();
      return g;
    }
    // pale horn upper mandible (wide at the base, rounded spatula tip) + darker tip cap
    const billU = new THREE.Mesh(billGeo(0.33, 0.062, 0.046, 0.054, 0.022, 0.008, 0.034), beakMat);
    billU.position.set(0, 0.068, -0.115); head.add(billU);
    const billTip = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), beakDark);
    billTip.scale.set(0.03, 0.009, 0.03); billTip.position.set(0, 0.038, -0.427); billTip.rotation.x = -0.12; head.add(billTip);
    // dark nostril slits
    const nostrilGeo = new THREE.BoxGeometry(0.012, 0.008, 0.06);
    const nosL = new THREE.Mesh(nostrilGeo, darkMat); nosL.position.set(-0.022, 0.0885, -0.185); nosL.rotation.set(0.1, 0.1, 0); head.add(nosL);
    const nosR = new THREE.Mesh(nostrilGeo, darkMat); nosR.position.set(0.022, 0.0885, -0.185); nosR.rotation.set(0.1, -0.1, 0); head.add(nosR);
    // dark mouth cavity behind the gape
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), darkMat);
    mouth.scale.set(0.048, 0.034, 0.12); mouth.position.set(0, 0.046, -0.16); head.add(mouth);
    // lower mandible on the animated jaw pivot (rotation.x = -beak opens the bill)
    const jaw = new THREE.Group(); jaw.position.set(0, 0.060, -0.105); head.add(jaw);
    const billL = new THREE.Mesh(billGeo(0.285, 0.054, 0.042, 0.047, 0.013, 0.006, 0.02), beakLowMat);
    billL.position.set(0, -0.024, 0); jaw.add(billL);

    // large glowing white eyes on the sides of the head
    const eyeGeo = new THREE.SphereGeometry(0.05, 14, 10);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.086, 0.104, -0.062); head.add(eyeL);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.086, 0.104, -0.062); head.add(eyeR);
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
    // poseBoss/resetBossRig drive the sprites at a 1.25 base scale; the parent group scales them to the smaller head
    const glowG = new THREE.Group(); glowG.scale.setScalar(0.32); head.add(glowG);
    const glowL = new THREE.Sprite(glowMat); glowL.position.set(-0.34, 0.33, -0.28); glowL.scale.set(1.25, 1.25, 1); glowL.renderOrder = 6; glowG.add(glowL);
    const glowR = new THREE.Sprite(glowMat); glowR.position.set(0.34, 0.33, -0.28); glowR.scale.set(1.25, 1.25, 1); glowR.renderOrder = 6; glowG.add(glowR);
    const eyeLight = new THREE.PointLight(0xfff8ee, 1.3, 16, 2); eyeLight.position.set(0, 0.12, -0.3); head.add(eyeLight);
    // subtle angry brow ridges
    const browGeo = new THREE.BoxGeometry(0.13, 0.026, 0.085);
    const browL = new THREE.Mesh(browGeo, coatMat); browL.position.set(-0.076, 0.152, -0.058); browL.rotation.set(0.15, 0.35, -0.45); head.add(browL);
    const browR = new THREE.Mesh(browGeo, coatMat); browR.position.set(0.076, 0.152, -0.058); browR.rotation.set(0.15, -0.35, 0.45); head.add(browR);
    // subtle dark crest tuft + cranial fuzz
    const tuft = featherBatch();
    for (let i = 0; i < 4; i++) {
      addFeather(tuft, (i - 1.5) * 0.028 + frr(-0.01, 0.01), 0.165, 0.03 + (i % 2) * 0.04 + frr(-0.01, 0.01), frr(-0.35, 0.35), frr(-2.55, -2.2), frr(-0.4, 0.4), frr(0.065, 0.085), frr(0.13, 0.2), i % 2 ? 2 : 0);
    }
    for (let i = 0; i < 8; i++) {
      const a = -2.1 + i * 0.6 + frr(-0.12, 0.12);
      addFeather(tuft, Math.sin(a) * 0.09, 0.10 + frr(-0.03, 0.04), 0.03 + Math.cos(a) * 0.105, a + frr(-0.25, 0.25), frr(-0.85, -0.4), frr(-0.2, 0.2), frr(0.075, 0.095), frr(0.1, 0.16), 2);
    }
    finishFeathers(tuft, head);

    /* ----- legs: long, thin, bony bare pale blue-grey skin; dark feathering stops on the upper thigh;
       round knee bulge, slim tarsus, big flat three-toed feet with dark claws ----- */
    const toeGeo = new THREE.CylinderGeometry(0.038, 0.07, 0.5, 8);
    toeGeo.rotateX(-Math.PI / 2);            // axis -> -z (forward), narrower radius at the tip
    toeGeo.scale(1, 0.74, 1);                // flatten vertically
    toeGeo.translate(0, 0, -0.22);           // spans z +0.03 .. -0.47
    const clawGeo = new THREE.ConeGeometry(0.03, 0.16, 6);
    clawGeo.rotateX(-Math.PI / 2);           // tip toward -z
    clawGeo.translate(0, 0, -0.08);          // base at z = 0, tip at z = -0.16
    function makeLeg(side) {
      const hip = new THREE.Group(); hip.position.set(side * 0.72, HIP_Y, 0.18); root.add(hip);
      // ragged dark feathering over the top of the thigh ("trousers")
      const tb = featherBatch();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.35;
        addFeather(tb, Math.sin(a) * 0.16, -0.1 + fr() * 0.1, Math.cos(a) * 0.16, a + frr(-0.25, 0.25), frr(-0.36, -0.08), frr(-0.15, 0.15), frr(0.24, 0.32), frr(0.62, 0.95), fr() < 0.3 ? 1 : 0);
      }
      finishFeathers(tb, hip);
      // dark feathered upper thigh, then bare skin down to the knee
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.115, 0.88, 10), thighMat);
      thigh.position.y = -0.36; hip.add(thigh);
      const thigh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.072, 0.74, 10), skinMat);
      thigh2.position.y = -1.09; hip.add(thigh2);
      const knee = new THREE.Group(); knee.position.y = -THIGH_LEN; hip.add(knee);
      const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 9), skinMat);
      kneeBall.scale.set(1, 0.95, 1.12); knee.add(kneeBall);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, SHIN_LEN - 0.04, 8), skinMat);
      shin.position.y = -SHIN_LEN / 2 + 0.02; knee.add(shin);
      const foot = new THREE.Group(); foot.position.y = -SHIN_LEN; knee.add(foot);
      const ankle = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), skinMat);
      ankle.scale.set(1, 0.85, 1.05); ankle.position.set(0, 0.01, -0.01); foot.add(ankle);
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), skinMat);
      pad.scale.set(1.05, 0.68, 1.2); pad.position.set(0, -0.012, -0.03); foot.add(pad);
      for (let t = -1; t <= 1; t++) {
        const tg = new THREE.Group(); tg.position.set(0, -0.032, -0.02); tg.rotation.y = t * 0.44; foot.add(tg);
        tg.add(new THREE.Mesh(toeGeo, skinMat));
        const cl = new THREE.Mesh(clawGeo, clawMat); cl.position.set(0, -0.004, -0.45); cl.rotation.x = -0.3; tg.add(cl);
      }
      const back = new THREE.Group(); back.position.set(0, -0.02, 0.07); back.rotation.y = Math.PI; foot.add(back);
      const btoe = new THREE.Mesh(toeGeo, skinMat); btoe.scale.set(0.72, 0.66, 0.52); back.add(btoe);
      const bcl = new THREE.Mesh(clawGeo, clawMat); bcl.position.set(0, -0.004, -0.24); bcl.rotation.x = -0.3; bcl.scale.setScalar(0.78); back.add(bcl);
      return { hip: hip, knee: knee };
    }
    const legL = makeLeg(-1), legR = makeLeg(1);

    bossRig = {
      root: root, body: body, bodyY: BODY_Y, neck: neck, head: head, jaw: jaw,
      eyeMat: eyeMat, glowMat: glowMat, glowL: glowL, glowR: glowR, eyeLight: eyeLight,
      hipL: legL.hip, kneeL: legL.knee, hipR: legR.hip, kneeR: legR.knee,
      wingL: wingL, wingR: wingR, featMat: featMat, coatMat: coatMat
    };
    bossNorm(root);
  }
  function resetBossRig() {
    const R = bossRig; if (!R) return;
    R.root.position.set(B.x, 0, B.z); R.root.rotation.set(0, B.yaw, 0);
    R.body.position.y = R.bodyY; R.body.rotation.set(0, 0, 0);
    R.head.rotation.set(0, 0, 0); R.jaw.rotation.x = 0;
    for (let i = 0; i < R.neck.length; i++) R.neck[i].rotation.set(NECK_REST[i], 0, 0);
    R.eyeMat.color.setScalar(1); R.eyeMat.color.setRGB(1, 1, 1);
    R.eyeLight.intensity = 1.3; R.eyeLight.color.setHex(0xfff8ee);
    R.featMat.emissive.setRGB(0, 0, 0);
    R.coatMat.emissive.setRGB(0, 0, 0);
    R.glowMat.opacity = 0.85; R.glowL.scale.set(1.25, 1.25, 1); R.glowR.scale.set(1.25, 1.25, 1);
  }

  /* ================= FX POOLS: telegraph decals, explosions, floating damage ================= */
  function buildFx() {
    if (SLOTS.length) return;
    fxTextures();
    /* Material-sharing audit: the pooled SpriteMaterials below CANNOT be shared - updateBooms/updateClouds/
       updateDust/updateGolds animate opacity (and DUST also colour) per sprite every frame, so each sprite
       keeps its own material instance. That is not where the first-entry cost lives anyway: three.js compiles
       one program per define-combination (shared across instances) and uploads each texture once, so the
       instance count is cheap; program/texture warm-up is handled by __warmCompile at boot. The beak pool
       (buildBeakPool) DOES share its Standard materials/geometries across all 14 spikes. */
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    // 20 slots: a phase-2 cast is 4 simultaneous telegraphs and barrages overlap the previous cast
    for (let i = 0; i < 20; i++) {
      const m = new THREE.MeshBasicMaterial({ map: teleTex, color: 0xffb050, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(planeGeo, m); mesh.rotation.x = -Math.PI / 2; mesh.visible = false; mesh.renderOrder = 2; scene.add(mesh);
      SLOTS.push({ on: false, auth: false, sub: false, t: 0, dur: 2.0, x: 0, z: 0, r: 2.3, dmg: 0, kind: 'boom', mesh: mesh });
    }
    const ringGeo = new THREE.RingGeometry(0.8, 1.0, 48, 1);
    BOOMS.length = 0;
    for (let i = 0; i < 10; i++) {
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffb050, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(ringGeo, ringMat); ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 3; scene.add(ring);
      const coreMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffe6b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const core = new THREE.Sprite(coreMat); core.visible = false; core.renderOrder = 4; scene.add(core);
      const parts = [];
      for (let p = 0; p < 10; p++) {
        const pm = new THREE.SpriteMaterial({ map: glowTex, color: p % 3 ? 0xff8a30 : 0xffd070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(pm); sp.visible = false; scene.add(sp);
        parts.push({ sp: sp, mat: pm, vx: 0, vy: 0, vz: 0, x: 0, y: 0, z: 0, sz: 0.4 });
      }
      BOOMS.push({ on: false, t: 0, dur: 0.7, x: 0, z: 0, r: 3, big: true, ring: ring, ringMat: ringMat, core: core, coreMat: coreMat, parts: parts });
    }
    if (!explLight) {
      explLight = new THREE.PointLight(0xffa050, 0, 36, 2); explLight.position.set(STAGE_X, 3, STAGE_Z); scene.add(explLight);
      explLightT = 0;
    }

    /* --- pooled mushroom-cloud explosions: additive fire sprites (narrow stem + rolling cap),
       normal-blended smoke stem/skirt/cap, hot flash sprite, ground shockwave ring --- */
    CLOUDS.length = 0;
    const cloudRingGeo = new THREE.RingGeometry(0.82, 1.0, 56, 1);
    for (let ci = 0; ci < 8; ci++) {
      const c = { on: false, t: 0, dur: 1.25, x: 0, z: 0, r: 2.3, seed: 0, vis: 1, nuke: false, fire: [], smoke: [], flash: null, flashMat: null, shock: null, shockMat: null };
      for (let i = 0; i < 11; i++) {                 // 0..3 stem fire, 4 cap centre, 5..10 cap ring
        const cap = i >= 4;
        const fm = new THREE.SpriteMaterial({ map: fireTex, color: i === 4 ? 0xfff4d0 : (cap ? 0xffc46e : 0xffe2a0), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(fm); sp.visible = false; sp.renderOrder = 4; scene.add(sp);
        c.fire.push({ sp: sp, mat: fm, cap: cap, i: cap ? i - 4 : i, ang: (i > 4) ? (i - 4) / 6 * Math.PI * 2 : 0 });
      }
      for (let i = 0; i < 10; i++) {                 // role 0 stem (3), 1 ground skirt (4), 2 cap smoke (3)
        const role = i < 3 ? 0 : i < 7 ? 1 : 2;
        const idx = role === 0 ? i : role === 1 ? i - 3 : i - 7;
        const n = role === 0 ? 3 : role === 1 ? 4 : 3;
        const sm2 = new THREE.SpriteMaterial({ map: smokeTex, color: 0x6b5c50, transparent: true, opacity: 0, depthWrite: false, fog: false });
        const sp = new THREE.Sprite(sm2); sp.visible = false; sp.renderOrder = 3; scene.add(sp);
        c.smoke.push({ sp: sp, mat: sm2, role: role, i: idx, ang: (idx / n) * Math.PI * 2 + role * 0.7 });
      }
      const flm = new THREE.SpriteMaterial({ map: glowTex, color: 0xfff8e8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      c.flash = new THREE.Sprite(flm); c.flash.visible = false; c.flash.renderOrder = 5; scene.add(c.flash); c.flashMat = flm;
      const shm = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      c.shock = new THREE.Mesh(cloudRingGeo, shm); c.shock.rotation.x = -Math.PI / 2; c.shock.visible = false; c.shock.renderOrder = 3; scene.add(c.shock); c.shockMat = shm;
      CLOUDS.push(c);
    }

    /* --- pooled dust / debris puffs (one sprite + material each: rolling ground dust, debris falling from
       the air, and a lingering low haze around the crater). All state lives on the pool entries. --- */
    DUST.length = 0; dustIdx = 0;
    for (let di = 0; di < 80; di++) {
      const dm = new THREE.SpriteMaterial({ map: smokeTex, color: 0x8c7c6a, transparent: true, opacity: 0, depthWrite: false, fog: false });
      const sp = new THREE.Sprite(dm); sp.visible = false; sp.renderOrder = 2; scene.add(sp);
      DUST.push({ on: false, sp: sp, mat: dm, mode: 0, t: 0, dur: 1, delay: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, sz: 1, grow: 1, op: 0.5, seed: 0 });
    }

    /* --- pooled golden hit bursts (holy blade) --- */
    GOLDS.length = 0;
    for (let gi = 0; gi < 2; gi++) {
      const g2 = { on: false, t: 0, x: 0, y: 0, z: 0, dur: 0.42, parts: [], flash: null, flashMat: null };
      for (let i = 0; i < 9; i++) {
        const gm = new THREE.SpriteMaterial({ map: glowTex, color: i ? 0xffd65a : 0xfff6d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(gm); sp.visible = false; sp.renderOrder = 6; scene.add(sp);
        const a = (i / 9) * Math.PI * 2 + 0.4;
        g2.parts.push({ sp: sp, mat: gm, x: 0, y: 0, z: 0, vx: Math.cos(a) * (2.5 + (i % 3)), vy: 1.2 + (i % 4) * 0.9, vz: Math.sin(a) * (2.5 + (i % 3)), sz: 0.35 + (i % 3) * 0.16 });
      }
      const gfm = new THREE.SpriteMaterial({ map: glowTex, color: 0xffec9a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      g2.flash = new THREE.Sprite(gfm); g2.flash.visible = false; g2.flash.renderOrder = 7; scene.add(g2.flash); g2.flashMat = gfm;
      GOLDS.push(g2);
    }

    /* --- sky-beam special visuals: beam cone + halo sprites + impact glow/scorch + expanding ring band + low curtain --- */
    if (!skyFx) {
      const sf = {};
      const beamGeo = new THREE.CylinderGeometry(0.55, 1, 1, 18, 1, true);
      sf.beamMat = new THREE.MeshBasicMaterial({ color: 0xfff3c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      sf.beam = new THREE.Mesh(beamGeo, sf.beamMat); sf.beam.visible = false; sf.beam.renderOrder = 6; sf.beam.frustumCulled = false; scene.add(sf.beam);
      sf.beamMat2 = new THREE.MeshBasicMaterial({ color: 0xffc050, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      sf.beam2 = new THREE.Mesh(beamGeo, sf.beamMat2); sf.beam2.visible = false; sf.beam2.renderOrder = 5; sf.beam2.frustumCulled = false; scene.add(sf.beam2);
      sf.beamGlowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffe9a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      sf.glow = [];
      for (let i = 0; i < 4; i++) { const sp = new THREE.Sprite(sf.beamGlowMat); sp.visible = false; sp.renderOrder = 6; scene.add(sp); sf.glow.push(sp); }
      sf.impMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffe9b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      sf.imp = new THREE.Mesh(new THREE.CircleGeometry(1, 40), sf.impMat); sf.imp.rotation.x = -Math.PI / 2; sf.imp.visible = false; sf.imp.renderOrder = 3; scene.add(sf.imp);
      sf.scorchMat = new THREE.MeshBasicMaterial({ color: 0x0a0604, transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide });
      sf.scorch = new THREE.Mesh(new THREE.CircleGeometry(1, 40), sf.scorchMat); sf.scorch.rotation.x = -Math.PI / 2; sf.scorch.visible = false; sf.scorch.renderOrder = 1; scene.add(sf.scorch);
      // expanding ground ring-wave band: unit-uv strip geometry whose vertices are rewritten in place each frame
      sf.SEG = 96;
      const pos = new Float32Array((sf.SEG + 1) * 6), uv = new Float32Array((sf.SEG + 1) * 4), idx = [];
      sf.cos = new Float32Array(sf.SEG + 1); sf.sin = new Float32Array(sf.SEG + 1);
      for (let i = 0; i <= sf.SEG; i++) {
        const a = (i / sf.SEG) * Math.PI * 2;
        sf.cos[i] = Math.cos(a); sf.sin[i] = Math.sin(a);
        uv[i * 4] = 0; uv[i * 4 + 1] = 0.5; uv[i * 4 + 2] = 1; uv[i * 4 + 3] = 0.5;
        if (i < sf.SEG) { const a2 = i * 2, b2 = a2 + 1, c2 = a2 + 2, d2 = a2 + 3; idx.push(a2, b2, c2, b2, d2, c2); }
      }
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      wg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      wg.setIndex(idx);
      sf.waveMat = new THREE.MeshBasicMaterial({ map: ringBandTex, color: 0xffdf8e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      sf.wave = new THREE.Mesh(wg, sf.waveMat); sf.wave.visible = false; sf.wave.frustumCulled = false; sf.wave.renderOrder = 3; scene.add(sf.wave);
      const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true);
      sf.curMat = new THREE.MeshBasicMaterial({ map: beamTexV, color: 0xffe0a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      sf.curtain = new THREE.Mesh(cylGeo, sf.curMat); sf.curtain.visible = false; sf.curtain.frustumCulled = false; sf.curtain.renderOrder = 3; scene.add(sf.curtain);
      sf.light = new THREE.PointLight(0xffd67a, 0, 34, 2); sf.light.position.set(STAGE_X, 1.4, STAGE_Z); scene.add(sf.light);
      skyFx = sf;
    }

    /* --- golden beacon over the holy-blade pickup spot --- */
    if (!beacon) {
      const bg = new THREE.Group(); bg.position.set(HOLY_X, 0, HOLY_Z); scene.add(bg);
      const colMat = new THREE.MeshBasicMaterial({ map: beamTexV, color: 0xffd45a, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 7.5, 24, 1, true), colMat); col.position.y = 3.75; col.visible = false; bg.add(col);
      const discMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffd45a, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.9, 32), discMat); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; disc.visible = false; bg.add(disc);
      const torMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const tor = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.035, 8, 40), torMat); tor.rotation.x = Math.PI / 2; tor.position.y = 0.06; tor.visible = false; bg.add(tor);
      const sprMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffe9a0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const spr = new THREE.Sprite(sprMat); spr.position.y = 1.0; spr.scale.set(2.4, 2.4, 1); spr.visible = false; bg.add(spr);
      // the beacon's PointLight stays VISIBLE in the graph at all times (intensity 0 while hidden): toggling the parent
      // group would add/remove a point light and recompile every lit material in the arena right at the phase-2 blade spawn
      const lt = new THREE.PointLight(0xffd67a, 0, 11, 2); lt.position.y = 1.4; bg.add(lt);
      beacon = { group: bg, col: col, disc: disc, tor: tor, spr: spr, sprMat: sprMat, colMat: colMat, light: lt };
    }

    if (!FLOATS.length) {
      for (let i = 0; i < 6; i++) {
        const cv = document.createElement('canvas'); cv.width = 192; cv.height = 96;
        const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
        const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(m); sp.scale.set(1.9, 0.95, 1); sp.visible = false; sp.renderOrder = 8; scene.add(sp);
        FLOATS.push({ cv: cv, tex: tex, mat: m, sp: sp, on: false, t: 0, dur: 0.85, x: 0, y: 0, z: 0 });
      }
    }

    /* --- phase-2 world theatre: pooled DISTANT horizon mushroom-cloud bursts (3 slots, ~18 sprites total,
       no per-frame allocations) + one sky-flash DirectionalLight that stays in the scene at intensity 0
       (visible never toggled → stable light count). Each slot: 3 additive fire sprites (stem, cap, cap2),
       3 smoke sprites (stem, cap, cap2) and 1 hot flash sprite, spawned 170–260 m beyond the arena rim. --- */
    if (!DISTANT.length) {
      const mkD = (tex, add, col, ro) => {
        const m = new THREE.SpriteMaterial({ map: tex, color: col, transparent: true, opacity: 0, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(m); sp.visible = false; sp.renderOrder = ro; scene.add(sp);
        return { sp: sp, mat: m };
      };
      for (let i = 0; i < 3; i++) {
        DISTANT.push({
          on: false, t: 0, delay: 0, dur: 3.4, boomAt: 1.0, boomDone: true, flashed: false, seed: 0, ang: 0, rad: 200, s: 1, capY: 150, x: 0, z: 0,
          fire: [mkD(fireTex, true, 0xffb468, 2), mkD(fireTex, true, 0xffd894, 2), mkD(fireTex, true, 0xff8238, 2)],
          smoke: [mkD(smokeTex, false, 0x3c3430, 1), mkD(smokeTex, false, 0x2c2624, 1), mkD(smokeTex, false, 0x4a403a, 1)],
          flash: mkD(glowTex, true, 0xfff0d8, 3)
        });
      }
    }
    if (!distLight) {
      distLight = new THREE.DirectionalLight(0xff7a3a, 0);
      distLight.position.set(STAGE_X, 90, 0); distLight.target.position.set(STAGE_X, 1, 0);
      scene.add(distLight); scene.add(distLight.target);
      distLightT = 0;
    }
    buildBeakPool();
  }

  function spawnTelegraph(x, z, r, dmg, dur, kind, auth) {
    let s = null;
    for (let i = 0; i < SLOTS.length; i++) { if (!SLOTS[i].on) { s = SLOTS[i]; break; } }
    if (!s) { for (let i = 0; i < SLOTS.length; i++) { if (!s || SLOTS[i].t > s.t) s = SLOTS[i]; } }
    if (!s) return null;
    x = clamp(x, STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP); z = clamp(z, -ARENA_CLAMP, ARENA_CLAMP);
    s.on = true; s.auth = !!auth; s.sub = false; s.t = 0; s.dur = Math.max(0.2, dur); s.x = x; s.z = z; s.r = r; s.dmg = dmg; s.kind = kind;
    s.mesh.position.set(x, 0.05, z); s.mesh.visible = true;
    s.mesh.scale.set(r * 2, r * 2, 1);
    s.mesh.material.color.setHex(kind === 'stomp' ? 0xffd070 : 0xffb050);
    s.mesh.material.opacity = 0.5;
    return s;
  }
  function hideSlotNear(x, z) {
    for (let i = 0; i < SLOTS.length; i++) {
      const s = SLOTS[i];
      if (s.on && !s.auth && Math.abs(s.x - x) < 0.9 && Math.abs(s.z - z) < 0.9) { s.on = false; s.mesh.visible = false; }
    }
  }
  function clearSlots() {
    for (let i = 0; i < SLOTS.length; i++) { const s = SLOTS[i]; s.on = false; s.mesh.visible = false; }
  }
  function hideSkyFx() {
    if (!skyFx) return;
    skyFx.beam.visible = false; skyFx.beam2.visible = false;
    for (let i = 0; i < skyFx.glow.length; i++) skyFx.glow[i].visible = false;
    skyFx.imp.visible = false; skyFx.scorch.visible = false; skyFx.wave.visible = false; skyFx.curtain.visible = false;
    skyFx.light.intensity = 0;
    skyFx.beamMat.opacity = 0; skyFx.beamMat2.opacity = 0; skyFx.beamGlowMat.opacity = 0;
    skyFx.impMat.opacity = 0; skyFx.scorchMat.opacity = 0; skyFx.waveMat.opacity = 0; skyFx.curMat.opacity = 0;
  }
  function clearClouds() {
    for (let i = 0; i < CLOUDS.length; i++) {
      const c = CLOUDS[i]; if (!c.on) continue; c.on = false;
      for (let p = 0; p < c.fire.length; p++) { c.fire[p].sp.visible = false; c.fire[p].mat.opacity = 0; }
      for (let p = 0; p < c.smoke.length; p++) { c.smoke[p].sp.visible = false; c.smoke[p].mat.opacity = 0; }
      c.flash.visible = false; c.shock.visible = false;
    }
    for (let i = 0; i < GOLDS.length; i++) {
      const g2 = GOLDS[i]; g2.on = false;
      for (let p = 0; p < g2.parts.length; p++) { g2.parts[p].sp.visible = false; g2.parts[p].mat.opacity = 0; }
      g2.flash.visible = false;
    }
  }
  function clearDust() {
    for (let i = 0; i < DUST.length; i++) { const e = DUST[i]; e.on = false; e.sp.visible = false; e.mat.opacity = 0; }
  }
  function clearBooms() {
    for (let i = 0; i < BOOMS.length; i++) {
      const b = BOOMS[i]; b.on = false; b.ring.visible = false; b.core.visible = false;
      for (let p = 0; p < b.parts.length; p++) b.parts[p].sp.visible = false;
    }
    clearClouds();
    clearDust();
    clearDistant();
    QUAKE.t = 0; QUAKE.amp = 0;
    if (explLight) { explLight.intensity = 0; explLightT = 0; }
  }
  function clearFloats() {
    for (let i = 0; i < FLOATS.length; i++) { const f = FLOATS[i]; f.on = false; f.sp.visible = false; }
  }
  function clearDistant() {
    for (let i = 0; i < DISTANT.length; i++) {
      const e = DISTANT[i]; e.on = false; e.t = 0; e.flashed = false; e.boomDone = true;
      for (let j = 0; j < e.fire.length; j++) { e.fire[j].sp.visible = false; e.fire[j].mat.opacity = 0; }
      for (let j = 0; j < e.smoke.length; j++) { e.smoke[j].sp.visible = false; e.smoke[j].mat.opacity = 0; }
      e.flash.sp.visible = false; e.flash.mat.opacity = 0;
    }
    if (distLight) distLight.intensity = 0;
    distLightT = 0;
  }
  function distantActive() {
    let n = 0;
    for (let i = 0; i < DISTANT.length; i++) if (DISTANT[i].on) n++;
    return n;
  }

  /* ================= BEAK SPIKES: pooled ground-erupting ostrich beaks =================
     Shared materials/geometries across the pool (one ivory/horn/plume/soil Standard material and four
     cone geometries total); only the telegraph ring material is per-spike (its opacity/colour animates
     independently), exactly like the SLOTS decals. Spike groups sit buried (BEAK_BURY_Y) until eruption. */
  function buildBeakPool() {
    if (beakGroup || BEAKS.length) return;
    fxTextures();
    const g = new THREE.Group(); g.name = 'prophet-beaks'; scene.add(g); beakGroup = g;
    const ivoryM = new THREE.MeshStandardMaterial({ color: 0xe9ddc2, roughness: 0.5, metalness: 0.02, envMapIntensity: 0.45 });
    const hornM = new THREE.MeshStandardMaterial({ color: 0xa08b6d, roughness: 0.58, metalness: 0.02, envMapIntensity: 0.35 });
    const plumeM = new THREE.MeshStandardMaterial({ color: 0xff7a22, roughness: 0.7, metalness: 0.0, emissive: 0x7a2c00, emissiveIntensity: 0.55, envMapIntensity: 0.2 });
    const soilM = new THREE.MeshStandardMaterial({ color: 0x2a211c, roughness: 0.95, metalness: 0.02, envMapIntensity: 0.12 });
    const moundGeo = new THREE.ConeGeometry(0.62, 0.5, 8);
    const beakGeo = new THREE.ConeGeometry(0.30, 1.85, 9);
    const tipGeo = new THREE.ConeGeometry(0.15, 0.85, 8);
    const plumeGeo = new THREE.ConeGeometry(0.09, 0.55, 6);
    const ringPlane = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 14; i++) {
      const grp = new THREE.Group(); grp.visible = false; grp.position.set(STAGE_X, BEAK_BURY_Y - 4, 0); g.add(grp);
      const mound = new THREE.Mesh(moundGeo, soilM); mound.position.y = 0.22; grp.add(mound);
      const beak = new THREE.Mesh(beakGeo, ivoryM); beak.position.set(0, 1.08, 0); beak.rotation.z = 0.22; grp.add(beak);
      const tip = new THREE.Mesh(tipGeo, hornM); tip.position.set(0.28, 1.95, 0); tip.rotation.z = 0.85; grp.add(tip);
      for (let p = 0; p < 3; p++) {
        const pl = new THREE.Mesh(plumeGeo, plumeM);
        const a = (p / 3) * Math.PI * 2 + 0.5;
        pl.position.set(Math.cos(a) * 0.34, 0.52, Math.sin(a) * 0.34);
        pl.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        grp.add(pl);
      }
      const ringMat = new THREE.MeshBasicMaterial({ map: teleTex, color: 0xffa040, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(ringPlane, ringMat); ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 2; scene.add(ring);
      BEAKS.push({ on: false, x: 0, z: 0, delay: 0, r: BEAK_R, dmg: 0, hitDone: false, erupted: false, group: grp, ring: ring, ringMat: ringMat });
    }
    bossNorm(g);
  }
  function spawnBeakFormation(points, dmg, dur, auth) {
    if (!points || !points.length || BEAK_CAST.active) return false;
    buildBeakPool();
    let used = 0;
    for (let pi = 0; pi < points.length; pi++) {
      const p = points[pi]; if (!p) continue;
      let e = null;
      for (let i = 0; i < BEAKS.length; i++) if (!BEAKS[i].on) { e = BEAKS[i]; break; }
      if (!e) break;
      const x = clamp(num(p.x, STAGE_X), STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP);
      const z = clamp(num(p.z, 0), -ARENA_CLAMP, ARENA_CLAMP);
      e.on = true; e.x = x; e.z = z; e.delay = Math.max(0, num(p.t, 0)); e.r = BEAK_R;
      e.dmg = Math.max(1, Math.round(num(dmg, 18))); e.hitDone = false; e.erupted = false;
      e.group.position.set(x, BEAK_BURY_Y, z); e.group.rotation.y = sr() * 6.28; e.group.visible = false;
      e.ring.position.set(x, 0.06, z); e.ring.visible = true;
      e.ringMat.color.setHex(0xffa040); e.ringMat.opacity = 0.6;
      const rs = BEAK_R * 2 * 1.18; e.ring.scale.set(rs, rs, 1);
      used++;
    }
    if (!used) return false;
    BEAK_CAST.active = true; BEAK_CAST.t = 0; BEAK_CAST.dur = clamp(num(dur, BEAK_TELE), 0.4, 2.0);
    BEAK_CAST.dmg = Math.max(1, Math.round(num(dmg, 18))); BEAK_CAST.auth = !!auth;
    BEAK_CAST.shook = false; BEAK_CAST.sfx2 = false; BEAK_CAST.hitAt = -9; BEAK_CAST.n = used;
    bossSfx('beak', 0.95);
    if (typeof showToast === 'function') showToast('BEAKS — JUMP!', true);
    return true;
  }
  function clearBeaks() {
    BEAK_CAST.active = false; BEAK_CAST.t = 0; BEAK_CAST.shook = false; BEAK_CAST.sfx2 = false; BEAK_CAST.n = 0;
    for (let i = 0; i < BEAKS.length; i++) {
      const e = BEAKS[i];
      e.on = false; e.group.visible = false; e.ring.visible = false;
      e.ringMat.color.setHex(0xffa040); e.ringMat.opacity = 0.6;
    }
  }
  function beakHitTest(e) {
    if (!B.active || B.dead || B.over) return;
    if (typeof FIGHT === 'undefined' || FIGHT.dead || FIGHT.downed || B.defeatT > 0) return;
    if (B.t - BEAK_CAST.hitAt < 0.35) return;                 // one fair hit per cast burst
    const dx = player.x - e.x, dz = player.z - e.z;
    if (dx * dx + dz * dz > e.r * e.r) return;
    if (player.y > BEAK_JUMP_Y) return;                      // feet above the spike base: jump-dodge
    BEAK_CAST.hitAt = B.t;
    bossHurtLocal(e.dmg, e.x, e.z, true);                    // knockback from the spike; roll i-frames inside
  }
  function updateBeaks(dt) {
    if (!BEAK_CAST.active) return;
    if (!B.active || B.dead || B.over) { clearBeaks(); return; }
    BEAK_CAST.t += dt;
    const ct = BEAK_CAST.t, tele = BEAK_CAST.dur;
    let anyOn = false;
    for (let i = 0; i < BEAKS.length; i++) {
      const e = BEAKS[i]; if (!e.on) continue;
      anyOn = true;
      const eruptAt = tele + e.delay;
      if (ct < eruptAt) {
        const k = clamp(ct / Math.max(0.2, tele), 0, 1);
        const pulse = 0.5 + 0.5 * Math.sin(ct * (10 + k * 20) + e.delay * 13);
        const rs = e.r * 2 * (1.18 - 0.18 * k + 0.04 * pulse);
        e.ring.scale.set(rs, rs, 1);
        e.ringMat.opacity = clamp(0.45 + 0.35 * k + 0.2 * pulse, 0, 1);
        if (k > 0.82) e.ringMat.color.setHex(0xff5420);
        continue;
      }
      if (!e.erupted) {
        e.erupted = true; e.group.visible = true;
        e.ringMat.color.setHex(0xffd070); e.ringMat.opacity = 0.85;
        triggerDust(e.x, e.z, 1.15, 0.85, false);
        if (!BEAK_CAST.shook) {
          BEAK_CAST.shook = true;
          camShake = Math.min(SHAKE_CAP, Math.max(camShake, 1.5));
          addQuake(1.15, 0.5);
          if (explLight) { explLight.position.set(e.x, 2.2, e.z); explLight.intensity = Math.max(explLight.intensity, 10); explLightT = 0.4; }
        }
        if (!BEAK_CAST.sfx2) { BEAK_CAST.sfx2 = true; bossSfx('spike', 0.85); }
      }
      const er = ct - eruptAt;
      if (er < BEAK_RISE) {
        const k = er / BEAK_RISE, e2 = 1 - (1 - k) * (1 - k);
        e.group.position.y = BEAK_BURY_Y * (1 - e2);
        if (k >= 0.55 && !e.hitDone) { e.hitDone = true; beakHitTest(e); }
      } else if (er < BEAK_RISE + BEAK_HOLD) {
        e.group.position.y = 0;
        if (!e.hitDone) { e.hitDone = true; beakHitTest(e); }
      } else if (er < BEAK_RISE + BEAK_HOLD + BEAK_RETRACT) {
        const k = (er - BEAK_RISE - BEAK_HOLD) / BEAK_RETRACT;
        e.group.position.y = BEAK_BURY_Y * k * k;
        e.ringMat.opacity = 0.85 * (1 - k);
      } else {
        e.on = false; e.group.visible = false; e.ring.visible = false;
        continue;
      }
    }
    if (!anyOn) BEAK_CAST.active = false;
  }
  function beakFormationPoints(tx, tz, p2) {
    const pts = [];
    tx = clamp(tx, STAGE_X - 15, STAGE_X + 15); tz = clamp(tz, -15, 15);
    if (p2) {
      /* crown ring around the cast position with one safe gap (the missing spike reads as the escape) */
      const R = 3.3, gapA = Math.random() * Math.PI * 2;
      for (let i = 1; i < 8; i++) {
        const a = gapA + (i / 8) * Math.PI * 2;
        pts.push({
          x: +clamp(tx + Math.cos(a) * R, STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP).toFixed(2),
          z: +clamp(tz + Math.sin(a) * R, -ARENA_CLAMP, ARENA_CLAMP).toFixed(2),
          t: +((i - 1) * 0.09).toFixed(2)
        });
      }
    } else {
      /* phase-1 fan: a 6-point row perpendicular to boss->target, biased onto the cast position,
         erupting nearest-boss first */
      let dx = tx - B.x, dz = tz - B.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const px = -dz, pz = dx, n = 6, spacing = 1.55, raw = [];
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * spacing + (Math.random() - 0.5) * 0.5;
        const x = clamp(tx + px * off, STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP);
        const z = clamp(tz + pz * off, -ARENA_CLAMP, ARENA_CLAMP);
        raw.push({ x: +x.toFixed(2), z: +z.toFixed(2), _d: Math.hypot(x - B.x, z - B.z) });
      }
      raw.sort(function (a, b) { return a._d - b._d; });
      for (let i = 0; i < raw.length; i++) pts.push({ x: raw[i].x, z: raw[i].z, t: +(i * 0.085).toFixed(2) });
    }
    return pts;
  }

  /* ---------- earthquake: instant kick + rolling rumble tail (additive into camShake, hard-capped) ---------- */
  function addQuake(amp, dur) {
    const a = clamp(num(amp, 1), 0, QUAKE_CAP), d = clamp(num(dur, 0.7), 0.2, 1.2);
    // fold whatever is left of the running tail into the new amplitude, capped
    let cur = 0;
    if (QUAKE.t > 0 && QUAKE.dur > 0) { const k = QUAKE.t / QUAKE.dur; cur = QUAKE.amp * k * k; }
    const nd = Math.max(QUAKE.t, d);
    QUAKE.dur = nd; QUAKE.t = nd;
    QUAKE.amp = Math.min(QUAKE_CAP, cur + a);
  }
  function updateQuake(dt) {
    if (QUAKE.t <= 0) return;
    QUAKE.t = Math.max(0, QUAKE.t - dt);
    const k = QUAKE.dur > 0 ? QUAKE.t / QUAKE.dur : 0;
    const kk = k * k;                                    // quadratic decay → long rolling tail that dies out
    const roll = 0.78 + 0.22 * Math.sin(B.t * 33.0 + Math.sin(B.t * 12.7) * 0.6);
    // camShake itself decays at 8/s in the player update, so feeding it each frame keeps the ground rolling
    camShake = Math.min(SHAKE_CAP, camShake + QUAKE.amp * kk * roll * QUAKE_FEED * dt);
    if (QUAKE.t <= 0) { QUAKE.amp = 0; QUAKE.dur = 0; }
  }

  /* ---------- phase-2 WORLD THEATRE: red sky palette lerp ---------- */
  /* k = 0 phase-1 look, k = 1 enraged blood-red look. All colours are pre-allocated THREE.Color objects;
     only a handful of copy/lerp writes per call, no allocations. */
  function applyRed(k) {
    const P = stageAnim.pal; if (!P) return;
    const t = k < 0 ? 0 : k > 1 ? 1 : k;
    // sky dome: multiply tint toward red + additive blood-red horizon dome fades in
    P.skyMat.color.setRGB(1 - 0.06 * t, 1 - 0.46 * t, 1 - 0.54 * t);
    P.redSkyMat.opacity = 0.74 * t;
    // blood moon: crimson, bigger, with a glowing red halo
    P.moonMat.color.copy(P.moonBase).lerp(P.moonRed, t);
    P.moonMat.opacity = 0.92 + 0.08 * t;
    const ms = 36 * (1 + 0.5 * t); P.moon.scale.set(ms, ms, 1);
    P.moonGlowMat.opacity = 0.62 * t;
    const gs = 36 + 78 * t; P.moonGlow.scale.set(gs, gs, 1);
    // stage lighting: hemi / ambient / key / rim pushed warm red (characters stay readable)
    P.hemi.color.copy(P.base.hemiSky).lerp(P.red.hemiSky, t);
    P.hemi.groundColor.copy(P.base.hemiGround).lerp(P.red.hemiGround, t);
    P.hemi.intensity = 0.62 + 0.12 * t;
    P.amb.color.copy(P.base.amb).lerp(P.red.amb, t);
    P.amb.intensity = 0.10 + 0.25 * t;
    P.key.color.copy(P.base.key).lerp(P.red.key, t);
    P.key.intensity = 1.25 + 0.22 * t;
    P.rim.color.copy(P.base.rim).lerp(P.red.rim, t);
    P.rim.intensity = 0.40 + 0.26 * t;
    P.floorMat.emissive.copy(P.base.floorE).lerp(P.red.floorE, t);
    // stage fog / background: deep blood red (#3a0a08)
    if (B.envSet && scene.fog) {
      scene.fog.color.copy(P.base.fog).lerp(P.red.fog, t);
      scene.fog.density = 0.0105 + 0.0022 * t;
      if (scene.background && scene.background.isColor) scene.background.copy(P.base.bg).lerp(P.red.bg, t);
    }
  }

  /* ---------- phase-2 WORLD THEATRE: continuous earthquakes (moderate, capped) ---------- */
  function doTremor() {
    const amp = srr(1.05, 1.5), dur = srr(0.68, 0.86);
    addQuake(amp, dur);
    camShake = Math.min(SHAKE_CAP, Math.max(camShake, srr(1.0, 1.3)));
    bossSfx('quake', srr(0.75, 0.95));
    // small dust puffs rising from the arena floor
    for (let i = 0; i < 5; i++) {
      const e = dustNext(); if (!e) break;
      const a = sr() * Math.PI * 2, rr = 2 + sr() * 15;
      e.on = true; e.mode = 3; e.t = 0; e.delay = sr() * 0.12; e.dur = 0.95 + sr() * 0.5;
      e.x = clamp(STAGE_X + Math.cos(a) * rr, STAGE_X - 16.5, STAGE_X + 16.5);
      e.z = clamp(Math.sin(a) * rr, -16.5, 16.5);
      e.y = 0.18 + sr() * 0.12;
      e.vx = (sr() - 0.5) * 0.5; e.vy = 0.55 + sr() * 0.5; e.vz = (sr() - 0.5) * 0.5;
      e.sz = 0.55 + sr() * 0.45; e.grow = 1.3 + sr() * 0.5; e.op = 0.28 + sr() * 0.12;
      e.mat.color.setRGB(0.56 + sr() * 0.08, 0.48 + sr() * 0.07, 0.41 + sr() * 0.06);
      e.sp.scale.set(e.sz, e.sz * 0.85, 1); e.sp.position.set(e.x, e.y, e.z); e.sp.visible = true; e.mat.opacity = 0;
    }
  }

  /* ---------- phase-2 WORLD THEATRE: huge distant horizon mushroom-cloud bursts ---------- */
  function spawnDistant(delay, ang, rad, sc) {
    if (!DISTANT.length) return null;
    let e = null, old = null;
    for (let i = 0; i < DISTANT.length; i++) {
      if (!DISTANT[i].on) { e = DISTANT[i]; break; }
      if (!old || DISTANT[i].t > old.t) old = DISTANT[i];
    }
    if (!e) e = old;
    e.on = true; e.delay = Math.max(0, num(delay, 0)); e.t = -e.delay;
    e.dur = 3.4 + Math.random() * 0.5;
    e.ang = ang === undefined ? Math.random() * Math.PI * 2 : ang;
    e.rad = rad === undefined ? 170 + Math.random() * 90 : rad;
    e.s = sc === undefined ? 0.85 + Math.random() * 0.55 : sc;
    e.capY = (120 + Math.random() * 46) * e.s;
    e.x = STAGE_X + Math.cos(e.ang) * e.rad; e.z = Math.sin(e.ang) * e.rad;
    e.boomAt = 0.55 + e.rad / 420;                       // seconds after the burst becomes visible (delayed sound)
    e.boomDone = false; e.flashed = false; e.seed = Math.random() * 6.3;
    for (let i = 0; i < e.fire.length; i++) { e.fire[i].mat.opacity = 0; e.fire[i].sp.visible = false; }
    for (let i = 0; i < e.smoke.length; i++) { e.smoke[i].mat.opacity = 0; e.smoke[i].sp.visible = false; }
    e.flash.mat.opacity = 0; e.flash.sp.visible = false;
    B.distN++;
    return e;
  }
  function flashDistant(e) {
    // brief sky flash: one pre-existing directional light spikes warm orange from the burst's bearing
    distLightT = 0.5;
    if (distLight) {
      distLight.intensity = 2.0 + Math.random() * 0.9;
      distLight.position.set(STAGE_X + Math.cos(e.ang) * 90, 70, Math.sin(e.ang) * 90);
      distLight.color.setRGB(1, 0.5 + Math.random() * 0.14, 0.3);
    }
  }
  function updateDistant(dt) {
    for (let di = 0; di < DISTANT.length; di++) {
      const e = DISTANT[di]; if (!e.on) continue;
      e.t += dt;
      if (e.t < 0) continue;
      if (!e.flashed) { e.flashed = true; flashDistant(e); }
      if (!e.boomDone && e.t >= e.boomAt) { e.boomDone = true; bossSfx('distant', 0.75 + Math.random() * 0.2); }
      const t = e.t;
      if (t >= e.dur) {
        e.on = false;
        for (let i = 0; i < e.fire.length; i++) { e.fire[i].sp.visible = false; e.fire[i].mat.opacity = 0; }
        for (let i = 0; i < e.smoke.length; i++) { e.smoke[i].sp.visible = false; e.smoke[i].mat.opacity = 0; }
        e.flash.sp.visible = false; e.flash.mat.opacity = 0;
        continue;
      }
      const S = e.s, capY = e.capY;
      const rise = Math.min(1, t / 1.15), er = 1 - (1 - rise) * (1 - rise);
      const fadeIn = Math.min(1, t / 0.08);
      const fadeOut = 1 - clamp((t - 1.65) / (e.dur - 1.65), 0, 1);
      const op = fadeIn * fadeOut;
      const cy = capY * (0.58 + 0.42 * er) + t * 5 * S;                 // cap keeps climbing slowly
      const cx = e.x + Math.sin(t * 0.7 + e.seed) * 4 * S;
      // fire: tall bright stem + blooming cap + offset cap lobe
      const sp0 = e.fire[0].sp, sp1 = e.fire[1].sp, sp2 = e.fire[2].sp;
      sp0.visible = sp1.visible = sp2.visible = true;
      sp0.position.set(e.x, cy * 0.38, e.z); sp0.scale.set(26 * S, cy * 0.78, 1);
      e.fire[0].mat.opacity = op * 0.82 * Math.min(1, t / 0.12);
      const cs = 0.3 + 0.7 * er;
      sp1.position.set(cx, cy, e.z); sp1.scale.set(92 * S * cs, 74 * S * cs, 1);
      e.fire[1].mat.opacity = op * (1 - 0.5 * clamp((t - 0.3) / 1.1, 0, 1));
      sp2.position.set(cx + 30 * S * er, cy * 0.94, e.z + 14 * S * er); sp2.scale.set(64 * S * cs, 52 * S * cs, 1);
      e.fire[2].mat.opacity = op * 0.68 * (1 - 0.35 * clamp((t - 0.3) / 1.1, 0, 1));
      // smoke: stem column + massive cap + side lobe
      const m0 = e.smoke[0].sp, m1 = e.smoke[1].sp, m2 = e.smoke[2].sp;
      m0.visible = m1.visible = m2.visible = true;
      m0.position.set(e.x, cy * 0.42, e.z); m0.scale.set(34 * S, cy * 0.9, 1);
      e.smoke[0].mat.opacity = op * 0.5;
      m1.position.set(cx, cy * 1.05, e.z); m1.scale.set(126 * S * cs, 88 * S * cs, 1);
      e.smoke[1].mat.opacity = op * 0.6;
      m2.position.set(cx - 34 * S * er, cy * 0.98, e.z - 12 * S); m2.scale.set(82 * S * cs, 62 * S * cs, 1);
      e.smoke[2].mat.opacity = op * 0.48;
      // hot flash at detonation
      const fs = e.flash.sp;
      fs.visible = true; fs.position.set(e.x, cy * 0.42, e.z);
      const fSc = (190 + 320 * Math.min(1, t / 0.3)) * S;
      fs.scale.set(fSc, fSc, 1);
      e.flash.mat.opacity = Math.max(0, 1 - t / 0.2) * fadeIn;
    }
    if (distLightT > 0) {
      distLightT -= dt;
      if (distLight) {
        if (distLightT <= 0) { distLight.intensity = 0; distLightT = 0; }
        else distLight.intensity *= Math.pow(0.04, dt);
      }
    }
  }

  /* ---------- dust kick-up (pooled sprites; no per-frame allocations) ---------- */
  function dustNext() {
    if (!DUST.length) return null;
    const e = DUST[dustIdx++ % DUST.length];
    return e;
  }
  function triggerDust(x, z, r, vis, big) {
    if (!DUST.length) return;
    const v = (typeof vis === 'number' && vis > 0.3) ? Math.min(2.0, vis) : 1;
    const nuke = v > 1.2;
    const rr = r * v;
    const nRoll = nuke ? 7 : (big ? 4 : 2);              // ground clouds rolling out from the blast
    const nFall = nuke ? 5 : (big ? 3 : 1);              // dust / debris falling from the air
    const nHaze = nuke ? 4 : (big ? 2 : 1);              // lingering low haze near the ground
    for (let i = 0; i < nRoll; i++) {
      const e = dustNext(); if (!e) break;
      const a = (i / nRoll) * Math.PI * 2 + sr() * 0.7;
      const d0 = rr * (0.18 + sr() * 0.30), spd = rr * (0.9 + sr() * 0.9);
      e.on = true; e.mode = 0; e.t = 0; e.delay = 0; e.dur = 0.85 + sr() * 0.45;
      e.x = x + Math.cos(a) * d0; e.y = 0.30 + sr() * 0.32; e.z = z + Math.sin(a) * d0;
      e.vx = Math.cos(a) * spd; e.vy = 0.25 + sr() * 0.45; e.vz = Math.sin(a) * spd;
      e.sz = rr * (0.44 + sr() * 0.30); e.grow = 1.5 + sr() * 0.6; e.op = 0.46 + sr() * 0.16;
      e.mat.color.setRGB(0.58 + sr() * 0.1, 0.51 + sr() * 0.08, 0.43 + sr() * 0.07);
      e.sp.scale.set(e.sz, e.sz * 0.82, 1); e.sp.position.set(e.x, e.y, e.z); e.sp.visible = true; e.mat.opacity = 0;
    }
    for (let i = 0; i < nFall; i++) {
      const e = dustNext(); if (!e) break;
      const a = sr() * Math.PI * 2, dd = rr * (0.15 + sr() * 0.95);
      e.on = true; e.mode = 1; e.t = 0; e.delay = 0.05 + sr() * 0.3; e.dur = 0.85 + sr() * 0.4;
      e.x = x + Math.cos(a) * dd; e.y = 4.5 + sr() * 5.0; e.z = z + Math.sin(a) * dd;
      e.vx = (sr() - 0.5) * 1.8; e.vy = -0.6 - sr() * 1.2; e.vz = (sr() - 0.5) * 1.8;
      e.sz = 0.16 + sr() * 0.26; e.grow = 0.45; e.op = 0.62;
      e.mat.color.setRGB(0.40 + sr() * 0.1, 0.35 + sr() * 0.08, 0.30 + sr() * 0.06);
      e.sp.scale.set(e.sz, e.sz, 1); e.sp.position.set(e.x, e.y, e.z); e.sp.visible = true; e.mat.opacity = 0;
    }
    for (let i = 0; i < nHaze; i++) {
      const e = dustNext(); if (!e) break;
      const a = sr() * Math.PI * 2, dd = rr * (0.10 + sr() * 0.55);
      e.on = true; e.mode = 2; e.t = 0; e.delay = 0.05 + sr() * 0.25; e.dur = 1.15 + sr() * 0.35;
      e.x = x + Math.cos(a) * dd; e.y = 0.34 + sr() * 0.30; e.z = z + Math.sin(a) * dd;
      e.vx = Math.cos(a) * 0.3; e.vy = 0.10 + sr() * 0.1; e.vz = Math.sin(a) * 0.3;
      e.sz = rr * (0.58 + sr() * 0.30); e.grow = 1.5 + sr() * 0.5; e.op = 0.30 + sr() * 0.12;
      e.mat.color.setRGB(0.54 + sr() * 0.08, 0.47 + sr() * 0.07, 0.40 + sr() * 0.06);
      e.sp.scale.set(e.sz, e.sz * 0.8, 1); e.sp.position.set(e.x, e.y, e.z); e.sp.visible = true; e.mat.opacity = 0;
    }
  }
  function updateDust(dt) {
    for (let i = 0; i < DUST.length; i++) {
      const e = DUST[i]; if (!e.on) continue;
      if (e.delay > 0) { e.delay -= dt; if (e.delay > 0) continue; }
      e.t += dt; const k = e.t / e.dur;
      if (k >= 1) { e.on = false; e.sp.visible = false; e.mat.opacity = 0; continue; }
      const sp = e.sp;
      if (e.mode === 0) {
        // rolling ground dust: blasts outward fast, decelerates, billows up and widens
        const f = 1 - k * 0.72;
        e.x += e.vx * dt * f; e.y += e.vy * dt; e.z += e.vz * dt * f;
        const eo = 1 - (1 - k) * (1 - k);
        const s = e.sz * (1 + e.grow * eo);
        sp.scale.set(s, s * 0.82, 1);
        e.mat.opacity = e.op * Math.min(1, e.t / 0.07) * Math.pow(1 - k, 1.5);
      } else if (e.mode === 1) {
        // debris / dust falling from the air above the blast
        e.vy -= 6.5 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
        if (e.y < 0.20) { e.y = 0.20; e.vy = 0; e.vx *= 0.4; e.vz *= 0.4; }
        const s = e.sz * (1 + e.grow * k);
        sp.scale.set(s, s, 1);
        e.mat.opacity = e.op * Math.min(1, e.t / 0.05) * (1 - k * k);
      } else if (e.mode === 2) {
        // lingering low haze: drifts slowly, swells, fades over ~1–1.5 s
        e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
        const eo = 1 - Math.pow(1 - k, 1.6);
        const s = e.sz * (1 + e.grow * eo);
        sp.scale.set(s, s * 0.8, 1);
        e.mat.opacity = e.op * Math.min(1, e.t / 0.22) * (1 - k);
      } else {
        // mode 3: rising tremor puff from the ground (phase-2 continuous earthquakes)
        e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
        const eo = 1 - Math.pow(1 - k, 1.5);
        const s = e.sz * (1 + e.grow * eo);
        sp.scale.set(s, s * 0.85, 1);
        e.mat.opacity = e.op * Math.min(1, e.t / 0.14) * Math.pow(1 - k, 1.35);
      }
      sp.position.set(e.x, e.y, e.z);
    }
  }

  /* vis: VISUAL scale (1 = phase 1 / normal, NUKE_VIS / NUKE_VIS_SUB = phase-2 nukes). The damage radius passed
     to hitLocalInRadius is always the un-scaled r, so the extra size is cosmetic and stays dodgeable. */
  function triggerExplosion(x, z, r, big, vis) {
    if (!BOOMS.length) return;
    const v = (typeof vis === 'number' && vis > 0.3) ? Math.min(2.2, vis) : 1;
    const vr = r * v;                                    // visual radius
    const nuke = !!big && v > 1.2;
    let b = null, old = null;
    for (let i = 0; i < BOOMS.length; i++) {
      const e = BOOMS[i];
      if (!e.on) { b = e; break; }
      if (!old || e.t > old.t) old = e;
    }
    if (!b) b = old;
    b.on = true; b.t = 0; b.x = x; b.z = z; b.r = vr; b.big = !!big; b.vis = v; b.dur = big ? (nuke ? 1.0 : 0.85) : 0.55;
    b.ring.visible = true; b.ring.position.set(x, 0.07, z); b.ring.scale.set(vr * 0.35, vr * 0.35, 1);
    b.ringMat.color.setHex(big ? (nuke ? 0xffb060 : 0xff9a40) : 0xffc070); b.ringMat.opacity = 0.95;
    const coreY = (big ? 1.6 : 0.9) * (0.7 + 0.3 * v);
    b.core.visible = true; b.core.position.set(x, coreY, z); b.coreMat.color.setHex(0xfff0c0); b.coreMat.opacity = 1;
    const n = big ? 10 : 6, pv = 0.75 + 0.25 * v;
    for (let p = 0; p < b.parts.length; p++) {
      const q = b.parts[p];
      if (p < n) {
        const a = (p / n) * Math.PI * 2 + Math.random() * 0.5;
        const sp = ((big ? 3.4 : 2.0) + Math.random() * 3.4) * pv;
        q.x = x + (Math.random() - 0.5) * 0.7 * v; q.y = 0.35 + Math.random() * 1.2; q.z = z + (Math.random() - 0.5) * 0.7 * v;
        q.vx = Math.cos(a) * sp * (big ? 1.15 : 0.85); q.vz = Math.sin(a) * sp * (big ? 1.15 : 0.85);
        q.vy = 2.2 + Math.random() * (big ? 5.6 : 3.2);
        q.sz = ((big ? 0.55 : 0.36) + Math.random() * 0.5) * v;
        q.mat.opacity = 1; q.sp.visible = true; q.sp.position.set(q.x, q.y, q.z); q.sp.scale.set(q.sz, q.sz, 1);
      } else q.sp.visible = false;
    }
    const pd = Math.hypot(player.x - x, player.z - z);
    camShake = Math.max(camShake, clamp((big ? (nuke ? 4.6 : 3.2) : 2.1) * (1 - pd / (nuke ? 34 : 28)), 0, nuke ? 3.4 : 2.6));
    // earthquake: a rolling rumble tail after the kick (bigger + longer for phase-2 nukes)
    addQuake(nuke ? 2.9 : (big ? 1.4 : 0.6), nuke ? 0.86 : (big ? 0.68 : 0.5));
    if (explLight) { explLight.position.set(x, big ? 3.2 : 2.0, z); explLight.intensity = Math.max(explLight.intensity, nuke ? 20 : big ? 14 : 6.5); explLightT = nuke ? 0.6 : 0.45; }
    triggerMushroom(x, z, big ? vr : vr * 0.72, v);
    triggerDust(x, z, big ? r : r * 0.7, big ? v : v * 0.8, !!big);
    bossSfx('explosion', big ? 1 : 0.6);
  }

  /* ---------- mushroom-cloud explosion (pooled; no per-frame allocations) ---------- */
  function triggerMushroom(x, z, r, vis) {
    if (!CLOUDS.length) return;
    let c = null, old = null;
    for (let i = 0; i < CLOUDS.length; i++) {
      const e = CLOUDS[i];
      if (!e.on) { c = e; break; }
      if (!old || e.t > old.t) old = e;
    }
    if (!c) c = old;
    c.on = true; c.t = 0; c.x = x; c.z = z; c.r = r;
    c.vis = (typeof vis === 'number' && vis > 0.3) ? Math.min(2.2, vis) : 1;
    c.nuke = c.vis > 1.2;
    c.dur = clamp((0.95 + 0.12 * r) * (c.nuke ? 1.16 : 1), 0.9, 1.8);   // smoke lingers 0.9–1.4 s (nuke ~1.6 s)
    c.seed = Math.random() * 6.3;
    for (let i = 0; i < c.fire.length; i++) { c.fire[i].sp.visible = true; c.fire[i].mat.opacity = 0; }
    for (let i = 0; i < c.smoke.length; i++) { c.smoke[i].sp.visible = true; c.smoke[i].mat.opacity = 0; }
    c.flash.visible = true; c.flashMat.opacity = 1;
    c.flash.position.set(x, 1.0, z); c.flash.scale.set(r * 2.6, r * 2.6, 1);
    c.shock.visible = true; c.shock.position.set(x, 0.055, z); c.shockMat.opacity = 0.9;
    c.shock.scale.set(r * 0.45, r * 0.45, 1);
  }
  function updateClouds(dt) {
    for (let ci = 0; ci < CLOUDS.length; ci++) {
      const c = CLOUDS[ci]; if (!c.on) continue;
      c.t += dt; const t = c.t, dur = c.dur;
      if (t >= dur) {
        c.on = false;
        for (let i = 0; i < c.fire.length; i++) { c.fire[i].sp.visible = false; c.fire[i].mat.opacity = 0; }
        for (let i = 0; i < c.smoke.length; i++) { c.smoke[i].sp.visible = false; c.smoke[i].mat.opacity = 0; }
        c.flash.visible = false; c.shock.visible = false;
        continue;
      }
      const r = c.r, k = t / dur, nuke = !!c.nuke;
      const up = Math.min(1, t / 0.42), rise = 1 - (1 - up) * (1 - up);
      const capH = (1.05 + 0.35 * r * rise) * (nuke ? 1.05 : 1);                  // cap centre rises to ~1.85 m at r=2.3
      const fireLife = 0.58 * (nuke ? c.vis : 1);                                // nuke fire burns ~1.5× longer
      const fOp = Math.min(1, t / 0.045) * Math.max(0, 1 - Math.max(0, t - 0.10) / fireLife);
      const sIn = Math.min(1, t / 0.12), sFade = Math.max(0, 1 - Math.max(0, t - 0.32) / (dur - 0.32));
      const sOp = (nuke ? 0.72 : 0.62) * sIn * sFade * sFade;
      // hot-white flash sphere sprite (nukes: bigger + brighter for longer)
      const fl = Math.min(1, t / 0.10);
      c.flashMat.opacity = Math.max(0, 1 - t / (nuke ? 0.19 : 0.13));
      const fs = r * (2.6 + 1.6 * fl) * (nuke ? 1.08 : 1);
      c.flash.scale.set(fs, fs, 1);
      // fire sprites: narrow bright stem column + rolling cap blooming up and out
      for (let i = 0; i < c.fire.length; i++) {
        const f = c.fire[i], sp = f.sp;
        if (fOp <= 0.002) { if (sp.visible) sp.visible = false; f.mat.opacity = 0; continue; }
        if (!sp.visible) sp.visible = true;
        if (!f.cap) {
          const u = f.i / 3;
          const yy = 0.3 + (capH - 0.25) * u + 0.15 * rise * u;
          const wob = 0.14 * Math.sin(t * 17 + f.i * 1.7 + c.seed);
          sp.position.set(c.x + wob, yy, c.z + wob * 0.6);
          const sc = r * (0.40 - 0.055 * f.i) * (0.75 + 0.55 * rise);
          sp.scale.set(sc, sc * 1.25, 1);
          f.mat.opacity = fOp * (0.95 - 0.08 * f.i);
          f.mat.color.setRGB(1, 0.86 - 0.10 * (1 - u), 0.62 - 0.20 * (1 - u));
        } else {
          const top = f.i === 0;
          const rad = top ? 0 : r * (0.10 + 0.21 * rise);
          const ang = f.ang + c.seed + t * 0.5;
          const yy = capH + (top ? r * 0.10 : r * 0.05 * Math.sin(f.i * 1.9 + c.seed));
          sp.position.set(c.x + Math.cos(ang) * rad, yy + t * 0.35, c.z + Math.sin(ang) * rad);
          const sc = r * (top ? 0.72 + 0.20 * rise : 0.50 + 0.16 * rise);
          sp.scale.set(sc, sc * 0.88, 1);
          f.mat.opacity = fOp * (top ? 1 : 0.92);
          f.mat.color.setRGB(1, top ? 0.92 - 0.12 * k : 0.74 - 0.16 * k, top ? 0.72 - 0.20 * k : 0.48 - 0.14 * k);
        }
      }
      // grey-brown smoke: stem column, ground skirt rolling outward, lingering cap
      const sc0 = 0.34 + 0.14 * (1 - k);
      for (let i = 0; i < c.smoke.length; i++) {
        const s = c.smoke[i], sp = s.sp;
        if (sOp <= 0.004) { if (sp.visible) { sp.visible = false; s.mat.opacity = 0; } continue; }
        if (!sp.visible) sp.visible = true;
        if (s.role === 0) {
          const u = s.i / 2;
          const wob = 0.22 * Math.sin(t * 5 + s.i * 2.1 + c.seed);
          sp.position.set(c.x + wob, 0.45 + (capH * 0.9) * u + t * 0.42, c.z + wob * 0.5);
          const sc = r * (0.34 + 0.42 * Math.min(1, t / 0.7));
          sp.scale.set(sc, sc * 1.35, 1);
          s.mat.opacity = sOp * 0.85;
        } else if (s.role === 1) {
          const rr = r * (0.45 + 0.75 * Math.min(1, t / 0.9));
          const ang = s.ang + c.seed;
          sp.position.set(c.x + Math.cos(ang) * rr, 0.34 + 0.30 * k + 0.10 * Math.sin(s.i * 2.3 + c.seed), c.z + Math.sin(ang) * rr);
          const sc = r * (0.55 + 0.55 * Math.min(1, t / dur));
          sp.scale.set(sc, sc * 0.8, 1);
          s.mat.opacity = sOp * 0.8;
        } else {
          const rr = r * (0.12 + 0.24 * Math.min(1, t / 0.8));
          const ang = s.ang + c.seed + t * 0.25;
          sp.position.set(c.x + Math.cos(ang) * rr, capH + r * 0.10 + Math.max(0, t - 0.2) * 0.42, c.z + Math.sin(ang) * rr);
          const sc = r * (0.52 + 0.38 * Math.min(1, t / 0.9));
          sp.scale.set(sc, sc * 0.9, 1);
          s.mat.opacity = sOp;
        }
        s.mat.color.setRGB(sc0 + 0.06, sc0 + 0.015, sc0 - 0.03);
      }
      // ground shockwave ring (nukes roll further and last longer)
      const sk = Math.min(1, t / (nuke ? 0.68 : 0.55));
      if (sk >= 1) { if (c.shock.visible) c.shock.visible = false; }
      else {
        const e = 1 - (1 - sk) * (1 - sk);
        const rs = r * (0.45 + (nuke ? 2.15 : 1.75) * e);
        c.shock.scale.set(rs, rs, 1);
        c.shockMat.opacity = (1 - sk) * (1 - sk) * 0.9;
      }
    }
  }

  /* ---------- golden hit burst (holy blade) ---------- */
  function triggerGoldBurst(x, y, z) {
    if (!GOLDS.length) return;
    let g2 = null;
    for (let i = 0; i < GOLDS.length; i++) { if (!GOLDS[i].on) { g2 = GOLDS[i]; break; } }
    if (!g2) g2 = GOLDS[0];
    g2.on = true; g2.t = 0; g2.x = x; g2.y = y; g2.z = z;
    g2.flash.visible = true; g2.flash.position.set(x, y, z); g2.flashMat.opacity = 1; g2.flash.scale.set(4.2, 4.2, 1);
    for (let i = 0; i < g2.parts.length; i++) {
      const p = g2.parts[i];
      p.x = x; p.y = y; p.z = z; p.sp.visible = true; p.mat.opacity = 1;
      p.sp.position.set(x, y, z); p.sp.scale.set(p.sz, p.sz, 1);
    }
  }
  function updateGolds(dt) {
    for (let gi = 0; gi < GOLDS.length; gi++) {
      const g2 = GOLDS[gi]; if (!g2.on) continue;
      g2.t += dt; const k = g2.t / g2.dur;
      if (k >= 1) {
        g2.on = false; g2.flash.visible = false;
        for (let i = 0; i < g2.parts.length; i++) { g2.parts[i].sp.visible = false; g2.parts[i].mat.opacity = 0; }
        continue;
      }
      g2.flashMat.opacity = Math.max(0, 1 - k * 2.2);
      const fs = 4.2 * (0.7 + 0.7 * k);
      g2.flash.scale.set(fs, fs, 1);
      for (let i = 0; i < g2.parts.length; i++) {
        const p = g2.parts[i]; if (!p.sp.visible) continue;
        p.vy -= 7 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.sp.position.set(p.x, p.y, p.z);
        const s = p.sz * (1 - k * 0.5);
        p.sp.scale.set(s, s, 1); p.mat.opacity = Math.max(0, 1 - k);
      }
    }
  }

  function updateBooms(dt) {
    for (let i = 0; i < BOOMS.length; i++) {
      const b = BOOMS[i]; if (!b.on) continue;
      b.t += dt; const k = b.t / b.dur;
      if (k >= 1) {
        b.on = false; b.ring.visible = false; b.core.visible = false;
        for (let p = 0; p < b.parts.length; p++) b.parts[p].sp.visible = false;
        continue;
      }
      const e = 1 - Math.pow(1 - k, 2.4);
      const rs = b.r * (0.35 + 0.92 * e);
      b.ring.scale.set(rs, rs, 1);
      b.ringMat.opacity = (1 - k) * (1 - k) * 0.95;
      const bv = b.vis || 1;
      const cs = (b.big ? 3.3 : 1.9) * bv * (0.55 + 0.9 * Math.sqrt(k)) * (1 - k * 0.3);
      b.core.scale.set(cs, cs, 1);
      b.coreMat.opacity = Math.max(0, 1 - k * 1.6);
      b.core.position.y = (b.big ? 1.6 : 0.9) * (0.7 + 0.3 * bv) + k * 1.4;
      for (let p = 0; p < b.parts.length; p++) {
        const q = b.parts[p]; if (!q.sp.visible) continue;
        q.vy -= 10 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        if (q.y < 0.08) { q.y = 0.08; q.vy *= -0.35; q.vx *= 0.6; q.vz *= 0.6; }
        q.sp.position.set(q.x, q.y, q.z);
        const s = q.sz * (1 - k * 0.45);
        q.sp.scale.set(s, s, 1);
        q.mat.opacity = Math.max(0, 1 - k * 1.25);
      }
    }
    if (explLightT > 0) {
      explLightT -= dt;
      if (explLightT <= 0) { if (explLight) explLight.intensity = 0; }
      else if (explLight) explLight.intensity *= Math.pow(0.02, dt);
    }
  }

  function spawnFloat(txt, x, y, z, color) {
    if (!FLOATS.length) return;
    const f = FLOATS[floatIdx++ % FLOATS.length];
    const g = f.cv.getContext('2d'), w = f.cv.width, h = f.cv.height;
    g.clearRect(0, 0, w, h);
    g.font = '900 60px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = 'rgba(10,4,2,0.92)'; g.strokeText(txt, w / 2, h / 2);
    g.fillStyle = '#' + (color || 0xffe27a).toString(16).padStart(6, '0'); g.fillText(txt, w / 2, h / 2);
    f.tex.needsUpdate = true;
    f.on = true; f.t = 0; f.x = x; f.y = y; f.z = z;
    f.sp.visible = true; f.sp.position.set(x, y, z); f.mat.opacity = 1;
  }
  function updateFloats(dt) {
    for (let i = 0; i < FLOATS.length; i++) {
      const f = FLOATS[i]; if (!f.on) continue;
      f.t += dt; const k = f.t / f.dur;
      if (k >= 1) { f.on = false; f.sp.visible = false; continue; }
      f.sp.position.set(f.x, f.y + k * 1.5, f.z);
      const s = 1.9 * (1 + 0.25 * Math.min(1, k * 6));
      f.sp.scale.set(s, s * 0.5, 1);
      f.mat.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    }
  }

  /* ================= HUD (own DOM + CSS, hidden unless active) ================= */
  function buildHud() {
    if (hudEls) return;
    if (!hudStyle) {
      hudStyle = document.createElement('style'); hudStyle.id = 'boss-style';
      hudStyle.textContent =
        '#boss-hud{position:fixed;left:50%;top:calc(18px + env(safe-area-inset-top,0px));transform:translate(-50%,-14px);width:min(680px,86vw);z-index:24;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .35s ease,transform .35s ease;font-family:"Segoe UI",Arial,sans-serif}' +
        '#boss-hud.show{opacity:1;visibility:visible;transform:translate(-50%,0)}' +
        '#boss-hud .bh-head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6px;padding:0 4px}' +
        '#boss-hud .bh-name{font-size:clamp(18px,3.4vw,30px);font-weight:900;line-height:1;letter-spacing:.14em;color:#fff;text-shadow:0 0 14px rgba(255,255,255,.5),0 2px 6px rgba(0,0,0,.85)}' +
        '#boss-hud .bh-phase{font-size:11px;font-weight:800;line-height:1;letter-spacing:.18em;padding:5px 9px;border-radius:3px;background:rgba(0,0,0,.88);border:1px solid rgba(255,255,255,.6);color:#fff;transition:background .3s,color .3s}' +
        '#boss-hud.phase2 .bh-phase{background:#fff;border-color:#fff;color:#000;box-shadow:0 0 14px rgba(255,255,255,.45);animation:bossPulse .5s ease-in-out infinite alternate}' +
        '#boss-hud .bh-bar{position:relative;height:20px;border-radius:3px;background:rgba(0,0,0,.9);border:1px solid rgba(255,255,255,.75);box-shadow:0 0 0 1px rgba(0,0,0,.6),0 6px 22px rgba(0,0,0,.55),inset 0 0 12px rgba(0,0,0,.8);overflow:hidden}' +
        '#boss-hud .bh-bar i{display:block;height:100%;width:100%;background:linear-gradient(180deg,#fff 0%,#d6d6d6 45%,#8a8a8a 100%);box-shadow:inset 0 0 14px rgba(255,255,255,.35);transition:width .28s cubic-bezier(.2,.8,.2,1)}' +
        '#boss-hud.phase2 .bh-bar i{background:linear-gradient(180deg,#fff 0%,#e8e8e8 45%,#b0b0b0 100%)}' +
        '#boss-hud .bh-mid{position:absolute;left:50%;top:0;bottom:0;width:2px;background:rgba(255,255,255,.4)}' +
        '#boss-hud .bh-foot{display:flex;justify-content:space-between;margin-top:6px;padding:0 4px;font-size:11px;font-weight:700;line-height:1;letter-spacing:.14em}' +
        '#boss-hud .bh-egg{color:#cfcfcf;opacity:.9}' +
        '#boss-hud .bh-num{color:#fff;opacity:.9;font-variant-numeric:tabular-nums}' +
        '@keyframes bossPulse{from{transform:scale(1)}to{transform:scale(1.08)}}' +
        'body.boss-active #minimap{display:none!important}';
      document.head.appendChild(hudStyle);
    }
    const el = document.createElement('div'); el.id = 'boss-hud';
    el.innerHTML = '<div class="bh-head"><span class="bh-name">THE PROPHET</span><span class="bh-phase" id="boss-phase">PHASE I</span></div>' +
      '<div class="bh-bar"><i id="boss-hp-fill"></i><b class="bh-mid"></b></div>' +
      '<div class="bh-foot"><span class="bh-egg">★ EASTER EGG · SECRET BOSS</span><span class="bh-num" id="boss-hp-num">' + BOSS_HP_MAX + ' / ' + BOSS_HP_MAX + '</span></div>';
    (typeof ui !== 'undefined' && ui ? ui : document.body).appendChild(el);
    hudEls = { root: el, fill: el.querySelector('#boss-hp-fill'), num: el.querySelector('#boss-hp-num'), phase: el.querySelector('#boss-phase') };
    B.hudSig = '';
  }
  function hudDirty() { B.hudSig = ''; }
  function showHud(on) { if (hudEls && hudEls.root) hudEls.root.classList.toggle('show', !!on); }
  function syncHud() {
    if (!hudEls) return;
    const sig = Math.round(B.hp) + '|' + B.phase;
    if (sig === B.hudSig) return;
    B.hudSig = sig;
    const pc = Math.max(0, Math.min(100, B.hp / BOSS_HP_MAX * 100));
    hudEls.fill.style.width = pc.toFixed(1) + '%';
    hudEls.num.textContent = Math.max(0, Math.round(B.hp)) + ' / ' + BOSS_HP_MAX;
    const p2 = B.phase === 2;
    hudEls.phase.textContent = p2 ? 'PHASE II · ENRAGED' : 'PHASE I';
    hudEls.root.classList.toggle('phase2', p2);
  }

  /* ================= BOT PARKING (so room AI never chases into the stage) ================= */
  function parkBots() {
    B.botSaved = null;
    if (typeof BOT === 'undefined' || !BOT || !BOT.list || !BOT.list.length) return;
    const saved = [];
    for (let i = 0; i < BOT.list.length; i++) {
      const b = BOT.list[i];
      saved.push({ b: b, x: b.x, z: b.z, y: b.y, yaw: b.yaw, vx: b.vx, vz: b.vz, vy: b.vy, path: b.path, pathI: b.pathI, atk: b.atk, v: b.v, onGround: b.onGround });
      b.x = STAGE_X + 46 + i * 2.5; b.z = 46 + i * 1.5; b.y = 0; b.vx = 0; b.vz = 0; b.vy = 0; b.v = 0; b.atk = null; b.path = null; b.pathI = 0; b.onGround = true;
    }
    B.botSaved = saved;
  }
  function restoreBots() {
    const saved = B.botSaved; B.botSaved = null;
    if (!saved) return;
    for (let i = 0; i < saved.length; i++) {
      const s = saved[i], b = s.b;
      if (typeof BOT === 'undefined' || !BOT || !BOT.list || BOT.list.indexOf(b) < 0) continue;
      b.x = s.x; b.z = s.z; b.y = s.y; b.yaw = s.yaw; b.vx = s.vx; b.vz = s.vz; b.vy = s.vy; b.path = s.path; b.pathI = s.pathI; b.atk = s.atk; b.v = s.v; b.onGround = s.onGround;
    }
  }

  /* ================= PLAYER <-> STAGE TELEPORT / DAMAGE / RESPAWN ================= */
  function teleportLocal(x, z, yaw, pitch) {
    if (typeof _origTeleportPlayer === 'function') _origTeleportPlayer(x, z, yaw);
    else {
      player.x = x; player.z = z; player.yaw = yaw; player.pitch = -0.02; player.vx = 0; player.vz = 0; player.y = 0; player.vy = 0; player.onGround = true;
      MOVE.blocking = false; MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.guardBreak = 0;
    }
    player.pitch = pitch === undefined ? 0.05 : pitch;
    MOVE.invuln = 0; MOVE.rollT = 0; MOVE.blocking = false;
    yVis = 0; seated = false; sitBlend = 0;
    if (typeof FIGHT !== 'undefined' && FIGHT) { FIGHT.buffer = null; FIGHT.atk.on = false; }
  }
  /* brief KO beat (seconds) between the killing blow and the encounter-end cleanup; no mid-fight respawn */
  const DEFEAT_KO_T = 0.85;
  function bossDownLocal() {
    if (!B.active || B.over || B.dead) return;
    B.respawnT = 0; B.defeatT = DEFEAT_KO_T;
    FIGHT.hp = 0; FIGHT.downed = true; FIGHT.downT = totalT; FIGHT.atk.on = false; FIGHT.buffer = null; FIGHT.killedBy = 'boss';
    if (MOVE.rollT > 0) MOVE.rollT = 0;
    KFLY.on = false; KFLY.stun = 0;
    if (typeof sfx === 'function') sfx('ko', 0.9);
    if (typeof showToast === 'function') showToast('THE PROPHET GOT YOU — RETURNING TO THE ROOM…', false);
    if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.wpn === 'holy') {
      // carrying the golden blade: drop it back at the beacon spot so it is not lost on death
      FIGHT.wpn = ''; FIGHT.ammo = 0;
      if (typeof refreshViewWeapon === 'function') { try { refreshViewWeapon(); } catch (e) { } }
      if (B.holyHeld) { B.holyHeld = false; spawnHolyPickup(); }
    }
    if (typeof mpSendState === 'function') { try { mpSendState(); } catch (e) { } }
  }
  /* The encounter ends on player death: no stage respawn. Authority broadcasts the normal `end` packet with
     win:false so part_18/part_19 clean up on every client; a non-authority client ends locally too. */
  function endDefeat() {
    B.defeatT = 0;
    if (!B.active) return;
    B.victory = false;
    const msg = { t: 'boss', a: 'end', win: false, i: ((typeof MP !== 'undefined' && MP && MP.myId) || 'me') };
    if (isAuth()) {
      bossBroadcast(msg);
      handleMsg(msg);
    } else {
      bossBroadcast(msg);
      stop();
    }
  }
  function bossHurtLocal(dmg, sx, sz, big) {
    if (!B.active || B.over || B.dead) return;
    if (typeof FIGHT === 'undefined' || FIGHT.dead || FIGHT.downed || B.defeatT > 0) return;
    if (MOVE.invuln > 0) return;                          // roll i-frames
    let d = Math.max(1, Math.round(+dmg || 10)), blocked = false;
    if (MOVE.blocking && MOVE.guardBreak <= 0) { blocked = true; d = Math.max(1, Math.round(d * 0.5)); }
    FIGHT.hp = Math.max(0, FIGHT.hp - d); FIGHT.hitCount++;
    FIGHT.hitFlash = blocked ? 0.55 : 1;
    camShake = Math.max(camShake, blocked ? 0.9 : 1.35);
    if (typeof sfx === 'function') sfx(blocked ? 'block' : 'hurt');
    if (typeof vmPlay === 'function') vmPlay(blocked ? 'guardhit' : 'flinch', 0.32, blocked ? 0.85 : 1);
    const ax = player.x - sx, az = player.z - sz, L = Math.hypot(ax, az) || 1;
    const kb = big ? 5.4 : 3.6;
    player.vx += ax / L * kb; player.vz += az / L * kb;
    if (!blocked && big && player.onGround) { player.vy = Math.max(player.vy, 2.4); player.onGround = false; }
    if (typeof spawnHitFx === 'function') {
      try { spawnHitFx({ x: player.x - Math.sin(player.yaw) * 0.2, y: player.y + 1.3, z: player.z - Math.cos(player.yaw) * 0.2 }, { x: -ax, z: -az }, { heavy: big, blocked: blocked, weapon: 'boss' }); } catch (e) { }
    }
    if (FIGHT.hp <= 0) bossDownLocal();
    // surface on the local HP bar right away
    const sf = document.getElementById('selfbar');
    if (sf) { const pc = Math.max(0, Math.min(100, FIGHT.hp / maxHpVal() * 100)); sf.style.width = pc + '%'; }
    if (typeof mpSendState === 'function') { try { mpSendState(); } catch (e) { } }
  }
  function hitLocalInRadius(x, z, r, dmg, big) {
    if (!B.active || B.over || B.dead) return;
    if (typeof FIGHT === 'undefined' || FIGHT.dead || FIGHT.downed || B.defeatT > 0) return;
    const dx = player.x - x, dz = player.z - z;
    if (dx * dx + dz * dz > r * r) return;
    if (player.y > 3.4) return;                           // very high jumps clear the blast
    bossHurtLocal(dmg, x, z, big);
  }

  /* ================= BOSS HP / ATTACKS / AI ================= */
  function applyHpValue(hp, n, fx, fz) {
    const v = clamp(Math.round(+hp || 0), 0, BOSS_HP_MAX);
    const wasPhase = B.phase;
    B.hp = v;
    B.phase = v <= BOSS_HP_MAX * PHASE2_AT ? 2 : 1;
    hudDirty();
    if (n > 0 && typeof fx === 'number') spawnFloat('-' + Math.round(n), fx, 3.45, num(fz, B.z), 0xffe27a);
    if (B.phase === 2 && wasPhase === 1 && !B.dead) bossEnterPhase2();
    if (v <= 0 && !B.dead) bossDie();
  }
  function bossApplyDamage(n, byId, fx, fz, remote) {
    if (!B.active || B.dead || B.over) return;
    n = Math.max(0, Math.min(260, Math.round(+n || 0)));   // covers heavy weapon crits (max ~227)
    if (n <= 0) return;
    B.flinchT = Math.max(B.flinchT, 0.3); B.hitFlashT = 1;
    applyHpValue(B.hp - n, remote ? n : 0, num(fx, B.x), num(fz, B.z));
    bossBroadcast({ t: 'boss', a: 'hp', i: byId || MP.myId, hp: B.hp, n: n, x: +num(fx, B.x).toFixed(2), z: +num(fz, B.z).toFixed(2) });
  }
  function bossEnterPhase2() {
    B.phase = 2; hudDirty();
    if (B.dead) return;
    B.specialLeft = SPECIAL_USES;                        // unlocks the SKY BEAM special (max 3 uses)
    B.specialCd = 3.0 + Math.random() * 1.5;             // let the transformation play out before the first beam
    setBossAnim('scream', 1.7, 1.7);
    B.lockMove = Math.max(B.lockMove, 1.5);
    B.atkCd = Math.max(B.atkCd, 1.6);
    camShake = Math.max(camShake, 0.7);
    bossSfx('roar', 1);
    bossPlayMusic('phase2');
    spawnHolyPickup();                                   // golden HOLY BLADE pickup on every client that saw the phase change
    bossSfx('blade', 0.95);                              // golden blade spawn cue (new `blade` audio slot, synth fallback)
    /* WORLD THEATRE: sky/lighting turns blood red (1.2 s lerp), cadence timers start, 3 transition sky flashes */
    B.redTarget = 1;
    B.quakeNext = srr(2.0, 3.2);
    B.distNext = srr(3.2, 5.2);
    spawnDistant(0.0, undefined, undefined, 1.2);
    spawnDistant(0.38, undefined, undefined, 1.0);
    spawnDistant(0.78, undefined, undefined, 1.3);
    if (typeof showToast === 'function') showToast('THE PROPHET IS ENRAGED! A GOLDEN BLADE APPEARS!', true);
  }
  function bossDie() {
    if (B.dead) return;
    B.dead = true; B.hp = 0; B.over = true; B.overT = 0; B.finStep = 0; B.endSent = false; B.endPending = false;
    B.comboLeft = 0; B.lockMove = 9; B.specialCd = 0;
    SPEC.on = false; hideSkyFx();
    setBossAnim('dead', 3.2, 9);
    clearSlots(); clearBeaks();
    // a player who was downed by the last blast is simply revived in place (no stage respawn/exposure):
    // the victory beat plays out and stop() returns everyone to the main-room start with victory intact
    B.defeatT = 0; B.respawnT = 0; KFLY.on = false; KFLY.stun = 0;
    if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.downed || FIGHT.dead || FIGHT.hp <= 0 || FIGHT.killedBy === 'boss')) {
      try {
        if (typeof resetSelf === 'function') resetSelf();
        else { FIGHT.hp = maxHpVal(); FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.killedBy = ''; }
      } catch (e) { }
    }
    camShake = Math.max(camShake, 1.2);
    bossSfx('roar', 1); bossSfx('death', 1);
    if (typeof showToast === 'function') showToast('THE PROPHET FALLS!', true);
  }
  function setBossAnim(name, dur, lock) {
    B.anim = name; B.animT = 0; B.animDur = dur > 0 ? dur : 0.4;
    B.animLock = lock === undefined ? 0 : lock;
    B.animLockT = B.animLock;                 // the AI gate can expire before the clip itself finishes (phase-2 cadence)
  }
  const _tg = { best: 0, x: 0, z: 0, has: false };
  function _targetRemote(r) {
    if (!r || !r.cur) return;
    if (r.tgt && (r.tgt.dead || r.tgt.dn)) return;
    if (totalT - r.seen > 6) return;
    const d = Math.hypot(r.cur.x - B.x, r.cur.z - B.z);
    if (d < _tg.best) { _tg.best = d; _tg.x = r.cur.x; _tg.z = r.cur.z; _tg.has = true; }
  }
  function updateTarget() {
    _tg.best = 1e9; _tg.x = STAGE_X; _tg.z = 12; _tg.has = false;
    if (typeof FIGHT !== 'undefined' && !FIGHT.dead && !FIGHT.downed && B.defeatT <= 0) {
      const d = Math.hypot(player.x - B.x, player.z - B.z);
      if (d < _tg.best) { _tg.best = d; _tg.x = player.x; _tg.z = player.z; _tg.has = true; }
    }
    if (typeof MP !== 'undefined' && MP && MP.remotes && MP.remotes.size) MP.remotes.forEach(_targetRemote);
    TGT.has = _tg.has; TGT.x = _tg.x; TGT.z = _tg.z; TGT.d = _tg.best;
  }
  function aiStartBoom(tx, tz) {
    const p2 = B.phase === 2;
    const r = p2 ? BOMB_R2 : BOMB_R1;
    const dur = +((p2 ? srr(BOMB_DUR2_MIN, BOMB_DUR2_MAX) : srr(BOMB_DUR1_MIN, BOMB_DUR1_MAX)).toFixed(2));
    const dmg = Math.round((p2 ? 24 : 22) + Math.random() * 8);
    tx = clamp(tx + (Math.random() - 0.5) * 0.8, STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP);
    tz = clamp(tz + (Math.random() - 0.5) * 0.8, -ARENA_CLAMP, ARENA_CLAMP);
    spawnTelegraph(tx, tz, r, dmg, dur, 'boom', true);
    bossBroadcast({ t: 'boss', a: 'tele', i: MP.myId, k: 'boom', x: +tx.toFixed(2), z: +tz.toFixed(2), r: r, dur: dur, bx: +B.x.toFixed(2), bz: +B.z.toFixed(2) });
    /* phase-2 TRIPLE EXPLOSION: 3 sub-blasts land 3–4 m around the player at random angles (clamped to the
       arena, fuses staggered ±SUB_DUR_VAR) so the cluster can still be escaped by running out of it. Each one
       gets its own telegraph slot, mushroom cloud, dust, shake and damage, and is mirrored with the normal
       tele/atk packets (x/z/r/dur) so every client tests its own local player. */
    if (p2) {
      const baseA = Math.random() * Math.PI * 2;
      B.subCount = SUB_COUNT;
      for (let i = 0; i < SUB_COUNT; i++) {
        const ang = baseA + (i / SUB_COUNT) * Math.PI * 2 + srr(-0.5, 0.5);
        const dist = srr(SUB_DIST_MIN, SUB_DIST_MAX);
        const sx = clamp(tx + Math.cos(ang) * dist, STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP);
        const sz = clamp(tz + Math.sin(ang) * dist, -ARENA_CLAMP, ARENA_CLAMP);
        const sdur = +clamp(dur + srr(-SUB_DUR_VAR, SUB_DUR_VAR), BOMB_DUR2_SUB_MIN, BOMB_DUR2_SUB_MAX).toFixed(2);
        const sdmg = Math.round(16 + Math.random() * 7);
        const ss = spawnTelegraph(sx, sz, r, sdmg, sdur, 'boom', true);
        if (ss) { ss.sub = true; ss.mesh.material.color.setHex(0xff8438); }
        bossBroadcast({ t: 'boss', a: 'tele', i: MP.myId, k: 'boom', sub: 1, x: +sx.toFixed(2), z: +sz.toFixed(2), r: r, dur: sdur, bx: +B.x.toFixed(2), bz: +B.z.toFixed(2) });
      }
    }
    // phase-2 cast pose may be re-triggered sooner: cap the lock at the (halved) boom cooldown so the attack gap
    // really is ~half the old 2.1 s (the anim itself still plays out its full fuse)
    setBossAnim('cast', dur, p2 ? Math.min(dur, P2_BOOM_CD) : dur);
    bossSfx('peck', 0.8);
  }
  function aiStartStomp(tx, tz) {
    const dx = tx - B.x, dz = tz - B.z, d = Math.hypot(dx, dz) || 1;
    const px = clamp(B.x + dx / d * 2.4, STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP);
    const pz = clamp(B.z + dz / d * 2.4, -ARENA_CLAMP, ARENA_CLAMP);
    const r = STOMP_R, dur = B.phase === 2 ? P2_STOMP_DUR : STOMP_DUR;
    const dmg = Math.round((B.phase === 2 ? 18 : 14) + Math.random() * 6);
    spawnTelegraph(px, pz, r, dmg, dur, 'stomp', true);
    bossBroadcast({ t: 'boss', a: 'tele', i: MP.myId, k: 'stomp', x: +px.toFixed(2), z: +pz.toFixed(2), r: r, dur: dur, bx: +B.x.toFixed(2), bz: +B.z.toFixed(2) });
    setBossAnim('stomp', dur, B.phase === 2 ? P2_STOMP_CD : dur + 0.1);
    bossSfx('stomp', 0.8);
  }
  /* BEAK SPIKES attack (authority): computes the formation, spawns locally, broadcasts one cast packet.
     Peers replay spawnBeakFormation from the packet and hit-test their OWN player at each eruption -
     the authority never broadcasts per-spike hits, so damage cannot double-apply. As a special it
     shares the sky-beam budget (specialLeft) like beginWave. */
  function aiStartBeaks(tx, tz, isSpecial) {
    if (!B.active || B.dead || B.over || BEAK_CAST.active || SPEC.on) return false;
    const p2 = B.phase === 2;
    const pts = beakFormationPoints(tx, tz, p2);
    const dmg = p2 ? Math.round(20 + Math.random() * 6) : Math.round(16 + Math.random() * 6);
    if (!spawnBeakFormation(pts, dmg, BEAK_TELE, true)) return false;
    const mid = (typeof MP !== 'undefined' && MP && MP.myId) || 'me';
    bossBroadcast({ t: 'boss', a: 'beak', i: mid, spikes: pts, dmg: dmg, dur: BEAK_TELE, sp: isSpecial ? 1 : 0, bx: +B.x.toFixed(2), bz: +B.z.toFixed(2) });
    setBossAnim('beak', BEAK_TELE + BEAK_RISE + BEAK_HOLD + 0.5, p2 ? 1.7 : BEAK_TELE + 0.7);
    if (isSpecial) {
      B.specialLeft = Math.max(0, B.specialLeft - 1);       // shared with the sky beam (peers mirror via `sp`)
      B.specialCd = 8 + Math.random() * 3;
      B.lockMove = Math.max(B.lockMove, 1.6);
    }
    return true;
  }
  /* ================= CLOSE-RANGE KICK PUNISH (both phases; authority AI + MP sync) =================
     AI: hugging inside KICK_RANGE for KICK_BUILD s → startKick (wind-up KICK_TELE s, lockMove, kick pose,
     kickTele sfx) → kickStrike: local hit test + broadcast `{a:'kick', ph:'hit'}`. Every client replays
     kickResolveLocal on its OWN player: still inside KICK_HIT_R in front (and not roll-invulnerable /
     jumping high) → 30% max HP (guard broken, not halved) + kinematic flight to the far side of the
     arena + short landing stun; otherwise it whiffs (miss whoosh). ------------------------------- */
  function startKick() {
    if (!B.active || B.dead || B.over) return;
    B.closeT = 0;
    B.kickT = KICK_TELE;
    B.kickYaw = B.yaw;
    B.kickCd = KICK_TELE + srr(KICK_CD_MIN, KICK_CD_MAX);   // cooldown measured from the strike (~4.5–6 s)
    B.lockMove = Math.max(B.lockMove, KICK_TELE + KICK_RECOVER);
    B.comboLeft = 0;
    setBossAnim('kick', KICK_TELE + 0.46, KICK_TELE + 0.22);
    bossSfx('kickTele', 0.95);
    const mid = (typeof MP !== 'undefined' && MP && MP.myId) || 'me';
    bossBroadcast({ t: 'boss', a: 'kick', ph: 'tele', i: mid, x: +B.x.toFixed(2), z: +B.z.toFixed(2), yaw: +B.kickYaw.toFixed(3), dur: KICK_TELE });
  }
  function kickDmgValue() {
    let mh = 300;
    if (typeof maxHpVal === 'function') { try { mh = maxHpVal(); } catch (e) { } }
    else if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.maxHp) mh = FIGHT.maxHp;
    if (!(mh > 0)) mh = 300;
    return Math.max(1, Math.round(mh * KICK_DMG_FRAC));
  }
  function kickStrike() {
    const x = B.x, z = B.z, yaw = B.kickYaw;
    const dmg = kickDmgValue();
    kickResolveLocal(x, z, yaw, dmg);
    const mid = (typeof MP !== 'undefined' && MP && MP.myId) || 'me';
    bossBroadcast({ t: 'boss', a: 'kick', ph: 'hit', i: mid, x: +x.toFixed(2), z: +z.toFixed(2), yaw: +yaw.toFixed(3), r: KICK_HIT_R, dmg: dmg });
    B.lockMove = Math.max(B.lockMove, KICK_RECOVER * 0.6);
    if (B.atkCd < 0.35) B.atkCd = 0.35;
  }
  function kickResolveLocal(x, z, yaw, dmg) {
    const px = num(x, B.x), pz = num(z, B.z), fy = num(yaw, B.yaw);
    const fx = -Math.sin(fy), fz = -Math.cos(fy);
    // boot impact always reads: dust ring at the strike point + thud + shake (hit or whiff)
    triggerDust(px + fx * 1.55, pz + fz * 1.55, 1.7, 0.95, false);
    camShake = Math.min(SHAKE_CAP, Math.max(camShake, 0.95));
    addQuake(0.9, 0.4);
    if (!B.active || B.over || B.dead) return false;
    if (typeof FIGHT === 'undefined' || FIGHT.dead || FIGHT.downed || B.defeatT > 0) { bossSfx('kick', 0.7); return false; }
    const dx = player.x - px, dz = player.z - pz, d = Math.hypot(dx, dz) || 1e-3;
    let hit = d <= KICK_HIT_R;
    if (hit && d > 0.65) { const dot = (dx * fx + dz * fz) / d; if (dot < KICK_ARC_COS) hit = false; }
    if (hit && player.y > KICK_JUMP_DODGE) hit = false;              // airborne / high jump clears the kick
    if (!hit) { bossSfx('kick', 0.55); bossSfx('peck', 0.5); return false; }   // WHIFF: player ran out of the arc in time
    bossSfx('kick', 1);
    if (MOVE.invuln > 0) return false;                                // dodge-roll i-frames
    // heavy hit: 30% max HP, bypasses block (a raised guard is broken instead of halving it)
    if (MOVE.blocking) MOVE.guardBreak = Math.max(MOVE.guardBreak, 1.0);
    const dmgV = Math.max(1, Math.round(num(dmg, kickDmgValue())));
    FIGHT.hp = Math.max(0, FIGHT.hp - dmgV); FIGHT.hitCount++; FIGHT.hitFlash = 1;
    camShake = Math.min(SHAKE_CAP, Math.max(camShake, 2.4));
    if (typeof sfx === 'function') { try { sfx('hurt', 1); } catch (e) { } }
    if (typeof vmPlay === 'function') { try { vmPlay('flinch', 0.45, 1); } catch (e) { } }
    if (typeof spawnHitFx === 'function') {
      try { spawnHitFx({ x: player.x - Math.sin(player.yaw) * 0.15, y: player.y + 1.1, z: player.z - Math.cos(player.yaw) * 0.15 }, { x: -dx, z: -dz }, { heavy: true, blocked: false, weapon: 'boss' }); } catch (e) { }
    }
    spawnFloat('-' + dmgV, player.x, 2.5, player.z, 0xff5a3a);
    const sf = document.getElementById('selfbar');
    if (sf) { const mhp = (typeof maxHpVal === 'function') ? maxHpVal() : 300; sf.style.width = Math.max(0, Math.min(100, FIGHT.hp / mhp * 100)) + '%'; }
    if (FIGHT.hp <= 0) { bossDownLocal(); return true; }
    startKickFlight(px, pz, fy);
    if (typeof showToast === 'function') showToast('KICKED ACROSS THE ARENA!', false);
    if (typeof mpSendState === 'function') { try { mpSendState(); } catch (e) { } }
    return true;
  }
  /* launch the player to the far side of the arena (opposite the boss): kinematic arc flight, collisions ignored,
     landing spot nudged out of props, short stun on touchdown */
  function startKickFlight(x, z, yaw) {
    let ax = player.x - x, az = player.z - z;
    let L = Math.hypot(ax, az);
    if (L < 0.08) { const fy = num(yaw, B.yaw); ax = -Math.sin(fy); az = -Math.cos(fy); L = 1; }
    ax /= L; az /= L;
    const lim = KICK_LAND_MAX;
    const bx = clamp(STAGE_X + ax * 80, STAGE_X - lim, STAGE_X + lim);
    const bz = clamp(az * 80, -lim, lim);
    let tx = bx, tz = bz;
    if (typeof hits === 'function' && hits(tx, tz, 0)) {
      let ok = false;
      for (let i = 0; i < 28 && !ok; i++) {
        const a = (i % 2 ? 1 : -1) * Math.floor((i + 1) / 2) * 0.55, rr = 1.0 + i * 0.28;
        const cx = clamp(bx + Math.sin(a) * rr, STAGE_X - lim, STAGE_X + lim);
        const cz = clamp(bz + Math.cos(a) * rr, -lim, lim);
        if (!hits(cx, cz, 0)) { tx = cx; tz = cz; ok = true; }
      }
    }
    KFLY.on = true; KFLY.t = 0; KFLY.dur = KICK_FLY_T;
    KFLY.x0 = player.x; KFLY.z0 = player.z; KFLY.tx = tx; KFLY.tz = tz; KFLY.stun = 0;
    MOVE.rollT = 0; MOVE.blocking = false;
    player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = false;
  }
  function updateKickFlight(dt) {
    if (!KFLY.on && KFLY.stun <= 0) return;
    if (!B.active || (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.dead || FIGHT.downed))) { KFLY.on = false; KFLY.stun = 0; return; }
    if (KFLY.stun > 0) {
      KFLY.stun = Math.max(0, KFLY.stun - dt);
      player.vx = 0; player.vz = 0;                       // brief landing stun: inputs do not accelerate away
    }
    if (!KFLY.on) return;
    KFLY.t += dt;
    const k = clamp(KFLY.t / KFLY.dur, 0, 1);
    const e = 1 - (1 - k) * (1 - k);
    player.x = KFLY.x0 + (KFLY.tx - KFLY.x0) * e;
    player.z = KFLY.z0 + (KFLY.tz - KFLY.z0) * e;
    player.y = Math.sin(Math.PI * k) * KICK_FLY_H;
    player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = false;
    yVis = player.y;
    if (typeof applyPose === 'function') { try { applyPose(); } catch (e2) { } }
    if (k >= 1) {
      KFLY.on = false; KFLY.stun = KICK_STUN;
      player.x = KFLY.tx; player.z = KFLY.tz; player.y = 0; player.vy = 0; player.onGround = true; yVis = 0;
      camShake = Math.min(SHAKE_CAP, Math.max(camShake, 1.15));
      addQuake(1.1, 0.45);
      triggerDust(KFLY.tx, KFLY.tz, 2.1, 1.0, false);
      bossSfx('stomp', 0.55);
    }
  }
  function aiTick(dt) {
    if (B.lockMove > 0) B.lockMove = Math.max(0, B.lockMove - dt);
    if (B.over) return;
    if (B.specialCd > 0) B.specialCd = Math.max(0, B.specialCd - dt);
    if (SPEC.on) return;                                  // frozen while the sky beam special plays out
    if (B.kickCd > 0) B.kickCd = Math.max(0, B.kickCd - dt);
    if (B.kickT > 0) {
      // kick wind-up: feet planted, aim locked; strike as soon as the telegraph runs out
      B.kickT -= dt;
      if (B.kickT <= 0) { B.kickT = 0; kickStrike(); }
      return;
    }
    updateTarget();
    const d = TGT.d;
    let moved = false;
    if (TGT.has) {
      const ty = Math.atan2(-(TGT.x - B.x), -(TGT.z - B.z));
      let dy = ty - B.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      const turn = (B.phase === 2 ? 2.6 : 1.7) * dt;
      B.yaw += dy > turn ? turn : dy < -turn ? -turn : dy;
      if (B.lockMove <= 0 && d > 0.4) {
        const spd = B.phase === 2 ? 2.3 : 1.55;
        let mv = 0;
        if (d > TARGET_MAX) mv = 1; else if (d < TARGET_MIN) mv = -0.75;
        if (mv !== 0) {
          let nx = B.x + (TGT.x - B.x) / d * mv * spd * dt, nz = B.z + (TGT.z - B.z) / d * mv * spd * dt;
          nx = clamp(nx, STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP); nz = clamp(nz, -ARENA_CLAMP, ARENA_CLAMP);
          if (nx !== B.x || nz !== B.z) { B.x = nx; B.z = nz; moved = true; }
        }
      }
    }
    // base locomotion animation (attack/scream/death clips own the anim until they finish)
    if (B.animLock <= 0 && B.anim !== 'dead' && B.anim !== 'scream' && B.anim !== 'cast' && B.anim !== 'stomp' && B.anim !== 'kick' && B.anim !== 'beak') {
      const want = moved ? 'walk' : 'idle';
      if (B.anim !== want) { B.anim = want; B.animT = 0; B.animDur = 1e9; }
    }
    if (B.anim === 'walk') B.walkPhase += dt * (B.phase === 2 ? 6.2 : 4.4);
    /* CLOSE-RANGE KICK PUNISH: continuous proximity timer (collapses fast when the target backs off; paused
       while blade-staggered; cooldown-gated) → startKick() when it reaches KICK_BUILD */
    if (B.stagT <= 0 && TGT.has && d <= KICK_RANGE) {
      if (B.closeT < KICK_BUILD) B.closeT = Math.min(KICK_BUILD, B.closeT + dt);
      if (B.closeT >= KICK_BUILD && B.kickCd <= 0) { startKick(); return; }
    } else if (B.closeT > 0) {
      B.closeT = Math.max(0, B.closeT - dt * 3);
    }
    // phase-2 barrage sequence (phase-2 gap/atkCd roughly halved vs the old 0.56 s / 2.1 s values)
    if (B.comboLeft > 0) {
      const p2c = B.phase === 2;
      B.comboT -= dt;
      if (B.comboT <= 0) {
        if (TGT.has) aiStartBoom(TGT.x, TGT.z);
        B.comboLeft--;
        if (p2c) { B.comboT = P2_COMBO_GAP; B.lockMove = Math.max(B.lockMove, P2_COMBO_LOCK); }
        else { B.comboT = 0.56; B.lockMove = Math.max(B.lockMove, 0.5); }
      }
      return;
    }
    if (B.atkCd > 0) B.atkCd -= dt;
    if (B.atkCd > 0 || B.lockMove > 0 || B.animLock > 0 || !TGT.has) return;
    const p2 = B.phase === 2;
    if (p2 && B.specialLeft > 0 && B.specialCd <= 0) {
      /* phase-2 specials alternate SKY BEAM <-> BEAK SPIKES (both spend the shared specialLeft budget,
         beakAlt flips per use so neither special is ever spammed back-to-back) */
      if (B.beakAlt) {
        B.beakAlt = false;
        if (aiStartBeaks(TGT.x, TGT.z, true)) return;
      } else {
        B.beakAlt = true;
        startSkyBeam();
        return;
      }
    }
    if (d < 5.8 && Math.random() < 0.62) {
      aiStartStomp(TGT.x, TGT.z);
      B.atkCd = p2 ? P2_STOMP_CD : 2.2; B.lockMove = p2 ? P2_STOMP_LOCK : 0.55;
    } else if (p2) {
      aiStartBoom(TGT.x, TGT.z);                        // main + 3 subs (triple explosion)
      B.comboLeft = Math.random() < P2_COMBO2_CHANCE ? 2 : 1; B.comboT = P2_COMBO_GAP; B.atkCd = P2_BOOM_CD; B.lockMove = P2_BOOM_LOCK;
    } else {
      if (Math.random() < 0.28 && aiStartBeaks(TGT.x, TGT.z, false)) {
        B.atkCd = 3.4; B.lockMove = 0.9;                   // occasional phase-1 beak fan instead of a boom
      } else {
        aiStartBoom(TGT.x, TGT.z);
        B.comboLeft = Math.random() < 0.3 ? 1 : 0; B.comboT = 0.75; B.atkCd = 3.1; B.lockMove = 0.9;
      }
    }
  }
  function explodeSlot(s) {
    s.on = false; s.mesh.visible = false;
    const big = s.kind !== 'stomp';
    const nuke = big && B.phase === 2;                  // phase-2 blasts are visually huge; damage radius is unchanged
    const vis = nuke ? (s.sub ? NUKE_VIS_SUB : NUKE_VIS) : 1;
    triggerExplosion(s.x, s.z, s.r, big, vis);
    hitLocalInRadius(s.x, s.z, s.r, s.dmg, big);
    bossBroadcast({ t: 'boss', a: 'atk', i: MP.myId, k: big ? 'boom' : 'stomp', x: +s.x.toFixed(2), z: +s.z.toFixed(2), r: s.r, dmg: s.dmg, nv: +vis.toFixed(2), sub: s.sub ? 1 : 0, bx: +B.x.toFixed(2), bz: +B.z.toFixed(2) });
  }
  function updateSlots(dt) {
    for (let i = 0; i < SLOTS.length; i++) {
      const s = SLOTS[i]; if (!s.on) continue;
      s.t += dt;
      const k = s.t / s.dur;
      if (k >= 1) {
        if (s.auth) { explodeSlot(s); }
        else if (s.t >= s.dur * 1.6) { s.on = false; s.mesh.visible = false; }
        else { const sc = s.r * 2 * (0.98 + 0.02 * Math.sin(s.t * 20)); s.mesh.scale.set(sc, sc, 1); s.mesh.material.opacity = 0.35; }
        continue;
      }
      const pulse = 0.5 + 0.5 * Math.sin(s.t * (9 + k * 26));
      const sc = s.r * 2 * (0.9 + 0.1 * k + 0.05 * pulse);
      s.mesh.scale.set(sc, sc, 1);
      const m = s.mesh.material;
      m.opacity = clamp(0.52 + 0.28 * k + 0.22 * pulse, 0, 1);
      if (k > 0.72) m.color.setHex(s.kind === 'stomp' ? 0xfff0a0 : 0xff5a20);
    }
  }
  function updateFinale(dt) {
    B.overT += dt;
    while (B.finStep < FINAL_BOOMS.length && B.overT >= FINAL_BOOMS[B.finStep].t) {
      const f = FINAL_BOOMS[B.finStep++];
      triggerExplosion(B.x + f.dx, B.z + f.dz, f.r, true);
    }
    if (B.overT >= FINAL_END) {
      if (isAuth()) {
        if (!B.endSent) {
          B.endSent = true; B.victory = true;
          bossBroadcast({ t: 'boss', a: 'end', win: true, i: MP.myId });
          handleMsg({ t: 'boss', a: 'end', win: true, i: MP.myId });
        }
      } else if (B.endPending) stop();
    }
  }

  /* ================= PHASE-2 SPECIAL: SKY BEAM + GROUND RING WAVE =================
     Timeline (shared by every client; seconds from beginWave()):
       0.00–1.00  roar/scream telegraph (boss grounded)
       1.00–2.10  leap: boss rises to SKY_H (14 m), legs tucked, wings spread
       2.10–2.70  hang + aim beak down at the ring centre
       2.70–3.20  golden-white beak beam to the ground (impact explosion at 2.85)
       2.85–5.00  ground-hugging ring wave expands 0 → WAVE_R at ~12.8 m/s; local player is hit ONCE when
                  the front crosses them unless feet height (player.y) ≥ 0.48 m at that moment
       3.20–4.05  boss drops back down; landing thud/shake at 4.05
     The boss x/z never changes during the special; clients sync it from bx/bz on the wave packet. */
  const _skA = new THREE.Vector3(), _skD = new THREE.Vector3(), _skQ = new THREE.Quaternion(), _skUp = new THREE.Vector3(0, 1, 0);
  function skyJump(t) {
    if (t < SKY_LEAP_T0) return 0;
    if (t < SKY_HANG_T0) { const k = (t - SKY_LEAP_T0) / (SKY_HANG_T0 - SKY_LEAP_T0); const e = 1 - (1 - k) * (1 - k); return SKY_H * e; }
    if (t < SKY_FALL_T0) return SKY_H + Math.sin((t - SKY_HANG_T0) * 2.6) * 0.1;
    if (t < SKY_LAND_T0) { const k = (t - SKY_FALL_T0) / (SKY_LAND_T0 - SKY_FALL_T0); return SKY_H * (1 - k * k); }
    return 0;
  }
  function startSkyBeam() {
    if (!B.active || B.dead || B.over || SPEC.on || B.specialLeft <= 0) return;
    const cx = +clamp(STAGE_X + srr(-0.8, 0.8), STAGE_X - 2, STAGE_X + 2).toFixed(2);
    const cz = +clamp(STAGE_Z + srr(-0.8, 0.8), -2, 2).toFixed(2);
    const dmg = Math.round(28 + Math.random() * 7);
    B.specialCd = 9 + Math.random() * 4;                  // 9–13 s between beams, never back to back
    B.lockMove = Math.max(B.lockMove, SKY_END + 0.1);
    const mid = (typeof MP !== 'undefined' && MP) ? MP.myId : 'me';
    bossBroadcast({ t: 'boss', a: 'atk', i: mid, k: 'wave', x: cx, z: cz, dmg: dmg, r: WAVE_R, dur: WAVE_DUR, bx: +B.x.toFixed(2), bz: +B.z.toFixed(2) });
    beginWave(cx, cz, dmg, WAVE_R, WAVE_DUR);
  }
  function beginWave(x, z, dmg, r, dur) {
    if (!B.active) return;
    SPEC.on = true; SPEC.t = 0;
    SPEC.x = clamp(num(x, STAGE_X), STAGE_X - 3, STAGE_X + 3);
    SPEC.z = clamp(num(z, 0), -3, 3);
    SPEC.dmg = num(dmg, 30);
    SPEC.r = Math.max(8, num(r, WAVE_R)); SPEC.dur = Math.max(0.6, num(dur, WAVE_DUR));
    SPEC.tested = false; SPEC.impacted = false; SPEC.landed = false; SPEC.jumpY = 0; SPEC.broke = false;
    SPEC.aimAng = Math.atan2(player.z - SPEC.z, player.x - SPEC.x);
    B.specialLeft = Math.max(0, B.specialLeft - 1);       // every client mirrors the remaining uses
    B.anim = 'idle'; B.animT = 0; B.animDur = 1e9; B.animLock = 0; B.animLockT = 0;
    bossSfx('roar', 1);
    camShake = Math.max(camShake, 0.5);
    if (typeof showToast === 'function') showToast('THE PROPHET CALLS THE SKY BEAM — JUMP THE RING!', true);
  }
  function updateSky(dt) {
    if (!SPEC.on) {
      if (skyFx && (skyFx.beam.visible || skyFx.wave.visible || skyFx.curtain.visible || skyFx.imp.visible || skyFx.scorch.visible)) hideSkyFx();
      return;
    }
    SPEC.t += dt;
    const t = SPEC.t;
    SPEC.jumpY = skyJump(t);
    const sf = skyFx;
    if (!sf) { if (t >= SKY_END) SPEC.on = false; return; }
    const cx = SPEC.x, cz = SPEC.z;

    /* --- beak beam --- */
    const onBeam = t >= SKY_BEAM_T0 && t <= SKY_BEAM_T1 + 0.08;
    if (onBeam) {
      const open = clamp(Math.min((t - SKY_BEAM_T0) / 0.07, (SKY_BEAM_T1 + 0.08 - t) / 0.10), 0, 1);
      _skA.set(cx, 0.03, cz);
      const R = bossRig;
      if (R && R.head) { R.head.updateWorldMatrix(true, false); _skD.set(0, 0.03, -0.34); R.head.localToWorld(_skD); }
      else _skD.set(B.x, SKY_H + 5.2, B.z);
      _skD.sub(_skA);
      const len = Math.max(1, _skD.length());
      _skD.multiplyScalar(1 / len);
      _skQ.setFromUnitVectors(_skUp, _skD);
      const rad = (1.25 + 0.35 * Math.sin(t * 47)) * open;
      const mx = _skA.x + _skD.x * len * 0.5, my = _skA.y + _skD.y * len * 0.5, mz = _skA.z + _skD.z * len * 0.5;
      sf.beam.visible = true; sf.beam.position.set(mx, my, mz); sf.beam.quaternion.copy(_skQ); sf.beam.scale.set(rad, len, rad);
      sf.beamMat.opacity = 0.95 * open;
      sf.beam2.visible = true; sf.beam2.position.set(mx, my, mz); sf.beam2.quaternion.copy(_skQ); sf.beam2.scale.set(rad * 2.4, len, rad * 2.4);
      sf.beamMat2.opacity = 0.32 * open;
      sf.beamGlowMat.opacity = 0.75 * open;
      for (let i = 0; i < 4; i++) {
        const f2 = 0.12 + i * 0.26, sp = sf.glow[i];
        sp.visible = true;
        sp.position.set(_skA.x + _skD.x * len * f2, _skA.y + _skD.y * len * f2, _skA.z + _skD.z * len * f2);
        const gs = 3.6 + i * 1.1;
        sp.scale.set(gs, gs, 1);
      }
    } else if (sf.beam.visible) {
      sf.beam.visible = false; sf.beam2.visible = false;
      for (let i = 0; i < 4; i++) sf.glow[i].visible = false;
      sf.beamMat.opacity = 0; sf.beamMat2.opacity = 0; sf.beamGlowMat.opacity = 0;
    }

    /* --- impact explosion at the ring centre --- */
    if (!SPEC.impacted && t >= SKY_WAVE_T0) {
      SPEC.impacted = true;
      triggerExplosion(cx, cz, 3.6, true);
      camShake = Math.max(camShake, 2.4);
    }

    /* --- pre-impact ground glow → shock glow → lingering scorch --- */
    if (t >= SKY_BEAM_T0) {
      if (t < SKY_WAVE_T0) {
        const p = clamp((t - SKY_BEAM_T0) / (SKY_WAVE_T0 - SKY_BEAM_T0), 0, 1);
        sf.imp.visible = true; sf.imp.position.set(cx, 0.045, cz);
        const isc = 1.0 + 2.3 * p; sf.imp.scale.set(isc, isc, 1); sf.impMat.opacity = 0.35 + 0.55 * p;
        sf.scorch.visible = false;
        sf.light.position.set(cx, 2.0, cz); sf.light.intensity = 4.5 * p;
      } else {
        const age = t - SKY_WAVE_T0;
        const p = clamp(age / 0.7, 0, 1);
        if (p < 1) { sf.imp.visible = true; sf.imp.position.set(cx, 0.045, cz); const isc = 3.3 + 3.4 * p; sf.imp.scale.set(isc, isc, 1); sf.impMat.opacity = (1 - p) * 0.9; }
        else if (sf.imp.visible) sf.imp.visible = false;
        sf.scorch.visible = true; sf.scorch.position.set(cx, 0.035, cz);
        const sc = 3.4; sf.scorch.scale.set(sc, sc, 1);
        sf.scorchMat.opacity = clamp(0.55 * (1 - Math.max(0, age - 1.2) / 1.1), 0, 1);
      }
    }

    /* --- ground-hugging ring wave + one-shot local jump test at the wavefront --- */
    const wk = (t - SKY_WAVE_T0) / SPEC.dur;
    if (wk >= 0 && wk <= 1.07) {
      const k1 = wk > 1 ? 1 : wk;
      const Rr = SPEC.r * k1;
      const fade = wk <= 1 ? 1 : Math.max(0, 1 - (wk - 1) / 0.07);
      const aIn = wk < 0.03 ? wk / 0.03 : 1;
      sf.wave.visible = true; sf.curtain.visible = true;
      sf.waveMat.opacity = aIn * fade;
      sf.curMat.opacity = 0.62 * aIn * fade;
      const half = WAVE_BAND * 0.5;
      let inner = Rr - half; if (inner < 0.02) inner = 0.02;
      const outer = Rr + half;
      const pos = sf.wave.geometry.attributes.position;
      for (let i = 0; i <= sf.SEG; i++) {
        const ca = sf.cos[i], sa = sf.sin[i];
        pos.setXYZ(i * 2, cx + ca * inner, 0.06, cz + sa * inner);
        pos.setXYZ(i * 2 + 1, cx + ca * outer, 0.06, cz + sa * outer);
      }
      pos.needsUpdate = true;
      sf.curtain.position.set(cx, 0.28, cz);
      const cr = Rr > 0.05 ? Rr : 0.05;
      sf.curtain.scale.set(cr, 0.56, cr);
      // travelling light on the player's side of the ring
      const lr = inner > 0 ? inner : 1.5;
      sf.light.position.set(cx + Math.cos(SPEC.aimAng) * lr, 1.3, cz + Math.sin(SPEC.aimAng) * lr);
      sf.light.intensity = 3.4 * fade;
      if (!SPEC.tested && wk > 0) {
        const pdx = player.x - cx, pdz = player.z - cz, dist = Math.sqrt(pdx * pdx + pdz * pdz);
        if (Rr + 0.35 >= dist) {
          SPEC.tested = true;                            // one test per wave
          if (typeof FIGHT !== 'undefined' && FIGHT && !FIGHT.dead && !FIGHT.downed && B.defeatT <= 0) {
            const py = (typeof player !== 'undefined' && player) ? (player.y || 0) : 0;
            if (py < WAVE_HIT_Y) bossHurtLocal(SPEC.dmg, cx, cz, true);
            else if (typeof showToast === 'function') showToast('JUMPED THE WAVE!', true);
          }
        }
      }
    } else if (sf.wave.visible) {
      sf.wave.visible = false; sf.curtain.visible = false;
    }

    /* --- boss lands back down --- */
    if (!SPEC.landed && t >= SKY_LAND_T0) {
      SPEC.landed = true;
      camShake = Math.max(camShake, 1.6);
      bossSfx('stomp', 1);
    }
    if (t >= SKY_END) {
      SPEC.on = false;
      hideSkyFx();
    }
  }
  /* the golden blade cuts a running sky-beam cast short (once per cast: SPEC.broke latches until the next beginWave).
     Authority decides and broadcasts {a:'break'}; every client replays it locally so the beam/ring vanish together. */
  function breakSpecial() {
    if (!SPEC.on) return false;
    SPEC.on = false; SPEC.t = 0; SPEC.jumpY = 0; SPEC.broke = true;
    hideSkyFx();
    B.anim = 'idle'; B.animT = 0; B.animDur = 1e9; B.animLock = 0; B.animLockT = 0;
    B.lockMove = Math.min(B.lockMove, 0.3);
    B.specialCd = Math.max(B.specialCd, 6.0 + Math.random() * 3.0);   // breathing room after the interrupt
    // the Prophet crashes back to the ground in a burst of dust and gold
    triggerDust(B.x, B.z, 2.6, 1.5, true);
    triggerGoldBurst(B.x, 3.2, B.z);
    camShake = Math.max(camShake, 1.2);
    addQuake(1.8, 0.6);
    bossSfx('hit', 1);
    if (typeof showToast === 'function') showToast('THE SKY BEAM IS BROKEN!', true);
    return true;
  }
  /* HOLY BLADE dominance: every landed golden hit staggers the Prophet (clear recoil + attack delay, it also
     interrupts his cast/barrage wind-up) and breaks a running special. Shared by the local hit path and the
     host-side 'dmg' packet (holy:1) so peers replay the same stagger. */
  function bossHolyStagger(byId, fx, fz) {
    B.stagT = HOLY_STAG_T;
    B.flinchT = Math.max(B.flinchT, 0.5);
    B.hitFlashT = 1;
    B.lockMove = Math.max(B.lockMove, 0.45);
    if (B.atkCd < 0.55) B.atkCd = 0.55;
    B.comboLeft = Math.max(0, B.comboLeft - 1);
    if (B.anim === 'cast') { B.anim = 'idle'; B.animT = 0; B.animDur = 1e9; B.animLock = 0; B.animLockT = 0; }
    const broke = breakSpecial();
    if (broke && isAuth()) bossBroadcast({ t: 'boss', a: 'break', i: byId || MP.myId, x: +B.x.toFixed(2), z: +B.z.toFixed(2) });
    triggerGoldBurst(num(fx, B.x), 3.0, num(fz, B.z));
    return broke;
  }

  /* ================= HOLY BLADE PICKUP (phase 2) ================= */
  function holyPresent() {
    if (typeof FIGHT === 'undefined' || !FIGHT || !FIGHT.weapons) return false;
    try { return FIGHT.weapons.has('holy'); } catch (e) { return false; }
  }
  function spawnHolyPickup() {
    if (!B.active || B.dead || B.over) return;
    B.holySpawned = true;
    if (typeof addWeaponModel !== 'function') return;
    if (holyPresent()) return;
    try { addWeaponModel('holy', HOLY_X, HOLY_Z); } catch (e) { }
  }
  function setBeaconVisible(show) {
    if (!beacon) return;
    // children + light intensity only — the group (and its PointLight) stays in the scene graph so the shader light count
    // never changes mid-fight
    if (!beacon.group.visible) beacon.group.visible = true;
    if (beacon.col.visible !== show) beacon.col.visible = show;
    if (beacon.disc.visible !== show) beacon.disc.visible = show;
    if (beacon.tor.visible !== show) beacon.tor.visible = show;
    if (beacon.spr.visible !== show) beacon.spr.visible = show;
    if (!show) beacon.light.intensity = 0;
  }
  function updateBeacon() {
    if (!beacon) return;
    const show = B.active && B.holySpawned && holyPresent();
    setBeaconVisible(show);
    if (!show) return;
    const t = B.t;
    beacon.tor.rotation.z = t * 1.3;
    const ds = 1 + 0.07 * Math.sin(t * 3.2); beacon.disc.scale.set(ds, ds, 1);
    beacon.colMat.opacity = 0.34 + 0.14 * Math.sin(t * 2.6);
    beacon.sprMat.opacity = 0.62 + 0.22 * Math.sin(t * 5.2);
    beacon.light.intensity = 1.2 + 0.45 * Math.sin(t * 4.1);
  }

  /* ================= BOSS ANIMATION (elapsed-time driven; shared by host & clients) ================= */
  function poseBoss(dt) {
    const R = bossRig; if (!R) return;
    const t = B.t, an = B.anim, at = B.animT, dur = Math.max(0.05, B.animDur);
    const p2 = B.phase === 2;
    const idle = Math.sin(t * 1.7), idle2 = Math.sin(t * 0.9 + 1.3);
    let bob = idle * 0.06, tiltX = Math.sin(t * 0.8) * 0.015, tiltZ = Math.sin(t * 0.6) * 0.02, yawShake = 0;
    let neckLift = 0, neckCurl = 0, neckSway = idle2 * 0.06;
    let headPitch = Math.sin(t * 1.1) * 0.05, headYaw = Math.sin(t * 0.55) * 0.14;
    let beak = 0.08 + 0.05 * Math.max(0, Math.sin(t * 2.1));
    let liftL = 0, liftR = 0, kneeL = 0, kneeR = 0, wingOut = 0, topple = 0, dropRoot = 0, eyeK = 1;

    const fk = B.flinchT > 0 ? B.flinchT / 0.32 : 0;
    if (fk > 0) { tiltX += 0.16 * fk; neckLift += 0.32 * fk; yawShake += Math.sin(t * 55) * 0.05 * fk; beak += 0.3 * fk; headPitch += 0.2 * fk; }

    if (an === 'walk') {
      const w = B.walkPhase, s = Math.sin(w);
      liftL = Math.max(0, s) * 0.62; liftR = Math.max(0, -s) * 0.62;
      kneeL = liftL * 1.15; kneeR = liftR * 1.15;
      bob = Math.abs(s) * 0.17 - 0.05;
      neckLift = -0.1 + Math.sin(w * 2) * 0.06;
      headPitch = 0.03 + Math.sin(w * 2 + 0.8) * 0.07;
      tiltX = -0.05 + Math.sin(w * 2) * 0.02; tiltZ = s * 0.035;
    } else if (an === 'scream') {
      const e = animEnv(at, dur, 0.35, 0.45);
      neckLift = 0.55 * e; tiltX = 0.2 * e; headPitch = 0.4 * e;
      beak = 0.08 + 0.92 * e; wingOut = 0.85 * e; yawShake = Math.sin(t * 42) * 0.035 * e; bob = 0.05 * e;
    } else if (an === 'cast') {
      // rear back while the ground target glows, then snap the head forward as the bomb detonates
      const k = clamp(at / dur, 0, 1);
      const rear = sm(clamp(k / 0.72, 0, 1)) * (1 - sm(clamp((k - 0.78) / 0.22, 0, 1)));
      const snap = sm(clamp((k - 0.80) / 0.2, 0, 1));
      neckLift = 0.5 * rear - 0.85 * snap; tiltX = 0.16 * rear - 0.26 * snap; headPitch = 0.3 * rear - 0.4 * snap;
      beak = 0.08 + 0.65 * rear + 0.25 * snap; wingOut = 0.7 * rear + 0.3 * snap;
      yawShake = Math.sin(t * 36) * 0.03 * rear; bob = 0.06 * snap; dropRoot = 0;
    } else if (an === 'stomp') {
      const k = clamp(at / dur, 0, 1);
      const up = sm(clamp(k / 0.55, 0, 1)) * (1 - sm(clamp((k - 0.55) / 0.16, 0, 1)));
      const slam = sm(clamp((k - 0.66) / 0.12, 0, 1)) * (1 - sm(clamp((k - 0.82) / 0.18, 0, 1)));
      liftL = up * 1.05; kneeL = up * 1.35; kneeR = up * 0.25;
      tiltX = 0.1 * up - 0.16 * slam; tiltZ = 0.12 * up; bob = -0.05 * up - 0.14 * slam;
      neckLift = 0.25 * up - 0.55 * slam; headPitch = 0.15 * up - 0.35 * slam;
      beak = 0.08 + 0.5 * up + 0.3 * slam; wingOut = 0.3 * slam + 0.2 * up;
    } else if (an === 'kick') {
      // close-range KICK: wind up (leg back, knee cocked, body leans back, wings flare) → boot snaps
      // forward at KICK_TELE → recover. Fired by startKick() on the authority and replayed on peers.
      const wind = sm(clamp(at / (KICK_TELE * 0.82), 0, 1)) * (1 - sm(clamp((at - KICK_TELE + 0.07) / 0.1, 0, 1)));
      const strike = sm(clamp((at - KICK_TELE + 0.04) / 0.09, 0, 1)) * (1 - sm(clamp((at - KICK_TELE - 0.24) / 0.24, 0, 1)));
      liftR = -0.42 * wind + 1.62 * strike;
      kneeR = 0.55 * wind + 0.18 * strike;
      liftL = 0.12 * wind * (1 - strike); kneeL = 0.28 * wind * (1 - strike) + 0.16 * strike;
      tiltX = 0.20 * wind - 0.34 * strike; tiltZ = -0.06 * wind + 0.10 * strike;
      bob = -0.08 * wind - 0.12 * strike;
      neckLift = 0.30 * wind - 0.55 * strike; headPitch = 0.18 * wind - 0.22 * strike;
      beak = 0.08 + 0.45 * wind + 0.35 * strike;
      wingOut = 0.55 * wind + 0.35 * strike;
      yawShake = (wind + strike) * 0.02 * Math.sin(t * 38);
    } else if (an === 'beak') {
      // BEAK SPIKES: rear up during the ring telegraph, then thrust head/beak hard down at eruption, recover
      const wind = sm(clamp(at / (BEAK_TELE * 0.8), 0, 1)) * (1 - sm(clamp((at - BEAK_TELE * 0.8) / 0.3, 0, 1)));
      const thrust = sm(clamp((at - BEAK_TELE * 0.85) / 0.3, 0, 1)) * (1 - sm(clamp((at - BEAK_TELE - BEAK_RISE - BEAK_HOLD) / 0.4, 0, 1)));
      neckLift = 0.45 * wind - 0.85 * thrust; headPitch = 0.3 * wind - 0.55 * thrust;
      tiltX = 0.18 * wind - 0.3 * thrust; tiltZ = 0.1 * thrust;
      beak = 0.08 + 0.7 * wind + 0.45 * thrust;
      wingOut = 0.6 * wind + 0.4 * thrust;
      bob = 0.05 * wind - 0.12 * thrust;
      yawShake = (wind + thrust) * 0.02 * Math.sin(t * 40);
    } else if (an === 'dead') {
      const k = sm(clamp(at / 1.25, 0, 1));
      topple = 1.32 * k; dropRoot = -0.95 * k;
      neckCurl = 0.9 * k; neckLift = 0.2 * k; headPitch = -0.5 * k; beak = 0.08 + 0.5 * k;
      liftL = 0.45 * k; kneeL = 1.2 * k; liftR = 0.25 * k; kneeR = 0.9 * k;
      wingOut = 0.45 * k; bob = 0; yawShake = 0; headYaw *= (1 - k);
      eyeK = 1 - sm(clamp((at - 0.55) / 0.8, 0, 1));
    }
    if (p2 && (an === 'idle' || an === 'walk')) { yawShake += Math.sin(t * 23) * 0.007; headYaw += Math.sin(t * 3.7) * 0.07; }

    /* --- sky-beam special overrides: roar → leap (legs tucked, wings spread) → aim/beam → fall → land --- */
    let jumpY = 0;
    if (SPEC.on) {
      const st = SPEC.t;
      jumpY = skyJump(st);
      if (st < SKY_ROAR) {
        const e = animEnv(st, SKY_ROAR, 0.22, 0.32);
        wingOut = Math.max(wingOut, 0.95 * e);
        beak = Math.max(beak, 0.08 + 0.88 * e);
        neckLift = 0.5 * e; tiltX += 0.16 * e; headPitch += 0.34 * e;
        yawShake += Math.sin(t * 44) * 0.035 * e; bob = 0.05 * e;
      } else if (st < SKY_LAND_T0) {
        wingOut = 1.12 + 0.20 * Math.sin(t * 10.5);
        liftL = 0.86; liftR = 0.86; kneeL = 1.62; kneeR = 1.62; bob = 0;
        if (st > SKY_HANG_T0 - 0.35 && st < SKY_FALL_T0) {
          // hang + aim beak down at the ring centre, fire
          neckLift = -0.62; headPitch = -0.5; tiltX = 0.12;
          beak = (st > SKY_BEAM_T0 - 0.2 && st < SKY_BEAM_T1) ? 1.12 : 0.6;
          yawShake = Math.sin(t * 38) * 0.02;
        } else if (st < SKY_FALL_T0) {
          neckLift = -0.25; headPitch = -0.1; tiltX = -0.16; beak = Math.max(beak, 0.5);
        } else {
          // falling back down: legs reach for the floor, wings half-spread
          const k = clamp((st - SKY_FALL_T0) / (SKY_LAND_T0 - SKY_FALL_T0), 0, 1);
          liftL = 0.5 * (1 - k); liftR = 0.5 * (1 - k); kneeL = 0.9 * (1 - k); kneeR = 0.9 * (1 - k);
          wingOut = 0.75; neckLift = -0.1; headPitch = -0.05; tiltX = 0.1 * k;
        }
      } else {
        // landing squash
        const lt = st - SKY_LAND_T0;
        const sq = Math.max(0, 1 - lt / 0.32);
        bob = -0.32 * sq; tiltX += 0.14 * sq; neckLift = -0.3 * sq; headPitch = -0.18 * sq;
        wingOut = 0.65 * sq; beak = Math.max(0.08, 0.5 * sq);
        liftL = 0.3 * sq; liftR = 0.3 * sq; kneeL = 0.5 * sq; kneeR = 0.5 * sq;
      }
    }

    /* --- golden-blade stagger: applied after every clip so the flinch always reads (head snaps back, wings
       flare, body rocks, roots shake) --- */
    if (B.stagT > 0) {
      const stk = Math.min(1, B.stagT / HOLY_STAG_T);
      const sn = Math.sin(t * 46);
      tiltX = tiltX * (1 - 0.5 * stk) + 0.26 * stk;
      tiltZ += Math.sin(t * 31) * 0.06 * stk;
      neckLift = neckLift * (1 - 0.4 * stk) + 0.55 * stk;
      headPitch += 0.30 * stk;
      beak = Math.max(beak, 0.08 + 0.55 * stk);
      wingOut = Math.max(wingOut, 0.85 * stk);
      bob -= 0.18 * stk;
      yawShake += sn * 0.085 * stk;
    }

    /* --- apply to rig --- */
    R.root.position.set(B.x, dropRoot + jumpY, B.z);
    R.root.rotation.y = B.yaw + yawShake;
    R.root.rotation.z = topple;
    R.body.position.y = R.bodyY + bob;
    R.body.rotation.x = tiltX; R.body.rotation.z = tiltZ;
    for (let i = 0; i < R.neck.length; i++) {
      const j = R.neck[i];
      j.rotation.x = NECK_REST[i] + neckLift * 0.92 + neckCurl * NECK_CURL[i];
      j.rotation.z = neckSway * (0.35 + 0.13 * i);
    }
    R.head.rotation.x = headPitch; R.head.rotation.y = headYaw; R.head.rotation.z = -neckSway * 0.6;
    R.jaw.rotation.x = -Math.max(0, beak);
    R.hipL.rotation.x = liftL; R.hipR.rotation.x = liftR;
    R.kneeL.rotation.x = -kneeL; R.kneeR.rotation.x = -kneeR;
    R.hipL.position.y = HIP_Y + bob * 0.55; R.hipR.position.y = HIP_Y + bob * 0.55;
    R.wingL.rotation.z = 0.35 + wingOut; R.wingR.rotation.z = -0.35 - wingOut;
    R.wingL.rotation.x = -0.15 - wingOut * 0.35; R.wingR.rotation.x = -0.15 - wingOut * 0.35;

    // glowing whites: idle shimmer -> hard angry flicker in phase 2, boosted by hit flashes
    const flick = p2 ? (0.5 + 0.5 * Math.sin(t * 12)) : 0;
    const hf = B.hitFlashT;
    const glowS = (1.25 + 0.12 * Math.sin(t * 3.1) + flick * 0.6 + hf * 0.5) * (p2 ? 1.22 : 1) * eyeK;
    R.glowL.scale.set(glowS, glowS, 1); R.glowR.scale.set(glowS, glowS, 1);
    R.glowMat.opacity = clamp(0.55 + 0.18 * Math.sin(t * 4.3) + flick * 0.3 + hf * 0.3, 0, 1) * eyeK;
    const ev = ((1.0 + flick * 0.5 + hf * 0.8) * (p2 ? 1.35 : 1)) * (0.12 + 0.88 * eyeK);
    R.eyeMat.color.setRGB(ev, ev * (p2 ? 0.95 : 1), ev * (p2 ? 0.86 : 1));
    R.eyeLight.intensity = (p2 ? 2.1 + 1.5 * flick : 1.25 + 0.2 * Math.sin(t * 2.6)) * (0.04 + 0.96 * eyeK) + hf * 1.6;
    R.eyeLight.color.setHex(p2 ? 0xfff0c8 : 0xfff8ee);
    R.featMat.emissive.setRGB(0.55 * hf, 0.2 * hf, 0.07 * hf);
    R.coatMat.emissive.setRGB(0.55 * hf, 0.2 * hf, 0.07 * hf);
  }

  /* ================= STAGE AMBIENCE (flames, brazier lights, lava pulse, embers) ================= */
  function updateStageAmbient(dt) {
    const t = B.t, p2 = B.phase === 2, rd = 1 + 0.55 * B.redK;
    const fl = stageAnim.flames;
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      const s = 1 + 0.2 * Math.sin(t * 11 + f.ph) + 0.1 * Math.sin(t * 23 + f.ph * 2);
      const fs = 1 + 0.28 * B.redK;                         // braziers flare up in the enraged red sky
      f.m.scale.set(fs * (1 + 0.08 * Math.sin(t * 17 + f.ph)), s * fs, fs * (1 + 0.08 * Math.cos(t * 13 + f.ph)));
      f.m.rotation.y += dt * 1.6;
      f.m.material.opacity = Math.min(1, 0.62 + 0.22 * Math.sin(t * 15 + f.ph) + 0.12 * B.redK);
    }
    const ls = stageAnim.lights;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      l.l.intensity = (l.base + 0.28 * Math.sin(t * 12 + i * 2.1) + 0.12 * Math.sin(t * 27 + i)) * (p2 ? 1.35 : 1) * rd;
    }
    if (stageAnim.floorMat) stageAnim.floorMat.emissiveIntensity = (1.05 + 0.22 * Math.sin(t * 1.6) + 0.08 * Math.sin(t * 4.3)) * (p2 ? 1.35 : 1) * (1 + 0.3 * B.redK);
    const em = stageAnim.embers;
    for (let i = 0; i < em.length; i++) {
      const e = em[i];
      e.y += e.spd * dt; e.x += Math.sin(t * 0.9 + e.ph) * 0.25 * dt; e.z += Math.cos(t * 0.7 + e.ph) * 0.2 * dt;
      if (e.y > 9) { e.y = 0.15; e.x = -18 + Math.random() * 36; e.z = -18 + Math.random() * 36; }
      e.m.position.set(e.x, e.y, e.z);
      e.m.material.opacity = 0.32 + 0.3 * Math.sin(t * 5 + e.ph);
    }
  }

  /* ================= LOCAL PLAYER HITS THE BOSS (wrapped doHit -> bossPlayerHit) ================= */
  const _rayO = new THREE.Vector3(), _rayD = new THREE.Vector3();
  /* crit-only combo chain for boss hits: the boss arena never runs doHit's remote-hit combo registration (so
     FIGHT.comboN/comboT stay 0 and COMBOS.dmg[step] keeps boss damage numbers exactly as before). This mini-chain
     mirrors the 1.35 s combo window purely so light hits can reach the step-3 crit roll on the Prophet. */
  const BOSS_CRIT = { chain: 0, lastT: -999 };
  function bossPlayerHit(def) {
    if (!B.active || B.dead || B.over) return;
    if (typeof FIGHT === 'undefined' || FIGHT.dead || FIGHT.downed || B.defeatT > 0) return;
    if (!def || def.key === 'boss') return;
    const key = def.key || 'punch';
    const holy = key === 'holy' || (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.wpn === 'holy');
    /* airborne boss: normally untouchable once the sky-beam leap is above 2 m, but the golden blade reaches
       much higher (HOLY_AIR_MAX) so the blade holder can still tag him mid-leap */
    if (SPEC.on && SPEC.jumpY > (holy ? HOLY_AIR_MAX : 2.0)) return;
    const dx = B.x - player.x, dz = B.z - player.z, d = Math.hypot(dx, dz) || 1e-3;
    const ranged = !!def.ranged || def.key === 'gun';
    let hit = false;
    if (ranged) {
      _rayO.set(player.x, player.y + eyeH, player.z);
      camera.getWorldDirection(_rayD);
      const ocx = B.x - _rayO.x, ocy = 3.1 - _rayO.y, ocz = B.z - _rayO.z;
      const tca = ocx * _rayD.x + ocy * _rayD.y + ocz * _rayD.z;
      const maxR = (def.range || 20) + 3;
      if (tca > 0.4 && tca < maxR) {
        const d2 = ocx * ocx + ocy * ocy + ocz * ocz - tca * tca;
        if (d2 <= 2.35 * 2.35) hit = true;
      }
    } else {
      const reach = (def.range || 0.86) + BODY_R + 0.55;
      if (d <= reach) {
        const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
        const dot = (dx * fx + dz * fz) / d;
        if (dot > 0.15 || d < BODY_R + 0.95) hit = true;
      }
    }
    if (!hit) return;
    const hv = !!def.heavy;
    let n;
    /* boss damage per weapon class (light -> heavy). def.dmg from attackSpec already carries the 1.6x
       heavy scale for weapons, so the weapon branch only needs a higher clamp for heavies (the old 80
       cap made heavy weapon swings deal the same boss damage as light ones). */
    if (holy) n = hv ? HOLY_DMG_HEAVY : HOLY_DMG;                                   // golden blade: 100 / 128, bypasses the clamp
    else if (key === 'gun') n = Math.round(clamp((def.dmg || 30) * 1.6, 28, 80));   // revolver unchanged
    else if (key === 'punch') n = hv ? Math.round((def.dmg || 18) * 1.11) : Math.round((def.dmg || 11) * 1.09);   // fists: 12 light / 20 heavy (step-1 spec is 11 / 18)
    else if (key === 'kick') n = hv ? 26 : 16;                                      // kick 16 / 26
    else n = Math.round(clamp((def.dmg || 20) * 1.6, 28, hv ? 126 : 80));           // weapons: light 28-80, heavy ~1.6x
    /* crits: same roll + multiplier as the room fights (holy blade is exempt so it stays at ~100).
       Same rule as rollCrit: light/kick hits only crit from the 3rd chained hit onward (34%, counter n/a on
       the boss); heavy hits roll at any step (24% s1 / 34% s3+); gun rolls at step 3 like fireGun (34%). */
    let crit = false;
    if (!holy && typeof rollCrit === 'function') {
      const atkStep = (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.atk && FIGHT.atk.step) || 1;
      const win = ((typeof COMBOS !== 'undefined' && COMBOS && COMBOS.window) || 1.35);
      const now = (typeof totalT === 'number') ? totalT : 0;
      if (now - BOSS_CRIT.lastT <= win) BOSS_CRIT.chain = Math.min(3, BOSS_CRIT.chain + 1);
      else BOSS_CRIT.chain = 1;
      BOSS_CRIT.lastT = now;
      const step = (key === 'gun') ? 3 : Math.max(atkStep, BOSS_CRIT.chain);
      crit = rollCrit(step, false, hv);
      if (crit) n = Math.round(n * ((typeof COMBOS !== 'undefined' && COMBOS && COMBOS.critMul) || 1.8));
    }
    n = Math.max(1, Math.min(260, n));

    // local hit feedback (host & clients alike)
    FIGHT.hitMark = crit ? 0.34 : (holy ? 0.32 : 0.24);
    camShake = Math.max(camShake, crit ? 0.95 : (holy ? 0.95 : 0.22 + (hv ? 0.14 : 0)));
    if (typeof sfx === 'function') sfx(holy || crit ? 'impact' : (hv ? 'impact' : 'hit'), crit ? 1.15 : (holy ? 1 : 0.9));
    if (crit) {
      if (typeof playCritSfx === 'function') playCritSfx();
      if (typeof showToast === 'function') showToast('CRITICAL HIT!', true, true);
    }
    if (holy) {
      if (typeof sfx === 'function') { try { sfx('hit', 1); } catch (e) { } }   // layered, louder golden strike
      bossSfx('explosion', 0.35);
    }
    // impact frame (+ global hit-stop via IMPACT) on holy, crit and heavy hits
    if ((holy || crit || hv) && typeof impactFrame === 'function') impactFrame(holy || crit ? 1 : 0.9);
    const hx = B.x - dx / d * BODY_R, hz = B.z - dz / d * BODY_R;
    const hy = clamp(player.y + 1.45, 1.3, 4.3);
    if (typeof spawnHitFx === 'function') {
      try { spawnHitFx({ x: hx, y: hy, z: hz }, { x: dx, z: dz }, { heavy: !!def.heavy || holy, blocked: false, weapon: (key === 'punch' || key === 'kick') ? '' : key }); } catch (e) { }
    }
    if (holy) {
      triggerGoldBurst(hx, hy, hz);
      // HOLY BLADE dominance: stagger + cast/barrage interrupt + sky-beam break (once per cast)
      bossHolyStagger(MP.myId, hx, hz);
      addQuake(1.1, 0.45);
    }
    spawnFloat('-' + n + (crit ? '!' : ''), hx, hy + 0.7, hz, crit ? 0xffe14a : (holy ? 0xffd54a : ((key === 'punch' || key === 'kick') ? 0xffd0a0 : 0xffe27a)));
    if (isAuth()) bossApplyDamage(n, MP.myId, hx, hz, false);
    else bossSendToHost({ t: 'boss', a: 'dmg', n: n, i: MP.myId, x: +hx.toFixed(2), z: +hz.toFixed(2), holy: holy ? 1 : 0 });
  }

  /* ================= NETWORK MESSAGE HANDLING (routed here by part_19) ================= */
  function handleMsg(d) {
    if (!d || d.t !== 'boss') return false;
    try {
      const a = d.a;
      if (a === 'start') { start(d); return true; }
      if (!B.active) {
        if (a === 'end') B.victory = !!d.win;
        return true;
      }
      if (a === 'tele') {
        B.netX = num(d.bx, B.netX); B.netZ = num(d.bz, B.netZ);
        const dur = Math.max(0.4, +d.dur || 2.0);
        if (!SPEC.on) setBossAnim(d.k === 'stomp' ? 'stomp' : 'cast', dur, dur);
        if (!isAuth()) spawnTelegraph(num(d.x, STAGE_X), num(d.z, 0), num(d.r, 2.3), num(d.dmg, 0), dur, d.k === 'stomp' ? 'stomp' : 'boom', false);
        return true;
      }
      if (a === 'atk') {
        B.netX = num(d.bx, B.netX); B.netZ = num(d.bz, B.netZ);
        if (d.k === 'wave') {
          // phase-2 SKY BEAM special: every client replays the same roar → leap → beam → ring wave locally
          beginWave(num(d.x, STAGE_X), num(d.z, STAGE_Z), num(d.dmg, 30), num(d.r, WAVE_R), num(d.dur, WAVE_DUR));
          return true;
        }
        const x = num(d.x, STAGE_X), z = num(d.z, 0), r = num(d.r, 2.3), big = d.k !== 'stomp';
        // phase-2 blasts replay at the same visual scale the authority used (falls back to local phase if absent)
        const defVis = (big && B.phase === 2) ? (d.sub ? NUKE_VIS_SUB : NUKE_VIS) : 1;
        const vis = clamp(num(d.nv, defVis), 0.5, 2.2);
        hideSlotNear(x, z);
        if (!SPEC.on) setBossAnim('cast', 0.4, 0);   // quick head-snap on the detonation frame
        triggerExplosion(x, z, r, big, vis);
        hitLocalInRadius(x, z, r, num(d.dmg, 0), big);
        return true;
      }
      if (a === 'break') {
        // a golden-blade hit interrupted the sky-beam special on the authority
        B.netX = num(d.bx, B.netX); B.netZ = num(d.bz, B.netZ);
        breakSpecial();
        return true;
      }
      if (a === 'kick') {
        // close-range kick: every client replays the wind-up pose/cue and, on 'hit', tests its OWN player
        B.netX = num(d.x, B.netX); B.netZ = num(d.z, B.netZ);
        const kyaw = num(d.yaw, B.yaw);
        B.kickYaw = kyaw;
        if (!isAuth()) B.yaw = kyaw;                        // face the kick direction so the pose reads on peers
        if (d.ph === 'tele') {
          if (!SPEC.on) setBossAnim('kick', KICK_TELE + 0.46, 0.1);
          bossSfx('kickTele', 0.95);
        } else {
          if (!SPEC.on && B.anim !== 'kick') setBossAnim('kick', KICK_TELE + 0.46, 0.1);
          kickResolveLocal(num(d.x, B.x), num(d.z, B.z), kyaw, num(d.dmg, kickDmgValue()));
        }
        return true;
      }
      if (a === 'hp') {
        const me = (typeof MP !== 'undefined' && MP && d.i === MP.myId);
        if (!me) B.flinchT = Math.max(B.flinchT, 0.3);
        applyHpValue(d.hp, me ? 0 : (+d.n || 0), num(d.x, undefined), num(d.z, undefined));
        return true;
      }
      if (a === 'dmg') {
        if (isAuth()) {
          B.flinchT = Math.max(B.flinchT, 0.3);
          if (d.holy) bossHolyStagger(d.i, num(d.x, B.x), num(d.z, B.z));   // blade hit from a peer: same stagger/break
          bossApplyDamage(+d.n || 0, d.i, num(d.x, B.x), num(d.z, B.z), true);
        }
        return true;
      }
      if (a === 'end') {
        B.endPending = true;
        if (d.win) {
          if (!B.dead) { B.hp = 0; bossDie(); }
          B.victory = true;
          if (isAuth()) stop();
          else if (B.overT >= FINAL_END) stop();
        } else {
          B.victory = false;
          stop();
        }
        return true;
      }
    } catch (e) { if (W.console) W.console.error('boss msg error', e, d); return true; }
    return true;
  }

  /* ================= FRAME HOOK ================= */
  frameHooks.push(function bossFrame(dt) {
    if (!B.active) return;
    if (!(dt > 0)) dt = 0; else if (dt > 0.05) dt = 0.05;
    B.t += dt;
    if (B.animT < 1e8) B.animT += dt;
    if (B.flinchT > 0) B.flinchT = Math.max(0, B.flinchT - dt);
    if (B.stagT > 0) B.stagT = Math.max(0, B.stagT - dt);
    // AI attack gate: expires on its own clock even if the cast/scream clip is still playing
    if (B.animLockT > 0) { B.animLockT = Math.max(0, B.animLockT - dt); if (B.animLockT <= 0) B.animLock = 0; }
    if (B.hitFlashT > 0) B.hitFlashT = Math.max(0, B.hitFlashT - dt * 3.5);
    // player KO: after the short defeat beat the encounter ends and returns to the main room (no respawn loop)
    if (B.defeatT > 0) {
      B.defeatT -= dt;
      if (B.defeatT <= 0) {
        if (B.active && typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.downed || FIGHT.dead || FIGHT.hp <= 0)) { endDefeat(); return; }
        B.defeatT = 0;
      }
    }
    // safety net: if the local player somehow goes down without passing through bossHurtLocal/bossDownLocal, end the fight too
    if (!B.over && !B.dead && typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.downed || FIGHT.dead || FIGHT.hp <= 0) && B.defeatT <= 0) {
      B.defeatT = DEFEAT_KO_T; B.respawnT = 0;
    }
    // one-shot clips (scream / cast / stomp) hand control back to idle when their clock runs out
    if (B.anim !== 'idle' && B.anim !== 'walk' && B.anim !== 'dead' && B.animT > B.animDur) { B.anim = 'idle'; B.animT = 0; B.animDur = 1e9; B.animLock = 0; B.animLockT = 0; }

    // holy blade carrier tracking: if the carrier goes down (boss or player kill) drop the pickup back at the beacon
    if (typeof FIGHT !== 'undefined' && FIGHT) {
      if (FIGHT.wpn === 'holy') B.holyHeld = true;
      else if (B.holyHeld) {
        B.holyHeld = false;
        if (B.holySpawned && (FIGHT.dead || FIGHT.downed || FIGHT.hp <= 0)) spawnHolyPickup();
      }
    }

    if (isAuth()) aiTick(dt);
    else { B.x += (B.netX - B.x) * Math.min(1, dt * 3.5); B.z += (B.netZ - B.z) * Math.min(1, dt * 3.5); }

    // kick launch flight (client-side replay of the knockback + landing stun)
    updateKickFlight(dt);

    // phase-2 world theatre: blood-red sky lerp (1.2 s) → continuous earthquakes + distant horizon nukes
    if (B.redK !== B.redTarget) {
      const step = dt / RED_LERP_T;
      B.redK = B.redTarget > B.redK ? Math.min(B.redTarget, B.redK + step) : Math.max(B.redTarget, B.redK - step);
      applyRed(B.redK);
    }
    if (!B.over && !B.dead && B.phase === 2) {
      B.quakeNext -= dt;
      if (B.quakeNext <= 0) { B.quakeNext = srr(TREMOR_MIN, TREMOR_MAX); doTremor(); }
      B.distNext -= dt;
      if (B.distNext <= 0) { B.distNext = srr(DIST_MIN, DIST_MAX); spawnDistant(0); }
    }

    updateSlots(dt);
    updateBeaks(dt);
    if (B.over) updateFinale(dt);
    poseBoss(dt);
    updateSky(dt);
    updateClouds(dt);
    updateBooms(dt);
    updateDust(dt);
    updateQuake(dt);
    updateFloats(dt);
    updateGolds(dt);
    updateBeacon();
    updateStageAmbient(dt);
    updateDistant(dt);
    syncHud();
  });

  /* ================= START / STOP ================= */
  function applyStageEnv(on) {
    if (typeof scene === 'undefined') return;
    if (on) {
      if (!B.envSet) {
        B.savedFogD = scene.fog ? scene.fog.density : 0; B.savedFogC = scene.fog ? scene.fog.color.getHex() : 0;
        B.savedBgC = (scene.background && scene.background.isColor) ? scene.background.getHex() : 0;
        B.savedFar = camera.far; B.envSet = true;
      }
      if (scene.fog) { scene.fog.density = 0.0105; if (scene.fog.color) scene.fog.color.setHex(0x1c0b0c); }
      if (scene.background && scene.background.isColor) scene.background.setHex(0x080406);
      camera.far = Math.max(340, camera.far); camera.updateProjectionMatrix();
      if (typeof worldRoot !== 'undefined' && worldRoot) { B.savedWorldVis = worldRoot.visible; worldRoot.visible = false; }
    } else if (B.envSet) {
      if (scene.fog) { scene.fog.density = B.savedFogD; if (scene.fog.color) scene.fog.color.setHex(B.savedFogC); }
      if (scene.background && scene.background.isColor) scene.background.setHex(B.savedBgC);
      camera.far = B.savedFar || 60; camera.updateProjectionMatrix();
      if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = B.savedWorldVis !== false;
      B.envSet = false;
    }
  }

  function start(opts) {
    if (B.active) return false;
    if (typeof player === 'undefined' || typeof FIGHT === 'undefined') return false;
    buildHud();
    buildStage();
    buildBoss();
    buildFx();
    bossBuildPhase = 4;   // built (start() is the synchronous fallback; cutscene chunks no longer needed)
    if (!stageG || !bossRig) return false;

    // remember where the player was in the room so stop() can put them back
    B.saved = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
    parkBots();
    for (let i = 0; i < B.colRefs.length; i++) { if (colliders.indexOf(B.colRefs[i]) < 0) colliders.push(B.colRefs[i]); }

    // reset boss state
    B.hp = BOSS_HP_MAX; B.phase = 1; B.dead = false; B.over = false; B.overT = 0; B.finStep = 0; B.endSent = false; B.endPending = false; B.victory = false;
    B.t = 0; B.x = STAGE_X; B.z = STAGE_Z - 12; B.yaw = Math.PI; B.netX = B.x; B.netZ = B.z;
    B.atkCd = 3.6; B.lockMove = 2.2; B.comboLeft = 0; B.comboT = 0; B.respawnT = 0; B.respawnN = 0; B.defeatT = 0;
    B.flinchT = 0; B.stagT = 0; B.subCount = 0; B.hitFlashT = 0; B.walkPhase = 0; B.anim = 'scream'; B.animT = 0; B.animDur = 2.0; B.animLock = 2.0; B.animLockT = 2.0;
    B.specialLeft = 0; B.specialCd = 0; B.holySpawned = false; B.holyHeld = false;
    B.closeT = 0; B.kickCd = 0; B.kickT = 0; B.kickYaw = 0;
    B.redK = 0; B.redTarget = 0; B.quakeNext = 4; B.distNext = 5; B.distN = 0;
    KFLY.on = false; KFLY.t = 0; KFLY.stun = 0;
    SPEC.on = false; SPEC.t = 0; SPEC.jumpY = 0; SPEC.tested = false; SPEC.broke = false;
    QUAKE.t = 0; QUAKE.dur = 0; QUAKE.amp = 0;
    clearSlots(); clearBooms(); clearFloats(); clearBeaks(); hideSkyFx();
    setBeaconVisible(false);
    resetBossRig();

    stageG.visible = true; bossRig.root.visible = true;
    B.active = true; API.active = true;
    applyStageEnv(true);
    applyRed(0);

    // re-enable the player & move them to the stage spawn
    if (FIGHT.dead || FIGHT.downed) { if (typeof resetSelf === 'function') resetSelf(); }
    teleportLocal(STAGE_X, 12, 0, 0.05);
    camera.position.set(player.x, player.y + eyeH, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);

    document.body.classList.add('boss-active');
    showHud(true); hudDirty(); syncHud();
    bossSfx('roar', 1);
    if (typeof showToast === 'function') showToast('THE PROPHET AWAKENS!', true);
    if (typeof mpSendState === 'function') { try { mpSendState(); } catch (e) { } }
    return true;
  }

  function stop() {
    if (!B.active) {
      B.defeatT = 0; B.respawnT = 0;
      showHud(false); if (stageG) stageG.visible = false; if (bossRig) bossRig.root.visible = false;
      hideSkyFx(); setBeaconVisible(false);
      return false;
    }
    B.active = false; API.active = false;

    // remove stage colliders from the live array
    for (let i = 0; i < B.colRefs.length; i++) {
      const idx = colliders.indexOf(B.colRefs[i]);
      if (idx >= 0) colliders.splice(idx, 1);
    }
    clearSlots(); clearBooms(); clearFloats();
    SPEC.on = false; SPEC.t = 0; SPEC.jumpY = 0; SPEC.broke = false; hideSkyFx();
    QUAKE.t = 0; QUAKE.dur = 0; QUAKE.amp = 0;
    B.stagT = 0; B.subCount = 0;
    B.closeT = 0; B.kickCd = 0; B.kickT = 0; KFLY.on = false; KFLY.t = 0; KFLY.stun = 0;
    B.redTarget = 0; B.redK = 0; applyRed(0);            // restore the phase-1 palette (fog/bg restored by applyStageEnv below)
    setBeaconVisible(false);
    // remove only our golden blade pickup (room weapons / rounds are managed by part_06 elsewhere)
    if (typeof removeWeaponModel === 'function') {
      try { if (holyPresent()) removeWeaponModel('holy'); } catch (e) { }
    }
    if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.wpn === 'holy') {
      FIGHT.wpn = ''; FIGHT.ammo = 0;
      if (typeof refreshViewWeapon === 'function') { try { refreshViewWeapon(); } catch (e) { } }
    }
    B.holySpawned = false; B.holyHeld = false; B.specialLeft = 0; B.specialCd = 0;
    if (stageG) stageG.visible = false;
    if (bossRig) bossRig.root.visible = false;
    restoreBots();
    applyStageEnv(false);
    B.respawnT = 0; B.defeatT = 0; B.comboLeft = 0; B.over = false; B.dead = false; B.endPending = false; B.lockMove = 0;
    if (hudEls) { showHud(false); }
    document.body.classList.remove('boss-active');

    // put the local player back where they were in the room (alive)
    const s = B.saved; B.saved = null;
    if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.downed || FIGHT.dead || FIGHT.hp <= 0)) {
      if (typeof resetSelf === 'function') resetSelf();
      else { FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; if (typeof maxHpVal === 'function') FIGHT.hp = maxHpVal(); }
    }
    // after the Prophet encounter ends, always spawn back in the main room (bedroom start), not where the player entered
    {
      const hs = (typeof START !== 'undefined' && START) ? START : { x: -0.725, z: 0.575, yaw: -0.24, pitch: -0.04 };
      player.x = hs.x; player.y = 0; player.z = hs.z; player.yaw = hs.yaw; player.pitch = hs.pitch;
      player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
      yVis = 0; seated = false; sitBlend = 0;
    }
    try { if (typeof applyPose === 'function') applyPose(); } catch (e) { }
    if (typeof mpSendState === 'function') { try { mpSendState(); } catch (e) { } }
    return true;
  }

  function cameraBounds() {
    if (!B.active) return null;
    return { x1: STAGE_X - 19.15, x2: STAGE_X + 19.15, z1: -19.15, z2: 19.15, y1: 0.22, y2: 18 };
  }

  function state() {
    const players = [];
    let slotN = 0, dustN = 0;
    for (let i = 0; i < SLOTS.length; i++) if (SLOTS[i].on) slotN++;
    for (let i = 0; i < DUST.length; i++) if (DUST[i].on) dustN++;
    try {
      players.push({ id: (MP && MP.myId) || 'me', n: (MP && MP.name) || 'You', x: +player.x.toFixed(2), z: +player.z.toFixed(2), hp: Math.round(FIGHT.hp), dead: !!FIGHT.dead, local: true });
      if (typeof MP !== 'undefined' && MP && MP.remotes) {
        MP.remotes.forEach((r, id) => {
          if (!r || !r.cur) return;
          players.push({ id: id, n: r.name || 'Player', x: +r.cur.x.toFixed(2), z: +r.cur.z.toFixed(2), hp: r.tgt ? Math.round(r.tgt.hp) : 0, dead: !!(r.tgt && r.tgt.dead), local: false });
        });
      }
    } catch (e) { }
    return {
      active: B.active, hp: Math.round(B.hp), phase: B.phase, boss: { x: +B.x.toFixed(2), z: +B.z.toFixed(2) },
      players: players, authority: isAuth(), dead: B.dead, over: B.over, victory: B.victory, anim: B.anim,
      respawnT: +B.respawnT.toFixed(2), defeatT: +B.defeatT.toFixed(2), t: +B.t.toFixed(2),
      name: BOSS_NAME, specialLeft: B.specialLeft, specialCd: +B.specialCd.toFixed(2), special: SPEC.on,
      waveR: SPEC.on ? +(SPEC.r * clamp((SPEC.t - SKY_WAVE_T0) / SPEC.dur, 0, 1)).toFixed(2) : 0,
      jumpY: +SPEC.jumpY.toFixed(2), holy: holyPresent(), holySpawned: B.holySpawned, holySpot: { x: HOLY_X, z: HOLY_Z },
      /* phase-2 enrage readouts: triple-blast subs per cast, live telegraphs/dust puffs, earthquake tail, blade stagger */
      subs: B.subCount, slots: slotN, dust: dustN, nukeVis: NUKE_VIS, subVis: NUKE_VIS_SUB,
      quake: +QUAKE.t.toFixed(2), quakeAmp: +QUAKE.amp.toFixed(2), stag: +B.stagT.toFixed(2),
      specialBroke: !!SPEC.broke, holyAirMax: HOLY_AIR_MAX,
      /* close-range kick punish (2 s proximity → telegraphed launch) */
      kickCd: +B.kickCd.toFixed(2), closeT: +B.closeT.toFixed(2), kickT: +B.kickT.toFixed(2),
      kickFly: !!KFLY.on, kickStun: +KFLY.stun.toFixed(2),
      kick: {
        range: KICK_RANGE, hitR: KICK_HIT_R, build: KICK_BUILD, tele: KICK_TELE, dmgFrac: KICK_DMG_FRAC,
        cd: +B.kickCd.toFixed(2), closeT: +B.closeT.toFixed(2), windup: +B.kickT.toFixed(2),
        flying: !!KFLY.on, stun: +KFLY.stun.toFixed(2)
      },
      /* phase-2 world theatre: red sky flag + lerp progress, next tremor countdown, distant bursts */
      red: +B.redK.toFixed(2), redSky: B.redTarget > 0.5, redTarget: B.redTarget,
      quakeT: +B.quakeNext.toFixed(2), distant: distantActive(), distantN: B.distN,
      cadence: { boomCd: B.phase === 2 ? P2_BOOM_CD : 3.1, comboGap: B.phase === 2 ? P2_COMBO_GAP : 0.56, stompCd: B.phase === 2 ? P2_STOMP_CD : 2.2, boomDur2: [BOMB_DUR2_MIN, BOMB_DUR2_MAX], tremor: [TREMOR_MIN, TREMOR_MAX], distant: [DIST_MIN, DIST_MAX], kickCd: [KICK_CD_MIN, KICK_CD_MAX] }
    };
  }

  /* ================= WRAPPERS ON EXISTING PART FUNCTIONS ================= */
  if (typeof inWorld === 'function') {
    const _origInWorld = inWorld;
    inWorld = function (x, z, m) {
      if (B.active) {
        const lx = x - STAGE_X;
        if (lx > -ARENA + m && lx < ARENA - m && z > -ARENA + m && z < ARENA - m) return true;
      }
      return _origInWorld(x, z, m);
    };
  }
  const _origDoHit = (typeof doHit === 'function') ? doHit : null;
  if (_origDoHit) {
    doHit = function (def) {
      const r = _origDoHit(def);
      if (B.active) { try { bossPlayerHit(def); } catch (e) { } }
      return r;
    };
  }
  const _origTeleportPlayer = (typeof teleportPlayer === 'function') ? teleportPlayer : null;
  if (_origTeleportPlayer) {
    teleportPlayer = function (x, z, yaw) {
      // a room round/login teleport out of the arena ends the encounter (defeat, no trap / no stage redirect)
      if (B.active && (x < STAGE_X - 60 || x > STAGE_X + 60 || z < -60 || z > 60)) {
        try { if (B.over || B.dead) stop(); else endDefeat(); } catch (e) { try { stop(); } catch (e2) { } }
      }
      return _origTeleportPlayer(x, z, yaw);
    };
  }
  const _origResetPlayer = (typeof resetPlayer === 'function') ? resetPlayer : null;
  if (_origResetPlayer) {
    resetPlayer = function () {
      // pressing R during the fight ends the encounter and performs the normal main-room reset
      if (B.active) {
        try { if (B.over || B.dead) stop(); else endDefeat(); } catch (e) { try { stop(); } catch (e2) { } }
      }
      return _origResetPlayer();
    };
  }

  /* ================= PREWARM (staged loader): build the arena, boss and FX pools now and render them once =================
     Without this the first easter-egg trigger / arena entry built all of it synchronously inside start() and the very
     next frame had to compile ~50 new shader programs + upload several 1024² canvas textures (measured: a 1.4 s main
     thread task the moment the cutscene cut to the arena). The task below builds everything in yielded chunks during
     the loader; show() temporarily puts the scene into the exact state start() renders in (stage visible, environment
     swapped, camera inside the arena) so build.py's extra warm-up frames compile the programs; hide() restores. */
  if (W && typeof camera !== 'undefined' && typeof scene !== 'undefined') {
    const PW = { snapped: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 0 };
    (W.__prewarm = W.__prewarm || []).push({
      // Lazy (highest prio): built by the idle queue right after boot so the loader stays short;
      // normally finished long before the TV trigger. start() still builds on demand if rushed.
      lazy: true, lazyPrio: 11,
      run: async function () {
        try { buildHud(); } catch (e) { }
        try { buildStage(); } catch (e) { }
        if (typeof W.__bootPause === 'function') await W.__bootPause();
        try { buildBoss(); } catch (e) { }
        if (typeof W.__bootPause === 'function') await W.__bootPause();
        try { buildFx(); } catch (e) { }
      },
      show: function () {
        if (!stageG || !bossRig || B.active || PW.snapped) return;
        PW.snapped = true;
        PW.pos.copy(camera.position); PW.quat.copy(camera.quaternion); PW.fov = camera.fov;
        applyStageEnv(true);
        applyRed(0);
        stageG.visible = true; bossRig.root.visible = true;
        // warm the phase-2 world-theatre sprite pool (opacity 0 → invisible, but drawn/uploaded once)
        try {
          for (let i = 0; i < DISTANT.length; i++) {
            const e = DISTANT[i]; e.on = false; e.t = 0;
            for (let j = 0; j < e.fire.length; j++) { e.fire[j].mat.opacity = 0; e.fire[j].sp.position.set(STAGE_X, 90, STAGE_Z - 60); e.fire[j].sp.scale.set(20, 20, 1); e.fire[j].sp.visible = true; }
            for (let j = 0; j < e.smoke.length; j++) { e.smoke[j].mat.opacity = 0; e.smoke[j].sp.position.set(STAGE_X, 90, STAGE_Z - 60); e.smoke[j].sp.scale.set(20, 20, 1); e.smoke[j].sp.visible = true; }
            e.flash.mat.opacity = 0; e.flash.sp.position.set(STAGE_X, 90, STAGE_Z - 60); e.flash.sp.scale.set(20, 20, 1); e.flash.sp.visible = true;
          }
          if (distLight) distLight.intensity = 0;
        } catch (e) { }
        // force every pooled explosion / FX / pickup material into the current stage light context (opacity stays 0
        // for the pools; the warm frame draws them so programs, textures and vertex buffers are all ready up front)
        try {
          for (let i = 0; i < SLOTS.length; i++) SLOTS[i].mesh.visible = true;
          for (let i = 0; i < BOOMS.length; i++) {
            const b = BOOMS[i]; b.ring.visible = true; b.core.visible = true;
            for (let p = 0; p < b.parts.length; p++) b.parts[p].sp.visible = true;
          }
          for (let i = 0; i < CLOUDS.length; i++) {
            const c = CLOUDS[i];
            for (let p = 0; p < c.fire.length; p++) c.fire[p].sp.visible = true;
            for (let p = 0; p < c.smoke.length; p++) c.smoke[p].sp.visible = true;
            c.flash.visible = true; c.shock.visible = true;
          }
          for (let i = 0; i < DUST.length; i++) DUST[i].sp.visible = true;
          for (let i = 0; i < GOLDS.length; i++) {
            const g2 = GOLDS[i]; g2.flash.visible = true;
            for (let p = 0; p < g2.parts.length; p++) g2.parts[p].sp.visible = true;
          }
          for (let i = 0; i < FLOATS.length; i++) FLOATS[i].sp.visible = true;
          try { buildBeakPool(); for (let i = 0; i < BEAKS.length; i++) { const bk = BEAKS[i]; bk.group.visible = true; bk.group.position.set(STAGE_X + (i % 5 - 2) * 2.2, 0, STAGE_Z - 6 - ((i / 5) | 0) * 2.2); bk.ring.visible = true; bk.ring.position.set(bk.group.position.x, 0.06, bk.group.position.z); } } catch (e) { }
          if (skyFx) {
            skyFx.beam.visible = true; skyFx.beam2.visible = true; skyFx.imp.visible = true; skyFx.scorch.visible = true;
            skyFx.wave.visible = true; skyFx.curtain.visible = true;
            for (let i = 0; i < skyFx.glow.length; i++) skyFx.glow[i].visible = true;
          }
          if (beacon) {
            beacon.group.visible = true; beacon.col.visible = true; beacon.disc.visible = true;
            beacon.tor.visible = true; beacon.spr.visible = true;
          }
        } catch (e) { }
        B.x = STAGE_X; B.z = STAGE_Z - 12; B.yaw = Math.PI; resetBossRig();
        // stand inside the arena looking at the boss so the boss, floor, rocks, sky, braziers and embers all render
        camera.position.set(STAGE_X, 2.7, STAGE_Z + 6.0);
        camera.lookAt(STAGE_X, 3.0, STAGE_Z - 12);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
      },
      hide: function () {
        if (!PW.snapped) return;
        PW.snapped = false;
        if (stageG) stageG.visible = false;
        if (bossRig) bossRig.root.visible = false;
        try { clearSlots(); clearBooms(); clearClouds(); clearDust(); clearFloats(); clearDistant(); hideSkyFx(); setBeaconVisible(false); clearBeaks(); } catch (e) { }
        applyRed(0);
        applyStageEnv(false);
        camera.position.copy(PW.pos); camera.quaternion.copy(PW.quat); camera.fov = PW.fov;
        camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
        resetBossRig();
        B.x = STAGE_X; B.z = STAGE_Z - 12; B.yaw = Math.PI;
      }
    });
  }

  /* ================= PUBLIC API ================= */
  const API = {
    active: false,
    HPMax: BOSS_HP_MAX,
    start: function (opts) { try { return start(opts); } catch (e) { if (W.console) W.console.error('boss start error', e); if (B.active) { try { stop(); } catch (e2) { } } return false; } },
    stop: function () { try { return stop(); } catch (e) { return false; } },
    handleMsg: function (d) { return handleMsg(d); },
    state: function () { return state(); },
    cameraBounds: function () { return cameraBounds(); }
  };
  W.__bossStage = API;
})();