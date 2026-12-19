/* ================= PART 42 - THE BLACK VOID (antivirus disc sequence) =================
   White flash -> 10 s darkness -> spotlight + terminal + REALITY.CABLE -> walk up & disintegrate ->
   turn around to colossal Jazzy -> 6 s silence -> dialogue -> turn back -> shaking GRAB CABLE button ->
   black screen kinetic text -> boss "???" starts (part_43). */
(() => {
  'use strict';
  const W = window;
  const VX = 0, VZ = -4200;
  const V = {
    active: false, mode: 'idle', t: 0, phaseT: 0, darkT: 0,
    saved: null, group: null, terminal: null, cable: null, spot: null, jazzy: null, jazzyHead: null,
    playerStart: { x: VX, z: VZ + 5.6 }, poofed: false, sawJazzy: false, silenceT: 0, dlgIdx: -1, dlgT: 0, dlgDone: false,
    turnback: false, grabReady: false, grabbed: false, capEl: null, capWho: null, capTxt: null, hintEl: null, grabBtn: null,
    blackEl: null, kineticEl: null, dlgTimer: [], typeTimer: 0, flashEl: null, done: false
  };
  const DLG = [
    ['JAZZY', 'So you figured it out.', 2.7],
    ['YOU', 'You are not really Jazzy, are you?', 3.0],
    ['JAZZY', "What is 'Jazzy'?", 2.5],
    ['JAZZY', "There is no such a thing as 'Jazzy', nothing is anything.", 3.4],
    ['JAZZY', 'All of us are lines of code, so I might as well enjoy it instead of sticking to playing my role of the dog for eternity.', 5.2],
    ['YOU', "You don't know that, you can't know that.", 3.0],
    ['YOU', 'We might be lines of code, or we might be real beings trapped in here. I have to at least try to end this and get us out of here.', 5.4],
    ['YOU', "I'm going to unplug the cable.", 2.8]
  ];

  function ensureDom() {
    if (V.blackEl) return;
    try {
      const st = document.createElement('style'); st.id = 'void-style';
      st.textContent =
        'body.void-active #ui,body.void-active #prog,body.void-active #cas-wallet,body.void-active #interact-btn,body.void-active #emote-btn,body.void-active #hint,body.void-active #prompt{opacity:0!important;pointer-events:none!important}' +
        '#void-black{position:fixed;inset:0;background:#000;z-index:110;opacity:0;pointer-events:none;transition:opacity .5s ease}' +
        '#void-black.on{opacity:1}' +
        '#void-flash{position:fixed;inset:0;background:#fff;z-index:140;opacity:0;pointer-events:none}' +
        '#void-cap{position:fixed;left:50%;bottom:9.5%;transform:translateX(-50%);width:min(90vw,1000px);text-align:center;z-index:112;pointer-events:none;opacity:0;transition:opacity .25s ease}' +
        '#void-cap.on{opacity:1}' +
        '#void-cap .vc-who{display:block;font:900 clamp(10px,1.1vw,14px)/1 "Segoe UI",Arial,sans-serif;letter-spacing:.36em;color:#e8e8e8;margin-bottom:8px;text-shadow:0 2px 8px #000}' +
        '#void-cap .vc-txt{display:inline-block;font:italic 700 clamp(16px,2.05vw,28px)/1.38 Georgia,"Times New Roman",serif;color:#fff;text-shadow:0 0 22px rgba(0,0,0,.95),0 2px 5px #000;letter-spacing:.02em}' +
        '#void-hint{position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:112;pointer-events:none;padding:8px 20px;border-radius:999px;border:1px solid rgba(255,255,255,.45);background:rgba(0,0,0,.55);color:#fff;font:800 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.34em;display:none;animation:voidHintPulse 1.8s ease-in-out infinite}' +
        '#void-hint.on{display:block}' +
        '@keyframes voidHintPulse{0%,100%{opacity:.6}50%{opacity:1}}' +
        '#grab-cable-btn{position:fixed;left:50%;bottom:18%;transform:translate(-50%,0);z-index:113;display:none;padding:14px 28px;border-radius:6px;border:1.5px solid #fff;background:rgba(8,8,10,.86);color:#fff;font:900 14px/1.1 "Segoe UI",Arial,sans-serif;letter-spacing:.22em;cursor:pointer;' +
        'box-shadow:0 0 30px rgba(255,255,255,.35),0 10px 30px rgba(0,0,0,.7);animation:grabShake .11s linear infinite,grabBlur 1.1s ease-in-out infinite}' +
        '#grab-cable-btn.on{display:block}' +
        '@keyframes grabShake{0%{margin-left:0;transform:translate(-50%,0) rotate(-.8deg)}25%{margin-left:3px;transform:translate(-50%,-2px) rotate(.8deg)}50%{margin-left:-3px;transform:translate(-50%,1px) rotate(-.6deg)}75%{margin-left:2px;transform:translate(-50%,2px) rotate(.9deg)}100%{margin-left:0;transform:translate(-50%,0) rotate(-.8deg)}}' +
        '@keyframes grabBlur{0%,100%{filter:blur(.35px);text-shadow:0 0 12px #fff}50%{filter:blur(1.4px);text-shadow:0 0 26px #fff}}' +
        '#void-kinetic{position:fixed;inset:0;z-index:130;display:none;align-items:center;justify-content:center;pointer-events:none;background:#000;overflow:hidden}' +
        '#void-kinetic.on{display:flex}' +
        '#void-kinetic .vk-line{position:absolute;left:0;right:0;padding:0 5vw;text-align:center;font:900 clamp(26px,5.2vw,74px)/1.08 "Segoe UI",Arial,sans-serif;letter-spacing:.02em;color:#fff;opacity:0;text-transform:uppercase;text-shadow:0 0 34px rgba(255,255,255,.5)}' +
        '#void-kinetic .vk-line.one{animation:vkOne 3.0s cubic-bezier(.16,.9,.3,1) forwards}' +
        '#void-kinetic .vk-line.two{animation:vkTwo 2.9s cubic-bezier(.16,.9,.3,1) 2.75s forwards}' +
        '@keyframes vkOne{0%{opacity:0;transform:scale(1.5) skewX(-14deg);letter-spacing:.5em}14%{opacity:1;transform:scale(1) skewX(-4deg);letter-spacing:.03em}78%{opacity:1;transform:scale(1.02) skewX(-2deg)}100%{opacity:0;transform:scale(1.12) skewX(8deg)}}' +
        '@keyframes vkTwo{0%{opacity:0;transform:scale(2.1) translateY(20px)}18%{opacity:1;transform:scale(1) translateY(0)}80%{opacity:1;transform:scale(1.04)}100%{opacity:0;transform:scale(1.18)}}';
      (document.head || document.documentElement).appendChild(st);
      V.blackEl = document.createElement('div'); V.blackEl.id = 'void-black'; document.body.appendChild(V.blackEl);
      V.flashEl = document.createElement('div'); V.flashEl.id = 'void-flash'; document.body.appendChild(V.flashEl);
      const cap = document.createElement('div'); cap.id = 'void-cap';
      cap.innerHTML = '<span class="vc-who"></span><span class="vc-txt"></span>'; document.body.appendChild(cap);
      V.capEl = cap; V.capWho = cap.querySelector('.vc-who'); V.capTxt = cap.querySelector('.vc-txt');
      const hint = document.createElement('div'); hint.id = 'void-hint'; hint.textContent = 'TURN AROUND'; document.body.appendChild(hint); V.hintEl = hint;
      const btn = document.createElement('button'); btn.id = 'grab-cable-btn'; btn.type = 'button'; btn.textContent = 'GRAB CABLE';
      btn.addEventListener('click', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } grabCable(); });
      btn.addEventListener('pointerdown', (e) => { try { e.stopPropagation(); } catch (er) { } });
      document.body.appendChild(btn); V.grabBtn = btn;
      const kin = document.createElement('div'); kin.id = 'void-kinetic';
      kin.innerHTML = '<div class="vk-line one">Of course, trying to persuade you is a waste of breath</div><div class="vk-line two">Let us begin then</div>';
      document.body.appendChild(kin); V.kineticEl = kin;
    } catch (e) { }
  }

  /* ---------- audio helpers ---------- */
  function voiceBlip(speaker, dur) {
    try {
      const ctx = (typeof audioCtx === 'function') ? audioCtx() : null;
      if (!ctx || !(typeof AUDIO !== 'undefined' && AUDIO && AUDIO.ready)) return;
      const t = ctx.currentTime + 0.02, out = AUDIO.master || ctx.destination, n = Math.max(2, Math.round((dur || 2) / 0.14));
      for (let i = 0; i < n; i++) {
        const st = t + i * 0.13 + Math.random() * 0.02, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        const female = speaker === 'YOU';
        o.type = 'sawtooth'; const f0 = (female ? 150 : 92) + Math.random() * 26; o.frequency.setValueAtTime(f0, st); o.frequency.linearRampToValueAtTime(f0 * 0.86, st + 0.1);
        f.type = 'bandpass'; f.frequency.value = (female ? 720 : 480) + Math.random() * 220; f.Q.value = 2.4;
        g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.045, st + 0.018); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.11);
        o.connect(f); f.connect(g); g.connect(out); o.start(st); o.stop(st + 0.14);
      }
    } catch (e) { }
  }
  function boomSfx(kind) {
    try {
      const ctx = (typeof audioCtx === 'function') ? audioCtx() : null;
      if (!ctx || !(typeof AUDIO !== 'undefined' && AUDIO && AUDIO.ready)) return;
      const t = ctx.currentTime + 0.02, out = AUDIO.master || ctx.destination;
      const tone = (type, f0, f1, dur, peak) => { try { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(15, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05); } catch (e) { } };
      if (kind === 'poof') { tone('sine', 180, 40, 0.5, 0.5); tone('triangle', 1100, 220, 0.36, 0.2); }
      else if (kind === 'dark') { tone('sine', 62, 30, 1.8, 0.35); }
      else if (kind === 'reveal') { tone('sine', 110, 48, 1.1, 0.4); tone('triangle', 880, 1320, 0.6, 0.12); }
      else if (kind === 'grab') { tone('sawtooth', 220, 55, 0.8, 0.35); tone('sine', 70, 26, 1.2, 0.6); }
    } catch (e) { }
  }

  /* ---------- world geometry ---------- */
  function ensureVoidWorld() {
    if (V.group) return V.group;
    try {
      const G = new THREE.Group(); G.position.set(VX, 0, VZ); G.visible = false; G.name = 'voidEndgame'; scene.add(G); V.group = G;
      // dark floor disc catching the spotlight
      const floorM = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.72, metalness: 0.25 });
      // floor intentionally invisible: pure black void (no visible ground; nothing for the colossal Jazzy to clip against)
      const fl = new THREE.Mesh(new THREE.CircleGeometry(16, 48), floorM); fl.rotation.x = -Math.PI / 2; fl.visible = false; G.add(fl);
      // terminal pedestal + screen
      const TG = new THREE.Group(); TG.position.set(0, 0, 0); G.add(TG); V.terminal = TG;
      const metal = new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.42, metalness: 0.72, envMapIntensity: 1.0 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.22, 20), metal); base.position.y = 0.11; TG.add(base);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.42), metal); col.position.y = 0.68; TG.add(col);
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320; const c = cv.getContext('2d');
      c.fillStyle = '#02040a'; c.fillRect(0, 0, 512, 320); c.strokeStyle = '#bfe9ff'; c.lineWidth = 5; c.strokeRect(10, 10, 492, 300);
      c.fillStyle = '#dff4ff'; c.font = '700 30px Consolas,monospace'; c.fillText('REALITY.ENGINE', 34, 70);
      c.font = '700 24px Consolas,monospace'; c.fillStyle = '#9fd8ff'; c.fillText('> CABLE LINK: ACTIVE', 34, 130);
      c.fillText('> ANTIVIRUS: STANDBY', 34, 176); c.fillStyle = '#fff'; c.fillText('> _', 34, 240);
      const stex = new THREE.CanvasTexture(cv); try { stex.encoding = THREE.sRGBEncoding; } catch (e) { }
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6), new THREE.MeshBasicMaterial({ map: stex, toneMapped: false }));
      screen.position.set(0, 1.42, 0.28); screen.rotation.x = -0.2; TG.add(screen);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.7, 0.08), metal); frame.position.set(0, 1.42, 0.23); frame.rotation.x = -0.2; TG.add(frame);
      const scr2 = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6), new THREE.MeshBasicMaterial({ map: stex, toneMapped: false, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending }));
      scr2.position.set(0, 1.42, 0.33); scr2.rotation.x = -0.2; TG.add(scr2);
      // socket on the terminal
      const sockM = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      const sock = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 8, 20), sockM); sock.position.set(0.36, 0.82, 0.32); TG.add(sock);
      // REALITY.CABLE: glowing white/cyan tube looping from terminal socket to floor
      getCurve: {
        const pts = [new THREE.Vector3(0.36, 0.82, 0.34), new THREE.Vector3(0.66, 0.76, 0.72), new THREE.Vector3(0.88, 0.4, 1.1), new THREE.Vector3(0.55, 0.07, 1.48), new THREE.Vector3(0.1, 0.045, 1.7), new THREE.Vector3(-0.55, 0.06, 1.58), new THREE.Vector3(-0.9, 0.14, 1.15)];
        const curve = new THREE.CatmullRomCurve3(pts);
        const tubeM = new THREE.MeshStandardMaterial({ color: 0xf2fbff, emissive: 0xcfeaff, emissiveIntensity: 2.4, roughness: 0.28, metalness: 0.1 });
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.036, 10, false), tubeM); TG.add(tube);
        const glowM = new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.11, 10, false), glowM); TG.add(glow);
        // plug at terminal end
        const plug = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.18), new THREE.MeshStandardMaterial({ color: 0x1b1d24, roughness: 0.5, metalness: 0.5, emissive: 0x3a5a7a, emissiveIntensity: 0.4 })); plug.position.set(0.3, 0.83, 0.42); plug.rotation.x = 0.2; TG.add(plug);
        V.cable = { tube, glow, plug };
      }
      // spotlight from above/behind
      const spot = new THREE.SpotLight(0xffffff, 0, 46, Math.PI / 7.2, 0.5, 1.2);
      spot.position.set(0.4, 8.5, 3.8); spot.target.position.set(0, 0.8, 1.0); G.add(spot); G.add(spot.target);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(4.6, 9.5, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0xdfefff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      cone.position.set(0.75, 4.2, 2.4); cone.rotation.z = 0.08; cone.rotation.x = -0.35; G.add(cone);
      cone.visible = false; V.spot = spot; V.cone = cone;
      const pl = new THREE.PointLight(0xcfe8ff, 0.6, 12, 2); pl.position.set(0, 1.8, 1.4); G.add(pl); V.fillLight = pl;
      // ambient minimal
      const amb = new THREE.AmbientLight(0x10121a, 0.35); G.add(amb);
      try { const dl = new THREE.DirectionalLight(0xdce8ff, 1.15); dl.position.set(2, 6, 12); dl.target.position.set(0, 4, 25); G.add(dl); G.add(dl.target); } catch (e) { }
    } catch (e) { console.warn('[void] world', e); }
    return V.group;
  }
  function buildColossalJazzy() {
    if (V.jazzy) return V.jazzy;
    const G = V.group; if (!G) return null;
    const root = new THREE.Group(); root.name = 'colossalJazzy';
    const SCALE = 200;
    function cropHeadGeo(geo, cut) {
      try {
        const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, idx = geo.index;
        const P = [], N = [], U = [];
        const tri = idx ? idx.count / 3 : pos.count / 3;
        const getI = (t, k) => idx ? idx.getX(t * 3 + k) : t * 3 + k;
        for (let t = 0; t < tri; t++) {
          const ia = getI(t, 0), ib = getI(t, 1), ic = getI(t, 2);
          const ya = pos.getY(ia), yb = pos.getY(ib), yc = pos.getY(ic);
          if (ya < cut || yb < cut || yc < cut) continue;
          for (const [i, k] of [[ia, 0], [ib, 1], [ic, 2]]) {
            P.push(pos.getX(i), pos.getY(i), pos.getZ(i));
            if (nor) N.push(nor.getX(i), nor.getY(i), nor.getZ(i)); else N.push(0, 1, 0);
            if (uv) U.push(uv.getX(i), uv.getY(i)); else U.push(0, 0);
          }
        }
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
        out.computeBoundingSphere();
        return out;
      } catch (e) { return geo; }
    }
    let headOnly = false;
    try {
      const src = (typeof DOG !== 'undefined' && DOG && DOG.rig && DOG.rig.glb) ? DOG.rig.glb : null;
      const hs = src && src.getObjectByName ? src.getObjectByName('Jazzy_NeckHead') : null;
      if (hs) {
        const hc = hs.clone(true);
        hc.position.set(0, 0, 0); hc.rotation.set(0, 0, 0); hc.scale.set(1, 1, 1);
        hc.traverse((o) => {
          if (!o.isMesh) return;
          o.geometry = cropHeadGeo(o.geometry, 0.085); // keep the head + snout + ears, cut the neck/body away
          try { o.material = o.material.clone(); if (o.material.color) o.material.color.multiplyScalar(1.15); o.material.side = THREE.FrontSide; } catch (e) { }
          o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
        });
        // giant white glowing eyes
        try {
          const em = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
          for (const sz of [-1, 1]) {
            const e = new THREE.Mesh(new THREE.SphereGeometry(0.0205, 16, 12), em);
            e.position.set(0.262, 0.381, sz * 0.052); e.scale.set(1, 1.15, 0.9); hc.add(e);
          }
        } catch (e) { }
        const wrap = new THREE.Group(); wrap.rotation.y = 0.27; wrap.scale.setScalar(SCALE);
        wrap.add(hc); root.add(wrap);
        // center the head bounding box on the root origin
        root.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(root); const ctr = bb.getCenter(new THREE.Vector3());
        wrap.position.sub(ctr);
        root.updateMatrixWorld(true);
        const bb2 = new THREE.Box3().setFromObject(root); const sz = bb2.getSize(new THREE.Vector3());
        V.jazzyD = Math.max(sz.y / 1.14, sz.x / 2.35, sz.z / 2.1);
        V.jazzySize = sz.toArray();
        // key light placed toward the camera side of the giant head
        try { const fl = new THREE.PointLight(0xf6f9ff, 6.0, 0, 0.55); fl.position.set(0.4 * sz.x, 0.25 * sz.y, -V.jazzyD * 0.55); root.add(fl); } catch (e) { }
        headOnly = true;
      }
    } catch (e) { headOnly = false; }
    if (!headOnly) {
      // fallback giant head if GLB couldn't be cloned
      const fur = new THREE.MeshStandardMaterial({ color: 0x4b1f0d, roughness: 0.85 });
      const head = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 18), fur); root.add(head);
      const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.0, 6, 12), fur); snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.1, -1.35); root.add(snout);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshStandardMaterial({ color: 0x0b0908, roughness: 0.25 })); nose.position.set(0, -0.02, -2.42); root.add(nose);
      const em = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), em); e.position.set(sx * 0.55, 0.5, -1.3); root.add(e); }
      root.scale.setScalar(12);
      V.jazzyD = 24; V.jazzySize = [12, 12, 16];
    }
    root.visible = false;
    G.add(root); V.jazzy = root; V.jazzyScale = SCALE;
    return root;
  }

  /* ---------- state helpers ---------- */
  function setCap(who, txt) {
    try {
      if (!V.capEl) return;
      if (!txt) { V.capEl.classList.remove('on'); return; }
      V.capWho.textContent = who || ''; V.capTxt.textContent = txt;
      V.capWho.style.display = who ? 'block' : 'none';
      V.capEl.classList.add('on');
    } catch (e) { }
  }
  function faceDot() {
    try {
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      // direction to Jazzy from player
      const jx = (V.jazzy ? V.jazzy.position.x : 0) - (player.x - VX), jz = (V.jazzy ? V.jazzy.position.z : VZ + 7.95) - (player.z - VZ);
      const L = Math.hypot(jx, jz) || 1;
      return (fx * jx + fz * jz) / L;
    } catch (e) { return 0; }
  }
  function forwardZ() { try { return -Math.cos(player.yaw); } catch (e) { return -1; } }

  /* ---------- entry ---------- */
  function begin() {
    ensureDom(); ensureVoidWorld();
    V.active = true; V.mode = 'dark'; V.t = 0; V.phaseT = 0; V.darkT = 0; V.poofed = false; V.sawJazzy = false; V.silenceT = 0; V.dlgIdx = -1; V.dlgT = 0; V.dlgDone = false; V.turnback = false; V.grabReady = false; V.grabbed = false; V.done = false;
    try {
      V.saved = { bg: scene.background, fog: scene.fog, far: camera.far, worldVis: worldRoot.visible, cut: (W.__cutscene && W.__cutscene.active) };
      worldRoot.visible = false;
      scene.background = new THREE.Color(0x000000); scene.fog = null; camera.far = 800; camera.updateProjectionMatrix();
      try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = false; } catch (e) { }
      for (const k in keys) keys[k] = false;
      player.x = V.playerStart.x; player.y = 0; player.z = V.playerStart.z; player.yaw = 0; player.pitch = -0.02; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; yVis = 0;
      if (W.__cutscene) W.__cutscene.active = true;
      document.body.classList.add('void-active');
    } catch (e) { }
    // hide old Jazzy if exists
    try { if (V.jazzy) V.jazzy.visible = false; } catch (e) { }
    // reset terminal/cable/light
    try {
      if (V.group) V.group.visible = true;
      if (V.terminal) V.terminal.visible = false;
      if (V.spot) V.spot.intensity = 0;
      if (V.cone) V.cone.material.opacity = 0;
      if (V.fillLight) V.fillLight.intensity = 0;
    } catch (e) { }
    if (V.blackEl) { V.blackEl.style.transition = 'none'; V.blackEl.classList.add('on'); }
    if (V.hintEl) V.hintEl.classList.remove('on');
    if (V.grabBtn) V.grabBtn.classList.remove('on');
    if (V.kineticEl) V.kineticEl.classList.remove('on');
    setCap('', '');
    try { if (typeof W.__bedSleep === 'object' && W.__bedSleep && W.__bedSleep.clearMidnight) { /* leave night scene; void replaces world */ } } catch (e) { }
    // white flash in
    try {
      const fl = V.flashEl; if (fl) { fl.style.transition = 'none'; fl.style.opacity = '1'; requestAnimationFrame(() => { try { fl.style.transition = 'opacity 1.4s ease'; fl.style.opacity = '0'; } catch (e) { } }); }
    } catch (e) { }
    boomSfx('dark');
    return true;
  }
  function reveal() {
    if (V.mode !== 'dark') return;
    V.mode = 'walk'; V.phaseT = 0;
    try {
      if (V.terminal) V.terminal.visible = true;
      if (V.spot) { V.spot.intensity = 0; V.spotTarget = 6.5; }
      if (V.blackEl) { V.blackEl.style.transition = 'opacity 1.6s ease'; V.blackEl.classList.remove('on'); }
      boomSfx('reveal');
    } catch (e) { }
  }
  function startPoof() {
    if (V.poofed) return;
    V.poofed = true; V.mode = 'poof'; V.phaseT = 0;
    boomSfx('poof');
    try { if (typeof screenFxPulse === 'function') { screenFxPulse('flash', 1.6); screenFxPulse('glitch', 0.7); } } catch (e) { }
    // white particle burst at the camera
    try {
      const g = V.group; const pm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      for (let i = 0; i < 42; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.025), pm);
        const px = player.x - VX, py = 1.3, pz = player.z - VZ;
        m.position.set(px + (Math.random() - 0.5) * 0.5, py + (Math.random() - 0.5) * 0.6, pz + (Math.random() - 0.5) * 0.5);
        g.add(m); V.parts.push({ m, vx: (Math.random() - 0.5) * 2.4, vy: 0.8 + Math.random() * 2.6, vz: (Math.random() - 0.5) * 2.4, ttl: 0.7 + Math.random() * 0.6, max: 1.2 });
      }
    } catch (e) { }
    // spawn colossal Jazzy behind the player
    try {
      buildColossalJazzy();
      if (V.jazzy) { V.jazzy.visible = true; V.jazzy.position.set(player.x - VX, 1.55, player.z - VZ + (V.jazzyD || 42)); V.jazzy.rotation.y = 0; }
      try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
    } catch (e) { }
  }
  function faceJazzy(dt, rate) {
    try {
      if (!V.jazzy) return;
      const px = player.x - VX, pz = player.z - VZ;
      const tx = (V.jazzy.position.x - px), tz = (V.jazzy.position.z - pz); // root origin = head bbox centre
      const wantYaw = Math.atan2(-tx, -tz);
      const eyeY = V.jazzy.position.y;
      const horiz = Math.hypot(tx, tz) || 1;
      const wantPitch = Math.atan2(eyeY - 1.62, horiz);
      let dy = wantYaw - player.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      const k = 1 - Math.exp(-dt * (rate || 3.0));
      player.yaw += dy * k; player.pitch += (wantPitch - player.pitch) * k;
    } catch (e) { }
  }
  function startDialogue() {
    V.mode = 'dialogue'; V.dlgIdx = -1; V.dlgT = 0; V.phaseT = 0;
  }
  function showLine(i) {
    if (i < 0 || i >= DLG.length) { endDialogue(); return; }
    V.dlgIdx = i; V.dlgT = 0;
    const d = DLG[i];
    setCap(d[0], d[1]);
    voiceBlip(d[0], d[2]);
  }
  function endDialogue() {
    V.dlgDone = true; V.mode = 'turnback'; V.turnback = true; V.phaseT = 0;
    setCap('', '');
    try { if (V.hintEl) V.hintEl.classList.add('on'); } catch (e) { }
  }
  function grabCable() {
    if (V.grabbed || V.mode !== 'turnback' && V.mode !== 'grab') return false;
    if (!V.grabReady) return false;
    V.grabbed = true; V.mode = 'grab'; V.phaseT = 0;
    boomSfx('grab');
    try { if (V.grabBtn) V.grabBtn.classList.remove('on'); if (V.hintEl) V.hintEl.classList.remove('on'); } catch (e) { }
    try { if (V.blackEl) { V.blackEl.style.transition = 'opacity .55s ease'; V.blackEl.classList.add('on'); } } catch (e) { }
    try { if (V.kineticEl) { V.kineticEl.classList.remove('on'); void V.kineticEl.offsetWidth; V.kineticEl.classList.add('on'); } } catch (e) { }
    return true;
  }

  /* ---------- frame tick ---------- */
  function tick(dt) {
    if (!(dt > 0)) dt = 0.016; if (dt > 0.08) dt = 0.08;
    if (!V.active) return;
    V.phaseT += dt;
    // particles
    for (let i = V.parts.length - 1; i >= 0; i--) {
      const p = V.parts[i]; p.ttl -= dt; if (p.ttl <= 0) { try { V.group.remove(p.m); } catch (e) { } V.parts.splice(i, 1); continue; }
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.vy -= 0.8 * dt;
      const k = Math.max(0, p.ttl / p.max); try { p.m.scale.setScalar(k); p.m.material.opacity = 0.9 * k; } catch (e) { }
    }
    // spotlight ramp
    if (V.spotTarget > 0 && V.spot) { V.spot.intensity = Math.min(V.spotTarget, V.spot.intensity + dt * 3.2); if (V.cone) V.cone.material.opacity = Math.min(0.055, V.cone.material.opacity + dt * 0.03); if (V.fillLight) V.fillLight.intensity = Math.min(0.8, V.fillLight.intensity + dt * 0.5); }
    if (V.mode === 'dark') {
      V.darkT += dt;
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      if (V.darkT >= 10) reveal();
      return;
    }
    if (V.mode === 'walk') {
      // proximity trigger to terminal/cable
      const dxp = player.x - VX, dzp = player.z - VZ;
      if (Math.hypot(dxp, dzp - 0.8) < 2.15) { startPoof(); return; }
      // lock within arena
      try { const r = Math.hypot(player.x - VX, player.z - VZ - 2); if (r > 13) { player.x = VX + (player.x - VX) * 13 / r; player.z = VZ + 2 + (player.z - VZ - 2) * 13 / r; } } catch (e) { }
      return;
    }
    if (V.mode === 'poof') {
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      if (V.phaseT >= 1.15) {
        V.mode = 'awe'; V.phaseT = 0;
      }
      return;
    }
    if (V.mode === 'awe') {
      // player can look around; wait until they turn around to face Jazzy
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      if (!V.jazzy) return;
      // subtle head tracking of the player
      try { if (V.jazzyHead) V.jazzyHead.rotation.y = Math.max(-0.35, Math.min(0.35, Math.sin(totalT * 0.7) * 0.05)); } catch (e) { }
      const dot = faceDot();
      if (!V.sawJazzy) { if (dot > 0.32) { V.sawJazzy = true; V.silenceT = 0; } }
      else {
        faceJazzy(dt, 2.4);
        V.silenceT += dt;
        if (V.silenceT >= 6) { startDialogue(); showLine(0); }
      }
      return;
    }
    if (V.mode === 'dialogue') {
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      if (V.dlgIdx >= 0 && V.dlgIdx < DLG.length) {
        V.dlgT += dt;
        // gentle camera lean toward Jazzy during dialogue
        faceJazzy(dt, 3.2);
        if (V.dlgT >= DLG[V.dlgIdx][2]) {
          if (V.dlgIdx >= DLG.length - 1) endDialogue();
          else showLine(V.dlgIdx + 1);
        }
      }
      return;
    }
    if (V.mode === 'turnback') {
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      const dotJ = faceDot();
      // facing back toward the terminal (-Z)
      const facingTerm = forwardZ() < -0.35 && dotJ < 0.25;
      V.grabReady = facingTerm;
      try { if (V.grabBtn) V.grabBtn.classList.toggle('on', facingTerm); if (V.hintEl) V.hintEl.classList.toggle('on', !facingTerm); } catch (e) { }
      try { if (V.terminal) V.terminal.visible = true; if (V.cable) { V.cable.tube.material.emissiveIntensity = 2.2 + Math.sin(totalT * 6) * 0.6; } } catch (e) { }
      if (V.jazzy) { try { V.jazzy.visible = false; } catch (e) { } }
      return;
    }
    if (V.mode === 'grab') {
      if (V.phaseT >= 6.05) {
        V.mode = 'done';
        if (typeof W.__theOneBegin === 'function') { try { W.__theOneBegin(); } catch (e) { console.warn('[void->theOne]', e); } }
      }
      return;
    }
  }

  /* use hook: E near terminal in grab stage triggers grab */
  const prevUse = (typeof doUse === 'function') ? doUse : null;
  const voidUse = function () {
    if (V.active) {
      if (V.mode === 'turnback' && V.grabReady) return grabCable();
      return true;
    }
    return prevUse ? prevUse.apply(this, arguments) : false;
  };
  try { doUse = voidUse; } catch (e) { }
  try { if (W.__room) W.__room.use = voidUse; } catch (e) { }
  // inWorld override while void active
  try {
    const prevInWorld = inWorld;
    inWorld = function (x, z, m) {
      if (V.active) { const dx = x - VX, dz = z - (VZ + 2); return dx * dx + dz * dz <= Math.pow(13 - (m || 0), 2); }
      return prevInWorld(x, z, m);
    };
  } catch (e) { }
  // pointer click on canvas during grab stage? button handles; ignore
  try { frameHooks.push(tick); } catch (e) { }

  function cleanupWorld(restoreWorld) {
    try {
      V.active = false; V.mode = 'idle'; V.done = true;
      setCap('', '');
      if (V.hintEl) V.hintEl.classList.remove('on');
      if (V.grabBtn) V.grabBtn.classList.remove('on');
      if (V.kineticEl) V.kineticEl.classList.remove('on');
      if (V.group) V.group.visible = false;
      if (V.blackEl) { V.blackEl.style.transition = 'none'; V.blackEl.classList.remove('on'); }
      document.body.classList.remove('void-active');
      if (restoreWorld && V.saved) {
        worldRoot.visible = V.saved.worldVis !== false;
        scene.background = V.saved.bg; scene.fog = V.saved.fog; camera.far = V.saved.far; camera.updateProjectionMatrix();
        if (W.__cutscene) W.__cutscene.active = !!V.saved.cut;
        try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
      }
      V.saved = null;
    } catch (e) { }
  }

  V.parts = [];
  W.__voidBegin = begin;
  W.__voidCleanup = cleanupWorld;
  W.__void = {
    state: () => ({ active: V.active, mode: V.mode, phaseT: +V.phaseT.toFixed(2), darkT: +V.darkT.toFixed(1), poofed: V.poofed, sawJazzy: V.sawJazzy, silenceT: +V.silenceT.toFixed(1), dlgIdx: V.dlgIdx, dlgDone: V.dlgDone, grabReady: V.grabReady, grabbed: V.grabbed, player: { x: +(player.x - VX).toFixed(2), z: +(player.z - VZ).toFixed(2), yaw: +player.yaw.toFixed(2) } }),
    begin, reveal, poof: () => { if (V.mode === 'walk') startPoof(); return V.mode; }, dialogue: () => { V.dlgIdx = -1; V.silenceT = 6; if (V.mode === 'awe') { if (!V.sawJazzy) V.sawJazzy = true; if (!V.jazzy) buildColossalJazzy(); } return true; },
    nextLine: () => { if (V.mode === 'dialogue') { if (V.dlgIdx >= DLG.length - 1) endDialogue(); else showLine(V.dlgIdx + 1); return true; } return false; },
    finishDialogue: endDialogue, grab: grabCable, skipDark: () => { V.darkT = 10; reveal(); return true; },
    turnToJazzy: () => { try { player.yaw = Math.PI; } catch (e) { } return true; }, turnToTerminal: () => { try { player.yaw = 0; } catch (e) { } return true; },
    setPos: (lx, lz) => { try { player.x = VX + lx; player.z = VZ + lz; player.vx = 0; player.vz = 0; } catch (e) { } return true; },
    freezeJazzy: () => { V.mode = 'awe'; V.sawJazzy = true; V.silenceT = -1e9; V.poofed = true; V.dlgDone = false; V.grabbed = false; if (V.jazzy) V.jazzy.visible = true; try { setCap('', ''); if (V.hintEl) V.hintEl.classList.remove('on'); if (V.grabBtn) V.grabBtn.classList.remove('on'); if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { } return true; }
  };
})();
