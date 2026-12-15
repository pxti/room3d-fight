/* ================= COMBAT: WEAPONS, PUNCHING, ANIMATIONS, ROUNDS ================= */
const WEAPONS = {
  bat:      { key: 'bat',      name: 'BASEBALL BAT', dmg: 30, range: 1.05, cd: 0.62, dur: 0.42, hitT: 0.17, color: 0xffc14d },
  crowbar:  { key: 'crowbar',  name: 'CROWBAR',      dmg: 34, range: 0.98, cd: 0.64, dur: 0.42, hitT: 0.17, color: 0xff6a4d },
  dumbbell: { key: 'dumbbell', name: 'DUMBBELL',     dmg: 46, range: 0.92, cd: 0.98, dur: 0.62, hitT: 0.27, color: 0xff4d6a },
  knife:    { key: 'knife',    name: 'KNIFE',        dmg: 22, range: 0.82, cd: 0.36, dur: 0.28, hitT: 0.09, color: 0x8fd0ff },
  pan:      { key: 'pan',      name: 'FRYING PAN',   dmg: 28, range: 0.98, cd: 0.72, dur: 0.46, hitT: 0.19, color: 0xb8bec8 }
};
const PUNCH = { key: 'punch', name: 'FISTS', dmg: 10, range: 0.86, cd: 0.40, dur: 0.34, hitT: 0.12, color: 0xffffff };
function attackDur(k) { return (k === 'punch' ? PUNCH : WEAPONS[k] || PUNCH).dur; }
const SPAWNS = [[-0.55, -0.25, -2.18], [0.85, 0.72, 0.965], [-0.95, 0.75, -1.124], [0.05, -0.70, 2.678]];
const WSPOTS = [[-0.45, -0.70], [0.05, -1.02], [0.02, 0.20], [-0.62, 0.72], [0.90, 0.62], [1.05, 0.80]];

var FIGHT = {
  hp: 100, dead: false, deadAt: -99, deathK: 0, wpn: '', cd: 0, hitFlash: 0, hitMark: 0, hitCount: 0,
  atk: { on: false, t: 0, def: PUNCH, ac: 0, hitDone: false, kind: 'punch' },
  weapons: new Map(), round: { st: 'idle', t: 0, seq: 0, order: [], winner: null, wpnSpawned: false }
};

/* ---------- weapon models (handle at origin, business end along +y) ---------- */
function makeWeapon(key) {
  const g = new THREE.Group();
  const wood = mat({ color: 0x8f5e33, roughness: 0.62 });
  const woodL = mat({ color: 0xad7743, roughness: 0.58 });
  const dark = mat({ color: 0x1b1c22, roughness: 0.55 });
  const steelW = mat({ color: 0xcfd4de, roughness: 0.22, metalness: 0.92 });
  const redMetal = mat({ color: 0x8f2c22, roughness: 0.42, metalness: 0.55 });
  const rubber = mat({ color: 0x14151a, roughness: 0.8 });
  if (key === 'bat') {
    cyl(0.021, 0.017, 0.20, wood, 0, 0.05, 0, { parent: g });
    cyl(0.033, 0.021, 0.40, woodL, 0, 0.36, 0, { parent: g });
    sph(0.033, woodL, 0, 0.56, 0, { parent: g, sc: [1, 0.5, 1] });
    cyl(0.0245, 0.0245, 0.11, rubber, 0, 0.03, 0, { parent: g });
    cyl(0.027, 0.027, 0.014, rubber, 0, -0.055, 0, { parent: g });
  } else if (key === 'crowbar') {
    cyl(0.014, 0.014, 0.60, redMetal, 0, 0.26, 0, { parent: g, seg: 10 });
    mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 12, 2.3), redMetal, 0.052, 0.565, 0, { parent: g, rz: -0.5 });
    box(0.05, 0.018, 0.03, redMetal, 0.105, 0.598, 0, { parent: g, rz: 0.2 });
    cyl(0.013, 0.008, 0.07, redMetal, 0, -0.075, 0, { parent: g, rz: 0.0 });
  } else if (key === 'dumbbell') {
    cyl(0.015, 0.015, 0.32, steelW, 0, 0.06, 0, { parent: g, seg: 12 });
    cyl(0.074, 0.074, 0.085, dark, 0, -0.115, 0, { parent: g, seg: 10 });
    cyl(0.074, 0.074, 0.085, dark, 0, 0.235, 0, { parent: g, seg: 10 });
    cyl(0.03, 0.03, 0.022, steelW, 0, -0.06, 0, { parent: g });
    cyl(0.03, 0.03, 0.022, steelW, 0, 0.18, 0, { parent: g });
  } else if (key === 'knife') {
    rbox(0.03, 0.125, 0.036, 0.01, dark, 0, 0.0, 0, { parent: g });
    box(0.075, 0.014, 0.04, dark, 0, 0.068, 0, { parent: g });
    rbox(0.013, 0.27, 0.05, 0.004, steelW, 0, 0.21, 0, { parent: g });
    mesh(new THREE.ConeGeometry(0.026, 0.07, 4), steelW, 0, 0.36, 0, { parent: g, ry: Math.PI / 4, sc: [0.5, 1, 1] });
  } else if (key === 'pan') {
    cyl(0.016, 0.019, 0.24, dark, 0, 0.07, 0, { parent: g });
    cyl(0.022, 0.022, 0.02, dark, 0, 0.20, 0, { parent: g });
    cyl(0.128, 0.128, 0.035, mat({ color: 0x22242a, roughness: 0.35, metalness: 0.65 }), 0, 0.29, 0, { parent: g });
    mesh(new THREE.TorusGeometry(0.128, 0.011, 6, 22), mat({ color: 0x2c2f36, roughness: 0.35, metalness: 0.65 }), 0, 0.31, 0, { parent: g, rx: Math.PI / 2 });
  }
  return g;
}

/* ---------- first-person view model: fist + weapon hand ---------- */
const viewG = new THREE.Group(); camera.add(viewG);
const fistR = new THREE.Group(); viewG.add(fistR);
{
  const sleeveM = mat({ color: 0x30456b, roughness: 0.9, bumpMap: fabricBump, bumpScale: 0.01 });
  const skinM = mat({ color: 0xd7a07e, roughness: 0.72 });
  rbox(0.092, 0.092, 0.30, 0.035, sleeveM, 0, -0.01, 0.10, { parent: fistR });
  rbox(0.05, 0.05, 0.03, mat({ color: 0x27395a, roughness: 0.9 }), 0, -0.01, -0.055, { parent: fistR });
  rbox(0.088, 0.082, 0.10, 0.03, skinM, 0, -0.005, -0.115, { parent: fistR });
  rbox(0.032, 0.045, 0.065, 0.018, skinM, 0.045, -0.025, -0.085, { parent: fistR });
  for (let i = 0; i < 4; i++) rbox(0.021, 0.022, 0.03, 0.009, skinM, -0.031 + i * 0.021, 0.03, -0.165, { parent: fistR, cast: false });
}
const FIST_REST = { p: new THREE.Vector3(0.225, -0.205, -0.40), r: new THREE.Euler(0.18, -0.14, -0.06) };
const wpnHand = new THREE.Group(); viewG.add(wpnHand);
const WPN_REST = { p: new THREE.Vector3(0.30, -0.30, -0.52), r: new THREE.Euler(-0.95, 0.30, 0.20) };
const VIEW_SCALE = { bat: 0.9, crowbar: 0.9, dumbbell: 0.66, knife: 1.0, pan: 0.7 };
let viewWeaponKey = '', viewWeaponMesh = null;
function refreshViewWeapon() {
  if (FIGHT.wpn === viewWeaponKey) return;
  viewWeaponKey = FIGHT.wpn;
  if (viewWeaponMesh) { wpnHand.remove(viewWeaponMesh); viewWeaponMesh = null; }
  if (viewWeaponKey && WEAPONS[viewWeaponKey]) {
    viewWeaponMesh = makeWeapon(viewWeaponKey); viewWeaponMesh.scale.setScalar(VIEW_SCALE[viewWeaponKey] || 0.9); wpnHand.add(viewWeaponMesh);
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
  const m = makeWeapon(k); m.rotation.set(0, 0, Math.PI / 2); m.scale.setScalar(1.05); holder.add(m);
  const ring = mesh(new THREE.TorusGeometry(0.27, 0.013, 8, 34), new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.85, toneMapped: false, fog: false }), 0, 0.014, 0, { rx: Math.PI / 2, parent: g, cast: false, recv: false });
  const glow = mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshBasicMaterial({ map: shadowBlobTex, color: def.color, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 0, 0.006, 0, { rx: -Math.PI / 2, parent: g, cast: false, recv: false });
  const tag = weaponTag(def.name, def.color); tag.position.set(0, 0.66, 0); g.add(tag);
  scene.add(g);
  FIGHT.weapons.set(k, { g, holder, ring, tag, def, x, z, ph: Math.random() * 6 });
}
function removeWeaponModel(k) {
  const w = FIGHT.weapons.get(k); if (!w) return;
  scene.remove(w.g); FIGHT.weapons.delete(k);
}
function clearWeapons() { [...FIGHT.weapons.keys()].forEach(removeWeaponModel); FIGHT.wpnSpawned = false; }
function setWeapons(list) { clearWeapons(); (list || []).forEach(w => addWeaponModel(w.k, w.x, w.z)); FIGHT.wpnSpawned = true; }

/* ---------- round state ---------- */
function teleportPlayer(x, z, yaw) {
  player.x = x; player.z = z; player.yaw = yaw; player.pitch = -0.02; player.vx = player.vz = 0; player.y = 0; player.vy = 0; player.onGround = true; yVis = 0;
  seated = false; sitBlend = 0;
}
function resetSelf() {
  FIGHT.hp = 100; FIGHT.dead = false; FIGHT.deathK = 0; FIGHT.wpn = ''; FIGHT.cd = 0; FIGHT.hitFlash = 0; FIGHT.hitMark = 0;
  FIGHT.atk.on = false; FIGHT.atk.t = 0; refreshViewWeapon();
}
function applyRound(msg) {
  const R = FIGHT.round;
  if (msg.st === 'countdown') {
    R.st = 'countdown'; R.t = 3.0; R.seq = msg.seq || R.seq + 1; R.order = msg.order || R.order; R.winner = null; R.wpnSpawned = false;
    clearWeapons(); resetSelf();
    const idx = Math.max(0, R.order.indexOf(MP.myId)); const sp = SPAWNS[idx % SPAWNS.length]; teleportPlayer(sp[0], sp[1], sp[2]);
  } else if (msg.st === 'live') {
    R.st = 'live'; R.t = 0; R.seq = msg.seq || R.seq;
  } else if (msg.st === 'ended') {
    R.st = 'ended'; R.t = 4.2; R.seq = msg.seq || R.seq; R.winner = msg.winner || null;
    FIGHT.atk.on = false;
  } else {
    R.st = 'idle'; R.t = 0; R.seq = msg.seq || R.seq; R.order = []; R.winner = null;
    clearWeapons(); resetSelf();
  }
}
function hostSetRound(st, extra = {}) {
  const R = FIGHT.round;
  Object.assign(R, extra);
  R.st = st; R.seq = (R.seq || 0) + 1; R.t = st === 'countdown' ? 3.0 : st === 'ended' ? 4.2 : 0;
  const msg = { t: 'round', st, seq: R.seq, order: R.order, winner: R.winner || null };
  mpRelay(msg, null);
  applyRound(msg);
}
function hostStartCountdown() {
  const order = [MP.myId, ...[...MP.conns.entries()].filter(([, c]) => c.open).map(([id]) => id)];
  if (order.length < 2) return;
  hostSetRound('countdown', { order, winner: null, wpnSpawned: false });
}
function hostSpawnWeapons() {
  const keys = Object.keys(WEAPONS);
  for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
  // prefer spots that are NOT right on top of a player (players sit on the spawn points at the 8 s mark)
  const players = [{ x: player.x, z: player.z }];
  MP.remotes.forEach(r => players.push({ x: r.cur.x, z: r.cur.z }));
  const scored = WSPOTS.map(s => ({ s, d: Math.min(...players.map(p => Math.hypot(p.x - s[0], p.z - s[1]))) + Math.random() * 0.25 }));
  scored.sort((a, b) => a.d - b.d);           // nearest player first → take the two farthest
  const pick = [scored[scored.length - 1].s, scored[scored.length - 2].s];
  const list = [{ k: keys[0], x: pick[0][0], z: pick[0][1] }, { k: keys[1], x: pick[1][0], z: pick[1][1] }];
  setWeapons(list);
  FIGHT.round.wpnSpawned = true;
  mpRelay({ t: 'wpn', list }, null);
}
function sendFight(msg) {
  if (!mpNetActive()) return;
  if (MP.isHost) mpRelay(msg, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
}
function onFightMsg(d) {
  if (d.t === 'hit') { if (d.to === MP.myId) applyHit(d); }
  else if (d.t === 'wpn') { if (!MP.isHost) setWeapons(d.list); }
  else if (d.t === 'take') { removeWeaponModel(d.k); }
  else if (d.t === 'round') { if (!MP.isHost) applyRound(d); }
}
function roundAllowsFight() {
  if (!mpNetActive()) return true;                    // solo sandbox: always allowed
  return FIGHT.round.st === 'live';
}

/* ---------- attack / damage ---------- */
function triggerAttack() {
  if (!playing || FIGHT.dead) return;
  if (!roundAllowsFight()) return;
  if (FIGHT.cd > 0 || FIGHT.atk.on) return;
  if (seated) standUp();
  const def = FIGHT.wpn ? WEAPONS[FIGHT.wpn] : PUNCH;
  FIGHT.atk.on = true; FIGHT.atk.t = 0; FIGHT.atk.def = def; FIGHT.atk.hitDone = false; FIGHT.atk.kind = def.key; FIGHT.atk.ac++;
  FIGHT.cd = def.cd;
  if (mpNetActive()) mpSendState();
}
function doHit(def) {
  if (FIGHT.dead) return;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  let any = false;
  MP.remotes.forEach((r, id) => {
    if (!r.tgt || r.tgt.dead) return;
    const dx = r.cur.x - player.x, dz = r.cur.z - player.z, d = Math.hypot(dx, dz);
    if (d > def.range + 0.32) return;
    const dot = (dx * fx + dz * fz) / (d || 1e-3);
    if (dot < (d < 0.55 ? 0.2 : 0.55)) return;
    if (Math.abs((r.cur.y + 0.9) - (player.y + 1.2)) > 1.5) return;
    any = true;
    sendFight({ t: 'hit', i: MP.myId, to: id, d: def.dmg, w: def.key });
  });
  if (any) { FIGHT.hitMark = 0.24; camShake = Math.max(camShake, 0.16); }
}
function killSelf() {
  FIGHT.dead = true; FIGHT.deadAt = totalT; FIGHT.atk.on = false; FIGHT.wpn = ''; refreshViewWeapon();
  if (seated) standUp();
  if (mpNetActive()) mpSendState();
}
function applyHit(d) {
  if (FIGHT.dead || !roundAllowsFight()) return;
  const dmg = Math.max(1, Math.min(80, +d.d || 10));
  FIGHT.hp = Math.max(0, FIGHT.hp - dmg); FIGHT.hitCount++; FIGHT.hitFlash = 1; camShake = Math.max(camShake, 0.75);
  const atk = MP.remotes.get(d.i);
  if (atk) { const dx = player.x - atk.cur.x, dz = player.z - atk.cur.z, L = Math.hypot(dx, dz) || 1; player.vx += dx / L * 2.3; player.vz += dz / L * 2.3; }
  if (FIGHT.hp <= 0) killSelf();
  if (mpNetActive()) mpSendState();
}

/* ---------- HUD (banner, HP bars, own card, hit flash, hit marker) ---------- */
const fightEl = document.createElement('div'); fightEl.id = 'fight';
fightEl.innerHTML = `
  <div id="banner"><div id="banner-main"></div><div id="banner-sub"></div></div>
  <div id="hpbars"></div>
  <div id="selfcard"><div class="sc-top"><span id="selfname">YOU</span><span id="selfwpn">FISTS</span></div><div class="hpbar"><i id="selfbar"></i></div></div>`;
ui.appendChild(fightEl);
const dmgEl = document.createElement('div'); dmgEl.id = 'dmgflash'; ui.appendChild(dmgEl);
const hmEl = document.createElement('div'); hmEl.id = 'hitmark'; ui.appendChild(hmEl);
let hpHtmlT = 0, hpSig = '', bannerCache = '';
function updateFightUI(dt) {
  const R = FIGHT.round, net = mpNetActive();
  // hit flash + marker
  dmgEl.style.opacity = String(Math.min(0.85, FIGHT.hitFlash * 0.8).toFixed(3));
  hmEl.style.opacity = FIGHT.hitMark > 0 ? Math.min(1, FIGHT.hitMark / 0.12).toFixed(2) : '0';
  // own card
  const sb = $('#selfbar'); sb.style.width = FIGHT.hp + '%';
  sb.style.background = FIGHT.hp > 55 ? '#4dd47a' : FIGHT.hp > 25 ? '#f0b040' : '#f04a3a';
  const wpnName = FIGHT.wpn ? WEAPONS[FIGHT.wpn].name : 'FISTS';
  if ($('#selfwpn').textContent !== wpnName) $('#selfwpn').textContent = wpnName;
  // banner
  let main = '', sub = '';
  if (net) {
    if (R.st === 'countdown') { main = String(Math.max(1, Math.ceil(R.t))); sub = 'GET READY'; }
    else if (R.st === 'live') {
      if (FIGHT.dead) { main = 'ELIMINATED'; sub = 'WAITING FOR NEXT ROUND'; }
      else if (!R.wpnSpawned) { sub = 'FISTS ONLY · WEAPONS IN ' + Math.max(0, Math.ceil(8 - R.t)) + 's'; }
      else { sub = R.t < 12.5 ? 'WEAPONS ARE IN — GRAB ONE!' : 'FIGHT!'; }
    } else if (R.st === 'ended') {
      const w = R.winner;
      main = w ? (w.i === MP.myId ? 'YOU WIN!' : String(w.n || 'PLAYER').toUpperCase() + ' WINS') : 'DRAW';
      sub = 'NEXT ROUND IN ' + Math.max(0, Math.ceil(R.t));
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
  if (net) MP.remotes.forEach((r, id) => list.push({ id, n: r.name || 'Player', c: r.color, hp: r.tgt ? r.tgt.hp : 100, dead: r.tgt ? r.tgt.dead : false }));
  const sig = list.map(p => p.id + ':' + Math.round(p.hp) + (p.dead ? 'D' : '')).join('|') + (MP.name || '');
  if (sig !== hpSig) {
    hpSig = sig;
    $('#hpbars').innerHTML = list.map(p => {
      const col = '#' + new THREE.Color(p.c || 0x3b6ea8).getHexString();
      const pc = Math.max(0, Math.min(100, p.hp));
      const bc = pc > 55 ? '#4dd47a' : pc > 25 ? '#f0b040' : '#f04a3a';
      return '<div class="hpc' + (p.dead ? ' dead' : '') + (p.me ? ' me' : '') + '"><div class="hpn"><i style="background:' + col + '"></i>' + String(p.n).slice(0, 12) + (p.dead ? ' ☠' : '') + '</div><div class="hpbar"><i style="width:' + pc + '%;background:' + bc + '"></i></div></div>';
    }).join('');
  }
}

/* ---------- per-frame combat tick ---------- */
frameHooks.push((dt) => {
  const R = FIGHT.round, net = mpNetActive();
  FIGHT.cd = Math.max(0, FIGHT.cd - dt);
  FIGHT.hitFlash = Math.max(0, FIGHT.hitFlash - dt * 2.2);
  FIGHT.hitMark = Math.max(0, FIGHT.hitMark - dt);
  // own death fall
  FIGHT.deathK = Math.min(1, Math.max(0, FIGHT.deathK + (FIGHT.dead ? dt * 3.2 : -dt * 6)));
  if (typeof selfBody !== 'undefined') { const dk = FIGHT.deathK * FIGHT.deathK * (3 - 2 * FIGHT.deathK); selfBody.rotation.x = 1.45 * dk; }
  // own attack timeline
  const atk = FIGHT.atk;
  if (atk.on) {
    atk.t += dt;
    if (!atk.hitDone && atk.t >= atk.def.hitT) { atk.hitDone = true; doHit(atk.def); }
    if (atk.t >= atk.def.dur) atk.on = false;
  }
  // weapon pickup (walk over it)
  if (!FIGHT.dead && !FIGHT.wpn && player.y < 0.4 && FIGHT.weapons.size) {
    FIGHT.weapons.forEach((w, k) => {
      if (FIGHT.wpn) return;
      if (Math.hypot(player.x - w.x, player.z - w.z) < 0.55) {
        FIGHT.wpn = k; refreshViewWeapon(); removeWeaponModel(k);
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
  // view model
  refreshViewWeapon();
  const showVM = playing && !FIGHT.dead && sitBlend < 0.55;
  fistR.visible = showVM && !FIGHT.wpn; wpnHand.visible = showVM && !!FIGHT.wpn;
  if (showVM) {
    let s = 0;
    if (atk.on) {
      const k = Math.min(1, atk.t / atk.def.dur);
      s = k < 0.2 ? -(k / 0.2) * 0.35 : k < 0.46 ? -0.35 + 1.35 * ((k - 0.2) / 0.26) : k < 0.6 ? 1.0 : Math.max(0, 1 - (k - 0.6) / 0.4);
      s = Math.max(-0.4, s);
    }
    const swayX = Math.cos(player.bob * 0.9) * 0.007 * bobAmp * (1 - crouchAmt * 0.5), swayY = Math.sin(player.bob * 1.8) * 0.008 * bobAmp - landSquash * 0.03 + (crouchAmt * 0.02);
    viewG.position.set(swayX, swayY, 0);
    fistR.position.set(FIST_REST.p.x - 0.185 * s, FIST_REST.p.y + 0.105 * s, FIST_REST.p.z - 0.30 * s);
    fistR.rotation.set(FIST_REST.r.x + 0.42 * s, FIST_REST.r.y + 0.22 * s, FIST_REST.r.z - 0.30 * s);
    wpnHand.position.set(WPN_REST.p.x - 0.27 * s, WPN_REST.p.y + 0.05 * Math.max(0, s) + 0.03 * Math.max(0, -s), WPN_REST.p.z - 0.20 * s);
    wpnHand.rotation.set(WPN_REST.r.x - 0.45 * s, WPN_REST.r.y + 0.45 * s, WPN_REST.r.z + 1.25 * s);
  }
  // round manager (host authoritative)
  if (MP.isHost) {
    const n = 1 + [...MP.conns.values()].filter(c => c.open).length;
    const changed = R.nPlayers !== n; R.nPlayers = n;
    if (n < 2) { if (R.st !== 'idle') hostSetRound('idle'); }
    else if (changed || R.st === 'idle') hostStartCountdown();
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

window.__fight = {
  WEAPONS, PUNCH, FIGHT, attack: triggerAttack, applyHit, killSelf, resetSelf, hostSpawnWeapons, setWeapons,
  state: () => ({ hp: FIGHT.hp, dead: FIGHT.dead, wpn: FIGHT.wpn, round: { ...FIGHT.round }, weapons: [...FIGHT.weapons.keys()], atk: { on: FIGHT.atk.on, t: +FIGHT.atk.t.toFixed(2), kind: FIGHT.atk.kind }, hitMark: FIGHT.hitMark, doHit })
};
