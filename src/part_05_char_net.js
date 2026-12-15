/* ================= CHARACTER MODELS + ONLINE MULTIPLAYER (PeerJS / WebRTC) ================= */

/* ---------- stylised humanoid (about 1.8 m tall, origin at the feet, faces -z) ---------- */
function capsule(r, len, m, x, y, z, o = {}) {
  return mesh(new THREE.CapsuleGeometry(r, len, o.cap || 6, o.seg || 12), m, x, y, z, o);
}
function makeCharacter(opt = {}) {
  const skin = opt.skin ?? 0xd7a07e, shirt = opt.shirt ?? 0x3b6ea8, pants = opt.pants ?? 0x23252e, shoes = opt.shoes ?? 0x14151a, hairC = opt.hair ?? 0x2a1c14;
  const g = new THREE.Group();
  const mSkin = mat({ color: skin, roughness: 0.62 });
  const mSkinDk = mat({ color: new THREE.Color(skin).multiplyScalar(0.80).getHex(), roughness: 0.68 });
  const mShirt = mat({ color: shirt, roughness: 0.86, bumpMap: fabricBump, bumpScale: 0.008 });
  const mShirtDk = mat({ color: new THREE.Color(shirt).multiplyScalar(0.66).getHex(), roughness: 0.9, bumpMap: fabricBump, bumpScale: 0.006 });
  const mCuff = mat({ color: new THREE.Color(shirt).multiplyScalar(0.78).getHex(), roughness: 0.94, bumpMap: fabricBump, bumpScale: 0.005 });
  const mPants = mat({ color: pants, roughness: 0.9, bumpMap: fabricBump, bumpScale: 0.01 });
  const mPantsDk = mat({ color: new THREE.Color(pants).multiplyScalar(0.68).getHex(), roughness: 0.94 });
  const mShoes = mat({ color: shoes, roughness: 0.48 });
  const mSole = mat({ color: 0x9a9da5, roughness: 0.85 });
  const mSock = mat({ color: 0xc9cbd0, roughness: 0.95 });
  const mHair = mat({ color: hairC, roughness: 0.64 });
  const mHairHi = mat({ color: new THREE.Color(hairC).offsetHSL(0.01, 0.05, 0.08).getHex(), roughness: 0.55 });
  const mDark = mat({ color: 0x14131a, roughness: 0.46 });
  const mWhite = mat({ color: 0xf1ede8, roughness: 0.36 });
  const mLip = mat({ color: 0x8a4a44, roughness: 0.78 });
  const mFrame = mat({ color: 0x15161c, roughness: 0.3, metalness: 0.5 });
  const mBuckle = mat({ color: 0xb9bcc4, roughness: 0.3, metalness: 0.8 });

  const HIP = 0.88, TH = 0.43, SH = 0.41;
  const mkLeg = (sx) => {
    const thigh = new THREE.Group(); thigh.position.set(sx * 0.105, HIP, 0); g.add(thigh);
    capsule(0.074, 0.25, mPants, 0, -TH / 2 + 0.015, 0, { parent: thigh, seg: 14 });
    rbox(0.042, 0.115, 0.10, 0.018, mPantsDk, sx * 0.074, -0.17, 0.015, { parent: thigh, cast: false });
    box(0.005, TH - 0.12, 0.006, mPantsDk, sx * 0.079, -TH / 2, 0.047, { parent: thigh, cast: false });
    const knee = new THREE.Group(); knee.position.set(0, -TH, 0); thigh.add(knee);
    sph(0.06, mPants, 0, 0, 0, { parent: knee, sc: [1, 1, 0.95], cast: false });
    capsule(0.053, 0.27, mPants, 0, -SH / 2 + 0.01, 0, { parent: knee, seg: 14 });
    cyl(0.055, 0.06, 0.06, mSock, 0, -SH + 0.085, 0, { parent: knee, seg: 14, cast: false });
    // trainer: sole, rounded upper, toe cap and laces
    rbox(0.145, 0.03, 0.30, 0.02, mSole, 0, -SH - 0.02, -0.045, { parent: knee });
    rbox(0.14, 0.09, 0.26, 0.05, mShoes, 0, -SH + 0.022, -0.035, { parent: knee });
    mesh(new THREE.SphereGeometry(0.07, 16, 10), mShoes, 0, -SH + 0.015, -0.16, { parent: knee, sc: [0.95, 0.6, 1.0] });
    rbox(0.148, 0.03, 0.11, 0.015, mSole, 0, -SH - 0.012, -0.16, { parent: knee });
    for (let i = 0; i < 3; i++) box(0.065, 0.006, 0.009, mSock, 0, -SH + 0.062, -0.125 + i * 0.038, { parent: knee, cast: false });
    return { thigh, knee };
  };
  const L = mkLeg(1), R = mkLeg(-1);
  rbox(0.355, 0.20, 0.235, 0.075, mPants, 0, HIP + 0.03, 0, { parent: g });
  rbox(0.365, 0.044, 0.245, 0.018, mDark, 0, HIP + 0.115, 0, { parent: g, cast: false });
  box(0.055, 0.035, 0.012, mBuckle, 0, HIP + 0.115, -0.128, { parent: g, cast: false });

  const torso = new THREE.Group(); torso.position.set(0, HIP + 0.10, 0); g.add(torso);
  mesh(new THREE.CapsuleGeometry(0.155, 0.19, 6, 18), mShirt, 0, 0.26, 0, { parent: torso, sc: [1.25, 0.95, 0.74] });
  mesh(new THREE.TorusGeometry(0.066, 0.014, 6, 18), mCuff, 0, 0.495, 0, { parent: torso, rx: Math.PI / 2, cast: false });
  rbox(0.085, 0.125, 0.03, 0.02, mDark, 0, 0.415, -0.098, { parent: torso, cast: false });
  for (const sx of [-1, 1]) {
    rbox(0.10, 0.16, 0.025, 0.02, mCuff, sx * 0.12, 0.39, -0.10, { parent: torso, ry: sx * 0.15, cast: false });
    rbox(0.075, 0.055, 0.02, 0.012, mShirtDk, sx * 0.12, 0.18, -0.115, { parent: torso, cast: false });
  }
  box(0.006, 0.35, 0.006, mShirtDk, 0, 0.24, -0.117, { parent: torso, cast: false });

  const mkArm = (sx) => {
    const arm = new THREE.Group(); arm.position.set(sx * 0.245, 0.43, 0); torso.add(arm);
    sph(0.075, mShirt, sx * 0.004, 0, 0, { parent: arm, sc: [1, 0.95, 1] });
    capsule(0.057, 0.16, mShirt, sx * 0.008, -0.15, 0, { parent: arm, seg: 14 });
    const elbow = new THREE.Group(); elbow.position.set(0, -0.30, 0); arm.add(elbow);
    sph(0.054, mShirt, 0, 0, 0, { parent: elbow, sc: [1, 0.88, 0.95], cast: false });
    capsule(0.048, 0.16, mShirt, sx * 0.006, -0.14, 0, { parent: elbow, seg: 14 });
    mesh(new THREE.TorusGeometry(0.05, 0.012, 5, 16), mCuff, sx * 0.006, -0.258, 0, { parent: elbow, rx: Math.PI / 2, cast: false });
    const hand = new THREE.Group(); hand.position.set(0, -0.285, 0); elbow.add(hand);
    sph(0.045, mSkin, sx * 0.004, -0.048, 0, { parent: hand, sc: [0.92, 1.02, 1.0], cast: false });
    for (let i = 0; i < 4; i++) capsule(0.0105, 0.032, mSkin, -0.028 + i * 0.019, -0.095, -0.009, { parent: hand, cast: false, seg: 8, cap: 4 });
    capsule(0.012, 0.036, mSkinDk, sx * 0.046, -0.053, -0.016, { parent: hand, rz: sx * 0.35, cast: false, seg: 8, cap: 4 });
    arm.rotation.z = sx * 0.07;
    return { arm, elbow, hand };
  };
  const AL = mkArm(1), AR = mkArm(-1);

  const neck = cyl(0.05, 0.06, 0.11, mSkin, 0, 0.53, 0, { parent: torso, seg: 14 });
  const head = new THREE.Group(); head.position.set(0, 0.65, 0); torso.add(head);
  mesh(new THREE.SphereGeometry(0.105, 24, 18), mSkin, 0, 0.02, 0, { parent: head, sc: [0.96, 1.12, 0.96] });
  sph(0.075, mSkin, 0, -0.07, -0.006, { parent: head, sc: [0.92, 0.8, 0.94], cast: false });
  for (const sx of [-1, 1]) {
    sph(0.032, mSkinDk, sx * 0.102, -0.012, 0.002, { parent: head, sc: [0.55, 1.0, 0.8], cast: false });
    sph(0.024, mWhite, sx * 0.052, 0.027, -0.096, { parent: head, sc: [1.0, 0.76, 0.55], cast: false });
    sph(0.011, mDark, sx * 0.052, 0.027, -0.109, { parent: head, sc: [1, 1, 0.65], cast: false });
    sph(0.004, mWhite, sx * 0.048, 0.032, -0.115, { parent: head, ws: 8, hs: 6, cast: false });
    rbox(0.05, 0.012, 0.014, mHair, sx * 0.052, 0.06, -0.096, { parent: head, ry: sx * -0.12, cast: false });
  }
  sph(0.018, mSkinDk, 0, -0.012, -0.109, { parent: head, sc: [0.8, 1.15, 0.75], cast: false });
  rbox(0.058, 0.012, 0.014, mLip, 0, -0.062, -0.099, { parent: head, cast: false });
  // hair volume, cap, swept fringe and sideburns
  mesh(new THREE.SphereGeometry(0.112, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), mHair, 0, 0.045, 0, { parent: head, cast: false });
  mesh(new THREE.SphereGeometry(0.108, 18, 14), mHair, 0, 0.025, 0.035, { parent: head, sc: [1.0, 1.02, 0.95], cast: false });
  rbox(0.18, 0.045, 0.06, 0.025, mHair, 0, 0.095, -0.088, { parent: head, rx: 0.1, cast: false });
  for (const sx of [-1, 1]) rbox(0.03, 0.10, 0.08, 0.02, mHair, sx * 0.101, 0.03, 0.01, { parent: head, cast: false });
  sph(1, mHairHi, 0.01, 0.14, -0.05, { parent: head, sc: [0.075, 0.032, 0.06], cast: false });

  const headphoneG = new THREE.Group(); head.add(headphoneG);
  {
    const hp = mat({ color: 0x17171c, roughness: 0.48 });
    const hpTrim = mat({ color: 0x353a46, roughness: 0.28, metalness: 0.55 });
    for (const sx of [-1, 1]) {
      cyl(0.047, 0.047, 0.038, hp, sx * 0.119, -0.008, 0, { rz: Math.PI / 2, parent: headphoneG, cast: false });
      cyl(0.037, 0.037, 0.042, hpTrim, sx * 0.134, -0.008, 0, { rz: Math.PI / 2, parent: headphoneG, cast: false });
    }
    mesh(new THREE.TorusGeometry(0.119, 0.012, 6, 22, Math.PI), hp, 0, 0.03, 0, { parent: headphoneG, cast: false });
  }
  const glassesG = new THREE.Group(); head.add(glassesG);
  for (const sx of [-1, 1]) {
    mesh(new THREE.TorusGeometry(0.027, 0.0035, 6, 18), mFrame, sx * 0.052, 0.027, -0.111, { parent: glassesG, cast: false });
    box(0.006, 0.006, 0.12, mFrame, sx * 0.079, 0.028, -0.06, { parent: glassesG, cast: false });
  }
  box(0.018, 0.004, 0.006, mFrame, 0, 0.03, -0.116, { parent: glassesG, cast: false });
  const capG = new THREE.Group(); head.add(capG);
  mesh(new THREE.SphereGeometry(0.116, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mShirtDk, 0, 0.055, 0, { parent: capG, sc: [1.03, 0.88, 1.03], cast: false });
  rbox(0.18, 0.014, 0.12, 0.04, mShirtDk, 0, 0.04, -0.14, { parent: capG, rx: 0.1, cast: false });
  sph(0.012, mShirtDk, 0, 0.16, 0, { parent: capG, ws: 10, hs: 8, cast: false });
  headphoneG.visible = !!opt.headphones;
  glassesG.visible = !!opt.glasses;
  capG.visible = !!opt.cap;

  g.rotation.order = 'YXZ';
  g.userData.parts = { legL: L.thigh, legR: R.thigh, kneeL: L.knee, kneeR: R.knee, armL: AL.arm, armR: AR.arm, forearmL: AL.elbow, forearmR: AR.elbow, handL: AL.hand, handR: AR.hand, torso, head, neck };
  g.userData.lookKit = { mSkin, mSkinDk, mShirt, mShirtDk, mCuff, mPants, mPantsDk, mShoes, mHair, mHairHi, headphones: headphoneG, glasses: glassesG, cap: capG };
  g.userData.hideHead = () => { head.visible = false; neck.visible = false; };
  g.userData.setHeadVisible = (v) => { head.visible = !!v; neck.visible = !!v; };
  g.castShadow = true;
  // Keep small facial/clothing details out of the shadow pass; only the major forms cast (rbox/mesh default).
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  return g;
}

function applyCharacterLook(g, look) {
  const K = g.userData.lookKit; if (!K) return;
  const L = look || {};
  const skin = L.skin ?? 0xd7a07e, shirt = L.shirt ?? 0x3b6ea8, pants = L.pants ?? 0x23252e, shoes = L.shoes ?? 0x14151a, hair = L.hair ?? 0x2a1c14;
  K.mSkin.color.setHex(skin);
  K.mSkinDk.color.setHex(new THREE.Color(skin).multiplyScalar(0.80).getHex());
  K.mShirt.color.setHex(shirt);
  K.mShirtDk.color.setHex(new THREE.Color(shirt).multiplyScalar(0.66).getHex());
  K.mCuff.color.setHex(new THREE.Color(shirt).multiplyScalar(0.78).getHex());
  K.mPants.color.setHex(pants);
  K.mPantsDk.color.setHex(new THREE.Color(pants).multiplyScalar(0.68).getHex());
  K.mShoes.color.setHex(shoes);
  K.mHair.color.setHex(hair);
  K.mHairHi.color.setHex(new THREE.Color(hair).offsetHSL(0.01, 0.05, 0.08).getHex());
  K.headphones.visible = !!L.headphones;
  K.glasses.visible = !!L.glasses;
  K.cap.visible = !!L.cap;
}

/* sets limb rotations for a pose; returns the vertical offset (to add to the character's floor y) */
function poseCharacter(g, s) {
  const P = g.userData.parts;
  let th = 0, sh = 0, ar = 0, far = 0.14, az = 0.075, dy = 0;
  const seated = !!s.seated, crouch = (s.crouch || 0) > 0.5, air = s.grounded === false && !seated && !crouch;
  const blocking = !!s.block;
  if (seated) { th = 1.42; sh = -1.36; ar = 0.95; far = 0.55; dy = -0.24; }
  else if (blocking) { th = 0.20; sh = -0.34; ar = 0.98; far = 1.22; az = 0.32; dy = -0.05; }
  else if (crouch) { th = 0.95; sh = -1.62; ar = 0.3; far = 0.85; dy = -0.36; }
  else if (air) { th = 0.45; sh = -0.7; ar = -0.45; far = 0.35; }
  const amp = Math.min(1, (s.v || 0) / 1.5), sw = amp * 0.6, asw = amp * 0.45, ph = s.phase || 0;
  const moving = !seated && !crouch && !air && !blocking;
  P.legL.rotation.x = th + (moving ? Math.sin(ph) * sw : 0);
  P.legR.rotation.x = th + (moving ? -Math.sin(ph) * sw : 0);
  P.kneeL.rotation.x = sh - (moving ? Math.max(0, Math.sin(ph)) * 0.6 : 0);
  P.kneeR.rotation.x = sh - (moving ? Math.max(0, -Math.sin(ph)) * 0.6 : 0);
  P.armL.rotation.x = ar + (moving ? -Math.sin(ph) * asw : 0);
  P.armR.rotation.x = ar + (moving ? Math.sin(ph) * asw : 0);
  P.armL.rotation.z = az; P.armR.rotation.z = -az;
  P.forearmL.rotation.x = far + (moving ? Math.max(0, -Math.sin(ph)) * 0.20 : 0);
  P.forearmR.rotation.x = far + (moving ? Math.max(0, Math.sin(ph)) * 0.20 : 0);
  P.handL.rotation.x = 0.12; P.handR.rotation.x = 0.12;
  P.torso.rotation.x = (seated ? -0.10 : Math.min(0.14, (s.v || 0) * 0.045)) - (blocking ? 0.04 : 0);
  P.torso.rotation.y = 0;
  P.head.rotation.x = -(P.torso.rotation.x) * 0.8;
  P.head.rotation.y = 0;
  return dy;
}

/* ---------- player look: saved locally and synced with the room ---------- */
const LOOK_COLOR_KEYS = ['skin', 'shirt', 'pants', 'shoes', 'hair'];
const DEFAULT_LOOK = { skin: 0xd7a07e, shirt: 0x3b6ea8, pants: 0x23252e, shoes: 0x14151a, hair: 0x2a1c14, headphones: false, glasses: false, cap: false };
function sanitizeLook(l) {
  const out = { ...DEFAULT_LOOK };
  if (!l || typeof l !== 'object') return out;
  for (const k of LOOK_COLOR_KEYS) if (typeof l[k] === 'number') out[k] = (l[k] >>> 0) & 0xffffff;
  for (const k of ['headphones', 'glasses', 'cap']) out[k] = !!l[k];
  return out;
}
function loadPlayerLook() {
  try { return sanitizeLook(JSON.parse(localStorage.getItem('room3d-look') || 'null')); }
  catch (e) { return { ...DEFAULT_LOOK }; }
}
const PLAYER_LOOK = loadPlayerLook();

/* ---------- your own body (hidden in first person; only shown by the third-person camera) ---------- */
const selfBody = makeCharacter(PLAYER_LOOK);
selfBody.userData.hideHead();
selfBodyReady = true;
selfBody.visible = false;   // first-person view uses only the view model; third-person toggles this body on
scene.add(selfBody);
const bodyShadowGeo = new THREE.PlaneGeometry(1.05, 1.05);
const bodyShadowMat = new THREE.MeshBasicMaterial({ map: shadowBlobTex, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
const selfShadow = new THREE.Mesh(bodyShadowGeo, bodyShadowMat);
selfShadow.rotation.x = -Math.PI / 2; selfShadow.renderOrder = 2; scene.add(selfShadow);

/* ---------- remote players + networking ---------- */
const MP = { peer: null, hostConn: null, conns: new Map(), isHost: false, code: '', myId: '', name: '', color: 0x3b6ea8, status: 'solo · offline', lastSend: 0, remotes: new Map(), autoJoinCode: '', autoJoinTries: 0,
  look: PLAYER_LOOK,
  voice: { enabled: false, stream: null, calls: new Map(), audios: new Map(), talking: false, wantTalk: false } };
const MP_PALETTE = [0x3b6ea8, 0xc0504d, 0x9bbb59, 0x8064a2, 0x4bacc6, 0xf79646, 0x2e8b57, 0xd16a9a];
const mpColor = id => MP_PALETTE[Math.abs([...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % MP_PALETTE.length];
const mpGenCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };

/* --- panel UI (lives above the start overlay so it is clickable before/after pointer lock) --- */
const mpEl = document.createElement('div'); mpEl.id = 'mp';
mpEl.innerHTML = `
  <div class="mp-h"><span class="mp-title">ROOM</span><span class="mp-h-r"><button id="mp-social-toggle" title="Show or hide chat and voice">SOCIAL ▾</button><span id="mp-dot" class="off"></span></span></div>
  <div class="mp-row"><button id="mp-host">Host</button><input id="mp-name" maxlength="12" placeholder="your name"></div>
  <div class="mp-row"><button id="mp-join">Join</button><input id="mp-code" maxlength="6" placeholder="CODE"></div>
  <div id="mp-status">solo · offline</div>
  <div class="mp-row"><input id="mp-link" readonly placeholder="invite link appears when hosting"><button id="mp-copy">Copy</button></div>
  <div class="mp-row"><button id="mp-customize" class="mp-half">CUSTOMIZE</button><button id="mp-quality" class="mp-half">QUALITY · ${QUALITY.high ? 'HIGH' : 'LOW'}</button></div>
  <button id="mp-landscape" class="mp-wide">FULLSCREEN · LANDSCAPE</button>
  <div id="mp-social">
    <div class="mp-row"><button id="mp-voice">Enable voice</button><span id="mp-voice-status">mic off</span></div>
    <div class="mp-row"><input id="mp-chat" maxlength="80" placeholder="say something…"><button id="mp-send">Say</button></div>
    <div id="mp-chatlog" aria-live="polite"></div>
  </div>`;
ui.appendChild(mpEl);
const mpStatus = (s) => {
  MP.status = s; $('#mp-status').textContent = s;
  const dot = $('#mp-dot'); dot.className = (MP.isHost || MP.hostConn) ? 'on' : 'off';
};
$('#mp-name').value = 'Player' + Math.floor(10 + Math.random() * 89);
$('#mp-host').addEventListener('click', e => { e.stopPropagation(); mpHost(); });
$('#mp-join').addEventListener('click', e => { e.stopPropagation(); mpJoin(); });
for (const id of ['#mp-name', '#mp-code']) $(id).addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') mpJoin(); });
$('#mp-copy').addEventListener('click', e => { e.stopPropagation(); mpCopyInvite(); });
$('#mp-customize').addEventListener('click', e => { e.stopPropagation(); if (typeof openCustomizer === 'function') openCustomizer(); });
$('#mp-quality').addEventListener('click', e => { e.stopPropagation(); applyQuality(!QUALITY.high); });
$('#mp-landscape').addEventListener('click', e => { e.stopPropagation(); if (typeof enterMobileLandscape === 'function') enterMobileLandscape(true); });
$('#mp-voice').addEventListener('click', e => { e.stopPropagation(); if (MP.voice.enabled) voiceDisable(); else voiceEnable(); });
$('#mp-send').addEventListener('click', e => { e.stopPropagation(); mpSendChat($('#mp-chat').value); });
$('#mp-chat').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') { e.preventDefault(); mpSendChat($('#mp-chat').value); }
  else if (e.key === 'Escape') { e.preventDefault(); $('#mp-chat').blur(); if (!IS_MOBILE && !playing) requestPlay(); }
});
$('#mp-social-toggle').addEventListener('click', e => {
  e.stopPropagation();
  const social = $('#mp-social'), collapsed = social.classList.toggle('collapsed');
  $('#mp-social-toggle').textContent = collapsed ? 'SOCIAL ▸' : 'SOCIAL ▾';
  $('#mp-social-toggle').setAttribute('aria-expanded', collapsed ? 'false' : 'true');
});
$('#mp-social-toggle').setAttribute('aria-expanded', 'true');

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

/* ---------- invite links, chat bubbles and chat UI ---------- */
function mpInviteLink(code) {
  if (!code) return '';
  const base = new URL('./', location.href).href;
  const local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname);
  if (local) return base + (location.protocol === 'file:' ? 'index.html' : '') + '?room=' + code;
  return base + code;   // GitHub Pages: /dist/CODE is handled by the root 404.html redirect
}
function mpCopyInvite() {
  const inp = $('#mp-link');
  const link = inp.value || (MP.code ? mpInviteLink(MP.code) : '');
  if (!link) { mpStatus('host or join a room first'); return; }
  const fallback = () => {
    try { inp.focus(); inp.select(); document.execCommand('copy'); mpStatus('invite link copied'); }
    catch (e) { mpStatus('copy failed — select the link'); }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(() => mpStatus('invite link copied'), fallback);
  else fallback();
}
function openChatPanel() { const el = $('#mp-chat'); if (el) { el.focus(); el.select(); } }
function makeChatBubble(text) {
  const W = 512, H = 176;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.font = '600 29px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const words = String(text).split(/\s+/), maxW = 438; let lines = [], line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > 3) { lines = lines.slice(0, 3); lines[2] = lines[2].slice(0, Math.max(0, lines[2].length - 1)) + '…'; }
  const bx = 12, by = 10, bw = W - 24, bh = H - 34;
  g.fillStyle = 'rgba(255,255,255,.94)'; g.strokeStyle = 'rgba(15,12,20,.38)'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(bx, by, bw, bh, 30); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(W / 2 - 17, by + bh - 2); g.lineTo(W / 2 + 17, by + bh - 2); g.lineTo(W / 2, H - 3); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#15131b';
  const lineH = 35, ty0 = by + bh / 2 - (lines.length * lineH) / 2 + lineH / 2 - 2;
  lines.forEach((ln, i) => g.fillText(ln, W / 2, ty0 + i * lineH));
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: true, fog: false }));
  sp.scale.set(1.06, 0.365, 1);
  return sp;
}
let selfChatSprite = null, selfChatUntil = 0;
function mpShowChat(d) {
  const text = String(d && d.text || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!text) return;
  const id = d.i || '';
  if (id === MP.myId) {
    if (selfChatSprite) selfBody.remove(selfChatSprite);
    selfChatSprite = makeChatBubble(text); selfChatSprite.position.set(0, 2.34, 0); selfBody.add(selfChatSprite);
    selfChatUntil = totalT + 5;

  } else {
    const r = MP.remotes.get(id);
    if (!r) return;
    if (r.chatSprite) r.char.remove(r.chatSprite);
    r.chatSprite = makeChatBubble(text); r.chatSprite.position.set(0, 2.44, 0); r.char.add(r.chatSprite);
    r.chatUntil = totalT + 5;
  }
  const log = $('#mp-chatlog');
  if (log) {
    const line = document.createElement('div');
    line.textContent = String(d.n || 'Player').slice(0, 12) + ': ' + text;
    log.appendChild(line);
    while (log.children.length > 4) log.removeChild(log.firstChild);
  }
}
function mpSendChat(text) {
  const clean = String(text || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!clean) return;
  if (!mpNetActive()) { mpStatus('join a room to chat'); return; }
  const msg = { t: 'chat', i: MP.myId, n: MP.name, text: clean };
  if (MP.isHost) mpRelay(msg, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  mpShowChat(msg);
  $('#mp-chat').value = '';
}
function mpCodeFromUrl() {
  const q = QS.get('room') || QS.get('code') || QS.get('r');
  if (q && /^[A-Z0-9]{4,6}$/i.test(q.trim())) return q.trim().toUpperCase();
  const hash = (location.hash || '').replace(/^#\/?/, '').replace(/^room=/i, '');
  if (/^[A-Z0-9]{4,6}$/i.test(hash)) return hash.toUpperCase();
  const parts = location.pathname.split('/').filter(Boolean);
  const last = parts[parts.length - 1] || '';
  if (/^[A-Z0-9]{4,6}$/i.test(last) && !/^(dist|room3d|html|index|room)$/i.test(last)) return last.toUpperCase();
  return '';
}

function mpRemoveRemote(id) {
  const r = MP.remotes.get(id); if (!r) return;
  if (r.chatSprite) { if (r.chatSprite.material.map) r.chatSprite.material.map.dispose(); r.chatSprite.material.dispose(); }
  if (typeof voiceDropRemote === 'function') voiceDropRemote(id);
  scene.remove(r.char); if (r.shadow) scene.remove(r.shadow); MP.remotes.delete(id);
}
function mpClearRemotes() { [...MP.remotes.keys()].forEach(mpRemoveRemote); }

/* ---------- proximity voice (WebRTC audio via PeerJS calls, push-to-talk) ---------- */
function mpVoiceStatus(s) {
  MP.voiceStatus = s;
  const el = $('#mp-voice-status'); if (el) el.textContent = s;
  const btn = $('#mp-voice'); if (btn) btn.textContent = MP.voice.enabled ? 'Disable voice' : 'Enable voice';
}
function voiceRemoveAudio(id) {
  const a = MP.voice.audios.get(id); if (!a) return;
  try { a.audio.pause(); } catch (e) { }
  try { a.audio.srcObject = null; } catch (e) { }
  if (a.audio.parentNode) a.audio.parentNode.removeChild(a.audio);
  MP.voice.audios.delete(id);
}
function voiceDropRemote(id) {
  const call = MP.voice.calls.get(id);
  if (call) { try { call.close(); } catch (e) { } MP.voice.calls.delete(id); }
  voiceRemoveAudio(id);
}
function voiceUpdateAudio(id) {
  const a = MP.voice.audios.get(id); if (!a) return;
  const r = MP.remotes.get(id);
  if (!r) { a.audio.volume = 0; return; }
  const d = Math.hypot(r.cur.x - player.x, r.cur.y - player.y, r.cur.z - player.z);
  const near = 1.2, far = 7.0;
  const v = clamp(1 - (d - near) / (far - near), 0, 1);
  a.audio.volume = v * v * (3 - 2 * v) * 0.9;
}
function voiceAttach(id, stream) {
  let a = MP.voice.audios.get(id);
  if (!a) {
    const audio = new Audio();
    audio.autoplay = true; audio.playsInline = true; audio.setAttribute('playsinline', '');
    audio.volume = 0; document.body.appendChild(audio);
    a = { audio, stream }; MP.voice.audios.set(id, a);
  } else {
    a.stream = stream;
  }
  a.audio.srcObject = stream;
  const p = a.audio.play();
  if (p && p.catch) p.catch(() => mpVoiceStatus('tap the game to allow voice audio'));
  voiceUpdateAudio(id);
}
function voiceBindCall(call, id) {
  const v = MP.voice;
  v.calls.set(id, call);
  call.on('stream', s => voiceAttach(id, s));
  call.on('close', () => { if (v.calls.get(id) === call) { v.calls.delete(id); voiceRemoveAudio(id); } });
  call.on('error', () => { if (v.calls.get(id) === call) { v.calls.delete(id); voiceRemoveAudio(id); } });
}
function voiceCall(id) {
  const v = MP.voice;
  if (!v.enabled || !v.stream || !MP.peer || !id || id === MP.myId || v.calls.has(id)) return;
  let call; try { call = MP.peer.call(id, v.stream); } catch (e) { return; }
  if (!call) return;
  voiceBindCall(call, id);
}
function mpVoiceIncoming(call) {
  const v = MP.voice;
  if (!v.enabled || !v.stream || !call.peer) { try { call.close(); } catch (e) { } return; }
  if (v.calls.has(call.peer)) { try { call.close(); } catch (e) { } return; }
  try { call.answer(v.stream); } catch (e) { try { call.close(); } catch (err) { } return; }
  voiceBindCall(call, call.peer);
}
function voiceApplyTalk() {
  const v = MP.voice;
  v.talking = v.enabled && v.wantTalk;
  if (v.stream) v.stream.getAudioTracks().forEach(t => t.enabled = v.talking);
  if (v.enabled) mpVoiceStatus(v.talking ? 'talking · proximity' : 'voice on · hold B / TALK');
}
function voiceSendAnnounce(on) {
  const m = { t: 'voice', i: MP.myId, n: MP.name, on: on ? 1 : 0 };
  if (MP.isHost) mpRelay(m, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(m); } catch (e) { } }
}
async function voiceEnable() {
  const v = MP.voice;
  if (v.enabled) return true;
  if (!mpNetActive()) { mpVoiceStatus('join a room first'); v.wantTalk = false; return false; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { mpVoiceStatus('microphone unsupported'); v.wantTalk = false; return false; }
  mpVoiceStatus('requesting microphone…');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    if (!mpNetActive()) { stream.getTracks().forEach(t => t.stop()); mpVoiceStatus('join a room first'); v.wantTalk = false; return false; }
    v.stream = stream; v.enabled = true;
    voiceApplyTalk();
    voiceSendAnnounce(true);
    for (const id of MP.remotes.keys()) if (MP.myId && MP.myId < id) voiceCall(id);
    return true;
  } catch (err) {
    v.enabled = false; v.stream = null; v.wantTalk = false;
    mpVoiceStatus(err && err.name === 'NotAllowedError' ? 'microphone permission denied' : 'microphone unavailable');
    return false;
  }
}
function voiceDisable() {
  const v = MP.voice;
  if (v.enabled) voiceSendAnnounce(false);
  v.enabled = false; v.wantTalk = false; v.talking = false;
  v.calls.forEach(call => { try { call.close(); } catch (e) { } }); v.calls.clear();
  [...v.audios.keys()].forEach(voiceRemoveAudio);
  if (v.stream) { v.stream.getTracks().forEach(t => t.stop()); v.stream = null; }
  mpVoiceStatus('mic off');
}
function voiceTalk(on) {
  const v = MP.voice;
  v.wantTalk = !!on;
  if (on && !v.enabled) { voiceEnable(); return; }
  voiceApplyTalk();
}

function mpRelay(d, except) {
  MP.conns.forEach(cn => { if (cn !== except && cn.open) { try { cn.send(d); } catch (e) { } } });
}
function mpOnData(d, c) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'chat') {
    if (MP.isHost) {
      if (c && c.peer) d.i = c.peer;
      const rem = d.i ? MP.remotes.get(d.i) : null;
      if (rem) d.n = rem.name;
      mpRelay(d, c);
    }
    if (d.i !== MP.myId) mpShowChat(d);
    return;
  }
  if (d.t === 'voice') {
    if (MP.isHost) mpRelay(d, c);
    if (d.on && MP.voice.enabled && d.i && MP.myId < d.i) voiceCall(d.i);
    return;
  }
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
  MP.autoJoinCode = ''; MP.autoJoinTries = 0;
  MP.code = mpGenCode(); MP.isHost = true; MP.name = ($('#mp-name').value || 'Host').slice(0, 12);
  try { MP.peer = new Peer('room3d-' + MP.code, { debug: 0 }); } catch (e) { MP.isHost = false; mpStatus('WebRTC unavailable'); return; }
  mpStatus('connecting to lobby…');
  MP.peer.on('open', id => {
    MP.myId = id; MP.color = mpColor(id); $('#mp-code').value = MP.code;
    $('#mp-link').value = mpInviteLink(MP.code);
    mpStatus('HOST · room ' + MP.code + ' · share the link or code');
  });
  MP.peer.on('connection', c => mpAddConn(c));
  MP.peer.on('call', mpVoiceIncoming);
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
  if (!/^[A-Z0-9]{4,6}$/.test(code)) { mpStatus('enter a 4–6 character room code'); return; }
  if (MP.autoJoinCode && code !== MP.autoJoinCode) { MP.autoJoinCode = ''; MP.autoJoinTries = 0; }
  mpLeave(true);
  MP.code = code; MP.isHost = false; MP.name = ($('#mp-name').value || 'Guest').slice(0, 12);
  MP.peer = new Peer({ debug: 0 });
  mpStatus('connecting to room ' + code + '…');
  MP.peer.on('open', id => {
    MP.myId = id; MP.color = mpColor(id);
    const c = MP.peer.connect('room3d-' + code, { reliable: true });
    MP.hostConn = c; mpAddConn(c);
    c.on('open', () => {
      mpStatus('connected · room ' + code);
      if (MP.autoJoinCode === code) { MP.autoJoinCode = ''; MP.autoJoinTries = 0; }
    });
  });
  MP.peer.on('call', mpVoiceIncoming);
  MP.peer.on('error', e => {
    if (e.type === 'peer-unavailable') {
      mpStatus('no room "' + code + '" — check the code');
      if (MP.autoJoinCode === code && MP.autoJoinTries < 3) {
        MP.autoJoinTries++;
        setTimeout(() => { if (MP.autoJoinCode === code && !MP.isHost) mpJoin(); }, 2500);
      }
    }
    else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') mpStatus('lobby unreachable (offline?)');
    else mpStatus('connection error: ' + e.type);
  });
  MP.peer.on('disconnected', () => { try { MP.peer.reconnect(); } catch (e) { } });
}
function mpLeave(silent) {
  if (MP.voice && (MP.voice.enabled || MP.voice.stream)) voiceDisable();
  const bye = { t: 'bye', i: MP.myId };
  try { if (MP.hostConn && MP.hostConn.open) MP.hostConn.send(bye); } catch (e) { }
  if (MP.isHost) { MP.conns.forEach(c => { try { if (c.open) c.send(bye); } catch (e) { } try { c.close(); } catch (e) { } }); }
  try { if (MP.peer) MP.peer.destroy(); } catch (e) { }
  MP.conns.forEach((c) => { try { c.close(); } catch (e) { } });
  MP.conns.clear(); MP.peer = null; MP.hostConn = null; MP.isHost = false; MP.code = ''; MP.myId = '';
  const link = $('#mp-link'); if (link) link.value = '';
  mpClearRemotes();
  if (!silent) mpStatus('solo · offline'); else mpStatus('solo · offline');
}
addEventListener('beforeunload', () => { try { mpLeave(true); } catch (e) { } });

function mpUpdateRemote(d) {
  let r = MP.remotes.get(d.i);
  if (!r) {
    const lk = d.lk ? sanitizeLook(d.lk) : { ...DEFAULT_LOOK, shirt: d.c || mpColor(d.i) };
    const ch = makeCharacter(lk);
    const tag = makeNameTag(d.n || 'Player'); tag.position.set(0, 2.05, 0); ch.add(tag);
    scene.add(ch);
    const shadow = new THREE.Mesh(bodyShadowGeo, bodyShadowMat); shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 2; scene.add(shadow);
    r = { char: ch, tag, shadow, lookSig: JSON.stringify(lk), cur: { x: d.x, y: d.y || 0, z: d.z, yaw: d.yaw || 0, se: d.se || 0, cr: d.cr || 0, v: 0, g: d.g !== 0 }, tgt: null, phase: 0, seen: 0, name: d.n, color: d.c || 0x3b6ea8, curAc: 0, curHc: 0, wpnKey: '\u0000', atk: null, flinch: 0, dead: false, deathK: 0, handItem: null };
    MP.remotes.set(d.i, r);
    if (MP.voice.enabled && MP.myId && MP.myId < d.i) voiceCall(d.i);
  }
  r.tgt = { x: d.x, y: d.y || 0, z: d.z, yaw: d.yaw || 0, se: d.se || 0, cr: d.cr || 0, v: d.v || 0, g: d.g !== 0,
    hp: d.hp === undefined ? 100 : d.hp, dead: !!d.d, w: d.w || '', ac: d.ac || 0, ak: d.ak || 'light', hc: d.hc || 0,
    bl: d.bl ? 1 : 0, rl: d.rl ? 1 : 0, am: d.am || 0, pt: d.pt || 0, lk: d.lk ? sanitizeLook(d.lk) : null };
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
    t: 's', i: MP.myId, n: MP.name, c: MP.color, lk: PLAYER_LOOK,
    x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2),
    yaw: +player.yaw.toFixed(2), se: seated ? 1 : 0, cr: +crouchAmt.toFixed(2), v: +sp.toFixed(2), g: player.onGround ? 1 : 0
  };
  if (typeof FIGHT !== 'undefined') {
    msg.hp = Math.round(FIGHT.hp); msg.d = FIGHT.dead ? 1 : 0; msg.w = FIGHT.wpn; msg.am = FIGHT.ammo || 0;
    msg.pt = +player.pitch.toFixed(2);
    msg.ac = FIGHT.atk.ac; msg.ak = FIGHT.atk.action || FIGHT.atk.kind || 'light'; msg.hc = FIGHT.hitCount;
  }
  if (typeof MOVE !== 'undefined') { msg.bl = MOVE.blocking ? 1 : 0; msg.rl = MOVE.rollT > 0 ? 1 : 0; }
  if (MP.isHost) mpRelay(msg, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
}

/* ---------- per-frame hook: own body + remote avatar interpolation + net send ---------- */
frameHooks.push((dt) => {
  // own body: only animate and draw it in third person. First person is the view model only.
  if (thirdPerson) {
    let e = 0;
    if (sitBlend > 0.001) e = sitBlend * sitBlend * (3 - 2 * sitBlend);
    const bx = player.x + (SIT.x - player.x) * e, bz = player.z + (SIT.z - player.z) * e;
    const bv = Math.hypot(player.vx, player.vz);
    const dy = poseCharacter(selfBody, { v: bv, phase: player.bob * 1.6, seated: sitBlend > 0.5, crouch: crouchAmt, grounded: player.onGround, block: MOVE.blocking });
    selfBody.position.set(bx, yVis + dy, bz);
    selfBody.rotation.y = player.yaw;
    selfBody.rotation.z = MOVE.rollT > 0 ? Math.sin((1 - MOVE.rollT / 0.42) * Math.PI) * 0.55 : 0;
    selfShadow.visible = selfBody.visible;
    const sy = supportAt(player.x, player.z);
    selfShadow.position.set(player.x, sy + 0.014, player.z);
  } else {
    selfShadow.visible = false;
  }

  // remote avatars
  if (MP.remotes.size) {
    const k = 1 - Math.exp(-dt * 12);
    MP.remotes.forEach((r, id) => {
      if (totalT - r.seen > 8) { mpRemoveRemote(id); return; }
      const c = r.cur, t = r.tgt || c;
      if (t.lk) {
        const sig = JSON.stringify(t.lk);
        if (sig !== r.lookSig) { r.lookSig = sig; applyCharacterLook(r.char, t.lk); }
      }
      c.x += (t.x - c.x) * k; c.y += (t.y - c.y) * k; c.z += (t.z - c.z) * k;
      let d = t.yaw - c.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      c.yaw += d * k;
      c.se += ((t.se ? 1 : 0) - c.se) * k; c.cr += (t.cr - c.cr) * k; c.v += (t.v - c.v) * k; c.g = t.g;
      r.phase += dt * (4.5 + c.v * 3.4);
      const rdy = poseCharacter(r.char, { v: c.v, phase: r.phase, seated: c.se > 0.5 && !t.dead, crouch: c.cr, grounded: c.g, block: !!t.bl });
      const RP = r.char.userData.parts;
      // weapon in the right hand
      const wk = t.w || '';
      if (wk !== r.wpnKey) {
        r.wpnKey = wk;
        if (r.handItem) { RP.handR.remove(r.handItem); r.handItem = null; }
        if (wk && typeof makeWeapon === 'function' && typeof WEAPONS !== 'undefined' && WEAPONS[wk]) {
          r.handItem = makeWeapon(wk);
          r.handItem.position.set(0.0, -0.05, -0.02); r.handItem.rotation.set(wk === 'gun' ? -2.78 : -1.18, 0, 0.12); r.handItem.scale.setScalar(0.9);
          RP.handR.add(r.handItem);
        }
      }
      // attack swing trigger
      if ((t.ac || 0) !== r.curAc) {
        r.curAc = t.ac || 0;
        const action = t.ak || 'light';
        const spec = (typeof attackSpec === 'function') ? attackSpec(t.w || '', action) : null;
        r.atk = { t: 0, dur: spec ? spec.dur : 0.34, action, weapon: t.w || '', spec };
      }
      if ((t.hc || 0) !== r.curHc) { r.curHc = t.hc || 0; r.flinch = 0.36; }
      r.dead = !!t.dead;
      if (r.atk) {
        r.atk.t += dt; const k = Math.min(1, r.atk.t / r.atk.dur);
        if (!r.dead) {
          if (r.atk.action === 'kick') {
            const kk = k < 0.22 ? -0.5 * (k / 0.22) : k < 0.52 ? -0.5 + 2.7 * ((k - 0.22) / 0.30) : 2.2 * (1 - (k - 0.52) / 0.48);
            RP.legR.rotation.x = kk; RP.kneeR.rotation.x = -0.08 - Math.max(0, kk) * 0.28;
            RP.torso.rotation.x = -0.16 * Math.sin(k * Math.PI);
            RP.armL.rotation.x = -0.55 * Math.sin(k * Math.PI);
            RP.armR.rotation.x = 0.55 * Math.sin(k * Math.PI);
          } else if (r.atk.weapon === 'gun') {
            const rec = k < 0.18 ? (k / 0.18) : Math.max(0, 1 - (k - 0.18) / 0.82);
            RP.armR.rotation.x = 1.15 - 0.10 * rec; RP.armR.rotation.z = -0.10;
            RP.forearmR.rotation.x = 0.10 - 0.04 * rec;
            RP.torso.rotation.y = -0.10; RP.head.rotation.x = -0.05;
            if (!r.atk.shot && r.atk.t >= ((r.atk.spec && r.atk.spec.hitT) || 0.08)) {
              r.atk.shot = true;
              if (typeof remoteGunShot === 'function') remoteGunShot(r, t, r.atk.spec || {});
            }
          } else {
            const sw = k < 0.28 ? -0.65 * (k / 0.28) : k < 0.52 ? -0.65 + 3.1 * ((k - 0.28) / 0.24) : 2.45 * (1 - (k - 0.52) / 0.48);
            RP.armR.rotation.x = sw; RP.armR.rotation.z = -0.05 - 0.28 * Math.sin(k * Math.PI);
            RP.forearmR.rotation.x = 0.35 + 0.55 * Math.sin(k * Math.PI);
            RP.torso.rotation.y = -0.32 * Math.sin(Math.min(1, k * 1.35) * Math.PI);
            RP.armL.rotation.x = 0.35 * Math.sin(k * Math.PI);
          }
        }
        if (k >= 1) { r.atk = null; RP.torso.rotation.y = 0; }
      }
      // held gun: keep the right arm pointed forward between shots
      if (!r.dead && !t.bl && !r.atk && t.w === 'gun') {
        RP.armR.rotation.x = 1.15; RP.armR.rotation.z = -0.10; RP.forearmR.rotation.x = 0.10;
        RP.torso.rotation.y = -0.10; RP.head.rotation.x = -0.05;
      }
      if (r.flinch > 0) { r.flinch = Math.max(0, r.flinch - dt); const f = r.flinch / 0.36; if (!r.dead) { RP.torso.rotation.x -= 0.4 * f; RP.head.rotation.x += 0.3 * f; } }
      // roll lean
      r.char.rotation.z += ((t.rl ? 0.55 : 0) - r.char.rotation.z) * (1 - Math.exp(-dt * 16));
      // fall over when dead, get back up on the next round
      r.deathK = Math.min(1, Math.max(0, (r.deathK || 0) + (r.dead ? dt * 3.2 : -dt * 6)));
      const dk = r.deathK * r.deathK * (3 - 2 * r.deathK);
      r.char.rotation.x = 1.45 * dk;
      r.char.position.set(c.x, c.y + rdy * (1 - dk) + 0.09 * dk, c.z);
      r.char.rotation.y = c.yaw;
      if (r.shadow) r.shadow.position.set(c.x, supportAt(c.x, c.z) + 0.014, c.z);
    });
  }

  // chat bubble lifetimes + proximity voice volume
  if (selfChatSprite) {
    const left = selfChatUntil - totalT;
    if (left <= 0) {
      selfBody.remove(selfChatSprite);
      if (selfChatSprite.material.map) selfChatSprite.material.map.dispose();
      selfChatSprite.material.dispose(); selfChatSprite = null;
    } else selfChatSprite.material.opacity = Math.min(1, left / 0.5);
  }
  MP.remotes.forEach(r => {
    if (!r.chatSprite) return;
    const left = (r.chatUntil || 0) - totalT;
    if (left <= 0) {
      r.char.remove(r.chatSprite);
      if (r.chatSprite.material.map) r.chatSprite.material.map.dispose();
      r.chatSprite.material.dispose(); r.chatSprite = null;
    } else r.chatSprite.material.opacity = Math.min(1, left / 0.5);
  });
  if (MP.voice.audios.size) MP.voice.audios.forEach((a, id) => voiceUpdateAudio(id));

  // net send at ~15 Hz
  if (mpNetActive() && totalT - MP.lastSend > 0.066) { MP.lastSend = totalT; mpSendState(); }
});

mpVoiceStatus('mic off');
function mpBeginAutoJoin() {
  const code = mpCodeFromUrl();
  if (!code) return;
  MP.autoJoinCode = code; MP.autoJoinTries = 0;
  $('#mp-code').value = code;
  const note = $('#overlay .note');
  if (note) note.textContent = 'auto-joining room ' + code + (IS_MOBILE ? ' · tap to enter' : '');
  setTimeout(() => { if (!MP.isHost && !mpNetActive() && MP.autoJoinCode === code) mpJoin(); }, 900);
}
mpBeginAutoJoin();

window.__mp = {
  host: mpHost, join: mpJoin, leave: mpLeave, autoJoin: mpCodeFromUrl,
  voice: { enable: voiceEnable, disable: voiceDisable, talk: voiceTalk },
  chat: mpSendChat,
  state: () => ({ isHost: MP.isHost, code: MP.code, myId: MP.myId, name: MP.name, conns: MP.conns.size, remotes: [...MP.remotes.keys()], status: MP.status, autoJoin: MP.autoJoinCode, voice: { enabled: MP.voice.enabled, talking: MP.voice.talking, calls: MP.voice.calls.size, audios: MP.voice.audios.size } }),
  remotes: MP.remotes, MP, sendNow: mpSendState, addTestRemote: mpUpdateRemote
};
