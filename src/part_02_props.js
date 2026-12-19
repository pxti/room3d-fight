/* ================= FURNITURE & PROPS ================= */

const BOTTLE_PROPS = [];
const BOOMBOX = { group: null, led: null, ledMat: null };
const LED_REMOTE = { lx: 0, ly: 0, lz: 0, wx: 0, wy: 0, wz: 0, g: null };
try { window.__ledRemote = LED_REMOTE; } catch (e) { }

/* ================= P2 SURFACE KIT (phase-2 polish) =================
   Shared clean procedural detail maps + calibrated material families (one cached instance per
   family/key, so repeated props merge in part_08) + shared static contact-shadow decals. */
const P2 = (() => {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const lin = (c, rx = 1, ry = 1) => {
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.LinearEncoding;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
    t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
  };
  // calm twill weave bump (low contrast, tileable 8px over/under threads) — shared by all fabric families
  const weaveB = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) for (let x = 0; x < 128; x += 8) {
      const on = (((x >> 3) + (y >> 3)) & 1) === 0;
      g.fillStyle = on ? '#8c8c8c' : '#747474'; g.fillRect(x, y, 8, 8);
      g.fillStyle = on ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.10)'; g.fillRect(x, y, 8, 3);
      g.fillStyle = on ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.06)'; g.fillRect(x + 3, y, 2, 8);
    }
    return lin(c, 6, 6);
  })();
  // brushed-metal roughness map (G channel, horizontal low-contrast streaks)
  const brush = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.fillStyle = 'rgb(88,88,88)'; g.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 900; k++) {
      const y = rr(0, 256), v = Math.floor(rr(60, 116));
      g.fillStyle = `rgba(${v},${v},${v},${rr(0.25, 0.6).toFixed(2)})`; g.fillRect(0, y, 256, rr(0.5, 1.5));
    }
    for (let k = 0; k < 1600; k++) { // fine hairline scratches along the brush direction
      const y = rr(0, 256), x = rr(0, 256), v = Math.floor(rr(104, 132));
      g.fillStyle = `rgba(${v},${v},${v},${rr(0.06, 0.2).toFixed(2)})`; g.fillRect(x, y, rr(6, 60), 0.7);
    }
    return lin(c, 1, 3);
  })();
  /* PIL-authored interior texture set (textures/fr_*): colour maps sRGB, detail maps linear.
     Missing files fall back to the procedural maps so the build never depends on them. */
  const tex2 = (name, rx = 1, ry = 1, isLin = false) => {
    if (!window.TEX || !window.TEX[name]) return null;
    const t = imgTex(name);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
    t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    if (isLin) t.encoding = THREE.LinearEncoding;
    return t;
  };
  const rep = (t, rx, ry, rot = 0) => { if (!t) return null; const c = t.clone(); c.needsUpdate = true; c.repeat.set(rx, ry); if (rot) { c.rotation = rot; c.center.set(0.5, 0.5); } return c; };
  const T = {
    oak: tex2('fr_oak', 1.4, 1.4), oakB: tex2('fr_oak_b', 1.4, 1.4, true), oakR: tex2('fr_oak_r', 1.4, 1.4, true),
    wardrobe: tex2('fr_wardrobe', 1, 1),
    linen: tex2('fr_linen', 5, 5), linenB: tex2('fr_linen_b', 5, 5, true),
    velvet: tex2('fr_velvet', 4, 4), velvetB: tex2('fr_velvet_b', 4, 4, true),
    knit: tex2('fr_knit', 7, 7),
    leatherB: tex2('fr_leather', 3, 3, true),
    terry: tex2('fr_terry', 6, 6), terryB: tex2('fr_terry_b', 6, 6, true),
    rug: tex2('fr_rug', 0.65, 0.65),
    subway: tex2('fr_subway', 1, 1), subwayB: tex2('fr_subway_b', 1, 1, true), subwayR: tex2('fr_subway_r', 1, 1, true),
  };
  // one cached material instance per family|key
  const cache = new Map();
  const M = (key, o) => {
    let x = cache.get(key);
    if (!x) { x = mat(o); x.name = 'p2:' + key; cache.set(key, x); }
    return x;
  };
  // soft matte fabric — effective roughness 0.88-0.97 from weaveORM, calm weave bump, soft AO
  // NOTE: no default linen colour map (it tinted/patterned every fabric); only weave bump + soft AO. Explicit maps per prop.
  const fabric = (k, color, o = {}) => M('fab|' + k, Object.assign({ color, roughness: 1, metalness: 0, bumpMap: T.linenB || weaveB, bumpScale: 0.0028, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.45 }, o));
  // coated leather / vinyl — semi-matte with fine grain
  const leather = (k, color, o = {}) => M('lea|' + k, Object.assign({ color, roughness: 0.52, metalness: 0.02, bumpMap: T.leatherB || fabricBump, bumpScale: 0.0028 }, o));
  // varnished wood — satin, roughness 0.59-0.75 from woodORM, wood-grain map + bump
  const wood = (k, color, o = {}) => M('wd|' + k, Object.assign({ color, roughness: 1, metalness: 0, map: T.oak || woodGrainTex, bumpMap: T.oakB || woodBump, bumpScale: 0.0018, roughnessMap: T.oakR || woodORM, aoMap: woodORM, aoMapIntensity: 0.35 }, o));
  // painted wood / trim — matte-satin 0.62-0.70 with subtle grain bump only (no colour shift)
  const paint = (k, color, o = {}) => M('pt|' + k, Object.assign({ color, roughness: 0.66, metalness: 0, bumpMap: woodBump, bumpScale: 0.0025 }, o));
  // laminate / lacquer — 0.42-0.55 with very subtle surface bump
  const lam = (k, color, o = {}) => M('lm|' + k, Object.assign({ color, roughness: 0.48, metalness: 0.02, bumpMap: weaveB, bumpScale: 0.0016 }, o));
  // moulded plastic — 0.38-0.52
  const plastic = (k, color, o = {}) => M('pl|' + k, Object.assign({ color, roughness: 0.46, metalness: 0, bumpMap: weaveB, bumpScale: 0.0012 }, o));
  // bare / brushed metal — metalness 0.85-0.96, roughness 0.25-0.41 from brush map
  const metal = (k, color, o = {}) => M('mt|' + k, Object.assign({ color, metalness: 0.9, roughness: 1, roughnessMap: brush }, o));
  const chrome = (k = 'chrome', o = {}) => M('mt|chr:' + k, Object.assign({ color: 0xd8dce4, metalness: 0.96, roughness: 0.16 }, o));
  // rubber / foam / felt
  const rubber = (k, color = 0x131316, o = {}) => M('rb|' + k, Object.assign({ color, roughness: 0.96, metalness: 0, bumpMap: weaveB, bumpScale: 0.002 }, o));
  // tinted glass panel (clear panes use part_01 glassM)
  const glassPanel = (k, color, opacity = 0.55) => M('gl|' + k, { color, roughness: 0.06, metalness: 0.3, transparent: true, opacity });
  // contact decals: one shared plane geometry + shared opacity tiers (static, no per-frame cost)
  const decalGeo = new THREE.PlaneGeometry(1, 1);
  const mkSoft = (op) => new THREE.MeshBasicMaterial({ map: shadowBlobTex, color: 0x000000, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, fog: false });
  const softMats = [mkSoft(0.92), mkSoft(0.78), mkSoft(0.62), mkSoft(0.46)];
  const wallShadowMat = mkSoft(0.6);
  const tierOf = (op) => op >= 0.58 ? 0 : op >= 0.5 ? 1 : op >= 0.42 ? 2 : 3;
  const soft = (w, d, x, z, op = 0.5, y = 0.0036, parent = scene, rot = 0) => {
    const m = new THREE.Mesh(decalGeo, softMats[tierOf(op)]);
    m.position.set(x, y, z); m.scale.set(w, d, 1);
    m.rotation.x = -Math.PI / 2; m.rotation.z = rot;
    m.renderOrder = 2; m.castShadow = false; m.receiveShadow = false;
    parent.add(m); return m;
  };
  const wallShadow = (w, h, x, y, z, o = {}) => mesh(new THREE.PlaneGeometry(w, h), wallShadowMat, x, y, z, Object.assign({ cast: false, recv: false }, o));
  return { weaveB, brush, woodBump, T, rep, tex2, M, fabric, leather, wood, paint, lam, plastic, metal, chrome, rubber, glassPanel, soft, wallShadow, wallShadowMat };
})();
const P2_ZERO_LAB = canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#d5281e'; c.fillRect(0, 0, w, 14); c.fillStyle = '#20242c'; c.font = 'bold 30px Arial'; c.textAlign = 'center'; c.fillText('ZERO', w / 2, 50); });

/* ---------- small reusable builders ---------- */
function zeroBottle(x, y, z, s = 1, parent = scene) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); parent.add(g);
  const body = P2.plastic('bottlebody', 0xdfe9ee, { roughness: 0.14, transparent: true, opacity: 0.62 });
  mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.17, 14), body, 0, 0.085, 0, { parent: g });
  mesh(new THREE.CylinderGeometry(0.016, 0.03, 0.035, 12), body, 0, 0.187, 0, { parent: g });
  cyl(0.017, 0.017, 0.03, P2.plastic('bottlecap', 0xd5281e, { roughness: 0.45 }), 0, 0.218, 0, { parent: g });
  mesh(new THREE.CylinderGeometry(0.0345, 0.0355, 0.07, 14, 1, true), P2.M('bottlelabel', { map: P2_ZERO_LAB, roughness: 0.5, bumpMap: P2.weaveB, bumpScale: 0.001, aoMap: null }), 0, 0.10, 0, { parent: g, cast: false });
  BOTTLE_PROPS.push(g);
  return g;
}

/* handheld LED-strip controller remote: white slim body, dark button field, labeled ON/OFF, R/G/B/W/FLASH
   colour dots + mode buttons (matches mirrored reference photo 9). Parent is either scene or a room group. */
function buildLedRemote(x, y, z, ry, parent) {
  const g = new THREE.Group(); g.name = 'ledStripRemote';
  g.position.set(x, y, z); g.rotation.y = ry || 0; (parent || scene).add(g);
  const bodyM = P2.plastic('ledremotebody', 0xf3f1ec, { roughness: 0.38 });
  const fieldM = P2.lam('ledremotefield', 0x17181d, { roughness: 0.42, metalness: 0.08 });
  const W = 0.052, H = 0.016, L = 0.172;
  rbox(W, H, L, 0.011, bodyM, 0, H / 2, 0, { parent: g, cast: true });
  // slim dark button field patch on top
  rbox(0.041, 0.002, 0.134, 0.006, fieldM, 0, H + 0.0008, 0.008, { parent: g, cast: false });
  // printed face artwork (crisp labels + coloured dots) laid into the field
  const faceTex = canvasTex(168, 512, (c, w, h) => {
    c.fillStyle = '#17181d'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2a2c33'; c.beginPath(); c.roundRect(10, 8, w - 20, 38, 8); c.fill();
    c.fillStyle = '#f2f4f8'; c.font = '900 24px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LED STRIP', w / 2, 28);
    // ON / OFF pill buttons
    const pill = (px, py, pw, ph, txt, bg, fg) => {
      c.fillStyle = bg; c.beginPath(); c.roundRect(px, py, pw, ph, ph / 2); c.fill();
      c.fillStyle = fg; c.font = '900 19px Arial'; c.fillText(txt, px + pw / 2, py + ph / 2 + 1);
    };
    pill(16, 62, 62, 42, 'ON', '#f2f2f2', '#14151a');
    pill(90, 62, 62, 42, 'OFF', '#2d3038', '#e8ebf0');
    // colour buttons R G B W + FLASH
    const dots = [['R', '#ff3a2e', 16, 132], ['G', '#35d05a', 50, 132], ['B', '#3b7cff', 84, 132], ['W', '#f4f6ff', 118, 132]];
    for (const [ch, col, dx, dy] of dots) {
      c.fillStyle = col; c.beginPath(); c.arc(dx + 10, dy + 14, 14, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#f2f4f8'; c.font = '900 20px Arial'; c.fillText(ch, dx + 10, dy + 46);
    }
    pill(42, 196, 86, 38, 'FLASH', '#e0b03c', '#1a1408');
    // dimmer / mode rows
    pill(16, 252, 62, 36, '− DIM', '#2d3038', '#e8ebf0');
    pill(90, 252, 62, 36, '+ DIM', '#2d3038', '#e8ebf0');
    c.fillStyle = '#9aa0ad'; c.font = '700 15px Arial'; c.fillText('MODE', w / 2, 316);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = i === 0 ? '#6fe08a' : '#2d3038'; c.beginPath(); c.roundRect(14 + i * 36, 334, 30, 28, 6); c.fill();
      c.fillStyle = '#f2f4f8'; c.font = '800 14px Arial'; c.fillText(String(i + 1), 29 + i * 36, 349);
    }
    // brightness / speed bar
    c.fillStyle = '#2d3038'; c.beginPath(); c.roundRect(16, 386, w - 32, 14, 7); c.fill();
    c.fillStyle = '#6f7684'; c.beginPath(); c.roundRect(16, 386, 84, 14, 7); c.fill();
    c.fillStyle = '#9aa0ad'; c.font = '700 14px Arial'; c.fillText('SPEED', w / 2, 420);
    for (let i = 0; i < 8; i++) { c.fillStyle = i < 5 ? '#e0b03c' : '#2d3038'; c.beginPath(); c.arc(20 + i * 18, 446, 5.5, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#b9bdc7'; c.font = '700 13px Arial'; c.fillText('IR · 24 KEY', w / 2, 482);
  });
  plane(0.037, 0.129, P2.M('ledremoteface', { map: faceTex, roughness: 0.5, metalness: 0.04, emissive: 0xffffff, emissiveMap: faceTex, emissiveIntensity: 0.08 }), 0, H + 0.0021, 0.008, { rx: -Math.PI / 2, parent: g, cast: false });
  // tiny physical relief buttons (ON/OFF, colour row, mode row) so the remote reads as a real 3D controller
  const btnWhite = P2.plastic('ledbtnwhite', 0xf2f0ea, { roughness: 0.4 });
  const btnDark = P2.rubber('ledbtndark', 0x2a2c33, { roughness: 0.7 });
  rbox(0.011, 0.0025, 0.008, 0.002, btnWhite, -0.008, H + 0.0026, -0.036, { parent: g, cast: false });
  rbox(0.011, 0.0025, 0.008, 0.002, btnDark, 0.009, H + 0.0026, -0.036, { parent: g, cast: false });
  const colBtns = [[0xff3a2e, -0.0128], [0x35d05a, -0.0053], [0x3b7cff, 0.0022], [0xf4f6ff, 0.0097]];
  for (const [col, dx] of colBtns) cyl(0.0040, 0.0040, 0.0022, P2.plastic('ledbtn' + col, col, { roughness: 0.45, emissive: col, emissiveIntensity: 0.22 }), dx, H + 0.0022, -0.0195, { parent: g, seg: 12, cast: false });
  rbox(0.010, 0.0024, 0.0065, 0.0018, P2.plastic('ledbtnflash', 0xe0b03c, { roughness: 0.5 }), 0.0004, H + 0.0024, -0.0023, { parent: g, cast: false });
  for (let i = 0; i < 4; i++) rbox(0.007, 0.0022, 0.006, 0.0015, i === 0 ? P2.plastic('ledbtnmode', 0x6fe08a, { roughness: 0.5 }) : btnDark, -0.0121 + i * 0.0079, H + 0.0022, 0.031, { parent: g, cast: false });
  // small IR window at the tip
  sph(0.0035, P2.M('ledir', { color: 0x2a1212, roughness: 0.25, emissive: 0x220808, emissiveIntensity: 0.4 }), 0, H * 0.55, -0.087, { parent: g, cast: false, ws: 8, hs: 6 });
  LED_REMOTE.lx = x; LED_REMOTE.ly = y; LED_REMOTE.lz = z;
  LED_REMOTE.wx = x * WORLD_SCALE; LED_REMOTE.wy = (y + 0.012) * WORLD_SCALE; LED_REMOTE.wz = z * WORLD_SCALE;
  LED_REMOTE.g = g;
  return g;
}

/* ---------- BED (NE corner: dark frame, visible mattress edge, slate sheet, rumpled sage duvet, pillows) ---------- */
(() => {
  const frameM = P2.lam('bedframe', 0x161518, { roughness: 0.6 });
  const mattressM = P2.fabric('mattress', 0xd8d3c9);
  // jersey-knit sheet + duvet (fr_knit ribs), woven cotton throw, velvet accent pillow
  const knitTile = (rx, ry) => P2.rep(P2.T.knit, rx, ry);
  const sheetM = P2.fabric('sheet', 0x485c6b, knitTile(11, 15) ? { map: knitTile(11, 15), bumpScale: 0.0045 } : {});
  const duvetM = P2.fabric('duvet', 0x838d7e, { side: THREE.DoubleSide, map: knitTile(8, 12), bumpScale: 0.007 });
  const pipeM = P2.fabric('sheetpipe', 0x36495a, { bumpScale: 0.003 });
  const throwM = P2.fabric('bedthrow', 0xd6cdbc, { map: P2.rep(P2.T.linen, 9, 9), bumpScale: 0.005 });
  // recessed toe-kick plinth so the base reads as standing on the floor, not pasted onto it
  box(1.34, 0.055, 1.94, P2.rubber('plinth'), 1.08, 0.0275, -0.74, { cast: false });
  // bed base + visible mattress trim
  rbox(1.42, 0.24, 2.02, 0.03, frameM, 1.08, 0.14, -0.74);
  rbox(1.40, 0.15, 1.98, 0.04, mattressM, 1.07, 0.32, -0.74);
  // fitted slate-blue sheet with subtle crease ripples
  rbox(1.44, 0.14, 2.02, 0.045, sheetM, 1.07, 0.43, -0.74);
  // seamed sheet piping beads along the rounded top shoulder (inset 1.5 cm)
  for (const sx of [-1, 1]) cyl(0.008, 0.008, 1.95, pipeM, 1.07 + sx * 0.700, 0.495, -0.74, { rx: Math.PI / 2, seg: 8, cast: false });
  for (const sz of [-1, 1]) cyl(0.008, 0.008, 1.39, pipeM, 1.07, 0.495, -0.74 + sz * 0.985, { rz: Math.PI / 2, seg: 8, cast: false });
  const sg = new THREE.PlaneGeometry(1.40, 1.96, 24, 30); {
    const p = sg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const crease = Math.sin(x * 11 + y * 5) * 0.008 + Math.cos(x * 6 - y * 9) * 0.006;
      p.setZ(i, crease);
    }
    sg.computeVertexNormals();
  }
  mesh(sg, sheetM, 1.07, 0.502, -0.74, { rx: -Math.PI / 2, cast: false });
  // rumpled sage-green duvet pushed along the East wall side (matching photos 2 & 3)
  const dg = new THREE.PlaneGeometry(0.84, 1.56, 26, 24); {
    const p = dg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const bunch = 0.045 * Math.exp(-Math.pow((x - 0.12) * 3.1, 2));
      const fold = Math.sin(y * 9.5 + x * 6.0) * 0.032 + Math.sin(x * 13 - y * 4.2) * 0.026 + Math.cos(y * 4.5) * 0.022;
      p.setZ(i, Math.max(-0.01, bunch + fold));
    }
    dg.computeVertexNormals();
  }
  mesh(dg, duvetM, 1.38, 0.555, -0.50, { rx: -Math.PI / 2, rz: -0.06 });
  // duvet body underneath the rippled top so the cover has visible loft/thickness at its edges
  rbox(0.82, 0.038, 1.52, 0.014, duvetM, 1.34, 0.532, -0.50, { rz: -0.06, cast: false });
  // trailing duvet fold hanging down slightly near the foot/center
  const tailG = new THREE.PlaneGeometry(0.62, 0.44, 16, 12); {
    const p = tailG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      p.setZ(i, Math.sin(x * 14 + y * 8) * 0.024 + 0.02 * Math.cos(y * 6));
    }
    tailG.computeVertexNormals();
  }
  mesh(tailG, duvetM, 1.06, 0.54, -0.08, { rx: -Math.PI / 2, rz: 0.35 });
  // folded cream throw at the foot of the bed (two soft layers)
  rbox(0.92, 0.036, 0.32, 0.016, throwM, 1.02, 0.528, 0.12, { ry: -0.03, cast: false });
  rbox(0.86, 0.03, 0.26, 0.014, throwM, 1.00, 0.560, 0.10, { ry: 0.04, cast: false });
  // pillows: contrast welt/gusset layers peek out around the cushion bodies as seamed piping
  const pilA = P2.fabric('pillowA', 0x352e2a);
  const pilB = P2.fabric('pillowB', 0x8e8b7c, { map: P2.rep(P2.T.velvet, 3, 3), bumpMap: P2.rep(P2.T.velvetB, 3, 3), bumpScale: 0.006 });
  const welt = P2.fabric('pillowwelt', 0x26211e, { bumpScale: 0.003 });
  rbox(0.575, 0.152, 0.355, 0.074, welt, 0.90, 0.572, -1.56, { ry: 0.08, rx: 0.05 });
  rbox(0.56, 0.144, 0.34, 0.070, pilA, 0.90, 0.578, -1.56, { ry: 0.08, rx: 0.05 });
  rbox(0.475, 0.142, 0.375, 0.070, welt, 1.54, 0.572, -1.54, { ry: -0.18, rx: 0.04 });
  rbox(0.46, 0.134, 0.36, 0.066, pilB, 1.54, 0.578, -1.54, { ry: -0.18, rx: 0.04 });
  // detailed space-grey iPad lying face-down on the bed (back/camera bump/logo readable; dark glass rim peeks out below)
  (() => {
    const ip = new THREE.Group(); ip.name = 'bedIpad'; ip.position.set(0.62, 0.513, -1.36); ip.rotation.y = 0.42; ip.rotation.x = -0.025; scene.add(ip);
    // dark glass front + thin anodised bezel rim touching the sheet
    rbox(0.250, 0.0032, 0.178, 0.021, P2.lam('ipadglass', 0x090a0d, { roughness: 0.10, metalness: 0.28 }), 0, 0.0018, 0, { parent: ip, cast: false });
    // rounded aluminium unibody back (space grey, satin bead-blasted finish)
    const alu = P2.metal('ipadalu', 0x737b87, { roughness: 0.38, metalness: 0.78 });
    rbox(0.244, 0.0082, 0.172, 0.020, alu, 0, 0.0074, 0, { parent: ip });
    // rounded edge highlight + antenna bands (thin dark pinstripe inserts across the back)
    const edgeHi = P2.metal('ipadedge', 0x8b94a1, { roughness: 0.28, metalness: 0.86 });
    for (const sz of [-1, 1]) rbox(0.236, 0.0012, 0.006, 0.004, edgeHi, 0, 0.0118, sz * 0.082, { parent: ip, cast: false });
    // camera bump in the top-left corner of the back: rounded plateau, lens ring, glass, flash + mic
    const bumpM = P2.metal('ipadbump', 0x69717c, { roughness: 0.32, metalness: 0.82 });
    rbox(0.041, 0.0034, 0.041, 0.010, bumpM, -0.083, 0.0131, -0.054, { parent: ip });
    const lensRingM = P2.metal('ipadlensring', 0x434a54, { roughness: 0.22, metalness: 0.86 });
    cyl(0.013, 0.013, 0.0028, lensRingM, -0.091, 0.0158, -0.053, { parent: ip, seg: 20, cast: false });
    cyl(0.0105, 0.0105, 0.0026, new THREE.MeshPhysicalMaterial({ color: 0x101a2a, roughness: 0.05, metalness: 0.45, clearcoat: 1.0, clearcoatRoughness: 0.04 }), -0.091, 0.0161, -0.053, { parent: ip, seg: 20, cast: false });
    cyl(0.0042, 0.0042, 0.0016, new THREE.MeshStandardMaterial({ color: 0xfff0c8, roughness: 0.3, emissive: 0xffe2a0, emissiveIntensity: 0.35 }), -0.074, 0.0152, -0.066, { parent: ip, seg: 12, cast: false });
    cyl(0.0018, 0.0018, 0.0012, P2.lam('ipadmic', 0x1c1d22, { roughness: 0.4 }), -0.075, 0.0151, -0.047, { parent: ip, seg: 8, cast: false });
    // centred Apple-style logo (subtle mirror-grey silhouette on the back)
    const logoTex = canvasTex(128, 128, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.save(); c.translate(w / 2, h / 2 + 4);
      c.fillStyle = '#e8ebf0';
      // apple body silhouette from two bezier lobes + bottom taper
      c.beginPath();
      c.moveTo(0, -18);
      c.bezierCurveTo(-14, -34, -40, -26, -40, 4);
      c.bezierCurveTo(-40, 30, -22, 48, -8, 44);
      c.bezierCurveTo(-3, 42, 3, 42, 8, 44);
      c.bezierCurveTo(22, 48, 40, 30, 40, 4);
      c.bezierCurveTo(40, -26, 14, -34, 0, -18);
      c.closePath(); c.fill();
      // bite on the right
      c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(42, -4, 17, 0, Math.PI * 2); c.fill();
      c.globalCompositeOperation = 'source-over';
      // leaf
      c.save(); c.translate(8, -37); c.rotate(0.55); c.beginPath(); c.ellipse(0, 0, 15, 6, 0, 0, Math.PI * 2); c.fill(); c.restore();
      c.restore();
    });
    plane(0.036, 0.044, P2.M('ipadlogo', { map: logoTex, transparent: true, alphaTest: 0.08, roughness: 0.26, metalness: 0.72, color: 0xc8ced8 }), 0, 0.0118, 0.012, { rx: -Math.PI / 2, parent: ip, cast: false });
    // tiny smart-connector strip on the bottom edge
    rbox(0.036, 0.002, 0.004, 0.002, P2.lam('ipadconnector', 0x2a2c32, { roughness: 0.5 }), 0, 0.006, 0.086, { parent: ip, cast: false });
  })();
  // small white earbuds case beside the iPad
  rbox(0.055, 0.022, 0.044, 0.01, P2.plastic('earbuds', 0xf0eee8, { roughness: 0.4 }), 0.86, 0.518, -1.16, { ry: 0.25 });
  addCol(0.31, -1.78, 1.80, 0.36, 0.57);
})();

/* ---------- NIGHTSTAND CART + COMPACT BOOMBOX (window wall, west of bed) ---------- */
(() => {
  const g = new THREE.Group(); scene.add(g);
  const cx = 0.05, cz = -1.52, W = 0.50, D = 0.42, H = 0.68;
  const frameM = P2.lam('cartframe', 0x141418, { roughness: 0.44, metalness: 0.2 });
  const wireM = P2.metal('cartwire', 0x2c2d31);
  const tyreM = P2.rubber('caster');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = cx + sx * (W / 2 - 0.014), pz = cz + sz * (D / 2 - 0.014);
    cyl(0.010, 0.010, H - 0.03, frameM, px, H / 2 + 0.015, pz, { parent: g, seg: 10 });
    // swivel caster: dark rubber tyre + steel hub, sits on the floor
    cyl(0.019, 0.019, 0.016, tyreM, px, 0.020, pz, { rz: Math.PI / 2, parent: g, seg: 10, cast: false });
    cyl(0.007, 0.007, 0.019, steel, px, 0.020, pz, { rz: Math.PI / 2, parent: g, seg: 8, cast: false });
  }
  for (const y of [0.055, H * 0.52, H]) rbox(W + 0.008, 0.022, D + 0.008, 0.008, frameM, cx, y, cz, { parent: g });
  // wire basket rails around top + middle shelf (tray rims)
  for (const yy of [H + 0.045, H * 0.52 + 0.042]) for (const sz of [-1, 1]) box(W, 0.007, 0.007, wireM, cx, yy, cz + sz * (D / 2 - 0.01), { parent: g, cast: false });
  for (const yy of [H + 0.045, H * 0.52 + 0.042]) for (const sx of [-1, 1]) box(0.007, 0.007, D, wireM, cx + sx * (W / 2 - 0.01), yy, cz, { parent: g, cast: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.007, 0.045, 0.007, wireM, cx + sx * (W / 2 - 0.01), H + 0.022, cz + sz * (D / 2 - 0.01), { parent: g, cast: false });
  const ty = H + 0.011;
  zeroBottle(cx - 0.16, ty, cz - 0.11, 0.92, g);
  zeroBottle(cx + 0.16, ty, cz - 0.10, 0.88, g);
  cyl(0.026, 0.028, 0.15, P2.plastic('pumpbottle', 0xe9e7e1, { roughness: 0.36 }), cx + 0.18, ty + 0.075, cz + 0.10, { parent: g });  // pump bottle
  cyl(0.011, 0.011, 0.045, P2.plastic('pumpnozzle', 0xe9e7e1, { roughness: 0.36 }), cx + 0.18, ty + 0.17, cz + 0.10, { parent: g });
  box(0.22, 0.16, 0.26, P2.fabric('cartclutter', 0x1d1c20), cx - 0.05, 0.37, cz + 0.02, { parent: g, ry: 0.15 }); // shelf 2 clutter
  cyl(0.04, 0.04, 0.15, P2.plastic('cartcup', 0xdcdad4, { roughness: 0.4 }), cx - 0.13, 0.13, cz + 0.06, { parent: g });
  // two bottles standing on the floor beside cart
  zeroBottle(-0.14, 0, -1.08, 0.95); zeroBottle(-0.03, 0, -1.03, 0.9);

  // sleek interactive boombox on the nightstand cart (keeps E-BOOMBOX gameplay right by the bed)
  const B = new THREE.Group(); B.position.set(cx, ty + 0.095, cz - 0.01); B.scale.setScalar(0.68); scene.add(B); BOOMBOX.group = B;
  const bBody = P2.plastic('boombody', 0x1a1b21, { roughness: 0.4, metalness: 0.15 });
  const bPanel = P2.lam('boompanel', 0x2c303a, { roughness: 0.46 });
  const bGrille = P2.fabric('boomgrille', 0x08090c, { bumpScale: 0.004 });
  const bMetal = P2.metal('boommetal', 0x9aa0ac);
  const bOrange = P2.plastic('boomorange', 0xd65b24, { roughness: 0.38, metalness: 0.25 });
  const bLedMat = new THREE.MeshStandardMaterial({ color: 0x16354f, emissive: 0x2b8fff, emissiveIntensity: 0.09, roughness: 0.24, metalness: 0.2 });
  BOOMBOX.ledMat = bLedMat;
  rbox(0.50, 0.24, 0.14, 0.045, bBody, 0, 0, 0, { parent: B });
  // rubber feet so the unit sits on the shelf instead of hovering
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.016, 0.016, 0.012, P2.rubber('boomfoot'), sx * 0.19, -0.128, sz * 0.045, { parent: B, cast: false, seg: 8 });
  rbox(0.53, 0.032, 0.15, 0.018, bPanel, 0, 0.128, 0, { parent: B, cast: false });
  rbox(0.53, 0.028, 0.15, 0.018, bPanel, 0, -0.128, 0, { parent: B, cast: false });
  rbox(0.45, 0.198, 0.012, 0.024, bPanel, 0, 0, 0.071, { parent: B, cast: false });
  for (const sx of [-1, 1]) {
    const gx = sx * 0.148;
    mesh(new THREE.TorusGeometry(0.080, 0.012, 8, 24), bMetal, gx, 0.004, 0.082, { parent: B, cast: false });
    cyl(0.069, 0.069, 0.009, bGrille, gx, 0.004, 0.082, { rx: Math.PI / 2, parent: B, cast: false });
    // concentric speaker cone rings for a cleaner driver read
    for (const rr2 of [0.056, 0.042]) mesh(new THREE.TorusGeometry(rr2, 0.0035, 5, 20), bPanel, gx, 0.004, 0.078, { parent: B, cast: false });
    cyl(0.025, 0.038, 0.018, bPanel, gx, 0.004, 0.089, { rx: Math.PI / 2, parent: B, cast: false });
    cyl(0.011, 0.011, 0.02, bMetal, gx, 0.004, 0.095, { rx: Math.PI / 2, parent: B, cast: false });
  }
  rbox(0.15, 0.08, 0.014, 0.022, bGrille, 0, 0.018, 0.08, { parent: B, cast: false });
  for (const sx of [-1, 1]) mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 16), bMetal, sx * 0.036, 0.018, 0.089, { parent: B, cast: false });
  for (let i = 0; i < 4; i++) box(0.026, 0.022, 0.012, i === 2 ? bOrange : bMetal, -0.075 + i * 0.05, -0.076, 0.083, { parent: B, cast: false });
  box(0.18, 0.01, 0.005, bLedMat, 0, 0.094, 0.081, { parent: B, cast: false });
  // tiny orange power LED beside the display strip
  box(0.012, 0.008, 0.005, new THREE.MeshBasicMaterial({ color: 0xc47a30, toneMapped: false }), -0.105, 0.094, 0.081, { parent: B, cast: false });
  mesh(new THREE.TorusGeometry(0.135, 0.014, 6, 20, Math.PI), bMetal, 0, 0.118, 0, { parent: B, cast: false, sc: [1, 0.55, 1] });
  cyl(0.004, 0.004, 0.20, bMetal, -0.22, 0.23, 0.03, { parent: B, cast: false, rz: 0.25 });
  cyl(0.015, 0.015, 0.02, bMetal, -0.22, 0.13, 0.03, { parent: B, cast: false });

  addCol(-0.22, -1.76, 0.32, -1.28, 0.72);
})();

/* ---------- PEDESTAL FAN (upgraded 4-arm X-stand + 5-blade rotor) ---------- */
let fanBlades = null;
(() => {
  const g = new THREE.Group(); g.position.set(-0.84, 0, -1.24); g.rotation.y = -0.62; scene.add(g);
  const fm = P2.plastic('fanwhite', 0xefede7, { roughness: 0.42 });
  const fc = P2.plastic('fancream', 0xd0cec8, { roughness: 0.55 });
  const footM = P2.rubber('fanfoot');
  const darkPl = P2.plastic('fandark', 0x2a2b2f, { roughness: 0.5 });
  for (const a of [0.785, -0.785]) {
    rbox(0.64, 0.026, 0.044, 0.01, fm, 0, 0.030, 0, { parent: g, ry: a });
    // rubber anti-slip pads under each X-stand leg so the base visibly contacts the floor
    for (const sx of [-1, 1]) cyl(0.026, 0.028, 0.018, footM, sx * Math.cos(a) * 0.295, 0.010, -sx * Math.sin(a) * 0.295, { parent: g, seg: 10, cast: false });
  }
  for (const a of [0.785, -0.785, 2.356, -2.356]) {
    cyl(0.024, 0.026, 0.018, darkPl, Math.cos(a) * 0.30, 0.009, Math.sin(a) * 0.30, { parent: g, seg: 10, cast: false });
  }
  cyl(0.042, 0.058, 0.07, fm, 0, 0.062, 0, { parent: g });
  cyl(0.021, 0.023, 0.56, fm, 0, 0.36, 0, { parent: g });
  cyl(0.030, 0.030, 0.055, fc, 0, 0.65, 0, { parent: g });
  cyl(0.015, 0.015, 0.37, chrome, 0, 0.85, 0, { parent: g });
  // control box on neck with buttons + oscillation knob
  rbox(0.05, 0.14, 0.06, 0.014, fm, 0, 0.72, 0.015, { parent: g });
  for (let i = 0; i < 3; i++) rbox(0.022, 0.016, 0.01, 0.004, fc, 0, 0.765 - i * 0.026, 0.046, { parent: g, cast: false });
  cyl(0.012, 0.012, 0.012, darkPl, 0, 0.685, 0.046, { rx: Math.PI / 2, parent: g, seg: 12, cast: false });
  const head = new THREE.Group(); head.position.set(0, 1.05, 0); head.rotation.x = -0.12; g.add(head);
  // sculpted motor housing + oscillation knob
  cyl(0.048, 0.054, 0.10, fm, 0, 0, -0.085, { rx: Math.PI / 2, parent: head });
  sph(0.048, fm, 0, 0, -0.135, { parent: head, sc: [1, 1, 0.7] });
  cyl(0.010, 0.010, 0.03, fc, 0, 0.055, -0.10, { parent: head, cast: false });
  // cage rings + radial spokes
  for (const [r, zz, tb] of [[0.22, 0.082, 0.0065], [0.22, 0.02, 0.0065], [0.08, 0.094, 0.0055], [0.155, 0.090, 0.0045]]) {
    mesh(new THREE.TorusGeometry(r, tb, 6, 36), fm, 0, 0, zz, { parent: head });
  }
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; box(0.005, 0.21, 0.004, fm, Math.sin(a) * 0.148, Math.cos(a) * 0.148, 0.090, { parent: head, rz: -a, cast: false }); }
  cyl(0.048, 0.054, 0.022, fm, 0, 0, 0.096, { rx: Math.PI / 2, parent: head });
  // front badge disc + centre grille cap
  cyl(0.026, 0.026, 0.008, fc, 0, 0, 0.108, { rx: Math.PI / 2, parent: head, seg: 16, cast: false });
  cyl(0.012, 0.012, 0.011, chrome, 0, 0, 0.111, { rx: Math.PI / 2, parent: head, seg: 12, cast: false });
  // 5 translucent curved blades
  fanBlades = new THREE.Group(); fanBlades.position.set(0, 0, 0.032); head.add(fanBlades);
  const bm = P2.M('fanblade', { color: 0xe6eef4, roughness: 0.22, metalness: 0.02, transparent: true, opacity: 0.74, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const b = mesh(new THREE.CircleGeometry(0.086, 16), bm, 0, 0, 0, { parent: fanBlades, cast: false });
    b.scale.set(0.56, 1.08, 1); b.geometry.translate(0, 0.112, 0);
    const pivot = new THREE.Group(); pivot.rotation.z = i * Math.PI * 2 / 5; pivot.add(b); fanBlades.add(pivot); b.rotation.y = 0.38;
  }
  cyl(0.028, 0.030, 0.048, fm, 0, 0, 0.068, { rx: Math.PI / 2, parent: head });
  tube([[0, 0.64, 0.02], [0.1, 0.5, 0.1], [0.05, 0.1, 0.25], [-0.1, 0.02, 0.3]], 0.006, fm, { parent: g, seg: 20 });
  addCol(-1.06, -1.46, -0.66, -1.06, 1.30);
})();

/* ---------- WHITE MINI FRIDGE / CABINET + LEANING PICTURE ---------- */
(() => {
  const bodyM = P2.plastic('fridgebody', 0xe9e7e2, { roughness: 0.42 });
  const doorM = P2.plastic('fridgedoor', 0xf1efea, { roughness: 0.36 });
  const gasketM = P2.rubber('fridgegasket', 0x50525a, { roughness: 0.82 });
  const handleM = P2.plastic('fridgehandle', 0xd8d2c4, { roughness: 0.46 });
  // recessed dark plinth + rubber feet so the cabinet meets the floor cleanly
  box(0.46, 0.05, 0.52, P2.rubber('fridgeplinth'), -1.49, 0.025, -1.44, { cast: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.022, 0.022, 0.014, P2.rubber('fridgefoot'), -1.49 + sx * 0.20, 0.007, -1.44 + sz * 0.22, { seg: 10, cast: false });
  rbox(0.54, 0.88, 0.60, 0.035, bodyM, -1.49, 0.44, -1.44);
  // door gasket seal between carcass and door
  box(0.012, 0.79, 0.53, gasketM, -1.224, 0.45, -1.44, { cast: false });
  rbox(0.035, 0.80, 0.545, 0.012, doorM, -1.205, 0.45, -1.44);
  // door edge trim seam + hinges (dark caps top & bottom on the eastern edge)
  rbox(0.012, 0.80, 0.012, 0.004, gasketM, -1.184, 0.45, -1.16, { cast: false });
  for (const hy of [0.105, 0.795]) rbox(0.028, 0.06, 0.03, 0.008, P2.metal('fridgehinge', 0x8f8d88), -1.178, hy, -1.145, { cast: false });
  // moulded recessed handle: dark shadow well + rounded grip bar
  box(0.012, 0.30, 0.055, gasketM, -1.185, 0.66, -1.195, { cast: false });
  rbox(0.034, 0.28, 0.045, 0.014, handleM, -1.172, 0.66, -1.195);
  // stickers
  const st1 = canvasTex(64, 48, (g, w, h) => { g.fillStyle = '#1d5a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(6, 8, 34, 5); g.fillRect(6, 18, 44, 3); g.fillRect(6, 25, 40, 3); g.fillRect(6, 32, 26, 3); });
  const st2 = canvasTex(64, 48, (g, w, h) => { g.fillStyle = '#2666b5'; g.fillRect(0, 0, w, h); g.fillStyle = '#eaf4ff'; g.beginPath(); g.arc(20, 24, 10, 0, 7); g.fill(); g.fillRect(36, 14, 20, 5); g.fillRect(36, 24, 20, 4); });
  plane(0.07, 0.05, new THREE.MeshBasicMaterial({ map: st1 }), -1.184, 0.76, -1.37, { ry: Math.PI / 2, cast: false, recv: false });
  plane(0.07, 0.05, new THREE.MeshBasicMaterial({ map: st2 }), -1.184, 0.69, -1.37, { ry: Math.PI / 2, cast: false, recv: false });
  // items on top
  const ty = 0.88;
  const plateM = P2.plastic('paperplate', 0xe8e3d8, { roughness: 0.72 });
  cyl(0.105, 0.105, 0.012, plateM, -1.50, ty + 0.006, -1.57);
  cyl(0.10, 0.10, 0.012, plateM, -1.49, ty + 0.019, -1.565);
  cyl(0.085, 0.07, 0.045, P2.plastic('fridgebowl', 0xeeb0ac, { roughness: 0.5 }), -1.46, ty + 0.03, -1.25);
  zeroBottle(-1.62, ty, -1.40, 1.0); zeroBottle(-1.55, ty, -1.34, 0.95); zeroBottle(-1.36, ty, -1.36, 1.0); zeroBottle(-1.33, ty, -1.46, 1.05);
  cyl(0.034, 0.036, 0.25, P2.metal('thermos', 0x24262a, { metalness: 0.55 }), -1.40, ty + 0.125, -1.60);
  // leaning framed picture: beveled black frame + white mat + calibrated print
  const pg = new THREE.Group(); pg.position.set(-1.705, 1.20, -1.44); pg.rotation.z = 0.10; scene.add(pg);
  rbox(0.035, 0.62, 0.46, 0.007, P2.lam('pictureframe', 0x141417, { roughness: 0.44 }), 0, 0, 0, { parent: pg });
  plane(0.435, 0.595, P2.paint('picturemat', 0xf0ede6, { roughness: 0.9 }), 0.019, 0, 0, { ry: Math.PI / 2, parent: pg, cast: false });
  const pt = canvasTex(256, 340, (g, w, h) => {
    g.fillStyle = '#f0ede6'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9a948c'); gr.addColorStop(0.55, '#4c4842'); gr.addColorStop(1, '#1c1a18');
    g.fillStyle = gr; g.fillRect(24, 24, w - 48, h - 48);
    g.strokeStyle = 'rgba(235,230,220,.5)'; g.lineWidth = 5;
    for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(w / 2, h * 0.78, 30 + i * 14, 14 + i * 7, 0, Math.PI, Math.PI * 2); g.stroke(); }
    g.fillStyle = 'rgba(240,235,225,.6)'; g.fillRect(0, h * 0.55, w, 3);
  });
  plane(0.40, 0.56, mat({ map: pt, roughness: 0.22, metalness: 0.0 }), 0.02, 0, 0, { ry: Math.PI / 2, parent: pg, cast: false });
  addCol(-1.78, -1.76, -1.14, -1.10, 0.90);
})();

/* ---------- POSTER WALL (east wall above the bed) ---------- */
const ivyLeafGeo = new THREE.PlaneGeometry(0.088, 0.098);
function ivy(pts, faceRy, opts = {}) {
  // pts: polyline [[x,y,z],...] world; places leaves along it on a wall plane facing faceRy
  for (let s = 0; s < pts.length - 1; s++) {
    const a = pts[s], b = pts[s + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(2, Math.round(len / (opts.step || 0.05)));
    for (let i = 0; i < n; i++) {
      const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
      const leaf = new THREE.Mesh(ivyLeafGeo, leafMats[Math.floor(rr(0, leafMats.length))]);
      const nx = Math.sin(faceRy), nz = Math.cos(faceRy); // plane normal
      leaf.position.set(x + nx * rr(0.015, 0.05) + rr(-0.035, 0.035) * (opts.tan === 'z' ? 0 : 1), y + rr(-0.02, 0.02), z + nz * rr(0.015, 0.05) + rr(-0.035, 0.035) * (opts.tan === 'z' ? 1 : 0));
      leaf.rotation.set(rr(-0.4, 0.4), faceRy + rr(-0.7, 0.7), rr(-0.9, 0.9));
      leaf.scale.setScalar(rr(0.8, 1.25) * (opts.size || 1));
      leaf.castShadow = false; leaf.receiveShadow = false;
      scene.add(leaf);
    }
  }
}
function framedPoster(texKey, z, y, w, h, matW, matH) {
  const x = 1.8, tx = imgTex(texKey);
  // soft wall drop-shadow behind the frame (grounds it on the wall)
  P2.wallShadow(matW + 0.15, matH + 0.15, 1.7986, y - 0.012, z, { ry: -Math.PI / 2 });
  rbox(0.03, matH + 0.03, matW + 0.03, 0.007, P2.lam('posterframe', 0x0f0f12, { roughness: 0.42 }), x - 0.028, y, z);
  plane(matW, matH, P2.paint('postermat', 0xf1eee6, { roughness: 0.9 }), x - 0.046, y, z, { ry: -Math.PI / 2, cast: false });
  plane(w, h, mat({ map: tx, roughness: 0.52, metalness: 0.0, bumpMap: P2.weaveB, bumpScale: 0.001, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.10 }), x - 0.049, y, z, { ry: -Math.PI / 2, cast: false });
  // beveled inner slip-frame lip around the print opening
  const lipM = P2.lam('posterlip', 0x1a1a1e, { roughness: 0.4 });
  for (const sz of [-1, 1]) box(0.014, h + 0.03, 0.014, lipM, x - 0.0435, y, z + sz * (w / 2 + 0.009), { cast: false });
  for (const sy of [-1, 1]) box(0.014, 0.014, w + 0.03, lipM, x - 0.0435, y + sy * (h / 2 + 0.009), z, { cast: false });
  // subtle reflective glass pane over the poster (like photo 3)
  plane(matW - 0.01, matH - 0.01, glassM, x - 0.052, y, z, { ry: -Math.PI / 2, cast: false, recv: false });
}
framedPoster('morelife', 0.50, 1.74, 0.58, 0.80, 0.64, 0.88);
framedPoster('nwts', 1.335, 1.74, 0.51, 0.73, 0.57, 0.795);
// vinyl ornament between the posters (no text plaque)
(() => {
  P2.wallShadow(0.28, 0.28, 1.7985, 1.77, 0.925, { ry: -Math.PI / 2 });
  cyl(0.115, 0.115, 0.012, P2.M('vinyl', { color: 0x0c0c0e, roughness: 0.3, metalness: 0.25, bumpMap: P2.brush, bumpScale: 0.0008 }), 1.772, 1.77, 0.925, { rz: Math.PI / 2 });
  cyl(0.038, 0.038, 0.016, P2.plastic('vincylabel', 0xd8401c, { roughness: 0.5 }), 1.764, 1.77, 0.925, { rz: Math.PI / 2 });
  cyl(0.012, 0.012, 0.018, P2.plastic('vincypin', 0xf0eee8, { roughness: 0.4 }), 1.762, 1.77, 0.925, { rz: Math.PI / 2 });
  // ivy strands on the poster wall
  ivy([[1.735, 2.14, 0.14], [1.74, 1.94, 0.17], [1.735, 1.72, 0.13], [1.74, 1.5, 0.17], [1.735, 1.28, 0.14]], -Math.PI / 2, { tan: 'z', size: 1.05 });
  ivy([[1.735, 2.12, 0.845], [1.74, 1.94, 0.83], [1.735, 1.78, 0.855], [1.74, 1.62, 0.83]], -Math.PI / 2, { tan: 'z' });
  ivy([[1.735, 2.2, 0.22], [1.74, 2.19, 0.48], [1.735, 2.2, 0.76]], -Math.PI / 2, { tan: 'z', size: 0.9 });
  ivy([[1.735, 2.12, 1.64], [1.74, 1.95, 1.66], [1.735, 1.75, 1.63], [1.74, 1.55, 1.66], [1.735, 1.3, 1.64]], -Math.PI / 2, { tan: 'z', size: 1.05 });
})();

/* ---------- WOOD WARDROBE (West wall, SW corner, facing East into the room — matches photos 1, 2, 4) ---------- */
(() => {
  // door fronts: PIL vertical-grain worn brown oak + faint foliage print (textures/fr_wardrobe.jpg),
  // paired with the oak grain bump rotated 90 deg so its lines run vertically like the door grain
  const wardrobeBump = P2.rep(P2.T.oakB, 1.3, 1.3, Math.PI / 2) || woodBump;
  const wm = P2.M('wardrobeDoor', { map: P2.T.wardrobe, color: 0xb68d65, roughness: 1, metalness: 0, bumpMap: wardrobeBump, bumpScale: 0.0045, roughnessMap: P2.T.oakR || woodORM, aoMap: woodORM, aoMapIntensity: 0.4 });
  const wmCarcass = P2.wood('wardrobeCarcass', 0x9b7450, { bumpScale: 0.003 });
  const wmPanel = P2.wood('wardrobePanel', 0xa47a55, { bumpScale: 0.003, aoMapIntensity: 0.45 });
  const darkTrim = P2.paint('wardrobeTrim', 0x2c2017, { roughness: 0.72 });
  // placed along West wall in SW corner: x [-1.80..-1.28], z [0.60..1.77], height 2.12, front faces East (+x at x = -1.28)
  const W = 0.52, D = 1.17, H = 2.12, wx = -1.80 + W / 2, wz = 1.185;
  box(W, H, D, wmCarcass, wx, H / 2, wz);                                        // carcass
  // recessed shadow plinth (toe-kick) then plinth board so the unit doesn't float on the floor
  box(W - 0.06, 0.05, D - 0.06, P2.rubber('toekick'), wx, 0.025, wz, { cast: false });
  box(W + 0.02, 0.04, D + 0.02, darkTrim, wx, 0.04, wz); // plinth
  box(W + 0.03, 0.04, D + 0.03, P2.wood('wardrobeCap', 0x6f4f33), wx, H + 0.02, wz); // top cap
  // two tall front doors facing East (+x)
  box(0.026, H - 0.07, D / 2 - 0.014, wm, -1.272, (H - 0.04) / 2 + 0.02, wz - D / 4);
  box(0.026, H - 0.07, D / 2 - 0.014, wm, -1.272, (H - 0.04) / 2 + 0.02, wz + D / 4);
  // raised shaker-style panel fields on each door (gives the fronts real relief + seams)
  for (const dz of [wz - D / 4, wz + D / 4]) {
    rbox(0.012, H - 0.44, D / 2 - 0.19, 0.008, wmPanel, -1.2585, 1.08, dz, { cast: false });
    // bevel shadow grooves framing the panel
    for (const sz of [-1, 1]) box(0.007, H - 0.4, 0.008, darkTrim, -1.2545, 1.08, dz + sz * (D / 4 - 0.075), { cast: false });
    for (const sy of [-0.94, 0.94]) box(0.007, 0.008, D / 2 - 0.17, darkTrim, -1.2545, 1.08 + sy, dz, { cast: false });
  }
  box(0.030, H - 0.08, 0.018, darkTrim, -1.268, (H - 0.04) / 2 + 0.02, wz);     // center vertical shadow seam
  // hinge barrels on the outer edges, top/mid/bottom
  for (const hz2 of [wz - D / 2 + 0.015, wz + D / 2 - 0.015]) for (const hy2 of [0.34, 1.08, 1.86]) cyl(0.009, 0.009, 0.075, P2.metal('wardrobeHinge', 0x6d5a3c, { metalness: 0.7 }), -1.262, hy2, hz2, { cast: false, seg: 8 });
  // small round bronze knobs with rosette bases
  for (const kz of [wz - 0.07, wz + 0.07]) { cyl(0.020, 0.020, 0.006, P2.metal('wardrobeRose', 0x4a3a26, { metalness: 0.75 }), -1.252, 0.96, kz, { rz: Math.PI / 2, cast: false, seg: 12 }); sph(0.015, P2.metal('wardrobeKnob', 0x5a452c, { metalness: 0.8 }), -1.240, 0.96, kz, { cast: false }); }
  // wire storage basket + box on top of the wardrobe (visible in photos 1 & 2)
  const bskM = P2.metal('wardrobeBasket', 0x3b3d42);
  box(0.28, 0.008, 0.36, bskM, wx + 0.06, H + 0.044, wz + 0.14, { cast: false });
  for (const sy of [H + 0.14]) {
    box(0.28, 0.008, 0.008, bskM, wx + 0.06, sy, wz + 0.14 - 0.18, { cast: false });
    box(0.28, 0.008, 0.008, bskM, wx + 0.06, sy, wz + 0.14 + 0.18, { cast: false });
    box(0.008, 0.008, 0.36, bskM, wx + 0.06 - 0.14, sy, wz + 0.14, { cast: false });
    box(0.008, 0.008, 0.36, bskM, wx + 0.06 + 0.14, sy, wz + 0.14, { cast: false });
  }
  for (const sx of [-0.136, 0.136]) for (const sz of [-0.176, 0.176]) box(0.008, 0.10, 0.008, bskM, wx + 0.06 + sx, H + 0.092, wz + 0.14 + sz, { cast: false });
  box(0.16, 0.09, 0.22, P2.paint('wardrobeBox', 0x8a857e, { roughness: 0.8 }), wx + 0.04, H + 0.085, wz - 0.24);
  // hanging ivy strands along the top & front of the wardrobe doors
  const fx = -1.246;
  ivy([[fx, 2.08, wz - 0.46], [fx, 1.82, wz - 0.42], [fx, 1.56, wz - 0.45], [fx, 1.32, wz - 0.40]], Math.PI / 2, { tan: 'z', size: 0.95 });
  ivy([[fx, 2.06, wz - 0.12], [fx, 1.84, wz - 0.15], [fx, 1.62, wz - 0.10]], Math.PI / 2, { tan: 'z', size: 0.90 });
  ivy([[fx, 2.09, wz + 0.22], [fx, 1.85, wz + 0.26], [fx, 1.64, wz + 0.21]], Math.PI / 2, { tan: 'z', size: 0.95 });
  ivy([[fx, 2.11, wz - 0.52], [fx, 2.12, wz], [fx, 2.11, wz + 0.50]], Math.PI / 2, { tan: 'z', size: 0.90 });
  addCol(-1.80, 0.58, -1.24, 1.80, 2.20);
})();

/* ---------- HOME GYM (tectake multi-gym) on the west wall ---------- */
(() => {
  const g = new THREE.Group(); scene.add(g);
  const P = { z: -0.42 };
  const frameM = P2.metal('gymframe', 0x26282e);
  const armM = P2.metal('gymarm', 0x383b42);
  const padM = P2.leather('gympad', 0x16161b, { roughness: 0.7 });
  const plateM = P2.metal('gymplate', 0x2a2d34);
  const rubberM = P2.rubber('gymrubber');
  // rubber gym mat under the footprint so the rack stands on a grounded pad (inside the collider bounds)
  rbox(0.95, 0.016, 1.10, 0.008, rubberM, -1.30, 0.008, P.z, { parent: g, cast: false });
  // base + rubber end caps on the floor rails
  box(0.92, 0.055, 0.07, frameM, -1.30, 0.035, P.z - 0.51, { parent: g });
  box(0.92, 0.055, 0.07, frameM, -1.30, 0.035, P.z + 0.51, { parent: g });
  box(0.07, 0.055, 1.06, frameM, -1.725, 0.035, P.z, { parent: g });
  box(0.07, 0.055, 1.06, frameM, -0.87, 0.035, P.z, { parent: g });
  for (const ez of [-1, 1]) { rbox(0.075, 0.06, 0.022, 0.008, rubberM, -0.832, 0.035, P.z + ez * 0.51, { parent: g, cast: false }); rbox(0.022, 0.06, 0.075, 0.008, rubberM, -1.725, 0.035, P.z + ez * 0.525, { parent: g, cast: false }); }
  // uprights + rounded arch top (quarter-curve corners into the top crossbar, like the tectake frame)
  box(0.07, 1.78, 0.07, frameM, -1.56, 0.94, P.z - 0.51, { parent: g });
  box(0.07, 1.78, 0.07, frameM, -1.56, 0.94, P.z + 0.51, { parent: g });
  const AR = 0.20, AY = 1.82;
  for (const s of [-1, 1]) {
    const arcPts = [];
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; arcPts.push([-1.56, AY + Math.sin(a) * AR, P.z + s * (0.51 - AR + Math.cos(a) * AR)]); }
    tube(arcPts, 0.035, frameM, { parent: g, seg: 24, rs: 8 });
  }
  box(0.07, 0.07, 2 * (0.51 - AR), frameM, -1.56, AY + AR, P.z, { parent: g });
  // weight stack tower (north side): guide rods, plates, top/bottom plates + tie into the frame
  cyl(0.014, 0.014, 1.85, chrome, -1.60, 1.02, P.z + 0.33, { parent: g });
  cyl(0.014, 0.014, 1.85, chrome, -1.42, 1.02, P.z + 0.33, { parent: g });
  for (let i = 0; i < 11; i++) box(0.30, 0.045, 0.17, plateM, -1.51, 0.24 + i * 0.048, P.z + 0.33, { parent: g });
  // rubber stack bumpers between the plates
  for (let i = 0; i < 4; i++) cyl(0.018, 0.018, 0.012, rubberM, -1.60, 0.212 + i * 0.144, P.z + 0.33, { parent: g, cast: false, seg: 8 });
  box(0.32, 0.035, 0.19, P2.metal('gymtop', 0x3c3e44), -1.51, 0.76, P.z + 0.33, { parent: g });
  box(0.05, 0.03, 0.03, chrome, -1.36, 0.50, P.z + 0.33, { parent: g });
  box(0.34, 1.25, 0.022, frameM, -1.51, 0.62, P.z + 0.235, { parent: g });
  box(0.34, 1.25, 0.022, frameM, -1.51, 0.62, P.z + 0.425, { parent: g });
  box(0.32, 0.03, 0.19, frameM, -1.51, 0.08, P.z + 0.33, { parent: g });         // guide-rod base plate
  box(0.28, 0.05, 0.20, frameM, -1.51, 1.93, P.z + 0.33, { parent: g });         // guide-rod top plate
  box(0.06, 0.05, 0.14, frameM, -1.55, 1.93, P.z + 0.42, { parent: g });         // tie bar to the north upright
  // seat on a centre post from a base cross-member; tilted backrest on a spine tube from the base
  box(0.07, 0.055, 1.06, frameM, -1.28, 0.035, P.z, { parent: g });              // base cross-member under the seat
  rbox(0.44, 0.08, 0.38, 0.035, padM, -1.20, 0.53, P.z, { parent: g });
  box(0.08, 0.52, 0.08, frameM, -1.28, 0.32, P.z, { parent: g });                // seat post (base rail -> seat)
  tube([[-1.29, 0.065, P.z], [-1.295, 0.30, P.z], [-1.303, 0.60, P.z], [-1.264, 0.90, P.z], [-1.224, 1.20, P.z], [-1.192, 1.45, P.z]], 0.028, frameM, { parent: g, seg: 28, rs: 8 });
  for (const [by, bx] of [[0.95, -1.257], [1.38, -1.201]]) box(0.075, 0.055, 0.10, armM, bx, by, P.z, { parent: g, rz: -0.13 });   // backrest clamps on the spine
  const back = new THREE.Group(); back.position.set(-1.155, 1.07, P.z); back.rotation.z = -0.13; g.add(back);
  rbox(0.115, 0.86, 0.33, 0.045, padM, 0, 0, 0, { parent: back });
  const tk = canvasTex(256, 96, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#e8e6e2'; c.font = 'bold 56px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('tectake', w / 2, h / 2); });
  plane(0.17, 0.06, new THREE.MeshBasicMaterial({ map: tk, transparent: true }), 0.059, 0.12, 0, { ry: Math.PI / 2, parent: back, cast: false, recv: false });
  // press arms pivoting on the uprights at shoulder height (bracket + pin), chrome tube -> vertical foam roller + grip
  for (const s of [-1, 1]) {
    const zu = P.z + s * 0.51, zp = P.z + s * 0.335;
    box(0.03, 0.20, 0.11, armM, -1.515, 1.70, zu, { parent: g });                               // pivot bracket on the upright face
    cyl(0.024, 0.024, 0.13, chrome, -1.495, 1.70, zu, { rx: Math.PI / 2, parent: g, seg: 14 }); // pivot pin
    for (const e of [-1, 1]) cyl(0.034, 0.034, 0.012, chrome, -1.495, 1.70, zu + e * 0.071, { rx: Math.PI / 2, parent: g, seg: 14 }); // pin heads
    tube([[-1.50, 1.70, zu], [-1.34, 1.75, zu - s * 0.09], [-1.15, 1.63, P.z + s * 0.37], [-1.00, 1.555, zp]], 0.026, armM, { parent: g, seg: 24 });
    cyl(0.052, 0.052, 0.26, padM, -1.00, 1.425, zp, { parent: g });                              // vertical foam roller pad
    cyl(0.056, 0.056, 0.012, chrome, -1.00, 1.553, zp, { parent: g, seg: 18, cast: false });     // pad top flange
    cyl(0.056, 0.056, 0.012, chrome, -1.00, 1.297, zp, { parent: g, seg: 18, cast: false });     // pad bottom flange
    cyl(0.015, 0.015, 0.30, chrome, -1.00, 1.145, zp, { parent: g, seg: 12 });                   // chrome grip below the pad
    cyl(0.019, 0.019, 0.024, rubberM, -1.00, 1.01, zp, { parent: g, seg: 12, cast: false });     // grip end cap
  }
  // leg-extension station on the front base rail: riser + pivot pin + lever with twin foam rollers
  box(0.06, 0.16, 0.10, frameM, -0.90, 0.10, P.z, { parent: g });
  cyl(0.020, 0.020, 0.13, chrome, -0.905, 0.17, P.z, { rx: Math.PI / 2, parent: g, seg: 12 });
  tube([[-0.905, 0.17, P.z], [-0.900, 0.30, P.z], [-0.885, 0.43, P.z]], 0.022, armM, { parent: g, seg: 14 });
  cyl(0.014, 0.014, 0.46, chrome, -0.885, 0.44, P.z, { rx: Math.PI / 2, parent: g, seg: 12 });
  for (const s of [-1, 1]) {
    cyl(0.050, 0.050, 0.16, padM, -0.885, 0.44, P.z + s * 0.14, { rx: Math.PI / 2, parent: g, seg: 16 });
    cyl(0.018, 0.018, 0.02, rubberM, -0.885, 0.44, P.z + s * 0.235, { rx: Math.PI / 2, parent: g, seg: 10, cast: false });
  }
  // pulley head bolted onto the top crossbar + boom rising from it
  box(0.20, 0.03, 0.22, armM, -1.56, 2.07, P.z, { parent: g });
  for (const bx of [-0.07, 0.07]) for (const bz of [-0.08, 0.08]) cyl(0.012, 0.012, 0.016, chrome, -1.56 + bx, 2.085, P.z + bz, { parent: g, seg: 8, cast: false });
  box(0.14, 0.12, 0.18, frameM, -1.56, 2.14, P.z, { parent: g });
  tube([[-1.55, 2.19, P.z], [-1.28, 2.29, P.z], [-0.99, 2.17, P.z]], 0.034, armM, { parent: g, seg: 24, rs: 8 });
  // pulley bracket cheeks + sheave at the boom end
  for (const s of [-1, 1]) box(0.07, 0.14, 0.012, armM, -0.965, 2.12, P.z + s * 0.026, { parent: g });
  cyl(0.050, 0.050, 0.030, blackMat, -0.965, 2.09, P.z, { rx: Math.PI / 2, parent: g, seg: 20 });
  cyl(0.012, 0.012, 0.090, chrome, -0.965, 2.09, P.z, { rx: Math.PI / 2, parent: g, seg: 10 });
  // cable from the sheave down to the lat bar's hook ring
  cyl(0.0045, 0.0045, 0.285, steel, -0.965, 1.906, P.z, { parent: g, seg: 6, cast: false });
  // wide curved lat bar hanging from the cable (hook ring + clamp at its centre, slight downward bends, rubber grips, end caps)
  const bar = new THREE.Group(); bar.position.set(-0.965, 1.70, P.z); g.add(bar);
  box(0.042, 0.042, 0.055, armM, 0, 0, 0, { parent: bar });
  mesh(new THREE.TorusGeometry(0.022, 0.005, 8, 16), chrome, 0, 0.045, 0, { parent: bar });
  cyl(0.013, 0.013, 0.45, chrome, 0, 0, 0, { rx: Math.PI / 2, parent: bar, seg: 12 });
  for (const s of [-1, 1]) {
    const th = 0.42, cs = Math.cos(th), sn = Math.sin(th), bl = 0.15, gl = 0.13;
    const z0 = s * 0.225, dz = s * cs, dy = -sn;
    cyl(0.013, 0.013, bl, chrome, 0, dy * bl / 2, z0 + dz * bl / 2, { rx: s * (Math.PI / 2 + th), parent: bar, seg: 12 });
    cyl(0.020, 0.020, gl, padM, 0, dy * (bl + gl / 2), z0 + dz * (bl + gl / 2), { rx: s * (Math.PI / 2 + th), parent: bar, seg: 12 });
    cyl(0.016, 0.016, 0.024, chrome, 0, dy * (bl + gl + 0.012), z0 + dz * (bl + gl + 0.012), { rx: s * (Math.PI / 2 + th), parent: bar, seg: 10 });
  }
  // cream/beige towel + black garment draped over the seat
  const towelM = P2.fabric('gymtowel', 0xdccbb8);
  rbox(0.34, 0.04, 0.44, 0.02, towelM, -1.14, 0.585, P.z, { parent: g });
  cyl(0.05, 0.05, 0.42, towelM, -1.075, 0.575, P.z, { rx: Math.PI / 2, parent: g });
  box(0.035, 0.34, 0.40, towelM, -1.06, 0.42, P.z, { parent: g, rz: 0.04 });
  box(0.035, 0.48, 0.26, P2.fabric('gymcloth', 0x15161b), -1.04, 0.27, P.z - 0.03, { parent: g, rz: -0.03 });
  // shrink-wrapped 6-pack of water bottles on the floor beside the gym (clearly visible in photos 1, 2, 3!)
  const packG = new THREE.Group(); packG.position.set(-0.96, 0, P.z + 0.62); packG.rotation.y = 0.22; g.add(packG);
  const wBtlM = P2.plastic('packbottle', 0xcbe3ee, { roughness: 0.16, transparent: true, opacity: 0.68 });
  const wCapM = P2.plastic('packcap', 0x2674c4, { roughness: 0.42 });
  for (let ix = 0; ix < 2; ix++) for (let iz = 0; iz < 3; iz++) {
    const bx = (ix - 0.5) * 0.088, bz = (iz - 1) * 0.088;
    cyl(0.038, 0.038, 0.23, wBtlM, bx, 0.115, bz, { parent: packG, seg: 12 });
    cyl(0.015, 0.015, 0.02, wCapM, bx, 0.24, bz, { parent: packG, seg: 10, cast: false });
  }
  rbox(0.19, 0.23, 0.28, 0.018, P2.M('packsleeve', { color: 0xeaf2f8, roughness: 0.22, transparent: true, opacity: 0.24 }), 0, 0.125, 0, { parent: packG, cast: false });
  // two paper plates on the floor in front (slightly proud of the floor, with a contact dot)
  const plate2M = P2.plastic('floorplate', 0xf2efe8, { roughness: 0.7 });
  cyl(0.11, 0.10, 0.012, plate2M, -0.74, 0.008, -0.60);
  cyl(0.10, 0.09, 0.012, plate2M, -0.66, 0.008, -0.36);
  P2.soft(0.26, 0.26, -0.74, -0.60, 0.45);
  P2.soft(0.24, 0.24, -0.66, -0.36, 0.45);
  addCol(-1.79, -0.98, -0.86, 0.14, 2.10);
})();

/* ---------- DOORS + AC + OUTLETS on the south wall ---------- */
(() => {
  const caseM = P2.paint('doorcase', 0xd6cdc0, { roughness: 0.6 });
  const darkHardware = P2.metal('darkhardware', 0x352a22, { metalness: 0.72 });
  const gapM = P2.rubber('doorshadow', 0x0e0d0d, { roughness: 0.9 });
  function door(cx, tex, handleSide) {
    const w = 0.85, h = 2.04, z = 1.79;
    // architrave casings + head with a slight inner bead for depth
    rbox(0.07, h + 0.06, 0.06, 0.008, caseM, cx - w / 2 - 0.035, (h + 0.06) / 2, z, { cast: false });
    rbox(0.07, h + 0.06, 0.06, 0.008, caseM, cx + w / 2 + 0.035, (h + 0.06) / 2, z, { cast: false });
    rbox(w + 0.14, 0.07, 0.06, 0.008, caseM, cx, h + 0.035, z, { cast: false });
    rbox(0.012, h, 0.016, 0.004, caseM, cx - w / 2 - 0.001, h / 2, z - 0.038, { cast: false });
    rbox(0.012, h, 0.016, 0.004, caseM, cx + w / 2 + 0.001, h / 2, z - 0.038, { cast: false });
    box(w, 0.012, 0.016, caseM, cx, h + 0.002, z - 0.038, { cast: false });
    // beveled door slab with wood-grain bump + satin roughness
    rbox(w - 0.02, h - 0.02, 0.045, 0.008, mat({ map: tex, roughness: 1, metalness: 0, bumpMap: woodBump, bumpScale: 0.003, roughnessMap: woodORM, aoMap: woodORM, aoMapIntensity: 0.3, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.09 }), cx, (h - 0.02) / 2, z - 0.035);
    // bottom gap shadow strip at the floor threshold
    box(w - 0.06, 0.02, 0.02, gapM, cx, 0.01, z - 0.056, { cast: false });
    const hx = cx + handleSide * (w / 2 - 0.075), hz = z - 0.075;
    for (const yy of [1.03, 0.925]) {
      cyl(0.024, 0.024, 0.018, darkHardware, hx, yy, hz, { rx: Math.PI / 2 });
    }
    rbox(0.115, 0.018, 0.018, 0.006, darkHardware, hx - handleSide * 0.05, 1.03, hz - 0.020);
    box(0.014, 0.014, 0.026, darkHardware, hx, 1.03, hz - 0.008);
    // two hinge knuckles on the opposite jamb
    for (const hy of [0.42, 1.62]) cyl(0.011, 0.011, 0.11, darkHardware, cx - handleSide * (w / 2 - 0.014), hy, z - 0.064, { cast: false, seg: 10 });
  }
  // the cream door under the AC is built with its hinge in part_02b_living.js so it can open into the living room
  door(1.26, oakDoorTex, -1);     // light-oak door = portal to the bathroom (see part_02b_living.js)
  for (const [hx] of [[-1.16], [1.68]]) for (const yy of [0.3, 1.0, 1.72]) box(0.02, 0.09, 0.03, steel, hx, yy, 1.752, { cast: false });
  // split AC above cream door (sculpted front fascia + louver slats + red LED display + horizontal conduit turning up)
  const acM = P2.plastic('acwhite', 0xeae8e3, { roughness: 0.4 });
  const acPanel = P2.plastic('acpanel', 0xf4f2ee, { roughness: 0.34 });
  rbox(0.88, 0.27, 0.20, 0.032, acM, -0.74, 2.36, 1.69);
  rbox(0.84, 0.16, 0.04, 0.018, acPanel, -0.74, 2.395, 1.585);
  // angled outlet louver slats
  for (let i = 0; i < 4; i++) box(0.78, 0.009, 0.03, acPanel, -0.74, 2.262 - i * 0.013, 1.572, { rx: 0.5, cast: false });
  rbox(0.80, 0.035, 0.03, 0.006, P2.plastic('acvent', 0x3b3c40, { roughness: 0.6 }), -0.74, 2.245, 1.588, { cast: false });
  // small dark display window + red emissive status LED
  rbox(0.07, 0.028, 0.004, 0.002, P2.lam('acdisplay', 0x0b0d10, { roughness: 0.2 }), -0.64, 2.332, 1.563, { cast: false });
  sph(0.007, new THREE.MeshBasicMaterial({ color: 0xff2818, toneMapped: false }), -0.62, 2.33, 1.568);
  box(0.06, 0.012, 0.005, steel, -0.74, 2.31, 1.564, { cast: false });
  // AC conduit exiting East side (+x) and turning up toward the ceiling + wall clips
  rbox(0.46, 0.055, 0.052, 0.012, acM, -0.07, 2.41, 1.772, { cast: false });
  rbox(0.055, 0.16, 0.052, 0.012, acM, 0.145, 2.465, 1.772, { cast: false });
  for (const cx2 of [-0.22, 0.06]) box(0.03, 0.07, 0.06, acM, cx2, 2.41, 1.772, { cast: false });
  // wall switches & double power outlet (matches photos 1 & 4)
  const swM = P2.plastic('switchplate', 0xe8e6e0, { roughness: 0.44 });
  const swKey = P2.plastic('switchkey', 0xf2f0ea, { roughness: 0.48 });
  for (const [sx, sy, n] of [[-0.22, 1.30, 1], [0.80, 1.30, 2]]) {
    rbox(0.088, 0.088, 0.014, 0.004, swM, sx, sy, 1.79, { cast: false });
    for (let i = 0; i < n; i++) box(0.026, 0.042, 0.012, swKey, sx + (n === 2 ? (i - 0.5) * 0.032 : 0), sy, 1.78, { cast: false });
  }
  // double EU wall outlet low by the right end of the desk
  rbox(0.145, 0.082, 0.016, 0.006, swM, -0.22, 0.36, 1.79, { cast: false });
  for (const ox of [-0.255, -0.185]) cyl(0.024, 0.024, 0.012, P2.plastic('socket', 0xdcdad4, { roughness: 0.5 }), ox, 0.36, 1.782, { rx: Math.PI / 2, cast: false });
})();

/* ---------- DESK SETUP (south wall, contoured gaming desk + PC tower with 2 blue front ring fans) ---------- */
(() => {
  const topM = P2.lam('desktop', 0x161518, { roughness: 0.46, metalness: 0.1 });
  const legM = P2.metal('deskleg', 0x26282e);
  const rubberM = P2.rubber('deskfoot');
  // contoured gaming desk top (cutout notch on front edge + wing on West side matching photos 1 & 2)
  const deskShape = new THREE.Shape();
  deskShape.moveTo(-0.58, -0.32); deskShape.lineTo(0.58, -0.32);
  deskShape.lineTo(0.58, 0.24); deskShape.lineTo(0.30, 0.32);
  deskShape.lineTo(0.16, 0.25); deskShape.lineTo(-0.18, 0.25);
  deskShape.lineTo(-0.32, 0.32); deskShape.lineTo(-0.58, 0.32); deskShape.closePath();
  const deskGeo = new THREE.ExtrudeGeometry(deskShape, { depth: 0.034, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 });
  deskGeo.rotateX(-Math.PI / 2);
  mesh(deskGeo, topM, 0.16, 0.728, 1.48);
  // thin bevel edge trim strip under the front lip for a crisp top edge read
  box(1.12, 0.008, 0.012, P2.plastic('desktopslip', 0x26262c, { roughness: 0.45 }), 0.16, 0.726, 1.166, { cast: false });
  for (const lx of [-0.38, 0.70]) {
    box(0.044, 0.71, 0.044, legM, lx, 0.355, 1.72);
    box(0.044, 0.71, 0.044, legM, lx, 0.355, 1.24);
    box(0.044, 0.038, 0.52, legM, lx, 0.045, 1.48);
    // rubber floor glides + bolts under the leg frames
    for (const lz of [1.25, 1.47, 1.71]) cyl(0.026, 0.028, 0.014, rubberM, lx, 0.018, lz, { seg: 10, cast: false });
    for (const ly of [0.16, 0.62]) cyl(0.011, 0.011, 0.05, P2.metal('deskbolt', 0x8a8d94), lx, ly, 1.442, { rx: Math.PI / 2, seg: 8, cast: false });
  }
  box(0.045, 0.065, 1.04, legM, 0.16, 0.695, 1.50);
  // under-desk steel cable tray + brackets (routes the monitor/PC cables)
  rbox(0.74, 0.06, 0.11, 0.012, P2.metal('cabletray', 0x1c1d21), 0.22, 0.692, 1.66, { cast: false });
  for (const bx of [-0.06, 0.50]) box(0.03, 0.07, 0.03, legM, bx, 0.72, 1.62, { cast: false });
  tube([[-0.05, 0.69, 1.60], [-0.16, 0.64, 1.56], [-0.28, 0.56, 1.52], [-0.29, 0.32, 1.44]], 0.006, P2.rubber('cable', 0x111114, { roughness: 0.62 }), { seg: 16 });
  box(0.7, 0.008, 0.012, P2.metal('traylip', 0x33353b), 0.22, 0.654, 1.61, { cast: false });
  const TY = 0.768;
  // desk mat (carbon weave) — calmer pattern, calibrated fabric/neoprene feel
  const matTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#17171c'; g.fillRect(0, 0, w, h);
    for (let i = -h; i < w; i += 14) { g.strokeStyle = 'rgba(104,106,134,.10)'; g.lineWidth = 3; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); }
    for (let i = 0; i < w; i += 14) { g.strokeStyle = 'rgba(70,72,96,.08)'; g.lineWidth = 2; g.beginPath(); g.moveTo(i, 0); g.lineTo(i - h, h); g.stroke(); }
    g.strokeStyle = 'rgba(198,186,204,.11)'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
  });
  rbox(0.92, 0.006, 0.40, 0.003, P2.M('deskmat', { map: matTex, roughness: 0.82, metalness: 0, bumpMap: P2.weaveB, bumpScale: 0.002 }), 0.16, TY + 0.0035, 1.41, { cast: false });

  // ---- monitor screens (right/center = active dark blue app UI matching photo 4; left = powered off glossy black) ----
  const deskTex = canvasTex(1024, 576, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#1e2158'); bg.addColorStop(0.5, '#2b3388'); bg.addColorStop(1, '#1c1d46');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // sidebar + main dark-blue UI panel (matching photo 4)
    g.fillStyle = 'rgba(16,18,40,.88)'; g.beginPath(); g.roundRect(14, 14, 140, h - 54, 14); g.fill();
    for (let i = 0; i < 9; i++) { g.fillStyle = i === 1 ? 'rgba(90,120,255,.45)' : 'rgba(255,255,255,.10)'; g.beginPath(); g.roundRect(28, 34 + i * 44, 110, 26, 7); g.fill(); }
    g.fillStyle = 'rgba(32,38,108,.85)'; g.beginPath(); g.roundRect(168, 14, w - 184, h - 54, 14); g.fill();
    // center prompt bar
    g.fillStyle = 'rgba(14,16,32,.92)'; g.beginPath(); g.roundRect(310, 240, 480, 56, 28); g.fill();
    g.fillStyle = '#d8def6'; g.font = '500 24px "Segoe UI",Arial'; g.textBaseline = 'middle'; g.fillText('Ask Hermes anything', 356, 269);
    g.fillStyle = '#8b96c8'; g.font = '500 18px "Segoe UI",Arial'; g.fillText('+', 332, 269);
    // taskbar
    g.fillStyle = 'rgba(220,226,245,.86)'; g.fillRect(0, h - 32, w, 32);
    for (let i = 0; i < 7; i++) { g.fillStyle = ['#3a7bd5', '#e8a33a', '#4aa564', '#c94a4a', '#7a5cd6', '#3aa8b8', '#e07a5f'][i]; g.beginPath(); g.arc(w / 2 - 120 + i * 40, h - 16, 9, 0, 7); g.fill(); }
  });
  function monitor(cx, cy, cz, tex, ry, mw = 0.56, mh = 0.32) {
    const mg = new THREE.Group(); mg.position.set(cx, cy, cz); mg.rotation.y = ry; scene.add(mg);
    const bezM = P2.lam('monitorbezel', 0x0e0f12, { roughness: 0.36, metalness: 0.12 });
    rbox(mw + 0.022, mh + 0.028, 0.026, 0.012, bezM, 0, 0, 0, { parent: mg });
    // rear electronics bulge + small vent ridges so the screen has a body from behind
    rbox(mw * 0.52, mh * 0.52, 0.03, 0.014, P2.lam('monitorrear', 0x121317, { roughness: 0.44 }), 0, -0.02, -0.024, { parent: mg, cast: false });
    const scrMat = tex
      ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
      : new THREE.MeshPhysicalMaterial({ color: 0x07080c, roughness: 0.10, metalness: 0.15, clearcoat: 0.9, clearcoatRoughness: 0.08 });
    const scr = plane(mw, mh, scrMat, 0, 0.004, 0.015, { parent: mg, cast: false, recv: false });
    if (tex) scr.material.color.setScalar(0.88);
    box(0.018, 0.010, 0.018, P2.plastic('monbtn', 0xdcdad4, { roughness: 0.44 }), 0, -mh / 2 - 0.008, 0.018, { parent: mg, cast: false });
    // tiny power LED on the chin bezel (emissive cue)
    sph(0.0028, P2.M('monled', { color: 0x1a2030, emissive: 0xbfe0ff, emissiveIntensity: 1.15, roughness: 0.3 }), mw / 2 - 0.030, -mh / 2 - 0.008, 0.0145, { parent: mg, ws: 8, hs: 6, cast: false, recv: false });
    return mg;
  }
  monitor(0.04, 1.07, 1.60, deskTex, Math.PI + 0.06, 0.58, 0.32);   // main center-right monitor
  monitor(0.54, 1.07, 1.50, null, Math.PI - 0.36, 0.52, 0.30);      // angled left monitor (powered off, glossy)
  // monitor stands (VESA neck + weighted base plate with rubber ring)
  for (const [sx, sz, ry] of [[0.04, 1.65, 0.06], [0.56, 1.53, -0.36]]) {
    box(0.046, 0.21, 0.032, P2.metal('monstand', 0x1d1e22, { metalness: 0.6 }), sx, 0.88, sz, { ry });
    rbox(0.09, 0.09, 0.022, 0.008, P2.lam('monvesa', 0x141519, { roughness: 0.42 }), sx - Math.sin(ry) * 0.024, 1.03, sz - Math.cos(ry) * 0.024, { ry, cast: false });
    rbox(0.22, 0.015, 0.16, 0.006, P2.lam('monbase', 0x141519, { roughness: 0.4 }), sx, TY + 0.008, sz - 0.015, { ry });
    cyl(0.02, 0.02, 0.006, P2.rubber('monbasepad'), sx, TY + 0.0015, sz - 0.015, { seg: 12, cast: false });
  }

  // keyboard (cleaner low-contrast keycap rows, calibrated matte plastic top)
  const kbTex = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = '#121317'; g.fillRect(0, 0, w, h);
    const rows = 5, keyW = 26, gap = 3;
    for (let r = 0; r < rows; r++) {
      let x = 8 + (r === 0 ? 12 : 0);
      for (let c = 0; c < 17; c++) {
        const kw = (r === 4 && c > 3 && c < 12) ? 78 : (c === 16 && r < 4 ? 40 : keyW);
        const y = 8 + r * 29;
        g.fillStyle = '#24252c'; g.beginPath(); g.roundRect(x, y, kw, 22, 4); g.fill();
        g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 2, y + 2, kw - 4, 2);
        g.fillStyle = 'rgba(126,146,255,.26)'; g.fillRect(x + 3, y + 20, kw - 6, 2.2);
        x += kw + gap; if (x > w - 20) break;
      }
    }
  });
  mesh(new THREE.BoxGeometry(0.42, 0.020, 0.135), [P2.lam('kbcase', 0x121317, { roughness: 0.5 }), P2.lam('kbcase', 0x121317, { roughness: 0.5 }), P2.M('kbmatt', { map: kbTex, roughness: 0.55, metalness: 0, bumpMap: P2.weaveB, bumpScale: 0.0015 }), P2.lam('kbcase', 0x121317, { roughness: 0.5 }), P2.lam('kbcase', 0x121317, { roughness: 0.5 }), P2.lam('kbcase', 0x121317, { roughness: 0.5 })], 0.05, TY + 0.013, 1.385, { ry: 0.04 });
  // slim wrist rest in front of the keyboard
  rbox(0.40, 0.012, 0.055, 0.006, P2.rubber('wristrest', 0x1c1d22, { roughness: 0.88 }), 0.05, TY + 0.009, 1.305, { ry: 0.04, cast: false });
  // mouse pad + white ergonomic wireless mouse on right (-x) wing (matching photos 1 & 2!)
  rbox(0.17, 0.004, 0.22, 0.012, P2.fabric('mousepad', 0x15161b, { bumpScale: 0.003 }), -0.22, TY + 0.002, 1.41, { ry: 0.10, cast: false });
  // procedural mouse -> hidden fallback: part_22 swaps in the Razer Viper V2 Pro GLB (window.__deskMouseProc, skipped by part_08 merge)
  const deskMouseProc = new THREE.Group(); deskMouseProc.name = '__deskMouseProc'; scene.add(deskMouseProc);
  window.__deskMouseProc = deskMouseProc;
  sph(1, P2.plastic('mousewhite', 0xeceae4, { roughness: 0.32 }), -0.22, TY + 0.026, 1.40, { sc: [0.035, 0.023, 0.058], ry: 0.12, parent: deskMouseProc });
  box(0.010, 0.008, 0.024, P2.plastic('mousewheel', 0x18191d, { roughness: 0.5 }), -0.22, TY + 0.047, 1.386, { ry: 0.12, parent: deskMouseProc });
  // dark headphones resting on desk -> hidden fallback: part_22 swaps in the FiiO FT1 GLB (window.__deskHpProc, skipped by part_08 merge)
  const hpM = P2.plastic('headphones', 0x1e1d22, { roughness: 0.42, metalness: 0.3 });
  const deskHpProc = new THREE.Group(); deskHpProc.name = '__deskHpProc'; scene.add(deskHpProc);
  window.__deskHpProc = deskHpProc;
  cyl(0.046, 0.046, 0.048, hpM, 0.28, TY + 0.048, 1.42, { rz: Math.PI / 2, ry: 0.4, parent: deskHpProc });
  cyl(0.046, 0.046, 0.048, hpM, 0.35, TY + 0.048, 1.38, { rz: Math.PI / 2, ry: 0.4, parent: deskHpProc });
  mesh(new THREE.TorusGeometry(0.078, 0.013, 8, 20, Math.PI), hpM, 0.315, TY + 0.052, 1.40, { ry: 0.4, rz: 0.15, parent: deskHpProc });
  // white tissue on left (+x) end of desk (visible in photo 4)
  sph(1, P2.fabric('tissue', 0xdcdad4, { bumpScale: 0.003 }), 0.54, TY + 0.022, 1.32, { sc: [0.06, 0.024, 0.05], ry: 0.4 });

  // right (-x) end of desk: ZERO bottle, white bottle, remote, copper vase, dark leafy plant, charger cord (matches photos 1 & 4!)
  zeroBottle(-0.34, TY, 1.48, 0.96);
  cyl(0.028, 0.030, 0.155, P2.plastic('deskbottle', 0xe9e7e1, { roughness: 0.36 }), -0.29, TY + 0.078, 1.54);
  cyl(0.014, 0.014, 0.024, P2.plastic('deskcap', 0xc83a28, { roughness: 0.42 }), -0.29, TY + 0.165, 1.54);
  buildLedRemote(-0.27, TY + 0.010, 1.40, -0.35, scene);   // interactive LED strip controller remote (near the wall LED switch)
  // copper/amber geometric cup/vase + dark plant
  cyl(0.046, 0.034, 0.15, P2.metal('coppervase', 0xc27a48, { metalness: 0.62 }), -0.38, TY + 0.075, 1.66, { seg: 8 });
  const plantM = P2.M('deskplant', { color: 0x1e251c, roughness: 0.86, metalness: 0, side: THREE.DoubleSide, bumpMap: P2.weaveB, bumpScale: 0.002 });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, tilt = rr(0.20, 0.65), len = rr(0.22, 0.34);
    const pg = new THREE.Group(); pg.position.set(-0.38, TY + 0.14, 1.66); pg.rotation.set(0, a, 0); scene.add(pg);
    mesh(new THREE.PlaneGeometry(0.026, len), plantM, 0, len / 2, 0, { rx: Math.PI / 2 - tilt, parent: pg, cast: false });
  }
  tube([[-0.25, 0.36, 1.77], [-0.30, 0.48, 1.72], [-0.35, TY + 0.02, 1.52], [-0.30, TY + 0.012, 1.38]], 0.005, P2.plastic('cablewhite', 0xe6e2da, { roughness: 0.5 }), { seg: 20 });

  // PC tower under the right (-x) end of the desk, front facing North (-z) with TWO bright blue-violet ring fans (matches photo 4!)
  const pcx = -0.28, pcz = 1.42;
  const pcBodyM = P2.lam('pcbody', 0x121216, { roughness: 0.42, metalness: 0.12 });
  rbox(0.21, 0.47, 0.44, 0.01, pcBodyM, pcx, 0.255, pcz);
  // rubber feet + tinted tempered-glass side panel
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.02, 0.022, 0.014, P2.rubber('pcfoot'), pcx + sx * 0.075, 0.009, pcz + sz * 0.17, { seg: 10, cast: false });
  plane(0.40, 0.43, P2.glassPanel('pcglass', 0x111324, 0.62), pcx + 0.107, 0.255, pcz, { ry: Math.PI / 2, cast: false });
  // front fascia recessed panel + top I/O strip (fans mount proud of it)
  rbox(0.17, 0.41, 0.012, 0.01, P2.lam('pcfront', 0x0d0e11, { roughness: 0.4 }), pcx, 0.255, pcz - 0.223, { cast: false });
  box(0.12, 0.008, 0.006, P2.M('pcstrip', { color: 0x0a0c14, emissive: 0x7d94ff, emissiveIntensity: 1.0, roughness: 0.3 }), pcx, 0.462, pcz - 0.228, { cast: false });
  // ring fans: HDR-cool MeshBasic rings + inner hub glow + blade silhouettes (in front of the fascia)
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.56, 0.76, 1.48), toneMapped: false });
  const discMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 0.23, 0.78), toneMapped: false });
  const bladeMat = P2.lam('pcblade', 0x151a2e, { roughness: 0.38, metalness: 0.2 });
  const fanGlow = [];
  for (const fy of [0.35, 0.17]) {
    const ring = mesh(new THREE.TorusGeometry(0.064, 0.011, 8, 28), ringMat, pcx, fy, pcz - 0.231, { cast: false, recv: false });
    const disc = mesh(new THREE.CircleGeometry(0.056, 24), discMat, pcx, fy, pcz - 0.233, { ry: Math.PI, cast: false, recv: false });
    // 7 dark blade fins + hub cap inside the glowing ring
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; box(0.008, 0.046, 0.004, bladeMat, pcx + Math.sin(a) * 0.024, fy + Math.cos(a) * 0.024, pcz - 0.235, { rz: -a, cast: false }); }
    cyl(0.016, 0.016, 0.008, bladeMat, pcx, fy, pcz - 0.236, { rx: Math.PI / 2, seg: 12, cast: false });
    fanGlow.push(ring, disc);
  }
  const pcLight = new THREE.PointLight(0x465cff, 0.42, 1.8, 2); pcLight.position.set(pcx, 0.28, pcz - 0.36); scene.add(pcLight);
  // small square Tulsi print mounted above main monitor (matches photo 4)
  (() => {
    const tx = imgTex('tulsi');
    rbox(0.28, 0.28, 0.014, 0.004, P2.lam('tulsiframe', 0x121316, { roughness: 0.42 }), 0.04, 1.56, 1.792, { cast: false });
    plane(0.268, 0.268, mat({ map: tx, roughness: 0.54, bumpMap: P2.weaveB, bumpScale: 0.001, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.16 }), 0.04, 1.56, 1.7835, { ry: Math.PI, cast: false });
  })();
  // monitor glow fill
  const monLight = new THREE.PointLight(0x6d7cff, 0.27, 1.8, 2); monLight.position.set(0.04, 1.05, 1.28); scene.add(monLight);
  addCol(-0.46, 1.13, 0.78, 1.80, 0.77);
})();

/* ---------- OFFICE CHAIR (polished chrome 5-star base + segmented espresso leather cushions + fabric side trim) ---------- */
(() => {
  const g = new THREE.Group(); g.position.set(0.10, 0, 0.80); g.rotation.y = 0.14; scene.add(g);
  const leather = P2.leather('chairleather', 0x201a18);
  const leatherDk = P2.leather('chairleatherdk', 0x161211, { roughness: 0.58 });
  const sideFabric = P2.fabric('chairfabric', 0x4b352d);
  const plast = P2.plastic('chairplast', 0x141417, { roughness: 0.46 });
  const wheelM = P2.rubber('chairwheel');
  // 5-star polished chrome base + twin-wheel casters
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.3;
    rbox(0.036, 0.028, 0.31, 0.01, chrome, Math.sin(a) * 0.155, 0.072, Math.cos(a) * 0.155, { ry: a, parent: g });
    // caster: rubber tyre + chrome hub cap (sits on the floor)
    cyl(0.028, 0.028, 0.044, wheelM, Math.sin(a) * 0.295, 0.032, Math.cos(a) * 0.295, { rz: Math.PI / 2, ry: a + Math.PI / 2, parent: g });
    cyl(0.012, 0.012, 0.048, chrome, Math.sin(a) * 0.295, 0.032, Math.cos(a) * 0.295, { rz: Math.PI / 2, ry: a + Math.PI / 2, parent: g, seg: 10, cast: false });
    cyl(0.012, 0.012, 0.03, plast, Math.sin(a) * 0.30, 0.058, Math.cos(a) * 0.30, { parent: g, seg: 10, cast: false });
  }
  cyl(0.028, 0.028, 0.34, chrome, 0, 0.25, 0, { parent: g });
  cyl(0.036, 0.036, 0.06, plast, 0, 0.315, 0, { parent: g });
  cyl(0.044, 0.060, 0.14, plast, 0, 0.40, 0, { parent: g });
  // contoured seat cushion with front piping bead
  rbox(0.54, 0.115, 0.52, 0.055, leather, 0, 0.505, 0.02, { parent: g });
  cyl(0.052, 0.052, 0.51, leather, 0, 0.502, 0.245, { rz: Math.PI / 2, parent: g });
  cyl(0.009, 0.009, 0.46, leatherDk, 0, 0.545, 0.225, { rz: Math.PI / 2, parent: g, seg: 8, cast: false });
  box(0.46, 0.048, 0.46, leatherDk, 0, 0.450, 0, { parent: g });
  // high-back executive backrest with 4 segmented horizontal cushions + brown woven side trim (photo 4)
  const back = new THREE.Group(); back.position.set(0, 0.55, -0.24); back.rotation.x = -0.10; g.add(back);
  rbox(0.49, 0.86, 0.09, 0.04, leatherDk, 0, 0.43, -0.02, { parent: back });
  for (let i = 0; i < 4; i++) {
    const yy = 0.12 + i * 0.205, h = i === 3 ? 0.21 : 0.185;
    rbox(0.46, h, 0.075, 0.034, leather, 0, yy, 0.025, { parent: back });
    // horizontal seam beads between the padded segments
    if (i < 3) cyl(0.007, 0.007, 0.44, leatherDk, 0, yy + 0.098, 0.062, { rz: Math.PI / 2, parent: back, seg: 8, cast: false });
  }
  for (const s of [-1, 1]) {
    rbox(0.065, 0.80, 0.11, 0.028, sideFabric, s * 0.245, 0.42, -0.005, { parent: back, ry: s * -0.18 });
  }
  // curved padded armrests
  for (const s of [-1, 1]) {
    rbox(0.042, 0.25, 0.048, 0.012, plast, s * 0.305, 0.62, 0.03, { parent: g });
    rbox(0.088, 0.042, 0.31, 0.02, leather, s * 0.305, 0.77, 0.06, { parent: g });
    cyl(0.009, 0.009, 0.29, leatherDk, s * 0.305, 0.752, 0.06, { rx: Math.PI / 2, parent: g, seg: 8, cast: false });
  }
  addCol(-0.22, 0.48, 0.42, 1.12, 0.52);
})();

/* ---------- fake contact shadows (shared decals) + wall/floor AO ---------- */
(() => {
  // major furniture footprints — one shared geometry + opacity-tier material, static
  P2.soft(1.90, 2.50, 1.07, -0.71, 0.64);     // bed
  P2.soft(0.95, 0.85, 0.05, -1.50, 0.55);     // cart
  P2.soft(0.80, 0.80, -0.84, -1.24, 0.5);     // fan
  P2.soft(0.95, 1.0, -1.44, -1.44, 0.55);     // fridge
  P2.soft(1.35, 1.5, -1.28, -0.42, 0.55);     // gym
  P2.soft(0.82, 1.45, -1.52, 1.18, 0.55);     // wardrobe on West wall
  P2.soft(1.55, 1.0, 0.16, 1.50, 0.5);        // desk
  P2.soft(1.08, 1.08, 0.12, 0.82, 0.58);      // chair
  // tighter contact bands where plinths/legs meet the floor
  P2.soft(1.44, 0.34, 1.08, 0.12, 0.62);      // bed foot plinth
  P2.soft(0.62, 0.28, -1.48, -1.50, 0.58);    // fridge plinth
  P2.soft(0.52, 1.10, 0.05, -1.52, 0.55);     // cart casters
  P2.soft(0.95, 0.30, 0.16, 1.70, 0.5);       // desk wall-side legs
  // wall/floor ambient-occlusion strips around the bedroom perimeter (under the skirting line)
  P2.soft(3.50, 0.30, 0, -1.66, 0.58, 0.0028);
  P2.soft(3.50, 0.30, 0, 1.66, 0.58, 0.0028);
  P2.soft(0.30, 3.32, -1.66, 0, 0.58, 0.0028);
  P2.soft(0.30, 3.32, 1.66, 0, 0.58, 0.0028);
  // door-bottom gap shadows at the two bedroom doors on the south wall
  P2.soft(0.82, 0.14, 1.26, 1.71, 0.58, 0.0034);
  P2.soft(0.66, 0.16, -0.74, 1.69, 0.5, 0.0034);
})();

/* ---------- bedroom storytelling: floor scuffs, PC cable, slippers, desk sticky notes ---------- */
(() => {
  const scuffTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let k = 0; k < 26; k++) {
      const x = rr(30, w - 30), y = rr(30, h - 30), r = rr(8, 34);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(24,20,18,${rr(0.10, 0.28)})`); gr.addColorStop(1, 'rgba(24,20,18,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * rr(0.8, 1.8), r * rr(0.4, 0.9), rr(0, 3), 0, 7); g.fill();
    }
    for (let k = 0; k < 7; k++) { g.strokeStyle = `rgba(18,14,12,${rr(0.08, 0.18)})`; g.lineWidth = rr(1, 3); g.beginPath(); const x = rr(20, w - 60), y = rr(20, h - 20); g.moveTo(x, y); g.quadraticCurveTo(x + rr(20, 50), y + rr(-10, 10), x + rr(50, 90), y + rr(-8, 8)); g.stroke(); }
  });
  const scuffM = new THREE.MeshBasicMaterial({ map: scuffTex, transparent: true, opacity: 0.46, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const [x, z, s, r] of [[0.10, 0.75, 1.2, 0.4], [0.35, 1.25, 1.0, 1.2], [-0.55, 0.45, 0.9, 0.2], [0.95, 0.25, 1.1, 1.7], [-0.95, 0.95, 0.85, 0.8]]) {
    const p = mesh(new THREE.PlaneGeometry(0.9 * s, 0.9 * s), scuffM, x, 0.0042, z, { rx: -Math.PI / 2, rz: r, cast: false, recv: false });
    p.renderOrder = 1;
  }
  // PC power cable from the tower to the double outlet by the desk
  const cableM = P2.rubber('cable', 0x111114, { roughness: 0.62 });
  tube([[-0.28, 0.10, 1.64], [-0.26, 0.03, 1.68], [-0.24, 0.025, 1.74], [-0.22, 0.06, 1.78], [-0.22, 0.22, 1.785], [-0.22, 0.36, 1.782]], 0.007, cableM, { cast: false });
  // slippers beside the bed (felt fabric + tiny contact shadow)
  const slipM = P2.fabric('slippers', 0x8a8f98);
  for (const [sx, sz, ry] of [[0.28, -0.22, 0.5], [0.40, -0.12, 0.32]]) {
    const s = new THREE.Group(); s.position.set(sx, 0, sz); s.rotation.y = ry; scene.add(s);
    rbox(0.10, 0.035, 0.25, 0.015, slipM, 0, 0.018, 0, { parent: s, cast: false });
    rbox(0.095, 0.05, 0.11, 0.02, slipM, 0, 0.05, -0.06, { parent: s, cast: false });
    P2.soft(0.18, 0.30, sx, sz, 0.5, 0.0038, scene, -ry);
  }
  // sticky notes on the desk edge by the monitor
  const noteCols = [0xf2e27a, 0xf2b8c6, 0xa8d8f0];
  for (let i = 0; i < 3; i++) {
    plane(0.055, 0.055, P2.M('sticky' + i, { color: noteCols[i], roughness: 0.86, metalness: 0, side: THREE.DoubleSide, bumpMap: P2.weaveB, bumpScale: 0.001 }), -0.34 + i * 0.07, 0.770, 1.26 + (i % 2) * 0.03, { rx: -Math.PI / 2, rz: rr(-0.25, 0.25), cast: false });
  }
})();

/* ================= ARENA SCALE ================= */
// Enlarge the whole diorama around the origin. Players, camera and weapons stay at their
// original size, so the same layout now gives noticeably more fighting room.
const worldRoot = new THREE.Group();
[...scene.children].filter(o => o !== camera).forEach(o => worldRoot.add(o));
scene.add(worldRoot);
worldRoot.scale.setScalar(WORLD_SCALE);
ROOM.hw *= WORLD_SCALE; ROOM.hd *= WORLD_SCALE; ROOM.h *= WORLD_SCALE;
colliders.forEach(c => { c.x1 *= WORLD_SCALE; c.x2 *= WORLD_SCALE; c.z1 *= WORLD_SCALE; c.z2 *= WORLD_SCALE; c.top *= WORLD_SCALE; });
if (scene.fog) scene.fog.density /= WORLD_SCALE;
worldRoot.traverse(o => {
  if (o.isPointLight || o.isSpotLight) o.distance *= WORLD_SCALE;
  if (o.isDirectionalLight) {
    const sc = o.shadow.camera;
    sc.left *= WORLD_SCALE; sc.right *= WORLD_SCALE; sc.top *= WORLD_SCALE; sc.bottom *= WORLD_SCALE;
    sc.far *= WORLD_SCALE; sc.updateProjectionMatrix();
  }
});

/* ---------- floating dust in the window light (cheap atmosphere) ---------- */
const dustTex = canvasTex(64, 64, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,247,225,1)'); gr.addColorStop(0.35, 'rgba(255,240,210,.45)'); gr.addColorStop(1, 'rgba(255,240,210,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
const dustN = 80, dustPos = new Float32Array(dustN * 3), dustHome = new Float32Array(dustN * 3);
for (let i = 0; i < dustN; i++) {
  const x = rr(-1.35, 0.95) * WORLD_SCALE, y = rr(0.45, 2.10) * WORLD_SCALE, z = rr(-2.20, -0.78) * WORLD_SCALE;
  dustHome[i * 3] = dustPos[i * 3] = x;
  dustHome[i * 3 + 1] = dustPos[i * 3 + 1] = y;
  dustHome[i * 3 + 2] = dustPos[i * 3 + 2] = z;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dustPts = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  size: 0.017 * WORLD_SCALE, map: dustTex, transparent: true, opacity: 0.16, depthWrite: false,
  blending: THREE.AdditiveBlending, color: 0xfff0d6, sizeAttenuation: true, fog: false, toneMapped: false
}));
scene.add(dustPts);
let dustAtmoF = 0;
function updateAtmosphere(dt, t) {
  if (!dustPts.visible) return;                            // hidden in low quality: skip the per-frame buffer rewrite
  if ((dustAtmoF++ & 1) !== 0) return;                     // dust drifts very slowly: refresh the buffer at 30 Hz (half the uploads, same look)
  for (let i = 0; i < dustN; i++) {
    const j = i * 3, sp = 0.18 + (i % 7) * 0.035;
    dustPos[j] = dustHome[j] + Math.sin(t * sp + i * 1.73) * 0.10 + Math.sin(t * sp * 0.37 + i) * 0.05;
    dustPos[j + 1] = dustHome[j + 1] + Math.sin(t * sp * 0.83 + i * 2.41) * 0.13;
    dustPos[j + 2] = dustHome[j + 2] + Math.cos(t * sp * 0.61 + i * 0.77) * 0.09;
  }
  dustGeo.attributes.position.needsUpdate = true;
}
