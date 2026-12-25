/* ================= FEATURE PACK: IRISH SETTER DOG, LEVELS, BOTS, BUFFS, HIT FX & IMPACT FRAMES =================
   - Jazzy the Irish Setter roams only the living room; pet once per fight for a random 10 second buff
   - Persistent level system per username (max level 20): XP from every fight, 20 cosmetic/upgrade rewards
   - Optional bots (solo or hosted online): BOTS button in the ROOM panel
   - Longer fights: 300 HP, +5% HP every 3 s when stamina is at least 75%
   - Blood, hit sparks and blood splats; heavy weapon hits trigger impact frames + hit-stop
   This file is loaded last; earlier parts call the hoisted helpers defined here. */

/* ============================== 1. PROGRESSION / LEVEL SYSTEM ============================== */
const MAX_LEVEL = 20;
const PROG = { KEY: 'room3d-levels', name: '', xp: 0, level: 1, uiT: 0 };
const REWARDS = [
  { lv: 1, kind: 'cos', id: 'badge_rookie', name: 'ROOKIE badge', desc: 'Your HUD shows the ROOKIE title.' },
  { lv: 2, kind: 'up', id: 'speed2', name: 'Fleet Feet', desc: '+4% walk and sprint speed.' },
  { lv: 3, kind: 'cos', id: 'bandana', name: 'Red bandana', desc: 'Jazzy wears a red bandana.' },
  { lv: 4, kind: 'up', id: 'en4', name: 'Efficient Strikes', desc: '-8% stamina cost for every action.' },
  { lv: 5, kind: 'cos', id: 'frame_bronze', name: 'BRONZE badge', desc: 'Bronze level frame and badge.' },
  { lv: 6, kind: 'up', id: 'kb6', name: 'Heavy Hands', desc: 'Heavy attacks knock back 15% further.' },
  { lv: 7, kind: 'up', id: 'enregen7', name: 'Second Wind', desc: '+15% stamina regen.' },
  { lv: 8, kind: 'up', id: 'regen8', name: 'Steady Heart', desc: 'Stamina healing (+5% HP / 3s) starts at 65% stamina instead of 75%.' },
  { lv: 9, kind: 'up', id: 'grit9', name: 'Cornered Grit', desc: '+10% damage while below 25% HP.' },
  { lv: 10, kind: 'up', id: 'frenzy10', name: 'Frenzy', desc: 'Heavy melee weapon hits have a 7% chance to give +20% damage for 7 seconds.' },
  { lv: 11, kind: 'up', id: 'roll11', name: 'Quick Roll', desc: '-12% dodge cooldown.' },
  { lv: 12, kind: 'cos', id: 'frame_silver', name: 'SILVER badge', desc: 'Silver level frame and VETERAN title.' },
  { lv: 13, kind: 'up', id: 'pet13', name: 'Best Friends', desc: 'Dog buffs last 3 seconds longer.' },
  { lv: 14, kind: 'up', id: 'melee14', name: 'Weapon Master', desc: '+8% damage with melee weapons.' },
  { lv: 15, kind: 'cos', id: 'crown', name: 'Golden crown', desc: 'A small golden crown on your third-person avatar.' },
  { lv: 16, kind: 'up', id: 'rollinv16', name: 'Untouchable', desc: 'Dodge invulnerability lasts 0.05 seconds longer.' },
  { lv: 17, kind: 'up', id: 'block17', name: 'Iron Guard', desc: '-20% damage taken while blocking.' },
  { lv: 18, kind: 'cos', id: 'frame_gold', name: 'GOLD badge', desc: 'Gold level frame and CHAMPION title.' },
  { lv: 19, kind: 'up', id: 'pet19', name: 'Soulmate', desc: 'Dog buffs are 25% stronger.' },
  { lv: 20, kind: 'up', id: 'legend20', name: 'LEGEND', desc: 'Your hits heal you for 3% of damage dealt. LEGEND frame and title.' }
];
const REWARD_BY_LV = {}; for (const r of REWARDS) REWARD_BY_LV[r.lv] = r;
function xpNeed(level) { return 80 + 50 * (level - 1) + 8 * (level - 1) * (level - 1); }
function xpInfo(xp) {
  let level = 1, rem = Math.max(0, Math.floor(xp || 0));
  while (level < MAX_LEVEL && rem >= xpNeed(level)) { rem -= xpNeed(level); level++; }
  const need = level >= MAX_LEVEL ? 0 : xpNeed(level);
  return { level, rem, need, pct: level >= MAX_LEVEL ? 100 : Math.min(100, rem / need * 100) };
}
function levelTitle(l) { return l >= 20 ? 'LEGEND' : l >= 18 ? 'CHAMPION' : l >= 15 ? 'MASTER' : l >= 12 ? 'VETERAN' : l >= 10 ? 'BRAWLER' : l >= 5 ? 'BRONZE' : l >= 3 ? 'SCOUT' : l >= 1 ? 'ROOKIE' : 'NEWCOMER'; }
/* exact XP needed to advance `levels` full levels from the current level (sum of xpNeed thresholds, capped at MAX_LEVEL) */
function xpForLevelGain(levels) {
  const gain = Math.max(0, Number(levels) || 0);
  if (gain <= 0) return 0;
  const info = xpInfo(PROG.xp);
  if (info.level >= MAX_LEVEL) return 0;
  let lv = info.level, rem = gain, xp = 0;
  while (rem > 1e-9 && lv < MAX_LEVEL) {
    const step = Math.min(1, rem);
    xp += xpNeed(lv) * step;
    rem -= step; lv++;
  }
  // also cover the partial current bar + the fractional next level (whichever is larger guarantees >= gain levels)
  let xp2 = info.need > 0 ? Math.max(0, info.need - info.rem) : 0, lv2 = info.level + 1, rem2 = Math.max(0, gain - 1);
  while (rem2 > 1e-9 && lv2 < MAX_LEVEL) {
    const step = Math.min(1, rem2);
    xp2 += xpNeed(lv2) * step;
    rem2 -= step; lv2++;
  }
  return Math.ceil(Math.max(xp, xp2));
}
function progNameKey() {
  // signed-in game accounts own their level progress (stored/synced via the server account)
  try { const cs = window.__casino && window.__casino.CS; if (cs && cs.user) return String(cs.user).toLowerCase(); } catch (e) { }
  const el = document.getElementById('mp-name');
  const n = ((el && el.value.trim()) || MP.name || 'Player').toLowerCase().replace(/\s+/g, ' ').slice(0, 24);
  return n || 'player';
}
function loadProg() {
  const key = progNameKey();
  let all = {};
  try { all = JSON.parse(localStorage.getItem(PROG.KEY) || '{}') || {}; } catch (e) { all = {}; }
  const rec = all[key];
  PROG.name = key; PROG.xp = (rec && typeof rec.xp === 'number' && isFinite(rec.xp)) ? Math.max(0, rec.xp) : 0;
  PROG.level = xpInfo(PROG.xp).level;
  updateProgUI(true); applyCosmetics(); if (levelsOpen) updateLevelsModal();
}
function saveProg() {
  try {
    let all = {}; try { all = JSON.parse(localStorage.getItem(PROG.KEY) || '{}') || {}; } catch (e) { all = {}; }
    all[PROG.name || progNameKey()] = { xp: Math.round(PROG.xp), at: Date.now() };
    localStorage.setItem(PROG.KEY, JSON.stringify(all));
  } catch (e) { }
}
function playerLevel() { return PROG.level; }
function hasReward(lv) { return PROG.level >= lv; }

function addXP(n, win) {
  const m = Math.max(0, Math.round(+n || 0)); if (!m) return null;
  const before = PROG.level;
  PROG.xp += m;
  const info = xpInfo(PROG.xp); PROG.level = info.level;
  saveProg();
  try { if (typeof window.__casinoOnXP === 'function') window.__casinoOnXP(PROG.xp); } catch (e) { }
  if (PROG.level > before) {
    const r = REWARD_BY_LV[PROG.level];
    if (typeof sfx === 'function') sfx('levelup');
    showToast('LEVEL ' + PROG.level + '! ' + (r ? r.name + ' — ' + r.desc : '') + ' · +' + m + ' XP', true);
    applyCosmetics();
    if (typeof screenFxPulse === 'function') screenFxPulse('level', 1);
    try {
      const P26 = (typeof window !== 'undefined') ? window.__polish26 : null;
      if (P26 && P26.sparkle && typeof player !== 'undefined') P26.sparkle(player.x, player.y + 1.0, player.z, 26, 0.6, 1.5, 0xffe08a);
    } catch (e) { }
  } else {
    showToast((win ? 'VICTORY' : 'FIGHT OVER') + ' · +' + m + ' XP', !!win);
    if (win && typeof screenFxPulse === 'function') screenFxPulse('pickup', 0.5);
  }
  updateProgUI(true); if (levelsOpen) updateLevelsModal();
  return { xp: m, level: PROG.level, leveled: PROG.level > before };
}

/* ============================== 2. BUFFS, REWARD EFFECTS & DAMAGE MATH ============================== */
const BUF = { pet: { kind: '', t: 0, dur: 0, str: 1 }, frenzy: { t: 0 } };
let DMG_DEALT = 0, petRegenT = 0, regenT = 0, healFlash = 0;
const XP = { lastSeq: -1, awardSeq: -1 };
function petActive(kind) { return BUF.pet.t > 0 && BUF.pet.kind === kind; }
function speedMul() { let m = 1; if (hasReward(2)) m *= 1.04; if (petActive('speed')) m *= 1 + 0.35 * BUF.pet.str; return m; }
function enCostMul() { return hasReward(4) ? 0.92 : 1; }
function enRegenMul() { return hasReward(7) ? 1.15 : 1; }
function rollCdMul() { return hasReward(11) ? 0.88 : 1; }
function rollInvulnBonus() { return hasReward(16) ? 0.05 : 0; }
function blockChipMul() { return hasReward(17) ? 0.8 : 1; }
function isMeleeWeaponKey(k) { return !!k && k !== 'punch' && k !== 'kick' && k !== 'gun' && !!(typeof WEAPONS !== 'undefined' && WEAPONS[k]); }
function modifyAttackSpec(spec) {
  let m = 1;
  if (isMeleeWeaponKey(spec.key) && hasReward(14)) m *= 1.08;
  if (hasReward(9) && FIGHT.hp < 0.25 * maxHpVal()) m *= 1.10;
  if (petActive('dmg')) m *= 1 + 0.30 * BUF.pet.str;
  if (BUF.frenzy.t > 0) m *= 1.20;
  spec.dmg = Math.max(1, Math.round(spec.dmg * m));
  if (spec.heavy && hasReward(6)) spec.knock *= 1.15;
  if (petActive('cd')) { const k = 1 - 0.35 * BUF.pet.str; spec.cd *= k; spec.dur *= k; spec.hitT *= k; }
  return spec;
}
function onDealtDamage(def) {
  DMG_DEALT += Math.max(0, def && def.dmg || 0);
  if (hasReward(20) && !FIGHT.dead && FIGHT.hp > 0 && FIGHT.hp < maxHpVal()) {
    FIGHT.hp = Math.min(maxHpVal(), FIGHT.hp + (def.dmg || 0) * 0.03);
  }
}
function onMeleeLand(def) {
  if (!def) return;
  if (def.heavy && isMeleeWeaponKey(def.key)) {
    if (hasReward(10) && Math.random() < 0.07) {
      BUF.frenzy.t = 7;
      showToast('FRENZY! +20% DAMAGE · 7s', true);
      if (typeof sfx === 'function') sfx('pickup');
    }
    // impact frame for heavy weapon hits is triggered centrally in doHit (all heavy/crit/finisher hits)
  }
}

/* ============================== 3. HIT FX: BLOOD, SPARKS, SPLATS ============================== */
const FX = { parts: [], splats: [] };
/* grayscale FX sprite sources (white -> tinted by material colour): droplet / spark / mist / splat / ring */
const fxCv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const fxDropCanvas = fxCv(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  // teardrop: round head + short tail (motion-stretched droplet)
  const gr = g.createRadialGradient(28, 30, 2, 30, 32, 26);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(235,235,235,.92)');
  gr.addColorStop(0.8, 'rgba(180,180,180,.42)'); gr.addColorStop(1, 'rgba(160,160,160,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(30, 32, 20, 0, 6.2832); g.fill();
  const tail = g.createLinearGradient(30, 12, 44, 4);
  tail.addColorStop(0, 'rgba(230,230,230,.9)'); tail.addColorStop(1, 'rgba(200,200,200,0)');
  g.fillStyle = tail; g.beginPath(); g.moveTo(22, 20); g.quadraticCurveTo(38, 10, 46, 3); g.quadraticCurveTo(37, 16, 34, 24); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(24, 26, 4.4, 0, 6.2832); g.fill();
});
const fxSparkCanvas = fxCv(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  // 4-point hot star + diagonal secondary spikes, additive-friendly soft falloff
  const star = (pts, len, wd, a) => {
    g.save(); g.translate(32, 32); g.rotate(pts);
    const gr = g.createLinearGradient(0, 0, len, 0);
    gr.addColorStop(0, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(0.35, 'rgba(255,238,200,' + (a * 0.8) + ')'); gr.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, -wd); g.lineTo(len, 0); g.lineTo(0, wd); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0, -wd); g.lineTo(-len * 0.45, 0); g.lineTo(0, wd); g.closePath(); g.fill();
    g.restore();
  };
  star(0, 30, 4.2, 0.95); star(Math.PI / 2, 30, 4.2, 0.95);
  star(Math.PI / 4, 19, 2.6, 0.65); star(-Math.PI / 4, 19, 2.6, 0.65);
  const core = g.createRadialGradient(32, 32, 0, 32, 32, 13);
  core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.4, 'rgba(255,244,214,.85)'); core.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = core; g.beginPath(); g.arc(32, 32, 13, 0, 6.2832); g.fill();
});
const fxMistCanvas = fxCv(128, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const puff = (x, y, r, a) => {
    const gr = g.createRadialGradient(x, y, r * 0.15, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(0.55, 'rgba(240,240,240,' + (a * 0.5) + ')'); gr.addColorStop(1, 'rgba(230,230,230,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
  };
  puff(58, 64, 40, 0.55); puff(78, 58, 34, 0.45); puff(48, 74, 26, 0.4); puff(84, 78, 24, 0.35); puff(64, 46, 24, 0.3);
});
const fxDropTex = new THREE.CanvasTexture(fxDropCanvas);
const fxSparkTex = new THREE.CanvasTexture(fxSparkCanvas);
const fxMistTex = new THREE.CanvasTexture(fxMistCanvas);
[fxDropTex, fxSparkTex, fxMistTex].forEach(t => { t.encoding = THREE.sRGBEncoding; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; });
const fxBloodA = new THREE.SpriteMaterial({ map: fxDropTex, color: 0xb01a16, transparent: true, opacity: 0.95, depthWrite: false, fog: false });
const fxBloodB = new THREE.SpriteMaterial({ map: fxDropTex, color: 0x7c0d0c, transparent: true, opacity: 0.95, depthWrite: false, fog: false });
const fxSparkM = new THREE.SpriteMaterial({ map: fxSparkTex, color: 0xffe8a8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
const splatTex = canvasTex(160, 160, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const cx = 80, cy = 80;
  const lobe = (x, y, rx, ry, rot, a) => { g.fillStyle = 'rgba(116,9,10,' + a + ')'; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 6.2832); g.fill(); };
  lobe(cx, cy, 33, 26, 0.3, 0.94);
  lobe(cx - 15, cy + 7, 20, 15, -0.4, 0.94);
  lobe(cx + 18, cy - 6, 17, 13, 0.8, 0.94);
  // radial impact streaks
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * 6.2832 + 0.17, d0 = 22 + (k % 3) * 5, len = 8 + ((k * 37) % 24);
    g.strokeStyle = 'rgba(116,9,10,' + (0.5 + (k % 4) * 0.12).toFixed(2) + ')';
    g.lineWidth = 1.1 + (k % 3) * 1.0; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + Math.cos(a) * d0, cy + Math.sin(a) * d0); g.lineTo(cx + Math.cos(a) * (d0 + len), cy + Math.sin(a) * (d0 + len)); g.stroke();
  }
  // satellite droplets (elliptical, pointing away from centre)
  for (let k = 0; k < 24; k++) {
    const a = rr(0, 6.2832), d = rr(34, 68), rx = rr(1.8, 6.5);
    g.fillStyle = 'rgba(116,9,10,' + rr(0.68, 0.95).toFixed(2) + ')';
    g.beginPath(); g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rx, rx * 0.72, a, 0, 6.2832); g.fill();
  }
  // wet sheen
  const hl = g.createRadialGradient(cx - 10, cy - 10, 0, cx - 10, cy - 10, 15);
  hl.addColorStop(0, 'rgba(255,130,118,.38)'); hl.addColorStop(1, 'rgba(255,130,118,0)');
  g.fillStyle = hl; g.beginPath(); g.arc(cx - 10, cy - 10, 15, 0, 6.2832); g.fill();
});
const fxRingTex = canvasTex(128, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  // crisp shockwave: bright leading edge, soft inner wake, faint 12-spoke burst
  const gr = g.createRadialGradient(64, 64, 34, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.62, 'rgba(255,236,206,.28)');
  gr.addColorStop(0.86, 'rgba(255,244,222,.95)'); gr.addColorStop(1, 'rgba(255,180,120,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 62, 0, 6.2832); g.fill();
  g.save(); g.translate(64, 64); g.rotate(0.2);
  for (let i = 0; i < 12; i++) {
    g.rotate(Math.PI / 6);
    const len = i % 2 ? 26 : 36;
    const sg = g.createLinearGradient(18, 0, 18 + len, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.7, 'rgba(255,246,224,.75)'); sg.addColorStop(1, 'rgba(255,200,130,0)');
    g.fillStyle = sg; g.beginPath(); g.moveTo(18, 0); g.lineTo(18 + len, -1.6); g.lineTo(18 + len, 1.6); g.closePath(); g.fill();
  }
  g.restore();
});
const fxRingM = new THREE.SpriteMaterial({ map: fxRingTex, color: 0xffe2b8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
/* pooled hit-fx resources: one shared plane geometry for splats + reusable mist / splat materials (were created and
   disposed per hit → garbage + geometry re-upload on every punch) */
const fxSplatGeo = new THREE.PlaneGeometry(1, 1);
const fxMistPool = [], fxSplatMatPool = [];
function addFxPart(sp, vx, vy, vz, ttl, grav, grow) {
  scene.add(sp);
  FX.parts.push({ sp, vx, vy, vz, ttl, max: ttl, grav: grav === undefined ? 7.5 : grav, grow: grow || 0, s0: sp.scale.x });
}
function spawnHitFx(pos, dir, opts) {
  if (!pos) return;
  opts = opts || {};
  const heavy = !!opts.heavy, blocked = !!opts.blocked;
  let dx = dir && dir.x || 0, dz = dir && dir.z || 0;
  const L = Math.hypot(dx, dz);
  if (L > 0.001) { dx /= L; dz /= L; } else { dx = -Math.sin(player.yaw); dz = -Math.cos(player.yaw); }
  const rx = -dz, rz = dx;
  const P26 = (typeof window !== 'undefined') ? window.__polish26 : null;
  if (blocked) {
    // bright sparks fly off the guard
    for (let i = 0; i < (heavy ? 12 : 7); i++) {
      const sp = new THREE.Sprite(fxSparkM); sp.position.set(pos.x, pos.y, pos.z);
      const s = rr(0.035, 0.085); sp.scale.set(s, s, 1);
      const side = rr(-1.6, 1.6), up = rr(0.4, 2.2), fwd = rr(-0.6, 1.2);
      addFxPart(sp, (dx * fwd + rx * side), up, (dz * fwd + rz * side), rr(0.16, 0.32), 6.0, 0);
    }
    if (P26 && P26.sparks) P26.sparks(pos.x, pos.y, pos.z, dx, dz, heavy ? 14 : 8, 3.0, 0xffd88a, heavy);
    return;
  }
  // pooled additive hit sparks / hot embers + a little floor dust on heavy impacts
  if (P26) {
    if (P26.sparks) P26.sparks(pos.x, pos.y, pos.z, dx, dz, heavy ? 16 : 7, 2.6, 0xffb35a, heavy);
    if (heavy && P26.dust) {
      const fy = (typeof supportAt === 'function' ? supportAt(pos.x, pos.z) : 0) + 0.06;
      P26.dust(pos.x, Math.max(0.06, fy), pos.z, 6, 1.8, 0.14, 0.5, 0.5, 0.24, 0xcdb9a2);
    }
  }
  // blood droplets
  const n = heavy ? 16 : 9;
  for (let i = 0; i < n; i++) {
    const sp = new THREE.Sprite(Math.random() < 0.5 ? fxBloodA : fxBloodB);
    sp.position.set(pos.x + rr(-0.06, 0.06), pos.y + rr(-0.1, 0.1), pos.z + rr(-0.06, 0.06));
    const s = rr(0.045, 0.115) * (heavy ? 1.2 : 1); sp.scale.set(s, s, 1);
    const fwd = rr(0.6, heavy ? 3.2 : 2.2), side = rr(-1.5, 1.5), up = rr(0.5, 2.3);
    addFxPart(sp, dx * fwd + rx * side, up, dz * fwd + rz * side, rr(0.35, 0.68), 8.5, 0);
  }
  // mist puff (own material so it can fade — reused from a small pool)
  const mistM = fxMistPool.pop() || new THREE.SpriteMaterial({ map: fxMistTex, color: 0x96140f, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
  mistM.__pooled = 1; mistM.opacity = 0.55;
  const mist = new THREE.Sprite(mistM);
  mist.position.set(pos.x, pos.y, pos.z); const ms = heavy ? 0.34 : 0.24; mist.scale.set(ms, ms, 1);
  addFxPart(mist, dx * 0.5, 0.35, dz * 0.5, 0.24, 0.5, 2.2);
  // shockwave ring + hot additive sparks: always on heavy hits, and on every hit in ULTRA+ mode
  const ultraOn = !!(typeof window !== 'undefined' && window.__ultra && window.__ultra.on);
  if (heavy || ultraOn) {
    const ring = new THREE.Sprite(fxRingM); ring.position.set(pos.x, pos.y, pos.z);
    const rs = heavy ? 0.46 : 0.3; ring.scale.set(rs, rs, 1);
    addFxPart(ring, dx * 0.25, 0.2, dz * 0.25, heavy ? 0.30 : 0.26, 0.5, 6.5);
    const nSp = heavy ? 11 : 5;
    for (let i = 0; i < nSp; i++) {
      const sp = new THREE.Sprite(fxSparkM); sp.position.set(pos.x, pos.y, pos.z);
      const s = rr(0.04, 0.1); sp.scale.set(s, s, 1);
      const fwd = rr(1.0, 4.2), side = rr(-2.2, 2.2), up = rr(0.8, 2.8);
      addFxPart(sp, dx * fwd + rx * side, up, dz * fwd + rz * side, rr(0.22, 0.45), 5.5, 0);
    }
  }
  // floor splats
  const nSplat = heavy ? 2 : 1;
  for (let i = 0; i < nSplat; i++) {
    const sx = pos.x + dx * rr(0.25, 0.8) + rx * rr(-0.4, 0.4), sz = pos.z + dz * rr(0.25, 0.8) + rz * rr(-0.4, 0.4);
    const m = fxSplatMatPool.pop() || new THREE.MeshBasicMaterial({ map: splatTex, transparent: true, opacity: 0.82, depthWrite: false, fog: false });
    m.opacity = 0.82;
    const pl = new THREE.Mesh(fxSplatGeo, m); pl.rotation.x = -Math.PI / 2; pl.rotation.z = rr(0, 6.3);
    const ws = rr(0.28, 0.5) * (heavy ? 1.15 : 1);
    pl.scale.set(ws, ws, 1);
    pl.position.set(sx, (typeof supportAt === 'function' ? supportAt(sx, sz) : 0) + 0.013, sz);
    pl.renderOrder = 1;
    scene.add(pl);
    FX.splats.push({ mesh: pl, mat: m, ttl: 14, max: 14 });
  }
  while (FX.splats.length > 24) { const old = FX.splats.shift(); scene.remove(old.mesh); fxSplatMatPool.push(old.mat); }
}
function updateFx(dt) {
  for (let i = FX.parts.length - 1; i >= 0; i--) {
    const p = FX.parts[i]; p.ttl -= dt;
    if (p.ttl <= 0) {
      scene.remove(p.sp);
      const pm = p.sp.material;
      if (pm && pm !== fxBloodA && pm !== fxBloodB && pm !== fxSparkM) { if (pm.__pooled && fxMistPool.length < 8) { fxMistPool.push(pm); pm.opacity = 0; } else pm.dispose(); }
      FX.parts.splice(i, 1); continue;
    }
    p.vy -= p.grav * dt;
    p.sp.position.x += p.vx * dt; p.sp.position.y += p.vy * dt; p.sp.position.z += p.vz * dt;
    if (p.grow) { const s = p.s0 * (1 + (1 - p.ttl / p.max) * p.grow); p.sp.scale.set(s, s, 1); }
    if (p.sp.material && p.sp.material !== fxBloodA && p.sp.material !== fxBloodB && p.sp.material !== fxSparkM) p.sp.material.opacity = Math.max(0, 0.55 * (p.ttl / p.max));
    else if (p.ttl < 0.12) { const k = Math.max(0.1, p.ttl / 0.12); p.sp.scale.set(p.s0 * k, p.s0 * k, 1); }
    if (p.sp.position.y < 0.015 && p.vy < 0) { p.sp.position.y = 0.015; p.vy = 0; p.vx *= 0.4; p.vz *= 0.4; }
  }
  for (let i = FX.splats.length - 1; i >= 0; i--) {
    const s = FX.splats[i]; s.ttl -= dt;
    if (s.ttl <= 0) { scene.remove(s.mesh); fxSplatMatPool.push(s.mat); FX.splats.splice(i, 1); continue; }
    if (s.ttl < 2.5) s.mat.opacity = Math.max(0, 0.82 * (s.ttl / 2.5));
  }
}

/* ============================== 4. IMPACT FRAMES + HIT-STOP (HEAVY WEAPON HITS, CRITS, FINISHERS) ============================== */
const IMPACT = { t: 0, dur: 0.19, str: 1, realLast: performance.now(), fovSet: false };
let impactEl = null, impactCv = null, impactKey = '', impSpeedEl = null, impSpeedAnim = null;
const BASE_FOV = camera.fov;
const IMP_FREEZE = 0.055, IMP_STYL = 0.105;   // freeze beat, then styled beat, then fade back (total 0.19 s)
function impactFrame(strength) {
  if (typeof globalThis !== 'undefined' && globalThis.__ultra && typeof globalThis.__ultra.impact === 'function') globalThis.__ultra.impact(strength || 1);
  impactEl = impactEl || document.getElementById('impact');
  IMPACT.dur = 0.19; IMPACT.t = IMPACT.dur; IMPACT.str = Math.max(0.4, Math.min(1, strength || 1));
  impactKey = '';
  if (impactEl) {
    // NOTE: the old code did `impactEl.className = ''; void impactEl.offsetWidth; impactEl.className = 'on'` to force the
    // CSS speed-line animation to restart — reading offsetWidth forces a synchronous layout of the whole HUD, which
    // measured ~65 ms per heavy hit / crit (a visible hitch on every big hit). Between impacts the element is
    // display:none again (clearImpactStyle), so simply re-adding the class shows it, and the speed-line burst is
    // restarted through the Web Animations API — no layout read at all.
    impactEl.className = 'on';
    impactEl.style.opacity = String(IMPACT.str * 0.9);
    impSpeedEl = impSpeedEl || document.getElementById('imp-speed');
    if (impSpeedEl && impSpeedEl.animate) {
      try {
        if (impSpeedAnim) impSpeedAnim.cancel();
        impSpeedAnim = impSpeedEl.animate([
          { opacity: 0.95, transform: 'scale(1.55) rotate(0deg)' },
          { opacity: 0.85, transform: 'scale(1.14) rotate(3.5deg)', offset: 0.55 },
          { opacity: 0, transform: 'scale(1.02) rotate(5.5deg)' }
        ], { duration: 190, easing: 'ease-out', fill: 'forwards' });
      } catch (e) { }
    }
  }
  camShake = Math.max(camShake, 0.60 * IMPACT.str);
  if (typeof sfx === 'function') sfx('impact', 0.9);
  if (typeof screenFxPulse === 'function') screenFxPulse('heavy', IMPACT.str);
}
/* gated impact frames: strong hits (crits, heavies, finishers) are eligible, but only every other eligible hit fires and
   never more than once per 1.8 s — brings the stylised freeze frame back without spamming it on every heavy swing. */
const IMPACT_GATE = { last: -1e9, n: 0 };
function maybeImpactFrame(strength) {
  const now = performance.now();
  if (now - IMPACT_GATE.last < 1800) return false;
  IMPACT_GATE.n++;
  if ((IMPACT_GATE.n & 1) === 0) return false;
  IMPACT_GATE.last = now;
  impactFrame(strength);
  return true;
}
function globalTimeScale() {
  if (IMPACT.t <= 0) return 1;
  const e = IMPACT.dur - IMPACT.t;
  if (e < IMP_FREEZE) return 0.04;   // hit-stop freeze (~55 ms)
  if (e < IMP_STYL) return 0.45;     // short slow-motion beat (~50 ms)
  return 1;
}
const CANVAS_FX = (window.__canvasFx = window.__canvasFx || {
  impact: '', drug: '',
  apply() { const cv = (typeof renderer !== 'undefined' && renderer && renderer.domElement) || null; if (cv) cv.style.filter = [this.drug, this.impact].filter(Boolean).join(' '); }
});
function clearImpactStyle() {
  impactKey = '';
  CANVAS_FX.impact = ''; CANVAS_FX.apply();
  if (impactCv) { impactCv.style.transform = ''; }
  if (impactEl) { impactEl.className = ''; impactEl.style.opacity = '0'; }
  if (IMPACT.fovSet) { camera.fov = BASE_FOV; camera.updateProjectionMatrix(); IMPACT.fovSet = false; }
}
function updateImpact(now) {
  const rdt = Math.min(0.06, Math.max(0, (now - IMPACT.realLast) / 1000)); IMPACT.realLast = now;
  if (!impactEl) impactEl = document.getElementById('impact');
  if (IMPACT.t > 0) {
    IMPACT.t = Math.max(0, IMPACT.t - rdt);
    const e = IMPACT.dur - IMPACT.t, s = IMPACT.str;
    // The impact frame IS the live rendered frame, restyled in place: a negative flash, then a hard
    // high-contrast desaturated frame (game still readable), then a quick fade back to normal.
    let f, zoom, ov;
    if (e < IMP_FREEZE) { f = 'invert(1) contrast(1.32) saturate(1.45)'; zoom = 1.062; ov = s * 0.95; }
    else if (e < IMP_STYL) { f = 'grayscale(1) contrast(2.2) brightness(1.16)'; zoom = 1.08; ov = s * 0.92; }
    else {
      const k = Math.max(0, 1 - (e - IMP_STYL) / Math.max(0.01, IMPACT.dur - IMP_STYL));
      f = 'grayscale(' + (k * 0.85).toFixed(2) + ') contrast(' + (1 + k * 0.8).toFixed(2) + ')';
      zoom = 1 + 0.08 * k; ov = k * 0.9 * s;
    }
    const cv = impactCv || (impactCv = renderer.domElement);
    const key = f + '|' + zoom.toFixed(3) + '|' + ov.toFixed(2);
    if (key !== impactKey) {
      impactKey = key;
      CANVAS_FX.impact = f; CANVAS_FX.apply();
      if (cv) { cv.style.transform = 'scale(' + zoom.toFixed(3) + ')'; }
      if (impactEl) {
        if (impactEl.className !== 'on') impactEl.className = 'on';
        impactEl.style.opacity = String(ov);
      }
    }
    const punch = e < IMP_STYL ? 6.0 * s : 0;
    if (punch > 0 && Math.abs(camera.fov - (BASE_FOV - punch)) > 0.01 && !(typeof window !== 'undefined' && window.__cutscene && window.__cutscene.active)) { camera.fov = BASE_FOV - punch; camera.updateProjectionMatrix(); IMPACT.fovSet = true; }
  } else if (impactKey) {
    clearImpactStyle();
  }
}

/* ============================== 5. JAZZY THE IRISH SETTER (LIVING ROOM ONLY) ============================== */
const DOG = {
  K: WORLD_SCALE,
  x: -1.70 * WORLD_SCALE, z: 2.95 * WORLD_SCALE, yaw: 2.2,
  wp: 0, wpDir: 1, pauseT: 0, happyT: 0, sitK: 0, petT: 0, petIdleT: 0, petSeq: -1,
  v: 0, phase: 0, wag: 0, t: 0, stuckT: 0, sidestep: 0, sitNear: 0,
  gait: 0, gaitAmp: 0, happyK: 0, hYaw: 0, hPitch: 0, hRoll: 0,   // segmented-GLB animation state
  g: null, P: {}, rig: null, shadow: null, bandana: null, tongue: null, glb: false, pending: false, hearts: []
};
/* ---- Jazzy model rig ----------------------------------------------------------------
   The live dog is the approved Blender model (analysis/dog-model/jazzy_dog.glb, 22.3k tris, SEGMENTED export:
   Jazzy → Jazzy_Body, Jazzy_NeckHead (neck pivot), Jazzy_Tail (tail root), Jazzy_LegFL/FR/BL/BR (shoulder/hip
   pivots) with feather/paw children; all 9 material colours baked as baseColorFactor). build.py inlines it as
   base64 into window.__JAZZY_GLB_B64; when that is missing (or parsing fails) the procedural setter below is
   built instead — same poseDog contract. poseDogGLB animates the part nodes (diagonal trot, tail wag, head
   tracking, hind-leg sit fold) and falls back to the old whole-body wiggle if the part nodes are absent.
   glb axes: +X = forward (nose), +Y = up, +Z = dog's RIGHT (L legs at −Z); 0.62 m at the withers. */
const DOG_GLB = {
  scale: 1.045,                // glb withers 0.594 m above the paw line -> 0.62 m shoulder height (same as the old dog)
  feetY: 0.026,                // paw sole height (glb units) -> dropped to y = 0
  centerX: 0.15,               // glb x of the torso centre -> shifted to 0 so DOG.x/z is the body centre (nose 0.47 ahead, tail 0.96 behind)
  fwd: Math.PI / 2,            // glb faces +X; the game's dog faces local -z at yaw 0 -> +90° about Y
  pivotY: 0.45, pivotZ: -0.12, // old whole-body wag pivot (kept for the unsegmented fallback)
  sitPivotY: 0.532, sitPivotZ: -0.057, // front-shoulder line in game space: sit tilts about it so the front paws stay planted
  // Blender palette (HEX / mat_coat in analysis/dog-model/dog_build.py). The segmented glb already carries
  // these as linear baseColorFactor (verified: coat_main loads as 0.098,0.017,0.006 ≈ sRGB #592412), so the
  // recolour below is only a safety net for an export that ships white coat materials.
  cols: { coat_main: 0x592412, coat_feather: 0x753313, coat_light: 0x7e3916, coat_dark: 0x31150a }
};
const DOG_WP = [[-1.70, 2.95], [-1.25, 3.65], [-0.85, 4.70], [-0.35, 5.85], [0.85, 6.15], [1.95, 6.10], [2.00, 4.75], [1.95, 3.65]].map(([x, z]) => [x * WORLD_SCALE, z * WORLD_SCALE]);
const heartTex = canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#ff4d6d';
  g.beginPath();
  g.moveTo(32, 56); g.bezierCurveTo(6, 38, 4, 20, 16, 13); g.bezierCurveTo(24, 8, 30, 12, 32, 19);
  g.bezierCurveTo(34, 12, 40, 8, 48, 13); g.bezierCurveTo(60, 20, 58, 38, 32, 56); g.fill();
  g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.ellipse(21, 21, 5, 3.5, -0.5, 0, 7); g.fill();
});
function buildDogRig(g) {
  // g (DOG.g: DOG.x/z + DOG.yaw)
  //  └ anim  (bob / sit lower / pitch / roll, pivot at chest height)
  //     └ wag (tail + rump sweep, head turns the other way, pivot just ahead of the shoulders)
  //        └ model (glb wrapper: rotated +90° about Y so the glb's +X nose points to the game's -z forward)
  //           └ gltf.scene
  const rig = { anim: new THREE.Group(), wag: new THREE.Group(), model: new THREE.Group(), glb: null, feathers: null, parts: null, segOK: false, built: false };
  g.add(rig.anim);
  rig.anim.add(rig.wag);
  rig.wag.add(rig.model);
  rig.wag.position.set(0, DOG_GLB.pivotY, DOG_GLB.pivotZ);
  rig.model.position.set(0, -DOG_GLB.pivotY, -DOG_GLB.pivotZ);
  rig.model.rotation.y = DOG_GLB.fwd;
  rig.model.scale.setScalar(DOG_GLB.scale);
  return rig;
}
function buildDog() {
  const g = new THREE.Group();
  const rig = buildDogRig(g);
  return { g, P: {}, rig };
}
/* the level-3 reward bandana, fitted to the glb neck (neck axis: chest (0.19, 0.54) -> skull base (0.348, 0.895)) */
function buildDogBandanaGLB(root) {
  const bandanaM = mat({ color: 0xc22a24, roughness: 0.86, bumpMap: fabricBump, bumpScale: 0.004 });
  const grp = new THREE.Group(); grp.name = 'Jazzy_Bandana';
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.016, 8, 22), bandanaM);
  ring.position.set(0.272, 0.735, 0);
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.41, 0.91, 0).normalize());
  ring.castShadow = true; ring.receiveShadow = false;
  grp.add(ring);
  rbox(0.03, 0.145, 0.165, 0.018, bandanaM, 0.372, 0.632, 0, { parent: grp, rz: -0.26 }); // cloth over the chest front
  grp.visible = false;
  root.add(grp);
  return grp;
}
function attachDogGLB(gltf) {
  const rig = DOG.rig;
  if (!rig || !DOG.g || !gltf || !gltf.scene) { attachDogFallback(); return; }
  const root = gltf.scene;
  root.position.set(-DOG_GLB.centerX, -DOG_GLB.feetY, 0);
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = false;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      if (!m) continue;
      const c = DOG_GLB.cols[m.name];
      // segmented glb ships baseColorFactor already (sRGB palette → linear). Only recolour a coat material that
      // still came in white (older export) so we never double-convert / darken the approved mahogany.
      if (c !== undefined && m.color && m.color.r > 0.9 && m.color.g > 0.9 && m.color.b > 0.9) {
        m.color.setHex(c).convertSRGBToLinear?.(); m.needsUpdate = true;
      }
      if (m.sheen > 0) { m.sheen = 0.05; m.sheenRoughness = 0.75; }   // glTF sheen exports at full strength (old export); segmented glb has none
      if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.55;      // same IBL level the room materials use
      if (m.name === 'glint' && m.emissiveIntensity > 2) m.emissiveIntensity = 2;   // keep the eye glint from blooming out
    }
  });
  rig.glb = root;
  const byName = n => root.getObjectByName(n) || null;
  const parts = {
    body: byName('Jazzy_Body'), bodyFeathers: byName('Jazzy_BodyFeathers'),
    head: byName('Jazzy_NeckHead'), headDetails: byName('Jazzy_HeadDetails'), headFeathers: byName('Jazzy_NeckHead_Feathers'),
    tail: byName('Jazzy_Tail'), tailFeathers: byName('Jazzy_TailFeathers'),
    legFL: byName('Jazzy_LegFL'), legFR: byName('Jazzy_LegFR'), legBL: byName('Jazzy_LegBL'), legBR: byName('Jazzy_LegBR'),
    pawFL: byName('Jazzy_LegFL_Paw'), pawFR: byName('Jazzy_LegFR_Paw'), pawBL: byName('Jazzy_LegBL_Paw'), pawBR: byName('Jazzy_LegBR_Paw'),
    feathers: byName('Jazzy_Feathers')   // single feather group of the old unsegmented export
  };
  // segmented rig is usable only when every animated pivot exists; otherwise poseDogGLB keeps the whole-body wiggle
  rig.parts = parts;
  rig.segOK = !!(parts.head && parts.tail && parts.legFL && parts.legFR && parts.legBL && parts.legBR);
  rig.feathers = parts.feathers;   // old single feather group (unsegmented fallback path)
  DOG.gait = 0; DOG.gaitAmp = 0; DOG.happyK = 0; DOG.hYaw = 0; DOG.hPitch = 0; DOG.hRoll = 0;
  DOG.bandana = buildDogBandanaGLB(root);
  // parent the bandana to the neck pivot (same rest placement) so it follows head turns/nods
  if (parts.head) { parts.head.add(DOG.bandana); DOG.bandana.position.set(-parts.head.position.x, -parts.head.position.y, -parts.head.position.z); }
  DOG.bandana.visible = hasReward(3);
  DOG.tongue = null;
  rig.model.add(root);
  DOG.glb = true; DOG.pending = false; DOG.P = {};
  try { if (typeof JAZZY_EYES !== 'undefined' && JAZZY_EYES.on) setJazzyWhiteEyes(true); } catch (e) { }
}
function attachDogFallback() {
  const g = DOG.g, rig = DOG.rig;
  if (!g || DOG.glb || (rig && rig.built)) return;
  const b = buildDogProcedural();     // original primitive setter: root added as a sibling of rig.anim, DOG.P drives poseDog
  g.add(b.g);
  DOG.P = b.P; DOG.glb = false; DOG.pending = false;
  if (rig) rig.built = true;
  if (DOG.bandana) DOG.bandana.visible = hasReward(3);
  if (DOG.tongue) DOG.tongue.visible = false;
}
function startDogGLB() {
  try {
    const b64 = (typeof window !== 'undefined' && window.__JAZZY_GLB_B64) || '';
    const extUrl = (typeof window !== 'undefined' && window.__GLB_ASSETS && window.__GLB_ASSETS.jazzy) || '';
    if ((!b64 && !extUrl) || typeof THREE.GLTFLoader !== 'function') { attachDogFallback(); return; }
    DOG.pending = true;
    const parseBuf = (buf) => {
      new THREE.GLTFLoader().parse(buf, '', gltf => {
        try { attachDogGLB(gltf); } catch (e) { console.warn('[Jazzy] GLB attach failed — using procedural dog', e); DOG.pending = false; attachDogFallback(); }
      }, err => { console.warn('[Jazzy] GLB parse failed — using procedural dog', err); DOG.pending = false; attachDogFallback(); });
    };
    const fromB64 = () => {
      const bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
      for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
      parseBuf(u8.buffer);
    };
    if (extUrl && typeof fetch === 'function') {
      fetch(extUrl).then(r => { if (!r.ok) throw new Error('jazzy GLB fetch ' + r.status); return r.arrayBuffer(); })
        .then(parseBuf)
        .catch(e => { if (b64) { try { fromB64(); } catch (e2) { console.warn('[Jazzy] GLB load failed — using procedural dog', e2); DOG.pending = false; attachDogFallback(); } } else { console.warn('[Jazzy] GLB load failed — using procedural dog', e); DOG.pending = false; attachDogFallback(); } });
    } else fromB64();
  } catch (e) { console.warn('[Jazzy] GLB load failed — using procedural dog', e); DOG.pending = false; attachDogFallback(); }
}
/* ---------- shared Jazzy GLB NPC helpers (dealer dog, shopkeeper, sim-room dog) ----------
   Clones the real Jazzy model (same 22k-tri Blender GLB with all its coat materials/feathers) instead of
   building primitive sphere/box dogs, and attaches costumes in the model's own space so they follow the
   head/body nodes. The wrapper orients the glb nose (+X) along the game's -Z forward like the live dog. */
function chJazzyReady() { return !!(typeof DOG !== 'undefined' && DOG && DOG.glb && DOG.rig && DOG.rig.glb); }
function chWaitForDog(maxWaitMs) {
  return new Promise(resolve => {
    if (chJazzyReady()) return resolve(true);
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const iv = setInterval(() => {
      if (chJazzyReady()) { clearInterval(iv); resolve(true); return; }
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if ((!DOG || !DOG.pending) || now - t0 > (maxWaitMs || 7000)) { clearInterval(iv); resolve(chJazzyReady()); }
    }, 90);
  });
}
function chSetDogHidden(hidden) {
  if (typeof DOG === 'undefined' || !DOG || !DOG.g) return;
  DOG.hidden = !!hidden;
  DOG.g.visible = !hidden;
  if (DOG.shadow) DOG.shadow.visible = !hidden;
}
function chBuildJazzyNPC(opt) {
  opt = opt || {};
  if (!chJazzyReady()) return null;
  const scale = opt.scale == null ? 1 : opt.scale;
  const root = new THREE.Group(); root.name = opt.name || 'JazzyNPC';
  const wrap = new THREE.Group(); wrap.rotation.y = Math.PI / 2; wrap.scale.setScalar(scale); root.add(wrap);
  const clone = DOG.rig.glb.clone(true);
  // the live dog's reward bandana is inside the cloned hierarchy — costumes replace it
  const band = clone.getObjectByName('Jazzy_Bandana');
  if (band) { if (band.parent) band.parent.remove(band); else band.visible = false; }
  clone.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = opt.cast !== false;
    o.receiveShadow = false;
    o.frustumCulled = false;
  });
  wrap.add(clone);
  const model = clone.getObjectByName('Jazzy') || clone;
  const head = clone.getObjectByName('Jazzy_NeckHead') || null;
  const tail = clone.getObjectByName('Jazzy_Tail') || null;
  const body = clone.getObjectByName('Jazzy_Body') || null;
  const npc = {
    root, wrap, clone, model, head, tail, body, scale,
    headY0: head ? head.rotation.y : 0, headZ0: head ? head.rotation.z : 0,
    tailY0: tail ? tail.rotation.y : 0, bodyY0: body ? body.position.y : 0,
    eyeMats: [], anim: null
  };
  if (opt.costume) chAttachJazzyCostume(npc, opt.costume);
  JAZZY_EYES.npcs.push(npc); attachJazzyWhiteEyes(npc);
  try { if (JAZZY_EYES.on) setJazzyWhiteEyes(true); } catch (e) { }
  return npc;
}
function chAttachJazzyCostume(npc, kind) {
  if (!npc || !npc.model) return;
  const PI = Math.PI;
  const fabric = (typeof fabricBump !== 'undefined' && fabricBump) ? fabricBump : null;
  const cl = (color, rough, extra) => mat(Object.assign({ color: color, roughness: rough == null ? 0.82 : rough, metalness: 0 }, fabric ? { bumpMap: fabric, bumpScale: 0.006 } : {}, extra || {}));
  const black = mat({ color: 0x141014, roughness: 0.55 });
  const gold = mat({ color: 0xd4a017, roughness: 0.28, metalness: 0.85 });
  const red = cl(0xb3222b, 0.72);
  const addModel = (geo, m, x, y, z, o) => mesh(geo, m, x, y, z, Object.assign({ parent: npc.model, cast: true, recv: false }, o || {}));
  // attach in model-root coordinates (the head node rotates about its neck pivot; subtract its rest position)
  const addHead = (geo, m, x, y, z, o) => {
    if (!npc.head) return addModel(geo, m, x, y, z, o);
    return mesh(geo, m, x - npc.head.position.x, y - npc.head.position.y, z - npc.head.position.z, Object.assign({ parent: npc.head, cast: true, recv: false }, o || {}));
  };
  const hatch = (parent, x, y, z, rz) => {
    const g = new THREE.Group(); g.position.set(x, y, z); if (rz) g.rotation.z = rz; parent.add(g); return g;
  };
  if (kind === 'salesman') {
    /* JAZZY'S EMPORIUM shopkeeper: handlebar moustache, bow tie, gold monocle, red fez */
    for (const sz of [-1, 1]) {
      // handlebar moustache: two tapered tufts curling outward and up from under the nose
      addHead(gCap(0.0155, 0.032, 6, 14), black, 0.590, 0.860, sz * 0.046, { rx: sz * (PI / 2 - 0.34) });
      addHead(gCap(0.0115, 0.024, 6, 14), black, 0.588, 0.878, sz * 0.086, { rx: sz * (PI / 2 - 0.95) });
      addHead(gSph(0.011, 12, 8), black, 0.588, 0.892, sz * 0.096, { sc: [0.9, 1.1, 0.9] });
    }
    addHead(gSph(0.012, 12, 8), black, 0.594, 0.868, 0, { sc: [0.7, 1, 1] });
    // bow tie on the chest front
    for (const sz of [-1, 1]) {
      addModel(new THREE.ConeGeometry(0.040, 0.062, 14), red, 0.292, 0.676, sz * 0.048, { rx: sz * PI / 2 });
    }
    addModel(new THREE.SphereGeometry(0.018, 12, 10), mat({ color: 0x6e1218, roughness: 0.5 }), 0.296, 0.676, 0, { sc: [0.8, 1, 1] });
    // gold monocle + glass disc on the dog's right eye (+z)
    addHead(gTor(0.039, 0.0058, 8, 22), gold, 0.452, 0.922, 0.061, { ry: PI / 2 });
    addHead(new THREE.CircleGeometry(0.036, 22), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }), 0.454, 0.922, 0.061, { ry: PI / 2, cast: false });
    // thin gold chain from the monocle down toward the chest
    addHead(gCap(0.0022, 0.19, 4, 6), gold, 0.425, 0.800, 0.082, { rx: 0.25, rz: 0.55, cast: false });
    // little shopkeeper fez with gold band + tassel
    const fezG = hatch(npc.head || npc.model, 0.385, 0.928, 0, 0.04);
    if (npc.head) fezG.position.set(0.385 - npc.head.position.x, 0.928 - npc.head.position.y, -npc.head.position.z);
    mesh(new THREE.CylinderGeometry(0.080, 0.096, 0.105, 16), cl(0x7d1626, 0.72), 0, 0.058, 0, { parent: fezG, cast: true, recv: false });
    mesh(new THREE.SphereGeometry(0.082, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), cl(0x7d1626, 0.72), 0, 0.108, 0, { parent: fezG, sc: [1, 0.35, 1], cast: false });
    mesh(new THREE.TorusGeometry(0.095, 0.008, 8, 22), gold, 0, 0.014, 0, { parent: fezG, rx: PI / 2, cast: false });
    mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.09, 6), gold, 0.04, 0.13, 0.04, { parent: fezG, rz: -0.4, rx: 0.3, cast: false });
    mesh(new THREE.SphereGeometry(0.016, 10, 8), gold, 0.062, 0.095, 0.056, { parent: fezG, cast: false });
    npc.anim = function (t) {
      // subtle head tilt + occasional monocle sparkle handled via material opacity? keep head motion in tick
    };
  } else if (kind === 'loan') {
    /* LOAN SHARK: slick pinstripe suit, black shades and a heavy gold chain */
    const suit = cl(0x15151f, 0.78, { side: THREE.DoubleSide });
    const pinstripe = mat({ color: 0xc9a24a, roughness: 0.35, metalness: 0.7 });
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.242, 0.48, 22, 1, true), suit);
    shell.scale.set(1.54, 1, 1.1); shell.position.set(-0.06, 0.48, 0); shell.castShadow = true; npc.model.add(shell);
    const lap = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.20, 0.16, 22, 1, true), mat({ color: 0x0b0b12, roughness: 0.76, side: THREE.DoubleSide }));
    lap.scale.set(1.5, 1, 1.12); lap.position.set(-0.03, 0.69, 0); npc.model.add(lap);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI; addModel(new THREE.BoxGeometry(0.012, 0.42, 0.012), pinstripe, -0.06 + Math.cos(a) * 0.26, 0.48, Math.sin(a) * 0.215, { cast: false, rz: 0.10 * Math.cos(a) }); }
    // black sunglasses over the eyes
    for (const sz of [-1, 1]) {
      addHead(new THREE.BoxGeometry(0.022, 0.062, 0.082), mat({ color: 0x07070a, roughness: 0.12, metalness: 0.55 }), 0.456, 0.923, sz * 0.05, { cast: false });
    }
    addHead(new THREE.BoxGeometry(0.024, 0.016, 0.09), pinstripe, 0.456, 0.94, 0, { cast: false });
    // heavy gold chain + medallion on the chest
    const ch = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 8, 24), gold);
    ch.position.set(0.265, 0.675, 0); ch.rotation.y = Math.PI / 2; ch.rotation.z = 0.35; npc.model.add(ch);
    addModel(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16), gold, 0.375, 0.62, 0, { rz: 0.4, cast: false });
    npc.anim = function (t) { };
  } else if (kind === 'dealer') {
    /* SHADY DOG dealer: long dark trench coat, popped collar, belt, fedora and glowing red eyes */
    const coat = cl(0x241e19, 0.88, { side: THREE.DoubleSide });
    const coatDk = cl(0x15110e, 0.84, { side: THREE.DoubleSide });
    const leather = mat({ color: 0x0f0b09, roughness: 0.48, metalness: 0.08 });
    const redBand = cl(0x7a0f18, 0.62);
    // main coat drape (open tube around the torso, legs visible underneath)
    const coatG = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.250, 0.50, 22, 1, true), coat);
    coatG.scale.set(1.56, 1, 1.12); coatG.position.set(-0.06, 0.47, 0); coatG.castShadow = true; npc.model.add(coatG);
    // shoulder cape / upper collar layer
    const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.205, 0.17, 22, 1, true), coatDk);
    cape.scale.set(1.52, 1, 1.14); cape.position.set(-0.03, 0.695, 0); cape.castShadow = true; npc.model.add(cape);
    // belt + gold buckles on both sides
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.194, 0.200, 0.058, 22, 1, true), leather);
    belt.scale.set(1.57, 1, 1.145); belt.position.set(-0.06, 0.435, 0); belt.castShadow = false; npc.model.add(belt);
    for (const sz of [-1, 1]) addModel(new THREE.BoxGeometry(0.055, 0.048, 0.018), gold, -0.03, 0.435, sz * 0.236, { cast: false });
    // popped collar lapels
    for (const sz of [-1, 1]) addModel(new THREE.BoxGeometry(0.15, 0.16, 0.035), coatDk, 0.195, 0.715, sz * 0.085, { ry: sz * 0.55, rz: -0.38 });
    // coat tail / back slit hint
    addModel(new THREE.BoxGeometry(0.30, 0.34, 0.035), coatDk, -0.37, 0.40, 0, { rz: 0.12 });
    // fedora on the head
    const hatG = hatch(npc.head || npc.model, 0.388, 0.932, 0, -0.09);
    if (npc.head) hatG.position.set(0.388 - npc.head.position.x, 0.932 - npc.head.position.y, -npc.head.position.z);
    mesh(new THREE.CylinderGeometry(0.172, 0.182, 0.022, 22), leather, 0, 0.012, 0, { parent: hatG, rx: 0.02, cast: true, recv: false });
    mesh(new THREE.CylinderGeometry(0.096, 0.116, 0.118, 20), leather, 0, 0.078, 0, { parent: hatG, cast: true, recv: false });
    mesh(new THREE.CylinderGeometry(0.106, 0.110, 0.032, 20), redBand, 0, 0.039, 0, { parent: hatG, cast: false });
    mesh(new THREE.SphereGeometry(0.096, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), leather, 0, 0.137, 0, { parent: hatG, sc: [0.9, 0.28, 1], cast: false });
    // glowing red eyes over the dog's eyes
    for (const sz of [-1, 1]) {
      const em = new THREE.MeshBasicMaterial({ color: 0xff2b55, toneMapped: false });
      const eye = addHead(new THREE.SphereGeometry(0.0165, 12, 10), em, 0.452, 0.921, sz * 0.052, { sc: [1, 1.1, 0.9], cast: false });
      npc.eyeMats.push(em);
    }
    npc.anim = function (t) {
      // slight red eye pulse via scale on the mesh groups stored? keep cheap (emissive basic stays red)
    };
  }
}
function chJazzyNpcTick(npc, t) {
  if (!npc) return;
  if (npc.tail) npc.tail.rotation.y = npc.tailY0 + Math.sin(t * 5.2) * 0.32 + Math.sin(t * 2.1) * 0.08;
  if (npc.head) {
    npc.head.rotation.y = npc.headY0 + Math.sin(t * 1.15) * 0.14;
    npc.head.rotation.z = npc.headZ0 + Math.sin(t * 1.9) * 0.045;
  }
  if (npc.body) npc.body.position.y = npc.bodyY0 + Math.sin(t * 2.2) * 0.004;
  if (typeof npc.anim === 'function') npc.anim(t);
}
/* ---------- post-ending Jazzy white glowing eyes (live dog + all NPC clones) + brighter unleash glow ---------- */
const JAZZY_EYES = { on: false, npcs: [], mat: null, mats: [], boost: false, eyeSprites: null, glowTex: null };
function jazzyEyeMat() {
  if (!JAZZY_EYES.mat) { try { JAZZY_EYES.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.98 }); } catch (e) { JAZZY_EYES.mat = null; } }
  return JAZZY_EYES.mat;
}
function attachJazzyWhiteEyes(npc) { try { if (npc && npc.whiteEyes) npc.whiteEyes.visible = false; } catch (e) { } }
function jazzyEyeGlowTexture() {
  if (JAZZY_EYES.glowTex) return JAZZY_EYES.glowTex;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(230,244,255,.8)'); gr.addColorStop(1, 'rgba(180,220,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    JAZZY_EYES.glowTex = new THREE.CanvasTexture(c);
  } catch (e) { JAZZY_EYES.glowTex = null; }
  return JAZZY_EYES.glowTex;
}
function ensureDogEyeGlow() {
  try {
    if (JAZZY_EYES.eyeSprites) return JAZZY_EYES.eyeSprites;
    if (typeof DOG === 'undefined' || !DOG || !DOG.rig || !DOG.rig.parts || !DOG.rig.parts.head) return null;
    const head = DOG.rig.parts.head, tex = jazzyEyeGlowTexture(); if (!tex) return null;
    const hx = head.position.x, hy = head.position.y, hz = head.position.z;
    const g = new THREE.Group(); g.name = 'Jazzy_EyeGlow';
    for (const sz of [-1, 1]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sp.position.set(0.452 - hx, 0.921 - hy, sz * 0.052 - hz); sp.scale.set(0.24, 0.24, 1); g.add(sp);
    }
    g.visible = false; head.add(g); JAZZY_EYES.eyeSprites = g; return g;
  } catch (e) { return null; }
}
function applyJazzyEyeGlow() {
  const boost = !!JAZZY_EYES.boost && !!JAZZY_EYES.on;
  for (let i = 0; i < JAZZY_EYES.mats.length; i++) {
    const m = JAZZY_EYES.mats[i]; if (!m || !JAZZY_EYES.orig || !JAZZY_EYES.orig.has(m)) continue;
    const o = JAZZY_EYES.orig.get(m);
    try {
      if (JAZZY_EYES.on) {
        if (m.color) m.color.setHex(0xffffff);
        if (m.emissive) m.emissive.setHex(0xffffff);
        if ('emissiveIntensity' in m) m.emissiveIntensity = boost ? 5.2 : 2.4;
        m.toneMapped = false;
      } else {
        if (m.color) m.color.setHex(o.color);
        if (m.emissive) m.emissive.setHex(o.emissive);
        if ('emissiveIntensity' in m) m.emissiveIntensity = o.ei;
        m.toneMapped = o.tone;
      }
      m.needsUpdate = true;
    } catch (e) { }
  }
  try {
    let g = JAZZY_EYES.eyeSprites;
    if (boost) { if (!g) g = ensureDogEyeGlow(); if (g) { g.visible = true; g.children.forEach(sp => { sp.material.opacity = 0.95; sp.scale.set(0.34, 0.34, 1); }); } }
    else if (g) g.visible = false;
  } catch (e) { }
}
function setJazzyWhiteEyes(on) {
  JAZZY_EYES.on = !!on;
  if (!JAZZY_EYES.orig) JAZZY_EYES.orig = new Map();
  const mats = [];
  try {
    if (typeof DOG !== 'undefined' && DOG && DOG.rig && DOG.rig.glb) DOG.rig.glb.traverse((o) => { if (o.isMesh && o.material && /^(eye|pupil|glint)$/i.test(o.material.name || '')) mats.push(o.material); });
  } catch (e) { }
  for (let i = 0; i < JAZZY_EYES.npcs.length; i++) {
    const npc = JAZZY_EYES.npcs[i];
    try { if (npc && npc.root) npc.root.traverse((o) => { if (o.isMesh && o.material && /^(eye|pupil|glint)$/i.test(o.material.name || '')) mats.push(o.material); }); } catch (e) { }
    try { if (npc && npc.whiteEyes) npc.whiteEyes.visible = false; } catch (e) { }
  }
  try { if (typeof DOG !== 'undefined' && DOG && DOG.whiteEyes) DOG.whiteEyes.visible = false; } catch (e) { }
  for (const m of mats) {
    if (!JAZZY_EYES.orig.has(m)) JAZZY_EYES.orig.set(m, { color: m.color ? m.color.getHex() : 0x000000, emissive: m.emissive ? m.emissive.getHex() : 0x000000, ei: m.emissiveIntensity == null ? 0 : m.emissiveIntensity, tone: m.toneMapped });
  }
  JAZZY_EYES.mats = mats;
  if (!JAZZY_EYES.on) JAZZY_EYES.boost = false;
  applyJazzyEyeGlow();
}
function setJazzyEyeBoost(on) {
  JAZZY_EYES.boost = !!on;
  if (JAZZY_EYES.boost && JAZZY_EYES.on) applyJazzyEyeGlow();
  else { try { if (JAZZY_EYES.eyeSprites) JAZZY_EYES.eyeSprites.visible = false; } catch (e) { } applyJazzyEyeGlow(); }
}
try { window.__jazzyEyeGlow = { set: setJazzyWhiteEyes, boost: setJazzyEyeBoost, state: () => ({ on: JAZZY_EYES.on, boost: JAZZY_EYES.boost, npcs: JAZZY_EYES.npcs.length, mats: JAZZY_EYES.mats ? JAZZY_EYES.mats.length : 0 }) }; } catch (e) { }

/* ---------- procedural fallback model (original primitive setter) ---------- */
function buildDogProcedural() {
  const coat = mat({ color: 0x4c1c0b, roughness: 0.72 });
  const coatDk = mat({ color: 0x321005, roughness: 0.8 });
  const coatHi = mat({ color: 0x66280d, roughness: 0.7 });
  const feather = mat({ color: 0x5a200a, roughness: 0.84 });
  const featherHi = mat({ color: 0x7d3410, roughness: 0.8 });
  const dogBlack = mat({ color: 0x141213, roughness: 0.32 });
  const dogEyeM = mat({ color: 0x120b07, roughness: 0.08 });
  const eyeHiM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const collarM = mat({ color: 0xa32b22, roughness: 0.6 });
  const tagM = mat({ color: 0xd9a441, roughness: 0.26, metalness: 0.85 });
  const bandanaM = mat({ color: 0xc22a24, roughness: 0.86, bumpMap: fabricBump, bumpScale: 0.004 });
  const tongueM = mat({ color: 0xe07a86, roughness: 0.5 });
  const g = new THREE.Group();
  const P = {};
  const body = new THREE.Group(); body.position.y = 0.52; g.add(body); P.body = body;
  // barrel chest, chest front, rump
  mesh(new THREE.SphereGeometry(0.2, 18, 12), coat, 0, 0, -0.02, { parent: body, sc: [0.92, 1.02, 1.55] });
  mesh(new THREE.SphereGeometry(0.2, 16, 12), coat, 0, -0.02, -0.20, { parent: body, sc: [0.82, 0.95, 0.9] });
  mesh(new THREE.SphereGeometry(0.2, 16, 12), coat, 0, 0.0, 0.24, { parent: body, sc: [0.86, 0.94, 0.86] });
  // feathering along the belly and rear
  rbox(0.24, 0.10, 0.34, 0.05, feather, 0, -0.17, 0.06, { parent: body });
  rbox(0.27, 0.16, 0.14, 0.06, feather, 0, -0.10, 0.30, { parent: body });
  rbox(0.20, 0.14, 0.10, 0.05, coatHi, 0, -0.13, -0.30, { parent: body }); // chest fluff
  // neck + head
  const neck = new THREE.Group(); neck.position.set(0, 0.14, -0.27); body.add(neck); P.neck = neck;
  cyl(0.085, 0.115, 0.24, coat, 0, 0.07, -0.05, { parent: neck, rx: 0.55 });
  rbox(0.15, 0.19, 0.11, 0.05, coatHi, 0, 0.02, -0.11, { parent: neck });
  // collar + tag + optional bandana
  mesh(new THREE.TorusGeometry(0.105, 0.02, 8, 20), collarM, 0, 0.105, -0.075, { parent: neck, rx: 1.05 });
  sph(0.02, tagM, 0, 0.03, -0.165, { parent: neck, ws: 10, hs: 8, cast: false });
  const bandana = new THREE.Group(); bandana.position.set(0, 0.075, -0.105); neck.add(bandana);
  rbox(0.16, 0.15, 0.028, 0.02, bandanaM, 0, -0.06, -0.035, { parent: bandana, rx: 0.42, rz: 0.0 });
  rbox(0.18, 0.035, 0.05, 0.012, bandanaM, 0, 0.005, -0.02, { parent: bandana });
  DOG.bandana = bandana;
  const head = new THREE.Group(); head.position.set(0, 0.19, -0.12); neck.add(head); P.head = head;
  mesh(new THREE.SphereGeometry(0.12, 18, 14), coat, 0, 0, 0, { parent: head, sc: [1.02, 0.95, 1.08] });
  rbox(0.095, 0.085, 0.17, 0.035, coatHi, 0, -0.038, -0.135, { parent: head });     // muzzle
  sph(0.032, dogBlack, 0, -0.022, -0.222, { parent: head, ws: 12, hs: 10 });        // nose
  rbox(0.07, 0.012, 0.06, 0.005, coatDk, 0, -0.078, -0.17, { parent: head, cast: false }); // mouth line
  const tongue = rbox(0.042, 0.012, 0.07, 0.006, tongueM, 0, -0.088, -0.155, { parent: head, cast: false, rx: 0.35 });
  tongue.visible = false; DOG.tongue = tongue;
  for (const sx of [-1, 1]) {
    rbox(0.06, 0.05, 0.08, 0.02, coatHi, sx * 0.075, -0.045, -0.06, { parent: head }); // cheeks
    sph(0.024, dogEyeM, sx * 0.055, 0.028, -0.098, { parent: head, ws: 12, hs: 10, sc: [1, 1.1, 0.8] });
    sph(0.008, eyeHiM, sx * 0.048, 0.038, -0.118, { parent: head, ws: 8, hs: 6, cast: false });
    rbox(0.035, 0.012, 0.012, 0.004, coatDk, sx * 0.055, 0.062, -0.09, { parent: head, cast: false, rz: sx * 0.25 }); // brow
  }
  // long floppy setter ears
  for (const sx of [-1, 1]) {
    const ear = new THREE.Group(); ear.position.set(sx * 0.105, 0.055, 0.02); head.add(ear);
    ear.rotation.z = sx * 0.16; ear.rotation.x = 0.06;
    rbox(0.058, 0.30, 0.11, 0.028, coatDk, 0, -0.15, 0.01, { parent: ear });
    rbox(0.052, 0.13, 0.10, 0.022, feather, 0, -0.335, 0.02, { parent: ear });
    rbox(0.03, 0.16, 0.05, 0.012, mat({ color: 0x351105, roughness: 0.8 }), 0, -0.13, -0.035, { parent: ear, cast: false });
    if (sx < 0) P.earL = ear; else P.earR = ear;
  }
  // feathery tail: one continuous tapered chain rooted in the rump (each segment starts INSIDE the
  // previous one and bends are nested, so it never splits apart or floats when it wags)
  const tail = new THREE.Group(); tail.position.set(0, 0.085, 0.30); body.add(tail); P.tail = tail;
  tail.rotation.x = -0.5;
  sph(0.075, coat, 0, 0, 0, { parent: tail, ws: 14, hs: 10 });                 // root blends into the rump
  const t1 = new THREE.Group(); t1.position.set(0, 0, 0.02); t1.rotation.x = 0.30; tail.add(t1);
  rbox(0.095, 0.095, 0.20, 0.045, coat, 0, 0, 0.075, { parent: t1 });
  const t2 = new THREE.Group(); t2.position.set(0, 0.005, 0.145); t2.rotation.x = 0.26; t1.add(t2);
  rbox(0.088, 0.085, 0.19, 0.04, feather, 0, 0, 0.07, { parent: t2 });
  rbox(0.03, 0.06, 0.12, 0.012, featherHi, 0, -0.052, 0.085, { parent: t2, rx: -0.12, cast: false }); // underside feathering
  const t3 = new THREE.Group(); t3.position.set(0, 0.005, 0.14); t3.rotation.x = 0.24; t2.add(t3);
  rbox(0.074, 0.072, 0.17, 0.035, feather, 0, 0, 0.06, { parent: t3 });
  rbox(0.026, 0.05, 0.10, 0.01, featherHi, 0, -0.043, 0.075, { parent: t3, rx: -0.12, cast: false });
  const t4 = new THREE.Group(); t4.position.set(0, 0.005, 0.125); t4.rotation.x = 0.20; t3.add(t4);
  rbox(0.058, 0.056, 0.15, 0.028, feather, 0, 0, 0.05, { parent: t4 });
  const t5 = new THREE.Group(); t5.position.set(0, 0.003, 0.11); t5.rotation.x = 0.16; t4.add(t5);
  rbox(0.042, 0.040, 0.12, 0.02, featherHi, 0, 0, 0.04, { parent: t5 });
  // four legs with feathering and paws
  P.legs = {};
  const legDefs = [['FL', -0.105, -0.20], ['FR', 0.105, -0.20], ['BL', -0.105, 0.24], ['BR', 0.105, 0.24]];
  for (const [nm, lx, lz] of legDefs) {
    const leg = new THREE.Group(); leg.position.set(lx, 0.42, lz); g.add(leg);
    rbox(0.066, 0.25, 0.075, 0.03, coat, 0, -0.10, 0, { parent: leg });
    rbox(0.048, 0.21, 0.055, 0.022, coat, 0, -0.29, 0.002, { parent: leg });
    rbox(0.072, 0.14, 0.09, 0.03, feather, 0, -0.26, 0.028, { parent: leg }); // feathering
    rbox(0.062, 0.048, 0.10, 0.022, coatHi, 0, -0.398, -0.022, { parent: leg }); // paw
    P.legs[nm] = leg;
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return { g, P };
}
function buildCrown() {
  try {
    const head = selfBody && selfBody.userData && selfBody.userData.parts && selfBody.userData.parts.head;
    if (!head) return null;
    const gold = mat({ color: 0xe2b04a, roughness: 0.24, metalness: 0.9 });
    const c = new THREE.Group(); c.position.set(0, 0.17, 0.01);
    cyl(0.118, 0.126, 0.055, gold, 0, 0, 0, { parent: c, seg: 20, open: true });
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      mesh(new THREE.ConeGeometry(0.022, 0.065, 6), gold, Math.cos(a) * 0.118, 0.055, Math.sin(a) * 0.118, { parent: c });
    }
    sph(0.018, mat({ color: 0xd62a2a, roughness: 0.25 }), 0, 0.03, -0.126, { parent: c, ws: 10, hs: 8 });
    c.visible = false; head.add(c);
    return c;
  } catch (e) { return null; }
}
(function initDog() {
  const b = buildDog(); DOG.g = b.g; DOG.P = b.P; DOG.rig = b.rig;
  scene.add(DOG.g);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshBasicMaterial({ map: shadowBlobTex, color: 0x000000, transparent: true, opacity: 0.46, depthWrite: false, fog: false }));
  sh.rotation.x = -Math.PI / 2; sh.renderOrder = 2; sh.scale.set(0.66, 1.25, 1); scene.add(sh); DOG.shadow = sh;
  DOG.g.position.set(DOG.x, 0, DOG.z); DOG.g.rotation.y = DOG.yaw;
  startDogGLB();     // placeholder group is already in place; the glb attaches when parsed, procedural dog on failure
})();
function dogInLivingArea(x, z) {
  const m = 0.42 * WORLD_SCALE;
  return x > LIVING.x1 + m && x < LIVING.x2 - m && z > LIVING.z1 + m && z < LIVING.z2 - m;
}
function dogCanStand(x, z) { return dogInLivingArea(x, z) && !hits(x, z, 0); }
const DOG_PET = { reach: 2.2, aimY: 0.66, aimDot: 0.68, idleCd: 12 };
function dogNearPlayer() {
  if (DOG.hidden) return false;
  if (!(!seated && playing && dogInLivingArea(player.x, player.z))) return false;
  const sc = (DOG.g && DOG.g.scale) ? Math.max(1, DOG.g.scale.x) : 1;
  const reach = DOG_PET.reach * (sc > 1.2 ? 1.36 : 1);
  const aimY = DOG_PET.aimY * (sc > 1.2 ? 1.42 : 1);
  const dot = sc > 1.2 ? 0.54 : DOG_PET.aimDot;
  return Math.hypot(player.x - DOG.x, player.z - DOG.z) < reach && lookingAt(DOG.x, aimY, DOG.z, dot);
}
function canPetDog() {
  if (seated || !playing || FIGHT.dead || !dogNearPlayer()) return false;
  const R = FIGHT.round;
  if (R.st === 'live') return DOG.petSeq !== R.seq;
  // free roam / countdown / ended: short personal cooldown. Do NOT gate on !mpNetActive(): the game auto-joins the
  // shared lobby on boot, so MP.peer/hostConn are open even when playing alone -> that gate made Jazzy unpettable.
  return DOG.petIdleT <= 0;
}
function spawnHearts(n) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.SpriteMaterial({ map: heartTex, transparent: true, opacity: 0.95, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(m); const s = rr(0.13, 0.22); sp.scale.set(s, s, 1);
    sp.position.set(DOG.x + rr(-0.16, 0.16), 0.95 + rr(0, 0.12), DOG.z + rr(-0.16, 0.16));
    scene.add(sp);
    DOG.hearts.push({ sp, m, vy: rr(0.42, 0.75), vx: rr(-0.12, 0.12), vz: rr(-0.12, 0.12), ttl: rr(0.9, 1.35), max: 1.35, s });
  }
}
/* ---------- ending modes (antivirus ordinary house / let things be living room + space) ---------- */
function isAVMode() { try { return typeof window.__antivirusMode === 'function' ? !!window.__antivirusMode() : false; } catch (e) { return false; } }
function isLetBeMode() { try { return typeof window.__letBeMode === 'function' ? !!window.__letBeMode() : false; } catch (e) { return false; } }
function letBeSpaceActiveNow() {
  try {
    if (typeof window !== 'undefined' && window.__theOne && typeof window.__theOne.letBeSpaceActive === 'function' && window.__theOne.letBeSpaceActive()) return true;
    return !!(document.body && document.body.classList && document.body.classList.contains('one-letbe-space'));
  } catch (e) { return false; }
}
const AV_DOG = { spot: null };
function avDogSpot() {
  if (AV_DOG.spot) return AV_DOG.spot;
  const ws = (typeof WORLD_SCALE !== 'undefined') ? WORLD_SCALE : 1.25;
  const cands = [[0.85 * ws, 6.55 * ws], [1.0 * ws, 6.5 * ws], [0.7 * ws, 6.5 * ws], [0.85 * ws, 6.35 * ws], [0.55 * ws, 6.55 * ws]];
  for (const c of cands) { if (dogCanStand(c[0], c[1])) { AV_DOG.spot = { x: c[0], z: c[1], yaw: Math.PI }; return AV_DOG.spot; } }
  AV_DOG.spot = { x: 0.85 * ws, z: 6.5 * ws, yaw: Math.PI }; return AV_DOG.spot;
}
function applyDogEndingState() {
  try {
    const sc = isLetBeMode() ? 2 : 1;
    if (DOG.g && DOG.g.scale && Math.abs(DOG.g.scale.x - sc) > 0.001) DOG.g.scale.setScalar(sc);
    if (DOG.shadow && DOG.shadow.scale) DOG.shadow.scale.set(0.66 * sc, 1.25 * sc, 1);
    if (isLetBeMode() && typeof JAZZY_EYES !== 'undefined' && !JAZZY_EYES.on) { try { setJazzyWhiteEyes(true); } catch (e) { } }
    if (isAVMode() && JAZZY_EYES.boost) { try { setJazzyEyeBoost(false); } catch (e) { } }
  } catch (e) { }
}
/* relayed player captions (antivirus: Jazzy ignores pets; the player comments in two queued lines) */
const DOG_SAY = { queue: [], active: false, timer: 0, last: '' };
function queueDogLines(lines) {
  try {
    for (let i = 0; i < lines.length; i++) DOG_SAY.queue.push(String(lines[i]));
    DOG_SAY.last = String(lines[lines.length - 1] || DOG_SAY.last);
    if (!DOG_SAY.active) nextDogLine();
  } catch (e) { }
}
function nextDogLine() {
  if (!DOG_SAY.queue.length) { DOG_SAY.active = false; return; }
  DOG_SAY.active = true;
  const line = DOG_SAY.queue.shift();
  try { showToast(line, false); } catch (e) { }
  try { clearTimeout(DOG_SAY.timer); } catch (e) { }
  DOG_SAY.timer = setTimeout(() => { DOG_SAY.active = false; nextDogLine(); }, 2800);
}

/* ---------- JAZZY'S BLESSING: deterministic queued buff that activates only in your next boss fight ---------- */
const BLESS = { queued: false, active: false, kind: '', str: 1 };
const BLESS_POLL = { acc: 0, was: false, id: '' };
function blessingLabel(kind, str) {
  return kind === 'dmg' ? '+' + Math.round(30 * str) + '% DAMAGE' : kind === 'speed' ? '+' + Math.round(35 * str) + '% SPEED' : kind === 'cd' ? '-' + Math.round(35 * str) + '% ATTACK COOLDOWN' : '+' + (5 * str).toFixed(1) + ' HP/s REGEN';
}
function blessingShort(kind, str) {
  return kind === 'dmg' ? '+' + Math.round(30 * str) + '% DMG' : kind === 'speed' ? '+' + Math.round(35 * str) + '% SPD' : kind === 'cd' ? '-' + Math.round(35 * str) + '% CD' : '+' + (5 * str).toFixed(1) + ' HP/s';
}
function bossFightActiveId() {
  try {
    const o = window.__theOne;
    if (o) {
      const act = (typeof o.active === 'function') ? !!o.active() : !!o.active;
      if (act) {
        const st = (typeof o.state === 'function') ? o.state() : null;
        const mode = (st && st.mode) || '';
        if (mode !== 'p4' && mode !== 'choice' && mode !== 'letbe' && mode !== 'idle') return 'theone';
      }
    }
  } catch (e) { }
  try { const g = window.__gladiatorStory; if (g && typeof g.state === 'function') { const s = g.state(); if (s && s.active) return 'gladiator'; } } catch (e) { }
  try { const j = window.__jazzyBoss; if (j && typeof j.state === 'function') { const s = j.state(); if (s && s.active) return 'jazzy'; } } catch (e) { }
  try { const b = window.__bossStage; if (b) { if (b.active === true) return 'prophet'; if (typeof b.state === 'function') { const s = b.state(); if (s && s.active) return 'prophet'; } } } catch (e) { }
  try { const d = window.__d4Stage; if (d) { if (d.active === true) return 'd4'; if (typeof d.state === 'function') { const s = d.state(); if (s && s.active) return 'd4'; } } } catch (e) { }
  try { const p = window.__peta; if (p && typeof p.state === 'function') { const s = p.state(); if (s && s.active) return 'peta'; } } catch (e) { }
  try { const sm = window.__sim; if (sm && sm.S && sm.S.phase && sm.S.phase !== 'off') return 'sim'; } catch (e) { }
  return '';
}
function activateBlessing() {
  if (!BLESS.queued || BLESS.active) return;
  BLESS.queued = false; BLESS.active = true;
  BUF.pet = { kind: BLESS.kind, t: 1, dur: 1, str: BLESS.str, blessing: true };
  buffSig = ''; updateBuffHud();
  try { showToast("JAZZY'S BLESSING - " + blessingLabel(BLESS.kind, BLESS.str), true); } catch (e) { }
  try { if (typeof sfx === 'function') sfx('woof', 0.85); } catch (e) { }
  try { if (typeof screenFxPulse === 'function') screenFxPulse('pickup', 0.5); } catch (e) { }
}
function consumeBlessing() {
  if (!BLESS.active) return;
  BLESS.active = false;
  if (BUF.pet && BUF.pet.blessing) BUF.pet = { kind: '', t: 0, dur: 0, str: 1 };
  buffSig = ''; updateBuffHud();
  try { showToast("JAZZY'S BLESSING ENDED", false); } catch (e) { }
}
function pollBlessing() {
  if (isAVMode()) { if (BLESS.queued || BLESS.active) { BLESS.queued = false; if (BLESS.active) consumeBlessing(); } BLESS_POLL.was = false; BLESS_POLL.id = ''; return; }
  const id = bossFightActiveId();
  if (id && !BLESS_POLL.was) { if (BLESS.queued && !BLESS.active) activateBlessing(); }
  if (!id && BLESS_POLL.was) { if (BLESS.active) consumeBlessing(); }
  BLESS_POLL.was = !!id; BLESS_POLL.id = id || '';
}
function petDog() {
  if (!canPetDog()) return false;
  const R = FIGHT.round;
  if (isAVMode()) {
    // antivirus ordinary house: Jazzy permanently sits at the glass door, ignores pets; the player comments in two queued lines
    if (R.st === 'live') DOG.petSeq = R.seq; else DOG.petIdleT = DOG_PET.idleCd;
    DOG.happyT = 0; DOG.v = 0;
    queueDogLines(["Yeah, that's jazzy for you.", "That dog was always obsessed with that door for some reason."]);
    return true;
  }
  if (R.st === 'live') DOG.petSeq = R.seq; else DOG.petIdleT = DOG_PET.idleCd;
  DOG.happyT = 2.8; DOG.v = 0; spawnHearts(6);
  if (typeof sfx === 'function') { sfx('woof', 0.95); setTimeout(() => { try { sfx('heal', 0.55); } catch (e) { } }, 170); }
  if (!BLESS.queued && !BLESS.active) {
    const pick = Math.floor(Math.random() * 4);
    BLESS.kind = ['dmg', 'regen', 'speed', 'cd'][pick];
    BLESS.str = hasReward(19) ? 1.25 : 1;
    BLESS.queued = true;
    try { showToast("JAZZY'S BLESSING - NEXT BOSS FIGHT - " + blessingLabel(BLESS.kind, BLESS.str), true); } catch (e) { }
  } else {
    try { showToast("GOOD BOY! JAZZY'S BLESSING IS " + (BLESS.active ? 'ACTIVE' : 'READY FOR YOUR NEXT BOSS FIGHT'), true); } catch (e) { }
  }
  buffSig = ''; updateBuffHud();
  return true;
}
function interactDog() { return petDog(); }
function dogPrompt() {
  if (seated || FIGHT.dead || !playing) return '';
  if (letBeSpaceActiveNow()) return '';
  if (!dogNearPlayer()) return '';
  if (!canPetDog()) return '';
  let txt = IS_MOBILE ? 'TAP USE — PET JAZZY' : 'E — pet Jazzy';
  if (isLetBeMode() && !isAVMode()) txt += IS_MOBILE ? ' · UNLEASH' : ' · F — unleash powers';
  return txt;
}
function dogTick(dt) {
  DOG.t += dt;
  if (DOG.petIdleT > 0) DOG.petIdleT = Math.max(0, DOG.petIdleT - dt);
  applyDogEndingState();
  // pulse the brighter unleash eye-glow sprites while active
  try {
    if (JAZZY_EYES.eyeSprites && JAZZY_EYES.eyeSprites.visible) {
      const k = 0.90 + 0.14 * Math.sin(DOG.t * 9);
      JAZZY_EYES.eyeSprites.children.forEach(sp => { sp.material.opacity = k; sp.scale.set(0.34 * (0.95 + 0.08 * Math.sin(DOG.t * 7)), 0.34 * (0.95 + 0.08 * Math.sin(DOG.t * 7)), 1); });
    }
  } catch (e) { }
  if (DOG.hidden) return;   // hidden while the dog dealer NPC is on stage
  // ANTIVIRUS ending (ordinary house sim): Jazzy permanently sits in front of the glass door looking up; never follows
  if (isAVMode()) {
    const sp = avDogSpot();
    DOG.x = sp.x; DOG.z = sp.z; DOG.yaw = sp.yaw;
    DOG.v = 0; DOG.happyT = 0; DOG.gaitAmp = 0; DOG.happyK = 0; DOG.stuckT = 0;
    DOG.sitK += (1 - DOG.sitK) * (1 - Math.exp(-dt * 4.5));
    DOG.wag = 9;
    poseDog(dt, false);
    for (let i = DOG.hearts.length - 1; i >= 0; i--) { const h = DOG.hearts[i]; h.ttl -= dt; if (h.ttl <= 0) { scene.remove(h.sp); h.m.dispose(); DOG.hearts.splice(i, 1); } }
    return;
  }
  // keep the dog inside the living room if it ever ends up outside
  if (!dogCanStand(DOG.x, DOG.z)) {
    const w = DOG_WP[DOG.wp % DOG_WP.length];
    DOG.x = w[0]; DOG.z = w[1];
  }
  const pIn = !seated && dogInLivingArea(player.x, player.z) && !FIGHT.dead;
  const dP = Math.hypot(player.x - DOG.x, player.z - DOG.z);
  // once a match starts Jazzy stops running up to the player: he just roams, you have to go to him
  const dogRs = FIGHT.round ? FIGHT.round.st : 'idle';
  const matchOn = (typeof MATCH !== 'undefined' && MATCH && MATCH.started) || dogRs === 'live' || dogRs === 'countdown';
  const follow = pIn && !matchOn;
  // Let Things Be: Jazzy is 2× bigger, so keep a comfortable gap instead of pressing into the camera
  const letBeBig = isLetBeMode() && !isAVMode();
  const followGap = letBeBig ? 3.0 : 1.15;
  let tx = null, tz = null, speed = 1.15, facePlayer = false, wantSit = false, runK = 0;
  if (DOG.happyT > 0) { DOG.happyT -= dt; wantSit = true; facePlayer = true; }
  else if (follow && dP > followGap) {
    if (letBeBig) {
      const kx = DOG.x - player.x, kz = DOG.z - player.z, kl = Math.hypot(kx, kz) || 1e-3;
      tx = player.x + kx / kl * followGap; tz = player.z + kz / kl * followGap;
    } else { tx = player.x; tz = player.z; }
    speed = dP > (letBeBig ? 5.2 : 2.9) ? 2.35 : 1.55; runK = 1;
  } else if (follow) {
    wantSit = true; facePlayer = true;
  } else if (DOG.pauseT > 0) {
    DOG.pauseT -= dt; wantSit = true;
  } else {
    const w = DOG_WP[DOG.wp % DOG_WP.length];
    const dw = Math.hypot(w[0] - DOG.x, w[1] - DOG.z);
    if (dw < 0.18) {
      DOG.pauseT = 0.8 + Math.random() * 1.8;
      DOG.wp += DOG.wpDir;
      if (DOG.wp >= DOG_WP.length - 1 || DOG.wp <= 0) DOG.wpDir *= -1;
      DOG.wp = Math.max(0, Math.min(DOG_WP.length - 1, DOG.wp));
      wantSit = true;
    } else { tx = w[0]; tz = w[1]; speed = 1.12; }
  }
  let moved = 0;
  if (tx !== null) {
    let dx = tx - DOG.x, dz = tz - DOG.z; const L = Math.hypot(dx, dz) || 1e-3;
    const stop = runK ? (letBeBig ? 0.35 : 1.0) : 0.05;
    if (L > stop) {
      dx /= L; dz /= L;
      const mv = speed * dt;
      let nx = DOG.x + dx * mv, nz = DOG.z + dz * mv;
      if (DOG.sidestep > 0) { DOG.sidestep -= dt; nx = DOG.x + dx * mv * 0.4 - dz * DOG.sideSign * mv; nz = DOG.z + dz * mv * 0.4 + dx * DOG.sideSign * mv; }
      if (dogCanStand(nx, nz)) { DOG.x = nx; DOG.z = nz; moved = mv; DOG.stuckT = 0; }
      else if (dogCanStand(nx, DOG.z)) { DOG.x = nx; moved = mv * 0.7; DOG.stuckT += dt; }
      else if (dogCanStand(DOG.x, nz)) { DOG.z = nz; moved = mv * 0.7; DOG.stuckT += dt; }
      else {
        DOG.stuckT += dt;
        if (DOG.stuckT > 0.35) { DOG.stuckT = 0; DOG.sidestep = 0.45; DOG.sideSign = DOG.sideSign ? -DOG.sideSign : 1; if (!runK) { DOG.wp += DOG.wpDir; DOG.wp = Math.max(0, Math.min(DOG_WP.length - 1, DOG.wp)); } }
      }
      if (moved > 0) {
        const dy = Math.atan2(-dx, -dz);
        let dd = dy - DOG.yaw; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
        DOG.yaw += dd * (1 - Math.exp(-dt * 9));
      }
    }
  }
  if (facePlayer && !seated) {
    const dx = player.x - DOG.x, dz = player.z - DOG.z;
    if (Math.hypot(dx, dz) > 0.05) {
      const dy = Math.atan2(-dx, -dz);
      let dd = dy - DOG.yaw; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
      DOG.yaw += dd * (1 - Math.exp(-dt * 6));
    }
  }
  const spv = moved / Math.max(0.0001, dt);
  DOG.v += (spv - DOG.v) * (1 - Math.exp(-dt * 8));
  DOG.sitK += ((wantSit ? 1 : 0) - DOG.sitK) * (1 - Math.exp(-dt * 6));
  DOG.phase += dt * (3.2 + DOG.v * 4.6);
  // segmented-GLB gait: stride phase advances with distance covered, swing amplitude fades in/out with speed
  if (DOG.v > 0.01) DOG.gait += DOG.v * dt * 10.5;
  const gt = DOG.v < 0.05 ? 0 : Math.min(1.05, DOG.v / 1.45);
  DOG.gaitAmp += (gt - DOG.gaitAmp) * (1 - Math.exp(-dt * 7));
  DOG.wag = 9 + DOG.sitK * 4 + (DOG.happyT > 0 ? 9 : 0) + (follow ? 4 : 0);
  poseDog(dt, follow);
  // hearts
  for (let i = DOG.hearts.length - 1; i >= 0; i--) {
    const h = DOG.hearts[i]; h.ttl -= dt;
    if (h.ttl <= 0) { scene.remove(h.sp); h.m.dispose(); DOG.hearts.splice(i, 1); continue; }
    h.sp.position.y += h.vy * dt; h.sp.position.x += h.vx * dt; h.sp.position.z += h.vz * dt;
    h.m.opacity = Math.min(0.95, h.ttl / 0.5);
    const s = h.s * (0.75 + 0.35 * Math.sin(h.ttl * 7));
    h.sp.scale.set(s, s, 1);
  }
  if (DOG.happyT > 0 && Math.random() < dt * 5) spawnHearts(1);
}
function poseDog(dt, pIn) {
  const g = DOG.g; if (!g || DOG.hidden) return;
  const P = DOG.P;
  const sit = DOG.sitK, mv = Math.min(1, DOG.v / 1.25), ph = DOG.phase;
  const bob = Math.abs(Math.sin(ph)) * 0.02 * mv;
  g.position.set(DOG.x, 0.002 + (sit * 0.0) + (DOG.happyT > 0 ? Math.abs(Math.sin(DOG.t * 12)) * 0.025 : 0), DOG.z);
  g.rotation.y = DOG.yaw;
  if (DOG.shadow) { DOG.shadow.position.set(DOG.x, 0.015, DOG.z); DOG.shadow.rotation.z = -DOG.yaw; }
  if (DOG.glb && DOG.rig) { poseDogGLB(dt, sit, mv, ph, bob, pIn); return; }
  if (!P || !P.body) return;      // glb still parsing (or fallback not built yet): group already placed above
  P.body.position.y = 0.52 - 0.11 * sit + bob;
  P.body.rotation.x = 0.34 * sit - 0.03 * mv;
  P.body.rotation.z = Math.sin(ph) * 0.035 * mv + (DOG.happyT > 0 ? Math.sin(DOG.t * 14) * 0.05 : 0);
  // legs: diagonal trot, folded rear legs when sitting
  const sA = Math.sin(ph) * 0.55 * mv, sB = Math.sin(ph + Math.PI) * 0.55 * mv;
  P.legs.FL.rotation.x = sA - 0.10 * sit;
  P.legs.FR.rotation.x = sB - 0.10 * sit;
  P.legs.BL.rotation.x = sB * 0.9 + 1.05 * sit;
  P.legs.BR.rotation.x = sA * 0.9 + 1.05 * sit;
  P.legs.FL.position.y = 0.42; P.legs.FR.position.y = 0.42;
  // head: gentle bob, cute tilt while sitting near the player
  P.neck.rotation.x = -0.16 * sit + Math.sin(ph * 2) * 0.03 * mv;
  P.neck.rotation.y = Math.sin(DOG.t * 0.7) * 0.06 * (1 - sit);
  P.head.rotation.x = 0.10 * sit - Math.sin(ph * 2) * 0.04 * mv;
  P.head.rotation.z = sit * (0.14 * Math.sin(DOG.t * 0.9) + (DOG.happyT > 0 ? Math.sin(DOG.t * 11) * 0.1 : 0));
  P.head.rotation.y = Math.sin(DOG.t * 0.5) * 0.12 * (1 - sit);
  // ears flop
  const flop = Math.sin(ph * 2) * 0.10 * mv;
  P.earL.rotation.x = 0.06 + flop + 0.05 * sit;
  P.earR.rotation.x = 0.06 - flop + 0.05 * sit;
  P.earL.rotation.z = -0.16 - Math.abs(Math.sin(ph)) * 0.08 * mv;
  P.earR.rotation.z = 0.16 + Math.abs(Math.sin(ph)) * 0.08 * mv;
  // tail wag (faster when happy or near the player)
  P.tail.rotation.x = -0.5 + Math.sin(DOG.t * 1.7) * 0.05;
  P.tail.rotation.y = Math.sin(DOG.t * DOG.wag) * (0.26 + 0.22 * sit + (DOG.happyT > 0 ? 0.2 : 0));
  if (DOG.tongue) { DOG.tongue.visible = DOG.happyT > 0; if (DOG.tongue.visible) DOG.tongue.rotation.x = 0.35 + Math.sin(DOG.t * 13) * 0.15; }
  if (isAVMode()) { P.neck.rotation.x = -0.30; P.head.rotation.x = -0.52; P.head.rotation.y = 0; P.head.rotation.z = 0; }
  if (DOG.bandana) DOG.bandana.visible = hasReward(3);
}
/* procedural animation for the segmented GLB (no per-frame allocations): node refs live on rig.parts,
   phase/head state on DOG.
   - legs pivot at shoulder/hip about glb Z: diagonal trot FL+BR vs FR+BL at ±0.58 rad·gaitAmp, body bobs 2×
     the stride with slight pitch/roll sway; sit folds hind legs forward (+0.82 rad) while front legs
     counter-rotate so they stay planted vertical (body tilts 0.36 rad about the front-shoulder line).
   - tail pivots at the tail root: Y wag driven by DOG.wag (freq 9..22 rad/s, amp 0.08 idle .. 0.58 happy),
     Z lift so it lies along the floor when sitting; tail feathers follow with a small lag.
   - neck/head pivots at the neck base: Y tracks the player within 3.5 m (±0.7 rad), Z looks up at them and
     nods with the trot, X cocks sideways while petted; ears/crest feathers get a tiny secondary sway.
   Falls back to the old whole-body wiggle if the segmented pivots are missing. */
function poseDogGLB(dt, sit, mv, ph, bob, pIn) {
  const rig = DOG.rig, anim = rig.anim, wag = rig.wag, t = DOG.t;
  const happy = DOG.happyT > 0;
  DOG.happyK += ((happy ? 1 : 0) - DOG.happyK) * (1 - Math.exp(-dt * 6));
  const happyK = DOG.happyK;
  const P = rig.parts;
  if (!rig.segOK || !P) {
    // ---- unsegmented fallback: gentle whole-body bob/sit/wag (no part pivots available) ----
    anim.position.set(0, -0.09 * sit + bob, 0);
    anim.rotation.x = 0.24 * sit - 0.02 * mv + Math.sin(ph * 2) * 0.012 * mv;
    anim.rotation.z = Math.sin(ph) * 0.035 * mv + (happy ? Math.sin(t * 14) * 0.045 : 0) + sit * 0.03 * Math.sin(t * 1.3);
    wag.rotation.y = Math.sin(t * DOG.wag) * (0.055 + 0.02 * sit + (happy ? 0.03 : 0)) + Math.sin(t * 0.5) * 0.035 * (1 - sit);
    wag.rotation.x = Math.sin(t * 1.7) * 0.018;
    wag.rotation.z = sit * 0.06 * Math.sin(t * 0.9) + (happy ? Math.sin(t * 11) * 0.045 : 0);
    const f = rig.feathers;
    if (f) {
      f.rotation.y = Math.sin(t * 1.3 + ph * 0.5) * 0.014 * (0.5 + mv) + (happy ? Math.sin(t * 12) * 0.012 : 0);
      f.rotation.z = Math.sin(t * 2.1) * 0.006;
    }
    if (DOG.bandana) DOG.bandana.visible = hasReward(3);
    return;
  }
  const gait = DOG.gait, gK = DOG.gaitAmp, g2 = gait * 2;
  // ---- body: sit tilt about the front-shoulder line (front paws stay planted) + 2×-stride trot bob/sway ----
  const sT = 0.36 * sit, cT = Math.cos(sT), sn = Math.sin(sT);
  anim.rotation.x = sT + Math.sin(g2) * 0.018 * gK - 0.012 * gK;
  anim.rotation.z = Math.sin(gait) * 0.024 * gK;
  anim.position.y = DOG_GLB.sitPivotY * (1 - cT) + DOG_GLB.sitPivotZ * sn
    + Math.abs(Math.sin(gait)) * 0.022 * gK + happyK * Math.abs(Math.sin(t * 11)) * 0.016;
  anim.position.z = DOG_GLB.sitPivotZ * (1 - cT) - DOG_GLB.sitPivotY * sn;
  wag.rotation.set(0, 0, 0);            // retire the old whole-body wag pivot: the tail node wags itself now
  // ---- legs (glb Z = fore/aft swing; + = forward): diagonal pairs + hind fold when sitting ----
  const sw = Math.sin(gait) * 0.58 * gK;
  if (P.legFL) P.legFL.rotation.z = -sT + sw;
  if (P.legBR) P.legBR.rotation.z = 0.82 * sit + sw;
  if (P.legFR) P.legFR.rotation.z = -sT - sw;
  if (P.legBL) P.legBL.rotation.z = 0.82 * sit - sw;
  // ---- tail: root-pivot wag (DOG.wag = 9..22 rad/s → amp 0.08 idle .. 0.58 near player/petting), lifted flat when sitting ----
  const wt = Math.min(1, Math.max(0, (DOG.wag - 9) / 13));
  const tailAmp = 0.08 + 0.5 * wt, tw = t * DOG.wag;
  if (P.tail) {
    P.tail.rotation.y = Math.sin(tw) * tailAmp + Math.sin(gait) * 0.07 * gK;
    P.tail.rotation.z = -0.07 - 0.8 * sit + Math.sin(t * 1.6) * 0.05 + Math.sin(g2 + 0.6) * 0.04 * gK;
  }
  if (P.tailFeathers) {
    P.tailFeathers.rotation.y = Math.sin(tw - 0.5) * 0.08 * (0.4 + wt);
    P.tailFeathers.rotation.z = Math.sin(g2 + 1.1) * 0.03 * gK;
  }
  // ---- neck/head: track the player within 3.5 m (clamped ±0.7), look up at them, nod with the trot, cock when petted ----
  let tYaw = Math.sin(t * 0.42) * 0.22 + Math.sin(t * 0.27 + 1.3) * 0.10;
  let tPitch = 0.02, tRoll = 0.0;
  if (typeof player !== 'undefined' && !seated && playing && dogInLivingArea(player.x, player.z)) {
    const dx = player.x - DOG.x, dz = player.z - DOG.z, dP = Math.hypot(dx, dz);
    if (dP > 0.05 && dP < 3.5) {
      let dy = Math.atan2(-dx, -dz) - DOG.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      const prox = Math.min(1, (3.5 - dP) / 1.2);
      tYaw = Math.max(-0.7, Math.min(0.7, dy)) * prox;
      tPitch = 0.02 + 0.24 * prox;      // first-person player is taller than the dog
    }
  }
  if (happyK > 0.01) { tPitch += 0.14 * happyK; tRoll = 0.20 * happyK + Math.sin(t * 9) * 0.05 * happyK; }
  if (isAVMode()) { tYaw = 0; tPitch = 0.98 + Math.sin(t * 0.9) * 0.03; tRoll = 0; }
  const kh = 1 - Math.exp(-dt * 5.5);
  DOG.hYaw += (tYaw - DOG.hYaw) * kh;
  DOG.hPitch += (tPitch - DOG.hPitch) * kh;
  DOG.hRoll += (tRoll - DOG.hRoll) * kh;
  if (P.head) {
    // -0.36·sit keeps the head level against the sitting chest tilt
    P.head.rotation.set(DOG.hRoll, DOG.hYaw + Math.sin(gait) * 0.04 * gK, DOG.hPitch - sT + Math.sin(g2) * 0.045 * gK);
  }
  if (P.headFeathers) {   // ears / crest / throat ruff secondary sway
    P.headFeathers.rotation.z = Math.sin(g2 + 0.8) * 0.03 * gK + Math.sin(t * 1.3) * 0.015 - DOG.hRoll * 0.25;
    P.headFeathers.rotation.x = Math.sin(t * 2.1) * 0.012 + Math.sin(gait + 0.4) * 0.02 * gK;
  }
  if (DOG.bandana) DOG.bandana.visible = hasReward(3);
}

/* ============================== 6. BOTS ============================== */
const BOT = { list: [], roundSeq: -1, pushT: 0, stateT: 0 };
const BOT_DEFS = [
  { id: 'bot_rex', name: 'BOT REX', color: 0xe0603a, look: { skin: 0xc98f68, shirt: 0xe0603a, pants: 0x1b1d24, shoes: 0x111216, hair: 0x1a1310, eye: 0x2c5a8a, body: 'athletic', height: 1.03, hairStyle: 'buzz', headphones: false, glasses: false, cap: true, beard: false } },
  { id: 'bot_nova', name: 'BOT NOVA', color: 0x7a5cff, look: { skin: 0xe8b894, shirt: 0x6b4fe0, pants: 0x23252e, shoes: 0x2a2c33, hair: 0x161310, eye: 0x3a7a52, body: 'average', height: 0.99, hairStyle: 'bun', headphones: true, glasses: true, cap: false, beard: false } }
];
function botHostActive() { return BOT.list.length > 0 && (MP.isHost || !mpNetActive()); }
function botCount() { return BOT.list.length; }
function botIds() { return BOT.list.map(b => b.id); }
function botPushState(b, relay) {
  const d = {
    t: 's', i: b.id, n: b.name, c: b.color, lk: b.look,
    x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), yaw: +b.yaw.toFixed(2), se: 0, cr: 0, v: +b.v.toFixed(2), g: b.onGround ? 1 : 0,
    hp: Math.round(b.hp), d: b.dead ? 1 : 0, dn: b.down ? 1 : 0, w: b.wpn, am: 0, pt: 0, ac: b.ac, ak: b.ak, hc: b.hc, bl: b.bl ? 1 : 0, rl: 0
  };
  mpUpdateRemote(d);
  const r = MP.remotes.get(b.id); if (r) r.isBot = true;
  if (relay) mpRelay(d, null);
}
/* ---------- bot personalities: aggressive styles, randomly assigned to each bot ---------- */
const BOT_PERSONAS = {
  brawler: { name: 'BRAWLER', speed: 1.16, hold: 0.78, heavy: 0.46, kick: 0.14, cdMul: 0.62, strafeMin: 0.55, strafeVar: 0.65, flip: 0.30, counter: false, punish: true, combo: 0.48, guard: 0.28, goofy: false, rushJump: true },
  dodger: { name: 'DODGER', speed: 1.08, hold: 1.10, heavy: 0.14, kick: 0.26, cdMul: 0.82, strafeMin: 0.70, strafeVar: 0.85, flip: 0.55, counter: true, punish: true, combo: 0.34, guard: 0.46, goofy: false, rushJump: false },
  goofy: { name: 'GOOFY', speed: 1.00, hold: 0.95, heavy: 0.16, kick: 0.32, cdMul: 0.95, strafeMin: 0.95, strafeVar: 1.30, flip: 0.50, counter: false, punish: false, combo: 0.22, guard: 0.14, goofy: true, rushJump: false },
  striker: { name: 'STRIKER', speed: 1.20, hold: 0.86, heavy: 0.20, kick: 0.34, cdMul: 0.68, strafeMin: 0.55, strafeVar: 0.80, flip: 0.45, counter: true, punish: true, combo: 0.58, guard: 0.36, goofy: false, rushJump: true },
  brute: { name: 'BRUTE', speed: 1.02, hold: 0.72, heavy: 0.55, kick: 0.10, cdMul: 0.74, strafeMin: 0.60, strafeVar: 0.60, flip: 0.22, counter: false, punish: true, combo: 0.30, guard: 0.34, goofy: false, rushJump: true }
};
const BOT_PERSONA_KEYS = ['brawler', 'dodger', 'goofy', 'striker', 'brute'];
const BOT_EMOTES = ['👋', '😂', '🤪', '💃', '🎉', '🤷', '😎', '👀'];
function botPickPersona() { return BOT_PERSONA_KEYS[Math.floor(Math.random() * BOT_PERSONA_KEYS.length)]; }
/* random bot appearance pool: rolls a fresh look with all customization options every add / every new round */
const BOT_SKINS = [0xf6d6bd, 0xf2c9a5, 0xe8b894, 0xd49a6a, 0xc98f68, 0xb97a4f, 0x9a6a48, 0x8a5a3a, 0x6b4429, 0x5e3d28, 0x4a2e1e];
const BOT_SHIRTS = [0xe0603a, 0x6b4fe0, 0x2f8f6a, 0xd9b23a, 0x3a7fd0, 0xc94f7a, 0x3d3f4a, 0xe8e2d4, 0x8a3a2e, 0x2a8a8a, 0xd16a9a, 0xf79646, 0x1f8a9e, 0x2e8b57];
const BOT_PANTS = [0x1b1d24, 0x23252e, 0x2f3f5a, 0x3a4a3a, 0x4a3f36, 0x555a66, 0x1f2a3a, 0x4c3b2e, 0x3d4656, 0x2f2a38];
const BOT_SHOES = [0x111216, 0x2a2c33, 0x5a5f6a, 0x7a3a2a, 0xcfd2d8, 0x3e2b20, 0xdddad2, 0x2f4a3a];
const BOT_HAIRS = [0x1a1310, 0x161310, 0x2a1c14, 0x4a2f1c, 0x8a6a3a, 0xb98a4a, 0xd9c08a, 0x777777, 0x3a2a4a, 0xb03030, 0x3a4fa0, 0x6a3a9a, 0xe8e6e0];
const BOT_EYES = [0x2c5a8a, 0x3a7a52, 0x4a3221, 0x1d1f24, 0x6a8a9a, 0x5a6670, 0x7a5a2a];
const BOT_BODIES = ['slim', 'average', 'athletic', 'heavy', 'buff'];
const BOT_HAIRSTYLES = ['short', 'buzz', 'long', 'bun', 'mohawk', 'quiff', 'afro', 'ponytail', 'spiky', 'braids', 'bald'];
const BOT_TOPS = ['tee', 'hoodie', 'jacket'];
const BOT_BOTTOMS = ['jeans', 'shorts'];
const BOT_SHOESTYLES = ['sneakers', 'canvas'];
const BOT_PATTERNS = ['solid', 'solid', 'stripes', 'hoops', 'plaid', 'camo', 'graphic'];
const BOT_FACES = ['oval', 'round', 'square', 'long', 'heart'];
const BOT_EYESHAPES = ['round', 'almond', 'narrow', 'wide'];
const BOT_BROWS = ['natural', 'thick', 'thin', 'arched', 'angry'];
const BOT_EXPRS = ['neutral', 'smile', 'grin', 'serious'];
const BOT_BEARDS = ['none', 'none', 'none', 'stubble', 'goatee', 'moustache', 'full'];
const BOT_GLASSES = ['round', 'square', 'shades', 'aviator'];
const BOT_HATS = ['none', 'none', 'none', 'cap', 'beanie', 'bucket', 'cowboy'];
function botRandomLook(prev) {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const hat = pick(BOT_HATS), facialHair = pick(BOT_BEARDS), glasses = Math.random() < 0.34;
  const lk = {
    skin: pick(BOT_SKINS), shirt: pick(BOT_SHIRTS), pants: pick(BOT_PANTS), shoes: pick(BOT_SHOES),
    hair: pick(BOT_HAIRS), eye: pick(BOT_EYES), body: pick(BOT_BODIES),
    height: +(0.90 + Math.random() * 0.18).toFixed(2), build: +(0.88 + Math.random() * 0.26).toFixed(2),
    hairStyle: pick(BOT_HAIRSTYLES), top: pick(BOT_TOPS), bottom: pick(BOT_BOTTOMS), shoeStyle: pick(BOT_SHOESTYLES),
    pattern: pick(BOT_PATTERNS), faceShape: pick(BOT_FACES), eyeShape: pick(BOT_EYESHAPES), browStyle: pick(BOT_BROWS),
    expression: pick(BOT_EXPRS), facialHair: facialHair, beard: facialHair !== 'none',
    glasses: glasses, glassesStyle: pick(BOT_GLASSES), hatStyle: hat, cap: hat !== 'none',
    belt: Math.random() < 0.65, headphones: Math.random() < 0.36,
    chain: Math.random() < 0.30, earrings: Math.random() < 0.24, watch: Math.random() < 0.24,
    bandana: Math.random() < 0.14, mask: Math.random() < 0.12
  };
  if (prev) {
    if (lk.shirt === prev.shirt) lk.shirt = BOT_SHIRTS[(BOT_SHIRTS.indexOf(prev.shirt) + 1 + Math.floor(Math.random() * 3)) % BOT_SHIRTS.length];
    if (lk.hairStyle === prev.hairStyle) lk.hairStyle = BOT_HAIRSTYLES[(BOT_HAIRSTYLES.indexOf(prev.hairStyle) + 1) % BOT_HAIRSTYLES.length];
    if (lk.skin === prev.skin) lk.skin = BOT_SKINS[(BOT_SKINS.indexOf(prev.skin) + 2) % BOT_SKINS.length];
    if (lk.top === prev.top) lk.top = BOT_TOPS[(BOT_TOPS.indexOf(prev.top) + 1) % BOT_TOPS.length];
    if (lk.hatStyle === prev.hatStyle) lk.hatStyle = BOT_HATS[(BOT_HATS.indexOf(prev.hatStyle) + 2) % BOT_HATS.length];
  }
  return lk;
}
function botEmote(b) {
  const txt = BOT_EMOTES[Math.floor(Math.random() * BOT_EMOTES.length)];
  const msg = { t: 'chat', i: b.id, n: b.name, text: txt };
  if (typeof mpRelay === 'function' && typeof mpNetActive === 'function' && mpNetActive() && MP.isHost) mpRelay(msg, null);
  if (typeof mpShowChat === 'function') mpShowChat(msg);
}
function botMake(def, idx) {
  const sp = SPAWNS[(idx + 1) % SPAWNS.length];
  const pk = botPickPersona(), ps = BOT_PERSONAS[pk];
  const look = botRandomLook(null);
  return {
    id: def.id, baseName: def.name, name: def.name + ' · ' + ps.name, persona: pk, ps, color: look.shirt, look,
    goofT: 0, goofX: 0, goofZ: 0, emoteT: 1.5 + Math.random() * 2, counterT: 0, wasTgtAtk: false,
    comboLeft: 0, comboN: 0, blockT: 0, tgtAtkPrev: false,
    x: sp[0], z: sp[1], y: 0, vy: 0, onGround: true, vx: 0, vz: 0,
    yaw: sp[2], v: 0, hp: maxHpVal(), dead: false, down: false, downT: 0, wpn: '', ac: 0, ak: 'light', hc: 0, bl: 0,
    atk: null, cd: 1.0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 0, stuckT: 0, jitT: 0, jitX: 0, jitZ: 0, thinkT: 0, seen: 0,
    path: null, pathI: 0, pathT: 0, goalX: 0, goalZ: 0, goalH: 0, aimX: 0, aimZ: 0, aimH: 0, jumpCd: 0, stunT: 0
  };
}
function addBot(n) {
  const want = Math.max(0, Math.min(2, n == null ? BOT.list.length + 1 : n));
  while (BOT.list.length > want) { const b = BOT.list.pop(); mpRemoveRemote(b.id); }
  for (let i = BOT.list.length; i < want; i++) {
    const def = BOT_DEFS[BOT.list.length % BOT_DEFS.length];
    if (BOT.list.some(b => b.id === def.id)) break;
    const b = botMake(def, BOT.list.length);
    BOT.list.push(b);
    botPushState(b, mpNetActive() && MP.isHost);
    showToast(b.name + ' JOINED THE FIGHT', true);
    if (typeof sfx === 'function') sfx('pickup', 0.8);
  }
  updateBotButton();
  return BOT.list.length;
}
function clearBots() {
  while (BOT.list.length) { const b = BOT.list.pop(); mpRemoveRemote(b.id); }
  updateBotButton();
}
function botFinish(id) { const b = BOT.list.find(x => x.id === id); if (b && b.down) { b.down = false; b.dead = true; b.atk = null; b.path = null; } }
/* bot difficulty ramps up with every match played; even match 1 bots hit hard and keep pressure on */
function botDiff() {
  const n = Math.max(0, Math.min(6, ((typeof MATCH !== 'undefined' && MATCH.count) || 1) - 1));
  const t = n / 6;
  return { level: n + 1, dmg: 1.12 + 0.88 * t, cd: 0.72 - 0.26 * t, spd: 0.98 + 0.16 * t, pause: 0.16 - 0.10 * t, aggr: 0.78 + 0.22 * t };
}
function botRecvFight(msg) {
  if (!msg || msg.t !== 'hit') return;
  const b = BOT.list.find(x => x.id === msg.to); if (!b || b.dead || b.down) return;
  if (!roundAllowsFight()) return;
  let dmg = Math.max(1, Math.min(220, +msg.d || 10));
  if (msg.head) dmg = Math.round(dmg * 1.25);   // head hits hurt 25% more
  b.hp = Math.max(0, b.hp - Math.round(dmg)); b.hc++;
  if (msg.i !== MP.myId) {
    if (typeof spawnHitFx === 'function') spawnHitFx({ x: b.x, y: b.y + (msg.head ? 1.58 : 1.32), z: b.z }, null, { heavy: msg.a === 'heavy', blocked: false, weapon: msg.w || '' });
    if ((msg.crit || (msg.a === 'heavy' && msg.w && msg.w !== 'gun')) && typeof impactFrame === 'function') impactFrame(1);
  }
  if (msg.stun && b.hp > 0) { b.stunT = Math.max(b.stunT || 0, +msg.stun || 2); b.atk = null; b.path = null; b.v = 0; b.comboN = 0; b.comboLeft = 0; }
  if (b.hp <= 0) { b.down = true; b.downT = 0; b.atk = null; b.v = 0; b.path = null; b.comboN = 0; b.comboLeft = 0; }   // downed: a human can pick a finisher
}
function botSendHit(b, targetId, def) {
  const D = botDiff();
  const head = Math.random() < (def.action === 'heavy' ? 0.36 : 0.20);
  const stun = (head && def.action === 'heavy' && Math.random() < 0.12) ? 2 : 0;
  const comboRamp = 1 + 0.06 * Math.min(3, b.comboN || 0);
  const dmg = Math.max(1, Math.round(def.dmg * D.dmg * comboRamp * (head ? 1.25 : 1)));
  b.comboN = Math.min(4, (b.comboN || 0) + 1);
  const msg = { t: 'hit', i: b.id, to: targetId, d: dmg, w: def.key, a: def.action, kb: def.knock, head: head ? 1 : 0, stun };
  if (mpNetActive() && MP.isHost) mpRelay(msg, null);
  if (targetId === MP.myId) applyHit(msg);
}

/* ---------- bot navigation: height-aware grid + A* over the live colliders (hops onto low furniture) ---------- */
const NAV = { cell: 0.1, x0: -4.2, z0: -2.2, x1: 13.8, z1: 9.6, cols: 0, rows: 0, h: null, ok: null, builtAt: -9, sig: 0, dirty: true };
const NAV_MAX_UP = 0.97;   // highest ledge a bot can hop (jump apex ~1.0 m; covers bed/chair/desk tops)
let navGS = null, navFrom = null, navClosed = null, navHeapK = [], navHeapF = [];
/* the nav grid only depends on the live collider list (+ the living-room door state). Hashing those is ~50 integer ops,
   so the grid is rebuilt only when something actually moved — it used to rebuild unconditionally every 1.2 s while bots
   were alive (21k cells x every collider, twice), a periodic hitch for the whole match. */
function navSig(doorOpen) {
  const cs = colliders; let h = Math.imul(cs.length + 1, 2654435761);
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    h = Math.imul(h ^ ((c.x1 * 100) | 0), 16777619);
    h = Math.imul(h ^ ((c.z1 * 100) | 0), 16777619);
    h = Math.imul(h ^ ((c.x2 * 100) | 0), 16777619);
    h = Math.imul(h ^ ((c.z2 * 100) | 0), 16777619);
    h = Math.imul(h ^ (((c.top * 100) | 0) + (c.off ? 7919 : 0)), 16777619);
  }
  return Math.imul(h ^ (doorOpen ? 104729 : 0), 16777619);
}
function navDoorOpen() { return (typeof DOOR !== 'undefined' && DOOR && DOOR.open) ? 1 : 0; }
function navBuild(sig) {
  const c = NAV.cell;
  NAV.cols = Math.ceil((NAV.x1 - NAV.x0) / c);
  NAV.rows = Math.ceil((NAV.z1 - NAV.z0) / c);
  const n = NAV.cols * NAV.rows;
  if (!NAV.h || NAV.h.length !== n) { NAV.h = new Float32Array(n); NAV.ok = new Uint8Array(n); }
  for (let j = 0; j < NAV.rows; j++) {
    const z = NAV.z0 + (j + 0.5) * c;
    for (let i = 0; i < NAV.cols; i++) {
      const x = NAV.x0 + (i + 0.5) * c, k = j * NAV.cols + i;
      const h = typeof supportAt === 'function' ? supportAt(x, z) : 0;
      if (h > NAV_MAX_UP || hits(x, z, h)) { NAV.ok[k] = 0; NAV.h[k] = 0; continue; }
      NAV.ok[k] = 1; NAV.h[k] = h;
    }
  }
  NAV.builtAt = typeof totalT === 'number' ? totalT : 0;
  NAV.sig = sig === undefined ? navSig(navDoorOpen()) : sig;
  NAV.dirty = false;
}
function navIdx(x, z) {
  const i = Math.floor((x - NAV.x0) / NAV.cell), j = Math.floor((z - NAV.z0) / NAV.cell);
  if (i < 0 || j < 0 || i >= NAV.cols || j >= NAV.rows) return -1;
  return j * NAV.cols + i;
}
function navCellXZ(k) { return [NAV.x0 + ((k % NAV.cols) + 0.5) * NAV.cell, NAV.z0 + (((k / NAV.cols) | 0) + 0.5) * NAV.cell]; }
function navNearest(x, z, wantH) {
  const ci = Math.floor((x - NAV.x0) / NAV.cell), cj = Math.floor((z - NAV.z0) / NAV.cell);
  let best = -1, bestD = 1e9;
  for (let r = 0; r <= 5; r++) {
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= NAV.cols || j >= NAV.rows) continue;
      const k = j * NAV.cols + i; if (!NAV.ok[k]) continue;
      const cx = NAV.x0 + (i + 0.5) * NAV.cell, cz = NAV.z0 + (j + 0.5) * NAV.cell;
      const d = Math.hypot(cx - x, cz - z) + Math.abs(NAV.h[k] - (wantH || 0)) * 2.5;
      if (d < bestD) { bestD = d; best = k; }
    }
    if (best >= 0) break;
  }
  return best;
}
function navPush(k, f) {
  const K = navHeapK, F = navHeapF;
  let i = K.length; K.push(k); F.push(f);
  while (i > 0) {
    const par = (i - 1) >> 1;
    if (F[par] <= F[i]) break;
    const tk = K[par], tf = F[par]; K[par] = K[i]; F[par] = F[i]; K[i] = tk; F[i] = tf; i = par;
  }
}
function navPop() {
  const K = navHeapK, F = navHeapF;
  const top = K[0], lastK = K.pop(), lastF = F.pop();
  if (K.length) {
    K[0] = lastK; F[0] = lastF;
    let i = 0; const n = K.length;
    for (;;) {
      const l = i * 2 + 1, r = l + 1; let m = i;
      if (l < n && F[l] < F[m]) m = l;
      if (r < n && F[r] < F[m]) m = r;
      if (m === i) break;
      const tk = K[m], tf = F[m]; K[m] = K[i]; F[m] = F[i]; K[i] = tk; F[i] = tf; i = m;
    }
  }
  return top;
}
function navLineClear(ax, az, ah, bx, bz, bh) {
  if (Math.abs(bh - ah) > 0.28) return false;
  const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 0.11));
  for (let s = 1; s <= n; s++) {
    const t = s / n, k = navIdx(ax + (bx - ax) * t, az + (bz - az) * t);
    if (k < 0 || !NAV.ok[k] || Math.abs(NAV.h[k] - ah) > 0.28) return false;
  }
  return true;
}
function navSmooth(sx, sz, sh, path) {
  const out = [];
  let ax = sx, az = sz, ah = sh, i = 0;
  while (i < path.length) {
    let far = i;
    for (let j = Math.min(path.length - 1, i + 30); j > i; j--) {
      if (navLineClear(ax, az, ah, path[j].x, path[j].z, path[j].h)) { far = j; break; }
    }
    out.push(path[far]);
    ax = path[far].x; az = path[far].z; ah = path[far].h;
    i = far + 1;
  }
  return out;
}
function navFindPath(sx, sz, sh, gx, gz, gh) {
  const doorOpen = navDoorOpen();
  const sig = navSig(doorOpen);
  if (!NAV.ok || NAV.dirty || sig !== NAV.sig) navBuild(sig);
  const cols = NAV.cols, rows = NAV.rows, n = cols * rows;
  const start = navNearest(sx, sz, sh), goal = navNearest(gx, gz, gh);
  if (start < 0 || goal < 0) return null;
  if (!navGS || navGS.length !== n) { navGS = new Float32Array(n); navFrom = new Int32Array(n); navClosed = new Uint8Array(n); }
  navGS.fill(Infinity); navFrom.fill(-1); navClosed.fill(0);
  navHeapK.length = 0; navHeapF.length = 0;
  const gi = goal % cols, gj = (goal / cols) | 0;
  navGS[start] = 0; navPush(start, 0);
  let found = false;
  while (navHeapK.length) {
    const cur = navPop();
    if (navClosed[cur]) continue;
    navClosed[cur] = 1;
    if (cur === goal) { found = true; break; }
    const ci = cur % cols, cj = (cur / cols) | 0, ch = NAV.h[cur], cg = navGS[cur];
    for (let d = 0; d < 4; d++) {
      const si = d === 0 ? 1 : d === 1 ? -1 : 0, sj = d === 2 ? 1 : d === 3 ? -1 : 0;
      // walk 1 cell normally; if that cell is blocked (the 0.22 m keep-out ring around every piece of
      // furniture / ledge), look up to 3 cells ahead for a ledge we can hop onto or drop off
      let nk = -1, hop = 1;
      for (let step = 1; step <= 3; step++) {
        const ni = ci + si * step, nj = cj + sj * step;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) break;
        const k2 = nj * cols + ni;
        if (!NAV.ok[k2]) continue;
        const dy2 = NAV.h[k2] - ch;
        if (step === 1) { if (dy2 <= NAV_MAX_UP) { nk = k2; hop = 1; } break; }
        if (dy2 <= NAV_MAX_UP && (dy2 > STEP || dy2 < -STEP)) { nk = k2; hop = step; }
        break;
      }
      if (nk < 0 || navClosed[nk]) continue;
      const ni = nk % cols, nj = (nk / cols) | 0, dy = NAV.h[nk] - ch;
      const cost = hop * (1 + (hop > 1 ? 1.5 : 0)) + (dy > STEP ? 3.5 + dy * 4 : 0) + (dy < -0.35 ? 0.25 : 0);
      const ng = cg + cost;
      if (ng < navGS[nk]) { navGS[nk] = ng; navFrom[nk] = cur; navPush(nk, ng + Math.abs(ni - gi) + Math.abs(nj - gj)); }
    }
  }
  if (!found) return null;
  const rev = [];
  for (let k = goal; k >= 0; k = navFrom[k]) { const p = navCellXZ(k); rev.push({ x: p[0], z: p[1], h: NAV.h[k] }); if (k === start) break; }
  rev.reverse();
  // if the goal itself is a passable cell, end the path on the real goal position
  const gk = navIdx(gx, gz);
  if (gk >= 0 && gk === goal && NAV.ok[gk] && Math.abs(NAV.h[gk] - (gh || 0)) < 0.3) rev[rev.length - 1] = { x: gx, z: gz, h: gh || 0 };
  return navSmooth(sx, sz, sh, rev);
}

/* ---------- bot physics: same collider rules as the player (circle vs AABB, walkable tops, gravity/jump) ---------- */
function botStepPhys(b, tvx, tvz, dt) {
  const k = 1 - Math.exp(-dt * 11);
  b.vx += (tvx - b.vx) * k; b.vz += (tvz - b.vz) * k;
  const sp = Math.hypot(b.vx, b.vz);
  const steps = Math.max(1, Math.ceil(sp * dt / 0.05));
  let blocked = false;
  for (let s = 0; s < steps; s++) {
    const nx = b.x + b.vx * dt / steps, nz = b.z + b.vz * dt / steps;
    if (!hits(nx, b.z, b.y)) b.x = nx; else { b.vx *= 0.4; blocked = true; }
    if (!hits(b.x, nz, b.y)) b.z = nz; else { b.vz *= 0.4; blocked = true; }
  }
  return blocked;
}
function botGravity(b, dt) {
  const sup = supportAt(b.x, b.z);
  if (b.onGround) {
    if (sup > b.y + 0.02) { if (sup - b.y <= STEP + 0.02) b.y = sup; }
    else if (sup < b.y - 0.035) { b.onGround = false; b.vy = 0; }
    else b.y = sup;
  } else {
    b.vy -= GRAV * dt; b.y += b.vy * dt;
    if (b.vy <= 0 && b.y <= sup + 0.001) { b.y = sup; b.vy = 0; b.onGround = true; }
  }
  if (b.y + 1.75 > CEIL) { b.y = Math.max(0, CEIL - 1.75); b.vy = Math.min(0, b.vy); }
}
function botAimYawToward(b, x, z, dt, rate) {
  const dy = Math.atan2(-(x - b.x), -(z - b.z));
  let dd = dy - b.yaw; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
  b.yaw += dd * (1 - Math.exp(-dt * (rate || 10)));
}
function botPlan(b, gx, gz, gh) {
  // bots open the living-room door themselves when their route has to pass through the doorway
  if (typeof DOOR !== 'undefined' && DOOR && !DOOR.open) {
    const across = (b.z < 2.2) !== ((gz || 0) < 2.2) && gx < 10.0;
    if (across && Math.hypot(b.x - DOOR.cx, b.z - DOOR.cz) < 1.5) {
      DOOR.open = true;
      if (typeof sfx === 'function') sfx('door', 0.5);
      NAV.dirty = true;   // force a nav rebuild now that the doorway is passable
      botPlan(b, gx, gz, gh || 0);   // re-plan immediately with the door open
    }
  }
  // same for the spare game-room door on the hallway south wall
  if (typeof SPARE_DOOR !== 'undefined' && SPARE_DOOR && !SPARE_DOOR.open) {
    const inSpare = b.z > SPARE.z1;
    if (inSpare !== ((gz || 0) > SPARE.z1) && Math.hypot(b.x - SPARE_DOOR.cx, b.z - SPARE_DOOR.cz) < 1.7) {
      SPARE_DOOR.open = true;
      if (typeof sfx === 'function') sfx('door', 0.5);
      NAV.dirty = true;
      botPlan(b, gx, gz, gh || 0);
    }
  }
  b.path = navFindPath(b.x, b.z, b.y, gx, gz, gh || 0);
  b.pathI = 0; b.goalX = gx; b.goalZ = gz; b.goalH = gh || 0; b.pathT = 0.55 + Math.random() * 0.25;
  return b.path;
}
function botFollow(b, dt, speed) {
  if (!b.path || b.pathI >= b.path.length) return false;
  let wp = b.path[b.pathI];
  let dx = wp.x - b.x, dz = wp.z - b.z, L = Math.hypot(dx, dz);
  if (L < 0.17 && Math.abs(b.y - wp.h) < 0.5) {
    b.pathI++;
    if (b.pathI >= b.path.length) return false;
    wp = b.path[b.pathI]; dx = wp.x - b.x; dz = wp.z - b.z; L = Math.hypot(dx, dz);
  }
  if (L < 0.05) { b.pathI++; return b.pathI < b.path.length; }
  dx /= L; dz /= L;
  // hop onto the next surface when it is higher than a step
  const needJump = wp.h > b.y + STEP + 0.02;
  if (needJump && b.onGround && b.jumpCd <= 0) { b.vy = JUMP_V; b.onGround = false; b.jumpCd = 0.6; }
  if (b.jitT > 0) {
    b.jitT -= dt;
    const jx = dx * 0.55 + b.jitX * 0.45, jz = dz * 0.55 + b.jitZ * 0.45, jn = Math.hypot(jx, jz) || 1;
    dx = jx / jn; dz = jz / jn;
  }
  const sp = speed * (!b.onGround ? 0.96 : 1);
  botStepPhys(b, dx * sp, dz * sp, dt);
  botAimYawToward(b, wp.x, wp.z, dt, b.onGround ? 9 : 12);
  return true;
}
function botNavigate(b, gx, gz, gh, speed, dt) {
  b.pathT -= dt; gh = gh || 0;
  const goalMove = Math.hypot(gx - b.aimX, gz - b.aimZ) + Math.abs(gh - (b.aimH || 0));
  b.aimX = gx; b.aimZ = gz; b.aimH = gh;
  const spent = !b.path || b.pathI >= b.path.length;
  if (spent ? (b.pathT <= 0) : (b.pathT <= 0 || goalMove > 0.5)) {
    botPlan(b, gx, gz, gh);
    // no route (shut door / different room): stage at the living-room doorway instead of walking into walls
    if (!b.path && typeof DOOR !== 'undefined' && DOOR && gx < 10.0) {
      const az = b.z < 2.2 ? 1.45 : 2.8;
      botPlan(b, DOOR.cx, az, 0);
    }
  }
  if (b.path && b.pathI < b.path.length) { botFollow(b, dt, speed); return true; }
  // no path left: only walk straight at the goal when the line is clear at our own height
  const dx = gx - b.x, dz = gz - b.z, L = Math.hypot(dx, dz);
  if (L > 0.26 && navLineClear(b.x, b.z, b.y, gx, gz, gh)) {
    botStepPhys(b, dx / L * speed, dz / L * speed, dt);
    botAimYawToward(b, gx, gz, dt, 9);
    return true;
  }
  botStepPhys(b, 0, 0, dt);
  if (b.pathT > 0.12) b.pathT = 0.12;
  return false;
}
/* true when (x, z) is inside the portal bathroom (the separate east room reached through the door) */
function botInBathPos(x, z) {
  return (typeof BATH !== 'undefined') && x > BATH.x1 && x < BATH.x2 && z > BATH.z1 && z < BATH.z2;
}
function botTick(dt, now) {
  if (!botHostActive()) { if (BOT.list.length) botPushStates(dt); return; }
  const R = FIGHT.round, live = R.st === 'live';
  const D = botDiff();
  if (R.st === 'countdown' && BOT.roundSeq !== R.seq) {
    BOT.roundSeq = R.seq;
    // bots spawn in the SAME room the round spawned the players in (same slot order as humans)
    const set = SPAWN_ROOMS[R.room] || SPAWN_ROOMS.bedroom;
    BOT.list.forEach((b, i) => {
      const oi = R.order ? R.order.indexOf(b.id) : -1;
      const sp = set[(oi >= 0 ? oi : (i + 1)) % set.length];
      b.x = sp[0]; b.z = sp[1]; b.yaw = sp[2] || 0; b.y = 0; b.vy = 0; b.onGround = true; b.vx = 0; b.vz = 0;
      b.hp = maxHpVal(); b.dead = false; b.down = false; b.downT = 0; b.wpn = ''; b.atk = null; b.v = 0; b.hc = 0;
      b.cd = (0.62 + i * 0.22) * D.cd + D.pause; b.stunT = 0; b.stuckT = 0; b.jitT = 0; b.bl = 0; b.path = null; b.pathI = 0; b.pathT = 0; b.jumpCd = 0; b.counterT = 0; b.wasTgtAtk = false; b.goofT = 0; b.emoteT = 2.4 + i * 0.8; b.comboLeft = 0; b.comboN = 0; b.blockT = 0;
      // shuffled appearance + persona every round
      b.look = botRandomLook(b.look); b.color = b.look.shirt;
      b.persona = botPickPersona(); b.ps = BOT_PERSONAS[b.persona]; b.name = (b.baseName || 'BOT') + ' · ' + b.ps.name;
    });
  }
  for (const b of BOT.list) {
    b.cd = Math.max(0, b.cd - dt); b.jumpCd = Math.max(0, b.jumpCd - dt);
    if ((b.down && !b.dead) || !live || b.dead) {
      if (b.down && !b.dead) { b.downT += dt; if (b.downT > 7) { b.down = false; b.dead = true; } }
      b.v = 0; b.atk = null; b.bl = 0; b.path = null; b.vx = 0; b.vz = 0;
      botGravity(b, dt);
      b.v = Math.hypot(b.vx, b.vz);
      continue;
    }
    // heavy head-hit stun: frozen in place, cannot attack or move
    if (b.stunT > 0) {
      b.stunT = Math.max(0, b.stunT - dt);
      b.v = 0; b.atk = null; b.path = null; b.vx = 0; b.vz = 0; b.bl = 0; b.comboN = 0; b.comboLeft = 0;
      botGravity(b, dt);
      continue;
    }
    // the portal bathroom has no walking connection to the house: bots only fight targets that share
    // their side (inside the bathroom vs. the rest of the house) so they never path into its walls
    let bBath = botInBathPos(b.x, b.z);
    // between rounds / free roam: never leave a bot trapped in the bathroom once the player is outside
    if (!live && bBath && !botInBathPos(player.x, player.z)) {
      const idx = BOT.list.indexOf(b);
      const sp = SPAWN_ROOMS.bedroom[(idx + 1) % SPAWN_ROOMS.bedroom.length];
      b.x = sp[0]; b.z = sp[1]; b.y = 0; b.vy = 0; b.onGround = true; b.vx = 0; b.vz = 0; b.path = null; b.pathT = 0; b.stuckT = 0;
      bBath = false;
    }
    const sameArea = (x, z) => (typeof BATH === 'undefined') || (botInBathPos(x, z) === bBath);
    // pick the nearest living human target (3D distance so a player on furniture still gets chased)
    let tgt = null, best = 1e9;
    const addCand = (id, x, y, z, dead) => { if (dead) return; const d = Math.hypot(x - b.x, z - b.z) + Math.abs((y || 0) - b.y) * 1.2; if (d < best) { best = d; tgt = { id, x, y: y || 0, z }; } };
    if (sameArea(player.x, player.z)) addCand(MP.myId, player.x, player.y, player.z, FIGHT.dead);
    MP.remotes.forEach((r, id) => {
      if (r.isBot || !r.tgt || r.tgt.dead || r.tgt.dn) return;
      if (totalT - r.seen > 5) return;
      if (!sameArea(r.cur.x, r.cur.z)) return;
      addCand(id, r.cur.x, r.cur.y, r.cur.z, false);
    });
    const px0 = b.x, pz0 = b.z;
    // weapon run: grab a melee weapon after the 8 s mark
    let weaponRun = null;
    if (!b.wpn && R.t >= 8 && FIGHT.weapons.size) {
      let wb = null, wd = 1e9;
      FIGHT.weapons.forEach((w, k) => { if (k === 'gun' || !sameArea(w.x, w.z)) return; const d = Math.hypot(w.x - b.x, w.z - b.z); if (d < wd) { wd = d; wb = { k, x: w.x, z: w.z }; } });
      if (wb) weaponRun = wb;
    }
    let moving = false, moveSpeed = 0;
    if (weaponRun) {
      if (Math.hypot(weaponRun.x - b.x, weaponRun.z - b.z) < 0.55 && b.y < 0.4) {
        b.wpn = weaponRun.k; removeWeaponModel(weaponRun.k);
        mpRelay({ t: 'take', k: weaponRun.k, by: b.id }, null);
        b.path = null;
      } else {
        moveSpeed = 2.05 * D.spd; moving = true;
        botNavigate(b, weaponRun.x, weaponRun.z, 0, moveSpeed, dt);
      }
    } else if (tgt) {
      const P = b.ps || BOT_PERSONAS.dodger;
      const range = (b.wpn ? attackSpec(b.wpn, 'light').range : PUNCH.range) + 0.06;
      const dx = tgt.x - b.x, dz = tgt.z - b.z, dist = Math.hypot(dx, dz), dy = Math.abs(tgt.y - b.y);
      const ux = dx / (dist || 1), uz = dz / (dist || 1);
      b.strafeT -= dt;
      if (b.strafeT <= 0) { b.strafeT = P.strafeMin + Math.random() * P.strafeVar; if (Math.random() < P.flip) b.strafe = -b.strafe; }
      // personality reaction layer: wants distance, optional back-off / guard (dodger/striker block + counter/punish)
      let wantDist = P.hold ? range * P.hold : range + 0.02, backoff = 0, holdFire = false;
      const rrTgt = tgt.id === MP.myId ? null : MP.remotes.get(tgt.id);
      const tgtAtk = tgt.id === MP.myId ? !!(FIGHT.atk && FIGHT.atk.on) : !!(rrTgt && rrTgt.atk);
      if (P.counter || P.punish) {
        if (tgtAtk && dist < 2.9) {
          b.wasTgtAtk = true; holdFire = true;
          if (P.counter && dist < 2.4) { b.bl = 1; backoff = 0.72; wantDist = Math.max(wantDist, 1.95); }
          else { backoff = 0.32; wantDist = Math.max(wantDist, range * 0.92); }
        } else {
          if (b.wasTgtAtk && !tgtAtk) { b.wasTgtAtk = false; b.counterT = Math.max(b.counterT || 0, (P.counter ? 1.05 : 0.62) * D.aggr); }
          if (!tgtAtk) b.bl = 0;
        }
        if (b.counterT > 0) b.counterT = Math.max(0, b.counterT - dt);
        if (b.counterT > 0) { wantDist = range * 0.92; holdFire = false; }   // dash in to punish the whiff / recovery
      } else {
        // shorter guard bursts even for non-counter personas so they don't just eat swings
        if (tgtAtk && dist < range + 0.75 && (P.guard || 0) > 0 && Math.random() < 0.55) b.blockT = 0.30;
        if (b.blockT > 0) { b.blockT = Math.max(0, b.blockT - dt); b.bl = 1; holdFire = true; backoff = 0.30; }
        else b.bl = 0;
      }
      let handled = false;
      // goofy: still wanders/kicks props but scrappier when the target is in reach
      if (P.goofy) {
        b.goofT -= dt; b.emoteT -= dt;
        if (b.emoteT <= 0) { b.emoteT = 5.0 + Math.random() * 5.0; botEmote(b); }
        if (b.goofT <= 0) {
          b.goofT = 1.4 + Math.random() * 2.2;
          let gx = 0, gz = 0;
          const pl = (typeof window !== 'undefined' && window.__props && window.__props.list) ? window.__props.list : null;
          let picked = false;
          if (pl && pl.length && Math.random() < 0.7) {
            let bd = 1e9;
            for (let i = 0; i < pl.length; i++) {
              const pp = pl[i]; if (pp.held || pp.heldBy || !sameArea(pp.x, pp.z)) continue;
              const dd = Math.hypot(pp.x - tgt.x, pp.z - tgt.z) + Math.hypot(pp.x - b.x, pp.z - b.z) * 0.5;
              if (dd < bd && Math.abs(pp.y || 0) < 0.5) { bd = dd; gx = pp.x; gz = pp.z; picked = true; }
            }
          }
          if (!picked) {
            const spots = (typeof ROOM_WSPOTS !== 'undefined' && ROOM_WSPOTS[R.room]) || SPAWNS;
            const sp = spots[Math.floor(Math.random() * spots.length)];
            gx = sp[0] + (Math.random() - 0.5) * 0.7; gz = sp[1] + (Math.random() - 0.5) * 0.7;
            if (!sameArea(gx, gz)) { gx = tgt.x; gz = tgt.z; }
          }
          b.goofX = gx; b.goofZ = gz; b.path = null; b.pathT = 0;
        }
        const goofDist = Math.hypot(b.goofX - b.x, b.goofZ - b.z);
        if (goofDist > 0.45 && dist > 1.05) {
          moveSpeed = 1.65 * (P.speed || 1) * D.spd; moving = true;
          botNavigate(b, b.goofX, b.goofZ, supportAt(b.goofX, b.goofZ), moveSpeed, dt);
          if (b.onGround && b.jumpCd <= 0 && Math.random() < dt * 0.75) { b.vy = JUMP_V; b.onGround = false; b.jumpCd = 0.9; }
          if (!b.atk && b.cd <= 0 && dist <= range + 0.12 && dy < 0.85 && Math.random() < 0.72) {
            const spec = attackSpec(b.wpn, Math.random() < 0.45 ? 'kick' : (Math.random() < 0.2 ? 'heavy' : 'light'));
            b.atk = { t: 0, dur: spec.dur, hitT: spec.hitT, def: spec, done: false, targetId: tgt.id };
            b.ak = spec.action || 'kick'; b.ac++; b.cd = spec.cd * P.cdMul * D.cd * 0.72 + 0.04 + D.pause;
          }
          handled = true;
        }
      }
      if (!handled) {
        if (dist > wantDist + (P.hold ? 0.16 : 0.04) || dy > 0.8) {
          moveSpeed = (dist > 2.2 ? 2.25 : 1.90) * (P.speed || 1) * D.spd; moving = true;
          botNavigate(b, tgt.x, tgt.z, tgt.y, moveSpeed, dt);   // approaches / hops up when the target is on furniture
          if (P.rushJump && b.onGround && b.jumpCd <= 0 && dist > 1.25 && dist < 2.6 && Math.random() < dt * 1.4) { b.vy = JUMP_V; b.onGround = false; b.jumpCd = 0.7; }
        } else if ((backoff > 0 || dist < wantDist * 0.52) && !(b.counterT > 0)) {
          // too close, or guarding while the opponent swings: give ground facing the target (never far / passive)
          b.path = null; moving = true;
          botAimYawToward(b, tgt.x, tgt.z, dt, 12);
          const bo = backoff > 0 ? backoff : (P.hold ? 0.95 : 0.70);
          botStepPhys(b, -ux * bo, -uz * bo, dt);
        } else {
          b.path = null;
          botAimYawToward(b, tgt.x, tgt.z, dt, 12);
          if (dy > 0.3 && b.onGround && b.jumpCd <= 0) { b.vy = JUMP_V; b.onGround = false; b.jumpCd = 0.5; }
          if (dist > range * 0.8) {
            botStepPhys(b, ux * 1.7, uz * 1.7, dt);
          } else if (dist < range * 0.42) {
            botStepPhys(b, -ux * 0.9, -uz * 0.9, dt);
          } else {
            const sx = -uz * b.strafe, sz = ux * b.strafe;
            if (hits(b.x + sx * 0.4, b.z + sz * 0.4, b.y)) {
              const ahead = supportAt(b.x + sx * 0.5, b.z + sz * 0.5);
              b.strafe = -b.strafe;
              if (ahead > b.y + STEP && ahead - b.y <= NAV_MAX_UP && b.onGround && b.jumpCd <= 0) { b.vy = JUMP_V; b.onGround = false; b.jumpCd = 0.6; }
            } else botStepPhys(b, sx, sz, dt);
          }
          // start an attack / combo string when close enough and ready
          if (!b.atk && b.cd <= 0 && dist <= range + 0.14 && dy < 0.85 && !holdFire) {
            let action;
            if (b.comboLeft > 0) {
              b.comboLeft--;
              action = Math.random() < 0.58 ? 'light' : (Math.random() < 0.5 ? 'kick' : 'heavy');
            } else {
              const roll = Math.random();
              action = roll < P.heavy ? 'heavy' : roll < P.heavy + P.kick ? 'kick' : 'light';
            }
            const spec = attackSpec(b.wpn, action);
            b.atk = { t: 0, dur: spec.dur, hitT: spec.hitT, def: spec, done: false, targetId: tgt.id };
            b.ak = action; b.ac++;
            if (b.comboLeft <= 0 && Math.random() < (P.combo || 0.25) * (b.counterT > 0 ? 1.25 : 1) * D.aggr) b.comboLeft = 1 + (Math.random() < 0.32 ? 1 : 0);
            b.cd = spec.cd * P.cdMul * D.cd * (b.counterT > 0 ? 0.42 : 0.72) + 0.03 + D.pause * 0.5;
            if (b.counterT > 0) b.counterT = 0;
          }
        }
      }
    } else {
      b.path = null; b.bl = 0;
      botStepPhys(b, 0, 0, dt);
    }
    // stuck recovery while travelling: hop + sidestep + force a fresh path
    if (moving) {
      const moved = Math.hypot(b.x - px0, b.z - pz0);
      if (moved < moveSpeed * dt * 0.3) b.stuckT += dt; else b.stuckT = Math.max(0, b.stuckT - dt * 2);
      if (b.stuckT > 0.35) {
        b.stuckT = 0; b.path = null; b.pathT = 0;
        const a = Math.random() * Math.PI * 2, jx = Math.cos(a), jz = Math.sin(a);
        b.jitT = 0.35; b.jitX = jx; b.jitZ = jz; b.strafe = -b.strafe;
        // only hop when the blocker ahead is a low ledge a bot can actually stand on (not a wall)
        const ahead = supportAt(b.x + jx * 0.45, b.z + jz * 0.45);
        if (ahead > b.y + STEP && ahead - b.y <= NAV_MAX_UP && b.onGround && b.jumpCd <= 0) { b.vy = JUMP_V; b.onGround = false; b.jumpCd = 0.7; }
      }
    } else b.stuckT = 0;
    botGravity(b, dt);
    // attack timeline
    if (b.atk) {
      b.atk.t += dt;
      if (!b.atk.done && b.atk.t >= b.atk.hitT) {
        b.atk.done = true;
        let ok = false;
        if (b.atk.targetId === MP.myId) ok = !FIGHT.dead && Math.hypot(player.x - b.x, player.z - b.z) <= b.atk.def.range + 0.45 && Math.abs(player.y - b.y) <= 0.9;
        else {
          const r = MP.remotes.get(b.atk.targetId);
          ok = !!(r && r.tgt && !r.tgt.dead && Math.hypot(r.cur.x - b.x, r.cur.z - b.z) <= b.atk.def.range + 0.45 && Math.abs((r.cur.y || 0) - b.y) <= 0.9);
        }
        if (ok) botSendHit(b, b.atk.targetId, b.atk.def);
      }
      if (b.atk.t >= b.atk.dur) b.atk = null;
    }
    b.v = Math.hypot(b.vx, b.vz);
    if (!tgt && !weaponRun) b.v = 0;
  }
  botPushStates(dt);
}
function botPushStates(dt) {
  BOT.pushT -= dt;
  const relay = mpNetActive() && MP.isHost && MP.conns.size > 0;
  const doRelay = relay && BOT.pushT <= 0;
  if (doRelay) BOT.pushT = 0.05;
  for (const b of BOT.list) botPushState(b, doRelay);
}

/* ============================== 7. UI: LEVEL WIDGET, BUFFS, LEVELS MODAL, BOTS BUTTON ============================== */
const uiWrap = document.createElement('div');
uiWrap.innerHTML = `
  <style id="fx-impact-style">
    #imp-speed{position:absolute;inset:-14%;display:none;pointer-events:none;background:repeating-conic-gradient(from 0deg at 50% 50%,rgba(255,255,255,0) 0deg,rgba(255,255,255,0) 1.5deg,rgba(255,255,255,.62) 2.0deg,rgba(255,255,255,0) 2.5deg,rgba(255,255,255,0) 3.9deg);-webkit-mask-image:radial-gradient(circle at 50% 50%,transparent 23%,#000 60%);mask-image:radial-gradient(circle at 50% 50%,transparent 23%,#000 60%);mix-blend-mode:screen;opacity:0}
    #impact.on #imp-speed{display:block}
  </style>
  <div id="prog"><div class="pg-top"><span id="pg-lv">LV 1</span><span id="pg-title">ROOKIE</span></div><div class="pg-bar"><i id="pg-fill"></i></div><div class="pg-xp" id="pg-xp">0 / 80 XP</div><div class="pg-next" id="pg-next"></div></div>
  <div id="buffrow"></div>
  <div id="impact"><i id="imp-speed"></i></div>
  <div id="healshine"></div>`;
document.body.appendChild(uiWrap);
const lvlWrap = document.createElement('div');
lvlWrap.id = 'levels-modal'; lvlWrap.className = 'modal-root hidden';
lvlWrap.innerHTML = `
  <div class="modal-card lvl-card">
    <div class="modal-head">
      <div><div class="modal-kicker">PROGRESSION</div><div class="modal-title">Levels & rewards</div></div>
      <button class="modal-x" id="lvl-close" aria-label="Close levels">✕</button>
    </div>
    <div class="lvl-sub" id="lvl-sub"></div>
    <div class="lvl-list" id="lvl-list"></div>
    <div class="modal-foot"><button class="primary-btn" id="lvl-done">CLOSE</button></div>
  </div>`;
document.body.appendChild(lvlWrap);
let levelsOpen = false, buffSig = '', crownMesh = null;
let pgEls = null, pgSig = '', buffRowEl = null, selfCardEl = null, healShineEl = null;
function updateProgUI(force) {
  const info = xpInfo(PROG.xp);
  const lv = info.level;
  if (!pgEls) {
    const pg = document.getElementById('prog'); if (!pg) return;
    pgEls = { pg: pg, lv: document.getElementById('pg-lv'), t: document.getElementById('pg-title'), f: document.getElementById('pg-fill'), x: document.getElementById('pg-xp'), n: document.getElementById('pg-next') };
  }
  const sig = lv + '|' + Math.round(PROG.xp) + '|' + info.pct.toFixed(1);
  if (!force && sig === pgSig) return;          // nothing changed since the last 0.25 s poll: no DOM writes
  pgSig = sig;
  const elLv = pgEls.lv, elT = pgEls.t, elF = pgEls.f, elX = pgEls.x, elN = pgEls.n;
  if (elLv) elLv.textContent = 'LV ' + lv;
  if (elT) elT.textContent = levelTitle(lv);
  if (elF) elF.style.width = info.pct.toFixed(1) + '%';
  if (elX) elX.textContent = lv >= MAX_LEVEL ? 'MAX LEVEL · ' + Math.round(PROG.xp) + ' XP' : Math.round(info.rem) + ' / ' + info.need + ' XP';
  const nr = REWARD_BY_LV[lv + 1];
  if (elN) elN.textContent = lv >= MAX_LEVEL ? 'All rewards unlocked' : 'Next LV ' + (lv + 1) + ': ' + (nr ? nr.name : '');
  pgEls.pg.className = lv >= 20 ? 'frm-legend' : lv >= 18 ? 'frm-gold' : lv >= 12 ? 'frm-silver' : lv >= 5 ? 'frm-bronze' : '';
  const sn = document.getElementById('selfname'); if (sn) sn.textContent = 'YOU · ' + levelTitle(lv);
}
function updateBuffHud() {
  const row = buffRowEl || (buffRowEl = document.getElementById('buffrow')); if (!row) return;
  // fast path (every frame while no buff is running): zero allocations, zero DOM work
  if (!(BUF.pet.t > 0) && !(BUF.frenzy.t > 0) && !BLESS.queued) { if (buffSig !== '') { buffSig = ''; row.innerHTML = ''; } return; }
  const items = [];
  if (BUF.pet.t > 0) {
    const k = BUF.pet.kind, str = BUF.pet.str;
    if (BUF.pet.blessing) {
      items.push({ cls: 'pet', txt: "\uD83D\uDC3E JAZZY'S BLESSING", sub: blessingShort(k, str), t: 1, dur: 1 });
    } else {
      const icon = k === 'dmg' ? '\uD83D\uDC3E DMG' : k === 'speed' ? '\uD83D\uDC3E SPEED' : k === 'cd' ? '\uD83D\uDC3E COOLDOWN' : '\uD83D\uDC3E REGEN';
      const val = k === 'dmg' ? '+' + Math.round(30 * str) + '%' : k === 'speed' ? '+' + Math.round(35 * str) + '%' : k === 'cd' ? '-' + Math.round(35 * str) + '%' : '+' + (5 * str).toFixed(1) + ' HP/s';
      items.push({ cls: 'pet', txt: icon + ' ' + val, t: BUF.pet.t, dur: BUF.pet.dur });
    }
  }
  if (BLESS.queued && !BLESS.active) items.push({ cls: 'pet', txt: "\uD83D\uDC3E JAZZY'S BLESSING", sub: 'NEXT BOSS', t: 1, dur: 1 });
  if (BUF.frenzy.t > 0) items.push({ cls: 'frenzy', txt: 'FRENZY +20% DMG', t: BUF.frenzy.t, dur: 7 });
  const sig = items.map(i => i.cls + i.txt + (i.sub || '') + Math.ceil(i.t)).join('|');
  if (sig === buffSig) return; buffSig = sig;
  row.innerHTML = items.map(i => '<div class="buff ' + i.cls + '"><span>' + i.txt + '</span><b>' + (i.sub || (i.t.toFixed(1) + 's')) + '</b><i style="width:' + Math.max(0, Math.min(100, i.t / i.dur * 100)).toFixed(0) + '%"></i></div>').join('');
}
function updateLevelsModal() {
  const sub = document.getElementById('lvl-sub'), list = document.getElementById('lvl-list'); if (!sub || !list) return;
  const info = xpInfo(PROG.xp);
  sub.innerHTML = '<b>' + escHtml(progNameLabel()) + '</b> · Level ' + info.level + ' / ' + MAX_LEVEL + ' · ' + Math.round(PROG.xp) + ' XP total' + (info.level < MAX_LEVEL ? ' · next level in ' + Math.max(0, info.need - info.rem) + ' XP' : '');
  list.innerHTML = REWARDS.map(r => {
    const on = PROG.level >= r.lv;
    return '<div class="lvl-row' + (on ? ' on' : '') + '"><span class="lvl-n">' + r.lv + '</span><span class="lvl-k ' + r.kind + '">' + (r.kind === 'cos' ? 'COSMETIC' : 'UPGRADE') + '</span><span class="lvl-t"><b>' + escHtml(r.name) + '</b><em>' + escHtml(r.desc) + '</em></span><span class="lvl-s">' + (on ? '✓' : '🔒') + '</span></div>';
  }).join('');
}
function progNameLabel() { const el = document.getElementById('mp-name'); return ((el && el.value.trim()) || MP.name || 'Player').slice(0, 16); }
function escHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function openLevels() { levelsOpen = true; lvlWrap.classList.remove('hidden'); updateLevelsModal(); document.body.classList.add('modal-open'); }
function closeLevels() { levelsOpen = false; lvlWrap.classList.add('hidden'); document.body.classList.remove('modal-open'); }
document.getElementById('lvl-close').addEventListener('click', closeLevels);
document.getElementById('lvl-done').addEventListener('click', closeLevels);
lvlWrap.addEventListener('pointerdown', e => { if (e.target === lvlWrap) closeLevels(); });

function applyCosmetics() {
  if (DOG.bandana) DOG.bandana.visible = hasReward(3);
  if (!crownMesh) crownMesh = buildCrown();
  if (crownMesh) crownMesh.visible = hasReward(15);
}
function drawMinimapExtras(mctx, X, Z, sc) {
  // dog marker (light paw dot)
  if (DOG.g) {
    const dx = X(DOG.x), dz = Z(DOG.z);
    mctx.fillStyle = '#e0e0e0'; mctx.strokeStyle = 'rgba(0,0,0,.8)'; mctx.lineWidth = 2;
    mctx.beginPath(); mctx.arc(dx, dz, 5, 0, 7); mctx.fill(); mctx.stroke();
  }
}

/* ---------- ROOM panel + start menu buttons: BOTS + LEVELS ---------- */
function toggleBotsForPlay() {
  // Bots are simulated locally. If this browser auto-joined the shared lobby as a client (the mobile
  // default), leave it and switch to solo training instead of silently refusing with a hidden toast.
  if (mpNetActive() && !MP.isHost) {
    try {
      MP.diverge = 'host'; MP.auto.on = false; MP.auto.phase = 'off';
      if (typeof mpAutoCancel === 'function') mpAutoCancel();
      if (typeof mpLeaveInternal === 'function') mpLeaveInternal();
      if (typeof showToast === 'function') showToast('LEFT THE LOBBY · SOLO BOT TRAINING', false);
    } catch (e) { }
  }
  const cur = BOT.list.length;
  const next = (cur + 1) % 3;
  if (next === 0) clearBots(); else addBot(next);
  return next;
}
(function initPanelButtons() {
  const cust = document.getElementById('mp-customize');
  if (!cust) return;
  const row = cust.closest('.mp-row');
  if (row) row.insertAdjacentHTML('afterend', '<div class="mp-row"><button id="mp-bots" class="mp-half">BOTS · OFF</button><button id="mp-levels" class="mp-half">LEVELS</button></div>');
  const bb = document.getElementById('mp-bots'), lb = document.getElementById('mp-levels');
  if (bb) bb.addEventListener('click', e => { e.stopPropagation(); toggleBotsForPlay(); });
  if (lb) lb.addEventListener('click', e => { e.stopPropagation(); openLevels(); });
  const nameEl = document.getElementById('mp-name');
  if (nameEl) nameEl.addEventListener('change', () => loadProg());
  const ub = document.getElementById('um-bots');
  if (ub) ub.addEventListener('click', e => { e.stopPropagation(); toggleBotsForPlay(); });
  updateBotButton();
})();
function updateBotButton() {
  const n = BOT.list.length;
  const txt = 'BOTS · ' + (n ? n : 'OFF');
  const bb = document.getElementById('mp-bots'); if (bb) { bb.textContent = txt; bb.style.borderColor = n ? 'rgba(255,255,255,.85)' : ''; }
  const ub = document.getElementById('um-bots'); if (ub) { ub.innerHTML = '<i>🤖</i> ' + txt; }
}

/* ---------- pooled gameplay particles: kill bursts, pickup glints, heal sparkles (all via window.__polish26) ---------- */
const FXB = {
  lastKillT: -9, prevDead: false,
  prevWpn: (typeof FIGHT !== 'undefined' && FIGHT) ? (FIGHT.wpn || '') : '',
  prevHp: (typeof FIGHT !== 'undefined' && FIGHT) ? (FIGHT.hp || 0) : 0
};
function fxKillBurst(x, y, z) {
  const P = (typeof window !== 'undefined') ? window.__polish26 : null;
  if (!P) return;
  if (totalT - FXB.lastKillT < 0.08) return;
  FXB.lastKillT = totalT;
  if (P.sparks) P.sparks(x, y, z, 0, 0, 22, 3.4, 0xffd27a, true);
  if (P.dust) {
    const fy = (typeof supportAt === 'function' ? supportAt(x, z) : 0) + 0.06;
    P.dust(x, Math.max(0.06, fy), z, 8, 2.2, 0.18, 0.75, 0.62, 0.3, 0xd8c8b4);
  }
  if (typeof screenFxPulse === 'function') screenFxPulse('hit', 0.85);
}
function fxRemoteKillIter(r) {
  if (!r || !r.cur) return;
  const d = !!(r.dead || r.down);
  if (d && !r.__fxDead) { r.__fxDead = true; fxKillBurst(r.cur.x, (r.cur.y || 0) + 1.0, r.cur.z); }
  else if (!d) r.__fxDead = false;
}

/* ---------- haptic feedback (mobile): landed hits, heavy hits / crits, guard breaks / parries ---------- */
const HAPT = { flash: 0, mark: 0, gb: 0, imp: 0 };
function hapticWatch() {
  if (typeof haptic !== 'function') return;
  if (typeof playing === 'undefined' || !playing) return;
  const F = FIGHT;
  if (F.hitFlash > 0.8 && HAPT.flash <= 0.5) haptic('strong');
  else if (F.hitFlash > 0.4 && HAPT.flash <= 0.4) haptic('medium');
  HAPT.flash = F.hitFlash;
  if (F.hitMark > 0.15 && HAPT.mark <= 0.05) haptic('light');
  HAPT.mark = F.hitMark;
  if (typeof MOVE !== 'undefined') {
    if (MOVE.guardBreak > 0 && HAPT.gb <= 0) haptic('double');
    HAPT.gb = MOVE.guardBreak;
  }
  if (IMPACT.t > 0.1 && HAPT.imp <= 0.05) haptic('strong');
  HAPT.imp = IMPACT.t;
}

/* ============================== 8. PER-FRAME TICK ============================== */
frameHooks.push((dt) => {
  const now = performance.now();
  const R = FIGHT.round;
  // effects / impact frames
  updateFx(dt);
  updateImpact(now);
  hapticWatch();
  // buff timers (Jazzy's Blessing lasts the whole boss fight; consumed when that fight ends)
  if (BUF.pet.t > 0) { if (BUF.pet.blessing) { BUF.pet.t = 1; BUF.pet.dur = 1; } else BUF.pet.t = Math.max(0, BUF.pet.t - dt); }
  BLESS_POLL.acc += dt;
  if (BLESS_POLL.acc >= 0.2) {
    BLESS_POLL.acc = 0;
    try { pollBlessing(); } catch (e) { }
    try { applyDogEndingState(); } catch (e) { }
    try { updateLetBeUnleashUi(); } catch (e) { }
  }
  if (BUF.frenzy.t > 0) { BUF.frenzy.t = Math.max(0, BUF.frenzy.t - dt); if (BUF.frenzy.t <= 0) showToast('FRENZY ENDED', false); }
  const P26 = (typeof window !== 'undefined') ? window.__polish26 : null;
  if (healFlash > 0) { healFlash = Math.max(0, healFlash - dt * 2.2); const hs = healShineEl || (healShineEl = document.getElementById('healshine')); if (hs) hs.style.opacity = (healFlash * 0.55).toFixed(3); }
  // pooled particles: kill bursts, weapon pickup glints, health-bottle heal sparkles
  try {
    if (typeof MP !== 'undefined' && MP && MP.remotes && MP.remotes.size) MP.remotes.forEach(fxRemoteKillIter);
    if (typeof BOT !== 'undefined' && BOT.list) {
      for (let i = 0; i < BOT.list.length; i++) {
        const b = BOT.list[i];
        if (b.dead && !b.__fxDead) { b.__fxDead = true; fxKillBurst(b.x, (b.y || 0) + 1.0, b.z); }
        else if (!b.dead) b.__fxDead = false;
      }
    }
    const deadNow = !!(FIGHT && FIGHT.dead);
    if (deadNow && !FXB.prevDead) fxKillBurst(player.x, player.y + 1.0, player.z);
    FXB.prevDead = deadNow;
    const wpnNow = (FIGHT && FIGHT.wpn) || '';
    if (wpnNow && wpnNow !== FXB.prevWpn) {
      let wc = 0xffe0a0;
      try { if (typeof WEAPONS !== 'undefined' && WEAPONS[wpnNow] && WEAPONS[wpnNow].color) wc = WEAPONS[wpnNow].color; } catch (e) { }
      if (P26) {
        if (P26.sparkle) P26.sparkle(player.x, player.y + 1.05, player.z, 14, 0.42, 1.1, wc);
        if (P26.sparks) P26.sparks(player.x, player.y + 1.1, player.z, -Math.sin(player.yaw), -Math.cos(player.yaw), 5, 1.8, wc, false);
      }
      if (typeof screenFxPulse === 'function') screenFxPulse('pickup', 0.85);
    }
    FXB.prevWpn = wpnNow;
    const hpNow = (FIGHT && FIGHT.hp) || 0;
    const mhpNow = (typeof maxHpVal === 'function') ? (maxHpVal() || 300) : 300;
    if (playing && !FIGHT.dead && hpNow > FXB.prevHp + mhpNow * 0.12) {
      healFlash = 1;
      if (P26 && P26.sparkle) P26.sparkle(player.x, player.y + 0.95, player.z, 20, 0.5, 1.3, 0x9dffb0);
      if (typeof screenFxPulse === 'function') screenFxPulse('pickup', 0.65);
    }
    FXB.prevHp = hpNow;
  } catch (e) { }
  // pet regen buff + stamina rule: at >= 75% stamina, heal 5% max HP every 3 s
  if (playing && !FIGHT.dead && FIGHT.hp > 0 && R.st !== 'countdown' && R.st !== 'ended') {
    if (petActive('regen') && FIGHT.hp < maxHpVal()) FIGHT.hp = Math.min(maxHpVal(), FIGHT.hp + 5 * BUF.pet.str * dt);
    const th = hasReward(8) ? 0.65 : 0.75;
    const canHeal = R.st === 'live' || R.st === 'free' || (!mpNetActive() && !botHostActive());
    if (canHeal && FIGHT.en >= ENERGY.max * th && FIGHT.hp < maxHpVal()) {
      regenT += dt;
      if (regenT >= 3) {
        regenT -= 3;
        FIGHT.hp = Math.min(maxHpVal(), FIGHT.hp + maxHpVal() * 0.05);
        healFlash = 1;
        if (P26 && P26.sparkle) P26.sparkle(player.x, player.y + 0.9, player.z, 10, 0.45, 1.0, 0x9dffb0);
        if (mpNetActive()) mpSendState();
      }
    } else if (FIGHT.en < ENERGY.max * th) regenT = 0;
    const sc = selfCardEl || (selfCardEl = document.getElementById('selfcard')); if (sc) sc.classList.toggle('regening', FIGHT.en >= ENERGY.max * th && FIGHT.hp < maxHpVal());
  } else { regenT = 0; }
  // round transitions: reset per-round trackers, award XP at the end of every fight
  if (R.st === 'countdown' && XP.lastSeq !== R.seq) { XP.lastSeq = R.seq; DMG_DEALT = 0; regenT = 0; }
  if (R.st === 'ended' && XP.awardSeq !== R.seq) {
    XP.awardSeq = R.seq;
    const win = !!(R.winner && R.winner.i === MP.myId);
    // bot fights give 80 % less XP than fights with real players
    let humanOpp = false;
    try { MP.remotes.forEach((r, id) => { if (id && id !== MP.myId && !r.isBot && !String(id).startsWith('bot')) humanOpp = true; }); } catch (e) { }
    const botFight = !humanOpp && BOT.list.length > 0;
    const xpMul = botFight ? 0.2 : 1;
    const base = Math.round((win ? 260 : 110) * xpMul);
    const bonus = Math.round(Math.min(180, Math.round(DMG_DEALT * 0.45)) * xpMul);
    const normalGain = base + bonus;
    // every match victory (bot / online / local) guarantees at least 1.2 levels of XP from the current level
    const gain = win ? Math.max(normalGain, xpForLevelGain(1.2)) : normalGain;
    setTimeout(() => { try { addXP(gain, win); } catch (e) { } }, 500);
  }
  if (R.st === 'idle') { if (XP.lastSeq !== R.seq) XP.lastSeq = R.seq; if (XP.awardSeq !== R.seq) XP.awardSeq = R.seq; }
  // dog + bots + HUD
  dogTick(dt);
  // clients cannot run bots: if we joined another host's room, drop local bots
  if (BOT.list.length && mpNetActive() && !MP.isHost) clearBots();
  botTick(dt, now);
  updateBuffHud();
  PROG.uiT -= dt;
  if (PROG.uiT <= 0) { PROG.uiT = 0.25; updateProgUI(); }
});

/* ---------- LET THINGS BE: F key + mobile UNLEASH button (near/looking at Jazzy in the living room) ---------- */
let unleashBtn = null, unleashShown = false;
function ensureUnleashBtn() {
  if (unleashBtn) return unleashBtn;
  try {
    const b = document.createElement('button'); b.id = 'letbe-unleash-btn'; b.type = 'button'; b.textContent = 'UNLEASH POWERS';
    b.style.cssText = 'position:fixed;left:50%;bottom:calc(178px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:88;display:none;padding:11px 20px;border-radius:999px;border:1.5px solid #fff;background:rgba(6,10,22,.82);color:#fff;font:900 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.18em;box-shadow:0 0 22px rgba(255,255,255,.35),0 8px 20px rgba(0,0,0,.6);pointer-events:auto;touch-action:manipulation';
    const go = (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } try { if (typeof window.__letBe === 'object' && window.__letBe && typeof window.__letBe.enterSpace === 'function') window.__letBe.enterSpace(); } catch (er) { } };
    b.addEventListener('pointerdown', go);
    b.addEventListener('click', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } });
    document.body.appendChild(b); unleashBtn = b; return b;
  } catch (e) { unleashBtn = null; return null; }
}
function updateLetBeUnleashUi() {
  try {
    const show = !!(isLetBeMode() && !isAVMode() && !letBeSpaceActiveNow() && typeof IS_MOBILE !== 'undefined' && IS_MOBILE && playing && !seated && !FIGHT.dead && dogNearPlayer());
    if (!show) { if (unleashBtn && unleashShown) { unleashBtn.style.display = 'none'; unleashShown = false; } return; }
    const b = ensureUnleashBtn(); if (!b) return;
    if (!unleashShown) { b.style.display = 'block'; unleashShown = true; }
  } catch (e) { }
}
try {
  addEventListener('keydown', (e) => {
    try {
      if (e.code !== 'KeyF' || e.repeat) return;
      if (typeof window.__uiTyping === 'function' && window.__uiTyping(e)) return;
      if (!isLetBeMode() || isAVMode() || letBeSpaceActiveNow()) return;
      if (document.body.classList.contains('modal-open') || document.body.classList.contains('ending-cine') || (window.__adminOpen && window.__adminOpen())) return;
      if (seated || !playing || FIGHT.dead || !dogNearPlayer()) return;
      if (typeof window.__letBe === 'object' && window.__letBe && typeof window.__letBe.enterSpace === 'function') {
        window.__letBe.enterSpace(); try { e.preventDefault(); } catch (er) { }
      }
    } catch (er) { }
  });
} catch (e) { }

/* ============================== 9. INIT + DEBUG ============================== */
loadProg();
updateProgUI(true);
updateBuffHud();
updateBotButton();
addEventListener('keydown', e => { if (levelsOpen && e.key === 'Escape') closeLevels(); });

window.__dog = {
  DOG, BUF, pet: petDog, interact: interactDog, prompt: dogPrompt, canPet: canPetDog, wp: DOG_WP,
  applyEndingState: applyDogEndingState, blessing: () => ({ queued: BLESS.queued, active: BLESS.active, kind: BLESS.kind, str: BLESS.str, boss: BLESS_POLL.id, lastSaid: DOG_SAY.last }),
  unleash: () => { try { if (typeof window.__letBe === 'object' && window.__letBe && typeof window.__letBe.enterSpace === 'function') return window.__letBe.enterSpace(); } catch (e) { } return false; },
  state: () => ({ x: +DOG.x.toFixed(2), z: +DOG.z.toFixed(2), yaw: +DOG.yaw.toFixed(2), scale: +(DOG.g && DOG.g.scale ? DOG.g.scale.x : 1).toFixed(2), mode: isAVMode() ? 'antivirus' : (isLetBeMode() ? 'letbe' : ''), inLiving: dogInLivingArea(DOG.x, DOG.z), sit: +DOG.sitK.toFixed(2), v: +DOG.v.toFixed(2), gait: +DOG.gait.toFixed(2), gaitAmp: +DOG.gaitAmp.toFixed(2), happy: +DOG.happyT.toFixed(2), petSeq: DOG.petSeq, petIdleT: +DOG.petIdleT.toFixed(1), glb: !!DOG.glb, glbLoading: !!DOG.pending, seg: !!(DOG.rig && DOG.rig.segOK), parts: DOG.rig && DOG.rig.parts ? Object.keys(DOG.rig.parts).filter(k => DOG.rig.parts[k]).length : 0, blessing: { queued: BLESS.queued, active: BLESS.active, kind: BLESS.kind, str: BLESS.str, boss: BLESS_POLL.id }, lastSaid: DOG_SAY.last, buff: { kind: BUF.pet.kind, t: +BUF.pet.t.toFixed(2), str: BUF.pet.str, blessing: !!BUF.pet.blessing } })
};
window.__lvl = {
  PROG, REWARDS, MAX_LEVEL, xpInfo, xpNeed, xpForLevelGain, addXP, hasReward, modifyAttackSpec, playerLevel,
  setXP: (x) => { PROG.xp = Math.max(0, +x || 0); PROG.level = xpInfo(PROG.xp).level; saveProg(); applyCosmetics(); updateProgUI(true); if (levelsOpen) updateLevelsModal(); },
  open: openLevels, close: closeLevels,
  state: () => ({ name: PROG.name, xp: PROG.xp, level: PROG.level, title: levelTitle(PROG.level), info: xpInfo(PROG.xp), buff: { pet: { kind: BUF.pet.kind, t: +BUF.pet.t.toFixed(2), dur: BUF.pet.dur, str: BUF.pet.str }, frenzy: +BUF.frenzy.t.toFixed(2) }, dmgDealt: DMG_DEALT, regenT: +regenT.toFixed(2) })
};
window.__bots = {
  BOT, add: addBot, clear: clearBots, toggle: toggleBotsForPlay, hostActive: botHostActive, ids: botIds, count: botCount, diff: botDiff, NAV, navBuild, navFindPath, navIdx, navNearest, PERSONAS: BOT_PERSONAS, setPersona: (id, k) => { const b = BOT.list.find(x => x.id === id); if (b && BOT_PERSONAS[k]) { b.persona = k; b.ps = BOT_PERSONAS[k]; b.name = b.name.replace(/ · [A-Z]+$/, '') + ' · ' + b.ps.name; botPushState(b, false); return true; } return false; },
  state: () => ({ count: BOT.list.length, hostActive: botHostActive(), round: { ...FIGHT.round }, bots: BOT.list.map(b => ({ id: b.id, persona: b.persona, name: b.name, x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), ground: b.onGround, hp: +b.hp.toFixed(1), dead: b.dead, wpn: b.wpn, v: +b.v.toFixed(2), atk: !!b.atk, stun: +(b.stunT || 0).toFixed(2), path: b.path ? b.path.length : 0, pi: b.pathI })) })
};
window.__fx = { spawnHitFx, impactFrame, maybeImpactFrame, updateImpact, FX, IMPACT, globalTimeScale, state: () => ({ parts: FX.parts.length, splats: FX.splats.length, impactT: +IMPACT.t.toFixed(3), timeScale: globalTimeScale() }) };

/* ================= PREWARM TASK (built during the loader, see build.py) =================
   The level-15 crown mesh and the impact-frame DOM handles are created here instead of on the first level-up / first
   heavy hit, so nothing allocates new geometry mid-fight. */
(function registerFeaturesPrewarm() {
  if (typeof window === 'undefined') return;
  (window.__prewarm = window.__prewarm || []).push({
    run: function () {
      try { if (!crownMesh) crownMesh = buildCrown(); } catch (e) { }
      try { if (!impactEl) impactEl = document.getElementById('impact'); if (!impSpeedEl) impSpeedEl = document.getElementById('imp-speed'); } catch (e) { }
    }
  });
})();
