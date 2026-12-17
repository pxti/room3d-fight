/* ================= BOSS STAGE: THE GREAT OSTRICH (tv-combo easter egg, part 18) =================
   A far-away volcanic graveyard plateau (origin 260, 0, 0) with its own lighting, colliders, HUD and a
   ~7 m procedural ostrich boss that attacks with telegraphed explosions. Multiplayer: the host/solo
   client runs the AI + HP and relays small `{t:'boss', a:...}` packets; every client replays VFX and
   tests blast damage on its own local player. part_19 owns the trigger cutscene, audio and end flow,
   and routes every `t:'boss'` packet into window.__bossStage.handleMsg(d).

   Public API (window.__bossStage):
     { active, HPMax, start(opts), stop(), handleMsg(d), state(), cameraBounds() }

   Hooks wrapped (kept intact otherwise):
     inWorld      -> lets the arena rect act as walkable world while the stage is active (hits() depends on it)
     doHit        -> observes local melee/gun strikes at hitT and forwards them to the boss
     teleportPlayer -> redirects room round teleports back onto the stage while the boss is live
     resetPlayer  -> R during the boss respawns on the stage instead of resetting to the room start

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
  const SFX_FB = { roar: 'ko', explosion: 'impact', stomp: 'land', peck: 'swing_heavy', death: 'ko', hit: 'hit', hurt: 'hurt' };

  /* ---------- runtime state (single object, no per-frame allocations) ---------- */
  const B = {
    active: false, built: false, hp: BOSS_HP_MAX, phase: 1,
    t: 0, over: false, overT: 0, finStep: 0, endSent: false, endPending: false, victory: false, dead: false,
    anim: 'idle', animT: 0, animDur: 1e9, animLock: 0, flinchT: 0, hitFlashT: 0,
    x: STAGE_X, z: STAGE_Z - 12, yaw: Math.PI, netX: STAGE_X, netZ: STAGE_Z - 12, walkPhase: 0,
    atkCd: 2.6, lockMove: 0, comboLeft: 0, comboT: 0,
    respawnT: 0, respawnN: 0,
    saved: null, savedFar: 0, savedFogD: 0, savedFogC: 0, savedBgC: 0, savedWorldVis: true, envSet: false,
    botSaved: null, hudSig: '', colRefs: []
  };
  const TGT = { has: false, x: STAGE_X, z: 12, d: 0 };

  let stageG = null, bossRig = null, explLight = null, explLightT = 0, hudEls = null, hudStyle = null;
  let glowTex = null, teleTex = null;
  const SLOTS = [];    // telegraph decals (authority & visual-only)
  const BOOMS = [];    // pooled explosion VFX
  const FLOATS = [];   // pooled floating damage numbers
  let floatIdx = 0;
  const stageAnim = { flames: [], lights: [], embers: [], floorMat: null };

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
    const v = vol === undefined ? 1 : vol;
    const ba = W.__bossAudio;
    if (ba && typeof ba.playSfx === 'function') { try { ba.playSfx(name, v); return; } catch (e) { } }
    if (typeof sfx === 'function') { try { sfx(SFX_FB[name] || 'hit', v); } catch (e) { } }
  }
  function bossPlayMusic(track) {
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
      gr.addColorStop(0, 'rgba(255,255,255,.08)'); gr.addColorStop(0.68, 'rgba(255,255,255,.20)');
      gr.addColorStop(0.9, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 124, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 11; g.beginPath(); g.arc(cx, cy, 111, 0, 6.3); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 96, 0, 6.3); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(cx, 8); g.lineTo(cx, 42); g.moveTo(cx, 214); g.lineTo(cx, 248);
      g.moveTo(8, cy); g.lineTo(42, cy); g.moveTo(214, cy); g.lineTo(248, cy); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(cx, cy, 7, 0, 6.3); g.fill();
    });
  }

  /* ================= STAGE GEOMETRY (built once, reused on re-entry) ================= */
  function addStageCol(lx1, lz1, lx2, lz2, top) {
    const c = { x1: STAGE_X + Math.min(lx1, lx2), x2: STAGE_X + Math.max(lx1, lx2), z1: Math.min(lz1, lz2), z2: Math.max(lz1, lz2), top: top };
    B.colRefs.push(c);
    return c;
  }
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
    moon.scale.set(36, 36, 1); moon.position.set(-56, 64, -112); S.add(moon);

    /* --- stone materials --- */
    const rockA = new THREE.MeshStandardMaterial({ color: 0x201c22, roughness: 0.95, metalness: 0.02, flatShading: true, envMapIntensity: 0.15 });
    const rockB = new THREE.MeshStandardMaterial({ color: 0x2e2732, roughness: 0.9, metalness: 0.03, flatShading: true, envMapIntensity: 0.15 });
    const rockC = new THREE.MeshStandardMaterial({ color: 0x15121a, roughness: 0.98, metalness: 0.0, flatShading: true, envMapIntensity: 0.1 });
    const ironM = new THREE.MeshStandardMaterial({ color: 0x2a2422, roughness: 0.55, metalness: 0.6, envMapIntensity: 0.6 });

    /* --- jagged boulder ring along the square boundary (matches the wall colliders) --- */
    function kerbRock(x, z, h, w, mat) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 5 + (Math.floor(sr() * 3)), 1), mat);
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
      const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 5 + (i % 3), 1), i % 2 ? rockC : rockA);
      m.position.set(Math.cos(a) * rad, h * 0.5 - 0.6, Math.sin(a) * rad);
      m.rotation.y = sr() * 6.3; m.rotation.z = (sr() - 0.5) * 0.32; m.castShadow = false; m.receiveShadow = false; S.add(m);
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.3 + sr() * 0.15, rad = 40 + sr() * 9;
      const h = 15 + sr() * 14, w = 6 + sr() * 5;
      const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 4, 1), rockC);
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
    S.add(new THREE.HemisphereLight(0x6a4a80, 0x2a120a, 0.62));
    const key = new THREE.DirectionalLight(0xffb27a, 1.25); key.position.set(-14, 24, 14); key.target.position.set(0, 3, 0); S.add(key); S.add(key.target);
    const rim = new THREE.DirectionalLight(0x6f80ff, 0.4); rim.position.set(14, 12, -20); rim.target.position.set(0, 3, 0); S.add(rim); S.add(rim.target);

    /* --- colliders: floor slab + square wall ring (world coords, live in `colliders` while active) --- */
    addStageCol(-24, -24, 24, 24, 0);
    addStageCol(-WALL_OUT, -WALL_OUT, WALL_OUT, -WALL_IN, 6);
    addStageCol(-WALL_OUT, WALL_IN, WALL_OUT, WALL_OUT, 6);
    addStageCol(-WALL_OUT, -WALL_OUT, -WALL_IN, WALL_OUT, 6);
    addStageCol(WALL_IN, -WALL_OUT, WALL_OUT, WALL_OUT, 6);
  }

  /* ================= OSTRICH MODEL (built once into a Group, reused on re-entry) ================= */
  function buildBoss() {
    if (bossRig) return;
    fxTextures();
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.visible = false;
    scene.add(root);

    const mkStd = (o) => new THREE.MeshStandardMaterial(Object.assign({ envMapIntensity: 0.2 }, o));
    const featMat = mkStd({ color: 0x2c2622, roughness: 0.72, metalness: 0.08, flatShading: true });
    const feat2 = mkStd({ color: 0x4a3f36, roughness: 0.78, metalness: 0.04, flatShading: true });
    const feat3 = mkStd({ color: 0x191513, roughness: 0.7, metalness: 0.1, flatShading: true });
    const skinMat = mkStd({ color: 0x9a8a7c, roughness: 0.85, metalness: 0.02 });
    const beakMat = mkStd({ color: 0xc9a15e, roughness: 0.45, metalness: 0.15, flatShading: true });
    const clawMat = mkStd({ color: 0x171412, roughness: 0.5, metalness: 0.2 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });

    const featherGeo = new THREE.ConeGeometry(0.3, 1.35, 6, 1);
    featherGeo.rotateX(Math.PI);            // tip points down (-y)
    featherGeo.scale(1, 1, 0.4);            // flatten front-to-back

    /* ----- body ----- */
    const BODY_Y = 4.15;
    const body = new THREE.Group(); body.position.set(0, BODY_Y, 0.25); root.add(body);
    const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), featMat); torso.scale.set(1.35, 1.25, 2.05); body.add(torso);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), feat2); chest.scale.set(1.02, 0.9, 1.15); chest.position.set(0, -0.28, -1.12); body.add(chest);

    // layered feather skirt around the lower body
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.13;
      const g = new THREE.Group(); g.position.set(Math.sin(a) * 1.12, -0.38, Math.cos(a) * 1.68); g.rotation.y = a;
      const f = new THREE.Mesh(featherGeo, i % 2 ? featMat : feat2);
      f.scale.set(0.95 + (i % 3) * 0.14, 0.86 + (i % 4) * 0.1, 0.9);
      f.rotation.x = -0.5 - (i % 3) * 0.12;
      g.add(f); body.add(g);
    }
    // a second, shorter inner layer for depth
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.45;
      const g = new THREE.Group(); g.position.set(Math.sin(a) * 1.0, -0.78, Math.cos(a) * 1.45); g.rotation.y = a;
      const f = new THREE.Mesh(featherGeo, i % 2 ? feat2 : featMat); f.scale.set(0.8, 0.72, 0.8); f.rotation.x = -0.32;
      g.add(f); body.add(g);
    }
    // tail plumes fanning back & up
    for (let i = 0; i < 7; i++) {
      const k = (i - 3) / 3, c = 1 - Math.abs(k);
      const f = new THREE.Mesh(featherGeo, i % 2 ? feat2 : featMat);
      f.position.set(k * 0.46, 0.36 + c * 0.18, 1.82 + c * 0.22);
      f.scale.set(0.85, 1.28 + c * 0.3, 0.8);
      f.rotation.set(-1.95 - c * 0.22, 0, -k * 0.5);
      body.add(f);
    }
    // vestigial wings
    function makeWing(side) {
      const w = new THREE.Group(); w.position.set(side * 1.18, 0.2, 0.1); body.add(w);
      for (let i = 0; i < 3; i++) {
        const f = new THREE.Mesh(featherGeo, i === 1 ? feat2 : featMat);
        f.position.set(side * (0.04 + i * 0.05), 0.06 - i * 0.07, 0.28 + i * 0.42);
        f.scale.set(0.72 - i * 0.08, 1.05 - i * 0.18, 0.85);
        f.rotation.set(-0.85 - i * 0.12, 0, side * (0.25 + i * 0.15));
        w.add(f);
      }
      return w;
    }
    const wingL = makeWing(-1), wingR = makeWing(1);

    /* ----- S-curved neck chain ----- */
    const neck = [];
    const neckBase = new THREE.Group(); neckBase.position.set(0, 0.85, -1.2); body.add(neckBase);
    const segGeoA = new THREE.CylinderGeometry(0.21, 0.31, NECK_LEN, 10);
    const segGeoB = new THREE.CylinderGeometry(0.165, 0.205, NECK_LEN, 10);
    let prev = null;
    for (let i = 0; i < 6; i++) {
      const j = i === 0 ? neckBase : new THREE.Group();
      if (i > 0) { j.position.y = NECK_LEN; prev.add(j); }
      j.rotation.x = NECK_REST[i];
      const seg = new THREE.Mesh(i === 0 ? segGeoA : segGeoB, i === 0 ? featMat : skinMat);
      seg.position.y = NECK_LEN / 2; j.add(seg);
      neck.push(j); prev = j;
    }
    // feather ruff hiding the neck/body join
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const g = new THREE.Group(); g.position.y = 0.04; g.rotation.y = a; neckBase.add(g);
      const f = new THREE.Mesh(featherGeo, i % 2 ? feat2 : featMat); f.scale.set(0.55, 0.5, 0.75); f.rotation.x = -0.72; g.add(f);
    }

    /* ----- head ----- */
    const head = new THREE.Group(); head.position.y = NECK_LEN; prev.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), featMat); skull.scale.set(1.0, 0.95, 1.12); skull.position.set(0, 0.16, 0.02); head.add(skull);

    const beakGeo = new THREE.ConeGeometry(0.27, 0.98, 8); beakGeo.rotateX(-Math.PI / 2);   // tip toward -z (forward)
    const beakU = new THREE.Mesh(beakGeo, beakMat); beakU.position.set(0, 0.11, -0.79); beakU.rotation.x = -0.10; head.add(beakU);
    const hookGeo = new THREE.ConeGeometry(0.09, 0.34, 6); hookGeo.rotateX(Math.PI);        // tip down
    const hook = new THREE.Mesh(hookGeo, clawMat); hook.position.set(0, -0.10, -1.17); hook.rotation.x = 0.25; head.add(hook);
    const jaw = new THREE.Group(); jaw.position.set(0, -0.07, -0.22); head.add(jaw);
    const beakLGeo = new THREE.ConeGeometry(0.19, 0.84, 8); beakLGeo.rotateX(-Math.PI / 2);
    const beakL = new THREE.Mesh(beakLGeo, beakMat); beakL.position.set(0, -0.02, -0.44); beakL.rotation.x = 0.05; jaw.add(beakL);

    // huge cartoon eyes: white emissive-look spheres + additive glow sprites + a point light
    const eyeGeo = new THREE.SphereGeometry(0.155, 14, 10);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.33, 0.26, -0.33); head.add(eyeL);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.33, 0.26, -0.33); head.add(eyeR);
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
    const glowL = new THREE.Sprite(glowMat); glowL.position.set(-0.4, 0.27, -0.44); glowL.scale.set(1.25, 1.25, 1); glowL.renderOrder = 6; head.add(glowL);
    const glowR = new THREE.Sprite(glowMat); glowR.position.set(0.4, 0.27, -0.44); glowR.scale.set(1.25, 1.25, 1); glowR.renderOrder = 6; head.add(glowR);
    const eyeLight = new THREE.PointLight(0xfff8ee, 1.3, 16, 2); eyeLight.position.set(0, 0.35, -0.85); head.add(eyeLight);

    // angry brow ridges
    const browGeo = new THREE.BoxGeometry(0.42, 0.1, 0.2);
    const browL = new THREE.Mesh(browGeo, feat3); browL.position.set(-0.32, 0.47, -0.33); browL.rotation.set(0.3, 0.25, -0.5); head.add(browL);
    const browR = new THREE.Mesh(browGeo, feat3); browR.position.set(0.32, 0.47, -0.33); browR.rotation.set(0.3, -0.25, 0.5); head.add(browR);
    // crest
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(featherGeo, i % 2 ? feat2 : featMat);
      f.position.set((i - 1.5) * 0.1, 0.5, 0.12 + (i % 2) * 0.1);
      f.scale.set(0.5, 0.5 + (i % 2) * 0.12, 0.55);
      f.rotation.set(-2.45 - (i % 2) * 0.2, 0, (i - 1.5) * 0.18);
      head.add(f);
    }
    // head ruff
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const g = new THREE.Group(); g.position.y = -0.04; g.rotation.y = a; head.add(g);
      const f = new THREE.Mesh(featherGeo, i % 2 ? feat2 : featMat); f.scale.set(0.48, 0.42, 0.65); f.rotation.x = -0.95; g.add(f);
    }

    /* ----- legs ----- */
    const toeGeo = new THREE.ConeGeometry(0.09, 0.62, 6); toeGeo.rotateX(-Math.PI / 2); toeGeo.translate(0, 0, -0.31);
    const talonGeo = new THREE.ConeGeometry(0.062, 0.3, 6); talonGeo.rotateX(-Math.PI / 2 - 0.5); talonGeo.translate(0, -0.06, -0.31);
    function makeLeg(side) {
      const hip = new THREE.Group(); hip.position.set(side * 0.72, HIP_Y, 0.18); root.add(hip);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.33, THIGH_LEN, 10), featMat); thigh.position.y = -THIGH_LEN / 2; hip.add(thigh);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const g = new THREE.Group(); g.position.set(Math.sin(a) * 0.2, -0.85, Math.cos(a) * 0.2); g.rotation.y = a; hip.add(g);
        const f = new THREE.Mesh(featherGeo, feat2); f.scale.set(0.5, 0.55, 0.7); f.rotation.x = -0.4; g.add(f);
      }
      const knee = new THREE.Group(); knee.position.y = -THIGH_LEN; hip.add(knee);
      const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), skinMat); knee.add(kneeBall);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, SHIN_LEN, 8), skinMat); shin.position.y = -SHIN_LEN / 2; knee.add(shin);
      const foot = new THREE.Group(); foot.position.y = -SHIN_LEN; knee.add(foot);
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat); pad.scale.set(1.0, 0.62, 1.25); pad.position.set(0, 0.02, -0.06); foot.add(pad);
      for (let t = -1; t <= 1; t++) {
        const tg = new THREE.Group(); tg.position.set(0, -0.02, -0.08); tg.rotation.y = t * 0.46; foot.add(tg);
        const toe = new THREE.Mesh(toeGeo, skinMat); tg.add(toe);
        const talon = new THREE.Mesh(talonGeo, clawMat); talon.position.z = -0.6; tg.add(talon);
      }
      const back = new THREE.Mesh(toeGeo, skinMat); back.scale.set(0.7, 0.7, 0.55); back.rotation.y = Math.PI; back.position.set(0, -0.02, 0.06); foot.add(back);
      return { hip: hip, knee: knee };
    }
    const legL = makeLeg(-1), legR = makeLeg(1);

    bossRig = {
      root: root, body: body, bodyY: BODY_Y, neck: neck, head: head, jaw: jaw,
      eyeMat: eyeMat, glowMat: glowMat, glowL: glowL, glowR: glowR, eyeLight: eyeLight,
      hipL: legL.hip, kneeL: legL.knee, hipR: legR.hip, kneeR: legR.knee,
      wingL: wingL, wingR: wingR, featMat: featMat
    };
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
    R.glowMat.opacity = 0.85; R.glowL.scale.set(1.25, 1.25, 1); R.glowR.scale.set(1.25, 1.25, 1);
  }

  /* ================= FX POOLS: telegraph decals, explosions, floating damage ================= */
  function buildFx() {
    if (SLOTS.length) return;
    fxTextures();
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.MeshBasicMaterial({ map: teleTex, color: 0xffb050, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(planeGeo, m); mesh.rotation.x = -Math.PI / 2; mesh.visible = false; mesh.renderOrder = 2; scene.add(mesh);
      SLOTS.push({ on: false, auth: false, t: 0, dur: 1.1, x: 0, z: 0, r: 2.8, dmg: 0, kind: 'boom', mesh: mesh });
    }
    const ringGeo = new THREE.RingGeometry(0.8, 1.0, 48, 1);
    BOOMS.length = 0;
    for (let i = 0; i < 6; i++) {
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
    if (!FLOATS.length) {
      for (let i = 0; i < 6; i++) {
        const cv = document.createElement('canvas'); cv.width = 192; cv.height = 96;
        const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
        const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(m); sp.scale.set(1.9, 0.95, 1); sp.visible = false; sp.renderOrder = 8; scene.add(sp);
        FLOATS.push({ cv: cv, tex: tex, mat: m, sp: sp, on: false, t: 0, dur: 0.85, x: 0, y: 0, z: 0 });
      }
    }
  }

  function spawnTelegraph(x, z, r, dmg, dur, kind, auth) {
    let s = null;
    for (let i = 0; i < SLOTS.length; i++) { if (!SLOTS[i].on) { s = SLOTS[i]; break; } }
    if (!s) { for (let i = 0; i < SLOTS.length; i++) { if (!s || SLOTS[i].t > s.t) s = SLOTS[i]; } }
    if (!s) return null;
    x = clamp(x, STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP); z = clamp(z, -ARENA_CLAMP, ARENA_CLAMP);
    s.on = true; s.auth = !!auth; s.t = 0; s.dur = Math.max(0.2, dur); s.x = x; s.z = z; s.r = r; s.dmg = dmg; s.kind = kind;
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
  function clearBooms() {
    for (let i = 0; i < BOOMS.length; i++) {
      const b = BOOMS[i]; b.on = false; b.ring.visible = false; b.core.visible = false;
      for (let p = 0; p < b.parts.length; p++) b.parts[p].sp.visible = false;
    }
    if (explLight) { explLight.intensity = 0; explLightT = 0; }
  }
  function clearFloats() {
    for (let i = 0; i < FLOATS.length; i++) { const f = FLOATS[i]; f.on = false; f.sp.visible = false; }
  }

  function triggerExplosion(x, z, r, big) {
    if (!BOOMS.length) return;
    let b = null, old = null;
    for (let i = 0; i < BOOMS.length; i++) {
      const e = BOOMS[i];
      if (!e.on) { b = e; break; }
      if (!old || e.t > old.t) old = e;
    }
    if (!b) b = old;
    b.on = true; b.t = 0; b.x = x; b.z = z; b.r = r; b.big = !!big; b.dur = big ? 0.85 : 0.55;
    b.ring.visible = true; b.ring.position.set(x, 0.07, z); b.ring.scale.set(r * 0.35, r * 0.35, 1);
    b.ringMat.color.setHex(big ? 0xff9a40 : 0xffc070); b.ringMat.opacity = 0.95;
    b.core.visible = true; b.core.position.set(x, big ? 1.6 : 0.9, z); b.coreMat.color.setHex(0xfff0c0); b.coreMat.opacity = 1;
    const n = big ? 10 : 6;
    for (let p = 0; p < b.parts.length; p++) {
      const q = b.parts[p];
      if (p < n) {
        const a = (p / n) * Math.PI * 2 + Math.random() * 0.5;
        const sp = (big ? 3.4 : 2.0) + Math.random() * 3.4;
        q.x = x + (Math.random() - 0.5) * 0.7; q.y = 0.35 + Math.random() * 1.2; q.z = z + (Math.random() - 0.5) * 0.7;
        q.vx = Math.cos(a) * sp * (big ? 1.15 : 0.85); q.vz = Math.sin(a) * sp * (big ? 1.15 : 0.85);
        q.vy = 2.2 + Math.random() * (big ? 5.6 : 3.2);
        q.sz = (big ? 0.55 : 0.36) + Math.random() * 0.5;
        q.mat.opacity = 1; q.sp.visible = true; q.sp.position.set(q.x, q.y, q.z); q.sp.scale.set(q.sz, q.sz, 1);
      } else q.sp.visible = false;
    }
    const pd = Math.hypot(player.x - x, player.z - z);
    camShake = Math.max(camShake, clamp((big ? 3.2 : 2.1) * (1 - pd / 28), 0, 2.6));
    if (explLight) { explLight.position.set(x, big ? 3.2 : 2.0, z); explLight.intensity = Math.max(explLight.intensity, big ? 11 : 5.5); explLightT = 0.45; }
    bossSfx('explosion', big ? 1 : 0.6);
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
      const cs = (b.big ? 3.3 : 1.9) * (0.55 + 0.9 * Math.sqrt(k)) * (1 - k * 0.3);
      b.core.scale.set(cs, cs, 1);
      b.coreMat.opacity = Math.max(0, 1 - k * 1.6);
      b.core.position.y = (b.big ? 1.6 : 0.9) + k * 1.4;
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
        '#boss-hud .bh-name{font-size:clamp(18px,3.4vw,30px);font-weight:800;line-height:1;letter-spacing:.14em;color:#fff3e4;text-shadow:0 0 14px rgba(255,90,30,.85),0 2px 6px rgba(0,0,0,.85)}' +
        '#boss-hud .bh-phase{font-size:11px;font-weight:700;line-height:1;letter-spacing:.18em;padding:5px 9px;border-radius:99px;background:rgba(255,80,30,.22);border:1px solid rgba(255,120,60,.6);color:#ffb98a;transition:background .3s,color .3s}' +
        '#boss-hud.phase2 .bh-phase{background:rgba(255,40,20,.5);border-color:#ff6a3a;color:#fff;box-shadow:0 0 14px rgba(255,70,20,.85);animation:bossPulse .5s ease-in-out infinite alternate}' +
        '#boss-hud .bh-bar{position:relative;height:20px;border-radius:6px;background:rgba(12,6,8,.78);border:1px solid rgba(255,110,60,.55);box-shadow:0 0 0 1px rgba(0,0,0,.6),0 6px 22px rgba(0,0,0,.55),inset 0 0 12px rgba(0,0,0,.8);overflow:hidden}' +
        '#boss-hud .bh-bar i{display:block;height:100%;width:100%;background:linear-gradient(180deg,#ff8a5a 0%,#ff3b1e 45%,#a80f0c 100%);box-shadow:inset 0 0 18px rgba(255,90,40,.75);transition:width .28s cubic-bezier(.2,.8,.2,1)}' +
        '#boss-hud.phase2 .bh-bar i{background:linear-gradient(180deg,#ffd06a 0%,#ff5a1e 45%,#c0100a 100%)}' +
        '#boss-hud .bh-mid{position:absolute;left:50%;top:0;bottom:0;width:2px;background:rgba(255,255,255,.35)}' +
        '#boss-hud .bh-foot{display:flex;justify-content:space-between;margin-top:6px;padding:0 4px;font-size:11px;font-weight:600;line-height:1;letter-spacing:.14em}' +
        '#boss-hud .bh-egg{color:#ffb469;opacity:.85}' +
        '#boss-hud .bh-num{color:#ffd9c0;opacity:.85;font-variant-numeric:tabular-nums}' +
        '@keyframes bossPulse{from{transform:scale(1)}to{transform:scale(1.08)}}' +
        'body.boss-active #minimap{display:none!important}';
      document.head.appendChild(hudStyle);
    }
    const el = document.createElement('div'); el.id = 'boss-hud';
    el.innerHTML = '<div class="bh-head"><span class="bh-name">THE GREAT OSTRICH</span><span class="bh-phase" id="boss-phase">PHASE I</span></div>' +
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
  function bossDownLocal() {
    B.respawnT = 2.5;
    FIGHT.hp = 0; FIGHT.downed = true; FIGHT.downT = totalT; FIGHT.atk.on = false; FIGHT.buffer = null; FIGHT.killedBy = 'boss';
    if (MOVE.rollT > 0) MOVE.rollT = 0;
    if (typeof sfx === 'function') sfx('ko', 0.9);
    if (typeof showToast === 'function') showToast('THE OSTRICH GOT YOU — GETTING BACK UP…', false);
    if (typeof mpSendState === 'function') { try { mpSendState(); } catch (e) { } }
  }
  function bossRespawn() {
    B.respawnT = 0;
    if (!B.active) return;
    if (typeof resetSelf === 'function') resetSelf();
    else { FIGHT.hp = maxHpVal(); FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.killedBy = ''; }
    // pick a stage spawn well away from the boss, alternating sides
    let sx = STAGE_X + ((B.respawnN++ & 1) ? 7 : -7), sz = 11;
    if (Math.hypot(sx - B.x, sz - B.z) < 8) sx = STAGE_X - (sx - STAGE_X);
    if (Math.hypot(sx - B.x, sz - B.z) < 8) sz = 13;
    const yaw = Math.atan2(-(B.x - sx), -(B.z - sz));
    teleportLocal(sx, sz, yaw, 0.06);
    if (typeof showToast === 'function') showToast('BACK IN THE FIGHT!', true);
    if (typeof mpSendState === 'function') { try { mpSendState(); } catch (e) { } }
  }
  function bossHurtLocal(dmg, sx, sz, big) {
    if (!B.active || B.over || B.dead) return;
    if (typeof FIGHT === 'undefined' || FIGHT.dead || FIGHT.downed || B.respawnT > 0) return;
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
    if (typeof FIGHT === 'undefined' || FIGHT.dead || B.respawnT > 0) return;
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
    n = Math.max(0, Math.min(200, Math.round(+n || 0)));
    if (n <= 0) return;
    B.flinchT = 0.3; B.hitFlashT = 1;
    applyHpValue(B.hp - n, remote ? n : 0, num(fx, B.x), num(fz, B.z));
    bossBroadcast({ t: 'boss', a: 'hp', i: byId || MP.myId, hp: B.hp, n: n, x: +num(fx, B.x).toFixed(2), z: +num(fz, B.z).toFixed(2) });
  }
  function bossEnterPhase2() {
    B.phase = 2; hudDirty();
    if (B.dead) return;
    setBossAnim('scream', 1.7, 1.7);
    B.lockMove = Math.max(B.lockMove, 1.5);
    B.atkCd = Math.max(B.atkCd, 1.6);
    camShake = Math.max(camShake, 0.7);
    bossSfx('roar', 1);
    bossPlayMusic('phase2');
    if (typeof showToast === 'function') showToast('THE GREAT OSTRICH IS ENRAGED!', true);
  }
  function bossDie() {
    if (B.dead) return;
    B.dead = true; B.hp = 0; B.over = true; B.overT = 0; B.finStep = 0; B.endSent = false; B.endPending = false;
    B.comboLeft = 0; B.lockMove = 9;
    setBossAnim('dead', 3.2, 9);
    clearSlots();
    // a player who was downed by the last blast gets up for the victory beat
    if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.downed || FIGHT.dead || B.respawnT > 0)) { try { bossRespawn(); } catch (e) { } }
    camShake = Math.max(camShake, 1.2);
    bossSfx('roar', 1); bossSfx('death', 1);
    if (typeof showToast === 'function') showToast('THE GREAT OSTRICH FALLS!', true);
  }
  function setBossAnim(name, dur, lock) {
    B.anim = name; B.animT = 0; B.animDur = dur > 0 ? dur : 0.4;
    B.animLock = lock === undefined ? 0 : lock;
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
    if (typeof FIGHT !== 'undefined' && !FIGHT.dead && !FIGHT.downed && B.respawnT <= 0) {
      const d = Math.hypot(player.x - B.x, player.z - B.z);
      if (d < _tg.best) { _tg.best = d; _tg.x = player.x; _tg.z = player.z; _tg.has = true; }
    }
    if (typeof MP !== 'undefined' && MP && MP.remotes && MP.remotes.size) MP.remotes.forEach(_targetRemote);
    TGT.has = _tg.has; TGT.x = _tg.x; TGT.z = _tg.z; TGT.d = _tg.best;
  }
  function aiStartBoom(tx, tz) {
    const p2 = B.phase === 2;
    const r = p2 ? 3.0 : 2.8, dur = p2 ? 0.92 : 1.1;
    const dmg = Math.round((p2 ? 24 : 22) + Math.random() * 8);
    tx = clamp(tx + (Math.random() - 0.5) * 0.8, STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP);
    tz = clamp(tz + (Math.random() - 0.5) * 0.8, -ARENA_CLAMP, ARENA_CLAMP);
    spawnTelegraph(tx, tz, r, dmg, dur, 'boom', true);
    bossBroadcast({ t: 'boss', a: 'tele', i: MP.myId, k: 'boom', x: +tx.toFixed(2), z: +tz.toFixed(2), r: r, dur: dur, bx: +B.x.toFixed(2), bz: +B.z.toFixed(2) });
    setBossAnim('cast', dur, dur);
    bossSfx('peck', 0.8);
  }
  function aiStartStomp(tx, tz) {
    const dx = tx - B.x, dz = tz - B.z, d = Math.hypot(dx, dz) || 1;
    const px = clamp(B.x + dx / d * 2.4, STAGE_X - ARENA_CLAMP, STAGE_X + ARENA_CLAMP);
    const pz = clamp(B.z + dz / d * 2.4, -ARENA_CLAMP, ARENA_CLAMP);
    const r = 3.4, dur = 0.6;
    const dmg = Math.round((B.phase === 2 ? 18 : 14) + Math.random() * 6);
    spawnTelegraph(px, pz, r, dmg, dur, 'stomp', true);
    bossBroadcast({ t: 'boss', a: 'tele', i: MP.myId, k: 'stomp', x: +px.toFixed(2), z: +pz.toFixed(2), r: r, dur: dur, bx: +B.x.toFixed(2), bz: +B.z.toFixed(2) });
    setBossAnim('stomp', dur, dur + 0.1);
    bossSfx('stomp', 0.8);
  }
  function aiTick(dt) {
    if (B.lockMove > 0) B.lockMove = Math.max(0, B.lockMove - dt);
    if (B.over) return;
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
    if (B.animLock <= 0 && B.anim !== 'dead' && B.anim !== 'scream' && B.anim !== 'cast' && B.anim !== 'stomp') {
      const want = moved ? 'walk' : 'idle';
      if (B.anim !== want) { B.anim = want; B.animT = 0; B.animDur = 1e9; }
    }
    if (B.anim === 'walk') B.walkPhase += dt * (B.phase === 2 ? 6.2 : 4.4);
    // phase-2 barrage sequence
    if (B.comboLeft > 0) {
      B.comboT -= dt;
      if (B.comboT <= 0) {
        if (TGT.has) aiStartBoom(TGT.x, TGT.z);
        B.comboLeft--; B.comboT = 0.56; B.lockMove = Math.max(B.lockMove, 0.5);
      }
      return;
    }
    if (B.atkCd > 0) B.atkCd -= dt;
    if (B.atkCd > 0 || B.lockMove > 0 || B.animLock > 0 || !TGT.has) return;
    const p2 = B.phase === 2;
    if (d < 5.8 && Math.random() < 0.62) {
      aiStartStomp(TGT.x, TGT.z);
      B.atkCd = p2 ? 1.35 : 2.2; B.lockMove = 0.55;
    } else if (p2) {
      aiStartBoom(TGT.x, TGT.z);
      B.comboLeft = Math.random() < 0.4 ? 2 : 1; B.comboT = 0.56; B.atkCd = 2.1; B.lockMove = 0.9;
    } else {
      aiStartBoom(TGT.x, TGT.z);
      B.comboLeft = Math.random() < 0.3 ? 1 : 0; B.comboT = 0.75; B.atkCd = 3.1; B.lockMove = 0.9;
    }
  }
  function explodeSlot(s) {
    s.on = false; s.mesh.visible = false;
    const big = s.kind !== 'stomp';
    triggerExplosion(s.x, s.z, s.r, big);
    hitLocalInRadius(s.x, s.z, s.r, s.dmg, big);
    bossBroadcast({ t: 'boss', a: 'atk', i: MP.myId, k: big ? 'boom' : 'stomp', x: +s.x.toFixed(2), z: +s.z.toFixed(2), r: s.r, dmg: s.dmg, bx: +B.x.toFixed(2), bz: +B.z.toFixed(2) });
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
      const pulse = 0.5 + 0.5 * Math.sin(s.t * (10 + k * 28));
      const sc = s.r * 2 * (0.9 + 0.1 * k + 0.03 * pulse);
      s.mesh.scale.set(sc, sc, 1);
      const m = s.mesh.material;
      m.opacity = 0.42 + 0.33 * k + 0.22 * pulse * (0.4 + 0.6 * k);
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
    } else if (an === 'dead') {
      const k = sm(clamp(at / 1.25, 0, 1));
      topple = 1.32 * k; dropRoot = -0.95 * k;
      neckCurl = 0.9 * k; neckLift = 0.2 * k; headPitch = -0.5 * k; beak = 0.08 + 0.5 * k;
      liftL = 0.45 * k; kneeL = 1.2 * k; liftR = 0.25 * k; kneeR = 0.9 * k;
      wingOut = 0.45 * k; bob = 0; yawShake = 0; headYaw *= (1 - k);
      eyeK = 1 - sm(clamp((at - 0.55) / 0.8, 0, 1));
    }
    if (p2 && (an === 'idle' || an === 'walk')) { yawShake += Math.sin(t * 23) * 0.007; headYaw += Math.sin(t * 3.7) * 0.07; }

    /* --- apply to rig --- */
    R.root.position.set(B.x, dropRoot, B.z);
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
  }

  /* ================= STAGE AMBIENCE (flames, brazier lights, lava pulse, embers) ================= */
  function updateStageAmbient(dt) {
    const t = B.t, p2 = B.phase === 2;
    const fl = stageAnim.flames;
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      const s = 1 + 0.2 * Math.sin(t * 11 + f.ph) + 0.1 * Math.sin(t * 23 + f.ph * 2);
      f.m.scale.set(1 + 0.08 * Math.sin(t * 17 + f.ph), s, 1 + 0.08 * Math.cos(t * 13 + f.ph));
      f.m.rotation.y += dt * 1.6;
      f.m.material.opacity = 0.62 + 0.22 * Math.sin(t * 15 + f.ph);
    }
    const ls = stageAnim.lights;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      l.l.intensity = (l.base + 0.28 * Math.sin(t * 12 + i * 2.1) + 0.12 * Math.sin(t * 27 + i)) * (p2 ? 1.35 : 1);
    }
    if (stageAnim.floorMat) stageAnim.floorMat.emissiveIntensity = (1.05 + 0.22 * Math.sin(t * 1.6) + 0.08 * Math.sin(t * 4.3)) * (p2 ? 1.35 : 1);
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
  function bossPlayerHit(def) {
    if (!B.active || B.dead || B.over) return;
    if (typeof FIGHT === 'undefined' || FIGHT.dead || FIGHT.downed || B.respawnT > 0) return;
    if (!def || def.key === 'boss') return;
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
    const key = def.key || 'punch';
    let n;
    if (key === 'gun') n = Math.round(clamp((def.dmg || 30) * 1.6, 28, 80));
    else if (key === 'punch') n = 12;
    else if (key === 'kick') n = 16;
    else n = Math.round(clamp((def.dmg || 20) * 1.6, 28, 80));

    // local hit feedback (host & clients alike)
    FIGHT.hitMark = 0.24;
    camShake = Math.max(camShake, 0.22 + (def.heavy ? 0.14 : 0));
    if (typeof sfx === 'function') sfx(def.heavy ? 'impact' : 'hit', 0.9);
    const hx = B.x - dx / d * BODY_R, hz = B.z - dz / d * BODY_R;
    const hy = clamp(player.y + 1.45, 1.3, 4.3);
    if (typeof spawnHitFx === 'function') {
      try { spawnHitFx({ x: hx, y: hy, z: hz }, { x: dx, z: dz }, { heavy: !!def.heavy, blocked: false, weapon: (key === 'punch' || key === 'kick') ? '' : key }); } catch (e) { }
    }
    spawnFloat('-' + n, hx, hy + 0.7, hz, (key === 'punch' || key === 'kick') ? 0xffd0a0 : 0xffe27a);
    if (isAuth()) bossApplyDamage(n, MP.myId, hx, hz, false);
    else bossSendToHost({ t: 'boss', a: 'dmg', n: n, i: MP.myId, x: +hx.toFixed(2), z: +hz.toFixed(2) });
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
        const dur = Math.max(0.4, +d.dur || 1.1);
        setBossAnim(d.k === 'stomp' ? 'stomp' : 'cast', dur, dur);
        if (!isAuth()) spawnTelegraph(num(d.x, STAGE_X), num(d.z, 0), num(d.r, 2.8), num(d.dmg, 0), dur, d.k === 'stomp' ? 'stomp' : 'boom', false);
        return true;
      }
      if (a === 'atk') {
        B.netX = num(d.bx, B.netX); B.netZ = num(d.bz, B.netZ);
        const x = num(d.x, STAGE_X), z = num(d.z, 0), r = num(d.r, 2.8), big = d.k !== 'stomp';
        hideSlotNear(x, z);
        setBossAnim('cast', 0.4, 0);                 // quick head-snap on the detonation frame
        triggerExplosion(x, z, r, big);
        hitLocalInRadius(x, z, r, num(d.dmg, 0), big);
        return true;
      }
      if (a === 'hp') {
        const me = (typeof MP !== 'undefined' && MP && d.i === MP.myId);
        if (!me) B.flinchT = 0.3;
        applyHpValue(d.hp, me ? 0 : (+d.n || 0), num(d.x, undefined), num(d.z, undefined));
        return true;
      }
      if (a === 'dmg') {
        if (isAuth()) { B.flinchT = 0.3; bossApplyDamage(+d.n || 0, d.i, num(d.x, B.x), num(d.z, B.z), true); }
        return true;
      }
      if (a === 'end') {
        if (!B.dead) { B.hp = 0; bossDie(); }
        B.endPending = true;
        if (isAuth()) { B.victory = !!d.win; stop(); }
        else { if (d.win) B.victory = true; else B.victory = false; if (B.overT >= FINAL_END) stop(); }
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
    if (B.hitFlashT > 0) B.hitFlashT = Math.max(0, B.hitFlashT - dt * 3.5);
    if (B.respawnT > 0) { B.respawnT -= dt; if (B.respawnT <= 0) bossRespawn(); }
    // one-shot clips (scream / cast / stomp) hand control back to idle when their clock runs out
    if (B.anim !== 'idle' && B.anim !== 'walk' && B.anim !== 'dead' && B.animT > B.animDur) { B.anim = 'idle'; B.animT = 0; B.animDur = 1e9; B.animLock = 0; }

    if (isAuth()) aiTick(dt);
    else { B.x += (B.netX - B.x) * Math.min(1, dt * 3.5); B.z += (B.netZ - B.z) * Math.min(1, dt * 3.5); }

    updateSlots(dt);
    if (B.over) updateFinale(dt);
    poseBoss(dt);
    updateBooms(dt);
    updateFloats(dt);
    updateStageAmbient(dt);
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
    if (!stageG || !bossRig) return false;

    // remember where the player was in the room so stop() can put them back
    B.saved = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
    parkBots();
    for (let i = 0; i < B.colRefs.length; i++) { if (colliders.indexOf(B.colRefs[i]) < 0) colliders.push(B.colRefs[i]); }

    // reset boss state
    B.hp = BOSS_HP_MAX; B.phase = 1; B.dead = false; B.over = false; B.overT = 0; B.finStep = 0; B.endSent = false; B.endPending = false; B.victory = false;
    B.t = 0; B.x = STAGE_X; B.z = STAGE_Z - 12; B.yaw = Math.PI; B.netX = B.x; B.netZ = B.z;
    B.atkCd = 3.6; B.lockMove = 2.2; B.comboLeft = 0; B.comboT = 0; B.respawnT = 0; B.respawnN = 0;
    B.flinchT = 0; B.hitFlashT = 0; B.walkPhase = 0; B.anim = 'scream'; B.animT = 0; B.animDur = 2.0; B.animLock = 2.0;
    clearSlots(); clearBooms(); clearFloats();
    resetBossRig();

    stageG.visible = true; bossRig.root.visible = true;
    B.active = true; API.active = true;
    applyStageEnv(true);

    // re-enable the player & move them to the stage spawn
    if (FIGHT.dead || FIGHT.downed) { if (typeof resetSelf === 'function') resetSelf(); }
    teleportLocal(STAGE_X, 12, 0, 0.05);
    camera.position.set(player.x, player.y + eyeH, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);

    document.body.classList.add('boss-active');
    showHud(true); hudDirty(); syncHud();
    bossSfx('roar', 1);
    if (typeof showToast === 'function') showToast('THE GREAT OSTRICH AWAKENS!', true);
    if (typeof mpSendState === 'function') { try { mpSendState(); } catch (e) { } }
    return true;
  }

  function stop() {
    if (!B.active) { showHud(false); if (stageG) stageG.visible = false; if (bossRig) bossRig.root.visible = false; return false; }
    B.active = false; API.active = false;

    // remove stage colliders from the live array
    for (let i = 0; i < B.colRefs.length; i++) {
      const idx = colliders.indexOf(B.colRefs[i]);
      if (idx >= 0) colliders.splice(idx, 1);
    }
    clearSlots(); clearBooms(); clearFloats();
    if (stageG) stageG.visible = false;
    if (bossRig) bossRig.root.visible = false;
    restoreBots();
    applyStageEnv(false);
    B.respawnT = 0; B.comboLeft = 0; B.over = false; B.dead = false; B.endPending = false; B.lockMove = 0;
    if (hudEls) { showHud(false); }
    document.body.classList.remove('boss-active');

    // put the local player back where they were in the room (alive)
    const s = B.saved; B.saved = null;
    if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.downed || FIGHT.dead || FIGHT.hp <= 0)) {
      if (typeof resetSelf === 'function') resetSelf();
      else { FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; if (typeof maxHpVal === 'function') FIGHT.hp = maxHpVal(); }
    }
    if (s) {
      player.x = s.x; player.y = s.y; player.z = s.z; player.yaw = s.yaw; player.pitch = s.pitch;
      player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
      yVis = s.y; seated = false; sitBlend = 0;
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
      respawnT: +B.respawnT.toFixed(2), t: +B.t.toFixed(2)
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
      if (B.active && (x < STAGE_X - 60 || x > STAGE_X + 60 || z < -60 || z > 60)) {
        // room round/login teleports are redirected to a stage spawn while the boss is live
        B.respawnT = 0;
        teleportLocal(STAGE_X + ((B.respawnN++ & 1) ? 7 : -7), 11, 0, 0.05);
        return;
      }
      return _origTeleportPlayer(x, z, yaw);
    };
  }
  const _origResetPlayer = (typeof resetPlayer === 'function') ? resetPlayer : null;
  if (_origResetPlayer) {
    resetPlayer = function () {
      if (B.active) { bossRespawn(); return; }
      return _origResetPlayer();
    };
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
