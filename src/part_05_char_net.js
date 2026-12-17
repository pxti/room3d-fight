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
  /* pelvis pivot: rotating it swings hips, torso and both legs together (hip drive / body yaw) */
  const pelvis = new THREE.Group(); pelvis.position.set(0, HIP, 0); g.add(pelvis);

  /* ---------- legs: jogger pants, ribbed cuffs, layered sneakers ---------- */
  const mkLeg = (sx) => {
    const thigh = new THREE.Group(); thigh.position.set(sx * 0.098, 0, 0); pelvis.add(thigh);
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
  ], 24, mPants, 0, 0, 0, { parent: pelvis });
  rbox(0.346, 0.038, 0.232, 0.014, mDark, 0, 0.108, 0.002, { parent: pelvis, cast: false });
  rbox(0.052, 0.034, 0.012, 0.004, mBuckle, 0, 0.108, -0.116, { parent: pelvis, cast: false });
  box(0.004, 0.13, 0.006, mPantsDk, 0, -0.01, -0.113, { parent: pelvis, cast: false }); // fly seam

  /* ---------- torso: athletic hoodie with hood, pocket, cuffs ---------- */
  const torso = new THREE.Group(); torso.position.set(0, 0.10, 0); pelvis.add(torso);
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
  g.userData.parts = { legL: L.thigh, legR: R.thigh, kneeL: L.knee, kneeR: R.knee, armL: AL.arm, armR: AR.arm, forearmL: AL.elbow, forearmR: AR.elbow, handL: AL.hand, handR: AR.hand, pelvis, torso, head, neck };
  g.userData.lookKit = { mSkin, mSkinDk, mSkinHi, mShirt, mShirtDk, mCuff, mPants, mPantsDk, mShoes, mHair, mHairHi, mLip, mLipDk, mIris, headphones: headphoneG, glasses: glassesG, cap: capG, beard: beardG, hairStyles, body: { torso, pelvis: pelvisMesh, pelvisG: pelvis, armL: AL.arm, armR: AR.arm, legL: L.thigh, legR: R.thigh, head } };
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
   Shared by the local player body and every remote avatar. Locomotion (idle breathe, combat guard,
   walk, strafe weight shift, sprint, crouch, air, seated, lounge, carry) is the always-computed base
   layer; action clips are keyed over it with eased phased curves: anticipation → active snap →
   follow-through / hold → recovery. Joints cover hips (pelvisX/Y/Z), thighs, knees (x + abduction z),
   spine (torsoX/Y/Z), head, shoulders (x/z/y), elbows (x/z), wrists (x/z) and a vertical offset dy. */
const POSE_EASE = {
  lin: t => t,
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  snap: t => 1 - Math.pow(1 - t, 4),
  back: t => { const c = 1.70158, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; },
  outQuad: t => 1 - (1 - t) * (1 - t),
  inQuad: t => t * t,
  inOutQuad: t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  antic: t => { const c = 1.70158; return (c + 1) * t * t * t - c * t * t; },            // back-in anticipation (dips past 0)
  over: t => { const c = 1.70158, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }, // recovery overshoot
  settle: t => 1 - Math.cos(t * Math.PI * 1.5) * (1 - t) * (1 - t)                       // damped wobble into rest
};
const POSE_JOINTS = ['legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'foreL', 'foreR', 'torsoX', 'torsoY', 'torsoZ', 'headX', 'headY', 'headZ', 'dy', 'armLz', 'armRz', 'handLx', 'handRx', 'pelvisX', 'pelvisY', 'pelvisZ', 'legLz', 'legRz', 'handLz', 'handRz', 'armLy', 'armRy', 'foreLz', 'foreRz'];
/* all-zero joint template + small init/blend helpers (objects are created once at load, never per frame) */
const POSE_ZERO = { legL: 0, legR: 0, kneeL: 0, kneeR: 0, armL: 0, armR: 0, foreL: 0, foreR: 0, torsoX: 0, torsoY: 0, torsoZ: 0, headX: 0, headY: 0, headZ: 0, dy: 0, armLz: 0, armRz: 0, handLx: 0, handRx: 0, pelvisX: 0, pelvisY: 0, pelvisZ: 0, legLz: 0, legRz: 0, handLz: 0, handRz: 0, armLy: 0, armRy: 0, foreLz: 0, foreRz: 0 };
function poseAdd(base, over) { const o = {}; for (const k in base) o[k] = base[k]; for (const k in over) o[k] = over[k]; return o; }
function poseMixInto(o, src, w) { if (w <= 0) return o; const ww = w > 1 ? 1 : w; for (let j = 0; j < POSE_JOINTS.length; j++) { const nm = POSE_JOINTS[j]; o[nm] += (src[nm] - o[nm]) * ww; } return o; }
/* mid-key template: every joint present, from the guard stance */
const POSE_GUARD = poseAdd(POSE_ZERO, {
  torsoX: -0.07, torsoY: 0.10, torsoZ: 0.0, pelvisX: -0.02, pelvisY: 0.08, pelvisZ: 0.0,
  headX: 0.02, headY: -0.06, headZ: 0.0,
  legL: 0.16, legR: -0.10, kneeL: -0.26, kneeR: -0.22, legLz: 0.06, legRz: -0.10,
  armL: 0.98, foreL: 1.24, armLz: 0.22, armLy: 0.12, armR: 0.94, foreR: 1.32, armRz: -0.20, armRy: -0.12,
  handLx: 0.22, handRx: 0.22, handLz: 0.0, handRz: 0.0, foreLz: 0.0, foreRz: 0.0, dy: -0.025
});
/* high guard (block) */
const POSE_BLOCK = poseAdd(POSE_ZERO, {
  torsoX: -0.11, torsoY: 0.05, torsoZ: 0.0, pelvisX: -0.045, pelvisY: 0.05, pelvisZ: 0.0,
  headX: 0.10, headY: -0.04, headZ: 0.0,
  legL: 0.28, legR: -0.12, kneeL: -0.45, kneeR: -0.36, legLz: 0.10, legRz: -0.14,
  armL: 1.12, foreL: 1.52, armLz: 0.16, armLy: 0.22, armR: 1.06, foreR: 1.58, armRz: -0.16, armRy: -0.22,
  handLx: 0.30, handRx: 0.30, handLz: 0.0, handRz: 0.0, foreLz: 0.0, foreRz: 0.0, dy: -0.075
});
/* two-hand gun aim */
const POSE_AIM = poseAdd(POSE_ZERO, {
  torsoX: -0.03, torsoY: -0.12, torsoZ: 0.0, pelvisX: 0.0, pelvisY: -0.05, pelvisZ: 0.0,
  headX: 0.03, headY: 0.10, headZ: 0.03,
  legL: 0.16, legR: -0.12, kneeL: -0.20, kneeR: -0.26, legLz: 0.06, legRz: -0.10,
  armR: 1.30, foreR: 0.08, armRz: -0.20, armRy: -0.16,
  armL: 1.16, foreL: 0.50, armLz: 0.16, armLy: 0.30,
  handRx: 0.35, handLx: 0.20, handLz: 0.0, handRz: 0.0, foreLz: 0.0, foreRz: 0.0, dy: -0.03
});
/* chair sit: hands resting on lap / desk */
const POSE_SIT = poseAdd(POSE_ZERO, {
  torsoX: -0.12, torsoY: 0.0, torsoZ: 0.0, pelvisX: 0.02, pelvisY: 0.0, pelvisZ: 0.0,
  headX: -0.03, headY: 0.0, headZ: 0.0,
  legL: 1.40, legR: 1.40, kneeL: -1.36, kneeR: -1.36, legLz: 0.10, legRz: -0.10,
  armL: 0.82, foreL: 1.00, armLz: 0.24, armLy: 0.30, armR: 0.80, foreR: 1.05, armRz: -0.24, armRy: -0.30,
  handLx: 0.18, handRx: 0.18, handLz: 0.0, handRz: 0.0, foreLz: 0.15, foreRz: -0.15, dy: -0.24
});
/* deep crouch */
const POSE_CROUCH = poseAdd(POSE_ZERO, {
  torsoX: -0.20, torsoY: 0.0, torsoZ: 0.0, pelvisX: -0.08, pelvisY: 0.0, pelvisZ: 0.0,
  headX: 0.10, headY: 0.0, headZ: 0.0,
  legL: 0.95, legR: 0.95, kneeL: -1.62, kneeR: -1.60, legLz: 0.14, legRz: -0.14,
  armL: 0.45, foreL: 0.95, armLz: 0.22, armLy: 0.16, armR: 0.42, foreR: 1.00, armRz: -0.22, armRy: -0.16,
  handLx: 0.20, handRx: 0.20, handLz: 0.0, handRz: 0.0, foreLz: 0.0, foreRz: 0.0, dy: -0.36
});
/* airborne base */
const POSE_AIR = poseAdd(POSE_ZERO, {
  torsoX: -0.06, torsoY: 0.0, torsoZ: 0.0, pelvisX: 0.02, pelvisY: 0.0, pelvisZ: 0.0,
  headX: 0.02, headY: 0.0, headZ: 0.0,
  legL: 0.42, legR: 0.18, kneeL: -0.75, kneeR: -0.55, legLz: 0.08, legRz: -0.08,
  armL: 0.20, foreL: 0.55, armLz: 0.36, armLy: 0.05, armR: 0.12, foreR: 0.60, armRz: -0.36, armRy: -0.05,
  handLx: 0.20, handRx: 0.20, handLz: 0.0, handRz: 0.0, foreLz: 0.0, foreRz: 0.0, dy: 0
});
/* two-handed carry hold */
const POSE_CARRY = poseAdd(POSE_ZERO, {
  torsoX: -0.08, torsoY: 0.02, torsoZ: 0.0, pelvisX: -0.02, pelvisY: 0.02, pelvisZ: 0.0,
  headX: -0.05, headY: 0.02, headZ: 0.0,
  legL: 0.10, legR: -0.08, kneeL: -0.22, kneeR: -0.20, legLz: 0.05, legRz: -0.07,
  armL: 0.78, foreL: 1.28, armLz: 0.26, armLy: 0.32, armR: 0.82, foreR: 1.22, armRz: -0.26, armRy: -0.32,
  handLx: 0.35, handRx: 0.35, handLz: 0.20, handRz: -0.20, foreLz: 0.25, foreRz: -0.25, dy: -0.03
});
/* lounge: sofa / armchair sprawl */
const POSE_LOUNGE = poseAdd(POSE_ZERO, {
  torsoX: 0.18, torsoY: 0.05, torsoZ: 0.06, pelvisX: 0.10, pelvisY: 0.0, pelvisZ: 0.0,
  headX: 0.10, headY: 0.06, headZ: 0.04,
  legL: 1.38, legR: 1.30, kneeL: -1.15, kneeR: -1.35, legLz: 0.16, legRz: -0.10,
  armL: 0.42, foreL: 1.05, armLz: 0.42, armLy: 0.15, armR: 0.36, foreR: 0.95, armRz: -0.38, armRy: -0.15,
  handLx: 0.20, handRx: 0.20, handLz: 0.0, handRz: 0.0, foreLz: 0.0, foreRz: 0.0, dy: -0.24
});
/* downed hold: sprawled flat (root is rotated by the fall-over code) */
const POSE_DOWNED = poseAdd(POSE_ZERO, {
  torsoX: -0.10, torsoY: 0.06, torsoZ: 0.08, pelvisX: 0.0, pelvisY: 0.04, pelvisZ: 0.04,
  headX: -0.15, headY: 0.25, headZ: 0.10,
  legL: 0.15, legR: -0.15, kneeL: -0.35, kneeR: -0.20, legLz: 0.28, legRz: -0.25,
  armL: 0.35, foreL: 0.50, armLz: 0.75, armLy: 0.10, armR: 0.30, foreR: 0.60, armRz: -0.80, armRy: -0.10,
  handLx: 0.20, handRx: 0.20, handLz: 0.0, handRz: 0.0, foreLz: 0.0, foreRz: 0.0, dy: 0
});
const VD = (o) => poseAdd(POSE_DOWNED, o || {});
/* weapon guard hold: right arm up, elbow bent, hand at chest/hip height so a melee weapon (held along the
   forearm line, see WPN_GRIP) is presented forward-up; left hand supports in front. Arm-only overlay. */
const POSE_WGUARD = poseAdd(POSE_GUARD, {
  armR: 0.62, foreR: 1.30, armRz: -0.20, armRy: -0.28, handRx: 0.10, handRz: 0.0, foreRz: 0.0,
  armL: 0.78, foreL: 1.42, armLz: 0.30, armLy: 0.24, handLx: 0.18, handLz: 0.0, foreLz: 0.0
});
const POSE_ARM_J = ['armL', 'armLy', 'armLz', 'foreL', 'foreLz', 'handLx', 'handLz', 'armR', 'armRy', 'armRz', 'foreR', 'foreRz', 'handRx', 'handRz'];
function poseArmMix(o, src, w) { for (let i = 0; i < POSE_ARM_J.length; i++) { const nm = POSE_ARM_J[i]; o[nm] += (src[nm] - o[nm]) * w; } return o; }
/* third-person weapon grip: [rotX, rotY, rotZ, posX, posY, posZ, scale] applied to the handR child.
   Weapon models have the handle at the origin and the business end along +y. The x rotation is flipped
   (~pi) so the weapon runs along the forearm line: tip forward-up in the weapon guard, back-up in a
   wind-up, forward/down at swing contact (previously the tip pointed behind the character in guard
   and in both swing strikes because arm+forearm wrist flex added up to a backward +y). */
const WPN_GRIP = {
  def:      [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90],
  bat:      [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90],
  crowbar:  [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90],
  dumbbell: [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90],
  knife:    [-3.12, -0.22, 0.20, 0.0, -0.05, -0.02, 0.90],
  pan:      [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90],
  katana:   [-3.15, -0.20, 0.16, 0.0, -0.05, -0.02, 0.90],
  sledge:   [-3.18, -0.20, 0.08, 0.0, -0.05, -0.02, 0.90],
  wrench:   [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90],
  golf:     [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90],
  gun:      [-3.15, 0.00, 0.12, 0.0, -0.05, -0.02, 0.90]
};
function wpnGrip(k) { return WPN_GRIP[k] || WPN_GRIP.def; }
/* keyed clips: at = 0..1 phase position, e = easing INTO this key, p = joint targets
   (missing joints follow the base layer). Mid keys are full poses (guard template + overrides);
   a final empty key returns to the base layer. */
const POSE_CLIPS = {
  chest: [   // light bare-hand LEFT jab: guard → dip/coil → snap straight → follow → recover
    { at: 0, e: 'lin', p: {} },
    { at: 0.14, e: 'out', p: poseAdd(POSE_GUARD, { armL: 0.55, foreL: 1.55, armLz: 0.30, armLy: 0.02, torsoY: -0.14, pelvisY: -0.05, torsoX: -0.02, pelvisX: -0.01, headY: 0.04, legL: 0.20, legR: -0.14, kneeL: -0.30, kneeR: -0.28, dy: -0.03, handLx: 0.10 }) },
    { at: 0.36, e: 'snap', p: poseAdd(POSE_GUARD, { armL: 1.42, foreL: 0.12, armLz: 0.02, armLy: 0.24, handLx: 0.05, torsoY: 0.30, pelvisY: 0.16, torsoX: -0.16, pelvisX: -0.05, headY: -0.14, headX: 0.04, legL: 0.02, legR: -0.22, kneeL: -0.12, kneeR: -0.30, legLz: 0.10, legRz: -0.08, armR: 0.88, foreR: 1.45, armRz: -0.24, dy: -0.04, torsoZ: 0.05 }) },
    { at: 0.50, e: 'out', p: poseAdd(POSE_GUARD, { armL: 1.30, foreL: 0.24, armLy: 0.16, torsoY: 0.22, pelvisY: 0.11, torsoX: -0.13, pelvisX: -0.04, legL: 0.08, legR: -0.16, kneeL: -0.20, kneeR: -0.26, dy: -0.035, headY: -0.10 }) },
    { at: 0.72, e: 'inOut', p: poseAdd(POSE_GUARD, { armL: 0.95, foreL: 1.10, torsoY: 0.12, pelvisY: 0.08, torsoX: -0.08, legL: 0.15, legR: -0.11, kneeL: -0.25, kneeR: -0.22, dy: -0.028 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  cross: [   // light bare-hand RIGHT cross: deeper coil, hip drive, full shoulder turn, overshoot recover
    { at: 0, e: 'lin', p: {} },
    { at: 0.15, e: 'out', p: poseAdd(POSE_GUARD, { armR: 0.35, foreR: 1.50, armRz: -0.34, armRy: -0.02, torsoY: 0.26, pelvisY: 0.14, torsoX: -0.03, pelvisX: 0.0, headY: -0.10, legR: -0.16, kneeR: -0.32, legL: 0.22, kneeL: -0.26, legRz: -0.16, dy: -0.035, armL: 1.0, foreL: 1.38, handRx: 0.10 }) },
    { at: 0.37, e: 'snap', p: poseAdd(POSE_GUARD, { armR: 1.48, foreR: 0.10, armRz: -0.06, armRy: -0.24, handRx: 0.05, torsoY: -0.38, pelvisY: -0.20, torsoX: -0.18, pelvisX: -0.06, torsoZ: -0.05, headY: 0.16, headX: 0.03, legR: 0.26, kneeR: -0.30, legL: -0.06, kneeL: -0.12, legRz: -0.18, legLz: 0.08, armL: 0.92, foreL: 1.36, armLz: 0.20, dy: -0.05 }) },
    { at: 0.52, e: 'out', p: poseAdd(POSE_GUARD, { armR: 1.36, foreR: 0.24, armRy: -0.14, torsoY: -0.28, pelvisY: -0.14, torsoX: -0.14, pelvisX: -0.04, legR: 0.16, kneeR: -0.26, legL: -0.02, kneeL: -0.18, dy: -0.038, headY: 0.10 }) },
    { at: 0.74, e: 'over', p: poseAdd(POSE_GUARD, { armR: 0.92, foreR: 1.18, torsoY: -0.10, pelvisY: -0.04, torsoX: -0.075, dy: -0.026 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  swing: [   // light melee weapon swing (right hand): coil back → whip snap → follow → settle
    { at: 0, e: 'lin', p: {} },
    { at: 0.14, e: 'out', p: poseAdd(POSE_GUARD, { armR: 0.28, foreR: 1.15, armRz: -0.28, armRy: -0.10, torsoY: 0.24, pelvisY: 0.12, torsoX: -0.04, pelvisX: 0.0, legR: -0.14, kneeR: -0.30, legL: 0.20, kneeL: -0.24, legLz: 0.06, legRz: -0.14, headY: -0.10, dy: -0.03, armL: 0.85, foreL: 1.35, armLz: 0.24, handRx: 0.30, torsoZ: 0.04 }) },
    { at: 0.36, e: 'snap', p: poseAdd(POSE_GUARD, { armR: 1.62, foreR: 0.22, armRz: -0.02, armRy: 0.06, torsoY: -0.36, pelvisY: -0.20, torsoX: -0.14, pelvisX: -0.05, legR: 0.18, kneeR: -0.20, legL: -0.12, kneeL: -0.30, legRz: -0.06, legLz: 0.08, headY: 0.14, dy: -0.045, torsoZ: -0.06, armL: 0.72, foreL: 1.50, handRx: 0.15 }) },
    { at: 0.52, e: 'out', p: poseAdd(POSE_GUARD, { armR: 1.46, foreR: 0.30, armRz: -0.06, torsoY: -0.28, pelvisY: -0.15, torsoX: -0.11, pelvisX: -0.04, legR: 0.12, legL: -0.08, kneeL: -0.26, kneeR: -0.22, dy: -0.035, headY: 0.10 }) },
    { at: 0.74, e: 'over', p: poseAdd(POSE_GUARD, { armR: 1.00, foreR: 1.05, torsoY: -0.06, pelvisY: -0.03, torsoX: -0.07, dy: -0.026 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  heavy: [   // heavy melee: deep wind-up (overhead/back), full hip+spine rotation, strong follow-through
    { at: 0, e: 'lin', p: {} },
    { at: 0.26, e: 'inOut', p: poseAdd(POSE_GUARD, { armR: 2.30, foreR: 1.10, armRz: -0.25, armRy: -0.05, torsoY: 0.45, pelvisY: 0.22, torsoX: 0.14, pelvisX: 0.06, torsoZ: 0.05, legR: -0.28, kneeR: -0.45, legL: 0.26, kneeL: -0.20, legLz: 0.10, legRz: -0.16, headY: -0.16, headX: 0.10, dy: 0.02, armL: 0.70, foreL: 1.30, armLz: 0.20, handRx: 0.40 }) },
    { at: 0.46, e: 'snap', p: poseAdd(POSE_GUARD, { armR: 0.85, foreR: 0.20, armRz: 0.05, armRy: 0.10, torsoY: -0.52, pelvisY: -0.28, torsoX: -0.46, pelvisX: -0.16, torsoZ: -0.08, legL: 0.45, kneeL: -0.52, legR: -0.35, kneeR: -0.55, legLz: 0.14, legRz: -0.20, headY: 0.18, headX: -0.18, dy: -0.11, armL: 0.45, foreL: 1.50, armLz: 0.30, handRx: 0.10 }) },
    { at: 0.62, e: 'out', p: poseAdd(POSE_GUARD, { armR: 1.00, foreR: 0.35, armRz: 0.02, torsoY: -0.44, pelvisY: -0.22, torsoX: -0.40, pelvisX: -0.13, torsoZ: -0.06, legL: 0.38, kneeL: -0.45, legR: -0.28, kneeR: -0.50, legLz: 0.12, legRz: -0.18, headY: 0.12, headX: -0.14, dy: -0.09, armL: 0.50, foreL: 1.45, armLz: 0.28, handRx: 0.18 }) },
    { at: 0.84, e: 'over', p: poseAdd(POSE_GUARD, { armR: 1.10, foreR: 0.90, torsoY: -0.10, pelvisY: -0.05, torsoX: -0.12, pelvisX: -0.03, legL: 0.16, kneeL: -0.25, legR: -0.10, kneeR: -0.25, dy: -0.03 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  kick: [   // kick: chamber with hip spin, snap extension, supporting leg balance shift, retract
    { at: 0, e: 'lin', p: {} },
    { at: 0.18, e: 'out', p: poseAdd(POSE_GUARD, { pelvisY: -0.20, pelvisX: 0.05, torsoY: 0.22, torsoX: 0.10, legR: 0.55, kneeR: -1.30, legRz: -0.12, legL: 0.04, kneeL: -0.18, legLz: 0.05, armL: 1.05, foreL: 1.40, armLz: 0.22, armR: 0.75, foreR: 1.30, armRz: -0.22, headY: -0.14, dy: 0.01, torsoZ: 0.03 }) },
    { at: 0.42, e: 'snap', p: poseAdd(POSE_GUARD, { pelvisY: -0.34, pelvisX: 0.12, torsoY: 0.34, torsoX: 0.16, torsoZ: 0.06, legR: 1.55, kneeR: -0.02, legRz: -0.18, legL: 0.0, kneeL: -0.10, legLz: 0.12, armL: 0.45, foreL: 0.90, armLz: 0.40, armR: 1.15, foreR: 0.80, armRz: -0.30, headY: -0.20, headX: 0.0, dy: 0.045, handLx: 0.30, handRx: 0.30 }) },
    { at: 0.58, e: 'out', p: poseAdd(POSE_GUARD, { pelvisY: -0.28, pelvisX: 0.08, torsoY: 0.26, torsoX: 0.12, torsoZ: 0.04, legR: 1.32, kneeR: -0.20, legRz: -0.16, legL: 0.02, kneeL: -0.16, legLz: 0.10, armL: 0.70, foreL: 1.00, armLz: 0.34, armR: 1.00, foreR: 0.95, armRz: -0.26, headY: -0.10, dy: 0.02 }) },
    { at: 0.78, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: -0.12, pelvisX: 0.02, torsoY: 0.10, torsoX: 0.02, legR: 0.40, kneeR: -1.10, legRz: -0.12, legL: 0.12, kneeL: -0.24, legLz: 0.06, armL: 0.90, foreL: 1.20, armR: 0.95, foreR: 1.25, headY: -0.04, dy: -0.02 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  aim: [     // held two-hand aim (breathing settle)
    { at: 0, e: 'lin', p: POSE_AIM },
    { at: 0.5, e: 'inOut', p: poseAdd(POSE_AIM, { armR: 1.32, foreR: 0.10, headX: 0.045, dy: -0.032 }) },
    { at: 1, e: 'inOut', p: POSE_AIM }
  ],
  shoot: [   // revolver recoil: steady aim → muzzle kick snap → forward dip → settle back to aim
    { at: 0, e: 'lin', p: POSE_AIM },
    { at: 0.10, e: 'inOut', p: poseAdd(POSE_AIM, { foreR: 0.06, armR: 1.31 }) },
    { at: 0.24, e: 'snap', p: poseAdd(POSE_AIM, { armR: 1.52, foreR: 0.45, armRz: -0.32, armRy: -0.10, armL: 1.28, foreL: 0.74, torsoX: 0.06, torsoY: -0.05, pelvisX: 0.02, headX: 0.10, headY: 0.06, headZ: 0.04, legL: 0.12, legR: -0.14, kneeL: -0.12, kneeR: -0.20, dy: -0.02 }) },
    { at: 0.42, e: 'out', p: poseAdd(POSE_AIM, { armR: 1.20, foreR: 0.18, torsoX: -0.02, torsoY: -0.15, headX: 0.0, headY: 0.10, dy: -0.032 }) },
    { at: 0.62, e: 'over', p: poseAdd(POSE_AIM, { armR: 1.34, foreR: 0.10, torsoX: -0.04 }) },
    { at: 1, e: 'inOut', p: POSE_AIM }
  ],
  block: [   // held high guard (breathing settle, k drives a small bob)
    { at: 0, e: 'lin', p: POSE_BLOCK },
    { at: 0.5, e: 'inOut', p: poseAdd(POSE_BLOCK, { torsoX: -0.125, armL: 1.14, armR: 1.08, foreL: 1.55, foreR: 1.61, dy: -0.082 }) },
    { at: 1, e: 'inOut', p: POSE_BLOCK }
  ],
  blockHit: [   // guard absorbs a hit: compressed snap back, rebound, settle into guard
    { at: 0, e: 'lin', p: POSE_BLOCK },
    { at: 0.12, e: 'snap', p: poseAdd(POSE_BLOCK, { torsoX: 0.04, pelvisX: 0.03, torsoZ: -0.06, torsoY: 0.02, headX: 0.18, headY: 0.04, armL: 1.22, armR: 1.18, foreL: 1.66, foreR: 1.72, armLz: 0.12, armRz: -0.12, legL: 0.36, legR: 0.02, kneeL: -0.58, kneeR: -0.48, legLz: 0.12, legRz: -0.10, dy: -0.09 }) },
    { at: 0.36, e: 'out', p: poseAdd(POSE_BLOCK, { torsoX: -0.15, pelvisX: -0.06, headX: 0.06, armL: 1.08, armR: 1.02, foreL: 1.50, foreR: 1.56, legL: 0.30, legR: -0.14, kneeL: -0.48, kneeR: -0.38, dy: -0.082 }) },
    { at: 0.62, e: 'inOut', p: poseAdd(POSE_BLOCK, { torsoX: -0.10, headX: 0.10, dy: -0.074 }) },
    { at: 1, e: 'inOut', p: POSE_BLOCK }
  ],
  roll: [   // dodge roll: dip → full tuck → hold → uncurl (direction applied after evaluation)
    { at: 0, e: 'lin', p: {} },
    { at: 0.30, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: -0.95, torsoY: 0.15, pelvisX: -0.35, headX: -0.45, legL: 1.55, legR: 1.55, kneeL: -2.15, kneeR: -2.15, legLz: 0.12, legRz: -0.12, armL: 1.25, armR: 1.25, foreL: 1.75, foreR: 1.75, armLz: 0.20, armRz: -0.20, armLy: 0.35, armRy: -0.35, handLx: 0.60, handRx: 0.60, dy: -0.42 }) },
    { at: 0.62, e: 'lin', p: poseAdd(POSE_GUARD, { torsoX: -0.90, torsoY: 0.10, pelvisX: -0.32, headX: -0.40, legL: 1.50, legR: 1.50, kneeL: -2.10, kneeR: -2.10, legLz: 0.12, legRz: -0.12, armL: 1.20, armR: 1.20, foreL: 1.70, foreR: 1.70, armLz: 0.20, armRz: -0.20, armLy: 0.35, armRy: -0.35, handLx: 0.60, handRx: 0.60, dy: -0.40 }) },
    { at: 0.82, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: -0.35, pelvisX: -0.12, headX: 0.02, legL: 0.75, legR: 0.45, kneeL: -1.15, kneeR: -0.85, armL: 0.95, armR: 0.95, foreL: 1.35, foreR: 1.40, armLz: 0.22, armRz: -0.22, dy: -0.18 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  fin0: [   // finisher 0 BRUTAL: two-handed overhead hammer smash into downed target
    { at: 0, e: 'lin', p: {} },
    { at: 0.20, e: 'inOut', p: poseAdd(POSE_GUARD, { armR: 2.45, foreR: 0.75, armRz: -0.28, armRy: -0.05, torsoY: 0.38, pelvisY: 0.18, torsoX: 0.16, pelvisX: 0.06, legR: -0.22, kneeR: -0.40, legL: 0.28, kneeL: -0.22, legLz: 0.08, legRz: -0.14, headY: -0.12, headX: 0.08, dy: 0.03, armL: 0.60, foreL: 1.45, armLz: 0.26, handRx: 0.40 }) },
    { at: 0.44, e: 'snap', p: poseAdd(POSE_GUARD, { armR: 0.62, foreR: 0.15, armRz: 0.0, armRy: 0.10, torsoY: -0.52, pelvisY: -0.26, torsoX: -0.62, pelvisX: -0.22, headX: -0.28, headY: 0.16, headZ: 0.05, legL: 0.52, kneeL: -0.85, legR: -0.42, kneeR: -0.70, legLz: 0.16, legRz: -0.20, dy: -0.26, armL: 0.42, foreL: 1.55, armLz: 0.32, handRx: 0.20 }) },
    { at: 0.60, e: 'out', p: poseAdd(POSE_GUARD, { armR: 0.72, foreR: 0.22, torsoY: -0.46, pelvisY: -0.22, torsoX: -0.56, pelvisX: -0.20, headX: -0.24, legL: 0.48, kneeL: -0.78, legR: -0.38, kneeR: -0.64, legLz: 0.14, legRz: -0.18, dy: -0.24, armL: 0.46, foreL: 1.50, armLz: 0.30 }) },
    { at: 0.82, e: 'inOut', p: poseAdd(POSE_GUARD, { armR: 0.95, foreR: 0.85, torsoY: -0.12, pelvisY: -0.05, torsoX: -0.16, pelvisX: -0.05, headX: 0.0, legL: 0.20, kneeL: -0.30, legR: -0.12, kneeR: -0.28, dy: -0.05 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  fin1: [   // finisher 1 HUMILIATING: mock point-down / swagger / laugh
    { at: 0, e: 'lin', p: {} },
    { at: 0.18, e: 'out', p: poseAdd(POSE_GUARD, { torsoY: 0.26, pelvisY: 0.10, torsoX: 0.06, armR: 0.45, foreR: 1.30, armRz: -0.35, armRy: -0.10, armL: 0.15, foreL: 1.90, armLz: 0.55, armLy: 0.10, headX: 0.14, headY: -0.14, headZ: -0.08, legL: 0.10, legR: -0.12, kneeR: -0.30, legRz: -0.14, kneeL: -0.14, dy: 0.0 }) },
    { at: 0.40, e: 'snap', p: poseAdd(POSE_GUARD, { torsoY: -0.30, pelvisY: -0.14, torsoX: -0.22, pelvisX: -0.08, armR: 0.72, foreR: 0.05, armRz: -0.06, armRy: -0.18, handRx: 0.10, armL: 0.20, foreL: 1.95, armLz: 0.60, headX: -0.16, headY: 0.14, headZ: 0.06, legL: 0.26, kneeL: -0.42, legR: -0.10, kneeR: -0.36, legLz: 0.10, legRz: -0.12, dy: -0.10 }) },
    { at: 0.58, e: 'out', p: poseAdd(POSE_GUARD, { torsoY: -0.22, pelvisY: -0.10, torsoX: -0.16, pelvisX: -0.06, headX: -0.12, headY: 0.10, armR: 0.78, foreR: 0.12, armRz: -0.06, armRy: -0.16, armL: 0.18, foreL: 1.90, armLz: 0.58, legL: 0.22, kneeL: -0.36, legR: -0.10, kneeR: -0.32, dy: -0.08 }) },
    { at: 0.72, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoY: 0.08, pelvisY: 0.04, torsoX: 0.08, armR: 0.55, foreR: 0.90, armRz: -0.24, armL: 0.25, foreL: 1.85, armLz: 0.55, headX: 0.12, headY: -0.08, legL: 0.14, legR: -0.10, kneeL: -0.20, kneeR: -0.22, dy: -0.02 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  fin2: [   // finisher 2 THEATRICAL: spin wind-up, sweeping kick / flourish, dramatic hold, recover
    { at: 0, e: 'lin', p: {} },
    { at: 0.22, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: 0.55, torsoY: 0.62, torsoX: 0.06, pelvisX: 0.03, armR: 0.95, foreR: 1.30, armRz: -0.45, armL: 0.85, foreL: 1.25, armLz: 0.45, legL: 0.15, legR: -0.10, kneeR: -0.40, legRz: -0.16, kneeL: -0.20, headY: 0.20, headX: 0.06, dy: 0.01 }) },
    { at: 0.38, e: 'lin', p: poseAdd(POSE_GUARD, { pelvisY: -0.60, pelvisX: 0.08, torsoY: -0.75, torsoX: -0.08, armR: 0.90, foreR: 0.90, armRz: -0.80, armRy: -0.10, armL: 0.90, foreL: 1.20, armLz: 0.80, armLy: 0.10, legL: 0.25, kneeL: -0.25, legR: 0.30, kneeR: -0.60, legRz: -0.12, dy: 0.02, headY: -0.10, headX: 0.04 }) },
    { at: 0.54, e: 'snap', p: poseAdd(POSE_GUARD, { pelvisY: -0.85, pelvisX: 0.14, torsoY: -0.60, torsoX: 0.10, torsoZ: 0.08, legR: 1.62, kneeR: -0.02, legRz: -0.30, legL: 0.0, kneeL: -0.08, legLz: 0.14, armL: 0.35, foreL: 0.60, armLz: 0.80, armR: 1.10, foreR: 0.40, armRz: -0.70, armRy: -0.12, headY: 0.10, headX: 0.04, dy: 0.06 }) },
    { at: 0.70, e: 'out', p: poseAdd(POSE_GUARD, { pelvisY: -0.70, pelvisX: 0.10, torsoY: -0.50, torsoX: 0.06, torsoZ: 0.06, legR: 1.50, kneeR: -0.10, legRz: -0.26, legL: 0.05, kneeL: -0.12, legLz: 0.12, armL: 0.40, foreL: 0.70, armLz: 0.90, armR: 1.05, foreR: 0.45, armRz: -0.75, headY: 0.06, headX: 0.02, dy: 0.045 }) },
    { at: 0.86, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: -0.20, pelvisX: 0.02, torsoY: -0.15, torsoX: -0.04, legR: 0.35, kneeR: -0.60, legRz: -0.12, legL: 0.10, kneeL: -0.18, armR: 0.95, foreR: 1.10, armRz: -0.25, armL: 0.90, foreL: 1.20, armLz: 0.30, dy: -0.02 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  /* ---- finisher cutscene clips (full-timeline key sets; k = cutscene time / duration) ----
     finA* = attacker choreography, finV* = victim reaction. Right-arm values are authored for the
     flipped weapon grip (WPN_GRIP): overhead wind-ups hold the tip back/up, strikes drive it down/forward. */
  finA0: [   // 0 BRUTAL 5.0 s: step in -> hammer smash #1 -> hammer smash #2 -> punt kick -> victory pose
    { at: 0, e: 'lin', p: {} },
    { at: 0.06, e: 'out', p: poseAdd(POSE_GUARD, { legL: 0.48, legR: -0.34, kneeL: -0.58, kneeR: -0.78, torsoX: -0.26, torsoY: 0.08, pelvisY: 0.05, armR: 0.70, foreR: 1.24, armRz: -0.20, armRy: -0.24, handRx: 0.10, armL: 0.86, foreL: 1.34, armLz: 0.30, armLy: 0.16, handLx: 0.20, headX: 0.04, headY: -0.04, dy: -0.07 }) },
    { at: 0.124, e: 'out', p: poseAdd(POSE_GUARD, { legL: 0.30, legR: -0.18, kneeL: -0.44, kneeR: -0.40, legLz: 0.12, legRz: -0.14, torsoX: -0.12, torsoY: 0.16, pelvisY: 0.10, pelvisX: -0.03, headX: 0.02, headY: -0.08, armR: 0.62, foreR: 1.30, armRz: -0.20, armRy: -0.28, handRx: 0.10, armL: 0.80, foreL: 1.42, armLz: 0.30, armLy: 0.24, handLx: 0.18, dy: -0.06 }) },
    { at: 0.19, e: 'inOut', p: poseAdd(POSE_GUARD, { legL: 0.26, legR: -0.22, kneeL: -0.24, kneeR: -0.42, legLz: 0.10, legRz: -0.15, torsoX: 0.07, torsoY: 0.30, pelvisY: 0.14, torsoZ: 0.03, pelvisX: 0.02, headX: 0.06, headY: -0.12, armR: 1.85, foreR: 1.28, armRz: -0.24, armRy: 0.06, handRx: 0.28, armL: 0.78, foreL: 1.40, armLz: 0.30, armLy: 0.18, dy: 0.02 }) },
    { at: 0.252, e: 'inOut', p: poseAdd(POSE_GUARD, { legL: 0.28, legR: -0.26, kneeL: -0.22, kneeR: -0.46, legLz: 0.10, legRz: -0.16, torsoX: 0.18, torsoY: 0.42, pelvisY: 0.20, torsoZ: 0.04, pelvisX: 0.05, headX: 0.10, headY: -0.14, armR: 2.42, foreR: 1.06, armRz: -0.22, armRy: 0.10, handRx: 0.24, armL: 0.72, foreL: 1.46, armLz: 0.30, armLy: 0.14, dy: 0.035 }) },
    { at: 0.26, e: 'snap', p: poseAdd(POSE_GUARD, { legL: 0.50, legR: -0.40, kneeL: -0.84, kneeR: -0.66, legLz: 0.14, legRz: -0.18, torsoX: -0.58, torsoY: -0.48, torsoZ: -0.06, pelvisY: -0.26, pelvisX: -0.20, headX: -0.24, headY: 0.14, armR: 0.86, foreR: 0.22, armRz: 0.04, armRy: 0.10, handRx: 0.10, armL: 0.45, foreL: 1.52, armLz: 0.34, armLy: 0.10, handLx: 0.20, dy: -0.24 }) },
    { at: 0.30, e: 'out', p: poseAdd(POSE_GUARD, { legL: 0.46, legR: -0.36, kneeL: -0.76, kneeR: -0.62, legLz: 0.13, legRz: -0.17, torsoX: -0.52, torsoY: -0.42, torsoZ: -0.05, pelvisY: -0.22, pelvisX: -0.18, headX: -0.20, headY: 0.12, armR: 0.80, foreR: 0.30, armRz: 0.04, armRy: 0.08, handRx: 0.10, armL: 0.50, foreL: 1.48, armLz: 0.32, armLy: 0.10, dy: -0.22 }) },
    { at: 0.356, e: 'inOut', p: poseAdd(POSE_GUARD, { legL: 0.24, legR: -0.20, kneeL: -0.26, kneeR: -0.38, legLz: 0.10, legRz: -0.14, torsoX: 0.05, torsoY: 0.28, torsoZ: 0.02, pelvisY: 0.14, pelvisX: 0.02, headX: 0.04, headY: -0.10, armR: 1.70, foreR: 1.22, armRz: -0.22, armRy: 0.06, handRx: 0.26, armL: 0.72, foreL: 1.42, armLz: 0.28, armLy: 0.16, dy: 0.0 }) },
    { at: 0.42, e: 'inOut', p: poseAdd(POSE_GUARD, { legL: 0.30, legR: -0.28, kneeL: -0.21, kneeR: -0.48, legLz: 0.10, legRz: -0.16, torsoX: 0.20, torsoY: 0.46, pelvisY: 0.22, torsoZ: 0.05, pelvisX: 0.05, headX: 0.12, headY: -0.14, armR: 2.46, foreR: 1.04, armRz: -0.22, armRy: 0.10, handRx: 0.26, armL: 0.70, foreL: 1.48, armLz: 0.30, armLy: 0.14, dy: 0.04 }) },
    { at: 0.432, e: 'snap', p: poseAdd(POSE_GUARD, { legL: 0.54, legR: -0.44, kneeL: -0.90, kneeR: -0.70, legLz: 0.16, legRz: -0.20, torsoX: -0.64, torsoY: -0.52, torsoZ: -0.07, pelvisY: -0.28, pelvisX: -0.22, headX: -0.26, headY: 0.16, armR: 0.82, foreR: 0.18, armRz: 0.06, armRy: 0.10, handRx: 0.10, armL: 0.42, foreL: 1.55, armLz: 0.36, armLy: 0.10, handLx: 0.20, dy: -0.28 }) },
    { at: 0.472, e: 'out', p: poseAdd(POSE_GUARD, { legL: 0.48, legR: -0.38, kneeL: -0.78, kneeR: -0.62, legLz: 0.14, legRz: -0.17, torsoX: -0.56, torsoY: -0.44, torsoZ: -0.05, pelvisY: -0.22, pelvisX: -0.18, headX: -0.20, headY: 0.12, armR: 0.80, foreR: 0.28, armRz: 0.04, armRy: 0.08, handRx: 0.10, armL: 0.46, foreL: 1.50, armLz: 0.32, armLy: 0.10, dy: -0.24 }) },
    { at: 0.532, e: 'inOut', p: poseAdd(POSE_GUARD, { legL: 0.22, legR: -0.12, kneeL: -0.32, kneeR: -0.26, legLz: 0.08, legRz: -0.10, torsoX: -0.04, torsoY: 0.06, pelvisY: 0.02, pelvisX: 0.0, headX: 0.0, headY: -0.04, armR: 1.20, foreR: 1.05, armRz: -0.18, armRy: -0.08, handRx: 0.16, armL: 0.70, foreL: 1.38, armLz: 0.24, armLy: 0.10, dy: -0.02 }) },
    { at: 0.592, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: -0.22, pelvisX: 0.06, torsoY: 0.24, torsoX: 0.10, torsoZ: 0.03, headY: -0.14, headX: 0.02, legR: 0.60, kneeR: -1.34, legRz: -0.12, legL: 0.04, kneeL: -0.18, legLz: 0.05, armL: 1.00, foreL: 1.40, armLz: 0.22, armLy: 0.10, armR: 0.64, foreR: 1.28, armRz: -0.20, armRy: -0.26, handRx: 0.10, dy: 0.01 }) },
    { at: 0.612, e: 'snap', p: poseAdd(POSE_GUARD, { pelvisY: -0.34, pelvisX: 0.12, torsoY: 0.36, torsoX: 0.18, torsoZ: 0.06, headY: -0.18, headX: 0.0, legR: 1.42, kneeR: -0.10, legRz: -0.20, legL: 0.0, kneeL: -0.10, legLz: 0.12, armL: 0.48, foreL: 0.95, armLz: 0.40, armLy: 0.06, handLx: 0.30, armR: 0.72, foreR: 1.12, armRz: -0.24, armRy: -0.26, handRx: 0.10, dy: 0.04 }) },
    { at: 0.66, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: -0.14, pelvisX: 0.03, torsoY: 0.12, torsoX: 0.02, torsoZ: 0.02, headY: -0.04, headX: 0.0, legR: 0.42, kneeR: -1.12, legRz: -0.12, legL: 0.12, kneeL: -0.24, legLz: 0.06, armL: 0.86, foreL: 1.24, armLz: 0.26, armLy: 0.14, armR: 0.64, foreR: 1.28, armRz: -0.20, armRy: -0.26, handRx: 0.10, dy: -0.02 }) },
    { at: 0.74, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: 0.06, torsoY: 0.10, pelvisY: 0.05, pelvisX: 0.02, headX: 0.06, headY: -0.04, legL: 0.20, legR: -0.12, kneeL: -0.30, kneeR: -0.26, legLz: 0.10, legRz: -0.12, armR: 1.55, foreR: 0.85, armRz: -0.55, armRy: -0.06, handRx: 0.10, armL: 0.35, foreL: 0.95, armLz: 0.30, armLy: 0.10, handLx: 0.20, dy: -0.01 }) },
    { at: 0.84, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: 0.02, torsoY: 0.16, pelvisY: 0.08, pelvisX: 0.02, headX: 0.10, headY: -0.02, legL: 0.16, legR: -0.10, kneeL: -0.24, kneeR: -0.22, legLz: 0.10, legRz: -0.12, armR: 1.65, foreR: 0.78, armRz: -0.58, armRy: -0.04, handRx: 0.10, armL: 0.30, foreL: 1.95, armLz: 0.45, armLy: 0.20, handLx: 0.16, dy: -0.01 }) },
    { at: 1, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: 0.05, torsoY: 0.16, pelvisY: 0.08, pelvisX: 0.02, headX: 0.12, headY: -0.02, legL: 0.16, legR: -0.10, kneeL: -0.24, kneeR: -0.22, legLz: 0.10, legRz: -0.12, armR: 1.63, foreR: 0.80, armRz: -0.58, armRy: -0.04, handRx: 0.10, armL: 0.30, foreL: 1.95, armLz: 0.45, armLy: 0.20, handLx: 0.16, dy: -0.015 }) }
  ],
  finA1: [   // 1 HUMILIATING 4.8 s: swagger in -> mock point -> light slash -> bend/grab -> raise -> club down -> gloat hands-on-hip
    { at: 0, e: 'lin', p: {} },
    { at: 0.0625, e: 'out', p: poseAdd(POSE_GUARD, { legL: 0.42, legR: -0.28, kneeL: -0.52, kneeR: -0.66, torsoX: -0.16, torsoY: 0.10, pelvisY: 0.06, armR: 0.66, foreR: 1.26, armRz: -0.20, armRy: -0.26, handRx: 0.10, armL: 0.82, foreL: 1.36, armLz: 0.30, armLy: 0.18, handLx: 0.20, headX: 0.04, headY: -0.06, dy: -0.05 }) },
    { at: 0.1083, e: 'out', p: poseAdd(POSE_GUARD, { legL: 0.26, legR: -0.14, kneeL: -0.40, kneeR: -0.34, legLz: 0.10, legRz: -0.12, torsoX: -0.10, torsoY: 0.14, pelvisY: 0.08, pelvisX: -0.02, torsoZ: 0.02, headX: 0.03, headY: -0.06, armR: 0.62, foreR: 1.30, armRz: -0.20, armRy: -0.28, handRx: 0.10, armL: 0.78, foreL: 1.42, armLz: 0.30, armLy: 0.22, dy: -0.04 }) },
    { at: 0.1708, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: -0.26, torsoY: 0.10, torsoZ: 0.04, pelvisX: -0.08, pelvisY: 0.06, headX: 0.14, headY: -0.10, headZ: -0.04, legL: 0.30, legR: -0.16, kneeL: -0.44, kneeR: -0.40, legLz: 0.10, legRz: -0.14, armR: 0.72, foreR: 0.55, armRz: -0.12, armRy: -0.10, handRx: 0.06, armL: 0.30, foreL: 1.60, armLz: 0.42, armLy: 0.16, handLx: 0.16, dy: -0.09 }) },
    { at: 0.2292, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: -0.34, torsoY: 0.14, torsoZ: 0.05, pelvisX: -0.10, pelvisY: 0.08, headX: 0.20, headY: -0.10, headZ: -0.05, legL: 0.34, legR: -0.18, kneeL: -0.50, kneeR: -0.46, legLz: 0.11, legRz: -0.15, armR: 0.75, foreR: 0.18, armRz: -0.06, armRy: -0.10, handRx: 0.05, armL: 0.25, foreL: 1.75, armLz: 0.46, armLy: 0.18, handLx: 0.16, dy: -0.12 }) },
    { at: 0.2792, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: 0.04, torsoY: 0.26, torsoZ: 0.03, pelvisX: 0.02, pelvisY: 0.12, headX: 0.08, headY: -0.12, legL: 0.24, legR: -0.16, kneeL: -0.30, kneeR: -0.36, legLz: 0.10, legRz: -0.14, armR: 2.02, foreR: 1.24, armRz: -0.22, armRy: 0.10, handRx: 0.28, armL: 0.66, foreL: 1.44, armLz: 0.30, armLy: 0.16, dy: 0.01 }) },
    { at: 0.2875, e: 'snap', p: poseAdd(POSE_GUARD, { torsoX: -0.22, torsoY: -0.26, torsoZ: -0.04, pelvisX: -0.06, pelvisY: -0.14, headX: -0.04, headY: 0.12, legL: 0.38, legR: -0.28, kneeL: -0.56, kneeR: -0.48, legLz: 0.12, legRz: -0.16, armR: 1.30, foreR: 0.30, armRz: 0.02, armRy: 0.06, handRx: 0.10, armL: 0.55, foreL: 1.30, armLz: 0.30, armLy: 0.12, handLx: 0.20, dy: -0.07 }) },
    { at: 0.3333, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: -0.26, torsoY: -0.30, torsoZ: -0.05, pelvisX: -0.08, pelvisY: -0.16, headX: -0.06, headY: 0.10, legL: 0.36, legR: -0.26, kneeL: -0.54, kneeR: -0.46, legLz: 0.12, legRz: -0.16, armR: 1.08, foreR: 0.42, armRz: 0.10, armRy: 0.10, handRx: 0.10, armL: 0.58, foreL: 1.26, armLz: 0.28, armLy: 0.12, dy: -0.08 }) },
    { at: 0.3875, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: -0.58, torsoY: 0.16, torsoZ: 0.06, pelvisX: -0.16, pelvisY: 0.08, headX: 0.18, headY: 0.06, legL: 0.66, legR: 0.34, kneeL: -1.04, kneeR: -1.10, legLz: 0.14, legRz: -0.16, armR: 0.90, foreR: 0.56, armRz: -0.16, armRy: -0.04, handRx: 0.30, armL: 0.95, foreL: 0.80, armLz: 0.26, armLy: 0.16, handLx: 0.30, dy: -0.22 }) },
    { at: 0.4458, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: -0.50, torsoY: 0.14, torsoZ: 0.05, pelvisX: -0.12, pelvisY: 0.06, headX: 0.14, headY: 0.04, legL: 0.56, legR: 0.26, kneeL: -0.86, kneeR: -0.92, legLz: 0.14, legRz: -0.16, armR: 0.98, foreR: 0.72, armRz: -0.18, armRy: -0.04, handRx: 0.30, armL: 0.86, foreL: 0.92, armLz: 0.26, armLy: 0.14, handLx: 0.28, dy: -0.16 }) },
    { at: 0.5167, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: -0.18, torsoY: 0.20, torsoZ: 0.03, pelvisX: -0.04, pelvisY: 0.10, headX: 0.04, headY: -0.06, legL: 0.34, legR: -0.06, kneeL: -0.48, kneeR: -0.44, legLz: 0.12, legRz: -0.12, armR: 1.40, foreR: 0.85, armRz: -0.20, armRy: 0.0, handRx: 0.24, armL: 0.75, foreL: 1.05, armLz: 0.30, armLy: 0.14, dy: -0.06 }) },
    { at: 0.5667, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: 0.14, torsoY: 0.36, torsoZ: 0.05, pelvisX: 0.04, pelvisY: 0.16, headX: 0.08, headY: -0.10, legL: 0.26, legR: -0.20, kneeL: -0.30, kneeR: -0.40, legLz: 0.10, legRz: -0.14, armR: 2.38, foreR: 1.18, armRz: -0.22, armRy: 0.10, handRx: 0.40, armL: 0.62, foreL: 1.46, armLz: 0.30, armLy: 0.14, dy: 0.02 }) },
    { at: 0.5792, e: 'snap', p: poseAdd(POSE_GUARD, { torsoX: -0.50, torsoY: -0.44, torsoZ: -0.06, pelvisX: -0.18, pelvisY: -0.24, headX: -0.22, headY: 0.14, legL: 0.46, legR: -0.36, kneeL: -0.76, kneeR: -0.62, legLz: 0.14, legRz: -0.18, armR: 0.85, foreR: 0.20, armRz: 0.05, armRy: 0.10, handRx: 0.10, armL: 0.44, foreL: 1.50, armLz: 0.34, armLy: 0.10, handLx: 0.20, dy: -0.22 }) },
    { at: 0.6167, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: -0.48, torsoY: -0.40, torsoZ: -0.05, pelvisX: -0.16, pelvisY: -0.20, headX: -0.18, headY: 0.10, legL: 0.42, legR: -0.32, kneeL: -0.70, kneeR: -0.58, legLz: 0.13, legRz: -0.17, armR: 0.85, foreR: 0.24, armRz: 0.05, armRy: 0.10, handRx: 0.10, armL: 0.46, foreL: 1.48, armLz: 0.32, armLy: 0.10, dy: -0.20 }) },
    { at: 0.6875, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: -0.12, torsoY: -0.08, pelvisX: -0.04, pelvisY: 0.0, headX: -0.02, headY: 0.04, legL: 0.24, legR: -0.14, kneeL: -0.36, kneeR: -0.30, legLz: 0.08, legRz: -0.10, armR: 1.05, foreR: 0.75, armRz: -0.24, armRy: -0.10, handRx: 0.14, armL: 0.58, foreL: 1.28, armLz: 0.24, armLy: 0.12, dy: -0.04 }) },
    { at: 0.7625, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: 0.02, torsoY: 0.14, torsoZ: 0.04, pelvisX: 0.02, pelvisY: 0.06, headX: 0.06, headY: -0.12, headZ: -0.06, legL: 0.18, legR: -0.10, kneeL: -0.26, kneeR: -0.22, legLz: 0.10, legRz: -0.12, armR: 0.45, foreR: 1.85, armRz: -0.42, armRy: -0.20, handRx: 0.20, armL: 0.30, foreL: 1.90, armLz: 0.45, armLy: 0.20, handLx: 0.15, dy: -0.015 }) },
    { at: 0.8542, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: 0.02, torsoY: 0.20, torsoZ: 0.04, pelvisX: 0.02, pelvisY: 0.07, headX: 0.06, headY: 0.06, headZ: 0.08, legL: 0.18, legR: -0.10, kneeL: -0.26, kneeR: -0.22, legLz: 0.10, legRz: -0.12, armR: 0.48, foreR: 1.82, armRz: -0.42, armRy: -0.20, handRx: 0.20, armL: 0.30, foreL: 1.90, armLz: 0.45, armLy: 0.20, handLx: 0.15, dy: -0.01 }) },
    { at: 1, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: 0.02, torsoY: 0.14, torsoZ: 0.04, pelvisX: 0.02, pelvisY: 0.06, headX: 0.06, headY: -0.08, headZ: -0.04, legL: 0.18, legR: -0.10, kneeL: -0.26, kneeR: -0.22, legLz: 0.10, legRz: -0.12, armR: 0.45, foreR: 1.85, armRz: -0.42, armRy: -0.20, handRx: 0.20, armL: 0.30, foreL: 1.90, armLz: 0.45, armLy: 0.20, handLx: 0.15, dy: -0.015 }) }
  ],
  finA2: [   // 2 THEATRICAL 5.4 s: pivot spin -> sweeping spin kick -> gather & raise high -> grand slam -> flourish -> stage bow -> hero pose
    { at: 0, e: 'lin', p: {} },
    { at: 0.0481, e: 'out', p: poseAdd(POSE_GUARD, { legL: 0.46, legR: -0.30, kneeL: -0.56, kneeR: -0.70, torsoX: -0.22, torsoY: 0.10, pelvisY: 0.06, armR: 0.68, foreR: 1.24, armRz: -0.20, armRy: -0.26, handRx: 0.10, armL: 0.84, foreL: 1.34, armLz: 0.30, armLy: 0.18, handLx: 0.20, headX: 0.04, headY: -0.06, dy: -0.06 }) },
    { at: 0.0852, e: 'out', p: poseAdd(POSE_GUARD, { legL: 0.24, legR: -0.18, kneeL: -0.36, kneeR: -0.32, legLz: 0.14, legRz: -0.14, torsoX: -0.08, torsoY: 0.10, pelvisX: -0.02, pelvisY: 0.06, headX: 0.02, headY: -0.04, armR: 0.64, foreR: 1.28, armRz: -0.24, armRy: -0.26, handRx: 0.10, armL: 0.74, foreL: 1.40, armLz: 0.34, armLy: 0.22, dy: -0.05 }) },
    { at: 0.1481, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: 0.42, torsoY: 0.50, torsoX: 0.04, torsoZ: 0.05, pelvisX: 0.03, headY: 0.22, headX: 0.06, legL: 0.16, legR: -0.12, kneeL: -0.22, kneeR: -0.44, legLz: 0.12, legRz: -0.18, armR: 1.15, foreR: 1.20, armRz: -0.42, armRy: -0.06, handRx: 0.20, armL: 0.90, foreL: 1.28, armLz: 0.48, armLy: 0.12, handLx: 0.20, dy: 0.01 }) },
    { at: 0.2074, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: 0.56, torsoY: 0.64, torsoX: 0.06, torsoZ: 0.06, pelvisX: 0.04, headY: 0.24, headX: 0.06, legL: 0.18, legR: -0.10, kneeL: -0.24, kneeR: -0.42, legLz: 0.12, legRz: -0.18, armR: 1.05, foreR: 1.24, armRz: -0.48, armRy: -0.06, handRx: 0.20, armL: 0.88, foreL: 1.26, armLz: 0.50, armLy: 0.12, handLx: 0.20, dy: 0.02 }) },
    { at: 0.237, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: -0.10, torsoY: 0.20, torsoX: 0.06, torsoZ: 0.03, pelvisX: 0.05, headY: 0.04, headX: 0.04, legL: 0.20, legR: 0.16, kneeL: -0.30, kneeR: -0.62, legLz: 0.12, legRz: -0.14, armR: 1.00, foreR: 0.90, armRz: -0.55, armRy: -0.06, handRx: 0.14, armL: 0.72, foreL: 0.90, armLz: 0.62, armLy: 0.10, handLx: 0.20, dy: 0.03 }) },
    { at: 0.2667, e: 'snap', p: poseAdd(POSE_GUARD, { pelvisY: -0.85, pelvisX: 0.14, torsoY: -0.62, torsoX: 0.12, torsoZ: 0.08, headY: 0.12, headX: 0.04, legR: 1.58, kneeR: -0.04, legRz: -0.30, legL: 0.0, kneeL: -0.08, legLz: 0.14, armL: 0.36, foreL: 0.62, armLz: 0.82, armLy: 0.10, handLx: 0.30, armR: 1.05, foreR: 0.50, armRz: -0.68, armRy: -0.10, handRx: 0.10, dy: 0.06 }) },
    { at: 0.3148, e: 'out', p: poseAdd(POSE_GUARD, { pelvisY: -0.72, pelvisX: 0.11, torsoY: -0.52, torsoX: 0.08, torsoZ: 0.07, headY: 0.08, headX: 0.03, legR: 1.50, kneeR: -0.10, legRz: -0.26, legL: 0.05, kneeL: -0.12, legLz: 0.12, armL: 0.42, foreL: 0.72, armLz: 0.90, armLy: 0.10, handLx: 0.30, armR: 1.02, foreR: 0.52, armRz: -0.70, armRy: -0.10, handRx: 0.10, dy: 0.045 }) },
    { at: 0.3667, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: -0.22, pelvisX: 0.03, torsoY: -0.16, torsoX: -0.02, torsoZ: 0.03, headY: 0.04, headX: 0.02, legR: 0.36, kneeR: -0.62, legRz: -0.12, legL: 0.12, kneeL: -0.18, legLz: 0.08, armL: 0.72, foreL: 1.20, armLz: 0.40, armLy: 0.14, handLx: 0.20, armR: 0.90, foreR: 1.10, armRz: -0.30, armRy: -0.16, handRx: 0.14, dy: -0.01 }) },
    { at: 0.4222, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: -0.05, torsoY: 0.04, torsoX: 0.08, headY: -0.02, headX: 0.06, legL: 0.20, legR: -0.12, kneeL: -0.28, kneeR: -0.24, legLz: 0.10, legRz: -0.10, armL: 1.15, foreL: 1.10, armLz: 0.42, armLy: 0.20, handLx: 0.24, armR: 1.90, foreR: 1.12, armRz: -0.22, armRy: 0.06, handRx: 0.22, dy: 0.03 }) },
    { at: 0.4667, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: 0.02, pelvisX: 0.02, torsoY: 0.10, torsoX: 0.12, torsoZ: 0.02, headY: -0.02, headX: 0.10, legL: 0.14, legR: -0.10, kneeL: -0.16, kneeR: -0.14, legLz: 0.10, legRz: -0.10, armL: 1.25, foreL: 0.95, armLz: 0.45, armLy: 0.22, handLx: 0.26, armR: 2.50, foreR: 1.00, armRz: -0.20, armRy: 0.08, handRx: 0.20, dy: 0.06 }) },
    { at: 0.5037, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: 0.04, torsoY: 0.14, torsoX: 0.16, torsoZ: 0.03, headY: -0.02, headX: 0.12, legL: 0.12, legR: -0.08, kneeL: -0.06, kneeR: -0.05, legLz: 0.10, legRz: -0.10, armL: 1.28, foreL: 0.98, armLz: 0.46, armLy: 0.22, handLx: 0.26, armR: 2.52, foreR: 1.04, armRz: -0.20, armRy: 0.10, handRx: 0.26, dy: 0.09 }) },
    { at: 0.5333, e: 'snap', p: poseAdd(POSE_GUARD, { pelvisY: -0.10, pelvisX: 0.10, torsoY: -0.40, torsoX: -0.52, torsoZ: -0.02, headY: 0.10, headX: -0.18, legL: 0.48, legR: -0.36, kneeL: -0.82, kneeR: -0.66, legLz: 0.14, legRz: -0.18, armL: 0.50, foreL: 1.40, armLz: 0.40, armLy: 0.10, handLx: 0.24, armR: 0.86, foreR: 0.22, armRz: 0.05, armRy: 0.10, handRx: 0.10, dy: -0.16 }) },
    { at: 0.5741, e: 'out', p: poseAdd(POSE_GUARD, { pelvisY: -0.12, pelvisX: 0.11, torsoY: -0.44, torsoX: -0.62, torsoZ: -0.03, headY: 0.12, headX: -0.24, legL: 0.54, legR: -0.42, kneeL: -0.92, kneeR: -0.74, legLz: 0.16, legRz: -0.20, armL: 0.42, foreL: 1.54, armLz: 0.38, armLy: 0.10, handLx: 0.22, armR: 0.82, foreR: 0.26, armRz: 0.06, armRy: 0.10, handRx: 0.10, dy: -0.24 }) },
    { at: 0.663, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: 0.0, pelvisX: 0.02, torsoY: -0.12, torsoX: -0.08, headY: 0.04, headX: -0.04, legL: 0.26, legR: -0.14, kneeL: -0.36, kneeR: -0.30, legLz: 0.10, legRz: -0.12, armL: 0.56, foreL: 1.25, armLz: 0.34, armLy: 0.12, handLx: 0.20, armR: 1.25, foreR: 1.02, armRz: -0.26, armRy: -0.10, handRx: 0.14, dy: -0.04 }) },
    { at: 0.7407, e: 'out', p: poseAdd(POSE_GUARD, { pelvisY: 0.06, torsoY: 0.22, torsoX: 0.02, torsoZ: 0.03, headY: -0.10, headX: 0.02, legL: 0.18, legR: -0.12, kneeL: -0.26, kneeR: -0.22, legLz: 0.10, legRz: -0.12, armL: 0.40, foreL: 1.10, armLz: 0.40, armLy: 0.14, handLx: 0.20, armR: 1.62, foreR: 0.80, armRz: -0.62, armRy: -0.04, handRx: 0.10, dy: -0.01 }) },
    { at: 0.8148, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: 0.04, torsoY: 0.08, torsoX: -0.46, torsoZ: 0.02, headY: -0.02, headX: 0.14, legL: 0.16, legR: -0.10, kneeL: -0.24, kneeR: -0.20, legLz: 0.10, legRz: -0.10, armL: 0.52, foreL: 0.90, armLz: 0.52, armLy: 0.12, handLx: 0.20, armR: 2.30, foreR: 1.20, armRz: -0.30, armRy: 0.06, handRx: 0.25, dy: -0.05 }) },
    { at: 0.8926, e: 'out', p: poseAdd(POSE_GUARD, { pelvisY: 0.06, pelvisX: 0.02, torsoY: 0.16, torsoX: 0.04, torsoZ: 0.02, headY: -0.06, headX: 0.06, legL: 0.18, legR: -0.10, kneeL: -0.24, kneeR: -0.22, legLz: 0.10, legRz: -0.10, armL: 0.35, foreL: 1.90, armLz: 0.45, armLy: 0.20, handLx: 0.16, armR: 1.58, foreR: 0.82, armRz: -0.60, armRy: -0.04, handRx: 0.10, dy: -0.01 }) },
    { at: 1, e: 'inOut', p: poseAdd(POSE_GUARD, { pelvisY: 0.06, pelvisX: 0.02, torsoY: 0.20, torsoX: 0.04, torsoZ: 0.02, headY: -0.04, headX: 0.02, legL: 0.18, legR: -0.10, kneeL: -0.24, kneeR: -0.22, legLz: 0.10, legRz: -0.10, armL: 0.35, foreL: 1.90, armLz: 0.45, armLy: 0.20, handLx: 0.16, armR: 1.60, foreR: 0.80, armRz: -0.60, armRy: -0.04, handRx: 0.10, dy: -0.01 }) }
  ],
  finV0: [   // victim 0 BRUTAL 5.0 s: sprawled, jolts up on each of the two smashes, flails on the punt, then lies still
    { at: 0, e: 'lin', p: VD({}) },
    { at: 0.06, e: 'lin', p: VD({}) },
    { at: 0.252, e: 'lin', p: VD({}) },
    { at: 0.264, e: 'snap', p: VD({ torsoX: 0.30, torsoZ: 0.12, torsoY: 0.10, headX: 0.34, headY: 0.18, headZ: 0.08, legL: 0.62, legR: 0.55, kneeL: -0.95, kneeR: -0.85, legLz: 0.30, legRz: -0.28, armL: 1.00, foreL: 0.45, armLz: 0.65, armLy: 0.12, armR: 1.05, foreR: 0.50, armRz: -0.65, armRy: -0.12, handLx: 0.10, handRx: 0.10 }) },
    { at: 0.304, e: 'out', p: VD({ torsoX: -0.04, torsoZ: 0.04, torsoY: 0.08, headX: -0.06, headY: 0.20, legL: 0.30, legR: 0.16, kneeL: -0.60, kneeR: -0.50, armL: 0.55, foreL: 0.48, armLz: 0.78, armR: 0.55, foreR: 0.58, armRz: -0.78 }) },
    { at: 0.348, e: 'inOut', p: VD({}) },
    { at: 0.424, e: 'lin', p: VD({}) },
    { at: 0.436, e: 'snap', p: VD({ torsoX: 0.38, torsoZ: -0.10, torsoY: 0.08, headX: 0.42, headY: 0.20, headZ: 0.16, legL: 0.75, legR: 0.68, kneeL: -1.10, kneeR: -1.05, legLz: 0.34, legRz: -0.32, armL: 1.15, foreL: 0.50, armLz: 0.80, armLy: 0.14, armR: 1.10, foreR: 0.55, armRz: -0.80, armRy: -0.14, handLx: 0.12, handRx: 0.12 }) },
    { at: 0.488, e: 'out', p: VD({ torsoX: 0.00, torsoZ: -0.02, headX: -0.08, headY: 0.24, legL: 0.34, legR: 0.10, kneeL: -0.56, kneeR: -0.42, armL: 0.60, foreL: 0.50, armLz: 0.78, armR: 0.58, foreR: 0.60, armRz: -0.80 }) },
    { at: 0.536, e: 'inOut', p: VD({}) },
    { at: 0.608, e: 'lin', p: VD({}) },
    { at: 0.62, e: 'snap', p: VD({ torsoX: 0.42, torsoZ: 0.20, torsoY: 0.10, headX: 0.36, headY: 0.18, headZ: 0.25, legL: 0.85, legR: 0.75, kneeL: -1.25, kneeR: -0.95, legLz: 0.40, legRz: -0.36, armL: 1.20, foreL: 0.40, armLz: 0.90, armLy: 0.14, armR: 1.30, foreR: 0.45, armRz: -0.90, armRy: -0.12, handLx: 0.10, handRx: 0.10 }) },
    { at: 0.672, e: 'out', p: VD({ torsoX: 0.06, torsoZ: 0.06, headX: 0.10, headY: 0.22, legL: 0.35, legR: 0.25, kneeL: -0.60, kneeR: -0.40, armL: 0.50, foreL: 0.55, armLz: 0.80, armR: 0.40, foreR: 0.62, armRz: -0.80 }) },
    { at: 0.74, e: 'inOut', p: VD({}) },
    { at: 1, e: 'inOut', p: VD({}) }
  ],
  finV1: [   // victim 1 HUMILIATING 4.8 s: sprawled -> shoved -> dragged up to kneeling -> clubbed flat -> sprawled
    { at: 0, e: 'lin', p: VD({}) },
    { at: 0.2792, e: 'lin', p: VD({}) },
    { at: 0.2875, e: 'snap', p: VD({ torsoX: 0.24, torsoZ: 0.12, torsoY: 0.08, headX: 0.30, headY: 0.28, headZ: 0.08, legL: 0.52, legR: 0.34, kneeL: -0.82, kneeR: -0.62, legLz: 0.30, legRz: -0.26, armL: 0.80, foreL: 0.50, armLz: 0.70, armLy: 0.10, armR: 0.72, foreR: 0.58, armRz: -0.74, armRy: -0.10, handLx: 0.12, handRx: 0.12 }) },
    { at: 0.3375, e: 'out', p: VD({ torsoX: -0.04, headX: -0.06, headY: 0.26, legL: 0.30, legR: 0.0, kneeL: -0.52, kneeR: -0.38, armL: 0.50, foreL: 0.52, armLz: 0.78, armR: 0.42, foreR: 0.62, armRz: -0.80 }) },
    { at: 0.3875, e: 'inOut', p: VD({ torsoY: 0.08 }) },
    { at: 0.4458, e: 'inOut', p: VD({ torsoX: 0.34, torsoY: 0.08, torsoZ: 0.10, pelvisX: 0.04, pelvisY: 0.03, headX: 0.20, headY: 0.10, headZ: 0.12, legL: 1.05, legR: 0.85, kneeL: -1.75, kneeR: -1.55, legLz: 0.30, legRz: -0.24, armL: 0.45, foreL: 0.60, armLz: 0.42, armLy: 0.10, armR: 0.90, foreR: 0.70, armRz: -0.40, armRy: -0.08, handLx: 0.30, handRx: 0.30, dy: -0.22 }) },
    { at: 0.5167, e: 'inOut', p: VD({ torsoX: 0.42, torsoY: 0.06, torsoZ: 0.12, pelvisX: 0.05, pelvisY: 0.03, pelvisZ: 0.08, headX: 0.24, headY: 0.12, headZ: 0.12, legL: 1.40, legR: 1.22, kneeL: -2.20, kneeR: -2.10, legLz: 0.40, legRz: -0.32, armL: 0.30, foreL: 0.50, armLz: 0.44, armLy: 0.10, armR: 1.00, foreR: 0.75, armRz: -0.42, armRy: -0.10, handLx: 0.30, handRx: 0.30, dy: -0.70 }) },
    { at: 0.5667, e: 'inOut', p: VD({ torsoX: 0.54, torsoY: 0.06, torsoZ: 0.12, pelvisX: 0.02, pelvisY: 0.03, pelvisZ: 0.08, headX: 0.32, headY: 0.10, headZ: 0.14, legL: 1.42, legR: 1.25, kneeL: -2.22, kneeR: -2.12, legLz: 0.40, legRz: -0.32, armL: 0.26, foreL: 0.46, armLz: 0.42, armLy: 0.10, armR: 0.98, foreR: 0.72, armRz: -0.42, armRy: -0.10, handLx: 0.30, handRx: 0.30, dy: -0.74 }) },
    { at: 0.5792, e: 'snap', p: VD({ torsoX: 0.30, torsoY: 0.06, torsoZ: 0.15, pelvisX: 0.02, pelvisY: 0.02, pelvisZ: 0.04, headX: 0.32, headY: 0.10, headZ: 0.10, legL: 0.90, legR: 0.75, kneeL: -1.20, kneeR: -1.00, legLz: 0.32, legRz: -0.26, armL: 0.90, foreL: 0.40, armLz: 0.85, armLy: 0.10, armR: 1.00, foreR: 0.40, armRz: -0.85, armRy: -0.10, handLx: 0.12, handRx: 0.12, dy: -0.30 }) },
    { at: 0.6292, e: 'out', p: VD({ torsoX: -0.02, torsoZ: 0.06, headX: 0.08, headY: 0.20, legL: 0.30, legR: 0.20, kneeL: -0.50, kneeR: -0.35, armL: 0.50, foreL: 0.50, armLz: 0.80, armR: 0.45, foreR: 0.60, armRz: -0.80 }) },
    { at: 0.675, e: 'inOut', p: VD({}) },
    { at: 0.75, e: 'inOut', p: VD({}) },
    { at: 1, e: 'inOut', p: VD({}) }
  ],
  finV2: [   // victim 2 THEATRICAL 5.4 s: sprawled -> spin-kick tumbled -> slammed with a double bounce -> still
    { at: 0, e: 'lin', p: VD({}) },
    { at: 0.2593, e: 'lin', p: VD({}) },
    { at: 0.2667, e: 'snap', p: VD({ torsoX: 0.26, torsoZ: -0.16, torsoY: 0.12, headX: 0.30, headY: 0.18, headZ: -0.12, legL: 0.70, legR: 0.60, kneeL: -1.00, kneeR: -0.85, legLz: 0.34, legRz: -0.30, armL: 0.95, foreL: 0.45, armLz: 0.70, armLy: 0.10, armR: 0.90, foreR: 0.50, armRz: -0.75, armRy: -0.10, handLx: 0.10, handRx: 0.10 }) },
    { at: 0.3185, e: 'out', p: VD({ torsoX: 0.08, torsoZ: 0.08, headX: 0.04, headY: 0.24, legL: 0.34, legR: 0.10, kneeL: -0.56, kneeR: -0.42, armL: 0.60, foreL: 0.50, armLz: 0.78, armR: 0.58, foreR: 0.60, armRz: -0.80 }) },
    { at: 0.3926, e: 'inOut', p: VD({}) },
    { at: 0.5259, e: 'lin', p: VD({}) },
    { at: 0.537, e: 'snap', p: VD({ torsoX: 0.45, torsoZ: 0.25, torsoY: 0.10, headX: 0.42, headY: 0.16, headZ: 0.28, legL: 1.00, legR: 0.85, kneeL: -1.40, kneeR: -1.15, legLz: 0.44, legRz: -0.40, armL: 1.30, foreL: 0.35, armLz: 0.95, armLy: 0.12, armR: 1.25, foreR: 0.40, armRz: -0.95, armRy: -0.12, handLx: 0.10, handRx: 0.10 }) },
    { at: 0.5889, e: 'out', p: VD({ torsoX: -0.05, torsoZ: 0.05, headX: -0.12, headY: 0.20, legL: 0.45, legR: 0.35, kneeL: -0.80, kneeR: -0.60, armL: 0.70, foreL: 0.50, armLz: 0.85, armLy: 0.10, armR: 0.60, foreR: 0.55, armRz: -0.85 }) },
    { at: 0.6333, e: 'inOut', p: VD({ torsoX: 0.18, torsoZ: 0.10, headX: 0.20, headY: 0.18, legL: 0.55, legR: 0.40, kneeL: -0.90, kneeR: -0.70, armL: 0.55, foreL: 0.50, armLz: 0.80, armR: 0.50, foreR: 0.58, armRz: -0.85 }) },
    { at: 0.6926, e: 'out', p: VD({ torsoX: -0.04, headX: -0.05, headY: 0.24 }) },
    { at: 0.7685, e: 'inOut', p: VD({}) },
    { at: 1, e: 'inOut', p: VD({}) }
  ],
  hit: [    // hit-react stagger: impact recoil → counter-sway overshoot → settle to neutral
    { at: 0, e: 'lin', p: { torsoX: 0.34, torsoY: 0.10, torsoZ: 0.10, pelvisX: 0.06, pelvisY: 0.05, pelvisZ: 0.04, headX: 0.26, headY: 0.16, headZ: 0.08, legL: 0.10, legR: -0.22, kneeL: -0.28, kneeR: -0.48, legLz: 0.10, legRz: -0.16, armL: 0.55, foreL: 0.95, armLz: 0.36, armLy: 0.05, armR: 0.48, foreR: 1.05, armRz: -0.32, armRy: -0.05, handLx: 0.20, handRx: 0.20, handLz: 0, handRz: 0, foreLz: 0, foreRz: 0, dy: -0.035 } },
    { at: 0.36, e: 'out', p: { torsoX: -0.10, torsoY: -0.05, torsoZ: -0.05, pelvisX: -0.02, pelvisY: -0.02, pelvisZ: -0.02, headX: -0.08, headY: -0.06, headZ: -0.04, legL: 0.14, legR: -0.08, kneeL: -0.22, kneeR: -0.26, legLz: 0.05, legRz: -0.08, armL: 0.50, foreL: 0.80, armLz: 0.26, armLy: 0.08, armR: 0.45, foreR: 0.85, armRz: -0.24, armRy: -0.08, handLx: 0.20, handRx: 0.20, handLz: 0, handRz: 0, foreLz: 0, foreRz: 0, dy: -0.012 } },
    { at: 0.68, e: 'inOut', p: { torsoX: 0.04, torsoY: 0.01, torsoZ: 0.01, pelvisX: 0.01, pelvisY: 0.0, pelvisZ: 0.0, headX: 0.02, headY: 0.02, headZ: 0.0, legL: 0.06, legR: -0.06, kneeL: -0.12, kneeR: -0.14, legLz: 0.03, legRz: -0.04, armL: 0.30, foreL: 0.60, armLz: 0.20, armLy: 0.05, armR: 0.30, foreR: 0.60, armRz: -0.20, armRy: -0.05, handLx: 0.16, handRx: 0.16, handLz: 0, handRz: 0, foreLz: 0, foreRz: 0, dy: -0.008 } },
    { at: 1, e: 'inOut', p: {} }
  ],
  knockdown: [   // local downed entrance: buckle, drop to knees and roll onto a hip, settle
    { at: 0, e: 'lin', p: {} },
    { at: 0.22, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: 0.18, torsoY: 0.08, torsoZ: 0.05, pelvisX: 0.04, pelvisY: 0.04, pelvisZ: 0.03, headX: 0.10, headY: 0.06, headZ: 0.04, legL: 0.55, legR: 0.40, kneeL: -1.15, kneeR: -1.05, legLz: 0.12, legRz: -0.14, armL: 0.60, foreL: 0.90, armLz: 0.35, armR: 0.55, foreR: 1.00, armRz: -0.30, dy: -0.22 }) },
    { at: 0.50, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: 0.42, torsoY: 0.10, torsoZ: 0.18, pelvisX: 0.08, pelvisY: 0.05, pelvisZ: 0.10, headX: 0.24, headY: 0.14, headZ: 0.16, legL: 1.35, legR: 1.20, kneeL: -2.15, kneeR: -2.05, legLz: 0.38, legRz: -0.30, armL: 0.30, foreL: 0.50, armLz: 0.42, armLy: 0.10, armR: 1.05, foreR: 0.75, armRz: -0.42, armRy: -0.10, handLx: 0.30, handRx: 0.30, dy: -0.58 }) },
    { at: 0.80, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: 0.50, torsoY: 0.06, torsoZ: 0.26, pelvisX: 0.06, pelvisY: 0.03, pelvisZ: 0.14, headX: 0.30, headY: 0.08, headZ: 0.20, legL: 1.45, legR: 1.30, kneeL: -2.25, kneeR: -2.15, legLz: 0.42, legRz: -0.34, armL: 0.22, foreL: 0.42, armLz: 0.46, armLy: 0.12, armR: 1.18, foreR: 0.55, armRz: -0.36, armRy: -0.12, handLx: 0.30, handRx: 0.30, dy: -0.68 }) },
    { at: 1, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: 0.52, torsoY: 0.06, torsoZ: 0.26, pelvisX: 0.06, pelvisY: 0.03, pelvisZ: 0.14, headX: 0.28, headY: 0.08, headZ: 0.20, legL: 1.45, legR: 1.30, kneeL: -2.25, kneeR: -2.15, legLz: 0.42, legRz: -0.34, armL: 0.22, foreL: 0.42, armLz: 0.46, armLy: 0.12, armR: 1.18, foreR: 0.55, armRz: -0.36, armRy: -0.12, handLx: 0.30, handRx: 0.30, dy: -0.70 }) }
  ],
  downed: [   // sprawled hold (breathing sway; root fall rotation is applied by the caller)
    { at: 0, e: 'lin', p: POSE_DOWNED },
    { at: 0.5, e: 'inOut', p: poseAdd(POSE_DOWNED, { armLz: 0.80, armRz: -0.85, headX: -0.10, torsoX: -0.08, dy: 0.0 }) },
    { at: 1, e: 'inOut', p: POSE_DOWNED }
  ],
  use: [    // generic reach / press gesture (right hand)
    { at: 0, e: 'lin', p: {} },
    { at: 0.16, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: 0.03, torsoY: 0.10, torsoZ: 0.02, pelvisY: 0.03, headX: 0.04, headY: -0.05, legL: 0.08, legR: -0.06, kneeL: -0.14, kneeR: -0.14, legLz: 0.04, legRz: -0.06, armR: 0.25, foreR: 1.10, armRz: -0.22, armRy: -0.05, armL: 0.25, foreL: 0.55, armLz: 0.18, armLy: 0.05, handRx: 0.35, handLx: 0.16, dy: -0.01 }) },
    { at: 0.42, e: 'snap', p: poseAdd(POSE_GUARD, { torsoX: -0.20, torsoY: -0.10, torsoZ: -0.04, pelvisX: -0.06, pelvisY: -0.04, headX: -0.10, headY: 0.08, legL: 0.20, legR: -0.14, kneeL: -0.34, kneeR: -0.30, legLz: 0.06, legRz: -0.08, armR: 1.25, foreR: 0.12, armRz: -0.10, armRy: -0.16, armL: 0.42, foreL: 0.85, armLz: 0.30, armLy: 0.10, handRx: 0.10, handRz: 0.30, handLx: 0.16, dy: -0.05 }) },
    { at: 0.58, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: -0.17, torsoY: -0.08, torsoZ: -0.03, pelvisX: -0.05, pelvisY: -0.03, headX: -0.07, headY: 0.06, legL: 0.18, legR: -0.12, kneeL: -0.30, kneeR: -0.26, legLz: 0.06, legRz: -0.08, armR: 1.18, foreR: 0.28, armRz: -0.10, armRy: -0.16, armL: 0.40, foreL: 0.80, armLz: 0.30, armLy: 0.10, handRx: 0.10, handRz: 0.20, handLx: 0.16, dy: -0.045 }) },
    { at: 0.78, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: -0.05, torsoY: -0.03, torsoZ: -0.01, pelvisX: -0.02, pelvisY: -0.01, headX: -0.02, headY: 0.02, legL: 0.10, legR: -0.08, kneeL: -0.20, kneeR: -0.18, legLz: 0.04, legRz: -0.06, armR: 0.75, foreR: 0.85, armRz: -0.14, armRy: -0.02, armL: 0.35, foreL: 0.60, armLz: 0.20, armLy: 0.06, handRx: 0.20, handLx: 0.16, dy: -0.02 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  carry: [   // continuous two-hand hold (blended by carryK)
    { at: 0, e: 'lin', p: POSE_CARRY },
    { at: 1, e: 'lin', p: POSE_CARRY }
  ],
  throw: [   // overhead throw: dip + arm cocked high behind head, whip forward, follow, recover
    { at: 0, e: 'lin', p: {} },
    { at: 0.20, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: 0.20, pelvisX: 0.08, torsoY: 0.20, pelvisY: 0.10, armR: 2.15, foreR: 1.25, armRz: -0.25, armRy: -0.10, armL: 1.15, foreL: 1.35, armLz: 0.22, armLy: 0.20, headX: 0.08, headY: -0.08, legR: -0.20, kneeR: -0.38, legL: 0.24, kneeL: -0.24, legLz: 0.08, legRz: -0.12, dy: 0.02, handRx: 0.40, handLx: 0.30 }) },
    { at: 0.40, e: 'snap', p: poseAdd(POSE_GUARD, { torsoX: -0.36, pelvisX: -0.14, torsoY: -0.32, pelvisY: -0.18, torsoZ: 0.04, armR: 1.35, foreR: 0.12, armRz: -0.05, armRy: 0.06, armL: 0.55, foreL: 0.70, armLz: 0.35, armLy: 0.10, headX: -0.12, headY: 0.14, legL: 0.38, kneeL: -0.50, legR: -0.28, kneeR: -0.42, legLz: 0.12, legRz: -0.16, dy: -0.07, handRx: 0.05, handRz: -0.30, handLx: 0.20 }) },
    { at: 0.56, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: -0.30, pelvisX: -0.11, torsoY: -0.25, pelvisY: -0.14, torsoZ: 0.03, armR: 1.00, foreR: 0.35, armRz: -0.08, armRy: 0.04, armL: 0.60, foreL: 0.85, armLz: 0.32, armLy: 0.10, headX: -0.08, headY: 0.10, legL: 0.30, kneeL: -0.42, legR: -0.22, kneeR: -0.36, legLz: 0.10, legRz: -0.14, dy: -0.06, handRx: 0.12, handLx: 0.20 }) },
    { at: 0.78, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoX: -0.08, pelvisX: -0.03, torsoY: -0.05, pelvisY: -0.03, armR: 0.80, foreR: 0.90, armL: 0.50, foreL: 0.80, legL: 0.14, kneeL: -0.20, legR: -0.10, kneeR: -0.20, dy: -0.02 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  throwSide: [   // sidearm throw: arm out wide behind, sweep across the body, follow, recover
    { at: 0, e: 'lin', p: {} },
    { at: 0.20, e: 'out', p: poseAdd(POSE_GUARD, { torsoY: 0.34, pelvisY: 0.16, torsoX: 0.02, torsoZ: 0.04, pelvisZ: 0.02, armR: 0.85, foreR: 1.15, armRz: -0.95, armRy: -0.15, armL: 0.75, foreL: 1.10, armLz: 0.30, armLy: 0.10, headY: -0.14, headX: 0.04, legR: -0.16, kneeR: -0.32, legL: 0.20, kneeL: -0.22, legLz: 0.08, legRz: -0.14, dy: -0.02, handRx: 0.30, handLx: 0.20 }) },
    { at: 0.38, e: 'snap', p: poseAdd(POSE_GUARD, { torsoY: -0.42, pelvisY: -0.22, torsoX: -0.18, pelvisX: -0.06, torsoZ: -0.05, pelvisZ: -0.02, armR: 1.30, foreR: 0.15, armRz: 0.32, armRy: 0.10, armL: 0.45, foreL: 0.85, armLz: 0.28, armLy: 0.10, headY: 0.16, headX: -0.04, legL: 0.26, kneeL: -0.36, legR: -0.12, kneeR: -0.24, legLz: 0.10, legRz: -0.10, dy: -0.05, handRx: 0.05, handRz: 0.25, handLx: 0.20 }) },
    { at: 0.55, e: 'out', p: poseAdd(POSE_GUARD, { torsoY: -0.34, pelvisY: -0.17, torsoX: -0.14, pelvisX: -0.04, torsoZ: -0.03, armR: 1.15, foreR: 0.35, armRz: 0.45, armRy: 0.06, armL: 0.50, foreL: 0.95, armLz: 0.28, armLy: 0.10, headY: 0.12, headX: -0.02, legL: 0.22, kneeL: -0.30, legR: -0.10, kneeR: -0.22, legLz: 0.08, legRz: -0.10, dy: -0.04, handRx: 0.10, handLx: 0.20 }) },
    { at: 0.78, e: 'inOut', p: poseAdd(POSE_GUARD, { torsoY: -0.10, pelvisY: -0.05, torsoX: -0.06, armR: 0.85, foreR: 0.95, armRz: -0.10, armL: 0.55, foreL: 0.90, legL: 0.12, kneeL: -0.20, legR: -0.10, kneeR: -0.20, dy: -0.02 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  jump: [    // jump take-off accent: legs extended, arms swing up → airborne bear → neutral
    { at: 0, e: 'lin', p: poseAdd(POSE_GUARD, { torsoX: -0.05, pelvisX: 0.03, headX: 0.06, headY: 0.0, legL: 0.05, legR: -0.05, kneeL: -0.05, kneeR: -0.05, legLz: 0.05, legRz: -0.05, armL: 1.35, foreL: 0.40, armLz: 0.22, armLy: 0.08, armR: 1.25, foreR: 0.45, armRz: -0.22, armRy: -0.08, handLx: 0.20, handRx: 0.20, dy: 0.0 }) },
    { at: 0.5, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: -0.02, pelvisX: 0.02, headX: 0.04, legL: 0.50, legR: 0.26, kneeL: -0.82, kneeR: -0.60, legLz: 0.08, legRz: -0.08, armL: 0.80, foreL: 0.70, armLz: 0.32, armLy: 0.06, armR: 0.78, foreR: 0.72, armRz: -0.32, armRy: -0.06, dy: 0 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  land: [    // landing squash: deep knee bend + forward fold → rebound → neutral (k = recovery progress)
    { at: 0, e: 'lin', p: poseAdd(POSE_GUARD, { torsoX: -0.34, pelvisX: -0.12, headX: 0.10, torsoY: 0.04, pelvisY: 0.03, legL: 0.85, legR: 0.80, kneeL: -1.35, kneeR: -1.30, legLz: 0.16, legRz: -0.16, armL: 0.65, foreL: 0.75, armLz: 0.45, armLy: 0.05, armR: 0.60, foreR: 0.80, armRz: -0.45, armRy: -0.05, handLx: 0.20, handRx: 0.20, dy: -0.30 }) },
    { at: 0.45, e: 'out', p: poseAdd(POSE_GUARD, { torsoX: -0.14, pelvisX: -0.05, headX: 0.02, legL: 0.42, legR: 0.36, kneeL: -0.72, kneeR: -0.66, legLz: 0.08, legRz: -0.08, armL: 0.50, foreL: 0.70, armLz: 0.30, armR: 0.45, foreR: 0.75, armRz: -0.30, dy: -0.14 }) },
    { at: 1, e: 'inOut', p: {} }
  ],
  ready: [   // round-reset / respawn ready stance: dip into a wide guard and bounce up into it
    { at: 0, e: 'lin', p: {} },
    { at: 0.18, e: 'out', p: poseAdd(POSE_GUARD, { legL: 0.22, legR: -0.16, kneeL: -0.42, kneeR: -0.36, legLz: 0.16, legRz: -0.16, torsoX: -0.12, pelvisX: -0.04, armL: 1.05, foreL: 1.38, armR: 1.0, foreR: 1.42, headX: 0.04, dy: -0.10 }) },
    { at: 0.46, e: 'out', p: poseAdd(POSE_GUARD, { legL: 0.18, legR: -0.12, kneeL: -0.30, kneeR: -0.26, legLz: 0.10, legRz: -0.12, dy: -0.035, armL: 0.98, foreL: 1.28, armR: 0.94, foreR: 1.34 }) },
    { at: 0.70, e: 'inOut', p: poseAdd(POSE_GUARD, { kneeL: -0.33, kneeR: -0.28, dy: -0.045 }) },
    { at: 1, e: 'inOut', p: POSE_GUARD }
  ],
  lounge: [   // continuous lounge hold (blended by loungeK)
    { at: 0, e: 'lin', p: POSE_LOUNGE },
    { at: 1, e: 'lin', p: POSE_LOUNGE }
  ],
  free: []   // empty = weapon-hand settle while idle (no action)
};
POSE_CLIPS.jab = POSE_CLIPS.chest;
POSE_CLIPS.gun = POSE_CLIPS.shoot;
/* weapon-aware swing variants: same body keys as swing/heavy/kick but right-arm values re-authored for the
   flipped grip (wind-up raises the weapon up/back instead of pushing it forward; strikes sweep it down/forward). */
function poseRetune(clip, ov) {
  const out = new Array(clip.length);
  for (let i = 0; i < clip.length; i++) { const k = clip[i], o = ov[i]; out[i] = o ? { at: k.at, e: k.e, p: poseAdd(k.p, o) } : k; }
  return out;
}
POSE_CLIPS.swingW = poseRetune(POSE_CLIPS.swing, [null,
  { armR: 2.20, foreR: 1.24, armRz: -0.30, armRy: 0.12, handRx: 0.30 },
  { armR: 1.34, foreR: 0.24, armRz: 0.02, armRy: 0.06, handRx: 0.10 },
  { armR: 1.10, foreR: 0.42, armRz: 0.14, armRy: 0.10, handRx: 0.10 },
  { armR: 0.66, foreR: 1.26, armRz: -0.20, armRy: -0.26, handRx: 0.10 }, null]);
POSE_CLIPS.heavyW = poseRetune(POSE_CLIPS.heavy, [null,
  { armR: 2.42, foreR: 1.08, armRz: -0.22, armRy: 0.10, handRx: 0.28 },
  { armR: 0.86, foreR: 0.20, armRz: 0.05, armRy: 0.10, handRx: 0.10 },
  { armR: 0.86, foreR: 0.26, armRz: 0.04, armRy: 0.08, handRx: 0.10 },
  { armR: 0.70, foreR: 1.24, armRz: -0.20, armRy: -0.22, handRx: 0.10 }, null]);
POSE_CLIPS.kickW = poseRetune(POSE_CLIPS.kick, [null,
  { armR: 0.64, foreR: 1.28, armRz: -0.20, armRy: -0.26, handRx: 0.10 },
  { armR: 0.70, foreR: 1.14, armRz: -0.24, armRy: -0.26, handRx: 0.10 },
  { armR: 0.68, foreR: 1.20, armRz: -0.22, armRy: -0.24, handRx: 0.10 },
  { armR: 0.64, foreR: 1.28, armRz: -0.20, armRy: -0.26, handRx: 0.10 }, null]);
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
/* weighted overlay: evaluate an absolute clip against `res` and blend it in by w into dst */
function poseOverlay(clip, k, res, w, tmp, dst) {
  evalPoseClip(clip, k, res, tmp);
  for (let j = 0; j < POSE_JOINTS.length; j++) { const nm = POSE_JOINTS[j]; dst[nm] = res[nm] + (tmp[nm] - res[nm]) * w; }
  return dst;
}
const POSE_GEST = { id: '', k: 0 };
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
  POSE_GEST.id = String(id); POSE_GEST.k = k;
  return POSE_GEST;
}
/* sets limb rotations for a pose; returns the vertical offset (to add to the character's floor y).
   State fields (all optional / backward compatible): v, phase, strafe -1..1, sprint 0..1, combat, block,
   hit 0..1, roll 0..1, rollDir -1..1, crouch 0..1, sitK 0..1, loungeK 0..1, carryK 0..1,
   grounded, vy, land 0..1, ready, aimGun, action { type, k, weapon, style, hand, ac }, localAct (window.__act),
   gesture { id, k }, time, seed. */
function poseCharacter(g, s) {
  const P = g.userData.parts;
  const base = g.userData._pose || (g.userData._pose = {});
  const out = g.userData._clip || (g.userData._clip = {});
  const tmp = g.userData._tmp || (g.userData._tmp = {});
  const lay = g.userData._lay || (g.userData._lay = {});
  const emo = g.userData._emo || (g.userData._emo = {});
  const t = s.time || totalT;
  const sitRaw = s.sitK != null ? s.sitK : (s.seated ? 1 : 0);
  const sitW = clamp(sitRaw, 0, 1), seatedW = sitW * sitW * (3 - 2 * sitW);
  const crouchW = clamp(s.crouch || 0, 0, 1);
  const air = s.grounded === false && seatedW < 0.5 && crouchW < 0.5;
  const blocking = !!s.block, combat = !!s.combat;
  const v = s.v || 0, amp = Math.min(1, v / 1.5), ph = s.phase || 0;
  const spK = clamp(s.sprint != null ? s.sprint : (v - 1.75) / 0.75, 0, 1);
  const strafe = clamp(s.strafe || 0, -1, 1);
  const moving = !air && seatedW < 0.5 && crouchW < 0.5 && !blocking;
  const breathe = Math.sin(t * 1.9 + (s.seed || 0)) * 0.5 + 0.5;
  /* ---- layer 1: locomotion base (idle breathe, walk, strafe, sprint) ---- */
  const sp = Math.sin(ph), spAmp = amp * (1 + spK * 0.35), sw = spAmp * 0.62, asw = spAmp * (0.50 + 0.30 * spK);
  base.legL = 0.02 + (moving ? sp * sw : 0);
  base.legR = 0.02 - (moving ? sp * sw : 0);
  base.kneeL = -0.05 - (moving ? Math.max(0, sp) * (0.62 + 0.22 * spK) : 0);
  base.kneeR = -0.05 - (moving ? Math.max(0, -sp) * (0.62 + 0.22 * spK) : 0);
  base.armL = 0.05 + breathe * 0.02 - (moving ? sp * asw : 0);
  base.armR = 0.05 + breathe * 0.02 + (moving ? sp * asw : 0);
  base.foreL = 0.26 + 0.60 * spK * amp + (moving ? Math.max(0, -sp) * (0.22 + 0.55 * spK) : 0);
  base.foreR = 0.26 + 0.60 * spK * amp + (moving ? Math.max(0, sp) * (0.22 + 0.55 * spK) : 0);
  base.torsoX = breathe * 0.012 - (moving ? (0.05 + 0.19 * spK) * amp : 0);
  base.torsoY = moving ? sp * 0.09 * amp : 0;
  base.torsoZ = moving ? -strafe * 0.13 * amp : 0;
  base.pelvisX = moving ? -(0.03 + 0.05 * spK) * amp : 0;
  base.pelvisY = moving ? -sp * 0.11 * amp : 0;
  base.pelvisZ = moving ? -strafe * 0.05 * amp : 0;
  base.legLz = 0.04 + (moving ? strafe * 0.08 * amp : 0);
  base.legRz = -0.04 + (moving ? strafe * 0.08 * amp : 0);
  if (moving && strafe) {
    base.kneeL -= Math.max(0, strafe) * 0.18 * amp;
    base.kneeR -= Math.max(0, -strafe) * 0.18 * amp;
  }
  base.armLz = 0.10 + 0.04 * amp; base.armRz = -(0.10 + 0.04 * amp);
  base.armLy = 0; base.armRy = 0;
  base.handLx = 0.14; base.handRx = 0.14; base.handLz = 0; base.handRz = 0;
  base.foreLz = 0; base.foreRz = 0;
  base.dy = 0;
  base.headX = -base.torsoX * 0.8; base.headY = -base.torsoY * 0.7; base.headZ = -base.torsoZ * 0.5;
  /* guard stance when standing around in a fight */
  const guardW = (combat && !blocking && seatedW < 0.5 && crouchW < 0.5 && !air) ? clamp(1 - amp * 4, 0, 1) : 0;
  if (guardW > 0.001) poseMixInto(base, POSE_GUARD, guardW);
  /* crouch (blended), keeps a small walk shimmy while crouch-walking */
  if (crouchW > 0.001) {
    poseMixInto(base, POSE_CROUCH, crouchW);
    if (moving) {
      base.legL += sp * 0.14 * amp * crouchW; base.legR -= sp * 0.14 * amp * crouchW;
      base.armL -= sp * 0.22 * amp * crouchW; base.armR += sp * 0.22 * amp * crouchW;
    }
  }
  /* airborne: take-off / fall accents from vertical velocity */
  if (air) {
    poseMixInto(base, POSE_AIR, 1);
    const vy = s.vy || 0, upK = clamp(vy / 4.4, 0, 1), dnK = clamp(-vy / 5, 0, 1);
    base.armL += 0.95 * upK - 0.55 * dnK; base.armR += 0.90 * upK - 0.50 * dnK;
    base.foreL += 0.25 * upK; base.foreR += 0.25 * upK;
    base.legL += -0.32 * upK + 0.22 * dnK; base.legR += -0.18 * upK + 0.10 * dnK;
    base.kneeL += 0.30 * upK - 0.20 * dnK; base.kneeR += 0.24 * upK - 0.16 * dnK;
    base.torsoX += -0.06 * upK + 0.10 * dnK;
  }
  if (blocking && seatedW < 0.5) poseMixInto(base, POSE_BLOCK, 1);
  /* melee weapon held: right (and support) arm presented forward-up instead of the fists guard */
  const holdW = clamp(s.holdW || 0, 0, 1);
  if (holdW > 0.003 && !blocking && seatedW < 0.5) poseArmMix(base, POSE_WGUARD, holdW);
  /* seated / sit-down blend (chair): hands to lap/desk */
  if (seatedW > 0.001) {
    poseMixInto(base, POSE_SIT, seatedW);
    base.torsoX += breathe * 0.014 * seatedW; base.headX += breathe * 0.010 * seatedW;
    base.dy -= 0.002 * breathe * seatedW;
  }
  /* ---- layer 2: one action clip (phased & eased) ---- */
  let clip = null, ck = 0, isRoll = false;
  const act = (s.action && s.action.type) ? s.action : ((s.localAct && s.localAct.type) ? s.localAct : null);
  if (act) {
    const type = String(act.type), w = act.weapon || '';
    if (type === 'light') {
      if (w === 'gun') clip = POSE_CLIPS.shoot;
      else if (w) clip = POSE_CLIPS.swingW;
      else { const hnd = act.hand != null ? (act.hand & 1) : ((act.ac || 0) & 1); clip = hnd ? POSE_CLIPS.cross : POSE_CLIPS.chest; }
    }
    else if (type === 'heavy') clip = w === 'gun' ? POSE_CLIPS.shoot : (w ? POSE_CLIPS.heavyW : POSE_CLIPS.heavy);
    else if (type === 'kick') clip = (w && w !== 'gun') ? POSE_CLIPS.kickW : POSE_CLIPS.kick;
    else if (type === 'aim') clip = POSE_CLIPS.aim;
    else if (type === 'block') clip = POSE_CLIPS.block;
    else if (type === 'blockHit' || type === 'blockhit' || type === 'guard') clip = POSE_CLIPS.blockHit;
    else if (type === 'finisher' || type === 'finish' || type === 'fin') { const st = clamp(act.style | 0, 0, 2); clip = st === 1 ? POSE_CLIPS.fin1 : (st === 2 ? POSE_CLIPS.fin2 : POSE_CLIPS.fin0); }
    else if (type === 'fin0' || type === 'finisher0') clip = POSE_CLIPS.fin0;
    else if (type === 'fin1' || type === 'finisher1') clip = POSE_CLIPS.fin1;
    else if (type === 'fin2' || type === 'finisher2') clip = POSE_CLIPS.fin2;
    else if (type === 'hit' || type === 'hitreact') clip = POSE_CLIPS.hit;
    else if (type === 'knockdown' || type === 'knock') clip = POSE_CLIPS.knockdown;
    else if (type === 'downed' || type === 'down') clip = POSE_CLIPS.downed;
    else if (type === 'roll') { clip = POSE_CLIPS.roll; isRoll = true; }
    else if (type === 'throw') clip = (act.style | 0) === 1 ? POSE_CLIPS.throwSide : POSE_CLIPS.throw;
    else if (type === 'ready' || type === 'respawn' || type === 'reset') clip = POSE_CLIPS.ready;
    else if (type === 'lounge' || type === 'sit') clip = POSE_CLIPS.lounge;
    else if (POSE_CLIPS[type]) clip = POSE_CLIPS[type];   // direct clip-name passthrough ('chest','cross','swing','shoot','use','carry','jump','land','fin2',…)
    if (clip && !clip.length) clip = null;
    if (clip) ck = clamp(act.k == null ? 0 : act.k, 0, 1);
  } else if (s.aimGun) { clip = POSE_CLIPS.aim; ck = 0.5; }
  else if (s.ready) { clip = POSE_CLIPS.ready; ck = 1; }
  else if (s.roll > 0) { clip = POSE_CLIPS.roll; ck = clamp(s.roll, 0, 1); isRoll = true; }
  else if (s.land > 0.03) { clip = POSE_CLIPS.land; ck = 1 - clamp(s.land, 0, 1); }
  else if (s.vy > 0.8) { clip = POSE_CLIPS.jump; ck = 1 - clamp(s.vy / 4.4, 0, 1); }
  let res = base;
  if (clip) { evalPoseClip(clip, ck, base, out); res = out; }
  if (isRoll) {   // directional tuck: lean / weight shift toward the roll direction
    const dir = clamp(s.rollDir != null ? s.rollDir : strafe, -1, 1), rw = Math.sin(ck * Math.PI);
    res.torsoZ += dir * 0.26 * rw; res.pelvisZ += dir * 0.12 * rw; res.headZ -= dir * 0.10 * rw;
    res.legLz += dir * 0.16 * rw; res.legRz += dir * 0.16 * rw;
  }
  /* ---- layer 3: continuous overlays (carry, lounge, hit-react) ---- */
  const carryK = clamp(s.carryK || 0, 0, 1);
  if (carryK > 0.003) res = poseOverlay(POSE_CLIPS.carry, 0.5, res, carryK, tmp, res === out ? lay : out);
  const loungeK = clamp(s.loungeK || 0, 0, 1);
  if (loungeK > 0.003) res = poseOverlay(POSE_CLIPS.lounge, 0.5, res, loungeK, tmp, res === out ? lay : out);
  if (s.hit > 0 && seatedW < 0.5) {
    const hk = 1 - clamp(s.hit, 0, 1);
    res = poseOverlay(blocking ? POSE_CLIPS.blockHit : POSE_CLIPS.hit, hk, res, 1, tmp, res === out ? lay : out);
  }
  /* ---- layer 4: emote gesture layer (wave / laugh / taunt / dance / point / gg) ---- */
  const actOn = !!act;
  const ge = s.gesture !== undefined ? s.gesture : currentGesture();
  if (ge && seatedW <= 0 && !actOn) {
    const gk = clamp(ge.k, 0, 1), w = Math.sin(gk * Math.PI), os = Math.sin(t * 14);
    for (let j = 0; j < POSE_JOINTS.length; j++) { const nm = POSE_JOINTS[j]; emo[nm] = res[nm]; }
    res = emo;
    if (ge.id === 'wave' || ge.id === '👋') {
      res.armR = 1.25 * w; res.armRz = -1.95 * w - 0.10; res.foreR = 0.45 + os * 0.35 * w;
      res.torsoY = -0.10 * w; res.headY = 0.12 * w; res.headZ = os * 0.08 * w;
    } else if (ge.id === 'laugh' || ge.id === '😂') {
      res.torsoX -= 0.28 * w + Math.abs(Math.sin(t * 11)) * 0.06 * w; res.headX -= 0.10 * w;
      res.armL = res.armL * (1 - w) + 1.05 * w; res.foreL = res.foreL * (1 - w) + 1.15 * w;
      res.armR = res.armR * (1 - w) + 1.05 * w; res.foreR = res.foreR * (1 - w) + 1.15 * w;
      res.armLz = 0.30; res.armRz = -0.30; res.dy += Math.abs(Math.sin(t * 11)) * -0.015 * w;
    } else if (ge.id === 'taunt' || ge.id === '😤') {
      res.armL = res.armL * (1 - w) + 0.55 * w; res.foreL = res.foreL * (1 - w) + 1.95 * w;
      res.armR = res.armR * (1 - w) + 0.55 * w; res.foreR = res.foreR * (1 - w) + 1.95 * w;
      res.armLz = 0.62; res.armRz = -0.62; res.torsoX -= 0.10 * w; res.headX += 0.06 * w;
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
      res.armLz = 0.32; res.armRz = -0.32; res.headX = -0.10 * w;
    }
  }
  /* ---- apply to rig ---- */
  P.legL.rotation.x = res.legL; P.legR.rotation.x = res.legR;
  P.legL.rotation.z = res.legLz; P.legR.rotation.z = res.legRz;
  P.kneeL.rotation.x = res.kneeL; P.kneeR.rotation.x = res.kneeR;
  P.armL.rotation.x = res.armL; P.armR.rotation.x = res.armR;
  P.armL.rotation.z = res.armLz; P.armR.rotation.z = res.armRz;
  P.armL.rotation.y = res.armLy; P.armR.rotation.y = res.armRy;
  P.forearmL.rotation.x = res.foreL; P.forearmR.rotation.x = res.foreR;
  P.forearmL.rotation.z = res.foreLz; P.forearmR.rotation.z = res.foreRz;
  P.handL.rotation.x = res.handLx; P.handR.rotation.x = res.handRx;
  P.handL.rotation.z = res.handLz; P.handR.rotation.z = res.handRz;
  P.torso.rotation.x = res.torsoX; P.torso.rotation.y = res.torsoY; P.torso.rotation.z = res.torsoZ;
  P.head.rotation.x = res.headX; P.head.rotation.y = res.headY; P.head.rotation.z = res.headZ;
  if (P.pelvis) { P.pelvis.rotation.x = res.pelvisX; P.pelvis.rotation.y = res.pelvisY; P.pelvis.rotation.z = res.pelvisZ; }
  return res.dy;
}
/* debug / verification handle for the pose system */
window.__pose = { poseCharacter, evalPoseClip, POSE_CLIPS, POSE_JOINTS, POSE_EASE, WPN_GRIP, POSE_WGUARD };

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
    r = { char: ch, tag, shadow, lookSig: JSON.stringify(lk), cur: { x: d.x, y: d.y || 0, z: d.z, yaw: d.yaw || 0, se: d.se || 0, cr: d.cr || 0, v: 0, g: d.g !== 0, sx: d.sx || 0 }, tgt: null, phase: 0, seen: 0, name: d.n, color: d.c || 0x3b6ea8, curAc: 0, curHc: 0, wpnKey: '\u0000', atk: null, flinch: 0, dead: false, deathK: 0, handItem: null, land: 0, rollK: 0,
      actObj: { type: '', weapon: '', k: 0, style: 0, hand: 0, ac: 0 },
      state: { v: 0, phase: 0, strafe: 0, sprint: 0, block: false, roll: 0, rollDir: 0, hit: 0, crouch: 0, sitK: 0, loungeK: 0, carryK: 0, grounded: true, vy: 0, land: 0, combat: false, ready: false, aimGun: false, holdW: 0, action: null, localAct: null, gesture: null, time: 0, seed: 0 } };
    MP.remotes.set(d.i, r);
    if (MP.voice.enabled && MP.myId && !String(d.i).startsWith('bot') && MP.myId < d.i) voiceCall(d.i);
  }
  r.tgt = { x: d.x, y: d.y || 0, z: d.z, yaw: d.yaw || 0, se: d.se || 0, cr: d.cr || 0, v: d.v || 0, g: d.g !== 0, sx: d.sx || 0,
    hp: d.hp === undefined ? (typeof maxHpVal === 'function' ? maxHpVal() : 100) : d.hp, dead: !!d.d, dn: d.dn ? 1 : 0, w: d.w || '', ac: d.ac || 0, ak: d.ak || 'light', hc: d.hc || 0,
    bl: d.bl ? 1 : 0, rl: d.rl ? 1 : 0, am: d.am || 0, pt: d.pt || 0, lk: d.lk ? sanitizeLook(d.lk) : null, cm: d.cm ? 1 : 0, rdy: d.rdy ? 1 : 0, rd: d.rd || 0 };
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
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  let strafe = 0;
  if (sp > 0.05) strafe = Math.round(Math.max(-1, Math.min(1, (player.vx * rx + player.vz * rz) / Math.max(0.9, sp))) * 10) / 10 || 0;
  const msg = {
    t: 's', i: MP.myId, n: MP.name, c: MP.color, lk: PLAYER_LOOK,
    x: +player.x.toFixed(2), y: +player.y.toFixed(2), z: +player.z.toFixed(2),
    yaw: +player.yaw.toFixed(2), se: seated ? 1 : 0, cr: +crouchAmt.toFixed(2), v: +sp.toFixed(2), g: player.onGround ? 1 : 0, sx: strafe
  };
  if (typeof FIGHT !== 'undefined') {
    msg.hp = Math.round(FIGHT.hp); msg.d = FIGHT.dead ? 1 : 0; msg.dn = FIGHT.downed ? 1 : 0; msg.w = FIGHT.wpn; msg.am = FIGHT.ammo || 0;
    msg.pt = +player.pitch.toFixed(2);
    msg.ac = FIGHT.atk.ac; msg.ak = FIGHT.atk.action || FIGHT.atk.kind || 'light'; msg.hc = FIGHT.hitCount;
    msg.cm = (!FIGHT.dead && !FIGHT.downed && (FIGHT.round.st === 'live' || FIGHT.round.st === 'free' || !!FIGHT.wpn)) ? 1 : 0;
    msg.rdy = (FIGHT.round.st === 'countdown' && !FIGHT.dead && !FIGHT.downed) ? 1 : 0;
  }
  if (typeof MOVE !== 'undefined') {
    msg.bl = MOVE.blocking ? 1 : 0; msg.rl = MOVE.rollT > 0 ? 1 : 0;
    if (MOVE.rollT > 0) msg.rd = Math.round((MOVE.rollDirX * rx + MOVE.rollDirZ * rz) * 10) / 10 || 0;
  }
  if (MP.isHost) mpRelay(msg, null);
  else if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(msg); } catch (e) { } }
}

/* preallocated pose state / action scratch for the local body (no per-frame allocations in the pose path) */
const POSE_SELF_STATE = { v: 0, phase: 0, strafe: 0, sprint: 0, block: false, roll: 0, rollDir: 0, hit: 0, crouch: 0, sitK: 0, loungeK: 0, carryK: 0, grounded: true, vy: 0, land: 0, combat: false, ready: false, aimGun: false, holdW: 0, action: null, localAct: null, time: 0, seed: 1 };
const POSE_SELF_ACT = { type: '', weapon: '', k: 0, style: 0, hand: 0, ac: 0 };

/* ---------- per-frame hook: own body + remote avatar interpolation + net send ---------- */
frameHooks.push((dt) => {
  // finisher cutscene: advance the shared timeline first so avatars, camera and FX read the same time
  if (typeof finAdvance === 'function') finAdvance(dt);
  const finSelf = (typeof finSelfRole === 'function') ? finSelfRole() : 0;
  // own body: third person, or the finisher cutscene camera (which shows the body even in first person)
  if (thirdPerson || finSelf) {
    let e = 0;
    if (sitBlend > 0.001) e = sitBlend * sitBlend * (3 - 2 * sitBlend);
    const bx = player.x + (SIT.x - player.x) * e, bz = player.z + (SIT.z - player.z) * e;
    const bv = Math.hypot(player.vx, player.vz);
    const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    const S = POSE_SELF_STATE, A = POSE_SELF_ACT;
    S.v = bv; S.phase = player.bob * 1.6;
    S.strafe = bv > 0.05 ? Math.max(-1, Math.min(1, (player.vx * rx + player.vz * rz) / Math.max(0.9, bv))) : 0;
    S.sprint = Math.max(0, Math.min(1, (bv - 1.75) / 0.75));
    S.crouch = crouchAmt; S.sitK = sitBlend;
    S.loungeK = (typeof window.__sitK === 'number') ? window.__sitK : 0;
    S.carryK = (typeof window.__carryK === 'number') ? window.__carryK : 0;
    S.grounded = !!player.onGround; S.vy = player.vy || 0; S.land = landSquash || 0;
    S.block = !!MOVE.blocking;
    S.roll = MOVE.rollT > 0 ? 1 - MOVE.rollT / 0.42 : 0;
    S.rollDir = MOVE.rollT > 0 ? (MOVE.rollDirX * rx + MOVE.rollDirZ * rz) : 0;
    S.time = totalT; S.seed = 1; S.holdW = 0;
    let fa = null;
    if (typeof FIGHT !== 'undefined' && FIGHT) {
      if (finSelf) {
        /* finisher cutscene: attacker (1) or victim (2) clip over the shared timeline */
        const F = FIGHT.finisher, fst = Math.max(0, Math.min(2, F.style | 0));
        S.hit = 0; S.block = false; S.ready = false; S.roll = 0; S.sitK = 0; S.loungeK = 0; S.carryK = 0;
        S.crouch = 0; S.grounded = true; S.vy = 0; S.land = 0; S.combat = finSelf === 1;
        S.holdW = finSelf === 1 ? 1 : 0;
        A.type = (finSelf === 1 ? 'finA' : 'finV') + fst; A.weapon = ''; A.style = fst; A.hand = 0; A.ac = 0;
        A.k = (typeof finCutK === 'function') ? finCutK(fst) : 1;
        fa = A; S.aimGun = false;
      } else {
        S.hit = Math.min(1, FIGHT.hitFlash || 0);
        S.combat = !FIGHT.dead && !FIGHT.downed && (FIGHT.round.st === 'live' || FIGHT.round.st === 'free' || !!FIGHT.wpn);
        S.ready = FIGHT.round.st === 'countdown' && !FIGHT.dead && !FIGHT.downed;
        S.holdW = (FIGHT.wpn && FIGHT.wpn !== 'gun' && !FIGHT.downed) ? 1 : 0;
        if (FIGHT.atk && FIGHT.atk.on) {
          A.type = FIGHT.atk.action || FIGHT.atk.kind || 'light';
          A.weapon = FIGHT.wpn || '';
          A.style = 0; A.hand = ((FIGHT.atk.step || 1) - 1) & 1; A.ac = FIGHT.atk.ac || 0;
          A.k = Math.min(1, FIGHT.atk.t / ((FIGHT.atk.def && FIGHT.atk.def.dur) || 0.34));
          fa = A;
        } else if (FIGHT.downed) {
          A.type = 'knockdown'; A.weapon = ''; A.style = 0; A.hand = 0; A.ac = 0;
          A.k = Math.max(0, Math.min(1, (totalT - FIGHT.downT) / 0.8));
          fa = A;
        } else if (FIGHT.finisher && FIGHT.finisher.active) {
          A.type = 'finisher'; A.weapon = ''; A.style = FIGHT.finisher.animStyle | 0; A.hand = 0; A.ac = 0;
          A.k = Math.max(0, Math.min(1, 1 - FIGHT.finisher.animT / 1.1));
          fa = A;
        }
        S.aimGun = !FIGHT.dead && !FIGHT.downed && FIGHT.wpn === 'gun' && !MOVE.blocking && MOVE.rollT <= 0 && !(FIGHT.atk && FIGHT.atk.on);
      }
    } else { S.hit = 0; S.combat = false; S.ready = false; S.aimGun = false; }
    S.action = fa;
    S.localAct = (!fa && !finSelf && window.__act && window.__act.type) ? window.__act : null;   // extra-gesture contract (part_07/13/14): local body only
    const dy = poseCharacter(selfBody, S);
    const froot = (finSelf && typeof finSelfRoot === 'function') ? finSelfRoot(finSelf) : null;
    if (froot) {
      selfBody.position.set(froot.x, froot.y + dy, froot.z);
      selfBody.rotation.x = froot.rx; selfBody.rotation.y = froot.yaw; selfBody.rotation.z = froot.rz;
      selfBody.visible = true; selfShadow.visible = true;
      selfShadow.position.set(froot.x, supportAt(froot.x, froot.z) + 0.014, froot.z);
    } else {
      selfBody.position.set(bx, yVis + dy, bz);
      selfBody.rotation.y = player.yaw;
      selfBody.rotation.z = MOVE.rollT > 0 ? Math.sin((1 - MOVE.rollT / 0.42) * Math.PI) * 0.55 : 0;
      selfShadow.visible = selfBody.visible;
      const sy = supportAt(player.x, player.z);
      selfShadow.position.set(player.x, sy + 0.014, player.z);
    }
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
      if (t.dead) c.yaw = t.yaw;   // dead bodies take their final (post-finisher) yaw without a slow lerp
      c.se += ((t.se ? 1 : 0) - c.se) * k; c.cr += (t.cr - c.cr) * k; c.v += (t.v - c.v) * k;
      c.sx += ((t.sx || 0) - c.sx) * k;
      const wasG = c.g; c.g = t.g;
      if (c.g && !wasG && c.v > 0.3) r.land = 1;
      r.land += (0 - r.land) * (1 - Math.exp(-dt * 9));
      r.rollK = t.rl ? Math.min(1, (r.rollK || 0) + dt / 0.42) : 0;
      r.phase += dt * (4.5 + c.v * 3.4);
      // unified state + action for the remote rig (preallocated scratch; no per-frame objects)
      const RS = r.state, RA = r.actObj;
      const cutRole = (typeof finRemoteRole === 'function') ? finRemoteRole(id) : 0;
      let rAct = null;
      if (cutRole) {
        const fst = Math.max(0, Math.min(2, FIGHT.finisher.style | 0));
        RA.type = (cutRole === 1 ? 'finA' : 'finV') + fst; RA.weapon = ''; RA.style = fst; RA.hand = 0; RA.ac = 0;
        RA.k = (typeof finCutK === 'function') ? finCutK(fst) : 1; rAct = RA;
      } else if (t.dn && !t.dead) {
        RA.type = 'downed'; RA.weapon = ''; RA.k = 0.5; RA.style = 0; RA.hand = 0; RA.ac = 0; rAct = RA;
      } else if (r.atk) {
        RA.type = r.atk.action; RA.weapon = r.atk.weapon; RA.k = Math.min(1, r.atk.t / (r.atk.dur || 0.34));
        RA.style = 0; RA.hand = ((r.curAc || 0) - 1) & 1; RA.ac = r.curAc || 0; rAct = RA;
      } else if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.finisher && FIGHT.finisher.active && FIGHT.finisher.victim === id) {
        RA.type = 'finisher'; RA.weapon = ''; RA.style = FIGHT.finisher.animStyle | 0; RA.hand = 0; RA.ac = 0;
        RA.k = Math.max(0, Math.min(1, 1 - FIGHT.finisher.animT / 1.1)); rAct = RA;
      }
      RS.v = c.v; RS.phase = r.phase; RS.strafe = c.sx; RS.sprint = Math.max(0, Math.min(1, (c.v - 1.75) / 0.75));
      RS.crouch = c.cr; RS.sitK = (c.se > 0.5 && !t.dead && !t.dn) ? c.se : 0; RS.loungeK = 0; RS.carryK = 0;
      RS.grounded = c.g; RS.vy = 0; RS.land = r.land; RS.block = !!t.bl;
      RS.roll = t.rl ? Math.max(0.12, Math.min(1, r.rollK)) : 0; RS.rollDir = t.rd || 0;
      RS.hit = (r.flinch > 0 && !cutRole) ? Math.min(1, r.flinch / 0.36) : 0;
      RS.combat = !!t.cm; RS.ready = !!t.rdy;
      RS.holdW = (t.w && t.w !== 'gun' && !t.dead && !t.dn) ? 1 : 0;
      RS.aimGun = !t.dead && !t.dn && !t.bl && !r.atk && !t.rl && !rAct && t.w === 'gun';
      RS.action = rAct; RS.localAct = null; RS.time = totalT; RS.seed = (String(r.name || '').length * 7) % 10;
      const rdy = poseCharacter(r.char, RS);
      const RP = r.char.userData.parts;
      // weapon in the right hand (grip table shared with the own third-person body)
      const wk = t.w || '';
      if (wk !== r.wpnKey) {
        r.wpnKey = wk;
        if (r.handItem) { RP.handR.remove(r.handItem); r.handItem = null; }
        if (wk && typeof makeWeapon === 'function' && typeof WEAPONS !== 'undefined' && WEAPONS[wk]) {
          const G = (typeof wpnGrip === 'function') ? wpnGrip(wk) : [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90];
          r.handItem = makeWeapon(wk);
          r.handItem.position.set(G[3], G[4], G[5]); r.handItem.rotation.set(G[0], G[1], G[2]); r.handItem.scale.setScalar(G[6]);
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
      if (!cutRole) r.char.rotation.z += ((t.rl ? 0.55 : 0) - r.char.rotation.z) * (1 - Math.exp(-dt * 16));
      // fall over when dead, get back up on the next round
      r.deathK = Math.min(1, Math.max(0, (r.deathK || 0) + ((r.dead || r.down) ? dt * 3.2 : -dt * 6)));
      const dk = r.deathK * r.deathK * (3 - 2 * r.deathK);
      const croot = cutRole ? (typeof finRemoteRoot === 'function' ? finRemoteRoot(id) : null) : null;
      if (croot) {
        r.char.position.set(croot.x, croot.y + rdy, croot.z);
        r.char.rotation.x = croot.rx; r.char.rotation.y = croot.yaw; r.char.rotation.z = croot.rz;
        if (r.shadow) r.shadow.position.set(croot.x, supportAt(croot.x, croot.z) + 0.014, croot.z);
      } else {
        r.char.rotation.x = 1.45 * dk;
        r.char.position.set(c.x, c.y + rdy * (1 - dk) + 0.09 * dk, c.z);
        r.char.rotation.y = c.yaw;
        if (r.shadow) r.shadow.position.set(c.x, supportAt(c.x, c.z) + 0.014, c.z);
      }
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
