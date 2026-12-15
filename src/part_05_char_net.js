/* ================= CHARACTER MODELS + ONLINE MULTIPLAYER (PeerJS / WebRTC) ================= */

/* ---------- stylised humanoid (about 1.75 m tall, origin at the feet, faces -z) ---------- */
function makeCharacter(opt = {}) {
  const skin = opt.skin ?? 0xd7a07e, shirt = opt.shirt ?? 0x3b6ea8, pants = opt.pants ?? 0x23252e, shoes = opt.shoes ?? 0x14151a, hairC = opt.hair ?? 0x2a1c14;
  const g = new THREE.Group();
  const mSkin = mat({ color: skin, roughness: 0.72 });
  const mShirt = mat({ color: shirt, roughness: 0.9, bumpMap: fabricBump, bumpScale: 0.012 });
  const mPants = mat({ color: pants, roughness: 0.92, bumpMap: fabricBump, bumpScale: 0.012 });
  const mShoes = mat({ color: shoes, roughness: 0.55 });
  const mHair = mat({ color: hairC, roughness: 0.85 });
  const mDark = mat({ color: 0x14131a, roughness: 0.5 });
  const mCollar = mat({ color: new THREE.Color(shirt).multiplyScalar(0.72).getHex(), roughness: 0.9 });

  const HIP = 0.86, TH = 0.42, SH = 0.40;
  const mkLeg = (sx) => {
    const thigh = new THREE.Group(); thigh.position.set(sx * 0.10, HIP, 0); g.add(thigh);
    rbox(0.145, TH + 0.05, 0.17, 0.05, mPants, 0, -TH / 2 + 0.02, 0, { parent: thigh });
    const knee = new THREE.Group(); knee.position.set(0, -TH, 0); thigh.add(knee);
    rbox(0.13, SH, 0.15, 0.045, mPants, 0, -SH / 2, 0, { parent: knee });
    rbox(0.14, 0.09, 0.27, 0.035, mShoes, 0, -SH, -0.045, { parent: knee });
    return { thigh, knee };
  };
  const L = mkLeg(1), R = mkLeg(-1);
  rbox(0.37, 0.20, 0.23, 0.07, mPants, 0, HIP + 0.03, 0, { parent: g });

  const torso = new THREE.Group(); torso.position.set(0, HIP + 0.10, 0); g.add(torso);
  rbox(0.40, 0.52, 0.25, 0.085, mShirt, 0, 0.25, 0, { parent: torso });
  rbox(0.35, 0.10, 0.21, 0.05, mCollar, 0, 0.475, -0.015, { parent: torso });
  box(0.006, 0.36, 0.006, mCollar, 0, 0.24, -0.126, { parent: torso, cast: false });   // zip line
  const mkArm = (sx) => {
    const arm = new THREE.Group(); arm.position.set(sx * 0.245, 0.43, 0); torso.add(arm);
    rbox(0.118, 0.30, 0.145, 0.045, mShirt, sx * 0.012, -0.15, 0, { parent: arm });
    rbox(0.10, 0.28, 0.125, 0.04, mShirt, sx * 0.022, -0.42, 0, { parent: arm });
    sph(0.058, mSkin, sx * 0.026, -0.585, 0, { parent: arm });
    arm.rotation.z = sx * 0.07;
    return arm;
  };
  const armL = mkArm(1), armR = mkArm(-1);
  const neck = cyl(0.052, 0.06, 0.10, mSkin, 0, 0.535, 0, { parent: torso });
  const head = new THREE.Group(); head.position.set(0, 0.645, 0); torso.add(head);
  rbox(0.205, 0.235, 0.22, 0.075, mSkin, 0, 0, 0, { parent: head });
  rbox(0.225, 0.10, 0.245, 0.05, mHair, 0, 0.105, 0.004, { parent: head });
  rbox(0.23, 0.17, 0.095, 0.04, mHair, 0, 0.01, 0.082, { parent: head });
  for (const ex of [-0.052, 0.052]) {
    sph(0.015, mDark, ex, 0.012, -0.112, { parent: head });
    box(0.04, 0.008, 0.01, mHair, ex, 0.046, -0.113, { parent: head, cast: false });
  }
  box(0.032, 0.009, 0.01, mat({ color: 0x8a4a44, roughness: 0.8 }), 0, -0.058, -0.112, { parent: head, cast: false });
  if (opt.headphones) {
    const hp = mat({ color: 0x17171c, roughness: 0.5 });
    cyl(0.046, 0.046, 0.036, hp, -0.118, 0.0, 0, { rz: Math.PI / 2, parent: head });
    cyl(0.046, 0.046, 0.036, hp, 0.118, 0.0, 0, { rz: Math.PI / 2, parent: head });
    mesh(new THREE.TorusGeometry(0.118, 0.013, 6, 18, Math.PI), hp, 0, 0.0, 0, { parent: head, ry: Math.PI / 2 });
  }
  g.rotation.order = 'YXZ';
  g.userData.parts = { legL: L.thigh, legR: R.thigh, kneeL: L.knee, kneeR: R.knee, armL, armR, torso, head };
  g.userData.hideHead = () => { head.visible = false; neck.visible = false; };
  g.castShadow = true;
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/* sets limb rotations for a pose; returns the vertical offset (to add to the character's floor y) */
function poseCharacter(g, s) {
  const P = g.userData.parts;
  let th = 0, sh = 0, ar = 0, dy = 0;
  const seated = !!s.seated, crouch = (s.crouch || 0) > 0.5, air = s.grounded === false && !seated && !crouch;
  if (seated) { th = 1.42; sh = -1.36; ar = 0.95; dy = -0.24; }
  else if (crouch) { th = 0.95; sh = -1.62; ar = 0.3; dy = -0.36; }
  else if (air) { th = 0.45; sh = -0.7; ar = -0.45; }
  const amp = Math.min(1, (s.v || 0) / 1.5), sw = amp * 0.6, asw = amp * 0.45, ph = s.phase || 0;
  const moving = !seated && !crouch && !air;
  P.legL.rotation.x = th + (moving ? Math.sin(ph) * sw : 0);
  P.legR.rotation.x = th + (moving ? -Math.sin(ph) * sw : 0);
  P.kneeL.rotation.x = sh - (moving ? Math.max(0, Math.sin(ph)) * 0.6 : 0);
  P.kneeR.rotation.x = sh - (moving ? Math.max(0, -Math.sin(ph)) * 0.6 : 0);
  P.armL.rotation.x = ar + (moving ? -Math.sin(ph) * asw : 0);
  P.armR.rotation.x = ar + (moving ? Math.sin(ph) * asw : 0);
  P.torso.rotation.x = seated ? -0.10 : Math.min(0.14, (s.v || 0) * 0.045);
  P.head.rotation.x = -(P.torso.rotation.x) * 0.8;
  return dy;
}

/* ---------- your own body (head hidden so the first-person camera never clips inside it) ---------- */
const selfBody = makeCharacter({ shirt: 0x30456b, pants: 0x1d1f27, hair: 0x241812, headphones: false, shoes: 0x111216 });
selfBody.userData.hideHead();
scene.add(selfBody);

/* ---------- remote players + networking ---------- */
const MP = { peer: null, hostConn: null, conns: new Map(), isHost: false, code: '', myId: '', name: '', color: 0x3b6ea8, status: 'solo · offline', lastSend: 0, remotes: new Map() };
const MP_PALETTE = [0x3b6ea8, 0xc0504d, 0x9bbb59, 0x8064a2, 0x4bacc6, 0xf79646, 0x2e8b57, 0xd16a9a];
const mpColor = id => MP_PALETTE[Math.abs([...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % MP_PALETTE.length];
const mpGenCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };

/* --- panel UI (lives above the start overlay so it is clickable before/after pointer lock) --- */
const mpEl = document.createElement('div'); mpEl.id = 'mp';
mpEl.innerHTML = `
  <div class="mp-h"><span>MULTIPLAYER</span><span id="mp-dot" class="off"></span></div>
  <div class="mp-row"><button id="mp-host">Host</button><input id="mp-name" maxlength="12" placeholder="your name"></div>
  <div class="mp-row"><button id="mp-join">Join</button><input id="mp-code" maxlength="4" placeholder="CODE"></div>
  <div id="mp-status">solo · offline</div>`;
ui.appendChild(mpEl);
const mpStatus = (s) => {
  MP.status = s; $('#mp-status').textContent = s;
  const dot = $('#mp-dot'); dot.className = (MP.isHost || MP.hostConn) ? 'on' : 'off';
};
$('#mp-name').value = 'Player' + Math.floor(10 + Math.random() * 89);
$('#mp-host').addEventListener('click', e => { e.stopPropagation(); mpHost(); });
$('#mp-join').addEventListener('click', e => { e.stopPropagation(); mpJoin(); });
for (const id of ['#mp-name', '#mp-code']) $(id).addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') mpJoin(); });

function makeNameTag(text) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 80; const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,9,16,0.72)'; g.beginPath(); g.roundRect(6, 10, 308, 58, 29); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#ffffff'; g.font = '600 30px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(text).slice(0, 14), 160, 40);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
  sp.scale.set(0.78, 0.195, 1);
  return sp;
}

function mpRemoveRemote(id) {
  const r = MP.remotes.get(id); if (!r) return;
  scene.remove(r.char); MP.remotes.delete(id);
}
function mpClearRemotes() { [...MP.remotes.keys()].forEach(mpRemoveRemote); }

function mpRelay(d, except) {
  MP.conns.forEach(cn => { if (cn !== except && cn.open) { try { cn.send(d); } catch (e) { } } });
}
function mpOnData(d, c) {
  if (!d || typeof d !== 'object') return;
  if (d.t !== 's' && d.t !== 'bye') {
    if (MP.isHost) mpRelay(d, c);
    if (typeof onFightMsg === 'function') onFightMsg(d, c);
    return;
  }
  if (d.t === 's') {
    if (MP.isHost) { if (c && !d.i) d.i = c.peer; mpRelay(d, c); }
    if (d.i && d.i !== MP.myId) mpUpdateRemote(d);
  } else if (d.t === 'bye') {
    if (MP.isHost) mpRelay(d, c);
    if (d.i) mpRemoveRemote(d.i);
  }
}
function mpAddConn(c) {
  if (MP.isHost) {
    MP.conns.set(c.peer || ('c' + Math.random()), c);
    const drop = () => { const id = c.peer; if (id && MP.conns.get(id) === c) { MP.conns.delete(id); mpRemoveRemote(id); mpStatus('HOST · room ' + MP.code + ' · ' + (MP.conns.size + 1) + ' players'); } };
    c.on('data', d => mpOnData(d, c));
    c.on('close', drop); c.on('error', drop);
    c.on('open', () => { mpStatus('HOST · room ' + MP.code + ' · ' + (MP.conns.size + 1) + ' players'); });
  } else {
    c.on('data', d => mpOnData(d, null));
    const drop = () => { if (MP.hostConn === c) { MP.hostConn = null; mpStatus('host disconnected'); } };
    c.on('close', drop); c.on('error', drop);
  }
}
function mpHost() {
  mpLeave(true);
  if (typeof Peer === 'undefined') { mpStatus('PeerJS not loaded'); return; }
  MP.code = mpGenCode(); MP.isHost = true; MP.name = ($('#mp-name').value || 'Host').slice(0, 12);
  try { MP.peer = new Peer('room3d-' + MP.code, { debug: 0 }); } catch (e) { MP.isHost = false; mpStatus('WebRTC unavailable'); return; }
  mpStatus('connecting to lobby…');
  MP.peer.on('open', id => { MP.myId = id; MP.color = mpColor(id); $('#mp-code').value = MP.code; mpStatus('HOST · room ' + MP.code + ' · share the code'); });
  MP.peer.on('connection', c => mpAddConn(c));
  MP.peer.on('disconnected', () => { try { MP.peer.reconnect(); } catch (e) { } });
  MP.peer.on('error', e => {
    if (e.type === 'unavailable-id') { mpStatus('code taken — press Host again'); }
    else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') mpStatus('lobby unreachable (offline?)');
    else mpStatus('lobby error: ' + e.type);
  });
}
function mpJoin() {
  if (typeof Peer === 'undefined') { mpStatus('PeerJS not loaded'); return; }
  const code = ($('#mp-code').value || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(code)) { mpStatus('enter a 4-character room code'); return; }
  mpLeave(true);
  MP.code = code; MP.isHost = false; MP.name = ($('#mp-name').value || 'Guest').slice(0, 12);
  MP.peer = new Peer({ debug: 0 });
  mpStatus('connecting to room ' + code + '…');
  MP.peer.on('open', id => {
    MP.myId = id; MP.color = mpColor(id);
    const c = MP.peer.connect('room3d-' + code, { reliable: true });
    MP.hostConn = c; mpAddConn(c);
    c.on('open', () => mpStatus('connected · room ' + code));
  });
  MP.peer.on('error', e => {
    if (e.type === 'peer-unavailable') mpStatus('no room "' + code + '" — check the code');
    else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') mpStatus('lobby unreachable (offline?)');
    else mpStatus('connection error: ' + e.type);
  });
  MP.peer.on('disconnected', () => { try { MP.peer.reconnect(); } catch (e) { } });
}
function mpLeave(silent) {
  const bye = { t: 'bye', i: MP.myId };
  try { if (MP.hostConn && MP.hostConn.open) MP.hostConn.send(bye); } catch (e) { }
  if (MP.isHost) { MP.conns.forEach(c => { try { if (c.open) c.send(bye); } catch (e) { } try { c.close(); } catch (e) { } }); }
  try { if (MP.peer) MP.peer.destroy(); } catch (e) { }
  MP.conns.forEach((c) => { try { c.close(); } catch (e) { } });
  MP.conns.clear(); MP.peer = null; MP.hostConn = null; MP.isHost = false; MP.code = ''; MP.myId = '';
  mpClearRemotes();
  if (!silent) mpStatus('solo · offline'); else mpStatus('solo · offline');
}
addEventListener('beforeunload', () => { try { mpLeave(true); } catch (e) { } });

function mpUpdateRemote(d) {
  let r = MP.remotes.get(d.i);
  if (!r) {
    const ch = makeCharacter({ shirt: d.c || mpColor(d.i), pants: 0x23252e, headphones: true });
    const tag = makeNameTag(d.n || 'Player'); tag.position.set(0, 2.05, 0); ch.add(tag);
    scene.add(ch);
    r = { char: ch, tag, cur: { x: d.x, y: d.y || 0, z: d.z, yaw: d.yaw || 0, se: d.se || 0, cr: d.cr || 0, v: 0, g: d.g !== 0 }, tgt: null, phase: 0, seen: 0, name: d.n, color: d.c || 0x3b6ea8, curAc: 0, curHc: 0, wpnKey: '\u0000', atk: null, flinch: 0, dead: false, deathK: 0, handItem: null };
    MP.remotes.set(d.i, r);
  }
  r.tgt = { x: d.x, y: d.y || 0, z: d.z, yaw: d.yaw || 0, se: d.se || 0, cr: d.cr || 0, v: d.v || 0, g: d.g !== 0,
    hp: d.hp === undefined ? 100 : d.hp, dead: !!d.d, w: d.w || '', ac: d.ac || 0, ak: d.ak || 'punch', hc: d.hc || 0 };
  r.seen = totalT;
  if (d.n && d.n !== r.name) {
    r.name = d.n; r.char.remove(r.tag);
    r.tag = makeNameTag(d.n); r.tag.position.set(0, 2.05, 0); r.char.add(r.tag);
  }
}
function mpNetActive() { return !!(MP.peer && (MP.isHost || (MP.hostConn && MP.hostConn.open))); }
function mpSendState() {
  if (!mpNetActive()) return;
  const sp = Math.hypot(player.vx, player.vz);
  const msg = {
    t: 's', i: MP.myId, n: MP.name, c: MP.color,
    x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2),
    yaw: +player.yaw.toFixed(2), se: seated ? 1 : 0, cr: +crouchAmt.toFixed(2), v: +sp.toFixed(2), g: player.onGround ? 1 : 0
  };
  if (typeof FIGHT !== 'undefined') {
    msg.hp = Math.round(FIGHT.hp); msg.d = FIGHT.dead ? 1 : 0; msg.w = FIGHT.wpn;
    msg.ac = FIGHT.atk.ac; msg.ak = FIGHT.atk.kind; msg.hc = FIGHT.hitCount;
  }
  if (MP.isHost) mpRelay(msg, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
}

/* ---------- per-frame hook: own body + remote avatar interpolation + net send ---------- */
frameHooks.push((dt) => {
  // own body
  let e = 0;
  if (sitBlend > 0.001) e = sitBlend * sitBlend * (3 - 2 * sitBlend);
  const bx = player.x + (SIT.x - player.x) * e, bz = player.z + (SIT.z - player.z) * e;
  const bv = Math.hypot(player.vx, player.vz);
  const dy = poseCharacter(selfBody, { v: bv, phase: player.bob * 1.6, seated: sitBlend > 0.5, crouch: crouchAmt, grounded: player.onGround });
  selfBody.position.set(bx, yVis + dy, bz);
  selfBody.rotation.y = player.yaw;

  // remote avatars
  if (MP.remotes.size) {
    const k = 1 - Math.exp(-dt * 12);
    MP.remotes.forEach((r, id) => {
      if (totalT - r.seen > 8) { mpRemoveRemote(id); return; }
      const c = r.cur, t = r.tgt || c;
      c.x += (t.x - c.x) * k; c.y += (t.y - c.y) * k; c.z += (t.z - c.z) * k;
      let d = t.yaw - c.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      c.yaw += d * k;
      c.se += ((t.se ? 1 : 0) - c.se) * k; c.cr += (t.cr - c.cr) * k; c.v += (t.v - c.v) * k; c.g = t.g;
      r.phase += dt * (4.5 + c.v * 3.4);
      const rdy = poseCharacter(r.char, { v: c.v, phase: r.phase, seated: c.se > 0.5 && !t.dead, crouch: c.cr, grounded: c.g });
      const RP = r.char.userData.parts;
      // weapon in the right hand
      const wk = t.w || '';
      if (wk !== r.wpnKey) {
        r.wpnKey = wk;
        if (r.handItem) { RP.armR.remove(r.handItem); r.handItem = null; }
        if (wk && typeof makeWeapon === 'function' && typeof WEAPONS !== 'undefined' && WEAPONS[wk]) {
          r.handItem = makeWeapon(wk);
          r.handItem.position.set(0.026, -0.60, 0); r.handItem.rotation.set(-1.15, 0, 0.12); r.handItem.scale.setScalar(0.92);
          RP.armR.add(r.handItem);
        }
      }
      // attack swing trigger
      if ((t.ac || 0) !== r.curAc) { r.curAc = t.ac || 0; r.atk = { t: 0, dur: (typeof attackDur === 'function' ? attackDur(t.ak) : 0.34) }; }
      if ((t.hc || 0) !== r.curHc) { r.curHc = t.hc || 0; r.flinch = 0.36; }
      r.dead = !!t.dead;
      if (r.atk) {
        r.atk.t += dt; const k = Math.min(1, r.atk.t / r.atk.dur);
        const sw = k < 0.3 ? -0.6 * (k / 0.3) : k < 0.55 ? -0.6 + 3.0 * ((k - 0.3) / 0.25) : 2.4 * (1 - (k - 0.55) / 0.45);
        if (!r.dead) { RP.armR.rotation.x = sw; RP.armR.rotation.z = -0.05 - 0.25 * Math.sin(k * Math.PI); RP.torso.rotation.y = -0.28 * Math.sin(Math.min(1, k * 1.35) * Math.PI); }
        if (k >= 1) { r.atk = null; RP.torso.rotation.y = 0; }
      }
      if (r.flinch > 0) { r.flinch = Math.max(0, r.flinch - dt); const f = r.flinch / 0.36; if (!r.dead) { RP.torso.rotation.x = -0.4 * f; RP.head.rotation.x = 0.3 * f; } }
      // fall over when dead, get back up on the next round
      r.deathK = Math.min(1, Math.max(0, (r.deathK || 0) + (r.dead ? dt * 3.2 : -dt * 6)));
      const dk = r.deathK * r.deathK * (3 - 2 * r.deathK);
      r.char.rotation.x = 1.45 * dk;
      r.char.position.set(c.x, c.y + rdy * (1 - dk) + 0.09 * dk, c.z);
      r.char.rotation.y = c.yaw;
    });
  }

  // net send at ~15 Hz
  if (mpNetActive() && totalT - MP.lastSend > 0.066) { MP.lastSend = totalT; mpSendState(); }
});

window.__mp = {
  host: mpHost, join: mpJoin, leave: mpLeave, state: () => ({ isHost: MP.isHost, code: MP.code, myId: MP.myId, name: MP.name, conns: MP.conns.size, remotes: [...MP.remotes.keys()], status: MP.status }),
  remotes: MP.remotes, MP, sendNow: mpSendState, addTestRemote: mpUpdateRemote
};
