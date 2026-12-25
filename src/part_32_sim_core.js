/* PART 32 — BREAK THE SIMULATION: white-void room, colossal grey aliens in starfield space, floating Jazzy, REALITY.CABLE + glass-door crack trigger */
(() => {
  'use strict';
  const W = window, $s = (id) => document.getElementById(id);
  const SMOOTH = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const S = {
    phase: 'off', t: 0, phaseT: 0, locked: false, role: 0, switched: false, switched2: false,
    hits: 0, crackPulse: 0, crackCd: 0, promptOn: false, audioOk: false,
    saved: null, colSaved: null, simCols: null, propVis: null, fanVis: undefined,
    envSaved: null, houseLights: null, houseDimmed: false,
    // huge pure-white void box (far apart walls, no shadows)
    bx1: -36, bx2: 36, bz1: -30, bz2: 38, bh: 34, spawnX: 0, spawnZ: 11.2,
    pedX: 0, pedZ: 6.2, dogX: 2.75, dogZ: 5.05, seamX: -3.70, seamY: 0.46, seamZ: 4.6,
    // cutscene + cable state
    cutActive: false, cutDone: false, cutT: 0, lidLift: 0, cutShrug: 0, cutSpace: false,
    cableUnlocked: false, plugK: 0, spaceOn: false,
    camFromX: 0, camFromY: 1.62, camFromZ: 11.2, cutCamK: 0,
    // cable memory minigame state
    mgActive: false, mgRound: 0, mgSize: 5, mgPhase: 'idle', mgPattern: [], mgInput: [], mgTimer: 0, mgWrong: -1, mgLives: 3,
    mgCursorHeld: false, mgSbxPrev: false, mgModalPrev: false
  };
  // fixed cinematic view for the alien cutscene + prewarm (two colossal greys framed in the open starfield)
  const CUT_CAM = { x: 0, y: 2.05, z: 19.6, tx: 0, ty: 90, tz: -4 };
  W.__sim = { S };
  const R = (W.__sim.R = {
    simG: null, spaceG: null, stars: null, starPts: null, lid: null, lidG: null, aliens: [], alienBase: [],
    alienMouths: [], hand: null, ped: null, plug: null, socketGlow: null, screenCanvas: null, screenTex: null,
    simDogG: null, simDogNPC: null, simDogBaseY: 1.5, simDogYaw: 0, simDogFallback: null,
    simAmb: null, simSun: null, simFill: null, lights: [], audio: null,
    crackMat: null, crackTex: null, crackCanvas: null, crackSegs: [], crackMatches: [],
    greySkin: null, mouthMat: null, whiteM: null, sampleAliens: null
  });

  /* ---------------- small helpers ---------------- */
  function labelTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  function sMesh(geo, mat, x, y, z, parent) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = false; m.receiveShadow = false; (parent || R.simG).add(m); return m;
  }
  function sMat(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.9, metalness: 0.02 }, o || {})); }
  function sBasic(color, o) { return new THREE.MeshBasicMaterial(Object.assign({ color: color, toneMapped: false }, o || {})); }

  function drawPedScreen() {
    if (!R.screenCanvas || !R.screenTex) return;
    const c = R.screenCanvas, x = c.getContext('2d'), w = c.width, h = c.height;
    x.fillStyle = '#05080c'; x.fillRect(0, 0, w, h);
    const ok = S.cableUnlocked;
    x.strokeStyle = ok ? '#4dff9e' : '#19e0ff'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20);
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.font = 'bold 38px Consolas, monospace';
    x.fillStyle = ok ? '#8dffbe' : '#7df3ff';
    x.fillText(ok ? 'ERROR CLEARED' : 'ERROR 0x0000SIM', 32, 76);
    x.font = 'bold 30px Consolas, monospace';
    x.fillStyle = ok ? '#8dffbe' : '#ff5b7a';
    x.fillText(ok ? 'REALITY.CABLE: READY' : 'REALITY.CABLE: LOCKED', 32, 132);
    x.font = 'bold 26px Consolas, monospace';
    x.fillStyle = '#9ff7c8';
    x.fillText(ok ? '> plug in to reboot' : '> look up', 32, 190);
    if (ok) x.fillText('> reality restored', 32, 232);
    x.fillStyle = '#ffd75e';
    x.fillText('_', 32 + ((Date.now() / 400 | 0) % 2) * 18, 292);
    try { R.screenTex.needsUpdate = true; } catch (e) { }
  }

  /* ---------------- starfield sky ---------------- */
  function buildSpace(g) {
    const spaceG = new THREE.Group(); spaceG.visible = false; g.add(spaceG); R.spaceG = spaceG;
    const starTex = labelTex(1024, 512, (x, w, h) => {
      x.fillStyle = '#010206'; x.fillRect(0, 0, w, h);
      // faint nebula wash
      const neb = x.createRadialGradient(w * 0.72, h * 0.30, 12, w * 0.72, h * 0.30, w * 0.46);
      neb.addColorStop(0, 'rgba(38,52,116,.18)'); neb.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = neb; x.fillRect(0, 0, w, h);
      const neb2 = x.createRadialGradient(w * 0.2, h * 0.68, 8, w * 0.2, h * 0.68, w * 0.38);
      neb2.addColorStop(0, 'rgba(76,36,108,.14)'); neb2.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = neb2; x.fillRect(0, 0, w, h);
      let sd = 7771;
      const rnd = () => { sd = (Math.imul(sd, 1664525) + 1013904223) | 0; return ((sd >>> 8) & 0xffffff) / 0x1000000; };
      for (let i = 0; i < 1100; i++) {
        const px = rnd() * w, py = rnd() * h, sr = 0.4 + rnd() * rnd() * 2.2;
        const tint = rnd();
        x.fillStyle = tint < 0.12 ? 'rgba(180,210,255,.96)' : (tint < 0.22 ? 'rgba(255,226,194,.92)' : 'rgba(255,255,255,.94)');
        x.globalAlpha = 0.35 + rnd() * 0.65;
        x.beginPath(); x.arc(px, py, sr, 0, 6.2832); x.fill();
        if (sr > 1.5) { x.globalAlpha = 0.22; x.beginPath(); x.arc(px, py, sr * 3.2, 0, 6.2832); x.fill(); }
      }
      x.globalAlpha = 1;
    });
    try { starTex.encoding = THREE.sRGBEncoding; } catch (e) { }
    starTex.wrapS = starTex.wrapT = THREE.RepeatWrapping;
    const skyM = new THREE.MeshBasicMaterial({ map: starTex, side: THREE.BackSide, toneMapped: false, fog: false, depthWrite: false });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 40, 24), skyM);
    sky.position.set(0, 12, 4); sky.renderOrder = -10; sky.frustumCulled = false; spaceG.add(sky); R.stars = sky;
    // sparse parallax point stars above the box
    {
      const N = 1000, pos = new Float32Array(N * 3); let sd = 99173;
      const rnd = () => { sd = (Math.imul(sd, 1664525) + 1013904223) | 0; return ((sd >>> 8) & 0xffffff) / 0x1000000; };
      for (let i = 0; i < N; i++) {
        const a = rnd() * 6.2832, b = 0.12 + rnd() * 1.3, r = 110 + rnd() * 120;
        pos[i * 3] = Math.cos(a) * Math.cos(b) * r;
        pos[i * 3 + 1] = 24 + Math.sin(b) * r * 0.8;
        pos[i * 3 + 2] = 4 + Math.sin(a) * Math.cos(b) * r;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pm = new THREE.PointsMaterial({ color: 0xffffff, size: 1.15, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
      const pts = new THREE.Points(geo, pm); pts.frustumCulled = false; spaceG.add(pts); R.starPts = pts;
    }
  }

  /* ---------------- colossal grey aliens (~20x, classic greys) ---------------- */
  function buildGreyModel(mats, headTarget, dirX, dirZ, scale, opts) {
    const A = new THREE.Group();
    const core = new THREE.Group(); A.add(core); A.userData.core = core;
    const add = (geo, mat, x, y, z, o) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
      if (o) {
        if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
        if (o.sc) m.scale.set(o.sc[0], o.sc[1], o.sc[2]);
      }
      m.castShadow = false; m.receiveShadow = false; ((o && o.parent) || core).add(m); return m;
    };
    const skin = mats.skin, shade = mats.shade, eyeM = mats.eye, glintM = mats.glint, mouthM = mats.mouth;
    /* slim torso + narrow chest/shoulders + pelvis */
    add(new THREE.SphereGeometry(0.52, 18, 14), skin, 0, 1.45, 0, { sc: [0.78, 1.22, 0.60] });
    add(new THREE.SphereGeometry(0.46, 16, 12), skin, 0, 2.04, 0, { sc: [0.92, 0.80, 0.64] });
    add(new THREE.CylinderGeometry(0.16, 0.25, 0.72, 14), shade, 0, 0.95, 0);
    add(new THREE.SphereGeometry(0.27, 14, 10), skin, 0, 0.55, 0, { sc: [1.0, 0.8, 0.75] });
    for (let i = 0; i < 3; i++) {
      const r = add(new THREE.TorusGeometry(0.30 - i * 0.02, 0.018, 6, 20), shade, 0, 1.48 + i * 0.17, 0.01, { rx: Math.PI / 2 });
      r.scale.set(0.78, 0.58, 1);
    }
    /* long thin neck + elongated cranium */
    const neck = new THREE.Group(); neck.position.set(0, 2.42, 0); core.add(neck); A.userData.neck = neck;
    add(new THREE.CylinderGeometry(0.075, 0.10, 0.95, 12), skin, 0, 0.46, 0, { parent: neck });
    const head = new THREE.Group(); head.position.set(0, 0.96, 0.02); neck.add(head); A.userData.head = head;
    const hpts = [[0.001, -0.64], [0.11, -0.60], [0.19, -0.48], [0.28, -0.28], [0.37, -0.06], [0.45, 0.19], [0.47, 0.40], [0.40, 0.58], [0.26, 0.70], [0.001, 0.77]];
    const hm = add(new THREE.LatheGeometry(hpts.map(p => new THREE.Vector2(p[0], p[1])), 24), skin, 0, 0.06, 0, { parent: head });
    hm.scale.set(0.88, 1, 1.05);
    // cheek/brow contours
    add(new THREE.SphereGeometry(0.28, 14, 10), skin, 0, 0.23, 0.22, { parent: head, sc: [1.0, 0.28, 0.46] });
    add(new THREE.SphereGeometry(0.20, 12, 10), skin, 0, -0.38, 0.18, { parent: head, sc: [1.0, 0.62, 0.72] });
    // tiny nose slits
    add(new THREE.SphereGeometry(0.026, 8, 6), shade, -0.045, -0.11, 0.445, { parent: head, sc: [0.7, 1.25, 0.5] });
    add(new THREE.SphereGeometry(0.026, 8, 6), shade, 0.045, -0.11, 0.445, { parent: head, sc: [0.7, 1.25, 0.5] });
    // mouth slit (animated open/close while talking)
    const mouth = add(new THREE.SphereGeometry(0.10, 12, 8), mouthM, 0, -0.30, 0.37, { parent: head, sc: [1.0, 0.16, 0.35] });
    A.userData.mouth = mouth;
    // huge glossy black almond eyes, angled \ / with small white glints
    for (const sx of [-1, 1]) {
      const eg = new THREE.Group(); eg.position.set(sx * 0.215, 0.075, 0.345); eg.rotation.set(-0.16, sx * 0.34, sx * -0.52); head.add(eg);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.205, 22, 16), eyeM); eye.scale.set(1.38, 0.62, 0.34); eg.add(eye);
      const lid = new THREE.Mesh(new THREE.TorusGeometry(0.208, 0.017, 8, 24), shade); lid.rotation.x = Math.PI / 2; lid.scale.set(1.38, 0.62, 1); lid.position.z = -0.024; eg.add(lid);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), glintM); gl.position.set(sx * -0.085, 0.06, 0.076); gl.scale.set(1.5, 0.72, 0.4); eg.add(gl);
    }
    /* long arms with elbow + hand + 3 long fingers + thumb (for reaching and shrugging) */
    A.userData.arms = [];
    for (const sx of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(sx * 0.52, 2.08, 0); core.add(sh);
      add(new THREE.SphereGeometry(0.17, 12, 10), skin, 0, 0, 0, { parent: sh });
      add(new THREE.CapsuleGeometry(0.085, 0.92, 5, 12), skin, 0, -0.50, 0, { parent: sh });
      const el = new THREE.Group(); el.position.set(0, -1.00, 0); sh.add(el);
      add(new THREE.SphereGeometry(0.092, 12, 9), skin, 0, 0, 0, { parent: el });
      add(new THREE.CapsuleGeometry(0.07, 0.94, 5, 12), skin, 0, -0.50, 0.02, { parent: el });
      const hd = new THREE.Group(); hd.position.set(0, -1.00, 0.03); el.add(hd);
      add(new THREE.SphereGeometry(0.12, 12, 9), skin, 0, 0, 0, { parent: hd, sc: [0.85, 1.1, 0.55] });
      for (let f = -1; f <= 1; f++) {
        const fg = new THREE.Group(); fg.position.set(f * 0.052, -0.10, 0); fg.rotation.z = f * 0.2; fg.rotation.x = -0.08; hd.add(fg);
        add(new THREE.CapsuleGeometry(0.025, 0.24, 4, 8), skin, 0, -0.14, 0, { parent: fg });
        add(new THREE.CapsuleGeometry(0.019, 0.22, 4, 8), skin, 0, -0.36, 0.01, { parent: fg });
      }
      const th = new THREE.Group(); th.position.set(sx * 0.085, -0.03, 0.01); th.rotation.z = sx * 0.85; hd.add(th);
      add(new THREE.CapsuleGeometry(0.027, 0.24, 4, 8), skin, 0, -0.14, 0, { parent: th });
      A.userData.arms.push({ sh: sh, el: el, hand: hd, side: sx });
    }
    /* long thin legs trailing behind in space */
    for (const sx of [-1, 1]) {
      add(new THREE.CapsuleGeometry(0.10, 1.10, 5, 12), skin, sx * 0.20, 0.0, 0);
      add(new THREE.SphereGeometry(0.10, 10, 8), shade, sx * 0.20, -0.66, 0);
      add(new THREE.CapsuleGeometry(0.078, 1.12, 5, 12), skin, sx * 0.20, -1.28, 0.01);
      add(new THREE.SphereGeometry(0.11, 10, 8), skin, sx * 0.20, -1.92, 0.06, { sc: [0.8, 0.5, 1.5] });
    }
    /* upright alien (body +Y up, face +Z toward the box); the caller places + yaws it outside the box walls */
    const arms = A.userData.arms;
    for (const a of arms) {
      a.sh.rotation.x = 0.04; a.sh.rotation.z = a.side * 0.08;
      a.el.rotation.x = -0.14; a.hand.rotation.z = a.side * 0.12;
    }
    A.scale.setScalar(scale);
    A.userData.base = { px: 0, py: 0, pz: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
    A.userData.headPitch = 0.84;
    A.userData.headBase = { rx: 0.84, ry: 0.0, rz: 0.0 };
    A.frustumCulled = false; core.traverse(o => { o.frustumCulled = false; });
    return A;
  }
  /* place an upright colossal alien with its head centre at headPos; it yaws to face the camera/room and pitches
     its head down to peer inside. All aliens sit deep outside the room footprint (z < -30) and are kept clear of
     the walls during every hover/observe/shrug pose. */
  function placeUprightAlien(A, headPos, yaw, headPitch, scale) {
    const s = scale || 20;
    A.rotation.set(0, yaw, 0);
    A.scale.setScalar(s);
    const off = new THREE.Vector3(0, 3.48, 0.06).applyEuler(new THREE.Euler(0, yaw, 0)).multiplyScalar(s);
    A.position.set(headPos[0] - off.x, headPos[1] - off.y, headPos[2] - off.z);
    A.userData.headPitch = headPitch;
    if (A.userData.head) A.userData.head.rotation.set(headPitch, 0, 0);
    A.userData.base = { px: A.position.x, py: A.position.y, pz: A.position.z, qx: A.quaternion.x, qy: A.quaternion.y, qz: A.quaternion.z, qw: A.quaternion.w };
    A.updateMatrixWorld(true);
    return A;
  }

  /* Place EXACTLY TWO colossal greys, camera-aligned in the open starfield. The cutscene camera now looks
     steeply up (space fills the whole frame), so these giants hang close overhead as huge busts: their whole
     heads, necks, shoulders, chests and upper arms are inside the frame, facing the camera, with nothing
     (lid, hand, ceiling, walls) in front of them once the lid lifts away. */
  function layoutAliens() {
    const camPos = new THREE.Vector3(CUT_CAM.x, CUT_CAM.y, CUT_CAM.z);
    const dyT = CUT_CAM.ty - CUT_CAM.y, dzT = CUT_CAM.z - CUT_CAM.tz;
    const lenT = Math.hypot(dyT, dzT) || 1;
    const sinP = dyT / lenT, cosP = dzT / lenT;
    const f = new THREE.Vector3(0, sinP, -cosP);        // camera forward
    const u = new THREE.Vector3(0, cosP, sinP);         // camera up
    const right = new THREE.Vector3(1, 0, 0);
    const fovDeg = (typeof camera !== 'undefined' && camera.fov) ? camera.fov : 72;
    const tanV = Math.tan(THREE.MathUtils.degToRad(Math.max(30, Math.min(100, fovDeg)) * 0.5));
    const aspect = Math.max(0.45, (typeof camera !== 'undefined' && camera.aspect) ? camera.aspect : 1.777);
    const D = 120;                                      // distance along camera forward (parallel to screen plane)
    const headCenterY = 3.505;                          // model-space head centre (~24% of the body height from top)
    // 0.62 NDC-y per model unit => head height ~0.87 NDC (44% of screen height) ? colossal close-up busts.
    let unitY = 0.62;
    // On narrow screens shrink slightly so both giant heads still fit fully inside the frame.
    unitY = Math.min(unitY, (0.49 * aspect) / 0.47);
    const s = unitY * D * tanV;
    const headNdcY = 0.38;                              // heads sit upper-centre, tops ~0.81 NDC (safe top margin)
    const ndcX = 0.44;
    const U = headNdcY * D * tanV;
    const Sx = ndcX * D * tanV * aspect;
    // local X -> screen right, local Y (body axis) -> screen up, local Z (face) -> straight toward the camera
    const q0 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, u, f.clone().multiplyScalar(-1)));
    const qTurn = new THREE.Quaternion();
    for (let i = 0; i < R.aliens.length; i++) {
      const a = R.aliens[i], ud = a.userData;
      const side = i === 0 ? -1 : 1;
      const q = q0.clone().multiply(qTurn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -side * 0.15));
      const headWorld = camPos.clone().addScaledVector(f, D).addScaledVector(u, U).addScaledVector(right, side * Sx);
      const headLocal = new THREE.Vector3(0, headCenterY * s, 0).applyQuaternion(q);
      a.position.copy(headWorld).sub(headLocal);
      a.quaternion.copy(q);
      a.scale.setScalar(s);
      a.userData.headPitch = 0.18;
      if (ud.head) ud.head.rotation.set(0.18, 0, 0);
      if (ud.mouth) ud.mouth.scale.set(1.0, 0.16, 0.35);
      if (ud.arms) for (const arm of ud.arms) { arm.sh.rotation.set(0.04, 0, arm.side * 0.08); arm.el.rotation.set(-0.14, 0, 0); arm.hand.rotation.set(0, 0, arm.side * 0.12); }
      if (ud.core) ud.core.rotation.set(0, 0, 0);
      ud.base = { px: a.position.x, py: a.position.y, pz: a.position.z, qx: a.quaternion.x, qy: a.quaternion.y, qz: a.quaternion.z, qw: a.quaternion.w };
      R.alienBase[i] = ud.base;
      a.updateMatrixWorld(true);
    }
    S.alienAspect = aspect;
  }

  /* ---------------- giant articulated alien hand that grips & lifts the lid ---------------- */
  function buildLiftHand(mats) {
    const G = new THREE.Group(); G.name = 'LiftHand';
    const skin = mats.skin, shade = mats.shade;
    const add = (geo, mat, x, y, z, o) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
      if (o) { if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz; if (o.sc) m.scale.set(o.sc[0], o.sc[1], o.sc[2]); }
      m.castShadow = false; m.receiveShadow = false; G.add(m); return m;
    };
    // palm (metres: ~3.4m wide, 1m thick) resting on the lid top
    add(new THREE.SphereGeometry(1.0, 22, 16), skin, 0, 0, 0, { sc: [1.7, 0.52, 1.6] });
    add(new THREE.SphereGeometry(0.5, 14, 10), shade, 0.45, -0.02, 0, { sc: [1.2, 0.5, 1.4] });
    // four massive fingers reaching +X then curling down over the lid edge
    for (let i = 0; i < 4; i++) {
      const z = -1.22 + i * 0.81;
      const fg = new THREE.Group(); fg.position.set(0.9, 0.04, z); G.add(fg);
      const base = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 2.3, 5, 12), skin);
      base.rotation.z = -Math.PI / 2; base.position.set(1.45, 0, 0); base.castShadow = false; fg.add(base);
      const kn = new THREE.Group(); kn.position.set(2.78, 0, 0); kn.rotation.z = -1.72; fg.add(kn);
      const mid = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 2.0, 5, 12), skin);
      mid.rotation.z = -Math.PI / 2; mid.position.set(1.24, 0, 0); mid.castShadow = false; kn.add(mid);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 10), shade);
      tip.position.set(2.5, 0, 0); tip.scale.set(1.0, 0.85, 0.95); tip.castShadow = false; kn.add(tip);
    }
    // thumb
    const th = new THREE.Group(); th.position.set(0.1, -0.05, -1.55); th.rotation.set(0.5, 0.3, 0.9); G.add(th);
    const tm = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 1.7, 5, 12), skin); tm.rotation.z = -Math.PI / 2; tm.position.set(1.05, 0, 0); tm.castShadow = false; th.add(tm);
    // giant forearm rising up into space
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.92, 11.5, 6, 16), skin);
    arm.position.set(-2.6, 6.6, -1.1); arm.rotation.z = 0.34; arm.castShadow = false; G.add(arm);
    const wrist = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 12), skin); wrist.position.set(-0.9, 0.5, -0.55); wrist.scale.set(1.2, 0.9, 1.1); wrist.castShadow = false; G.add(wrist);
    G.traverse(o => { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; });
    return G;
  }

  /* ---------------- build everything once ---------------- */
  function buildSim() {
    if (R.simG) return;
    const g = new THREE.Group(); g.visible = false; g.name = '__simRoom'; scene.add(g); R.simG = g;
    const V = S, Wd = V.bx2 - V.bx1, Dp = V.bz2 - V.bz1, cx = (V.bx1 + V.bx2) / 2, cz = (V.bz1 + V.bz2) / 2;

    /* ---- pure white seamless void: huge unlit white surfaces (no shading, no shadows, invisible corners) ---- */
    const whiteM = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
    R.whiteM = whiteM;
    const whiteS = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false, side: THREE.DoubleSide });
    const fl = sMesh(new THREE.PlaneGeometry(Wd + 120, Dp + 120), whiteM, cx, 0, cz); fl.rotation.x = -Math.PI / 2; fl.frustumCulled = false; fl.renderOrder = -2;
    const wN = sMesh(new THREE.PlaneGeometry(Wd + 120, V.bh + 8), whiteS, cx, V.bh / 2, V.bz1); wN.frustumCulled = false;
    const wS = sMesh(new THREE.PlaneGeometry(Wd + 120, V.bh + 8), whiteS, cx, V.bh / 2, V.bz2); wS.frustumCulled = false;
    const wW = sMesh(new THREE.PlaneGeometry(Dp + 120, V.bh + 8), whiteS, V.bx1, V.bh / 2, cz); wW.rotation.y = Math.PI / 2; wW.frustumCulled = false;
    const wE = sMesh(new THREE.PlaneGeometry(Dp + 120, V.bh + 8), whiteS, V.bx2, V.bh / 2, cz); wE.rotation.y = -Math.PI / 2; wE.frustumCulled = false;

    /* ---- black starfield space + colossal greys outside above the lid ---- */
    buildSpace(g);
    const lin = (h) => new THREE.Color(h).convertSRGBToLinear();
    const mats = {
      skin: new THREE.MeshStandardMaterial({ color: lin(0x9aa3b2), roughness: 0.48, metalness: 0.06, emissive: lin(0x2a303c), emissiveIntensity: 0.85, envMapIntensity: 0.5 }),
      shade: new THREE.MeshStandardMaterial({ color: lin(0x666f7f), roughness: 0.6, metalness: 0.04, emissive: lin(0x161b24), emissiveIntensity: 0.7, envMapIntensity: 0.4 }),
      eye: new THREE.MeshPhysicalMaterial({ color: 0x010206, roughness: 0.03, metalness: 0.1, clearcoat: 1.0, clearcoatRoughness: 0.025, envMapIntensity: 2.2 }),
      glint: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.96 }),
      mouth: new THREE.MeshBasicMaterial({ color: 0x14171d, toneMapped: false })
    };
    R.greySkin = mats.skin; R.mouthMat = mats.mouth;
    // EXACTLY TWO colossal upright greys ? the camera-aligned layout puts each whole body in the open starfield,
    // side by side, facing the cutscene camera, well above every wall/ceiling/lid surface.
    R.aliens = []; R.alienBase = [];
    for (let ai = 0; ai < 2; ai++) {
      const a = buildGreyModel(mats, null, 0, 0, 16, null);
      R.spaceG.add(a);
      R.aliens.push(a); R.alienBase.push(a.userData.base);
    }
    layoutAliens();
    // the hand is parented to the lid so it travels with it
    /* ---- the giant white lid (closed = seamless ceiling; lifted by the giant hand to reveal starfield space) ---- */
    const lidG = new THREE.Group(); lidG.position.set(cx, V.bh, cz); g.add(lidG); R.lidG = lidG; R.lid = lidG;
    const lidSlab = new THREE.Mesh(new THREE.BoxGeometry(Wd + 0.8, 1.1, Dp + 0.8), whiteM);
    lidSlab.position.y = 0.55; lidSlab.castShadow = false; lidSlab.receiveShadow = false; lidSlab.frustumCulled = false; lidG.add(lidSlab);
    // faint underside rim lip so the lid reads as a solid slab once lifted against space
    const rimM = new THREE.MeshBasicMaterial({ color: 0xf1f4f8, toneMapped: false, fog: false });
    const rimT = new THREE.Mesh(new THREE.BoxGeometry(Wd + 1.0, 0.22, 0.9), rimM); rimT.position.set(0, -0.08, -(Dp / 2 + 0.02)); lidG.add(rimT);
    const rimB = new THREE.Mesh(new THREE.BoxGeometry(Wd + 1.0, 0.22, 0.9), rimM); rimB.position.set(0, -0.08, (Dp / 2 + 0.02)); lidG.add(rimB);
    const rimL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, Dp + 1.0), rimM); rimL.position.set(-(Wd / 2 + 0.02), -0.08, 0); lidG.add(rimL);
    const rimR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, Dp + 1.0), rimM); rimR.position.set((Wd / 2 + 0.02), -0.08, 0); lidG.add(rimR);
    for (const o of [rimT, rimB, rimL, rimR]) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; }
    const hand = buildLiftHand(mats);
    hand.position.set(cx + (Wd / 2) - 9.2, 2.45, cz - 1.2);
    hand.scale.setScalar(2.5);
    hand.visible = false; lidG.add(hand); R.hand = hand;

    /* ---- pedestal terminal + REALITY.CABLE ---- */
    const ped = new THREE.Group(); ped.position.set(V.pedX, 0, V.pedZ); g.add(ped); R.ped = ped;
    const pedM = sMat(0xfafafa, { roughness: 0.42 }); const dark = sMat(0x111318, { roughness: 0.35, metalness: 0.4 });
    sMesh(new THREE.CylinderGeometry(0.34, 0.44, 0.16, 24), pedM, 0, 0.08, 0, ped);
    sMesh(new THREE.CylinderGeometry(0.19, 0.25, 0.78, 18), pedM, 0, 0.55, 0, ped);
    sMesh(new THREE.TorusGeometry(0.27, 0.025, 8, 24), sBasic(0xbfeaff), 0, 0.17, 0, ped).rotation.x = Math.PI / 2;
    const screenC = document.createElement('canvas'); screenC.width = 512; screenC.height = 340; R.screenCanvas = screenC;
    const scrTex = new THREE.CanvasTexture(screenC); try { scrTex.encoding = THREE.sRGBEncoding; } catch (e) { }
    R.screenTex = scrTex;
    sMesh(new THREE.BoxGeometry(0.64, 0.46, 0.2), dark, 0, 1.12, 0, ped).rotation.x = -0.42;
    const scr = sMesh(new THREE.PlaneGeometry(0.54, 0.36), new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false }), 0, 1.16, 0.115, ped); scr.rotation.x = -0.42;
    const lblTex = labelTex(512, 120, (x, w, h) => {
      x.fillStyle = 'rgba(8,10,14,.82)'; x.fillRect(0, 0, w, h); x.strokeStyle = '#19e0ff'; x.lineWidth = 6; x.strokeRect(4, 4, w - 8, h - 8);
      x.font = '900 52px Consolas, monospace'; x.fillStyle = '#b9f7ff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = '#19e0ff'; x.shadowBlur = 18;
      x.fillText('REALITY.CABLE', w / 2, h / 2 + 4);
    });
    sMesh(new THREE.PlaneGeometry(1.42, 0.34), new THREE.MeshBasicMaterial({ map: lblTex, transparent: true, toneMapped: false, side: THREE.DoubleSide }), 0, 1.9, 0.02, ped);
    sMesh(new THREE.BoxGeometry(0.2, 0.14, 0.06), dark, 0.12, 0.86, 0.235, ped);
    R.socketGlow = sMesh(new THREE.PlaneGeometry(0.15, 0.09), sBasic(0xff2b55), 0.12, 0.86, 0.268, ped);
    const plug = new THREE.Group(); plug.position.set(0.42, 0.72, 0.36); ped.add(plug); R.plug = plug;
    const plugM = sMat(0x1a1d24, { roughness: 0.4, metalness: 0.5 });
    sMesh(new THREE.BoxGeometry(0.14, 0.11, 0.16), plugM, 0, 0, 0, plug);
    sMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.09, 8), sMat(0xd9d9de, { metalness: 0.9, roughness: 0.2 }), -0.035, 0, -0.1, plug).rotation.x = Math.PI / 2;
    sMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.09, 8), sMat(0xd9d9de, { metalness: 0.9, roughness: 0.2 }), 0.035, 0, -0.1, plug).rotation.x = Math.PI / 2;
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.06), new THREE.Vector3(0.12, -0.22, 0.2), new THREE.Vector3(0.1, -0.52, 0.34),
      new THREE.Vector3(-0.12, -0.56, 0.42), new THREE.Vector3(-0.32, -0.3, 0.3), new THREE.Vector3(-0.3, 0.02, 0.2)
    ]);
    sMesh(new THREE.TubeGeometry(cableCurve, 28, 0.022, 8, false), sBasic(0x19e0ff), 0, 0, 0, plug);
    R.plugHome = { x: 0.42, y: 0.72, z: 0.36 };

    /* ---- stationary floating Jazzy (real GLB costume; primitive fallback) ---- */
    const dogG = new THREE.Group();
    const ddx = S.spawnX - S.dogX, ddz = S.spawnZ - S.dogZ;
    const dyaw = Math.atan2(-ddx, -ddz);
    dogG.position.set(S.dogX, R.simDogBaseY, S.dogZ); dogG.rotation.y = dyaw;
    g.add(dogG); R.simDogG = dogG; R.simDogYaw = dyaw;
    let dogOk = false;
    try {
      if (typeof chBuildJazzyNPC === 'function') {
        const npc = chBuildJazzyNPC({ scale: 1.12, name: 'SimJazzy', cast: false });
        if (npc && npc.root) { dogG.add(npc.root); R.simDogNPC = npc; dogOk = true; }
      }
    } catch (e) { dogOk = false; }
    if (!dogOk) {
      const fb = new THREE.Group(); R.simDogFallback = fb; dogG.add(fb);
      const fur = sMat(0x6d3a1f, { roughness: 0.85 }), furL = sMat(0xa66a3a, { roughness: 0.85 }), dk = sMat(0x101014, { roughness: 0.4 });
      sMesh(new THREE.SphereGeometry(0.3, 16, 12), fur, 0, 0.5, 0, fb).scale.set(0.72, 0.8, 1.15);
      sMesh(new THREE.SphereGeometry(0.24, 16, 12), fur, 0, 0.84, 0.22, fb);
      sMesh(new THREE.SphereGeometry(0.15, 14, 10), furL, 0, 0.79, 0.4, fb).scale.set(1, 0.75, 1.1);
      sMesh(new THREE.SphereGeometry(0.05, 10, 8), dk, 0, 0.82, 0.55, fb);
      for (const sx of [-1, 1]) {
        sMesh(new THREE.SphereGeometry(0.09, 10, 8), fur, sx * 0.19, 0.99, 0.17, fb).scale.set(0.5, 1.2, 0.8);
        sMesh(new THREE.SphereGeometry(0.048, 10, 8), dk, sx * 0.1, 0.9, 0.42, fb);
      }
      for (const sx of [-1, 1]) for (const sz of [0.16, -0.18]) sMesh(new THREE.CylinderGeometry(0.06, 0.055, 0.34, 10), fur, sx * 0.16, 0.17, sz, fb);
    }
    drawPedScreen();
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  }

  /* ---------------- lights (always in scene; intensity only) ---------------- */
  function buildLights() {
    if (R.simAmb) return;
    R.simAmb = new THREE.AmbientLight(0xffffff, 0); scene.add(R.simAmb);
    R.simSun = new THREE.DirectionalLight(0xffffff, 0); R.simSun.position.set(-8, 30, 18); scene.add(R.simSun);
    R.simFill = new THREE.PointLight(0xffffff, 0, 48, 1); R.simFill.position.set(0, 3.2, 9.5); scene.add(R.simFill);
    // dedicated cool key light aimed from the camera side so the two colossal greys read clearly against black space
    R.simAlienKey = new THREE.DirectionalLight(0xe8f0ff, 0); R.simAlienKey.position.set(0, 30, 90);
    R.simAlienKey.target.position.set(0, 105, -45); scene.add(R.simAlienKey); scene.add(R.simAlienKey.target);
    R.lights = [R.simAmb, R.simSun, R.simFill, R.simAlienKey];
  }

  /* ---------------- audio nodes (prebuilt, quiet & ear-safe: low sines/triangles only) ---------------- */
  function simAudio() {
    if (R.audio && R.audio.ctx) return R.audio;
    let ctx = null; try { ctx = (typeof audioCtx === 'function') ? audioCtx() : null; } catch (e) { ctx = null; }
    if (!ctx) return null;
    const master = (typeof AUDIO !== 'undefined' && AUDIO && AUDIO.master) ? AUDIO.master : ctx.destination;
    const A = { ctx: ctx, master: master, n: {} };
    const G = (v) => { const g = ctx.createGain(); g.gain.value = v == null ? 0 : v; g.connect(master); return g; };
    const osc = (type, f, gain, dest) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = gain; o.connect(g); g.connect(dest); o.start(); return o;
    };
    // soft low room hum (well-filtered, quiet)
    A.n.humG = G(0);
    const humLP = ctx.createBiquadFilter(); humLP.type = 'lowpass'; humLP.frequency.value = 190; humLP.Q.value = 0.5; humLP.connect(A.n.humG);
    osc('sine', 54, 0.55, humLP); osc('sine', 108, 0.22, humLP);
    // low alien-space drone
    A.n.droneG = G(0);
    const drLP = ctx.createBiquadFilter(); drLP.type = 'lowpass'; drLP.frequency.value = 140; drLP.Q.value = 0.5; drLP.connect(A.n.droneG);
    osc('sine', 38, 0.6, drLP); osc('triangle', 57, 0.2, drLP);
    // lid rumble: brown noise lowpassed (smooth, no hiss)
    A.n.lidG = G(0);
    const lidLP = ctx.createBiquadFilter(); lidLP.type = 'lowpass'; lidLP.frequency.value = 105; lidLP.Q.value = 0.4; lidLP.connect(A.n.lidG);
    try {
      const len = Math.floor(ctx.sampleRate * 2.4), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.0; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(lidLP); src.start();
    } catch (e) { }
    // gentle cable-ready confirmation chime (reuses a tiny gain bus; triggered on unlock)
    R.audio = A; S.audioOk = true; return A;
  }
  function simSet(key, v, tc) {
    const A = R.audio; if (!A || !A.n[key]) return;
    try { const p = A.n[key].gain, t = A.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(Math.max(0, v || 0), t, tc == null ? 0.05 : tc); } catch (e) { }
  }
  function simStopLoops(tc) {
    for (const k in (R.audio ? R.audio.n : {})) simSet(k, 0, tc == null ? 0.12 : tc);
  }
  /* one low humming "alien word": soft hoots made of low sines + triangles through lowpass/bandpass, quiet */
  function simHoot(who, when, dur, f0, f1) {
    const A = R.audio; if (!A || !A.ctx) return;
    try {
      const ctx = A.ctx, t0 = ctx.currentTime + Math.max(0, when || 0);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.095, t0 + Math.min(0.10, dur * 0.32));
      g.gain.setValueAtTime(0.075, t0 + Math.max(0.11, dur * 0.72));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      g.connect(A.master);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.9; lp.connect(g);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 230 + (Math.abs(f0) % 70); bp.Q.value = 2.4;
      const bpg = ctx.createGain(); bpg.gain.value = 0.45; bp.connect(bpg); bpg.connect(g);
      const voices = [[1, 0.55, 'sine'], [2, 0.16, 'triangle'], [1.5, 0.08, 'sine']];
      for (const vv of voices) {
        const o = ctx.createOscillator(); o.type = vv[2];
        const fo = (who ? 1.27 : 0.84) * vv[0];
        o.frequency.setValueAtTime(f0 * fo, t0);
        o.frequency.linearRampToValueAtTime(f1 * fo, t0 + dur * 0.55);
        o.frequency.linearRampToValueAtTime((f0 * 0.94) * fo, t0 + dur);
        const vib = ctx.createOscillator(); vib.type = 'sine'; vib.frequency.value = 4.6 + (who ? 0.5 : 0);
        const vg = ctx.createGain(); vg.gain.value = 2.4 * vv[0]; vib.connect(vg); vg.connect(o.frequency);
        vib.start(t0); vib.stop(t0 + dur + 0.06);
        const og = ctx.createGain(); og.gain.value = vv[1]; o.connect(og); og.connect(lp); og.connect(bp);
        o.start(t0); o.stop(t0 + dur + 0.06);
      }
      setTimeout(() => { try { g.disconnect(); lp.disconnect(); bp.disconnect(); bpg.disconnect(); } catch (e) { } }, Math.max(500, ((when || 0) + dur + 0.6) * 1000));
    } catch (e) { }
  }
  /* low-pitched alien conversation (alternating two speakers, gentle hooting hums) */
  function simAlienConversation(delay) {
    const d = R.audio; if (!d) return;
    const at = delay || 0;
    // alien 1 asks (lower)
    simHoot(0, at + 0.00, 0.22, 78, 88);
    simHoot(0, at + 0.28, 0.16, 92, 100);
    simHoot(0, at + 0.50, 0.34, 74, 82);
    // alien 2 replies (higher)
    simHoot(1, at + 1.12, 0.26, 96, 108);
    simHoot(1, at + 1.44, 0.18, 110, 118);
    simHoot(1, at + 1.68, 0.40, 90, 102);
    // alien 1 mutters agreement
    simHoot(0, at + 2.42, 0.20, 80, 90);
    simHoot(0, at + 2.68, 0.55, 72, 78);
    // both shrug: low "humph" from alien 2
    simHoot(1, at + 3.38, 0.48, 84, 74);
  }
  /* gentle cable-ready confirm (short, very quiet) */
  function simReadyChime() {
    const A = R.audio; if (!A || !A.ctx) return;
    try {
      const ctx = A.ctx, t0 = ctx.currentTime;
      [392, 523.25, 659.25].forEach((f, i) => {
        const o = ctx.createOscillator(); o.type = 'sine'; const st = t0 + i * 0.11;
        o.frequency.value = f;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.026, st + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.42);
        o.connect(g); g.connect(A.master); o.start(st); o.stop(st + 0.48);
      });
    } catch (e) { }
  }
  /* plug-in reboot tone: gentle, low-passed, QUIET, and only 3 seconds long */
  function simQuietPlugSfx() {
    const A = R.audio; if (!A || !A.ctx) return;
    try {
      const ctx = A.ctx, t0 = ctx.currentTime;
      const out = ctx.createGain(); out.gain.value = 1; out.connect(A.master);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(200, t0); lp.frequency.linearRampToValueAtTime(460, t0 + 1.5); lp.frequency.linearRampToValueAtTime(220, t0 + 3.0); lp.Q.value = 0.5;
      lp.connect(out);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(0.036, t0 + 0.40);
      env.gain.setValueAtTime(0.036, t0 + 2.15);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.0);
      env.connect(lp);
      const tones = [[98, 0], [147, 0.05], [196, 0.10], [196, 0.15]];
      for (const tn of tones) {
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(tn[0], t0 + tn[1]);
        o.frequency.linearRampToValueAtTime(tn[0] * 1.05, t0 + 3.0);
        const g = ctx.createGain(); g.gain.value = 0.4; o.connect(g); g.connect(env);
        o.start(t0 + tn[1]); o.stop(t0 + 3.02);
      }
      for (let i = 0; i < 3; i++) {
        const st = t0 + 0.55 + i * 0.45;
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(294 + i * 98, st); o.frequency.exponentialRampToValueAtTime(392 + i * 98, st + 0.2);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.024, st + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.28);
        o.connect(g); g.connect(A.master); o.start(st); o.stop(st + 0.34);
      }
      setTimeout(() => { try { out.disconnect(); lp.disconnect(); env.disconnect(); } catch (e) { } }, 3500);
    } catch (e) { }
  }

  /* ================================================================================================
     GLASS-DOOR TRIGGER + SIM EVENT DRIVER
     Hit the living-room sliding glass door 5 times: the glass cracks progressively with glowing cracks.
     The 5th hit shatters it and pulls the player into a huge pure-white void room. Looking up plays the
     alien cutscene (giant grey aliens in black starfield space; one giant hand lifts the lid off, they
     observe, talk in low humming alien language, shrug and put the lid back) which unlocks REALITY.CABLE.
     Plugging the cable reboots you back to the living room.
     ================================================================================================ */
  const FLASH = document.createElement('div');
  FLASH.id = 'sim-flash';
  FLASH.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:64;opacity:0;background:radial-gradient(ellipse at 50% 50%,#ffffff 0%,#f2fbff 50%,#d9f2ff 100%);will-change:opacity';
  try { document.body.appendChild(FLASH); } catch (e) { }
  try {
    const stCS = document.createElement('style'); stCS.id = 'sim-cutscene-style';
    stCS.textContent = 'body.sim-cutscene #ui,body.sim-cutscene #emote-btn,body.sim-cutscene #cas-wallet,body.sim-cutscene #cas-fx,body.sim-cutscene #sbx-menu,body.sim-cutscene #interact-btn,body.sim-cutscene #prompt{opacity:0!important;pointer-events:none!important}';
    (document.head || document.body).appendChild(stCS);
  } catch (e) { }
  function simUiFlash(v) { S.flash = v; if (FLASH) FLASH.style.opacity = String(v); }
  /* confused-player dialogue over the alien cutscene (shared subtitle styling in style.css) */
  let simCapEl = null, simCapLine = -1;
  function simEnsureCap() {
    if (simCapEl) return simCapEl;
    try {
      const el = document.createElement('div');
      el.id = 'sim-cap';
      el.innerHTML = '<div class="sc-who">YOU</div><div class="sc-txt"></div>';
      document.body.appendChild(el);
      simCapEl = el;
    } catch (e) { simCapEl = null; }
    return simCapEl;
  }
  const SIM_YOU_LINES = [
    [0.25, '\u2026what?'],
    [1.2, 'Okay. Okay, breathe. That is NOT my ceiling.'],
    [2.6, 'Hello?? \u2026Hello?'],
    [3.8, 'I don\u2019t understand them. I don\u2019t think I\u2019m supposed to.'],
    [5.0, 'They\u2019re\u2026 observing me? Like I\u2019m an exhibit?'],
    [5.9, 'They don\u2019t know either. Great. We\u2019re both confused.'],
    [7.0, 'The cable. I need that cable\u2014']
  ];
  function simCapTick(t) {
    const el = simEnsureCap(); if (!el) return;
    let idx = -1;
    for (let i = 0; i < SIM_YOU_LINES.length; i++) { if (t >= SIM_YOU_LINES[i][0]) idx = i; }
    if (idx === simCapLine) return;
    simCapLine = idx;
    if (idx < 0 || t >= 8.4) { el.classList.remove('on'); return; }
    const tx = el.querySelector('.sc-txt');
    if (tx) tx.textContent = '"' + SIM_YOU_LINES[idx][1] + '"';
    el.classList.add('on');
  }
  function simCapClear() {
    simCapLine = -1;
    try { if (simCapEl) simCapEl.classList.remove('on'); } catch (e) { }
  }
  function simPromptEl() { return document.getElementById('prompt'); }
  let simPromptShown = '';
  function simSetPrompt(txt) {
    if (simPromptShown === txt) return;
    simPromptShown = txt; promptText = txt || '';
    const el = simPromptEl();
    if (el) { el.textContent = txt || ''; el.classList.toggle('show', !!txt); }
  }
  function simClearPrompt() {
    if (simPromptShown === '' && promptText === '') return;
    simPromptShown = ''; promptText = '';
    const el = simPromptEl(); if (el && el.classList.contains('show')) el.classList.remove('show');
  }

  /* ================================================================================================
     REALITY.CABLE MINIGAME — Human-Benchmark style visual memory test
     5x5 grid, 3 consecutive rounds (4 -> 5 -> 6 tiles). A pattern is flashed, hidden, then recalled by
     clicking/tapping the exact set of cells (order-insensitive). Any wrong cell restarts all 3 rounds
     from round 1. Clearing round 3 runs the existing plug-in / reboot / exit cutscene.
     ================================================================================================ */
  const SIM_MG_ROUNDS = [
    { n: 5, count: 5 }, { n: 5, count: 6 }, { n: 6, count: 7 }, { n: 6, count: 8 }, { n: 7, count: 9 }
  ];
  const SIM_MG_COUNTS = SIM_MG_ROUNDS.map(r => r.count);
  const SIM_MG_TOTAL = SIM_MG_ROUNDS.length;
  const SIM_MG_SHOW_BASE = 1050, SIM_MG_SHOW_PER_TILE = 130;
  const SIM_MG_CLEAR_MS = 460, SIM_MG_FAIL_MS = 1250, SIM_MG_WIN_MS = 950;
  let mgEl = null, mgGrid = null, mgRoundEl = null, mgPhaseEl = null, mgMsgEl = null;
  const mgCells = [];

  function simMgEnsureDom() {
    if (mgEl) return;
    try {
      if (!document.getElementById('sim-mg-style')) {
        const st = document.createElement('style'); st.id = 'sim-mg-style';
        st.textContent =
          '#sim-mg{position:fixed;inset:0;z-index:90;display:none;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;background:rgba(0,0,0,.84);font-family:Consolas,"Courier New",monospace;color:#fff;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}' +
          '#sim-mg.open{display:flex}' +
          '#sim-mg .sim-mg-panel{width:min(92vw,68vh,520px);max-height:96vh;box-sizing:border-box;background:#000;border:1px solid #fff;padding:clamp(9px,2.1vh,18px) clamp(10px,2.2vw,22px);display:flex;flex-direction:column;align-items:stretch;gap:clamp(5px,1.3vh,11px)}' +
          '#sim-mg .sim-mg-top{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:clamp(10px,1.7vh,13px);letter-spacing:.16em;font-weight:700;line-height:1.2}' +
          '#sim-mg .sim-mg-phase{color:#bdbdbd}' +
          '#sim-mg .sim-mg-grid{display:grid;grid-template-columns:repeat(5,1fr);grid-template-rows:repeat(5,1fr);gap:clamp(3px,.85vh,7px);width:100%;aspect-ratio:1/1;align-self:center;touch-action:none}' +
          '#sim-mg .sim-mg-cell{position:relative;box-sizing:border-box;border:1px solid #4a4a4a;background:#000;cursor:pointer;transition:background .07s linear,border-color .07s linear}' +
          '#sim-mg .sim-mg-cell.on{background:#fff;border-color:#fff}' +
          '#sim-mg .sim-mg-cell.hit{background:#fff;border-color:#fff}' +
          '#sim-mg .sim-mg-cell.hit::after{content:"";position:absolute;inset:32%;border:2px solid #000;box-sizing:border-box}' +
          '#sim-mg .sim-mg-cell.wrong{background:#5a5a5a;border-color:#fff}' +
          '#sim-mg .sim-mg-cell.wrong::after{content:"X";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font:700 clamp(12px,2.6vh,22px)/1 Consolas,"Courier New",monospace}' +
          '#sim-mg .sim-mg-cell.miss{border-color:#fff;outline:2px dashed #fff;outline-offset:-4px}' +
          '#sim-mg .sim-mg-grid[data-phase="show"] .sim-mg-cell,#sim-mg .sim-mg-grid[data-phase="clear"] .sim-mg-cell,#sim-mg .sim-mg-grid[data-phase="fail"] .sim-mg-cell,#sim-mg .sim-mg-grid[data-phase="win"] .sim-mg-cell{cursor:default;pointer-events:none}' +
          '#sim-mg .sim-mg-msg{min-height:2.7em;display:flex;align-items:center;justify-content:center;text-align:center;font-size:clamp(11px,1.9vh,14px);letter-spacing:.1em;font-weight:700;line-height:1.3}' +
          '#sim-mg .sim-mg-msg.fail{text-decoration:underline;text-underline-offset:4px}' +
          '#sim-mg .sim-mg-foot{text-align:center;font-size:clamp(8px,1.3vh,10px);letter-spacing:.13em;color:#8f8f8f;line-height:1.4}' +
          'body.sim-mg-open #sbx-menu{display:none!important}' +
          '@media (max-height:520px){#sim-mg .sim-mg-foot{display:none}#sim-mg .sim-mg-msg{min-height:1.6em}}';
        (document.head || document.body).appendChild(st);
      }
      mgEl = document.createElement('div'); mgEl.id = 'sim-mg'; mgEl.setAttribute('aria-hidden', 'true');
      mgEl.innerHTML =
        '<div class="sim-mg-panel" role="dialog" aria-modal="true" aria-label="REALITY.CABLE memory test">' +
        '<div class="sim-mg-top"><span class="sim-mg-round" id="sim-mg-round">ROUND 1 / 5 \u00b7 5\u00d75</span><span class="sim-mg-phase" id="sim-mg-phase">MEMORISE</span></div>' +
        '<div class="sim-mg-grid" id="sim-mg-grid" data-phase="idle"></div>' +
        '<div class="sim-mg-msg" id="sim-mg-msg"></div>' +
        '<div class="sim-mg-foot">5 ROUNDS \u00b7 3 LIVES \u00b7 A MISTAKE COSTS A LIFE AND RETRIES THIS ROUND \u00b7 OUT OF LIVES RESTARTS ALL 5 ROUNDS</div>' +
        '</div>';
      document.body.appendChild(mgEl);
      mgGrid = mgEl.querySelector('#sim-mg-grid');
      mgRoundEl = mgEl.querySelector('#sim-mg-round');
      mgPhaseEl = mgEl.querySelector('#sim-mg-phase');
      mgMsgEl = mgEl.querySelector('#sim-mg-msg');
      for (let i = 0; i < 49; i++) {
        const c = document.createElement('div');
        c.className = 'sim-mg-cell'; c.dataset.i = String(i);
        c.setAttribute('role', 'button'); c.setAttribute('aria-label', 'Tile ' + (i + 1)); c.tabIndex = -1;
        if (i >= 25) c.style.display = 'none';
        mgGrid.appendChild(c); mgCells.push(c);
      }
      const stop = (e) => { try { e.stopPropagation(); } catch (er) { } };
      mgEl.addEventListener('mousedown', stop);
      mgEl.addEventListener('touchstart', stop, { passive: true });
      mgEl.addEventListener('pointerdown', function (e) {
        try { e.preventDefault(); e.stopPropagation(); } catch (er) { }
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (!S.mgActive || S.mgPhase !== 'input') return;
        const t = e.target && e.target.closest ? e.target.closest('.sim-mg-cell') : null;
        if (!t) return;
        const idx = parseInt(t.dataset.i, 10);
        if (!isNaN(idx)) simMgClickCell(idx);
      });
      mgEl.addEventListener('contextmenu', function (e) { try { e.preventDefault(); } catch (er) { } });
    } catch (e) { mgEl = mgEl || null; }
  }
  function simMgPaint() {
    if (!mgGrid) return;
    const cfg = SIM_MG_ROUNDS[Math.max(0, Math.min(SIM_MG_TOTAL - 1, S.mgRound))] || SIM_MG_ROUNDS[0];
    const n = cfg.n; S.mgSize = n; const total = n * n;
    mgGrid.setAttribute('data-phase', S.mgPhase || 'idle');
    try {
      mgGrid.style.gridTemplateColumns = 'repeat(' + n + ',1fr)';
      mgGrid.style.gridTemplateRows = 'repeat(' + n + ',1fr)';
    } catch (e) { }
    const lives = Math.max(0, Math.min(3, S.mgLives == null ? 3 : S.mgLives));
    const hearts = '\u2665'.repeat(lives) + '\u2661'.repeat(Math.max(0, 3 - lives));
    if (mgRoundEl) mgRoundEl.textContent = 'ROUND ' + Math.max(1, Math.min(SIM_MG_TOTAL, S.mgRound + 1)) + ' / ' + SIM_MG_TOTAL + ' \u00b7 ' + n + '\u00d7' + n + ' \u00b7 ' + hearts;
    if (mgPhaseEl) mgPhaseEl.textContent = S.mgPhase === 'show' ? 'MEMORISE' : S.mgPhase === 'input' ? 'RECALL' : S.mgPhase === 'fail' ? (lives > 0 ? 'RETRY ROUND' : 'RETRY ALL') : S.mgPhase === 'win' ? 'COMPLETE' : S.mgPhase === 'clear' ? 'NEXT' : 'STANDBY';
    for (let i = 0; i < mgCells.length; i++) {
      const cell = mgCells[i]; cell.className = 'sim-mg-cell';
      const active = i < total;
      const vis = active ? '' : 'none';
      if (cell.style.display !== vis) cell.style.display = vis;
      if (!active) continue;
      if (S.mgPhase === 'show') { if (S.mgPattern.indexOf(i) >= 0) cell.classList.add('on'); }
      else if (S.mgPhase === 'input') { if (S.mgInput.indexOf(i) >= 0) cell.classList.add('hit'); }
      else if (S.mgPhase === 'fail') {
        if (S.mgInput.indexOf(i) >= 0) cell.classList.add('hit');
        else if (i === S.mgWrong) cell.classList.add('wrong');
        else if (S.mgPattern.indexOf(i) >= 0) cell.classList.add('miss');
      } else if (S.mgPhase === 'win' || S.mgPhase === 'clear') {
        if (S.mgPattern.indexOf(i) >= 0) cell.classList.add('hit');
      }
    }
  }
  function simMgSetMsg(txt, cls) {
    if (!mgMsgEl) return;
    mgMsgEl.textContent = txt || '';
    mgMsgEl.className = 'sim-mg-msg' + (cls ? ' ' + cls : '');
  }
  function simMgPickPattern(count, total) {
    const pool = [];
    const lim = Math.max(1, Math.min(49, total || 25));
    for (let i = 0; i < lim; i++) pool.push(i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    return pool.slice(0, count).sort(function (a, b) { return a - b; });
  }
  function simMgBeginRound() {
    const cfg = SIM_MG_ROUNDS[Math.max(0, Math.min(SIM_MG_TOTAL - 1, S.mgRound))];
    S.mgSize = cfg.n;
    S.mgPattern = simMgPickPattern(cfg.count, cfg.n * cfg.n);
    S.mgInput = []; S.mgWrong = -1; S.mgPhase = 'show'; S.mgTimer = 0;
    simMgPaint();
    simMgSetMsg('MEMORISE THE PATTERN \u00b7 ' + cfg.n + '\u00d7' + cfg.n + ' \u00b7 ' + cfg.count + ' TILES', 'show');
  }
  function simMgClickCell(i) {
    if (!S.mgActive || S.mgPhase !== 'input') return false;
    i = i | 0; const maxCells = (S.mgSize || 5) * (S.mgSize || 5); if (i < 0 || i >= maxCells) return false;
    if (S.mgInput.indexOf(i) >= 0) return false;
    if (S.mgPattern.indexOf(i) >= 0) {
      S.mgInput.push(i);
      if (S.mgInput.length >= S.mgPattern.length) {
        if (S.mgRound >= SIM_MG_TOTAL - 1) {
          S.mgPhase = 'win'; S.mgTimer = 0;
          simMgPaint();
          simMgSetMsg('ALL 5 ROUNDS CLEARED \u2014 CABLE SIGNAL LOCKED', 'ok');
          try { simReadyChime(); } catch (e) { }
          try { if (typeof haptic === 'function') haptic('medium'); } catch (e) { }
        } else {
          S.mgPhase = 'clear'; S.mgTimer = 0;
          simMgPaint();
          const nxt = SIM_MG_ROUNDS[Math.min(SIM_MG_TOTAL - 1, S.mgRound + 1)];
          simMgSetMsg('ROUND ' + (S.mgRound + 1) + ' CLEAR \u00b7 NEXT ' + nxt.n + '\u00d7' + nxt.n, 'show');
          try { simReadyChime(); } catch (e) { }
        }
      } else {
        simMgPaint();
        simMgSetMsg('RECALL THE PATTERN · ' + S.mgInput.length + '/' + S.mgPattern.length, 'input');
      }
      return true;
    }
    /* wrong tile: lose one of 3 lives and retry this round; only the third fail restarts all rounds */
    S.mgWrong = i; S.mgPhase = 'fail'; S.mgTimer = 0;
    S.mgLives = Math.max(0, (S.mgLives == null ? 3 : S.mgLives) - 1);
    simMgPaint();
    if (S.mgLives > 0) simMgSetMsg('WRONG \u2014 ' + S.mgLives + (S.mgLives === 1 ? ' LIFE' : ' LIVES') + ' LEFT \u00b7 RETRY ROUND ' + (S.mgRound + 1), 'fail');
    else simMgSetMsg('OUT OF LIVES \u2014 RESTARTING FROM ROUND 1 (5 ROUNDS)', 'fail');
    try { if (typeof haptic === 'function') haptic('light'); } catch (e) { }
    return true;
  }
  function simMgFailRestart() {
    if (S.mgLives == null) S.mgLives = 3;
    if (S.mgLives > 0) { simMgBeginRound(); return; }
    S.mgRound = 0; S.mgLives = 3; simMgBeginRound();
  }
  function simMgTick(dt) {
    S.mgTimer += dt * 1000;
    if (S.mgPhase === 'show') {
      const dur = SIM_MG_SHOW_BASE + S.mgPattern.length * SIM_MG_SHOW_PER_TILE;
      if (S.mgTimer >= dur) {
        S.mgPhase = 'input'; S.mgTimer = 0;
        simMgPaint();
        simMgSetMsg('RECALL THE PATTERN · 0/' + S.mgPattern.length, 'input');
      }
    } else if (S.mgPhase === 'clear') {
      if (S.mgTimer >= SIM_MG_CLEAR_MS) { S.mgRound++; simMgBeginRound(); }
    } else if (S.mgPhase === 'fail') {
      if (S.mgTimer >= SIM_MG_FAIL_MS) simMgFailRestart();
    } else if (S.mgPhase === 'win') {
      if (S.mgTimer >= SIM_MG_WIN_MS) {
        simMgCancel();
        simStartExit(true);
      }
    }
  }
  function simMgReleaseCursor() {
    if (S.mgCursorHeld) return;
    S.mgCursorHeld = true;
    try { S.mgSbxPrev = !!W.__sbxCursor; } catch (e) { S.mgSbxPrev = false; }
    try { S.mgModalPrev = document.body.classList.contains('modal-open'); } catch (e) { S.mgModalPrev = false; }
    try { W.__sbxCursor = true; } catch (e) { }
    try { document.body.classList.add('sim-mg-open'); } catch (e) { }
    try { if (!S.mgModalPrev) document.body.classList.add('modal-open'); } catch (e) { }
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { }
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { }
  }
  function simMgRestoreCursor() {
    if (!S.mgCursorHeld) return;
    S.mgCursorHeld = false;
    try { document.body.classList.remove('sim-mg-open'); } catch (e) { }
    if (!S.mgModalPrev) { try { document.body.classList.remove('modal-open'); } catch (e) { } }
    try { W.__sbxCursor = !!S.mgSbxPrev; } catch (e) { }
  }
  function simMgHideUI() {
    if (mgEl) { mgEl.classList.remove('open'); mgEl.setAttribute('aria-hidden', 'true'); }
    if (mgGrid) mgGrid.setAttribute('data-phase', 'idle');
    for (let i = 0; i < mgCells.length; i++) mgCells[i].className = 'sim-mg-cell';
  }
  function simMgCancel() {
    if (S.mgActive || S.mgPhase !== 'idle') { S.mgActive = false; S.mgPhase = 'idle'; S.mgTimer = 0; }
    simMgHideUI();
  }
  function simStartMinigame() {
    if (S.phase !== 'idle' || S.cutActive || S.mgActive) return false;
    if (!S.cableUnlocked) {
      try { if (typeof showToast === 'function') showToast('THE CABLE IS LOCKED — LOOK UP', false); } catch (e) { }
      return false;
    }
    simMgEnsureDom();
    S.mgActive = true; S.mgRound = 0; S.mgSize = 5; S.mgPhase = 'show'; S.mgPattern = []; S.mgInput = []; S.mgTimer = 0; S.mgWrong = -1; S.mgLives = 3;
    S.locked = true;
    simClearPrompt();
    simMgReleaseCursor();
    if (mgEl) { mgEl.classList.add('open'); mgEl.setAttribute('aria-hidden', 'false'); }
    simMgBeginRound();
    try { if (typeof haptic === 'function') haptic('light'); } catch (e) { }
    return true;
  }

  function buildDoorCracks() {
    if (R.crackMat) return;
    const c = document.createElement('canvas'); c.width = 320; c.height = 960;
    const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4;
    try { tex.encoding = THREE.sRGBEncoding; } catch (e) { }
    R.crackTex = tex; R.crackCanvas = c;
    let seed = 0x51f15e;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return ((seed >>> 8) & 0xffffff) / 0x1000000; };
    const segs = R.crackSegs;
    const grow = (stage, x, y, ang, len, w, depth) => {
      let cx = x, cy = y, a = ang;
      const steps = depth > 2 ? 1 : (1 + ((rnd() * 3) | 0));
      for (let i = 0; i < steps; i++) {
        const sl = len * (0.26 + rnd() * 0.30) * (1 - 0.16 * i);
        const nx = Math.max(2, Math.min(c.width - 2, cx + Math.cos(a) * sl));
        const ny = Math.max(2, Math.min(c.height - 2, cy + Math.sin(a) * sl));
        segs.push({ stage: stage, x1: cx, y1: cy, x2: nx, y2: ny, w: Math.max(0.65, w * (1 - 0.14 * i)) });
        if (depth < 2 && rnd() < (depth === 0 ? 0.62 : 0.36)) {
          const ba = a + (rnd() < 0.5 ? 1 : -1) * (0.42 + rnd() * 0.75);
          const bx = cx + (nx - cx) * (0.25 + rnd() * 0.55), by = cy + (ny - cy) * (0.25 + rnd() * 0.55);
          grow(stage, bx, by, ba, len * 0.42, Math.max(0.6, w * 0.62), depth + 1);
        }
        cx = nx; cy = ny; a += (rnd() - 0.5) * 0.85;
      }
    };
    const impacts = [
      { stage: 1, x: 162, y: 430, rays: 6, len: 185, w: 1.5 },
      { stage: 2, x: 118, y: 585, rays: 6, len: 175, w: 1.5 },
      { stage: 3, x: 216, y: 308, rays: 6, len: 180, w: 1.5 },
      { stage: 4, x: 178, y: 730, rays: 7, len: 190, w: 1.6 },
      { stage: 5, x: 152, y: 500, rays: 10, len: 300, w: 2.0 }
    ];
    for (const im of impacts) {
      R.crackMatches.push({ stage: im.stage, x: im.x, y: im.y });
      for (let i = 0; i < im.rays; i++) { const a = (i / im.rays) * Math.PI * 2 + (rnd() - 0.5) * 0.55; grow(im.stage, im.x, im.y, a, im.len * (0.72 + rnd() * 0.5), im.w, 0); }
      for (let i = 0; i < 9; i++) { const a = rnd() * Math.PI * 2, r = 10 + rnd() * 34; segs.push({ stage: im.stage, x1: im.x + Math.cos(a) * 3, y1: im.y + Math.sin(a) * 3, x2: im.x + Math.cos(a) * r, y2: im.y + Math.sin(a) * r, w: 1.1 }); }
    }
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false });
    R.crackMat = mat;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 2.0), mat);
    pl.position.set(0.85, 1.07, 7.132); pl.rotation.y = Math.PI; pl.renderOrder = 4; pl.frustumCulled = false;
    if (typeof livingG !== 'undefined' && livingG) livingG.add(pl); else scene.add(pl);
    R.crackPlane = pl;
  }
  function drawDoorCracks() {
    if (!R.crackCanvas) return;
    const c = R.crackCanvas, x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    if (S.hits <= 0) { if (R.crackTex) R.crackTex.needsUpdate = true; return; }
    x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    for (let i = 0; i < R.crackSegs.length; i++) {
      const sg = R.crackSegs[i]; if (sg.stage > S.hits) continue;
      x.strokeStyle = 'rgba(110,215,255,0.22)'; x.lineWidth = sg.w * 5 + 2.5;
      x.beginPath(); x.moveTo(sg.x1, sg.y1); x.lineTo(sg.x2, sg.y2); x.stroke();
    }
    for (let i = 0; i < R.crackSegs.length; i++) {
      const sg = R.crackSegs[i]; if (sg.stage > S.hits) continue;
      x.strokeStyle = sg.stage === S.hits ? 'rgba(255,255,255,0.98)' : 'rgba(210,246,255,0.86)';
      x.lineWidth = sg.w; x.beginPath(); x.moveTo(sg.x1, sg.y1); x.lineTo(sg.x2, sg.y2); x.stroke();
    }
    for (const m of R.crackMatches) {
      if (m.stage > S.hits) continue;
      const gr = x.createRadialGradient(m.x, m.y, 0, m.x, m.y, 46);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.35, 'rgba(150,230,255,0.55)'); gr.addColorStop(1, 'rgba(80,180,255,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(m.x, m.y, 46, 0, 7); x.fill();
    }
    x.globalCompositeOperation = 'source-over';
    if (R.crackTex) R.crackTex.needsUpdate = true;
  }

  /* ---------------- glass door trigger ---------------- */
  function simNetOn() { try { return typeof mpNetActive === 'function' && mpNetActive(); } catch (e) { return false; } }
  function simInOtherStage() {
    try { const CS = W.__casino && W.__casino.CS; if (CS && (CS.inCasino || CS.inMine || CS.modal)) return true; } catch (e) { }
    try { if (W.__bossStage && W.__bossStage.active) return true; } catch (e) { }
    try { if (W.__d4Stage && W.__d4Stage.active) return true; } catch (e) { }
    try { if (W.__cutscene && W.__cutscene.active) return true; } catch (e) { }
    try { const jb = W.__jazzyBoss; if (jb && jb.state && jb.state().active) return true; } catch (e) { }
    return false;
  }
  // The SIM event is the finale of the trophy hunt: the glass only cracks once the other four trophies
  // (Prophet, D4N1GX-48, green Jazzy, red Gladiator) are unlocked on this account.
  function simPrereqMet() {
    try {
      const m = W.__casino && W.__casino.M && W.__casino.M.meta;
      const t = (m && m.trophies) || {};
      return !!(t.prophet && t.d4 && t.jazzy && t.red);
    } catch (e) { return false; }
  }
  function simPrereqDenied() {
    try { if (typeof showToast === 'function') showToast('THE GLASS IS SEALED ? COLLECT THE OTHER 4 TROPHIES FIRST', true); } catch (e) { }
    try { if (typeof sfx === 'function') sfx('err', 0.5); } catch (e) { }
  }
  function simNearDoor(aim) {
    const ws = (typeof WORLD_SCALE !== 'undefined') ? WORLD_SCALE : 1.25;
    const wx = 0.85 * ws, wy = 1.07 * ws, wz = 7.14 * ws;
    if (player.z < 6.2 || player.z > 9.3) return false;
    if (Math.abs(player.x - wx) > 1.15) return false;
    if (Math.hypot(player.x - wx, player.z - wz) > 2.25) return false;
    if (aim && typeof lookingAt === 'function' && !lookingAt(wx, wy, wz, 0.58)) return false;
    return true;
  }
  function simDoorHit(action) {
    if (window.__antivirusMode && window.__antivirusMode()) return false;   // ordinary house sim: glass never cracks
    if (S.phase !== 'off' || S.crackCd > 0) return false;
    if (simInOtherStage()) return false;
    if (!simNearDoor(true)) return false;
    if (!simPrereqMet()) { simPrereqDenied(); return false; }
    buildDoorCracks();
    S.hits = Math.min(5, S.hits + 1); S.crackPulse = 1;
    drawDoorCracks(); if (R.crackMat) R.crackMat.opacity = 1;
    try { if (typeof camShake === 'number') camShake = Math.max(camShake, action === 'heavy' ? 0.55 : 0.32); } catch (e) { }
    try { if (typeof impactFrame === 'function' && action === 'heavy') impactFrame(0.75); } catch (e) { }
    try { if (typeof sfx === 'function') { sfx('clat_glass', 0.9); if (S.hits >= 5) sfx('impact', 1); } } catch (e) { }
    try { if (typeof haptic === 'function') haptic(S.hits >= 5 ? 'strong' : 'medium'); } catch (e) { }
    if (S.hits >= 5) {
      try { if (typeof showToast === 'function') showToast('THE GLASS SHATTERS — REALITY CRACKS OPEN', true, true); } catch (e) { }
      simEnter(1);
    } else {
      try { if (typeof showToast === 'function') showToast('THE GLASS IS CRACKING..? · ' + S.hits + '/5', S.hits >= 3); } catch (e) { }
    }
    return true;
  }

  function simUpgradeDog() {
    if (!R.simDogG || R.simDogNPC) return;
    if (typeof chBuildJazzyNPC !== 'function') return;
    if (!(window.__dog && window.__dog.state && window.__dog.state().glb)) return;
    const npc = chBuildJazzyNPC({ scale: 1.12, name: 'SimJazzy', cast: false });
    if (!npc || !npc.root) return;
    try { if (R.simDogFallback) R.simDogG.remove(R.simDogFallback); } catch (e) { }
    R.simDogFallback = null;
    while (R.simDogG.children.length) R.simDogG.remove(R.simDogG.children[0]);
    R.simDogG.add(npc.root);
    R.simDogG.rotation.y = R.simDogYaw || 0;
    R.simDogNPC = npc;
  }
  function simColliders() {
    return [
      { x1: S.pedX - 0.50, x2: S.pedX + 0.50, z1: S.pedZ - 0.50, z2: S.pedZ + 0.50, top: 1.6, off: 0 },
      { x1: S.dogX - 0.48, x2: S.dogX + 0.48, z1: S.dogZ - 0.38, z2: S.dogZ + 0.38, top: 2.6, off: 0 }
    ];
  }
  function simSpaceActive() {
    return S.phase === 'idle' || (S.phase === 'enter' && S.switched) || (S.phase === 'exit' && !S.switched2);
  }

  /* ---------------- house dim / restore ---------------- */
  function simSaveHouse() {
    buildLights();
    const saved = [];
    scene.traverse(o => { if (o.isLight && R.lights.indexOf(o) < 0) saved.push({ l: o, i: o.intensity }); });
    S.houseSaved = saved;
    S.envSaved = {
      bg: scene.background, fog: scene.fog, far: camera.far,
      env: (scene.environment !== undefined ? scene.environment : null),
      shadow: (renderer && renderer.shadowMap) ? renderer.shadowMap.enabled : false
    };
    try { renderer.shadowMap.enabled = false; } catch (e) { }
    try { scene.environment = null; } catch (e) { }
    scene.background = new THREE.Color(0xffffff); scene.fog = null;
    camera.far = 700; camera.updateProjectionMatrix();
  }
  function simDimHouseFrame() {
    if (!S.houseSaved) return;
    for (let i = 0; i < S.houseSaved.length; i++) { const e = S.houseSaved[i]; if (e.l.intensity !== 0) e.l.intensity = 0; }
  }
  function simRestoreHouse() {
    if (S.houseSaved) { for (let i = 0; i < S.houseSaved.length; i++) { try { S.houseSaved[i].l.intensity = S.houseSaved[i].i; } catch (e) { } } S.houseSaved = null; }
    const E = S.envSaved;
    if (E) {
      scene.background = E.bg; scene.fog = E.fog; camera.far = E.far; camera.updateProjectionMatrix();
      try { if (E.env !== undefined) scene.environment = E.env; } catch (e) { }
      try { if (renderer && renderer.shadowMap) renderer.shadowMap.enabled = E.shadow; } catch (e) { }
      S.envSaved = null;
    }
  }

  /* ---------------- lid / alien cutscene helpers ---------------- */
  function applyLidPose(k) {
    if (!R.lidG) return;
    const e = Math.max(0, Math.min(1, k));
    const cx = (S.bx1 + S.bx2) / 2, cz = (S.bz1 + S.bz2) / 2, Wd = S.bx2 - S.bx1;
    R.lidG.position.set(cx - Wd * 1.55 * e, S.bh + 21 * e, cz - 4 * e);
    R.lidG.rotation.set(-0.10 * e, 0, 0.16 * e);
  }
  function simResetAliens() {
    for (let i = 0; i < R.aliens.length; i++) {
      const a = R.aliens[i], base = R.alienBase[i], ud = a.userData;
      if (!base || !ud) continue;
      a.position.set(base.px, base.py, base.pz);
      a.quaternion.set(base.qx, base.qy, base.qz, base.qw);
      if (ud.head) ud.head.rotation.set(ud.headPitch != null ? ud.headPitch : 0.84, 0, 0);
      if (ud.mouth) ud.mouth.scale.set(1.0, 0.16, 0.35);
      if (ud.arms) for (const arm of ud.arms) {
        arm.sh.rotation.set(0.04, 0, arm.side * 0.08);
        arm.el.rotation.set(-0.14, 0, 0);
        arm.hand.rotation.set(0, 0, arm.side * 0.12);
      }
      if (ud.core) ud.core.rotation.set(0, 0, 0);
    }
  }
  const simClamp01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x);
  function simStartCutscene() {
    if (window.__antivirusMode && window.__antivirusMode()) return false;
    if (S.cutActive || S.cutDone || S.mgActive) return false;
    S.cutActive = true; S.cutT = 0; S.lidLift = 0; S.cutShrug = 0; S.cutSpace = false;
    simEnsureCap(); simCapClear();
    try { document.body.classList.add('sim-cutscene'); } catch (e) { }
    S.cableUnlocked = false; S.cutCamK = 0;
    S.locked = true;
    S.camFromX = camera.position.x; S.camFromY = camera.position.y; S.camFromZ = camera.position.z;
    simClearPrompt();
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = false; } catch (e) { }
    try {
      const A = simAudio();
      if (A) {
        simSet('humG', 0.04, 0.2); simSet('droneG', 0.055, 0.5); simSet('lidG', 0, 0.05);
        simAlienConversation(3.55);
      }
    } catch (e) { }
    applyLidPose(0);
    if (R.hand) R.hand.visible = false;
    if (R.spaceG) R.spaceG.visible = true;
    layoutAliens();
    simResetAliens();
    return true;
  }
  function simEndCutscene() {
    try { if (window.__dlg) window.__dlg.reset(); } catch (e) { }
    simCapClear();
    S.cutActive = false; S.cutDone = true; S.cableUnlocked = true; S.lidLift = 0; S.cutShrug = 0;
    try { document.body.classList.remove('sim-cutscene'); } catch (e) { }
    applyLidPose(0);
    if (R.hand) R.hand.visible = false;
    if (R.spaceG) R.spaceG.visible = false;
    simResetAliens();
    if (R.socketGlow && R.socketGlow.material && R.socketGlow.material.color) R.socketGlow.material.color.setHex(0x4dff9e);
    drawPedScreen();
    S.locked = false;
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
    try {
      const A = R.audio;
      if (A) { simSet('humG', 0.05, 0.3); simSet('droneG', 0.03, 0.5); simSet('lidG', 0, 0.2); simReadyChime(); }
    } catch (e) { }
    try { if (typeof showToast === 'function') showToast('THE ALIENS PUT THE LID BACK — REALITY.CABLE UNLOCKED', true); } catch (e) { }
    try { if (typeof haptic === 'function') haptic('light'); } catch (e) { }
  }
  function simYouLineAt(tt) {
    if (!(tt < 8.4)) return -1;
    let idx = -1;
    for (let i = 0; i < SIM_YOU_LINES.length; i++) { if (tt >= SIM_YOU_LINES[i][0]) idx = i; }
    return idx;
  }
  function simCutTick(dt) {
    // dialogue pacing: hold the cutscene clock on each YOU line until click/tap
    let holdSim = false;
    try {
      const li = simYouLineAt(S.cutT);
      if (li >= 0 && window.__dlg) holdSim = window.__dlg.hold('simyou-' + li, window.__dlgMin(SIM_YOU_LINES[li][1]));
    } catch (e) { }
    const t = (S.cutT += holdSim ? 0 : dt);
    /* cinematic upward camera (eases from the player's last eye position to the fixed council framing) */
    S.cutCamK = Math.min(1, S.cutCamK + dt / 0.8);
    const ck = SMOOTH(S.cutCamK);
    const cX = S.camFromX + (CUT_CAM.x - S.camFromX) * ck;
    const cY = S.camFromY + (CUT_CAM.y - S.camFromY) * ck;
    const cZ = S.camFromZ + (CUT_CAM.z - S.camFromZ) * ck;
    camera.position.set(cX, cY, cZ);
    const lk = SMOOTH(simClamp01((t - 0.10) / 2.3));
    const tx = CUT_CAM.tx + Math.sin(t * 0.5) * 1.2 * SMOOTH(simClamp01((t - 2.3) / 1.8));
    const ty = 40.0 + (CUT_CAM.ty - 40.0) * lk + Math.sin(t * 0.8) * 0.2;
    const tz = 2.0 + (CUT_CAM.tz - 2.0) * lk;
    camera.lookAt(tx, ty, tz);
    camera.updateMatrixWorld(true);

    /* lid lift keyframes: up+aside (0.25..2.4), hold open, replaced (6.2..8.4) */
    let k = 0;
    if (t >= 0.25 && t < 2.4) k = SMOOTH((t - 0.25) / 2.15);
    else if (t >= 2.4 && t < 6.2) k = 1;
    else if (t >= 6.2 && t < 8.4) k = 1 - SMOOTH((t - 6.2) / 2.2);
    else if (t >= 8.4) k = 0;
    S.lidLift = k;
    applyLidPose(k);
    if (R.hand) R.hand.visible = k > 0.004;
    const spaceOn = k > 0.002 || t < 8.6;
    if (R.spaceG && R.spaceG.visible !== spaceOn) R.spaceG.visible = spaceOn;
    if (typeof camera !== 'undefined' && camera.aspect && Math.abs((S.alienAspect || 0) - camera.aspect) > 0.01) layoutAliens();

    /* animation envelopes */
    const observe = SMOOTH(simClamp01((t - 2.2) / 0.9)) * (1 - SMOOTH(simClamp01((t - 6.3) / 0.9)));
    const talk = SMOOTH(simClamp01((t - 3.65) / 0.45)) * (1 - SMOOTH(simClamp01((t - 5.55) / 0.45)));
    const shrug = SMOOTH(simClamp01((t - 5.35) / 0.45)) * (1 - SMOOTH(simClamp01((t - 6.55) / 0.6)));
    for (let i = 0; i < R.aliens.length; i++) {
      const a = R.aliens[i], ud = a.userData, base = R.alienBase[i];
      if (!base || !ud) continue;
      const ph = t * 0.8 + i * 1.85;
      /* gentle hover, lean closer while observing (kept small so no part ever reaches the wall plane at z = -30) */
      a.position.set(
        base.px + Math.sin(ph * 0.55) * 1.1,
        base.py + Math.sin(ph) * 0.9 - observe * 2.2 + shrug * 1.0,
        base.pz + Math.cos(ph * 0.48) * 0.7 + observe * 1.4
      );
      const roll = Math.sin(t * 0.6 + i * 1.5) * 0.04 * observe + (i % 2 ? 1 : -1) * 0.03 * shrug + Math.sin(t * 0.9 + i) * 0.01;
      a.quaternion.set(base.qx, base.qy, base.qz, base.qw);
      const qoff = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll);
      a.quaternion.multiply(qoff);
      const hd = ud.head, hBase = (ud.headPitch != null) ? ud.headPitch : 0.84;
      if (hd) {
        hd.rotation.x = hBase + observe * Math.sin(t * 0.72 + i * 2.15) * 0.08 + (i % 2 ? 0.04 : -0.04) * shrug + talk * Math.sin(t * 8.0 + i * 2.2) * 0.03;
        hd.rotation.y = talk * Math.sin(t * 5.4 + i * 1.7) * 0.10 + observe * 0.04 * Math.sin(t * 0.9 + i);
        hd.rotation.z = observe * Math.sin(t * 0.82 + i * 1.65) * 0.16 + (i % 2 ? 1 : -1) * shrug * 0.08 + talk * Math.sin(t * 6.4 + i * 2.0) * 0.04;
      }
      if (ud.mouth) {
        const open = talk * (0.55 + 0.45 * Math.abs(Math.sin(t * 8.6 + i * 2.7)));
        ud.mouth.scale.set(1.0, 0.16 + open * 0.72, 0.35);
      }
      if (ud.arms) for (const arm of ud.arms) {
        const sd = arm.side;
        /* compact shrug: arms lift slightly out, elbows bend, palms turn out — stays behind the wall plane */
        arm.sh.rotation.x = 0.04 + observe * Math.sin(t * 1.05 + i + sd) * 0.05 - shrug * 0.20;
        arm.sh.rotation.y = 0;
        arm.sh.rotation.z = sd * (0.08 + shrug * 0.02);
        arm.el.rotation.x = -0.14 - shrug * 0.18 + talk * Math.sin(t * 3.8 + i * 1.3 + sd) * 0.06;
        arm.el.rotation.z = 0;
        arm.hand.rotation.z = sd * (0.12 + shrug * 0.26);
        arm.hand.rotation.x = talk * Math.sin(t * 4.2 + i * 1.3 + sd) * 0.12 - shrug * 0.25;
      }
      if (ud.core) ud.core.rotation.set(-shrug * 0.02, 0, observe * Math.sin(t * 0.5 + i * 1.1) * 0.025 + (i % 2 ? 1 : -1) * shrug * 0.025);
    }
    /* audio: quiet lid rumble while moving, gentle alien drone while open */
    try {
      const A = R.audio;
      if (A) {
        const moving = (t >= 0.25 && t < 2.4) || (t >= 6.2 && t < 8.4);
        simSet('lidG', moving ? 0.16 : 0, 0.12);
        simSet('droneG', 0.055 + 0.02 * observe, 0.35);
        simSet('humG', 0.035, 0.25);
      }
    } catch (e) { }
    try { simCapTick(t); } catch (e) { }
    if (t >= 8.95) simEndCutscene();
  }

  /* ---------------- enter / idle / exit phase ticks ---------------- */
  function simEnter(role) {
    if (window.__antivirusMode && window.__antivirusMode()) return false;   // ordinary house sim: no SIM encounter
    if (S.phase !== 'off') return false;
    if ((role == null || role === 1) && !simPrereqMet()) { simPrereqDenied(); return false; }
    buildSim(); buildLights(); buildDoorCracks(); simUpgradeDog();
    simMgCancel(); simMgRestoreCursor();
    S.phase = 'enter'; S.t = 0; S.phaseT = 0; S.locked = true; S.role = role || 1; S.switched = false;
    S.saved = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
    S.cutActive = false; S.cutDone = false; S.cutT = 0; S.lidLift = 0; S.cutShrug = 0; S.cableUnlocked = false; S.plugK = 0;
    try { document.body.classList.remove('sim-cutscene'); } catch (e) { }
    S.hits = 5; drawDoorCracks(); if (R.crackMat) R.crackMat.opacity = 1;
    if (R.simAmb) R.simAmb.intensity = 0; if (R.simSun) R.simSun.intensity = 0; if (R.simFill) R.simFill.intensity = 0; if (R.simAlienKey) R.simAlienKey.intensity = 0;
    applyLidPose(0);
    if (R.hand) R.hand.visible = false;
    if (R.spaceG) R.spaceG.visible = false;
    if (R.plug) { R.plug.position.set(R.plugHome.x, R.plugHome.y, R.plugHome.z); R.plug.rotation.x = 0; }
    if (R.socketGlow && R.socketGlow.material && R.socketGlow.material.color) R.socketGlow.material.color.setHex(0xff2b55);
    simResetAliens(); drawPedScreen();
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = false; } catch (e) { }
    try {
      const A = simAudio();
      if (A) {
        simStopLoops(0.05);
        simSet('humG', 0.05, 0.3); simSet('droneG', 0.03, 0.5);
      }
    } catch (e) { }
    if (S.role === 1 && simNetOn()) { try { if (typeof extraSend === 'function') extraSend({ t: 'sim', act: 'enter', i: (typeof MP !== 'undefined' && MP && MP.myId) || '' }); } catch (e) { } }
    try { if (typeof haptic === 'function') haptic('medium'); } catch (e) { }
    return true;
  }
  function simEnterTick(dt) {
    const t = (S.t += dt);
    if (!S.switched && t >= 0.48) {
      S.switched = true;
      S.colSaved = colliders.map(c => ({ c, off: c.off }));
      for (const e of S.colSaved) e.c.off = 1;
      S.simCols = simColliders(); for (const c of S.simCols) colliders.push(c);
      worldRoot.visible = false; R.simG.visible = true; R.spaceG.visible = false;
      simSaveHouse();
      simDimHouseFrame();
      player.x = S.spawnX; player.y = 0; player.z = S.spawnZ; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; player.yaw = 0; player.pitch = 0.03;
      try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = false; } catch (e) { }
      try {
        const PR = W.__props;
        if (PR && PR.list) { S.propVis = PR.list.map(p => ({ g: p.g, v: p.g.visible })); for (const e of S.propVis) e.g.visible = false; }
        if (PR && PR.FAN && PR.FAN.g) { S.fanVis = PR.FAN.g.visible; PR.FAN.g.visible = false; }
      } catch (e) { }
      try { if (typeof chSetDogHidden === 'function') chSetDogHidden(true); } catch (e) { }
      try { const A = R.audio; if (A) { simSet('humG', 0.05, 0.35); simSet('droneG', 0.03, 0.5); simSet('lidG', 0, 0.1); } } catch (e) { }
    }
    if (!S.switched) {
      const k = SMOOTH(Math.min(1, t / 0.48));
      const ex = S.saved ? S.saved.x : player.x, ez = S.saved ? S.saved.z : player.z;
      const ws = (typeof WORLD_SCALE !== 'undefined') ? WORLD_SCALE : 1.25;
      const dxw = 0.85 * ws, dyw = 1.07 * ws, dzw = 7.14 * ws;
      const eyeY = (S.saved ? (S.saved.y || 0) : 0) + 1.62;
      const px = ex + (dxw - ex) * k * 0.72, py = eyeY + (dyw - eyeY) * k * 0.55 + Math.sin(t * 55) * 0.015 * k, pz = ez + (dzw - 0.42 - ez) * k * 0.85;
      camera.position.set(px, py, pz);
      camera.lookAt(dxw, dyw, dzw);
      simUiFlash(Math.max(0, Math.min(1, (t - 0.10) / 0.34)));
      return;
    }
    const lt = t - 0.48;
    const rk = SMOOTH(Math.min(1, lt / 0.9));
    if (R.simAmb) R.simAmb.intensity = 0.62 * rk;
    if (R.simSun) R.simSun.intensity = 0.9 * rk;
    if (R.simFill) R.simFill.intensity = 0.28 * rk;
    if (R.simAlienKey) R.simAlienKey.intensity = 1.15 * rk;
    const camK = SMOOTH(Math.min(1, lt / 1.45));
    const px = 0.9 + (S.spawnX - 0.9) * camK, py = 1.95 + (1.62 - 1.95) * camK, pz = 12.7 + (S.spawnZ - 12.7) * camK;
    camera.position.set(px, py, pz + Math.sin(t * 42) * 0.004 * (1 - camK));
    camera.lookAt(0, 1.35 + 0.25 * (1 - camK), 5.4 + 0.6 * camK);
    const w = t < 0.60 ? 1 : Math.max(0, 1 - (t - 0.60) / 0.95);
    simUiFlash(w);
    if (t >= 2.05) {
      S.phase = 'idle'; S.t = 0; S.phaseT = 0; S.locked = false; simUiFlash(0);
      try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
      try { if (typeof showToast === 'function') showToast('YOU ARE INSIDE THE SIMULATION — LOOK UP', true); } catch (e) { }
    }
  }
  function simIdleTick(dt) {
    if (S.cutActive) { simCutTick(dt); return; }
    /* stationary floating Jazzy: fixed spot, fixed facing, slow hover bob only */
    if (R.simDogG) {
      R.simDogG.position.set(S.dogX, R.simDogBaseY + Math.sin(S.phaseT * 1.2) * 0.06, S.dogZ);
      R.simDogG.rotation.set(0, R.simDogYaw || 0, 0);
    }
    if (R.audio) { simSet('humG', 0.045, 0.3); simSet('droneG', 0.03, 0.45); simSet('lidG', 0, 0.25); }
    if (S.mgActive) { simMgTick(dt); simClearPrompt(); return; }
    if (!S.cutDone && !S.locked && playing) {
      if (player.pitch > 0.38) { simStartCutscene(); return; }
    }
    if (S.locked) { simClearPrompt(); return; }
    const nearPed = Math.hypot(player.x - S.pedX, player.z - S.pedZ) < 2.05 && player.y < 1.4 && (!(typeof lookingAt === 'function') || lookingAt(S.pedX, 1.15, S.pedZ, 0.52));
    if (nearPed) {
      const pre = (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'TAP USE — ' : 'E — ';
      simSetPrompt(S.cableUnlocked ? (pre + 'PLUG IN REALITY.CABLE') : 'REALITY.CABLE LOCKED — LOOK UP');
    } else {
      simClearPrompt();
    }
  }
  function simStartExit(local) {
    if (S.phase !== 'idle' || S.cutActive) return false;
    if (local && !S.cableUnlocked) {
      try { if (typeof showToast === 'function') showToast('THE CABLE IS LOCKED — LOOK UP', false); } catch (e) { }
      return false;
    }
    if (S.mgActive || S.mgPhase !== 'idle') simMgCancel();
    S.phase = 'exit'; S.t = 0; S.phaseT = 0; S.locked = true; S.role = local ? 1 : 2; S.switched2 = false; S.plugK = 0;
    simClearPrompt();
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = false; } catch (e) { }
    if (R.socketGlow && R.socketGlow.material && R.socketGlow.material.color) R.socketGlow.material.color.setHex(0x4dff9e);
    try {
      const A = simAudio();
      if (A) {
        simSet('humG', 0.02, 0.15); simSet('droneG', 0.02, 0.15); simSet('lidG', 0, 0.1);
        simQuietPlugSfx();
      }
    } catch (e) { }
    if (local && simNetOn()) { try { if (typeof extraSend === 'function') extraSend({ t: 'sim', act: 'exit', i: (typeof MP !== 'undefined' && MP && MP.myId) || '' }); } catch (e) { } }
    try { if (typeof haptic === 'function') haptic('light'); } catch (e) { }
    return true;
  }
  function simExitTick(dt) {
    const t = (S.t += dt);
    /* plug slides into the socket */
    S.plugK = SMOOTH(Math.min(1, t / 0.34));
    if (R.plug) {
      const k = S.plugK;
      R.plug.position.set(0.42 + (0.12 - 0.42) * k, 0.72 + (0.86 - 0.72) * k, 0.36 + (0.27 - 0.36) * k);
      R.plug.rotation.x = -0.35 * k;
    }
    applyLidPose(0);
    if (R.hand) R.hand.visible = false;
    if (R.spaceG) R.spaceG.visible = false;
    try {
      const A = R.audio;
      if (A) { simSet('humG', 0.015, 0.2); simSet('droneG', 0.015, 0.2); simSet('lidG', 0, 0.2); }
    } catch (e) { }
    const w = Math.max(0, Math.min(1, (t - 0.45) / 0.38));
    if (!S.switched2) simUiFlash(w);
    if (!S.switched2 && t >= 0.95) {
      S.switched2 = true;
      if (R.simG) R.simG.visible = false;
      worldRoot.visible = true;
      if (S.simCols) { for (let i = colliders.length - 1; i >= 0; i--) if (S.simCols.indexOf(colliders[i]) >= 0) colliders.splice(i, 1); }
      if (S.colSaved) { for (const e of S.colSaved) e.c.off = e.off; }
      S.simCols = null; S.colSaved = null;
      simRestoreHouse();
      if (R.simAmb) R.simAmb.intensity = 0; if (R.simSun) R.simSun.intensity = 0; if (R.simFill) R.simFill.intensity = 0; if (R.simAlienKey) R.simAlienKey.intensity = 0;
      // after the simulation encounter ends, spawn back in the main room (bedroom start), not at the glass door
      {
        const hs = (typeof START !== 'undefined' && START) ? START : { x: -0.58 * (typeof WORLD_SCALE !== 'undefined' ? WORLD_SCALE : 1.25), z: 0.46 * (typeof WORLD_SCALE !== 'undefined' ? WORLD_SCALE : 1.25), yaw: -0.24, pitch: -0.04 };
        player.x = hs.x; player.y = 0; player.z = hs.z; player.yaw = hs.yaw; player.pitch = hs.pitch;
      }
      player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
      applyLidPose(0); S.lidLift = 0;
      if (R.hand) R.hand.visible = false;
      if (R.spaceG) R.spaceG.visible = false;
      if (R.plug) { R.plug.position.set(R.plugHome.x, R.plugHome.y, R.plugHome.z); R.plug.rotation.x = 0; }
      if (R.socketGlow && R.socketGlow.material && R.socketGlow.material.color) R.socketGlow.material.color.setHex(0xff2b55);
      try { if (S.propVis) { for (const e of S.propVis) e.g.visible = e.v; } S.propVis = null; } catch (e) { }
      try { const PR = W.__props; if (PR && PR.FAN && PR.FAN.g && S.fanVis !== undefined) PR.FAN.g.visible = S.fanVis; } catch (e) { }
      try { if (typeof chSetDogHidden === 'function') chSetDogHidden(false); } catch (e) { }
      S.locked = false;
      simMgRestoreCursor();
      try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
      try { if (typeof showToast === 'function') showToast('REALITY RESTORED', true); } catch (e) { }
      S.hits = 0; drawDoorCracks(); if (R.crackMat) R.crackMat.opacity = 0; S.crackCd = 2.5;
      S.cableUnlocked = false; S.cutDone = false; S.cutActive = false;
      simClearPrompt();
    }
    if (t >= 0.95) {
      const fo = Math.max(0, 1 - (t - 0.95) / 0.75);
      simUiFlash(fo);
      if (t >= 1.7) {
        const wasPhase = S.phase;
        S.phase = 'off'; S.t = 0; simUiFlash(0); S.saved = null;
        simMgCancel(); simMgRestoreCursor();
        try { simStopLoops(0.08); } catch (e) { }
        if (wasPhase !== 'off') {
          try { if (typeof window.__onSimEncounterDone === 'function') window.__onSimEncounterDone(); } catch (e) { }
          try { window.dispatchEvent(new CustomEvent('sim-encounter-done')); } catch (e) { }
        }
      }
    }
  }

  /* ---------- hooks ---------- */
  frameHooks.push(function simFrame(dt) {
    if (!(dt > 0)) dt = 0.016; if (dt > 0.05) dt = 0.05;
    if (R.crackMat && S.hits > 0) {
      S.crackPulse = Math.max(0, S.crackPulse - dt * 2.2);
      R.crackMat.opacity = Math.max(0, 0.8 + S.crackPulse * 0.2 * Math.sin(S.phaseT * 34 + S.crackPulse * 10));
    }
    if (S.crackCd > 0) S.crackCd = Math.max(0, S.crackCd - dt);
    if (S.phase === 'off') return;
    S.phaseT += dt;
    simDimHouseFrame();
    if (S.locked) {
      try { for (const k in keys) keys[k] = false; } catch (e) { }
      player.vx = 0; player.vz = 0;
      if (S.phase === 'enter' || S.phase === 'exit') { player.vy = 0; player.y = 0; player.onGround = true; }
      try { if (typeof MOVE !== 'undefined' && MOVE) { MOVE.blocking = false; if (MOVE.rollT > 0) MOVE.rollT = 0; } } catch (e) { }
      try { if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.atk && FIGHT.atk.on) FIGHT.atk.on = false; } catch (e) { }
    }
    if (S.phase === 'enter') simEnterTick(dt);
    else if (S.phase === 'idle') simIdleTick(dt);
    else if (S.phase === 'exit') simExitTick(dt);
  });
  /* sim-space world bounds while the player is inside the void room */
  try {
    const simPrevInWorld = inWorld;
    inWorld = function (x, z, m) {
      if (simSpaceActive()) {
        const r = m || 0;
        return x > S.bx1 + r && x < S.bx2 - r && z > S.bz1 + r && z < S.bz2 - r;
      }
      return simPrevInWorld(x, z, m);
    };
  } catch (e) { }
  try {
    const simOrigAttack = (typeof triggerAttack === 'function') ? triggerAttack : null;
    if (simOrigAttack) {
      triggerAttack = function (action) {
        if (S.mgActive) return;
        const wasOn = (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.atk) ? FIGHT.atk.on : false;
        const r = simOrigAttack.apply(this, arguments);
        try { if (S.phase === 'off' && !wasOn && FIGHT && FIGHT.atk && FIGHT.atk.on) simDoorHit(action || 'light'); } catch (e) { }
        return r;
      };
      if (W.__room) W.__room.attack = triggerAttack;
      if (W.__fight) W.__fight.attack = triggerAttack;
    }
  } catch (e) { }
  try {
    const simOrigUse = doUse;
    doUse = function () {
      if (S.phase === 'enter' || (S.phase === 'exit' && S.locked)) return true;
      if (S.mgActive) return true;
      if (S.phase === 'idle') {
        if (S.cutActive) return true;
        const nearPed = Math.hypot(player.x - S.pedX, player.z - S.pedZ) < 2.15 && player.y < 1.4 && (!(typeof lookingAt === 'function') || lookingAt(S.pedX, 1.15, S.pedZ, 0.35));
        if (nearPed) {
          if (S.cableUnlocked) simStartMinigame();
          else {
            try { if (typeof showToast === 'function') showToast('THE CABLE IS LOCKED — LOOK UP', false); } catch (e) { }
          }
        }
        return true;
      }
      return simOrigUse ? simOrigUse() : false;
    };
    if (W.__room) W.__room.use = doUse;
  } catch (e) { }
  try {
    const simPrevExtra = (typeof handleExtraMsg === 'function') ? handleExtraMsg : null;
    handleExtraMsg = function (d) {
      if (d && d.t === 'sim') {
        try {
          if (d.act === 'enter') { if (S.phase === 'off') simEnter(2); }
          else if (d.act === 'exit') { if (S.phase === 'idle') simStartExit(false); }
        } catch (e) { }
        return true;
      }
      return simPrevExtra ? simPrevExtra(d) : false;
    };
  } catch (e) { }

  /* ---------------- boot build ---------------- */
  buildSim(); buildLights(); buildDoorCracks();
  try { simMgEnsureDom(); } catch (e) { }
  try { simAudio(); } catch (e) { S.audioOk = false; }

  Object.assign(R, {
    simAudio, simSet, simImpulse: function () { }, simThud: function () { }, simSurge: function () { }, simEchoStep: function () { },
    simEnter, simStartExit, simStartMinigame, simDoorHit, simNearDoor, buildDoorCracks, simUpgradeDog, simStartCutscene,
    simSpaceActive, simRestoreHouse
  });
  W.__sim.R = R;
  W.__sim.enter = simEnter; W.__sim.exit = () => simStartExit(true); W.__sim.hit = () => simDoorHit('light'); W.__sim.door = simNearDoor;
  W.__sim.cutscene = simStartCutscene;
  W.__sim.cable = simStartMinigame;
  W.__sim.abort = () => {
    if (S.phase === 'off') return false;
    try { if (S.mgActive || S.mgPhase !== 'idle') { simMgCancel(); simMgRestoreCursor(); } } catch (e) { }
    if (S.phase === 'exit') { S.t = Math.max(S.t, 0.96); return true; }
    try { if (S.cutActive) simEndCutscene(); } catch (e) { }
    if (S.phase === 'enter') { S.phase = 'idle'; S.t = 0; S.locked = false; }
    if (S.phase === 'idle') return simStartExit(false);
    return false;
  };
  W.__sim.prereqMet = simPrereqMet;
  W.__sim.layoutAliens = layoutAliens;
  W.__sim.minigame = {
    start: simStartMinigame,
    state: () => ({
      active: S.mgActive, round: S.mgRound + 1, rounds: SIM_MG_TOTAL, counts: SIM_MG_COUNTS.slice(), grid: S.mgSize, gridSizes: SIM_MG_ROUNDS.map(r => r.n),
      phase: S.mgPhase, pattern: S.mgPattern.slice(), input: S.mgInput.slice(), timer: S.mgTimer, wrong: S.mgWrong, lives: S.mgLives == null ? 3 : S.mgLives
    }),
    pattern: () => S.mgPattern.slice(),
    click: (i) => simMgClickCell(i),
    fail: () => {
      if (!S.mgActive || S.mgPhase !== 'input') return false;
      for (let i = 0; i < 25; i++) if (S.mgPattern.indexOf(i) < 0 && S.mgInput.indexOf(i) < 0) return simMgClickCell(i);
      return false;
    },
    skipShow: () => {
      if (!S.mgActive || S.mgPhase !== 'show') return false;
      S.mgPhase = 'input'; S.mgTimer = 0; simMgPaint();
      simMgSetMsg('RECALL THE PATTERN · 0/' + S.mgPattern.length, 'input');
      return true;
    },
    solveRound: () => {
      if (!S.mgActive || S.mgPhase !== 'input') return false;
      const pat = S.mgPattern.slice();
      for (let i = 0; i < pat.length && S.mgPhase === 'input'; i++) simMgClickCell(pat[i]);
      return true;
    },
    finish: () => {
      if (!S.mgActive) return false;
      let guard = 0;
      while (S.mgActive && S.mgPhase !== 'win' && guard++ < 30) {
        if (S.mgPhase === 'show') { S.mgPhase = 'input'; S.mgTimer = 0; simMgPaint(); simMgSetMsg('RECALL THE PATTERN · 0/' + S.mgPattern.length, 'input'); }
        else if (S.mgPhase === 'input') { const pat = S.mgPattern.slice(); for (let i = 0; i < pat.length && S.mgPhase === 'input'; i++) simMgClickCell(pat[i]); }
        else if (S.mgPhase === 'clear') { S.mgRound++; simMgBeginRound(); }
        else if (S.mgPhase === 'fail') { simMgFailRestart(); }
      }
      return S.mgPhase === 'win';
    },
    tick: (sec) => { if (!S.mgActive) return false; simMgTick(Math.max(0, +sec || 0)); return true; },
    close: () => {
      if (!S.mgActive && S.mgPhase === 'idle') return false;
      simMgCancel(); simMgRestoreCursor(); if (S.phase === 'idle') S.locked = false;
      return true;
    }
  };
  W.__sim.state = () => ({
    phase: S.phase, locked: S.locked, cutActive: S.cutActive, cutDone: S.cutDone, cableUnlocked: S.cableUnlocked,
    lidLift: S.lidLift, hits: S.hits, spaceOn: !!(R.spaceG && R.spaceG.visible), alienCount: R.aliens.length,
    alienScale: R.aliens.length ? R.aliens[0].scale.x : 0, dogFloatingY: R.simDogG ? R.simDogG.position.y : 0,
    dogNPC: !!R.simDogNPC, camFar: camera.far, shadows: !!(renderer && renderer.shadowMap && renderer.shadowMap.enabled),
    mgActive: S.mgActive, mgRound: S.mgRound + 1, mgRounds: SIM_MG_TOTAL, mgGrid: S.mgSize + 'x' + S.mgSize, mgPattern: S.mgPattern.slice(), mgPhase: S.mgPhase, mgTimer: Math.round(S.mgTimer), mgLives: S.mgLives == null ? 3 : S.mgLives,
    simPrereqMet: simPrereqMet(),
    player: { x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2), pitch: +player.pitch.toFixed(2) },
    room: { w: S.bx2 - S.bx1, d: S.bz2 - S.bz1, h: S.bh }, plugs: S.plugK
  });

  /* ---------------- warm-up task (compiles white void + aliens + hand in the loader) ---------------- */
  try {
    if (W.__prewarm) {
      const PW32 = { snapped: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 0, worldVis: true, bg: null, fog: null, far: 700, env: null, shadow: true, lights: [] };
      W.__prewarm.push({
        lazy: true, lazyPrio: 10,
        run: async () => {
          try { if (typeof chWaitForDog === 'function') await chWaitForDog(3500); } catch (e) { }
          try { buildSim(); buildLights(); buildDoorCracks(); simUpgradeDog(); } catch (e) { }
        },
        show: () => {
          if (!R.simG || S.phase !== 'off' || PW32.snapped) return;
          PW32.snapped = true;
          PW32.pos.copy(camera.position); PW32.quat.copy(camera.quaternion); PW32.fov = camera.fov;
          PW32.worldVis = worldRoot.visible; PW32.bg = scene.background; PW32.fog = scene.fog; PW32.far = camera.far;
          PW32.env = scene.environment; PW32.shadow = (renderer && renderer.shadowMap) ? renderer.shadowMap.enabled : true;
          PW32.lights = [];
          for (let i = 0; i < R.lights.length; i++) PW32.lights.push({ l: R.lights[i], i: R.lights[i].intensity });
          scene.traverse(o => { if (o.isLight && R.lights.indexOf(o) < 0) PW32.lights.push({ l: o, i: o.intensity }); });
          for (const e of PW32.lights) e.l.intensity = 0;
          try { renderer.shadowMap.enabled = false; } catch (e) { }
          scene.environment = null; scene.background = new THREE.Color(0xffffff); scene.fog = null;
          camera.far = 700; camera.updateProjectionMatrix();
          worldRoot.visible = false; R.simG.visible = true; if (R.spaceG) R.spaceG.visible = true;
          if (R.simAmb) R.simAmb.intensity = 0.62; if (R.simSun) R.simSun.intensity = 0.9; if (R.simFill) R.simFill.intensity = 0.28; if (R.simAlienKey) R.simAlienKey.intensity = 1.15;
          applyLidPose(1); if (R.hand) R.hand.visible = true;
          camera.position.set(CUT_CAM.x, CUT_CAM.y, CUT_CAM.z); camera.lookAt(CUT_CAM.tx, CUT_CAM.ty, CUT_CAM.tz); camera.updateMatrixWorld(true);
          layoutAliens(); simResetAliens();
        },
        hide: () => {
          if (!PW32.snapped) return;
          PW32.snapped = false;
          applyLidPose(0); if (R.hand) R.hand.visible = false;
          if (R.spaceG) R.spaceG.visible = false;
          R.simG.visible = false; worldRoot.visible = PW32.worldVis;
          scene.background = PW32.bg; scene.fog = PW32.fog; camera.far = PW32.far;
          try { scene.environment = PW32.env; } catch (e) { }
          try { if (renderer && renderer.shadowMap) renderer.shadowMap.enabled = PW32.shadow; } catch (e) { }
          for (const e of PW32.lights) { try { e.l.intensity = e.i; } catch (er) { } }
          if (R.simAmb) R.simAmb.intensity = 0; if (R.simSun) R.simSun.intensity = 0; if (R.simFill) R.simFill.intensity = 0; if (R.simAlienKey) R.simAlienKey.intensity = 0;
          camera.position.copy(PW32.pos); camera.quaternion.copy(PW32.quat); camera.fov = PW32.fov;
          camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
        }
      });
    }
  } catch (e) { }
})();
