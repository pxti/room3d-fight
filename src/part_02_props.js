/* ================= FURNITURE & PROPS ================= */

const BOTTLE_PROPS = [];
const BOOMBOX = { group: null, led: null, ledMat: null };

/* ---------- small reusable builders ---------- */
function zeroBottle(x, y, z, s = 1, parent = scene) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); parent.add(g);
  const body = mat({ color: 0xdfe9ee, roughness: 0.15, transparent: true, opacity: 0.62 });
  mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.17, 14), body, 0, 0.085, 0, { parent: g });
  mesh(new THREE.CylinderGeometry(0.016, 0.03, 0.035, 12), body, 0, 0.187, 0, { parent: g });
  cyl(0.017, 0.017, 0.03, mat({ color: 0xd5281e, roughness: 0.45 }), 0, 0.218, 0, { parent: g });
  const lab = canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#d5281e'; c.fillRect(0, 0, w, 14); c.fillStyle = '#20242c'; c.font = 'bold 30px Arial'; c.textAlign = 'center'; c.fillText('ZERO', w / 2, 50); });
  mesh(new THREE.CylinderGeometry(0.0345, 0.0355, 0.07, 14, 1, true), mat({ map: lab, roughness: 0.5 }), 0, 0.10, 0, { parent: g, cast: false });
  BOTTLE_PROPS.push(g);
  return g;
}

/* ---------- BED (NE corner: dark frame, visible mattress edge, slate sheet, rumpled sage duvet, pillows) ---------- */
(() => {
  const frameM = mat({ color: 0x161518, roughness: 0.72 });
  const mattressM = mat({ color: 0xd8d3c9, roughness: 1, bumpMap: fabricBump, bumpScale: 0.01, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.5 });
  const sheetM = mat({ color: 0x485c6b, roughness: 1, bumpMap: fabricBump, bumpScale: 0.008, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.5 });
  const duvetM = mat({ color: 0x838d7e, roughness: 1, side: THREE.DoubleSide, bumpMap: fabricBump, bumpScale: 0.010, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.5 });
  // bed base + visible mattress trim
  rbox(1.42, 0.24, 2.02, 0.03, frameM, 1.08, 0.14, -0.74);
  rbox(1.40, 0.15, 1.98, 0.04, mattressM, 1.07, 0.32, -0.74);
  // fitted slate-blue sheet with subtle crease ripples
  rbox(1.44, 0.14, 2.02, 0.045, sheetM, 1.07, 0.43, -0.74);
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
  // pillows (dark taupe-brown bolster + folded corner pillow, matching photos 2 & 3)
  rbox(0.56, 0.15, 0.34, 0.072, mat({ color: 0x352e2a, roughness: 0.96, bumpMap: fabricBump, bumpScale: 0.015 }), 0.90, 0.575, -1.56, { ry: 0.08, rx: 0.05 });
  rbox(0.46, 0.14, 0.36, 0.068, mat({ color: 0x8e8b7c, roughness: 0.96, bumpMap: fabricBump, bumpScale: 0.015 }), 1.54, 0.575, -1.54, { ry: -0.18, rx: 0.04 });
  // tablet + small white earbuds case on the bed
  rbox(0.24, 0.011, 0.17, 0.004, mat({ color: 0x15161a, roughness: 0.25 }), 0.62, 0.511, -1.36, { ry: 0.42 });
  plane(0.215, 0.145, mat({ color: 0x1d232e, roughness: 0.08, metalness: 0.25 }), 0.62, 0.518, -1.36, { rx: -Math.PI / 2, rz: -0.42, cast: false });
  rbox(0.055, 0.022, 0.044, 0.01, whitePlastic, 0.86, 0.518, -1.16, { ry: 0.25 });
  addCol(0.31, -1.78, 1.80, 0.36, 0.57);
})();

/* ---------- NIGHTSTAND CART + COMPACT BOOMBOX (window wall, west of bed) ---------- */
(() => {
  const g = new THREE.Group(); scene.add(g);
  const cx = 0.05, cz = -1.52, W = 0.50, D = 0.42, H = 0.68;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cyl(0.011, 0.011, H - 0.03, blackMat, cx + sx * (W / 2 - 0.014), H / 2 + 0.015, cz + sz * (D / 2 - 0.014), { parent: g, seg: 10 });
    cyl(0.018, 0.018, 0.02, blackMat, cx + sx * (W / 2 - 0.014), 0.018, cz + sz * (D / 2 - 0.014), { rz: Math.PI / 2, parent: g, seg: 10 });
  }
  for (const y of [0.055, H * 0.52, H]) rbox(W, 0.022, D, 0.008, blackMat, cx, y, cz, { parent: g });
  // wire basket rails around top shelf
  for (const sz of [-1, 1]) box(W, 0.008, 0.008, darkSteel, cx, H + 0.045, cz + sz * (D / 2 - 0.01), { parent: g, cast: false });
  const ty = H + 0.011;
  zeroBottle(cx - 0.16, ty, cz - 0.11, 0.92, g);
  zeroBottle(cx + 0.16, ty, cz - 0.10, 0.88, g);
  cyl(0.026, 0.028, 0.15, whitePlastic, cx + 0.18, ty + 0.075, cz + 0.10, { parent: g });  // pump bottle
  cyl(0.011, 0.011, 0.045, whitePlastic, cx + 0.18, ty + 0.17, cz + 0.10, { parent: g });
  rbox(0.05, 0.018, 0.16, 0.006, whiteMatte, cx - 0.16, ty + 0.01, cz + 0.10, { parent: g, ry: 0.35 }); // remote
  box(0.22, 0.16, 0.26, mat({ color: 0x1d1c20, roughness: 0.9 }), cx - 0.05, 0.37, cz + 0.02, { parent: g, ry: 0.15 }); // shelf 2 clutter
  cyl(0.04, 0.04, 0.15, whiteMatte, cx - 0.13, 0.13, cz + 0.06, { parent: g });
  // two bottles standing on the floor beside cart
  zeroBottle(-0.14, 0, -1.08, 0.95); zeroBottle(-0.03, 0, -1.03, 0.9);

  // sleek interactive boombox on the nightstand cart (keeps E-BOOMBOX gameplay right by the bed)
  const B = new THREE.Group(); B.position.set(cx, ty + 0.095, cz - 0.01); B.scale.setScalar(0.68); scene.add(B); BOOMBOX.group = B;
  const bBody = mat({ color: 0x1a1b21, roughness: 0.4, metalness: 0.35 });
  const bPanel = mat({ color: 0x2c303a, roughness: 0.48, metalness: 0.25 });
  const bGrille = mat({ color: 0x08090c, roughness: 0.88 });
  const bMetal = mat({ color: 0x9aa0ac, roughness: 0.22, metalness: 0.86 });
  const bOrange = mat({ color: 0xd65b24, roughness: 0.35, metalness: 0.4 });
  const bLedMat = new THREE.MeshStandardMaterial({ color: 0x16354f, emissive: 0x2b8fff, emissiveIntensity: 0.14, roughness: 0.24, metalness: 0.2 });
  BOOMBOX.ledMat = bLedMat;
  rbox(0.50, 0.24, 0.14, 0.045, bBody, 0, 0, 0, { parent: B });
  rbox(0.53, 0.032, 0.15, 0.018, bPanel, 0, 0.128, 0, { parent: B, cast: false });
  rbox(0.53, 0.028, 0.15, 0.018, bPanel, 0, -0.128, 0, { parent: B, cast: false });
  rbox(0.45, 0.198, 0.012, 0.024, bPanel, 0, 0, 0.071, { parent: B, cast: false });
  for (const sx of [-1, 1]) {
    const gx = sx * 0.148;
    mesh(new THREE.TorusGeometry(0.080, 0.012, 8, 24), bMetal, gx, 0.004, 0.082, { parent: B, cast: false });
    cyl(0.069, 0.069, 0.009, bGrille, gx, 0.004, 0.082, { rx: Math.PI / 2, parent: B, cast: false });
    cyl(0.025, 0.038, 0.018, bPanel, gx, 0.004, 0.089, { rx: Math.PI / 2, parent: B, cast: false });
    cyl(0.011, 0.011, 0.02, bMetal, gx, 0.004, 0.095, { rx: Math.PI / 2, parent: B, cast: false });
  }
  rbox(0.15, 0.08, 0.014, 0.022, bGrille, 0, 0.018, 0.08, { parent: B, cast: false });
  for (const sx of [-1, 1]) mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 16), bMetal, sx * 0.036, 0.018, 0.089, { parent: B, cast: false });
  for (let i = 0; i < 4; i++) box(0.026, 0.022, 0.012, i === 2 ? bOrange : bMetal, -0.075 + i * 0.05, -0.076, 0.083, { parent: B, cast: false });
  box(0.18, 0.01, 0.005, bLedMat, 0, 0.094, 0.081, { parent: B, cast: false });
  mesh(new THREE.TorusGeometry(0.135, 0.014, 6, 20, Math.PI), bMetal, 0, 0.118, 0, { parent: B, cast: false, sc: [1, 0.55, 1] });
  cyl(0.004, 0.004, 0.20, bMetal, -0.22, 0.23, 0.03, { parent: B, cast: false, rz: 0.25 });
  cyl(0.015, 0.015, 0.02, bMetal, -0.22, 0.13, 0.03, { parent: B, cast: false });

  addCol(-0.22, -1.76, 0.32, -1.28, 0.72);
})();

/* ---------- PEDESTAL FAN (upgraded 4-arm X-stand + 5-blade rotor) ---------- */
let fanBlades = null;
(() => {
  const g = new THREE.Group(); g.position.set(-0.84, 0, -1.24); g.rotation.y = -0.62; scene.add(g);
  const fm = mat({ color: 0xefede7, roughness: 0.40, metalness: 0.08 });
  const fc = mat({ color: 0xd0cec8, roughness: 0.55 });
  for (const a of [0.785, -0.785]) {
    rbox(0.64, 0.026, 0.044, 0.01, fm, 0, 0.024, 0, { parent: g, ry: a });
  }
  for (const a of [0.785, -0.785, 2.356, -2.356]) {
    cyl(0.024, 0.026, 0.018, blackMat, Math.cos(a) * 0.30, 0.009, Math.sin(a) * 0.30, { parent: g, seg: 10, cast: false });
  }
  cyl(0.042, 0.058, 0.07, fm, 0, 0.062, 0, { parent: g });
  cyl(0.021, 0.023, 0.56, fm, 0, 0.36, 0, { parent: g });
  cyl(0.030, 0.030, 0.055, fc, 0, 0.65, 0, { parent: g });
  cyl(0.015, 0.015, 0.37, chrome, 0, 0.85, 0, { parent: g });
  // control box on neck
  rbox(0.05, 0.14, 0.06, 0.014, fm, 0, 0.72, 0.015, { parent: g });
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
  // 5 translucent curved blades
  fanBlades = new THREE.Group(); fanBlades.position.set(0, 0, 0.032); head.add(fanBlades);
  const bm = mat({ color: 0xe6eef4, roughness: 0.18, transparent: true, opacity: 0.76, side: THREE.DoubleSide });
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
  const bodyM = mat({ color: 0xe9e7e2, roughness: 0.4, metalness: 0.05 });
  rbox(0.54, 0.88, 0.60, 0.035, bodyM, -1.49, 0.44, -1.44);
  rbox(0.035, 0.80, 0.545, 0.012, mat({ color: 0xf1efea, roughness: 0.35 }), -1.205, 0.45, -1.44);
  rbox(0.012, 0.80, 0.012, 0.004, mat({ color: 0x8f8d88, roughness: 0.6 }), -1.184, 0.45, -1.16);
  box(0.022, 0.26, 0.035, mat({ color: 0xd8d2c4, roughness: 0.5 }), -1.175, 0.66, -1.195);
  // stickers
  const st1 = canvasTex(64, 48, (g, w, h) => { g.fillStyle = '#1d5a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(6, 8, 34, 5); g.fillRect(6, 18, 44, 3); g.fillRect(6, 25, 40, 3); g.fillRect(6, 32, 26, 3); });
  const st2 = canvasTex(64, 48, (g, w, h) => { g.fillStyle = '#2666b5'; g.fillRect(0, 0, w, h); g.fillStyle = '#eaf4ff'; g.beginPath(); g.arc(20, 24, 10, 0, 7); g.fill(); g.fillRect(36, 14, 20, 5); g.fillRect(36, 24, 20, 4); });
  plane(0.07, 0.05, new THREE.MeshBasicMaterial({ map: st1 }), -1.184, 0.76, -1.37, { ry: Math.PI / 2, cast: false, recv: false });
  plane(0.07, 0.05, new THREE.MeshBasicMaterial({ map: st2 }), -1.184, 0.69, -1.37, { ry: Math.PI / 2, cast: false, recv: false });
  // items on top
  const ty = 0.88;
  cyl(0.105, 0.105, 0.012, whiteMatte, -1.50, ty + 0.006, -1.57);
  cyl(0.10, 0.10, 0.012, whiteMatte, -1.49, ty + 0.019, -1.565);
  cyl(0.085, 0.07, 0.045, mat({ color: 0xeeb0ac, roughness: 0.6 }), -1.46, ty + 0.03, -1.25);
  zeroBottle(-1.62, ty, -1.40, 1.0); zeroBottle(-1.55, ty, -1.34, 0.95); zeroBottle(-1.36, ty, -1.36, 1.0); zeroBottle(-1.33, ty, -1.46, 1.05);
  cyl(0.034, 0.036, 0.25, mat({ color: 0x24262a, roughness: 0.4, metalness: 0.3 }), -1.40, ty + 0.125, -1.60);
  // leaning framed picture
  const pg = new THREE.Group(); pg.position.set(-1.705, 1.20, -1.44); pg.rotation.z = 0.10; scene.add(pg);
  box(0.035, 0.62, 0.46, blackMat, 0, 0, 0, { parent: pg });
  const pt = canvasTex(256, 340, (g, w, h) => {
    g.fillStyle = '#f0ede6'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9a948c'); gr.addColorStop(0.55, '#4c4842'); gr.addColorStop(1, '#1c1a18');
    g.fillStyle = gr; g.fillRect(24, 24, w - 48, h - 48);
    g.strokeStyle = 'rgba(235,230,220,.5)'; g.lineWidth = 5;
    for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(w / 2, h * 0.78, 30 + i * 14, 14 + i * 7, 0, Math.PI, Math.PI * 2); g.stroke(); }
    g.fillStyle = 'rgba(240,235,225,.6)'; g.fillRect(0, h * 0.55, w, 3);
  });
  plane(0.40, 0.56, new THREE.MeshStandardMaterial({ map: pt, roughness: 0.18 }), 0.02, 0, 0, { ry: Math.PI / 2, parent: pg, cast: false });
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
  box(0.03, matH + 0.03, matW + 0.03, blackMat, x - 0.028, y, z);
  plane(matW, matH, mat({ color: 0xf1eee6, roughness: 0.9 }), x - 0.046, y, z, { ry: -Math.PI / 2, cast: false });
  plane(w, h, mat({ map: tx, roughness: 0.50, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.18 }), x - 0.049, y, z, { ry: -Math.PI / 2, cast: false });
  // subtle reflective glass pane over the poster (like photo 3)
  plane(matW - 0.01, matH - 0.01, glassM, x - 0.052, y, z, { ry: -Math.PI / 2, cast: false, recv: false });
}
framedPoster('morelife', 0.50, 1.74, 0.58, 0.80, 0.64, 0.88);
framedPoster('nwts', 1.335, 1.74, 0.51, 0.73, 0.57, 0.795);
// Wu-Tang plaque + vinyl ornament between the posters
(() => {
  const wt = canvasTex(512, 160, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = '900 118px Impact, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = '#2a2414'; g.strokeText('WU-TANG', w / 2, h / 2 + 4);
    const gr = g.createLinearGradient(0, 10, 0, h - 10); gr.addColorStop(0, '#f0dc9a'); gr.addColorStop(0.5, '#c9a959'); gr.addColorStop(1, '#8d7434');
    g.fillStyle = gr; g.fillText('WU-TANG', w / 2, h / 2 + 4);
  });
  plane(0.3, 0.094, new THREE.MeshStandardMaterial({ map: wt, transparent: true, alphaTest: 0.25, roughness: 0.4, metalness: 0.4, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: 0.55 }), 1.76, 2.01, 0.925, { ry: -Math.PI / 2, cast: false });
  cyl(0.115, 0.115, 0.012, mat({ color: 0x0c0c0e, roughness: 0.28, metalness: 0.2 }), 1.772, 1.77, 0.925, { rz: Math.PI / 2 });
  cyl(0.038, 0.038, 0.016, mat({ color: 0xd8401c, roughness: 0.5 }), 1.764, 1.77, 0.925, { rz: Math.PI / 2 });
  cyl(0.012, 0.012, 0.018, whiteMatte, 1.762, 1.77, 0.925, { rz: Math.PI / 2 });
  // ivy strands on the poster wall
  ivy([[1.735, 2.14, 0.14], [1.74, 1.94, 0.17], [1.735, 1.72, 0.13], [1.74, 1.5, 0.17], [1.735, 1.28, 0.14]], -Math.PI / 2, { tan: 'z', size: 1.05 });
  ivy([[1.735, 2.12, 0.845], [1.74, 1.94, 0.83], [1.735, 1.78, 0.855], [1.74, 1.62, 0.83]], -Math.PI / 2, { tan: 'z' });
  ivy([[1.735, 2.2, 0.22], [1.74, 2.19, 0.48], [1.735, 2.2, 0.76]], -Math.PI / 2, { tan: 'z', size: 0.9 });
  ivy([[1.735, 2.12, 1.64], [1.74, 1.95, 1.66], [1.735, 1.75, 1.63], [1.74, 1.55, 1.66], [1.735, 1.3, 1.64]], -Math.PI / 2, { tan: 'z', size: 1.05 });
})();

/* ---------- WOOD WARDROBE (West wall, SW corner, facing East into the room — matches photos 1, 2, 4) ---------- */
(() => {
  const wardrobeTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#7e5a3b'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 140; k++) {
      const y = rr(0, h); g.strokeStyle = `rgba(${rr(42, 92)},${rr(26, 60)},${rr(15, 36)},${rr(0.10, 0.30)})`;
      g.lineWidth = rr(0.9, 3.2); g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 48) g.lineTo(x, y + Math.sin(x * 0.02 + k) * rr(2, 8)); g.stroke();
    }
    // subtle dark foliage/leaf print speckles visible on the doors in photos 1, 2, 4
    for (let i = 0; i < 65; i++) {
      g.fillStyle = `rgba(38,52,32,${rr(0.10, 0.26)})`;
      g.beginPath(); g.ellipse(rr(20, w - 20), rr(20, h - 20), rr(7, 18), rr(4, 11), rr(0, 3), 0, 7); g.fill();
    }
  });
  const wm = mat({ map: wardrobeTex, color: 0xb68d65, roughness: 0.72, bumpMap: woodTex, bumpScale: 0.008 });
  const wmCarcass = mat({ map: woodTex, color: 0x9b7450, roughness: 0.76 });
  const darkTrim = mat({ color: 0x2c2017, roughness: 0.8 });
  // placed along West wall in SW corner: x [-1.80..-1.28], z [0.60..1.77], height 2.12, front faces East (+x at x = -1.28)
  const W = 0.52, D = 1.17, H = 2.12, wx = -1.80 + W / 2, wz = 1.185;
  box(W, H, D, wmCarcass, wx, H / 2, wz);                                        // carcass
  box(W + 0.02, 0.04, D + 0.02, mat({ color: 0x38281c, roughness: 0.8 }), wx, 0.02, wz); // plinth
  box(W + 0.03, 0.04, D + 0.03, mat({ color: 0x6f4f33, roughness: 0.75 }), wx, H + 0.02, wz); // top cap
  // two tall front doors facing East (+x)
  box(0.026, H - 0.07, D / 2 - 0.014, wm, -1.272, (H - 0.04) / 2 + 0.02, wz - D / 4);
  box(0.026, H - 0.07, D / 2 - 0.014, wm, -1.272, (H - 0.04) / 2 + 0.02, wz + D / 4);
  box(0.030, H - 0.08, 0.018, darkTrim, -1.268, (H - 0.04) / 2 + 0.02, wz);     // center vertical shadow seam
  // small round wood/bronze knobs
  for (const kz of [wz - 0.07, wz + 0.07]) sph(0.015, darkTrim, -1.250, 0.96, kz, { cast: false });
  // wire storage basket + box on top of the wardrobe (visible in photos 1 & 2)
  const bskM = mat({ color: 0x3b3d42, roughness: 0.4, metalness: 0.75 });
  box(0.28, 0.008, 0.36, bskM, wx + 0.06, H + 0.044, wz + 0.14, { cast: false });
  for (const sy of [H + 0.14]) {
    box(0.28, 0.008, 0.008, bskM, wx + 0.06, sy, wz + 0.14 - 0.18, { cast: false });
    box(0.28, 0.008, 0.008, bskM, wx + 0.06, sy, wz + 0.14 + 0.18, { cast: false });
    box(0.008, 0.008, 0.36, bskM, wx + 0.06 - 0.14, sy, wz + 0.14, { cast: false });
    box(0.008, 0.008, 0.36, bskM, wx + 0.06 + 0.14, sy, wz + 0.14, { cast: false });
  }
  for (const sx of [-0.136, 0.136]) for (const sz of [-0.176, 0.176]) box(0.008, 0.10, 0.008, bskM, wx + 0.06 + sx, H + 0.092, wz + 0.14 + sz, { cast: false });
  box(0.16, 0.09, 0.22, mat({ color: 0x8a857e, roughness: 0.82 }), wx + 0.04, H + 0.085, wz - 0.24);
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
  const frameM = mat({ color: 0x26282e, roughness: 0.42, metalness: 0.62 });
  const armM = mat({ color: 0x383b42, roughness: 0.38, metalness: 0.58 });
  const padM = mat({ color: 0x16161b, roughness: 0.62, bumpMap: fabricBump, bumpScale: 0.008 });
  // base
  box(0.92, 0.055, 0.07, frameM, -1.30, 0.03, P.z - 0.51, { parent: g });
  box(0.92, 0.055, 0.07, frameM, -1.30, 0.03, P.z + 0.51, { parent: g });
  box(0.07, 0.055, 1.06, frameM, -1.725, 0.03, P.z, { parent: g });
  box(0.07, 0.055, 1.06, frameM, -0.87, 0.03, P.z, { parent: g });
  // uprights + top beam
  box(0.07, 2.0, 0.07, frameM, -1.56, 1.05, P.z - 0.51, { parent: g });
  box(0.07, 2.0, 0.07, frameM, -1.56, 1.05, P.z + 0.51, { parent: g });
  box(0.07, 0.07, 1.09, frameM, -1.56, 2.02, P.z, { parent: g });
  // weight stack tower (south side)
  cyl(0.014, 0.014, 1.85, chrome, -1.60, 1.02, P.z + 0.33, { parent: g });
  cyl(0.014, 0.014, 1.85, chrome, -1.42, 1.02, P.z + 0.33, { parent: g });
  for (let i = 0; i < 11; i++) box(0.30, 0.045, 0.17, mat({ color: 0x2a2d34, roughness: 0.45, metalness: 0.45 }), -1.51, 0.24 + i * 0.048, P.z + 0.33, { parent: g });
  box(0.32, 0.035, 0.19, mat({ color: 0x3c3e44, roughness: 0.4, metalness: 0.6 }), -1.51, 0.78, P.z + 0.33, { parent: g });
  box(0.05, 0.03, 0.03, chrome, -1.36, 0.50, P.z + 0.33, { parent: g });
  box(0.34, 1.25, 0.022, frameM, -1.51, 0.62, P.z + 0.235, { parent: g });
  box(0.34, 1.25, 0.022, frameM, -1.51, 0.62, P.z + 0.425, { parent: g });
  // seat + backrest (tilted)
  rbox(0.44, 0.08, 0.38, 0.035, padM, -1.20, 0.53, P.z, { parent: g });
  box(0.08, 0.44, 0.08, frameM, -1.28, 0.30, P.z, { parent: g });
  const back = new THREE.Group(); back.position.set(-1.155, 1.07, P.z); back.rotation.z = -0.13; g.add(back);
  rbox(0.115, 0.86, 0.33, 0.045, padM, 0, 0, 0, { parent: back });
  const tk = canvasTex(256, 96, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#e8e6e2'; c.font = 'bold 56px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('tectake', w / 2, h / 2); });
  plane(0.17, 0.06, new THREE.MeshBasicMaterial({ map: tk, transparent: true }), 0.052, 0.12, 0, { ry: Math.PI / 2, parent: back, cast: false, recv: false });
  // curved arms with foam rollers
  for (const az of [P.z - 0.29, P.z + 0.29]) {
    tube([[-1.56, 1.96, az], [-1.36, 2.0, az], [-1.16, 1.66, az], [-1.09, 1.36, az]], 0.026, armM, { parent: g, seg: 20 });
    cyl(0.052, 0.052, 0.20, padM, -1.06, 1.28, az, { rx: Math.PI / 2, parent: g });
    cyl(0.020, 0.020, 0.11, chrome, -1.06, 1.28, az + (az < P.z ? -0.16 : 0.16), { rx: Math.PI / 2, parent: g });
  }
  // overhead boom, pulley, cable, wide curved lat bar (silhouetted near ceiling like photos 1 & 2)
  tube([[-1.56, 2.05, P.z], [-1.26, 2.16, P.z], [-0.94, 2.08, P.z]], 0.036, armM, { parent: g, seg: 18 });
  box(0.03, 0.09, 0.05, armM, -0.92, 2.05, P.z, { parent: g });
  cyl(0.045, 0.045, 0.035, blackMat, -0.92, 2.02, P.z, { rx: Math.PI / 2, parent: g });
  cyl(0.005, 0.005, 0.24, steel, -0.92, 1.90, P.z, { parent: g });
  const bar = new THREE.Group(); bar.position.set(-0.92, 1.78, P.z); g.add(bar);
  cyl(0.013, 0.013, 0.64, chrome, 0, 0, 0, { rx: Math.PI / 2, parent: bar });
  for (const s of [-1, 1]) {
    cyl(0.013, 0.013, 0.20, chrome, 0, -0.045, s * 0.38, { rx: Math.PI / 2 - s * 0.50, parent: bar });
    cyl(0.019, 0.019, 0.11, padM, 0, -0.085, s * 0.42, { rx: Math.PI / 2 - s * 0.50, parent: bar });
  }
  // cream/beige towel + black garment draped over the seat
  const towelM = mat({ color: 0xdccbb8, roughness: 1, bumpMap: fabricBump, bumpScale: 0.010, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.5 });
  rbox(0.34, 0.04, 0.44, 0.02, towelM, -1.14, 0.585, P.z, { parent: g });
  cyl(0.05, 0.05, 0.42, towelM, -1.075, 0.575, P.z, { rx: Math.PI / 2, parent: g });
  box(0.035, 0.34, 0.40, towelM, -1.06, 0.42, P.z, { parent: g, rz: 0.04 });
  box(0.035, 0.48, 0.26, mat({ color: 0x15161b, roughness: 0.95 }), -1.04, 0.27, P.z - 0.03, { parent: g, rz: -0.03 });
  // shrink-wrapped 6-pack of water bottles on the floor beside the gym (clearly visible in photos 1, 2, 3!)
  const packG = new THREE.Group(); packG.position.set(-0.96, 0, P.z + 0.62); packG.rotation.y = 0.22; g.add(packG);
  const wBtlM = mat({ color: 0xcbe3ee, roughness: 0.16, transparent: true, opacity: 0.68 });
  const wCapM = mat({ color: 0x2674c4, roughness: 0.4 });
  for (let ix = 0; ix < 2; ix++) for (let iz = 0; iz < 3; iz++) {
    const bx = (ix - 0.5) * 0.088, bz = (iz - 1) * 0.088;
    cyl(0.038, 0.038, 0.23, wBtlM, bx, 0.115, bz, { parent: packG, seg: 12 });
    cyl(0.015, 0.015, 0.02, wCapM, bx, 0.24, bz, { parent: packG, seg: 10, cast: false });
  }
  rbox(0.19, 0.23, 0.28, 0.018, mat({ color: 0xeaf2f8, roughness: 0.2, transparent: true, opacity: 0.24 }), 0, 0.125, 0, { parent: packG, cast: false });
  // two paper plates on the floor in front
  cyl(0.11, 0.10, 0.012, mat({ color: 0xf2efe8, roughness: 0.7 }), -0.74, 0.008, -0.60);
  cyl(0.10, 0.09, 0.012, mat({ color: 0xf2efe8, roughness: 0.7 }), -0.66, 0.008, -0.36);
  addCol(-1.79, -0.98, -0.86, 0.14, 2.10);
})();

/* ---------- DOORS + AC + OUTLETS on the south wall ---------- */
(() => {
  const caseM = mat({ color: 0xd6cdc0, roughness: 0.58 });
  const darkHardware = mat({ color: 0x352a22, roughness: 0.42, metalness: 0.68 });
  function door(cx, tex, handleSide) {
    const w = 0.85, h = 2.04, z = 1.79;
    rbox(0.07, h + 0.06, 0.06, 0.008, caseM, cx - w / 2 - 0.035, (h + 0.06) / 2, z, { cast: false });
    rbox(0.07, h + 0.06, 0.06, 0.008, caseM, cx + w / 2 + 0.035, (h + 0.06) / 2, z, { cast: false });
    rbox(w + 0.14, 0.07, 0.06, 0.008, caseM, cx, h + 0.035, z, { cast: false });
    box(w - 0.02, h - 0.02, 0.045, mat({ map: tex, roughness: 0.60, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 }), cx, (h - 0.02) / 2, z - 0.035);
    const hx = cx + handleSide * (w / 2 - 0.075), hz = z - 0.075;
    for (const yy of [1.03, 0.925]) {
      cyl(0.024, 0.024, 0.018, darkHardware, hx, yy, hz, { rx: Math.PI / 2 });
    }
    rbox(0.115, 0.018, 0.018, 0.006, darkHardware, hx - handleSide * 0.05, 1.03, hz - 0.020);
    box(0.014, 0.014, 0.026, darkHardware, hx, 1.03, hz - 0.008);
  }
  // the cream door under the AC is built with its hinge in part_02b_living.js so it can open into the living room
  door(1.26, oakDoorTex, -1);     // light-oak door = portal to the bathroom (see part_02b_living.js)
  for (const [hx] of [[-1.16], [1.68]]) for (const yy of [0.3, 1.0, 1.72]) box(0.02, 0.09, 0.03, steel, hx, yy, 1.752, { cast: false });
  // split AC above cream door (sculpted front fascia + red LED display + horizontal conduit turning up)
  const acM = mat({ color: 0xeae8e3, roughness: 0.34, metalness: 0.06 });
  rbox(0.88, 0.27, 0.20, 0.032, acM, -0.74, 2.36, 1.69);
  rbox(0.84, 0.16, 0.04, 0.018, mat({ color: 0xf4f2ee, roughness: 0.28 }), -0.74, 2.395, 1.585);
  box(0.80, 0.035, 0.03, mat({ color: 0x3b3c40, roughness: 0.6 }), -0.74, 2.245, 1.588);
  sph(0.007, new THREE.MeshBasicMaterial({ color: 0xff2818, toneMapped: false }), -0.62, 2.33, 1.568);
  box(0.06, 0.012, 0.005, steel, -0.74, 2.31, 1.564, { cast: false });
  // AC conduit exiting East side (+x) and turning up toward the ceiling
  rbox(0.46, 0.055, 0.052, 0.012, acM, -0.07, 2.41, 1.772, { cast: false });
  rbox(0.055, 0.16, 0.052, 0.012, acM, 0.145, 2.465, 1.772, { cast: false });
  // wall switches & double power outlet (matches photos 1 & 4)
  for (const [sx, sy, n] of [[-0.22, 1.30, 1], [0.80, 1.30, 2]]) {
    rbox(0.088, 0.088, 0.014, 0.004, whitePlastic, sx, sy, 1.79, { cast: false });
    for (let i = 0; i < n; i++) box(0.026, 0.042, 0.012, mat({ color: 0xf2f0ea, roughness: 0.48 }), sx + (n === 2 ? (i - 0.5) * 0.032 : 0), sy, 1.78, { cast: false });
  }
  // double EU wall outlet low by the right end of the desk
  rbox(0.145, 0.082, 0.016, 0.006, whitePlastic, -0.22, 0.36, 1.79, { cast: false });
  for (const ox of [-0.255, -0.185]) cyl(0.024, 0.024, 0.012, whiteMatte, ox, 0.36, 1.782, { rx: Math.PI / 2, cast: false });
})();

/* ---------- DESK SETUP (south wall, contoured gaming desk + PC tower with 2 blue front ring fans) ---------- */
(() => {
  const topM = mat({ color: 0x161518, roughness: 0.44, metalness: 0.12 });
  // contoured gaming desk top (cutout notch on front edge + wing on West side matching photos 1 & 2)
  const deskShape = new THREE.Shape();
  deskShape.moveTo(-0.58, -0.32); deskShape.lineTo(0.58, -0.32);
  deskShape.lineTo(0.58, 0.24); deskShape.lineTo(0.30, 0.32);
  deskShape.lineTo(0.16, 0.25); deskShape.lineTo(-0.18, 0.25);
  deskShape.lineTo(-0.32, 0.32); deskShape.lineTo(-0.58, 0.32); deskShape.closePath();
  const deskGeo = new THREE.ExtrudeGeometry(deskShape, { depth: 0.034, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 });
  deskGeo.rotateX(-Math.PI / 2);
  mesh(deskGeo, topM, 0.16, 0.728, 1.48);
  for (const lx of [-0.38, 0.70]) {
    box(0.044, 0.71, 0.044, darkSteel, lx, 0.355, 1.72);
    box(0.044, 0.71, 0.044, darkSteel, lx, 0.355, 1.24);
    box(0.044, 0.038, 0.52, darkSteel, lx, 0.045, 1.48);
  }
  box(0.045, 0.065, 1.04, darkSteel, 0.16, 0.695, 1.50);
  const TY = 0.768;
  // desk mat
  const matTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#18181e'; g.fillRect(0, 0, w, h);
    for (let i = -h; i < w; i += 12) { g.strokeStyle = 'rgba(110,112,140,.14)'; g.lineWidth = 3; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); }
    g.strokeStyle = 'rgba(210,195,215,.14)'; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
  });
  box(0.92, 0.005, 0.40, mat({ map: matTex, roughness: 0.65 }), 0.16, TY + 0.003, 1.41);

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
    rbox(mw + 0.022, mh + 0.028, 0.026, 0.012, blackMat, 0, 0, 0, { parent: mg });
    const scrMat = tex
      ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
      : new THREE.MeshPhysicalMaterial({ color: 0x07080c, roughness: 0.10, metalness: 0.15, clearcoat: 0.9, clearcoatRoughness: 0.08 });
    const scr = plane(mw, mh, scrMat, 0, 0.004, 0.015, { parent: mg, cast: false, recv: false });
    if (tex) scr.material.color.setScalar(1.06);
    box(0.018, 0.010, 0.018, whiteMatte, 0, -mh / 2 - 0.008, 0.018, { parent: mg, cast: false });
    return mg;
  }
  monitor(0.04, 1.07, 1.60, deskTex, Math.PI + 0.06, 0.58, 0.32);   // main center-right monitor
  monitor(0.54, 1.07, 1.50, null, Math.PI - 0.36, 0.52, 0.30);      // angled left monitor (powered off, glossy)
  // monitor stands
  for (const [sx, sz, ry] of [[0.04, 1.65, 0.06], [0.56, 1.53, -0.36]]) {
    box(0.046, 0.21, 0.032, blackMat, sx, 0.88, sz, { ry });
    rbox(0.22, 0.015, 0.16, 0.006, blackMat, sx, TY + 0.008, sz - 0.015, { ry });
  }

  // keyboard
  const kbTex = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = '#121317'; g.fillRect(0, 0, w, h);
    const rows = 5, keyW = 26, gap = 3;
    for (let r = 0; r < rows; r++) {
      let x = 8 + (r === 0 ? 12 : 0);
      for (let c = 0; c < 17; c++) {
        const kw = (r === 4 && c > 3 && c < 12) ? 78 : (c === 16 && r < 4 ? 40 : keyW);
        const y = 8 + r * 29;
        g.fillStyle = '#24252c'; g.beginPath(); g.roundRect(x, y, kw, 22, 4); g.fill();
        g.fillStyle = 'rgba(130,150,255,.32)'; g.fillRect(x + 3, y + 20, kw - 6, 2.2);
        x += kw + gap; if (x > w - 20) break;
      }
    }
  });
  mesh(new THREE.BoxGeometry(0.42, 0.020, 0.135), [blackMat, blackMat, mat({ map: kbTex, roughness: 0.52 }), blackMat, blackMat, blackMat], 0.05, TY + 0.013, 1.385, { ry: 0.04 });
  // white ergonomic wireless mouse on right (-x) wing (matching photos 1 & 2!)
  sph(1, mat({ color: 0xeceae4, roughness: 0.32 }), -0.22, TY + 0.023, 1.40, { sc: [0.035, 0.023, 0.058], ry: 0.12 });
  box(0.010, 0.008, 0.024, blackMat, -0.22, TY + 0.044, 1.386, { ry: 0.12 });
  // dark headphones resting on desk
  const hpM = mat({ color: 0x1e1d22, roughness: 0.45, metalness: 0.3 });
  cyl(0.046, 0.046, 0.048, hpM, 0.28, TY + 0.048, 1.42, { rz: Math.PI / 2, ry: 0.4 });
  cyl(0.046, 0.046, 0.048, hpM, 0.35, TY + 0.048, 1.38, { rz: Math.PI / 2, ry: 0.4 });
  mesh(new THREE.TorusGeometry(0.078, 0.013, 8, 20, Math.PI), hpM, 0.315, TY + 0.052, 1.40, { ry: 0.4, rz: 0.15 });
  // white tissue on left (+x) end of desk (visible in photo 4)
  sph(1, whiteMatte, 0.54, TY + 0.022, 1.32, { sc: [0.06, 0.024, 0.05], ry: 0.4 });

  // right (-x) end of desk: ZERO bottle, white bottle, remote, copper vase, dark leafy plant, charger cord (matches photos 1 & 4!)
  zeroBottle(-0.34, TY, 1.48, 0.96);
  cyl(0.028, 0.030, 0.155, whitePlastic, -0.29, TY + 0.078, 1.54);
  cyl(0.014, 0.014, 0.024, mat({ color: 0xc83a28, roughness: 0.4 }), -0.29, TY + 0.165, 1.54);
  rbox(0.046, 0.016, 0.145, 0.006, whiteMatte, -0.27, TY + 0.010, 1.40, { ry: -0.35 });
  // copper/amber geometric cup/vase + dark plant
  cyl(0.046, 0.034, 0.15, mat({ color: 0xc27a48, roughness: 0.36, metalness: 0.45 }), -0.38, TY + 0.075, 1.66, { seg: 8 });
  const plantM = mat({ color: 0x1e251c, roughness: 0.85, side: THREE.DoubleSide });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, tilt = rr(0.20, 0.65), len = rr(0.22, 0.34);
    const pg = new THREE.Group(); pg.position.set(-0.38, TY + 0.14, 1.66); pg.rotation.set(0, a, 0); scene.add(pg);
    mesh(new THREE.PlaneGeometry(0.026, len), plantM, 0, len / 2, 0, { rx: Math.PI / 2 - tilt, parent: pg, cast: false });
  }
  tube([[-0.25, 0.36, 1.77], [-0.30, 0.48, 1.72], [-0.35, TY + 0.02, 1.52], [-0.30, TY + 0.012, 1.38]], 0.005, whitePlastic, { seg: 20 });

  // PC tower under the right (-x) end of the desk, front facing North (-z) with TWO bright blue-violet ring fans (matches photo 4!)
  const pcx = -0.28, pcz = 1.42;
  rbox(0.21, 0.47, 0.44, 0.01, blackMat, pcx, 0.255, pcz);
  plane(0.40, 0.43, mat({ color: 0x111324, roughness: 0.08, metalness: 0.45, transparent: true, opacity: 0.72 }), pcx + 0.107, 0.255, pcz, { ry: Math.PI / 2, cast: false });
  const fanGlow = [];
  for (const fy of [0.35, 0.17]) {
    const ring = mesh(new THREE.TorusGeometry(0.064, 0.011, 8, 28), new THREE.MeshBasicMaterial({ color: 0x5878ff, toneMapped: false }), pcx, fy, pcz - 0.223, { cast: false, recv: false });
    const disc = mesh(new THREE.CircleGeometry(0.056, 24), new THREE.MeshBasicMaterial({ color: 0x2030a8, toneMapped: false }), pcx, fy, pcz - 0.222, { ry: Math.PI, cast: false, recv: false });
    fanGlow.push(ring, disc);
  }
  const pcLight = new THREE.PointLight(0x465cff, 0.65, 1.8, 2); pcLight.position.set(pcx, 0.28, pcz - 0.36); scene.add(pcLight);
  // small square Tulsi print mounted above main monitor (matches photo 4)
  (() => {
    const tx = imgTex('tulsi');
    box(0.28, 0.28, 0.014, blackMat, 0.04, 1.56, 1.792, { cast: false });
    plane(0.275, 0.275, mat({ map: tx, roughness: 0.52, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.28 }), 0.04, 1.56, 1.783, { ry: Math.PI, cast: false });
  })();
  // monitor glow fill
  const monLight = new THREE.PointLight(0x6d7cff, 0.42, 1.8, 2); monLight.position.set(0.04, 1.05, 1.28); scene.add(monLight);
  addCol(-0.46, 1.13, 0.78, 1.80, 0.77);
})();

/* ---------- OFFICE CHAIR (polished chrome 5-star base + segmented espresso leather cushions + fabric side trim) ---------- */
(() => {
  const g = new THREE.Group(); g.position.set(0.10, 0, 0.80); g.rotation.y = 0.14; scene.add(g);
  const leather = mat({ color: 0x201a18, roughness: 0.48, metalness: 0.04, bumpMap: fabricBump, bumpScale: 0.011 });
  const leatherDk = mat({ color: 0x161211, roughness: 0.54 });
  const sideFabric = mat({ color: 0x4b352d, roughness: 1, bumpMap: fabricBump, bumpScale: 0.008, roughnessMap: weaveORM, aoMap: weaveORM, aoMapIntensity: 0.5 });
  const plast = mat({ color: 0x141417, roughness: 0.46 });
  // 5-star polished chrome base + twin-wheel casters
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.3;
    rbox(0.036, 0.028, 0.31, 0.01, chrome, Math.sin(a) * 0.155, 0.072, Math.cos(a) * 0.155, { ry: a, parent: g });
    cyl(0.028, 0.028, 0.044, blackMat, Math.sin(a) * 0.295, 0.032, Math.cos(a) * 0.295, { rz: Math.PI / 2, ry: a + Math.PI / 2, parent: g });
  }
  cyl(0.028, 0.028, 0.34, chrome, 0, 0.25, 0, { parent: g });
  cyl(0.044, 0.060, 0.14, plast, 0, 0.40, 0, { parent: g });
  // contoured seat cushion
  rbox(0.54, 0.115, 0.52, 0.055, leather, 0, 0.505, 0.02, { parent: g });
  cyl(0.052, 0.052, 0.51, leather, 0, 0.502, 0.245, { rz: Math.PI / 2, parent: g });
  box(0.46, 0.048, 0.46, leatherDk, 0, 0.450, 0, { parent: g });
  // high-back executive backrest with 4 segmented horizontal cushions + brown woven side trim (photo 4)
  const back = new THREE.Group(); back.position.set(0, 0.55, -0.24); back.rotation.x = -0.10; g.add(back);
  rbox(0.49, 0.86, 0.09, 0.04, leatherDk, 0, 0.43, -0.02, { parent: back });
  for (let i = 0; i < 4; i++) {
    const yy = 0.12 + i * 0.205, h = i === 3 ? 0.21 : 0.185;
    rbox(0.46, h, 0.075, 0.034, leather, 0, yy, 0.025, { parent: back });
  }
  for (const s of [-1, 1]) {
    rbox(0.065, 0.80, 0.11, 0.028, sideFabric, s * 0.245, 0.42, -0.005, { parent: back, ry: s * -0.18 });
  }
  // curved padded armrests
  for (const s of [-1, 1]) {
    rbox(0.042, 0.25, 0.048, 0.012, plast, s * 0.305, 0.62, 0.03, { parent: g });
    rbox(0.088, 0.042, 0.31, 0.02, leather, s * 0.305, 0.77, 0.06, { parent: g });
  }
  addCol(-0.22, 0.48, 0.42, 1.12, 0.52);
})();

/* ---------- fake contact shadows (blob AO under furniture) ---------- */
(() => {
  blob(1.85, 2.45, 1.07, -0.71, 0.60);     // bed
  blob(0.95, 0.85, 0.05, -1.50, 0.55);     // cart
  blob(0.78, 0.78, -0.84, -1.24, 0.45);    // fan
  blob(0.95, 1.0, -1.44, -1.44, 0.55);     // fridge
  blob(1.35, 1.5, -1.28, -0.42, 0.60);     // gym
  blob(0.82, 1.45, -1.52, 1.18, 0.58);     // wardrobe on West wall
  blob(1.55, 1.0, 0.16, 1.50, 0.50);       // desk
  blob(1.08, 1.08, 0.12, 0.82, 0.62);      // chair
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
  const scuffM = new THREE.MeshBasicMaterial({ map: scuffTex, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const [x, z, s, r] of [[0.10, 0.75, 1.2, 0.4], [0.35, 1.25, 1.0, 1.2], [-0.55, 0.45, 0.9, 0.2], [0.95, 0.25, 1.1, 1.7], [-0.95, 0.95, 0.85, 0.8]]) {
    const p = mesh(new THREE.PlaneGeometry(0.9 * s, 0.9 * s), scuffM, x, 0.004, z, { rx: -Math.PI / 2, rz: r, cast: false, recv: false });
    p.renderOrder = 1;
  }
  // PC power cable from the tower to the double outlet by the desk
  const cableM = mat({ color: 0x111114, roughness: 0.62 });
  tube([[-0.28, 0.10, 1.64], [-0.26, 0.03, 1.68], [-0.24, 0.025, 1.74], [-0.22, 0.06, 1.78], [-0.22, 0.22, 1.785], [-0.22, 0.36, 1.782]], 0.007, cableM, { cast: false });
  // slippers beside the bed
  const slipM = mat({ color: 0x8a8f98, roughness: 0.95, bumpMap: fabricBump, bumpScale: 0.008 });
  for (const [sx, sz, ry] of [[0.28, -0.22, 0.5], [0.40, -0.12, 0.32]]) {
    const s = new THREE.Group(); s.position.set(sx, 0, sz); s.rotation.y = ry; scene.add(s);
    rbox(0.10, 0.035, 0.25, 0.015, slipM, 0, 0.018, 0, { parent: s, cast: false });
    rbox(0.095, 0.05, 0.11, 0.02, slipM, 0, 0.05, -0.06, { parent: s, cast: false });
  }
  // sticky notes on the desk edge by the monitor
  const noteCols = [0xf2e27a, 0xf2b8c6, 0xa8d8f0];
  for (let i = 0; i < 3; i++) {
    plane(0.055, 0.055, mat({ color: noteCols[i], roughness: 0.85, side: THREE.DoubleSide }), -0.34 + i * 0.07, 0.766, 1.26 + (i % 2) * 0.03, { rx: -Math.PI / 2, rz: rr(-0.25, 0.25), cast: false });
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
  size: 0.017 * WORLD_SCALE, map: dustTex, transparent: true, opacity: 0.24, depthWrite: false,
  blending: THREE.AdditiveBlending, color: 0xfff0d6, sizeAttenuation: true, fog: false, toneMapped: false
}));
scene.add(dustPts);
function updateAtmosphere(dt, t) {
  for (let i = 0; i < dustN; i++) {
    const j = i * 3, sp = 0.18 + (i % 7) * 0.035;
    dustPos[j] = dustHome[j] + Math.sin(t * sp + i * 1.73) * 0.10 + Math.sin(t * sp * 0.37 + i) * 0.05;
    dustPos[j + 1] = dustHome[j + 1] + Math.sin(t * sp * 0.83 + i * 2.41) * 0.13;
    dustPos[j + 2] = dustHome[j + 2] + Math.cos(t * sp * 0.61 + i * 0.77) * 0.09;
  }
  dustGeo.attributes.position.needsUpdate = true;
}
