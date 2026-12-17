/* ================= CHARACTER MODELS + ONLINE MULTIPLAYER (PeerJS / WebRTC) ================= */

/* ---------- stylised humanoid (about 1.8 m tall, origin at the feet, faces -z) ---------- */
function capsule(r, len, m, x, y, z, o = {}) {
  return mesh(new THREE.CapsuleGeometry(r, len, o.cap || 6, o.seg || 12), m, x, y, z, o);
}
function loftMesh(rings, seg, m, x, y, z, o = {}) {
  const pos = [], uvs = [], idx = [], nR = rings.length, stride = seg + 1;
  for (let r = 0; r < nR; r++) {
    const [ry, rx, rz, zOff = 0, xOff = 0] = rings[r];
    const v = r / (nR - 1);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(xOff + Math.cos(a) * rx, ry, zOff + Math.sin(a) * rz);
      uvs.push(i / seg, v);
    }
  }
  for (let r = 0; r < nR - 1; r++) {
    for (let i = 0; i < seg; i++) {
      const a = r * stride + i, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return mesh(g, m, x, y, z, o);
}
function sculptHeadGeo() {
  const g = new THREE.SphereGeometry(0.106, 28, 22);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
    const ny = vy / 0.106;
    vx *= 0.92; vy *= 1.09; vz *= 0.99;
    // temple flatness & cheekbone contour
    if (ny > -0.1 && ny < 0.55) {
      const side = Math.max(0, (Math.abs(vx) - 0.068) / 0.032);
      vx *= 1 - side * 0.06;
    }
    // subtle brow ridge
    if (ny > 0.12 && ny < 0.42 && vz < -0.05) {
      vz -= Math.sin(((ny - 0.12) / 0.30) * Math.PI) * 0.006 * (1 - Math.min(1, Math.abs(vx) / 0.08));
    }
    // sculpted jawline & chin taper
    if (ny < -0.08) {
      const jk = Math.min(1, (-0.08 - ny) / 0.92);
      vx *= 1 - 0.34 * jk * jk;
      if (vz < 0) vz -= 0.015 * jk * (1 - Math.min(1, Math.abs(vx) / 0.085));
      if (vz > 0.02) vz *= 1 - 0.24 * jk;
    }
    p.setXYZ(i, vx, vy, vz);
  }
  g.computeVertexNormals();
  return g;
}
function makeCharacter(opt = {}) {
  const skin = opt.skin ?? 0xd7a07e, shirt = opt.shirt ?? 0x3b6ea8, pants = opt.pants ?? 0x23252e, shoes = opt.shoes ?? 0x14151a, hairC = opt.hair ?? 0x2a1c14;
  const mul = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();
  const g = new THREE.Group();
  const mSkin = mat({ color: skin, roughness: 0.52 });
  const mSkinDk = mat({ color: mul(skin, 0.80), roughness: 0.60 });
  const mSkinHi = mat({ color: new THREE.Color(skin).offsetHSL(0, -0.02, 0.045).getHex(), roughness: 0.46 });
  const mShirt = mat({ color: shirt, roughness: 0.86, bumpMap: fabricBump, bumpScale: 0.006 });
  const mShirtDk = mat({ color: mul(shirt, 0.64), roughness: 0.90, bumpMap: fabricBump, bumpScale: 0.005 });
  const mCuff = mat({ color: mul(shirt, 0.78), roughness: 0.94, bumpMap: fabricBump, bumpScale: 0.005 });
  const mPants = mat({ color: pants, roughness: 0.88, bumpMap: fabricBump, bumpScale: 0.008 });
  const mPantsDk = mat({ color: mul(pants, 0.68), roughness: 0.92 });
  const mShoes = mat({ color: shoes, roughness: 0.42 });
  const mSole = mat({ color: 0xe6e4de, roughness: 0.72 });
  const mSock = mat({ color: 0xc9cbd0, roughness: 0.92 });
  const mHair = mat({ color: hairC, roughness: 0.52 });
  const mHairHi = mat({ color: new THREE.Color(hairC).offsetHSL(0.01, 0.05, 0.075).getHex(), roughness: 0.44 });
  const mDark = mat({ color: 0x14131a, roughness: 0.42 });
  const mIris = mat({ color: opt.eye ?? 0x4a3221, roughness: 0.16 });
  const mWhite = mat({ color: 0xf6f2ec, roughness: 0.24 });
  const mLip = mat({ color: 0xb56a5f, roughness: 0.58 });
  const mLipDk = mat({ color: 0x8a4a44, roughness: 0.62 });
  const mFrame = mat({ color: 0x17181f, roughness: 0.22, metalness: 0.7 });
  const mLens = mat({ color: 0x9ec0de, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.24, side: THREE.DoubleSide });
  const mBuckle = mat({ color: 0xc8ccd4, roughness: 0.2, metalness: 0.9 });

  const HIP = 0.88, TH = 0.43, SH = 0.41;

  /* ---------- legs: jogger pants, ribbed cuffs, layered sneakers ---------- */
  const mkLeg = (sx) => {
    const thigh = new THREE.Group(); thigh.position.set(sx * 0.098, HIP, 0); g.add(thigh);
    loftMesh([
      [0.045, 0.001, 0.001, 0, 0],
      [0.020, 0.080, 0.086, 0.002, 0],
      [-0.06, 0.084, 0.090, -0.003, 0],
      [-0.18, 0.076, 0.082, -0.004, 0],
      [-0.31, 0.066, 0.070, -0.001, 0],
      [-TH, 0.059, 0.062, 0, 0],
      [-TH - 0.012, 0.001, 0.001, 0, 0]
    ], 22, mPants, 0, 0, 0, { parent: thigh });
    // side seam + thigh cargo pocket
    box(0.004, TH - 0.10, 0.006, mPantsDk, sx * 0.078, -0.20, 0.012, { parent: thigh, cast: false });
    rbox(0.024, 0.115, 0.095, 0.009, mPantsDk, sx * 0.080, -0.155, -0.006, { parent: thigh, cast: false });
    rbox(0.028, 0.032, 0.100, 0.008, mPants, sx * 0.083, -0.098, -0.006, { parent: thigh, cast: false }); // pocket flap

    const knee = new THREE.Group(); knee.position.set(0, -TH, 0); thigh.add(knee);
    sph(0.060, mPants, 0, 0.004, 0, { parent: knee, sc: [1, 0.85, 1.02], cast: false });
    loftMesh([
      [0.030, 0.001, 0.001, 0, 0],
      [0.012, 0.058, 0.060, 0, 0],
      [-0.06, 0.062, 0.067, 0.004, 0],
      [-0.14, 0.058, 0.064, 0.008, 0],
      [-0.24, 0.050, 0.053, 0.003, 0],
      [-SH + 0.055, 0.045, 0.047, 0, 0],
      [-SH + 0.045, 0.001, 0.001, 0, 0]
    ], 20, mPants, 0, 0, 0, { parent: knee });
    // ribbed jogger cuff + sock
    cyl(0.047, 0.043, 0.048, mPantsDk, 0, -SH + 0.068, 0, { parent: knee, seg: 18, cast: false });
    cyl(0.040, 0.042, 0.050, mSock, 0, -SH + 0.038, 0, { parent: knee, seg: 16, cast: false });

    // sneaker: sculpted outsole, midsole, upper, toe cap, heel counter, tongue, laces, side stripes
    rbox(0.146, 0.026, 0.298, 0.012, mSole, 0, -SH - 0.021, -0.048, { parent: knee });
    rbox(0.140, 0.014, 0.286, 0.007, mSole, 0, -SH - 0.004, -0.048, { parent: knee, cast: false });
    for (let i = 0; i < 5; i++) box(0.132, 0.006, 0.022, mSole, 0, -SH - 0.033, -0.165 + i * 0.052, { parent: knee, cast: false }); // tread
    rbox(0.136, 0.082, 0.245, 0.038, mShoes, 0, -SH + 0.024, -0.036, { parent: knee });                   // main upper
    mesh(new THREE.SphereGeometry(0.066, 18, 12), mShoes, 0, -SH + 0.014, -0.150, { parent: knee, sc: [1.02, 0.62, 1.08] }); // toe box
    rbox(0.126, 0.052, 0.100, 0.032, mShoes, 0, -SH + 0.004, -0.172, { parent: knee, cast: false });      // toe bumper
    rbox(0.140, 0.070, 0.086, 0.030, mPantsDk, 0, -SH + 0.028, 0.062, { parent: knee, cast: false });      // heel counter
    rbox(0.030, 0.048, 0.020, 0.008, mSole, 0, -SH + 0.074, 0.098, { parent: knee, cast: false });         // heel tab
    rbox(0.086, 0.040, 0.024, 0.010, mShoes, 0, -SH + 0.066, -0.086, { parent: knee, rx: -0.50, cast: false }); // tongue
    rbox(0.096, 0.020, 0.120, 0.008, mPantsDk, 0, -SH + 0.058, -0.060, { parent: knee, rx: -0.25, cast: false }); // eyestay
    for (let i = 0; i < 4; i++) box(0.062, 0.006, 0.008, mSole, 0, -SH + 0.070 - i * 0.004, -0.118 + i * 0.024, { parent: knee, rx: -0.25, cast: false });
    for (const ax of [-1, 1]) {
      box(0.006, 0.018, 0.105, mSole, ax * 0.070, -SH + 0.016, -0.056, { parent: knee, rx: -0.10, cast: false }); // side stripe
      sph(0.008, mSole, ax * 0.070, -SH + 0.036, -0.130, { parent: knee, ws: 8, hs: 6, cast: false });
    }
    return { thigh, knee };
  };
  const L = mkLeg(1), R = mkLeg(-1);

  /* ---------- pelvis + belt ---------- */
  const pelvisMesh = loftMesh([
    [-0.09, 0.001, 0.001, 0, 0],
    [-0.06, 0.166, 0.108, 0.006, 0],
    [0.01, 0.174, 0.116, 0.006, 0],
    [0.09, 0.166, 0.110, 0.002, 0],
    [0.13, 0.001, 0.001, 0, 0]
  ], 24, mPants, 0, HIP, 0, { parent: g });
  rbox(0.346, 0.038, 0.232, 0.014, mDark, 0, HIP + 0.108, 0.002, { parent: g, cast: false });
  rbox(0.052, 0.034, 0.012, 0.004, mBuckle, 0, HIP + 0.108, -0.116, { parent: g, cast: false });
  box(0.004, 0.13, 0.006, mPantsDk, 0, HIP - 0.01, -0.113, { parent: g, cast: false }); // fly seam

  /* ---------- torso: athletic hoodie with hood, pocket, cuffs ---------- */
  const torso = new THREE.Group(); torso.position.set(0, HIP + 0.10, 0); g.add(torso);
  loftMesh([
    [0.00, 0.001, 0.001, 0, 0],
    [0.010, 0.152, 0.104, 0.002, 0],
    [0.050, 0.156, 0.106, 0.001, 0],
    [0.130, 0.150, 0.102, -0.002, 0],
    [0.230, 0.162, 0.110, -0.006, 0],
    [0.330, 0.180, 0.122, -0.010, 0],
    [0.400, 0.190, 0.126, -0.008, 0],
    [0.450, 0.186, 0.116, -0.004, 0],
    [0.485, 0.146, 0.094, 0.002, 0],
    [0.508, 0.086, 0.072, 0.004, 0],
    [0.522, 0.060, 0.058, 0.004, 0],
    [0.526, 0.001, 0.001, 0.004, 0]
  ], 28, mShirt, 0, 0, 0, { parent: torso });
  // ribbed hem, collar, draped hood
  mesh(new THREE.TorusGeometry(0.150, 0.015, 8, 28), mCuff, 0, 0.020, 0.002, { parent: torso, rx: Math.PI / 2, sc: [1.02, 0.70, 1], cast: false });
  mesh(new THREE.TorusGeometry(0.064, 0.018, 8, 22), mCuff, 0, 0.514, 0.006, { parent: torso, rx: Math.PI / 2 + 0.14, cast: false });
  sph(1, mShirtDk, 0, 0.462, 0.084, { parent: torso, sc: [0.112, 0.074, 0.056], rx: 0.30, ws: 16, hs: 10, cast: false });
  mesh(new THREE.TorusGeometry(0.062, 0.012, 6, 20, Math.PI), mShirtDk, 0, 0.478, 0.066, { parent: torso, rx: 0.9, cast: false });
  // kangaroo pocket wrapping the front
  mesh(new THREE.CylinderGeometry(0.150, 0.157, 0.112, 20, 1, true, Math.PI * 0.74, Math.PI * 0.52), mCuff, 0, 0.100, -0.004, { parent: torso, sc: [0.98, 1, 0.74], cast: false });
  // pocket opening lines
  for (const sx of [-1, 1]) box(0.006, 0.085, 0.006, mShirtDk, sx * 0.088, 0.118, -0.098, { parent: torso, rz: sx * 0.35, cast: false });
  // drawstrings + aglets
  for (const sx of [-1, 1]) {
    cyl(0.0042, 0.0042, 0.12, mSock, sx * 0.028, 0.415, -0.128, { parent: torso, rz: sx * 0.05, rx: -0.14, cast: false, seg: 6 });
    cyl(0.0055, 0.0055, 0.02, mBuckle, sx * 0.034, 0.352, -0.133, { parent: torso, cast: false, seg: 8 });
  }
  // stitched shoulder seams
  for (const sx of [-1, 1]) box(0.004, 0.004, 0.155, mShirtDk, sx * 0.198, 0.452, 0.002, { parent: torso, rz: sx * -0.28, cast: false });

  /* ---------- arms ---------- */
  const mkArm = (sx) => {
    const arm = new THREE.Group(); arm.position.set(sx * 0.214, 0.418, 0); torso.add(arm);
    loftMesh([
      [0.066, 0.001, 0.001, 0, -sx * 0.014],
      [0.048, 0.048, 0.050, 0, -sx * 0.014],
      [0.024, 0.064, 0.066, 0, -sx * 0.006],
      [-0.02, 0.069, 0.071, 0, sx * 0.002],
      [-0.10, 0.064, 0.066, 0, sx * 0.004],
      [-0.21, 0.056, 0.058, 0, sx * 0.006],
      [-0.290, 0.050, 0.051, 0, sx * 0.005],
      [-0.302, 0.001, 0.001, 0, sx * 0.005]
    ], 22, mShirt, 0, 0, 0, { parent: arm });
    const elbow = new THREE.Group(); elbow.position.set(0, -0.30, 0); arm.add(elbow);
    sph(0.0475, mShirt, 0, 0.002, 0, { parent: elbow, sc: [1, 0.95, 1], cast: false });
    loftMesh([
      [0.024, 0.001, 0.001, 0, sx * 0.004],
      [0.008, 0.049, 0.050, 0, sx * 0.004],
      [-0.07, 0.050, 0.052, 0.002, sx * 0.005],
      [-0.17, 0.044, 0.045, 0, sx * 0.005],
      [-0.245, 0.038, 0.039, 0, sx * 0.005],
      [-0.262, 0.001, 0.001, 0, sx * 0.005]
    ], 20, mShirt, 0, 0, 0, { parent: elbow });
    mesh(new THREE.TorusGeometry(0.040, 0.011, 6, 18), mCuff, sx * 0.005, -0.252, 0, { parent: elbow, rx: Math.PI / 2, cast: false });

    // hand: wrist, palm, 4 two-segment curled fingers, thumb
    const hand = new THREE.Group(); hand.position.set(0, -0.285, 0); elbow.add(hand);
    cyl(0.026, 0.028, 0.032, mSkin, sx * 0.004, 0.004, 0, { parent: hand, seg: 14, cast: false });
    rbox(0.068, 0.076, 0.036, 0.014, mSkin, sx * 0.004, -0.040, 0, { parent: hand, cast: false });
    for (let i = 0; i < 4; i++) {
      const fx = sx * 0.004 + (-0.024 + i * 0.016);
      const len = i === 0 ? 0.9 : (i === 3 ? 0.82 : 1);
      capsule(0.0088, 0.020 * len, mSkin, fx, -0.086, -0.004, { parent: hand, rx: 0.26, cast: false, seg: 8, cap: 4 });
      capsule(0.0078, 0.017 * len, mSkinDk, fx, -0.106 * len - 0.002, -0.014, { parent: hand, rx: 0.78, cast: false, seg: 8, cap: 4 });
    }
    capsule(0.0105, 0.020, mSkin, sx * 0.038, -0.040, -0.014, { parent: hand, rz: sx * 0.55, rx: 0.30, cast: false, seg: 8, cap: 4 });
    capsule(0.0090, 0.016, mSkinDk, sx * 0.044, -0.058, -0.026, { parent: hand, rz: sx * 0.18, rx: 0.62, cast: false, seg: 8, cap: 4 });
    arm.rotation.z = sx * 0.075;
    return { arm, elbow, hand };
  };
  const AL = mkArm(1), AR = mkArm(-1);

  /* ---------- neck ---------- */
  const neck = loftMesh([
    [-0.060, 0.001, 0.001, 0, 0],
    [-0.050, 0.060, 0.062, 0.002, 0],
    [-0.010, 0.052, 0.054, -0.001, 0],
    [0.045, 0.048, 0.050, -0.004, 0],
    [0.060, 0.001, 0.001, -0.004, 0]
  ], 18, mSkin, 0, 0.522, 0, { parent: torso });

  /* ---------- head ---------- */
  const head = new THREE.Group(); head.position.set(0, 0.655, 0); torso.add(head);
  mesh(sculptHeadGeo(), mSkin, 0, 0.024, 0, { parent: head });

  // ears with inner concha
  for (const sx of [-1, 1]) {
    sph(0.028, mSkin, sx * 0.094, -0.002, 0.006, { parent: head, sc: [0.36, 1.02, 0.70], ry: sx * -0.18, cast: false });
    sph(0.016, mSkinDk, sx * 0.098, -0.003, 0.004, { parent: head, sc: [0.30, 0.70, 0.50], cast: false });
    sph(0.010, mSkin, sx * 0.092, -0.022, -0.004, { parent: head, sc: [0.55, 0.85, 0.6], cast: false }); // lobe
  }
  // eyes: larger almond sclera, limbal ring, warm iris, pupil, catchlight, lash arc, lid crease, arched brows
  for (const sx of [-1, 1]) {
    const ex = sx * 0.0395;
    sph(0.0186, mWhite, ex, 0.019, -0.0898, { parent: head, sc: [1.12, 0.68, 0.5], ry: sx * -0.12, cast: false });
    sph(0.0122, mDark, ex, 0.0185, -0.0968, { parent: head, sc: [1.0, 1.0, 0.4], cast: false });          // limbal ring
    sph(0.0106, mIris, ex, 0.0185, -0.0978, { parent: head, sc: [1.0, 1.0, 0.4], cast: false });          // iris
    sph(0.0058, mDark, ex, 0.0185, -0.1008, { parent: head, sc: [1, 1, 0.38], cast: false });           // pupil
    sph(0.0034, mWhite, ex - 0.0036, 0.0232, -0.1032, { parent: head, ws: 8, hs: 6, cast: false });      // catchlight
    sph(0.0016, mWhite, ex + 0.0042, 0.0152, -0.1028, { parent: head, ws: 6, hs: 5, cast: false });      // tiny second glint
    // upper lash arc: centre + outer wing
    rbox(0.031, 0.0048, 0.009, 0.0022, mDark, ex, 0.0312, -0.0972, { parent: head, rz: sx * -0.05, ry: sx * -0.14, cast: false });
    rbox(0.015, 0.0038, 0.008, 0.0018, mDark, ex + sx * 0.0188, 0.0288, -0.0926, { parent: head, rz: sx * 0.30, ry: sx * -0.32, cast: false });
    // soft upper lid + crease
    rbox(0.044, 0.010, 0.014, 0.005, mSkinDk, ex, 0.0368, -0.0926, { parent: head, rz: sx * -0.08, ry: sx * -0.14, cast: false });
    // brow: inner + outer arched segments tapering out
    rbox(0.027, 0.0095, 0.014, 0.0045, mHair, ex - sx * 0.007, 0.0492, -0.0942, { parent: head, rz: sx * -0.10, ry: sx * -0.16, cast: false });
    rbox(0.024, 0.0072, 0.012, 0.0032, mHair, ex + sx * 0.0145, 0.0468, -0.0882, { parent: head, rz: sx * 0.24, ry: sx * -0.34, cast: false });
    // cheekbone warmth + smile fold
    sph(0.016, mSkinHi, sx * 0.056, -0.008, -0.0805, { parent: head, sc: [1.0, 0.72, 0.42], cast: false });
    sph(0.0028, mSkinDk, sx * 0.0248, -0.0525, -0.0902, { parent: head, ws: 8, hs: 6, cast: false });
  }
  // nose: bridge, ridge, tip, alar wings, nostrils
  rbox(0.014, 0.044, 0.020, 0.006, mSkin, 0, 0.006, -0.0972, { parent: head, rx: -0.20, cast: false });
  sph(0.011, mSkinHi, 0, -0.010, -0.1032, { parent: head, sc: [0.9, 1.3, 0.86], cast: false });
  sph(0.014, mSkinHi, 0, -0.0218, -0.1072, { parent: head, sc: [1.0, 0.82, 0.94], cast: false });
  for (const sx of [-1, 1]) {
    sph(0.0086, mSkin, sx * 0.0118, -0.0222, -0.1012, { parent: head, sc: [0.92, 0.82, 0.9], cast: false });
    sph(0.0038, mSkinDk, sx * 0.0086, -0.0278, -0.1018, { parent: head, sc: [0.95, 0.5, 0.6], ws: 8, hs: 6, cast: false });
  }
  // mouth: cupid-bow upper lip, full lower lip, slight smile corners, dark parting line
  rbox(0.030, 0.0072, 0.014, 0.004, mLipDk, 0, -0.0508, -0.0938, { parent: head, cast: false });
  rbox(0.014, 0.0058, 0.013, 0.003, mLipDk, 0.0175, -0.0524, -0.0928, { parent: head, rz: 0.18, cast: false });
  rbox(0.014, 0.0058, 0.013, 0.003, mLipDk, -0.0175, -0.0524, -0.0928, { parent: head, rz: -0.18, cast: false });
  rbox(0.032, 0.0118, 0.015, 0.0055, mLip, 0, -0.0602, -0.0925, { parent: head, cast: false });
  rbox(0.012, 0.0082, 0.012, 0.004, mLip, 0.0172, -0.0582, -0.0918, { parent: head, rz: 0.14, cast: false });
  rbox(0.012, 0.0082, 0.012, 0.004, mLip, -0.0172, -0.0582, -0.0918, { parent: head, rz: -0.14, cast: false });
  box(0.034, 0.0022, 0.010, mSkinDk, 0, -0.055, -0.0962, { parent: head, cast: false });
  // chin + jaw accent
  sph(0.019, mSkin, 0, -0.088, -0.0752, { parent: head, sc: [1, 0.72, 0.62], cast: false });

  // hair styles: short (swept locks), buzz, long, bun — all share the hair colour
  const hairShortG = new THREE.Group(); head.add(hairShortG);
  const hairBuzzG = new THREE.Group(); head.add(hairBuzzG);
  const hairLongG = new THREE.Group(); head.add(hairLongG);
  const hairBunG = new THREE.Group(); head.add(hairBunG);
  const hairCap = (parent, geoR, theta, y, sc) => mesh(new THREE.SphereGeometry(geoR, 28, 16, 0, Math.PI * 2, 0, Math.PI * theta), mHair, 0, y, 0.004, { parent, sc, cast: false });
  const hairNape = (parent) => mesh(new THREE.SphereGeometry(0.103, 22, 14), mHair, 0, 0.014, 0.032, { parent, sc: [0.90, 0.98, 0.86], cast: false });
  const sideburns = (parent, w = 0.015, h = 0.066) => { for (const sx of [-1, 1]) rbox(w, h, 0.042, 0.006, mHair, sx * 0.0915, 0.010, 0.010, { parent, cast: false }); };
  // short: fitted cap, nape, sideburns, swept locks
  hairCap(hairShortG, 0.110, 0.46, 0.030, [0.96, 1.06, 1.03]); hairNape(hairShortG); sideburns(hairShortG);
  const locks = [
    // front fringe
    [-0.064, 0.092, -0.046, 0.040, 0.022, 0.052, 0.26, 0.34, -0.24, 0],
    [-0.032, 0.106, -0.064, 0.042, 0.026, 0.056, 0.30, 0.12, -0.12, 1],
    [0.006, 0.112, -0.068, 0.048, 0.026, 0.060, 0.28, -0.12, 0.10, 0],
    [0.046, 0.102, -0.058, 0.044, 0.025, 0.058, 0.30, -0.32, 0.22, 1],
    [0.078, 0.082, -0.030, 0.036, 0.022, 0.050, 0.28, -0.55, 0.34, 0],
    // mid crown
    [-0.060, 0.124, 0.000, 0.048, 0.026, 0.060, 0.06, 0.30, -0.15, 1],
    [-0.020, 0.138, -0.010, 0.052, 0.028, 0.064, 0.05, 0.08, -0.04, 0],
    [0.022, 0.140, -0.004, 0.054, 0.028, 0.066, 0.04, -0.14, 0.08, 1],
    [0.062, 0.124, 0.006, 0.046, 0.026, 0.058, 0.08, -0.38, 0.18, 0],
    // back crown
    [-0.040, 0.114, 0.052, 0.052, 0.028, 0.058, -0.20, 0.20, -0.10, 0],
    [0.008, 0.122, 0.060, 0.058, 0.030, 0.060, -0.24, 0.00, 0.00, 1],
    [0.050, 0.108, 0.050, 0.050, 0.026, 0.056, -0.20, -0.30, 0.15, 0]
  ];
  for (const [lx, ly, lz, sx, sy, sz, rx, ry, rz, hi] of locks) {
    sph(1, hi ? mHairHi : mHair, lx, ly, lz, { parent: hairShortG, sc: [sx, sy, sz], rx, ry, rz, ws: 14, hs: 10, cast: false });
  }
  // buzz: tight cap + short sideburns
  hairCap(hairBuzzG, 0.108, 0.42, 0.028, [0.955, 1.04, 1.02]); hairNape(hairBuzzG); sideburns(hairBuzzG, 0.012, 0.036);
  // long: cap + nape + hair falling behind the shoulders and framing the face
  hairCap(hairLongG, 0.112, 0.50, 0.030, [0.97, 1.07, 1.04]); hairNape(hairLongG); sideburns(hairLongG, 0.018, 0.085);
  rbox(0.20, 0.36, 0.075, 0.032, mHair, 0, -0.115, 0.088, { parent: hairLongG, cast: false });
  rbox(0.17, 0.16, 0.06, 0.028, mHairHi, 0, -0.265, 0.082, { parent: hairLongG, cast: false });
  for (const sx of [-1, 1]) rbox(0.05, 0.24, 0.07, 0.024, mHair, sx * 0.092, -0.075, 0.028, { parent: hairLongG, cast: false });
  // bun: cap + nape + top bun with a tie
  hairCap(hairBunG, 0.110, 0.46, 0.030, [0.96, 1.06, 1.03]); hairNape(hairBunG); sideburns(hairBunG);
  sph(0.052, mHair, 0, 0.142, 0.072, { parent: hairBunG, sc: [1.0, 0.92, 0.95], cast: false });
  mesh(new THREE.TorusGeometry(0.036, 0.008, 6, 18), mCuff, 0, 0.108, 0.066, { parent: hairBunG, rx: 1.1, cast: false });
  // beard: chin patch, jawline strips, moustache
  const beardG = new THREE.Group(); head.add(beardG);
  sph(0.034, mHair, 0, -0.079, -0.068, { parent: beardG, sc: [1.12, 0.72, 0.72], cast: false });
  for (const sx of [-1, 1]) {
    rbox(0.024, 0.075, 0.062, 0.012, mHair, sx * 0.060, -0.056, -0.044, { parent: beardG, rz: sx * 0.34, cast: false });
    rbox(0.030, 0.012, 0.018, 0.006, mHair, sx * 0.024, -0.043, -0.093, { parent: beardG, rz: sx * -0.22, cast: false });
  }
  rbox(0.036, 0.010, 0.016, 0.005, mHair, 0, -0.042, -0.095, { parent: beardG, cast: false });
  const hairStyles = { short: hairShortG, buzz: hairBuzzG, long: hairLongG, bun: hairBunG };
  const hairStyle = hairStyles[opt.hairStyle] ? opt.hairStyle : 'short';
  for (const k in hairStyles) hairStyles[k].visible = k === hairStyle;
  beardG.visible = !!opt.beard;

  // headphones
  const headphoneG = new THREE.Group(); head.add(headphoneG);
  {
    const hp = mat({ color: 0x17181d, roughness: 0.48, bumpMap: fabricBump, bumpScale: 0.006 });
    const hpTrim = mat({ color: 0x4a5162, roughness: 0.22, metalness: 0.78 });
    for (const sx of [-1, 1]) {
      cyl(0.046, 0.046, 0.024, hp, sx * 0.104, 0.000, 0, { rz: Math.PI / 2, parent: headphoneG, cast: false });
      cyl(0.040, 0.036, 0.024, hpTrim, sx * 0.121, 0.000, 0, { rz: Math.PI / 2, parent: headphoneG, cast: false });
      mesh(new THREE.TorusGeometry(0.034, 0.0048, 6, 18), mBuckle, sx * 0.133, 0.000, 0, { parent: headphoneG, ry: Math.PI / 2, cast: false });
      box(0.006, 0.052, 0.011, mBuckle, sx * 0.118, 0.030, 0, { parent: headphoneG, rz: sx * -0.14, cast: false });
    }
    mesh(new THREE.TorusGeometry(0.114, 0.012, 8, 26, Math.PI), hp, 0, 0.040, 0, { parent: headphoneG, cast: false });
  }
  // glasses
  const glassesG = new THREE.Group(); head.add(glassesG);
  for (const sx of [-1, 1]) {
    mesh(new THREE.TorusGeometry(0.0235, 0.0028, 6, 20), mFrame, sx * 0.0385, 0.018, -0.106, { parent: glassesG, sc: [1.12, 0.88, 1], cast: false });
    mesh(new THREE.CircleGeometry(0.0225, 18), mLens, sx * 0.0385, 0.018, -0.106, { parent: glassesG, ry: Math.PI, sc: [1.10, 0.86, 1], cast: false });
    box(0.0045, 0.0045, 0.105, mFrame, sx * 0.062, 0.022, -0.052, { parent: glassesG, cast: false });
  }
  box(0.016, 0.0038, 0.005, mFrame, 0, 0.023, -0.108, { parent: glassesG, cast: false });

  // cap
  const capG = new THREE.Group(); head.add(capG);
  mesh(new THREE.SphereGeometry(0.114, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), mShirtDk, 0, 0.054, 0.004, { parent: capG, sc: [1.01, 0.88, 1.05], cast: false });
  {
    const vg = new THREE.BoxGeometry(0.185, 0.008, 0.118, 12, 1, 6);
    const vp = vg.attributes.position;
    for (let i = 0; i < vp.count; i++) {
      const vx = vp.getX(i), vy = vp.getY(i), vz = vp.getZ(i);
      const nx = vx / 0.0925, nz = (0.059 - vz) / 0.118;
      const arch = -(nx * nx) * 0.022;
      const slope = -nz * 0.018 - (nz * nz) * 0.006;
      const pull = (nx * nx) * nz * 0.024;
      vp.setXYZ(i, vx * (1 - nz * 0.08), vy + arch + slope, vz + pull);
    }
    vg.computeVertexNormals();
    mesh(vg, mShirtDk, 0, 0.064, -0.140, { parent: capG, cast: false });
  }
  sph(0.011, mCuff, 0, 0.156, 0.004, { parent: capG, ws: 10, hs: 8, cast: false });
  headphoneG.visible = !!opt.headphones;
  glassesG.visible = !!opt.glasses;
  capG.visible = !!opt.cap;

  g.rotation.order = 'YXZ';
  g.userData.parts = { legL: L.thigh, legR: R.thigh, kneeL: L.knee, kneeR: R.knee, armL: AL.arm, armR: AR.arm, forearmL: AL.elbow, forearmR: AR.elbow, handL: AL.hand, handR: AR.hand, torso, head, neck };
  g.userData.lookKit = { mSkin, mSkinDk, mSkinHi, mShirt, mShirtDk, mCuff, mPants, mPantsDk, mShoes, mHair, mHairHi, mLip, mLipDk, mIris, headphones: headphoneG, glasses: glassesG, cap: capG, beard: beardG, hairStyles, body: { torso, pelvis: pelvisMesh, armL: AL.arm, armR: AR.arm, legL: L.thigh, legR: R.thigh, head } };
  g.userData.hideHead = () => { head.visible = false; neck.visible = false; };
  g.userData.setHeadVisible = (v) => { head.visible = !!v; neck.visible = !!v; };
  g.castShadow = true;
  g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  return g;
}

const BODY_TYPES = {
  slim:     { w: 0.86, d: 0.88, arm: 0.84, leg: 0.86, sh: 0.95 },
  average:  { w: 1.00, d: 1.00, arm: 1.00, leg: 1.00, sh: 1.00 },
  athletic: { w: 1.10, d: 1.05, arm: 1.16, leg: 1.05, sh: 1.05 },
  heavy:    { w: 1.22, d: 1.22, arm: 1.26, leg: 1.17, sh: 1.02 }
};
const HAIR_STYLES = ['short', 'buzz', 'long', 'bun'];
function applyCharacterLook(g, look) {
  const K = g.userData.lookKit; if (!K) return;
  const L = look || {};
  const skin = L.skin ?? 0xd7a07e, shirt = L.shirt ?? 0x3b6ea8, pants = L.pants ?? 0x23252e, shoes = L.shoes ?? 0x14151a, hair = L.hair ?? 0x2a1c14;
  K.mSkin.color.setHex(skin);
  K.mSkinDk.color.setHex(new THREE.Color(skin).multiplyScalar(0.80).getHex());
  if (K.mSkinHi) K.mSkinHi.color.setHex(new THREE.Color(skin).offsetHSL(0, -0.02, 0.045).getHex());
  K.mShirt.color.setHex(shirt);
  K.mShirtDk.color.setHex(new THREE.Color(shirt).multiplyScalar(0.64).getHex());
  K.mCuff.color.setHex(new THREE.Color(shirt).multiplyScalar(0.78).getHex());
  K.mPants.color.setHex(pants);
  K.mPantsDk.color.setHex(new THREE.Color(pants).multiplyScalar(0.68).getHex());
  K.mShoes.color.setHex(shoes);
  K.mHair.color.setHex(hair);
  K.mHairHi.color.setHex(new THREE.Color(hair).offsetHSL(0.01, 0.05, 0.075).getHex());
  if (K.mIris) K.mIris.color.setHex(L.eye ?? 0x4a3221);
  K.headphones.visible = !!L.headphones;
  K.glasses.visible = !!L.glasses;
  K.cap.visible = !!L.cap;
  const hs = K.hairStyles || {};
  const style = hs[L.hairStyle] ? L.hairStyle : 'short';
  for (const k in hs) hs[k].visible = k === style;
  if (K.beard) K.beard.visible = !!L.beard;
  // body type + height: torso and pelvis widen, arms/legs thicken, head keeps its proportions
  const bt = BODY_TYPES[L.body] || BODY_TYPES.average;
  const B = K.body;
  if (B) {
    B.torso.scale.set(bt.w, 1, bt.d);
    B.pelvis.scale.set(bt.w, 1, bt.d);
    B.armL.scale.set(bt.arm / bt.w, 1, bt.arm / bt.d); B.armR.scale.set(bt.arm / bt.w, 1, bt.arm / bt.d);
    B.legL.scale.set(bt.leg, 1, bt.leg); B.legR.scale.set(bt.leg, 1, bt.leg);
    B.legL.position.x = 0.098 * bt.w; B.legR.position.x = -0.098 * bt.w;
    B.head.scale.set(bt.sh / bt.w, bt.sh, bt.sh / bt.d);
  }
  const hgt = Math.max(0.9, Math.min(1.1, Number(L.height) || 1));
  g.scale.set(1, hgt, 1);
}

/* ================= UNIFIED PROCEDURAL POSE / ANIMATION EVALUATOR =================
   Shared by the local player body and every remote avatar. Locomotion (idle breathe, guard, walk, sprint,
   crouch, jump, roll tuck) is the base layer; combat/non-combat actions are keyed clips overlaid with eased
   wind-up → snap → hold → recovery curves across hips, knees, torso, head, shoulders and elbows. */
const POSE_EASE = {
  lin: t => t,
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  snap: t => 1 - Math.pow(1 - t, 4),
  back: t => { const c = 1.70158, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }
};
const POSE_JOINTS = ['legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'foreL', 'foreR', 'torsoX', 'torsoY', 'torsoZ', 'headX', 'headY', 'headZ', 'dy', 'armLz', 'armRz', 'handLx', 'handRx'];
/* keyed clips: at = 0..1 phase position, e = easing INTO this key, p = joint targets (missing joints follow the base layer) */
const POSE_CLIPS = {
  chest: [   // light unarmed jab (left hand)
    { at: 0, e: 'lin', p: {} },
    { at: 0.16, e: 'inOut', p: { armL: -0.50, foreL: 1.45, torsoY: 0.22, torsoX: 0.04, armLz: 0.24, legL: 0.06, legR: -0.08 } },
    { at: 0.36, e: 'snap', p: { armL: 1.38, foreL: 0.12, torsoY: -0.34, torsoX: 0.10, armLz: -0.10, legL: -0.14, legR: 0.20, dy: -0.015, headX: -0.03, headY: -0.12 } },
    { at: 0.52, e: 'out', p: { armL: 1.30, foreL: 0.20, torsoY: -0.26, torsoX: 0.08, armLz: -0.06, legL: -0.10, legR: 0.16, dy: -0.01 } },
    { at: 1, e: 'inOut', p: {} }
  ],
  swing: [   // light attack with a melee weapon (right hand quick swing)
    { at: 0, e: 'lin', p: {} },
    { at: 0.16, e: 'inOut', p: { armR: -0.65, foreR: 0.90, torsoY: -0.20, torsoX: 0.05, armRz: -0.15, legR: 0.08, legL: -0.10 } },
    { at: 0.36, e: 'snap', p: { armR: 1.55, foreR: 0.25, torsoY: 0.32, torsoX: 0.12, armRz: 0.05, legR: -0.14, legL: 0.22, dy: -0.02, headY: -0.10 } },
    { at: 0.52, e: 'out', p: { armR: 1.40, foreR: 0.30, torsoY: 0.24, torsoX: 0.10, legR: -0.10, legL: 0.16 } },
    { at: 1, e: 'inOut', p: {} }
  ],
  heavy: [   // heavy attack / big two-phase overhand (right hand, deep wind-up + full torso rotation)
    { at: 0, e: 'lin', p: {} },
    { at: 0.24, e: 'inOut', p: { armR: -0.95, foreR: 1.25, torsoY: -0.48, torsoX: -0.06, torsoZ: -0.05, armRz: -0.30, legR: 0.16, legL: -0.20, kneeR: -0.20, headY: 0.20, dy: 0.01 } },
    { at: 0.48, e: 'snap', p: { armR: 1.85, foreR: 0.15, torsoY: 0.55, torsoX: 0.22, armRz: 0.18, legR: -0.35, legL: 0.42, kneeL: -0.35, headY: -0.15, headX: 0.06, dy: -0.05 } },
    { at: 0.64, e: 'out', p: { armR: 1.62, foreR: 0.28, torsoY: 0.42, torsoX: 0.18, armRz: 0.12, legR: -0.26, legL: 0.34, dy: -0.03 } },
    { at: 1, e: 'inOut', p: {} }
  ],
  kick: [
    { at: 0, e: 'lin', p: {} },
    { at: 0.20, e: 'inOut', p: { legR: -0.45, kneeR: -0.55, torsoX: -0.10, torsoY: -0.12, armL: 0.35, armR: -0.25, legL: 0.14 } },
    { at: 0.44, e: 'snap', p: { legR: 1.55, kneeR: 0.05, torsoX: -0.22, torsoY: 0.18, torsoZ: 0.08, armL: -0.55, armR: 0.55, legL: -0.12, dy: -0.02, headX: 0.04 } },
    { at: 0.60, e: 'out', p: { legR: 1.35, kneeR: -0.25, torsoX: -0.16, torsoY: 0.12, armL: -0.40, armR: 0.40, legL: -0.08 } },
    { at: 1, e: 'inOut', p: {} }
  ],
  aim: [     // held revolver aim
    { at: 0, e: 'out', p: { armR: 1.15, armRz: -0.10, foreR: 0.10, torsoY: -0.10, headX: -0.05, armL: 0.55, foreL: 1.15, armLz: 0.20 } },
    { at: 1, e: 'lin', p: { armR: 1.15, armRz: -0.10, foreR: 0.10, torsoY: -0.10, headX: -0.05, armL: 0.55, foreL: 1.15, armLz: 0.20 } }
  ],
  shoot: [   // revolver recoil: aim pose → snap kick back → settle
    { at: 0, e: 'lin', p: { armR: 1.15, armRz: -0.10, foreR: 0.10, torsoY: -0.10, headX: -0.05, armL: 0.55, foreL: 1.15, armLz: 0.20 } },
    { at: 0.16, e: 'snap', p: { armR: 0.95, armRz: -0.10, foreR: 0.30, torsoY: -0.18, torsoX: -0.06, headX: -0.02, armL: 0.55, foreL: 1.15, armLz: 0.20 } },
    { at: 0.5, e: 'out', p: { armR: 1.20, armRz: -0.10, foreR: 0.08, torsoY: -0.08, headX: -0.06, armL: 0.55, foreL: 1.15, armLz: 0.20 } },
    { at: 1, e: 'inOut', p: { armR: 1.15, armRz: -0.10, foreR: 0.10, torsoY: -0.10, headX: -0.05, armL: 0.55, foreL: 1.15, armLz: 0.20 } }
  ],
  free: []   // empty = weapon-hand settle while idle (no action)
};
function evalPoseClip(keys, k, base, out) {
  const n = keys.length;
  let i = 0;
  while (i < n - 2 && k >= keys[i + 1].at) i++;
  const a = keys[i], b = keys[Math.min(n - 1, i + 1)];
  const span = Math.max(1e-5, b.at - a.at);
  let t = Math.max(0, Math.min(1, (k - a.at) / span));
  const e = POSE_EASE[b.e] || POSE_EASE.inOut;
  t = e(t);
  for (let j = 0; j < POSE_JOINTS.length; j++) {
    const name = POSE_JOINTS[j];
    const av = a.p[name] !== undefined ? a.p[name] : base[name];
    const bv = b.p[name] !== undefined ? b.p[name] : base[name];
    out[name] = av + (bv - av) * t;
  }
  return out;
}
function currentGesture() {
  const gs = window.__gesture || window.__emote;
  if (!gs) return null;
  if (gs.active === false) return null;
  const id = gs.id || gs.emote || '';
  if (!id) return null;
  let k;
  if (typeof gs.phase === 'number') k = gs.phase;
  else if (typeof gs.t === 'number' && typeof gs.dur === 'number' && gs.dur > 0) k = 1 - gs.t / gs.dur;
  else return null;
  if (!(k >= 0 && k <= 1)) return null;
  return { id: String(id), k };
}
/* sets limb rotations for a pose; returns the vertical offset (to add to the character's floor y) */
function poseCharacter(g, s) {
  const P = g.userData.parts;
  const base = g.userData._pose || (g.userData._pose = {});
  const out = g.userData._clip || (g.userData._clip = {});
  const t = s.time || totalT;
  const seated = !!s.seated, crouch = (s.crouch || 0) > 0.5, air = s.grounded === false && !seated && !crouch;
  const blocking = !!s.block;
  const v = s.v || 0, amp = Math.min(1, v / 1.5), ph = s.phase || 0;
  const moving = !seated && !crouch && !air && !blocking;
  const breathe = Math.sin(t * 1.9 + (s.seed || 0)) * 0.5 + 0.5;
  let th = 0.02, sh = -0.05, ar = 0.05, far = 0.26, az = 0.10, dy = 0;
  let torsoX = 0, torsoY = 0, torsoZ = 0, headX = 0, headY = 0, headZ = 0;
  if (seated) { th = 1.42; sh = -1.36; ar = 0.95; far = 0.55; dy = -0.24; torsoX = -0.10; }
  else if (crouch) { th = 0.95; sh = -1.62; ar = 0.30; far = 0.85; dy = -0.36; torsoX = 0.14; }
  else if (blocking) { th = 0.22; sh = -0.36; ar = 0.98; far = 1.22; az = 0.32; dy = -0.05; torsoX = 0.06 + breathe * 0.012; }
  else if (air) { th = 0.45; sh = -0.70; ar = -0.45; far = 0.35; }
  else if (s.combat && amp < 0.25) { th = 0.16; sh = -0.32; ar = 0.42; far = 0.95; az = 0.22; dy = -0.02; torsoX = 0.04 + breathe * 0.02; }
  else { torsoX = breathe * 0.012; ar = 0.05 + breathe * 0.02; }
  const sw = amp * 0.6, asw = amp * 0.48;
  let legL = th + (moving ? Math.sin(ph) * sw : 0);
  let legR = th + (moving ? -Math.sin(ph) * sw : 0);
  let kneeL = sh - (moving ? Math.max(0, Math.sin(ph)) * 0.6 : 0);
  let kneeR = sh - (moving ? Math.max(0, -Math.sin(ph)) * 0.6 : 0);
  let armL = ar + (moving ? -Math.sin(ph) * asw : 0);
  let armR = ar + (moving ? Math.sin(ph) * asw : 0);
  let foreL = far + (moving ? Math.max(0, -Math.sin(ph)) * 0.22 : 0);
  let foreR = far + (moving ? Math.max(0, Math.sin(ph)) * 0.22 : 0);
  if (moving && amp > 0.05) { torsoX += Math.min(0.14, v * 0.05); torsoY = Math.sin(ph) * 0.07 * amp; }
  headX = -torsoX * 0.8; headY = -torsoY * 0.7;
  if (s.hit > 0) {   // hit-react / stagger (eased additive flinch)
    const f = Math.max(0, Math.min(1, s.hit));
    torsoX -= 0.38 * f; headX += 0.30 * f; torsoZ += 0.06 * f;
    armL += 0.28 * f; armR += 0.28 * f; foreL += 0.3 * f; foreR += 0.3 * f;
  }
  if (s.roll > 0) {  // dodge tuck (mid-roll crouch + arms guarded)
    const rk = Math.sin(Math.max(0, Math.min(1, s.roll)) * Math.PI);
    torsoX += 0.55 * rk; th += 0.55 * rk; sh -= 0.85 * rk;
    armL = armL + (0.95 - armL) * rk * 0.8; armR = armR + (0.95 - armR) * rk * 0.8;
    foreL = foreL + (1.35 - foreL) * rk * 0.8; foreR = foreR + (1.35 - foreR) * rk * 0.8;
    legL = th; legR = th; kneeL = sh; kneeR = sh; dy -= 0.10 * rk;
  }
  base.legL = legL; base.legR = legR; base.kneeL = kneeL; base.kneeR = kneeR;
  base.armL = armL; base.armR = armR; base.foreL = foreL; base.foreR = foreR;
  base.torsoX = torsoX; base.torsoY = torsoY; base.torsoZ = torsoZ;
  base.headX = headX; base.headY = headY; base.headZ = headZ;
  base.dy = dy; base.armLz = az; base.armRz = -az; base.handLx = 0.14; base.handRx = 0.14;
  let res = base;
  // ---- action clip layer (eased: wind-up → snap → hold → recovery) ----
  const act = s.action;
  if (act && act.type) {
    let clip = null, k = Math.max(0, Math.min(1, act.k == null ? 0 : act.k));
    const gun = act.weapon === 'gun';
    if (act.type === 'kick') { clip = POSE_CLIPS.kick; }
    else if (act.type === 'heavy') { clip = gun ? POSE_CLIPS.shoot : POSE_CLIPS.heavy; }
    else if (act.type === 'light') { clip = gun ? POSE_CLIPS.shoot : (act.weapon ? POSE_CLIPS.swing : POSE_CLIPS.chest); }
    else if (act.type === 'aim') { clip = POSE_CLIPS.aim; k = 0; }
    if (clip && clip.length) res = evalPoseClip(clip, k, base, out);
  } else if (s.aimGun) {
    res = evalPoseClip(POSE_CLIPS.aim, 0, base, out);
  }
  // ---- emote gesture layer (wave / laugh / taunt / dance / point / gg) ----
  const ge = s.gesture !== undefined ? s.gesture : currentGesture();
  if (ge && !seated && !act) {
    const k = ge.k, w = Math.sin(Math.max(0, Math.min(1, k)) * Math.PI); // fade in/out envelope
    const os = Math.sin(t * 14);
    if (!out._g) out._g = {};
    for (let j = 0; j < POSE_JOINTS.length; j++) { const nm = POSE_JOINTS[j]; out._g[nm] = res[nm]; }
    res = out._g;
    if (ge.id === 'wave' || ge.id === '👋') {
      res.armR = 1.25 * w; res.armRz = -1.95 * w - 0.10; res.foreR = 0.45 + os * 0.35 * w;
      res.torsoY = -0.10 * w; res.headY = 0.12 * w; res.headZ = os * 0.08 * w;
    } else if (ge.id === 'laugh' || ge.id === '😂') {
      res.torsoX += 0.30 * w + Math.abs(Math.sin(t * 11)) * 0.06 * w; res.headX += 0.28 * w;
      res.armL = res.armL * (1 - w) + 1.05 * w; res.foreL = res.foreL * (1 - w) + 1.15 * w;
      res.armR = res.armR * (1 - w) + 1.05 * w; res.foreR = res.foreR * (1 - w) + 1.15 * w;
      res.armLz = 0.30; res.armRz = -0.30; res.dy += Math.abs(Math.sin(t * 11)) * -0.015 * w;
    } else if (ge.id === 'taunt' || ge.id === '😤') {
      res.armL = res.armL * (1 - w) + 0.55 * w; res.foreL = res.foreL * (1 - w) + 1.95 * w;
      res.armR = res.armR * (1 - w) + 0.55 * w; res.foreR = res.foreR * (1 - w) + 1.95 * w;
      res.armLz = 0.62; res.armRz = -0.62; res.torsoX += 0.10 * w; res.headX -= 0.06 * w;
    } else if (ge.id === 'dance' || ge.id === '💃') {
      const a = t * 9;
      res.torsoY = Math.sin(a) * 0.35 * w; res.torsoZ = Math.sin(a * 0.5) * 0.16 * w;
      res.armL = res.armL * (1 - w) + (0.9 + Math.sin(a) * 0.45) * w; res.armR = res.armR * (1 - w) + (0.9 - Math.sin(a) * 0.45) * w;
      res.foreL = 1.25; res.foreR = 1.25; res.armLz = 0.85; res.armRz = -0.85;
      res.headY = Math.sin(a) * 0.3 * w; res.dy += Math.abs(Math.sin(a * 2)) * -0.03 * w;
      res.kneeL = res.kneeL - Math.abs(Math.sin(a * 2)) * 0.35 * w; res.kneeR = res.kneeR - Math.abs(Math.sin(a * 2)) * 0.35 * w;
    } else if (ge.id === 'point' || ge.id === '👉') {
      res.armR = res.armR * (1 - w) + 1.45 * w; res.foreR = res.foreR * (1 - w) + 0.08 * w;
      res.torsoY = 0.22 * w; res.headY = 0.10 * w; res.armL = 0.05;
    } else if (ge.id === 'gg' || ge.id === '🤝') {
      res.armL = res.armL * (1 - w) + 1.15 * w; res.foreL = res.foreL * (1 - w) + (0.80 + Math.abs(os) * 0.25) * w;
      res.armR = res.armR * (1 - w) + 1.15 * w; res.foreR = res.foreR * (1 - w) + (0.80 + Math.abs(os) * 0.25) * w;
      res.armLz = 0.32; res.armRz = -0.32; res.headX = 0.10 * w;
    }
  }
  P.legL.rotation.x = res.legL; P.legR.rotation.x = res.legR;
  P.kneeL.rotation.x = res.kneeL; P.kneeR.rotation.x = res.kneeR;
  P.armL.rotation.x = res.armL; P.armR.rotation.x = res.armR;
  P.armL.rotation.z = res.armLz; P.armR.rotation.z = res.armRz;
  P.forearmL.rotation.x = res.foreL + (res.armLz > 0.6 ? 0 : 0); P.forearmR.rotation.x = res.foreR;
  P.handL.rotation.x = res.handLx; P.handR.rotation.x = res.handRx;
  P.torso.rotation.x = res.torsoX; P.torso.rotation.y = res.torsoY; P.torso.rotation.z = res.torsoZ;
  P.head.rotation.x = res.headX; P.head.rotation.y = res.headY; P.head.rotation.z = res.headZ;
  return res.dy;
}

/* ---------- player look: saved locally and synced with the room ---------- */
const LOOK_COLOR_KEYS = ['skin', 'shirt', 'pants', 'shoes', 'hair', 'eye'];
const DEFAULT_LOOK = { skin: 0xd7a07e, shirt: 0x3b6ea8, pants: 0x23252e, shoes: 0x14151a, hair: 0x2a1c14, eye: 0x4a3221, body: 'average', height: 1.0, hairStyle: 'short', headphones: false, glasses: false, cap: false, beard: false };
function sanitizeLook(l) {
  const out = { ...DEFAULT_LOOK };
  if (!l || typeof l !== 'object') return out;
  for (const k of LOOK_COLOR_KEYS) if (typeof l[k] === 'number') out[k] = (l[k] >>> 0) & 0xffffff;
  for (const k of ['headphones', 'glasses', 'cap', 'beard']) out[k] = !!l[k];
  if (typeof l.body === 'string' && BODY_TYPES[l.body]) out.body = l.body;
  if (typeof l.hairStyle === 'string' && HAIR_STYLES.includes(l.hairStyle)) out.hairStyle = l.hairStyle;
  if (typeof l.height === 'number' && Number.isFinite(l.height)) out.height = Math.max(0.9, Math.min(1.1, l.height));
  return out;
}
function loadPlayerLook() {
  try { return sanitizeLook(JSON.parse(localStorage.getItem('room3d-look') || 'null')); }
  catch (e) { return { ...DEFAULT_LOOK }; }
}
const PLAYER_LOOK = loadPlayerLook();

/* ---------- your own body (hidden in first person; only shown by the third-person camera) ---------- */
const selfBody = makeCharacter(PLAYER_LOOK);
selfBody.userData.hideHead();
selfBodyReady = true;
selfBody.visible = false;   // first-person view uses only the view model; third-person toggles this body on
scene.add(selfBody);
const bodyShadowGeo = new THREE.PlaneGeometry(1.05, 1.05);
const bodyShadowMat = new THREE.MeshBasicMaterial({ map: shadowBlobTex, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
const selfShadow = new THREE.Mesh(bodyShadowGeo, bodyShadowMat);
selfShadow.rotation.x = -Math.PI / 2; selfShadow.renderOrder = 2; scene.add(selfShadow);

/* ---------- remote players + networking ---------- */
const MP = { peer: null, hostConn: null, conns: new Map(), isHost: false, code: '', myId: '', name: '', color: 0x3b6ea8, status: 'solo · offline', lastSend: 0, remotes: new Map(), autoJoinCode: '', autoJoinTries: 0,
  look: PLAYER_LOOK,
  voice: { enabled: false, stream: null, calls: new Map(), audios: new Map(), talking: false, wantTalk: false } };
const MP_PALETTE = [0x3b6ea8, 0xc0504d, 0x9bbb59, 0x8064a2, 0x4bacc6, 0xf79646, 0x2e8b57, 0xd16a9a];
const mpColor = id => MP_PALETTE[Math.abs([...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % MP_PALETTE.length];
const mpGenCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };

/* --- panel UI (lives above the start overlay so it is clickable before/after pointer lock) --- */
const mpEl = document.createElement('div'); mpEl.id = 'mp';
mpEl.innerHTML = `
  <div class="mp-h"><span class="mp-title">ROOM</span><span class="mp-h-r"><button id="mp-social-toggle" title="Show or hide chat and voice">SOCIAL ▾</button><span id="mp-dot" class="off"></span></span></div>
  <div class="mp-row"><button id="mp-host">Host</button><input id="mp-name" maxlength="12" placeholder="your name"></div>
  <div class="mp-row"><button id="mp-join">Join</button><input id="mp-code" maxlength="6" placeholder="CODE"></div>
  <div id="mp-status">solo · offline</div>
  <div class="mp-row"><input id="mp-link" readonly placeholder="invite link appears when hosting"><button id="mp-copy">Copy</button></div>
  <div class="mp-row"><button id="mp-customize" class="mp-half">CUSTOMIZE</button><button id="mp-quality" class="mp-half">QUALITY · ${QUALITY.high ? 'HIGH' : 'LOW'}</button></div>
  <button id="mp-landscape" class="mp-wide">FULLSCREEN · LANDSCAPE</button>
  <div id="mp-social">
    <div class="mp-row"><button id="mp-voice">Enable voice</button><span id="mp-voice-status">mic off</span></div>
    <div class="mp-row"><input id="mp-chat" maxlength="80" placeholder="say something…"><button id="mp-send">Say</button></div>
    <div id="mp-chatlog" aria-live="polite"></div>
  </div>`;
ui.appendChild(mpEl);
const mpStatus = (s) => {
  MP.status = s; $('#mp-status').textContent = s;
  const dot = $('#mp-dot'); dot.className = (MP.isHost || MP.hostConn) ? 'on' : 'off';
};
$('#mp-name').value = 'Player' + Math.floor(10 + Math.random() * 89);
$('#mp-host').addEventListener('click', e => { e.stopPropagation(); mpHost(); });
$('#mp-join').addEventListener('click', e => { e.stopPropagation(); mpJoin(); });
for (const id of ['#mp-name', '#mp-code']) $(id).addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') mpJoin(); });
$('#mp-copy').addEventListener('click', e => { e.stopPropagation(); mpCopyInvite(); });
$('#mp-customize').addEventListener('click', e => { e.stopPropagation(); if (typeof openCustomizer === 'function') openCustomizer(); });
$('#mp-quality').addEventListener('click', e => { e.stopPropagation(); applyQuality(!QUALITY.high); });
$('#mp-landscape').addEventListener('click', e => { e.stopPropagation(); if (typeof enterMobileLandscape === 'function') enterMobileLandscape(true); });
$('#mp-voice').addEventListener('click', e => { e.stopPropagation(); if (MP.voice.enabled) voiceDisable(); else voiceEnable(); });
$('#mp-send').addEventListener('click', e => { e.stopPropagation(); mpSendChat($('#mp-chat').value); });
$('#mp-chat').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') { e.preventDefault(); mpSendChat($('#mp-chat').value); }
  else if (e.key === 'Escape') { e.preventDefault(); $('#mp-chat').blur(); if (!IS_MOBILE && !playing) requestPlay(); }
});
$('#mp-social-toggle').addEventListener('click', e => {
  e.stopPropagation();
  const social = $('#mp-social'), collapsed = social.classList.toggle('collapsed');
  $('#mp-social-toggle').textContent = collapsed ? 'SOCIAL ▸' : 'SOCIAL ▾';
  $('#mp-social-toggle').setAttribute('aria-expanded', collapsed ? 'false' : 'true');
});
$('#mp-social-toggle').setAttribute('aria-expanded', 'true');

function makeNameTag(text) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 80; const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,9,16,0.72)'; g.beginPath(); g.roundRect(6, 10, 308, 58, 29); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#ffffff'; g.font = '600 30px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(text).slice(0, 14), 160, 40);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
  sp.scale.set(0.78, 0.195, 1);
  return sp;
}

/* ---------- invite links, chat bubbles and chat UI ---------- */
function mpInviteLink(code) {
  if (!code) return '';
  const base = new URL('./', location.href).href;
  const local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname);
  if (local) return base + (location.protocol === 'file:' ? 'index.html' : '') + '?room=' + code;
  return base + code;   // GitHub Pages: /dist/CODE is handled by the root 404.html redirect
}
function mpCopyInvite() {
  const inp = $('#mp-link');
  const link = inp.value || (MP.code ? mpInviteLink(MP.code) : '');
  if (!link) { mpStatus('host or join a room first'); return; }
  const fallback = () => {
    try { inp.focus(); inp.select(); document.execCommand('copy'); mpStatus('invite link copied'); }
    catch (e) { mpStatus('copy failed — select the link'); }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(() => mpStatus('invite link copied'), fallback);
  else fallback();
}
function openChatPanel() { const el = $('#mp-chat'); if (el) { el.focus(); el.select(); } }
function makeChatBubble(text) {
  const W = 512, H = 176;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.font = '600 29px "Segoe UI",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const words = String(text).split(/\s+/), maxW = 438; let lines = [], line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > 3) { lines = lines.slice(0, 3); lines[2] = lines[2].slice(0, Math.max(0, lines[2].length - 1)) + '…'; }
  const bx = 12, by = 10, bw = W - 24, bh = H - 34;
  g.fillStyle = 'rgba(255,255,255,.94)'; g.strokeStyle = 'rgba(15,12,20,.38)'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(bx, by, bw, bh, 30); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(W / 2 - 17, by + bh - 2); g.lineTo(W / 2 + 17, by + bh - 2); g.lineTo(W / 2, H - 3); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#15131b';
  const lineH = 35, ty0 = by + bh / 2 - (lines.length * lineH) / 2 + lineH / 2 - 2;
  lines.forEach((ln, i) => g.fillText(ln, W / 2, ty0 + i * lineH));
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: true, fog: false }));
  sp.scale.set(1.06, 0.365, 1);
  return sp;
}
let selfChatSprite = null, selfChatUntil = 0;
function mpShowChat(d) {
  const text = String(d && d.text || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!text) return;
  const id = d.i || '';
  if (id === MP.myId) {
    if (selfChatSprite) selfBody.remove(selfChatSprite);
    selfChatSprite = makeChatBubble(text); selfChatSprite.position.set(0, 2.34, 0); selfBody.add(selfChatSprite);
    selfChatUntil = totalT + 5;

  } else {
    const r = MP.remotes.get(id);
    if (!r) return;
    if (r.chatSprite) r.char.remove(r.chatSprite);
    r.chatSprite = makeChatBubble(text); r.chatSprite.position.set(0, 2.44, 0); r.char.add(r.chatSprite);
    r.chatUntil = totalT + 5;
  }
  const log = $('#mp-chatlog');
  if (log) {
    const line = document.createElement('div');
    line.textContent = String(d.n || 'Player').slice(0, 12) + ': ' + text;
    log.appendChild(line);
    while (log.children.length > 4) log.removeChild(log.firstChild);
  }
}
function mpSendChat(text) {
  const clean = String(text || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!clean) return;
  if (!mpNetActive()) { mpStatus('join a room to chat'); return; }
  const msg = { t: 'chat', i: MP.myId, n: MP.name, text: clean };
  if (MP.isHost) mpRelay(msg, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
  mpShowChat(msg);
  $('#mp-chat').value = '';
}
function mpCodeFromUrl() {
  const q = QS.get('room') || QS.get('code') || QS.get('r');
  if (q && /^[A-Z0-9]{4,6}$/i.test(q.trim())) return q.trim().toUpperCase();
  const hash = (location.hash || '').replace(/^#\/?/, '').replace(/^room=/i, '');
  if (/^[A-Z0-9]{4,6}$/i.test(hash)) return hash.toUpperCase();
  const parts = location.pathname.split('/').filter(Boolean);
  const last = parts[parts.length - 1] || '';
  if (/^[A-Z0-9]{4,6}$/i.test(last) && !/^(dist|room3d|html|index|room)$/i.test(last)) return last.toUpperCase();
  return '';
}

function disposeCharResources(char) {
  if (!char || !char.traverse) return;
  char.traverse(o => {
    if (!o.isMesh && !o.isSprite) return;
    if (o.geometry && o.geometry.dispose && !o.userData.keepGeo) { try { o.geometry.dispose(); } catch (e) { } }
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach(m => { if (m && m.dispose) { try { m.dispose(); } catch (e) { } } });
  });
}
function mpRemoveRemote(id) {
  const r = MP.remotes.get(id); if (!r) return;
  if (r.chatSprite) { if (r.chatSprite.material.map) r.chatSprite.material.map.dispose(); r.chatSprite.material.dispose(); }
  if (typeof voiceDropRemote === 'function') voiceDropRemote(id);
  scene.remove(r.char); if (r.shadow) scene.remove(r.shadow);
  disposeCharResources(r.char);   // free geometries/materials of disconnected avatars
  MP.remotes.delete(id);
}
function mpClearRemotes() { [...MP.remotes.keys()].forEach(mpRemoveRemote); }

/* ---------- proximity voice (WebRTC audio via PeerJS calls, push-to-talk) ---------- */
function mpVoiceStatus(s) {
  MP.voiceStatus = s;
  const el = $('#mp-voice-status'); if (el) el.textContent = s;
  const btn = $('#mp-voice'); if (btn) btn.textContent = MP.voice.enabled ? 'Disable voice' : 'Enable voice';
}
function voiceRemoveAudio(id) {
  const a = MP.voice.audios.get(id); if (!a) return;
  try { a.audio.pause(); } catch (e) { }
  try { a.audio.srcObject = null; } catch (e) { }
  if (a.audio.parentNode) a.audio.parentNode.removeChild(a.audio);
  MP.voice.audios.delete(id);
}
function voiceDropRemote(id) {
  const call = MP.voice.calls.get(id);
  if (call) { try { call.close(); } catch (e) { } MP.voice.calls.delete(id); }
  voiceRemoveAudio(id);
}
function voiceUpdateAudio(id) {
  const a = MP.voice.audios.get(id); if (!a) return;
  const r = MP.remotes.get(id);
  if (!r) { a.audio.volume = 0; return; }
  const d = Math.hypot(r.cur.x - player.x, r.cur.y - player.y, r.cur.z - player.z);
  const near = 1.2, far = 7.0;
  const v = clamp(1 - (d - near) / (far - near), 0, 1);
  a.audio.volume = v * v * (3 - 2 * v) * 0.9;
}
function voiceAttach(id, stream) {
  let a = MP.voice.audios.get(id);
  if (!a) {
    const audio = new Audio();
    audio.autoplay = true; audio.playsInline = true; audio.setAttribute('playsinline', '');
    audio.volume = 0; document.body.appendChild(audio);
    a = { audio, stream }; MP.voice.audios.set(id, a);
  } else {
    a.stream = stream;
  }
  a.audio.srcObject = stream;
  const p = a.audio.play();
  if (p && p.catch) p.catch(() => mpVoiceStatus('tap the game to allow voice audio'));
  voiceUpdateAudio(id);
}
function voiceBindCall(call, id) {
  const v = MP.voice;
  v.calls.set(id, call);
  call.on('stream', s => voiceAttach(id, s));
  call.on('close', () => { if (v.calls.get(id) === call) { v.calls.delete(id); voiceRemoveAudio(id); } });
  call.on('error', () => { if (v.calls.get(id) === call) { v.calls.delete(id); voiceRemoveAudio(id); } });
}
function voiceCall(id) {
  const v = MP.voice;
  if (!v.enabled || !v.stream || !MP.peer || !id || id === MP.myId || v.calls.has(id)) return;
  let call; try { call = MP.peer.call(id, v.stream); } catch (e) { return; }
  if (!call) return;
  voiceBindCall(call, id);
}
function mpVoiceIncoming(call) {
  const v = MP.voice;
  if (!v.enabled || !v.stream || !call.peer) { try { call.close(); } catch (e) { } return; }
  if (v.calls.has(call.peer)) { try { call.close(); } catch (e) { } return; }
  try { call.answer(v.stream); } catch (e) { try { call.close(); } catch (err) { } return; }
  voiceBindCall(call, call.peer);
}
function voiceApplyTalk() {
  const v = MP.voice;
  v.talking = v.enabled && v.wantTalk;
  if (v.stream) v.stream.getAudioTracks().forEach(t => t.enabled = v.talking);
  if (v.enabled) mpVoiceStatus(v.talking ? 'talking · proximity' : 'voice on · hold B / TALK');
}
function voiceSendAnnounce(on) {
  const m = { t: 'voice', i: MP.myId, n: MP.name, on: on ? 1 : 0 };
  if (MP.isHost) mpRelay(m, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(m); } catch (e) { } }
}
async function voiceEnable() {
  const v = MP.voice;
  if (v.enabled) return true;
  if (!mpNetActive()) { mpVoiceStatus('join a room first'); v.wantTalk = false; return false; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { mpVoiceStatus('microphone unsupported'); v.wantTalk = false; return false; }
  mpVoiceStatus('requesting microphone…');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    if (!mpNetActive()) { stream.getTracks().forEach(t => t.stop()); mpVoiceStatus('join a room first'); v.wantTalk = false; return false; }
    v.stream = stream; v.enabled = true;
    voiceApplyTalk();
    voiceSendAnnounce(true);
    for (const id of MP.remotes.keys()) if (MP.myId && MP.myId < id) voiceCall(id);
    return true;
  } catch (err) {
    v.enabled = false; v.stream = null; v.wantTalk = false;
    mpVoiceStatus(err && err.name === 'NotAllowedError' ? 'microphone permission denied' : 'microphone unavailable');
    return false;
  }
}
function voiceDisable() {
  const v = MP.voice;
  if (v.enabled) voiceSendAnnounce(false);
  v.enabled = false; v.wantTalk = false; v.talking = false;
  v.calls.forEach(call => { try { call.close(); } catch (e) { } }); v.calls.clear();
  [...v.audios.keys()].forEach(voiceRemoveAudio);
  if (v.stream) { v.stream.getTracks().forEach(t => t.stop()); v.stream = null; }
  mpVoiceStatus('mic off');
}
function voiceTalk(on) {
  const v = MP.voice;
  v.wantTalk = !!on;
  if (on && !v.enabled) { voiceEnable(); return; }
  voiceApplyTalk();
}

function mpRelay(d, except) {
  MP.conns.forEach(cn => { if (cn !== except && cn.open) { try { cn.send(d); } catch (e) { } } });
}
function mpOnData(d, c) {
  if (!d || typeof d !== 'object') return;
  if (d.t === 'chat') {
    if (MP.isHost) {
      if (c && c.peer) d.i = c.peer;
      const rem = d.i ? MP.remotes.get(d.i) : null;
      if (rem) d.n = rem.name;
      mpRelay(d, c);
    }
    if (d.i !== MP.myId) mpShowChat(d);
    return;
  }
  if (d.t === 'voice') {
    if (MP.isHost) mpRelay(d, c);
    if (d.on && MP.voice.enabled && d.i && MP.myId < d.i) voiceCall(d.i);
    return;
  }
  if (d.t !== 's' && d.t !== 'bye') {
    if (MP.isHost) mpRelay(d, c);
    if (typeof onFightMsg === 'function') onFightMsg(d, c);
    return;
  }
  if (d.t === 's') {
    if (MP.isHost) { if (c && !d.i) d.i = c.peer; mpRelay(d, c); }
    if (d.i && d.i !== MP.myId) mpUpdateRemote(d);
  } else if (d.t === 'bye') {
    if (MP.isHost) mpRelay(d, c);
    if (d.i) mpRemoveRemote(d.i);
  }
}
function mpAddConn(c) {
  if (MP.isHost) {
    MP.conns.set(c.peer || ('c' + Math.random()), c);
    const drop = () => { const id = c.peer; if (id && MP.conns.get(id) === c) { MP.conns.delete(id); mpRemoveRemote(id); mpStatus('HOST · room ' + MP.code + ' · ' + (MP.conns.size + 1) + ' players'); } };
    c.on('data', d => mpOnData(d, c));
    c.on('close', drop); c.on('error', drop);
    c.on('open', () => { mpStatus('HOST · room ' + MP.code + ' · ' + (MP.conns.size + 1) + ' players'); });
  } else {
    c.on('data', d => mpOnData(d, null));
    const drop = () => { if (MP.hostConn === c) { MP.hostConn = null; mpStatus('host disconnected'); } };
    c.on('close', drop); c.on('error', drop);
  }
}
function mpHost() {
  mpLeave(true);
  if (typeof Peer === 'undefined') { mpStatus('PeerJS not loaded'); return; }
  MP.autoJoinCode = ''; MP.autoJoinTries = 0;
  MP.code = mpGenCode(); MP.isHost = true; MP.name = ($('#mp-name').value || 'Host').slice(0, 12);
  try { MP.peer = new Peer('room3d-' + MP.code, { debug: 0 }); } catch (e) { MP.isHost = false; mpStatus('WebRTC unavailable'); return; }
  mpStatus('connecting to lobby…');
  MP.peer.on('open', id => {
    MP.myId = id; MP.color = mpColor(id); $('#mp-code').value = MP.code;
    $('#mp-link').value = mpInviteLink(MP.code);
    mpStatus('HOST · room ' + MP.code + ' · share the link or code');
  });
  MP.peer.on('connection', c => mpAddConn(c));
  MP.peer.on('call', c => { if (typeof pc16RouteIncomingCall === 'function' && pc16RouteIncomingCall(c)) return; mpVoiceIncoming(c); });
  MP.peer.on('disconnected', () => { try { MP.peer.reconnect(); } catch (e) { } });
  MP.peer.on('error', e => {
    if (e.type === 'unavailable-id') { mpStatus('code taken — press Host again'); }
    else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') mpStatus('lobby unreachable (offline?)');
    else mpStatus('lobby error: ' + e.type);
  });
}
function mpJoin() {
  if (typeof Peer === 'undefined') { mpStatus('PeerJS not loaded'); return; }
  const code = ($('#mp-code').value || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4,6}$/.test(code)) { mpStatus('enter a 4–6 character room code'); return; }
  if (MP.autoJoinCode && code !== MP.autoJoinCode) { MP.autoJoinCode = ''; MP.autoJoinTries = 0; }
  mpLeave(true);
  MP.code = code; MP.isHost = false; MP.name = ($('#mp-name').value || 'Guest').slice(0, 12);
  MP.peer = new Peer({ debug: 0 });
  mpStatus('connecting to room ' + code + '…');
  MP.peer.on('open', id => {
    MP.myId = id; MP.color = mpColor(id);
    const c = MP.peer.connect('room3d-' + code, { reliable: true });
    MP.hostConn = c; mpAddConn(c);
    c.on('open', () => {
      mpStatus('connected · room ' + code);
      if (MP.autoJoinCode === code) { MP.autoJoinCode = ''; MP.autoJoinTries = 0; }
    });
  });
  MP.peer.on('call', c => { if (typeof pc16RouteIncomingCall === 'function' && pc16RouteIncomingCall(c)) return; mpVoiceIncoming(c); });
  MP.peer.on('error', e => {
    if (e.type === 'peer-unavailable') {
      mpStatus('no room "' + code + '" — check the code');
      if (MP.autoJoinCode === code && MP.autoJoinTries < 3) {
        MP.autoJoinTries++;
        setTimeout(() => { if (MP.autoJoinCode === code && !MP.isHost) mpJoin(); }, 2500);
      }
    }
    else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') mpStatus('lobby unreachable (offline?)');
    else mpStatus('connection error: ' + e.type);
  });
  MP.peer.on('disconnected', () => { try { MP.peer.reconnect(); } catch (e) { } });
}
function mpLeave(silent) {
  if (MP.voice && (MP.voice.enabled || MP.voice.stream)) voiceDisable();
  const bye = { t: 'bye', i: MP.myId };
  try { if (MP.hostConn && MP.hostConn.open) MP.hostConn.send(bye); } catch (e) { }
  if (MP.isHost) { MP.conns.forEach(c => { try { if (c.open) c.send(bye); } catch (e) { } try { c.close(); } catch (e) { } }); }
  try { if (MP.peer) MP.peer.destroy(); } catch (e) { }
  MP.conns.forEach((c) => { try { c.close(); } catch (e) { } });
  MP.conns.clear(); MP.peer = null; MP.hostConn = null; MP.isHost = false; MP.code = ''; MP.myId = '';
  const link = $('#mp-link'); if (link) link.value = '';
  mpClearRemotes();
  if (!silent) mpStatus('solo · offline'); else mpStatus('solo · offline');
}
addEventListener('beforeunload', () => { try { mpLeave(true); } catch (e) { } });

function mpUpdateRemote(d) {
  let r = MP.remotes.get(d.i);
  if (!r) {
    const lk = d.lk ? sanitizeLook(d.lk) : { ...DEFAULT_LOOK, shirt: d.c || mpColor(d.i) };
    const ch = makeCharacter(lk);
    const tag = makeNameTag(d.n || 'Player'); tag.position.set(0, 2.05, 0); ch.add(tag);
    scene.add(ch);
    const shadow = new THREE.Mesh(bodyShadowGeo, bodyShadowMat); shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 2; scene.add(shadow);
    r = { char: ch, tag, shadow, lookSig: JSON.stringify(lk), cur: { x: d.x, y: d.y || 0, z: d.z, yaw: d.yaw || 0, se: d.se || 0, cr: d.cr || 0, v: 0, g: d.g !== 0 }, tgt: null, phase: 0, seen: 0, name: d.n, color: d.c || 0x3b6ea8, curAc: 0, curHc: 0, wpnKey: '\u0000', atk: null, flinch: 0, dead: false, deathK: 0, handItem: null };
    MP.remotes.set(d.i, r);
    if (MP.voice.enabled && MP.myId && !String(d.i).startsWith('bot') && MP.myId < d.i) voiceCall(d.i);
  }
  r.tgt = { x: d.x, y: d.y || 0, z: d.z, yaw: d.yaw || 0, se: d.se || 0, cr: d.cr || 0, v: d.v || 0, g: d.g !== 0,
    hp: d.hp === undefined ? (typeof maxHpVal === 'function' ? maxHpVal() : 100) : d.hp, dead: !!d.d, dn: d.dn ? 1 : 0, w: d.w || '', ac: d.ac || 0, ak: d.ak || 'light', hc: d.hc || 0,
    bl: d.bl ? 1 : 0, rl: d.rl ? 1 : 0, am: d.am || 0, pt: d.pt || 0, lk: d.lk ? sanitizeLook(d.lk) : null };
  r.seen = totalT;
  if (d.n && d.n !== r.name) {
    r.name = d.n; r.char.remove(r.tag);
    r.tag = makeNameTag(d.n); r.tag.position.set(0, 2.05, 0); r.char.add(r.tag);
  }
}
function mpNetActive() { return !!(MP.peer && (MP.isHost || (MP.hostConn && MP.hostConn.open))); }
function mpSendState() {
  if (!mpNetActive()) return;
  const sp = Math.hypot(player.vx, player.vz);
  const msg = {
    t: 's', i: MP.myId, n: MP.name, c: MP.color, lk: PLAYER_LOOK,
    x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2),
    yaw: +player.yaw.toFixed(2), se: seated ? 1 : 0, cr: +crouchAmt.toFixed(2), v: +sp.toFixed(2), g: player.onGround ? 1 : 0
  };
  if (typeof FIGHT !== 'undefined') {
    msg.hp = Math.round(FIGHT.hp); msg.d = FIGHT.dead ? 1 : 0; msg.dn = FIGHT.downed ? 1 : 0; msg.w = FIGHT.wpn; msg.am = FIGHT.ammo || 0;
    msg.pt = +player.pitch.toFixed(2);
    msg.ac = FIGHT.atk.ac; msg.ak = FIGHT.atk.action || FIGHT.atk.kind || 'light'; msg.hc = FIGHT.hitCount;
  }
  if (typeof MOVE !== 'undefined') { msg.bl = MOVE.blocking ? 1 : 0; msg.rl = MOVE.rollT > 0 ? 1 : 0; }
  if (MP.isHost) mpRelay(msg, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
}

/* ---------- per-frame hook: own body + remote avatar interpolation + net send ---------- */
frameHooks.push((dt) => {
  // own body: only animate and draw it in third person. First person is the view model only.
  if (thirdPerson) {
    let e = 0;
    if (sitBlend > 0.001) e = sitBlend * sitBlend * (3 - 2 * sitBlend);
    const bx = player.x + (SIT.x - player.x) * e, bz = player.z + (SIT.z - player.z) * e;
    const bv = Math.hypot(player.vx, player.vz);
    let fa = (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.atk && FIGHT.atk.on) ? { type: FIGHT.atk.action || FIGHT.atk.kind || 'light', weapon: FIGHT.wpn || '', k: Math.min(1, FIGHT.atk.t / ((FIGHT.atk.def && FIGHT.atk.def.dur) || 0.34)) } : null;
    if (!fa && typeof FIGHT !== 'undefined' && FIGHT && FIGHT.finisher && FIGHT.finisher.active) {
      const st = FIGHT.finisher.animStyle | 0;
      fa = { type: st === 2 ? 'kick' : (st === 1 ? 'light' : 'heavy'), weapon: '', k: Math.max(0, Math.min(1, 1 - FIGHT.finisher.animT / 1.1)) };
    }
    const dy = poseCharacter(selfBody, { v: bv, phase: player.bob * 1.6, seated: sitBlend > 0.5, crouch: crouchAmt, grounded: player.onGround, block: MOVE.blocking, action: fa, roll: MOVE.rollT > 0 ? 1 - MOVE.rollT / 0.42 : 0, hit: (typeof FIGHT !== 'undefined' && FIGHT) ? Math.min(1, FIGHT.hitFlash || 0) : 0, time: totalT, seed: 1 });
    selfBody.position.set(bx, yVis + dy, bz);
    selfBody.rotation.y = player.yaw;
    selfBody.rotation.z = MOVE.rollT > 0 ? Math.sin((1 - MOVE.rollT / 0.42) * Math.PI) * 0.55 : 0;
    selfShadow.visible = selfBody.visible;
    const sy = supportAt(player.x, player.z);
    selfShadow.position.set(player.x, sy + 0.014, player.z);
  } else {
    selfShadow.visible = false;
  }

  // remote avatars
  if (MP.remotes.size) {
    const k = 1 - Math.exp(-dt * 12);
    MP.remotes.forEach((r, id) => {
      if (totalT - r.seen > 8) { mpRemoveRemote(id); return; }
      const c = r.cur, t = r.tgt || c;
      if (t.lk) {
        const sig = JSON.stringify(t.lk);
        if (sig !== r.lookSig) { r.lookSig = sig; applyCharacterLook(r.char, t.lk); }
      }
      c.x += (t.x - c.x) * k; c.y += (t.y - c.y) * k; c.z += (t.z - c.z) * k;
      let d = t.yaw - c.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      c.yaw += d * k;
      c.se += ((t.se ? 1 : 0) - c.se) * k; c.cr += (t.cr - c.cr) * k; c.v += (t.v - c.v) * k; c.g = t.g;
      r.phase += dt * (4.5 + c.v * 3.4);
      const ra = r.atk ? { type: r.atk.action, weapon: r.atk.weapon, k: Math.min(1, r.atk.t / (r.atk.dur || 0.34)) } : null;
      const rdy = poseCharacter(r.char, { v: c.v, phase: r.phase, seated: c.se > 0.5 && !t.dead && !t.dn, crouch: c.cr, grounded: c.g, block: !!t.bl, action: t.dn ? null : ra, roll: t.rl ? 0.5 : 0, hit: r.flinch > 0 ? Math.min(1, r.flinch / 0.36) : 0, aimGun: !t.dead && !t.dn && !t.bl && !r.atk && t.w === 'gun', time: totalT, seed: (String(r.name || '').length * 7) % 10 });
      const RP = r.char.userData.parts;
      // weapon in the right hand
      const wk = t.w || '';
      if (wk !== r.wpnKey) {
        r.wpnKey = wk;
        if (r.handItem) { RP.handR.remove(r.handItem); r.handItem = null; }
        if (wk && typeof makeWeapon === 'function' && typeof WEAPONS !== 'undefined' && WEAPONS[wk]) {
          r.handItem = makeWeapon(wk);
          r.handItem.position.set(0.0, -0.05, -0.02); r.handItem.rotation.set(wk === 'gun' ? -2.78 : -1.18, 0, 0.12); r.handItem.scale.setScalar(0.9);
          RP.handR.add(r.handItem);
        }
      }
      // attack swing trigger
      if ((t.ac || 0) !== r.curAc) {
        r.curAc = t.ac || 0;
        const action = t.ak || 'light';
        const spec = (typeof attackSpec === 'function') ? attackSpec(t.w || '', action) : null;
        r.atk = { t: 0, dur: spec ? spec.dur : 0.34, action, weapon: t.w || '', spec };
      }
      if ((t.hc || 0) !== r.curHc) { r.curHc = t.hc || 0; r.flinch = 0.36; }
      r.dead = !!t.dead; r.down = !!t.dn && !t.dead;
      if (r.atk) {
        r.atk.t += dt;
        const isGun = r.atk.weapon === 'gun' || (r.atk.spec && r.atk.spec.key === 'gun');
        if (isGun && !r.atk.shot && r.atk.t >= ((r.atk.spec && r.atk.spec.hitT) || 0.08)) {
          r.atk.shot = true;
          if (typeof remoteGunShot === 'function') remoteGunShot(r, t, r.atk.spec || {});
        }
        if (r.atk.t >= r.atk.dur) r.atk = null;
      }
      if (r.flinch > 0) r.flinch = Math.max(0, r.flinch - dt);
      // roll lean
      r.char.rotation.z += ((t.rl ? 0.55 : 0) - r.char.rotation.z) * (1 - Math.exp(-dt * 16));
      // fall over when dead, get back up on the next round
      r.deathK = Math.min(1, Math.max(0, (r.deathK || 0) + ((r.dead || r.down) ? dt * 3.2 : -dt * 6)));
      const dk = r.deathK * r.deathK * (3 - 2 * r.deathK);
      r.char.rotation.x = 1.45 * dk;
      r.char.position.set(c.x, c.y + rdy * (1 - dk) + 0.09 * dk, c.z);
      r.char.rotation.y = c.yaw;
      if (r.shadow) r.shadow.position.set(c.x, supportAt(c.x, c.z) + 0.014, c.z);
    });
  }

  // chat bubble lifetimes + proximity voice volume
  if (selfChatSprite) {
    const left = selfChatUntil - totalT;
    if (left <= 0) {
      selfBody.remove(selfChatSprite);
      if (selfChatSprite.material.map) selfChatSprite.material.map.dispose();
      selfChatSprite.material.dispose(); selfChatSprite = null;
    } else selfChatSprite.material.opacity = Math.min(1, left / 0.5);
  }
  MP.remotes.forEach(r => {
    if (!r.chatSprite) return;
    const left = (r.chatUntil || 0) - totalT;
    if (left <= 0) {
      r.char.remove(r.chatSprite);
      if (r.chatSprite.material.map) r.chatSprite.material.map.dispose();
      r.chatSprite.material.dispose(); r.chatSprite = null;
    } else r.chatSprite.material.opacity = Math.min(1, left / 0.5);
  });
  if (MP.voice.audios.size) MP.voice.audios.forEach((a, id) => voiceUpdateAudio(id));

  // net send at ~15 Hz
  if (mpNetActive() && totalT - MP.lastSend > 0.066) { MP.lastSend = totalT; mpSendState(); }
});

mpVoiceStatus('mic off');
function mpBeginAutoJoin() {
  const code = mpCodeFromUrl();
  if (!code) return;
  MP.autoJoinCode = code; MP.autoJoinTries = 0;
  $('#mp-code').value = code;
  const note = $('#overlay .note');
  if (note) note.textContent = 'auto-joining room ' + code + (IS_MOBILE ? ' · tap to enter' : '');
  setTimeout(() => { if (!MP.isHost && !mpNetActive() && MP.autoJoinCode === code) mpJoin(); }, 900);
}
mpBeginAutoJoin();

window.__mp = {
  host: mpHost, join: mpJoin, leave: mpLeave, autoJoin: mpCodeFromUrl,
  voice: { enable: voiceEnable, disable: voiceDisable, talk: voiceTalk },
  chat: mpSendChat,
  state: () => ({ isHost: MP.isHost, code: MP.code, myId: MP.myId, name: MP.name, conns: MP.conns.size, remotes: [...MP.remotes.keys()], status: MP.status, autoJoin: MP.autoJoinCode, voice: { enabled: MP.voice.enabled, talking: MP.voice.talking, calls: MP.voice.calls.size, audios: MP.voice.audios.size } }),
  remotes: MP.remotes, MP, sendNow: mpSendState, addTestRemote: mpUpdateRemote
};
