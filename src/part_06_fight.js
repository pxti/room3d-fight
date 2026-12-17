/* ================= COMBAT: WEAPONS, PUNCHING, ANIMATIONS, ROUNDS ================= */
const WEAPONS = {
  bat:      { key: 'bat',      name: 'BASEBALL BAT', dmg: 30, range: 1.05, cd: 0.62, dur: 0.42, hitT: 0.17, color: 0xffc14d },
  crowbar:  { key: 'crowbar',  name: 'CROWBAR',      dmg: 34, range: 0.98, cd: 0.64, dur: 0.42, hitT: 0.17, color: 0xff6a4d },
  dumbbell: { key: 'dumbbell', name: 'DUMBBELL',     dmg: 46, range: 0.92, cd: 0.98, dur: 0.62, hitT: 0.27, color: 0xff4d6a },
  knife:    { key: 'knife',    name: 'KNIFE',        dmg: 22, range: 0.82, cd: 0.36, dur: 0.28, hitT: 0.09, color: 0x8fd0ff },
  pan:      { key: 'pan',      name: 'FRYING PAN',   dmg: 28, range: 0.98, cd: 0.72, dur: 0.46, hitT: 0.19, color: 0xb8bec8 },
  katana:   { key: 'katana',   name: 'KATANA',       dmg: 27, range: 1.20, cd: 0.50, dur: 0.34, hitT: 0.13, color: 0x9fe8ff },
  sledge:   { key: 'sledge',   name: 'SLEDGEHAMMER', dmg: 50, range: 1.12, cd: 1.08, dur: 0.72, hitT: 0.34, color: 0xff8c42 },
  wrench:   { key: 'wrench',   name: 'PIPE WRENCH',  dmg: 26, range: 1.00, cd: 0.56, dur: 0.40, hitT: 0.16, color: 0xc7d1e0 },
  golf:     { key: 'golf',     name: 'GOLF CLUB',    dmg: 23, range: 1.24, cd: 0.48, dur: 0.36, hitT: 0.13, color: 0xa7f0c0 },
  gun:      { key: 'gun',      name: 'GOLDEN REVOLVER', dmg: 30, range: 20.0, cd: 0.46, dur: 0.32, hitT: 0.07, color: 0xffd166, ammo: 5, ranged: true, rare: true }
};
const PUNCH = { key: 'punch', name: 'FISTS', dmg: 10, range: 0.86, cd: 0.40, dur: 0.34, hitT: 0.12, color: 0xffffff };
const ACTIONS = {
  light: { name: 'LIGHT', dmgMul: 1.00, durMul: 1.00, cdMul: 1.00, rangeMul: 1.00, knock: 2.0, heavy: false },
  heavy: { name: 'HEAVY', dmgMul: 1.60, durMul: 1.55, cdMul: 1.65, rangeMul: 1.12, knock: 4.2, heavy: true },
  kick:  { name: 'KICK',  dmgMul: 1.00, durMul: 1.00, cdMul: 1.00, rangeMul: 1.00, knock: 3.6, heavy: false }
};
const ENERGY = { max: 100, regen: 16, costs: { light: 10, heavy: 26, kick: 18, roll: 22 } };
function maxHpVal() { return 300; }   // long fights: 3x the old 100 HP
function attackSpec(wpn, action = 'light') {
  const a = action || 'light';
  if (a === 'kick') return { key: 'kick', name: 'KICK', action: 'kick', dmg: 18, range: 1.04, cd: 0.74, dur: 0.46, hitT: 0.16, knock: 3.6, color: 0xffffff, heavy: false };
  const base = (wpn && WEAPONS[wpn]) || PUNCH;
  const act = ACTIONS[a] || ACTIONS.light;
  return {
    key: base.key, name: base.name, action: act === ACTIONS.heavy ? 'heavy' : 'light',
    dmg: Math.round(base.dmg * act.dmgMul), range: base.range * act.rangeMul,
    cd: base.cd * act.cdMul, dur: base.dur * act.durMul, hitT: base.hitT * act.durMul,
    knock: act.knock, color: base.color, heavy: act.heavy, ranged: !!base.ranged, rare: !!base.rare
  };
}
function attackDur(action, wpn) { return attackSpec(wpn || '', action).dur; }
const SPAWNS = [[-0.55, -0.25, -2.18], [-0.20, 0.25, 0.965], [-0.95, 0.75, -1.124], [0.05, -0.70, 2.678]].map(([x, z, y]) => [x * WORLD_SCALE, z * WORLD_SCALE, y]);
const WSPOTS = [[-0.45, -0.70], [0.05, -1.02], [0.02, 0.20], [-0.62, 0.72], [0.90, 0.62], [1.05, 0.80]].map(([x, z]) => [x * WORLD_SCALE, z * WORLD_SCALE]);
/* ---- multi-room arena: every round randomly picks ONE room, all players spawn inside it ---- */
const KMP = WORLD_SCALE;
const SPAWN_ROOMS = {
  bedroom: SPAWNS,
  living: [[-2.15, 4.55, -1.6], [2.45, 2.95, 1.1], [0.55, 5.85, 0.2], [2.55, 6.05, 2.2], [-0.85, 4.55, 1.6]].map(([x, z, yaw]) => [x * KMP, z * KMP, yaw]),
  hall: [[4.10, 3.10, -Math.PI / 2], [5.40, 3.10, -Math.PI / 2], [6.20, 3.10, -Math.PI / 2], [4.75, 3.10, Math.PI / 2]].map(([x, z, yaw]) => [x * KMP, z * KMP, yaw]),
  bath: [[9.62, 0.25, -0.5], [10.15, 0.05, 0.2], [9.05, -0.12, 0.8], [9.78, -0.32, 0.4]].map(([x, z, yaw]) => [x * KMP, z * KMP, yaw])
};
const ROOM_NAMES = ['bedroom', 'living', 'hall', 'bath'];
const ROOM_WSPOTS = {
  bedroom: WSPOTS,
  living: [[-2.15, 4.55], [2.55, 6.05], [0.55, 5.85], [2.45, 2.95], [-0.85, 4.55]].map(([x, z]) => [x * KMP, z * KMP]),
  hall: [[4.25, 3.10], [5.15, 3.10], [6.05, 3.10]].map(([x, z]) => [x * KMP, z * KMP]),
  bath: [[9.62, 0.25], [9.78, -0.32], [9.05, -0.12]].map(([x, z]) => [x * KMP, z * KMP])
};
const FREE_SPOTS = [...ROOM_WSPOTS.bedroom, ...ROOM_WSPOTS.living, ...ROOM_WSPOTS.hall, ...ROOM_WSPOTS.bath];
const MATCH = { started: false, freeDeadT: 0 };
function randomRoom() { return ROOM_NAMES[Math.floor(Math.random() * ROOM_NAMES.length)]; }
function hostLike() { return MP.isHost || !mpNetActive(); }   // offline host / solo also owns free-roam weapons

var FIGHT = {
  hp: 300, dead: false, deadAt: -99, deathK: 0, wpn: '', ammo: 0, en: 100, noEnT: 0, cd: 0, hitFlash: 0, hitMark: 0, hitCount: 0,
  atk: { on: false, t: 0, def: attackSpec('', 'light'), ac: 0, hitDone: false, kind: 'light', action: 'light', step: 1, stopT: 0 },
  downed: false, downT: 0, killedBy: '', buffer: null, comboN: 0, comboT: 0, comboShow: 0, finisher: null, hitLog: {},
  weapons: new Map(), round: { st: 'idle', t: 0, seq: 0, order: [], winner: null, wpnSpawned: false, room: 'bedroom' }
};
/* ---- combos, critical hits & downed-state finishers ---- */
const COMBOS = { window: 1.35, maxStep: 3, dmg: [1, 1.10, 1.22, 1.35], knock: [1, 1.05, 1.15, 1.30], critBase: 0.08, critCombo: 0.14, critCounter: 0.15, critMul: 1.6, critKnock: 1.5 };
const FINISHERS = [
  { id: 0, key: 'brutal', name: 'BRUTAL', color: 0xff4030 },
  { id: 1, key: 'humiliating', name: 'HUMILIATING', color: 0xffc14d },
  { id: 2, key: 'theatrical', name: 'THEATRICAL', color: 0x66ccff }
];
function comboStepNow() { return FIGHT.comboT > 0 ? Math.min(COMBOS.maxStep, FIGHT.comboN + 1) : 1; }
function rollCrit(step, counter) {
  const c = COMBOS.critBase + (step >= COMBOS.maxStep ? COMBOS.critCombo : 0) + (counter ? COMBOS.critCounter : 0);
  return Math.random() < c;
}
function registerComboLand() {
  FIGHT.comboN = FIGHT.comboT > 0 ? Math.min(COMBOS.maxStep, FIGHT.comboN + 1) : 1;
  FIGHT.comboT = COMBOS.window; FIGHT.comboShow = 1.2;
  if (FIGHT.comboN >= 2) showToast(FIGHT.comboN + ' HIT COMBO!', FIGHT.comboN >= COMBOS.maxStep);
}
function enterDowned(byId) {
  FIGHT.hp = 0; FIGHT.downed = true; FIGHT.downT = totalT; FIGHT.killedBy = byId || ''; FIGHT.atk.on = false;
  if (MOVE.rollT > 0) MOVE.rollT = 0;
  if (seated) standUp();
  if (typeof sfx === 'function') sfx('ko', 0.85);
  if (mpNetActive()) mpSendState();
}
function chooseFinisher(style) {
  const F = FIGHT.finisher;
  if (!F || !F.offer) return false;
  style = Math.max(0, Math.min(2, style | 0));
  F.style = style; F.offer = false; F.active = true; F.animT = 1.1; F.animStyle = style;
  sendFight({ t: 'finish', i: MP.myId, to: F.victim, style });
  if (typeof botFinish === 'function') botFinish(F.victim);
  showToast('FINISHER · ' + FINISHERS[style].name, true);
  if (typeof impactFrame === 'function') impactFrame(1);
  return true;
}
function onFinishMsg(d) {
  if (!d || d.t !== 'finish') return;
  if (d.to === MP.myId && FIGHT.downed) {
    // victim: play the incoming finisher, then die
    if (!FIGHT.finisher) FIGHT.finisher = { offer: false, style: d.style | 0, t: 0, victim: MP.myId, incoming: true, active: false };
    FIGHT.finisher.incoming = true; FIGHT.finisher.style = d.style | 0; FIGHT.finisher.t = 0;
    showToast('FINISHER · ' + FINISHERS[d.style | 0].name, true);
    if (typeof sfx === 'function') sfx('impact', 0.9);
    if (typeof impactFrame === 'function') impactFrame(1);
    if (typeof spawnHitFx === 'function') spawnHitFx({ x: player.x, y: player.y + 1.0, z: player.z }, null, { heavy: true, blocked: false, weapon: 'finish' });
  } else if (d.i === MP.myId && FIGHT.finisher && FIGHT.finisher.victim === d.to) {
    FIGHT.finisher.offer = false; FIGHT.finisher.active = true; FIGHT.finisher.style = d.style | 0; FIGHT.finisher.animT = 1.1; FIGHT.finisher.animStyle = d.style | 0;
  }
}

/* ---------- weapon models (handle at origin, business end along +y) ---------- */
function makeWeapon(key) {
  const g = new THREE.Group();
  const wood = mat({ map: woodTex, color: 0xd2a377, roughness: 0.56 });
  const woodL = mat({ map: woodTex, color: 0xb88a5b, roughness: 0.5 });
  const woodDk = mat({ map: woodTex, color: 0x8a5f37, roughness: 0.66 });
  const dark = mat({ color: 0x1b1c22, roughness: 0.52 });
  const dark2 = mat({ color: 0x2b2e36, roughness: 0.42, metalness: 0.3 });
  const steelW = mat({ color: 0xcfd4de, roughness: 0.2, metalness: 0.94 });
  const steelDk = mat({ color: 0x737985, roughness: 0.28, metalness: 0.86 });
  const edgeM = mat({ color: 0xf5f8ff, roughness: 0.12, metalness: 0.96 });
  const redMetal = mat({ color: 0x9a3024, roughness: 0.38, metalness: 0.55 });
  const rubber = mat({ color: 0x111217, roughness: 0.88 });
  const grip = mat({ color: 0x262024, roughness: 0.92, bumpMap: fabricBump, bumpScale: 0.01 });
  const brass = mat({ color: 0xc79f4a, roughness: 0.3, metalness: 0.72 });
  const blade = mat({ color: 0xdfe8f5, roughness: 0.13, metalness: 0.97 });
  const gold = mat({ color: 0xd9a441, roughness: 0.22, metalness: 0.95 });
  const goldDk = mat({ color: 0x8f651f, roughness: 0.3, metalness: 0.9 });
  const ivory = mat({ color: 0xe6d9bd, roughness: 0.38 });
  if (key === 'bat') {
    const batPts = [
      [0.001, -0.10], [0.031, -0.095], [0.032, -0.075], [0.018, -0.06],
      [0.019, 0.10], [0.025, 0.22], [0.034, 0.42], [0.035, 0.56], [0.020, 0.59], [0.001, 0.595]
    ].map(([r, y]) => new THREE.Vector2(r, y));
    mesh(new THREE.LatheGeometry(batPts, 20), woodL, 0, 0, 0, { parent: g });
    cyl(0.0215, 0.020, 0.19, grip, 0, 0.025, 0, { parent: g, seg: 16 });
    for (let i = 0; i < 6; i++) mesh(new THREE.TorusGeometry(0.0212, 0.0036, 5, 16), rubber, 0, -0.055 + i * 0.032, 0, { parent: g, rx: Math.PI / 2, cast: false });
    cyl(0.0348, 0.0345, 0.014, brass, 0, 0.48, 0, { parent: g, seg: 20, open: true });
  } else if (key === 'crowbar') {
    cyl(0.0145, 0.0145, 0.62, redMetal, 0, 0.25, 0, { parent: g, seg: 12 });
    mesh(new THREE.TorusGeometry(0.055, 0.0145, 8, 16, 2.35), redMetal, 0.052, 0.565, 0, { parent: g, rz: -0.5 });
    rbox(0.075, 0.018, 0.032, 0.004, steelDk, 0.112, 0.602, 0, { parent: g, rz: 0.2 });
    cyl(0.0145, 0.01, 0.085, redMetal, 0, -0.08, 0, { parent: g, seg: 10 });
    cyl(0.016, 0.012, 0.025, dark, 0, -0.125, 0, { parent: g, seg: 10 });
    for (let i = 0; i < 2; i++) box(0.016, 0.09, 0.006, dark2, 0.013 * (i ? 1 : -1), 0.22 + i * 0.12, 0.013, { parent: g, cast: false });
  } else if (key === 'dumbbell') {
    cyl(0.0155, 0.0155, 0.35, steelW, 0, 0.06, 0, { parent: g, seg: 16 });
    for (const yy of [-0.13, -0.075, 0.195, 0.25]) {
      cyl(0.076, 0.076, 0.044, dark, 0, yy, 0, { parent: g, seg: 8 });
      mesh(new THREE.TorusGeometry(0.074, 0.007, 6, 8), rubber, 0, yy + 0.022, 0, { parent: g, rx: Math.PI / 2, cast: false });
    }
    cyl(0.031, 0.031, 0.025, steelW, 0, -0.05, 0, { parent: g });
    cyl(0.031, 0.031, 0.025, steelW, 0, 0.17, 0, { parent: g });
    cyl(0.022, 0.022, 0.12, grip, 0, 0.06, 0, { parent: g, seg: 14 });
  } else if (key === 'knife') {
    rbox(0.03, 0.125, 0.038, 0.012, grip, 0, -0.005, 0, { parent: g });
    for (let i = 0; i < 3; i++) box(0.032, 0.012, 0.04, dark, 0, -0.045 + i * 0.035, 0, { parent: g, cast: false });
    cyl(0.025, 0.025, 0.016, brass, 0, 0.064, 0, { parent: g, seg: 16 });
    rbox(0.013, 0.27, 0.05, 0.004, blade, 0, 0.21, 0, { parent: g });
    rbox(0.006, 0.25, 0.012, 0.002, edgeM, 0, 0.21, 0.027, { parent: g, cast: false });
    mesh(new THREE.ConeGeometry(0.027, 0.075, 4), blade, 0, 0.375, 0, { parent: g, ry: Math.PI / 4, sc: [0.42, 1, 1] });
  } else if (key === 'pan') {
    cyl(0.015, 0.018, 0.26, dark, 0, 0.07, 0, { parent: g, seg: 14 });
    cyl(0.024, 0.024, 0.022, steelDk, 0, 0.21, 0, { parent: g, seg: 16 });
    const panPts = [[0.001, 0.28], [0.115, 0.282], [0.132, 0.30], [0.134, 0.332], [0.124, 0.332], [0.122, 0.302], [0.108, 0.290], [0.001, 0.290]].map(([r, y]) => new THREE.Vector2(r, y));
    mesh(new THREE.LatheGeometry(panPts, 28), dark2, 0, 0, 0, { parent: g });
    mesh(new THREE.TorusGeometry(0.129, 0.007, 6, 28), steelW, 0, 0.332, 0, { parent: g, rx: Math.PI / 2, cast: false });
    for (let i = 0; i < 3; i++) { sph(0.006, steelW, 0.06 + i * 0.035, 0.33, -0.13 + i * 0.005, { parent: g, ws: 8, hs: 6, cast: false }); }
    for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.018, 0.0038, 5, 12), rubber, 0, -0.025 + i * 0.04, 0, { parent: g, rx: Math.PI / 2, cast: false });
  } else if (key === 'katana') {
    cyl(0.021, 0.019, 0.21, grip, 0, 0.015, 0, { parent: g, seg: 16 });
    for (let i = 0; i < 6; i++) {
      const wrap = box(0.043, 0.018, 0.026, i % 2 ? brass : dark2, 0, -0.06 + i * 0.032, 0, { parent: g, cast: false });
      wrap.rotation.y = i % 2 ? 0.75 : -0.75;
    }
    cyl(0.024, 0.026, 0.018, brass, 0, -0.10, 0, { parent: g, seg: 16 });
    cyl(0.058, 0.058, 0.012, brass, 0, 0.135, 0, { parent: g, seg: 32 });
    cyl(0.032, 0.032, 0.012, dark2, 0, 0.143, 0, { parent: g, seg: 16 });
    // curved katana blade segments (sori curvature)
    for (let i = 0; i < 6; i++) {
      const yy = 0.20 + i * 0.125, zOff = -0.004 * i * i * 0.35, tilt = i * 0.012;
      rbox(0.014, 0.132, 0.040, 0.004, blade, 0, yy, zOff, { parent: g, rx: tilt });
      rbox(0.005, 0.130, 0.011, 0.002, edgeM, 0, yy, zOff + 0.022, { parent: g, rx: tilt, cast: false });
    }
    mesh(new THREE.ConeGeometry(0.022, 0.085, 4), blade, 0, 0.935, -0.042, { parent: g, ry: Math.PI / 4, rx: 0.08, sc: [0.38, 1, 1] });
  } else if (key === 'sledge') {
    cyl(0.022, 0.019, 0.95, woodDk, 0, 0.30, 0, { parent: g, seg: 14 });
    cyl(0.026, 0.022, 0.26, grip, 0, -0.02, 0, { parent: g, seg: 14 });
    for (let i = 0; i < 5; i++) mesh(new THREE.TorusGeometry(0.0262, 0.004, 5, 14), rubber, 0, -0.12 + i * 0.048, 0, { parent: g, rx: Math.PI / 2, cast: false });
    rbox(0.26, 0.115, 0.12, 0.022, dark2, 0, 0.80, 0, { parent: g });
    for (const sx of [-1, 1]) {
      cyl(0.062, 0.062, 0.035, steelDk, sx * 0.145, 0.80, 0, { parent: g, rz: Math.PI / 2, seg: 20 });
      cyl(0.05, 0.05, 0.012, steelW, sx * 0.165, 0.80, 0, { parent: g, rz: Math.PI / 2, seg: 20 });
    }
    box(0.035, 0.09, 0.035, steelW, 0, 0.80, 0.062, { parent: g, cast: false });
    box(0.045, 0.09, 0.045, woodDk, 0, 0.69, 0, { parent: g, cast: false });
  } else if (key === 'wrench') {
    rbox(0.028, 0.66, 0.05, 0.012, steelDk, 0, 0.26, 0, { parent: g });
    cyl(0.023, 0.021, 0.24, grip, 0, 0.015, 0, { parent: g, seg: 14 });
    for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.0232, 0.004, 5, 14), rubber, 0, -0.075 + i * 0.055, 0, { parent: g, rx: Math.PI / 2, cast: false });
    rbox(0.085, 0.085, 0.06, 0.012, steelDk, 0, 0.635, 0, { parent: g });
    for (const sx of [-1, 1]) rbox(0.03, 0.12, 0.065, 0.009, steelW, sx * 0.042, 0.72, 0, { parent: g, rz: sx * 0.10 });
    rbox(0.022, 0.075, 0.055, 0.008, brass, 0, 0.58, 0, { parent: g, cast: false });
  } else if (key === 'golf') {
    cyl(0.008, 0.009, 0.86, steelW, 0, 0.42, 0, { parent: g, seg: 10 });
    cyl(0.022, 0.020, 0.27, grip, 0, 0.015, 0, { parent: g, seg: 14 });
    cyl(0.028, 0.028, 0.025, dark, 0, -0.125, 0, { parent: g, seg: 14 });
    for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.0222, 0.0035, 5, 14), rubber, 0, -0.08 + i * 0.06, 0, { parent: g, rx: Math.PI / 2, cast: false });
    rbox(0.14, 0.06, 0.085, 0.02, steelDk, 0.052, 0.88, 0.01, { parent: g, rz: 0.24 });
    rbox(0.07, 0.055, 0.09, 0.016, steelW, 0.10, 0.865, 0.01, { parent: g, rz: 0.24 });
    box(0.02, 0.02, 0.02, brass, 0.012, 0.92, 0, { parent: g, cast: false });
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
    for (const sx of [-1, 1]) {
      rbox(0.007, 0.095, 0.13, 0.01, ivory, sx * 0.027, -0.015, -0.082, { parent: g, rx: -0.18, cast: false });
      box(0.008, 0.075, 0.008, gold, sx * 0.031, 0.112, 0.03, { parent: g, cast: false });
    }
    rbox(0.028, 0.05, 0.011, 0.005, gold, 0, -0.09, -0.15, { parent: g, cast: false });
  }
  return g;
}

/* ---------- first-person view model: fist + weapon hand + kick boot ---------- */
const viewG = new THREE.Group(); camera.add(viewG);
const viewSleeveM = mat({ color: 0x30456b, roughness: 0.9, bumpMap: fabricBump, bumpScale: 0.01 });
const viewSkinM = mat({ color: 0xd7a07e, roughness: 0.68 });
const viewSkinDk = mat({ color: 0xb88362, roughness: 0.72 });
const viewCuffM = mat({ color: 0x243753, roughness: 0.94, bumpMap: fabricBump, bumpScale: 0.006 });
const kickPantsM = mat({ color: 0x1d1f27, roughness: 0.92, bumpMap: fabricBump, bumpScale: 0.012 });
const kickShoeM = mat({ color: 0x111216, roughness: 0.48 });
const kickSoleM = mat({ color: 0x8b8d94, roughness: 0.85 });
const kickBandM = mat({ color: 0x303b55, roughness: 0.95 });
const kickLaceM = mat({ color: 0xc9cbd0, roughness: 0.9 });
function applyPlayerLookToView() {
  const L = (typeof PLAYER_LOOK !== 'undefined') ? PLAYER_LOOK : null; if (!L) return;
  const skin = L.skin ?? 0xd7a07e, shirt = L.shirt ?? 0x3b6ea8, pants = L.pants ?? 0x23252e, shoes = L.shoes ?? 0x14151a;
  viewSleeveM.color.setHex(shirt);
  viewCuffM.color.setHex(new THREE.Color(shirt).multiplyScalar(0.76).getHex());
  viewSkinM.color.setHex(skin);
  viewSkinDk.color.setHex(new THREE.Color(skin).multiplyScalar(0.82).getHex());
  kickPantsM.color.setHex(pants);
  kickShoeM.color.setHex(shoes);
  kickBandM.color.setHex(new THREE.Color(pants).multiplyScalar(0.72).getHex());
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
const WPN_REST = { p: new THREE.Vector3(0.30, -0.30, -0.52), r: new THREE.Euler(-0.95, 0.30, 0.20) };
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
const VIEW_SCALE = { bat: 0.9, crowbar: 0.9, dumbbell: 0.66, knife: 1.0, pan: 0.7, katana: 0.82, sledge: 0.66, wrench: 0.84, golf: 0.8, gun: 0.9 };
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
const VM_GUN_AIM = { p: new THREE.Vector3(0.205, -0.205, -0.43), r: new THREE.Euler(-1.46, 0.035, 0.04) };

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
    { lx: -0.06, ly: -0.025, lz: 0.08, lrx: -0.18, lry: 0.12, lrz: -0.08, ry: 0.05, rz: -0.05, rrx: 0.18, rry: 0.10, vry: -0.03, vx: -0.006, vy: -0.008, vrz: 0.02 },
    { lx: -0.072, ly: -0.03, lz: 0.095, lrx: -0.23, lry: 0.14, lrz: -0.09, ry: 0.055, rz: -0.055, rrx: 0.20, rry: 0.11, vry: -0.038, vx: -0.008, vy: -0.010, vrz: 0.025 },
    { lx: 0.185, ly: 0.105, lz: -0.30, lrx: 0.42, lry: -0.22, lrz: 0.30, ry: 0.02, rrx: 0.10, vx: -0.012, vz: -0.018, vry: 0.035, vy: -0.012, vrz: -0.03 });
  VM_CLIPS.punchR = vmAttackClip('punchR', hP,
    { rx: 0.07, ry: -0.03, rz: 0.09, rrx: -0.20, rry: -0.14, rrz: 0.08, lx: 0.04, ly: 0.03, lz: -0.05, lrx: 0.14, lry: -0.10, vry: 0.04, vx: 0.008, vy: -0.008, vrz: -0.025 },
    { rx: 0.082, ry: -0.034, rz: 0.105, rrx: -0.25, rry: -0.16, rrz: 0.09, lx: 0.045, ly: 0.034, lz: -0.055, lrx: 0.16, lry: -0.11, vry: 0.048, vx: 0.010, vy: -0.010, vrz: -0.03 },
    { rx: -0.185, ry: 0.11, rz: -0.30, rrx: 0.42, rry: 0.22, rrz: -0.30, lx: -0.03, ly: 0.02, lrx: 0.10, vx: 0.014, vz: -0.02, vry: -0.045, vy: -0.014, vrz: 0.035 });
  VM_CLIPS.punchHeavy = vmAttackClip('punchHeavy', hPh,
    { rx: 0.09, ry: 0.01, rz: 0.14, rrx: -0.38, rry: -0.18, rrz: 0.16, lx: 0.02, ly: 0.09, lz: -0.10, lrx: 0.32, lry: -0.16, lrz: 0.14, vx: 0.020, vz: 0.030, vry: 0.10, vy: 0.012, vrx: -0.02, vrz: -0.05 },
    { rx: 0.105, ry: 0.012, rz: 0.16, rrx: -0.45, rry: -0.21, rrz: 0.18, lx: 0.022, ly: 0.10, lz: -0.11, lrx: 0.36, lry: -0.17, lrz: 0.15, vx: 0.025, vz: 0.042, vry: 0.13, vy: 0.018, vrx: -0.03, vrz: -0.065 },
    { rx: -0.22, ry: 0.13, rz: -0.35, rrx: 0.52, rry: 0.28, rrz: -0.36, lx: -0.02, ly: 0.05, lz: -0.04, lrx: 0.20, lry: -0.12, lrz: 0.10, vx: -0.022, vz: -0.045, vry: -0.11, vy: -0.028, vrx: 0.045, vrz: 0.07 });
  /* --- melee weapons: per-weapon light swing / heavy swing (compiled from each hitT) --- */
  const SWING_L_TELE = { wx: 0.07, wy: 0.10, wz: 0.11, wrx: -0.38, wry: -0.32, wrz: -0.48, vx: 0.016, vz: 0.015, vry: -0.05, vy: 0.01, vrz: 0.035 };
  const SWING_L_DEEP = { wx: 0.085, wy: 0.12, wz: 0.13, wrx: -0.45, wry: -0.38, wrz: -0.56, vx: 0.018, vz: 0.022, vry: -0.06, vy: 0.014, vrz: 0.04 };
  const SWING_L_STRIKE = { wx: -0.27, wy: 0.05, wz: -0.20, wrx: -0.45, wry: 0.45, wrz: 1.25, vx: -0.020, vz: -0.032, vry: 0.055, vy: -0.018, vrx: 0.02, vrz: -0.06 };
  const SWING_H_TELE = { wx: 0.11, wy: 0.15, wz: 0.15, wrx: -0.56, wry: -0.46, wrz: -0.66, vx: 0.030, vz: 0.038, vry: -0.10, vy: 0.022, vrx: -0.02, vrz: 0.06 };
  const SWING_H_DEEP = { wx: 0.125, wy: 0.165, wz: 0.16, wrx: -0.63, wry: -0.52, wrz: -0.72, vx: 0.034, vz: 0.045, vry: -0.12, vy: 0.028, vrx: -0.03, vrz: 0.065 };
  const SWING_H_STRIKE = { wx: -0.32, wy: 0.07, wz: -0.25, wrx: -0.62, wry: 0.56, wrz: 1.50, vx: -0.036, vz: -0.055, vry: 0.11, vy: -0.034, vrx: 0.05, vrz: -0.10 };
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
  /* --- dodge roll tuck (evaluated over the roll window 0..1) --- */
  VM_CLIPS.roll = vmCompile({ name: 'roll', keys: [
    { at: 0, e: 'lin', v: {} },
    { at: 0.22, e: 'out', v: { vy: -0.075, vz: 0.04, vrx: -0.14, vrz: 0.05, ly: -0.05, lz: 0.10, lrx: -0.22, ry: -0.05, rz: 0.10, rrx: -0.22, wy: -0.08, wz: 0.12, wrx: 0.32, wrz: -0.10, kx: 0.02, ky: 0.06, kz: 0.06, krx: -0.20 } },
    { at: 0.5, e: 'inOut', v: { vy: -0.12, vz: 0.075, vrx: -0.30, vrz: 0.12, ly: -0.08, lz: 0.15, lrx: -0.38, ry: -0.08, rz: 0.15, rrx: -0.38, wy: -0.13, wz: 0.17, wrx: 0.48, wrz: -0.18, kx: 0.03, ky: 0.09, kz: 0.09, krx: -0.32 } },
    { at: 0.78, e: 'out', v: { vy: -0.07, vz: 0.04, vrx: -0.14, vrz: 0.05, ly: -0.04, lz: 0.08, lrx: -0.20, ry: -0.04, rz: 0.08, rrx: -0.20, wy: -0.07, wz: 0.10, wrx: 0.28, wrz: -0.08 } },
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
  // left guard hand rises into view for light punches or blocking
  const bareAtkNow = atk.on && !FIGHT.wpn && !kickAction && !gunAction;
  const lightPunchNow = bareAtkNow && atk.action === 'light';
  if (lightPunchNow || bb > 0.02) VM.leftShow = Math.min(1, VM.leftShow + dt * 16);
  else VM.leftShow = Math.max(0, VM.leftShow - dt * 11);
  const showVM = playing && sitBlend < 0.55 && !thirdPerson && VM.downK < 0.5;
  const wpnShown = showVM && !!FIGHT.wpn;
  const bareShown = showVM && !FIGHT.wpn;
  fistR.visible = bareShown;
  fistL.visible = bareShown && VM.leftShow > 0.01;
  wpnHand.visible = wpnShown;
  wpnArmG.visible = !holdingGun;
  kickLeg.visible = showVM && kickAction;
  if (bodyWeaponMesh) bodyWeaponMesh.visible = thirdPerson;
  if (!showVM) return;
  const bx = MOVE.rollT > 0 ? Math.sin((1 - MOVE.rollT / VM_ROLL_T) * Math.PI) * 0.25 : 0;
  const swayX = Math.cos(player.bob * 0.9) * 0.007 * bobAmp * (1 - crouchAmt * 0.5);
  const swayY = Math.sin(player.bob * 1.8) * 0.008 * bobAmp - landSquash * 0.03 + (crouchAmt * 0.02);
  const R = VM_REST;
  viewG.position.set(swayX + o[0], swayY + o[1], o[2]);
  viewG.rotation.set(o[3], o[4], o[5]);
  fistL.position.set(R.lP.x + o[6] + bx, R.lP.y + o[7], R.lP.z + o[8]);
  fistL.rotation.set(R.lR.x + o[9], R.lR.y + o[10], R.lR.z + o[11]);
  fistR.position.set(R.rP.x + o[12] + bx, R.rP.y + o[13], R.rP.z + o[14]);
  fistR.rotation.set(R.rR.x + o[15], R.rR.y + o[16], R.rR.z + o[17]);
  const wpx = R.wP.x + (VM_GUN_AIM.p.x - R.wP.x) * ab;
  const wpy = R.wP.y + (VM_GUN_AIM.p.y - R.wP.y) * ab;
  const wpz = R.wP.z + (VM_GUN_AIM.p.z - R.wP.z) * ab;
  const wrx = R.wR.x + (VM_GUN_AIM.r.x - R.wR.x) * ab;
  const wry = R.wR.y + (VM_GUN_AIM.r.y - R.wR.y) * ab;
  const wrz = R.wR.z + (VM_GUN_AIM.r.z - R.wR.z) * ab;
  wpnHand.position.set(wpx + o[18] + bx * 0.6, wpy + o[19], wpz + o[20]);
  wpnHand.rotation.set(wrx + o[21], wry + o[22], wrz + o[23]);
  kickLeg.position.set(R.kP.x + o[24], R.kP.y + o[25], R.kP.z + o[26]);
  kickLeg.rotation.set(R.kR.x + o[27], R.kR.y + o[28], R.kR.z + o[29]);
}
let viewWeaponKey = '', viewWeaponMesh = null, bodyWeaponMesh = null;
function refreshViewWeapon() {
  if (FIGHT.wpn === viewWeaponKey) return;
  const prevKey = viewWeaponKey;
  viewWeaponKey = FIGHT.wpn;
  if (viewWeaponMesh) { wpnHand.remove(viewWeaponMesh); viewWeaponMesh = null; }
  if (bodyWeaponMesh) { selfBody.userData.parts.handR.remove(bodyWeaponMesh); bodyWeaponMesh = null; }
  if (viewWeaponKey && WEAPONS[viewWeaponKey]) {
    viewWeaponMesh = makeWeapon(viewWeaponKey); viewWeaponMesh.scale.setScalar(VIEW_SCALE[viewWeaponKey] || 0.9); wpnHand.add(viewWeaponMesh);
    viewWeaponMesh.traverse(o => { if (o.isMesh) o.castShadow = false; });
    bodyWeaponMesh = makeWeapon(viewWeaponKey); bodyWeaponMesh.position.set(0, -0.05, -0.02);
    bodyWeaponMesh.rotation.set(viewWeaponKey === 'gun' ? -2.78 : -1.18, 0, 0.12); bodyWeaponMesh.scale.setScalar(0.92);
    selfBody.userData.parts.handR.add(bodyWeaponMesh);
    vmPlay('equip', VM_EQUIP_DUR, 1);
  } else if (prevKey && WEAPONS[prevKey]) {
    vmPlay('holster', VM_HOLSTER_DUR, 1);
  }
}

/* ---------- world weapon pickups ---------- */
function weaponTag(text, color) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 74; const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,9,16,0.74)'; g.beginPath(); g.roundRect(6, 8, 308, 56, 28); g.fill();
  g.strokeStyle = '#' + new THREE.Color(color).getHexString(); g.lineWidth = 3; g.stroke();
  g.fillStyle = '#ffffff'; g.font = '700 30px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 160, 37);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
  sp.scale.set(0.72, 0.165, 1); return sp;
}
function addWeaponModel(k, x, z) {
  const def = WEAPONS[k]; if (!def) return;
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const holder = new THREE.Group(); holder.position.y = 0.075; g.add(holder);
  const m = makeWeapon(k); m.rotation.set(0, 0, Math.PI / 2); m.scale.setScalar(def.rare ? 1.16 : 1.05); holder.add(m);
  const ring = mesh(new THREE.TorusGeometry(0.27, 0.013, 8, 34), new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: def.rare ? 1 : 0.85, toneMapped: false, fog: false }), 0, 0.014, 0, { rx: Math.PI / 2, parent: g, cast: false, recv: false });
  const glow = mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshBasicMaterial({ map: shadowBlobTex, color: def.color, transparent: true, opacity: def.rare ? 0.52 : 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 0, 0.006, 0, { rx: -Math.PI / 2, parent: g, cast: false, recv: false });
  const tag = weaponTag(def.rare ? def.name + '  ★' : def.name, def.color); tag.position.set(0, 0.66, 0); g.add(tag);
  scene.add(g);
  FIGHT.weapons.set(k, { g, holder, ring, tag, def, x, z, ph: Math.random() * 6 });
}
function removeWeaponModel(k) {
  const w = FIGHT.weapons.get(k); if (!w) return;
  scene.remove(w.g); FIGHT.weapons.delete(k);
}
function clearWeapons() { [...FIGHT.weapons.keys()].forEach(removeWeaponModel); FIGHT.wpnSpawned = false; }
function setWeapons(list) { clearWeapons(); (list || []).forEach(w => addWeaponModel(w.k, w.x, w.z)); FIGHT.wpnSpawned = true; }

/* ---------- free roam: 5 spread-out weapons across all rooms, auto respawn on death ---------- */
const FREE = { spawnT: 0, snapT: 0, MAX: 5 };
function addFreeWeapon() {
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
  if (mpNetActive() && MP.isHost) mpRelay({ t: 'wpnAdd', k: key, x: best[0], z: best[1] }, null);
  return true;
}
function hostFreeInitial() {
  clearWeapons();
  let guard = 0;
  while (FIGHT.weapons.size < FREE.MAX && guard++ < 10) { if (!addFreeWeapon()) break; }
  FIGHT.round.wpnSpawned = true;
}
function hostFreeTick(dt) {
  FREE.snapT -= dt;
  if (FREE.snapT <= 0) {
    FREE.snapT = 1.6;
    if (mpNetActive() && MP.isHost) {
      const list = [];
      FIGHT.weapons.forEach((w, k) => list.push({ k, x: w.x, z: w.z }));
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
  FIGHT.hp = maxHpVal(); FIGHT.dead = false; FIGHT.deathK = 0; FIGHT.wpn = ''; FIGHT.ammo = 0; FIGHT.en = ENERGY.max; FIGHT.noEnT = 0; FIGHT.cd = 0; FIGHT.hitFlash = 0; FIGHT.hitMark = 0;
  FIGHT.atk.on = false; FIGHT.atk.t = 0; FIGHT.atk.action = 'light'; FIGHT.atk.kind = 'light'; FIGHT.atk.def = attackSpec('', 'light'); FIGHT.atk.step = 1; FIGHT.atk.stopT = 0;
  FIGHT.downed = false; FIGHT.downT = 0; FIGHT.killedBy = ''; FIGHT.buffer = null; FIGHT.comboN = 0; FIGHT.comboT = 0; FIGHT.comboShow = 0; FIGHT.finisher = null; FIGHT.hitLog = {};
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
    FIGHT.atk.on = false;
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
  const n = 1 + [...MP.conns.values()].filter(c => c.open).length + (typeof botCount === 'function' ? botCount() : 0);
  if (n < 2) { showToast('NEED AN OPPONENT — ADD A BOT OR INVITE A FRIEND', false); return; }
  MATCH.started = true;
  if (FIGHT.round.st === 'live' || FIGHT.round.st === 'countdown') return;
  hostStartCountdown();
  if (typeof sfx === 'function') sfx('round', 0.8);
}
function endMatch() {
  if (!(MP.isHost || (typeof botHostActive === 'function' && botHostActive()))) { showToast('ONLY THE HOST CAN CHANGE THE MATCH', false); return; }
  MATCH.started = false;
  const n = 1 + [...MP.conns.values()].filter(c => c.open).length + (typeof botCount === 'function' ? botCount() : 0);
  if (n >= 2) { hostSetRound('free', { room: FIGHT.round.room || 'bedroom' }); hostFreeInitial(); }
  else hostSetRound('idle');
  showToast('FREE ROAM · PRESS START MATCH WHEN READY', false);
}
function pickDropKey(noGun, exclude) {
  // The golden revolver is the rare drop: 7% per weapon slot, at most one per round.
  if (!noGun && Math.random() < 0.07) return 'gun';
  const pool = Object.keys(WEAPONS).filter(k => k !== 'gun' && k !== exclude);
  return pool[Math.floor(Math.random() * pool.length)];
}
function hostSpawnWeapons() {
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
  if (d.t === 'hit') { if (d.to === MP.myId) applyHit(d); else if (typeof botRecvFight === 'function') botRecvFight(d); }
  else if (d.t === 'wpn') { if (!MP.isHost) setWeapons(d.list); }
  else if (d.t === 'wpnAdd') { if (!MP.isHost && !FIGHT.weapons.has(d.k)) addWeaponModel(d.k, d.x, d.z); }
  else if (d.t === 'take') { removeWeaponModel(d.k); }
  else if (d.t === 'round') { if (!MP.isHost) applyRound(d); }
  else if (d.t === 'toast') { showToast(d.text || '', !!d.rare); }
  else if (d.t === 'finish') { onFinishMsg(d); }
  else if (typeof handleExtraMsg === 'function') handleExtraMsg(d);
}
let toastTimer = 0;
function showToast(text, rare) {
  const el = $('#toast'); if (!el) return;
  el.textContent = text;
  const isRare = rare === true || rare === 'rare';
  const isHeal = rare === 'heal';
  el.classList.toggle('rare', isRare);
  el.classList.toggle('heal', isHeal);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
function roundAllowsFight() {
  if (!mpNetActive() && !(typeof botHostActive === 'function' && botHostActive())) return true;   // solo sandbox: always allowed
  return FIGHT.round.st === 'live' || FIGHT.round.st === 'free';
}

/* ---------- attack / damage ---------- */
function startRoll() {
  if (!playing || seated || (FIGHT && (FIGHT.dead || FIGHT.downed)) || MOVE.rollT > 0 || MOVE.rollCd > 0) return;
  if (FIGHT.en < ENERGY.costs.roll) { FIGHT.noEnT = 0.35; return; }
  let mf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let ms = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (typeof TOUCH !== 'undefined' && TOUCH.joyActive) { mf = TOUCH.joyY; ms = TOUCH.joyX; }
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  let dx = fx * mf + rx * ms, dz = fz * mf + rz * ms;
  if (!mf && !ms) { dx = fx; dz = fz; }
  const L = Math.hypot(dx, dz) || 1;
  MOVE.rollDirX = dx / L; MOVE.rollDirZ = dz / L;
  MOVE.rollT = 0.42; MOVE.rollCd = 0.86 * (typeof rollCdMul === 'function' ? rollCdMul() : 1); MOVE.invuln = 0.30 + (typeof rollInvulnBonus === 'function' ? rollInvulnBonus() : 0); MOVE.blocking = false;
  if (typeof sfx === 'function') sfx('dodge');
  FIGHT.en = Math.max(0, FIGHT.en - ENERGY.costs.roll * (typeof enCostMul === 'function' ? enCostMul() : 1));
  if (FIGHT.atk.on) FIGHT.atk.on = false;
  if (mpNetActive()) mpSendState();
}
function triggerAttack(action = 'light') {
  if (!playing || FIGHT.dead || FIGHT.downed) return;
  if (!roundAllowsFight()) return;
  if (FIGHT.finisher && FIGHT.finisher.active) return;
  if (FIGHT.cd > 0 || FIGHT.atk.on) { FIGHT.buffer = { action, t: 0.26 }; return; }   // input buffer: chain follow-ups smoothly
  if (MOVE.blocking || MOVE.rollT > 0 || MOVE.guardBreak > 0) return;
  if (FIGHT.wpn === 'gun' && FIGHT.ammo <= 0) {
    FIGHT.wpn = ''; FIGHT.ammo = 0; refreshViewWeapon();
    if (mpNetActive()) mpSendState();
    return;
  }
  const cost = (ENERGY.costs[action] || ENERGY.costs.light) * (typeof enCostMul === 'function' ? enCostMul() : 1);
  if (FIGHT.en < cost) { FIGHT.noEnT = 0.35; return; }
  if (seated) standUp();
  const spec = attackSpec(FIGHT.wpn, action);
  const step = comboStepNow();
  spec.dmg = Math.max(1, Math.round(spec.dmg * COMBOS.dmg[step])); spec.knock = (spec.knock || 2) * COMBOS.knock[step];
  FIGHT.atk.step = step;
  if (typeof modifyAttackSpec === 'function') modifyAttackSpec(spec);
  FIGHT.en = Math.max(0, FIGHT.en - cost);
  if (FIGHT.wpn === 'gun' && spec.key === 'gun') FIGHT.ammo = Math.max(0, FIGHT.ammo - 1);
  FIGHT.atk.on = true; FIGHT.atk.t = 0; FIGHT.atk.def = spec; FIGHT.atk.hitDone = false; FIGHT.atk.stopT = 0;
  FIGHT.atk.kind = spec.action; FIGHT.atk.action = spec.action; FIGHT.atk.ac++;
  if (typeof sfx === 'function' && spec.key !== 'gun') sfx(spec.action === 'heavy' ? 'swing_heavy' : (spec.action === 'kick' ? 'swing_kick' : 'swing_light'));
  FIGHT.cd = spec.cd;
  if (mpNetActive()) mpSendState();
}
/* ---------- golden revolver: hitscan + tracer/muzzle effects ---------- */
const gunRay = new THREE.Raycaster();
const gunOrigin = new THREE.Vector3(), gunDir = new THREE.Vector3(), gunMuzzle = new THREE.Vector3(), gunPoint = new THREE.Vector3(), gunScratch = new THREE.Vector3();
const gunTracerGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
const gunFx = [];
const muzzleLight = new THREE.PointLight(0xffc46a, 0, 5, 2); scene.add(muzzleLight);
let muzzleT = 0;
function gunSolidDistance(origin, dir, maxDist) {
  gunRay.set(origin, dir); gunRay.near = 0.06; gunRay.far = maxDist;
  const hits = gunRay.intersectObjects(worldRoot.children, true);
  for (const hit of hits) {
    const o = hit.object; if (!o.isMesh) continue;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    let solid = false;
    for (const m of mats) { const op = m && m.opacity !== undefined ? m.opacity : 1; if (m && (!m.transparent || op >= 0.8)) { solid = true; break; } }
    if (solid) return hit.distance;
  }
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
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
  const m = new THREE.Mesh(gunTracerGeo, mat);
  m.position.copy(from).addScaledVector(dir, len * 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  m.scale.set(width, len, width);
  scene.add(m); gunFx.push({ mesh: m, mat, ttl: 0.12, max: 0.12, op: 0.9 });
}
function spawnMuzzleFlash(pos, color = 0xffc46a) {
  const mat = new THREE.SpriteMaterial({ map: dustTex, color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
  const sp = new THREE.Sprite(mat); sp.position.copy(pos); sp.scale.set(0.42, 0.42, 1); scene.add(sp);
  gunFx.push({ mesh: sp, mat, ttl: 0.07, max: 0.07, op: 0.95 });
  muzzleLight.position.copy(pos); muzzleLight.color.setHex(color); muzzleLight.intensity = 3.8; muzzleT = 0.07;
}
function updateGunFx(dt) {
  for (let i = gunFx.length - 1; i >= 0; i--) {
    const f = gunFx[i]; f.ttl -= dt;
    if (f.ttl <= 0) { scene.remove(f.mesh); f.mat.dispose(); gunFx.splice(i, 1); }
    else f.mat.opacity = f.op * Math.max(0, f.ttl / f.max);
  }
  if (muzzleT > 0) { muzzleT -= dt; if (muzzleT <= 0) muzzleLight.intensity = 0; }
}
function fireGun(def) {
  const origin = gunOrigin.set(player.x, player.y + eyeH, player.z);
  camera.getWorldDirection(gunDir); gunDir.normalize();
  const maxDist = Math.max(1, def.range || 20);
  const solid = gunSolidDistance(origin, gunDir, maxDist);
  const target = gunFindTarget(origin, gunDir, Math.min(solid, maxDist));
  gunPoint.copy(origin).addScaledVector(gunDir, Math.min(solid, maxDist));
  if (target) {
    gunPoint.copy(target.point);
    const crit = rollCrit(3, false);
    const rdmg = Math.max(1, Math.round(def.dmg * (crit ? COMBOS.critMul : 1)));
    sendFight({ t: 'hit', i: MP.myId, to: target.id, d: rdmg, w: def.key, a: def.action, kb: def.knock * (crit ? COMBOS.critKnock : 1), g: 1, crit: crit ? 1 : 0 });
    FIGHT.hitMark = 0.24;
    if (crit) { showToast('CRITICAL SHOT!', true); registerComboLand(); if (typeof impactFrame === 'function') impactFrame(0.8); }
    FIGHT.hitLog[target.id] = totalT;
    if (typeof spawnHitFx === 'function') spawnHitFx({ x: target.point.x, y: target.point.y, z: target.point.z }, { x: gunDir.x, z: gunDir.z }, { heavy: def.heavy, blocked: false, weapon: 'gun' });
    if (typeof onDealtDamage === 'function') onDealtDamage(def);
  }
  if (thirdPerson && selfBodyReady) {
    selfBody.userData.parts.handR.getWorldPosition(gunMuzzle);
    gunMuzzle.addScaledVector(gunDir, 0.24);
  } else {
    gunMuzzle.copy(camera.position);
    const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    gunMuzzle.x += rx * 0.14 + gunDir.x * 0.28;
    gunMuzzle.z += rz * 0.14 + gunDir.z * 0.28;
    gunMuzzle.y += -0.10 + gunDir.y * 0.28;
  }
  spawnTracer(gunMuzzle, gunPoint, def.color, def.heavy ? 0.007 : 0.0055);
  spawnMuzzleFlash(gunMuzzle, 0xffc46a);
  camShake = Math.max(camShake, def.heavy ? 0.46 : 0.30);
  FIGHT.atk.stopT = Math.max(FIGHT.atk.stopT || 0, VM_HITSTOP_GUN);
  if (typeof sfx === 'function') sfx('shot');
  player.pitch = clamp(player.pitch + (def.heavy ? 0.024 : 0.015), pitchLo(), pitchHi());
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
  if (FIGHT.dead || FIGHT.downed) return;
  if (def.key === 'gun') { fireGun(def); return; }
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
    const crit = rollCrit(step, isCounter);
    if (crit) anyCrit = true; if (isCounter) counter = true;
    const dmg = Math.max(1, Math.round(def.dmg * (crit ? COMBOS.critMul : 1)));
    const kb = def.knock * (crit ? COMBOS.critKnock : 1);
    if (!fxDone && typeof spawnHitFx === 'function') {
      fxDone = true;
      const dd = d || 1;
      spawnHitFx({ x: r.cur.x - dx / dd * 0.16, y: (r.cur.y || 0) + 1.32, z: r.cur.z - dz / dd * 0.16 }, { x: dx, z: dz }, { heavy: def.heavy, blocked: false, weapon: def.key });
    }
    sendFight({ t: 'hit', i: MP.myId, to: id, d: dmg, w: def.key, a: def.action, kb, crit: crit ? 1 : 0 });
    FIGHT.hitLog[id] = totalT;
  });
  if (any) {
    FIGHT.hitMark = 0.24; camShake = Math.max(camShake, anyCrit ? 0.42 : 0.16 + (def.heavy ? 0.10 : 0));
    // micro-hitstop (local attack timeline only) + view-model recoil kick on the landing frame
    FIGHT.atk.stopT = Math.max(FIGHT.atk.stopT || 0, def.heavy ? VM_HITSTOP_HEAVY : VM_HITSTOP_MELEE);
    vmPlay('impact', VM_IMPACT_DUR, def.heavy ? 1 : 0.62);
    if (typeof sfx === 'function') sfx(anyCrit ? 'impact' : 'hit');
    registerComboLand();
    if (anyCrit) { showToast('CRITICAL HIT!' + (counter ? ' · COUNTER' : ''), true); if (typeof impactFrame === 'function') impactFrame(0.85); }
    if (typeof onDealtDamage === 'function') onDealtDamage(def);
    if (typeof onMeleeLand === 'function') onMeleeLand(def);
  }
}
function killSelf() {
  FIGHT.dead = true; FIGHT.deadAt = totalT; FIGHT.atk.on = false; FIGHT.wpn = ''; FIGHT.ammo = 0; refreshViewWeapon();
  if (seated) standUp();
  if (mpNetActive()) mpSendState();
}
function applyHit(d) {
  if (FIGHT.dead || FIGHT.downed || !roundAllowsFight()) return;
  if (MOVE.invuln > 0) return;                        // roll i-frames (victim-authoritative)
  let dmg = Math.max(1, Math.min(140, +d.d || 10));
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
  FIGHT.hitFlash = blocked ? 0.55 : 1; camShake = Math.max(camShake, blocked ? 0.35 : 0.75 + (action === 'heavy' ? 0.3 : 0));
  // first-person flinch / guard push-back on the view model
  if (blocked) vmPlay('guardhit', VM_GUARDHIT_DUR + (action === 'heavy' ? 0.06 : 0), action === 'heavy' ? 1.25 : 0.85);
  else vmPlay('flinch', VM_FLINCH_DUR + (action === 'heavy' ? 0.06 : 0), action === 'heavy' ? 1.3 : 1);
  {
    const hdir = atk ? { x: player.x - atk.cur.x, z: player.z - atk.cur.z } : null;
    if (typeof spawnHitFx === 'function') spawnHitFx({ x: player.x - Math.sin(player.yaw) * 0.22, y: player.y + 1.32, z: player.z - Math.cos(player.yaw) * 0.22 }, hdir, { heavy: action === 'heavy', blocked, weapon: d.w || '' });
    if (!blocked && action === 'heavy' && d.w && d.w !== 'gun' && typeof impactFrame === 'function') impactFrame(1);
  }
  if (atk && !blocked) {
    const dx = player.x - atk.cur.x, dz = player.z - atk.cur.z, L = Math.hypot(dx, dz) || 1;
    const kb = Math.max(1.2, Math.min(6.5, +d.kb || 2.2));
    player.vx += dx / L * kb; player.vz += dz / L * kb;
  }
  if (d.crit) { showToast('CRITICAL HIT!', true); camShake = Math.max(camShake, 0.55); if (typeof impactFrame === 'function') impactFrame(0.7); }
  if (FIGHT.hp <= 0) {
    const hostile = d.i && d.i !== MP.myId;
    if ((mpNetActive() || (typeof botHostActive === 'function' && botHostActive())) && FIGHT.round.st === 'live' && !blocked && hostile) enterDowned(d.i);
    else { killSelf(); if (typeof sfx === 'function') sfx('ko'); }
  }
  if (mpNetActive()) mpSendState();
}

/* ---------- HUD (banner, HP bars, own card, hit flash, hit marker) ---------- */
const fightEl = document.createElement('div'); fightEl.id = 'fight';
fightEl.innerHTML = `
  <div id="banner"><div id="banner-main"></div><div id="banner-sub"></div></div>
  <div id="hpbars"></div>
  <div id="selfcard"><div class="sc-top"><span id="selfname">YOU</span><span class="sc-wpn"><span id="selfwpn">FISTS</span><span id="selfammo"></span></span></div><div class="hpbar"><i id="selfbar"></i></div><div class="sc-en"><span>ENERGY</span><div class="enbar"><i id="selfen"></i></div></div><div class="sc-act"><span id="selfact">READY</span><span id="selfroll">${IS_MOBILE ? 'DODGE' : 'X DODGE'}</span></div></div>`;
ui.appendChild(fightEl);
const dmgEl = document.createElement('div'); dmgEl.id = 'dmgflash'; ui.appendChild(dmgEl);
const hmEl = document.createElement('div'); hmEl.id = 'hitmark'; ui.appendChild(hmEl);
const finishBarEl = document.createElement('div'); finishBarEl.id = 'finishbar';
finishBarEl.innerHTML = '<span class="fb-t">FINISHER</span><button data-f="0">1 · BRUTAL</button><button data-f="1">2 · HUMILIATING</button><button data-f="2">3 · THEATRICAL</button>';
ui.appendChild(finishBarEl);
finishBarEl.addEventListener('pointerdown', e => { const b = e.target.closest ? e.target.closest('button') : null; if (!b) return; e.stopPropagation(); e.preventDefault(); chooseFinisher(+b.dataset.f); });
addEventListener('keydown', e => {
  const F = FIGHT.finisher; if (!F || !F.offer) return;
  if (e.code === 'Digit1' || e.code === 'Numpad1') { chooseFinisher(0); e.stopImmediatePropagation(); e.preventDefault(); }
  else if (e.code === 'Digit2' || e.code === 'Numpad2') { chooseFinisher(1); e.stopImmediatePropagation(); e.preventDefault(); }
  else if (e.code === 'Digit3' || e.code === 'Numpad3') { chooseFinisher(2); e.stopImmediatePropagation(); e.preventDefault(); }
}, true);
let hpHtmlT = 0, hpSig = '', bannerCache = '';
function updateFightUI(dt) {
  const R = FIGHT.round, net = mpNetActive() || (typeof botHostActive === 'function' && botHostActive());
  // hit flash + marker
  dmgEl.style.opacity = String(Math.min(0.85, FIGHT.hitFlash * 0.8).toFixed(3));
  hmEl.style.opacity = FIGHT.hitMark > 0 ? Math.min(1, FIGHT.hitMark / 0.12).toFixed(2) : '0';
  // own card
  const hpPc = Math.max(0, Math.min(100, FIGHT.hp / maxHpVal() * 100));
  const sb = $('#selfbar'); sb.style.width = hpPc + '%';
  sb.style.background = hpPc > 55 ? '#4dd47a' : hpPc > 25 ? '#f0b040' : '#f04a3a';
  const se = $('#selfen'); se.style.width = FIGHT.en + '%';
  se.style.background = FIGHT.en > 35 ? '#65d8ff' : FIGHT.en > 15 ? '#f0b040' : '#f04a3a';
  $('#selfcard').classList.toggle('tired', FIGHT.noEnT > 0 || FIGHT.en < 18);
  const wDef = FIGHT.wpn ? WEAPONS[FIGHT.wpn] : null;
  const wpnName = wDef ? wDef.name : 'FISTS';
  if ($('#selfwpn').textContent !== wpnName) $('#selfwpn').textContent = wpnName;
  $('#selfwpn').classList.toggle('rare', !!(wDef && wDef.rare));
  const ammoTxt = wDef && wDef.ammo ? String(FIGHT.ammo) : '';
  if ($('#selfammo').textContent !== ammoTxt) $('#selfammo').textContent = ammoTxt;
  $('#selfammo').style.display = ammoTxt ? 'inline-flex' : 'none';
  let act = 'READY';
  if (MOVE.rollT > 0) act = 'DODGE';
  else if (MOVE.guardBreak > 0) act = 'GUARD BROKEN';
  else if (MOVE.blocking) act = 'BLOCK';
  else if (FIGHT.atk.on) act = FIGHT.atk.action === 'heavy' ? 'HEAVY' : (FIGHT.atk.action === 'kick' ? 'KICK' : 'LIGHT');
  else if (FIGHT.noEnT > 0) act = 'NO ENERGY';
  if ($('#selfact').textContent !== act) $('#selfact').textContent = act;
  const rollTxt = MOVE.rollCd > 0.02 ? 'ROLL ' + MOVE.rollCd.toFixed(1) : (IS_MOBILE ? 'DODGE' : 'X DODGE');
  if ($('#selfroll').textContent !== rollTxt) $('#selfroll').textContent = rollTxt;
  $('#selfcard').classList.toggle('guard', MOVE.blocking);
  $('#selfcard').classList.toggle('broken', MOVE.guardBreak > 0);
  // finisher chooser buttons visibility
  {
    const fb = document.getElementById('finishbar');
    if (fb) { const on = !!(FIGHT.finisher && FIGHT.finisher.offer); if (fb.classList.contains('show') !== on) fb.classList.toggle('show', on); }
  }
  // banner
  let main = '', sub = '';
  if (net) {
    if (FIGHT.downed) { main = 'DOWNED'; sub = (FIGHT.finisher && FIGHT.finisher.incoming) ? 'FINISHER INCOMING…' : 'WAITING FOR THE FINISHER…'; }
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
      else { main = ''; sub = MATCH.started ? 'NEXT ROUND SOON…' : (hostNow ? 'FREE ROAM · PRESS START MATCH' : 'FREE ROAM · WAITING FOR HOST TO START'); }
    } else { sub = 'WAITING FOR A SECOND PLAYER…'; }
  } else {
    if (FIGHT.dead) { main = 'KNOCKED OUT'; sub = 'PRESS R TO RESET'; }
  }
  const cache = main + '|' + sub;
  if (cache !== bannerCache) {
    bannerCache = cache;
    $('#banner-main').textContent = main; $('#banner-sub').textContent = sub;
    $('#banner').className = main ? (R.st === 'countdown' ? 'big num' : 'big') : (sub ? 'small' : '');
  }
  // HP bars for everyone (throttled)
  hpHtmlT -= dt; if (hpHtmlT > 0) return; hpHtmlT = 0.12;
  if (!net) { if (hpHtmlT > 0) hpHtmlT = 0; }
  const list = [{ id: MP.myId || 'me', n: MP.name || 'You', c: MP.color, hp: FIGHT.hp, dead: FIGHT.dead, me: true }];
  if (net) MP.remotes.forEach((r, id) => list.push({ id, n: r.name || 'Player', c: r.color, hp: r.tgt ? r.tgt.hp : maxHpVal(), dead: r.tgt ? r.tgt.dead : false }));
  const sig = list.map(p => p.id + ':' + Math.round(p.hp) + (p.dead ? 'D' : '')).join('|') + (MP.name || '');
  if (sig !== hpSig) {
    hpSig = sig;
    const cards = list.map(p => {
      const col = '#' + new THREE.Color(p.c || 0x3b6ea8).getHexString();
      const pc = Math.max(0, Math.min(100, p.hp / maxHpVal() * 100));
      const bc = pc > 55 ? '#4dd47a' : pc > 25 ? '#f0b040' : '#f04a3a';
      return '<div class="hpc' + (p.dead ? ' dead' : '') + (p.me ? ' me' : '') + '" style="--pc:' + col + '"><div class="hpn"><i style="background:' + col + '"></i><span class="hpname">' + String(p.n).slice(0, 12) + (p.dead ? ' ☠' : '') + '</span><span class="hpnum">' + Math.max(0, Math.round(p.hp)) + '</span></div><div class="hpbar"><i style="width:' + pc + '%;background:' + bc + '"></i></div></div>';
    });
    $('#hpbars').innerHTML = cards.length === 2 ? cards[0] + '<div class="vs">VS</div>' + cards[1] : cards.join('');
  }
}

/* ---------- downed / finisher flow ---------- */
function updateFinisher(dt) {
  const R = FIGHT.round;
  if (FIGHT.downed) {
    const F = FIGHT.finisher;
    if (F && F.incoming) {
      F.t += dt;
      if (F.t >= 0.95) { F.t = 0; killSelf(); }
    } else if (totalT - FIGHT.downT > 6.5) {
      killSelf();   // timeout fallback: rounds never stall
    }
    return;
  }
  const F = FIGHT.finisher;
  if (F && F.offer) {
    F.t += dt;
    const r = MP.remotes.get(F.victim);
    const alive = !!(r && r.tgt && r.tgt.dn && !r.tgt.dead);
    if (!alive) { FIGHT.finisher = null; return; }
    if (F.t > 6) chooseFinisher(Math.floor(Math.random() * 3));
    return;
  }
  if (F && F.active) { F.animT = Math.max(0, F.animT - dt); if (F.animT <= 0) FIGHT.finisher = null; return; }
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
  // combo decay + buffered follow-up attacks
  if (FIGHT.comboT > 0) { FIGHT.comboT = Math.max(0, FIGHT.comboT - dt); if (FIGHT.comboT <= 0) FIGHT.comboN = 0; }
  if (FIGHT.comboShow > 0) FIGHT.comboShow = Math.max(0, FIGHT.comboShow - dt);
  if (FIGHT.buffer) {
    FIGHT.buffer.t -= dt;
    if (FIGHT.buffer.t <= 0) FIGHT.buffer = null;
    else if (!FIGHT.atk.on && FIGHT.cd <= 0 && !FIGHT.dead && !FIGHT.downed && !(FIGHT.finisher && FIGHT.finisher.active)) { const b = FIGHT.buffer; FIGHT.buffer = null; triggerAttack(b.action); }
  }
  updateFinisher(dt);
  FIGHT.cd = Math.max(0, FIGHT.cd - dt);
  FIGHT.hitFlash = Math.max(0, FIGHT.hitFlash - dt * 2.2);
  FIGHT.hitMark = Math.max(0, FIGHT.hitMark - dt);
  FIGHT.noEnT = Math.max(0, FIGHT.noEnT - dt);
  if (!FIGHT.dead && !FIGHT.atk.on && !MOVE.blocking && MOVE.rollT <= 0 && MOVE.guardBreak <= 0) {
    FIGHT.en = Math.min(ENERGY.max, FIGHT.en + dt * ENERGY.regen * (typeof enRegenMul === 'function' ? enRegenMul() : 1));
  }
  // own death fall
  FIGHT.deathK = Math.min(1, Math.max(0, FIGHT.deathK + (FIGHT.dead ? dt * 3.2 : -dt * 6)));
  if (typeof selfBody !== 'undefined') { const dk = FIGHT.deathK * FIGHT.deathK * (3 - 2 * FIGHT.deathK); selfBody.rotation.x = 1.45 * dk; }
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
  if (!atk.on && FIGHT.wpn === 'gun' && FIGHT.ammo <= 0) {
    FIGHT.wpn = ''; FIGHT.ammo = 0; refreshViewWeapon();
    if (mpNetActive()) mpSendState();
  }
  document.body.classList.toggle('gun', FIGHT.wpn === 'gun');
  document.body.classList.toggle('blocking', MOVE.blocking);
  document.body.classList.toggle('rolling', MOVE.rollT > 0);
  // weapon pickup (walk over it)
  if (!FIGHT.dead && !FIGHT.wpn && player.y < 0.4 && FIGHT.weapons.size) {
    FIGHT.weapons.forEach((w, k) => {
      if (FIGHT.wpn) return;
      if (Math.hypot(player.x - w.x, player.z - w.z) < 0.55) {
        FIGHT.wpn = k; FIGHT.ammo = WEAPONS[k].ammo || 0; refreshViewWeapon(); removeWeaponModel(k);
        if (typeof sfx === 'function') sfx('pickup');
        sendFight({ t: 'take', k, by: MP.myId });
        FIGHT.hitMark = 0.3;
      }
    });
  }
  // world pickup animation
  FIGHT.weapons.forEach(w => {
    w.ph += dt; w.tag.position.y = 0.66 + Math.sin(w.ph * 2.2) * 0.035;
    w.holder.rotation.y += dt * 1.1;
    const s = 1 + Math.sin(w.ph * 3.1) * 0.06; w.ring.scale.set(s, s, 1);
  });
  // view model: phased/eased keyframe clips evaluated on the camera-attached rig
  refreshViewWeapon();
  vmTick(dt, atk);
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
    const n = 1 + [...MP.conns.values()].filter(c => c.open).length + (typeof botCount === 'function' ? botCount() : 0);
    const changed = R.nPlayers !== n; R.nPlayers = n;
    if (n < 2) { if (R.st !== 'idle') hostSetRound('idle'); }
    else if (!MATCH.started) {
      // manual start: everyone hangs out in free roam until the host presses START MATCH
      if (R.st !== 'free') { hostSetRound('free', { room: R.room || 'bedroom' }); hostFreeInitial(); }
      else { hostFreeTick(dt); if (changed && mpNetActive() && MP.isHost) { const list = []; FIGHT.weapons.forEach((w, k) => list.push({ k, x: w.x, z: w.z })); mpRelay({ t: 'wpn', list }, null); } }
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
  WEAPONS, PUNCH, ACTIONS, FIGHT, MATCH, SPAWN_ROOMS, ROOM_WSPOTS, FREE_SPOTS, COMBOS, FINISHERS, attack: triggerAttack, roll: startRoll, applyHit, killSelf, resetSelf, hostSpawnWeapons, setWeapons, attackSpec, pickDropKey, showToast, startMatch, endMatch, hostStartCountdown, hostFreeInitial, chooseFinisher, enterDowned, onFinishMsg,
  state: () => ({ hp: FIGHT.hp, dead: FIGHT.dead, wpn: FIGHT.wpn, ammo: FIGHT.ammo, en: +FIGHT.en.toFixed(1), noEnT: +FIGHT.noEnT.toFixed(2), round: { ...FIGHT.round }, weapons: [...FIGHT.weapons.keys()], atk: { on: FIGHT.atk.on, t: +FIGHT.atk.t.toFixed(2), kind: FIGHT.atk.kind, action: FIGHT.atk.action }, block: MOVE.blocking, rollT: +MOVE.rollT.toFixed(2), rollCd: +MOVE.rollCd.toFixed(2), invuln: +MOVE.invuln.toFixed(2), hitMark: FIGHT.hitMark, gunFx: gunFx.length, doHit })
};