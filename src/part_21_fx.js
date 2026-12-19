/* ================= PART 21 — FX: PERSISTENT ROUND DECALS · THROW TARGETING · OFF-SCREEN CHEVRON =================
   Self-contained juice layer that only touches shared bindings by wrapping them (same pattern as part_15 / part_19):
     · POOLED PERSISTENT DECALS: 48 preallocated flat quads in a ring buffer, 3 procedural canvas textures
       (dodge-roll floor scuff, wall impact scuff/crack, bottle puddle) — shared PlaneGeometry, shared textures,
       one small MeshBasicMaterial per quad (same shader params => 1 compiled program), transparent, depthWrite:false,
       polygonOffset, lifted 4–6 mm off the surface. Fade-in 120 ms, ring-buffer recycle quick fade, clearAll() on
       round reset (applyRound countdown/idle/free, __props.reset, resetPlayer, mpLeave). MP-synced as {t:'p21',...}
       through the handleExtraMsg wrapper chain (dedupe local echo by i === MP.myId, 60 ms send cap).
     · THROW TARGETING: while carrying a prop (window.__carryK > 0.5): ballistic floor reticle at the predicted landing
       spot + soft additive ring under / halo on the nearest live opponent in front (<= 8.5 m).
     · OFF-SCREEN CHEVRON: tiny DOM arrow (#p21-chev) clamped to the screen edge pointing at the nearest live
       opponent when they are behind the camera or outside the NDC view box.
   Everything is built once by the __prewarm task (run/show/hide) and updated allocation-free in one frame hook. */
(function initFx21() {
  const K_SCUFF = 0, K_WALL = 1, K_PUDDLE = 2, DECAL_N = 48;
  const FLOOR_EPS = 0.005, WALL_EPS = 0.004;
  const FADE_IN = 0.12, FADE_RECYCLE = 0.09, FADE_CLEAR = 0.16;
  const KIND = [
    { texKey: 'scuff', sx: 0.56, sy: 1.12, wall: false, maxOp: 0.42 },
    { texKey: 'wall', sx: 1.0, sy: 0.88, wall: true, maxOp: 0.32 },
    { texKey: 'puddle', sx: 1.0, sy: 1.0, wall: false, maxOp: 0.74 }
  ];

  const TEX = {};
  const slots = [];
  const FX = {
    built: false, geo: null,
    reticle: null, rimRing: null, rimHalo: null,
    chev: null, chevIn: null,
    slash: null, slash2: null, slashMat: null, slashMat2: null,
    shockRing: [], shockCone: [], shockStreak: [],
    warmSlots: [-1, -1, -1], warmRet: false, warmRim: false, warmSlash: false, warmShock: false
  };
  const ST = {
    head: 0, wasRoll: false, pSp: 0,
    lastRollT: -10, lastWallT: -10, lastPudT: -10, lastNetT: -10,
    pvx: null, pvy: null, pvz: null, pCool: null,
    retK: 0, landX: 0, landY: 0, landZ: 0, rimK: 0,
    chevOn: false, chevPx: -9999, chevPy: -9999, chevRot: -9999,
    slashOn: false, shockArmed: false, shockRingN: 0, shockConeN: 0, shockStreakN: 0
  };
  const FXH = { fx: 0, fy: 0, fz: -1, hx: 0, hz: -1 };
  const PICK = { nearR: null, nearD: 1e9, rimR: null, rimD: 1e9 };
  const PR = { hit: false, nx: 0, nz: 0, px: 0, pz: 0, d: 0, top: 99 };
  const TMPV = new THREE.Vector3(), TMPQ = new THREE.Quaternion();

  /* ================================================================================================
     PROCEDURAL CANVAS TEXTURES (built once in prewarm; small 128–256 px, alpha carries the shape)
     ================================================================================================ */
  function softEllipse(g, cx, cy, rx, ry, a, col) {
    g.save(); g.translate(cx, cy); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, 'rgba(' + col + ',' + a + ')');
    gr.addColorStop(0.5, 'rgba(' + col + ',' + (a * 0.62).toFixed(3) + ')');
    gr.addColorStop(0.82, 'rgba(' + col + ',' + (a * 0.2).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(' + col + ',0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore();
  }
  function edgeCut(g, w, h, inner, outer) {
    const gr = g.createRadialGradient(w * 0.5, h * 0.5, inner, w * 0.5, h * 0.5, outer);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.65, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.96)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  }
  function makeTextures() {
    /* (a) dodge-roll floor scuff: dark smear streaks running along the quad's local +Y, dust specks to the sides */
    TEX.scuff = canvasTex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      softEllipse(g, 64, 64, 30, 62, 0.55, '14,11,9');       // broad soft base smear
      softEllipse(g, 58, 66, 9, 56, 0.95, '10,8,7');         // main streak
      softEllipse(g, 71, 60, 7, 48, 0.85, '12,9,7');
      softEllipse(g, 50, 72, 5, 34, 0.68, '16,12,9');
      softEllipse(g, 78, 70, 5, 30, 0.58, '16,12,9');
      softEllipse(g, 64, 42, 12, 18, 0.55, '20,16,12');      // heel dust smudge near the roll start
      g.fillStyle = 'rgba(190,176,156,0.6)';
      const sp = [[36, 52, 1.6], [92, 78, 1.3], [42, 92, 1.1], [86, 36, 1.2], [30, 70, 0.9], [99, 56, 1.0], [48, 24, 0.8], [80, 104, 1.0]];
      for (let i = 0; i < sp.length; i++) { g.globalAlpha = 0.26 + (i % 3) * 0.1; g.beginPath(); g.arc(sp[i][0], sp[i][1], sp[i][2], 0, 6.2832); g.fill(); }
      g.globalAlpha = 1;
      // soft end fades so the quad edges never show
      const fv = g.createLinearGradient(0, 0, 0, h);
      fv.addColorStop(0, 'rgba(0,0,0,0.95)'); fv.addColorStop(0.16, 'rgba(0,0,0,0)'); fv.addColorStop(0.84, 'rgba(0,0,0,0)'); fv.addColorStop(1, 'rgba(0,0,0,0.95)');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = fv; g.fillRect(0, 0, w, h);
      const fu = g.createLinearGradient(0, 0, w, 0);
      fu.addColorStop(0, 'rgba(0,0,0,0.95)'); fu.addColorStop(0.22, 'rgba(0,0,0,0)'); fu.addColorStop(0.78, 'rgba(0,0,0,0)'); fu.addColorStop(1, 'rgba(0,0,0,0.95)');
      g.fillStyle = fu; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    });

    /* (b) wall impact mark: central blotch + radial scuff cracks + a few paint flecks */
    TEX.wall = canvasTex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      softEllipse(g, 64, 64, 42, 42, 0.62, '12,10,9');
      softEllipse(g, 64, 64, 21, 21, 0.95, '8,7,6');
      g.strokeStyle = 'rgba(10,8,7,0.85)'; g.lineCap = 'round';
      const cr = [[64, 64, 102, 30, 2.2], [64, 64, 30, 42, 1.8], [64, 64, 96, 100, 1.6], [64, 64, 24, 88, 2.0], [64, 64, 114, 68, 1.4], [64, 64, 46, 16, 1.4], [64, 64, 108, 96, 1.2]];
      for (let i = 0; i < cr.length; i++) {
        const c = cr[i]; g.lineWidth = c[4];
        g.beginPath(); g.moveTo(c[0], c[1]);
        g.lineTo(c[0] + (c[2] - c[0]) * 0.55 + (i % 2 ? 5 : -4), c[1] + (c[3] - c[1]) * 0.55 + (i % 3 ? -4 : 5));
        g.lineTo(c[2], c[3]); g.stroke();
      }
      g.fillStyle = 'rgba(176,162,144,0.42)';
      const fl = [[46, 40, 1.5], [86, 48, 1.2], [40, 82, 1.3], [80, 92, 1.6], [58, 22, 1.0], [98, 66, 1.1], [30, 62, 0.9], [68, 108, 1.0]];
      for (let i = 0; i < fl.length; i++) { g.globalAlpha = 0.5 + (i % 2) * 0.25; g.beginPath(); g.arc(fl[i][0], fl[i][1], fl[i][2], 0, 6.2832); g.fill(); }
      g.globalAlpha = 1;
      edgeCut(g, w, h, 34, 64);
    });

    /* (c) bottle-smash puddle: irregular blue-grey water body, rim highlight, specular glints, tiny shards */
    TEX.puddle = canvasTex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      softEllipse(g, 64, 66, 44, 32, 0.50, '118,146,168');
      softEllipse(g, 46, 58, 22, 18, 0.42, '132,160,182');
      softEllipse(g, 82, 70, 22, 18, 0.40, '124,152,174');
      softEllipse(g, 60, 82, 28, 15, 0.36, '112,140,162');
      softEllipse(g, 72, 48, 20, 12, 0.32, '142,170,190');
      softEllipse(g, 64, 66, 28, 18, 0.30, '52,70,88');
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(226,242,252,0.55)'; g.lineWidth = 2.4;
      g.beginPath(); g.ellipse(62, 64, 40, 27, -0.12, Math.PI * 0.95, Math.PI * 1.75); g.stroke();
      g.strokeStyle = 'rgba(226,242,252,0.28)'; g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(64, 66, 43, 29, -0.12, Math.PI * 0.05, Math.PI * 0.4); g.stroke();
      g.fillStyle = 'rgba(245,252,255,0.55)'; g.beginPath(); g.ellipse(48, 54, 7, 2.4, -0.4, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(245,252,255,0.3)'; g.beginPath(); g.ellipse(78, 68, 5, 1.8, 0.3, 0, 6.2832); g.fill();
      g.fillStyle = 'rgba(232,244,252,0.62)';
      const sh = [[24, 78, 3.0], [100, 46, 2.5], [94, 92, 2.1], [34, 42, 2.0], [106, 70, 1.7]];
      for (let i = 0; i < sh.length; i++) {
        const s = sh[i];
        g.beginPath(); g.moveTo(s[0], s[1] - s[2]); g.lineTo(s[0] + s[2], s[1] + s[2] * 0.7); g.lineTo(s[0] - s[2] * 0.8, s[1] + s[2] * 0.5); g.closePath(); g.fill();
      }
      edgeCut(g, w, h, 36, 64);
    });

    /* (d) reticle / target ring: soft glow band + crisp 4-arc ring with ticks + centre dot (additive white) */
    TEX.ring = canvasTex(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const cx = 128, cy = 128;
      const rg = g.createRadialGradient(cx, cy, 82, cx, cy, 126);
      rg.addColorStop(0, 'rgba(255,255,255,0)');
      rg.addColorStop(0.45, 'rgba(255,255,255,0.06)');
      rg.addColorStop(0.68, 'rgba(255,255,255,0.32)');
      rg.addColorStop(0.8, 'rgba(255,255,255,0.9)');
      rg.addColorStop(0.88, 'rgba(255,255,255,0.24)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, 126, 0, 6.2832); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 4.5; g.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const a0 = i * Math.PI / 2 + 0.22, a1 = (i + 1) * Math.PI / 2 - 0.22;
        g.beginPath(); g.arc(cx, cy, 92, a0, a1); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3.5;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
        g.beginPath(); g.moveTo(cx + ca * 84, cy + sa * 84); g.lineTo(cx + ca * 108, cy + sa * 108); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,0.26)'; g.lineWidth = 2;
      g.beginPath(); g.arc(cx, cy, 62, 0, 6.2832); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(cx, cy, 6, 0, 6.2832); g.fill();
    });

    /* (e) soft halo for the rim highlight on the targetable opponent */
    TEX.glow = canvasTex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const rg = g.createRadialGradient(64, 64, 2, 64, 64, 62);
      rg.addColorStop(0, 'rgba(255,255,255,0.55)');
      rg.addColorStop(0.35, 'rgba(255,255,255,0.28)');
      rg.addColorStop(0.7, 'rgba(255,255,255,0.07)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    });

    /* (f) melee swing slash trail: feathered crescent sweep + thin motion streaks (white -> tinted per weapon) */
    TEX.slash = canvasTex(256, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const cx = 128, cy = 170;
      const bands = [[118, 26, 0.15], [112, 18, 0.28], [104, 10, 0.52], [96, 4.5, 0.92]];
      for (let i = 0; i < bands.length; i++) {
        const r = bands[i][0], lw = bands[i][1], a = bands[i][2];
        const gr = g.createLinearGradient(0, 0, w, 0);
        gr.addColorStop(0, 'rgba(255,255,255,0)');
        gr.addColorStop(0.32, 'rgba(255,255,255,' + a + ')');
        gr.addColorStop(0.72, 'rgba(255,255,255,' + (a * 0.72).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.strokeStyle = gr; g.lineWidth = lw; g.lineCap = 'round';
        g.beginPath(); g.arc(cx, cy, r, Math.PI * 1.18, Math.PI * 1.82); g.stroke();
      }
      g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const rr2 = 76 + i * 6, a = 0.32 - (i % 3) * 0.08;
        g.strokeStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')'; g.lineWidth = 1.6;
        g.beginPath(); g.arc(cx, cy, rr2, Math.PI * (1.24 + (i % 3) * 0.05), Math.PI * (1.68 - (i % 4) * 0.04)); g.stroke();
      }
    });

    /* (g) air-pressure shockwave ring for punching: soft translucent compression disc with a crisp broken
       leading rim + faint inner wake ring (white alpha, tinted cool-white by the material) */
    TEX.shock = canvasTex(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const cx = 128, cy = 128;
      const rg = g.createRadialGradient(cx, cy, 36, cx, cy, 124);
      rg.addColorStop(0, 'rgba(255,255,255,0)');
      rg.addColorStop(0.42, 'rgba(230,242,255,0.035)');
      rg.addColorStop(0.66, 'rgba(240,247,255,0.14)');
      rg.addColorStop(0.77, 'rgba(255,255,255,0.66)');
      rg.addColorStop(0.83, 'rgba(228,242,255,0.20)');
      rg.addColorStop(0.93, 'rgba(210,228,248,0.05)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, 124, 0, 6.2832); g.fill();
      g.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a0 = i * Math.PI / 4 + 0.10, a1 = a0 + Math.PI / 4 * 0.72;
        g.strokeStyle = 'rgba(255,255,255,' + (0.34 + (i % 2) * 0.30).toFixed(2) + ')';
        g.lineWidth = i % 3 === 0 ? 3.2 : 2.1;
        g.beginPath(); g.arc(cx, cy, 96, a0, a1); g.stroke();
      }
      g.strokeStyle = 'rgba(245,250,255,0.26)'; g.lineWidth = 2.0;
      g.beginPath(); g.arc(cx, cy, 80, 0, 6.2832); g.stroke();
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * 6.2832 + 0.13, r0 = 84 + (i % 3) * 4, r1 = r0 + 12 + (i % 4) * 3;
        g.strokeStyle = 'rgba(255,255,255,' + (0.11 + (i % 3) * 0.05).toFixed(2) + ')'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
      }
    });
    /* (h) pressure cone gradient (alpha fades at both ends; subtle longitudinal streaks) */
    TEX.shockCone = canvasTex(64, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const lg = g.createLinearGradient(0, 0, 0, h);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.22, 'rgba(232,244,255,0.55)');
      lg.addColorStop(0.64, 'rgba(222,238,255,0.28)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(255,255,255,0.09)'; g.fillRect(6 + i * 5.2, 0, 1.6, h); }
    });
    /* (i) thin air streak used by the pooled punch shockwave particles */
    TEX.streak = canvasTex(32, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.24, 'rgba(240,248,255,0.85)');
      gr.addColorStop(0.66, 'rgba(228,242,255,0.42)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-in';
      const gh = g.createLinearGradient(0, 0, w, 0);
      gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(0.5, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gh; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    });
  }

  /* ================================================================================================
     BUILD (prewarm run / lazy first frame): pool, materials, reticle + rim meshes, chevron DOM
     ================================================================================================ */
  function build() {
    if (FX.built) return;
    FX.built = true;
    makeTextures();
    FX.geo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < DECAL_N; i++) {
      const m = new THREE.MeshBasicMaterial({
        map: TEX.scuff, transparent: true, opacity: 0, depthWrite: false, depthTest: true,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        side: THREE.FrontSide, toneMapped: true, fog: true
      });
      const me = new THREE.Mesh(FX.geo, m);
      me.visible = false; me.renderOrder = 3; me.matrixAutoUpdate = true;
      me.rotation.order = 'XYZ';
      scene.add(me);
      slots.push({
        mesh: me, mat: m, state: 0, kind: -1, t: 0, dur: FADE_IN, op: 0, startOp: 0, maxOp: 0.36,
        hasPending: false, pk: 0, px: 0, py: 0, pz: 0, pnx: 0, pnz: 1, pr: 1, prot: 0, pmax: 0.36
      });
    }
    // reticle (additive, amber), opponent floor ring, opponent halo
    const mkRingMat = (col) => new THREE.MeshBasicMaterial({
      map: TEX.ring, color: col, transparent: true, opacity: 0, depthWrite: false, depthTest: true,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      toneMapped: false, fog: false, side: THREE.FrontSide
    });
    const retMesh = new THREE.Mesh(FX.geo, mkRingMat(0xffc98a));
    retMesh.rotation.x = -Math.PI / 2; retMesh.visible = false; retMesh.renderOrder = 6; retMesh.frustumCulled = false;
    scene.add(retMesh);
    FX.reticle = { mesh: retMesh, mat: retMesh.material };

    const ringMesh = new THREE.Mesh(FX.geo, mkRingMat(0xffb060));
    ringMesh.rotation.x = -Math.PI / 2; ringMesh.visible = false; ringMesh.renderOrder = 6; ringMesh.frustumCulled = false;
    scene.add(ringMesh);
    FX.rimRing = { mesh: ringMesh, mat: ringMesh.material };

    const haloMat = new THREE.MeshBasicMaterial({
      map: TEX.glow, color: 0xffb878, transparent: true, opacity: 0, depthWrite: false, depthTest: true,
      blending: THREE.AdditiveBlending, toneMapped: false, fog: false, side: THREE.FrontSide
    });
    const haloMesh = new THREE.Mesh(FX.geo, haloMat);
    haloMesh.visible = false; haloMesh.renderOrder = 5; haloMesh.frustumCulled = false;
    scene.add(haloMesh);
    FX.rimHalo = { mesh: haloMesh, mat: haloMat };

    // melee swing slash trail: camera-attached additive arc (primary + heavier ghost afterimage)
    const slashMat = new THREE.MeshBasicMaterial({
      map: TEX.slash, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, toneMapped: false, fog: false, side: THREE.DoubleSide
    });
    const slashMat2 = slashMat.clone(); slashMat2.opacity = 0;
    const sMesh = new THREE.Mesh(FX.geo, slashMat);
    sMesh.visible = false; sMesh.renderOrder = 9; sMesh.frustumCulled = false;
    camera.add(sMesh);
    const sMesh2 = new THREE.Mesh(FX.geo, slashMat2);
    sMesh2.visible = false; sMesh2.renderOrder = 8; sMesh2.frustumCulled = false;
    camera.add(sMesh2);
    FX.slash = sMesh; FX.slash2 = sMesh2; FX.slashMat = slashMat; FX.slashMat2 = slashMat2;

    /* punch air-pressure shockwave pools (camera-attached, preallocated: no per-punch geometry/material churn):
       4 expanding translucent pressure rings, 3 forward pressure cones, 14 thin air streaks */
    for (let i = 0; i < 4; i++) {
      const rm = new THREE.MeshBasicMaterial({
        map: TEX.shock, color: 0xe8f2ff, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
        blending: THREE.NormalBlending, toneMapped: false, fog: false, side: THREE.DoubleSide
      });
      const rmesh = new THREE.Mesh(FX.geo, rm);
      rmesh.visible = false; rmesh.renderOrder = 10; rmesh.frustumCulled = false;
      camera.add(rmesh);
      FX.shockRing.push({ mesh: rmesh, mat: rm, on: false, t: 0, dur: 0.22, x: 0, y: 0, z: 0, s0: 0.12, s1: 0.6, op: 0.3, rot: 0, spin: 0, fx: 1, fy: 1 });
    }
    const coneGeo = new THREE.CylinderGeometry(1, 0.16, 1, 20, 1, true);
    coneGeo.rotateX(-Math.PI / 2);      // wide end at -Z (forward), narrow end at +Z (fist)
    for (let i = 0; i < 3; i++) {
      const cm = new THREE.MeshBasicMaterial({
        map: TEX.shockCone, color: 0xe4f0ff, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
        blending: THREE.NormalBlending, toneMapped: false, fog: false, side: THREE.DoubleSide
      });
      const cmesh = new THREE.Mesh(coneGeo, cm);
      cmesh.visible = false; cmesh.renderOrder = 9; cmesh.frustumCulled = false;
      camera.add(cmesh);
      FX.shockCone.push({ mesh: cmesh, mat: cm, on: false, t: 0, dur: 0.18, x: 0, y: 0, z: 0, rad: 0.24, len: 0.55, op: 0.1, wx: 1, wy: 1 });
    }
    for (let i = 0; i < 14; i++) {
      const sm = new THREE.MeshBasicMaterial({
        map: TEX.streak, color: 0xe6f1ff, transparent: true, opacity: 0, depthWrite: false, depthTest: false,
        blending: THREE.NormalBlending, toneMapped: false, fog: false, side: THREE.DoubleSide
      });
      const smesh = new THREE.Mesh(FX.geo, sm);
      smesh.visible = false; smesh.renderOrder = 8; smesh.frustumCulled = false;
      camera.add(smesh);
      FX.shockStreak.push({ mesh: smesh, mat: sm, on: false, t: 0, dur: 0.2, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, wid: 0.012, len: 0.16, op: 0.22 });
    }

    // prop impact tracker (sized to the fixed prop list built in part_14)
    const P = window.__props;
    if (P && P.list) {
      const n = P.list.length;
      ST.pvx = new Float32Array(n); ST.pvy = new Float32Array(n); ST.pvz = new Float32Array(n); ST.pCool = new Float32Array(n);
    }

    // off-screen chevron DOM (pointer-events none, transform-only updates)
    if (typeof document !== 'undefined') {
      let el = document.getElementById('p21-chev');
      if (!el) {
        el = document.createElement('div'); el.id = 'p21-chev';
        const inner = document.createElement('div'); inner.className = 'p21-arrow'; inner.id = 'p21-chev-arrow';
        el.appendChild(inner);
        (document.body || document.documentElement).appendChild(el);
      }
      FX.chev = el; FX.chevIn = el.querySelector('.p21-arrow') || el.firstChild;
    }
  }

  /* ================================================================================================
     DECAL POOL (ring buffer, fade-in, recycle quick-fade, clear fade)
     ================================================================================================ */
  function applySlot(s, kind, x, y, z, nx, nz, r, rot, maxOp) {
    const cfg = KIND[kind];
    s.kind = kind; s.maxOp = maxOp;
    s.mat.map = TEX[cfg.texKey];          // same shader params (map present) => no program recompile
    if (cfg.wall) {
      s.mesh.rotation.order = 'YXZ';
      s.mesh.position.set(x + nx * WALL_EPS, y, z + nz * WALL_EPS);
      s.mesh.rotation.set(0, Math.atan2(nx, nz), rot);
    } else {
      s.mesh.rotation.order = 'XYZ';
      s.mesh.position.set(x, y, z);
      s.mesh.rotation.set(-Math.PI / 2, 0, rot);   // local +Y (texture streak) maps to (-sin rot, -cos rot)
    }
    s.mesh.scale.set(r * cfg.sx, r * cfg.sy, 1);
    s.mesh.visible = true;
    s.op = 0; s.mat.opacity = 0;
  }
  function request(kind, x, y, z, nx, nz, r, rot, maxOp) {
    if (!FX.built) build();
    const idx = ST.head; ST.head = (ST.head + 1) % DECAL_N;
    const s = slots[idx];
    if (s.state === 1 || s.state === 2) {
      // occupied -> quick fade-out, then restart in place with the new decal
      s.pk = kind; s.px = x; s.py = y; s.pz = z; s.pnx = nx; s.pnz = nz; s.pr = r; s.prot = rot; s.pmax = maxOp;
      s.hasPending = true; s.startOp = s.op; s.state = 2; s.t = 0; s.dur = FADE_RECYCLE;
    } else {
      applySlot(s, kind, x, y, z, nx, nz, r, rot, maxOp);
      s.state = 1; s.t = 0; s.dur = FADE_IN; s.hasPending = false;
    }
  }
  function updateSlots(dt) {
    for (let i = 0; i < DECAL_N; i++) {
      const s = slots[i];
      if (s.state === 0) continue;
      if (s.state === 1) {
        if (s.t < s.dur) {
          s.t += dt;
          const k = s.t >= s.dur ? 1 : s.t / s.dur;
          s.op = s.maxOp * k; s.mat.opacity = s.op;
        }
        continue;
      }
      s.t += dt;
      const k = 1 - s.t / s.dur;
      if (k <= 0) {
        if (s.state === 2 && s.hasPending) {
          s.hasPending = false;
          applySlot(s, s.pk, s.px, s.py, s.pz, s.pnx, s.pnz, s.pr, s.prot, s.pmax);
          s.state = 1; s.t = 0; s.dur = FADE_IN;
        } else {
          s.state = 0; s.hasPending = false; s.op = 0; s.mat.opacity = 0; s.mesh.visible = false;
        }
      } else {
        s.op = s.startOp * k; s.mat.opacity = s.op;
      }
    }
  }
  function clearAll() {
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s.state === 1 || s.state === 2) {
        s.hasPending = false;
        s.startOp = s.op; s.state = 3; s.t = 0; s.dur = FADE_CLEAR;
      }
    }
    ST.wasRoll = false;
    ST.shockArmed = false;
    for (let i = 0; i < FX.shockRing.length; i++) { const r = FX.shockRing[i]; r.on = false; r.mesh.visible = false; r.mat.opacity = 0; }
    for (let i = 0; i < FX.shockCone.length; i++) { const c = FX.shockCone[i]; c.on = false; c.mesh.visible = false; c.mat.opacity = 0; }
    for (let i = 0; i < FX.shockStreak.length; i++) { const s = FX.shockStreak[i]; s.on = false; s.mesh.visible = false; s.mat.opacity = 0; }
    NETQ.length = 0;
  }

  /* ================================================================================================
     PLACEMENT HELPERS: wall probing via colliders + inWorld, floor via supportAt
     ================================================================================================ */
  // nearest blocking wall/collider face around (x,z) at height y; returns outward normal + surface point in PR
  function probeWallAt(x, z, y, rad, extra, out) {
    const shellTop = (typeof ROOM !== 'undefined' && ROOM && ROOM.h) ? ROOM.h : 3.25;
    let bestD = rad + extra, hit = false, bnx = 0, bnz = 0, bpx = 0, bpz = 0, btop = shellTop;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.off || c.top <= y + 0.08) continue;
      const cx = x < c.x1 ? c.x1 : (x > c.x2 ? c.x2 : x);
      const cz = z < c.z1 ? c.z1 : (z > c.z2 ? c.z2 : z);
      const dx = x - cx, dz = z - cz, d = Math.sqrt(dx * dx + dz * dz);
      let nx, nz, px, pz, dist;
      if (d > 1e-5) { nx = dx / d; nz = dz / d; px = cx; pz = cz; dist = d; }
      else {
        const dl = x - c.x1, dr = c.x2 - x, dn = z - c.z1, df = c.z2 - z;
        const mn = Math.min(dl, dr, dn, df);
        if (mn === dl) { nx = -1; nz = 0; px = c.x1; pz = z; }
        else if (mn === dr) { nx = 1; nz = 0; px = c.x2; pz = z; }
        else if (mn === dn) { nx = 0; nz = -1; px = x; pz = c.z1; }
        else { nx = 0; nz = 1; px = x; pz = c.z2; }
        dist = 0;
      }
      if (dist < bestD) { bestD = dist; hit = true; bnx = nx; bnz = nz; bpx = px; bpz = pz; btop = c.top; }
    }
    // room shell (room / living / hall / bath with their doorway tunnels): march outward along 4 axes.
    // probe with a small margin so the mark lands on the visible wall plane (~1 cm), not the player-radius keep-out line.
    if (inWorld(x, z, 0.06)) {
      const lim = rad + extra + 0.05, sm = 0.01;
      for (let a = 0; a < 4; a++) {
        const dx = a === 0 ? 1 : a === 1 ? -1 : 0, dz = a === 2 ? 1 : a === 3 ? -1 : 0;
        for (let t = 0.02; t <= lim; t += 0.025) {
          if (!inWorld(x + dx * t, z + dz * t, sm)) {
            const sd = Math.max(0, t - 0.0125);
            if (sd < bestD) { bestD = sd; hit = true; bnx = -dx; bnz = -dz; bpx = x + dx * sd; bpz = z + dz * sd; btop = shellTop; }
            break;
          }
        }
      }
    }
    out.hit = hit; out.nx = bnx; out.nz = bnz; out.px = bpx; out.pz = bpz; out.d = bestD; out.top = btop;
    return hit;
  }

  /* ================================================================================================
     SPAWNERS (local + network) — compact {t:'p21', i, k, x,z,y,nx,nz,r,rot} packets
     ================================================================================================ */
  const NETQ = [];
  function netNow(msg) {
    if (MP.isHost) { if (typeof mpRelay === 'function') mpRelay(msg, null); }
    else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  }
  function netSend(msg) {
    if (typeof mpNetActive !== 'function' || !mpNetActive()) return;
    if (totalT - ST.lastNetT >= 0.06 && !NETQ.length) { ST.lastNetT = totalT; netNow(msg); return; }
    if (NETQ.length < 8) NETQ.push(msg);          // burst (wall + puddle in one frame): flushed 1 packet / 60 ms
  }
  function netFlush() {
    if (!NETQ.length) return;
    if (totalT - ST.lastNetT < 0.06) return;
    if (typeof mpNetActive !== 'function' || !mpNetActive()) { NETQ.length = 0; return; }
    ST.lastNetT = totalT;
    netNow(NETQ.shift());
  }
  function myId() { return (typeof MP !== 'undefined' && MP && MP.myId) ? MP.myId : ''; }

  function placeScuff(cx, cz, rot, send) {
    if (!inWorld(cx, cz, 0.06)) return;
    const y = supportAt(cx, cz) + FLOOR_EPS;
    request(K_SCUFF, cx, y, cz, 0, 0, 1.0, rot, KIND[K_SCUFF].maxOp);
    if (send) netSend({ t: 'p21', i: myId(), k: 'roll', x: +cx.toFixed(2), y: +y.toFixed(3), z: +cz.toFixed(2), nx: 0, nz: 0, r: 1, rot: +rot.toFixed(3) });
  }
  function spawnScuff(x, z, dx, dz, send) {
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    if (totalT - ST.lastRollT < 0.08) return;
    ST.lastRollT = totalT;
    // start the streak slightly ahead of the roll origin (the roll travels ~1.5–2 m)
    placeScuff(x + dx * 0.42, z + dz * 0.42, Math.atan2(-dx, -dz), send);
  }
  function spawnWall(px, py, pz, nx, nz, r, spin, send) {
    const L = Math.hypot(nx, nz);
    if (L < 0.2) return;
    nx /= L; nz /= L;
    if (!isFinite(px) || !isFinite(pz)) return;
    r = clamp(r, 0.16, 0.6);
    request(K_WALL, px, py, pz, nx, nz, r, spin, KIND[K_WALL].maxOp);
    if (send) netSend({
      t: 'p21', i: myId(), k: 'wall', x: +px.toFixed(2), y: +py.toFixed(2), z: +pz.toFixed(2),
      nx: +nx.toFixed(3), nz: +nz.toFixed(3), r: +r.toFixed(2), rot: +spin.toFixed(2)
    });
  }
  function spawnPuddle(x, z, r, send) {
    if (!inWorld(x, z, 0.05)) return;
    const y = supportAt(x, z) + FLOOR_EPS + 0.001;
    const rot = ((x * 3.7 + z * 5.3) % 6.2832 + 6.2832) % 6.2832;
    r = clamp(r, 0.2, 0.9);
    request(K_PUDDLE, x, y, z, 0, 0, r, rot, KIND[K_PUDDLE].maxOp);
    if (send) netSend({ t: 'p21', i: myId(), k: 'puddle', x: +x.toFixed(2), z: +z.toFixed(2), r: +r.toFixed(2), rot: +rot.toFixed(2) });
  }

  function onP21Msg(d) {
    if (!d) return true;
    if (d.i && typeof MP !== 'undefined' && MP && d.i === MP.myId) return true;   // local echo guard
    const x = +d.x, z = +d.z, r = +d.r || 0.4, rot = +d.rot || 0;
    if (!isFinite(x) || !isFinite(z)) return true;
    if (!FX.built) build();
    if (d.k === 'roll') placeScuff(x, z, rot, false);
    else if (d.k === 'wall') spawnWall(x, clamp(+d.y || 1.1, 0.12, 2.45), z, +d.nx || 0, +d.nz || 0, clamp(r, 0.14, 0.8), rot, false);
    else if (d.k === 'puddle') {
      if (!inWorld(x, z, 0.05)) return true;
      request(K_PUDDLE, x, supportAt(x, z) + FLOOR_EPS + 0.001, z, 0, 0, clamp(r, 0.15, 1.0), rot, KIND[K_PUDDLE].maxOp);
    }
    return true;
  }

  /* ================================================================================================
     TARGET PICKING (nearest live remote/bot overall + nearest in front within 8.5 m)
     ================================================================================================ */
  function pickRemote(r, id) {
    const t = r.tgt; if (!t || t.dead || t.dn) return;
    const c = r.cur;
    const dx = c.x - player.x, dz = c.z - player.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < PICK.nearD) { PICK.nearD = d2; PICK.nearR = r; }
    if (d2 < 72.25 && d2 > 1e-4 && d2 < PICK.rimD) {
      const d = Math.sqrt(d2);
      const dot = (dx * FXH.hx + dz * FXH.hz) / d;
      if (dot > -0.15) { PICK.rimD = d2; PICK.rimR = r; }
    }
  }
  function checkRemoteRoll(r, id) {
    const t = r.tgt;
    const now = !!(t && t.rl);
    if (now && !r.__fxRl) {
      const yaw = r.cur.yaw, rd = t.rd || 0;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const k = Math.sqrt(Math.max(0, 1 - rd * rd));
      let dx = fx * k + rx * rd, dz = fz * k + rz * rd;
      if (dx * dx + dz * dz < 0.01) { dx = fx; dz = fz; }
      spawnScuff(r.cur.x, r.cur.z, dx, dz, false);
    }
    r.__fxRl = now;
  }

  /* ================================================================================================
     THROW BALLISTIC TRACE (mirrors part_14 throwHeld: speed 8.6, vy +0.9, gravity 14.5)
     ================================================================================================ */
  function traceThrow() {
    let sx = camera.position.x, sy = camera.position.y, sz = camera.position.z;
    let vx = FXH.fx * 8.6 + player.vx * 0.4, vy = FXH.fy * 8.6 + 0.9, vz = FXH.fz * 8.6 + player.vz * 0.4;
    const h = 0.035;
    let landed = false;
    for (let i = 0; i < 80; i++) {
      vy -= 14.5 * h;
      const nx = sx + vx * h, ny = sy + vy * h, nz = sz + vz * h;
      if (!inWorld(nx, nz, 0.08)) break;                  // wall hit: stay at the last valid spot
      const sup = supportAt(nx, nz);
      if (ny <= sup + 0.03) { sx = nx; sz = nz; sy = sup; landed = true; break; }
      if (ny < -0.2 || ny > 4.5) break;
      sx = nx; sy = ny; sz = nz;
    }
    if (!landed && !inWorld(sx, sz, 0.05)) { sx = player.x; sz = player.z; }
    ST.landX = sx; ST.landZ = sz; ST.landY = supportAt(sx, sz);
  }

  /* ================================================================================================
     OFF-SCREEN CHEVRON (DOM, transform-only writes)
     ================================================================================================ */
  function updateChevron(alive) {
    const el = FX.chev, inn = FX.chevIn;
    if (!el) return;
    let show = false, px = 0, py = 0, rot = 0;
    if (alive && PICK.nearR && !document.body.classList.contains('modal-open')) {
      const c = PICK.nearR.cur;
      const ty = c.y + (c.se > 0.5 ? 0.86 : (c.cr > 0.5 ? 0.84 : 1.32));
      TMPV.set(c.x - camera.position.x, ty - camera.position.y, c.z - camera.position.z);
      TMPQ.copy(camera.quaternion).invert();
      TMPV.applyQuaternion(TMPQ);                          // camera space: -z forward
      let ndx, ndy, off;
      if (TMPV.z > -0.06) {
        // behind the camera: slide to the bottom edge toward the target's lateral side
        const m = Math.hypot(TMPV.x, TMPV.z) || 1;
        ndx = TMPV.x / m; ndy = -0.55;
        off = true;
      } else {
        const tanH = Math.tan(camera.fov * 0.5 * 0.017453292519943295) || 0.7;
        const asp = camera.aspect || (window.innerWidth / Math.max(1, window.innerHeight));
        ndx = TMPV.x / (-TMPV.z * tanH * asp);
        ndy = TMPV.y / (-TMPV.z * tanH);
        off = ndx > 0.92 || ndx < -0.92 || ndy > 0.90 || ndy < -0.90;
      }
      if (off) {
        show = true;
        const W = window.innerWidth, H = window.innerHeight;
        const mob = (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) || document.body.classList.contains('mobile');
        const padL = mob ? 34 : 30, padR = mob ? 34 : 30, padT = mob ? 112 : 108, padB = mob ? 236 : 86;
        const ms = Math.max(Math.abs(ndx), Math.abs(ndy), 1e-4);
        const s = 1 / ms;
        px = W * 0.5 + ndx * s * W * 0.5;
        py = H * 0.5 - ndy * s * H * 0.5;
        if (px < padL) px = padL; else if (px > W - padR) px = W - padR;
        if (py < padT) py = padT; else if (py > H - padB) py = H - padB;
        rot = Math.atan2(px - W * 0.5, -(py - H * 0.5)) * 57.29577951308232;
      }
    }
    if (show !== ST.chevOn) { ST.chevOn = show; el.classList.toggle('on', show); }
    if (show) {
      const ix = Math.round(px), iy = Math.round(py), ir = Math.round(rot);
      if (ix !== ST.chevPx || iy !== ST.chevPy) {
        ST.chevPx = ix; ST.chevPy = iy;
        el.style.transform = 'translate3d(' + ix + 'px,' + iy + 'px,0)';
      }
      if (ir !== ST.chevRot) { ST.chevRot = ir; inn.style.transform = 'rotate(' + ir + 'deg)'; }
    }
  }

  /* ================================================================================================
     MELEE SWING SLASH TRAIL (camera-attached additive crescent; primary + ghost afterimage on heavy swings)
     ================================================================================================ */
  function updateSlash() {
    if (!FX.slash) return;
    const F = (typeof FIGHT !== 'undefined') ? FIGHT : null;
    const atk = (F && F.atk) ? F.atk : null;
    let show = false, k = 0, heavy = false, weapon = false, def = null;
    if (atk && atk.on && atk.def && !atk.def.ranged && (typeof playing === 'undefined' || playing) && !(F.dead || F.downed)) {
      def = atk.def;
      const dur = Math.max(0.05, def.dur || 0.34);
      const hitFrac = Math.min(0.78, Math.max(0.10, (def.hitT || 0.12) / dur));
      const prev = hitFrac - 0.16, span = 0.44;
      k = (atk.t / dur - prev) / span;
      if (k > 0 && k < 1) {
        heavy = !!def.heavy;
        weapon = def.key !== 'punch' && def.key !== 'kick';
        // bare-hand punches and kicks use the air-pressure shockwave below instead of this crescent "wind" slash
        show = def.key !== 'punch' && def.key !== 'kick';
      }
    }
    if (!show) {
      if (ST.slashOn) {
        ST.slashOn = false;
        FX.slash.visible = false; FX.slash2.visible = false;
        FX.slashMat.opacity = 0; FX.slashMat2.opacity = 0;
      }
      return;
    }
    ST.slashOn = true;
    const env = Math.sin(Math.min(1, k) * Math.PI);
    const dir = (atk.step & 1) ? -1 : 1;
    let sc = (heavy ? 1.24 : 0.88) * (0.84 + 0.30 * k);
    if (!weapon) sc *= 0.76;
    if (atk.action === 'kick') sc *= 0.86;
    const baseRot = (atk.action === 'kick') ? -0.35 : (dir > 0 ? 1.12 : -1.12);
    const sweep = dir * (heavy ? 2.55 : 2.15);
    const rot = baseRot - sweep * k;
    let col = (def && def.color) ? def.color : 0xffffff;
    if (!weapon) col = 0xffe9cf;
    const M = FX.slash;
    M.visible = true;
    M.position.set(dir * 0.20, heavy ? -0.16 : -0.12, -1.02);
    M.rotation.set(0, 0, rot);
    M.scale.set(sc * 1.85, sc * 1.2, 1);
    FX.slashMat.color.setHex(col);
    FX.slashMat.opacity = env * (heavy ? 0.70 : 0.46) * (atk.action === 'kick' ? 0.8 : 1);
    const M2 = FX.slash2;
    if (heavy) {
      M2.visible = true;
      M2.position.set(M.position.x, M.position.y - 0.02, -1.07);
      M2.rotation.set(0, 0, rot + dir * 0.26);
      M2.scale.set(sc * 2.1, sc * 1.36, 1);
      FX.slashMat2.color.setHex(col);
      FX.slashMat2.opacity = env * 0.30;
    } else if (M2.visible) {
      M2.visible = false; FX.slashMat2.opacity = 0;
    }
  }

  /* ================================================================================================
     AIR-PRESSURE SHOCKWAVE (replaces the old crescent "wind" slash on bare-hand punches AND kicks)
     Fires once on the strike frame (atk.hitDone rising edge): a subtle expanding translucent pressure ring,
     a short forward pressure cone and a few thin air streaks emitted from the fist/foot. Heavier punches
     get a larger/stronger wave; kicks fire a wider, flatter, lower wave from foot level. Everything is
     pooled and updated allocation-free.
     ================================================================================================ */
  function fireShock(atk) {
    const def = (atk && atk.def) || null;
    const kick = !!(def && def.key === 'kick');
    const heavy = !!(def && def.heavy) && !kick;
    const left = !heavy && !kick && (((atk ? atk.ac : 0) & 1) !== 0);
    const ox = kick ? 0.02 : (left ? -0.15 : 0.16);
    const oy = kick ? -0.34 : -0.145;        // kicks emit from foot level (lower than the fist)
    const oz = kick ? -0.46 : -0.58;
    const dx = left ? -1 : 1;
    const stepSeed = ((atk && atk.step) || 1) + ((atk && atk.ac) || 0);
    if (FX.shockRing.length) {
      const r = FX.shockRing[ST.shockRingN = (ST.shockRingN + 1) % FX.shockRing.length];
      r.on = true; r.t = 0; r.dur = kick ? 0.25 : (heavy ? 0.30 : 0.22);
      r.x = ox + dx * 0.015; r.y = oy; r.z = oz - 0.02;
      r.s0 = kick ? 0.12 : (heavy ? 0.15 : 0.10);
      r.s1 = kick ? 0.80 : (heavy ? 0.98 : 0.56);
      r.op = kick ? 0.28 : (heavy ? 0.42 : 0.22);
      r.fx = kick ? 1.48 : 1; r.fy = kick ? 0.60 : 1;   // kick: wide, flat horizontal pressure ring
      r.rot = kick ? 0.06 + (stepSeed % 3) * 0.05 : (dx * 0.25 + (stepSeed % 3) * 0.16);
      r.spin = kick ? (stepSeed & 1 ? 0.22 : -0.22) : (dx * (heavy ? 0.55 : 0.42));
      r.mesh.visible = true; r.mesh.position.set(r.x, r.y, r.z); r.mesh.rotation.set(0, 0, r.rot);
      r.mesh.scale.set(r.s0 * r.fx, r.s0 * r.fy, 1); r.mat.opacity = 0;
    }
    if (FX.shockCone.length) {
      const c = FX.shockCone[ST.shockConeN = (ST.shockConeN + 1) % FX.shockCone.length];
      c.on = true; c.t = 0; c.dur = kick ? 0.19 : (heavy ? 0.22 : 0.16);
      c.x = ox; c.y = oy + 0.005; c.z = oz + 0.02;
      c.rad = kick ? 0.30 : (heavy ? 0.34 : 0.20);
      c.len = kick ? 0.66 : (heavy ? 0.78 : 0.48);
      c.op = kick ? 0.09 : (heavy ? 0.13 : 0.065);
      c.wx = kick ? 1.32 : 1; c.wy = kick ? 0.66 : 1;   // kick: wider, flatter low cone
      c.mesh.visible = true; c.mesh.position.set(c.x, c.y, c.z - c.len * 0.5);
      c.mesh.scale.set(c.rad * c.wx, c.rad * c.wy, c.len); c.mat.opacity = 0;
    }
    const n = heavy ? 8 : (kick ? 6 : 4);
    if (FX.shockStreak.length) {
      for (let j = 0; j < n; j++) {
        const s = FX.shockStreak[ST.shockStreakN = (ST.shockStreakN + 1) % FX.shockStreak.length];
        const q1 = ((j * 7 + stepSeed * 5) % 11) / 11;
        const q2 = ((j * 5 + stepSeed * 3) % 9) / 9;
        const q3 = ((j * 3 + stepSeed * 7) % 13) / 13;
        const sx = ox + dx * (0.01 + q1 * 0.03);
        const sy = oy + (q2 - 0.5) * (kick ? 0.12 : 0.08);
        const sz = oz - 0.02 - q3 * 0.05;
        const lat = dx * ((kick ? 0.46 : 0.30) + q1 * (kick ? 0.50 : 0.42)) + (q2 - 0.5) * (kick ? 0.34 : 0.24);
        const vy = (q3 - 0.5) * (kick ? 0.22 : 0.62);
        const vz = -(kick ? 1.0 : (heavy ? 1.25 : 0.85)) - q3 * (heavy ? 0.6 : 0.35);
        s.on = true; s.t = 0; s.dur = kick ? (0.15 + q1 * 0.07) : (heavy ? (0.20 + q1 * 0.09) : (0.13 + q1 * 0.06));
        s.x = sx; s.y = sy; s.z = sz; s.vx = lat; s.vy = vy; s.vz = vz;
        s.rot = Math.atan2(-lat, Math.abs(vy) < 0.001 ? 0.001 : vy);
        s.wid = (kick ? 0.013 : (heavy ? 0.016 : 0.011)) * (0.7 + q2 * 0.6);
        s.len = (kick ? 0.16 : (heavy ? 0.20 : 0.12)) * (0.75 + q3 * 0.5);
        s.op = (kick ? 0.22 : (heavy ? 0.34 : 0.18)) * (0.7 + q1 * 0.4);
        s.mesh.visible = true; s.mesh.position.set(s.x, s.y, s.z);
        s.mesh.rotation.set(0, 0, s.rot); s.mesh.scale.set(s.wid, s.len, 1); s.mat.opacity = 0;
      }
    }
  }
  function updateShock(dt) {
    const F = (typeof FIGHT !== 'undefined') ? FIGHT : null;
    const atk = (F && F.atk) ? F.atk : null;
    if (atk && atk.on && atk.def && (atk.def.key === 'punch' || atk.def.key === 'kick') && (typeof playing === 'undefined' || playing) && !(F.dead || F.downed)) {
      if (atk.hitDone && !ST.shockArmed) { ST.shockArmed = true; fireShock(atk); }
    } else ST.shockArmed = false;
    for (let i = 0; i < FX.shockRing.length; i++) {
      const r = FX.shockRing[i]; if (!r.on) continue;
      r.t += dt; const k = r.t / r.dur;
      if (k >= 1) { r.on = false; r.mesh.visible = false; r.mat.opacity = 0; continue; }
      const e = 1 - Math.pow(1 - k, 3), s = r.s0 + (r.s1 - r.s0) * e;
      r.mesh.position.set(r.x, r.y, r.z);
      r.mesh.rotation.z = r.rot + r.spin * k;
      r.mesh.scale.set(s * r.fx, s * r.fy, 1);
      r.mat.opacity = r.op * Math.pow(1 - k, 1.7) * (k < 0.12 ? k / 0.12 : 1);
    }
    for (let i = 0; i < FX.shockCone.length; i++) {
      const c = FX.shockCone[i]; if (!c.on) continue;
      c.t += dt; const k = c.t / c.dur;
      if (k >= 1) { c.on = false; c.mesh.visible = false; c.mat.opacity = 0; continue; }
      const e = 1 - Math.pow(1 - k, 2);
      const rr2 = c.rad * (0.72 + 0.30 * e), ll = c.len * (0.72 + 0.34 * e);
      c.mesh.position.set(c.x, c.y, c.z - ll * 0.5 - 0.05 * e);
      c.mesh.scale.set(rr2 * c.wx, rr2 * c.wy, ll);
      c.mat.opacity = c.op * Math.pow(1 - k, 1.25) * (k < 0.16 ? k / 0.16 : 1);
    }
    for (let i = 0; i < FX.shockStreak.length; i++) {
      const s = FX.shockStreak[i]; if (!s.on) continue;
      s.t += dt; const k = s.t / s.dur;
      if (k >= 1) { s.on = false; s.mesh.visible = false; s.mat.opacity = 0; continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      s.mesh.position.set(s.x, s.y, s.z);
      s.mesh.rotation.z = s.rot;
      s.mesh.scale.set(s.wid * (1 - k * 0.55), s.len * (0.65 + 0.55 * k), 1);
      s.mat.opacity = s.op * Math.pow(1 - k, 1.35) * (k < 0.14 ? k / 0.14 : 1);
    }
  }

  /* ================================================================================================
     PER-FRAME HOOK (runs after part_14's physics hook: sees post-collision velocities)
     ================================================================================================ */
  frameHooks.push(function fx21Frame(dt) {
    if (!FX.built) build();
    const d = dt > 0.08 ? 0.08 : (dt > 0 ? dt : 0);
    updateSlots(d);
    netFlush();

    // camera forward (world + horizontal unit) for picking / tracing
    camera.getWorldDirection(TMPV);
    FXH.fx = TMPV.x; FXH.fy = TMPV.y; FXH.fz = TMPV.z;
    const fh = Math.hypot(TMPV.x, TMPV.z) || 1e-4;
    FXH.hx = TMPV.x / fh; FXH.hz = TMPV.z / fh;

    /* ---------- (a) dodge-roll scuffs: local player + remote humans (rising edge of roll state) ---------- */
    const rolling = MOVE.rollT > 0;
    if (rolling && !ST.wasRoll) {
      let dx = MOVE.rollDirX, dz = MOVE.rollDirZ;
      if (dx * dx + dz * dz < 0.01) { dx = -Math.sin(player.yaw); dz = -Math.cos(player.yaw); }
      spawnScuff(player.x, player.z, dx, dz, true);
    }
    ST.wasRoll = rolling;
    if (MP && MP.remotes && MP.remotes.size) MP.remotes.forEach(checkRemoteRoll);

    /* ---------- (b1) wall impact mark when the player is slammed into a wall (knockback / roll) ---------- */
    const pSp = Math.hypot(player.vx, player.vz);
    if (playing && !seated && ST.pSp > 2.3 && pSp < ST.pSp - 1.1 && pSp < 1.6 && totalT - ST.lastWallT > 0.35) {
      // probe at chest height so only real walls / tall obstacles count (not the bed or the cart)
      if (probeWallAt(player.x, player.z, player.y + 1.25, player.radius + 0.03, 0.10, PR) && PR.top >= 1.45) {
        ST.lastWallT = totalT;
        const spin = ((PR.px * 13.7 + PR.pz * 7.9) % 1) * 0.7 - 0.35;
        const wy = Math.min(player.y + 1.18, PR.top - 0.06);
        if (wy > 0.3) {
          spawnWall(PR.px, wy, PR.pz, PR.nx, PR.nz, 0.32 + Math.min(0.14, (ST.pSp - pSp) * 0.03), spin, true);
          const P26 = (typeof window !== 'undefined') ? window.__polish26 : null;
          if (P26) {
            if (P26.sparks) P26.sparks(PR.px + PR.nx * 0.04, wy, PR.pz + PR.nz * 0.04, PR.nx, PR.nz, 7, 2.3, 0xffd8a0, false);
            if (P26.dust) P26.dust(PR.px + PR.nx * 0.06, wy, PR.pz + PR.nz * 0.06, 3, 1.4, 0.1, 0.38, 0.36, 0.2, 0xd8ccb8);
          }
        }
      }
    }
    ST.pSp = pSp;

    /* ---------- (b2/c) prop impacts: wall marks + bottle-smash puddles ---------- */
    const P = window.__props;
    if (P && P.list && ST.pvx && ST.pvx.length === P.list.length) {
      const list = P.list, n = list.length;
      for (let i = 0; i < n; i++) {
        const p = list[i];
        if (ST.pCool[i] > 0) ST.pCool[i] -= d;
        if (p.held || p.heldBy) { ST.pvx[i] = 0; ST.pvy[i] = 0; ST.pvz[i] = 0; continue; }
        const pvx = ST.pvx[i], pvy = ST.pvy[i], pvz = ST.pvz[i];
        const prevSp = Math.sqrt(pvx * pvx + pvz * pvz);
        const nowSp = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
        const vdecel = Math.abs(pvy) - Math.abs(p.vy);
        ST.pvx[i] = p.vx; ST.pvy[i] = p.vy; ST.pvz[i] = p.vz;
        if (p.age < 0.12 || ST.pCool[i] > 0) continue;        // ignore throw impulses (speed-up) and cooldown
        const decel = prevSp - nowSp;                          // impact = rapid deceleration only (bounce / hit)
        if (decel < 1.3 && vdecel < 1.8) continue;
        ST.pCool[i] = 1.4;
        const py = p.y + (p.hy || 0.1);
        if (decel > 1.3 && totalT - ST.lastWallT > 0.08 && probeWallAt(p.x, p.z, p.y + 0.05, p.rad2 + 0.02, 0.09, PR) && PR.top >= 0.35) {
          const wy = Math.min(py, PR.top - 0.05);
          if (wy >= 0.18) {
            ST.lastWallT = totalT;
            const spin = ((PR.px * 9.1 + PR.pz * 5.3) % 1) * 0.7 - 0.35;
            spawnWall(PR.px, clamp(wy, 0.18, 2.25), PR.pz, PR.nx, PR.nz,
              0.24 + Math.min(0.16, decel * 0.03), spin, true);
            const P26 = (typeof window !== 'undefined') ? window.__polish26 : null;
            if (P26) {
              const wcy = clamp(wy, 0.18, 2.25);
              if (P26.sparks) P26.sparks(PR.px + PR.nx * 0.04, wcy, PR.pz + PR.nz * 0.04, PR.nx, PR.nz, 4, 1.9, 0xffd8a0, false);
              if (P26.dust) P26.dust(PR.px + PR.nx * 0.05, wcy, PR.pz + PR.nz * 0.05, 2, 1.1, 0.08, 0.32, 0.34, 0.16, 0xd8ccb8);
            }
          }
        }
        if (p.kind === 'bottle' && totalT - ST.lastPudT > 0.12) {
          ST.lastPudT = totalT;
          spawnPuddle(p.x, p.z, 0.42 + Math.min(0.18, (decel + Math.max(0, vdecel)) * 0.025), true);
        }
      }
    }

    /* ---------- throw targeting: reticle + opponent rim highlight; chevron target ---------- */
    const F = (typeof FIGHT !== 'undefined') ? FIGHT : null;
    const alive = playing && !(F && (F.dead || F.downed));
    const roundOver = !!(F && F.round && F.round.st === 'ended');
    const carrying = alive && !roundOver && typeof window.__carryK === 'number' && window.__carryK > 0.5;

    PICK.nearR = null; PICK.nearD = 1e9; PICK.rimR = null; PICK.rimD = 1e9;
    if (alive && MP && MP.remotes && MP.remotes.size) MP.remotes.forEach(pickRemote);

    // floor reticle at the predicted landing spot
    if (carrying) traceThrow();
    ST.retK += ((carrying ? 1 : 0) - ST.retK) * (1 - Math.exp(-d * 14));
    const RET = FX.reticle;
    if (ST.retK < 0.015) {
      if (RET.mesh.visible) { RET.mesh.visible = false; RET.mat.opacity = 0; }
    } else {
      const pulse = 0.5 + 0.5 * Math.sin(totalT * 6.4);
      RET.mesh.visible = true;
      RET.mesh.position.set(ST.landX, ST.landY + 0.014, ST.landZ);
      RET.mesh.rotation.set(-Math.PI / 2, 0, totalT * 0.55);
      const sc = 0.52 + 0.03 * pulse;
      RET.mesh.scale.set(sc, sc, 1);
      RET.mat.opacity = ST.retK * (0.34 + 0.16 * pulse);
    }

    // soft rim highlight (floor ring + additive halo) on the nearest opponent in front
    const wantRim = carrying && PICK.rimR;
    ST.rimK += ((wantRim ? 1 : 0) - ST.rimK) * (1 - Math.exp(-d * 12));
    const RR = FX.rimRing, RH = FX.rimHalo;
    if (ST.rimK < 0.015 || !wantRim) {
      if (RR.mesh.visible) { RR.mesh.visible = false; RR.mat.opacity = 0; }
      if (RH.mesh.visible) { RH.mesh.visible = false; RH.mat.opacity = 0; }
    } else {
      const r = PICK.rimR, c = r.cur;
      const dx = c.x - player.x, dz = c.z - player.z, dist = Math.sqrt(PICK.rimD) || 1e-3;
      const aim = clamp((dx * FXH.hx + dz * FXH.hz) / dist, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(totalT * 5.2);
      RR.mesh.visible = true;
      RR.mesh.position.set(c.x, supportAt(c.x, c.z) + 0.013, c.z);
      RR.mesh.rotation.set(-Math.PI / 2, 0, -totalT * 0.4);
      const rs = 0.78 + 0.16 * aim + 0.03 * pulse;
      RR.mesh.scale.set(rs, rs, 1);
      RR.mat.opacity = ST.rimK * (0.26 + 0.30 * aim + 0.08 * pulse);
      RH.mesh.visible = true;
      RH.mesh.position.set(c.x, c.y + (c.se > 0.5 ? 0.72 : (c.cr > 0.5 ? 0.70 : 1.12)), c.z);
      RH.mesh.quaternion.copy(camera.quaternion);
      const hs = 1.0 + 0.22 * aim;
      RH.mesh.scale.set(hs, hs, 1);
      RH.mat.opacity = ST.rimK * (0.05 + 0.13 * aim) * (0.8 + 0.2 * pulse);
    }

    updateChevron(alive && !roundOver);
    updateSlash();
    updateShock(d);
  });

  /* ================================================================================================
     WRAPPERS: MP extra messages + round-reset / reset entry points (same pattern as part_15/19)
     ================================================================================================ */
  (function wrapExtra() {
    const prev = (typeof handleExtraMsg === 'function') ? handleExtraMsg : null;
    handleExtraMsg = function (d) {
      if (d && typeof d === 'object' && d.t === 'p21') return onP21Msg(d);
      return prev ? prev(d) : false;
    };
  })();
  (function wrapResets() {
    if (typeof applyRound === 'function') {
      const prev = applyRound;
      applyRound = function (msg) {
        try { if (msg && (msg.st === 'countdown' || msg.st === 'idle' || msg.st === 'free')) clearAll(); } catch (e) { }
        return prev.apply(this, arguments);
      };
    }
    if (typeof resetPlayer === 'function') {
      const prev = resetPlayer;
      resetPlayer = function () { clearAll(); return prev.apply(this, arguments); };
    }
    // __room.resetPlayer captured the original function reference at part_03 load -> wrap the exposed handle too
    try {
      if (window.__room && typeof window.__room.resetPlayer === 'function') {
        const prevR = window.__room.resetPlayer;
        window.__room.resetPlayer = function () { clearAll(); return prevR.apply(this, arguments); };
      }
    } catch (e) { }
    if (typeof mpLeave === 'function') {
      const prev = mpLeave;
      mpLeave = function () { clearAll(); return prev.apply(this, arguments); };
    }
    try {
      if (window.__props && typeof window.__props.reset === 'function') {
        const prev = window.__props.reset;
        window.__props.reset = function () { clearAll(); return prev.apply(this, arguments); };
      }
    } catch (e) { }
  })();

  /* ================================================================================================
     PREWARM TASK: build pool/textures/meshes/DOM during the loader; show() puts one of each decal kind
     + reticle + rim visuals in front of the camera for one warm frame so textures upload & programs compile.
     ================================================================================================ */
  (function registerFx21Prewarm() {
    if (typeof window === 'undefined') return;
    (window.__prewarm = window.__prewarm || []).push({
      run: function () {
        try { build(); } catch (e) { }
      },
      show: function () {
        try {
          if (!FX.built) return;
          const f = TMPV.set(0, 0, -1).applyQuaternion(camera.quaternion);
          const ox = camera.position.x + f.x * 1.5, oz = camera.position.z + f.z * 1.5;
          const fy = supportAt(ox, oz);
          for (let i = 0; i < 3; i++) {
            const idx = DECAL_N - 1 - i;                    // last slots: unlikely to be in use during prewarm
            const s = slots[idx]; if (s.state !== 0) continue;
            const nx = i === K_WALL ? -f.x : 0, nz = i === K_WALL ? -f.z : 0;
            applySlot(s, i, ox + (i - 1) * 0.42, fy + (i === K_WALL ? 1.15 : 0.02), oz + (i === K_WALL ? -0.25 : 0), nx, nz, 0.44, 0, 0.6);
            s.mat.opacity = 0.6; s.op = 0.6;
            FX.warmSlots[i] = idx;
          }
          const RET = FX.reticle, RR = FX.rimRing, RH = FX.rimHalo;
          RET.mesh.visible = true; RET.mesh.position.set(ox, fy + 0.05, oz + 0.35); RET.mesh.scale.set(0.5, 0.5, 1); RET.mesh.rotation.set(-Math.PI / 2, 0, 0); RET.mat.opacity = 0.5;
          RR.mesh.visible = true; RR.mesh.position.set(ox + 0.35, fy + 0.05, oz); RR.mesh.scale.set(0.8, 0.8, 1); RR.mesh.rotation.set(-Math.PI / 2, 0, 0); RR.mat.opacity = 0.5;
          RH.mesh.visible = true; RH.mesh.position.set(ox + 0.35, fy + 1.1, oz); RH.mesh.quaternion.copy(camera.quaternion); RH.mesh.scale.set(1, 1, 1); RH.mat.opacity = 0.3;
          FX.warmRet = true; FX.warmRim = true;
          if (FX.slash) {
            FX.slash.visible = true; FX.slash.position.set(0.22, -0.16, -1.0); FX.slash.rotation.set(0, 0, 0.4);
            FX.slash.scale.set(1.6, 1.0, 1); FX.slashMat.color.setHex(0xffd9a0); FX.slashMat.opacity = 0.8;
            FX.warmSlash = true;
          }
          if (FX.shockRing.length) {
            const r = FX.shockRing[0]; r.mesh.visible = true; r.mesh.position.set(0.16, -0.14, -0.62); r.mesh.scale.set(0.5, 0.5, 1); r.mesh.rotation.set(0, 0, 0.2); r.mat.opacity = 0.35;
            const c = FX.shockCone[0]; c.mesh.visible = true; c.mesh.position.set(0.16, -0.14, -0.82); c.mesh.scale.set(0.22, 0.22, 0.5); c.mat.opacity = 0.08;
            const s = FX.shockStreak[0]; s.mesh.visible = true; s.mesh.position.set(0.2, -0.12, -0.66); s.mesh.scale.set(0.014, 0.15, 1); s.mesh.rotation.set(0, 0, 0.4); s.mat.opacity = 0.2;
            FX.warmShock = true;
          }
        } catch (e) { }
      },
      hide: function () {
        try {
          for (let i = 0; i < 3; i++) {
            const idx = FX.warmSlots[i]; if (idx < 0) continue;
            const s = slots[idx];
            s.state = 0; s.hasPending = false; s.op = 0; s.mat.opacity = 0; s.mesh.visible = false;
            FX.warmSlots[i] = -1;
          }
          if (FX.warmRet) { FX.reticle.mesh.visible = false; FX.reticle.mat.opacity = 0; FX.warmRet = false; }
          if (FX.warmRim) {
            FX.rimRing.mesh.visible = false; FX.rimRing.mat.opacity = 0;
            FX.rimHalo.mesh.visible = false; FX.rimHalo.mat.opacity = 0; FX.warmRim = false;
          }
          if (FX.warmSlash) { FX.slash.visible = false; FX.slashMat.opacity = 0; FX.warmSlash = false; }
          if (FX.warmShock) {
            for (let i = 0; i < FX.shockRing.length; i++) { const r = FX.shockRing[i]; r.on = false; r.mesh.visible = false; r.mat.opacity = 0; }
            for (let i = 0; i < FX.shockCone.length; i++) { const c = FX.shockCone[i]; c.on = false; c.mesh.visible = false; c.mat.opacity = 0; }
            for (let i = 0; i < FX.shockStreak.length; i++) { const s = FX.shockStreak[i]; s.on = false; s.mesh.visible = false; s.mat.opacity = 0; }
            FX.warmShock = false;
          }
        } catch (e) { }
      }
    });
  })();

  /* ================================================================================================
     PUBLIC TEST API
     ================================================================================================ */
  window.__fx21 = {
    built: () => FX.built,
    state: () => {
      let live = 0, fading = 0; const decals = [];
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (s.state === 0) continue;
        if (s.state === 1) live++; else fading++;
        decals.push({ kind: s.kind, x: +s.mesh.position.x.toFixed(2), y: +s.mesh.position.y.toFixed(3), z: +s.mesh.position.z.toFixed(2), op: +s.mat.opacity.toFixed(2), st: s.state });
      }
      let shockRingOn = 0, shockConeOn = 0, shockStreakOn = 0;
      for (let i = 0; i < FX.shockRing.length; i++) if (FX.shockRing[i].on) shockRingOn++;
      for (let i = 0; i < FX.shockCone.length; i++) if (FX.shockCone[i].on) shockConeOn++;
      for (let i = 0; i < FX.shockStreak.length; i++) if (FX.shockStreak[i].on) shockStreakOn++;
      return {
        built: FX.built, pool: DECAL_N, live, fading, decals,
        reticle: { visible: FX.reticle.mesh.visible, x: +ST.landX.toFixed(2), y: +ST.landY.toFixed(2), z: +ST.landZ.toFixed(2), k: +ST.retK.toFixed(2), opacity: +FX.reticle.mat.opacity.toFixed(2) },
        rim: { visible: FX.rimRing.mesh.visible, k: +ST.rimK.toFixed(2), opacity: +FX.rimRing.mat.opacity.toFixed(2), hasTarget: !!PICK.rimR },
        chev: { on: ST.chevOn, x: ST.chevPx, y: ST.chevPy, rot: ST.chevRot, el: !!FX.chev, target: !!PICK.nearR },
        slash: { on: !!ST.slashOn, visible: !!(FX.slash && FX.slash.visible), opacity: FX.slashMat ? +FX.slashMat.opacity.toFixed(2) : 0 },
        shock: { armed: !!ST.shockArmed, rings: shockRingOn, cones: shockConeOn, streaks: shockStreakOn },
        carrying: typeof window.__carryK === 'number' ? window.__carryK : 0
      };
    },
    // deterministic spawn helpers for tests
    testRoll: () => { if (!FX.built) build(); spawnScuff(player.x, player.z, -Math.sin(player.yaw), -Math.cos(player.yaw), false); },
    testWall: () => {
      if (!FX.built) build();
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      for (let dd = 0.3; dd <= 3.2; dd += 0.15) {
        if (probeWallAt(player.x + fx * dd, player.z + fz * dd, player.y + 1.25, 0.05, 0.14, PR) && PR.top >= 1.45) {
          spawnWall(PR.px, Math.min(1.2, PR.top - 0.06), PR.pz, PR.nx, PR.nz, 0.34, 0, false); return true;
        }
      }
      return false;
    },
    testPuddle: () => {
      if (!FX.built) build();
      const x = player.x - Math.sin(player.yaw) * 1.0, z = player.z - Math.cos(player.yaw) * 1.0;
      spawnPuddle(x, z, 0.5, false); return true;
    },
    clear: clearAll,
    // feed a relayed packet through the shared handleExtraMsg wrapper chain (same call onFightMsg makes)
    dispatch: (d) => handleExtraMsg(d)
  };
})();
