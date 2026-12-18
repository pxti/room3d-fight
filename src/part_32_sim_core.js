/* PART 32 — BREAK THE SIMULATION (assets): prebuilt white room, box-lid ceiling, two giant aliens, pedestal + REALITY.CABLE, still dog, glitch seam, lights, audio nodes */
(() => {
  'use strict';
  const W = window, $s = (id) => document.getElementById(id);
  const S = {
    phase: 'off', t: 0, speed: 1, seamGlitch: 0, saved: null, cache: null,
    whiteOn: 0, lidK: 0, lookK: 0, shrugK: 0, promptOn: false, audioOk: false,
    // void box
    bx1: -3.55, bx2: 3.55, bz1: 2.65, bz2: 8.85, bh: 3.0, spawnX: 0, spawnZ: 7.0,
    pedX: 0, pedZ: 5.15, dogX: 1.55, dogZ: 4.55, seamX: -3.70, seamY: 0.46, seamZ: 4.6
  };
  W.__sim = { S };
  const R = (W.__sim.R = { simG: null, lid: null, aliens: [], ped: null, plug: null, socketGlow: null, seam: null, seamMat: null, simAmb: null, simSun: null, lights: [], meshes: [], meshVis: [], lightBase: [], audio: null });

  /* ---------------- materials / helpers ---------------- */
  function gridTex(size, line, bg, lw) {
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, size, size);
    x.strokeStyle = line; x.lineWidth = lw || 2;
    const step = size / 4;
    for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * step, 0); x.lineTo(i * step, size); x.stroke(); x.beginPath(); x.moveTo(0, i * step); x.lineTo(size, i * step); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  }
  function labelTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
  function sMesh(geo, mat, x, y, z, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = false; m.receiveShadow = false; (parent || R.simG).add(m); return m; }
  function sMat(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.92, metalness: 0.02 }, o || {})); }
  function sBasic(color, o) { return new THREE.MeshBasicMaterial(Object.assign({ color: color, toneMapped: false }, o || {})); }

  /* ---------------- white room + lid + pedestal + dog + aliens ---------------- */
  function buildSim() {
    if (R.simG) return;
    const g = new THREE.Group(); g.visible = false; g.name = '__simRoom'; scene.add(g); R.simG = g;
    const white = sMat(0xf7f7f5, { roughness: 0.98 }); const whiteWall = sMat(0xf2f2f0, { roughness: 0.98 });
    const floorTex = gridTex(512, 'rgba(170,176,184,.42)', '#fbfbfa', 3); floorTex.repeat.set(3, 2.6);
    const wallTex = gridTex(512, 'rgba(180,186,194,.34)', '#f6f6f4', 3); wallTex.repeat.set(3, 2.4);
    const floorM = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.96, metalness: 0 });
    const wallM = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.97, metalness: 0 });
    const W = S.bx2 - S.bx1, D = S.bz2 - S.bz1, cx = (S.bx1 + S.bx2) / 2, cz = (S.bz1 + S.bz2) / 2;
    // floor + walls + thin outer rim
    const fl = sMesh(new THREE.PlaneGeometry(W + 0.1, D + 0.1), floorM, cx, 0.001, cz); fl.rotation.x = -Math.PI / 2;
    const wN = sMesh(new THREE.PlaneGeometry(W + 0.1, S.bh), wallM, cx, S.bh / 2, S.bz1); wN.rotation.y = 0;
    const wS = sMesh(new THREE.PlaneGeometry(W + 0.1, S.bh), wallM, cx, S.bh / 2, S.bz2); wS.rotation.y = Math.PI;
    const wW = sMesh(new THREE.PlaneGeometry(D + 0.1, S.bh), wallM, S.bx1, S.bh / 2, cz); wW.rotation.y = Math.PI / 2;
    const wE = sMesh(new THREE.PlaneGeometry(D + 0.1, S.bh), wallM, S.bx2, S.bh / 2, cz); wE.rotation.y = -Math.PI / 2;
    // outer shell so nothing shows from outside gaps
    const shell = sMesh(new THREE.BoxGeometry(W + 0.5, S.bh + 0.1, D + 0.5), white, cx, S.bh / 2, cz); shell.visible = false;

    // ceiling lid (hinged at north edge)
    const hinge = new THREE.Group(); hinge.position.set(cx, S.bh + 0.02, S.bz1 - 0.04); g.add(hinge); R.lid = hinge;
    const lidM = sMat(0xf4f3ef, { roughness: 0.95 });
    const slab = sMesh(new THREE.BoxGeometry(W + 0.5, 0.16, D + 0.4), lidM, 0, 0.08, D / 2 + 0.05, hinge);
    // inner face grid + soft underside so it reads as a box lid
    const lidTex = gridTex(512, 'rgba(178,184,192,.45)', '#fafaf8', 3); lidTex.repeat.set(3, 2.6);
    const lidFace = sMesh(new THREE.PlaneGeometry(W + 0.2, D + 0.1), new THREE.MeshStandardMaterial({ map: lidTex, roughness: 0.97 }), 0, -0.005, D / 2 + 0.05, hinge);
    lidFace.rotation.x = Math.PI / 2;
    // lid outer edge strips (cardboard-box feel, still white)
    const edgeM = sMat(0xe9e7e1, { roughness: 0.9 });
    sMesh(new THREE.BoxGeometry(W + 0.56, 0.24, 0.12), edgeM, 0, 0.1, D + 0.31, hinge);
    sMesh(new THREE.BoxGeometry(0.12, 0.24, D + 0.42), edgeM, cx - (W / 2 + 0.26) - cx, 0.1, D / 2 + 0.05, hinge);
    sMesh(new THREE.BoxGeometry(0.12, 0.24, D + 0.42), edgeM, (W / 2 + 0.26), 0.1, D / 2 + 0.05, hinge);

    /* ---- pedestal terminal + REALITY.CABLE ---- */
    const ped = new THREE.Group(); ped.position.set(S.pedX, 0, S.pedZ); g.add(ped); R.ped = ped;
    const pedM = sMat(0xfdfdfd, { roughness: 0.55 }); const dark = sMat(0x111318, { roughness: 0.4, metalness: 0.4 });
    sMesh(new THREE.CylinderGeometry(0.34, 0.42, 0.16, 20), pedM, 0, 0.08, 0, ped);
    sMesh(new THREE.CylinderGeometry(0.2, 0.26, 0.78, 16), pedM, 0, 0.55, 0, ped);
    sMesh(new THREE.BoxGeometry(0.62, 0.44, 0.2), dark, 0, 1.12, 0, ped).rotation.x = -0.42;
    const scrTex = labelTex(512, 340, (x, w, h) => {
      x.fillStyle = '#05080c'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#19e0ff'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16);
      x.font = 'bold 30px Consolas, monospace'; x.fillStyle = '#7df3ff'; x.textAlign = 'left';
      x.fillText('ERROR 0x0000SIM', 28, 62);
      x.fillStyle = '#ff5b7a'; x.fillText('REALITY.CABLE: UNPLUGGED', 28, 110);
      x.fillStyle = '#9ff7c8'; x.fillText('> plug cable to reboot', 28, 160);
      x.fillText('> do not look up', 28, 200);
      x.fillStyle = '#ffd75e'; x.fillText('_', 28 + ((Date.now() / 400 | 0) % 2) * 16, 252);
    });
    const scr = sMesh(new THREE.PlaneGeometry(0.54, 0.36), new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false }), 0, 1.16, 0.115, ped);
    scr.rotation.x = -0.42;
    // floating label
    const lbl = sMesh(new THREE.PlaneGeometry(1.42, 0.34), new THREE.MeshBasicMaterial({ map: labelTex(512, 120, (x, w, h) => {
      x.fillStyle = 'rgba(8,10,14,.78)'; x.fillRect(0, 0, w, h); x.strokeStyle = '#19e0ff'; x.lineWidth = 6; x.strokeRect(4, 4, w - 8, h - 8);
      x.font = '900 52px Consolas, monospace'; x.fillStyle = '#b9f7ff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = '#19e0ff'; x.shadowBlur = 18;
      x.fillText('REALITY.CABLE', w / 2, h / 2 + 4);
    }), transparent: true, toneMapped: false, side: THREE.DoubleSide }), 0, 1.86, 0.02, ped);
    // socket + plug + cable
    const sock = sMesh(new THREE.BoxGeometry(0.2, 0.14, 0.06), dark, 0.12, 0.86, 0.235, ped);
    R.socketGlow = sMesh(new THREE.PlaneGeometry(0.15, 0.09), sBasic(0xff2b55), 0.12, 0.86, 0.268, ped);
    const plug = new THREE.Group(); plug.position.set(0.42, 0.72, 0.36); ped.add(plug); R.plug = plug;
    const plugM = sMat(0x1a1d24, { roughness: 0.4, metalness: 0.5 });
    sMesh(new THREE.BoxGeometry(0.14, 0.11, 0.16), plugM, 0, 0, 0, plug);
    sMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.09, 8), sMat(0xd9d9de, { metalness: 0.9, roughness: 0.2 }), -0.035, 0, -0.1, plug).rotation.x = Math.PI / 2;
    sMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.09, 8), sMat(0xd9d9de, { metalness: 0.9, roughness: 0.2 }), 0.035, 0, -0.1, plug).rotation.x = Math.PI / 2;
    // cable: a curved tube from plug, hanging off the pedestal
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.06), new THREE.Vector3(0.12, -0.22, 0.2), new THREE.Vector3(0.1, -0.52, 0.34),
      new THREE.Vector3(-0.12, -0.56, 0.42), new THREE.Vector3(-0.32, -0.3, 0.3), new THREE.Vector3(-0.3, 0.02, 0.2)
    ]);
    sMesh(new THREE.TubeGeometry(curve, 28, 0.022, 8, false), sBasic(0x19e0ff), 0, 0, 0, plug);

    /* ---- the Dog, completely still, staring at the player ---- */
    const dogG = new THREE.Group(); dogG.position.set(S.dogX, 0, S.dogZ); g.add(dogG);
    let dogOk = false;
    try {
      if (typeof DOG !== 'undefined' && DOG && DOG.glb && DOG.rig && DOG.rig.glb) {
        const clone = DOG.rig.glb.clone(true);
        clone.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
        const wrap = new THREE.Group(); wrap.rotation.y = -Math.PI / 2; wrap.scale.setScalar(1.05); wrap.add(clone); dogG.add(wrap); dogOk = true;
      }
    } catch (e) { dogOk = false; }
    if (!dogOk) {
      const fur = sMat(0x8a5a33, { roughness: 0.85 }), furL = sMat(0xc99a63, { roughness: 0.85 }), dk = sMat(0x101014, { roughness: 0.4 });
      sMesh(new THREE.SphereGeometry(0.3, 16, 12), fur, 0, 0.5, 0, dogG).scale.set(0.72, 0.8, 1.15);
      sMesh(new THREE.SphereGeometry(0.24, 16, 12), fur, 0, 0.84, 0.22, dogG);
      sMesh(new THREE.SphereGeometry(0.15, 14, 10), furL, 0, 0.79, 0.4, dogG).scale.set(1, 0.75, 1.1);
      sMesh(new THREE.SphereGeometry(0.05, 10, 8), dk, 0, 0.82, 0.55, dogG);
      for (const sx of [-1, 1]) { sMesh(new THREE.SphereGeometry(0.09, 10, 8), fur, sx * 0.19, 0.99, 0.17, dogG).scale.set(0.5, 1.2, 0.8); sMesh(new THREE.SphereGeometry(0.048, 10, 8), dk, sx * 0.1, 0.9, 0.42, dogG); }
      for (const sx of [-1, 1]) for (const sz of [0.16, -0.18]) sMesh(new THREE.CylinderGeometry(0.06, 0.055, 0.34, 10), fur, sx * 0.16, 0.17, sz, dogG);
    }
    // glowing, unblinking eyes (tiny basic spheres, always facing the player)
    R.dogEyes = [];
    for (const sx of [-1, 1]) { const e = sMesh(new THREE.SphereGeometry(0.022, 8, 6), sBasic(0xffffff), 0, 0.47, 0, dogG); e.userData.sx = sx; R.dogEyes.push(e); }

    /* ---- two colossal aliens ---- */
    R.aliens = [];
    function buildAlien(x, y, z, tint) {
      const a = new THREE.Group(); a.position.set(x, y, z); a.scale.setScalar(1.0); g.add(a);
      const skin = sMat(tint, { roughness: 0.7, metalness: 0.05, emissive: tint, emissiveIntensity: 0.10 });
      const dark = sMat(0x080a0c, { roughness: 0.3, metalness: 0.3 });
      // long neck + torso
      const body = new THREE.Group(); a.add(body);
      sMesh(new THREE.SphereGeometry(1.05, 18, 14), skin, 0, 1.5, 0, body).scale.set(0.82, 1.35, 0.68);
      sMesh(new THREE.CylinderGeometry(0.3, 0.42, 1.5, 12), skin, 0, 3.1, 0.05, body);
      // arms (for the shrug)
      const arms = [];
      for (const sx of [-1, 1]) {
        const ag = new THREE.Group(); ag.position.set(sx * 0.78, 2.45, 0.02); body.add(ag);
        sMesh(new THREE.SphereGeometry(0.36, 12, 10), skin, 0, 0, 0, ag);
        const upper = sMesh(new THREE.CylinderGeometry(0.15, 0.2, 1.45, 10), skin, 0, -0.72, 0.05, ag);
        const fore = new THREE.Group(); fore.position.set(0, -1.42, 0.05); ag.add(fore);
        sMesh(new THREE.CylinderGeometry(0.11, 0.15, 1.2, 10), skin, 0, -0.6, 0, fore);
        sMesh(new THREE.SphereGeometry(0.17, 10, 8), skin, 0, -1.25, 0, fore).scale.set(0.9, 1.2, 0.7);
        ag.rotation.z = sx * -0.16; ag.userData.sx = sx; arms.push(ag);
      }
      // head group (turns to look at the other alien, tilts down at players)
      const head = new THREE.Group(); head.position.set(0, 3.95, 0.06); body.add(head);
      sMesh(new THREE.SphereGeometry(0.82, 22, 16), skin, 0, 0.1, 0, head).scale.set(0.92, 1.18, 1.0);
      sMesh(new THREE.SphereGeometry(0.62, 18, 12), skin, 0, -0.35, 0.22, head).scale.set(0.95, 0.6, 0.9);
      for (const sx of [-1, 1]) {
        const eye = sMesh(new THREE.SphereGeometry(0.32, 16, 12), dark, sx * 0.34, 0.12, 0.66, head); eye.scale.set(0.85, 1.35, 0.35); eye.rotation.z = sx * 0.42;
        const gl = sMesh(new THREE.SphereGeometry(0.06, 8, 6), sBasic(0xdff7ff), sx * 0.3, 0.2, 0.82, head); gl.scale.set(1, 1.3, 0.4);
      }
      // antennae
      for (const sx of [-1, 1]) { sMesh(new THREE.CylinderGeometry(0.03, 0.045, 0.62, 6), skin, sx * 0.22, 1.05, 0, head).rotation.z = sx * -0.3; sMesh(new THREE.SphereGeometry(0.09, 8, 6), sBasic(0x9fffd0), sx * 0.32, 1.34, 0, head); }
      a.userData = { body: body, head: head, arms: arms };
      R.aliens.push(a); return a;
    }
    buildAlien(-2.5, 7.0, -1.4, 0xa9c4b4);
    buildAlien(2.6, 7.35, -0.9, 0xb7c9d8);
    // ground shadow / staging hint (white plane far below aliens not needed)

    R.simG.traverse(o => { if (o.isMesh) { o.frustumCulled = true; } });
  }

  /* ---------------- glitch seam (in the normal room) ---------------- */
  function buildSeam() {
    if (R.seam) return;
    const g = new THREE.Group(); g.position.set(S.seamX, S.seamY, S.seamZ); scene.add(g); R.seam = g;
    const seamM = sBasic(0x1a2b3a); R.seamMat = seamM;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.26), sMat(0xe8e6e0, { roughness: 0.6 })); plate.position.set(0.02, 0, 0); g.add(plate);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.3), seamM); panel.position.set(0.04, 0, 0); g.add(panel);
    R.seamGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.24), sBasic(0x35f0ff)); R.seamGlow.position.set(0.068, 0, 0); R.seamGlow.rotation.y = Math.PI / 2; g.add(R.seamGlow);
    // small dark seam line up the wall
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.4, 0.025), sBasic(0x14171c)); line.position.set(0.055, 0.7, 0.02); g.add(line);
  }

  /* ---------------- lights (always in scene, intensity only) ---------------- */
  function buildLights() {
    R.simAmb = new THREE.AmbientLight(0xffffff, 0); scene.add(R.simAmb);
    R.simSun = new THREE.DirectionalLight(0xffffff, 0); R.simSun.position.set(0.4, 14, 6); scene.add(R.simSun);
    R.simFill = new THREE.PointLight(0xffffff, 0, 22, 1); R.simFill.position.set(0, 2.6, 6); scene.add(R.simFill);
  }

  /* ---------------- audio nodes (prebuilt) ---------------- */
  function simAudio() {
    if (R.audio && R.audio.ctx) return R.audio;
    let ctx = null; try { ctx = (typeof audioCtx === 'function') ? audioCtx() : null; } catch (e) { ctx = null; }
    if (!ctx) return null;
    const master = (typeof AUDIO !== 'undefined' && AUDIO && AUDIO.master) ? AUDIO.master : ctx.destination;
    const A = { ctx: ctx, master: master, n: {} };
    const G = (v) => { const g = ctx.createGain(); g.gain.value = v == null ? 0 : v; g.connect(master); return g; };
    const N = (dur, brown) => { const len = Math.floor(ctx.sampleRate * (dur || 2)); const b = ctx.createBuffer(1, len, ctx.sampleRate); const d = b.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w; } return b; };
    const noiseBuf = N(2.4, false); A.noiseBuf = noiseBuf;
    function loopNoise() { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; }
    function osc(type, f) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; }
    // hum: 60 Hz saw + 120 Hz sine through lowpass
    A.n.humG = G(0); const humLP = ctx.createBiquadFilter(); humLP.type = 'lowpass'; humLP.frequency.value = 230; humLP.Q.value = 0.8; humLP.connect(A.n.humG);
    const h1 = osc('sawtooth', 60); const h1g = ctx.createGain(); h1g.gain.value = 0.32; h1.connect(h1g); h1g.connect(humLP);
    const h2 = osc('sine', 120); const h2g = ctx.createGain(); h2g.gain.value = 0.5; h2.connect(h2g); h2g.connect(humLP);
    const h3 = osc('sine', 59.2); const h3g = ctx.createGain(); h3g.gain.value = 0.22; h3.connect(h3g); h3g.connect(humLP);
    // static burst
    A.n.staticG = G(0); const stHP = ctx.createBiquadFilter(); stHP.type = 'highpass'; stHP.frequency.value = 1400; stHP.connect(A.n.staticG); loopNoise().connect(stHP);
    const stOsc = osc('square', 72); const stOg = ctx.createGain(); stOg.gain.value = 0.18; stOsc.connect(stOg); stOg.connect(A.n.staticG); A.n.staticOsc = stOsc;
    // low alien bass drone
    A.n.droneG = G(0); const drLP = ctx.createBiquadFilter(); drLP.type = 'lowpass'; drLP.frequency.value = 180; drLP.connect(A.n.droneG);
    const d1 = osc('sine', 38); const d1g = ctx.createGain(); d1g.gain.value = 0.7; d1.connect(d1g); d1g.connect(drLP);
    const d2 = osc('triangle', 57); const d2g = ctx.createGain(); d2g.gain.value = 0.4; d2.connect(d2g); d2g.connect(drLP);
    const d3 = osc('sine', 76.5); const d3g = ctx.createGain(); d3g.gain.value = 0.2; d3.connect(d3g); d3g.connect(drLP);
    // alien mutter (wobbly triangle through bandpass + slow AM)
    A.n.mutterG = G(0); const mtBP = ctx.createBiquadFilter(); mtBP.type = 'bandpass'; mtBP.frequency.value = 300; mtBP.Q.value = 2.5; mtBP.connect(A.n.mutterG);
    const mtOsc = osc('triangle', 92); const mtLfo = osc('sine', 5.2); const mtLg = ctx.createGain(); mtLg.gain.value = 22; mtLfo.connect(mtLg); mtLg.connect(mtOsc.frequency);
    const mtAm = osc('sine', 3.1); const mtAmG = ctx.createGain(); mtAmG.gain.value = 0.35; const mtOscG = ctx.createGain(); mtOscG.gain.value = 0.55; mtAm.connect(mtAmG); mtAmG.connect(mtOscG.gain);
    mtOsc.connect(mtOscG); mtOscG.connect(mtBP);
    // lid creak (filtered noise)
    A.n.creakG = G(0); const crBP = ctx.createBiquadFilter(); crBP.type = 'bandpass'; crBP.frequency.value = 520; crBP.Q.value = 7; const crShaperG = ctx.createGain(); crBP.connect(crShaperG); crShaperG.connect(A.n.creakG); loopNoise().connect(crBP);
    const crLfo = osc('sawtooth', 7.5); const crLfoG = ctx.createGain(); crLfoG.gain.value = 180; crLfo.connect(crLfoG); crLfoG.connect(crBP.frequency);
    // cardboard thud
    A.n.thudG = G(0); const thOsc = osc('sine', 62); thOsc.connect(A.n.thudG); A.n.thOsc = thOsc;
    // power surge / bass drop
    A.n.surgeG = G(0); const suOsc = osc('sawtooth', 46); const suLP = ctx.createBiquadFilter(); suLP.type = 'lowpass'; suLP.frequency.value = 480; suOsc.connect(suLP); suLP.connect(A.n.surgeG); A.n.suOsc = suOsc;
    const suOsc2 = osc('square', 23); const su2g = ctx.createGain(); su2g.gain.value = 0.5; suOsc2.connect(su2g); su2g.connect(A.n.surgeG);
    // footstep echo: click noise → bandpass → gain → delay feedback
    A.n.echoG = G(0); const ecBP = ctx.createBiquadFilter(); ecBP.type = 'bandpass'; ecBP.frequency.value = 1050; ecBP.Q.value = 2.5; ecBP.connect(A.n.echoG);
    const ecSrc = ctx.createGain(); ecSrc.gain.value = 0.0; loopNoise().connect(ecSrc); ecSrc.connect(ecBP); A.n.echoSrc = ecSrc;
    const dly = ctx.createDelay(1.0); dly.delayTime.value = 0.26; const fb = ctx.createGain(); fb.gain.value = 0.42; const wet = ctx.createGain(); wet.gain.value = 0.55;
    A.n.echoG.connect(master); A.n.echoG.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(wet); wet.connect(master);
    R.audio = A; S.audioOk = true; return A;
  }
  function simSet(key, v, tc) {
    const A = R.audio; if (!A || !A.n[key]) return;
    try { const p = A.n[key].gain; const t = A.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc == null ? 0.02 : tc); } catch (e) { }
  }
  function simImpulse(key, peak, decay, when) {
    const A = R.audio; if (!A || !A.n[key]) return;
    try { const p = A.n[key].gain, t = A.ctx.currentTime + (when || 0); p.cancelScheduledValues(t); p.setValueAtTime(Math.max(0.0001, peak), t); p.exponentialRampToValueAtTime(0.0001, t + decay); } catch (e) { }
  }
  function simThud(vol) {
    const A = R.audio; if (!A || !A.n.thOsc) return;
    try { const t = A.ctx.currentTime; const o = A.n.thOsc.frequency; o.cancelScheduledValues(t); o.setValueAtTime(78, t); o.exponentialRampToValueAtTime(28, t + 0.32); } catch (e) { }
    simImpulse('thudG', vol == null ? 0.95 : vol, 0.42);
  }
  function simSurge(vol) {
    const A = R.audio; if (!A || !A.n.suOsc) return;
    try { const t = A.ctx.currentTime; const o = A.n.suOsc.frequency; o.cancelScheduledValues(t); o.setValueAtTime(46, t); o.exponentialRampToValueAtTime(190, t + 0.55); o.exponentialRampToValueAtTime(60, t + 1.1); } catch (e) { }
    simImpulse('surgeG', vol == null ? 0.6 : vol, 0.95);
  }
  function simEchoStep() {
    const A = R.audio; if (!A || !A.n.echoSrc) return;
    try { const t = A.ctx.currentTime, p = A.n.echoSrc.gain; p.cancelScheduledValues(t); p.setValueAtTime(0.75, t); p.exponentialRampToValueAtTime(0.001, t + 0.09); } catch (e) { }
  }

  /* ---------------- boot build ---------------- */
  buildSim(); buildSeam(); buildLights();
  try { simAudio(); } catch (e) { S.audioOk = false; }

  Object.assign(R, { simAudio, simSet, simImpulse, simThud, simSurge, simEchoStep });
  W.__sim.R = R;
})();
