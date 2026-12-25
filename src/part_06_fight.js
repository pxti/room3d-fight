/* ================= COMBAT: WEAPONS, PUNCHING, ANIMATIONS, ROUNDS ================= */
const WEAPONS = {
  bat:      { key: 'bat',      name: 'BASEBALL BAT', dmg: 21, range: 1.05, cd: 0.62, dur: 0.42, hitT: 0.17, color: 0xffc14d },
  crowbar:  { key: 'crowbar',  name: 'CROWBAR',      dmg: 24, range: 0.98, cd: 0.64, dur: 0.42, hitT: 0.17, color: 0xff6a4d },
  dumbbell: { key: 'dumbbell', name: 'DUMBBELL',     dmg: 32, range: 0.92, cd: 0.98, dur: 0.62, hitT: 0.27, color: 0xff4d6a },
  knife:    { key: 'knife',    name: 'KNIFE',        dmg: 15, range: 0.82, cd: 0.36, dur: 0.28, hitT: 0.09, color: 0x8fd0ff, bleed: true },
  pan:      { key: 'pan',      name: 'FRYING PAN',   dmg: 20, range: 0.98, cd: 0.72, dur: 0.46, hitT: 0.19, color: 0xb8bec8 },
  katana:   { key: 'katana',   name: 'KATANA',       dmg: 19, range: 1.20, cd: 0.50, dur: 0.34, hitT: 0.13, color: 0x9fe8ff, bleed: true },
  sledge:   { key: 'sledge',   name: 'SLEDGEHAMMER', dmg: 35, range: 1.12, cd: 1.08, dur: 0.72, hitT: 0.34, color: 0xff8c42 },
  wrench:   { key: 'wrench',   name: 'PIPE WRENCH',  dmg: 18, range: 1.00, cd: 0.56, dur: 0.40, hitT: 0.16, color: 0xc7d1e0 },
  golf:     { key: 'golf',     name: 'GOLF CLUB',    dmg: 16, range: 1.24, cd: 0.48, dur: 0.36, hitT: 0.13, color: 0xa7f0c0 },
  /* boss-reward greatsword: NEVER in the random drop pool — only ever spawned explicitly
     (addWeaponModel('holy', x, z) / setWeapons([{k:'holy',...}])). No ammo. */
  holy:     { key: 'holy',     name: 'HOLY BLADE',   dmg: 30, range: 1.45, cd: 0.46, dur: 0.36, hitT: 0.14, color: 0xffd76a, rare: true, bleed: true },
  gun:      { key: 'gun',      name: 'GOLDEN REVOLVER', dmg: 30, range: 20.0, cd: 0.46, dur: 0.32, hitT: 0.07, color: 0xffd166, ammo: 6, ranged: true, rare: true }
};
const PUNCH = { key: 'punch', name: 'FISTS', dmg: 7, range: 0.86, cd: 0.40, dur: 0.34, hitT: 0.12, color: 0xffffff };
const ACTIONS = {
  light: { name: 'LIGHT', dmgMul: 1.00, durMul: 1.00, cdMul: 1.00, rangeMul: 1.00, knock: 2.0, heavy: false },
  heavy: { name: 'HEAVY', dmgMul: 1.60, durMul: 1.55, cdMul: 1.65, rangeMul: 1.12, knock: 4.2, heavy: true },
  kick:  { name: 'KICK',  dmgMul: 1.00, durMul: 1.00, cdMul: 1.00, rangeMul: 1.00, knock: 3.6, heavy: false }
};
const ENERGY = { max: 100, regen: 28, costs: { light: 2, heavy: 6, kick: 4, roll: 6 } };   // low stamina costs: keeps attacks flowing
const GUN_MAG = 6, GUN_RELOAD = 1.0;   // revolver: 6 bullets per cylinder, auto reload in 1 s, no energy cost
const CD_SCALE = 0.78, CD_SCALE_GUN = 0.85;   // global hit-cooldown trim (melee ~22 % shorter, gun ~15 %)
function maxHpVal() { return 300; }   // long fights: 3x the old 100 HP
function attackSpec(wpn, action = 'light') {
  const a = action || 'light';
  if (a === 'kick') return { key: 'kick', name: 'KICK', action: 'kick', dmg: 13, range: 1.04, cd: 0.74 * CD_SCALE, dur: 0.46, hitT: 0.16, knock: 3.6, color: 0xffffff, heavy: false };
  const base = (wpn && WEAPONS[wpn]) || PUNCH;
  const act = ACTIONS[a] || ACTIONS.light;
  return {
    key: base.key, name: base.name, action: act === ACTIONS.heavy ? 'heavy' : 'light',
    dmg: Math.round(base.dmg * act.dmgMul), range: base.range * act.rangeMul,
    cd: base.cd * act.cdMul * (base.ranged ? CD_SCALE_GUN : CD_SCALE), dur: base.dur * act.durMul, hitT: base.hitT * act.durMul,
    knock: act.knock, color: base.color, heavy: act.heavy, ranged: !!base.ranged, rare: !!base.rare
  };
}
function attackDur(action, wpn) { return attackSpec(wpn || '', action).dur; }
/* sharp weapons (knife / katana / holy blade) inflict a slight, refreshed bleed DoT on unblocked room-combat hits */
const BLEED = { dmg: 3, tick: 0.5, dur: 4.0 };
function isBleedWeapon(k) { const w = (k && WEAPONS[k]) ? WEAPONS[k] : null; return !!(w && w.bleed); }
const SPAWNS = [[-0.55, -0.25, -2.18], [-0.20, 0.25, 0.965], [-0.95, 0.75, -1.124], [0.05, -0.70, 2.678]].map(([x, z, y]) => [x * WORLD_SCALE, z * WORLD_SCALE, y]);
const WSPOTS = [[-0.45, -0.70], [0.05, -1.02], [0.02, 0.20], [-0.62, 0.72], [0.90, 0.62], [1.05, 0.80]].map(([x, z]) => [x * WORLD_SCALE, z * WORLD_SCALE]);
/* ---- multi-room arena: every round randomly picks ONE room, all players spawn inside it ---- */
const KMP = WORLD_SCALE;
const SPAWN_ROOMS = {
  bedroom: SPAWNS,
  living: [[-2.15, 4.55, -1.6], [2.45, 2.95, 1.1], [0.55, 5.85, 0.2], [2.55, 6.05, 2.2], [-0.85, 4.55, 1.6]].map(([x, z, yaw]) => [x * KMP, z * KMP, yaw]),
  hall: [[4.10, 3.10, -Math.PI / 2], [5.40, 3.10, -Math.PI / 2], [6.20, 3.10, -Math.PI / 2], [4.75, 3.10, Math.PI / 2]].map(([x, z, yaw]) => [x * KMP, z * KMP, yaw]),
  bath: [[9.62, 0.25, -0.5], [10.15, 0.05, 0.2], [9.05, -0.12, 0.8], [9.78, -0.32, 0.4]].map(([x, z, yaw]) => [x * KMP, z * KMP, yaw]),
  spare: [[5.30, 4.30, -0.5], [6.35, 4.40, 0.7], [5.95, 5.05, 2.4], [6.25, 5.55, 1.2], [5.55, 6.05, 0.2]].map(([x, z, yaw]) => [x * KMP, z * KMP, yaw])
};
const ROOM_NAMES = ['bedroom', 'living', 'hall', 'bath', 'spare'];
const ROOM_WSPOTS = {
  bedroom: WSPOTS,
  living: [[-2.15, 4.55], [2.55, 6.05], [0.55, 5.85], [2.45, 2.95], [-0.85, 4.55]].map(([x, z]) => [x * KMP, z * KMP]),
  hall: [[4.25, 3.10], [5.15, 3.10], [6.05, 3.10]].map(([x, z]) => [x * KMP, z * KMP]),
  bath: [[9.62, 0.25], [9.78, -0.32], [9.05, -0.12]].map(([x, z]) => [x * KMP, z * KMP]),
  spare: [[5.95, 4.85], [6.35, 5.50], [5.20, 4.40]].map(([x, z]) => [x * KMP, z * KMP])
};
const FREE_SPOTS = [...ROOM_WSPOTS.bedroom, ...ROOM_WSPOTS.living, ...ROOM_WSPOTS.hall, ...ROOM_WSPOTS.bath, ...ROOM_WSPOTS.spare];
const MATCH = { started: false, freeDeadT: 0, count: 0 };
function randomRoom() { return ROOM_NAMES[Math.floor(Math.random() * ROOM_NAMES.length)]; }
function hostLike() { return MP.isHost || !mpNetActive(); }   // offline host / solo also owns free-roam weapons
/* open peer connections without allocating an array every frame (was [...MP.conns.values()].filter(...)) */
function mpOpenConns() {
  if (typeof MP === 'undefined' || !MP || !MP.conns || !MP.conns.size) return 0;
  let n = 0; const it = MP.conns.values();
  for (let r = it.next(); !r.done; r = it.next()) { if (r.value && r.value.open) n++; }
  return n;
}

var FIGHT = {
  hp: 300, dead: false, deadAt: -99, deathK: 0, wpn: '', ammo: 0, en: 100, noEnT: 0, cd: 0, reloadT: 0, hitFlash: 0, hitMark: 0, hitCount: 0,
  throwCd: 0,
  atk: { on: false, t: 0, def: attackSpec('', 'light'), ac: 0, hitDone: false, kind: 'light', action: 'light', step: 1, stopT: 0 },
  downed: false, downT: 0, killedBy: '', buffer: null, comboN: 0, comboT: 0, comboShow: 0, finisher: null, hitLog: {}, propHitT: 0,
  bleed: { t: 0, tickT: 0, dmg: 0, src: '', ticks: 0 }, bleedTagT: 0, botBleeds: new Map(),
  weapons: new Map(), round: { st: 'idle', t: 0, seq: 0, order: [], winner: null, wpnSpawned: false, room: 'bedroom' }
};
/* ---------- SIM mode guard (part_32): no ground weapon pickups / thrown weapon props may leak into the white SIM
   void. While window.__sim.S.phase !== 'off' every existing pickup group is hidden, new pickup/drop/throw creation is
   suppressed, and on exit the existing pickups are restored (or a pending setWeapons list is applied). ---------- */
const SIM_WPN = { on: false, pending: null };
function simWeaponsActive() {
  try { const S = window.__sim && window.__sim.S; return !!(S && S.phase && S.phase !== 'off'); } catch (e) { return false; }
}
function syncSimWeapons() {
  const active = simWeaponsActive();
  if (active === SIM_WPN.on) {
    if (active) FIGHT.weapons.forEach(w => { if (w.g.visible) w.g.visible = false; });
    return;
  }
  SIM_WPN.on = active;
  if (active) {
    FIGHT.weapons.forEach(w => { w.g.visible = false; });
    if (THROWN.length) clearThrownWeapons();
    SIM_WPN.pending = null;
  } else {
    FIGHT.weapons.forEach(w => { w.g.visible = true; });
    if (SIM_WPN.pending) { const l = SIM_WPN.pending; SIM_WPN.pending = null; setWeapons(l); }
  }
}
/* ---------- thrown weapons: active flying props (world visuals; landing spawns a normal pickup) ---------- */
const THROWN = [];
const THROW_CFG = { speed: 13.0, lift: 1.4, grav: (typeof GRAV === 'number') ? GRAV : 14.5, life: 4.5, cooldown: 0.75 };
const WPN_SPOT = { x: 0, z: 0 };
const THROW_HIT = { id: '', x: 0, y: 0, z: 0 };
const THROW_BOSS = { pActive: false, pAuth: false, px: 0, pz: 0, dActive: false, dAuth: false, dx: 0, dz: 0 };
/* ---- combos, critical hits & downed-state finishers ---- */
/* Crit chances (see rollCrit): light attacks/kicks can only crit from the 3rd combo hit onward; heavies can crit
   at any step (extra bonus from step 3); counter hits add critCounter to either class.
   light s1/s2: 0%  ·  light s3+: critLight 34% (counter 49%)
   heavy s1: critBase 24% (counter 39%)  ·  heavy s3+: critBase+critCombo 34% (counter 49%)
   gun: fires roll at step 3 -> 34%. */
const COMBOS = { window: 1.35, maxStep: 3, dmg: [1, 1.10, 1.22, 1.35], knock: [1, 1.05, 1.15, 1.30], critBase: 0.24, critCombo: 0.10, critLight: 0.34, critCounter: 0.15, critMul: 1.8, critKnock: 1.6 };
/* critical-hit audio: louder low boom + bright metallic ping layered over the normal hit sound */
function playCritSfx() {
  if (typeof sfx !== 'function') return;
  sfx('impact', 1.25);
  sfx('block', 0.85);
}
const FINISHERS = [
  { id: 0, key: 'brutal', name: 'BRUTAL', color: 0xff4030 },
  { id: 1, key: 'humiliating', name: 'HUMILIATING', color: 0xffc14d },
  { id: 2, key: 'theatrical', name: 'THEATRICAL', color: 0x66ccff }
];
function comboStepNow() { return FIGHT.comboT > 0 ? Math.min(COMBOS.maxStep, FIGHT.comboN + 1) : 1; }
/* rollCrit(step, counter, heavy): `step` is the current combo step (1..maxStep), `heavy` marks heavy-class attacks.
   Rule: light attacks (incl. kicks, gun light trigger handled by its step-3 call) can NEVER crit on combo steps
   1–2 — they only get a decent chance (critLight) from the 3rd combo hit onward. Heavy attacks roll critBase at
   any step (+ critCombo on step 3+). A counter hit adds critCounter on top of either class. */
function rollCrit(step, counter, heavy) {
  if (!heavy && !(step >= COMBOS.maxStep)) return false;
  const c = (heavy ? COMBOS.critBase + (step >= COMBOS.maxStep ? COMBOS.critCombo : 0) : COMBOS.critLight)
    + (counter ? COMBOS.critCounter : 0);
  return Math.random() < Math.min(0.85, c);
}
function registerComboLand() {
  FIGHT.comboN = FIGHT.comboT > 0 ? Math.min(COMBOS.maxStep, FIGHT.comboN + 1) : 1;
  FIGHT.comboT = COMBOS.window; FIGHT.comboShow = 1.2;
  if (FIGHT.comboN >= 2) showToast(FIGHT.comboN + ' HIT COMBO!', FIGHT.comboN >= COMBOS.maxStep);
}
function clearLocalBleed() {
  const b = FIGHT.bleed; if (!b) return;
  b.t = 0; b.tickT = 0; b.dmg = 0; b.src = ''; b.ticks = 0;
}
function clearAllBleeds() {
  clearLocalBleed();
  if (FIGHT.botBleeds) FIGHT.botBleeds.clear();
  FIGHT.bleedTagT = 0;
}
function applyLocalBleed(srcId) {
  const b = FIGHT.bleed;
  if (b.t <= 0) b.tickT = BLEED.tick;
  else if (b.tickT <= 0 || b.tickT > BLEED.tick) b.tickT = BLEED.tick;
  b.t = BLEED.dur; b.dmg = BLEED.dmg; b.src = srcId || '';
  b.ticks = Math.max(1, Math.round(BLEED.dur / BLEED.tick));
}
function findBotById(id) {
  if (!id || typeof BOT === 'undefined' || !BOT || !BOT.list) return null;
  for (let i = 0; i < BOT.list.length; i++) { const b = BOT.list[i]; if (b && b.id === id) return b; }
  return null;
}
function applyBotBleed(id, srcId) {
  const b = findBotById(id);
  if (!b || b.dead || b.down || b.hp <= 0) return false;
  let e = FIGHT.botBleeds.get(id);
  if (e) {
    if (e.tickT <= 0 || e.tickT > BLEED.tick) e.tickT = BLEED.tick;
    e.t = BLEED.dur; e.dmg = BLEED.dmg; e.src = srcId || '';
    e.ticks = Math.max(1, Math.round(BLEED.dur / BLEED.tick));
  } else {
    e = { t: BLEED.dur, tickT: BLEED.tick, dmg: BLEED.dmg, src: srcId || '', ticks: Math.max(1, Math.round(BLEED.dur / BLEED.tick)) };
    FIGHT.botBleeds.set(id, e);
  }
  return true;
}
function noteBleedFx() { FIGHT.bleedTagT = 0.85; }
/* bleed DoT tick on the local player (victim-authoritative): respects roll i-frames, uses the existing
   downed/kill flow when lethal, never applies stun/knockback and never bypasses invulnerability. */
function tickLocalBleed(dt) {
  const b = FIGHT.bleed;
  if (b.t <= 0) return;
  if (FIGHT.dead || FIGHT.downed) { clearLocalBleed(); return; }
  if (!roundAllowsFight() || (FIGHT.round && FIGHT.round.st === 'ended') || (FIGHT.finisher && FIGHT.finisher.cut)) return;
  if (MOVE.invuln > 0) return;                        // roll i-frames: bleed pauses while invulnerable
  b.t -= dt; b.tickT -= dt;
  let guard = 0;
  while ((b.tickT <= 0 || b.t <= 0) && b.ticks > 0 && guard++ < 8) {
    b.ticks--; b.tickT += BLEED.tick;
    const dmg = Math.max(1, Math.round(b.dmg || BLEED.dmg));
    FIGHT.hp = Math.max(0, FIGHT.hp - dmg);
    FIGHT.hitFlash = Math.max(FIGHT.hitFlash, 0.34);
    if (typeof sfx === 'function') sfx('hurt', 0.42, 1.1);
    if (FIGHT.hp <= 0) {
      const src = b.src || '';
      const hostile = src && src !== MP.myId;
      clearLocalBleed();
      if ((mpNetActive() || (typeof botHostActive === 'function' && botHostActive())) && FIGHT.round.st === 'live' && hostile) enterDowned(src);
      else { killSelf(); if (typeof sfx === 'function') sfx('ko'); }
      if (mpNetActive()) mpSendState();
      return;
    }
    if (b.t <= 0) break;
  }
  if (b.t <= 0) { clearLocalBleed(); if (mpNetActive()) { try { mpSendState(); } catch (e) { } } }
}
/* bleed DoT tick on bots (host/solo authority); mirrors botRecvFight death -> downed transition */
function tickBotBleeds(dt) {
  const m = FIGHT.botBleeds; if (!m || !m.size) return;
  if (!roundAllowsFight() || (FIGHT.finisher && FIGHT.finisher.cut)) return;
  m.forEach((e, id) => {
    const b = findBotById(id);
    if (!b || b.dead || b.down || b.hp <= 0) { m.delete(id); return; }
    e.t -= dt; e.tickT -= dt;
    let guard = 0;
    while ((e.tickT <= 0 || e.t <= 0) && e.ticks > 0 && guard++ < 8) {
      e.ticks--; e.tickT += BLEED.tick;
      const dmg = Math.max(1, Math.round(e.dmg || BLEED.dmg));
      b.hp = Math.max(0, b.hp - dmg);
      if (b.hp <= 0) {
        b.down = true; b.downT = 0; b.atk = null; b.v = 0; b.path = null; b.comboN = 0; b.comboLeft = 0;
        FIGHT.hitLog[id] = totalT;
        if (typeof sfx === 'function') sfx('ko', 0.55);
        break;
      }
      if (e.t <= 0) break;
    }
    if (b.hp <= 0 || b.down || e.t <= 0) m.delete(id);
  });
}
function enterDowned(byId) {
  clearLocalBleed();
  FIGHT.hp = 0; FIGHT.downed = true; FIGHT.downT = totalT; FIGHT.killedBy = byId || ''; FIGHT.atk.on = false;
  if (MOVE.rollT > 0) MOVE.rollT = 0;
  if (seated) standUp();
  if (typeof hits === 'function' && hits(player.x, player.z, player.y || 0)) {
    if (finNearestFree(player.x, player.z, player.y || 0, player.x, player.z, FIN_FREE)) { player.x = FIN_FREE.x; player.z = FIN_FREE.z; }
  }
  if (typeof sfx === 'function') sfx('ko', 0.85);
  if (mpNetActive()) mpSendState();
}
/* ================= FINISHER CUTSCENES =================
   One shared timeline per style. The leading player anchors it to a wall-clock timestamp `t0` carried in
   the existing finish message; both sides derive the same beats (approach -> wind-up -> strikes -> victory)
   from that anchor (wall-clock now, with sim-dt fallback for paused/pumped tabs), so attacker and victim
   (human peer or bot remote) see the same choreography, FX and camera cuts in sync. All root/pose/camera
   data below is deterministic in cut-time t; nothing is per-frame allocated. */
const FIN_LEAD = 0.16;      // s: anchor lead carried by t0 so the peer joins before beat 0
const FIN_TAIL = 0.18;      // s: hold after the last beat before the cut releases
const FIN_AK_DEF = { ap: 0, lunge: 0, y: 0, yaw: 0, roll: 0 };                 // attacker root keys
const FIN_VK_DEF = { rx: 1.45, ry: 0, rz: 0, y: 0.09, f: 0, s: 0 };            // victim root keys
/* key format: { t (s in cut time), e (ease into key), v { fields... } }; missing fields carry forward */
const FIN_CUT = [
  { // 0 · BRUTAL — "THE EXECUTION" (5.0 s)
    dur: 5.0, kill: 3.70,
    ev: [
      { t: 0.00, k: 'step' },
      { t: 0.95, k: 'swing', s: 'swing_heavy', v: 0.6 },
      { t: 1.27, k: 'swing', s: 'swing_heavy', v: 1.0 },
      { t: 1.30, k: 'hit', hv: 1, amp: 1.0, ifr: 0.8 },
      { t: 1.30, k: 'toast', text: 'FINISHER · BRUTAL' },
      { t: 1.76, k: 'swing', s: 'swing_heavy', v: 0.7 },
      { t: 2.13, k: 'swing', s: 'swing_heavy', v: 1.0 },
      { t: 2.16, k: 'hit', hv: 1, amp: 1.0, ifr: 1.0 },
      { t: 2.98, k: 'swing', s: 'swing_kick', v: 0.9 },
      { t: 3.06, k: 'hit', hv: 0.9, amp: 0.9, ifr: 0.85, w: 'kick' },
      { t: 3.70, k: 'ko' },
      { t: 3.76, k: 'toast', text: 'BRUTAL FINISH' }
    ],
    ak: [
      { t: 0.00, e: 'lin', v: {} },
      { t: 0.60, e: 'out', v: { ap: 1, y: -0.03 } },
      { t: 1.26, e: 'inOut', v: { ap: 1, y: 0.03, lunge: -0.05 } },
      { t: 1.32, e: 'snap', v: { ap: 1, y: -0.10, lunge: 0.16 } },
      { t: 1.78, e: 'inOut', v: { ap: 1, y: 0.02, lunge: -0.03 } },
      { t: 2.12, e: 'inOut', v: { ap: 1, y: 0.04, lunge: -0.06 } },
      { t: 2.18, e: 'snap', v: { ap: 1, y: -0.12, lunge: 0.20 } },
      { t: 2.64, e: 'inOut', v: { ap: 1, y: 0.0, lunge: 0.0, yaw: 0.10 } },
      { t: 3.04, e: 'snap', v: { ap: 1, y: 0.04, lunge: 0.22, yaw: 0.16 } },
      { t: 3.44, e: 'inOut', v: { ap: 0.90, y: 0, lunge: 0.05, yaw: 0.05 } },
      { t: 4.10, e: 'out', v: { ap: 0.82, lunge: 0, y: 0, yaw: -0.22, roll: 0.04 } },
      { t: 5.00, e: 'inOut', v: {} }
    ],
    vk: [
      { t: 0.00, e: 'lin', v: {} },
      { t: 1.26, e: 'lin', v: {} },
      { t: 1.32, e: 'snap', v: { rx: 1.12, ry: 0.10, rz: 0.12, y: 0.22 } },
      { t: 1.52, e: 'out', v: { rx: 1.30, ry: 0.12, rz: 0.05, y: 0.16 } },
      { t: 1.74, e: 'inOut', v: { rx: 1.45, ry: 0.12, rz: 0.00, y: 0.10 } },
      { t: 2.12, e: 'lin', v: {} },
      { t: 2.18, e: 'snap', v: { rx: 0.95, ry: 0.45, rz: -0.14, y: 0.34 } },
      { t: 2.42, e: 'out', v: { rx: 1.35, ry: 0.55, rz: 0.05, y: 0.17 } },
      { t: 2.68, e: 'inOut', v: { rx: 1.45, ry: 0.60, rz: 0.00, y: 0.09 } },
      { t: 3.04, e: 'lin', v: {} },
      { t: 3.10, e: 'snap', v: { rx: 0.84, ry: 1.25, rz: 0.28, y: 0.38 } },
      { t: 3.36, e: 'out', v: { rx: 1.43, ry: 2.10, rz: 0.06, y: 0.13 } },
      { t: 3.70, e: 'inOut', v: { rx: 1.45, ry: 2.55, rz: 0.00, y: 0.09 } },
      { t: 5.00, e: 'inOut', v: {} }
    ],
    /* camera shots: [F along attacker->victim from midpoint, R right, Y height, lookF, lookR, lookY, fov] */
    camA: [
      { t0: 0.00, t1: 1.06, e: 'inOut', a: [0.95, -1.80, 0.62, 0.30, 0.20, 1.02, 52], b: [0.62, -1.55, 0.72, 0.28, 0.14, 0.98, 50] },
      { t0: 1.06, t1: 2.60, e: 'inOut', a: [-0.20, -2.10, 0.95, 0.00, 0.00, 0.70, 56], b: [-0.08, -1.90, 0.72, 0.02, 0.00, 0.55, 58] },
      { t0: 2.60, t1: 3.58, e: 'inOut', a: [-0.58, 0.90, 1.28, 0.26, 0.00, 0.55, 58], b: [-0.44, 0.78, 1.10, 0.22, 0.00, 0.48, 60] },
      { t0: 3.58, t1: 5.00, e: 'out', a: [-1.95, 0.55, 1.32, -0.62, 0.06, 1.24, 46], b: [-1.55, -0.45, 1.48, -0.66, 0.00, 1.32, 42] }
    ],
    camV: [
      { t0: 0.00, t1: 1.18, e: 'inOut', a: [0.62, 0.55, 0.26, -0.45, 0.00, 1.05, 50], b: [0.50, 0.70, 0.34, -0.40, 0.00, 1.15, 48] },
      { t0: 1.18, t1: 2.62, e: 'inOut', a: [0.45, 1.65, 1.72, -0.05, -0.05, 0.50, 58], b: [0.30, 1.40, 1.55, -0.05, 0.00, 0.42, 60] },
      { t0: 2.62, t1: 3.62, e: 'inOut', a: [1.15, -0.65, 0.42, -0.34, 0.00, 0.96, 54], b: [1.05, -0.55, 0.50, -0.30, 0.00, 1.04, 52] },
      { t0: 3.62, t1: 5.00, e: 'out', a: [0.95, 1.30, 1.95, -0.20, 0.00, 0.72, 60], b: [1.60, 1.95, 2.24, -0.12, 0.00, 0.68, 62] }
    ]
  },
  { // 1 · HUMILIATING — "THE MOCKERY" (4.8 s)
    dur: 4.8, kill: 3.60,
    ev: [
      { t: 0.66, k: 'step' },
      { t: 1.15, k: 'swing', s: 'swing_light', v: 0.6 },
      { t: 1.36, k: 'hit', hv: 0, amp: 0.55 },
      { t: 1.36, k: 'toast', text: 'FINISHER · HUMILIATING' },
      { t: 1.90, k: 'step' },
      { t: 2.30, k: 'step' },
      { t: 2.70, k: 'swing', s: 'swing_heavy', v: 1.0 },
      { t: 2.74, k: 'hit', hv: 1, amp: 1.0, ifr: 0.75 },
      { t: 3.60, k: 'ko' },
      { t: 3.66, k: 'toast', text: 'HUMILIATING FINISH' }
    ],
    ak: [
      { t: 0.00, e: 'lin', v: {} },
      { t: 0.52, e: 'out', v: { ap: 1, y: -0.02 } },
      { t: 1.10, e: 'inOut', v: { ap: 1, lunge: 0.10, y: -0.12 } },
      { t: 1.34, e: 'inOut', v: { ap: 1, lunge: 0.12, y: -0.06 } },
      { t: 1.38, e: 'snap', v: { ap: 1, lunge: 0.16, y: -0.10 } },
      { t: 1.86, e: 'inOut', v: { ap: 1, lunge: 0.16, y: -0.20 } },
      { t: 2.48, e: 'inOut', v: { ap: 1, lunge: 0.20, y: -0.14 } },
      { t: 2.72, e: 'inOut', v: { ap: 1, lunge: 0.16, y: 0.04 } },
      { t: 2.76, e: 'snap', v: { ap: 1, lunge: 0.20, y: -0.12 } },
      { t: 3.30, e: 'inOut', v: { ap: 1, lunge: 0.04, y: -0.02, yaw: 0.12 } },
      { t: 4.00, e: 'out', v: { ap: 0.80, lunge: 0, y: 0, yaw: -0.30, roll: 0.05 } },
      { t: 4.80, e: 'inOut', v: {} }
    ],
    vk: [
      { t: 0.00, e: 'lin', v: {} },
      { t: 1.34, e: 'lin', v: {} },
      { t: 1.38, e: 'snap', v: { rx: 1.24, ry: 0.22, rz: 0.10, y: 0.17 } },
      { t: 1.62, e: 'out', v: { rx: 1.42, ry: 0.36, rz: 0.04, y: 0.10 } },
      { t: 1.86, e: 'inOut', v: { rx: 1.42, ry: 0.40 } },
      { t: 2.14, e: 'inOut', v: { rx: 0.50, ry: 0.48, rz: 0.05, y: 0.05, f: -0.10 } },
      { t: 2.48, e: 'inOut', v: { rx: 0.12, ry: 0.55, rz: 0.06, y: 0.00, f: -0.12 } },
      { t: 2.72, e: 'inOut', v: { rx: 0.08, ry: 0.58, rz: 0.04, y: 0.00, f: -0.12 } },
      { t: 2.78, e: 'snap', v: { rx: 0.86, ry: 0.92, rz: 0.26, y: 0.12, f: -0.04 } },
      { t: 3.02, e: 'out', v: { rx: 1.45, ry: 1.02, rz: 0.10, y: 0.17, f: 0.02 } },
      { t: 3.24, e: 'inOut', v: { rx: 1.45, ry: 1.05, rz: 0.00, y: 0.09, f: 0.02 } },
      { t: 3.60, e: 'inOut', v: {} },
      { t: 4.80, e: 'inOut', v: {} }
    ],
    camA: [
      { t0: 0.00, t1: 1.08, e: 'inOut', a: [0.90, -1.70, 0.62, 0.30, 0.15, 1.02, 50], b: [0.60, -1.45, 0.70, 0.26, 0.10, 0.96, 48] },
      { t0: 1.08, t1: 1.88, e: 'inOut', a: [-0.30, -1.65, 1.05, 0.05, 0.05, 0.72, 54], b: [-0.22, -1.45, 0.86, 0.02, 0.05, 0.62, 56] },
      { t0: 1.88, t1: 2.80, e: 'inOut', a: [-0.48, 1.00, 1.10, 0.10, 0.00, 0.48, 56], b: [-0.42, 0.86, 0.92, 0.10, 0.00, 0.42, 58] },
      { t0: 2.80, t1: 4.80, e: 'out', a: [-1.80, 0.35, 1.25, -0.58, 0.04, 1.18, 46], b: [-1.42, -0.55, 1.42, -0.64, 0.00, 1.30, 42] }
    ],
    camV: [
      { t0: 0.00, t1: 1.16, e: 'inOut', a: [0.66, 0.50, 0.24, -0.42, 0.00, 1.02, 50], b: [0.56, 0.68, 0.32, -0.38, 0.00, 1.12, 48] },
      { t0: 1.16, t1: 1.94, e: 'inOut', a: [0.50, 1.40, 1.45, -0.10, -0.04, 0.52, 56], b: [0.40, 1.25, 1.30, -0.06, 0.00, 0.45, 58] },
      { t0: 1.94, t1: 2.84, e: 'inOut', a: [0.86, -0.78, 0.36, -0.22, 0.00, 0.62, 52], b: [0.74, -0.62, 0.52, -0.22, 0.00, 0.78, 50] },
      { t0: 2.84, t1: 4.80, e: 'out', a: [1.00, 1.15, 1.75, -0.14, 0.00, 0.72, 58], b: [1.55, 1.75, 2.10, -0.08, 0.00, 0.66, 60] }
    ]
  },
  { // 2 · THEATRICAL — "THE GRAND FINALE" (5.4 s)
    dur: 5.4, kill: 4.15,
    ev: [
      { t: 0.52, k: 'step' },
      { t: 1.10, k: 'swing', s: 'swing_kick', v: 0.8 },
      { t: 1.44, k: 'hit', hv: 0.8, amp: 0.75, w: 'kick' },
      { t: 1.44, k: 'toast', text: 'FINISHER · THEATRICAL' },
      { t: 2.55, k: 'swing', s: 'swing_heavy', v: 0.8 },
      { t: 2.86, k: 'swing', s: 'swing_heavy', v: 1.0 },
      { t: 2.90, k: 'hit', hv: 1, amp: 1.0, ifr: 0.9 },
      { t: 4.15, k: 'ko' },
      { t: 4.22, k: 'toast', text: 'THEATRICAL FINISH' }
    ],
    ak: [
      { t: 0.00, e: 'lin', v: {} },
      { t: 0.46, e: 'out', v: { ap: 1, y: -0.03 } },
      { t: 1.12, e: 'inOut', v: { ap: 1, lunge: 0.02, y: 0.02, yaw: 0.55 } },
      { t: 1.44, e: 'snap', v: { ap: 1, lunge: 0.16, y: 0.03, yaw: -0.85 } },
      { t: 1.98, e: 'inOut', v: { ap: 1, lunge: 0.08, y: 0.0, yaw: -0.35 } },
      { t: 2.52, e: 'inOut', v: { ap: 1, lunge: 0.0, y: 0.06, yaw: 0.10 } },
      { t: 2.88, e: 'snap', v: { ap: 1, lunge: 0.24, y: -0.14, yaw: -0.12 } },
      { t: 3.58, e: 'inOut', v: { ap: 1, lunge: 0.10, y: -0.06, yaw: -0.18 } },
      { t: 4.20, e: 'out', v: { ap: 0.82, lunge: 0, y: 0, yaw: 0.18, roll: 0.04 } },
      { t: 5.40, e: 'inOut', v: {} }
    ],
    vk: [
      { t: 0.00, e: 'lin', v: {} },
      { t: 1.40, e: 'lin', v: {} },
      { t: 1.46, e: 'snap', v: { rx: 1.10, ry: 0.55, rz: -0.22, y: 0.28 } },
      { t: 1.74, e: 'out', v: { rx: 1.34, ry: 1.45, rz: 0.12, y: 0.18 } },
      { t: 2.12, e: 'inOut', v: { rx: 1.45, ry: 1.90, rz: 0.00, y: 0.09 } },
      { t: 2.86, e: 'lin', v: {} },
      { t: 2.92, e: 'snap', v: { rx: 0.80, ry: 2.30, rz: 0.30, y: 0.44 } },
      { t: 3.20, e: 'out', v: { rx: 1.42, ry: 2.60, rz: 0.05, y: 0.20 } },
      { t: 3.42, e: 'in', v: { rx: 1.08, ry: 2.75, rz: -0.06, y: 0.28 } },
      { t: 3.74, e: 'out', v: { rx: 1.44, ry: 2.85, rz: 0.00, y: 0.11 } },
      { t: 4.15, e: 'inOut', v: { rx: 1.45, ry: 2.90, rz: 0.00, y: 0.09 } },
      { t: 5.40, e: 'inOut', v: {} }
    ],
    camA: [
      { t0: 0.00, t1: 0.94, e: 'inOut', a: [0.95, -1.85, 0.60, 0.30, 0.20, 1.02, 52], b: [0.62, -1.60, 0.70, 0.28, 0.14, 0.98, 50] },
      { t0: 0.94, t1: 2.02, e: 'inOut', a: [-0.10, -2.30, 0.85, 0.00, 0.00, 0.80, 54], b: [0.05, -2.05, 0.78, 0.02, 0.00, 0.70, 56] },
      { t0: 2.02, t1: 3.30, e: 'inOut', a: [-1.95, 0.55, 1.38, -0.55, 0.06, 1.20, 50], b: [-1.62, -0.35, 1.30, -0.60, 0.00, 1.16, 48] },
      { t0: 3.30, t1: 5.40, e: 'inOut', a: [-1.70, -0.30, 1.26, -0.58, 0.00, 1.20, 44], b: [-1.95, 0.75, 1.40, -0.55, 0.02, 1.26, 40] }
    ],
    camV: [
      { t0: 0.00, t1: 1.24, e: 'inOut', a: [0.66, 0.52, 0.24, -0.42, 0.00, 1.02, 50], b: [0.56, 0.70, 0.34, -0.38, 0.00, 1.12, 48] },
      { t0: 1.24, t1: 2.10, e: 'inOut', a: [0.36, 1.75, 1.78, -0.06, -0.05, 0.55, 58], b: [0.24, 1.50, 1.62, -0.06, 0.00, 0.48, 60] },
      { t0: 2.10, t1: 3.40, e: 'inOut', a: [0.80, -1.05, 0.55, -0.18, 0.00, 0.80, 54], b: [0.68, -0.86, 0.50, -0.18, 0.00, 0.86, 52] },
      { t0: 3.40, t1: 5.40, e: 'out', a: [1.00, 1.25, 1.90, -0.16, 0.00, 0.72, 60], b: [1.70, 2.00, 2.20, -0.10, 0.00, 0.68, 62] }
    ]
  }
];
/* carry missing key fields forward at load (no per-frame merging) */
function finFillKeys(keys, def) {
  const cur = {}; for (const k in def) cur[k] = def[k];
  for (let i = 0; i < keys.length; i++) {
    const v = keys[i].v || (keys[i].v = {});
    for (const f in def) { if (v[f] === undefined) v[f] = cur[f]; else cur[f] = v[f]; }
  }
  return keys;
}
for (let i = 0; i < FIN_CUT.length; i++) { const c = FIN_CUT[i]; finFillKeys(c.ak, FIN_AK_DEF); finFillKeys(c.vk, FIN_VK_DEF); }

/* preallocated scratch (no per-frame allocations in the cutscene path) */
const FIN_AS = { ap: 0, lunge: 0, y: 0, yaw: 0, roll: 0, x: 0, z: 0, rx: 0, rz: 0 };
const FIN_VS = { rx: 1.45, ry: 0, rz: 0, y: 0.09, f: 0, s: 0, x: 0, z: 0, yaw: 0 };
const FIN_ROOT = { x: 0, y: 0, z: 0, yaw: 0, rx: 0, rz: 0 };
const FIN_EVP = { x: 0, y: 0, z: 0 }, FIN_EVD = { x: 0, z: 0 };
const FIN_B = { x1: 0, x2: 0, z1: 0, z2: 0, y1: 0, y2: 0 };

function finEvalKeys(keys, t, out, def) {
  const n = keys.length;
  let i = 0; while (i < n - 2 && t >= keys[i + 1].t) i++;
  const a = keys[i], b = keys[Math.min(n - 1, i + 1)];
  const span = Math.max(1e-5, b.t - a.t);
  let u = (t - a.t) / span; if (u < 0) u = 0; else if (u > 1) u = 1;
  const e = (typeof POSE_EASE !== 'undefined' && POSE_EASE[b.e]) ? POSE_EASE[b.e] : (x => x);
  u = e(u);
  for (const k in def) { const av = a.v[k], bv = b.v[k]; out[k] = av + (bv - av) * u; }
  return out;
}
/* ---- finisher collision safety: keep attacker/victim roots on walkable floor, never inside walls/furniture ---- */
const FIN_FREE = { x: 0, z: 0 }, FIN_PATH = { x: 0, z: 0 };
function finNearestFree(x, z, y, refX, refZ, out) {
  if (typeof hits !== 'function') { out.x = x; out.z = z; return true; }
  const yy = y || 0;
  if (!hits(x, z, yy)) { out.x = x; out.z = z; return true; }
  for (let rad = 0.09; rad <= 0.72; rad += 0.09) {
    for (let a = 0; a < 12; a++) {
      const ang = a * Math.PI / 6, nx = x + Math.cos(ang) * rad, nz = z + Math.sin(ang) * rad;
      if (!hits(nx, nz, yy)) { out.x = nx; out.z = nz; return true; }
    }
  }
  if (!hits(refX, refZ, yy)) { out.x = refX; out.z = refZ; return true; }
  out.x = x; out.z = z; return false;
}
function finPathClamp(bx, bz, tx, tz, y) {
  if (typeof hits !== 'function') { FIN_PATH.x = tx; FIN_PATH.z = tz; return FIN_PATH; }
  const yy = y || 0;
  if (hits(bx, bz, yy) && finNearestFree(bx, bz, yy, bx, bz, FIN_FREE)) { bx = FIN_FREE.x; bz = FIN_FREE.z; }
  const dx = tx - bx, dz = tz - bz, d = Math.hypot(dx, dz);
  if (d < 1e-4) { FIN_PATH.x = bx; FIN_PATH.z = bz; return FIN_PATH; }
  const n = Math.max(1, Math.ceil(d / 0.07));
  if (!hits(tx, tz, yy)) {
    let clear = true;
    for (let i = 1; i <= n; i++) { const t = i / n; if (hits(bx + dx * t, bz + dz * t, yy)) { clear = false; break; } }
    if (clear) { FIN_PATH.x = tx; FIN_PATH.z = tz; return FIN_PATH; }
  }
  let last = 0;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (hits(bx + dx * t, bz + dz * t, yy)) break;
    last = t;
  }
  FIN_PATH.x = bx + dx * last; FIN_PATH.z = bz + dz * last;
  return FIN_PATH;
}
/* attacker root at cut-time t (bases stored on F at cut start: ax/az/ay/ayaw = start, atx/atz = stand-off spot) */
function finEvalAtt(cut, F, t, out) {
  finEvalKeys(cut.ak, t, out, FIN_AK_DEF);
  const yaw = F.ayawT + out.yaw;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const rx = F.ax + (F.atx - F.ax) * out.ap + fx * out.lunge;
  const rz = F.az + (F.atz - F.az) * out.ap + fz * out.lunge;
  const p = finPathClamp(F.ax, F.az, rx, rz, F.ay || 0);
  out.x = p.x; out.z = p.z;
  out.yaw = yaw; out.y = F.ay + out.y; out.rx = 0; out.rz = out.roll;
  return out;
}
/* victim root at cut-time t (relative to the downed victim base; dirAV = attacker->victim) */
function finEvalVic(cut, F, t, out) {
  finEvalKeys(cut.vk, t, out, FIN_VK_DEF);
  const rxv = -F.dz, rzv = F.dx;
  const rx = F.vx0 + F.dx * out.f + rxv * out.s;
  const rz = F.vz0 + F.dz * out.f + rzv * out.s;
  const p = finPathClamp(F.vx0, F.vz0, rx, rz, F.vy0 || 0);
  out.x = p.x; out.z = p.z;
  out.y = F.vy0 + out.y; out.yaw = F.vyaw0 + out.ry;
  return out;
}
function finGeom(F) {
  let dx = F.vx0 - F.ax, dz = F.vz0 - F.az;
  let d = Math.hypot(dx, dz);
  if (d < 0.05) { dx = -Math.sin(F.ayaw || 0); dz = -Math.cos(F.ayaw || 0); d = 1; }
  F.dx = dx / d; F.dz = dz / d;
  F.atx = F.vx0 - F.dx * 0.70; F.atz = F.vz0 - F.dz * 0.70;
  F.ayawT = Math.atan2(-(F.vx0 - F.atx), -(F.vz0 - F.atz));
}
function finCutK(st) { const F = FIGHT.finisher; if (!F || !F.cut) return 1; const cut = FIN_CUT[Math.max(0, Math.min(2, st | 0))] || FIN_CUT[0]; return Math.max(0, Math.min(1, F.ct / cut.dur)); }
function finSelfRole() {
  const F = FIGHT.finisher; if (!F || !F.cut) return 0;
  if (F.incoming) return 2;
  if (F.active) return 1;
  return 0;
}
function finRemoteRole(id) {
  const F = FIGHT.finisher; if (!F || !F.cut || !id || id === MP.myId) return 0;
  if (F.incoming) return (F.att && F.att === id) ? 1 : 0;
  return F.victim === id ? 2 : 0;
}
function finSelfRoot(role) {
  const F = FIGHT.finisher; if (!F || !F.cut) return null;
  const cut = FIN_CUT[Math.max(0, Math.min(2, F.style | 0))] || FIN_CUT[0];
  const O = FIN_ROOT;
  if (role === 1) { finEvalAtt(cut, F, F.ct, FIN_AS); O.x = FIN_AS.x; O.y = FIN_AS.y; O.z = FIN_AS.z; O.yaw = FIN_AS.yaw; O.rx = 0; O.rz = FIN_AS.rz; }
  else { finEvalVic(cut, F, F.ct, FIN_VS); O.x = FIN_VS.x; O.y = FIN_VS.y; O.z = FIN_VS.z; O.yaw = FIN_VS.yaw; O.rx = FIN_VS.rx; O.rz = FIN_VS.rz; }
  return O;
}
function finRemoteRoot(id) { const role = finRemoteRole(id); return role ? finSelfRoot(role) : null; }

function finLockLocal() {
  if (typeof keys !== 'undefined' && keys) {
    keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = false;
    keys.ArrowUp = keys.ArrowDown = keys.ArrowLeft = keys.ArrowRight = false;
    keys.Space = false; keys.KeyQ = false; keys.KeyV = false;
  }
  if (typeof TOUCH !== 'undefined' && TOUCH) { TOUCH.joyX = 0; TOUCH.joyY = 0; TOUCH.run = false; TOUCH.joyActive = false; }
  if (typeof player !== 'undefined' && player) { player.vx = 0; player.vz = 0; if (!player.onGround && player.vy > 0) player.vy = 0; }
  if (typeof MOVE !== 'undefined' && MOVE) { MOVE.blocking = false; MOVE.rollT = 0; }
  FIGHT.atk.on = false; FIGHT.buffer = null;
}
function finCutEnter() {
  finLockLocal();
  if (typeof selfBody !== 'undefined' && selfBody) {
    if (selfBody.userData.setHeadVisible) selfBody.userData.setHeadVisible(true);
    selfBody.visible = true;
  }
  if (!window.__cutscene) window.__cutscene = { active: false };
  window.__cutscene.active = true;
}
function finRestoreLocal(role) {
  if (!role) return;
  if (window.__cutscene && window.__cutscene.active) {
    let peta = false;
    try { peta = !!(window.__peta && typeof window.__peta.state === 'function' && window.__peta.state().active); } catch (e) { }
    if (!peta) window.__cutscene.active = false;
  }
  if (typeof selfBody !== 'undefined' && selfBody) {
    if (selfBody.userData.setHeadVisible) selfBody.userData.setHeadVisible(!!(typeof thirdPerson !== 'undefined' && thirdPerson));
    selfBody.rotation.x = 0; selfBody.rotation.z = 0;
  }
  if (typeof applyPose === 'function') { try { applyPose(); } catch (e) { } }   // snap the camera back immediately
}
function finCutAbort() {
  const F = FIGHT.finisher; if (!F || !F.cut) return;
  const role = finSelfRole();
  if (role) finRestoreLocal(role);
  if (typeof tpRestoreHiddenProps === 'function') tpRestoreHiddenProps();
  F.cut = false; F.active = false; F.incoming = false;
}
function finInitTimeline(F, style, t0) {
  const cut = FIN_CUT[style] || FIN_CUT[0];
  const now = Date.now();
  F.cut = true; F.style = style; F.animStyle = style; F.dur = cut.dur; F.kill = cut.kill;
  F.t0 = t0;
  let ct = (now - t0) / 1000; if (ct < -FIN_LEAD * 1.4) ct = -FIN_LEAD * 1.4; else if (ct > 0.4) ct = 0.4;
  F.ct = ct; F.wOff = ct - (now - t0) / 1000;
  F.killed = false; F.ev = 0; F.adv = false; F.cutFlag = false;
  return cut;
}
function finBeginCutAtt(F, style, t0, victimId) {
  if (!F || typeof player === 'undefined' || typeof MP === 'undefined') return false;
  const r = MP.remotes.get(victimId);
  if (!r || !r.tgt || r.tgt.dead) return false;      // no victim body to choreograph -> legacy path
  style = Math.max(0, Math.min(2, style | 0));
  const tt = (typeof t0 === 'number' && isFinite(t0)) ? t0 : (Date.now() + FIN_LEAD * 1000);
  finInitTimeline(F, style, tt);
  F.offer = false; F.active = true; F.incoming = false; F.att = MP.myId; F.victim = victimId; F.victimName = r.name || F.victimName || 'PLAYER';
  finNearestFree(player.x, player.z, player.y || 0, player.x, player.z, FIN_FREE);
  F.ax = FIN_FREE.x; F.az = FIN_FREE.z; F.ay = player.y; F.ayaw = player.yaw;
  finNearestFree(r.cur.x, r.cur.z, r.cur.y || 0, F.ax, F.az, FIN_FREE);
  F.vx0 = FIN_FREE.x; F.vz0 = FIN_FREE.z; F.vy0 = r.cur.y || 0; F.vyaw0 = r.cur.yaw || 0;
  finGeom(F);
  finCutEnter();
  return true;
}
function finBeginCutVic(style, attId, t0, F) {
  if (typeof FIGHT === 'undefined' || typeof player === 'undefined' || !FIGHT.downed || FIGHT.dead) return false;
  style = Math.max(0, Math.min(2, style | 0));
  const nf = F || { offer: false, t: 0 };
  if (!FIGHT.finisher) FIGHT.finisher = nf;
  const tt = (typeof t0 === 'number' && isFinite(t0)) ? t0 : (Date.now() + 60);
  finInitTimeline(nf, style, tt);
  nf.offer = false; nf.active = false; nf.incoming = true; nf.victim = MP.myId; nf.att = attId || ''; nf.animT = 0;
  finNearestFree(player.x, player.z, player.y || 0, player.x, player.z, FIN_FREE);
  nf.vx0 = FIN_FREE.x; nf.vz0 = FIN_FREE.z; nf.vy0 = player.y; nf.vyaw0 = player.yaw;
  const ar = attId ? MP.remotes.get(attId) : null;
  if (ar && ar.cur) {
    finNearestFree(ar.cur.x, ar.cur.z, ar.cur.y || 0, nf.vx0, nf.vz0, FIN_FREE);
    nf.ax = FIN_FREE.x; nf.az = FIN_FREE.z; nf.ay = ar.cur.y || 0; nf.ayaw = ar.cur.yaw || 0;
  } else {
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    finNearestFree(player.x + fx * 0.8, player.z + fz * 0.8, player.y || 0, nf.vx0, nf.vz0, FIN_FREE);
    nf.ax = FIN_FREE.x; nf.az = FIN_FREE.z; nf.ay = player.y; nf.ayaw = player.yaw + Math.PI;
  }
  finGeom(nf);
  finCutEnter();
  return true;
}
/* shared timeline advance (called once per frame from the pose hook before avatars are posed) */
function finAdvance(dt) {
  const F = FIGHT.finisher;
  if (!F || !F.cut || F.adv) return;
  F.adv = true;
  const cut = FIN_CUT[Math.max(0, Math.min(2, F.style | 0))] || FIN_CUT[0];
  let ct = F.ct + dt;
  const w = (Date.now() - F.t0) / 1000 + F.wOff;   // wall-clock share: both peers stay on the same beat across slow-mo / pauses
  if (w > ct) ct = w;
  const lim = cut.dur + FIN_TAIL + 0.5;
  if (ct > lim) ct = lim;
  F.ct = ct;
}
function finEvent(cut, F, ev, role) {
  const k = ev.k;
  if (k === 'swing') { if (typeof sfx === 'function') sfx(ev.s || 'swing_heavy', ev.v == null ? 0.9 : ev.v); }
  else if (k === 'step') { if (typeof sfx === 'function') sfx('step', 0.6); }
  else if (k === 'hit') {
    const hv = ev.hv !== 0;
    finEvalVic(cut, F, ev.t, FIN_VS);
    FIN_EVP.x = FIN_VS.x; FIN_EVP.y = FIN_VS.y + 0.55; FIN_EVP.z = FIN_VS.z;
    FIN_EVD.x = F.dx; FIN_EVD.z = F.dz;
    if (typeof spawnHitFx === 'function') spawnHitFx(FIN_EVP, FIN_EVD, { heavy: hv, weapon: ev.w || '', blocked: false });
    camShake = Math.max(camShake, hv ? 0.5 : 0.3);
    FIGHT.hitMark = 0.24;
    FIGHT.hitFlash = Math.max(FIGHT.hitFlash, role === 2 ? (hv ? 0.9 : 0.6) : 0.25);
    if (typeof sfx === 'function') sfx(hv ? 'impact' : 'hit', 0.9);
    if (ev.ifr && typeof impactFrame === 'function') impactFrame(ev.ifr);
  }
  else if (k === 'ko') { if (typeof sfx === 'function') sfx('ko', 0.9); }
  else if (k === 'toast') { if (typeof showToast === 'function') showToast(ev.text || '', true); }
}
function finRoomBounds(x, z) {
  const m = 0.16;
  const B = FIN_B;
  if (typeof SPARE !== 'undefined' && x > SPARE.x1 - 0.25 && x < SPARE.x2 + 0.25 && z > SPARE.z1 - 0.25 && z < SPARE.z2 + 0.25) {
    B.x1 = SPARE.x1 + m; B.x2 = SPARE.x2 - m; B.z1 = SPARE.z1 + m; B.z2 = SPARE.z2 - m; B.y1 = 0.22; B.y2 = SPARE.h - 0.22; return B;
  }
  if (typeof BATH !== 'undefined' && x > BATH.x1 - 0.4 && x < BATH.x2 + 0.4 && z > BATH.z1 - 0.6 && z < BATH.z2 + 0.6) {
    B.x1 = BATH.x1 + m; B.x2 = BATH.x2 - m; B.z1 = BATH.z1 + m; B.z2 = BATH.z2 - m; B.y1 = 0.22; B.y2 = BATH.h - 0.22; return B;
  }
  if (typeof HALL !== 'undefined' && x > HALL.x1 - 0.2 && x < HALL.x2 + 0.2 && z > HALL.z1 - 0.2 && z < HALL.z2 + 0.2) {
    B.x1 = HALL.x1 + m; B.x2 = HALL.x2 - m; B.z1 = HALL.z1 + m; B.z2 = HALL.z2 - m; B.y1 = 0.22; B.y2 = HALL.h - 0.22; return B;
  }
  if (typeof LIVING !== 'undefined' && x > LIVING.x1 && x < LIVING.x2 && z > LIVING.z1 - 0.3 && z < LIVING.z2) {
    B.x1 = LIVING.x1 + m; B.x2 = LIVING.x2 - m; B.z1 = LIVING.z1 + m; B.z2 = LIVING.z2 - m; B.y1 = 0.22; B.y2 = LIVING.h - 0.22; return B;
  }
  B.x1 = -ROOM.hw + m; B.x2 = ROOM.hw - m; B.z1 = -ROOM.hd + m; B.z2 = ROOM.hd - m; B.y1 = 0.22; B.y2 = ROOM.h - 0.22;
  return B;
}
/* ---- finisher cinematic camera: clear sightline to the action, no wall/furniture clipping ---- */
const FIN_CAM_T = new THREE.Vector3(), FIN_CAM_W = new THREE.Vector3();
const FIN_CAM_SEL = { x: 0, y: 0, z: 0, score: 0, clear: false };
const FIN_CAM_HINT = { key: '', mode: 0 };
const FIN_CAM_ACT = { p1x: 0, p1y: 0, p1z: 0, p2x: 0, p2y: 0, p2z: 0 };
const FIN_CAM_ORB = [0.45, -0.45, 0.85, -0.85, 1.30, -1.30, 1.90, -1.90, Math.PI];
/* both fighters must have an unobstructed line to the chosen camera position */
function finCamBodiesClear(cx, cy, cz) {
  let d = Math.hypot(cx - FIN_CAM_ACT.p1x, cy - FIN_CAM_ACT.p1y, cz - FIN_CAM_ACT.p1z);
  if (d > 0.08) {
    FIN_CAM_T.set(FIN_CAM_ACT.p1x, FIN_CAM_ACT.p1y, FIN_CAM_ACT.p1z); FIN_CAM_W.set(cx, cy, cz);
    if (tpObstacleDistance(FIN_CAM_T, FIN_CAM_W) < d - 0.06) return false;
  }
  d = Math.hypot(cx - FIN_CAM_ACT.p2x, cy - FIN_CAM_ACT.p2y, cz - FIN_CAM_ACT.p2z);
  if (d > 0.08) {
    FIN_CAM_T.set(FIN_CAM_ACT.p2x, FIN_CAM_ACT.p2y, FIN_CAM_ACT.p2z); FIN_CAM_W.set(cx, cy, cz);
    if (tpObstacleDistance(FIN_CAM_T, FIN_CAM_W) < d - 0.06) return false;
  }
  return true;
}
function finCamPointBlocked(x, y, z, B) {
  if (x < B.x1 || x > B.x2 || z < B.z1 || z > B.z2 || y < B.y1 || y > B.y2) return true;
  return (typeof cameraBlockedAt === 'function') ? cameraBlockedAt(x, y, z) : false;
}
function finTopAt(x, z) {
  let top = 0;
  if (typeof colliders === 'undefined' || !colliders) return 0;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i]; if (!c || c.off) continue;
    if (x > c.x1 - 0.16 && x < c.x2 + 0.16 && z > c.z1 - 0.16 && z < c.z2 + 0.16 && c.top > top) top = c.top;
  }
  return top;
}
function finCamEval(mode, ax, ay, az, bx, by, bz, baseAng, baseR, baseDist, baseSafe, B) {
  FIN_CAM_SEL.clear = false; FIN_CAM_SEL.score = 1e9;
  let x = bx, y = by, z = bz;
  if (mode === 1) {
    if (baseDist < 1e-3 || baseSafe < 0.10) return false;
    const d = Math.min(baseDist, baseSafe * 0.94);
    if (d < 0.08) return false;
    x = ax + (bx - ax) / baseDist * d; y = ay + (by - ay) / baseDist * d; z = az + (bz - az) / baseDist * d;
  } else if (mode === 2) {
    y = Math.max(by, finTopAt(bx, bz) + 0.26);
  } else if (mode === 3) {
    y = Math.max(by + 0.30, finTopAt(bx, bz) + 0.58);
  } else if (mode === 4) {
    y = Math.max(by + 0.58, B.y2 - 0.12);
  } else {
    const nOrb = FIN_CAM_ORB.length, oi = mode - 5, lifted = oi >= nOrb;
    const off = FIN_CAM_ORB[oi % nOrb];
    const r = Math.max(0.58, baseR);
    x = ax + Math.cos(baseAng + off) * r;
    z = az + Math.sin(baseAng + off) * r;
    if (!lifted) {
      y = by;
      const top = finTopAt(x, z);
      if (y < top + 0.22) y = top + 0.22;
    } else {
      y = Math.max(by + 0.55, finTopAt(x, z) + 0.62);
    }
  }
  if (x < B.x1) x = B.x1; else if (x > B.x2) x = B.x2;
  if (z < B.z1) z = B.z1; else if (z > B.z2) z = B.z2;
  if (y < B.y1) y = B.y1; else if (y > B.y2) y = B.y2;
  const tdx = x - ax, tdy = y - ay, tdz = z - az;
  const dist = Math.sqrt(tdx * tdx + tdy * tdy + tdz * tdz);
  if (dist < 0.20) return false;
  if (finCamPointBlocked(x, y, z, B)) return false;
  FIN_CAM_T.set(ax, ay, az); FIN_CAM_W.set(x, y, z);
  const safe = tpObstacleDistance(FIN_CAM_T, FIN_CAM_W);
  if (safe < dist - 0.045) return false;
  FIN_CAM_SEL.x = x; FIN_CAM_SEL.y = y; FIN_CAM_SEL.z = z; FIN_CAM_SEL.clear = true;
  const dev = Math.sqrt((x - bx) * (x - bx) + (y - by) * (y - by) + (z - bz) * (z - bz));
  FIN_CAM_SEL.score = dev + (dist < 0.55 ? (0.55 - dist) * 1.6 : 0);
  return true;
}
function finCamera(F, cut, role, ct) {
  const shots = (role === 2 ? cut.camV : cut.camA);
  if (!shots || !shots.length) return;
  let sh = shots[0], shIdx = 0;
  for (let i = 0; i < shots.length; i++) if (ct >= shots[i].t0 && ct < shots[i].t1) { sh = shots[i]; shIdx = i; break; }
  let u = (ct - sh.t0) / Math.max(1e-3, sh.t1 - sh.t0); if (u < 0) u = 0; else if (u > 1) u = 1;
  u = (typeof POSE_EASE !== 'undefined' && POSE_EASE[sh.e]) ? POSE_EASE[sh.e](u) : u;
  const a = sh.a, b = sh.b;
  finEvalAtt(cut, F, ct, FIN_AS); finEvalVic(cut, F, ct, FIN_VS);
  const mx = (FIN_AS.x + FIN_VS.x) * 0.5, mz = (FIN_AS.z + FIN_VS.z) * 0.5;
  const dx = F.dx, dz = F.dz, rxv = -dz, rzv = dx;
  const Fv = a[0] + (b[0] - a[0]) * u, Rv = a[1] + (b[1] - a[1]) * u, Yv = a[2] + (b[2] - a[2]) * u;
  const LF = a[3] + (b[3] - a[3]) * u, LR = a[4] + (b[4] - a[4]) * u, LY = a[5] + (b[5] - a[5]) * u;
  const fov = a[6] + (b[6] - a[6]) * u;
  let cx = mx + dx * Fv + rxv * Rv, cz = mz + dz * Fv + rzv * Rv, cy = F.vy0 + Yv;
  const lx = mx + dx * LF + rxv * LR, ly = F.vy0 + LY, lz = mz + dz * LF + rzv * LR;
  const B = finRoomBounds(mx, mz);
  if (cx < B.x1) cx = B.x1; else if (cx > B.x2) cx = B.x2;
  if (cz < B.z1) cz = B.z1; else if (cz > B.z2) cz = B.z2;
  if (cy < B.y1) cy = B.y1; else if (cy > B.y2) cy = B.y2;
  // action anchor (midpoint chest height; lifted if a low collider sits between the two bodies)
  let ax = mx, az = mz;
  if (typeof inWorld === 'function' && !inWorld(ax, az, 0.06)) {
    if (inWorld(FIN_VS.x, FIN_VS.z, 0.06)) { ax = FIN_VS.x; az = FIN_VS.z; }
    else if (inWorld(FIN_AS.x, FIN_AS.z, 0.06)) { ax = FIN_AS.x; az = FIN_AS.z; }
  }
  let topA = finTopAt(ax, az);
  if (topA > 1.5) {
    const ta = finTopAt(FIN_AS.x, FIN_AS.z), tv = finTopAt(FIN_VS.x, FIN_VS.z);
    if (ta < topA) { ax = FIN_AS.x; az = FIN_AS.z; topA = ta; }
    else if (tv < topA) { ax = FIN_VS.x; az = FIN_VS.z; topA = tv; }
  }
  let ay = clamp(F.vy0 + 0.90, B.y1 + 0.10, B.y2 - 0.10);
  if (ay < topA + 0.16) ay = Math.min(B.y2 - 0.08, topA + 0.16);
  FIN_CAM_ACT.p1x = FIN_AS.x; FIN_CAM_ACT.p1y = (F.ay || 0) + FIN_AS.y + 0.85; FIN_CAM_ACT.p1z = FIN_AS.z;
  FIN_CAM_ACT.p2x = FIN_VS.x; FIN_CAM_ACT.p2y = (F.vy0 || 0) + FIN_VS.y + 0.30; FIN_CAM_ACT.p2z = FIN_VS.z;
  const baseAng = Math.atan2(cz - az, cx - ax);
  const baseR = Math.hypot(cx - ax, cz - az);
  const baseDist = Math.hypot(cx - ax, cy - ay, cz - az);
  FIN_CAM_T.set(ax, ay, az); FIN_CAM_W.set(cx, cy, cz);
  const baseSafe = (typeof tpObstacleDistance === 'function') ? tpObstacleDistance(FIN_CAM_T, FIN_CAM_W) : baseDist;
  let baseClear = baseDist > 0.18 && !finCamPointBlocked(cx, cy, cz, B) && baseSafe >= baseDist - 0.045 && finCamBodiesClear(cx, cy, cz);
  let px = cx, py = cy, pz = cz;
  const hintKey = (F.style | 0) + ':' + role + ':' + shIdx;
  if (!baseClear && typeof tpObstacleDistance === 'function') {
    let got = false;
    if (FIN_CAM_HINT.key === hintKey && FIN_CAM_HINT.mode > 0) {
      if (finCamEval(FIN_CAM_HINT.mode, ax, ay, az, cx, cy, cz, baseAng, baseR, baseDist, baseSafe, B) &&
          finCamBodiesClear(FIN_CAM_SEL.x, FIN_CAM_SEL.y, FIN_CAM_SEL.z)) {
        px = FIN_CAM_SEL.x; py = FIN_CAM_SEL.y; pz = FIN_CAM_SEL.z; got = true;
      }
    }
    if (!got) {
      let bestScore = 1e9, bestMode = 0;
      const maxMode = 5 + FIN_CAM_ORB.length * 2;
      for (let mode = 1; mode < maxMode; mode++) {
        if (finCamEval(mode, ax, ay, az, cx, cy, cz, baseAng, baseR, baseDist, baseSafe, B) && FIN_CAM_SEL.score < bestScore) {
          if (!finCamBodiesClear(FIN_CAM_SEL.x, FIN_CAM_SEL.y, FIN_CAM_SEL.z)) continue;
          bestScore = FIN_CAM_SEL.score; bestMode = mode;
          px = FIN_CAM_SEL.x; py = FIN_CAM_SEL.y; pz = FIN_CAM_SEL.z; got = true;
        }
      }
      if (got) { FIN_CAM_HINT.key = hintKey; FIN_CAM_HINT.mode = bestMode; }
    }
    if (!got) {
      // last-resort tight clamp: pull in along the shot ray just before the first obstacle
      const d = Math.max(0.04, Math.min(baseDist, baseSafe * 0.94));
      px = ax + (cx - ax) / Math.max(1e-4, baseDist) * d;
      py = ay + (cy - ay) / Math.max(1e-4, baseDist) * d;
      pz = az + (cz - az) / Math.max(1e-4, baseDist) * d;
      px = clamp(px, B.x1, B.x2); py = clamp(py, B.y1, B.y2); pz = clamp(pz, B.z1, B.z2);
    }
  }
  cx = px; cy = py; cz = pz;
  // hide small props that would float right in front of the lens or between camera and the two fighters
  if (typeof tpUpdateOccluders === 'function') {
    tpUpdateOccluders(cx, cy, cz, FIN_AS.x, (F.ay || 0) + FIN_AS.y + 0.85, FIN_AS.z, FIN_VS.x, (F.vy0 || 0) + FIN_VS.y + 0.35, FIN_VS.z, true, true);
  }
  // deterministic impact shake from the hit beats (same on both sides)
  let shk = 0;
  for (let i = 0; i < cut.ev.length; i++) {
    const ev = cut.ev[i];
    if (ev.k === 'hit' && ct >= ev.t) { const d = ct - ev.t; shk += (ev.amp || 1) * Math.exp(-d * 7.5); }
  }
  if (shk > 0.002) {
    cx += Math.sin(ct * 61.0 + 1.3) * shk * 0.040; cy += Math.sin(ct * 47.0 + 0.7) * shk * 0.036; cz += Math.sin(ct * 53.0 + 2.1) * shk * 0.040;
  }
  camera.position.set(cx, cy, cz);
  camera.lookAt(lx, ly, lz);
  if (shk > 0.002) camera.rotateZ(Math.sin(ct * 59.0) * shk * 0.035);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
}
function finEndCut(F, role, cut) {
  if (role === 1 && typeof player !== 'undefined') {
    // leave the attacker standing where the choreography ended them (if that spot is walkable)
    finEvalAtt(cut, F, cut.dur, FIN_AS);
    if (typeof hits === 'function' ? !hits(FIN_AS.x, FIN_AS.z, player.y) : true) { player.x = FIN_AS.x; player.z = FIN_AS.z; }
    player.yaw = FIN_AS.yaw; player.vx = player.vz = 0;
  } else if (role === 2 && typeof player !== 'undefined') {
    // commit the victim's final rest pose (spin / small slide) so the body stays where the cutscene left it
    finEvalVic(cut, F, cut.dur, FIN_VS);
    player.x = FIN_VS.x; player.z = FIN_VS.z; player.yaw = FIN_VS.yaw; player.vx = player.vz = 0;
  }
  if (role && typeof mpSendState === 'function' && typeof mpNetActive === 'function' && mpNetActive()) { try { mpSendState(); } catch (e) { } }
  if (typeof tpRestoreHiddenProps === 'function') tpRestoreHiddenProps();
  finRestoreLocal(role);
  F.cut = false; F.active = false; F.incoming = false; F.adv = false;
  if (FIGHT.finisher === F) FIGHT.finisher = null;
}
/* per-frame cutscene driver (events, kill beat, camera, end) — called from the combat hook */
function finApply(dt) {
  const F = FIGHT.finisher;
  if (!F || !F.cut) return;
  if (!F.adv) finAdvance(dt);
  F.adv = false;
  if (!F.cut) return;
  const st = Math.max(0, Math.min(2, F.style | 0));
  const cut = FIN_CUT[st] || FIN_CUT[0];
  const role = finSelfRole();
  const ct = F.ct;
  if (!F.cutFlag) {
    F.cutFlag = true;
    if (role) finCutEnter();
  }
  if (role) {
    finLockLocal();
    if (typeof selfBody !== 'undefined' && selfBody && selfBody.userData.setHeadVisible) selfBody.userData.setHeadVisible(true);
  }
  while (F.ev < cut.ev.length && ct >= cut.ev[F.ev].t) { finEvent(cut, F, cut.ev[F.ev], role); F.ev++; }
  if (!F.killed && ct >= cut.kill) {
    F.killed = true;
    if (role === 2) { if (!FIGHT.dead) killSelf(); }
    else if (role === 1) {
      const r = MP.remotes.get(F.victim);
      if (r && r.isBot && typeof botFinish === 'function') botFinish(F.victim);   // bot victim dies on the kill beat
    }
  }
  if (role) finCamera(F, cut, role, ct);
  if (ct >= cut.dur + FIN_TAIL) finEndCut(F, role, cut);
}
function chooseFinisher(style) {
  const F = FIGHT.finisher;
  if (!F || !F.offer) return false;
  style = Math.max(0, Math.min(2, style | 0));
  const t0 = Date.now() + FIN_LEAD * 1000, dur = (FIN_CUT[style] || FIN_CUT[0]).dur;
  const ok = finBeginCutAtt(F, style, t0, F.victim);
  sendFight({ t: 'finish', i: MP.myId, to: F.victim, style, t0, dur, cut: ok ? 1 : 0 });
  if (ok) {
    showToast('FINISHER · ' + FINISHERS[style].name, true);
  } else {
    // legacy single-beat finisher (victim state missing)
    F.offer = false; F.active = true; F.animT = 1.1; F.style = style; F.animStyle = style;
    if (typeof botFinish === 'function') botFinish(F.victim);
    showToast('FINISHER · ' + FINISHERS[style].name, true);
    if (typeof impactFrame === 'function') impactFrame(1);
  }
  return true;
}
function onFinishMsg(d) {
  if (!d || d.t !== 'finish') return;
  const style = Math.max(0, Math.min(2, d.style | 0));
  if (d.to === MP.myId && FIGHT.downed) {
    if (FIGHT.dead || (FIGHT.finisher && FIGHT.finisher.cut)) return;   // already dying / already in a cutscene
    const t0 = (typeof d.t0 === 'number' && isFinite(d.t0)) ? d.t0 : (Date.now() + 60);
    if (finBeginCutVic(style, d.i || '', t0, FIGHT.finisher)) {
      showToast('FINISHER · ' + FINISHERS[style].name, true);
      if (typeof sfx === 'function') sfx('impact', 0.9);
    } else {
      // legacy: hit reaction, then die after ~1 s (updateFinisher incoming timer)
      if (!FIGHT.finisher) FIGHT.finisher = { offer: false, style, t: 0, victim: MP.myId, incoming: true, active: false };
      const F2 = FIGHT.finisher;
      F2.incoming = true; F2.style = style; F2.t = 0; F2.cut = false;
      showToast('FINISHER · ' + FINISHERS[style].name, true);
      if (typeof sfx === 'function') sfx('impact', 0.9);
      if (typeof impactFrame === 'function') impactFrame(1);
      if (typeof spawnHitFx === 'function') spawnHitFx({ x: player.x, y: player.y + 1.0, z: player.z }, null, { heavy: true, blocked: false, weapon: 'finish' });
    }
  } else if (d.i === MP.myId && FIGHT.finisher && FIGHT.finisher.victim === d.to) {
    const F = FIGHT.finisher;
    F.offer = false; F.active = true; F.style = style; F.animStyle = style;
    if (F.cut) { /* already running locally */ }
    else if (d.cut && finBeginCutAtt(F, style, d.t0, d.to)) { /* adopted */ }
    else F.animT = 1.1;
  }
}

/* ---------- HOLY BLADE (boss-reward greatsword): shared materials + blade geometry, built once ----------
   Gold metal (metalness ~0.95 / roughness ~0.22) with an emissive 0xffb347 core so the blade reads radiant
   under the ACES + bloom grade. Shared by the first-person view model, the own-body mesh and world pickups. */
const HOLY_BLADE = (() => {
  const bladeGeo = (() => {
    // tapered double-edged greatsword silhouette (shape x = blade width, y = length), ~1.1 m long, 16 cm wide
    const s = new THREE.Shape();
    s.moveTo(-0.080, 0.090);
    s.lineTo(-0.077, 0.930);
    s.quadraticCurveTo(-0.071, 1.095, 0.000, 1.210);
    s.quadraticCurveTo(0.071, 1.095, 0.077, 0.930);
    s.lineTo(0.080, 0.090);
    s.lineTo(0.050, 0.062);
    s.lineTo(-0.050, 0.062);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.010, bevelSize: 0.011, bevelSegments: 2, curveSegments: 8, steps: 1 });
    geo.translate(0, 0, -0.009);
    geo.rotateY(Math.PI / 2);                    // blade width → z, thickness → x (same flat as the katana)
    geo.computeVertexNormals();
    return geo;
  })();
  const auraGeo = bladeGeo.clone(); auraGeo.scale(1.7, 1.035, 1.075);   // thin additive shell hugging the blade
  return {
    bladeGeo, auraGeo,
    m: {
      gold:   mat({ color: 0xffcf5a, roughness: 0.22, metalness: 0.95, emissive: 0x5a3a06, emissiveIntensity: 0.35 }),
      goldHi: mat({ color: 0xffe9a8, roughness: 0.18, metalness: 0.96, emissive: 0x7a5210, emissiveIntensity: 0.55 }),
      blade:  mat({ color: 0xffd76a, roughness: 0.22, metalness: 0.95, emissive: 0xffb347, emissiveIntensity: 0.95 }),
      core:   mat({ color: 0xfff3cf, roughness: 0.30, metalness: 0.35, emissive: 0xffb347, emissiveIntensity: 1.30 }),
      edge:   mat({ color: 0xfff8e2, roughness: 0.12, metalness: 0.92, emissive: 0xffd98a, emissiveIntensity: 1.15 }),
      grip:   mat({ color: 0x4a2b18, roughness: 0.86, bumpMap: fabricBump, bumpScale: 0.012 }),
      gem:    mat({ color: 0xfff6d8, roughness: 0.10, metalness: 0.20, emissive: 0xffb347, emissiveIntensity: 1.30 }),
      aura:   new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false })
    }
  };
})();
/* world-pickup extras for the HOLY BLADE (beam + halo + ring/ground glow), created once */
const HOLY_PICK = {
  beamGeo: new THREE.CylinderGeometry(0.09, 0.26, 1.9, 18, 1, true),
  haloMat: new THREE.SpriteMaterial({ map: dustTex, color: 0xffd76a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }),
  beamMat: new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false })
};

/* ---------- weapon models (handle at origin, business end along +y) ----------
   Shared material/texture kit (built once, used by every weapon template): long-grain wood canvas, forged/polished
   steels, rubber grips, brass/gold accents. Profiles that need real silhouettes (knife, katana, crowbar chisel, etc.)
   are extruded from 2D shapes in the y-z plane (thickness along x, matching the existing blade convention). */
const WPN_KIT = { built: false };
function wpnKit() {
  if (WPN_KIT.built) return WPN_KIT;
  const grain = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d9b98d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 100; i++) {
      const x = rr(0, w);
      g.strokeStyle = 'rgba(' + Math.round(rr(70, 118)) + ',' + Math.round(rr(44, 78)) + ',' + Math.round(rr(22, 48)) + ',' + rr(0.08, 0.26).toFixed(2) + ')';
      g.lineWidth = rr(0.8, 3.4); g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= h; y += 24) g.lineTo(x + Math.sin(y * 0.03 + i * 1.7) * rr(1.5, 4.5), y);
      g.stroke();
    }
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(84,50,26,0.30)'; g.beginPath(); g.ellipse(rr(18, w - 18), rr(18, h - 18), rr(3.5, 7), rr(7, 15), 0, 0, 6.2832); g.fill(); }
    for (let i = 0; i < 650; i++) { g.fillStyle = 'rgba(70,40,20,' + rr(0.03, 0.10).toFixed(2) + ')'; g.fillRect(rr(0, w), rr(0, h), 1, rr(2, 7)); }
  }, { repeat: [1, 1] });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  const fb = (typeof fabricBump !== 'undefined' && fabricBump) ? fabricBump : null;
  Object.assign(WPN_KIT, {
    built: true, grain,
    wood: mat({ map: grain, color: 0xf0d2ac, roughness: 0.48, metalness: 0 }),
    woodBat: mat({ map: grain, color: 0xffffff, roughness: 0.43, metalness: 0 }),
    woodDark: mat({ map: grain, color: 0xa87a50, roughness: 0.60, metalness: 0 }),
    dark: mat({ color: 0x1b1c22, roughness: 0.55, metalness: 0.08 }),
    dark2: mat({ color: 0x2b2e36, roughness: 0.44, metalness: 0.34 }),
    steelW: mat({ color: 0xcfd4de, roughness: 0.20, metalness: 0.94 }),
    steelDk: mat({ color: 0x6b717c, roughness: 0.32, metalness: 0.86 }),
    steelDark: mat({ color: 0x3a3f47, roughness: 0.42, metalness: 0.84 }),
    steelWorn: mat({ color: 0x9aa1ab, roughness: 0.30, metalness: 0.90 }),
    edgeM: mat({ color: 0xf5f8ff, roughness: 0.12, metalness: 0.96 }),
    redMetal: mat({ color: 0x7e2a22, roughness: 0.48, metalness: 0.45 }),
    rubber: mat({ color: 0x111217, roughness: 0.88, metalness: 0 }),
    rubberGrey: mat({ color: 0x2a2d33, roughness: 0.80, metalness: 0.02 }),
    grip: mat({ color: 0x1f1c20, roughness: 0.90, metalness: 0, bumpMap: fb, bumpScale: 0.010 }),
    gripTan: mat({ color: 0x8d6c49, roughness: 0.86, metalness: 0, bumpMap: fb, bumpScale: 0.010 }),
    gripSage: mat({ color: 0x4a4f46, roughness: 0.88, metalness: 0, bumpMap: fb, bumpScale: 0.010 }),
    brass: mat({ color: 0xc79f4a, roughness: 0.28, metalness: 0.78 }),
    blade: mat({ color: 0xdfe8f5, roughness: 0.14, metalness: 0.97 }),
    bladeDark: mat({ color: 0x5b626e, roughness: 0.28, metalness: 0.92 }),
    gold: mat({ color: 0xd9a441, roughness: 0.22, metalness: 0.95 }),
    goldDk: mat({ color: 0x8f651f, roughness: 0.30, metalness: 0.90 }),
    ivory: mat({ color: 0xe6d9bd, roughness: 0.38, metalness: 0 }),
    sightRed: mat({ color: 0xd23a2a, roughness: 0.42, metalness: 0.05 }),
    panInner: mat({ color: 0x1f2228, roughness: 0.50, metalness: 0.32, side: THREE.DoubleSide }),
    cerakote: mat({ color: 0x22252c, roughness: 0.56, metalness: 0.24 })
  });
  return WPN_KIT;
}
/* extruded profile in the y-z plane (pts = [z, y]); thickness along x, centred */
function wpnShapeYZ(pts, thick, bevel, matX, parent, x, y, z, o) {
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
  sh.closePath();
  const b = Math.max(0.0004, Math.min(bevel || 0, thick * 0.42));
  const depth = Math.max(0.001, thick - b * 2);
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 5, steps: 1 });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);            // shape x -> +z, extrusion depth -> x thickness
  geo.computeVertexNormals();
  return mesh(geo, matX, x || 0, y || 0, z || 0, Object.assign({ parent: parent }, o || {}));
}
function buildWeaponModel(key) {
  const g = new THREE.Group();
  const K = wpnKit();
  const wood = K.wood, woodL = K.woodBat, woodDk = K.woodDark;
  const dark = K.dark, dark2 = K.dark2, steelW = K.steelW, steelDk = K.steelDk;
  const edgeM = K.edgeM, redMetal = K.redMetal, rubber = K.rubber, grip = K.grip;
  const brass = K.brass, blade = K.blade, gold = K.gold, goldDk = K.goldDk, ivory = K.ivory;
  if (key === 'bat') {
    // lathe-turned maple bat: flared knob, thin taped handle, long taper into a full barrel with a capped crown
    const batPts = [
      [0.001, -0.112], [0.026, -0.112], [0.036, -0.106], [0.036, -0.096], [0.028, -0.086],
      [0.0212, -0.074], [0.0196, -0.020], [0.0198, 0.050], [0.0212, 0.110], [0.0245, 0.180],
      [0.0292, 0.270], [0.0326, 0.360], [0.0342, 0.450], [0.0345, 0.535], [0.0328, 0.565],
      [0.0260, 0.583], [0.0140, 0.591], [0.001, 0.593]
    ].map(([r, y]) => new THREE.Vector2(r, y));
    mesh(new THREE.LatheGeometry(batPts, 24), K.woodBat, 0, 0, 0, { parent: g });
    cyl(0.0245, 0.0245, 0.008, K.woodDark, 0, 0.587, 0, { parent: g, seg: 20, cast: false });        // end grain cap
    cyl(0.0206, 0.0202, 0.185, K.grip, 0, 0.015, 0, { parent: g, seg: 18, cast: false });              // taped handle
    for (let i = 0; i < 7; i++) mesh(new THREE.TorusGeometry(0.0204, 0.0022, 5, 18), K.rubber, 0, -0.068 + i * 0.027, 0, { parent: g, rx: Math.PI / 2, cast: false });
    mesh(new THREE.TorusGeometry(0.0345, 0.0032, 6, 20), K.rubber, 0, -0.099, 0, { parent: g, rx: Math.PI / 2, cast: false });
    mesh(new THREE.TorusGeometry(0.0252, 0.0026, 6, 20), K.woodDark, 0, 0.198, 0, { parent: g, rx: Math.PI / 2, cast: false });
  } else if (key === 'crowbar') {
    // realistic forged crowbar: dark octagonal steel shaft, black rubber grip, curved hook + flattened chisel end
    const shaft = cyl(0.0155, 0.0165, 0.60, K.steelDark, 0, 0.285, 0, { parent: g, seg: 8 });
    shaft.rotation.y = Math.PI / 8;
    for (const sx of [-1, 1]) box(0.0032, 0.50, 0.0026, K.steelWorn, sx * 0.0124, 0.31, 0.0084, { parent: g, cast: false });
    cyl(0.0208, 0.0216, 0.20, K.grip, 0, -0.015, 0, { parent: g, seg: 18 });
    for (let i = 0; i < 6; i++) mesh(new THREE.TorusGeometry(0.0214, 0.0026, 5, 18), K.rubber, 0, -0.095 + i * 0.030, 0, { parent: g, rx: Math.PI / 2, cast: false });
    cyl(0.0226, 0.0226, 0.016, K.steelWorn, 0, 0.088, 0, { parent: g, seg: 14 });
    cyl(0.0234, 0.0234, 0.018, K.steelDk, 0, -0.122, 0, { parent: g, seg: 14 });
    cyl(0.0168, 0.0168, 0.028, K.redMetal, 0, 0.120, 0, { parent: g, seg: 10, cast: false });            // worn red paint band
    // curved gooseneck hook at the business end (curls toward +x)
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.560, 0), new THREE.Vector3(0.004, 0.596, 0), new THREE.Vector3(0.022, 0.632, 0),
      new THREE.Vector3(0.054, 0.654, 0), new THREE.Vector3(0.086, 0.652, 0), new THREE.Vector3(0.108, 0.622, 0),
      new THREE.Vector3(0.108, 0.588, 0), new THREE.Vector3(0.094, 0.562, 0)
    ]);
    mesh(new THREE.TubeGeometry(hookCurve, 28, 0.0135, 8, false), K.steelDark, 0, 0, 0, { parent: g });
    rbox(0.050, 0.018, 0.022, 0.005, K.steelDark, 0.103, 0.548, 0, { parent: g, rz: -0.68 });            // flattened claw tip
    rbox(0.018, 0.010, 0.018, 0.002, K.steelWorn, 0.128, 0.532, 0, { parent: g, rz: -0.68, cast: false });
    // flattened chisel / scraper end at -y (slightly bent sideways)
    wpnShapeYZ([[-0.011, -0.140], [0.011, -0.140], [0.018, -0.196], [0.024, -0.218], [-0.024, -0.218], [-0.018, -0.196]], 0.011, 0.0025, K.steelDark, g, 0.005, 0, 0, {});
    wpnShapeYZ([[-0.012, -0.206], [0.012, -0.206], [0.020, -0.220], [-0.020, -0.220]], 0.0125, 0.0018, K.steelWorn, g, 0.007, 0, 0, { cast: false });
    box(0.0045, 0.028, 0.003, K.steelWorn, -0.0135, 0.20, 0.008, { parent: g, cast: false });
    box(0.0045, 0.018, 0.003, K.steelWorn, 0.0135, 0.44, -0.008, { parent: g, cast: false });
  } else if (key === 'dumbbell') {
    // cast-iron dumbbell: chrome bar with knurled grip, rubber-coated plates, collars and hex lock ends
    cyl(0.0145, 0.0145, 0.46, K.steelW, 0, 0.060, 0, { parent: g, seg: 16 });
    cyl(0.0185, 0.0185, 0.150, K.steelDk, 0, 0.060, 0, { parent: g, seg: 16 });
    for (let i = 0; i < 9; i++) mesh(new THREE.TorusGeometry(0.0188, 0.0021, 5, 16), K.steelW, 0, -0.004 + i * 0.016, 0, { parent: g, rx: Math.PI / 2, cast: false });
    for (const [yy, rr2] of [[-0.105, 0.080], [-0.145, 0.076], [0.225, 0.080], [0.265, 0.076]]) {
      cyl(rr2, rr2, 0.038, K.rubber, 0, yy, 0, { parent: g, seg: 24 });
      mesh(new THREE.TorusGeometry(rr2 - 0.006, 0.0055, 6, 24), K.rubber, 0, yy + (yy < 0.06 ? -0.019 : 0.019), 0, { parent: g, rx: Math.PI / 2, cast: false });
      cyl(rr2 * 0.46, rr2 * 0.46, 0.041, K.steelDk, 0, yy, 0, { parent: g, seg: 18, cast: false });
    }
    for (const yy of [-0.045, 0.165]) {
      cyl(0.033, 0.033, 0.020, K.steelW, 0, yy, 0, { parent: g, seg: 16 });
      mesh(new THREE.TorusGeometry(0.033, 0.003, 5, 18), K.steelDk, 0, yy, 0, { parent: g, rx: Math.PI / 2, cast: false });
    }
    for (const yy of [-0.170, 0.290]) cyl(0.023, 0.025, 0.014, K.steelW, 0, yy, 0, { parent: g, seg: 14 });
  } else if (key === 'knife') {
    // full-tang clip-point knife: contoured rubber/cerakote handle with pins, steel guard, satin blade + honed edge
    rbox(0.026, 0.135, 0.034, 0.011, K.grip, 0, -0.018, 0, { parent: g });
    sph(0.019, K.grip, 0, -0.018, 0, { parent: g, sc: [0.68, 1.70, 0.95], cast: false });
    for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.0174, 0.0030, 5, 14), K.rubber, 0, -0.068 + i * 0.038, 0, { parent: g, rx: Math.PI / 2, cast: false });
    for (const sx of [-1, 1]) {
      box(0.004, 0.095, 0.025, K.cerakote, sx * 0.0128, -0.018, 0, { parent: g, cast: false });
      for (let i = 0; i < 3; i++) cyl(0.0038, 0.0038, 0.004, K.steelW, sx * 0.0148, -0.050 + i * 0.032, 0, { parent: g, rz: Math.PI / 2, seg: 10, cast: false });
    }
    rbox(0.030, 0.018, 0.038, 0.007, K.steelDk, 0, -0.094, 0, { parent: g });
    rbox(0.030, 0.014, 0.078, 0.006, K.steelDk, 0, 0.057, 0, { parent: g });                          // cross guard
    wpnShapeYZ([[-0.024, 0.064], [-0.026, 0.260], [-0.018, 0.330], [0.006, 0.398], [0.026, 0.350], [0.023, 0.270], [0.020, 0.160], [0.018, 0.064]], 0.0095, 0.0032, K.blade, g, 0, 0, 0, {});
    wpnShapeYZ([[0.019, 0.080], [0.021, 0.160], [0.023, 0.270], [0.025, 0.350], [0.007, 0.399], [0.003, 0.376], [0.012, 0.350], [0.010, 0.270], [0.008, 0.160], [0.008, 0.080]], 0.0106, 0.0012, K.edgeM, g, 0, 0, 0, { cast: false });
    rbox(0.0108, 0.200, 0.007, 0.002, K.bladeDark, 0, 0.170, -0.020, { parent: g, cast: false });      // spine fuller
    rbox(0.007, 0.045, 0.026, 0.006, K.steelDk, 0, 0.074, 0, { parent: g });                           // ricasso
  } else if (key === 'pan') {
    // forged frying pan: open bowl facing the camera (+z), steel rim, riveted tang, silicone handle
    const bowlPts = [[0.001, 0.000], [0.045, 0.001], [0.090, 0.004], [0.112, 0.012], [0.126, 0.026], [0.133, 0.044], [0.135, 0.058], [0.129, 0.058], [0.127, 0.046], [0.120, 0.030], [0.105, 0.019], [0.085, 0.012], [0.045, 0.008], [0.001, 0.007]].map(([r, y]) => new THREE.Vector2(r, y));
    mesh(new THREE.LatheGeometry(bowlPts, 30), K.panInner, 0, 0.315, -0.024, { parent: g, rx: Math.PI / 2 });
    mesh(new THREE.TorusGeometry(0.132, 0.0065, 6, 32), K.steelW, 0, 0.315, 0.034, { parent: g, cast: false });
    rbox(0.030, 0.085, 0.010, 0.004, K.steelDk, 0, 0.188, -0.006, { parent: g });
    rbox(0.022, 0.080, 0.006, 0.003, K.steelW, 0, 0.178, 0.003, { parent: g, cast: false });
    for (const sx of [-1, 1]) sph(0.006, K.steelDk, sx * 0.011, 0.198, 0.014, { parent: g, ws: 8, hs: 6, cast: false });
    cyl(0.017, 0.019, 0.050, K.steelDk, 0, 0.135, 0, { parent: g, seg: 14 });
    cyl(0.021, 0.024, 0.225, K.rubber, 0, 0.010, 0, { parent: g, seg: 16 });
    rbox(0.034, 0.170, 0.026, 0.011, K.rubber, 0, 0.010, 0, { parent: g });
    for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.0235, 0.0028, 5, 16), K.rubberGrey, 0, -0.060 + i * 0.040, 0, { parent: g, rx: Math.PI / 2, cast: false });
    mesh(new THREE.TorusGeometry(0.012, 0.0045, 6, 16), K.steelDk, 0, -0.112, 0, { parent: g, ry: Math.PI / 2 });
    for (const rring of [0.045, 0.085]) mesh(new THREE.TorusGeometry(rring, 0.0012, 4, 28), K.steelDark, 0, 0.315, -0.014, { parent: g, cast: false });
  } else if (key === 'katana') {
    // tsuka with diamond ito wrap + menuki, fuchi/kashira, tsuba guard, habaki, continuous curved sori blade
    cyl(0.020, 0.018, 0.220, K.gripSage, 0, 0.010, 0, { parent: g, seg: 16 });
    for (let i = 0; i < 8; i++) {
      const yy = -0.086 + i * 0.0262;
      const a = box(0.048, 0.014, 0.013, i % 2 ? K.grip : K.gripTan, 0, yy, 0, { parent: g, cast: false });
      a.rotation.y = (i % 2 ? 1 : -1) * 0.78;
      const b = box(0.013, 0.014, 0.046, i % 2 ? K.grip : K.gripTan, 0, yy, 0, { parent: g, cast: false });
      b.rotation.y = (i % 2 ? 1 : -1) * 0.78;
    }
    sph(0.007, K.gold, 0.0205, 0.024, 0.006, { parent: g, sc: [0.62, 1.8, 0.90], cast: false });
    sph(0.007, K.gold, -0.0205, -0.030, 0.006, { parent: g, sc: [0.62, 1.8, 0.90], cast: false });
    cyl(0.024, 0.024, 0.018, K.goldDk, 0, 0.121, 0, { parent: g, seg: 18 });                            // fuchi
    cyl(0.023, 0.021, 0.020, K.goldDk, 0, -0.110, 0, { parent: g, seg: 18 });                           // kashira
    cyl(0.058, 0.058, 0.010, K.goldDk, 0, 0.142, 0, { parent: g, seg: 30 });                            // tsuba
    mesh(new THREE.TorusGeometry(0.056, 0.0045, 6, 30), K.brass, 0, 0.142, 0, { parent: g, rx: Math.PI / 2, cast: false });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      box(0.014, 0.012, 0.014, K.dark, Math.cos(a) * 0.034, 0.142, Math.sin(a) * 0.034, { parent: g, cast: false, ry: -a });
    }
    cyl(0.026, 0.026, 0.007, K.brass, 0, 0.151, 0, { parent: g, seg: 16 });                            // seppa / habaki base
    const N = 14, spine = [], edge = [], eo = [], ei = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, yy = 0.165 + t * 0.815;
      const sori = -0.060 * Math.pow(t, 1.75);
      const w = (t < 0.055) ? 0.020 : (t < 0.90 ? 0.039 - 0.010 * t : 0.028 * (1 - (t - 0.90) / 0.10));
      spine.push([sori - w * 0.52, yy]); edge.push([sori + w * 0.48, yy]);
      const ew = w < 0.004 ? 0.004 : w;
      eo.push([sori + ew * 0.50, yy]); ei.push([sori + ew * 0.30, yy]);
    }
    wpnShapeYZ(spine.concat(edge.slice(0, -1).reverse()), 0.010, 0.0030, K.blade, g, 0, 0, 0, {});
    wpnShapeYZ(eo.concat(ei.slice(0, -1).reverse()), 0.0112, 0.0012, K.edgeM, g, 0, 0, 0, { cast: false });
    rbox(0.020, 0.055, 0.052, 0.006, K.brass, 0, 0.190, -0.002, { parent: g });
  } else if (key === 'sledge') {
    // hickory handle with wrapped grip, forged steel head with chamfered cheeks + bright striking faces
    cyl(0.0225, 0.0185, 0.96, K.woodDark, 0, 0.315, 0, { parent: g, seg: 16 });
    cyl(0.0265, 0.0255, 0.25, K.grip, 0, -0.020, 0, { parent: g, seg: 16 });
    for (let i = 0; i < 6; i++) mesh(new THREE.TorusGeometry(0.0265, 0.0036, 5, 16), K.rubber, 0, -0.125 + i * 0.044, 0, { parent: g, rx: Math.PI / 2, cast: false });
    mesh(new THREE.TorusGeometry(0.013, 0.004, 5, 14), K.steelDk, 0, -0.165, 0, { parent: g, ry: Math.PI / 2 });
    rbox(0.245, 0.108, 0.112, 0.016, K.steelDark, 0, 0.795, 0, { parent: g });
    for (const sx of [-1, 1]) {
      cyl(0.060, 0.060, 0.040, K.steelDk, sx * 0.132, 0.795, 0, { parent: g, rz: Math.PI / 2, seg: 22 });
      cyl(0.052, 0.052, 0.012, K.steelW, sx * 0.158, 0.795, 0, { parent: g, rz: Math.PI / 2, seg: 22 });
      mesh(new THREE.TorusGeometry(0.058, 0.0045, 5, 22), K.steelDark, sx * 0.150, 0.795, 0, { parent: g, ry: Math.PI / 2, cast: false });
    }
    rbox(0.052, 0.070, 0.052, 0.008, K.steelDark, 0, 0.735, 0, { parent: g });
    box(0.014, 0.012, 0.105, K.steelW, 0, 0.850, 0, { parent: g, cast: false });
    for (const sz of [-1, 1]) box(0.060, 0.012, 0.006, K.steelWorn, 0, 0.795, sz * 0.056, { parent: g, cast: false });
  } else if (key === 'wrench') {
    // forged pipe wrench: steel handle with grip sleeve, adjustable hook jaw, serrated teeth + knurled nut
    rbox(0.026, 0.735, 0.044, 0.009, K.steelDark, 0, 0.208, 0, { parent: g });
    box(0.004, 0.460, 0.020, K.dark2, 0.0135, 0.320, 0, { parent: g, cast: false });
    box(0.004, 0.460, 0.020, K.dark2, -0.0135, 0.320, 0, { parent: g, cast: false });
    cyl(0.0215, 0.0215, 0.235, K.grip, 0, -0.010, 0, { parent: g, seg: 16 });
    for (let i = 0; i < 5; i++) mesh(new THREE.TorusGeometry(0.022, 0.0035, 5, 16), K.rubber, 0, -0.105 + i * 0.048, 0, { parent: g, rx: Math.PI / 2, cast: false });
    cyl(0.0235, 0.0235, 0.014, K.steelDk, 0, 0.105, 0, { parent: g, seg: 16 });
    mesh(new THREE.TorusGeometry(0.014, 0.0045, 5, 14), K.steelDk, 0, -0.168, 0, { parent: g, ry: Math.PI / 2 });
    rbox(0.044, 0.155, 0.078, 0.012, K.steelDark, 0, 0.625, 0.010, { parent: g });
    rbox(0.036, 0.050, 0.120, 0.010, K.steelDark, 0, 0.690, 0.070, { parent: g });
    rbox(0.034, 0.075, 0.032, 0.008, K.steelDark, 0, 0.655, 0.128, { parent: g });
    rbox(0.038, 0.060, 0.105, 0.010, K.steelDk, 0.002, 0.565, 0.064, { parent: g });
    rbox(0.036, 0.045, 0.028, 0.007, K.steelDk, 0.002, 0.592, 0.120, { parent: g });
    for (let i = 0; i < 5; i++) {
      box(0.034, 0.012, 0.010, K.steelWorn, 0, 0.652, 0.036 + i * 0.018, { parent: g, cast: false });
      box(0.034, 0.012, 0.010, K.steelWorn, 0.002, 0.600, 0.032 + i * 0.018, { parent: g, cast: false });
    }
    cyl(0.032, 0.032, 0.054, K.steelDk, 0, 0.615, -0.032, { parent: g, rz: Math.PI / 2, seg: 18 });
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      box(0.056, 0.006, 0.006, K.steelWorn, 0, 0.615 + Math.sin(a) * 0.031, -0.032 + Math.cos(a) * 0.031, { parent: g, cast: false, rx: a });
    }
  } else if (key === 'golf') {
    // driver: tapered steel shaft, ribbed rubber grip, forged crown, steel face with grooves, brass sole weight
    cyl(0.0068, 0.0086, 0.640, K.steelW, 0, 0.490, 0, { parent: g, seg: 12 });
    cyl(0.0225, 0.0205, 0.280, K.grip, 0, 0.012, 0, { parent: g, seg: 18 });
    for (let i = 0; i < 6; i++) mesh(new THREE.TorusGeometry(0.0222, 0.0028, 5, 16), K.rubber, 0, -0.100 + i * 0.043, 0, { parent: g, rx: Math.PI / 2, cast: false });
    cyl(0.0255, 0.0255, 0.022, K.rubber, 0, -0.132, 0, { parent: g, seg: 18 });
    cyl(0.012, 0.010, 0.030, K.brass, 0, 0.160, 0, { parent: g, seg: 14 });
    cyl(0.013, 0.0115, 0.060, K.steelDk, 0.018, 0.790, 0, { parent: g, seg: 14, rz: -0.55 });
    sph(0.055, K.cerakote, 0.055, 0.860, 0, { parent: g, sc: [1.08, 0.68, 0.90] });
    sph(0.036, K.steelDark, 0.052, 0.878, 0, { parent: g, sc: [1.10, 0.48, 0.86], cast: false });
    rbox(0.018, 0.062, 0.082, 0.006, K.steelW, 0.104, 0.855, 0, { parent: g, rz: 0.22 });
    for (let i = 0; i < 4; i++) box(0.003, 0.005, 0.068, K.steelDk, 0.1136, 0.829 + i * 0.014, 0, { parent: g, cast: false, rz: 0.22 });
    rbox(0.066, 0.014, 0.072, 0.005, K.brass, 0.050, 0.822, 0, { parent: g, rz: 0.12, cast: false });
    for (const sz of [-1, 1]) sph(0.005, K.steelW, 0.076, 0.840, sz * 0.036, { parent: g, ws: 8, hs: 6, cast: false });
  } else if (key === 'gun') {
    // gold-framed revolver; barrel along +y, grip down along -z (so the aiming pose points it forward)
    rbox(0.052, 0.092, 0.17, 0.02, ivory, 0, -0.015, -0.082, { parent: g, rx: -0.18 });
    rbox(0.058, 0.095, 0.016, 0.006, goldDk, 0, 0.005, 0.0, { parent: g, rx: -0.18 });
    sph(0.012, gold, 0.028, -0.035, -0.085, { parent: g, ws: 12, hs: 8, cast: false });
    // frame and side plate
    rbox(0.058, 0.17, 0.076, 0.018, goldDk, 0, 0.075, 0.027, { parent: g });
    rbox(0.062, 0.06, 0.055, 0.016, gold, 0, 0.055, 0.055, { parent: g });
    // hammer, trigger guard, trigger
    rbox(0.024, 0.035, 0.04, 0.008, goldDk, 0, -0.005, 0.066, { parent: g, rx: -0.25 });
    mesh(new THREE.TorusGeometry(0.033, 0.006, 6, 18, Math.PI * 1.15), gold, 0, 0.045, -0.025, { parent: g, ry: Math.PI / 2, rz: -0.6 });
    rbox(0.012, 0.038, 0.014, 0.006, gold, 0, 0.045, -0.022, { parent: g, rz: 0.2 });
    // revolver drum with flutes
    cyl(0.043, 0.043, 0.082, gold, 0, 0.112, 0.03, { parent: g, seg: 18 });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      box(0.006, 0.06, 0.01, goldDk, Math.cos(a) * 0.038, 0.112, 0.03 + Math.sin(a) * 0.038, { parent: g, cast: false });
    }
    // barrel, top rib, under-lug, ejector rod, sights and muzzle
    cyl(0.019, 0.021, 0.34, gold, 0, 0.305, 0.034, { parent: g, seg: 16 });
    box(0.022, 0.34, 0.012, goldDk, 0, 0.305, 0.061, { parent: g, cast: false });
    box(0.024, 0.25, 0.026, goldDk, 0, 0.27, 0.014, { parent: g });
    cyl(0.006, 0.006, 0.25, steelDk, 0, 0.27, 0.012, { parent: g, seg: 8 });
    box(0.014, 0.022, 0.028, goldDk, 0, 0.462, 0.063, { parent: g, cast: false });
    box(0.038, 0.018, 0.018, goldDk, 0, 0.14, 0.067, { parent: g, cast: false });
    cyl(0.022, 0.022, 0.03, goldDk, 0, 0.475, 0.034, { parent: g, seg: 16 });
    mesh(new THREE.TorusGeometry(0.021, 0.004, 6, 16), gold, 0, 0.49, 0.034, { parent: g, rx: Math.PI / 2, cast: false });
    cyl(0.0115, 0.0115, 0.006, K.dark, 0, 0.491, 0.034, { parent: g, seg: 14, cast: false });   // dark bore
    box(0.010, 0.014, 0.008, K.sightRed, 0, 0.462, 0.069, { parent: g, cast: false });           // front sight insert
    for (const sx of [-1, 1]) {
      rbox(0.007, 0.095, 0.13, 0.01, ivory, sx * 0.027, -0.015, -0.082, { parent: g, rx: -0.18, cast: false });
      box(0.008, 0.075, 0.008, gold, sx * 0.031, 0.112, 0.03, { parent: g, cast: false });
      for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.007, 0.002, 4, 10), goldDk, sx * 0.0295, -0.062 + i * 0.022, -0.040 - i * 0.004, { parent: g, rx: 1.39, cast: false });
    }
    rbox(0.028, 0.05, 0.011, 0.005, gold, 0, -0.09, -0.15, { parent: g, cast: false });
  } else if (key === 'holy') {
    /* HOLY BLADE — golden radiant greatsword: broad double-edged blade (~1.1 m) with a glowing fuller,
       winged quillons, leather-wrapped grip and a gem-set pommel. Geometry at the origin, tip along +y. */
    const H = HOLY_BLADE.m;
    mesh(HOLY_BLADE.bladeGeo, H.blade, 0, 0, 0, { parent: g });
    for (const sx of [-1, 1]) {
      box(0.004, 0.74, 0.019, H.core, sx * 0.0202, 0.505, 0, { parent: g, cast: false });          // radiant fuller line (both flats)
    }
    for (const sz of [-1, 1]) {
      box(0.032, 0.83, 0.006, H.edge, 0, 0.515, sz * 0.0762, { parent: g, cast: false });          // honed double edge highlight
    }
    mesh(HOLY_BLADE.auraGeo, H.aura, 0, 0, 0, { parent: g, cast: false, recv: false });            // additive glow shell along the blade
    // crossguard: gilt block + bright collar the blade rises from
    rbox(0.062, 0.062, 0.090, 0.016, H.gold, 0, 0.070, 0, { parent: g });
    rbox(0.072, 0.020, 0.118, 0.008, H.goldHi, 0, 0.104, 0, { parent: g });
    for (const sx of [-1, 1]) {                                                                    // gem bezel on both guard faces
      mesh(new THREE.TorusGeometry(0.018, 0.0055, 6, 16), H.goldHi, sx * 0.032, 0.068, 0, { parent: g, ry: Math.PI / 2, cast: false });
      sph(0.015, H.gem, sx * 0.034, 0.068, 0, { parent: g, ws: 14, hs: 10, cast: false });
    }
    // swept wing quillons: three curved feathers per side, tips flaring up and out with a gem
    for (const sz of [-1, 1]) {
      rbox(0.050, 0.042, 0.112, 0.014, H.gold, 0, 0.070, sz * 0.090, { parent: g, rx: -sz * 0.18 });
      rbox(0.044, 0.038, 0.104, 0.012, H.gold, 0, 0.095, sz * 0.175, { parent: g, rx: -sz * 0.55 });
      rbox(0.038, 0.042, 0.090, 0.012, H.goldHi, 0, 0.142, sz * 0.243, { parent: g, rx: -sz * 0.95 });
      sph(0.016, H.gem, 0, 0.186, sz * 0.272, { parent: g, ws: 12, hs: 8, cast: false });
    }
    // wrapped grip: leather core, ribbed wrap rings, gold wire bands + ferrule
    cyl(0.024, 0.028, 0.20, H.grip, 0, -0.030, 0, { parent: g, seg: 16 });
    for (let i = 0; i < 6; i++) mesh(new THREE.TorusGeometry(0.0268, 0.0050, 5, 14), H.grip, 0, -0.112 + i * 0.031, 0, { parent: g, rx: Math.PI / 2, cast: false });
    for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.0288, 0.0034, 5, 14), H.goldHi, 0, -0.0965 + i * 0.062, 0, { parent: g, rx: Math.PI / 2, cast: false });
    cyl(0.030, 0.029, 0.024, H.gold, 0, 0.028, 0, { parent: g, seg: 18 });
    // big pommel: flared collar + golden orb with a glowing gem set into both faces and the tail
    cyl(0.030, 0.038, 0.030, H.gold, 0, -0.142, 0, { parent: g, seg: 20 });
    sph(0.048, H.gold, 0, -0.198, 0, { parent: g, ws: 20, hs: 14, sc: [0.82, 0.96, 0.96] });
    for (const sx of [-1, 1]) {
      mesh(new THREE.TorusGeometry(0.025, 0.0065, 6, 18), H.goldHi, sx * 0.036, -0.198, 0, { parent: g, ry: Math.PI / 2, cast: false });
      sph(0.020, H.gem, sx * 0.040, -0.198, 0, { parent: g, ws: 14, hs: 10, cast: false });
    }
    sph(0.018, H.gem, 0, -0.246, 0, { parent: g, ws: 14, hs: 10, cast: false });
  }
  return g;
}
/* Every weapon model is built ONCE per key and cached as a template; makeWeapon() hands out clones that share the
   geometry + material instances, so picking a weapon up / dropping one on the floor / a remote avatar drawing one never
   allocates new GPU resources or triggers a shader compile mid-fight. The templates (and their pickup props) are
   prewarmed during the loader (see the __prewarm task at the bottom of this part). */
const WPN_TPL = {};
function makeWeapon(key) {
  // golden revolver: once the high-detail GLB is loaded (part_22) it replaces the procedural gun everywhere
  // (first-person view model, third-person body / remote hand, world pickup); procedural template stays as fallback.
  if (key === 'gun' && typeof window.__weaponGunModel22 === 'function') {
    const gm = window.__weaponGunModel22();
    if (gm) return gm;
  }
  let tpl = WPN_TPL[key];
  if (!tpl) { tpl = buildWeaponModel(key); WPN_TPL[key] = tpl; }
  return tpl.clone(true);
}

/* ---------- first-person view model: fist + weapon hand + kick boot ---------- */
const viewG = new THREE.Group(); camera.add(viewG);
const VIEW_DEF_SKIN = (typeof DEFAULT_SKIN !== 'undefined') ? DEFAULT_SKIN : 0xc48a61;
const viewSleeveM = mat({ color: 0x30456b, roughness: 0.9, bumpMap: fabricBump, bumpScale: 0.01 });
const viewSkinM = mat({ color: new THREE.Color(VIEW_DEF_SKIN).convertSRGBToLinear(), roughness: 0.66 });
const viewSkinDk = mat({ color: new THREE.Color(VIEW_DEF_SKIN).convertSRGBToLinear().multiplyScalar(0.80), roughness: 0.70 });
const viewCuffM = mat({ color: 0x243753, roughness: 0.94, bumpMap: fabricBump, bumpScale: 0.006 });
const kickPantsM = mat({ color: 0x1d1f27, roughness: 0.92, bumpMap: fabricBump, bumpScale: 0.012 });
const kickShoeM = mat({ color: 0x111216, roughness: 0.48 });
const kickSoleM = mat({ color: 0x8b8d94, roughness: 0.85 });
const kickBandM = mat({ color: 0x303b55, roughness: 0.95 });
const kickLaceM = mat({ color: 0xc9cbd0, roughness: 0.9 });
function applyPlayerLookToView() {
  const L = (typeof PLAYER_LOOK !== 'undefined') ? PLAYER_LOOK : null; if (!L) return;
  const skin = L.skin ?? VIEW_DEF_SKIN, shirt = L.shirt ?? 0x3b6ea8, pants = L.pants ?? 0x23252e, shoes = L.shoes ?? 0x14151a;
  viewSleeveM.color.setHex(shirt);
  viewCuffM.color.setHex(new THREE.Color(shirt).multiplyScalar(0.76).getHex());
  viewSkinM.color.set(skin).convertSRGBToLinear();
  viewSkinDk.color.copy(viewSkinM.color).multiplyScalar(0.80);   // linear-space shade so the fallback hand reads naturally
  kickPantsM.color.setHex(pants);
  kickShoeM.color.setHex(shoes);
  kickBandM.color.setHex(new THREE.Color(pants).multiplyScalar(0.72).getHex());
  /* CC0 hero FP arms: shared per-colour material kit (skin / sleeves) + top-style geometry swap */
  if (typeof fpHeroArmApplyLook === 'function') { try { fpHeroArmApplyLook(); } catch (e) { if (e instanceof ReferenceError) queueMicrotask(() => { try { fpHeroArmApplyLook(); } catch (_) { } }); else throw e; } }
}
function buildViewFist() {
  const f = new THREE.Group();
  // forearm sleeve runs far back behind the camera so punches never show the cut end
  cyl(0.056, 0.044, 1.75, viewSleeveM, 0, -0.012, 0.81, { rx: Math.PI / 2, parent: f, seg: 20 });
  cyl(0.047, 0.045, 0.045, viewCuffM, 0, -0.010, -0.045, { rx: Math.PI / 2, parent: f, seg: 20, cast: false });
  mesh(new THREE.TorusGeometry(0.046, 0.011, 6, 20), viewCuffM, 0, -0.010, -0.026, { parent: f, cast: false });
  mesh(new THREE.TorusGeometry(0.044, 0.009, 6, 20), viewCuffM, 0, -0.010, -0.064, { parent: f, cast: false });
  // wrist + palm + curled fist
  rbox(0.060, 0.058, 0.050, 0.020, viewSkinM, 0, -0.006, -0.086, { parent: f });
  rbox(0.090, 0.086, 0.096, 0.030, viewSkinM, 0, -0.004, -0.128, { parent: f });
  rbox(0.030, 0.040, 0.072, 0.014, viewSkinM, 0.046, -0.016, -0.118, { parent: f, rz: 0.18 }); // thumb
  rbox(0.024, 0.024, 0.040, 0.010, viewSkinDk, 0.050, -0.026, -0.140, { parent: f, rx: 0.35, cast: false });
  for (let i = 0; i < 4; i++) {
    const fx = -0.033 + i * 0.022;
    rbox(0.021, 0.038, 0.044, 0.010, viewSkinM, fx, 0.008, -0.176, { parent: f, cast: false });
    rbox(0.022, 0.024, 0.040, 0.010, viewSkinDk, fx, -0.024, -0.170, { parent: f, rx: 0.30, cast: false });
    sph(0.0105, viewSkinM, fx, 0.032, -0.156, { parent: f, ws: 10, hs: 8, cast: false });
  }
  return f;
}
const fistR = buildViewFist(); viewG.add(fistR);
const fistL = buildViewFist(); viewG.add(fistL);
const FIST_REST = { p: new THREE.Vector3(0.225, -0.205, -0.40), r: new THREE.Euler(0.18, -0.14, -0.06) };
const FIST_REST_L = { p: new THREE.Vector3(-0.225, -0.205, -0.40), r: new THREE.Euler(0.18, 0.14, 0.06) };
const wpnHand = new THREE.Group(); viewG.add(wpnHand);
const WPN_REST = { p: new THREE.Vector3(0.27, -0.25, -0.50), r: new THREE.Euler(-0.92, 0.20, 0.16) };
const wpnArmG = new THREE.Group(); wpnHand.add(wpnArmG);
{
  cyl(0.055, 0.044, 1.75, viewSleeveM, 0, -0.015, 0.855, { rx: Math.PI / 2, parent: wpnArmG, seg: 20 });
  cyl(0.047, 0.045, 0.045, viewCuffM, 0, -0.012, -0.008, { rx: Math.PI / 2, parent: wpnHand, seg: 20, cast: false });
  mesh(new THREE.TorusGeometry(0.046, 0.011, 6, 20), viewCuffM, 0, -0.012, 0.010, { parent: wpnHand, cast: false });
  mesh(new THREE.TorusGeometry(0.044, 0.009, 6, 20), viewCuffM, 0, -0.012, -0.028, { parent: wpnHand, cast: false });
  rbox(0.060, 0.058, 0.048, 0.020, viewSkinM, 0, -0.010, -0.050, { parent: wpnHand });
  rbox(0.088, 0.084, 0.094, 0.030, viewSkinM, 0, -0.008, -0.090, { parent: wpnHand });
  // fingers wrapped around the grip, thumb over the top
  for (let i = 0; i < 4; i++) {
    const fx = -0.030 + i * 0.020;
    rbox(0.019, 0.058, 0.030, 0.009, viewSkinM, fx, 0.012, -0.132, { parent: wpnHand, cast: false });
    sph(0.010, viewSkinDk, fx, 0.038, -0.130, { parent: wpnHand, ws: 10, hs: 8, cast: false });
  }
  rbox(0.028, 0.050, 0.036, 0.011, viewSkinM, 0.046, -0.002, -0.104, { parent: wpnHand, rz: 0.28, cast: false });
  rbox(0.024, 0.026, 0.036, 0.010, viewSkinDk, 0.036, 0.016, -0.132, { parent: wpnHand, rz: 0.40, rx: 0.20, cast: false });
}
const VIEW_SCALE = { bat: 0.9, crowbar: 0.9, dumbbell: 0.66, knife: 1.0, pan: 0.7, katana: 0.82, sledge: 0.66, wrench: 0.84, golf: 0.8, holy: 0.95, gun: 0.70 };
const kickLeg = new THREE.Group(); camera.add(kickLeg); kickLeg.visible = false;
{
  rbox(0.125, 0.50, 0.15, 0.045, kickPantsM, 0, -0.25, 0, { parent: kickLeg });
  rbox(0.115, 0.06, 0.135, 0.02, kickBandM, 0, -0.52, 0, { parent: kickLeg });
  rbox(0.15, 0.03, 0.31, 0.02, kickSoleM, 0, -0.575, -0.07, { parent: kickLeg });
  rbox(0.145, 0.098, 0.29, 0.045, kickShoeM, 0, -0.53, -0.07, { parent: kickLeg });
  rbox(0.138, 0.06, 0.11, 0.035, kickShoeM, 0, -0.545, -0.19, { parent: kickLeg });
  for (let i = 0; i < 3; i++) box(0.07, 0.006, 0.009, kickLaceM, 0, -0.477, -0.15 + i * 0.035, { parent: kickLeg, cast: false });
}
applyPlayerLookToView();
// the camera-space view model never needs to enter the shadow pass
viewG.traverse(o => { if (o.isMesh) o.castShadow = false; });
kickLeg.traverse(o => { if (o.isMesh) o.castShadow = false; });

/* ======================================================================================
   CC0 PSX FIRST-PERSON ARMS
   Replaces the old procedural / hero-cover FP hands (which produced lumpy pad "tumours")
   with a real low-poly rigged free asset: PSX First Person Arms by Drillimpact (CC0).
   `vendor/fp_hands_psx.glb` (embedded as window.__FP_HANDS_GLB_B64 by build.py) contains
   three baked poses taken from the asset's own rig animations:
     - FistR / FistL : closed-fist jab poses
     - GripR         : knife-idle wrap-around grip pose (weapon hand)
   plus matching sleeve tubes. Each mesh is only ~500 tris (total ~1.6k tris for the arms)
   so it sits naturally beside the game's low-poly characters/weapons.
   Meshes are attached under the existing view-model pivots (fistR / fistL / wpnHand) so
   all 30 view-model animation channels and weapon mount transforms keep working.
   ====================================================================================== */
const FP_OLD_VIEW_MESHES = [];
for (const g of [fistL, fistR, wpnHand, wpnArmG]) g.traverse(o => { if (o.isMesh) FP_OLD_VIEW_MESHES.push(o); });
const FP_HERO = { built: false, top: '', bare: true, list: [], meshes: [], coverMeshes: [], gltf: null, loading: null, skinMat: null, sleeveMat: null };
/* tune table: target = wrapper position in the parent pivot's local space, rot = extra euler (rad), scale = uniform arm scale */
const FP_ARM_TUNE = {
  fistR: { target: [0.0, -0.004, -0.128], rot: [0, 0, 0], scale: 1.45 },
  fistL: { target: [0.0, -0.004, -0.128], rot: [0, 0, 0], scale: 1.45 },
  wpn:   { target: [0.029, 0.0, 0.0261], rot: [0, 0, -Math.PI / 2], scale: 1.45 }
};
function fpHandsB64ToBuffer(b64) {
  const bin = atob(b64), n = bin.length, buf = new Uint8Array(n);
  for (let i = 0; i < n; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}
function fpHandsLoad() {
  if (FP_HERO.gltf) return Promise.resolve(FP_HERO.gltf);
  if (FP_HERO.loading) return FP_HERO.loading;
  FP_HERO.loading = new Promise((resolve, reject) => {
    const parseBuf = (buf) => {
      const loader = new THREE.GLTFLoader();
      loader.parse(buf, '', (gltf) => { FP_HERO.gltf = gltf; resolve(gltf); }, (err) => reject(err || new Error('fp hands GLB parse failed')));
    };
    const b64 = (typeof window !== 'undefined' && window.__FP_HANDS_GLB_B64) || '';
    const extUrl = (typeof window !== 'undefined' && window.__GLB_ASSETS && window.__GLB_ASSETS.fpHands) || '';
    if (!b64 && !extUrl) { reject(new Error('fp hands GLB missing')); return; }
    if (extUrl && typeof fetch === 'function') {
      fetch(extUrl).then(r => { if (!r.ok) throw new Error('fp hands GLB fetch ' + r.status); return r.arrayBuffer(); }).then(parseBuf)
        .catch(e => { if (b64) { try { parseBuf(fpHandsB64ToBuffer(b64)); } catch (e2) { reject(e2); } } else reject(e); });
      return;
    }
    try { parseBuf(fpHandsB64ToBuffer(b64)); } catch (e) { reject(e); }
  });
  return FP_HERO.loading;
}
function fpHeroApplyInstancePose(inst) {
  const t = inst.tune; if (!t) return;
  inst.wrap.position.set(t.target[0], t.target[1], t.target[2]);
  inst.wrap.rotation.set(t.rot[0], t.rot[1], t.rot[2]);
  inst.wrap.scale.setScalar(t.scale == null ? 1 : t.scale);
}
function fpHeroArmApplyLook() {
  if (!FP_HERO.built) return;
  const L = (typeof PLAYER_LOOK !== 'undefined' && PLAYER_LOOK) ? PLAYER_LOOK : {};
  const skinHex = (L.skin != null) ? L.skin : VIEW_DEF_SKIN;
  if (FP_HERO.skinMat) FP_HERO.skinMat.color.copy(new THREE.Color(skinHex).convertSRGBToLinear()).multiplyScalar(1.38);
  if (FP_HERO.sleeveMat) FP_HERO.sleeveMat.color.setHex((L.shirt != null) ? L.shirt : 0x3b6ea8);
  const topName = (typeof HERO_TOP_NODE !== 'undefined' && HERO_TOP_NODE[L.top]) || 'top_tshirt';
  const bare = !(L && L.top === 'hoodie');   // hoodie is the only long-sleeve top on the hero model; tee/jacket are bare-arm
  FP_HERO.top = topName; FP_HERO.bare = bare;
  for (let i = 0; i < FP_HERO.list.length; i++) {
    const sl = FP_HERO.list[i].sleeves;
    for (let j = 0; j < sl.length; j++) sl[j].visible = !bare;
  }
}
function fpHandsBuildNow() {
  const gltf = FP_HERO.gltf; if (!gltf || !gltf.scene) return false;
  if (FP_HERO.built) { fpHeroArmApplyLook(); return true; }
  const probe = gltf.scene.getObjectByName('FistR');
  const map = (probe && probe.material && probe.material.map) ? probe.material.map : null;
  if (map) { try { map.encoding = THREE.sRGBEncoding; map.needsUpdate = true; } catch (e) { } }
  FP_HERO.skinMat = new THREE.MeshStandardMaterial({
    map: map, color: new THREE.Color(VIEW_DEF_SKIN).convertSRGBToLinear().multiplyScalar(1.38),
    roughness: 0.62, metalness: 0, envMapIntensity: 0.32
  });
  const fb = (typeof fabricBump !== 'undefined') ? fabricBump : null;
  FP_HERO.sleeveMat = new THREE.MeshStandardMaterial(Object.assign({ color: 0x3b6ea8, roughness: 0.86, metalness: 0 }, fb ? { bumpMap: fb, bumpScale: 0.0021 } : {}));
  const makeArm = (parent, key, side, skinNames, sleeveNames) => {
    const wrap = new THREE.Group(); wrap.name = 'fpPsxArm_' + key;
    const inst = { key, side, wrap, meshes: [], coverMeshes: [], sleeves: [], tune: FP_ARM_TUNE[key], pivot: new THREE.Vector3(), chain: {} };
    const addSrc = (name, mat, isSleeve) => {
      const src = gltf.scene.getObjectByName(name); if (!src || !src.geometry) return;
      const m = new THREE.Mesh(src.geometry, mat);
      m.name = name; m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false;
      m.userData.fpSlot = isSleeve ? 'outfit_primary' : 'skin';
      wrap.add(m); inst.meshes.push(m); inst.coverMeshes.push(m); if (isSleeve) inst.sleeves.push(m);
    };
    for (const n of skinNames) addSrc(n, FP_HERO.skinMat, false);
    for (const n of sleeveNames) addSrc(n, FP_HERO.sleeveMat, true);
    if (!inst.meshes.length) return null;
    fpHeroApplyInstancePose(inst); parent.add(wrap); FP_HERO.list.push(inst);
    for (const m of inst.meshes) { FP_HERO.meshes.push(m); FP_HERO.coverMeshes.push(m); }
    return inst;
  };
  makeArm(fistR, 'fistR', 'R', ['FistR'], ['SleeveFistR']);
  makeArm(fistL, 'fistL', 'L', ['FistL'], ['SleeveFistL']);
  makeArm(wpnHand, 'wpn', 'R', ['GripR'], ['SleeveGripR']);
  FP_HERO.built = FP_HERO.list.length > 0;
  if (FP_HERO.built) {
    for (const o of FP_OLD_VIEW_MESHES) o.visible = false;   // old procedural hand/forearm meshes off (fallback stays if asset missing)
    fpHeroArmApplyLook();
  }
  return FP_HERO.built;
}
function fpHeroBuildArms(force) {
  if (FP_HERO.built) {
    if (force) for (const inst of FP_HERO.list) fpHeroApplyInstancePose(inst);
    fpHeroArmApplyLook();
    return true;
  }
  if (!FP_HERO.gltf) {
    fpHandsLoad().then(() => { try { fpHandsBuildNow(); } catch (e) { console.warn('[fp hands] build', e); } }).catch((e) => { console.warn('[fp hands] load', e); });
    return false;
  }
  return fpHandsBuildNow();
}
window.__fpv = {
  state: () => ({ built: FP_HERO.built, top: FP_HERO.top, bare: FP_HERO.bare, meshes: FP_HERO.meshes.length, coverMeshes: FP_HERO.coverMeshes.length, tris: FP_HERO.meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count / 3 : 0), 0), tune: FP_ARM_TUNE, list: FP_HERO.list.map(i => ({ key: i.key, side: i.side, bare: i.bare, pos: i.wrap.position.toArray().map(v => +v.toFixed(3)), pivot: i.pivot.toArray().map(v => +v.toFixed(3)) })) }),
  tune(key, patch) { if (!FP_ARM_TUNE[key]) return null; Object.assign(FP_ARM_TUNE[key], patch); for (const inst of FP_HERO.list) if (inst.key === key) fpHeroApplyInstancePose(inst); return FP_ARM_TUNE[key]; },
  bone: () => false,
  bbox: () => FP_HERO.list.map(i => { const b = new THREE.Box3(); let n = 0; for (const m of i.meshes) { const pos = m.geometry.attributes.position, idx = m.geometry.index; if (!idx) continue; for (let t = 0; t < idx.count; t++) { const v = idx.getX(t); b.expandByPoint(new THREE.Vector3(pos.getX(v), pos.getY(v), pos.getZ(v)).applyMatrix4(m.matrixWorld)); n++; } } const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()); return { key: i.key, verts: n, size: s.toArray().map(v => +v.toFixed(3)), center: c.toArray().map(v => +v.toFixed(3)) }; }),
  rebuild: (f) => fpHeroBuildArms(f !== false),
  bones: () => FP_HERO.list.map(i => ({ key: i.key, side: i.side, b: {} }))
};
/* prewarm: parse the FP hands GLB and build the view-model arms during the loader so their materials compile
   before the first gameplay frame (and before the warm-up viewmodel render). */
(function registerFpHeroArmPrewarm() {
  if (typeof window === 'undefined') return;
  (window.__prewarm = window.__prewarm || []).push({
    run: async function () {
      try { await fpHandsLoad(); } catch (e) { console.warn('[fp hands] load', e); return; }
      try { fpHandsBuildNow(); } catch (e) { console.warn('[fp hands] build', e); }
    },
    show: function () {
      if (!FP_HERO.built) return;
      fistR.visible = true; fistL.visible = true; wpnHand.visible = true;
    },
    hide: function () { fistR.visible = false; fistL.visible = false; wpnHand.visible = false; }
  });
})();

/* ======================================================================
   FIRST-PERSON VIEW-MODEL ANIMATION SYSTEM
   30 additive channels (position + rotation) over the camera-attached rig:
     viewG      vx vy vz  vrx vry vrz    (whole view group sway / tuck / drop)
     fistL      lx ly lz  lrx lry lrz    (left guard hand / jab)
     fistR      rx ry rz  rrx rry rrz    (right fist / cross / heavy punch)
     wpnHand    wx wy wz  wrx wry wrz    (weapon hand; gun aim pose is its base)
     kickLeg    kx ky kz  krx kry krz    (kick boot)
   Rest transforms are captured ONCE at init and every clip value is an
   additive offset on top of them, so existing weapon/fist visuals keep working.
   Attack clips are compiled per weapon+action from the real hitT/dur ratio:
   neutral(0) -> telegraph wind-up @ 42% of hitT -> deeper coil @ 80% of hitT ->
   snap strike @ hitT -> follow-through @ hitT + 20% of the rest -> recover @ dur.
   All scratch buffers are preallocated (no per-frame allocations).
   ====================================================================== */
const VM_N = 30;
const VM_CH = {
  vx: 0, vy: 1, vz: 2, vrx: 3, vry: 4, vrz: 5,
  lx: 6, ly: 7, lz: 8, lrx: 9, lry: 10, lrz: 11,
  rx: 12, ry: 13, rz: 14, rrx: 15, rry: 16, rrz: 17,
  wx: 18, wy: 19, wz: 20, wrx: 21, wry: 22, wrz: 23,
  kx: 24, ky: 25, kz: 26, krx: 27, kry: 28, krz: 29
};
const VM_EASE = {
  lin: t => t,
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  snap: t => 1 - Math.pow(1 - t, 4),
  back: t => { const c = 1.70158, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }
};
/* timing constants */
const VM_TELE_FRAC = 0.42;        // telegraph key lands at 42% of hitT
const VM_DEEP_FRAC = 0.80;        // coil tension key at 80% of hitT
const VM_FOLLOW_FRAC = 0.20;      // follow-through at hitT + 20% of remaining time
const VM_FOLLOW_SCALE = 0.86;     // follow-through pose relative to strike
const VM_HITSTOP_MELEE = 0.028;   // local attack-timeline freeze on a landed melee hit (s)
const VM_HITSTOP_HEAVY = 0.034;   // heavier freeze for heavy hits (s)
const VM_HITSTOP_GUN = 0.024;     // tiny recoil freeze on firing (s)
const VM_IMPACT_DUR = 0.14;       // hit-land view-model recoil kick clip (s)
const VM_FLINCH_DUR = 0.32;       // taking an unblocked hit (s; heavy +0.06)
const VM_GUARDHIT_DUR = 0.28;     // blocked hit push-back (s; heavy +0.06)
const VM_EQUIP_DUR = 0.30;        // weapon equip settle (s)
const VM_HOLSTER_DUR = 0.20;      // weapon lower (s)
const VM_READY_DUR = 0.44;        // round reset / ready settle (s)
const VM_ROLL_T = 0.42;           // matches MOVE.rollT duration

/* stamp rest transforms onto the rig, then snapshot them */
const KICK_REST = { p: new THREE.Vector3(0.17, -0.58, -0.23), r: new THREE.Euler(-0.28, -0.10, 0.14) };
fistR.position.copy(FIST_REST.p); fistR.rotation.copy(FIST_REST.r);
fistL.position.copy(FIST_REST_L.p); fistL.rotation.copy(FIST_REST_L.r);
wpnHand.position.copy(WPN_REST.p); wpnHand.rotation.copy(WPN_REST.r);
kickLeg.position.copy(KICK_REST.p); kickLeg.rotation.copy(KICK_REST.r);
const VM_REST = {
  lP: fistL.position.clone(), lR: fistL.rotation.clone(),
  rP: fistR.position.clone(), rR: fistR.rotation.clone(),
  wP: wpnHand.position.clone(), wR: wpnHand.rotation.clone(),
  kP: kickLeg.position.clone(), kR: kickLeg.rotation.clone()
};
/* revolver hold: the parent wpnHand stays in a natural forward-arm pose (rx -0.45) so the sculpted hand's grip
   tunnel stays vertical and the forearm runs back/down-right out of view; the gun's own VIEW_GRIP rotation
   (-1.097, 0.039, -0.033) is composed with it so the model's +Y barrel points straight forward (-Z) and its +Z
   top/grip axis points up (+Y) aligned with the hand tunnel. Grip centre is at the model origin (part_22 pivots
   the GLB on its ebony grip), so the barrel points forward with cylinder/trigger readable and never rolls
   upside-down. */
const VM_GUN_AIM = { p: new THREE.Vector3(0.200, -0.150, -0.46), r: new THREE.Euler(-0.45, 0.08, -0.04) };

function vmScalePose(p, m) { const o = {}; for (const k in p) o[k] = p[k] * m; return o; }
function vmCompile(def) {
  const keys = def.keys, n = keys.length, out = new Array(n);
  for (let i = 0; i < n; i++) {
    const kd = keys[i], vals = new Float32Array(VM_N);
    if (kd.v) for (const nm in kd.v) { const idx = VM_CH[nm]; if (idx !== undefined) vals[idx] = kd.v[nm]; }
    out[i] = { at: kd.at, e: VM_EASE[kd.e] || VM_EASE.inOut, vals };
  }
  return { name: def.name || '', keys: out };
}
function vmAttackClip(name, hitFrac, tele, deep, strike) {
  const h = Math.max(0.06, Math.min(0.78, hitFrac));
  return vmCompile({
    name, keys: [
      { at: 0, e: 'lin', v: {} },
      { at: h * VM_TELE_FRAC, e: 'inOut', v: tele },
      { at: h * VM_DEEP_FRAC, e: 'in', v: deep },
      { at: h, e: 'snap', v: strike },
      { at: h + (1 - h) * VM_FOLLOW_FRAC, e: 'out', v: vmScalePose(strike, VM_FOLLOW_SCALE) },
      { at: 1, e: 'inOut', v: {} }
    ]
  });
}
const VM_CLIPS = {};
{
  const hP = attackSpec('', 'light').hitT / attackSpec('', 'light').dur;
  const hPh = attackSpec('', 'heavy').hitT / attackSpec('', 'heavy').dur;
  const hK = attackSpec('', 'kick').hitT / attackSpec('', 'kick').dur;
  const hG = attackSpec('gun', 'light').hitT / attackSpec('gun', 'light').dur;
  /* --- unarmed: light = alternating left jab / right cross, heavy = overhand right --- */
  VM_CLIPS.punchL = vmAttackClip('punchL', hP,
    { lx: -0.075, ly: -0.03, lz: 0.10, lrx: -0.22, lry: 0.16, lrz: -0.10, ry: 0.06, rz: -0.06, rrx: 0.22, rry: 0.12, vry: -0.045, vx: -0.008, vy: -0.010, vrz: 0.03 },
    { lx: -0.09, ly: -0.035, lz: 0.115, lrx: -0.28, lry: 0.18, lrz: -0.12, ry: 0.065, rz: -0.065, rrx: 0.24, rry: 0.13, vry: -0.055, vx: -0.010, vy: -0.012, vrz: 0.038 },
    { lx: 0.17, ly: 0.10, lz: -0.19, lrx: 0.50, lry: -0.26, lrz: 0.34, ry: 0.02, rrx: 0.12, vx: -0.014, vz: -0.016, vry: 0.05, vy: -0.014, vrz: -0.045 });
  VM_CLIPS.punchR = vmAttackClip('punchR', hP,
    { rx: 0.085, ry: -0.035, rz: 0.11, rrx: -0.24, rry: -0.16, rrz: 0.10, lx: 0.05, ly: 0.035, lz: -0.06, lrx: 0.16, lry: -0.12, vry: 0.05, vx: 0.010, vy: -0.010, vrz: -0.032 },
    { rx: 0.10, ry: -0.04, rz: 0.13, rrx: -0.30, rry: -0.19, rrz: 0.12, lx: 0.058, ly: 0.04, lz: -0.07, lrx: 0.19, lry: -0.14, vry: 0.062, vx: 0.013, vy: -0.013, vrz: -0.04 },
    { rx: -0.13, ry: 0.09, rz: -0.14, rrx: 0.40, rry: 0.20, rrz: -0.24, lx: -0.03, ly: 0.02, lrx: 0.10, vx: 0.012, vz: -0.012, vry: -0.05, vy: -0.014, vrz: 0.04 });
  VM_CLIPS.punchHeavy = vmAttackClip('punchHeavy', hPh,
    { rx: 0.07, ry: 0.02, rz: 0.09, rrx: -0.30, rry: -0.14, rrz: 0.12, lx: 0.02, ly: 0.10, lz: -0.08, lrx: 0.36, lry: -0.18, lrz: 0.16, vx: 0.012, vz: 0.014, vry: 0.07, vy: 0.012, vrx: -0.010, vrz: -0.02 },
    { rx: 0.09, ry: 0.025, rz: 0.10, rrx: -0.34, rry: -0.16, rrz: 0.14, lx: 0.025, ly: 0.115, lz: -0.085, lrx: 0.40, lry: -0.20, lrz: 0.18, vx: 0.013, vz: 0.018, vry: 0.09, vy: 0.016, vrx: -0.014, vrz: -0.028 },
    { rx: -0.13, ry: 0.09, rz: -0.14, rrx: 0.36, rry: 0.18, rrz: -0.22, lx: -0.03, ly: 0.05, lz: -0.05, lrx: 0.24, lry: -0.14, lrz: 0.12, vx: -0.010, vz: -0.018, vry: -0.08, vy: -0.024, vrx: 0.020, vrz: 0.035 });
  /* --- melee weapons: per-weapon light swing / heavy swing (compiled from each hitT) ---
     deltas are authored for the wpnHand rest (-0.95, 0.30, 0.20) = weapon tip forward-up ~39 deg:
     wind-up raises the tip up-right, the strike sweeps it across to forward-left / forward-down (never behind). */
  // rotation deltas stay modest: the forearm is attached to the weapon hand, so big wrist rolls swing the arm across the view
  const SWING_L_TELE = { wx: 0.07, wy: 0.10, wz: 0.09, wrx: -0.16, wry: -0.38, wrz: -0.42, vx: 0.016, vz: 0.015, vry: -0.05, vy: 0.01, vrz: 0.035 };
  const SWING_L_DEEP = { wx: 0.085, wy: 0.12, wz: 0.11, wrx: -0.12, wry: -0.36, wrz: -0.48, vx: 0.018, vz: 0.022, vry: -0.06, vy: 0.014, vrz: 0.04 };
  const SWING_L_STRIKE = { wx: -0.16, wy: -0.04, wz: -0.20, wrx: -0.42, wry: 0.10, wrz: 0.14, vx: -0.020, vz: -0.032, vry: 0.055, vy: -0.018, vrx: 0.02, vrz: -0.06 };
  const SWING_H_TELE = { wx: 0.10, wy: 0.14, wz: 0.12, wrx: -0.10, wry: -0.30, wrz: -0.40, vx: 0.030, vz: 0.038, vry: -0.10, vy: 0.022, vrx: -0.02, vrz: 0.06 };
  const SWING_H_DEEP = { wx: 0.115, wy: 0.16, wz: 0.13, wrx: -0.10, wry: -0.38, wrz: -0.46, vx: 0.034, vz: 0.045, vry: -0.12, vy: 0.028, vrx: -0.03, vrz: 0.065 };
  const SWING_H_STRIKE = { wx: -0.20, wy: -0.08, wz: -0.24, wrx: -0.55, wry: 0.08, wrz: 0.10, vx: -0.036, vz: -0.055, vry: 0.11, vy: -0.034, vrx: 0.05, vrz: -0.10 };
  for (const wk in WEAPONS) {
    if (wk === 'gun') continue;
    const sl = attackSpec(wk, 'light'), sh = attackSpec(wk, 'heavy');
    VM_CLIPS['swingL_' + wk] = vmAttackClip('swingL_' + wk, sl.hitT / sl.dur, SWING_L_TELE, SWING_L_DEEP, SWING_L_STRIKE);
    VM_CLIPS['swingH_' + wk] = vmAttackClip('swingH_' + wk, sh.hitT / sh.dur, SWING_H_TELE, SWING_H_DEEP, SWING_H_STRIKE);
  }
  /* --- kick: chamber knee back, snap boot forward, recover --- */
  VM_CLIPS.kick = vmAttackClip('kick', hK,
    { kx: -0.02, ky: 0.10, kz: 0.10, krx: -0.32, krz: 0.08, vx: 0.010, vz: 0.022, vy: 0.014, vrx: -0.03, wx: -0.03, wz: 0.03, wrx: 0.12, rx: 0.03, rz: 0.03, rrx: 0.14, ly: 0.04, lrx: 0.10 },
    { kx: -0.02, ky: 0.13, kz: 0.115, krx: -0.42, krz: 0.08, vx: 0.012, vz: 0.030, vy: 0.020, vrx: -0.04, wx: -0.035, wz: 0.035, wrx: 0.15, rx: 0.035, rz: 0.035, rrx: 0.16, ly: 0.05, lrx: 0.12 },
    { kx: 0.02, ky: 0.29, kz: -0.27, krx: 1.42, krz: -0.10, vx: -0.010, vz: -0.048, vy: -0.034, vrx: 0.06, vry: 0.03, wx: -0.06, wz: 0.06, wrx: 0.16, lx: 0.03, ly: 0.04, lrx: 0.10, rx: -0.02, ry: 0.03, rrx: 0.10 });
  /* --- revolver: aim squeeze, muzzle-flip recoil, settle --- */
  VM_CLIPS.shoot = vmAttackClip('shoot', hG,
    { wz: -0.008, wy: 0.004, wrx: -0.012, vz: -0.004 },
    { wz: -0.010, wy: 0.005, wrx: -0.016, vz: -0.006, vrx: 0.004 },
    { wy: 0.032, wz: 0.085, wrx: 0.17, wry: -0.03, wrz: 0.10, vx: 0.006, vz: 0.022, vy: 0.009, vrx: 0.032 });
  /* --- one-shot clips --- */
  VM_CLIPS.equip = vmCompile({ name: 'equip', keys: [
    { at: 0, e: 'lin', v: { wy: -0.26, wz: 0.12, wrx: 0.55, wry: 0.22, wrz: -0.42, vy: -0.02 } },
    { at: 0.52, e: 'back', v: { wy: 0.045, wz: -0.025, wrx: -0.09, wry: -0.05, wrz: 0.06, vz: -0.012 } },
    { at: 0.76, e: 'inOut', v: { wy: -0.008, wz: 0.004, wrx: 0.02, wrz: -0.015 } },
    { at: 1, e: 'inOut', v: {} }
  ] });
  VM_CLIPS.holster = vmCompile({ name: 'holster', keys: [
    { at: 0, e: 'lin', v: {} },
    { at: 0.35, e: 'in', v: { wy: 0.03, wz: 0.02, wrx: -0.05 } },
    { at: 1, e: 'in', v: { wy: -0.26, wz: 0.10, wrx: 0.50, wry: 0.18, wrz: -0.30, vy: -0.02 } }
  ] });
  VM_CLIPS.ready = vmCompile({ name: 'ready', keys: [
    { at: 0, e: 'lin', v: { vy: -0.16, vz: 0.02, vrx: -0.07, lx: 0.02, ly: -0.20, lz: 0.12, lrx: -0.32, lry: 0.10, lrz: -0.10, rx: -0.02, ry: -0.20, rz: 0.12, rrx: -0.32, rry: -0.10, rrz: 0.10, wy: -0.22, wz: 0.12, wrx: 0.45, wry: 0.10, wrz: -0.15 } },
    { at: 0.50, e: 'back', v: { vy: 0.018, vrx: 0.02, ly: 0.028, ry: 0.028, wy: 0.032, wrx: -0.06, lx: -0.008, rx: 0.008 } },
    { at: 0.78, e: 'inOut', v: { vy: -0.004, ly: -0.005, ry: -0.005, wy: -0.006 } },
    { at: 1, e: 'inOut', v: {} }
  ] });
  VM_CLIPS.flinch = vmCompile({ name: 'flinch', keys: [
    { at: 0, e: 'lin', v: {} },
    { at: 0.16, e: 'snap', v: { vx: -0.028, vy: -0.022, vz: 0.06, vrx: -0.09, vrz: 0.11, lx: -0.05, ly: 0.045, lrx: -0.28, lrz: 0.12, rx: 0.05, ry: 0.045, rz: 0.02, rrx: -0.28, rrz: -0.12, wy: 0.045, wz: 0.05, wrx: -0.16, wrz: 0.12 } },
    { at: 0.42, e: 'out', v: { vx: -0.013, vy: -0.010, vz: 0.027, vrx: -0.04, vrz: 0.05, lx: -0.022, ly: 0.02, lrx: -0.13, lrz: 0.054, rx: 0.022, ry: 0.02, rz: 0.009, rrx: -0.13, rrz: -0.054, wy: 0.02, wz: 0.022, wrx: -0.07, wrz: 0.054 } },
    { at: 1, e: 'inOut', v: {} }
  ] });
  VM_CLIPS.guardhit = vmCompile({ name: 'guardhit', keys: [
    { at: 0, e: 'lin', v: {} },
    { at: 0.18, e: 'snap', v: { vz: 0.05, vy: -0.02, vrx: -0.055, vrz: 0.03, lz: 0.09, ly: -0.02, lrx: 0.12, lrz: -0.06, rz: 0.09, ry: -0.02, rrx: 0.12, rrz: 0.06, wy: -0.02, wz: 0.10, wrx: 0.14, wrz: 0.18 } },
    { at: 0.5, e: 'out', v: { vz: 0.025, vy: -0.01, vrx: -0.028, vrz: 0.015, lz: 0.045, ly: -0.01, lrx: 0.06, lrz: -0.03, rz: 0.045, ry: -0.01, rrx: 0.06, rrz: 0.03, wy: -0.01, wz: 0.05, wrx: 0.07, wrz: 0.09 } },
    { at: 1, e: 'inOut', v: {} }
  ] });
  VM_CLIPS.impact = vmCompile({ name: 'impact', keys: [
    { at: 0, e: 'lin', v: {} },
    { at: 0.16, e: 'snap', v: { vx: 0.012, vy: -0.014, vz: 0.032, vrx: -0.06, vrz: 0.055, wx: -0.02, wy: 0.035, wz: -0.03, wrx: -0.20, wry: 0.12, wrz: 0.10, lx: 0.02, rx: -0.02, ly: 0.03, ry: 0.03, lrx: 0.10, rrx: 0.10 } },
    { at: 0.45, e: 'out', v: { vx: 0.005, vy: -0.006, vz: 0.013, vrx: -0.024, vrz: 0.022, wx: -0.008, wy: 0.014, wz: -0.012, wrx: -0.08, wry: 0.048, wrz: 0.04, lx: 0.008, rx: -0.008, ly: 0.012, ry: 0.012, lrx: 0.04, rrx: 0.04 } },
    { at: 1, e: 'inOut', v: {} }
  ] });
  /* --- dodge roll: tight combat tuck (fast in, held through the roll, clean snap back to rest) --- */
  const VM_ROLL_TUCK = {
    vy: -0.34, vz: 0.055, vrx: -0.40, vry: 0.0, vrz: 0.24,
    lx: -0.06, ly: -0.20, lz: 0.02, lrx: 0.34, lry: 0.12, lrz: 0.22,
    rx: 0.06, ry: -0.18, rz: 0.02, rrx: 0.34, rry: -0.12, rrz: -0.22,
    wx: 0.02, wy: -0.25, wz: 0.015, wrx: 0.46, wry: 0.06, wrz: -0.24,
    kx: 0.01, ky: 0.09, kz: 0.10, krx: -0.44
  };
  VM_CLIPS.roll = vmCompile({ name: 'roll', keys: [
    { at: 0, e: 'lin', v: {} },
    { at: 0.13, e: 'out', v: { vy: -0.12, vz: 0.018, vrx: -0.15, vrz: 0.09, lx: -0.02, ly: -0.07, lz: 0.008, lrx: 0.12, lry: 0.04, lrz: 0.08, rx: 0.02, ry: -0.06, rz: 0.008, rrx: 0.12, rry: -0.04, rrz: -0.08, wx: 0.01, wy: -0.09, wz: 0.006, wrx: 0.16, wry: 0.02, wrz: -0.08, kx: 0.01, ky: 0.03, kz: 0.04, krx: -0.16 } },
    { at: 0.42, e: 'inOut', v: VM_ROLL_TUCK },
    { at: 0.72, e: 'out', v: { vy: -0.14, vz: 0.022, vrx: -0.16, vrz: 0.10, lx: -0.025, ly: -0.085, lz: 0.01, lrx: 0.14, lry: 0.05, lrz: 0.09, rx: 0.025, ry: -0.075, rz: 0.01, rrx: 0.14, rry: -0.05, rrz: -0.09, wx: 0.01, wy: -0.10, wz: 0.008, wrx: 0.19, wry: 0.025, wrz: -0.10, kx: 0.01, ky: 0.04, kz: 0.04, krx: -0.18 } },
    { at: 0.88, e: 'out', v: { vy: -0.03, vz: 0.005, vrx: -0.035, vrz: 0.02, ly: -0.015, lrx: 0.03, lrz: 0.02, ry: -0.012, rrx: 0.03, rrz: -0.02, wy: -0.02, wz: 0.002, wrx: 0.035, wrz: -0.02, ky: 0.008, krx: -0.035 } },
    { at: 1, e: 'inOut', v: {} }
  ] });
  /* --- death / knockdown drop (evaluated over the down ramp 0..1) --- */
  VM_CLIPS.death = vmCompile({ name: 'death', keys: [
    { at: 0, e: 'lin', v: {} },
    { at: 0.25, e: 'in', v: { vy: -0.10, vz: 0.03, vrx: -0.15, vrz: 0.18, ly: -0.08, lz: 0.05, lrx: -0.20, ry: -0.08, rz: 0.05, rrx: -0.20, wy: -0.10, wz: 0.06, wrx: 0.25 } },
    { at: 0.60, e: 'out', v: { vx: 0.09, vy: -0.52, vz: 0.10, vrx: -0.55, vrz: 0.85, lx: 0.05, ly: -0.22, lz: 0.12, lrx: -0.60, rx: -0.05, ry: -0.22, rz: 0.12, rrx: -0.60, wy: -0.30, wz: 0.12, wrx: 0.75, wrz: -0.40 } },
    { at: 1, e: 'inOut', v: { vx: 0.12, vy: -0.95, vz: 0.14, vrx: -0.90, vrz: 1.25, lx: 0.06, ly: -0.30, lz: 0.15, lrx: -0.80, rx: -0.06, ry: -0.30, rz: 0.15, rrx: -0.80, wy: -0.36, wz: 0.15, wrx: 0.90, wrz: -0.50 } }
  ] });
}
/* guard overlay (matches the old block targets as additive offsets) */
const VM_BLOCK = new Float32Array(VM_N);
VM_BLOCK[1] = -0.015; VM_BLOCK[3] = 0.02;
VM_BLOCK[6] = 0.165; VM_BLOCK[7] = 0.12; VM_BLOCK[8] = 0.08; VM_BLOCK[9] = 0.50; VM_BLOCK[10] = -0.15; VM_BLOCK[11] = 0.35;
VM_BLOCK[12] = -0.165; VM_BLOCK[13] = 0.12; VM_BLOCK[14] = 0.08; VM_BLOCK[15] = 0.50; VM_BLOCK[16] = 0.15; VM_BLOCK[17] = -0.35;
VM_BLOCK[18] = -0.18; VM_BLOCK[19] = 0.10; VM_BLOCK[20] = 0.13; VM_BLOCK[21] = 0.55; VM_BLOCK[22] = -0.15; VM_BLOCK[23] = 0.75;
const VM_BLOCK_GUN = new Float32Array(VM_N);
VM_BLOCK_GUN[18] = -0.085; VM_BLOCK_GUN[19] = 0.005; VM_BLOCK_GUN[20] = 0.04; VM_BLOCK_GUN[21] = 0.55; VM_BLOCK_GUN[22] = -0.15; VM_BLOCK_GUN[23] = 0.75;

const vmOut = new Float32Array(VM_N);
const VM = { t: 0, dur: 0, clip: null, gain: 1, block: 0, aim: 0, leftShow: 0, downK: 0, lastClip: '', attackClip: '' };
function vmPlay(name, dur, gain) {
  const c = VM_CLIPS[name]; if (!c) return;
  VM.clip = c; VM.t = 0; VM.dur = Math.max(0.04, dur || 0.2); VM.gain = gain == null ? 1 : gain; VM.lastClip = name;
}
function vmEval(clip, k, out, gain) {
  const ks = clip.keys, n = ks.length;
  if (k <= ks[0].at) { const a = ks[0].vals; for (let j = 0; j < VM_N; j++) out[j] += a[j] * gain; return; }
  if (k >= ks[n - 1].at) { const a = ks[n - 1].vals; for (let j = 0; j < VM_N; j++) out[j] += a[j] * gain; return; }
  let i = 0;
  while (i < n - 2 && k >= ks[i + 1].at) i++;
  const a = ks[i], b = ks[i + 1];
  const span = b.at - a.at;
  let t = span > 1e-6 ? (k - a.at) / span : 1;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  t = b.e(t);
  const av = a.vals, bv = b.vals;
  for (let j = 0; j < VM_N; j++) out[j] += (av[j] + (bv[j] - av[j]) * t) * gain;
}
/* evaluates + applies the view-model pose for this frame (called from the combat hook) */
function vmTick(dt, atk) {
  const o = vmOut; o.fill(0);
  const kickAction = atk.on && atk.def.action === 'kick';
  const gunAction = atk.on && atk.def.key === 'gun';
  const holdingGun = FIGHT.wpn === 'gun';
  // active attack clip (k = fraction of dur; strike key sits exactly at hitT/dur)
  if (atk.on) {
    const k = Math.min(1, atk.t / (atk.def.dur || 0.3));
    let name;
    if (kickAction) name = 'kick';
    else if (gunAction) name = 'shoot';
    else if (!FIGHT.wpn) name = atk.def.action === 'heavy' ? 'punchHeavy' : ((atk.ac & 1) ? 'punchL' : 'punchR');
    else name = (atk.def.action === 'heavy' ? 'swingH_' : 'swingL_') + atk.def.key;
    VM.attackClip = name;
    const c = VM_CLIPS[name] || VM_CLIPS.swingL_bat;
    if (c) vmEval(c, k, o, 1);
  } else if (VM.attackClip) VM.attackClip = '';
  // transient one-shot (flinch / guardhit / impact / equip / holster / ready)
  if (VM.clip) {
    VM.t += dt;
    if (VM.t >= VM.dur) VM.clip = null;
    else vmEval(VM.clip, VM.t / VM.dur, o, VM.gain);
  }
  // dodge roll tuck
  if (MOVE.rollT > 0) vmEval(VM_CLIPS.roll, 1 - MOVE.rollT / VM_ROLL_T, o, 1);
  // death / knockdown drop (drives both the clip and visibility)
  if (FIGHT.dead || FIGHT.downed) VM.downK = Math.min(1, VM.downK + dt * 3.4);
  else VM.downK = Math.max(0, VM.downK - dt * 9);
  if (VM.downK > 0.001) vmEval(VM_CLIPS.death, VM.downK, o, 1);
  // guard raise + gun aim blends
  const wantBlock = (MOVE.blocking && !FIGHT.dead && !FIGHT.downed) ? 1 : 0;
  VM.block += (wantBlock - VM.block) * (1 - Math.exp(-dt * 18));
  VM.aim += ((holdingGun ? 1 : 0) - VM.aim) * (1 - Math.exp(-dt * 16));
  const bb = VM.block, ab = VM.aim;
  if (bb > 0.002 || ab > 0.002) {
    const wv = 1 - ab;
    for (let i = 0; i < 18; i++) o[i] += VM_BLOCK[i] * bb;
    for (let i = 18; i < 24; i++) o[i] += (VM_BLOCK[i] * wv + VM_BLOCK_GUN[i] * ab) * bb;
    const gb = Math.sin(totalT * 3.4) * 0.006 * bb;
    o[7] += gb; o[13] += gb; o[19] += gb * 0.6;
    o[5] += Math.sin(totalT * 2.1) * 0.010 * bb;
    // subtle aim idle drift while holding the revolver
    o[19] += Math.sin(totalT * 1.6) * 0.0022 * ab;
    o[21] += Math.sin(totalT * 1.3) * 0.006 * ab;
    o[4] += Math.sin(totalT * 1.1) * 0.005 * ab;
  }
  // left guard hand rises into view only for LEFT-hand light punches or blocking (never for right-hand punches)
  const bareAtkNow = atk.on && !FIGHT.wpn && !kickAction && !gunAction;
  const leftAtkNow = bareAtkNow && atk.action === 'light' && ((atk.ac & 1) !== 0);
  if (leftAtkNow) {
    // follow the punch clip: hand is up until the recovery starts, then sinks out of view as the clip returns to rest
    const k = Math.min(1, atk.t / (atk.def.dur || 0.34));
    const goal = k < 0.76 ? 1 : Math.max(0, 1 - (k - 0.76) / 0.2);
    VM.leftShow = Math.min(Math.min(1, VM.leftShow + dt * 20), goal);
  } else if (bb > 0.02 && !bareAtkNow) VM.leftShow = Math.min(1, VM.leftShow + dt * 16);
  else VM.leftShow = Math.max(0, VM.leftShow - dt * 14);
  const d4Cut = !!(typeof window !== 'undefined' && ((window.__d4Stage && typeof window.__d4Stage.cutActive === 'function' && window.__d4Stage.cutActive()) || (window.__jazzyBoss && typeof window.__jazzyBoss.cutActive === 'function' && window.__jazzyBoss.cutActive())));
  const showVM = playing && !d4Cut && sitBlend < 0.55 && !thirdPerson && VM.downK < 0.5 && !finSelfRole();
  // revolver reload dip: the gun tips up/inward so the cylinder/trigger stay readable while the cylinder swaps
  if (FIGHT.reloadT > 0 && holdingGun) {
    const rp = 1 - Math.max(0, Math.min(1, FIGHT.reloadT / GUN_RELOAD));
    const ramt = Math.sin(Math.min(1, rp * 1.04) * Math.PI);
    o[19] -= 0.10 * ramt; o[20] += 0.015 * ramt;
    o[21] += 0.34 * ramt; o[22] -= 0.24 * ramt; o[23] += 0.20 * ramt;
  }
  /* weapon walking gait: additive stride bob / lateral sway / roll + step dip layered on the weapon hand for every
     held weapon (revolver emphasized) so the gun never sits frozen while moving. Fades in/out with bobAmp, works on
     both the rest and aim base poses, and layers cleanly with aim, idle, recoil, reload and swing clips. Fists-only
     view-model behaviour is untouched. */
  if (FIGHT.wpn && !FIGHT.dead && !FIGHT.downed) {
    const wkScale = FIGHT.wpn === 'gun' ? 1.4 : (FIGHT.wpn === 'holy' ? 1.1 : 1.0);
    const wk = bobAmp * wkScale * (1 - crouchAmt * 0.35) * (1 - VM.downK) * (MOVE.rollT > 0 ? 0.25 : 1);
    if (wk > 0.0005) {
      const ph = player.bob;
      const s1 = Math.sin(ph), c1 = Math.cos(ph);
      const s2 = Math.sin(ph * 2), c2 = Math.cos(ph * 2);
      const dip = c2 < 0 ? -c2 : 0;                       // two footfall dips per stride (cos(2ph) minima)
      o[18] += s1 * 0.021 * wk;                           // lateral sway left/right
      o[19] += (s2 * 0.014 - dip * 0.012) * wk;           // rhythmic vertical bob + step dip
      o[20] += -c1 * 0.006 * wk;                          // tiny forward/back push on each step
      o[21] += s2 * 0.028 * wk;                           // muzzle nod
      o[22] += c1 * 0.016 * wk;                           // slight yaw sway
      o[23] += s1 * 0.040 * wk;                           // shoulder roll / tilt
    }
  }
  const wpnShown = showVM && !!FIGHT.wpn;
  const bareShown = showVM && !FIGHT.wpn;
  fistR.visible = bareShown;
  fistL.visible = bareShown && VM.leftShow > 0.01;
  wpnHand.visible = wpnShown;
  wpnArmG.visible = !holdingGun;
  kickLeg.visible = showVM && kickAction;
  if (bodyWeaponMesh) bodyWeaponMesh.visible = thirdPerson || !!finSelfRole();
  if (!showVM) return;
  // safety clamp: never let a hand or the view group travel so far forward that the cropped arm/sleeve end comes into view
  if (o[2] < -0.032) o[2] = -0.032;
  if (o[8] < -0.185) o[8] = -0.185;
  if (o[14] < -0.155) o[14] = -0.155;
  if (o[12] > 0.135) o[12] = 0.135;
  if (o[15] > 0.38) o[15] = 0.38;
  if (o[17] < -0.25) o[17] = -0.25;
  if (o[3] > 0.025) o[3] = 0.025; else if (o[3] < -0.025) o[3] = -0.025;
  if (o[5] > 0.045) o[5] = 0.045; else if (o[5] < -0.045) o[5] = -0.045;
  const swayX = Math.cos(player.bob * 0.9) * 0.007 * bobAmp * (1 - crouchAmt * 0.5);
  const swayY = Math.sin(player.bob * 1.8) * 0.008 * bobAmp - landSquash * 0.03 + (crouchAmt * 0.02);
  const R = VM_REST;
  // subtle idle breathing so the hands / weapon never sit frozen when the player stands still
  const br = 1 - VM.downK;
  // view-model inertia: hands / weapon lag a little behind fast look turns, then catch up (adds weight and life)
  const dyaw = player.yaw - (VM.lastYaw == null ? player.yaw : VM.lastYaw);
  const dpit = player.pitch - (VM.lastPitch == null ? player.pitch : VM.lastPitch);
  VM.lastYaw = player.yaw; VM.lastPitch = player.pitch;
  const ty = dyaw > 0.10 ? 0.10 : (dyaw < -0.10 ? -0.10 : dyaw);
  const tp = dpit > 0.10 ? 0.10 : (dpit < -0.10 ? -0.10 : dpit);
  const kLag = 1 - Math.exp(-dt * 10);
  VM.lagY = (VM.lagY || 0) + (ty - (VM.lagY || 0)) * kLag;
  VM.lagP = (VM.lagP || 0) + (tp - (VM.lagP || 0)) * kLag;
  const lagY = VM.lagY || 0, lagP = VM.lagP || 0;
  viewG.position.set(swayX + o[0] - lagY * 0.55 + Math.sin(totalT * 0.81 + 0.7) * 0.0016 * br, swayY + o[1] + lagP * 0.50 + Math.sin(totalT * 1.45) * 0.0032 * br + Math.sin(totalT * 0.62) * 0.0012 * br, o[2]);
  viewG.rotation.set(o[3] + lagP * 0.85, o[4] + lagY * 1.15, o[5] + Math.sin(totalT * 1.45) * 0.0025 * br);
  // while leftShow fades the hand also drops below the view edge, so it never sits at rest and then pops off
  fistL.position.set(R.lP.x + o[6], R.lP.y + o[7] - (1 - VM.leftShow) * 0.24, R.lP.z + o[8]);
  fistL.rotation.set(R.lR.x + o[9], R.lR.y + o[10], R.lR.z + o[11]);
  fistR.position.set(R.rP.x + o[12], R.rP.y + o[13], R.rP.z + o[14]);
  fistR.rotation.set(R.rR.x + o[15], R.rR.y + o[16], R.rR.z + o[17]);
  const wpx = R.wP.x + (VM_GUN_AIM.p.x - R.wP.x) * ab;
  const wpy = R.wP.y + (VM_GUN_AIM.p.y - R.wP.y) * ab;
  const wpz = R.wP.z + (VM_GUN_AIM.p.z - R.wP.z) * ab;
  const wrx = R.wR.x + (VM_GUN_AIM.r.x - R.wR.x) * ab;
  const wry = R.wR.y + (VM_GUN_AIM.r.y - R.wR.y) * ab;
  const wrz = R.wR.z + (VM_GUN_AIM.r.z - R.wR.z) * ab;
  wpnHand.position.set(wpx + o[18], wpy + o[19], wpz + o[20]);
  wpnHand.rotation.set(wrx + o[21], wry + o[22], wrz + o[23]);
  kickLeg.position.set(R.kP.x + o[24], R.kP.y + o[25], R.kP.z + o[26]);
  kickLeg.rotation.set(R.kR.x + o[27], R.kR.y + o[28], R.kR.z + o[29]);
}
let viewWeaponKey = '', viewWeaponMesh = null, bodyWeaponMesh = null;
/* first-person presentation: extra euler tilt per weapon on top of the wpnHand rest pose (tip forward-up 39 deg
   by default); heavier heads sit a bit more upright, blades a touch flatter so every model reads naturally. */
const VIEW_GRIP = {
  def: [0, 0, 0], bat: [0.06, 0.05, 0], crowbar: [0.04, 0, 0], dumbbell: [0.16, 0, 0], knife: [-0.14, 0.06, 0],
  pan: [0.12, 0, 0], katana: [-0.06, 0, 0.08], sledge: [0.14, 0, 0], wrench: [0.05, 0, 0], golf: [0.08, 0, 0], holy: [-0.05, 0.02, 0.07], gun: [-1.097, 0.039, -0.033]
};
function refreshViewWeapon() {
  if (FIGHT.wpn === viewWeaponKey) return;
  const prevKey = viewWeaponKey;
  viewWeaponKey = FIGHT.wpn;
  if (viewWeaponMesh) { wpnHand.remove(viewWeaponMesh); viewWeaponMesh = null; }
  if (bodyWeaponMesh) { selfBody.userData.parts.handR.remove(bodyWeaponMesh); bodyWeaponMesh = null; }
  if (viewWeaponKey && WEAPONS[viewWeaponKey]) {
    viewWeaponMesh = makeWeapon(viewWeaponKey); viewWeaponMesh.scale.setScalar(VIEW_SCALE[viewWeaponKey] || 0.9);
    const vr = VIEW_GRIP[viewWeaponKey] || VIEW_GRIP.def; viewWeaponMesh.rotation.set(vr[0], vr[1], vr[2]);
    // revolver: GLB grip is centred on the model origin (part_22), so it sits directly in the palm at (0,0,0)
    if (viewWeaponKey === 'gun') viewWeaponMesh.position.set(0.0, 0.0, 0.0);
    wpnHand.add(viewWeaponMesh);
    viewWeaponMesh.traverse(o => { if (o.isMesh) o.castShadow = false; });
    // own third-person body: same grip table as the remote avatars (part_05 WPN_GRIP)
    const G = (typeof wpnGrip === 'function') ? wpnGrip(viewWeaponKey) : [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90];
    bodyWeaponMesh = makeWeapon(viewWeaponKey); bodyWeaponMesh.position.set(G[3], G[4], G[5]);
    bodyWeaponMesh.rotation.set(G[0], G[1], G[2]); bodyWeaponMesh.scale.setScalar(G[6] * 1.02);
    selfBody.userData.parts.handR.add(bodyWeaponMesh);
    vmPlay('equip', VM_EQUIP_DUR, 1);
  } else if (prevKey && WEAPONS[prevKey]) {
    vmPlay('holster', VM_HOLSTER_DUR, 1);
  }
}

/* ---------- world weapon pickups ---------- */
/* label sprite materials + pickup ring/glow geometry are cached per weapon key: no canvas bake / texture upload /
   geometry creation when a weapon drops mid-round */
const TAG_CACHE = {};
function weaponTag(text, color) {
  let c = TAG_CACHE[text];
  if (!c) {
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 74; const g = cv.getContext('2d');
    g.fillStyle = 'rgba(10,9,16,0.74)'; g.beginPath(); g.roundRect(6, 8, 308, 56, 28); g.fill();
    g.strokeStyle = '#' + new THREE.Color(color).getHexString(); g.lineWidth = 3; g.stroke();
    g.fillStyle = '#ffffff'; g.font = '700 30px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 160, 37);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding;
    c = TAG_CACHE[text] = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false });
  }
  const sp = new THREE.Sprite(c);
  sp.scale.set(0.72, 0.165, 1); return sp;
}
const PICK_CACHE = {};
function pickupParts(k) {
  let c = PICK_CACHE[k];
  if (c) return c;
  const def = WEAPONS[k], holy = k === 'holy';
  c = PICK_CACHE[k] = {
    ringGeo: new THREE.TorusGeometry(holy ? 0.34 : 0.27, holy ? 0.016 : 0.013, 8, 34),
    ringMat: new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: def.rare || holy ? 1 : 0.85, toneMapped: false, fog: false }),
    glowGeo: new THREE.CircleGeometry(holy ? 0.62 : 0.42, 28),
    glowMat: new THREE.MeshBasicMaterial({ map: holy ? dustTex : shadowBlobTex, color: def.color, transparent: true, opacity: holy ? 0.58 : (def.rare ? 0.52 : 0.32), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: holy })
  };
  return c;
}
function addWeaponModel(k, x, z, ammo, pickDelay) {
  if (simWeaponsActive()) return;
  const def = WEAPONS[k]; if (!def) return;
  const hasAmmo = !!def.ammo;
  const aVal = hasAmmo ? (typeof ammo === 'number' && isFinite(ammo) ? Math.max(0, Math.min(def.ammo, ammo | 0)) : def.ammo) : 0;
  const pDelay = Math.max(0, +pickDelay || 0);
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const holder = new THREE.Group(); holder.position.y = 0.075; g.add(holder);
  const m = makeWeapon(k);
  const holy = k === 'holy';
  const pp = pickupParts(k);
  let tagY = 0.66, halo = null;
  if (holy) {
    // HOLY BLADE pickup: planted blade-down in the ring, hilt up — the holder's slow spin turns the greatsword like a trophy.
    // golden glow = additive beam + halo sprite + bright ring/ground glow (no extra PointLight).
    m.rotation.set(0, 0, Math.PI); m.scale.setScalar(1.04);
    m.position.y = 1.275;                 // model tip (y 1.21 × 1.04) sits just above the ring at holder y 0.075
    holder.add(m);
    mesh(HOLY_PICK.beamGeo, HOLY_PICK.beamMat, 0, 0.98, 0, { parent: g, cast: false, recv: false });
    halo = new THREE.Sprite(HOLY_PICK.haloMat); halo.position.set(0, 1.12, 0); halo.scale.set(1.3, 1.3, 1); g.add(halo);
    tagY = 1.80;                          // label floats above the pommel (model top at ~1.63)
  } else {
    m.rotation.set(0, 0, Math.PI / 2); m.scale.setScalar(def.rare ? 1.16 : 1.05); holder.add(m);
  }
  const ring = mesh(pp.ringGeo, pp.ringMat, 0, 0.014, 0, { rx: Math.PI / 2, parent: g, cast: false, recv: false });
  const glow = mesh(pp.glowGeo, pp.glowMat, 0, 0.006, 0, { rx: -Math.PI / 2, parent: g, cast: false, recv: false });
  const tag = weaponTag(def.rare ? def.name + '  ★' : def.name, def.color); tag.position.set(0, tagY, 0); g.add(tag);
  scene.add(g);
  FIGHT.weapons.set(k, { g, holder, ring, tag, def, x, z, ph: Math.random() * 6, tagY, halo, ammo: aVal, pickT: pDelay });
}
function removeWeaponModel(k) {
  const w = FIGHT.weapons.get(k); if (!w) return;
  scene.remove(w.g); FIGHT.weapons.delete(k);
}
function clearWeapons() { [...FIGHT.weapons.keys()].forEach(removeWeaponModel); FIGHT.wpnSpawned = false; }
function setWeapons(list) {
  if (simWeaponsActive()) { SIM_WPN.pending = Array.isArray(list) ? list.slice() : []; return; }
  clearWeapons(); (list || []).forEach(w => addWeaponModel(w.k, w.x, w.z, w.a, w.dl)); FIGHT.wpnSpawned = true;
}

/* ---------- free roam: 5 spread-out weapons across all rooms, auto respawn on death ---------- */
const FREE = { spawnT: 0, snapT: 0, MAX: 5 };
function addFreeWeapon() {
  if (simWeaponsActive()) return false;
  if (FIGHT.weapons.size >= FREE.MAX) return false;
  const usedKeys = new Set([...FIGHT.weapons.keys()]);
  const avoid = [player.x, player.z];
  let best = null, bestD = -1;
  for (const s of FREE_SPOTS) {
    let d = Math.hypot(s[0] - player.x, s[1] - player.z);
    MP.remotes.forEach(r => { d = Math.min(d, Math.hypot(s[0] - r.cur.x, s[1] - r.cur.z)); });
    for (const w of FIGHT.weapons.values()) d = Math.min(d, Math.hypot(s[0] - w.x, s[1] - w.z) + 0.8);
    if (d > bestD) { bestD = d; best = s; }
  }
  if (!best) return false;
  let key = pickDropKey(usedKeys.has('gun'), '');
  let tries = 0;
  while (usedKeys.has(key) && tries++ < 16) key = pickDropKey(true, '');
  if (usedKeys.has(key)) key = pickDropKey(true, '');
  if (usedKeys.has(key)) return false;
  addWeaponModel(key, best[0], best[1]);
  if (mpNetActive() && MP.isHost) mpRelay({ t: 'wpnAdd', k: key, x: best[0], z: best[1], a: (WEAPONS[key] && WEAPONS[key].ammo) || 0, dl: 0 }, null);
  return true;
}
function hostFreeInitial() {
  clearWeapons();
  if (simWeaponsActive()) { FIGHT.round.wpnSpawned = true; return; }
  let guard = 0;
  while (FIGHT.weapons.size < FREE.MAX && guard++ < 10) { if (!addFreeWeapon()) break; }
  FIGHT.round.wpnSpawned = true;
}
function hostFreeTick(dt) {
  if (simWeaponsActive()) return;
  FREE.snapT -= dt;
  if (FREE.snapT <= 0) {
    FREE.snapT = 1.6;
    if (mpNetActive() && MP.isHost) {
      const list = [];
      FIGHT.weapons.forEach((w, k) => list.push({ k, x: w.x, z: w.z, a: w.ammo, dl: w.pickT > 0 ? +w.pickT.toFixed(2) : 0 }));
      mpRelay({ t: 'wpn', list }, null);
    }
  }
  if (FIGHT.weapons.size < FREE.MAX) {
    FREE.spawnT -= dt;
    if (FREE.spawnT <= 0) { FREE.spawnT = 2.4; addFreeWeapon(); }
  }
}
/* ---------- round state ---------- */
function teleportPlayer(x, z, yaw) {
  player.x = x; player.z = z; player.yaw = yaw; player.pitch = -0.02; player.vx = player.vz = 0; player.y = 0; player.vy = 0; player.onGround = true; yVis = 0;
  seated = false; sitBlend = 0;
  MOVE.blocking = false; MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.guardBreak = 0;
}
function resetSelf() {
  clearAllBleeds();
  FIGHT.hp = maxHpVal(); FIGHT.dead = false; FIGHT.deathK = 0; FIGHT.wpn = ''; FIGHT.ammo = 0; FIGHT.en = ENERGY.max; FIGHT.noEnT = 0; FIGHT.cd = 0; FIGHT.reloadT = 0; FIGHT.hitFlash = 0; FIGHT.hitMark = 0; FIGHT.throwCd = 0;
  clearThrownWeapons();
  FIGHT.atk.on = false; FIGHT.atk.t = 0; FIGHT.atk.action = 'light'; FIGHT.atk.kind = 'light'; FIGHT.atk.def = attackSpec('', 'light'); FIGHT.atk.step = 1; FIGHT.atk.stopT = 0;
  FIGHT.downed = false; FIGHT.downT = 0; FIGHT.killedBy = ''; FIGHT.buffer = null; FIGHT.comboN = 0; FIGHT.comboT = 0; FIGHT.comboShow = 0;
  if (FIGHT.finisher && FIGHT.finisher.cut) finCutAbort();   // round reset / respawn clears the cutscene state + camera
  FIGHT.finisher = null; FIGHT.hitLog = {};
  MOVE.blocking = false; MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.guardBreak = 0;
  if (typeof resetHeal === 'function') resetHeal();
  refreshViewWeapon();
  // view model: wake from any knockdown pose and play the ready settle
  VM.downK = 0; VM.block = 0; VM.aim = 0; VM.leftShow = 0;
  vmPlay('ready', VM_READY_DUR, 1);
}
function applyRound(msg) {
  const R = FIGHT.round;
  if (msg.st === 'countdown') {
    R.st = 'countdown'; R.t = 3.0; R.seq = msg.seq || R.seq + 1; R.order = msg.order || R.order; R.winner = null; R.wpnSpawned = false;
    R.room = msg.room || R.room || 'bedroom';
    clearWeapons(); resetSelf();
    const idx = Math.max(0, R.order.indexOf(MP.myId)); const set = SPAWN_ROOMS[R.room] || SPAWN_ROOMS.bedroom; const sp = set[idx % set.length]; teleportPlayer(sp[0], sp[1], sp[2]);
    if (typeof sfx === 'function') sfx('door', 0.5);
  } else if (msg.st === 'live') {
    R.st = 'live'; R.t = 0; R.seq = msg.seq || R.seq;
    vmPlay('ready', 0.34, 0.55);
  } else if (msg.st === 'ended') {
    R.st = 'ended'; R.t = 4.2; R.seq = msg.seq || R.seq; R.winner = msg.winner || null;
    FIGHT.atk.on = false; clearAllBleeds();
  } else if (msg.st === 'free') {
    R.st = 'free'; R.t = 0; R.seq = msg.seq || R.seq; R.order = msg.order || []; R.winner = null; R.wpnSpawned = false;
    FIGHT.atk.on = false; resetSelf();
  } else {
    R.st = 'idle'; R.t = 0; R.seq = msg.seq || R.seq; R.order = []; R.winner = null;
    clearWeapons(); resetSelf();
  }
}
function hostSetRound(st, extra = {}) {
  const R = FIGHT.round;
  Object.assign(R, extra);
  R.st = st; R.seq = (R.seq || 0) + 1; R.t = st === 'countdown' ? 3.0 : st === 'ended' ? 4.2 : 0;
  const msg = { t: 'round', st, seq: R.seq, order: R.order, winner: R.winner || null, room: R.room, free: st === 'free' ? 1 : 0 };
  mpRelay(msg, null);
  applyRound(msg);
}
function hostStartCountdown(room) {
  const order = [MP.myId, ...[...MP.conns.entries()].filter(([, c]) => c.open).map(([id]) => id), ...(typeof botIds === 'function' ? botIds() : [])];
  if (order.length < 2) return false;
  hostSetRound('countdown', { order, winner: null, wpnSpawned: false, room: room || randomRoom() });
  return true;
}
function startMatch() {
  if (!(MP.isHost || (typeof botHostActive === 'function' && botHostActive()))) { showToast('ONLY THE HOST CAN START THE MATCH', false); return; }
  const n = 1 + mpOpenConns() + (typeof botCount === 'function' ? botCount() : 0);
  if (n < 2) { showToast('NEED AN OPPONENT — ADD A BOT OR INVITE A FRIEND', false); return; }
  MATCH.started = true;
  if (FIGHT.round.st === 'live' || FIGHT.round.st === 'countdown') return;
  MATCH.count = (MATCH.count || 0) + 1;   // bots get stronger with every match
  hostStartCountdown();
  if (typeof sfx === 'function') sfx('round', 0.8);
}
function endMatch() {
  if (!(MP.isHost || (typeof botHostActive === 'function' && botHostActive()))) { showToast('ONLY THE HOST CAN CHANGE THE MATCH', false); return; }
  MATCH.started = false;
  const n = 1 + mpOpenConns() + (typeof botCount === 'function' ? botCount() : 0);
  if (n >= 2) { hostSetRound('free', { room: FIGHT.round.room || 'bedroom' }); hostFreeInitial(); }
  else hostSetRound('idle');
}
function pickDropKey(noGun, exclude) {
  // The golden revolver is the rare drop: 7% per weapon slot, at most one per round.
  if (!noGun && Math.random() < 0.07) return 'gun';
  // pool = random-drop weapons only: no gun (handled above) and never the boss-only HOLY BLADE
  const pool = Object.keys(WEAPONS).filter(k => k !== 'gun' && k !== 'holy' && k !== exclude);
  return pool[Math.floor(Math.random() * pool.length)];
}
function hostSpawnWeapons() {
  if (simWeaponsActive()) return;
  const k1 = pickDropKey(false), k2 = pickDropKey(k1 === 'gun', k1);
  // prefer spots that are NOT right on top of a player (players sit on the spawn points at the 8 s mark)
  const players = [{ x: player.x, z: player.z }];
  MP.remotes.forEach(r => players.push({ x: r.cur.x, z: r.cur.z }));
  const roomSpots = ROOM_WSPOTS[FIGHT.round.room] || WSPOTS;
  const scored = roomSpots.map(s => ({ s, d: Math.min(...players.map(p => Math.hypot(p.x - s[0], p.z - s[1]))) + Math.random() * 0.25 }));
  scored.sort((a, b) => a.d - b.d);           // nearest player first → take the two farthest
  const pick = [scored[scored.length - 1].s, scored[Math.max(0, scored.length - 2)].s];
  const list = [{ k: k1, x: pick[0][0], z: pick[0][1] }, { k: k2, x: pick[1][0], z: pick[1][1] }];
  setWeapons(list);
  FIGHT.round.wpnSpawned = true;
  mpRelay({ t: 'wpn', list }, null);
  if (k1 === 'gun' || k2 === 'gun') {
    setTimeout(() => { if (typeof showToast === 'function') showToast('RARE DROP · GOLDEN REVOLVER', true); }, 300);
    mpRelay({ t: 'toast', text: 'RARE DROP · GOLDEN REVOLVER', rare: true }, null);
  }
}
function sendFight(msg) {
  const net = mpNetActive();
  if (net) {
    if (MP.isHost) mpRelay(msg, null);
    else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  }
  if ((MP.isHost || !net) && typeof botRecvFight === 'function') botRecvFight(msg);
}
function onFightMsg(d) {
  if (d.t === 'hit') {
    if (d.to === MP.myId) applyHit(d);
    else if (typeof botRecvFight === 'function') {
      botRecvFight(d);
      if (roundAllowsFight() && isBleedWeapon(d.w) && findBotById(d.to)) applyBotBleed(d.to, d.i);
    }
  }
  else if (d.t === 'wpn') { if (!MP.isHost && !simWeaponsActive()) setWeapons(d.list); }
  else if (d.t === 'wpnAdd') { if (!MP.isHost && !simWeaponsActive() && !FIGHT.weapons.has(d.k)) addWeaponModel(d.k, d.x, d.z, d.a, d.dl); }
  else if (d.t === 'wpnDrop') { if (!simWeaponsActive()) { if (FIGHT.weapons.has(d.k)) removeWeaponModel(d.k); addWeaponModel(d.k, d.x, d.z, d.a, d.dl); } }
  else if (d.t === 'take') { removeWeaponModel(d.k); }
  else if (d.t === 'round') { if (!MP.isHost) applyRound(d); }
  else if (d.t === 'toast') { showToast(d.text || '', !!d.rare); }
  else if (d.t === 'finish') { onFinishMsg(d); }
  else if (typeof handleExtraMsg === 'function') handleExtraMsg(d);
}
let toastTimer = 0;
/* crit toast style: big gold pop that overshoots then settles (injected once, overrides #toast.rare) */
(function injectCritToastStyle() {
  if (typeof document === 'undefined' || document.getElementById('crit-toast-style')) return;
  const st = document.createElement('style'); st.id = 'crit-toast-style';
  st.textContent =
    '#toast.crit{top:132px;font-size:22px;font-weight:900;letter-spacing:.2em;padding:12px 30px;border-radius:3px;border:2px solid #fff !important;color:#000 !important;background:#fff !important;box-shadow:0 0 38px rgba(255,255,255,.55),0 0 110px rgba(255,255,255,.28),0 8px 24px rgba(0,0,0,.65);text-shadow:none}' +
    '#toast.crit.show{animation:critPop .32s cubic-bezier(.2,1.7,.4,1)}' +
    '@keyframes critPop{0%{transform:translate(-50%,0) scale(.4) rotate(-5deg);opacity:.15}55%{transform:translate(-50%,0) scale(1.22) rotate(1.5deg);opacity:1}78%{transform:translate(-50%,0) scale(.96) rotate(-.5deg)}100%{transform:translate(-50%,0) scale(1) rotate(0deg);opacity:1}}';
  (document.head || document.documentElement).appendChild(st);
})();
function showToast(text, rare, crit) {
  const el = $('#toast'); if (!el) return;
  el.textContent = text;
  const isHeal = rare === 'heal';
  const isCrit = crit === true;
  const isRare = rare === true || rare === 'rare' || isCrit;
  el.classList.toggle('rare', isRare);
  el.classList.toggle('heal', isHeal);
  el.classList.remove('crit');
  if (isCrit) { void el.offsetWidth; el.classList.add('crit'); }   // re-add forces the pop animation to replay
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('show'); el.classList.remove('crit'); }, 2600);
}
function roundAllowsFight() {
  // sandbox free-roam / idle are always live; during a match nobody can hit before the 3-2-1 countdown ends
  // (or after the round has ended)
  const st = FIGHT.round && FIGHT.round.st;
  return st !== 'countdown' && st !== 'ended';
}

/* ---------- weapon drop / throw ----------
   G drops the equipped weapon as a normal pickup slightly ahead of the player (revolver keeps its remaining ammo).
   T throws it spinning from eye height along the view direction; it damages the first living target once, then
   falls and becomes a pickup where it lands. Both actions are blocked while dead/downed, stunned/rolling,
   in a cutscene or when the round is not live (countdown/ended). World pickups stay keyed by weapon key as before. */
function combatSceneLocked() {
  if (typeof window !== 'undefined') {
    if (window.__cutscene && window.__cutscene.active) return true;
    try { if (window.__d4Stage && typeof window.__d4Stage.cutActive === 'function' && window.__d4Stage.cutActive()) return true; } catch (e) { }
    try { if (window.__jazzyBoss && typeof window.__jazzyBoss.cutActive === 'function' && window.__jazzyBoss.cutActive()) return true; } catch (e) { }
    try { if (window.__screen && typeof window.__screen.state === 'function' && window.__screen.state().focus) return true; } catch (e) { }
  }
  return false;
}
function weaponActionReady() {
  if (simWeaponsActive()) return false;
  if (typeof playing !== 'undefined' && !playing) return false;
  if (typeof FIGHT === 'undefined' || !FIGHT || FIGHT.dead || FIGHT.downed) return false;
  if (!roundAllowsFight()) return false;
  if (FIGHT.finisher && (FIGHT.finisher.cut || FIGHT.finisher.active)) return false;
  if (combatSceneLocked()) return false;
  if (typeof MOVE !== 'undefined' && MOVE && (MOVE.stunT > 0 || MOVE.rollT > 0)) return false;
  if (!FIGHT.wpn || !WEAPONS[FIGHT.wpn]) return false;
  return true;
}
/* choose a walkable floor spot for a dropped/landed pickup: current point -> small ring -> fallback -> player */
function safePickupSpot(x, z, fbx, fbz) {
  const h = (typeof hits === 'function') ? hits : null;
  if (!h || !h(x, z, 0)) { WPN_SPOT.x = x; WPN_SPOT.z = z; return WPN_SPOT; }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, r = (i & 1) ? 0.75 : 0.5;
    const nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r;
    if (!h(nx, nz, 0)) { WPN_SPOT.x = nx; WPN_SPOT.z = nz; return WPN_SPOT; }
  }
  if (typeof fbx === 'number' && typeof fbz === 'number' && !h(fbx, fbz, 0)) { WPN_SPOT.x = fbx; WPN_SPOT.z = fbz; return WPN_SPOT; }
  if (typeof player !== 'undefined' && player && !h(player.x, player.z, 0)) { WPN_SPOT.x = player.x; WPN_SPOT.z = player.z; return WPN_SPOT; }
  WPN_SPOT.x = x; WPN_SPOT.z = z; return WPN_SPOT;
}
function spawnWeaponPickup(k, x, z, ammo, pickDelay, broadcast) {
  if (simWeaponsActive()) return false;
  if (!WEAPONS[k]) return false;
  if (FIGHT.weapons.has(k)) removeWeaponModel(k);      // map is keyed by weapon key: never leak an overwritten model
  addWeaponModel(k, x, z, ammo, pickDelay);
  if (broadcast !== false) {
    sendFight({ t: 'wpnDrop', k, x: +(+x).toFixed(2), z: +(+z).toFixed(2), a: (typeof ammo === 'number' ? ammo : 0), dl: +(pickDelay || 0).toFixed(2) });
  }
  return true;
}
function dropWeapon() {
  if (!weaponActionReady()) return false;
  const k = FIGHT.wpn, def = WEAPONS[k]; if (!def) return false;
  const ammo = k === 'gun' ? Math.max(0, Math.min(WEAPONS.gun.ammo || 0, FIGHT.ammo | 0)) : 0;
  // clear the hand/view-model + safely cancel any attack/reload state
  FIGHT.wpn = ''; FIGHT.ammo = 0; FIGHT.reloadT = 0;
  FIGHT.atk.on = false; FIGHT.atk.t = 0; FIGHT.atk.hitDone = false; FIGHT.buffer = null; FIGHT.cd = Math.max(FIGHT.cd, 0.12);
  refreshViewWeapon();
  if (seated) standUp();
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const spot = safePickupSpot(player.x + fx * 0.72, player.z + fz * 0.72, player.x + fx * 0.35, player.z + fz * 0.35);
  spawnWeaponPickup(k, spot.x, spot.z, ammo, 0.35, true);
  if (typeof sfx === 'function') sfx('pickup', 0.7);
  if (typeof showToast === 'function') showToast('DROPPED · ' + def.name, false);
  if (typeof mpNetActive === 'function' && typeof mpSendState === 'function' && mpNetActive()) { try { mpSendState(); } catch (e) { } }
  return true;
}
function throwHitsSolid(x, y, z) {
  if (typeof colliders === 'undefined' || !colliders) return false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i]; if (!c || c.off) continue;
    if (x > c.x1 - 0.06 && x < c.x2 + 0.06 && z > c.z1 - 0.06 && z < c.z2 + 0.06 && y < c.top + 0.06 && y > -0.1) return true;
  }
  return false;
}
function findThrowTarget(p) {
  if (typeof MP === 'undefined' || !MP || !MP.remotes || !MP.remotes.size) return false;
  let found = false;
  MP.remotes.forEach((r, id) => {
    if (found || !r || !r.cur || !r.tgt || r.tgt.dead || r.tgt.dn) return;
    const seatedR = r.cur.se > 0.5, crouchR = r.cur.cr > 0.5, ry = r.cur.y || 0;
    const by = ry + (seatedR ? 0.70 : (crouchR ? 0.58 : 0.93));
    let dx = p.x - r.cur.x, dy = p.y - by, dz = p.z - r.cur.z;
    let hit = (dx * dx + dy * dy + dz * dz) <= 0.52 * 0.52;
    if (!hit) {
      const hy = ry + (seatedR ? 1.36 : (crouchR ? 1.26 : 1.63));
      dx = p.x - r.cur.x; dy = p.y - hy; dz = p.z - r.cur.z;
      hit = (dx * dx + dy * dy + dz * dz) <= 0.34 * 0.34;
    }
    if (!hit) return;
    found = true; THROW_HIT.id = id; THROW_HIT.x = p.x; THROW_HIT.y = p.y; THROW_HIT.z = p.z;
  });
  return found;
}
function updateThrowBossCache() {
  const C = THROW_BOSS; C.pActive = false; C.dActive = false;
  if (typeof window === 'undefined') return;
  const bs = window.__bossStage;
  if (bs && bs.active && typeof bs.state === 'function') {
    try {
      const st = bs.state();
      if (st && st.active && !st.dead && !st.over && st.boss) { C.pActive = true; C.pAuth = !!st.authority; C.px = st.boss.x; C.pz = st.boss.z; }
    } catch (e) { }
  }
  const ds = window.__d4Stage;
  if (ds && ds.active && typeof ds.state === 'function') {
    try {
      if (!(typeof ds.cutActive === 'function' && ds.cutActive())) {
        const st = ds.state();
        if (st && st.active && st.boss) { C.dActive = true; C.dAuth = !!st.authority; C.dx = st.boss.x; C.dz = st.boss.z; }
      }
    } catch (e) { }
  }
}
function damageThrowBoss(isD4, p) {
  const C = THROW_BOSS;
  const dmg = Math.max(1, Math.round((p.def.dmg || 20) * p.mul));
  const auth = isD4 ? C.dAuth : C.pAuth;
  const msg = isD4 ? { t: 'd4', a: 'dmg', n: dmg } : { t: 'boss', a: 'dmg', n: dmg, i: MP.myId, x: +p.x.toFixed(2), z: +p.z.toFixed(2) };
  if (auth) {
    const api = isD4 ? window.__d4Stage : window.__bossStage;
    if (api && typeof api.handleMsg === 'function') { try { api.handleMsg(msg); } catch (e) { } }
  } else if (typeof extraSend === 'function') { try { extraSend(msg); } catch (e) { } }
  FIGHT.hitMark = 0.3; camShake = Math.max(camShake, 0.28);
  if (typeof spawnHitFx === 'function') {
    const L = Math.hypot(p.vx, p.vz) || 1;
    try { spawnHitFx({ x: p.x, y: p.y, z: p.z }, { x: p.vx / L, z: p.vz / L }, { heavy: (p.def.dmg || 0) >= 28, blocked: false, weapon: p.def.key }); } catch (e) { }
  }
  if (typeof sfx === 'function') sfx('impact', 0.9);
  if (typeof onDealtDamage === 'function') { try { onDealtDamage({ key: p.def.key, dmg, heavy: (p.def.dmg || 0) >= 28 }); } catch (e) { } }
}
function throwBounce(p) {
  p.vx *= -0.22; p.vz *= -0.22;
  p.vy = Math.max(0.9, Math.abs(p.vy) * 0.22 + 0.8);
  p.rvx *= 0.55; p.rvy *= 0.55; p.rvz *= 0.55;
}
function finalizeThrown(i, p) {
  if (p.pivot) scene.remove(p.pivot);
  THROWN.splice(i, 1);
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const spot = safePickupSpot(p.x, p.z, player.x + fx * 0.72, player.z + fz * 0.72);
  spawnWeaponPickup(p.k, spot.x, spot.z, p.ammo, 0.45, true);
}
function clearThrownWeapons() {
  for (let i = THROWN.length - 1; i >= 0; i--) { const p = THROWN[i]; if (p && p.pivot) scene.remove(p.pivot); }
  THROWN.length = 0;
}
function throwWeapon() {
  if (!weaponActionReady()) return false;
  if (FIGHT.throwCd > 0) return false;
  const k = FIGHT.wpn, def = WEAPONS[k]; if (!def) return false;
  const ammo = k === 'gun' ? Math.max(0, Math.min(WEAPONS.gun.ammo || 0, FIGHT.ammo | 0)) : 0;
  // spinning world projectile built from the cached weapon template clone (shares geometry/materials)
  const pivot = new THREE.Group();
  const mesh = makeWeapon(k);
  if (mesh) {
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    if (!box.isEmpty()) {
      const ctr = box.getCenter(new THREE.Vector3());
      mesh.position.x -= ctr.x; mesh.position.y -= ctr.y; mesh.position.z -= ctr.z;
    }
    mesh.scale.setScalar(k === 'holy' ? 0.95 : 1.0);
    pivot.add(mesh);
    scene.add(pivot);
  }
  // clear the hand/view-model immediately + safely cancel attack/reload state
  FIGHT.wpn = ''; FIGHT.ammo = 0; FIGHT.reloadT = 0;
  FIGHT.atk.on = false; FIGHT.atk.t = 0; FIGHT.atk.hitDone = false; FIGHT.buffer = null; FIGHT.cd = Math.max(FIGHT.cd, 0.20);
  FIGHT.throwCd = THROW_CFG.cooldown;
  refreshViewWeapon();
  if (seated) standUp();
  if (typeof poseAct === 'function') { try { poseAct('throw', 0.45); } catch (e) { } }
  const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
  const fx = -Math.sin(player.yaw) * cp, fy = sp, fz = -Math.cos(player.yaw) * cp;
  const ox = player.x + fx * 0.30, oy = player.y + eyeH - 0.04 + fy * 0.18, oz = player.z + fz * 0.30;
  const entry = {
    k, def, pivot: mesh ? pivot : null, x: ox, y: oy, z: oz,
    vx: fx * THROW_CFG.speed + player.vx * 0.35, vy: fy * THROW_CFG.speed + THROW_CFG.lift + player.vy * 0.15, vz: fz * THROW_CFG.speed + player.vz * 0.35,
    rx: 0, ry: player.yaw, rz: 0.35, rvx: 11 + Math.random() * 5, rvy: 4 + Math.random() * 3, rvz: (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 4),
    age: 0, hit: false, ammo, mul: 0.9 + Math.random() * 0.35
  };
  if (entry.pivot) { entry.pivot.position.set(entry.x, entry.y, entry.z); entry.pivot.rotation.set(entry.rx, entry.ry, entry.rz); }
  THROWN.push(entry);
  if (typeof sfx === 'function') sfx('swing_heavy', 0.55);
  if (typeof showToast === 'function') showToast('THREW · ' + def.name, false);
  if (typeof mpNetActive === 'function' && typeof mpSendState === 'function' && mpNetActive()) { try { mpSendState(); } catch (e) { } }
  return true;
}
function updateThrownWeapons(dt) {
  if (simWeaponsActive()) { if (THROWN.length) clearThrownWeapons(); return; }
  if (!THROWN.length) return;
  updateThrowBossCache();
  const C = THROW_BOSS;
  for (let i = THROWN.length - 1; i >= 0; i--) {
    const p = THROWN[i];
    p.age += dt;
    if (p.age >= THROW_CFG.life) { finalizeThrown(i, p); continue; }
    const steps = dt > 0.018 ? Math.ceil(dt / 0.016) : 1;
    const h = dt / steps;
    let landed = false;
    for (let s = 0; s < steps && !landed; s++) {
      const prevX = p.x, prevZ = p.z;
      p.vy -= THROW_CFG.grav * h;
      p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
      p.rx += p.rvx * h; p.ry += p.rvy * h; p.rz += p.rvz * h;
      if (!p.hit) {
        if (C.pActive) {
          const dx = p.x - C.px, dz = p.z - C.pz;
          if (dx * dx + dz * dz < 1.95 * 1.95 && p.y > -0.1 && p.y < 5.4) { damageThrowBoss(false, p); p.hit = true; throwBounce(p); }
        }
        if (!p.hit && C.dActive) {
          const dx = p.x - C.dx, dz = p.z - C.dz;
          if (dx * dx + dz * dz < 1.90 * 1.90 && p.y > -0.1 && p.y < 5.4) { damageThrowBoss(true, p); p.hit = true; throwBounce(p); }
        }
        if (!p.hit && findThrowTarget(p)) {
          const id = THROW_HIT.id;
          const dmg = Math.max(1, Math.round((p.def.dmg || 20) * p.mul));
          const kb = 3.2 + (p.def.dmg || 20) * 0.06;
          sendFight({ t: 'hit', i: MP.myId, to: id, d: dmg, w: p.def.key, a: 'light', kb: +kb.toFixed(2), thrown: 1 });
          if (isBleedWeapon(p.def.key)) {
            if (findBotById(id)) { if (applyBotBleed(id, MP.myId)) noteBleedFx(); }
            else noteBleedFx();
          }
          FIGHT.hitLog[id] = totalT;
          FIGHT.hitMark = 0.3; camShake = Math.max(camShake, 0.26);
          if (typeof spawnHitFx === 'function') {
            const L = Math.hypot(p.vx, p.vz) || 1;
            try { spawnHitFx({ x: THROW_HIT.x, y: THROW_HIT.y, z: THROW_HIT.z }, { x: p.vx / L, z: p.vz / L }, { heavy: (p.def.dmg || 0) >= 28, blocked: false, weapon: p.def.key }); } catch (e) { }
          }
          if (typeof sfx === 'function') sfx('impact', 0.85);
          if (typeof onDealtDamage === 'function') { try { onDealtDamage({ key: p.def.key, dmg, heavy: (p.def.dmg || 0) >= 28 }); } catch (e) { } }
          p.hit = true; throwBounce(p);
        }
      }
      if (p.y <= 0.08) { if (p.y < 0) p.y = 0; landed = true; break; }
      if (typeof inWorld === 'function' && !inWorld(p.x, p.z, 0.05)) { p.x = prevX; p.z = prevZ; landed = true; break; }
      if (throwHitsSolid(p.x, p.y, p.z)) { p.x = prevX; p.z = prevZ; landed = true; break; }
    }
    if (landed) { finalizeThrown(i, p); continue; }
    if (p.pivot) { p.pivot.position.set(p.x, p.y, p.z); p.pivot.rotation.set(p.rx, p.ry, p.rz); }
  }
}
/* capture-phase keys: G drops the weapon (unless a carried prop already owns G in part_14), H throws the weapon.
   T remains the third-person toggle. */
function weaponKeyTypingTarget() {
  const ae = typeof document !== 'undefined' ? document.activeElement : null;
  return !!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable));
}
if (typeof window !== 'undefined') {
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (window.__uiTyping && window.__uiTyping(e)) return;
    if (document.body.classList.contains('modal-open')) return;
    if (weaponKeyTypingTarget()) return;
    if (e.code === 'KeyG') {
      if (typeof window !== 'undefined' && window.__carryK > 0.5) return;   // part_14 prop throw owns G while carrying
      if (dropWeapon()) { e.stopImmediatePropagation(); e.preventDefault(); }
    } else if (e.code === 'KeyH') {
      if (throwWeapon()) { e.stopImmediatePropagation(); e.preventDefault(); }
    }
  }, true);
}

/* ---------- attack / damage ---------- */
function startRoll() {
  if (!playing || seated || (FIGHT && (FIGHT.dead || FIGHT.downed)) || MOVE.rollT > 0 || MOVE.rollCd > 0 || MOVE.stunT > 0) return;
  if (FIGHT.finisher && FIGHT.finisher.cut) return;   // inputs locked during the finisher cutscene
  if (FIGHT.en < ENERGY.costs.roll) { FIGHT.noEnT = 0.35; return; }
  let mf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let ms = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (typeof TOUCH !== 'undefined' && TOUCH.joyActive) { mf = TOUCH.joyY; ms = TOUCH.joyX; }
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  let dx = fx * mf + rx * ms, dz = fz * mf + rz * ms;
  if (!mf && !ms) { dx = fx; dz = fz; }
  const L = Math.hypot(dx, dz) || 1;
  MOVE.rollDirX = dx / L; MOVE.rollDirZ = dz / L;
  // roll itself lasts 0.42 s, then a full 1.0 s cooldown starts once the roll finishes (rollCd ticks concurrently)
  MOVE.rollT = 0.42; MOVE.rollCd = MOVE.rollT + 1.0 * (typeof rollCdMul === 'function' ? rollCdMul() : 1); MOVE.invuln = 0.30 + (typeof rollInvulnBonus === 'function' ? rollInvulnBonus() : 0); MOVE.blocking = false;
  // strong initial burst along the locked roll direction (physics substeps clamp it against walls)
  { const rs0 = (typeof rollSpeedAt === 'function') ? rollSpeedAt(0) : 10.2; player.vx = MOVE.rollDirX * rs0; player.vz = MOVE.rollDirZ * rs0; }
  if (typeof sfx === 'function') sfx('dodge');
  FIGHT.en = Math.max(0, FIGHT.en - ENERGY.costs.roll * (typeof enCostMul === 'function' ? enCostMul() : 1));
  if (FIGHT.atk.on) FIGHT.atk.on = false;
  if (mpNetActive()) mpSendState();
}
function triggerAttack(action = 'light') {
  if (!playing || FIGHT.dead || FIGHT.downed || MOVE.stunT > 0) return;
  if (!roundAllowsFight()) return;
  if (FIGHT.finisher && FIGHT.finisher.active) return;
  if (FIGHT.cd > 0 || FIGHT.atk.on) { FIGHT.buffer = { action, t: 0.26 }; return; }   // input buffer: chain follow-ups smoothly
  if (MOVE.blocking || MOVE.rollT > 0 || MOVE.guardBreak > 0) return;
  if (FIGHT.wpn === 'gun') {
    // revolver uses bullets, not energy: 6 per cylinder, auto reload (1 s) when empty
    if (FIGHT.reloadT > 0) return;
    if (FIGHT.ammo <= 0) { startGunReload(); return; }
  }
  const cost = (ENERGY.costs[action] || ENERGY.costs.light) * (typeof enCostMul === 'function' ? enCostMul() : 1);
  if (FIGHT.wpn !== 'gun' && FIGHT.en < cost) { FIGHT.noEnT = 0.35; return; }
  if (seated) standUp();
  const spec = attackSpec(FIGHT.wpn, action);
  const step = comboStepNow();
  spec.dmg = Math.max(1, Math.round(spec.dmg * COMBOS.dmg[step])); spec.knock = (spec.knock || 2) * COMBOS.knock[step];
  FIGHT.atk.step = step;
  if (typeof modifyAttackSpec === 'function') modifyAttackSpec(spec);
  if (FIGHT.wpn !== 'gun') FIGHT.en = Math.max(0, FIGHT.en - cost);
  if (FIGHT.wpn === 'gun' && spec.key === 'gun') FIGHT.ammo = Math.max(0, FIGHT.ammo - 1);
  FIGHT.atk.on = true; FIGHT.atk.t = 0; FIGHT.atk.def = spec; FIGHT.atk.hitDone = false; FIGHT.atk.stopT = 0;
  FIGHT.atk.kind = spec.action; FIGHT.atk.action = spec.action; FIGHT.atk.ac++;
  if (typeof sfx === 'function' && spec.key !== 'gun') sfx(spec.action === 'heavy' ? 'swing_heavy' : (spec.action === 'kick' ? 'swing_kick' : 'swing_light'));
  FIGHT.cd = spec.cd;
  if (mpNetActive()) mpSendState();
}
function startGunReload() {
  if (FIGHT.reloadT > 0 || FIGHT.wpn !== 'gun' || FIGHT.dead || FIGHT.downed) return;
  FIGHT.reloadT = GUN_RELOAD; FIGHT.buffer = null;
}
/* ---------- golden revolver: hitscan + tracer/muzzle effects ---------- */
const gunRay = new THREE.Raycaster();
const gunOrigin = new THREE.Vector3(), gunDir = new THREE.Vector3(), gunMuzzle = new THREE.Vector3(), gunPoint = new THREE.Vector3(), gunScratch = new THREE.Vector3();
const gunTracerGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
const gunFx = [];
const muzzleLight = new THREE.PointLight(0xffc46a, 0, 7, 2); scene.add(muzzleLight);
let muzzleT = 0, muzzleStarTex = null;
function getMuzzleStarTex() {
  if (muzzleStarTex) return muzzleStarTex;
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const g = cv.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.translate(64, 64);
  // hot white core + 6 uneven star spikes + side jets
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 34);
  gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.35, 'rgba(255,236,170,0.95)'); gr.addColorStop(1, 'rgba(255,170,60,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 34, 0, Math.PI * 2); g.fill();
  const spikes = [0, 0.55, 1.35, 1.9, 2.6, 3.45, 4.25, 5.05, 5.7];
  for (let i = 0; i < spikes.length; i++) {
    const a = spikes[i], len = (i % 2 ? 40 : 58) * (0.78 + 0.22 * Math.sin(i * 2.3 + 1));
    g.save(); g.rotate(a);
    const lg = g.createLinearGradient(0, 0, len, 0); lg.addColorStop(0, 'rgba(255,250,220,0.98)'); lg.addColorStop(0.45, 'rgba(255,196,90,0.86)'); lg.addColorStop(1, 'rgba(255,110,30,0)');
    g.fillStyle = lg; g.beginPath(); g.moveTo(0, -7); g.lineTo(len, 0); g.lineTo(0, 7); g.closePath(); g.fill();
    g.restore();
  }
  muzzleStarTex = new THREE.CanvasTexture(cv); muzzleStarTex.encoding = THREE.sRGBEncoding;
  return muzzleStarTex;
}
function gunSolidDistance(origin, dir, maxDist) {
  // Meshes only: vendored three Sprite/Line raycast dereferences raycaster.camera and throws with a null
  // camera, so never hand the raycaster a recursive worldRoot walk (runtime sprites may live under it).
  try {
    if (typeof camera !== 'undefined' && camera) gunRay.camera = camera;
    gunRay.set(origin, dir); gunRay.near = 0.06; gunRay.far = maxDist;
    if (typeof worldRoot === 'undefined' || !worldRoot || !worldRoot.children) return maxDist;
    const meshes = [];
    const stack = worldRoot.children.slice();
    while (stack.length) {
      const o = stack.pop();
      if (!o) continue;
      if (o.isMesh) meshes.push(o);
      const ch = o.children;
      if (ch && ch.length) for (let i = 0; i < ch.length; i++) stack.push(ch[i]);
    }
    const hits = gunRay.intersectObjects(meshes, false);
    for (const hit of hits) {
      const o = hit.object; if (!o.isMesh) continue;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      let solid = false;
      for (const m of mats) { const op = m && m.opacity !== undefined ? m.opacity : 1; if (m && (!m.transparent || op >= 0.8)) { solid = true; break; } }
      if (solid) return hit.distance;
    }
  } catch (e) { console.warn('[gun] gunSolidDistance', e); }
  return maxDist;
}
function gunFindTarget(origin, dir, maxDist) {
  const ray = new THREE.Ray(origin, dir); let best = null, bestD = maxDist;
  MP.remotes.forEach((r, id) => {
    if (!r.tgt || r.tgt.dead) return;
    const seated = r.cur.se > 0.5, crouch = r.cur.cr > 0.5;
    const bodyY = r.cur.y + (seated ? 0.70 : (crouch ? 0.58 : 0.93));
    const headY = r.cur.y + (seated ? 1.36 : (crouch ? 1.26 : 1.63));
    for (const [yy, rad] of [[bodyY, 0.40], [headY, 0.22]]) {
      const sphere = new THREE.Sphere(new THREE.Vector3(r.cur.x, yy, r.cur.z), rad);
      const hit = ray.intersectSphere(sphere, new THREE.Vector3());
      if (!hit) continue;
      const d = origin.distanceTo(hit);
      if (d < bestD) { bestD = d; best = { id, point: hit.clone(), dist: d }; }
    }
  });
  return best;
}
function spawnTracer(from, to, color, width = 0.0055) {
  gunScratch.copy(to).sub(from); const len = gunScratch.length(); if (len < 0.02) return;
  const dir = gunScratch.divideScalar(len);
  for (let pass = 0; pass < 2; pass++) {
    const w = pass ? width * 3.4 : width;
    const mat = new THREE.MeshBasicMaterial({ color: pass ? 0xffb44a : color, transparent: true, opacity: pass ? 0.32 : 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    const m = new THREE.Mesh(gunTracerGeo, mat);
    m.position.copy(from).addScaledVector(dir, len * 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    m.scale.set(w, len, w);
    scene.add(m); gunFx.push({ mesh: m, mat, ttl: pass ? 0.16 : 0.13, max: pass ? 0.16 : 0.13, op: pass ? 0.32 : 1 });
  }
}
function gunFxSprite(pos, tex, color, size, ttl, op, add, rot, vy, grow, vx, vz) {
  const mat = new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: op, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false, rotation: rot || 0 });
  const sp = new THREE.Sprite(mat); sp.position.copy(pos); sp.scale.set(size, size, 1); scene.add(sp);
  gunFx.push({ mesh: sp, mat, ttl, max: ttl, op, vy: vy || 0, grow: grow || 0, vx: vx || 0, vz: vz || 0, rotV: rot ? (Math.random() < 0.5 ? -1 : 1) * 3.2 : 0 });
  return sp;
}
function spawnMuzzleFlash(pos, color = 0xffc46a) {
  const st = getMuzzleStarTex();
  // layered flash: white-hot core, large orange star burst, two angled side jets, drifting smoke wisp
  gunFxSprite(pos, st, 0xffffff, 0.34, 0.055, 1, true, Math.random() * 6.28, 0, 0.9);
  gunFxSprite(pos, st, color, 0.78, 0.085, 0.95, true, Math.random() * 6.28, 0, 1.4);
  gunFxSprite(pos, st, 0xff8a2a, 0.52, 0.11, 0.75, true, Math.random() * 6.28, 0.15, 0.8);
  for (let i = 0; i < 2; i++) gunFxSprite(pos, st, 0xffb050, 0.28, 0.075, 0.8, true, Math.random() * 6.28, 0, 0.2);
  const sm = gunFxSprite(pos, dustTex, 0x6b6258, 0.26, 0.42, 0.32, false, Math.random() * 6.28, 0.32, 1.8);
  sm.material.depthWrite = false;
  muzzleLight.position.copy(pos); muzzleLight.color.setHex(color); muzzleLight.intensity = 6.5; muzzleT = 0.085;
}
function updateGunFx(dt) {
  for (let i = gunFx.length - 1; i >= 0; i--) {
    const f = gunFx[i]; f.ttl -= dt;
    if (f.ttl <= 0) { scene.remove(f.mesh); f.mat.dispose(); gunFx.splice(i, 1); }
    else {
      f.mat.opacity = f.op * Math.max(0, f.ttl / f.max);
      if (f.vy || f.vx || f.vz) { f.mesh.position.y += (f.vy || 0) * dt; f.mesh.position.x += (f.vx || 0) * dt; f.mesh.position.z += (f.vz || 0) * dt; }
      if (f.grow) { const tx = f.mesh.scale.x + f.grow * dt; f.mesh.scale.set(tx, tx, 1); }
      if (f.rotV) f.mat.rotation += f.rotV * dt;
    }
  }
  if (muzzleT > 0) { muzzleT -= dt; if (muzzleT <= 0) muzzleLight.intensity = 0; }
}
function fireGun(def) {
  // Clear any stale shot first so a later failure can never resurrect the previous ray (D4 wrapper falls back to camera).
  let shot = null;
  try { if (typeof FIGHT !== 'undefined' && FIGHT) { FIGHT._lastShot = null; def._shot = null; } } catch (e) { }
  // Solid/target probes are defensive: a throw there must never abort tracer/FX/sfx/__gunFire22 (recoil already played).
  const origin = gunOrigin.set(player.x, player.y + eyeH, player.z);
  camera.getWorldDirection(gunDir); gunDir.normalize();
  const maxDist = Math.max(1, def.range || 20);
  let solid = maxDist, target = null, crit = false;
  try { solid = gunSolidDistance(origin, gunDir, maxDist); } catch (e) { console.warn('[gun] solid', e); solid = maxDist; }
  try { target = gunFindTarget(origin, gunDir, Math.min(solid, maxDist)); } catch (e) { console.warn('[gun] target', e); target = null; }
  gunPoint.copy(origin).addScaledVector(gunDir, Math.min(solid, maxDist));
  if (target) { try {
    gunPoint.copy(target.point);
    crit = rollCrit(3, false, !!def.heavy);
    const rdmg = Math.max(1, Math.round(def.dmg * (crit ? COMBOS.critMul : 1)));
    sendFight({ t: 'hit', i: MP.myId, to: target.id, d: rdmg, w: def.key, a: def.action, kb: def.knock * (crit ? COMBOS.critKnock : 1), g: 1, crit: crit ? 1 : 0 });
    FIGHT.hitMark = crit ? 0.34 : 0.24;
    camShake = Math.max(camShake, def.heavy ? 0.46 : 0.30);
    if (crit) {
      playCritSfx();
      showToast('CRITICAL SHOT!', true, true);
      registerComboLand();
      camShake = Math.max(camShake, 0.72);
      if (typeof impactFrame === 'function') impactFrame(0.95);
    }
    FIGHT.hitLog[target.id] = totalT;
    if (typeof spawnHitFx === 'function') spawnHitFx({ x: target.point.x, y: target.point.y, z: target.point.z }, { x: gunDir.x, z: gunDir.z }, { heavy: def.heavy, blocked: false, weapon: 'gun' });
    if (typeof onDealtDamage === 'function') onDealtDamage(def);
  } catch (e) { console.warn('[gun] targetHit', e); } }
  try {
    if (thirdPerson && selfBodyReady) {
      selfBody.userData.parts.handR.getWorldPosition(gunMuzzle);
      gunMuzzle.addScaledVector(gunDir, 0.24);
    } else {
      // high-detail revolver GLB (part_22) carries a 'MuzzleTip' marker at the barrel crown -> spawn FX at the real muzzle
      const mzObj = (viewWeaponMesh && viewWeaponMesh.getObjectByName) ? viewWeaponMesh.getObjectByName('MuzzleTip') : null;
      if (mzObj) {
        mzObj.getWorldPosition(gunMuzzle);
      } else {
        gunMuzzle.copy(camera.position);
        const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
        gunMuzzle.x += rx * 0.14 + gunDir.x * 0.28;
        gunMuzzle.z += rz * 0.14 + gunDir.z * 0.28;
        gunMuzzle.y += -0.10 + gunDir.y * 0.28;
      }
    }
  } catch (e) { console.warn('[gun] muzzle', e); gunMuzzle.copy(origin).addScaledVector(gunDir, 0.3); }
  try { spawnTracer(gunMuzzle, gunPoint, def.color, def.heavy ? 0.007 : 0.0055); } catch (e) { console.warn('[gun] tracer', e); }
  try { spawnMuzzleFlash(gunMuzzle, 0xffc46a); } catch (e) { console.warn('[gun] muzzleFx', e); }
  try { if (typeof window.__gunFire22 === 'function') window.__gunFire22(viewWeaponMesh); } catch (e) { console.warn('[gun] __gunFire22', e); }   // hammer/trigger/cylinder Fire_Cycle clip
  camShake = Math.max(camShake, def.heavy ? 0.46 : 0.30);
  FIGHT.atk.stopT = Math.max(FIGHT.atk.stopT || 0, VM_HITSTOP_GUN);
  if (typeof sfx === 'function') sfx('shot');
  player.pitch = clamp(player.pitch + (def.heavy ? 0.024 : 0.015), pitchLo(), pitchHi());
  // Shot result for wrapper consumers (D4 playerStrike): plain cloned vectors, never sent over the network.
  shot = {
    origin: { x: origin.x, y: origin.y, z: origin.z },
    dir: { x: gunDir.x, y: gunDir.y, z: gunDir.z },
    point: { x: gunPoint.x, y: gunPoint.y, z: gunPoint.z },
    solidDist: solid,
    target: target ? { id: target.id, point: { x: target.point.x, y: target.point.y, z: target.point.z }, dist: target.dist } : null,
    crit: !!crit
  };
  try { def._shot = shot; if (typeof FIGHT !== 'undefined' && FIGHT) FIGHT._lastShot = shot; } catch (e) { console.warn('[gun] shot stash', e); }
  return shot;
}
function remoteGunShot(r, tgt, spec) {
  const pt = tgt.pt || 0, cp = Math.cos(pt);
  gunDir.set(-Math.sin(r.cur.yaw) * cp, Math.sin(pt), -Math.cos(r.cur.yaw) * cp);
  gunOrigin.set(r.cur.x, r.cur.y + 1.45, r.cur.z);
  const dist = gunSolidDistance(gunOrigin, gunDir, 18);
  const muzzle = new THREE.Vector3().copy(gunOrigin).addScaledVector(gunDir, 0.45);
  const end = new THREE.Vector3().copy(gunOrigin).addScaledVector(gunDir, dist);
  spawnTracer(muzzle, end, 0xffd166, 0.005);
  spawnMuzzleFlash(muzzle, 0xffc46a);
  if (typeof sfx === 'function') sfx('shot', 0.45);
}
function doHit(def) {
  if (FIGHT.dead || FIGHT.downed || !roundAllowsFight()) return;
  if (def.key === 'gun') { return fireGun(def); }
  // prop strike hook (part_14_props implements strikeSweep): knock props around the swing arc, even on a whiff
  if (typeof window.__props !== 'undefined' && window.__props && typeof window.__props.strikeSweep === 'function') window.__props.strikeSweep(player.x, player.y + 0.9, player.z, player.yaw, def.range, def.heavy ? 1.6 : 1.0);
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const step = FIGHT.atk.step || 1;
  let any = false, fxDone = false, anyCrit = false, counter = false;
  MP.remotes.forEach((r, id) => {
    if (!r.tgt || r.tgt.dead || r.tgt.dn) return;
    const dx = r.cur.x - player.x, dz = r.cur.z - player.z, d = Math.hypot(dx, dz);
    if (d > def.range + 0.32) return;
    const dot = (dx * fx + dz * fz) / (d || 1e-3);
    if (dot < (d < 0.55 ? 0.2 : 0.55)) return;
    if (Math.abs((r.cur.y + 0.9) - (player.y + 1.2)) > 1.5) return;
    any = true;
    const isCounter = !!(r.atk || (r.tgt.atk === 1));
    const crit = rollCrit(step, isCounter, !!def.heavy);
    if (crit) anyCrit = true; if (isCounter) counter = true;
    // head hit: the crosshair ray passes through the opponent's head sphere
    const headY = (r.cur.y || 0) + (r.cur.cr > 0.5 ? 1.26 : 1.63);
    const eyeY = player.y + (typeof eyeH === 'number' ? eyeH : 1.62);
    const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
    const ax = -Math.sin(player.yaw) * cp, ay = sp, az = -Math.cos(player.yaw) * cp;
    const hx = r.cur.x - player.x, hy = headY - eyeY, hz = r.cur.z - player.z;
    const proj = hx * ax + hy * ay + hz * az;
    let head = false;
    if (proj > 0.05) {
      const ox = hx - ax * proj, oy = hy - ay * proj, oz = hz - az * proj;
      head = Math.hypot(ox, oy, oz) < 0.20;
    }
    const stun = (head && def.heavy && Math.random() < 0.07) ? 2 : 0;
    const dmg = Math.max(1, Math.round(def.dmg * (crit ? COMBOS.critMul : 1) * (head ? 1.25 : 1)));
    const kb = def.knock * (crit ? COMBOS.critKnock : 1);
    if (!fxDone && typeof spawnHitFx === 'function') {
      fxDone = true;
      const dd = d || 1;
      spawnHitFx({ x: r.cur.x - dx / dd * 0.16, y: (r.cur.y || 0) + (head ? 1.58 : 1.32), z: r.cur.z - dz / dd * 0.16 }, { x: dx, z: dz }, { heavy: def.heavy, blocked: false, weapon: def.key });
    }
    sendFight({ t: 'hit', i: MP.myId, to: id, d: dmg, w: def.key, a: def.action, kb, crit: crit ? 1 : 0, head: head ? 1 : 0, stun });
    if (isBleedWeapon(def.key)) {
      if (findBotById(id)) { if (applyBotBleed(id, MP.myId)) noteBleedFx(); }
      else noteBleedFx();
    }
    if (head) showToast('HEAD HIT! +25%', true);
    FIGHT.hitLog[id] = totalT;
  });
  if (any) {
    // plain light hits: lighter camera kick (0.16 -> 0.10) — the big shock is reserved for crits/heavies
    FIGHT.hitMark = anyCrit ? 0.34 : 0.24; camShake = Math.max(camShake, anyCrit ? 0.62 : (def.heavy ? 0.26 : 0.10));
    // micro-hitstop (local attack timeline only) + view-model recoil kick on the landing frame
    FIGHT.atk.stopT = Math.max(FIGHT.atk.stopT || 0, anyCrit ? 0.05 : (def.heavy ? VM_HITSTOP_HEAVY : VM_HITSTOP_MELEE));
    vmPlay('impact', VM_IMPACT_DUR, def.heavy ? 1 : 0.62);
    if (typeof sfx === 'function') sfx(anyCrit ? 'impact' : 'hit');
    registerComboLand();
    if (anyCrit) {
      playCritSfx();
      showToast('CRITICAL HIT!' + (counter ? ' · COUNTER' : ''), true, true);
    }
    // impact frame: crits and heavy hits only. The old free "every 3rd combo hit" trigger fired on every combo
    // finisher even without a crit (too frequent); a plain light step-3 hit now only flashes when it crits.
    if ((anyCrit || def.heavy) && typeof maybeImpactFrame === 'function') maybeImpactFrame(anyCrit ? 1 : 0.88);
    if (typeof onDealtDamage === 'function') onDealtDamage(def);
    if (typeof onMeleeLand === 'function') onMeleeLand(def);
  }
}
function killSelf() {
  clearLocalBleed();
  FIGHT.dead = true; FIGHT.deadAt = totalT; FIGHT.atk.on = false; FIGHT.wpn = ''; FIGHT.ammo = 0; FIGHT.reloadT = 0; refreshViewWeapon();
  if (seated) standUp();
  if (mpNetActive()) mpSendState();
}
function applyHit(d) {
  if (FIGHT.dead || FIGHT.downed || !roundAllowsFight()) return;
  if (FIGHT.round && (FIGHT.round.st === 'countdown' || FIGHT.round.st === 'ended')) return;
  // a thrown prop can arrive twice (victim-local simulation + the thrower's hit report): apply once
  if (d.w === 'prop') { if (FIGHT.propHitT > 0) return; FIGHT.propHitT = 0.45; }
  if (MOVE.invuln > 0) return;                        // roll i-frames (victim-authoritative)
  let dmg = Math.max(1, Math.min(220, +d.d || 10));
  if (d.head) dmg = Math.round(dmg * 1.25);           // head hits hurt 25% more
  const action = d.a || 'light';
  const atk = MP.remotes.get(d.i);
  let blocked = false;
  if (MOVE.blocking && MOVE.guardBreak <= 0) {
    let front = true;
    if (atk) {
      const dx = atk.cur.x - player.x, dz = atk.cur.z - player.z;
      const L = Math.hypot(dx, dz) || 1;
      const dot = (dx * (-Math.sin(player.yaw)) + dz * (-Math.cos(player.yaw))) / L;
      front = dot > -0.15;
    }
    if (front) {
      blocked = true;
      dmg *= action === 'heavy' ? 0.45 : (action === 'kick' ? 0.35 : 0.22);
      if (typeof blockChipMul === 'function') dmg *= blockChipMul();
      dmg = Math.max(1, dmg);
      if (action === 'heavy') { MOVE.guardBreak = 0.50; camShake = Math.max(camShake, 0.5); }
    }
  }
  if (typeof sfx === 'function') { if (blocked) sfx(action === 'heavy' ? 'guardbreak' : 'block'); else sfx('hurt'); }
  FIGHT.hp = Math.max(0, FIGHT.hp - Math.round(dmg)); FIGHT.hitCount++;
  if (!blocked && FIGHT.hp > 0 && isBleedWeapon(d.w)) { applyLocalBleed(d.i); noteBleedFx(); }
  FIGHT.hitFlash = blocked ? 0.55 : 1; camShake = Math.max(camShake, blocked ? 0.35 : 0.75 + (action === 'heavy' ? 0.3 : 0));
  // first-person flinch / guard push-back on the view model
  if (blocked) vmPlay('guardhit', VM_GUARDHIT_DUR + (action === 'heavy' ? 0.06 : 0), action === 'heavy' ? 1.25 : 0.85);
  else vmPlay('flinch', VM_FLINCH_DUR + (action === 'heavy' ? 0.06 : 0), action === 'heavy' ? 1.3 : 1);
  {
    const hdir = atk ? { x: player.x - atk.cur.x, z: player.z - atk.cur.z } : null;
    if (typeof spawnHitFx === 'function') spawnHitFx({ x: player.x - Math.sin(player.yaw) * 0.22, y: player.y + 1.32, z: player.z - Math.cos(player.yaw) * 0.22 }, hdir, { heavy: action === 'heavy', blocked, weapon: d.w || '' });
    // heavy impact frame only when the crit block below won't already fire one (avoids a double reset on crit heavies)
    if (!blocked && action === 'heavy' && !d.crit && d.w && d.w !== 'gun' && typeof maybeImpactFrame === 'function') maybeImpactFrame(0.95);
  }
  if (atk && !blocked) {
    const dx = player.x - atk.cur.x, dz = player.z - atk.cur.z, L = Math.hypot(dx, dz) || 1;
    const kb = Math.max(1.2, Math.min(6.5, +d.kb || 2.2));
    player.vx += dx / L * kb; player.vz += dz / L * kb;
  }
  if (d.crit) { showToast('CRITICAL HIT!', true, true); playCritSfx(); camShake = Math.max(camShake, 0.75); if (typeof maybeImpactFrame === 'function') maybeImpactFrame(0.92); }
  if (d.stun) {
    // heavy head hit stun: 2 s where the victim cannot move, block, roll or attack
    MOVE.stunT = Math.max(MOVE.stunT, +d.stun || 2);
    FIGHT.atk.on = false; MOVE.blocking = false; MOVE.rollT = 0;
    showToast('STUNNED!', true);
  }
  if (FIGHT.hp <= 0) {
    const hostile = d.i && d.i !== MP.myId;
    if ((mpNetActive() || (typeof botHostActive === 'function' && botHostActive())) && FIGHT.round.st === 'live' && !blocked && hostile) enterDowned(d.i);
    else { killSelf(); if (typeof sfx === 'function') sfx('ko'); }
  }
  if (mpNetActive()) mpSendState();
}

/* ---------- HUD (banner, HP bars, own card, hit flash, hit marker) ---------- */
(function injectBleedStyle() {
  if (typeof document === 'undefined' || document.getElementById('bleed-style')) return;
  const st = document.createElement('style'); st.id = 'bleed-style';
  st.textContent =
    '#bleed-ind{position:absolute;left:50%;top:96px;transform:translateX(-50%);display:none;align-items:center;gap:7px;padding:5px 12px;border-radius:999px;background:rgba(40,4,8,.8);border:1px solid rgba(255,90,104,.7);color:#ffd7da;font:800 10px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.18em;text-shadow:0 1px 2px rgba(0,0,0,.85);box-shadow:0 0 18px rgba(255,40,60,.24);pointer-events:none;z-index:6}' +
    '#bleed-ind.on{display:flex}' +
    '#bleed-ind i{width:8px;height:10px;border-radius:50% 50% 50% 50% / 62% 62% 38% 38%;background:#ff3348;box-shadow:0 0 6px #ff2a40;display:inline-block}' +
    '#bleed-ind span{font:800 10px/1 Consolas,"Segoe UI",monospace;letter-spacing:.06em;color:#ff9aa6;min-width:30px;text-align:right}' +
    '#bleed-tag{position:absolute;left:50%;top:calc(50% + 38px);transform:translate(-50%,4px);font:900 11px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.24em;color:#ff5a6a;text-shadow:0 0 12px rgba(255,40,60,.6),0 2px 4px rgba(0,0,0,.9);opacity:0;pointer-events:none;transition:opacity .12s,transform .12s;z-index:6}' +
    '#bleed-tag.on{opacity:1;transform:translate(-50%,0)}' +
    '.hpbleed{font:800 8px/1 Consolas,"Segoe UI",monospace;letter-spacing:.1em;color:#ff6a78;margin-left:4px;padding:1px 4px;border:1px solid rgba(255,90,104,.55);border-radius:999px;vertical-align:middle}' +
    'body.mobile #bleed-ind{top:calc(96px + env(safe-area-inset-top,0px))}' +
    'body.re-theme #bleed-ind,body.re-theme #bleed-tag{color:#fff !important;background:#000 !important;border-color:#fff !important;box-shadow:none !important;text-shadow:none !important;font-family:Consolas,"Courier New",monospace !important}' +
    'body.re-theme #bleed-ind i{background:#fff !important;box-shadow:none !important}' +
    'body.re-theme .hpbleed{color:#fff !important;border-color:#fff !important}';
  (document.head || document.documentElement).appendChild(st);
})();
const fightEl = document.createElement('div'); fightEl.id = 'fight';
fightEl.innerHTML = `
  <div id="banner"><div id="banner-main"></div><div id="banner-sub"></div></div>
  <div id="hpbars"></div>
  <div id="bleed-ind"><i></i>BLEEDING <span id="bleed-ind-t">0.0s</span></div>
  <div id="bleed-tag">BLEED</div>
  <div id="selfcard"><div class="sc-top"><span id="selfname">YOU</span><span class="sc-wpn"><span id="selfwpn">FISTS</span><span id="selfammo"></span></span></div><div class="hpbar"><i id="selfbar"></i></div><div class="sc-en"><span>ENERGY</span><div class="enbar"><i id="selfen"></i></div></div><div class="sc-act"><span id="selfact">READY</span><span id="selfroll">${IS_MOBILE ? 'DODGE' : 'X DODGE'}</span></div></div>`;
ui.appendChild(fightEl);
const dmgEl = document.createElement('div'); dmgEl.id = 'dmgflash'; ui.appendChild(dmgEl);
const hmEl = document.createElement('div'); hmEl.id = 'hitmark'; ui.appendChild(hmEl);
const finishBarEl = document.createElement('div'); finishBarEl.id = 'finishbar';
finishBarEl.innerHTML = '<span class="fb-t">FINISHER</span><button data-f="0">1 · BRUTAL</button><button data-f="1">2 · HUMILIATING</button><button data-f="2">3 · THEATRICAL</button>';
ui.appendChild(finishBarEl);
finishBarEl.addEventListener('pointerdown', e => { const b = e.target.closest ? e.target.closest('button') : null; if (!b) return; e.stopPropagation(); e.preventDefault(); chooseFinisher(+b.dataset.f); });
addEventListener('keydown', e => {
  if (window.__uiTyping && window.__uiTyping(e)) return;
  if (document.body.classList.contains('modal-open')) return;
  const F = FIGHT.finisher; if (!F || !F.offer) return;
  if (e.code === 'Digit1' || e.code === 'Numpad1') { chooseFinisher(0); e.stopImmediatePropagation(); e.preventDefault(); }
  else if (e.code === 'Digit2' || e.code === 'Numpad2') { chooseFinisher(1); e.stopImmediatePropagation(); e.preventDefault(); }
  else if (e.code === 'Digit3' || e.code === 'Numpad3') { chooseFinisher(2); e.stopImmediatePropagation(); e.preventDefault(); }
}, true);
let hpHtmlT = 0, hpSig = '', bannerCache = '';
/* cached HUD element handles: no getElementById / querySelector walk per frame */
const HUD = {
  dmg: dmgEl, hm: hmEl, finishbar: finishBarEl,
  selfbar: document.getElementById('selfbar'), selfen: document.getElementById('selfen'), selfcard: document.getElementById('selfcard'),
  selfwpn: document.getElementById('selfwpn'), selfammo: document.getElementById('selfammo'), selfact: document.getElementById('selfact'),
  selfroll: document.getElementById('selfroll'), banner: document.getElementById('banner'), bannerMain: document.getElementById('banner-main'),
  bannerSub: document.getElementById('banner-sub'), hpbars: document.getElementById('hpbars'),
  bleedInd: document.getElementById('bleed-ind'), bleedIndT: document.getElementById('bleed-ind-t'), bleedTag: document.getElementById('bleed-tag')
};
const HUDST = { dmg: '', hm: '', sbW: '', sbC: '', seW: '', seC: '', ammoD: '', hpList: [], bleedOn: false, bleedTxt: '', bleedTagOn: false };
function updateFightUI(dt) {
  const R = FIGHT.round, net = mpNetActive() || (typeof botHostActive === 'function' && botHostActive());
  // hit flash + marker (only touch the DOM when the value really changed)
  const dmgOp = Math.min(0.85, FIGHT.hitFlash * 0.8).toFixed(3);
  if (dmgOp !== HUDST.dmg) { HUDST.dmg = dmgOp; HUD.dmg.style.opacity = dmgOp; }
  const hmOp = FIGHT.hitMark > 0 ? Math.min(1, FIGHT.hitMark / 0.12).toFixed(2) : '0';
  if (hmOp !== HUDST.hm) { HUDST.hm = hmOp; HUD.hm.style.opacity = hmOp; }
  // own card
  const hpPc = Math.max(0, Math.min(100, FIGHT.hp / maxHpVal() * 100));
  const sbW = hpPc + '%', sbC = hpPc > 55 ? '#ffffff' : hpPc > 25 ? '#c0c0c0' : '#8f8f8f';
  if (sbW !== HUDST.sbW) { HUDST.sbW = sbW; HUD.selfbar.style.width = sbW; }
  if (sbC !== HUDST.sbC) { HUDST.sbC = sbC; HUD.selfbar.style.background = sbC; }
  const seW = FIGHT.en + '%', seC = FIGHT.en > 35 ? '#d0d0d0' : FIGHT.en > 15 ? '#a8a8a8' : '#7d7d7d';
  if (seW !== HUDST.seW) { HUDST.seW = seW; HUD.selfen.style.width = seW; }
  if (seC !== HUDST.seC) { HUDST.seC = seC; HUD.selfen.style.background = seC; }
  HUD.selfcard.classList.toggle('tired', FIGHT.noEnT > 0 || FIGHT.en < 18);
  const wDef = FIGHT.wpn ? WEAPONS[FIGHT.wpn] : null;
  const wpnName = wDef ? wDef.name : 'FISTS';
  if (HUD.selfwpn.textContent !== wpnName) HUD.selfwpn.textContent = wpnName;
  HUD.selfwpn.classList.toggle('rare', !!(wDef && wDef.rare));
  const ammoTxt = wDef && wDef.ammo ? (FIGHT.wpn === 'gun' && FIGHT.reloadT > 0 ? 'RELOAD' : (FIGHT.wpn === 'gun' ? String(FIGHT.ammo) : String(FIGHT.ammo))) : '';
  if (HUD.selfammo.textContent !== ammoTxt) HUD.selfammo.textContent = ammoTxt;
  const ammoD = ammoTxt ? 'inline-flex' : 'none';
  if (ammoD !== HUDST.ammoD) { HUDST.ammoD = ammoD; HUD.selfammo.style.display = ammoD; }
  let act = 'READY';
  if (FIGHT.reloadT > 0) act = 'RELOADING';
  else if (MOVE.rollT > 0) act = 'DODGE';
  else if (MOVE.guardBreak > 0) act = 'GUARD BROKEN';
  else if (MOVE.blocking) act = 'BLOCK';
  else if (FIGHT.atk.on) act = FIGHT.atk.action === 'heavy' ? 'HEAVY' : (FIGHT.atk.action === 'kick' ? 'KICK' : 'LIGHT');
  else if (FIGHT.noEnT > 0) act = 'NO ENERGY';
  if (HUD.selfact.textContent !== act) HUD.selfact.textContent = act;
  const rollRem = Math.max(0, MOVE.rollCd - MOVE.rollT);   // remaining post-roll cooldown only (not inflated during the roll itself)
  const rollTxt = MOVE.rollT > 0 ? 'ROLLING' : (rollRem > 0.02 ? 'ROLL ' + rollRem.toFixed(1) : (IS_MOBILE ? 'DODGE' : 'X DODGE'));
  if (HUD.selfroll.textContent !== rollTxt) HUD.selfroll.textContent = rollTxt;
  HUD.selfcard.classList.toggle('guard', MOVE.blocking);
  HUD.selfcard.classList.toggle('broken', MOVE.guardBreak > 0);
  // bleed indicator (local victim) + brief BLEED tag when bleed lands / ticks
  const bon = FIGHT.bleed.t > 0 && !FIGHT.dead && !FIGHT.downed;
  if (HUDST.bleedOn !== bon) { HUDST.bleedOn = bon; HUD.bleedInd.classList.toggle('on', bon); }
  if (bon) { const bt = FIGHT.bleed.t.toFixed(1) + 's'; if (bt !== HUDST.bleedTxt) { HUDST.bleedTxt = bt; HUD.bleedIndT.textContent = bt; } }
  const btag = FIGHT.bleedTagT > 0;
  if (HUDST.bleedTagOn !== btag) { HUDST.bleedTagOn = btag; HUD.bleedTag.classList.toggle('on', btag); }
  // finisher chooser buttons visibility
  { const on = !!(FIGHT.finisher && FIGHT.finisher.offer); if (HUD.finishbar.classList.contains('show') !== on) HUD.finishbar.classList.toggle('show', on); }
  // banner
  let main = '', sub = '';
  if (net) {
    if (FIGHT.finisher && FIGHT.finisher.cut) { main = FINISHERS[Math.max(0, Math.min(2, FIGHT.finisher.style | 0))].name; sub = 'FINISHER'; }
    else if (FIGHT.downed) { main = 'DOWNED'; sub = (FIGHT.finisher && FIGHT.finisher.incoming) ? 'FINISHER INCOMING…' : 'WAITING FOR THE FINISHER…'; }
    else if (FIGHT.finisher && FIGHT.finisher.offer) { main = ''; sub = 'CHOOSE FINISHER · [1] BRUTAL  [2] HUMILIATING  [3] THEATRICAL  · ' + Math.max(0, Math.ceil(6 - FIGHT.finisher.t)) + 's'; }
    else if (R.st === 'countdown') { main = String(Math.max(1, Math.ceil(R.t))); sub = 'GET READY · ' + String(R.room || 'BEDROOM').toUpperCase(); }
    else if (R.st === 'live') {
      if (FIGHT.dead) { main = 'ELIMINATED'; sub = 'WAITING FOR NEXT ROUND'; }
      else if (!R.wpnSpawned) { sub = 'FISTS ONLY · WEAPONS IN ' + Math.max(0, Math.ceil(8 - R.t)) + 's'; }
      else { sub = R.t < 12.5 ? 'WEAPONS ARE IN — GRAB ONE!' : 'FIGHT!'; }
    } else if (R.st === 'ended') {
      const w = R.winner;
      main = w ? (w.i === MP.myId ? 'YOU WIN!' : String(w.n || 'PLAYER').toUpperCase() + ' WINS') : 'DRAW';
      sub = 'NEXT ROUND IN ' + Math.max(0, Math.ceil(R.t));
    } else if (R.st === 'free') {
      const hostNow = MP.isHost || (typeof botHostActive === 'function' && botHostActive());
      if (FIGHT.dead) { main = 'KNOCKED OUT'; sub = 'RESPAWNING…'; }
      else { main = ''; sub = MATCH.started ? 'NEXT ROUND SOON…' : ''; }
    } else { sub = ''; }
  } else {
    if (FIGHT.dead || FIGHT.downed) { main = 'KNOCKED OUT'; sub = IS_MOBILE ? 'TAP RESET' : 'PRESS R TO RESET'; }
  }
  { const ko = !!(FIGHT.dead || FIGHT.downed); if (document.body.classList.contains('ko') !== ko) document.body.classList.toggle('ko', ko); }
  const cache = main + '|' + sub;
  if (cache !== bannerCache) {
    bannerCache = cache;
    HUD.bannerMain.textContent = main; HUD.bannerSub.textContent = sub;
    HUD.banner.className = main ? (R.st === 'countdown' ? 'big num' : 'big') : (sub ? 'small' : '');
  }
  // HP bars for everyone (throttled)
  hpHtmlT -= dt; if (hpHtmlT > 0) return; hpHtmlT = 0.12;
  if (!net) { if (hpHtmlT > 0) hpHtmlT = 0; }
  // top-center hpbars only in a match with someone
  if (!net || !MP.remotes || !MP.remotes.size) { if (HUD.hpbars) HUD.hpbars.innerHTML = ''; return; }
  const selfBleed = FIGHT.bleed.t > 0 && !FIGHT.dead && !FIGHT.downed;
  const list = [{ id: MP.myId || 'me', n: MP.name || 'You', c: MP.color, hp: FIGHT.hp, dead: FIGHT.dead, me: true, bleed: selfBleed }];
  MP.remotes.forEach((r, id) => list.push({ id, n: r.name || 'Player', c: r.color, hp: r.tgt ? r.tgt.hp : maxHpVal(), dead: r.tgt ? r.tgt.dead : false, bleed: FIGHT.botBleeds.has(id) }));
  const sig = list.map(p => p.id + ':' + Math.round(p.hp) + (p.dead ? 'D' : '') + (p.bleed ? 'B' : '')).join('|') + (MP.name || '');
  if (sig !== hpSig) {
    hpSig = sig;
    const cards = list.map(p => {
      const col = '#ffffff';
      const pc = Math.max(0, Math.min(100, p.hp / maxHpVal() * 100));
      const bc = pc > 55 ? '#ffffff' : pc > 25 ? '#c0c0c0' : '#8a8a8a';
      return '<div class="hpc' + (p.dead ? ' dead' : '') + (p.me ? ' me' : '') + '" style="--pc:' + col + '"><div class="hpn"><i style="background:' + col + '"></i><span class="hpname">' + String(p.n).slice(0, 12) + (p.dead ? ' ☠' : '') + '</span>' + (p.bleed ? '<em class="hpbleed">BLEED</em>' : '') + '<span class="hpnum">' + Math.max(0, Math.round(p.hp)) + '</span></div><div class="hpbar"><i style="width:' + pc + '%;background:' + bc + '"></i></div></div>';
    });
    HUD.hpbars.innerHTML = cards.length === 2 ? cards[0] + '<div class="vs">VS</div>' + cards[1] : cards.join('');
  }
}
function hex6(n) { return '#' + ((n | 0) & 0xffffff).toString(16).padStart(6, '0'); }

/* ---------- downed / finisher flow ---------- */
function updateFinisher(dt) {
  const R = FIGHT.round;
  const F = FIGHT.finisher;
  if (F && F.cut) return;   // synced cutscene running: lifecycle (events, kill beat, camera, end) is driven by finApply
  if (FIGHT.downed) {
    if (F && F.incoming) {
      F.t += dt;
      if (F.t >= 0.95) { F.t = 0; killSelf(); }        // legacy single-beat incoming finisher
    } else if (!FIGHT.dead && totalT - FIGHT.downT > 6.5) {
      killSelf();   // timeout fallback: rounds never stall
    }
    return;
  }
  if (F && F.offer) {
    F.t += dt;
    const r = MP.remotes.get(F.victim);
    const alive = !!(r && r.tgt && r.tgt.dn && !r.tgt.dead);
    if (!alive) { FIGHT.finisher = null; return; }
    if (F.t > 6) chooseFinisher(Math.floor(Math.random() * 3));
    return;
  }
  if (F && F.active) { F.animT = Math.max(0, F.animT - dt); if (F.animT <= 0) FIGHT.finisher = null; return; }   // legacy beat
  if (R.st !== 'live' || !FIGHT.finisher) {
    if (R.st !== 'live') return;
    MP.remotes.forEach((r, id) => {
      if (FIGHT.finisher) return;
      if (!r.tgt || !r.tgt.dn || r.tgt.dead) return;
      const by = FIGHT.hitLog[id];
      if (by !== undefined && totalT - by < 4.0) {
        FIGHT.finisher = { offer: true, victim: id, style: 0, t: 0, active: false, animT: 0, animStyle: 0, victimName: r.name || 'PLAYER' };
        if (typeof sfx === 'function') sfx('pickup', 0.7);
      }
    });
  }
}
/* ---------- per-frame combat tick ---------- */
frameHooks.push((dt) => {
  const R = FIGHT.round, net = mpNetActive();
  syncSimWeapons();
  const simOn = SIM_WPN.on;
  // combo decay + buffered follow-up attacks
  if (FIGHT.comboT > 0) { FIGHT.comboT = Math.max(0, FIGHT.comboT - dt); if (FIGHT.comboT <= 0) FIGHT.comboN = 0; }
  if (FIGHT.comboShow > 0) FIGHT.comboShow = Math.max(0, FIGHT.comboShow - dt);
  if (FIGHT.buffer) {
    FIGHT.buffer.t -= dt;
    if (FIGHT.buffer.t <= 0) FIGHT.buffer = null;
    else if (!FIGHT.atk.on && FIGHT.cd <= 0 && !FIGHT.dead && !FIGHT.downed && !(FIGHT.finisher && (FIGHT.finisher.active || FIGHT.finisher.cut))) { const b = FIGHT.buffer; FIGHT.buffer = null; triggerAttack(b.action); }
  }
  updateFinisher(dt);
  FIGHT.bleedTagT = Math.max(0, FIGHT.bleedTagT - dt);
  tickLocalBleed(dt);
  tickBotBleeds(dt);
  FIGHT.cd = Math.max(0, FIGHT.cd - dt);
  FIGHT.throwCd = Math.max(0, FIGHT.throwCd - dt);
  updateThrownWeapons(dt);
  if (FIGHT.propHitT > 0) FIGHT.propHitT = Math.max(0, FIGHT.propHitT - dt);
  FIGHT.hitFlash = Math.max(0, FIGHT.hitFlash - dt * 2.2);
  FIGHT.hitMark = Math.max(0, FIGHT.hitMark - dt);
  FIGHT.noEnT = Math.max(0, FIGHT.noEnT - dt);
  if (!FIGHT.dead && !FIGHT.atk.on && !MOVE.blocking && MOVE.rollT <= 0 && MOVE.guardBreak <= 0) {
    FIGHT.en = Math.min(ENERGY.max, FIGHT.en + dt * ENERGY.regen * (typeof enRegenMul === 'function' ? enRegenMul() : 1));
  }
  // own death fall
  FIGHT.deathK = Math.min(1, Math.max(0, FIGHT.deathK + (FIGHT.dead ? dt * 3.2 : -dt * 6)));
  if (typeof selfBody !== 'undefined' && !(FIGHT.finisher && FIGHT.finisher.cut && finSelfRole())) { const dk = FIGHT.deathK * FIGHT.deathK * (3 - 2 * FIGHT.deathK); selfBody.rotation.x = 1.45 * dk; }
  // own attack timeline
  const atk = FIGHT.atk;
  if (atk.on) {
    if (atk.stopT > 0) { atk.stopT = Math.max(0, atk.stopT - dt); }   // micro-hitstop: freezes only this attack timeline
    else {
      atk.t += dt;
      if (!atk.hitDone && atk.t >= atk.def.hitT) { atk.hitDone = true; doHit(atk.def); }
      if (atk.t >= atk.def.dur) atk.on = false;
    }
  }
  updateGunFx(dt);
  // revolver auto reload: 1 s cylinder swap when empty (bullets are unlimited)
  if (FIGHT.reloadT > 0) {
    FIGHT.reloadT = Math.max(0, FIGHT.reloadT - dt);
    if (FIGHT.reloadT <= 0 && FIGHT.wpn === 'gun') { FIGHT.ammo = GUN_MAG; try { if (typeof sfx === 'function') sfx('pickup', 0.3); } catch (e) { } if (mpNetActive()) mpSendState(); }
  } else if (!atk.on && FIGHT.wpn === 'gun' && FIGHT.ammo <= 0 && !FIGHT.dead && !FIGHT.downed) {
    startGunReload();
  }
  { const _cls = (FIGHT.wpn === 'gun' ? 1 : 0) | (MOVE.blocking ? 2 : 0) | (MOVE.rollT > 0 ? 4 : 0); if (window.__bodyClsSig !== _cls) { window.__bodyClsSig = _cls; document.body.classList.toggle('gun', !!(FIGHT.wpn === 'gun')); document.body.classList.toggle('blocking', !!MOVE.blocking); document.body.classList.toggle('rolling', MOVE.rollT > 0); } }
  // weapon pickup (walk over it) — never while SIM mode is active
  if (!simOn && !FIGHT.dead && !FIGHT.wpn && player.y < 0.4 && FIGHT.weapons.size && !(FIGHT.finisher && FIGHT.finisher.cut)) {
    FIGHT.weapons.forEach((w, k) => {
      if (FIGHT.wpn) return;
      if (w.pickT > 0) return;
      if (Math.hypot(player.x - w.x, player.z - w.z) < 0.55) {
        FIGHT.wpn = k; FIGHT.ammo = (typeof w.ammo === 'number') ? w.ammo : (WEAPONS[k].ammo || 0); FIGHT.reloadT = 0; refreshViewWeapon(); removeWeaponModel(k);
        if (typeof sfx === 'function') sfx('pickup');
        sendFight({ t: 'take', k, by: MP.myId });
        FIGHT.hitMark = 0.3;
      }
    });
  }
  // world pickup animation (skipped while hidden in SIM mode)
  if (!simOn) FIGHT.weapons.forEach(w => {
    if (w.g.visible === false) w.g.visible = true;
    if (w.pickT > 0) w.pickT = Math.max(0, w.pickT - dt);
    w.ph += dt; w.tag.position.y = (w.tagY || 0.66) + Math.sin(w.ph * 2.2) * 0.035;
    w.holder.rotation.y += dt * 1.1;
    const s = 1 + Math.sin(w.ph * 3.1) * 0.06; w.ring.scale.set(s, s, 1);
    if (w.halo) { const hs = 1.3 + Math.sin(w.ph * 2.6) * 0.16; w.halo.scale.set(hs, hs, 1); }
  });
  // view model: phased/eased keyframe clips evaluated on the camera-attached rig
  refreshViewWeapon();
  vmTick(dt, atk);
  // finisher cutscene: beats, kill, cinematic camera and release (shares the timeline advanced by part_05)
  finApply(dt);
  // own third-person combat animation is handled by the unified poseCharacter clips in part_05
  // free-roam respawn: no round end, just get back up at a spread floor spot
  if (R.st === 'free') {
    if (FIGHT.dead) {
      MATCH.freeDeadT += dt;
      if (MATCH.freeDeadT > 2.2) {
        MATCH.freeDeadT = 0;
        resetSelf();
        const sp = FREE_SPOTS[Math.floor(Math.random() * FREE_SPOTS.length)];
        teleportPlayer(sp[0], sp[1], Math.random() * Math.PI * 2);
        if (mpNetActive()) mpSendState();
      }
    } else MATCH.freeDeadT = 0;
  } else MATCH.freeDeadT = 0;
  // round manager (host authoritative)
  if (MP.isHost || (typeof botHostActive === 'function' && botHostActive())) {
    const n = 1 + mpOpenConns() + (typeof botCount === 'function' ? botCount() : 0);
    const changed = R.nPlayers !== n; R.nPlayers = n;
    if (n < 2) { if (R.st !== 'idle') hostSetRound('idle'); }
    else if (!MATCH.started) {
      // manual start: everyone hangs out in free roam until the host presses START MATCH
      if (R.st !== 'free') { hostSetRound('free', { room: R.room || 'bedroom' }); hostFreeInitial(); }
      else { hostFreeTick(dt); if (changed && mpNetActive() && MP.isHost) { const list = []; FIGHT.weapons.forEach((w, k) => list.push({ k, x: w.x, z: w.z, a: w.ammo, dl: w.pickT > 0 ? +w.pickT.toFixed(2) : 0 })); mpRelay({ t: 'wpn', list }, null); } }
    }
    else if (R.st === 'idle' || R.st === 'free') { hostStartCountdown(); }
    else if (R.st === 'countdown') { R.t -= dt; if (R.t <= 0) hostSetRound('live'); }
    else if (R.st === 'live') {
      R.t += dt;
      if (R.t >= 8 && !R.wpnSpawned) hostSpawnWeapons();
      const dead = []; if (FIGHT.dead) dead.push(MP.myId);
      MP.remotes.forEach((r, id) => { if (r.tgt && r.tgt.dead) dead.push(id); });
      if (dead.length) {
        const wid = R.order.find(id => !dead.includes(id)) || null;
        const wname = wid === MP.myId ? MP.name : (MP.remotes.get(wid) || {}).name || 'Player';
        hostSetRound('ended', { winner: wid ? { i: wid, n: wname } : null });
      }
    }
    else if (R.st === 'ended') { R.t -= dt; if (R.t <= 0) hostStartCountdown(); }
  } else {
    if (R.st === 'countdown' || R.st === 'ended') R.t = Math.max(0, R.t - dt);
    else if (R.st === 'live') R.t += dt;
  }
  updateFightUI(dt);
});

/* ---------- R: revive when dead and put the player back at the spawn of the current round room ---------- */
function reviveAtSpawn() {
  if (!FIGHT.dead && !FIGHT.downed) return false;
  if (typeof window !== 'undefined') {
    if (window.__cutscene && window.__cutscene.active) return false;
    const bs = window.__bossStage; if (bs && bs.active) return false;
    const ds = window.__d4Stage; if (ds && ds.active) return false;
  }
  const R = FIGHT.round;
  const room = (R && SPAWN_ROOMS[R.room]) ? R.room : 'bedroom';
  const set = SPAWN_ROOMS[room] || SPAWN_ROOMS.bedroom;
  const oi = (R && R.order) ? R.order.indexOf(MP.myId) : -1;
  const sp = set[(oi >= 0 ? oi : 0) % set.length];
  resetSelf();
  teleportPlayer(sp[0], sp[1], sp[2] || 0);
  if (typeof sfx === 'function') sfx('pickup', 0.6);
  if (mpNetActive()) mpSendState();
  if (typeof showToast === 'function') showToast('REVIVED', false);
  return true;
}
addEventListener('keydown', e => {
  if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (window.__uiTyping && window.__uiTyping(e)) return;
  if (document.body.classList.contains('modal-open')) return;
  if (window.__d4Stage && window.__d4Stage.active) return;
  if (reviveAtSpawn()) e.preventDefault();
});

/* ---------- ROOM panel: START MATCH / FREE ROAM buttons ---------- */
(function initMatchButtons() {
  const anchor = document.getElementById('mp-customize');
  if (!anchor) return;
  const row = anchor.closest('.mp-row');
  if (row) row.insertAdjacentHTML('afterend', '<div class="mp-row"><button id="mp-startmatch" class="mp-half">START MATCH</button><button id="mp-endmatch" class="mp-half">FREE ROAM</button></div>');
  const sb = document.getElementById('mp-startmatch'), eb = document.getElementById('mp-endmatch');
  if (sb) sb.addEventListener('click', e => { e.stopPropagation(); startMatch(); });
  if (eb) eb.addEventListener('click', e => { e.stopPropagation(); endMatch(); });
})();

window.__fight = {
  vm: { clips: VM_CLIPS, state: VM, play: vmPlay, eval: vmEval, channels: VM_CH, rest: VM_REST, block: VM_BLOCK, out: vmOut, tick: vmTick },
  fin: { cuts: FIN_CUT, lead: FIN_LEAD, tail: FIN_TAIL, advance: finAdvance, apply: finApply, beginAtt: finBeginCutAtt, beginVic: finBeginCutVic, abort: finCutAbort, selfRole: finSelfRole, remoteRole: finRemoteRole, evalAtt: finEvalAtt, evalVic: finEvalVic, k: finCutK, grip: (typeof WPN_GRIP !== 'undefined') ? WPN_GRIP : null, viewGrip: VIEW_GRIP,
    state: () => { const F = FIGHT.finisher; return F && F.cut ? { cut: true, role: finSelfRole(), style: F.style | 0, ct: +F.ct.toFixed(3), dur: F.dur, kill: F.kill, killed: !!F.killed, ev: F.ev, att: F.att, victim: F.victim, active: !!F.active, incoming: !!F.incoming } : null; } },
  WEAPONS, PUNCH, ACTIONS, FIGHT, MATCH, SPAWN_ROOMS, ROOM_WSPOTS, FREE_SPOTS, COMBOS, FINISHERS, THROWN, BLEED, isBleedWeapon, attack: triggerAttack, roll: startRoll, applyHit, killSelf, resetSelf, reviveAtSpawn, hostSpawnWeapons, setWeapons, attackSpec, pickDropKey, showToast, startMatch, endMatch, hostStartCountdown, hostFreeInitial, chooseFinisher, enterDowned, onFinishMsg,
  dropWeapon, throwWeapon,
  viewMesh: () => viewWeaponMesh,   // debug: current first-person view-model group (part_22 revolver clone when loaded)
  state: () => ({ hp: FIGHT.hp, dead: FIGHT.dead, wpn: FIGHT.wpn, ammo: FIGHT.ammo, throwCd: +FIGHT.throwCd.toFixed(2), thrown: THROWN.length, thrownActive: THROWN.map(t => ({ k: t.k, x: +t.x.toFixed(2), y: +t.y.toFixed(2), z: +t.z.toFixed(2), hit: !!t.hit, age: +t.age.toFixed(2) })), en: +FIGHT.en.toFixed(1), noEnT: +FIGHT.noEnT.toFixed(2), round: { ...FIGHT.round }, weapons: [...FIGHT.weapons.keys()], atk: { on: FIGHT.atk.on, t: +FIGHT.atk.t.toFixed(2), kind: FIGHT.atk.kind, action: FIGHT.atk.action }, block: MOVE.blocking, rollT: +MOVE.rollT.toFixed(2), rollCd: +MOVE.rollCd.toFixed(2), invuln: +MOVE.invuln.toFixed(2), stun: +MOVE.stunT.toFixed(2), hitMark: FIGHT.hitMark, gunFx: gunFx.length, bleed: +FIGHT.bleed.t.toFixed(2), bleedDmg: FIGHT.bleed.dmg, bleedSrc: FIGHT.bleed.src || '', botBleeds: [...FIGHT.botBleeds.entries()].map(([id, e]) => ({ id, t: +e.t.toFixed(2) })), doHit })
};
/* ================= PREWARM TASK (built during the loader, see build.py) =================
   Builds every weapon template + pickup prop (rings, ground glow, label canvases) once, then the warm-up renders
   compile the materials in BOTH light rigs they are used in: the main scene (floor pickups + third-person hand) and the
   view-model scene. Without this the first pickup / first weapon drop / first remote avatar holding a weapon compiles
   ~15 shader programs mid-fight — the multi-hundred-ms freeze on the first weapon of every session. */
(function registerWeaponPrewarm() {
  if (typeof window === 'undefined') return;
  const keys = Object.keys(WEAPONS);
  const tmp = { vm: null, world: null };
  const _v = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
  function vmGroup() {
    const g = new THREE.Group(); g.name = '__prewarmWpnVM';
    for (let i = 0; i < keys.length; i++) {
      const m = makeWeapon(keys[i]);
      m.scale.setScalar(0.7);
      m.position.set((i - (keys.length - 1) / 2) * 0.11, -0.02, -0.55);
      m.rotation.set(0.4, 0.5, 0.3);
      g.add(m);
    }
    return g;
  }
  function worldGroup() {
    const g = new THREE.Group(); g.name = '__prewarmWpn';
    camera.updateMatrixWorld(true);
    camera.getWorldDirection(_v);
    _r.crossVectors(_v, _u.set(0, 1, 0)).normalize();
    const ox = camera.position.x + _v.x * 1.5, oy = camera.position.y - 0.12, oz = camera.position.z + _v.z * 1.5;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i], def = WEAPONS[k], pp = pickupParts(k);
      const item = new THREE.Group();
      const m = makeWeapon(k);
      m.rotation.set(0, 0, Math.PI / 2); m.scale.setScalar(0.4); item.add(m);
      const ring = new THREE.Mesh(pp.ringGeo, pp.ringMat); ring.rotation.x = Math.PI / 2; ring.scale.setScalar(0.6); item.add(ring);
      const glow = new THREE.Mesh(pp.glowGeo, pp.glowMat); glow.rotation.x = -Math.PI / 2; item.add(glow);
      const tag = weaponTag(def.rare ? def.name + '  ★' : def.name, def.color); tag.scale.set(0.55, 0.126, 1); item.add(tag);
      const off = (i - (keys.length - 1) / 2) * 0.2;
      item.position.set(ox + _r.x * off, oy + (i % 2) * 0.2, oz + _r.z * off);
      g.add(item);
    }
    return g;
  }
  (window.__prewarm = window.__prewarm || []).push({
    run: async function () {
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i], def = WEAPONS[k];
        if (!WPN_TPL[k]) WPN_TPL[k] = buildWeaponModel(k);
        pickupParts(k);
        weaponTag(def.rare ? def.name + '  ★' : def.name, def.color);
        if ((i & 1) === 1 && typeof window.__bootPause === 'function') await window.__bootPause();
      }
    },
    show: function () {
      if (tmp.vm || tmp.world) return;
      tmp.vm = vmGroup(); wpnHand.add(tmp.vm);
      if (typeof selfBody !== 'undefined' && selfBody && scene) {
        tmp.world = worldGroup(); scene.add(tmp.world);
      }
    },
    hide: function () {
      if (tmp.vm) { wpnHand.remove(tmp.vm); tmp.vm = null; }
      if (tmp.world) { scene.remove(tmp.world); tmp.world = null; }
    }
  });
})();
