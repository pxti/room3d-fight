/* ================= PART 25 · JAZZY THE IRISH SETTER — SECRET BOSS FIGHT =================
   Trigger: hit Jazzy (the living-room dog) for the 5th time within 2 minutes of the first hit.
   Jazzy says "I guess I'm taking matters into my own hands." and sucks the player into a grass-field
   pocket stage where he is 10x bigger, has glowing eyes and long sharp teeth, 10 phases and 99999 HP.
   He cannot be hurt. Attacks:
     1. NUKE BARRAGE — summons giant bones and doghouses that arc at the player and explode like nukes.
     2. WHITE BEAM  — huge white laser from his mouth, avoidable, instant death on hit with a
        disintegration-into-black-ash cutscene.
   The fight spams attacks so the player dies in roughly 15-25 seconds.
   When he wins he says "good boy lmao" and sends you back to the room (no respawn in his dimension).
   After losing once, for the rest of this page load you cannot hit Jazzy and a badge says you are scared of him.
   Exposes window.__jazzyBoss = { noteHit(), cutActive(), start(), state(), debug helpers... }
   ================================================================================================================ */
(() => {
  'use strict';
  const W = window;
  const X = 0, Z = -260, ARENA = 22;
  const HP_MAX = 99999, PHASES_SHOWN = 10;
  const BIG = 10.92;                 // ~10x the normal dog size (glb scale 1.045 * 10.45)
  const NUKE_R1 = 6.5, NUKE_R2 = 10.5, NUKE_D1 = 14, NUKE_D2 = 7;
  const rnd = (a, b) => a + (b - a) * Math.random();
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

  const J = {
    state: 'idle', active: false, sub: 'idle', t: 0, cutT: 0, cf: 0,
    hitTimes: [], scared: false, lastScareMsg: -99,
    saved: null, envSet: false, savedEnv: null,
    stageG: null, built: false, cols: [],
    bossG: null, wrap: null, bossYaw: 0, bx: X, bz: Z - 4, mx: X, my: 9.4, mz: Z + 1,
    hp: HP_MAX, phase: 1, shake: 0, flashT: 0,
    atk: { nukeCd: 1.2, laserCd: 8.6, laserOn: false, laserPh: '', laserT: 0, ldx: 0, ldz: 1, ltx: X, ltz: Z, hit: false, immuneT: 0, hpHitT: 0 },
    proj: [], fx: [], rings: [], ash: [], beams: null, lights: null, mouthL: null, mouthOrb: null,
    deathSrc: '', deathT: 0, deathAsh: 0, deathCamA: 0
  };

  /* ================================================================================================
     DOM — cinematic bars/captions, boss HUD, white flash, scared badge
     ================================================================================================ */
  const JD = {};
  try {
    const st = document.createElement('style'); st.id = 'jz-style';
    st.textContent =
      '#jz-hud{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top,0px));transform:translate(-50%,-14px);width:min(720px,88vw);z-index:25;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .3s ease,transform .3s ease;font-family:"Segoe UI",Arial,sans-serif}' +
      '#jz-hud.show{opacity:1;visibility:visible;transform:translate(-50%,0)}' +
      '#jz-hud .jh-head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6px;padding:0 4px}' +
      '#jz-hud .jh-name{font-size:clamp(18px,3.2vw,30px);font-weight:900;line-height:1;letter-spacing:.14em;color:#fff7e0;text-shadow:0 0 16px rgba(255,180,60,.95),0 2px 6px rgba(0,0,0,.9)}' +
      '#jz-hud .jh-phase{font-size:11px;font-weight:800;line-height:1;letter-spacing:.16em;padding:5px 10px;border-radius:99px;background:rgba(255,120,40,.22);border:1px solid rgba(255,190,90,.7);color:#ffe1a0}' +
      '#jz-hud .jh-bar{position:relative;height:22px;border-radius:6px;background:rgba(20,8,4,.85);border:1px solid rgba(255,190,90,.6);box-shadow:0 0 0 1px rgba(0,0,0,.6),0 6px 22px rgba(0,0,0,.55);overflow:hidden}' +
      '#jz-hud .jh-bar i{display:block;height:100%;width:100%;background:linear-gradient(180deg,#fff0a8 0%,#ffb03a 45%,#b8400a 100%);box-shadow:inset 0 0 18px rgba(255,210,120,.8);transition:width .18s ease}' +
      '#jz-hud .jh-foot{display:flex;justify-content:space-between;margin-top:6px;padding:0 4px;font-size:11px;font-weight:700;line-height:1;letter-spacing:.14em;color:#ffe1a0}' +
      '#jz-hud .jh-num{color:#fff1d0;font-variant-numeric:tabular-nums}' +
      '#jz-cine{position:fixed;inset:0;pointer-events:none;z-index:24;opacity:0;visibility:hidden;transition:opacity .4s ease,visibility .4s ease}' +
      '#jz-cine .jz-bar{position:absolute;left:0;right:0;height:9vh;background:#000;transition:transform .55s cubic-bezier(.2,.8,.2,1)}' +
      '#jz-cine .jz-bar-t{top:0;transform:translateY(-101%)}#jz-cine .jz-bar-b{bottom:0;transform:translateY(101%)}' +
      '#jz-cine.show{opacity:1;visibility:visible}#jz-cine.show .jz-bar-t,#jz-cine.show .jz-bar-b{transform:translateY(0)}' +
      '#jz-cap{position:absolute;left:50%;bottom:12vh;transform:translateX(-50%);width:86vw;text-align:center;font:800 clamp(13px,1.7vw,22px)/1.4 "Segoe UI",Arial,sans-serif;letter-spacing:.08em;color:#fff7e0;text-shadow:0 0 18px rgba(255,180,60,.95),0 2px 8px #000;opacity:0;transition:opacity .3s ease}' +
      '#jz-flash{position:fixed;inset:0;pointer-events:none;opacity:0;z-index:23;background:radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fff6e0 45%,#ffd080 100%);will-change:opacity}' +
      '#jz-scared{position:fixed;left:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:22;pointer-events:none;display:none;font:800 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.14em;color:#ffd6c8;background:rgba(30,4,4,.78);border:1px solid rgba(255,120,90,.6);border-radius:99px;padding:8px 14px;text-shadow:0 1px 4px #000;box-shadow:0 0 18px rgba(255,60,30,.35)}' +
      '#jz-scared.show{display:block}';
    document.head.appendChild(st);
  } catch (e) { }
  try {
    const cine = document.createElement('div'); cine.id = 'jz-cine';
    cine.innerHTML = '<div class="jz-bar jz-bar-t"></div><div class="jz-bar jz-bar-b"></div><div id="jz-cap"></div>';
    document.body.appendChild(cine); JD.cine = cine; JD.cap = cine.querySelector('#jz-cap');
    const hud = document.createElement('div'); hud.id = 'jz-hud';
    hud.innerHTML = '<div class="jh-head"><span class="jh-name">JAZZY THE IRISH SETTER</span><span class="jh-phase" id="jz-phase">PHASE 1 / 10</span></div>' +
      '<div class="jh-bar"><i id="jz-hp-fill"></i></div>' +
      '<div class="jh-foot"><span id="jz-info">UNBEATABLE · 99999 HP</span><span class="jh-num" id="jz-hp-num">99999 / 99999</span></div>';
    (document.getElementById('ui') || document.body).appendChild(hud);
    JD.hud = hud; JD.fill = hud.querySelector('#jz-hp-fill'); JD.num = hud.querySelector('#jz-hp-num'); JD.phase = hud.querySelector('#jz-phase'); JD.info = hud.querySelector('#jz-info');
    const fl = document.createElement('div'); fl.id = 'jz-flash'; document.body.appendChild(fl); JD.flash = fl;
    const sc = document.createElement('div'); sc.id = 'jz-scared'; sc.textContent = 'YOU ARE SCARED OF JAZZY'; document.body.appendChild(sc); JD.scared = sc;
  } catch (e) { }

  function jzCap(txt, col) {
    if (!JD.cap) return;
    if (!txt) { JD.cap.style.opacity = '0'; return; }
    JD.cap.textContent = txt; JD.cap.style.color = col || '#fff7e0';
    JD.cap.style.opacity = '0'; void JD.cap.offsetWidth; JD.cap.style.opacity = '1';
  }
  function jzCine(on) { if (JD.cine) JD.cine.classList.toggle('show', !!on); if (!on) jzCap(''); }
  let jzFlashAnim = null;
  function jzFlash(dur, col) {
    const el = JD.flash; if (!el) return;
    if (col) el.style.background = col;
    if (el.animate) {
      try {
        if (jzFlashAnim) jzFlashAnim.cancel();
        jzFlashAnim = el.animate([{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 0.6, offset: 0.3 }, { opacity: 0, offset: 1 }], { duration: dur || 500, easing: 'ease-out', fill: 'none' });
        el.style.opacity = '0'; return;
      } catch (e) { }
    }
    el.style.opacity = '0.9'; setTimeout(() => { try { el.style.opacity = '0'; } catch (e) { } }, dur || 300);
  }
  function jzHud(on) { if (JD.hud) JD.hud.classList.toggle('show', !!on); }
  function jzToast(t, rare) { try { if (typeof showToast === 'function') showToast(t, rare); } catch (e) { } }
  function jzSfx(k, v) { try { if (typeof audioWake === 'function') audioWake(); if (typeof audioCtx === 'function') audioCtx(); if (typeof sfx === 'function') sfx(k, v); } catch (e) { } }
  function jzScaredBadge(on) { if (JD.scared) JD.scared.classList.toggle('show', !!on); }

  /* ================================================================================================
     TEXTURES / SHARED FX POOL
     ================================================================================================ */
  let glowTex = null, ashTex = null, grassTex = null;
  const FXS = [];
  let fxIdx = 0;
  function makeGlowTex() {
    if (glowTex) return glowTex;
    glowTex = canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    glowTex.generateMipmaps = false; glowTex.minFilter = THREE.LinearFilter;
    return glowTex;
  }
  function makeAshTex() {
    if (ashTex) return ashTex;
    ashTex = canvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    ashTex.generateMipmaps = false; ashTex.minFilter = THREE.LinearFilter;
    return ashTex;
  }
  function jGlow(x, y, z, col, s0, s1, dur, op) {
    if (!J.stageG) return;
    if (!FXS.length) {
      const t = makeGlowTex();
      for (let i = 0; i < 40; i++) {
        const m = new THREE.SpriteMaterial({ map: t, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(m); sp.visible = false; sp.renderOrder = 8; J.stageG.add(sp);
        FXS.push({ sp, mat: m, on: false, t: 0, dur: 1, x: 0, y: 0, z: 0, s0: 1, s1: 2, op: 1 });
      }
    }
    const f = FXS[fxIdx++ % FXS.length];
    f.on = true; f.t = 0; f.dur = dur; f.x = x - X; f.y = y; f.z = z - Z; f.s0 = s0; f.s1 = s1; f.op = op;
    f.mat.color.setHex(col); f.mat.opacity = op; f.sp.position.set(f.x, f.y, f.z); f.sp.scale.set(s0, s0, 1); f.sp.visible = true;
  }
  function jfxTick(dt) {
    for (let i = 0; i < FXS.length; i++) {
      const f = FXS[i]; if (!f.on) continue;
      f.t += dt; if (f.t >= f.dur) { f.on = false; f.sp.visible = false; f.mat.opacity = 0; continue; }
      const k = f.t / f.dur, s = f.s0 + (f.s1 - f.s0) * k;
      f.sp.scale.set(s, s, 1); f.mat.opacity = f.op * (1 - k) * (0.85 + 0.15 * Math.sin(f.t * 40 + i));
    }
  }

  /* ================================================================================================
     STAGE — grass field, sky, fence, barn, giant Jazzy
     ================================================================================================ */
  function makeGrassTex() {
    if (grassTex) return grassTex;
    grassTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#4d8f36'; g.fillRect(0, 0, w, h);
      // soft patch variation
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 14 + Math.random() * 46;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        const c = Math.random() < 0.5 ? '90,160,60' : '52,110,40';
        gr.addColorStop(0, 'rgba(' + c + ',0.35)'); gr.addColorStop(1, 'rgba(' + c + ',0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
      }
      // mowed lawn stripes (alternating light / dark bands, like a real pitch)
      for (let i = 0; i < 6; i++) {
        if (i % 2) continue;
        const gr2 = g.createLinearGradient(i * w / 6, 0, (i + 1) * w / 6, 0);
        gr2.addColorStop(0, 'rgba(170,220,90,0.10)'); gr2.addColorStop(0.5, 'rgba(170,220,90,0.16)'); gr2.addColorStop(1, 'rgba(170,220,90,0.10)');
        g.fillStyle = gr2; g.fillRect(i * w / 6, 0, w / 6, h);
      }
      // darker lush clover patches
      for (let i = 0; i < 14; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 40;
        const gr3 = g.createRadialGradient(x, y, 0, x, y, r);
        gr3.addColorStop(0, 'rgba(38,92,30,0.34)'); gr3.addColorStop(1, 'rgba(38,92,30,0)');
        g.fillStyle = gr3; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
      }
      // grass blades
      for (let i = 0; i < 2600; i++) {
        const x = Math.random() * w, y = Math.random() * h, len = 3 + Math.random() * 7, lean = (Math.random() - 0.5) * 5;
        g.strokeStyle = Math.random() < 0.5 ? 'rgba(125,196,78,0.65)' : 'rgba(42,92,34,0.55)';
        g.lineWidth = 1 + Math.random();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean, y - len); g.stroke();
      }
      // little flowers / clover dots
      for (let i = 0; i < 60; i++) {
        g.fillStyle = Math.random() < 0.6 ? 'rgba(255,246,180,0.85)' : 'rgba(255,255,255,0.75)';
        g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1.3 + Math.random() * 1.6, 0, 6.283); g.fill();
      }
    });
    grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set(14, 14); grassTex.anisotropy = 8;
    return grassTex;
  }

  function buildStage() {
    if (J.built) return; J.built = true;
    const G = J.stageG = new THREE.Group(); G.position.set(X, 0, Z); G.visible = false; scene.add(G);
    makeGlowTex();
    // grass ground
    const gmat = new THREE.MeshStandardMaterial({ map: makeGrassTex(), roughness: 0.94, metalness: 0 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), gmat);
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = false; ground.position.y = 0; G.add(ground);
    // gentle rolling hills in the distance (green cones/spheres)
    const hillM = new THREE.MeshStandardMaterial({ color: 0x3f7c33, roughness: 0.95 });
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * 6.283 + 0.2, r = 52 + (i % 3) * 8, s = 10 + (i % 4) * 5;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), hillM);
      hill.position.set(Math.cos(a) * r, -s * 0.62, Math.sin(a) * r); hill.scale.set(s * 1.5, s * 0.8, s * 1.4); G.add(hill);
    }
    // grass tufts (cross planes) around the arena edge
    const tuftM = new THREE.MeshBasicMaterial({ color: 0x3f8a2e, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
    J.tufts = [];
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * 6.283, r = 21 + Math.random() * 16, h = 0.55 + Math.random() * 1.0, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const tf = new THREE.Group(); tf.position.set(x, 0, z); tf.rotation.y = a; G.add(tf);
      for (let k = 0; k < 2; k++) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(h * 0.9, h), tuftM);
        p.position.set(0, h * 0.5, 0); p.rotation.y = k * Math.PI / 2; p.geometry.translate(0, h * 0.5, 0); p.position.y = 0; tf.add(p);
      }
      J.tufts.push({ g: tf, ph: Math.random() * 6.28, a: 0.12 + Math.random() * 0.16 });
    }
    // sky dome (smooth blue-to-horizon gradient) + sun disc
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x3e86dd) }, mid: { value: new THREE.Color(0x8ec9ff) }, bot: { value: new THREE.Color(0xe4f4ff) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top, mid, bot; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h * 1.35, 0.0, 1.0), 0.7)) : mix(mid, bot, clamp(-h * 5.0, 0.0, 1.0)); gl_FragColor = vec4(c, 1.0); }'
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(140, 24, 14), skyMat); dome.renderOrder = -2; G.add(dome);
    const sunM = new THREE.SpriteMaterial({ map: glowTex, color: 0xfff6d8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const sunSp = new THREE.Sprite(sunM); sunSp.position.set(-58, 62, 34); sunSp.scale.set(34, 34, 1); sunSp.renderOrder = -1; G.add(sunSp);
    // distant tree line around the field
    const trunkM = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.95 });
    const leafM = new THREE.MeshStandardMaterial({ color: 0x2f6f2b, roughness: 0.92 });
    const leafM2 = new THREE.MeshStandardMaterial({ color: 0x3d8434, roughness: 0.92 });
    for (let i = 0; i < 22; i++) {
      const a = i / 22 * 6.283 + 0.11, r = 34 + (i % 4) * 2.4 + Math.random() * 2, hh = 5.5 + (i % 3) * 1.6, tx = Math.cos(a) * r, tz = Math.sin(a) * r;
      const tr = new THREE.Group(); tr.position.set(tx, 0, tz); G.add(tr);
      cyl(0.35, 0.5, hh * 0.55, trunkM, 0, hh * 0.28, 0, { parent: tr, seg: 7, cast: false });
      const c1 = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), i % 2 ? leafM : leafM2); c1.position.set(0, hh * 0.78, 0); c1.scale.set(hh * 0.42, hh * 0.40, hh * 0.42); tr.add(c1);
      const c2 = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 7), i % 2 ? leafM2 : leafM); c2.position.set(hh * 0.22, hh * 0.62, hh * 0.1); c2.scale.set(hh * 0.3, hh * 0.28, hh * 0.3); tr.add(c2);
      const c3 = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 7), leafM); c3.position.set(-hh * 0.2, hh * 0.66, -hh * 0.08); c3.scale.set(hh * 0.28, hh * 0.25, hh * 0.3); tr.add(c3);
    }
    // white fence ring (posts) at the arena border
    const woodM = new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.8 });
    for (let i = 0; i < 34; i++) {
      const a = i / 34 * 6.283, r = ARENA + 0.9, x = Math.cos(a) * r, z = Math.sin(a) * r;
      rbox(0.22, 1.3, 0.22, 0.05, woodM, x, 0.65, z, { parent: G, cast: false });
      rbox(0.16, 0.16, 2.2, 0.04, woodM, x, 0.8, z, { parent: G, cast: false, ry: -a });
    }
    // a red barn + doghouse in the distance for scenery
    const barnM = new THREE.MeshStandardMaterial({ color: 0xa8302a, roughness: 0.85 });
    const roofM = new THREE.MeshStandardMaterial({ color: 0x6a3a2a, roughness: 0.8 });
    const barn = new THREE.Group(); barn.position.set(-24, 0, 12); barn.rotation.y = 0.5; G.add(barn);
    rbox(12, 7, 9, 0.2, barnM, 0, 3.5, 0, { parent: barn, cast: false });
    rbox(12.8, 0.5, 5.5, 0.1, roofM, 0, 7.8, -2.3, { parent: barn, rx: 0.55, cast: false });
    rbox(12.8, 0.5, 5.5, 0.1, roofM, 0, 7.8, 2.3, { parent: barn, rx: -0.55, cast: false });
    rbox(3.2, 4.4, 0.3, 0.1, new THREE.MeshStandardMaterial({ color: 0x5a1a16, roughness: 0.9 }), 0, 2.2, 4.6, { parent: barn, cast: false });
    // clouds (flat white blobs high up)
    const cloudM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
    J.clouds = [];
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Group(); c.position.set(rnd(-70, 70), rnd(34, 54), rnd(-80, -20)); c.userData.v = rnd(0.35, 0.8); G.add(c); J.clouds.push(c);
      for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), cloudM); s.position.set(k * 6 - 9 + rnd(-2, 2), rnd(-1, 1), rnd(-2, 2)); s.scale.set(rnd(6, 10), rnd(2.2, 3.4), rnd(4, 6)); c.add(s); }
    }
    // lights
    const hemi = new THREE.HemisphereLight(0xd6efff, 0x3f7a2a, 1.15); G.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d0, 1.25); sun.position.set(-22, 38, 18); sun.target.position.set(0, 2, -6); G.add(sun); G.add(sun.target);
    const rim = new THREE.DirectionalLight(0xbfe8ff, 0.55); rim.position.set(22, 18, -30); rim.target.position.set(0, 3, -6); G.add(rim); G.add(rim.target);
    J.lights = { hemi, sun, rim };
    // wall colliders to keep the player in the arena
    J.cols = [
      { x1: X - ARENA - 4, x2: X - ARENA, z1: Z - ARENA - 4, z2: Z + ARENA + 4, top: 30, off: false },
      { x1: X + ARENA, x2: X + ARENA + 4, z1: Z - ARENA - 4, z2: Z + ARENA + 4, top: 30, off: false },
      { x1: X - ARENA - 4, x2: X + ARENA + 4, z1: Z - ARENA - 4, z2: Z - ARENA, top: 30, off: false },
      { x1: X - ARENA - 4, x2: X + ARENA + 4, z1: Z + ARENA, z2: Z + ARENA + 4, top: 30, off: false }
    ];
    // boss ground shadow (soft dark blob under the giant dog so he does not look floaty)
    const shTex = canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(0,0,0,0.72)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shTex, color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(0, 0.05, J.bz - Z); sh.scale.set(16, 22, 1); sh.renderOrder = 1; G.add(sh); J.bossShadow = sh;
    // drifting fireflies / pollen over the field
    makeGlowTex(); J.flies = [];
    for (let i = 0; i < 22; i++) {
      const m = new THREE.SpriteMaterial({ map: glowTex, color: i % 3 ? 0xfff2a0 : 0xd8ff9a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const sp = new THREE.Sprite(m); sp.scale.setScalar(rnd(0.10, 0.22)); G.add(sp);
      J.flies.push({ sp, m, x: rnd(-24, 24), y: rnd(0.5, 4.5), z: rnd(-24, 14), ph: rnd(0, 6.28), spd: rnd(0.25, 0.7), base: 0.55 + Math.random() * 0.35 });
    }
    // pooled landing-warning rings for incoming nukes
    J.warnRings = [];
    const wrGeo = new THREE.RingGeometry(0.86, 1.0, 36);
    for (let i = 0; i < 10; i++) {
      const wm = new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      const rm = new THREE.Mesh(wrGeo, wm); rm.rotation.x = -Math.PI / 2; rm.position.y = 0.07; rm.visible = false; G.add(rm);
      J.warnRings.push({ m: rm, mat: wm, on: false, x: 0, z: 0, k: 0 });
    }
    buildBoss(G);
    buildAttacks(G);
    J.t = 0;
  }

  /* head fx: glowing eyes + long sharp teeth, placed in the dog glb/model space (x forward, y up, z side) */
  function addHeadFx(root, eyeY, eyeX, halfW) {
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
    const eyeGlowM = new THREE.SpriteMaterial({ map: glowTex, color: 0xff3a20, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    for (const sz of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), eyeM);
      e.position.set(eyeX, eyeY, sz * halfW); root.add(e);
      const gl = new THREE.Sprite(eyeGlowM.clone()); gl.position.set(eyeX, eyeY, sz * halfW); gl.scale.set(0.34, 0.34, 1); root.add(gl);
      (J.eyeOrbs || (J.eyeOrbs = [])).push(gl);
    }
    // mouth cavity
    const mouthM = new THREE.MeshBasicMaterial({ color: 0x2a0606, toneMapped: false, fog: false });
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.07, 0.20), mouthM);
    mouth.position.set(eyeX + 0.05, eyeY - 0.075, 0); root.add(mouth);
    // long sharp teeth: upper row pointing down + lower row pointing up + two huge fangs
    const toothM = new THREE.MeshStandardMaterial({ color: 0xfffbe8, roughness: 0.28, metalness: 0.05, emissive: 0x554422, emissiveIntensity: 0.35 });
    const upGeo = new THREE.ConeGeometry(0.019, 0.095, 7), loGeo = new THREE.ConeGeometry(0.016, 0.075, 7);
    for (let i = 0; i < 4; i++) {
      const z = -0.082 + i * 0.055;
      const t = new THREE.Mesh(upGeo, toothM); t.position.set(eyeX + 0.065, eyeY - 0.105, z); t.rotation.z = Math.PI; root.add(t);
      const b = new THREE.Mesh(loGeo, toothM); b.position.set(eyeX + 0.045, eyeY - 0.115, z); root.add(b);
    }
    for (const sz of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.15, 8), toothM);
      f.position.set(eyeX + 0.085, eyeY - 0.13, sz * 0.07); f.rotation.z = Math.PI; f.rotation.x = sz * 0.12; root.add(f);
    }
  }

  function buildPrimitiveDog() {
    const g = new THREE.Group();
    const coat = new THREE.MeshStandardMaterial({ color: 0x7a2f0c, roughness: 0.82 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x5a1e07, roughness: 0.86 });
    const body = sph(0.26, coat, 0.02, 0.52, 0, { parent: g, sc: [1.6, 0.85, 0.72] });
    // chest / neck / head
    sph(0.20, coat, 0.28, 0.66, 0, { parent: g, sc: [1.0, 1.1, 0.86] });
    sph(0.185, coat, 0.40, 0.88, 0, { parent: g, sc: [1.05, 1.0, 0.92] });
    // snout
    rbox(0.28, 0.13, 0.15, 0.05, coat, 0.50, 0.84, 0, { parent: g });
    sph(0.035, dark, 0.64, 0.865, 0, { parent: g });
    // ears
    for (const sz of [-1, 1]) sph(0.085, dark, 0.36, 1.0, sz * 0.135, { parent: g, sc: [0.55, 1.15, 0.5] });
    // legs
    for (const sx of [-0.28, 0.26]) for (const sz of [-0.15, 0.15]) {
      cyl(0.07, 0.055, 0.48, coat, sx, 0.24, sz, { parent: g, seg: 10 });
      sph(0.085, dark, sx + 0.04, 0.045, sz, { parent: g, sc: [1.25, 0.6, 0.9] });
    }
    // tail
    cyl(0.045, 0.025, 0.55, dark, -0.42, 0.7, 0, { parent: g, rz: 0.8, seg: 8 });
    return g;
  }

  function buildBoss(G) {
    const bossG = J.bossG = new THREE.Group(); bossG.position.set(0, 0, J.bz - Z); G.add(bossG);
    const wrap = J.wrap = new THREE.Group();
    wrap.rotation.y = Math.PI / 2;
    wrap.scale.setScalar(BIG);
    bossG.add(wrap);
    let ok = false;
    try {
      if (typeof DOG !== 'undefined' && DOG && DOG.glb && DOG.rig && DOG.rig.glb) {
        const clone = DOG.rig.glb.clone(true);
        clone.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
        wrap.add(clone);
        addHeadFx(clone, 0.93, 0.405, 0.088);
        // animated rig nodes (if the segmented glb is present): head, tail, front legs, ears
        try {
          const hd = clone.getObjectByName('Jazzy_NeckHead'), tl = clone.getObjectByName('Jazzy_Tail');
          const fl = clone.getObjectByName('Jazzy_LegFL'), fr = clone.getObjectByName('Jazzy_LegFR');
          J.bossParts = { head: hd || null, tail: tl || null, fl: fl || null, fr: fr || null,
            h0: hd ? hd.rotation.x : 0, t0: tl ? tl.rotation.y : 0 };
        } catch (e) { }
        ok = true;
      }
    } catch (e) { ok = false; }
    if (!ok) {
      const dog = buildPrimitiveDog(); wrap.add(dog);
      addHeadFx(dog, 0.93, 0.405, 0.088);
    }
    // mouth glow light (also lights the arena during the beam)
    const ml = J.mouthL = new THREE.PointLight(0xff6a4a, 0, 60, 2); G.add(ml);
    const orb = J.mouthOrb = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    orb.scale.set(4, 4, 1); G.add(orb);
  }

  /* giant bone + doghouse projectile pools, rings, and the white beam meshes */
  function makeBone() {
    const g = new THREE.Group();
    const bm = new THREE.MeshStandardMaterial({ color: 0xf2ead6, roughness: 0.6, metalness: 0.02 });
    const shaft = cyl(0.28, 0.28, 2.6, bm, 0, 0, 0, { parent: g, seg: 10 }); shaft.rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) sph(0.42, bm, sx * 1.45, sy * 0.28, 0, { parent: g, ws: 12, hs: 8 });
    return g;
  }
  function makeDoghouse() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0xb03a2a, roughness: 0.78 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x7a2a1a, roughness: 0.72 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a0d08, roughness: 0.9 });
    rbox(2.2, 1.7, 2.0, 0.12, wood, 0, 0, 0, { parent: g });
    rbox(2.7, 0.26, 2.3, 0.08, roof, 0, 0.96, -0.55, { parent: g, rx: 0.72 });
    rbox(2.7, 0.26, 2.3, 0.08, roof, 0, 0.96, 0.55, { parent: g, rx: -0.72 });
    rbox(0.9, 1.05, 0.16, 0.05, dark, 0, -0.2, 1.0, { parent: g });
    rbox(0.72, 0.72, 0.06, 0.05, dark, 0, -0.28, 1.07, { parent: g });
    return g;
  }
  function buildAttacks(G) {
    // projectile pools: 8 bones + 8 doghouses
    for (let i = 0; i < 8; i++) { const m = makeBone(); m.visible = false; G.add(m); J.proj.push({ m, on: false, kind: 'bone', t: 0, dur: 1, sx: 0, sy: 0, sz: 0, ex: 0, ez: 0, h: 6, sp: 0 }); }
    for (let i = 0; i < 8; i++) { const m = makeDoghouse(); m.visible = false; m.scale.setScalar(1.15); G.add(m); J.proj.push({ m, on: false, kind: 'house', t: 0, dur: 1, sx: 0, sy: 0, sz: 0, ex: 0, ez: 0, h: 6, sp: 0 }); }
    // nuke rings (expanding ground rings)
    const ringGeo = new THREE.RingGeometry(0.82, 1.0, 44);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      const r = new THREE.Mesh(ringGeo, m); r.rotation.x = -Math.PI / 2; r.position.y = 0.06; r.visible = false; r.renderOrder = 5; G.add(r);
      J.rings.push({ m: r, mat: m, on: false, t: 0, dur: 0.6, x: 0, z: 0, r0: 1, r1: 12, col: 0xffe2a0, op: 0.9 });
    }
    // white beam: core + glow + outer + thin telegraph guide + ground marker
    const mkCyl = (col, op, rad, add) => {
      const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      const geo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
      const mesh = new THREE.Mesh(geo, m); mesh.visible = false; mesh.renderOrder = 7; G.add(mesh);
      return { mesh, mat: m, rad };
    };
    J.beams = {
      core: mkCyl(0xffffff, 0, 1.15, false), glow: mkCyl(0xfff4d0, 0, 2.6, true), outer: mkCyl(0xffffff, 0, 4.2, true),
      guide: mkCyl(0xff5a3a, 0, 0.09, true), mark: null
    };
    // nuke debris chunks (planks, roof tiles, bone shards) thrown out by each blast
    for (let i = 0; i < 26; i++) {
      const dm = new THREE.MeshStandardMaterial({ color: i % 3 === 0 ? 0xf2ead6 : (i % 3 === 1 ? 0xb03a2a : 0x7a2a1a), roughness: 0.8 });
      const geo = i % 2 ? new THREE.BoxGeometry(0.5, 0.22, 0.34) : new THREE.ConeGeometry(0.18, 0.6, 5);
      const m = new THREE.Mesh(geo, dm); m.visible = false; m.castShadow = false; G.add(m);
      J.debris = J.debris || []; J.debris.push({ m, on: false, t: 0, dur: 1.6, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, sp: 0 });
    }
    // ash particles for the disintegration cutscene
    const at = makeAshTex();
    for (let i = 0; i < 54; i++) {
      const m = new THREE.SpriteMaterial({ map: at, color: 0x0b0b0d, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
      const sp = new THREE.Sprite(m); sp.visible = false; G.add(sp);
      J.ash.push({ sp, mat: m, on: false, t: 0, dur: 2, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.25, s1: 1.2, op: 0.9 });
    }
  }

  /* ================================================================================================
     STAGE ENV / SAVE / RESTORE
     ================================================================================================ */
  function stageEnv(on) {
    if (on) {
      if (!J.envSet) {
        J.savedEnv = {
          fogD: scene.fog ? scene.fog.density : 0, fogC: scene.fog ? scene.fog.color.getHex() : 0,
          bg: (scene.background && scene.background.isColor) ? scene.background.getHex() : 0,
          far: camera.far, worldVis: (typeof worldRoot !== 'undefined' && worldRoot) ? worldRoot.visible : true
        };
        J.envSet = true;
      }
      if (scene.fog) { scene.fog.density = 0.0038; if (scene.fog.color) scene.fog.color.setHex(0xcfe8ff); }
      if (scene.background && scene.background.isColor) scene.background.setHex(0x8ec9ff);
      camera.far = Math.max(360, camera.far); camera.updateProjectionMatrix();
      if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = false;
    } else if (J.envSet) {
      const E = J.savedEnv;
      if (scene.fog) { scene.fog.density = E.fogD; if (scene.fog.color) scene.fog.color.setHex(E.fogC); }
      if (scene.background && scene.background.isColor) scene.background.setHex(E.bg);
      camera.far = E.far || 60; camera.updateProjectionMatrix();
      if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = E.worldVis !== false;
      J.envSet = false;
    }
  }
  function addCols() { for (let i = 0; i < J.cols.length; i++) if (colliders.indexOf(J.cols[i]) < 0) colliders.push(J.cols[i]); }
  function remCols() { for (let i = 0; i < J.cols.length; i++) { const k = colliders.indexOf(J.cols[i]); if (k >= 0) colliders.splice(k, 1); } }

  /* ================================================================================================
     TRIGGER + INTRO CUTSCENE
     ================================================================================================ */
  function noteHit() {
    // called by PETA hurt detection for every landed hit on Jazzy. returns true to swallow the hit.
    if (J.active) return true;
    if (J.scared) {
      const now = typeof totalT === 'number' ? totalT : 0;
      if (now - J.lastScareMsg > 1.4) {
        J.lastScareMsg = now;
        jzToast('YOU ARE TOO SCARED OF JAZZY TO HIT HIM', true);
      }
      return true;
    }
    const now = typeof totalT === 'number' ? totalT : 0;
    if (J.hitTimes.length && now - J.hitTimes[0] > 120) J.hitTimes = [];
    J.hitTimes.push(now);
    if (J.hitTimes.length >= 5) { J.hitTimes = []; startBoss(); return true; }
    return false;
  }

  function startBoss() {
    if (J.active || J.state !== 'idle') return false;
    try { const d4 = W.__d4Stage; if (d4 && (d4.active || (d4.state && d4.state() && d4.state().active))) return false; } catch (e) { }
    try { const pt = W.__peta; if (pt && pt.state && pt.state().active) return false; } catch (e) { }
    try { if (FIGHT && (FIGHT.finisher && (FIGHT.finisher.cut || FIGHT.finisher.active))) return false; } catch (e) { }
    buildStage();
    J.active = true; J.state = 'arena'; J.sub = 'intro'; J.cutT = 0; J.cf = 0; J.t = 0;
    J.hp = HP_MAX; J.phase = 1;
    J.saved = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
    try { window.__cutscene = window.__cutscene || { active: false }; window.__cutscene.active = true; } catch (e) { }
    addCols(); stageEnv(true); J.stageG.visible = true;
    // clear any active attack + projectiles from an old run
    for (let i = 0; i < J.proj.length; i++) { J.proj[i].on = false; J.proj[i].m.visible = false; }
    for (let i = 0; i < J.rings.length; i++) { J.rings[i].on = false; J.rings[i].m.visible = false; }
    hideBeams();
    J.atk.nukeCd = 1.1; J.atk.laserCd = 8.6; J.atk.laserOn = false; J.atk.laserPh = ''; J.atk.laserT = 0; J.atk.hit = false; J.atk.immuneT = 0;
    J.shake = 0; J.flashT = 0; J.deathSrc = ''; J.deathT = 0;
    // place the player at the south end of the field facing the boss
    player.x = X; player.z = Z + 16; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true;
    player.yaw = 0; player.pitch = -0.12;
    try { if (FIGHT) { if (FIGHT.dead || FIGHT.downed) { if (typeof resetSelf === 'function') resetSelf(); } FIGHT.hp = typeof maxHpVal === 'function' ? maxHpVal() : 300; FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.buffer = null; if (FIGHT.atk) FIGHT.atk.on = false; } } catch (e) { }
    try { if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.blocking = false; MOVE.invuln = 0; } } catch (e) { }
    jzCine(true); jzHud(false); jzScaredBadge(false);
    jzCap('JAZZY: "I GUESS I\'M TAKING MATTERS INTO MY OWN HANDS."', '#fff7e0');
    jzFlash(650, 'radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fff2d0 45%,#ffb040 100%)');
    jzSfx('alarm', 0.8); jzSfx('voice', 0.9);
    try { W.__jazzyLastHit = totalT; } catch (e) { }
    return true;
  }

  const _camT = new THREE.Vector3();
  function orbitCam(cx, cy, cz, radius, ang, height, lookY, blend) {
    if (!(blend > 0.001)) return;
    const px = cx + Math.sin(ang) * radius, pz = cz + Math.cos(ang) * radius;
    const ex = player.x, ey = player.y + 1.6, ez = player.z;
    camera.position.set(ex + (px - ex) * blend, ey + (height - ey) * blend, ez + (pz - ez) * blend);
    _camT.set(cx + (ex - cx) * (1 - blend), lookY + (ey - lookY) * (1 - blend), cz + (ez - cz) * (1 - blend));
    camera.lookAt(_camT);
  }

  function introTick(dt) {
    const t = (J.cutT += dt);
    // lock the player still
    lockPlayer();
    updateBossPose(dt);
    // camera: sweeping orbit around the giant dog, ending behind the player
    const ob = smooth((t - 0.15) / 0.6) * (1 - smooth((t - 4.5) / 0.9));
    const closeK = smooth((t - 1.4) / 0.9) * (1 - smooth((t - 3.0) / 0.9));
    const rad = 19 - 9 * closeK, ang = 0.5 + t * 0.28;
    orbitCam(X, 5.5, Z - 2, rad, ang, 3.8 + 2.4 * Math.sin(Math.min(1, t / 5.4) * Math.PI), 6.4 + 1.2 * closeK, ob);
    if (t >= 0.6 && J.cf < 1) { J.cf = 1; jzCap('JAZZY: "I GUESS I\'M TAKING MATTERS INTO MY OWN HANDS."', '#fff7e0'); }
    if (t >= 1.9 && J.cf < 2) {
      J.cf = 2; jzCap('JAZZY THE IRISH SETTER', '#ffd76a'); jzSfx('voice', 1.1);
      J.shake = Math.max(J.shake, 1.3);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; jGlow(X + Math.cos(a) * 7, 0.6, J.bz + 3 + Math.sin(a) * 7, 0xffe2a0, 0.8, 6.5, 0.6, 0.85); }
      jGlow(X, 6, J.bz + 3, 0xffffff, 2, 18, 0.6, 0.8);
    }
    if (t >= 3.2 && J.cf < 3) {
      J.cf = 3; jzCap('10 PHASES  ·  99999 HP  ·  UNBEATABLE', '#fff7e0');
      jzSfx('explosion', 0.8); J.shake = Math.max(J.shake, 1.8);
      jzFlash(420, 'radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fff0c0 45%,#ffb040 100%)');
    }
    if (t >= 4.6 && J.cf < 4) { J.cf = 4; jzCap('RUN.', '#ff9a7a'); jzSfx('voice', 0.9); }
    if (t >= 5.4) {
      J.sub = 'fight'; J.t = 0; J.cutT = 0; J.cf = 0;
      jzCine(false); jzHud(true);
      try { if (window.__cutscene) window.__cutscene.active = false; } catch (e) { }
      jzCap('');
      if (typeof camera !== 'undefined') { camera.rotation.set(player.pitch, player.yaw, 0); }
    }
  }

  function lockPlayer() {
    try {
      if (typeof keys !== 'undefined' && keys) { for (const k in keys) keys[k] = false; }
      if (typeof TOUCH !== 'undefined' && TOUCH) { TOUCH.joyX = 0; TOUCH.joyY = 0; TOUCH.run = false; }
      player.vx = 0; player.vz = 0;
      if (!player.onGround && player.vy > 0) player.vy = 0;
      if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.blocking = false; }
      if (typeof FIGHT !== 'undefined' && FIGHT) { if (FIGHT.atk) FIGHT.atk.on = false; }
    } catch (e) { }
  }

  /* ================================================================================================
     FIGHT LOGIC
     ================================================================================================ */
  function mouthWorld() {
    // mouth position in world from the boss transform (nose ~0.46 glb units ahead, mouth y ~0.86)
    const yaw = J.bossYaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    J.mx = J.bx + fx * (0.46 * BIG);
    J.mz = J.bz + fz * (0.46 * BIG);
    J.my = 0.86 * BIG;
  }
  function updateBossPose(dt) {
    // face the player (slow turn), slight sway / breathing
    const dx = player.x - J.bx, dz = player.z - J.bz;
    const want = Math.atan2(-dx, -dz);
    let dy = want - J.bossYaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    J.bossYaw += dy * Math.min(1, dt * 2.2);
    if (J.bossG) {
      J.bossG.position.set(J.bx - X, Math.abs(Math.sin(J.t * 2.6)) * 0.12, J.bz - Z);
      J.bossG.rotation.y = J.bossYaw;
      J.bossG.rotation.z = Math.sin(J.t * 1.7) * 0.02;
      // heavy breathing: chest bob + slight forward lean
      J.bossG.rotation.x = Math.sin(J.t * 1.5) * 0.012 - (J.atk.laserOn && J.atk.laserPh === 'tele' ? 0.045 : 0);
      if (J.bossShadow) J.bossShadow.position.set(J.bx - X, 0.05, J.bz - Z);
    }
    const BP = J.bossParts;
    if (BP) {
      const chg = (J.atk.laserOn && J.atk.laserPh === 'tele') ? 1 : 0, fire = (J.atk.laserOn && J.atk.laserPh === 'fire') ? 1 : 0;
      const bob = Math.sin(J.t * 1.7) * 0.05 + Math.sin(J.t * 4.3) * 0.015 + chg * 0.22 - fire * 0.05;
      if (BP.head) BP.head.rotation.x = BP.h0 + bob;
      if (BP.tail) BP.tail.rotation.y = BP.t0 + Math.sin(J.t * (4.5 + (J.sub === 'fight' ? 2.5 : 0))) * 0.35;
      // front paws dig / stomp when a nuke volley launches or the beam fires
      const stomp = J.atk.nukeCd > 0 && J.atk.nukeCd < 0.35 ? 1 : fire;
      const lift = Math.max(0, Math.sin(J.t * 9)) * 0.10 * stomp;
      if (BP.fl) BP.fl.rotation.x = -lift;
      if (BP.fr) BP.fr.rotation.x = -lift * 0.6;
    }
    // pulsing eye glow
    if (J.eyeOrbs) { const p = 0.85 + 0.25 * Math.sin(J.t * 6.0); for (let i = 0; i < J.eyeOrbs.length; i++) J.eyeOrbs[i].scale.set(0.34 * p, 0.34 * p, 1); }
    mouthWorld();
    if (J.mouthL) { J.mouthL.position.set(J.mx - X, J.my, J.mz - Z); }
  }

  function spawnNuke() {
    // pick a free projectile, alternate bones and doghouses
    let slot = null, alt = null;
    for (let i = 0; i < J.proj.length; i++) { const p = J.proj[i]; if (p.on) continue; if (!alt) alt = p; if ((J.t * 7 | 0) % 2 === 0 ? p.kind === 'bone' : p.kind === 'house') { slot = p; break; } }
    slot = slot || alt; if (!slot) return;
    // target: player position + a bit of lead + small spread, clamped to arena
    const lead = 0.42;
    const tx = clamp(player.x + (player.vx || 0) * lead + rnd(-1.5, 1.5), X - 19, X + 19);
    const tz = clamp(player.z + (player.vz || 0) * lead + rnd(-1.5, 1.5), Z - 19, Z + 19);
    slot.warn = null;
    if (J.warnRings) { for (let i = 0; i < J.warnRings.length; i++) { const w = J.warnRings[i]; if (!w.on) { slot.warn = w; w.on = true; w.k = 0.06; w.x = tx; w.z = tz; w.r0 = 1; w.r1 = (slot.kind === 'house' ? 7.4 : 6.8); w.m.position.set(tx - X, 0.07, tz - Z); w.m.scale.set(1, 1, 1); w.m.visible = true; break; } } }
    slot.on = true; slot.t = 0; slot.dur = rnd(0.95, 1.15);
    slot.sx = J.mx; slot.sy = J.my; slot.sz = J.mz; slot.ex = tx; slot.ez = tz; slot.h = rnd(5, 8);
    slot.sp = rnd(2.5, 5.5);
    slot.m.visible = true; slot.m.scale.setScalar(slot.kind === 'house' ? 1.3 : 1.25);
    slot.m.position.set(slot.sx - X, slot.sy, slot.sz - Z);
  }
  function updateWarnRings(dt) {
    const W = J.warnRings; if (!W) return;
    for (let i = 0; i < W.length; i++) {
      const w = W[i]; if (w.on) {
        w.k += dt * 4.5;
        if (w.k > 1) { w.on = false; w.m.visible = false; continue; }
        const r = w.r0 + (w.r1 - w.r0) * w.k;
        w.m.position.set(w.x - X, 0.07, w.z - Z); w.m.scale.set(r, r, 1);
        w.mat.opacity = 0.35 + 0.55 * Math.abs(Math.sin(J.t * 18));
      }
      for (let j = 0; j < J.proj.length; j++) {
        const p = J.proj[j]; if (!p.on || p.warn !== w) continue;
        w.on = true; w.x = p.ex; w.z = p.ez; w.r1 = (p.kind === 'house' ? 7.4 : 6.8); w.k = Math.min(0.92, Math.max(0.06, p.t / p.dur));
        w.r0 = w.r1 * 0.25; w.m.visible = true;
      }
    }
  }
  function updateProjectiles(dt) {
    for (let i = 0; i < J.proj.length; i++) {
      const p = J.proj[i]; if (!p.on) continue;
      p.t += dt;
      const k = Math.min(1, p.t / p.dur);
      const x = p.sx + (p.ex - p.sx) * k, z = p.sz + (p.ez - p.sz) * k;
      const y = (1 - k) * p.sy + Math.sin(k * Math.PI) * p.h;
      p.m.position.set(x - X, Math.max(0.2, y), z - Z);
      p.m.rotation.x += p.sp * dt; p.m.rotation.y += p.sp * 0.7 * dt; p.m.rotation.z += p.sp * 0.4 * dt;
      // fire trail behind the flying bone/doghouse
      if (Math.random() < dt * 22) jGlow(x + rnd(-0.6, 0.6), Math.max(0.4, y), z + rnd(-0.6, 0.6), p.kind === 'house' ? 0xff8a3a : 0xffe2a0, 0.9, 3.2, 0.28, 0.75);
      if (k >= 1) {
        p.on = false; p.m.visible = false; p.warn = null;
        nukeBlast(p.ex, p.ez, p.kind === 'house' ? 1.15 : 1.0);
      }
    }
  }
  function nukeBlast(wx, wz, sz) {
    const gy = 0.2;
    // huge nuke visuals
    jGlow(wx, 2.2 * sz, wz, 0xffffff, 1.2 * sz, 26 * sz, 0.45, 1);
    jGlow(wx, 3.2 * sz, wz, 0xffe2a0, 2.4 * sz, 34 * sz, 0.65, 0.9);
    jGlow(wx, 4.5 * sz, wz, 0xff8a3a, 2.0 * sz, 26 * sz, 0.8, 0.8);
    jGlow(wx, 6.5 * sz, wz, 0x8a8a8a, 3.0 * sz, 22 * sz, 1.4, 0.45);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.283;
      jGlow(wx + Math.cos(a) * 2.2 * sz, 1.4, wz + Math.sin(a) * 2.2 * sz, i % 2 ? 0xffd27a : 0xff7a3a, 1.0 * sz, 12 * sz, 0.5, 0.85);
    }
    // expanding shock rings
    for (let r = 0; r < 3; r++) spawnRing(wx, wz, 1.2, 15 * sz, 0.55 + r * 0.12, r === 0 ? 0xffffff : (r === 1 ? 0xffd27a : 0xff8a3a), 0.9);
    // debris chunks fly up and out
    if (J.debris) {
      let n = 10 + (sz > 1 ? 4 : 0);
      for (let i = 0; i < J.debris.length && n > 0; i++) {
        const d = J.debris[i]; if (d.on) continue; n--;
        d.on = true; d.t = 0; d.dur = rnd(1.2, 2.1);
        const a = rnd(0, 6.283), sp = rnd(3, 10) * sz, up = rnd(6, 13);
        d.x = wx + Math.cos(a) * rnd(0.5, 2.2); d.y = 0.6; d.z = wz + Math.sin(a) * rnd(0.5, 2.2);
        d.vx = Math.cos(a) * sp; d.vy = up; d.vz = Math.sin(a) * sp; d.sp = rnd(4, 12); d.rx = rnd(0, 6.28); d.ry = rnd(0, 6.28);
        d.m.visible = true; d.m.scale.setScalar(rnd(0.7, 1.5) * sz); d.m.position.set(d.x - X, d.y, d.z - Z);
      }
    }
    J.shake = Math.max(J.shake, 2.2 * sz); J.flashT = Math.max(J.flashT, 1.2);
    jzFlash(260 * sz, 'radial-gradient(ellipse at 50% 50%,rgba(255,250,235,0.85) 0%,rgba(255,200,110,0.4) 40%,rgba(0,0,0,0) 78%)');
    jzSfx('explosion', 0.75);
    // player damage (falloff) + knockback
    if (J.sub === 'fight' && FIGHT && !FIGHT.dead && !FIGHT.downed) {
      const d = Math.hypot(player.x - wx, player.z - wz);
      if (d <= NUKE_R2) {
        const dmg = d <= NUKE_R1 ? NUKE_D1 : NUKE_D2;
        const ax = (player.x - wx) / (d || 1), az = (player.z - wz) / (d || 1);
        player.vx += ax * (d <= NUKE_R1 ? 6.5 : 3.2); player.vz += az * (d <= NUKE_R1 ? 6.5 : 3.2);
        damagePlayer(dmg, wx, wz, d <= NUKE_R1);
      }
    }
  }
  function updateDebris(dt) {
    const D = J.debris; if (!D) return;
    for (let i = 0; i < D.length; i++) {
      const d = D[i]; if (!d.on) continue;
      d.t += dt; const k = d.t / d.dur;
      if (k >= 1) { d.on = false; d.m.visible = false; continue; }
      d.vy -= 24 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0.15) { d.y = 0.15; d.vy = Math.abs(d.vy) * 0.35; d.vx *= 0.6; d.vz *= 0.6; }
      d.rx += d.sp * dt; d.ry += d.sp * 0.7 * dt;
      d.m.position.set(d.x - X, d.y, d.z - Z);
      d.m.rotation.set(d.rx, d.ry, d.rx * 0.5);
      if (k > 0.8) d.m.scale.setScalar(Math.max(0.05, d.m.scale.x * (1 - dt * 6)));
    }
  }
  function stageAmbient(dt) {
    // grass tufts sway in the wind
    const T = J.tufts;
    if (T) for (let i = 0; i < T.length; i++) { const t = T[i]; t.g.rotation.z = Math.sin(totalT * 1.7 + t.ph) * t.a; t.g.rotation.x = Math.sin(totalT * 1.1 + t.ph * 1.7) * t.a * 0.4; }
    // clouds drift slowly across the sky and wrap around
    const C = J.clouds;
    if (C) for (let i = 0; i < C.length; i++) { const c = C[i]; c.position.x += (c.userData.v || 0.5) * dt; if (c.position.x > 90) c.position.x = -90; }
    // fireflies wander and pulse
    const F = J.flies;
    if (F) for (let i = 0; i < F.length; i++) {
      const f = F[i]; f.ph += dt * f.spd;
      const fx = f.x + Math.sin(f.ph * 0.9) * 2.2 + Math.sin(f.ph * 0.37 + i) * 1.4;
      const fy = f.y + Math.sin(f.ph * 1.3 + i) * 0.6;
      const fz = f.z + Math.cos(f.ph * 0.8) * 2.0;
      f.sp.position.set(fx, Math.max(0.25, fy), fz);
      f.m.opacity = (0.35 + 0.55 * (0.5 + 0.5 * Math.sin(f.ph * 3.1 + i))) * (0.6 + 0.4 * f.base);
    }
  }
  function spawnRing(wx, wz, r0, r1, dur, col, op) {
    for (let i = 0; i < J.rings.length; i++) {
      const R = J.rings[i]; if (R.on) continue;
      R.on = true; R.t = 0; R.dur = dur; R.x = wx; R.z = wz; R.r0 = r0; R.r1 = r1;
      R.mat.color.setHex(col); R.mat.opacity = op; R.m.visible = true;
      R.m.position.set(wx - X, 0.06, wz - Z);
      return;
    }
  }
  function updateRings(dt) {
    for (let i = 0; i < J.rings.length; i++) {
      const R = J.rings[i]; if (!R.on) continue;
      R.t += dt; const k = Math.min(1, R.t / R.dur);
      const rad = R.r0 + (R.r1 - R.r0) * k;
      R.m.scale.set(rad, rad, 1); R.mat.opacity = 0.9 * (1 - k);
      if (k >= 1) { R.on = false; R.m.visible = false; }
    }
  }
  function damagePlayer(dmg, sx, sz, big) {
    if (!J.active || J.sub !== 'fight' || !FIGHT || FIGHT.dead || FIGHT.downed) return;
    FIGHT.hp = Math.max(0, FIGHT.hp - dmg); FIGHT.hitFlash = 1; FIGHT.hitCount = (FIGHT.hitCount || 0) + 1;
    try { camShake = Math.max(camShake, big ? 1.4 : 0.8); } catch (e) { }
    try { if (typeof vmPlay === 'function') vmPlay('flinch', 0.34, 1); } catch (e) { }
    jzSfx('hurt');
    try { if (typeof spawnHitFx === 'function') spawnHitFx({ x: player.x, y: player.y + 1.3, z: player.z }, { x: player.x - sx, z: player.z - sz }, { heavy: !!big, blocked: false, weapon: 'boss' }); } catch (e) { }
    const sf = document.getElementById('selfbar'); if (sf) { const pc = Math.max(0, Math.min(100, FIGHT.hp / (typeof maxHpVal === 'function' ? maxHpVal() : 300) * 100)); sf.style.width = pc + '%'; }
    if (FIGHT.hp <= 0) startLose('nuke');
  }

  /* ---- white beam ---- */
  function hideBeams() {
    if (!J.beams) return;
    const B = J.beams;
    for (const k of ['core', 'glow', 'outer', 'guide']) { B[k].mesh.visible = false; B[k].mat.opacity = 0; }
  }
  function startLaser() {
    J.atk.laserOn = true; J.atk.laserPh = 'tele'; J.atk.laserT = 0; J.atk.hit = false;
    J.atk.ltx = clamp(player.x, X - 20, X + 20); J.atk.ltz = clamp(player.z, Z - 20, Z + 20);
    mouthWorld();
    const dx = J.atk.ltx - J.mx, dz = J.atk.ltz - J.mz, d = Math.hypot(dx, dz) || 1;
    J.atk.ldx = dx / d; J.atk.ldz = dz / d;
    J.atk.laserCd = rnd(7.4, 9.0);
    jzToast('WHITE BEAM CHARGING — MOVE SIDEWAYS!', true);
    jzSfx('alarm', 0.9); jzSfx('laser', 0.6);
  }
  function updateLaser(dt) {
    const A = J.atk, B = J.beams; if (!B) return;
    if (!A.laserOn) { hideBeams(); return; }
    A.laserT += dt; mouthWorld();
    const ox = J.mx, oy = J.my, oz = J.mz;
    const dir = new THREE.Vector3(A.ldx, -0.10, A.ldz).normalize();
    const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion().setFromUnitVectors(up, dir);
    const place = (o, len, rad) => {
      o.mesh.position.set(ox + dir.x * len * 0.5 - X, oy + dir.y * len * 0.5, oz + dir.z * len * 0.5 - Z);
      o.mesh.quaternion.copy(q); o.mesh.scale.set(rad, len, rad);
    };
    if (A.laserPh === 'tele') {
      const TELE = 1.05, k = Math.min(1, A.laserT / TELE);
      // thin red-white guide line to the locked target + growing mouth orb
      B.guide.mesh.visible = true; B.guide.mat.opacity = 0.55 + 0.35 * Math.abs(Math.sin(A.laserT * 16));
      place(B.guide, 60, 0.05 + 0.08 * k);
      for (const kk of ['core', 'glow', 'outer']) { B[kk].mesh.visible = false; B[kk].mat.opacity = 0; }
      if (J.mouthOrb) { J.mouthOrb.position.set(ox - X, oy, oz - Z); J.mouthOrb.material.opacity = 0.5 + 0.5 * k; J.mouthOrb.scale.setScalar(2 + 7 * k); }
      if (J.mouthL) { J.mouthL.color.setHex(0xffffff); J.mouthL.intensity = 2 + 14 * k; }
      spawnRing(A.ltx, A.ltz, 0.6, 2.4, TELE, 0xff5a3a, 0.7);
      if (A.laserT >= TELE) {
        // lock the final direction at the moment of firing (beam is avoidable: it does not track)
        const dx = A.ltx - ox, dz = A.ltz - oz, d = Math.hypot(dx, dz) || 1;
        A.ldx = dx / d; A.ldz = dz / d;
        A.laserPh = 'fire'; A.laserT = 0; A.hit = false;
        J.shake = Math.max(J.shake, 1.6); JzBeamSound();
        jGlow(ox, oy, oz, 0xffffff, 2, 16, 0.4, 1);
      }
    } else if (A.laserPh === 'fire') {
      const FIRE = 1.45, k = Math.min(1, A.laserT / FIRE);
      const on = k < 0.86 ? 1 : Math.max(0, (1 - k) / 0.14);
      const flick = 0.86 + 0.14 * Math.abs(Math.sin(A.laserT * 47));
      B.core.mesh.visible = true; B.glow.mesh.visible = true; B.outer.mesh.visible = true; B.guide.mesh.visible = false;
      B.core.mat.opacity = 0.95 * on * flick; B.glow.mat.opacity = 0.5 * on * flick; B.outer.mat.opacity = 0.2 * on * flick;
      place(B.core, 70, 1.15 * (0.75 + 0.25 * on) * flick);
      place(B.glow, 70, 2.7 * (0.75 + 0.25 * on) * flick);
      place(B.outer, 72, 4.3 * (0.75 + 0.25 * on));
      if (J.mouthOrb) { J.mouthOrb.position.set(ox - X, oy, oz - Z); J.mouthOrb.material.opacity = 0.9 * on; J.mouthOrb.scale.setScalar(7 + 5 * Math.abs(Math.sin(A.laserT * 33))); }
      if (J.mouthL) { J.mouthL.color.setHex(0xffffff); J.mouthL.intensity = 12 * on; }
      J.shake = Math.max(J.shake, 1.0 + 0.5 * Math.sin(A.laserT * 31));
      J.flashT = Math.max(J.flashT, 0.5 * on);
      if (Math.random() < dt * 30) { const px = ox + A.ldx * rnd(4, 50), pz = oz + A.ldz * rnd(4, 50); jGlow(px, rnd(1, 8), pz, 0xffffff, 0.6, 2.4, 0.3, 0.8); }
      // death test: player inside the huge beam (perpendicular distance to the locked line)
      if (!A.hit && on > 0.4 && J.sub === 'fight') {
        const rx = player.x - ox, rz = player.z - oz;
        const proj = rx * A.ldx + rz * A.ldz;
        const perp = Math.abs(rx * A.ldz - rz * A.ldx);
        if (proj > 0 && proj < 68 && perp < 2.35) {
          A.hit = true;
          startLose('laser');
        }
      }
      if (A.laserT >= FIRE) {
        A.laserOn = false; A.laserPh = ''; hideBeams();
        if (J.mouthOrb) J.mouthOrb.material.opacity = 0;
        if (J.mouthL) J.mouthL.intensity = 0;
      }
    }
  }
  function JzBeamSound() { jzSfx('explosion', 0.7); jzSfx('laser', 1.1); jzFlash(520, 'radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fffbe8 55%,#ffe2a0 100%)'); }
  // pad name helper to avoid accidental global lookups
  const Jz = { beamSound: JzBeamSound };
  function fireBeamSfx() { Jz.beamSound(); }

  function fightTick(dt) {
    J.t += dt;
    updateBossPose(dt);
    if (J.sub !== 'fight') return;
    // attack scheduler: heavy nuke spam + periodic huge white beam
    const A = J.atk;
    A.nukeCd -= dt;
    if (A.nukeCd <= 0) {
      A.nukeCd = J.t < 9 ? rnd(1.4, 1.65) : rnd(1.1, 1.3);
      const n = J.t < 8 ? 2 : 3;
      for (let i = 0; i < n; i++) spawnNuke();
      jzSfx('swing_heavy', 0.5);
    }
    A.laserCd -= dt;
    if (A.laserCd <= 0 && !A.laserOn) startLaser();
    updateLaser(dt);
    updateProjectiles(dt);
  }

  /* ================================================================================================
     LOSE / DEATH CUTSCENES (no respawn: back to the room + scared flag)
     ================================================================================================ */
  function startLose(src) {
    if (J.sub === 'laserdeath' || J.sub === 'lose') return;
    J.deathSrc = src || 'nuke';
    J.sub = src === 'laser' ? 'laserdeath' : 'lose';
    J.deathT = 0; J.cf = 0; J.deathAsh = 0; J.deathCamA = 0;
    J.scared = true; jzScaredBadge(true);
    try { window.__cutscene = window.__cutscene || { active: false }; window.__cutscene.active = true; } catch (e) { }
    try { if (FIGHT) { FIGHT.atk.on = false; FIGHT.buffer = null; } } catch (e) { }
    A_clearAttacks();
    jzHud(false); jzCine(true);
    if (src === 'laser') {
      jzCap('DISINTEGRATED BY THE HOLY BEAM', '#ffffff');
      jzFlash(1200, 'radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fffbe8 60%,#ffe8b0 100%)');
      jzSfx('explosion', 1.1); jzSfx('hurt', 1.0);
      // spawn the black ash cloud where the player stood
      spawnAsh();
      try { if (typeof selfBody !== 'undefined' && selfBody) selfBody.visible = false; } catch (e) { }
    } else {
      jzCap('JAZZY WINS', '#ffd76a');
      J.shake = Math.max(J.shake, 2.0);
      jzFlash(500, 'radial-gradient(ellipse at 50% 50%,#ffffff 0%,#fff0c0 45%,#ffb040 100%)');
      jzSfx('ko', 0.9);
    }
  }
  function A_clearAttacks() {
    J.atk.laserOn = false; J.atk.laserPh = ''; hideBeams();
    if (J.mouthOrb) J.mouthOrb.material.opacity = 0;
    if (J.mouthL) J.mouthL.intensity = 0;
    for (let i = 0; i < J.proj.length; i++) { J.proj[i].on = false; J.proj[i].m.visible = false; }
  }
  function spawnAsh() {
    const n = 54, cx = player.x, cy = player.y + 1.1, cz = player.z;
    for (let i = 0; i < J.ash.length && i < n; i++) {
      const a = J.ash[i]; if (!a) continue;
      a.on = true; a.t = 0; a.dur = rnd(1.3, 2.6);
      a.x = cx + rnd(-0.55, 0.55); a.y = cy + rnd(-0.9, 0.9); a.z = cz + rnd(-0.55, 0.55);
      a.vx = rnd(-0.9, 0.9); a.vy = rnd(0.5, 2.1); a.vz = rnd(-0.9, 0.9);
      a.s0 = rnd(0.12, 0.34); a.s1 = rnd(0.8, 1.9); a.op = rnd(0.65, 0.95);
      a.mat.opacity = 0; a.sp.visible = true; a.sp.scale.set(a.s0, a.s0, 1);
      a.sp.position.set(a.x - X, a.y, a.z - Z);
    }
  }
  function updateAsh(dt) {
    for (let i = 0; i < J.ash.length; i++) {
      const a = J.ash[i]; if (!a.on) continue;
      a.t += dt; const k = a.t / a.dur;
      if (k >= 1) { a.on = false; a.sp.visible = false; continue; }
      a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; a.vy += 0.35 * dt;
      const s = a.s0 + (a.s1 - a.s0) * k;
      a.sp.position.set(a.x - X, a.y, a.z - Z); a.sp.scale.set(s, s, 1);
      a.mat.opacity = a.op * Math.min(1, k * 4) * (1 - k * k) * (0.8 + 0.2 * Math.sin(a.t * 20 + i));
    }
  }

  function deathTick(dt) {
    J.deathT += dt;
    lockPlayer();
    updateProjectiles(dt);
    updateLaser(dt);
    const t = J.deathT;
    if (J.deathSrc === 'laser') {
      // white light floods the field; the player turns to black ash and blows away
      const ob = smooth((t - 0.1) / 0.5) * (1 - smooth((t - 4.3) / 0.7));
      J.deathCamA += dt * 0.5;
      orbitCam(player.x, 2.0, player.z, 6.2, J.deathCamA, 2.2, 1.4, ob);
      if (J.mouthL) { J.mouthL.intensity = Math.max(0, 12 * (1 - t / 2.2)); }
      if (t >= 2.3 && J.cf < 2) {
        J.cf = 2; jzCap('JAZZY: "GOOD BOY LMAO"', '#ffd76a'); jzSfx('voice', 0.9);
      }
      if (t >= 4.1 && J.cf < 3) { J.cf = 3; jzFlash(600, '#ffffff'); }
      if (t >= 4.5 && J.cf < 4) { J.cf = 4; finishLose(); }
    } else {
      const ob = smooth((t - 0.1) / 0.5) * (1 - smooth((t - 2.4) / 0.5));
      orbitCam(X, 4.5, Z - 2, 16, 0.7 + t * 0.3, 4.2, 5.0, ob);
      if (t >= 0.9 && J.cf < 2) { J.cf = 2; jzCap('JAZZY: "GOOD BOY LMAO"', '#ffd76a'); jzSfx('voice', 0.9); }
      if (t >= 2.6 && J.cf < 3) { J.cf = 3; jzFlash(500, '#ffffff'); }
      if (t >= 3.0 && J.cf < 4) { J.cf = 4; finishLose(); }
    }
  }

  function finishLose() {
    const sv = J.saved; J.saved = null;
    J.active = false; J.state = 'idle'; J.sub = 'idle'; J.deathSrc = '';
    remCols(); stageEnv(false);
    if (J.stageG) J.stageG.visible = false;
    for (let i = 0; i < J.proj.length; i++) { J.proj[i].on = false; J.proj[i].m.visible = false; }
    for (let i = 0; i < J.rings.length; i++) { J.rings[i].on = false; J.rings[i].m.visible = false; }
    for (let i = 0; i < J.proj.length; i++) J.proj[i].warn = null;
    if (J.warnRings) for (let i = 0; i < J.warnRings.length; i++) { J.warnRings[i].on = false; J.warnRings[i].m.visible = false; }
    if (J.debris) for (let i = 0; i < J.debris.length; i++) { J.debris[i].on = false; J.debris[i].m.visible = false; }
    for (let i = 0; i < FXS.length; i++) { const f = FXS[i]; f.on = false; f.sp.visible = false; f.mat.opacity = 0; }
    for (let i = 0; i < J.ash.length; i++) { J.ash[i].on = false; J.ash[i].sp.visible = false; }
    hideBeams();
    if (J.mouthOrb) J.mouthOrb.material.opacity = 0;
    if (J.mouthL) J.mouthL.intensity = 0;
    try { if (typeof selfBody !== 'undefined' && selfBody) selfBody.visible = true; } catch (e) { }
    try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { }
    try { if (FIGHT) { FIGHT.hp = typeof maxHpVal === 'function' ? maxHpVal() : 300; FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.hitFlash = 0; FIGHT.atk.on = false; FIGHT.buffer = null; } } catch (e) { }
    try { if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.invuln = 0; MOVE.blocking = false; } } catch (e) { }
    if (sv) { player.x = sv.x; player.y = sv.y || 0; player.z = sv.z; player.yaw = sv.yaw; player.pitch = sv.pitch; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; }
    else { player.x = 0; player.z = 0; player.y = 0; player.vx = 0; player.vz = 0; }
    try { camera.rotation.set(player.pitch, player.yaw, 0); } catch (e) { }
    try { if (window.__cutscene) window.__cutscene.active = false; } catch (e) { }
    jzCine(false); jzHud(false); jzScaredBadge(true);
    jzToast('YOU ARE SCARED OF JAZZY NOW', true);
  }

  /* ================================================================================================
     FRAME HOOK
     ================================================================================================ */
  frameHooks.push(function jzFrame(dt) {
    if (!(dt > 0)) dt = 0.016; if (dt > 0.05) dt = 0.05;
    if (J.active) {
      if (J.sub === 'intro') introTick(dt);
      else if (J.sub === 'fight') fightTick(dt);
      else if (J.sub === 'lose' || J.sub === 'laserdeath') deathTick(dt);
      // shared timers / fx
      if (J.flashT > 0) J.flashT = Math.max(0, J.flashT - dt * 3.5);
      if (J.shake > 0.004) {
        const a = J.shake;
        camera.position.x += (Math.random() - 0.5) * 0.1 * a;
        camera.position.y += (Math.random() - 0.5) * 0.08 * a;
        camera.rotateZ((Math.random() - 0.5) * 0.045 * a);
        J.shake *= Math.exp(-dt * 3.2);
      } else J.shake = 0;
      jfxTick(dt); updateRings(dt); updateAsh(dt); updateDebris(dt); updateWarnRings(dt); stageAmbient(dt);
      if (J.mouthOrb && J.mouthL) { J.mouthOrb.position.set(J.mx - X, J.my, J.mz - Z); }
      // HUD refresh
      if (J.sub === 'fight' && JD.fill) {
        JD.num.textContent = HP_MAX + ' / ' + HP_MAX;
        JD.phase.textContent = 'PHASE ' + J.phase + ' / ' + PHASES_SHOWN;
        JD.fill.style.width = '100%';
        JD.info.textContent = 'UNBEATABLE · 99999 HP';
      }
    } else {
      // keep fx timers going even after a hard return
      for (let i = 0; i < FXS.length; i++) { const f = FXS[i]; if (!f.on) continue; f.t += dt; if (f.t >= f.dur) { f.on = false; f.sp.visible = false; f.mat.opacity = 0; } }
    }
  });

  /* ================================================================================================
     WRAPPERS
     ================================================================================================ */
  if (typeof inWorld === 'function') {
    const _origInWorld = inWorld;
    inWorld = function (x, z, m) {
      if (J.active) {
        const lx = x - X, lz = z - Z;
        if (lx > -ARENA + m && lx < ARENA - m && lz > -ARENA + m && lz < ARENA - m) return true;
      }
      return _origInWorld(x, z, m);
    };
  }
  const _jzOrigDoHit = (typeof doHit === 'function') ? doHit : null;
  if (_jzOrigDoHit) {
    doHit = function (def) {
      const r = _jzOrigDoHit(def);
      if (J.active && J.sub === 'fight' && def) {
        // Jazzy is unbeatable: sparks only, no damage, no phase change
        const now = typeof totalT === 'number' ? totalT : 0;
        jGlow(J.mx, J.my, J.mz, 0xffe2a0, 0.6, 3.0, 0.32, 1);
        jGlow(J.mx + rnd(-2, 2), J.my + rnd(-2, 2), J.mz + rnd(-2, 2), 0xffffff, 0.4, 2.0, 0.25, 0.9);
        if (now - J.atk.immuneT > 2.2) { J.atk.immuneT = now; jzToast('JAZZY CANNOT BE HURT — 10 PHASES REMAIN', true); }
        try { if (typeof FIGHT !== 'undefined' && FIGHT) FIGHT.hitMark = 0.2; } catch (e) { }
      }
      return r;
    };
  }

  /* ================================================================================================
     PUBLIC API / DEBUG
     ================================================================================================ */
  function state() {
    return {
      active: J.active, sub: J.sub, state: J.state, t: +J.t.toFixed(2), cutT: +J.deathT ? +J.deathT.toFixed(2) : +J.cutT.toFixed(2),
      scared: J.scared, hits: J.hitTimes.length, phase: J.phase, phases: PHASES_SHOWN, hp: J.hp,
      player: { x: +player.x.toFixed(1), z: +player.z.toFixed(1), hp: (typeof FIGHT !== 'undefined' && FIGHT) ? Math.round(FIGHT.hp) : 0 },
      boss: { x: J.bx, z: J.bz, yaw: +J.bossYaw.toFixed(2), mouthY: +J.my.toFixed(2) },
      atk: { laserOn: J.atk.laserOn, laserPh: J.atk.laserPh, laserCd: +J.atk.laserCd.toFixed(2), nukeCd: +J.atk.nukeCd.toFixed(2) },
      projectiles: (() => { let n = 0; for (let i = 0; i < J.proj.length; i++) if (J.proj[i].on) n++; return n; })(),
      ash: (() => { let n = 0; for (let i = 0; i < J.ash.length; i++) if (J.ash[i].on) n++; return n; })()
    };
  }
  W.__jazzyBoss = {
    noteHit: noteHit,
    cutActive: function () { return J.active && J.sub !== 'fight'; },
    start: startBoss,
    state: state,
    scared: function () { return J.scared; },
    // debug helpers
    hit: function (n) { for (let i = 0; i < (n || 1); i++) { const now = typeof totalT === 'number' ? totalT : 0; if (J.hitTimes.length && now - J.hitTimes[0] > 120) J.hitTimes = []; J.hitTimes.push(now); if (J.hitTimes.length >= 5) { J.hitTimes = []; return startBoss(); } } return J.hitTimes.length; },
    nuke: function () { if (J.active && J.sub === 'fight') { spawnNuke(); return true; } return false; },
    laser: function () { if (J.active && J.sub === 'fight') { startLaser(); return true; } return false; },
    kill: function (src) { if (J.active && J.sub === 'fight') { startLose(src || 'laser'); return true; } return false; },
    clear: function () { J.hitTimes = []; J.scared = false; jzScaredBadge(false); return true; }
  };
})();
