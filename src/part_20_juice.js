/* ================= JUICE PASS (part 1): SURFACE AUDIO · PROP CLATTER · VARIED HITS · REVERB + DISTANCE MUFFLING · SQUASH & STRETCH =================
   Loaded last, shares the closure scope with every other part. Hooks (no edits to other parts):
   - surfaceAt(x, z) -> 'wood' | 'carpet' | 'tile' | 'out' from the room layout rects (bedroom / living / rug / doormat / kitchen / bathroom).
   - stepSfx(x, z, speed, crouch) is called by part_09's footstep hook; plays sfx('step_<surface>') with speed/crouch volume+pitch.
   - Remote avatars & bots (MP.remotes): gait-phase footsteps, landing thuds, hit thuds and swing-land stretches, all distance-muffled (sfxAt -> far bus).
   - Dynamic props (window.__props.list): collision/landing/topple detection from velocity deltas -> material clatter (bottle/can/cup=plastic,
     plate=ceramic, box=cardboard, dumbbell=metal). No edits to part_14 needed.
   - playCritSfx is wrapped to layer sfx('crit') (sub thump + crunch) under the existing crit boom.
   - Wall splat: a sudden speed collapse of the local player (knockback into geometry) fires sfx('splat') + squash.
   - Squash & stretch: a damped spring per actor (selfBody, each remote/bot root) adds a ±6–9% non-uniform scale offset on top of the
     character's base scale (captured once — makeCharacter sets root scale (1, height, 1)). All state is preallocated; zero per-frame
     allocations (no closures/vectors created in the hook). */

/* ---------- floor surface from world XZ (rects from part_01/02b: bedroom, living rug, hall doormat, kitchen run, bathroom) ---------- */
function surfaceAt(x, z) {
  const K = (typeof WORLD_SCALE === 'number') ? WORLD_SCALE : 1.25;
  // rugs: living-room cream rug (local 1.72, 4.72; 1.55 x 1.05) + hall doormat (local 3.55, 3.1; 0.55 x 0.8)
  if (x > 0.945 * K && x < 2.495 * K && z > 4.195 * K && z < 5.245 * K) return 'carpet';
  if (x > 3.275 * K && x < 3.825 * K && z > 2.70 * K && z < 3.50 * K) return 'carpet';
  // bathroom: fully tiled floor
  if (x > 8.2 * K && x < 10.6 * K && z > -1.3 * K && z < 1.3 * K) return 'tile';
  // kitchen corner of the living room: far-wall run + west-wall sink run
  if (x > -3.0 * K && x < -0.5 * K && z > 5.55 * K && z < 7.2 * K) return 'tile';
  if (x > -3.0 * K && x < -2.05 * K && z > 5.35 * K && z < 7.2 * K) return 'tile';
  // wood planks: bedroom, living room, hallway, bedroom doorway threshold
  if (x > -1.8 * K && x < 1.8 * K && z > -1.8 * K && z < 1.8 * K) return 'wood';
  if (x > -3.0 * K && x < 3.0 * K && z > 2.0 * K && z < 7.2 * K) return 'wood';
  if (x > 3.0 * K && x < 7.3 * K && z > 2.5 * K && z < 3.7 * K) return 'wood';
  if (x > -1.165 * K && x < -0.315 * K && z > 1.8 * K && z < 2.0 * K) return 'wood';
  return 'out';
}

/* ---------- local footstep (called from part_09's bob-driven step hook) ----------
   speed / crouch shape volume + pitch, surface nudges the tone, and a left/right alternation adds a few cents of
   foot-to-foot pitch difference on top of part_09's 4-variant round robin (no allocations per step). */
let STEP_ALT = 1;
function stepSfx(x, z, speed, crouch) {
  if (typeof sfx !== 'function') return;
  const sp = Math.max(0.35, speed || 1.55), cr = Math.max(0, Math.min(1, crouch || 0));
  const sprint = Math.max(0, Math.min(1, (sp - 1.85) / 0.75));
  const walk = Math.max(0, Math.min(1, (sp - 0.45) / 1.15));
  const surf = surfaceAt(x, z); // 'out' -> sand-like foley profile in part_09 (no sand rect exists; none invented)
  const surfPitch = surf === 'tile' ? 1.025 : surf === 'carpet' ? 0.955 : surf === 'out' ? 0.98 : 1.0;
  const vol = Math.max(0.22, 0.40 + 0.17 * walk + 0.22 * sprint - 0.16 * cr);
  STEP_ALT = -STEP_ALT;
  const footPitch = STEP_ALT > 0 ? 1.018 : 0.982;
  const pitch = (1 - 0.09 * cr + 0.045 * sprint) * surfPitch * footPitch;
  let shoe = 'sneakers';
  try { const L = (typeof PLAYER_LOOK !== 'undefined') ? PLAYER_LOOK : null; if (L && L.shoeStyle === 'canvas') shoe = 'canvas'; } catch (e) { }
  // local stereo: foot side ±0.12 + small jitter (part_09 creates the panner; mono fallback if unsupported)
  const pan = STEP_ALT * 0.12 + (Math.random() * 0.06 - 0.03);
  sfx('foot_' + surf, vol, pitch, 0, { pan: pan, shoe: shoe, foot: STEP_ALT, speed: sp });
}

(function initJuice20() {
  /* ---------- prop kind -> clatter material ---------- */
  const CLAT = { bottle: 'clat_plastic', can: 'clat_plastic', cup: 'clat_plastic', plate: 'clat_ceramic', box: 'clat_cardboard', dumbbell: 'clat_metal' };

  /* ---------- positional sfx: inverse-distance gain + far-bus (lowpass) mix by listener distance ---------- */
  function sfxAt(name, x, z, vol, pitch, opts) {
    if (typeof sfx !== 'function') return;
    const dx = x - player.x, dz = z - player.z;
    const d2 = dx * dx + dz * dz;
    const dist = Math.sqrt(d2);
    const isFoot = name && name.indexOf('foot_') === 0;
    if (isFoot && d2 > 256) return; // 16m cutoff: inaudible steps cost no nodes
    const att = 1 / (1 + 0.16 * dist);
    const far = dist > 1.0 ? Math.min(1, (dist - 1.0) / 6.5) : 0;
    if (isFoot) {
      // bearing pan: right-vector dot delta, clamped ±0.55; far steps (>6m) drop to thump+scuff (2 layers)
      let pan = 0;
      if (dist > 0.3) {
        const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
        pan = (dx * rx + dz * rz) / dist * 0.55;
        if (pan > 0.55) pan = 0.55; else if (pan < -0.55) pan = -0.55;
      }
      const o = { pan: pan, farSteps: dist > 6, shoe: (opts && opts.shoe) || 'sneakers', foot: opts ? opts.foot : 0, speed: opts ? opts.speed : 1.8 };
      sfx(name, vol * att, pitch || 1, far, o);
      return;
    }
    sfx(name, vol * att, pitch || 1, far);
  }

  /* ---------- spring-based squash & stretch (no timers, no allocations) ---------- */
  const SPR_K = 420, SPR_C = 26, MAX_SQ = 0.095;
  function newSpring(bx, by, bz) { return { ox: 0, oy: 0, oz: 0, vx: 0, vy: 0, vz: 0, bx: bx, by: by, bz: bz, on: false, dirty: false }; }
  function springKick(s, x, y, z) { s.ox += x; s.oy += y; s.oz += z; s.on = true; }
  function springTick(s, dt) {
    if (!s.on) return false;
    s.vx += (-SPR_K * s.ox - SPR_C * s.vx) * dt; s.ox += s.vx * dt;
    s.vy += (-SPR_K * s.oy - SPR_C * s.vy) * dt; s.oy += s.vy * dt;
    s.vz += (-SPR_K * s.oz - SPR_C * s.vz) * dt; s.oz += s.vz * dt;
    if (Math.abs(s.ox) + Math.abs(s.oy) + Math.abs(s.oz) < 0.0015 && Math.abs(s.vx) + Math.abs(s.vy) + Math.abs(s.vz) < 0.02) {
      s.ox = s.oy = s.oz = s.vx = s.vy = s.vz = 0; s.on = false;
    }
    return true;
  }
  function springApply(obj, s, dt) {
    if (!obj) return;
    if (springTick(s, dt)) {
      let ox = s.ox, oy = s.oy, oz = s.oz;
      if (ox > MAX_SQ) ox = MAX_SQ; else if (ox < -MAX_SQ) ox = -MAX_SQ;
      if (oy > MAX_SQ) oy = MAX_SQ; else if (oy < -MAX_SQ) oy = -MAX_SQ;
      if (oz > MAX_SQ) oz = MAX_SQ; else if (oz < -MAX_SQ) oz = -MAX_SQ;
      obj.scale.set(s.bx * (1 + ox), s.by * (1 + oy), s.bz * (1 + oz));
      s.dirty = true;
    } else if (s.dirty) {
      obj.scale.set(s.bx, s.by, s.bz);
      s.dirty = false;
    }
  }
  // kernel = (x, y, z) local-axis scale offset added on top of base scale 1 (+ local +z is the character's back; -z faces forward)
  function kickLand(s, a) { if (a > 0.095) a = 0.095; springKick(s, a * 0.62, -a, a * 0.62); }         // squash: y↓ xz↑
  function kickJump(s, a) { if (a > 0.07) a = 0.07; springKick(s, -a * 0.5, a, -a * 0.5); }             // stretch: y↑ xz↓
  function kickPunch(s, a) { if (a > 0.08) a = 0.08; springKick(s, -a * 0.45, a * 0.2, a); }            // forward stretch along facing
  function kickHit(s, a) { if (a > 0.085) a = 0.085; springKick(s, a * 0.75, -a * 0.4, -a * 0.72); }   // knockback squash / side-stretch
  function kickSplat(s, a) { if (a > 0.085) a = 0.085; springKick(s, a * 0.5, -a, a * 0.5); }          // flat wall squash

  const selfBodyRef = (typeof selfBody !== 'undefined') ? selfBody : null;
  const selfSpr = selfBodyRef ? newSpring(selfBodyRef.scale.x, selfBodyRef.scale.y, selfBodyRef.scale.z) : newSpring(1, 1, 1);

  /* ---------- crit: layer the new sub-thump + crunch under the existing crit boom (playCritSfx calls by name) ---------- */
  try {
    if (typeof playCritSfx === 'function') {
      const origCrit = playCritSfx;
      playCritSfx = function () {
        try { if (typeof sfx === 'function') sfx('crit', 1.0); } catch (e) { }
        return origCrit.apply(this, arguments);
      };
    }
  } catch (e) { }

  /* ---------- preallocated per-frame state ---------- */
  let prevGround = true, prevHitDone = true, prevHitFlash = 0, prevSpd = 0, splatCd = 0;
  let clatT = -9, jqDt = 0;
  function initPropTrack() {
    const props = (window.__props && window.__props.list) ? window.__props.list : null;
    if (!props) return;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p && !p.__jq) p.__jq = { vx: p.vx, vy: p.vy, vz: p.vz, g: !!p.onGround, tp: !!p.toppled, held: false, t: -9 };
    }
  }

  /* remote avatar / bot: gait steps, landings, hit flinches, swing land + spring squash (no per-frame closures) */
  function jqRemoteIter(r) {
    const c = r.cur, ch = r.char;
    if (!c || !ch) return;
    let s = r.__jq;
    if (!s) {
      s = r.__jq = { spr: newSpring(ch.scale.x, ch.scale.y, ch.scale.z), land: r.land || 0, g: !!c.g, ph: 0, hc: r.curHc || 0, atkT: -1, seen: false };
    }
    // landing squash (+ positional landing thud)
    const rl = r.land || 0;
    if (rl > s.land + 0.25) {
      kickLand(s.spr, Math.min(0.085, 0.035 + 0.07 * rl));
      sfxAt('land', c.x, c.z, Math.min(0.8, 0.35 + 0.4 * rl));
    }
    s.land = rl;
    // push-off stretch when leaving the ground
    const g = !!c.g;
    if (!g && s.g && !r.dead && !r.down) kickJump(s.spr, 0.045);
    s.g = g;
    // footsteps from the gait phase (r.phase advances in part_05's remote hook)
    const ph = Math.floor(r.phase / Math.PI);
    if (g && !r.dead && !r.down && c.v > 0.45 && (c.se || 0) < 0.5 && !r.atk) {
      if (s.seen && ph !== s.ph) {
        const sprint = Math.max(0, Math.min(1, (c.v - 1.85) / 0.75));
        const walk = Math.max(0, Math.min(1, (c.v - 0.45) / 1.15));
        const crR = c.cr || 0;
        const surf = surfaceAt(c.x, c.z);
        const surfPitch = surf === 'tile' ? 1.025 : surf === 'carpet' ? 0.955 : surf === 'out' ? 0.98 : 1.0;
        const foot = (ph & 1) ? 1.016 : 0.985;
        sfxAt('foot_' + surf, c.x, c.z, Math.max(0.16, 0.38 + 0.17 * walk + 0.22 * sprint - 0.16 * crR), (1 - 0.09 * crR + 0.04 * sprint) * surfPitch * foot, { foot: (ph & 1) ? 1 : -1, speed: c.v });
      }
    }
    s.ph = ph; s.seen = true;
    // hit / flinch: victim squash + muffled hit thud at its position
    const hc = r.curHc || 0;
    if (hc !== s.hc) {
      s.hc = hc;
      if (!r.dead) {
        kickHit(s.spr, r.isBot ? 0.07 : 0.06);
        sfxAt('hit', c.x, c.z, r.isBot ? 0.62 : 0.72);
      }
    }
    // attack swing landing: punchy forward stretch on the attacker
    if (r.atk) {
      const at = r.atk.t || 0;
      const hitT = (r.atk.spec && r.atk.spec.hitT) || ((r.atk.dur || 0.34) * 0.45);
      if (s.atkT >= 0 && s.atkT < hitT && at >= hitT) kickPunch(s.spr, (r.atk.spec && r.atk.spec.heavy) ? 0.07 : 0.045);
      s.atkT = at;
    } else s.atkT = -1;
    springApply(ch, s.spr, jqDt);
  }

  /* ---------- frame hook ---------- */
  frameHooks.push(function jqFrame(dt) {
    if (dt > 0.05) dt = 0.05;
    jqDt = dt;
    const inFight = (typeof FIGHT !== 'undefined' && FIGHT) ? FIGHT : null;

    /* ===== local player ===== */
    const grounded = !!player.onGround;
    if (grounded && !prevGround) {
      const ls = (typeof landSquash === 'number') ? landSquash : 0;
      if (ls > 0.3) kickLand(selfSpr, Math.min(0.09, 0.028 + 0.075 * ls));
    } else if (!grounded && prevGround && player.vy > 1.6) {
      kickJump(selfSpr, Math.min(0.055, 0.02 + 0.035 * Math.min(1, player.vy / 5.5)));
      const Pj = (typeof window !== 'undefined') ? window.__polish26 : null;
      if (Pj && Pj.dust) Pj.dust(player.x, player.y + 0.05, player.z, 3, 0.8, 0.08, 0.3, 0.35, 0.18, 0xcbbfae);
    }
    prevGround = grounded;

    // own melee swing landing (doHit fires once at hitT; hitMark is only raised when something connected)
    if (inFight && inFight.atk) {
      const atk = inFight.atk;
      if (atk.on && atk.hitDone && !prevHitDone && inFight.hitMark > 0.15) {
        const heavyHit = !!(atk.def && atk.def.heavy);
        kickPunch(selfSpr, heavyHit ? 0.075 : 0.05);
        if (typeof screenFxPulse === 'function') screenFxPulse('hit', heavyHit ? 0.75 : 0.5);
      }
      prevHitDone = atk.hitDone;
    }

    // got hit (hitFlash jumps on applyHit): knockback squash on the own body (visible in third person / finishers)
    const hf = inFight ? (inFight.hitFlash || 0) : 0;
    if (hf > prevHitFlash + 0.35) kickHit(selfSpr, hf > 0.8 ? 0.075 : 0.05);
    prevHitFlash = hf;

    // wall splat: knockback / roll speed collapses against geometry in a single frame
    splatCd -= dt;
    const curSpd = Math.sqrt(player.vx * player.vx + player.vz * player.vz);
    if (splatCd <= 0 && prevSpd > 2.6 && curSpd < prevSpd * 0.45 && !seated) {
      splatCd = 0.45;
      kickSplat(selfSpr, Math.min(0.08, 0.028 + prevSpd * 0.012));
      if (typeof sfx === 'function') sfx('splat', Math.min(0.85, 0.35 + prevSpd * 0.08));
      if (typeof screenFxPulse === 'function') screenFxPulse('land', 0.85);
      const Pw = (typeof window !== 'undefined') ? window.__polish26 : null;
      if (Pw && Pw.dust) Pw.dust(player.x, player.y + 0.08, player.z, 4, 1.4, 0.1, 0.42, 0.42, 0.24, 0xcfc4b2);
    }
    prevSpd = curSpd;

    if (selfBodyRef) springApply(selfBodyRef, selfSpr, dt);

    /* ===== remote avatars & bots ===== */
    if (typeof MP !== 'undefined' && MP && MP.remotes && MP.remotes.size) MP.remotes.forEach(jqRemoteIter);

    /* ===== dynamic props: velocity-delta impact detection -> material clatter ===== */
    const props = (window.__props && window.__props.list) ? window.__props.list : null;
    if (props) {
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        let s = p.__jq;
        if (!s) { s = p.__jq = { vx: p.vx, vy: p.vy, vz: p.vz, g: !!p.onGround, tp: !!p.toppled, held: false, t: -9 }; continue; }
        if (p.held || p.heldBy) { s.vx = p.vx; s.vy = p.vy; s.vz = p.vz; s.g = true; s.tp = !!p.toppled; s.held = true; continue; }
        const dvx = p.vx - s.vx, dvy = p.vy - s.vy, dvz = p.vz - s.vz;
        const dv = Math.sqrt(dvx * dvx + dvy * dvy + dvz * dvz);
        const landed = !!p.onGround && s.g === false;
        const toppled = !!p.toppled && !s.tp;
        const released = s.held;
        s.vx = p.vx; s.vy = p.vy; s.vz = p.vz; s.g = !!p.onGround; s.tp = !!p.toppled; s.held = false;
        const ev = released ? (dv > 3.0) : (dv > 1.5 || toppled || (landed && dvy > 1.4));
        if (ev && totalT - s.t > 0.08 && totalT - clatT > 0.03) {
          s.t = totalT; clatT = totalT;
          let strength = dv / 7;
          if (strength > 1) strength = 1; else if (strength < 0.16) strength = 0.16;
          if (toppled && strength < 0.32) strength = 0.32;
          sfxAt(CLAT[p.kind] || 'clat_wood', p.x, p.z, 0.25 + 0.55 * strength);
          const Pi = (typeof window !== 'undefined') ? window.__polish26 : null;
          if (Pi) {
            const fy = Math.max(0.05, (typeof supportAt === 'function' ? supportAt(p.x, p.z) : 0) + 0.05);
            if (Pi.dust) Pi.dust(p.x, fy, p.z, 2 + ((strength * 3) | 0), 0.7 + strength * 0.8, 0.08, 0.3 + strength * 0.15, 0.4, 0.16 + strength * 0.1, 0xd6c8b2);
            if (strength > 0.55 && Pi.sparks) Pi.sparks(p.x, (p.y || fy) + 0.05, p.z, dvx, dvz, 3, 1.8, 0xffd8a0, false);
          }
        }
      }
    }
  });

  /* ---------- prewarm: build the reverb impulse + prop tracking at boot (no AudioContext needed) ---------- */
  (window.__prewarm = window.__prewarm || []).push({
    run: function () {
      try { if (typeof buildRoomIR === 'function') buildRoomIR(); } catch (e) { }
      try { if (typeof buildPinkData === 'function') buildPinkData(); } catch (e) { } // pink scuff data (no ctx needed)
      try { initPropTrack(); } catch (e) { }
    }
  });

  /* ---------- debug / test surface ---------- */
  window.__juice20 = {
    surfaceAt: surfaceAt, sfxAt: sfxAt, step: stepSfx, CLAT: CLAT, selfSpr: selfSpr,
    footstep: function (surface) {
      try {
        const surf = surface || surfaceAt(player.x, player.z);
        let shoe = 'sneakers';
        try { const L = (typeof PLAYER_LOOK !== 'undefined') ? PLAYER_LOOK : null; if (L && L.shoeStyle === 'canvas') shoe = 'canvas'; } catch (e) { }
        sfx('foot_' + surf, 0.7, 1, 0, { pan: (Math.random() * 0.2 - 0.1), shoe: shoe, foot: STEP_ALT, speed: 1.8 });
        return surf;
      } catch (e) { return String(e && e.message || e); }
    },
    sfxCall: function (n, v, p, f) { try { sfx(n, v, p, f); return true; } catch (e) { return String(e && e.message || e); } },
    crit: function () { try { playCritSfx(); return 'ok'; } catch (e) { return String(e && e.message || e); } },
    state: function () { return { self: { ox: +selfSpr.ox.toFixed(4), oy: +selfSpr.oy.toFixed(4), oz: +selfSpr.oz.toFixed(4), on: selfSpr.on }, clatter: clatT, surface: surfaceAt(player.x, player.z) }; }
  };
})();
