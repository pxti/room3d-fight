/* ================= FEATURE PACK: HURT JAZZY -> PETA SWAT TACTICAL RESPONSE CUTSCENE =================
   - Triggered when the local player lands a melee/kick on Jazzy (living room, facing, within range + 0.6m)
     or fires the revolver within 6 m of her. 20 s cooldown.
   - Locks player input (window.__cutscene.active), stages 5 PETA SWAT officers (makeCharacter rigs,
     black tactical gear, canvas-texture PETA chest/back plates, assault rifles held shouldered with both hands),
     enters from the hall opening or bedroom doorway, surrounds the player at 1.6-2 m, fires bursts
     with pooled muzzle flashes/tracers/lights + pooled blood sprites, forces the player death and
     shows ELIMINATED, then cleans up ~1.2 s after death.
   - Self-contained IIFE so no top-level names collide with earlier parts. Exposes window.__peta. */
(() => {
  const PETA_T = {
    INTRO: 1.35,        // 'YOU HURT JAZZY' banner length
    ARRIVE: 3.95,       // all officers should be in the ring by now
    FIRE: 4.62,         // aim window 3.95 .. 4.62, then bursts
    END: 5.80,          // stop firing
    HOLD: 1.2,          // keep the scene after death
    HARD: 8.6,          // absolute safety cap
    COOLDOWN: 20
  };
  const P = {
    active: false, t: 0, phase: 'idle', cooldownUntil: -99, lastAc: -99,
    roundSeq: -1, lastRoundSt: '', killDone: false, killT: 0, b1: false, b2: false,
    shots: 0, sfxT: 0, shake: 0, lightIdx: 0, dirX: 0, dirZ: 1, room: 'living',
    camB: { x1: -1, x2: 1, z1: -1, z2: 1, y2: 2.2 }, ex: 0, ez: 0
  };
  window.__cutscene = { active: false };

  /* ------------------------------ materials / textures (shared, built once) ------------------------------ */
  const fabricOpt = (typeof fabricBump !== 'undefined' && fabricBump) ? { bumpMap: fabricBump, bumpScale: 0.006 } : {};
  const petaTex = canvasTex(256, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    g.font = '900 68px "Arial Black", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('PETA', w / 2, h / 2 + 4);
  });
  const petaVestMat = new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.86 });
  const petaVestDkMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.8 });
  const petaPouchMat = new THREE.MeshStandardMaterial({ color: 0x1e2128, roughness: 0.9 });
  const petaHelmetMat = new THREE.MeshStandardMaterial({ color: 0x121419, roughness: 0.42 });
  const petaHelmetDkMat = new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.56 });
  const petaBalaMat = new THREE.MeshStandardMaterial({ color: 0x0c0d11, roughness: 0.95, ...fabricOpt });
  const petaGlassMat = new THREE.MeshStandardMaterial({ color: 0x223343, roughness: 0.1, metalness: 0.35 });
  const petaGunMetalMat = new THREE.MeshStandardMaterial({ color: 0x25282e, roughness: 0.38, metalness: 0.6 });
  const petaGunDkMat = new THREE.MeshStandardMaterial({ color: 0x0e0f12, roughness: 0.62 });
  const petaGunPolyMat = new THREE.MeshStandardMaterial({ color: 0x16171b, roughness: 0.8 });
  const petaTextMat = new THREE.MeshBasicMaterial({
    map: petaTex, transparent: true, alphaTest: 0.25, depthWrite: false,
    toneMapped: false, fog: false, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });
  const petaShadowTex = (typeof shadowBlobTex !== 'undefined') ? shadowBlobTex : null;
  // crisp muzzle-flash sprite (star + side jets), grayscale so the sprite material colour tints it
  const petaFlashTex = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const jet = (ang, len, wd, a) => {
      g.save(); g.translate(64, 64); g.rotate(ang);
      const gr = g.createLinearGradient(0, 0, len, 0);
      gr.addColorStop(0, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(0.45, 'rgba(255,236,190,' + (a * 0.7) + ')'); gr.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, -wd); g.lineTo(len, 0); g.lineTo(0, wd); g.closePath(); g.fill();
      g.restore();
    };
    for (let i = 0; i < 8; i++) jet(i * Math.PI / 4 + 0.12, i % 2 ? 34 : 58, i % 2 ? 7 : 11, i % 2 ? 0.7 : 0.95);
    const core = g.createRadialGradient(64, 64, 0, 64, 64, 30);
    core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.35, 'rgba(255,246,214,.9)'); core.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = core; g.beginPath(); g.arc(64, 64, 30, 0, 6.2832); g.fill();
  });

  /* ------------------------------ DOM banner (inline styled; created once) ------------------------------ */
  const petaBanner = document.createElement('div');
  petaBanner.id = 'peta-banner';
  petaBanner.style.cssText = 'position:absolute;left:50%;top:15%;transform:translate(-50%,-50%);text-align:center;opacity:0;transition:opacity .22s ease;pointer-events:none;white-space:nowrap;z-index:12';
  const petaBannerMain = document.createElement('div');
  petaBannerMain.style.cssText = 'font-family:"Segoe UI",system-ui,sans-serif;font-weight:900;letter-spacing:.06em;font-size:48px;line-height:1.02;color:#fff;text-shadow:0 0 22px rgba(255,255,255,.4),0 2px 4px rgba(0,0,0,.95),0 4px 18px rgba(0,0,0,.85)';
  const petaBannerSub = document.createElement('div');
  petaBannerSub.style.cssText = 'margin-top:10px;display:inline-block;font-family:"Segoe UI",system-ui,sans-serif;font-size:11.5px;letter-spacing:.17em;font-weight:600;color:#e6e6e6;background:rgba(0,0,0,.88);border:1px solid rgba(255,255,255,.3);border-radius:3px;padding:5px 14px;text-shadow:0 1px 2px rgba(0,0,0,.9)';
  petaBannerSub.style.display = 'none';
  petaBanner.appendChild(petaBannerMain);
  petaBanner.appendChild(petaBannerSub);
  const petaUi = document.getElementById('ui') || document.body;
  petaUi.appendChild(petaBanner);
  const petaBaseBanner = document.getElementById('banner');
  const petaBasePrompt = document.getElementById('prompt');
  let petaBannerSig = '';
  function petaSetBanner(main, sub, color, big) {
    const sig = main + '|' + sub + '|' + (color || '') + '|' + (big ? '1' : '0');
    if (sig === petaBannerSig) { petaBanner.style.opacity = '1'; return; }
    petaBannerSig = sig;
    petaBannerMain.textContent = main || '';
    petaBannerMain.style.color = '#ffffff';
    if (big) {
      petaBannerMain.style.fontSize = '68px';
      petaBannerMain.style.letterSpacing = '.08em';
      petaBannerMain.style.textShadow = '0 0 28px rgba(255,255,255,.5),0 2px 6px rgba(0,0,0,.95),0 4px 22px rgba(0,0,0,.9)';
    } else {
      petaBannerMain.style.fontSize = '48px';
      petaBannerMain.style.letterSpacing = '.06em';
      petaBannerMain.style.textShadow = '0 0 22px rgba(255,255,255,.4),0 2px 4px rgba(0,0,0,.95),0 4px 18px rgba(0,0,0,.85)';
    }
    petaBannerSub.textContent = sub || '';
    petaBannerSub.style.display = sub ? 'inline-block' : 'none';
    petaBanner.style.opacity = '1';
  }
  function petaHideBanner() { petaBanner.style.opacity = '0'; petaBannerSig = ''; }

  /* ------------------------------ pooled scratch objects ------------------------------ */
  const PT = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0),
    down: new THREE.Vector3(0, -1, 0),
    v1: new THREE.Vector3(), v2: new THREE.Vector3(), v3: new THREE.Vector3(), v4: new THREE.Vector3(), v5: new THREE.Vector3(),
    q1: new THREE.Quaternion(), m1: new THREE.Matrix4(),
    pos: { x: 0, y: 1.25, z: 0 }, dir: { x: 0, z: 1 }
  };

  /* ------------------------------ pooled blood sprites ------------------------------ */
  const bloodMatA = (typeof fxBloodA !== 'undefined') ? fxBloodA : new THREE.SpriteMaterial({ map: petaTex, color: 0x9a1512, transparent: true, opacity: 0.95, depthWrite: false, fog: false });
  const bloodMatB = (typeof fxBloodB !== 'undefined') ? fxBloodB : new THREE.SpriteMaterial({ map: petaTex, color: 0x660a09, transparent: true, opacity: 0.95, depthWrite: false, fog: false });
  const PETA_BLOOD = [];
  for (let i = 0; i < 48; i++) {
    const sp = new THREE.Sprite(i % 2 ? bloodMatA : bloodMatB);
    sp.visible = false; sp.renderOrder = 3;
    scene.add(sp);
    PETA_BLOOD.push({ sp, vx: 0, vy: 0, vz: 0, ttl: 0, max: 1, s: 0.06 });
  }
  function petaSpawnBlood(n, dx, dz) {
    if (typeof player === 'undefined') return;
    const rx = -dz, rz = dx;
    for (let k = 0; k < n; k++) {
      let b = null;
      for (let i = 0; i < PETA_BLOOD.length; i++) if (PETA_BLOOD[i].ttl <= 0) { b = PETA_BLOOD[i]; break; }
      if (!b) return;
      const p = b.sp.position;
      p.set(
        player.x - Math.sin(player.yaw) * 0.14 + (Math.random() - 0.5) * 0.26,
        player.y + 1.22 + (Math.random() - 0.5) * 0.34,
        player.z - Math.cos(player.yaw) * 0.14 + (Math.random() - 0.5) * 0.26
      );
      const s = 0.045 + Math.random() * 0.085;
      b.s = s; b.sp.scale.set(s, s, 1);
      const fw = 0.7 + Math.random() * 1.9;
      b.vx = dx * fw + rx * (Math.random() - 0.5) * 2.3;
      b.vz = dz * fw + rz * (Math.random() - 0.5) * 2.3;
      b.vy = 0.45 + Math.random() * 2.1;
      b.ttl = 0.42 + Math.random() * 0.5; b.max = b.ttl;
      b.sp.visible = true;
    }
  }
  function petaUpdateBlood(dt) {
    for (let i = 0; i < PETA_BLOOD.length; i++) {
      const b = PETA_BLOOD[i];
      if (b.ttl <= 0) continue;
      b.ttl -= dt;
      if (b.ttl <= 0) { b.sp.visible = false; continue; }
      b.vy -= 9.6 * dt;
      const p = b.sp.position;
      p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt;
      if (p.y < 0.022 && b.vy < 0) { p.y = 0.022; b.vy = 0; b.vx *= 0.35; b.vz *= 0.35; }
      const k = b.ttl < 0.14 ? b.ttl / 0.14 : 1;
      const s = b.s * k; b.sp.scale.set(s, s, 1);
    }
  }

  /* ------------------------------ pooled muzzle lights ------------------------------ */
  const PETA_LIGHTS = [];
  for (let i = 0; i < 3; i++) {
    const light = new THREE.PointLight(0xffd28a, 0, 5.6, 2);
    light.position.set(0, 1.4, 0);
    scene.add(light);
    PETA_LIGHTS.push({ light, ttl: 0, max: 0.07 });
  }
  function petaUpdateLights(dt) {
    for (let i = 0; i < PETA_LIGHTS.length; i++) {
      const L = PETA_LIGHTS[i];
      if (L.ttl <= 0) continue;
      L.ttl -= dt;
      if (L.ttl <= 0) { L.light.intensity = 0; continue; }
      const k = L.ttl / L.max;
      L.light.intensity = 5.0 * k * k;
    }
  }

  /* ------------------------------ assault rifle (business end along -y in rifle space) ------------------------------ */
  function petaBuildRifle() {
    const g = new THREE.Group();
    rbox(0.052, 0.30, 0.088, 0.012, petaGunMetalMat, 0, -0.02, 0, { parent: g, cast: false, recv: false });
    rbox(0.062, 0.20, 0.074, 0.016, petaGunPolyMat, 0, -0.225, 0, { parent: g, cast: false, recv: false });   // handguard
    cyl(0.011, 0.011, 0.26, petaGunDkMat, 0, -0.30, 0, { parent: g, seg: 10, cast: false, recv: false });      // barrel
    cyl(0.020, 0.018, 0.10, petaGunPolyMat, 0, -0.46, 0, { parent: g, seg: 10, cast: false, recv: false });    // suppressor
    rbox(0.048, 0.17, 0.066, 0.014, petaGunPolyMat, 0, 0.205, 0, { parent: g, cast: false, recv: false });      // stock
    rbox(0.058, 0.065, 0.038, 0.012, petaGunDkMat, 0, 0.295, 0, { parent: g, cast: false, recv: false });      // butt pad
    rbox(0.038, 0.15, 0.07, 0.01, petaGunDkMat, 0, -0.115, 0.065, { parent: g, rx: 0.28, cast: false, recv: false }); // magazine
    rbox(0.036, 0.10, 0.052, 0.01, petaGunPolyMat, 0, -0.045, 0.052, { parent: g, rx: -0.34, cast: false, recv: false }); // grip
    rbox(0.036, 0.05, 0.04, 0.008, petaGunDkMat, 0, 0.03, -0.062, { parent: g, cast: false, recv: false });     // optic block
    rbox(0.022, 0.036, 0.012, 0.004, petaGunMetalMat, 0, 0.03, -0.086, { parent: g, cast: false, recv: false }); // rail lens
    box(0.03, 0.012, 0.02, petaGunDkMat, 0, -0.13, -0.05, { parent: g, cast: false, recv: false });             // front sight
    box(0.014, 0.05, 0.01, petaGunDkMat, 0, 0.05, 0.062, { parent: g, cast: false, recv: false });              // charging handle
    return g;
  }

  /* ------------------------------ SWAT officer gear + rig ------------------------------ */
  function petaBuildOfficer(idx) {
    if (typeof makeCharacter !== 'function') return null;
    const look = {
      skin: 0xd2a488, shirt: 0x15171c, pants: 0x0f1115, shoes: 0x07080a, hair: 0x0a0a0c, eye: 0x23262c,
      body: (idx % 2) ? 'athletic' : 'heavy', height: 1.03 + (idx % 2) * 0.02, hairStyle: 'buzz',
      headphones: false, glasses: false, cap: false, beard: false, procedural: true
    };
    const g = makeCharacter(look, { procedural: true });
    if (typeof applyCharacterLook === 'function') applyCharacterLook(g, look);
    const parts = g.userData.parts;
    const torso = parts.torso, head = parts.head;

    /* black tactical vest (chest + back) with PETA lettering */
    rbox(0.46, 0.40, 0.31, 0.035, petaVestMat, 0, 0.30, 0, { parent: torso, cast: false, recv: false });
    rbox(0.085, 0.05, 0.29, 0.02, petaVestDkMat, -0.14, 0.495, 0, { parent: torso, cast: false, recv: false });
    rbox(0.085, 0.05, 0.29, 0.02, petaVestDkMat, 0.14, 0.495, 0, { parent: torso, cast: false, recv: false });
    rbox(0.24, 0.05, 0.24, 0.02, petaVestDkMat, 0, 0.525, 0.006, { parent: torso, cast: false, recv: false });
    rbox(0.46, 0.04, 0.31, 0.014, petaVestDkMat, 0, 0.24, 0, { parent: torso, cast: false, recv: false });      // cummerbund seam
    for (let k = -1; k <= 1; k++) {
      rbox(0.092, 0.11, 0.05, 0.014, petaPouchMat, k * 0.125, 0.155, -0.168, { parent: torso, cast: false, recv: false });
      rbox(0.095, 0.022, 0.054, 0.008, petaVestDkMat, k * 0.125, 0.205, -0.17, { parent: torso, cast: false, recv: false });
    }
    rbox(0.11, 0.15, 0.055, 0.014, petaPouchMat, 0.0, 0.19, 0.17, { parent: torso, cast: false, recv: false });  // back radio pouch
    cyl(0.008, 0.008, 0.13, petaGunDkMat, 0.05, 0.30, 0.172, { parent: torso, seg: 8, cast: false, recv: false }); // antenna
    sph(0.04, petaVestMat, -0.235, 0.44, 0, { parent: torso, sc: [0.62, 0.62, 1.1], ws: 12, hs: 8, cast: false, recv: false });
    sph(0.04, petaVestMat, 0.235, 0.44, 0, { parent: torso, sc: [0.62, 0.62, 1.1], ws: 12, hs: 8, cast: false, recv: false });
    // white PETA on chest (front faces -z) and back
    plane(0.31, 0.115, petaTextMat, 0, 0.375, -0.1615, { parent: torso, ry: Math.PI, cast: false, recv: false });
    plane(0.31, 0.115, petaTextMat, 0, 0.375, 0.1615, { parent: torso, ry: 0, cast: false, recv: false });

    /* balaclava + black helmet */
    sph(0.111, petaBalaMat, 0, 0.012, 0.032, { parent: head, sc: [0.95, 1.0, 0.86], ws: 18, hs: 12, cast: false, recv: false });
    rbox(0.18, 0.125, 0.19, 0.06, petaBalaMat, 0, -0.048, 0.002, { parent: head, cast: false, recv: false });
    rbox(0.15, 0.036, 0.03, 0.012, petaGlassMat, 0, 0.032, -0.099, { parent: head, cast: false, recv: false });   // visor / goggles
    mesh(new THREE.TorusGeometry(0.105, 0.008, 6, 20), petaHelmetDkMat, 0, 0.032, 0.004, { parent: head, rx: Math.PI / 2, sc: [1, 1.02, 1], cast: false, recv: false });
    mesh(new THREE.SphereGeometry(0.121, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), petaHelmetMat, 0, 0.036, 0.004, { parent: head, sc: [1.0, 1.0, 1.06], cast: false, recv: false });
    mesh(new THREE.TorusGeometry(0.113, 0.013, 8, 22), petaHelmetDkMat, 0, 0.036, 0.004, { parent: head, rx: Math.PI / 2, sc: [1.0, 1.05, 1], cast: false, recv: false });
    for (const sx of [-1, 1]) {
      cyl(0.038, 0.038, 0.03, petaHelmetDkMat, sx * 0.112, 0.0, 0.012, { parent: head, rz: Math.PI / 2, seg: 12, cast: false, recv: false });
      rbox(0.028, 0.085, 0.085, 0.012, petaHelmetMat, sx * 0.104, -0.02, 0.022, { parent: head, cast: false, recv: false });
    }
    box(0.04, 0.045, 0.022, petaHelmetDkMat, 0, 0.078, -0.104, { parent: head, cast: false, recv: false });        // NVG mount
    box(0.008, 0.008, 0.10, petaHelmetDkMat, -0.098, -0.022, -0.055, { parent: head, ry: -0.55, cast: false, recv: false }); // mic boom
    sph(0.012, petaHelmetDkMat, -0.072, -0.026, -0.104, { parent: head, ws: 8, hs: 6, cast: false, recv: false });

    /* rifle carried in a two-hand grip: mounted on the officer root in front of the chest so both
       arms can be IK-solved onto the pistol grip / handguard every frame (see petaPoseArm) */
    const rifle = petaBuildRifle();
    rifle.rotation.order = 'YXZ';
    rifle.position.set(-0.08, 1.18, -0.22);
    rifle.rotation.set(Math.PI / 2 - 0.65, -0.35, 0);
    g.add(rifle);

    g.rotation.order = 'YXZ';
    scene.add(g);
    g.visible = false;

    /* per-officer flash sprite + tracer mesh */
    const flashMat = new THREE.SpriteMaterial({
      map: petaFlashTex, color: 0xffd27a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false
    });
    const flashSpr = new THREE.Sprite(flashMat);
    flashSpr.visible = false; flashSpr.scale.set(0.5, 0.5, 1);
    scene.add(flashSpr);
    const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    const tracer = new THREE.Mesh(PETA_TRACER_GEO, tracerMat);
    tracer.visible = false; scene.add(tracer);

    /* soft ground shadow */
    let blob = null;
    if (petaShadowTex) {
      blob = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: petaShadowTex, color: 0x000000, transparent: true, opacity: 0.46, depthWrite: false, fog: false }));
      blob.rotation.x = -Math.PI / 2; blob.renderOrder = 2; scene.add(blob); blob.visible = false;
    }

    return {
      g, parts, rifle, flashMat, flashSpr, tracer, tracerMat, blob,
      x: 0, z: 0, yaw: 0, sx: 0, sz: 0, wx: 0, wz: 0, tx: 0, tz: 0,
      len1: 1, len2: 1, total: 2, dist: 0, speed: 3, startT: 1, arrived: false,
      phase: 0, v: 0, aimK: 0, recoil: 0, shotT: 0, b0: 0, flashT: 0, tracerT: 0
    };
  }
  const PETA_TRACER_GEO = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  const PETA_OFF = [];
  let PETA_READY = false;
  try {
    for (let i = 0; i < 5; i++) {
      const o = petaBuildOfficer(i);
      if (o) PETA_OFF.push(o);
    }
    PETA_READY = PETA_OFF.length === 5;
  } catch (e) {
    PETA_READY = false;
  }

  /* ------------------------------ helpers ------------------------------ */
  function petaWrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  function petaLerp(a, b, k) { return a + (b - a) * k; }
  function petaClearKeys() {
    if (typeof keys !== 'undefined' && keys) { for (const k in keys) keys[k] = false; }
  }
  function petaLockInput() {
    if (typeof player === 'undefined' || !player) return;
    petaClearKeys();
    if (typeof TOUCH !== 'undefined' && TOUCH) { TOUCH.joyX = 0; TOUCH.joyY = 0; TOUCH.run = false; }
    player.vx = 0; player.vz = 0;
    if (!player.onGround && player.vy > 0) player.vy = 0;
    if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.rollCd = Math.max(MOVE.rollCd, 0.25); MOVE.blocking = false; }
    if (typeof FIGHT !== 'undefined' && FIGHT) {
      FIGHT.atk.on = false; FIGHT.cd = Math.max(FIGHT.cd, 0.22);
    }
  }

  /* ------------------------------ ring placement around the player ------------------------------ */
  const PETA_RADII = [1.72, 1.56, 1.9, 1.48, 1.64];
  const PETA_OFFS = [0, 0.2, -0.2, 0.42, -0.42, 0.7, -0.7, 1.0, -1.0, 1.35, -1.35, 1.75, -1.75, 2.2, -2.2];
  function petaPickRingSlot(slot, n, baseA) {
    const p = player;
    let bestX = p.x + Math.cos(baseA + slot * Math.PI * 2 / n) * 1.7;
    let bestZ = p.z + Math.sin(baseA + slot * Math.PI * 2 / n) * 1.7;
    for (let oi = 0; oi < PETA_OFFS.length; oi++) {
      const off = PETA_OFFS[oi];
      for (let ri = 0; ri < PETA_RADII.length; ri++) {
        const r = PETA_RADII[ri];
        const a = baseA + slot * Math.PI * 2 / n + off;
        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        // room containment (living or bedroom, with wall margin)
        const inLiv = x > LIVING.x1 + 0.3 && x < LIVING.x2 - 0.3 && z > LIVING.z1 - 0.05 && z < LIVING.z2 - 0.3;
        const inBed = x > -ROOM.hw + 0.3 && x < ROOM.hw - 0.3 && z > -ROOM.hd + 0.3 && z < ROOM.hd + 0.05;
        if (!inLiv && !inBed) continue;
        if (typeof hits === 'function' && hits(x, z, 0)) continue;
        let clash = false;
        for (let j = 0; j < slot; j++) {
          const o = PETA_OFF[j];
          if (Math.hypot(o.tx - x, o.tz - z) < 0.85) { clash = true; break; }
        }
        if (clash) continue;
        bestX = x; bestZ = z;
        return { x: bestX, z: bestZ };
      }
    }
    return { x: bestX, z: bestZ };
  }

  /* ------------------------------ cutscene lifecycle ------------------------------ */
  function petaBegin(reason) {
    if (window.__antivirusMode && window.__antivirusMode()) return false;   // ordinary house sim: no PETA / no boss encounters
    if (P.active || !PETA_READY) return false;
    if (typeof player === 'undefined' || typeof camera === 'undefined' || typeof FIGHT === 'undefined') return false;
    P.active = true;
    window.__cutscene.active = true;
    if (typeof poseAct === 'function') poseAct('blockHit', 0.9);
    P.t = 0; P.killDone = false; P.killT = 0; P.b1 = false; P.b2 = false; P.phase = 'hurt';
    P.shots = 0; P.sfxT = 0; P.shake = 0; P.lightIdx = 0;
    P.cooldownUntil = (typeof totalT === 'number' ? totalT : 0) + PETA_T.COOLDOWN;
    P.waitedReason = reason || 'melee';

    const p = player;
    const bed = p.z < ROOM.hd + 0.1 && Math.abs(p.x) < ROOM.hw + 0.2;
    if (bed) {
      P.room = 'bed';
      P.ex = (typeof DOOR !== 'undefined') ? DOOR.cx : -0.74 * WORLD_SCALE;
      P.ez = ROOM.hd;
      P.camB.x1 = -ROOM.hw + 0.26; P.camB.x2 = ROOM.hw - 0.26;
      P.camB.z1 = -ROOM.hd + 0.26; P.camB.z2 = ROOM.hd - 0.06;
      P.camB.y2 = ROOM.h - 0.22;
      if (typeof DOOR !== 'undefined' && DOOR && !DOOR.open && typeof interactDoor === 'function') {
        try { interactDoor(); } catch (e) { }
      }
    } else {
      P.room = 'living';
      P.ex = LIVING.x2;
      P.ez = (typeof HALL !== 'undefined') ? (HALL.z1 + HALL.z2) * 0.5 : 3.875;
      P.camB.x1 = LIVING.x1 + 0.28; P.camB.x2 = LIVING.x2 - 0.28;
      P.camB.z1 = LIVING.z1 + 0.25; P.camB.z2 = LIVING.z2 - 0.28;
      P.camB.y2 = LIVING.h - 0.24;
    }
    let dx = p.x - P.ex, dz = p.z - P.ez; const dl = Math.hypot(dx, dz);
    if (dl > 0.05) { P.dirX = dx / dl; P.dirZ = dz / dl; }
    else { P.dirX = -Math.sin(p.yaw); P.dirZ = -Math.cos(p.yaw); }
    const baseA = Math.atan2(P.ez - p.z, P.ex - p.x);
    const n = PETA_OFF.length;

    for (let i = 0; i < n; i++) {
      const o = PETA_OFF[i];
      const ring = petaPickRingSlot(i, n, baseA);
      o.tx = ring.x; o.tz = ring.z;
      let sx, sz, wx, wz;
      if (P.room === 'bed') {
        const dcx = P.ex;
        sx = dcx + (i - 2) * 0.17; sz = 3.02 + (i % 2) * 0.22;
        wx = dcx + (i - 2) * 0.05; wz = 2.36 + (i % 3) * 0.035;
      } else {
        sx = LIVING.x2 + 0.75 + (4 - i) * 0.33;
        sz = 3.875 + ((i % 2) ? 0.13 : -0.11) + (i - 2) * 0.03;
        wx = LIVING.x2 - 0.36; wz = 3.875 + (i - 2) * 0.12;
      }
      o.sx = sx; o.sz = sz; o.wx = wx; o.wz = wz;
      o.len1 = Math.max(0.05, Math.hypot(wx - sx, wz - sz));
      o.len2 = Math.max(0.05, Math.hypot(o.tx - wx, o.tz - wz));
      o.total = o.len1 + o.len2;
      o.startT = 0.95 + i * 0.055;
      o.speed = Math.max(2.1, Math.min(5.2, o.total / Math.max(0.7, PETA_T.ARRIVE - o.startT - 0.14)));
      o.dist = 0; o.arrived = false; o.phase = 0; o.v = 0; o.aimK = 0; o.recoil = 0; o.shotT = 0;
      o.b0 = i * 0.026; o.flashT = 0; o.tracerT = 0;
      o.x = sx; o.z = sz;
      o.yaw = Math.atan2(-(wx - sx), -(wz - sz));
      o.g.visible = true; o.g.position.set(sx, 0, sz); o.g.rotation.y = o.yaw;
      o.g.scale.set(1, 1, 1);
      o.flashSpr.visible = false; o.flashMat.opacity = 0;
      o.tracer.visible = false;
      if (o.blob) { o.blob.visible = true; o.blob.position.set(sx, 0.014, sz); }
    }
    for (let i = 0; i < PETA_LIGHTS.length; i++) { PETA_LIGHTS[i].ttl = 0; PETA_LIGHTS[i].light.intensity = 0; }
    for (let i = 0; i < PETA_BLOOD.length; i++) { PETA_BLOOD[i].ttl = 0; PETA_BLOOD[i].sp.visible = false; }

    // hide first-person view model, show the player's body for the cinematic
    if (typeof viewG !== 'undefined') viewG.visible = false;
    if (typeof kickLeg !== 'undefined') kickLeg.visible = false;
    if (typeof selfBody !== 'undefined' && selfBody) {
      if (selfBody.userData && selfBody.userData.setHeadVisible) selfBody.userData.setHeadVisible(true);
      selfBody.visible = true; selfBody.rotation.x = 0;
    }
    if (typeof selfShadow !== 'undefined' && selfShadow) selfShadow.visible = true;

    petaSetBanner('YOU HURT JAZZY', 'JAZZY YELPS · SOMEONE HEARD THAT', '#ffffff', false);
    if (petaBaseBanner) petaBaseBanner.style.visibility = 'hidden';
    if (petaBasePrompt) petaBasePrompt.style.visibility = 'hidden';
    if (typeof showToast === 'function') showToast('YOU HURT JAZZY', true);
    if (typeof sfx === 'function') sfx('woof', 0.9);
    petaLockInput();
    return true;
  }

  function petaKill() {
    if (P.killDone) return;
    if (typeof poseAct === 'function') poseAct('blockHit', 0.5);
    P.killDone = true; P.killT = P.t; P.phase = 'eliminated';
    petaSetBanner('ELIMINATED', 'JUSTICE FOR JAZZY', '#ff3a28', true);
    if (typeof showToast === 'function') showToast('ELIMINATED', true);
    let done = false;
    if (typeof killSelf === 'function') { try { killSelf(); done = true; } catch (e) { } }
    if (typeof FIGHT !== 'undefined' && FIGHT) {
      if (!done) { FIGHT.dead = true; FIGHT.atk.on = false; }
      FIGHT.deadAt = (typeof totalT === 'number') ? totalT : 0;
    }
    if (typeof sfx === 'function') { sfx('hurt', 1); }
    const cpos = PT.pos; cpos.x = player.x - Math.sin(player.yaw) * 0.15; cpos.y = player.y + 1.25; cpos.z = player.z - Math.cos(player.yaw) * 0.15;
    const cdir = PT.dir; cdir.x = P.dirX; cdir.z = P.dirZ;
    if (typeof spawnHitFx === 'function') {
      try { spawnHitFx(cpos, cdir, { heavy: true }); spawnHitFx(cpos, cdir, { heavy: true }); } catch (e) { }
    }
    petaSpawnBlood(14, P.dirX, P.dirZ);
    P.shake = 1;
  }

  function petaFinish() {
    if (!P.active) return;
    if (typeof poseAct === 'function') poseAct('', 0);
    P.active = false;
    window.__cutscene.active = false;
    P.phase = 'idle';
    for (let i = 0; i < PETA_OFF.length; i++) {
      const o = PETA_OFF[i];
      o.g.visible = false;
      o.flashT = 0; o.tracerT = 0;
      o.flashSpr.visible = false; o.flashMat.opacity = 0;
      o.tracer.visible = false;
      if (o.blob) o.blob.visible = false;
    }
    for (let i = 0; i < PETA_LIGHTS.length; i++) { PETA_LIGHTS[i].ttl = 0; PETA_LIGHTS[i].light.intensity = 0; }
    petaHideBanner();
    if (petaBaseBanner) petaBaseBanner.style.visibility = '';
    if (petaBasePrompt) petaBasePrompt.style.visibility = '';
    if (typeof viewG !== 'undefined') viewG.visible = true;
    if (typeof camera !== 'undefined' && camera) {
      const bf = 72;
      if (Math.abs(camera.fov - bf) > 0.01) { camera.fov = bf; camera.updateProjectionMatrix(); }
    }
    if (typeof selfBody !== 'undefined' && selfBody) {
      if (selfBody.userData && selfBody.userData.setHeadVisible) {
        try { selfBody.userData.setHeadVisible(!!(typeof thirdPerson !== 'undefined' && thirdPerson)); } catch (e) { }
      }
      selfBody.rotation.x = 0;
    }
    // clear any keys held during the cutscene so the player does not keep moving after control returns
    petaClearKeys();
    // the cutscene ends with the player knocked out; revive automatically at the MAIN ROOM (bedroom)
    // spawn so nobody is stuck dead / on a "PRESS R TO RESET" screen (especially on mobile, no R key)
    if (P.killDone) {
      let needHome = false;
      if (typeof FIGHT !== 'undefined' && FIGHT) {
        if (FIGHT.dead || FIGHT.downed || FIGHT.hp <= 0) {
          needHome = true;
          try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { }
          // hard fallback in case resetSelf is unavailable or threw — never leave the player dead
          if (FIGHT.dead || FIGHT.downed || FIGHT.hp <= 0) {
            FIGHT.hp = (typeof maxHpVal === 'function') ? maxHpVal() : Math.max(1, FIGHT.hp || 100);
            FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.deadAt = 0;
            if (FIGHT.atk) FIGHT.atk.on = false;
          }
        }
      } else {
        needHome = true;
      }
      if (needHome) {
        // bedroom starting spot from part_03 (START), with the same fallback values
        let sx = -0.58 * (typeof WORLD_SCALE !== 'undefined' ? WORLD_SCALE : 1.25);
        let sz = 0.46 * (typeof WORLD_SCALE !== 'undefined' ? WORLD_SCALE : 1.25);
        let syaw = -0.24, spitch = -0.04;
        if (typeof START !== 'undefined' && START) {
          if (typeof START.x === 'number' && isFinite(START.x)) sx = START.x;
          if (typeof START.z === 'number' && isFinite(START.z)) sz = START.z;
          if (typeof START.yaw === 'number' && isFinite(START.yaw)) syaw = START.yaw;
          if (typeof START.pitch === 'number' && isFinite(START.pitch)) spitch = START.pitch;
        }
        if (typeof player !== 'undefined' && player) {
          player.x = sx; player.z = sz; player.y = 0;
          player.yaw = syaw; player.pitch = spitch;
          player.vx = 0; player.vz = 0; player.vy = 0;
          player.onGround = true;
        }
        if (typeof yVis !== 'undefined') yVis = 0;
        if (typeof seated !== 'undefined') seated = false;
        if (typeof sitBlend !== 'undefined') sitBlend = 0;
        if (typeof MOVE !== 'undefined' && MOVE) { MOVE.blocking = false; MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.guardBreak = 0; }
        if (typeof selfBody !== 'undefined' && selfBody) {
          selfBody.position.set(player.x, player.y, player.z);
          selfBody.rotation.set(0, player.yaw, 0);
          selfBody.visible = !!(typeof thirdPerson !== 'undefined' && thirdPerson);
        }
        try { if (typeof applyPose === 'function') applyPose(); } catch (e) { }
      }
      try { if (typeof refreshViewWeapon === 'function') refreshViewWeapon(); } catch (e) { }
      if (typeof mpNetActive === 'function' && mpNetActive() && typeof mpSendState === 'function') { try { mpSendState(); } catch (e) { } }
      P.killDone = false;
      if (needHome && typeof showToast === 'function') showToast('BACK ON YOUR FEET', false);
    }
  }

  /* ------------------------------ gunfire FX (pooled; no per-frame allocation) ------------------------------ */
  function petaFireShot(o, idx) {
    o.recoil = 1; o.flashT = 0.06;
    let mx, my, mz, fwdX, fwdZ, dirX, dirY, dirZ;
    if (o.rifle) {
      // exact muzzle tip + barrel direction from the held rifle's current world transform
      PT.a.set(0, -0.515, 0);
      o.rifle.localToWorld(PT.a);
      PT.b.set(0, -1.515, 0);
      o.rifle.localToWorld(PT.b);
      PT.b.sub(PT.a);
      const bl = PT.b.length() || 1;
      dirX = PT.b.x / bl; dirY = PT.b.y / bl; dirZ = PT.b.z / bl;
      mx = PT.a.x + dirX * 0.04; my = PT.a.y + dirY * 0.04; mz = PT.a.z + dirZ * 0.04;
      const hl = Math.hypot(dirX, dirZ) || 1;
      fwdX = dirX / hl; fwdZ = dirZ / hl;
    } else {
      fwdX = -Math.sin(o.yaw); fwdZ = -Math.cos(o.yaw);
      const gx = o.g.position.x, gz = o.g.position.z;
      mx = gx + fwdX * 0.86; mz = gz + fwdZ * 0.86; my = o.g.position.y + 1.32;
      dirX = fwdX; dirY = -0.06; dirZ = fwdZ;
    }
    o.flashSpr.position.set(mx, my, mz);
    const fs = 0.44 + Math.random() * 0.24;
    o.flashSpr.scale.set(fs, fs, 1);
    o.flashSpr.visible = true; o.flashMat.opacity = 0.95;

    // tracer from muzzle to the player's torso (with slight spread)
    const tx = player.x + (Math.random() - 0.5) * 0.32;
    const ty = player.y + 1.02 + (Math.random() - 0.5) * 0.32;
    const tz = player.z + (Math.random() - 0.5) * 0.32;
    PT.a.set(mx, my, mz); PT.b.set(tx, ty, tz);
    PT.b.sub(PT.a);
    const len = PT.b.length();
    let ndx = fwdX, ndz = fwdZ;
    if (len > 0.05) {
      ndx = (tx - mx); ndz = (tz - mz);
      const nl = Math.hypot(ndx, ndz) || 1; ndx /= nl; ndz /= nl;
      PT.b.divideScalar(len);
      o.tracer.position.copy(PT.a).addScaledVector(PT.b, len * 0.5);
      o.tracer.quaternion.setFromUnitVectors(PT.up, PT.b);
      o.tracer.scale.set(0.0065, len, 0.0065);
      o.tracer.visible = true; o.tracerMat.opacity = 0.85; o.tracerT = 0.055;
    }

    // pooled muzzle light (round-robin)
    const L = PETA_LIGHTS[P.lightIdx];
    P.lightIdx = (P.lightIdx + 1) % PETA_LIGHTS.length;
    L.light.position.set(mx + dirX * 0.12, my + dirY * 0.12 + 0.03, mz + dirZ * 0.12);
    L.ttl = 0.07; L.max = 0.07; L.light.intensity = 5.0;

    P.shots++;
    if (P.sfxT <= 0) {
      P.sfxT = 0.065;
      if (typeof sfx === 'function') sfx('shot', 0.5 + Math.random() * 0.25);
    }
    P.shake = Math.max(P.shake, 0.45);

    // blood: starts on the kill and keeps splashing during the post-kill volley
    if (P.killDone && P.t < P.killT + 0.72) {
      const n = (idx % 2 === 0) ? 2 : 1;
      petaSpawnBlood(n, ndx, ndz);
      if ((P.shots % 6) === 0 && typeof spawnHitFx === 'function') {
        const cpos = PT.pos; cpos.x = player.x + (Math.random() - 0.5) * 0.2; cpos.y = player.y + 1.1 + Math.random() * 0.3; cpos.z = player.z + (Math.random() - 0.5) * 0.2;
        const cdir = PT.dir; cdir.x = ndx; cdir.z = ndz;
        try { spawnHitFx(cpos, cdir, { heavy: true }); } catch (e) { }
      }
    }
  }

  /* ------------------------------ cinematic camera ------------------------------ */
  function petaCamera(dt) {
    const t = P.t;
    const p = player;
    const deadK = P.killDone ? Math.min(1, (t - P.killT) / 0.45) : 0;
    const dk = deadK * deadK * (3 - 2 * deadK);
    let cx, cy, cz, lx, ly, lz;
    if (t < PETA_T.INTRO) {
      // slow push-in from in front of the player
      const k = Math.max(0, Math.min(1, t / PETA_T.INTRO));
      const dist = 1.95 - 0.5 * k;
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      cx = p.x + fx * dist + rx * 0.36; cz = p.z + fz * dist + rz * 0.36;
      cy = p.y + 1.22 + 0.14 * k;
      lx = p.x; ly = p.y + 1.04; lz = p.z;
    } else {
      // orbit from the side opposite the entry so the officers charge toward camera
      const pt = t - PETA_T.INTRO;
      const ang = 0.26 + pt * 0.28;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const bvx = P.dirX, bvz = P.dirZ;   // camera sits beyond the player, away from the entry, so officers charge toward it
      const vx = bvx * ca - bvz * sa;
      const vz = bvx * sa + bvz * ca;
      const rad = (P.room === 'bed' ? 2.15 : 2.75) - 0.25 * Math.min(1, pt * 0.4) - 0.4 * dk;
      cx = p.x + vx * rad; cz = p.z + vz * rad;
      cy = p.y + (P.room === 'bed' ? 1.66 : 1.52) - 0.42 * dk + Math.sin(pt * 1.4) * 0.04;
      lx = p.x; ly = p.y + 1.04 - 0.42 * dk; lz = p.z;
    }
    const cb = P.camB;
    if (cx < cb.x1) cx = cb.x1; else if (cx > cb.x2) cx = cb.x2;
    if (cz < cb.z1) cz = cb.z1; else if (cz > cb.z2) cz = cb.z2;
    if (cy < 0.4) cy = 0.4; else if (cy > cb.y2) cy = cb.y2;
    if (P.shake > 0.001) {
      const s = P.shake * 0.035;
      cx += (Math.random() - 0.5) * s; cy += (Math.random() - 0.5) * s; cz += (Math.random() - 0.5) * s;
    }
    camera.position.set(cx, cy, cz);
    camera.lookAt(lx, ly, lz);
    if (Math.abs(camera.fov - 58) > 0.01) { camera.fov = 58; camera.updateProjectionMatrix(); }
  }

  /* ------------------------------ two-bone arm IK (torso-local) ------------------------------ */
  // Places each palm centre on a rifle target (grip / handguard) while keeping the elbow bent toward
  // the supplied pole direction. Torso-local space keeps the rig's fixed bone lengths exact.
  function petaPoseArm(arm, forearm, hand, targetTorso, poleX, poleY, poleZ) {
    const S = PT.v1.copy(arm.position);
    const T = PT.v2.copy(targetTorso);
    const dx = T.x - S.x, dy = T.y - S.y, dz = T.z - S.z;
    const rawLen = Math.hypot(dx, dy, dz) || 1e-4;
    const ux = dx / rawLen, uy = dy / rawLen, uz = dz / rawLen;
    const L1 = 0.30, L2 = 0.285, PALM = 0.042;
    const L2e0 = L2 + PALM;   // wrist -> palm centre is along the same forearm axis
    let L2e = L2e0;
    // 3 fixed-point passes compensate for the rig's non-uniform arm scale so the palm lands exactly on target
    for (let it = 0; it < 3; it++) {
      const d = Math.max(Math.abs(L1 - L2e) + 0.002, Math.min(L1 + L2e - 0.002, rawLen));
      const tx = S.x + ux * d, ty = S.y + uy * d, tz = S.z + uz * d;
      const pd = poleX * ux + poleY * uy + poleZ * uz;
      let px = poleX - ux * pd, py = poleY - uy * pd, pz = poleZ - uz * pd;
      let pl = Math.hypot(px, py, pz);
      if (pl < 1e-4) { px = uz; py = 0; pz = -ux; pl = Math.hypot(px, py, pz) || 1; }
      px /= pl; py /= pl; pz /= pl;
      const a = (L1 * L1 - L2e * L2e + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
      const ex = S.x + ux * a + px * h, ey = S.y + uy * a + py * h, ez = S.z + uz * a + pz * h;
      PT.v3.set(ex - S.x, ey - S.y, ez - S.z).normalize();
      arm.quaternion.setFromUnitVectors(PT.down, PT.v3);
      arm.updateMatrix();
      PT.v4.set(tx - ex, ty - ey, tz - ez).normalize();
      PT.m1.copy(arm.matrix).invert();
      PT.v4.transformDirection(PT.m1);
      forearm.quaternion.setFromUnitVectors(PT.down, PT.v4);
      hand.rotation.set(0, 0, 0);
      PT.v3.copy(PT.down).applyQuaternion(forearm.quaternion);
      PT.v3.x *= arm.scale.x; PT.v3.y *= arm.scale.y; PT.v3.z *= arm.scale.z;
      L2e = L2e0 * (PT.v3.length() || 1);
    }
  }

  /* ------------------------------ officer animation ------------------------------ */
  function petaUpdateOfficer(o, idx, dt) {
    const t = P.t;
    const p = player;
    const g = o.g, parts = o.parts;

    if (!o.arrived) {
      if (t >= o.startT) {
        o.dist += o.speed * dt;
        if (o.dist >= o.total) {
          o.dist = o.total; o.arrived = true; o.v = 0;
          o.x = o.tx; o.z = o.tz;
        } else {
          let px, pz, dirx, dirz;
          if (o.dist < o.len1) {
            const k = o.dist / o.len1;
            px = o.sx + (o.wx - o.sx) * k; pz = o.sz + (o.wz - o.sz) * k;
            dirx = (o.wx - o.sx) / o.len1; dirz = (o.wz - o.sz) / o.len1;
          } else {
            const k = (o.dist - o.len1) / o.len2;
            px = o.wx + (o.tx - o.wx) * k; pz = o.wz + (o.tz - o.wz) * k;
            dirx = (o.tx - o.wx) / o.len2; dirz = (o.tz - o.wz) / o.len2;
          }
          o.x = px; o.z = pz;
          const wantYaw = Math.atan2(-dirx, -dirz);
          const d = petaWrap(wantYaw - o.yaw);
          o.yaw += d * (1 - Math.exp(-dt * 12));
          o.v = o.speed;
          o.phase += dt * (5.4 + o.v * 1.9);
        }
      }
    }

    if (o.arrived) {
      // face the player, settle into the aim pose
      const ddx = p.x - o.x, ddz = p.z - o.z;
      if (Math.hypot(ddx, ddz) > 0.02) {
        const wantYaw = Math.atan2(-ddx, -ddz);
        const d = petaWrap(wantYaw - o.yaw);
        o.yaw += d * (1 - Math.exp(-dt * 11));
      }
      o.v *= Math.exp(-dt * 9);
    }
    const wantAim = (o.arrived && t >= PETA_T.ARRIVE - 0.35) ? 1 : 0;
    o.aimK += (wantAim - o.aimK) * (1 - Math.exp(-dt * (wantAim ? 9 : 12)));
    o.recoil *= Math.exp(-dt * 17);

    g.position.set(o.x, 0, o.z);
    g.rotation.y = o.yaw;
    g.rotation.x = 0;
    const dy = (typeof poseCharacter === 'function') ? poseCharacter(g, { v: Math.min(o.v, 4.6), phase: o.phase, seated: false, grounded: true }) : 0;
    g.position.y = (typeof dy === 'number' && isFinite(dy)) ? dy : 0;

    const a = o.aimK, rc = o.recoil;
    parts.torso.rotation.x = petaLerp(0.015, -0.035, a) - 0.02 * rc + Math.sin(totalT * 1.7 + idx * 1.3) * 0.007;
    parts.torso.rotation.y = 0;
    parts.torso.rotation.z = 0;
    parts.head.rotation.x = -0.055 * a - 0.01 * rc;
    parts.head.rotation.y = 0;
    parts.head.rotation.z = 0;

    // rifle: low-ready across the chest while running in, shouldered/aimed downrange once in position
    if (o.rifle) {
      const rx = petaLerp(-0.08, -0.105, a) + 0.004 * rc;
      const ry = petaLerp(1.18, 1.40, a) - 0.008 * rc;
      const rz = petaLerp(-0.22, -0.38, a) + 0.035 * rc;       // recoil pushes the stock into the shoulder
      const pitch = petaLerp(-0.65, -0.02, a) + 0.055 * rc;    // recoil kicks the muzzle up
      const yaw = petaLerp(-0.35, -0.20, a);
      o.rifle.position.set(rx, ry, rz);
      o.rifle.rotation.set(Math.PI / 2 + pitch, yaw, 0);
    }
    g.updateMatrixWorld(true);
    if (o.rifle) {
      // right palm on the pistol grip / rear
      PT.v5.set(0, -0.040, 0.072);
      o.rifle.localToWorld(PT.v5);
      parts.torso.worldToLocal(PT.v5);
      petaPoseArm(parts.armR, parts.forearmR, parts.handR, PT.v5, -0.55, -0.55, 0.62);
      // left palm under the handguard
      PT.v5.set(0, -0.178, 0.054);
      o.rifle.localToWorld(PT.v5);
      parts.torso.worldToLocal(PT.v5);
      petaPoseArm(parts.armL, parts.forearmL, parts.handL, PT.v5, 0.50, -0.72, 0.48);
    } else {
      parts.armR.rotation.x = petaLerp(0.72, 1.30, a) - 0.055 * rc;
      parts.armR.rotation.z = petaLerp(0.16, 0.34, a);
      parts.armR.rotation.y = petaLerp(0.0, -0.12, a);
      parts.forearmR.rotation.x = petaLerp(0.98, 0.12, a);
      parts.armL.rotation.x = petaLerp(0.86, 1.18, a) - 0.04 * rc;
      parts.armL.rotation.z = petaLerp(-0.12, -0.34, a);
      parts.armL.rotation.y = petaLerp(0.0, 0.16, a);
      parts.forearmL.rotation.x = petaLerp(0.86, 0.44, a);
      parts.handR.rotation.x = 0.1; parts.handL.rotation.x = 0.1;
    }

    if (o.blob) o.blob.position.set(o.x, 0.014, o.z);

    // flashes / tracers decay
    if (o.flashT > 0) {
      o.flashT -= dt;
      if (o.flashT <= 0) { o.flashSpr.visible = false; o.flashMat.opacity = 0; }
      else o.flashMat.opacity = 0.95 * Math.min(1, o.flashT / 0.045);
    }
    if (o.tracerT > 0) {
      o.tracerT -= dt;
      if (o.tracerT <= 0) o.tracer.visible = false;
      else o.tracerMat.opacity = 0.85 * (o.tracerT / 0.055);
    }

    // bursts
    if (t >= PETA_T.FIRE && t < PETA_T.END) {
      const rt = t - PETA_T.FIRE;
      let inB = false;
      for (let b = 0; b < 3; b++) {
        const bs = o.b0 + (b === 0 ? 0 : (b === 1 ? 0.34 : 0.70));
        if (rt >= bs && rt < bs + 0.155) { inB = true; break; }
      }
      if (inB) {
        o.shotT -= dt;
        if (o.shotT <= 0) {
          o.shotT = 0.062;
          petaFireShot(o, idx);
        }
      } else o.shotT = 0;
    }
  }

  /* ------------------------------ hurt detection ------------------------------ */
  function petaCheckHurt() {
    if (window.__antivirusMode && window.__antivirusMode()) return;
    if (P.active || !PETA_READY || typeof FIGHT === 'undefined' || !FIGHT) return;
    if (typeof DOG === 'undefined' || !DOG.g) return;
    if (typeof playing === 'undefined' || !playing) return;
    if (typeof seated !== 'undefined' && seated) return;
    if (FIGHT.dead) return;
    const jzOnCd = (typeof totalT === 'number' && totalT < P.cooldownUntil);
    const atk = FIGHT.atk;
    if (!atk || !atk.on || !atk.def) return;
    if (atk.ac === P.lastAc) return;
    if (atk.t + 1e-6 < atk.def.hitT) return;
    P.lastAc = atk.ac;
    const def = atk.def;
    const dx = DOG.x - player.x, dz = DOG.z - player.z;
    const d = Math.hypot(dx, dz);
    // only counts when you are really swinging AT Jazzy (aimed at him, in reach) — stray swings nearby don't hurt him
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const dot = (dx * fx + dz * fz) / (d || 1e-3);
    const isGun = def.key === 'gun' || def.ranged;
    const jzNote = () => !!(window.__jazzyBoss && window.__jazzyBoss.noteHit);
    if (isGun) {
      if (d <= 5.0 && dot > 0.9) { if (jzNote() && window.__jazzyBoss.noteHit(true)) return; if (!jzOnCd) petaBegin('gun'); }
      return;
    }
    const reach = (def.range || 1.0);
    if (d > reach) return;
    if (d < 0.45 && dot > 0.35) { if (jzNote() && window.__jazzyBoss.noteHit(false)) return; if (!jzOnCd) petaBegin('melee'); return; }
    if (dot > 0.82) { if (jzNote() && window.__jazzyBoss.noteHit(false)) return; if (!jzOnCd) petaBegin('melee'); }
  }

  /* ------------------------------ per-frame tick (registered last; runs after pose + combat) ------------------------------ */
  let petaPrevT = 0;
  frameHooks.push((dt) => {
    // round reset tracking
    let R = null;
    try { R = (typeof FIGHT !== 'undefined' && FIGHT) ? FIGHT.round : null; } catch (e) { R = null; }
    if (R) {
      if (P.roundSeq < 0) { P.roundSeq = R.seq; P.lastRoundSt = R.st; }
      if (R.seq !== P.roundSeq) {
        if (P.active) petaFinish();
        P.roundSeq = R.seq;
      }
      if (P.active && R.st === 'idle' && P.lastRoundSt && P.lastRoundSt !== 'idle') petaFinish();
      P.lastRoundSt = R.st;
    }

    if (P.cooldownUntil < 0 && typeof totalT === 'number') P.cooldownUntil = -99;

    if (P.active) {
      // dialogue pacing: hold each banner beat until click/tap
      let pdt = dt;
      try {
        if (window.__dlg) {
          const gid = !P.b2 ? 'peta-b1' : (!P.killDone ? 'peta-b2' : null);
          if (gid) {
            const txt = gid === 'peta-b1' ? 'YOU HURT JAZZY' : 'PETA HAS ARRIVED';
            if (window.__dlg.hold(gid, window.__dlgMin(txt))) pdt = 0;
          } else window.__dlg.reset();
        }
      } catch (e) { }
      P.t += pdt;
      const t = P.t;
      petaLockInput();

      // banner beats
      if (!P.b1) { P.b1 = true; P.phase = 'hurt'; petaSetBanner('YOU HURT JAZZY', 'JAZZY YELPS · SOMEONE HEARD THAT', '#ffffff', false); }
      if (!P.b2 && t >= PETA_T.INTRO) {
        P.b2 = true; P.phase = 'arrive';
        petaSetBanner('PETA HAS ARRIVED', 'TACTICAL RESPONSE UNIT · 5 OFFICERS', '#ffffff', false);
        if (typeof showToast === 'function') showToast('PETA HAS ARRIVED', true);
        if (typeof sfx === 'function') sfx('door', 0.8);
      }
      if (!P.killDone && t >= PETA_T.FIRE + 0.1) petaKill();
      P.shake *= Math.exp(-dt * 9);
      P.sfxT = Math.max(0, P.sfxT - dt);

      for (let i = 0; i < PETA_OFF.length; i++) petaUpdateOfficer(PETA_OFF[i], i, dt);

      // keep the player's body visible & posed for the cinematic
      if (typeof selfBody !== 'undefined' && selfBody) {
        selfBody.visible = true;
        selfBody.position.set(player.x, player.y, player.z);
        selfBody.rotation.y = player.yaw;
        if (typeof poseCharacter === 'function') {
          const bdy = poseCharacter(selfBody, { v: 0, phase: 0, seated: false, grounded: true, block: false, action: (window.__act && window.__act.type) ? window.__act : null });
          if (typeof bdy === 'number' && isFinite(bdy)) selfBody.position.y = player.y + bdy;
        }
        if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.dead) {
          const dk = Math.min(1, Math.max(0, (totalT - FIGHT.deadAt) / 0.42));
          selfBody.rotation.x = 1.45 * dk * dk * (3 - 2 * dk);
        }
      }
      if (typeof selfShadow !== 'undefined' && selfShadow) {
        selfShadow.visible = true;
        selfShadow.position.set(player.x, player.y + 0.014, player.z);
      }
      if (typeof viewG !== 'undefined') viewG.visible = false;
      if (typeof kickLeg !== 'undefined') kickLeg.visible = false;

      petaCamera(dt);

      if (t >= PETA_T.HARD) petaFinish();
      else if (P.killDone && t >= P.killT + PETA_T.HOLD) petaFinish();
      else if (t >= PETA_T.END + 1.3) petaFinish();
    } else {
      petaCheckHurt();
    }

    petaUpdateLights(dt);
    petaUpdateBlood(dt);
    petaPrevT = P.t;
  });

  /* ------------------------------ input interception while the cutscene plays ------------------------------ */
  function petaBlockEvent(e) {
    if (!P.active) return;
    if (e.type === 'keydown' || e.type === 'keypress') {
      e.stopPropagation(); e.preventDefault();
    } else if (e.type === 'mousedown' || e.type === 'pointerdown' || e.type === 'touchstart' || e.type === 'contextmenu' || e.type === 'click') {
      e.stopPropagation(); e.preventDefault();
    }
  }
  try {
    addEventListener('keydown', petaBlockEvent, true);
    addEventListener('keypress', petaBlockEvent, true);
    addEventListener('mousedown', petaBlockEvent, true);
    addEventListener('pointerdown', petaBlockEvent, true);
    addEventListener('touchstart', petaBlockEvent, true);
    addEventListener('contextmenu', petaBlockEvent, true);
  } catch (e) { }

  /* ------------------------------ test API ------------------------------ */
  window.__peta = {
    trigger() {
      if (P.active) return false;
      if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.dead && typeof resetSelf === 'function') {
        try { resetSelf(); } catch (e) { }
      }
      try { return petaBegin('test'); } catch (e) { return false; }
    },
    abort() {
      if (!P.active) return false;
      try { P.killDone = false; petaFinish(); } catch (e) { }
      return !P.active;
    },
    state() {
      let vis = 0;
      for (let i = 0; i < PETA_OFF.length; i++) if (PETA_OFF[i].g && PETA_OFF[i].g.visible) vis++;
      let bloodActive = 0;
      for (let i = 0; i < PETA_BLOOD.length; i++) if (PETA_BLOOD[i].ttl > 0) bloodActive++;
      return {
        active: P.active, t: +P.t.toFixed(2), phase: P.phase,
        cooldown: +Math.max(0, P.cooldownUntil - (typeof totalT === 'number' ? totalT : 0)).toFixed(1),
        officers: PETA_OFF.length, visibleOfficers: vis, shots: P.shots, bloodActive,
        dead: !!(typeof FIGHT !== 'undefined' && FIGHT && FIGHT.dead),
        room: P.room, ready: PETA_READY,
        round: (typeof FIGHT !== 'undefined' && FIGHT) ? FIGHT.round.seq : -1
      };
    }
  };
})();
