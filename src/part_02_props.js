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

/* ---------- BED (head at window wall, side along poster wall) ---------- */
(() => {
  const sheetM = mat({ color: 0x5f6d82, roughness: 0.96, bumpMap: fabricBump, bumpScale: 0.012 });
  const duvetM = mat({ color: 0x9aa6b8, roughness: 1, side: THREE.DoubleSide, bumpMap: fabricBump, bumpScale: 0.02 });
  const creamM = mat({ color: 0xd9d4cb, roughness: 1, side: THREE.DoubleSide, bumpMap: fabricBump, bumpScale: 0.022 });
  rbox(1.4, 0.26, 2.0, 0.04, blackSoft, 1.085, 0.16, -0.72);
  rbox(1.46, 0.21, 2.06, 0.055, sheetM, 1.07, 0.39, -0.72);
  rbox(1.40, 0.05, 1.98, 0.05, mat({ color: 0x64738a, roughness: 0.95 }), 1.07, 0.515, -0.72, { cast: false });
  // slate sheet fold edge
  box(1.46, 0.035, 0.12, mat({ color: 0x6c7a90, roughness: 0.95 }), 1.07, 0.50, -1.62);
  // duvet: rippled plane + drape skirts
  const dg = new THREE.PlaneGeometry(1.6, 1.25, 26, 18); {
    const p = dg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const n = Math.sin(x * 9 + 1) * 0.035 + Math.sin(y * 7.3 + x * 4.1) * 0.045 + Math.sin(x * 3.1 - y * 2.2) * 0.05;
      p.setZ(i, n + 0.05 * Math.exp(-Math.pow((x - 0.35) * 2.2, 2)));
    }
    dg.computeVertexNormals();
  }
  mesh(dg, duvetM, 1.07, 0.585, -0.12, { rx: -Math.PI / 2 });
  // skirts hanging over both sides + foot
  for (const sx of [0.315, 1.825]) {
    const sg = new THREE.PlaneGeometry(1.22, 0.26, 20, 2); const p = sg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 14) * 0.035);
    sg.computeVertexNormals();
    mesh(sg, duvetM, sx, 0.46, -0.12, { ry: sx < 1 ? -Math.PI / 2 : Math.PI / 2 });
  }
  { const sg = new THREE.PlaneGeometry(1.6, 0.24, 20, 2); const p = sg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 12) * 0.04);
    sg.computeVertexNormals(); mesh(sg, duvetM, 1.07, 0.45, 0.515, { ry: 0 }); }
  // bunched cream duvet near the middle
  const cg = new THREE.PlaneGeometry(1.2, 0.55, 16, 10); { const p = cg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 11) * 0.05 + Math.sin(p.getY(i) * 9 + p.getX(i) * 3) * 0.06 + 0.05 * Math.exp(-Math.pow((p.getX(i) - 0.2) * 2.5, 2))); cg.computeVertexNormals(); }
  mesh(cg, creamM, 1.03, 0.655, -0.72, { rx: -Math.PI / 2, rz: 0.12 });
  // pillows
  const pil = (x, y, z, sx, sy, sz, m, ry = 0, rx = 0) => sph(1, m, x, y, z, { sc: [sx, sy, sz], ry, rx, ws: 24, hs: 16 });
  rbox(0.62, 0.17, 0.42, 0.075, mat({ color: 0x8a7f76, roughness: 1 }), 0.80, 0.625, -1.50, { ry: 0.15, rx: 0.06 });
  rbox(0.56, 0.15, 0.40, 0.07, mat({ color: 0x3d3f48, roughness: 1 }), 1.40, 0.625, -1.55, { ry: -0.2, rx: 0.05 });
  const floralTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e7a2b5'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const x = rr(0, w), y = rr(0, h), r = rr(9, 20);
      g.fillStyle = ['#c94a66', '#d86a80', '#b93b58'][i % 3]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = 'rgba(120,30,50,.35)'; g.beginPath(); g.arc(x + r * 0.3, y - r * 0.2, r * 0.45, 0, 7); g.fill();
      g.fillStyle = '#4d7a3c'; g.beginPath(); g.ellipse(x + r * 1.2, y + r * 0.7, r * 0.7, r * 0.28, 0.6, 0, 7); g.fill(); }
  });
  pil(1.06, 0.665, -1.30, 0.27, 0.075, 0.19, mat({ map: floralTex, roughness: 1 }), 0.35, 0.1);
  // tablet + charger + cable on the bed
  box(0.24, 0.01, 0.17, mat({ color: 0x15161a, roughness: 0.25 }), 0.60, 0.520, -1.02, { ry: 0.5 });
  box(0.245, 0.004, 0.175, mat({ color: 0x232b3a, roughness: 0.1, metalness: 0.3 }), 0.60, 0.527, -1.02, { ry: 0.5 });
  box(0.05, 0.03, 0.05, whitePlastic, 0.50, 0.535, -1.22, { ry: 0.3 });
  tube([[0.51, 0.545, -1.21], [0.56, 0.56, -1.12], [0.64, 0.545, -1.08], [0.68, 0.535, -0.98]], 0.006, whitePlastic, { seg: 30 });
  tube([[0.68, 0.535, -0.98], [0.80, 0.60, -0.92], [0.74, 0.60, -0.82]], 0.006, whitePlastic, { seg: 24 });
  addCol(0.31, -1.78, 1.80, 0.36, 0.57);
})();

/* ---------- PADDED HEADBOARD + BOOMBOX ON THE BACK OF THE BED ---------- */
(() => {
  const wood = mat({ color: 0x281c18, roughness: 0.62 });
  const leather = mat({ color: 0x1d1b21, roughness: 0.86, bumpMap: fabricBump, bumpScale: 0.01 });
  const stitching = mat({ color: 0x7d5a44, roughness: 0.75 });
  const hx = 1.075, hz = -1.748;
  rbox(1.48, 0.78, 0.072, 0.035, wood, hx, 0.68, hz);
  rbox(1.32, 0.60, 0.045, 0.055, leather, hx, 0.715, hz + 0.052);
  rbox(1.52, 0.055, 0.10, 0.025, wood, hx, 1.085, hz);
  rbox(1.34, 0.012, 0.048, 0.005, stitching, hx, 1.012, hz + 0.052, { cast: false });
  for (let ix = 0; ix < 5; ix++) for (let iy = 0; iy < 2; iy++) {
    sph(0.012, mat({ color: 0x0d0c10, roughness: 0.55 }), 0.70 + ix * 0.19, 0.645 + iy * 0.16, hz + 0.081, { cast: false, ws: 8, hs: 6 });
  }

  const B = new THREE.Group(); B.position.set(1.15, 1.2375, -1.70); scene.add(B); BOOMBOX.group = B;
  const bBody = mat({ color: 0x1a1b21, roughness: 0.42, metalness: 0.35 });
  const bPanel = mat({ color: 0x2c303a, roughness: 0.5, metalness: 0.25 });
  const bGrille = mat({ color: 0x08090c, roughness: 0.88 });
  const bMetal = mat({ color: 0x858b96, roughness: 0.25, metalness: 0.82 });
  const bOrange = mat({ color: 0xd65b24, roughness: 0.35, metalness: 0.4 });
  const bLedMat = new THREE.MeshStandardMaterial({ color: 0x16354f, emissive: 0x2b8fff, emissiveIntensity: 0.12, roughness: 0.24, metalness: 0.2 });
  BOOMBOX.ledMat = bLedMat;
  rbox(0.50, 0.25, 0.14, 0.045, bBody, 0, 0, 0, { parent: B });
  rbox(0.53, 0.035, 0.15, 0.02, bPanel, 0, 0.132, 0, { parent: B, cast: false });
  rbox(0.53, 0.03, 0.15, 0.02, bPanel, 0, -0.132, 0, { parent: B, cast: false });
  rbox(0.45, 0.205, 0.012, 0.025, bPanel, 0, 0, 0.071, { parent: B, cast: false });
  for (const sx of [-1, 1]) {
    const gx = sx * 0.148;
    mesh(new THREE.TorusGeometry(0.082, 0.012, 6, 24), bMetal, gx, 0.005, 0.083, { parent: B, cast: false });
    cyl(0.071, 0.071, 0.009, bGrille, gx, 0.005, 0.083, { rx: Math.PI / 2, parent: B, cast: false });
    cyl(0.026, 0.04, 0.018, bPanel, gx, 0.005, 0.09, { rx: Math.PI / 2, parent: B, cast: false });
    cyl(0.012, 0.012, 0.02, bMetal, gx, 0.005, 0.096, { rx: Math.PI / 2, parent: B, cast: false });
  }
  rbox(0.16, 0.085, 0.014, 0.025, bGrille, 0, 0.02, 0.08, { parent: B, cast: false });
  for (const sx of [-1, 1]) mesh(new THREE.TorusGeometry(0.017, 0.004, 6, 16), bMetal, sx * 0.038, 0.02, 0.09, { parent: B, cast: false });
  for (let i = 0; i < 4; i++) box(0.026, 0.022, 0.012, i === 2 ? bOrange : bMetal, -0.075 + i * 0.05, -0.078, 0.083, { parent: B, cast: false });
  box(0.18, 0.01, 0.005, bLedMat, 0, 0.098, 0.081, { parent: B, cast: false });
  mesh(new THREE.TorusGeometry(0.135, 0.014, 6, 20, Math.PI), bMetal, 0, 0.122, 0, { parent: B, cast: false, sc: [1, 0.55, 1] });
  cyl(0.004, 0.004, 0.22, bMetal, -0.22, 0.25, 0.03, { parent: B, cast: false, rz: 0.25 });
  cyl(0.015, 0.015, 0.02, bMetal, -0.22, 0.14, 0.03, { parent: B, cast: false });
})();

/* ---------- NIGHTSTAND CART (window wall, west of bed) ---------- */
(() => {
  const g = new THREE.Group(); scene.add(g);
  const cx = 0.05, cz = -1.52, W = 0.5, D = 0.42, H = 0.68;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.022, H, 0.022, blackMat, cx + sx * (W / 2 - 0.012), H / 2, cz + sz * (D / 2 - 0.012), { parent: g });
  for (const y of [0.035, H * 0.52, H]) box(W, 0.022, D, blackMat, cx, y, cz, { parent: g });
  const ty = H + 0.011;
  zeroBottle(cx - 0.12, ty, cz - 0.10, 1.0, g); zeroBottle(cx - 0.02, ty, cz - 0.12, 0.92, g);
  zeroBottle(cx + 0.13, ty, cz - 0.06, 0.85, g);
  cyl(0.028, 0.03, 0.16, whitePlastic, cx + 0.19, ty + 0.08, cz + 0.10, { parent: g });  // pump bottle
  cyl(0.012, 0.012, 0.05, whitePlastic, cx + 0.19, ty + 0.18, cz + 0.10, { parent: g });
  box(0.055, 0.022, 0.17, whiteMatte, cx - 0.15, ty + 0.011, cz + 0.11, { parent: g, ry: 0.45 }); // remote
  box(0.2, 0.008, 0.26, mat({ color: 0xe6e2da, roughness: 0.9 }), cx + 0.05, ty + 0.004, cz + 0.05, { parent: g, ry: -0.2 });
  box(0.24, 0.03, 0.05, whiteMatte, cx + 0.02, ty + 0.015, cz - 0.16, { parent: g });
  cyl(0.03, 0.03, 0.07, whitePlastic, cx + 0.09, ty + 0.035, cz + 0.16, { parent: g });
  box(0.22, 0.16, 0.26, mat({ color: 0x1d1c20, roughness: 0.9 }), cx - 0.05, 0.37, cz + 0.02, { parent: g, ry: 0.15 }); // clutter shelf 2
  sph(0.09, blackSoft, cx + 0.12, 0.14, cz + 0.02, { sc: [1.1, 0.8, 0.9] });
  cyl(0.04, 0.04, 0.15, whiteMatte, cx - 0.13, 0.12, cz + 0.06, { parent: g });
  // two bottles standing on the floor
  zeroBottle(-0.14, 0, -1.08, 0.95); zeroBottle(-0.03, 0, -1.03, 0.9);
  addCol(-0.22, -1.76, 0.32, -1.28, 0.70);
})();

/* ---------- PEDESTAL FAN ---------- */
let fanBlades = null;
(() => {
  const g = new THREE.Group(); g.position.set(-0.86, 0, -1.26); g.rotation.y = -0.55; scene.add(g);
  const fm = mat({ color: 0xeceae4, roughness: 0.45, metalness: 0.1 });
  for (const a of [0.78, -0.78]) box(0.6, 0.035, 0.055, fm, 0, 0.035, 0, { parent: g, ry: a });
  cyl(0.05, 0.06, 0.06, fm, 0, 0.075, 0, { parent: g });
  cyl(0.02, 0.022, 0.62, fm, 0, 0.38, 0, { parent: g });
  cyl(0.032, 0.032, 0.07, fm, 0, 0.66, 0, { parent: g });
  cyl(0.016, 0.016, 0.36, fm, 0, 0.86, 0, { parent: g });
  const head = new THREE.Group(); head.position.set(0, 1.06, 0); head.rotation.x = -0.14; g.add(head);
  // motor + hub
  cyl(0.046, 0.052, 0.09, fm, 0, 0, -0.085, { rx: Math.PI / 2, parent: head });
  cyl(0.042, 0.042, 0.03, fm, 0, 0, -0.14, { rx: Math.PI / 2, parent: head });
  // cage rings
  for (const [r, zz, tb] of [[0.215, 0.085, 0.007], [0.215, 0.02, 0.007], [0.08, 0.095, 0.006], [0.15, 0.092, 0.005]]) {
    mesh(new THREE.TorusGeometry(r, tb, 6, 36), fm, 0, 0, zz, { parent: head });
  }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; box(0.006, 0.2, 0.005, fm, Math.sin(a) * 0.148, Math.cos(a) * 0.148, 0.092, { parent: head, rz: -a, cast: false }); }
  cyl(0.05, 0.055, 0.05, fm, 0, 0, 0.09, { rx: Math.PI / 2, parent: head });
  // blades
  fanBlades = new THREE.Group(); fanBlades.position.set(0, 0, 0.025); head.add(fanBlades);
  const bm = mat({ color: 0xdfe8ee, roughness: 0.3, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const b = mesh(new THREE.CircleGeometry(0.1, 16), bm, 0, 0, 0, { parent: fanBlades, cast: false });
    b.scale.set(0.62, 1, 1); b.geometry.translate(0, 0.115, 0);
    const pivot = new THREE.Group(); pivot.rotation.z = i * Math.PI * 2 / 3; pivot.add(b); fanBlades.add(pivot); b.rotation.y = 0.35;
  }
  cyl(0.03, 0.03, 0.055, fm, 0, 0, 0.07, { rx: Math.PI / 2, parent: head });
  tube([[0, 0.64, 0.02], [0.1, 0.5, 0.1], [0.05, 0.1, 0.25], [-0.1, 0.02, 0.3]], 0.007, fm, { parent: g, seg: 24 });
  addCol(-1.06, -1.46, -0.66, -1.06, 1.30);
})();

/* ---------- WHITE MINI FRIDGE / CABINET + LEANING PICTURE ---------- */
(() => {
  const bodyM = mat({ color: 0xe9e7e2, roughness: 0.4, metalness: 0.05 });
  rbox(0.54, 0.88, 0.60, 0.035, bodyM, -1.49, 0.44, -1.44);
  box(0.035, 0.80, 0.545, mat({ color: 0xf1efea, roughness: 0.35 }), -1.205, 0.45, -1.44);
  box(0.012, 0.80, 0.012, mat({ color: 0x8f8d88, roughness: 0.6 }), -1.184, 0.45, -1.16);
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
  plane(0.40, 0.56, new THREE.MeshStandardMaterial({ map: pt, roughness: 0.3 }), 0.02, 0, 0, { ry: Math.PI / 2, parent: pg, cast: false });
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
  plane(w, h, mat({ map: tx, roughness: 0.55, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.22 }), x - 0.049, y, z, { ry: -Math.PI / 2, cast: false });
}
framedPoster('morelife', 0.50, 1.775, 0.58, 0.80, 0.64, 0.88);
framedPoster('nwts', 1.335, 1.77, 0.51, 0.73, 0.57, 0.795);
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

/* ---------- CLIMBING BOARD (west wall) + WOOD CLOSET (south wall, SW corner) ---------- */
(() => {
  const wm = mat({ map: woodTex, color: 0xcaa57a, roughness: 0.7, emissive: 0x2a1a0c, emissiveIntensity: 0.35 });
  const wm2 = mat({ map: woodTex, color: 0xb98f62, roughness: 0.72, emissive: 0x241608, emissiveIntensity: 0.3 });
  const darkTrim = mat({ color: 0x4a3320, roughness: 0.8 });
  // --- climbing board on the west wall (z 0.30..1.34) ---
  box(0.42, 2.16, 1.04, wm2, -1.58, 1.08, 0.82);
  box(0.03, 2.08, 0.50, wm, -1.365, 1.07, 0.555);
  box(0.03, 2.08, 0.50, wm, -1.365, 1.07, 1.085);
  box(0.05, 2.08, 0.02, darkTrim, -1.355, 1.07, 1.335);
  box(0.46, 0.05, 1.10, mat({ color: 0x7a5632, roughness: 0.75 }), -1.57, 2.18, 0.82);
  box(0.40, 0.06, 1.00, mat({ color: 0x3a2c20, roughness: 0.8 }), -1.60, 0.03, 0.82);
  // climbing holds — kept inside the panels so nothing pokes past the board edge or into the walkway
  const holdCols = [0x8a6a44, 0x6f5a3a, 0x5d6f45, 0x3f5636, 0x9a8a66, 0x55584f, 0x7a4f34, 0x4a5c3c].map(c => mat({ color: c, roughness: 0.88 }));
  const hg = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 40; i++) {
    const z = rr(0.40, 1.24), y = rr(1.05, 2.02);
    mesh(hg, holdCols[Math.floor(rr(0, holdCols.length))], -1.342, y, z, { sc: [rr(0.016, 0.028), rr(0.028, 0.055), rr(0.032, 0.062)], rx: rr(0, 3), ry: rr(0, 0.6), rz: rr(0, 6) });
  }
  box(0.2, 0.09, 0.22, mat({ color: 0x8a8580, roughness: 0.8 }), -1.6, 2.245, 0.5);
  addCol(-1.79, 0.28, -1.35, 1.36, 2.20);

  // --- built-in wood closet on the SOUTH wall, tucked in the SW corner, right of the cream door ---
  // footprint x [-1.79,-1.31], z [1.42,1.80]; front faces the room (-z) at z = 1.42
  const CW = 0.48, CD = 0.38, CH = 2.16;
  box(CW, CH, CD, wm2, -1.55, CH / 2, 1.80 - CD / 2);                       // carcass
  box(CW - 0.5, 0.04, CD + 0.02, mat({ color: 0x3a2c20, roughness: 0.8 }), -1.55, 0.02, 1.80 - CD / 2); // plinth
  box(CW + 0.03, 0.05, CD + 0.04, mat({ color: 0x7a5632, roughness: 0.75 }), -1.55, CH + 0.02, 1.80 - CD / 2); // top cap
  box(CW / 2 - 0.012, CH - 0.07, 0.028, wm, -1.55 + CW / 4, (CH - 0.05) / 2 + 0.02, 1.80 - CD - 0.014);  // west door panel
  box(CW / 2 - 0.012, CH - 0.07, 0.028, wm, -1.55 - CW / 4, (CH - 0.05) / 2 + 0.02, 1.80 - CD - 0.014);  // east door panel
  box(0.016, CH - 0.09, 0.03, darkTrim, -1.55, (CH - 0.05) / 2 + 0.02, 1.80 - CD - 0.02);                 // center seam
  box(0.03, CH - 0.07, 0.045, darkTrim, -1.31 + 0.012, (CH - 0.05) / 2 + 0.02, 1.80 - CD - 0.012);      // dark east stile facing the gap
  // ivy garland hanging from the top of the closet (east side, by the door gap + across the top)
  const cz0 = 1.80 - CD - 0.075;
  ivy([[-1.335, 2.10, cz0], [-1.34, 1.86, cz0 + 0.02], [-1.335, 1.6, cz0 - 0.01], [-1.34, 1.34, cz0 + 0.015], [-1.335, 1.12, cz0]], Math.PI, { tan: 'x', size: 1.05 });
  ivy([[-1.43, 2.06, cz0], [-1.435, 1.84, cz0 + 0.015], [-1.43, 1.62, cz0 - 0.01], [-1.435, 1.45, cz0 + 0.01]], Math.PI, { tan: 'x', size: 0.95 });
  ivy([[-1.74, 2.11, cz0], [-1.58, 2.13, cz0 + 0.01], [-1.42, 2.11, cz0], [-1.33, 2.08, cz0]], Math.PI, { tan: 'x', size: 0.95 });
  // glossy balls at the bottom of the dark gap
  sph(0.035, mat({ color: 0x8a1418, roughness: 0.15, metalness: 0.4 }), -1.27, 0.035, 1.485);
  sph(0.03, mat({ color: 0x7a2026, roughness: 0.15, metalness: 0.4 }), -1.285, 0.03, 1.42);
  sph(0.026, mat({ color: 0x2a2a55, roughness: 0.15, metalness: 0.4 }), -1.345, 0.026, 1.385);
  addCol(-1.80, 1.40, -1.29, 1.80);
})();

/* ---------- HOME GYM (tectake multi-gym) on the west wall ---------- */
(() => {
  const g = new THREE.Group(); scene.add(g);
  const P = { z: -0.47 };
  const frameM = mat({ color: 0x4a4d55, roughness: 0.42, metalness: 0.6 });
  const armM = mat({ color: 0x5a5d64, roughness: 0.4, metalness: 0.55 });
  const padM = mat({ color: 0x1b1b20, roughness: 0.6 });
  // base
  box(0.92, 0.055, 0.07, frameM, -1.30, 0.03, -0.98, { parent: g });
  box(0.92, 0.055, 0.07, frameM, -1.30, 0.03, 0.04, { parent: g });
  box(0.07, 0.055, 1.06, frameM, -1.725, 0.03, -0.47, { parent: g });
  box(0.07, 0.055, 1.06, frameM, -0.87, 0.03, -0.47, { parent: g });
  // uprights + top beam
  box(0.07, 2.0, 0.07, frameM, -1.56, 1.05, -0.98, { parent: g });
  box(0.07, 2.0, 0.07, frameM, -1.56, 1.05, 0.04, { parent: g });
  box(0.07, 0.07, 1.09, frameM, -1.56, 2.02, -0.47, { parent: g });
  // weight stack tower (south side)
  cyl(0.014, 0.014, 1.85, chrome, -1.60, 1.02, -0.14, { parent: g });
  cyl(0.014, 0.014, 1.85, chrome, -1.42, 1.02, -0.14, { parent: g });
  for (let i = 0; i < 11; i++) box(0.30, 0.045, 0.17, mat({ color: 0x2f323a, roughness: 0.45, metalness: 0.45 }), -1.51, 0.24 + i * 0.048, -0.14, { parent: g });
  box(0.32, 0.035, 0.19, mat({ color: 0x3c3e44, roughness: 0.4, metalness: 0.6 }), -1.51, 0.78, -0.14, { parent: g });
  box(0.05, 0.03, 0.03, chrome, -1.36, 0.50, -0.14, { parent: g });
  box(0.34, 1.25, 0.022, frameM, -1.51, 0.62, -0.235, { parent: g });
  box(0.34, 1.25, 0.022, frameM, -1.51, 0.62, -0.045, { parent: g });
  // seat + backrest (tilted)
  rbox(0.44, 0.08, 0.38, 0.035, padM, -1.20, 0.53, P.z, { parent: g });
  box(0.08, 0.44, 0.08, frameM, -1.28, 0.30, P.z, { parent: g });
  const back = new THREE.Group(); back.position.set(-1.155, 1.07, P.z); back.rotation.z = -0.13; g.add(back);
  rbox(0.115, 0.86, 0.33, 0.045, padM, 0, 0, 0, { parent: back });
  const tk = canvasTex(256, 96, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#e8e6e2'; c.font = 'bold 56px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('tectake', w / 2, h / 2); });
  plane(0.17, 0.06, new THREE.MeshBasicMaterial({ map: tk, transparent: true }), 0.052, 0.10, 0, { ry: Math.PI / 2, parent: back, cast: false, recv: false });
  // curved arms with foam rollers
  for (const az of [-0.76, -0.18]) {
    tube([[-1.56, 1.96, az], [-1.36, 2.0, az], [-1.16, 1.66, az], [-1.09, 1.36, az]], 0.028, armM, { parent: g, seg: 20 });
    cyl(0.055, 0.055, 0.20, padM, -1.06, 1.28, az, { rx: Math.PI / 2, parent: g });
    cyl(0.021, 0.021, 0.11, chrome, -1.06, 1.28, az + (az < -0.4 ? -0.16 : 0.16), { rx: Math.PI / 2, parent: g });
  }
  // overhead boom, pulley, cable, lat bar
  tube([[-1.56, 2.05, P.z], [-1.28, 2.14, P.z], [-0.98, 2.03, P.z]], 0.038, armM, { parent: g, seg: 18 });
  box(0.03, 0.09, 0.05, armM, -0.955, 2.0, P.z, { parent: g });
  cyl(0.045, 0.045, 0.035, blackMat, -0.955, 1.975, P.z, { rx: Math.PI / 2, parent: g });
  cyl(0.006, 0.006, 0.36, steel, -0.955, 1.76, P.z, { parent: g });
  const bar = new THREE.Group(); bar.position.set(-0.955, 1.58, P.z); g.add(bar);
  cyl(0.014, 0.014, 0.56, chrome, 0, 0, 0, { rx: Math.PI / 2, parent: bar });
  for (const s of [-1, 1]) { cyl(0.014, 0.014, 0.17, chrome, 0, -0.04, s * 0.33, { rx: Math.PI / 2 - s * 0.55, parent: bar }); cyl(0.02, 0.02, 0.1, padM, 0, -0.075, s * 0.36, { rx: Math.PI / 2 - s * 0.55, parent: bar }); }
  // pink towel + black garment draped over the seat
  const towelM = mat({ color: 0xf0b3a0, roughness: 0.95, bumpMap: fabricBump, bumpScale: 0.02 });
  box(0.34, 0.035, 0.44, towelM, -1.14, 0.585, P.z, { parent: g });
  cyl(0.05, 0.05, 0.42, towelM, -1.075, 0.575, P.z, { rx: Math.PI / 2, parent: g });
  box(0.035, 0.34, 0.40, towelM, -1.06, 0.42, P.z, { parent: g, rz: 0.04 });
  box(0.035, 0.5, 0.26, mat({ color: 0x15161b, roughness: 0.95 }), -1.04, 0.27, -0.50, { parent: g, rz: -0.03 });
  // laundry pile + plastic bag under the tower
  sph(0.15, mat({ color: 0x241f2e, roughness: 0.95 }), -1.47, 0.12, 0.14, { sc: [1.1, 0.65, 0.9] });
  sph(0.12, mat({ color: 0x4a3a63, roughness: 0.95 }), -1.33, 0.10, 0.19, { sc: [1.0, 0.7, 0.9] });
  sph(0.13, mat({ color: 0xd8d8da, roughness: 0.35, transparent: true, opacity: 0.5 }), -1.42, 0.09, 0.24, { sc: [1.1, 0.75, 0.95] });
  // two paper plates on the floor in front
  cyl(0.115, 0.105, 0.012, mat({ color: 0xf2efe8, roughness: 0.7 }), -0.74, 0.008, -0.62);
  sph(0.035, mat({ color: 0xd8b878, roughness: 0.9 }), -0.74, 0.03, -0.62, { sc: [1.2, 0.5, 1.0] });
  cyl(0.105, 0.095, 0.012, mat({ color: 0xf2efe8, roughness: 0.7 }), -0.66, 0.008, -0.38);
  cyl(0.02, 0.02, 0.004, mat({ color: 0xb03a2a, roughness: 0.7 }), -0.64, 0.016, -0.36);
  addCol(-1.79, -1.02, -0.86, 0.10, 2.10);
})();

/* ---------- DOORS + AC on the south wall ---------- */
(() => {
  const caseM = mat({ color: 0xe7e3db, roughness: 0.6 });
  const darkHardware = mat({ color: 0x3a2c22, roughness: 0.45, metalness: 0.65 });
  function door(cx, tex, handleSide) {
    const w = 0.85, h = 2.04, z = 1.79;
    box(0.07, h + 0.06, 0.06, caseM, cx - w / 2 - 0.035, (h + 0.06) / 2, z, { cast: false });
    box(0.07, h + 0.06, 0.06, caseM, cx + w / 2 + 0.035, (h + 0.06) / 2, z, { cast: false });
    box(w + 0.14, 0.07, 0.06, caseM, cx, h + 0.035, z, { cast: false });
    box(w - 0.02, h - 0.02, 0.045, mat({ map: tex, roughness: 0.62, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 }), cx, (h - 0.02) / 2, z - 0.035);
    // handle + lock (handleSide: -1 = west side of slab, +1 = east side)
    const hx = cx + handleSide * (w / 2 - 0.075), hz = z - 0.075;
    for (const yy of [1.03, 0.925]) {
      cyl(0.027, 0.027, 0.02, darkHardware, hx, yy, hz, { rx: Math.PI / 2 });
    }
    box(0.115, 0.021, 0.021, darkHardware, hx - handleSide * 0.05, 1.03, hz - 0.022);
    box(0.014, 0.014, 0.03, darkHardware, hx, 1.03, hz - 0.008);
  }
  door(-0.735, creamDoorTex, +1);  // door 2 (cream, beside the closet) — handle toward the desk
  door(1.245, greyDoorTex, -1);    // door 1 (east, grey) — handle toward the desk
  for (const [hx, side] of [[-1.155, 0], [1.665, 0]]) for (const yy of [0.3, 1.0, 1.72]) box(0.02, 0.09, 0.03, steel, hx, yy, 1.752, { cast: false });
  // AC above door 2
  const acM = mat({ color: 0xeceae5, roughness: 0.38, metalness: 0.05 });
  box(0.88, 0.27, 0.20, acM, -0.735, 2.36, 1.69);
  box(0.84, 0.17, 0.03, mat({ color: 0xf4f2ee, roughness: 0.3 }), -0.735, 2.395, 1.585);
  box(0.80, 0.035, 0.03, mat({ color: 0x4a4a4e, roughness: 0.6 }), -0.735, 2.245, 1.588);
  sph(0.007, new THREE.MeshBasicMaterial({ color: 0xff3a20 }), -0.645, 2.33, 1.572);
  box(0.38, 0.06, 0.055, acM, -0.09, 2.42, 1.772, { cast: false });
  box(0.05, 0.14, 0.055, acM, 0.075, 2.46, 1.772, { cast: false });
  // switches
  for (const [sx, sy, n] of [[-0.185, 1.30, 1], [0.755, 1.30, 2]]) {
    box(0.088, 0.088, 0.014, whitePlastic, sx, sy, 1.79, { cast: false });
    for (let i = 0; i < n; i++) box(0.026, 0.04, 0.012, mat({ color: 0xf2f0ea, roughness: 0.5 }), sx + (n === 2 ? (i - 0.5) * 0.032 : 0), sy, 1.78, { cast: false });
  }
})();

/* ---------- DESK SETUP (south wall, between the doors) ---------- */
(() => {
  const topM = mat({ color: 0x1a1618, roughness: 0.42, metalness: 0.1 });
  const dx = 0.10, dzf = 1.16;             // front edge
  rbox(1.14, 0.045, 0.64, 0.012, topM, 0.15, 0.745, 1.48);
  cyl(0.0225, 0.0225, 1.14, topM, 0.15, 0.745, dzf + 0.002, { rz: Math.PI / 2 });
  for (const lx of [-0.40, 0.70]) { box(0.045, 0.72, 0.045, darkSteel, lx, 0.36, 1.72); box(0.045, 0.72, 0.045, darkSteel, lx, 0.36, 1.24); box(0.045, 0.04, 0.5, darkSteel, lx, 0.05, 1.48, { rx: 0.0 }); }
  box(0.045, 0.07, 1.04, darkSteel, 0.15, 0.70, 1.50);
  const TY = 0.768;
  // desk mat (carbon weave, purple under light)
  const matTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#1d1c22'; g.fillRect(0, 0, w, h);
    for (let i = -h; i < w; i += 12) { g.strokeStyle = 'rgba(120,120,150,.16)'; g.lineWidth = 3; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.strokeStyle = 'rgba(20,20,26,.5)'; g.beginPath(); g.moveTo(i + 6, 0); g.lineTo(i + 6 + h, h); g.stroke(); }
    g.strokeStyle = 'rgba(230,200,220,.16)'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
  });
  box(0.98, 0.006, 0.43, mat({ map: matTex, roughness: 0.62 }), 0.15, TY + 0.004, 1.41);

  // ---- monitor screens ----
  const gameTex = canvasTex(1024, 576, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.75); sky.addColorStop(0, '#3d3a9a'); sky.addColorStop(0.45, '#7a55c9'); sky.addColorStop(0.8, '#e58a8f'); sky.addColorStop(1, '#f2c06a');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // distant hills
    g.fillStyle = '#2d2460'; g.beginPath(); g.moveTo(0, h * 0.66); g.quadraticCurveTo(w * 0.2, h * 0.52, w * 0.42, h * 0.64); g.quadraticCurveTo(w * 0.65, h * 0.5, w, h * 0.66); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    // ground
    const gr = g.createLinearGradient(0, h * 0.66, 0, h); gr.addColorStop(0, '#b9a83c'); gr.addColorStop(0.5, '#6f9a3a'); gr.addColorStop(1, '#35592a');
    g.fillStyle = gr; g.fillRect(0, h * 0.66, w, h * 0.34);
    g.fillStyle = '#8a7a52'; g.beginPath(); g.moveTo(w * 0.42, h); g.quadraticCurveTo(w * 0.48, h * 0.8, w * 0.56, h * 0.67); g.lineTo(w * 0.63, h * 0.67); g.quadraticCurveTo(w * 0.55, h * 0.82, w * 0.58, h); g.fill();
    // big golden tree
    g.strokeStyle = '#3a2618'; g.lineCap = 'round';
    const branch = (x, y, len, ang, wd, depth) => {
      if (depth <= 0) return; const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      branch(x2, y2, len * 0.72, ang - 0.45 - Math.random() * 0.25, wd * 0.68, depth - 1);
      branch(x2, y2, len * 0.7, ang + 0.4 + Math.random() * 0.25, wd * 0.68, depth - 1);
      if (depth <= 3) for (let i = 0; i < 5; i++) { g.fillStyle = ['#f6c343', '#e89a2a', '#fbe07a', '#ea6d2f'][i % 4]; g.beginPath(); g.arc(x2 + rr(-26, 26), y2 + rr(-26, 26), rr(10, 26), 0, 7); g.fill(); }
    };
    g.save(); branch(w * 0.36, h * 0.74, 120, -Math.PI / 2 - 0.1, 34, 6);
    g.fillStyle = 'rgba(250,190,60,.35)';
    for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(w * 0.36 + rr(-150, 150), h * 0.34 + rr(-110, 80), rr(12, 34), 0, 7); g.fill(); }
    g.restore();
    // character silhouette + lantern
    g.fillStyle = '#1b1430'; g.beginPath(); g.ellipse(w * 0.52, h * 0.74, 22, 44, 0.1, 0, 7); g.fill(); g.beginPath(); g.arc(w * 0.515, h * 0.675, 15, 0, 7); g.fill();
    g.fillStyle = '#ffd47a'; g.beginPath(); g.arc(w * 0.60, h * 0.70, 8, 0, 7); g.fill();
    // UI
    g.fillStyle = 'rgba(12,10,24,.55)'; g.beginPath(); g.roundRect(26, 26, 250, 54, 10); g.fill();
    g.fillStyle = '#ffd76a'; g.fillRect(40, 40, 120, 9); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(40, 58, 170, 7);
    g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(w - 300 + i * 66, h - 66, 54, 40, 8); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, w, 14);
  });
  const deskTex = canvasTex(1024, 576, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#4b3f9e'); bg.addColorStop(0.6, '#3a2f86'); bg.addColorStop(1, '#2a2466');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // wallpaper strip: illustrated landscape
    g.fillStyle = '#e8c95a'; g.beginPath(); g.moveTo(0, h * 0.72); g.quadraticCurveTo(w * 0.35, h * 0.62, w, h * 0.74); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = '#5f8f3e'; g.fillRect(0, h * 0.86, w, h * 0.14);
    for (const tx of [120, 250, 760, 880]) { g.fillStyle = '#231a33'; g.fillRect(tx, h * 0.5, 26, h * 0.36); g.fillStyle = '#2e2242'; g.beginPath(); g.arc(tx + 13, h * 0.48, 42, 0, 7); g.fill(); }
    g.fillStyle = '#b8452f'; for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(rr(600, 960), h * 0.82 + rr(-14, 14), rr(6, 16), 0, 7); g.fill(); }
    // big blue app window
    g.fillStyle = 'rgba(46,54,150,.92)'; g.beginPath(); g.roundRect(70, 40, 880, 330, 26); g.fill();
    g.fillStyle = 'rgba(255,255,255,.10)'; for (let i = 0; i < 3; i++) g.fillRect(110, 78 + i * 26, 140, 9);
    // prompt bar
    g.fillStyle = 'rgba(18,20,38,.92)'; g.beginPath(); g.roundRect(150, 240, 720, 74, 37); g.fill();
    g.fillStyle = '#9aa0b8'; g.font = '600 34px Arial'; g.textBaseline = 'middle';
    g.fillText('+', 188, 279);
    g.fillStyle = '#e9ecf6'; g.font = '500 30px "Segoe UI",Arial'; g.fillText('Ask Hermes anything', 228, 279);
    g.fillStyle = '#aeb6d6'; g.font = '500 20px "Segoe UI",Arial'; g.fillText('DeepSeek V4.1 · Flash', 648, 279);
    g.fillStyle = '#7a82a8'; g.font = '500 18px "Segoe UI",Arial'; g.fillText('Max', 862, 279);
    g.fillStyle = '#f2f4fb'; g.beginPath(); g.arc(826, 279, 20, 0, 7); g.fill();
    // taskbar
    g.fillStyle = 'rgba(236,238,248,.82)'; g.beginPath(); g.roundRect(w / 2 - 210, h - 44, 420, 34, 17); g.fill();
    for (let i = 0; i < 6; i++) { g.fillStyle = ['#3a7bd5', '#e8a33a', '#4aa564', '#c94a4a', '#7a5cd6', '#3aa8b8'][i]; g.beginPath(); g.arc(w / 2 - 150 + i * 60, h - 27, 11, 0, 7); g.fill(); }
  });
  function monitor(cx, cy, tex, ry) {
    const mg = new THREE.Group(); mg.position.set(cx, cy, 1.60); mg.rotation.y = ry; scene.add(mg);
    rbox(0.545, 0.335, 0.03, 0.014, blackMat, 0, 0, 0, { parent: mg });
    const scr = plane(0.52, 0.295, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 0.004, 0.016, { parent: mg, cast: false, recv: false });
    scr.material.color.setScalar(1.12);
    box(0.016, 0.016, 0.02, whiteMatte, 0.0, -0.158, 0.02, { parent: mg, cast: false }); // logo dot on chin
    return mg;
  }
  monitor(0.455, 1.075, gameTex, Math.PI - 0.11);
  monitor(-0.15, 1.075, deskTex, Math.PI + 0.11);
  // monitor stands
  box(0.05, 0.21, 0.035, blackMat, 0.45, 0.88, 1.655); box(0.22, 0.016, 0.16, blackMat, 0.45, TY + 0.008, 1.64);
  box(0.05, 0.21, 0.035, blackMat, -0.155, 0.88, 1.655); box(0.22, 0.016, 0.16, blackMat, -0.155, TY + 0.008, 1.64);

  // keyboard
  const kbTex = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = '#15161a'; g.fillRect(0, 0, w, h);
    const rows = 5, keyW = 26, gap = 3;
    for (let r = 0; r < rows; r++) {
      let x = 8 + (r === 0 ? 12 : 0);
      for (let c = 0; c < 17; c++) {
        const kw = (r === 4 && c > 3 && c < 12) ? 78 : (c === 16 && r < 4 ? 40 : keyW);
        const y = 8 + r * 29;
        const gr = g.createLinearGradient(0, y, 0, y + 22); gr.addColorStop(0, '#d8d6d2'); gr.addColorStop(0.55, '#a8a6a8'); gr.addColorStop(1, '#3a3a42');
        g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, kw, 22, 4); g.fill();
        g.fillStyle = 'rgba(255,170,110,.35)'; g.fillRect(x + 3, y + 20, kw - 6, 2.5);
        x += kw + gap; if (x > w - 20) break;
      }
    }
  });
  const kb = mesh(new THREE.BoxGeometry(0.45, 0.022, 0.14), [blackMat, blackMat, mat({ map: kbTex, roughness: 0.55 }), blackMat, blackMat, blackMat], 0.08, TY + 0.014, 1.365);
  // mouse, headphones, card
  sph(1, mat({ color: 0xe9a8b7, roughness: 0.38 }), 0.335, TY + 0.024, 1.415, { sc: [0.036, 0.024, 0.06], ry: -0.15 });
  box(0.012, 0.01, 0.03, blackMat, 0.335, TY + 0.047, 1.40, { ry: -0.15 });
  const hpM = mat({ color: 0x3d2328, roughness: 0.4, metalness: 0.35 });
  cyl(0.048, 0.048, 0.05, hpM, 0.19, TY + 0.05, 1.44, { rz: Math.PI / 2, ry: 0.4 });
  cyl(0.048, 0.048, 0.05, hpM, 0.26, TY + 0.05, 1.40, { rz: Math.PI / 2, ry: 0.4 });
  mesh(new THREE.TorusGeometry(0.082, 0.014, 8, 20, Math.PI), mat({ color: 0x2a1a1e, roughness: 0.5 }), 0.225, TY + 0.055, 1.42, { ry: 0.4, rz: 0.15 });
  tube([[0.26, TY + 0.03, 1.38], [0.31, TY + 0.022, 1.44], [0.36, TY + 0.02, 1.38], [0.44, TY + 0.02, 1.45]], 0.006, mat({ color: 0x9a6a70, roughness: 0.7 }), { seg: 24 });
  mesh(new THREE.ConeGeometry(0.045, 0.05, 4), mat({ color: 0xe87890, roughness: 0.6 }), 0.30, TY + 0.028, 1.555, { ry: 0.5 });

  // west end: bottles, vase, plant, notes, cloth
  zeroBottle(-0.365, TY, 1.67, 1.0); zeroBottle(-0.405, TY, 1.56, 0.95);
  cyl(0.045, 0.034, 0.16, mat({ color: 0xd9a22b, roughness: 0.4 }), -0.385, TY + 0.08, 1.69);
  const plantM = mat({ color: 0x20241c, roughness: 0.9, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, tilt = rr(0.15, 0.6), len = rr(0.24, 0.36);
    const pg = new THREE.Group(); pg.position.set(-0.385, TY + 0.15, 1.69); pg.rotation.set(0, a, 0); scene.add(pg);
    mesh(new THREE.PlaneGeometry(0.022, len), plantM, 0, len / 2, 0, { rx: Math.PI / 2 - tilt, cast: false });
  }
  for (const [nx, nz, ra] of [[-0.30, 1.45, 0.3], [-0.24, 1.52, -0.5]]) plane(0.075, 0.075, mat({ color: 0xe8869c, roughness: 0.8, side: THREE.DoubleSide }), nx, TY + 0.006, nz, { rx: -Math.PI / 2, rz: ra, cast: false });
  sph(1, mat({ color: 0x18181d, roughness: 0.95 }), -0.35, TY + 0.035, 1.33, { sc: [0.09, 0.04, 0.08], ry: 0.4 });

  // PC tower under the desk (west side), glass side facing the room (+x)
  const pcx = -0.295, pcz = 1.42;
  box(0.20, 0.46, 0.42, blackMat, pcx, 0.25, pcz);
  plane(0.38, 0.42, mat({ color: 0x14162a, roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.75 }), pcx + 0.102, 0.25, pcz, { ry: Math.PI / 2, cast: false });
  const fanGlow = [];
  for (const [fy, fz] of [[0.36, pcz - 0.06], [0.16, pcz - 0.06]]) {
    const ring = mesh(new THREE.TorusGeometry(0.063, 0.012, 8, 26), new THREE.MeshBasicMaterial({ color: 0x6a7cff, toneMapped: false }), pcx + 0.104, fy, fz, { ry: Math.PI / 2, cast: false, recv: false });
    const disc = mesh(new THREE.CircleGeometry(0.055, 24), new THREE.MeshBasicMaterial({ color: 0x2a2f8a, toneMapped: false }), pcx + 0.104, fy, fz, { ry: Math.PI / 2, cast: false, recv: false });
    fanGlow.push(ring, disc);
  }
  plane(0.03, 0.44, new THREE.MeshBasicMaterial({ color: 0x3344cc, toneMapped: false }), pcx + 0.103, 0.25, pcz - 0.20, { ry: Math.PI / 2, cast: false });
  const pcLight = new THREE.PointLight(0x5060ff, 0.55, 1.7, 2); pcLight.position.set(pcx + 0.25, 0.3, pcz - 0.05); scene.add(pcLight);
  // cables + wall socket
  box(0.12, 0.08, 0.015, whitePlastic, -0.395, 0.32, 1.79, { cast: false });
  tube([[pcx, 0.44, pcz - 0.1], [-0.36, 0.7, 1.7], [-0.40, 0.36, 1.78]], 0.007, whitePlastic, { seg: 16 });
  // small framed Tulsi print above the monitors
  box(0.39, 0.39, 0.025, blackMat, 0.19, 1.64, 1.792, { cast: false });
  (() => { const tx = imgTex('tulsi'); plane(0.35, 0.35, mat({ map: tx, roughness: 0.6, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.4 }), 0.19, 1.64, 1.777, { ry: Math.PI, cast: false }); })();
  // monitor glow fill
  const monLight = new THREE.PointLight(0x8a7cff, 0.38, 1.7, 2); monLight.position.set(0.12, 1.0, 1.28); scene.add(monLight);
  addCol(-0.46, 1.13, 0.76, 1.80, 0.77);
})();

/* ---------- OFFICE CHAIR ---------- */
(() => {
  const g = new THREE.Group(); g.position.set(0.10, 0, 0.80); g.rotation.y = 0.12; scene.add(g);
  const leather = mat({ color: 0x2a2220, roughness: 0.5, metalness: 0.04, bumpMap: fabricBump, bumpScale: 0.01 });
  const leatherDk = mat({ color: 0x1e1817, roughness: 0.55 });
  const plast = mat({ color: 0x141417, roughness: 0.5 });
  // 5-star base
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.3;
    box(0.31, 0.035, 0.05, plast, Math.sin(a) * 0.15, 0.075, Math.cos(a) * 0.15, { ry: a, parent: g });
    cyl(0.032, 0.032, 0.05, blackMat, Math.sin(a) * 0.29, 0.035, Math.cos(a) * 0.29, { rz: Math.PI / 2, ry: a + Math.PI / 2, parent: g });
  }
  cyl(0.03, 0.03, 0.36, chrome, 0, 0.27, 0, { parent: g });
  cyl(0.045, 0.062, 0.14, plast, 0, 0.42, 0, { parent: g });
  // seat
  rbox(0.53, 0.115, 0.52, 0.055, leather, 0, 0.505, 0.02, { parent: g });
  cyl(0.05, 0.05, 0.52, leather, 0, 0.505, 0.25, { rz: Math.PI / 2, parent: g });
  box(0.46, 0.05, 0.46, leatherDk, 0, 0.452, 0, { parent: g });
  // backrest
  const back = new THREE.Group(); back.position.set(0, 0.56, -0.25); back.rotation.x = -0.11; g.add(back);
  rbox(0.50, 0.87, 0.125, 0.05, leather, 0, 0.435, 0, { parent: back });
  for (const s of [-1, 1]) { box(0.09, 0.60, 0.16, leather, s * 0.225, 0.42, 0.045, { parent: back, ry: s * -0.25, rz: s * 0.03 }); box(0.08, 0.2, 0.15, leatherDk, s * 0.24, 0.05, 0.05, { parent: back }); }
  for (const yy of [0.22, 0.44, 0.66]) box(0.40, 0.012, 0.008, leatherDk, 0, yy, -0.058, { parent: back, cast: false });
  rbox(0.35, 0.17, 0.085, 0.035, leatherDk, 0, 0.73, -0.085, { parent: back });
  // armrests
  for (const s of [-1, 1]) {
    box(0.045, 0.26, 0.05, plast, s * 0.30, 0.63, 0.03, { parent: g });
    rbox(0.09, 0.04, 0.31, 0.02, plast, s * 0.30, 0.775, 0.06, { parent: g });
    box(0.07, 0.018, 0.26, mat({ color: 0x232326, roughness: 0.7 }), s * 0.30, 0.80, 0.06, { parent: g });
  }
  addCol(-0.22, 0.48, 0.42, 1.12, 0.52);
})();


/* ---------- fake contact shadows (blob AO under furniture) ---------- */
(() => {
  blob(1.85, 2.45, 1.07, -0.71, 0.60);     // bed
  blob(0.95, 0.85, 0.05, -1.50, 0.55);     // cart
  blob(0.78, 0.78, -0.86, -1.30, 0.45);    // fan
  blob(0.95, 1.0, -1.44, -1.44, 0.55);     // fridge
  blob(1.35, 1.5, -1.28, -0.46, 0.60);     // gym
  blob(0.75, 1.4, -1.50, 0.82, 0.50);      // climbing board
  blob(0.85, 0.65, -1.55, 1.58, 0.50);     // closet
  blob(1.55, 1.0, 0.15, 1.50, 0.48);       // desk
  blob(1.08, 1.08, 0.12, 0.82, 0.62);      // chair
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
